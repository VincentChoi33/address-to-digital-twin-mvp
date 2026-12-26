import type { BuildingFeature, LocalPoint, TwinProject } from "../types/twin";

// All lengths are metres. Each horizontal cell has area 1 m². Water depth in a
// cell therefore also gives its volume in m³. This illustrative block has no
// boundary flow, infiltration, roof runoff, surcharge or calibrated pipes.
export const N = 100;
export const STORM = 30;
export const MINUTES = 60;
export const DT = 5;
export const capacity = 0.012; // assumed 12 litres/second per inlet
export const AREA_LEVEL = 0.05;
const count = N * N;
export interface Domain {
  buildings: BuildingFeature[];
  ground: Float32Array;
  blocked: Uint8Array;
  open: number;
  inlets: number[];
  extra: number[];
}
export interface Frame {
  minute: number;
  depth: Float32Array;
  rain: number;
  volume: number;
  removed: number;
  area: number;
  peak: number;
  deepest: number;
}
export interface Run {
  rate: number;
  inlets: number[];
  frames: Frame[];
}

export function pointIndex(x: number, z: number): number {
  const i = Math.floor(x + N / 2),
    j = Math.floor(z + N / 2);
  return i >= 0 && j >= 0 && i < N && j < N ? j * N + i : -1;
}

export function cellCentre(i: number): LocalPoint {
  return { x: (i % N) - N / 2 + 0.5, z: Math.floor(i / N) - N / 2 + 0.5 };
}

// Explicitly synthetic relief. Smooth banks feed a shallow trough across
// the middle of the block. Use exactly the same surface in both runs.
export function grade(x: number, z: number): number {
  const u = (x - 0.47 * z - 10) / 1.105;
  const v = (z + 0.47 * x - 4) / 1.105;
  return (
    0.0001 * (x * x + z * z) +
    0.000045 * v * v +
    0.18 * (1 - Math.exp((-u * u) / 80)) +
    0.022 * Math.sin(x * 0.21) * Math.cos(z * 0.16) -
    0.12 * Math.exp(-((u - 1) ** 2 + (v + 5) ** 2) / 116) -
    0.08 * Math.exp(-((x + 24) ** 2 + (z - 12) ** 2) / 138)
  );
}

function inside({ x, z }: LocalPoint, ring: LocalPoint[]) {
  let hit = false;
  for (let a = 0, b = ring.length - 1; a < ring.length; b = a++) {
    const p = ring[a],
      q = ring[b];
    if (p.z > z !== q.z > z && x < ((q.x - p.x) * (z - p.z)) / (q.z - p.z) + p.x) hit = !hit;
  }
  return hit;
}

export function layout(twin: TwinProject): Domain {
  const ground = new Float32Array(count);
  const blocked = new Uint8Array(count);
  const buildings: BuildingFeature[] = [];
  const cells = Array.from({ length: count }, (_, i) => cellCentre(i));
  cells.forEach(({ x, z }, i) => {
    ground[i] = grade(x, z);
  });
  // Keep the first outline in source order when most of the next footprint
  // is already covered. Only the block view filters records. No data is edited.
  for (const feature of twin.buildings) {
    if (feature.footprint.length < 3 || feature.footprint.some((p) => pointIndex(p.x, p.z) < 0)) continue;
    const ids: number[] = [];
    const xs = feature.footprint.map((p) => p.x + N / 2);
    const zs = feature.footprint.map((p) => p.z + N / 2);
    const lastX = Math.ceil(Math.max(...xs)),
      lastZ = Math.ceil(Math.max(...zs));
    for (let row = Math.floor(Math.min(...zs)); row < lastZ; row++) {
      for (let col = Math.floor(Math.min(...xs)); col < lastX; col++) {
        const i = row * N + col;
        if (inside(cells[i], feature.footprint)) ids.push(i);
      }
    }
    if (!ids.length || ids.filter((i) => blocked[i]).length / ids.length >= 0.6) continue;
    ids.forEach((i) => {
      blocked[i] = 1;
    });
    buildings.push(feature);
  }
  const inlets: number[] = [];
  // Snap the nominal sites to exposed cells. They are design alternatives,
  // not municipal infrastructure coordinates.
  for (const [x, z] of [
    [-21, 12],
    [16, -17],
    [22, 16],
    [-8, 30],
    [10, -5],
    [13, 6],
    [-7, -12],
    [-20, -5],
  ]) {
    let best = -1,
      distance = Infinity;
    cells.forEach((p, i) => {
      if (blocked[i] || inlets.includes(i)) return;
      const d = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (d < distance) {
        best = i;
        distance = d;
      }
    });
    if (best < 0) throw new Error("No exposed cells for the inlet layout");
    inlets.push(best);
  }
  return {
    buildings,
    ground,
    blocked,
    inlets: inlets.slice(0, 4),
    extra: inlets.slice(4),
    open: count - blocked.reduce((total, b) => total + b, 0),
  };
}

