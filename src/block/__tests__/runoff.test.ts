import { describe, expect, it } from "vitest";
import {
  layout,
  simulate,
  pointIndex,
  cellCentre,
  N,
  STORM,
  MINUTES,
  capacity,
  sampleAt,
  pairedCSV,
  reduction,
} from "../runoff";
import example from "../../samples/sadang_317_6/twin.json";
import { buildPreviewTwin } from "../../core/previewTwin";
import type { TwinProject } from "../../types/twin";

const sample = example as unknown as TwinProject;
const grid = layout(sample);
const standard = simulate(grid, 140, grid.inlets);
const extended = simulate(grid, 140, [...grid.inlets, ...grid.extra]);

describe("one block with matched drainage alternatives", () => {
  it("clips to the local domain and excludes repeated footprint coverage", () => {
    expect(grid.buildings.length).toBeLessThan(sample.buildings.length);
    expect(grid.buildings[0].role).toBe("target");
    expect(grid.buildings.length).toBeGreaterThan(10);
    const all = [...grid.inlets, ...grid.extra];
    expect(new Set(all).size).toBe(all.length);
    expect(all.every((i) => grid.blocked[i] === 0)).toBe(true);
    expect(pointIndex(0, 0)).toBeGreaterThan(0);
    expect(grid.blocked[pointIndex(0, 0)]).toBe(1);
    expect(pointIndex(N, 0)).toBe(-1);
    for (const i of [0, N - 1, N * N - 1, 5100]) {
      const p = cellCentre(i);
      expect(pointIndex(p.x, p.z)).toBe(i);
    }
  });
  it("balances every minute, bounds outflow and keeps roofs dry", () => {
    for (const [run, count] of [
      [standard, grid.inlets.length],
      [extended, grid.inlets.length + grid.extra.length],
    ] as const) {
      expect(run.frames.length).toBe(MINUTES + 1);
      for (const [m, f] of run.frames.entries()) {
        expect(f.depth.every((v, i) => v >= 0 && Number.isFinite(v) && (!grid.blocked[i] || v === 0))).toBe(
          true,
        );
        expect(f.rain).toBeCloseTo((Math.min(m, STORM) / 60) * 0.14 * grid.open, 6);
        expect(Math.abs(f.rain - f.volume - f.removed)).toBeLessThan(1e-6);
        expect(f.removed).toBeLessThanOrEqual(capacity * count * m * 60 + 1e-6);
      }
    }
  });
  it("answers the same storm at the same minute under both options", () => {
    const base = standard.frames[STORM],
      improved = extended.frames[STORM];
    expect(base.volume).toBeGreaterThan(improved.volume);
    expect(base.peak).toBeGreaterThan(0.05);
    expect(standard.frames.at(-1)!.volume).toBeLessThan(base.volume);
    expect(extended.frames.at(-1)!.volume).toBeLessThan(improved.volume);
    expect(base.rain).toEqual(improved.rain);
    const trail = pairedCSV(standard, extended);
    expect(trail.trim().split("\n").length).toBe(MINUTES + 2);
    expect(sampleAt(standard, STORM).volume).toBeCloseTo(base.volume, 5);
  });
  it("keeps a dry event dry and refuses invalid settings", () => {
    expect(simulate(grid, 0, []).frames.every((f) => f.volume === 0 && f.peak === 0)).toBe(true);
    for (const v of [-1, Infinity, NaN, 251]) expect(() => simulate(grid, v, [])).toThrow();
    expect(() => simulate(grid, 140, [-1])).toThrow();
    expect(() => simulate(grid, 140, [grid.inlets[0], grid.inlets[0]])).toThrow();
    expect(() => simulate(grid, 140, [pointIndex(0, 0)])).toThrow();
  });
  it("rebuilds the domain for procedural inputs and never reuses the Sadang mask", () => {
    const custom = layout(buildPreviewTwin("테스트동 120").twin);
    expect(custom.blocked).not.toEqual(grid.blocked);
    expect(custom.buildings.every((b) => b.source_type === "procedural")).toBe(true);
    const run = simulate(custom, 60, custom.inlets);
    expect(run.frames[STORM].volume).toBeGreaterThan(0);
  });
});

it("distinguishes a local depth change from a change in the maximum depth", () => {
  for (const [minute, base] of standard.frames.entries()) {
    const alt = extended.frames[minute],
      diff = reduction(base, alt);
    expect(diff.volume).toBeCloseTo(diff.removed, 6);
    expect(diff.depth.reduce((sum, v) => sum + v, 0)).toBeCloseTo(diff.volume, 3);
    expect(diff.area).toBeGreaterThanOrEqual(0);
    expect(diff.depth.every((_, i) => base.depth[i] + 1e-7 >= alt.depth[i])).toBe(true);
  }
  const f = standard.frames[STORM],
    g = extended.frames[STORM];
  expect(reduction(f, g).peak).toBeGreaterThan(0.04);
  expect(f.peak - g.peak).toBeLessThan(0.01);
});
