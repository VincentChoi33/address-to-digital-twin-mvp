import { Experiment, pack, unpack } from "../experiment";
import { describe, expect, it } from "vitest";
import { Flow, gravity } from "../flow";
import { StreetStorm, NX, NZ, PUMP_RATE, runoff } from "../district";
function breakError(n: number) {
  const dx = 100 / n;
  const r = new Flow(n, 1, dx);
  const duration = 2,
    initial = 2;
  for (let i = 0; i < n / 2; i++) r.h[i] = initial;
  const start = r.volume();
  r.advance(duration);
  const c = Math.sqrt(gravity * initial);
  let err = 0;
  for (let i = 0; i < n; i++) {
    const speed = ((i + 0.5) * dx - 50) / duration;
    const analytic = speed < -c ? initial : speed >= 2 * c ? 0 : (2 * c - speed) ** 2 / (9 * gravity);
    err += Math.abs(r.h[i] - analytic);
  }
  expect(r.volume()).toBeCloseTo(start, 8);
  expect(Math.min(...r.h)).toBeGreaterThanOrEqual(0);
  return err / n;
}
describe("Shallow-water finite volumes", () => {
  it("leaves a lake with submerged steps and a dry hill at rest", () => {
    const w = 32,
      h = 24;
    const bed = Float64Array.from(
      { length: w * h },
      (_, i) => 0.55 * Math.sin((i % w) * 0.32) + 0.7 * Math.cos(Math.floor(i / w) * 0.47),
    );
    const r = new Flow(w, h, 1, bed);
    for (let i = 0; i < bed.length; i++) r.h[i] = Math.max(0, 0.7 - bed[i]);
    const start = r.h.slice();
    r.advance(9);
    expect(Math.max(...r.h.map((v, i) => Math.abs(v - start[i])))).toBeLessThan(1e-10);
    expect(Math.max(...r.mx.map(Math.abs), ...r.mz.map(Math.abs))).toBeLessThan(1e-10);
  });
  it("converges toward the dry-bed Ritter solution before the wave reaches a boundary", () => {
    const errors = [100, 200, 400, 800].map(breakError);
    console.log("Ritter mean absolute depth error in metres", errors);
    for (let i = 1; i < errors.length; i++) expect(errors[i]).toBeLessThan(errors[i - 1]);
    expect(errors.at(-1)).toBeLessThan(0.015);
  });
  it("keeps the two directions symmetric and prevents flow through a solid wall", () => {
    const n = 15,
      bar = new Uint8Array(n * n);
    for (let j = 0; j < n; j++) bar[j * n + 9] = 1;
    const r = new Flow(n, n, 1, undefined, bar);
    r.h[7 * n + 4] = 1;
    r.advance(6);
    expect(r.volume()).toBeCloseTo(1, 9);
    for (let i = 0; i < n * n; i++) {
      if (i % n >= 9) expect(r.h[i]).toBe(0);
      expect(r.h[i]).toBeCloseTo(r.h[n * (n - 1 - Math.floor(i / n)) + (i % n)], 10);
    }
    expect(() => r.step(NaN)).toThrow();
  });
  it("balances rainfall, upstream inflow, storage, outlet and pump for every layout", () => {
    const rows = [];
    for (const gate of [false, true])
      for (const pump of [false, true]) {
        const s = new StreetStorm();
        for (let t = 0; t < 60; t += 5) {
          s.advance(5, { gate, pump, rate: 180 });
          const q = s.metrics();
          expect(Math.abs(q.error)).toBeLessThan(1e-5);
          expect(q.pumped).toBeLessThanOrEqual(q.time * PUMP_RATE + 1e-5);
          expect(
            s.flow.h.every((v, i) => v >= 0 && Number.isFinite(v) && (!s.flow.walls[i] || v === 0)),
          ).toBe(true);
        }
        rows.push(s.metrics());
        expect(s.encode().length).toBe(NX * NZ * 3);
      }
    expect(rows[2].upper).toBeGreaterThan(rows[0].upper);
    expect(rows[2].lower).toBeLessThan(rows[0].lower);
    expect(rows[3].lower).toBeLessThan(rows[1].lower);
    expect(rows[0].input).toBeCloseTo(rows[3].input, 2);
    expect(runoff(140, 180)).toBe(0);
    console.log(
      "Lower street at 60 s, base, pump, gate, both",
      rows.map((q) => q.lower),
    );
  }, 30000);
});
it("replays timed interventions exactly, then branches only after a new action", () => {
  const q = new Experiment(110);
  q.advance(8);
  q.set(true, false);
  q.advance(12);
  q.set(true, true);
  q.advance(12);
  const sample = q.run.encode(),
    before = q.run.metrics();
  q.seek(4);
  expect(q.gate).toBe(true);
  expect(q.pump).toBe(false);
  q.seek(8);
  expect(q.run.metrics()).toEqual(before);
  expect(q.run.encode()).toEqual(sample);
  q.seek(3);
  q.set(false, false);
  q.seek(8);
  expect(q.gate).toBe(false);
  expect(q.pump).toBe(false);
  expect(q.run.metrics().pumped).toEqual(0);
  expect(q.events).toEqual([
    { time: 2, gate: true, pump: false, intake: "lower" },
    { time: 3, gate: false, pump: false, intake: "lower" },
  ]);
  expect(q.log.length).toBe(9);
  expect(() => q.seek(181)).toThrow();
  expect(() => q.advance(-1)).toThrow();
  expect(() => new Experiment(0)).toThrow();
});