export function simulate(domain: Domain, rate: number, inlets: number[]): Run {
  const { ground, blocked, open } = domain;
  if (
    !Number.isFinite(rate) ||
    rate < 0 ||
    rate > 250 ||
    inlets.some((i) => !Number.isInteger(i) || i < 0 || i >= count || blocked[i]) ||
    new Set(inlets).size !== inlets.length
  )
    throw new RangeError("Invalid storm or inlet location");
  const water = new Float64Array(count),
    delta = new Float64Array(count);
  const frames: Frame[] = [];
  const rainPerStep = (rate / 1000 / 3600) * DT;
  let removed = 0;
  const record = (minute: number) => {
    let peak = 0,
      volume = 0,
      area = 0,
      deepest = -1;
    for (let i = 0; i < count; i++) {
      volume += water[i];
      if (water[i] >= AREA_LEVEL) area++;
      if (water[i] > peak) {
        peak = water[i];
        deepest = i;
      }
    }
    frames.push({
      minute,
      depth: Float32Array.from(water),
      rain: (((open * rate) / 1000) * Math.min(minute, STORM)) / 60,
      volume,
      removed,
      area,
      peak,
      deepest,
    });
  };
  // Evaluate each shared edge once, against the previous water surface.
  // A face can send at most 22% of its donor depth. Four outward faces can
  // never empty the donor. Equal/opposite increments conserve total volume.
  function exchange(a: number, b: number) {
    const diff = ground[a] + water[a] - ground[b] - water[b];
    const q = 0.22 * Math.max(-water[b], Math.min(water[a], diff));
    delta[a] -= q;
    delta[b] += q;
  }
  record(0);
  for (let m = 1; m <= MINUTES; m++) {
    for (let step = 0; step < 60 / DT; step++) {
      if (m <= STORM) for (let i = 0; i < count; i++) if (!blocked[i]) water[i] += rainPerStep;
      delta.fill(0);
      for (let i = 0; i < count; i++) {
        if (blocked[i]) continue;
        if (i % N !== N - 1 && !blocked[i + 1]) exchange(i, i + 1);
        if (i + N < count && !blocked[i + N]) exchange(i, i + N);
      }
      for (let i = 0; i < count; i++) water[i] += delta[i];
      for (const i of inlets) {
        const out = Math.min(water[i], capacity * DT);
        removed += out;
        water[i] -= out;
      }
    }
    record(m);
  }
  return { rate, frames, inlets: [...inlets] };
}

export function sampleAt(run: Run, minute: number): Frame {
  return run.frames[Math.max(0, Math.min(MINUTES, Math.round(minute)))];
}

export function pairedCSV(a: Run, b: Run) {
  const rows = [
    "minute,rain_mm_h,rain_volume_m3,base_storage_m3,extra_storage_m3,base_removed_m3,extra_removed_m3,base_peak_cm,extra_peak_cm,base_area_ge_5cm_m2,extra_area_ge_5cm_m2",
  ];
  for (const f of a.frames) {
    const g = b.frames[f.minute];
    rows.push(
      [
        f.minute,
        f.minute > 0 && f.minute <= STORM ? a.rate : 0,
        f.rain.toFixed(4),
        f.volume.toFixed(4),
        g.volume.toFixed(4),
        f.removed.toFixed(4),
        g.removed.toFixed(4),
        (100 * f.peak).toFixed(2),
        (100 * g.peak).toFixed(2),
        f.area,
        g.area,
      ].join(","),
    );
  }
  return rows.join("\r\n") + "\r\n";
}

// A difference maps the local change in standing depth, not the difference
// between the two global maxima. Extra inlets leave some low spots unchanged.
export function reduction(base: Frame, expanded: Frame): Frame {
  const depth = new Float32Array(count);
  let peak = 0,
    deepest = -1;
  for (let i = 0; i < count; i++) {
    depth[i] = Math.max(0, base.depth[i] - expanded.depth[i]);
    if (depth[i] > peak) {
      peak = depth[i];
      deepest = i;
    }
  }
  return {
    minute: base.minute,
    depth,
    peak,
    deepest,
    rain: base.rain,
    volume: base.volume - expanded.volume,
    removed: expanded.removed - base.removed,
    area: base.area - expanded.area,
  };
}