it("moves one finite pump between three zones, with exact replay and an untouched control run", () => {
  const q = new Experiment(180);
  q.set(false, true, "upper");
  q.advance(8);
  q.set(false, true, "east");
  q.advance(4);
  q.set(false, true, "lower");
  q.advance(8);
  expect(q.run.metrics().pumped).toBeGreaterThan(0);
  expect(q.run.metrics().pumped).toBeLessThanOrEqual(5 * PUMP_RATE + 1e-7);
  expect(q.reference.metrics().pumped).toBe(0);
  expect(Math.abs(q.run.metrics().error)).toBeLessThan(1e-6);
  expect(q.log.slice(1).map((r) => r[15])).toEqual([1, 1, 2, 0, 0]);
  const final = q.run.encode(),
    comparison = q.reference.encode();
  q.seek(1);
  expect(q.intake).toBe("upper");
  q.seek(2);
  expect(q.intake).toBe("east");
  q.seek(5);
  expect(q.run.encode()).toEqual(final);
  q.seek(1);
  q.set(false, true, "east");
  q.seek(5);
  expect(q.run.encode()).not.toEqual(final);
  expect(q.reference.encode()).toEqual(comparison);
  expect(q.intake).toBe("east");
});
it("draws only from wet cells, removes their momentum and respects a raised sill", () => {
  const s = new StreetStorm();
  const { flow: f } = s;
  f.h.fill(0);
  f.mx.fill(0);
  f.mz.fill(0);
  s.advance(1, { rate: 0, pump: true, intake: "east" });
  expect(f.volume()).toBe(0);
  expect(s.removed).toBe(0);
  const test = new Flow(20, 1, 1);
  test.h.fill(0.7, 0, 10);
  test.crestX[9] = 1;
  test.advance(2);
  expect(test.h.slice(10).every((h) => h === 0)).toBe(true);
  test.crestX[9] = 0.4;
  test.advance(1);
  expect(test.h[10]).toBeGreaterThan(0);
  expect(test.volume()).toBeCloseTo(7, 8);
});
it("recreates a shared quarter-second snapshot and rejects malformed event streams", () => {
  const q = new Experiment(180);
  q.set(false, true, "east");
  q.advance(3);
  q.set(true, true, "upper");
  q.advance(5);
  q.set(true, false);
  q.advance(9);
  const packed = pack(q.events, q.time);
  expect(packed).toBe("0-012.3-111.8-101");
  const other = new Experiment(q.rate, false, packed);
  other.advance(17);
  expect(other.time).toBe(4.25);
  expect(other.run.encode()).toEqual(q.run.encode());
  expect(other.reference.encode()).toEqual(q.reference.encode());
  expect(other.log).toEqual(q.log);
  expect(pack(q.events, 1)).toBe("0-012.3-111");
  for (const invalid of [
    "-1-010",
    "2-113",
    "5-112.3-110",
    "7-010.7-100",
    "720-112",
    "",
    "1-000.".repeat(721),
    "<a>",
  ]) {
    if (!invalid) expect(unpack(invalid)).toEqual([]);
    else {
      expect(unpack(invalid)).toBeNull();
      expect(() => new Experiment(180, false, invalid)).toThrow();
    }
  }
});
