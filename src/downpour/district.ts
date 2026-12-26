import { Flow } from "./flow";

export const NX = 112,
  NZ = 128,
  DX = 1,
  GATE = -3,
  WIDTH = 10;
export const PUMP_RATE = 6;
export const intakes = ["lower", "upper", "east"] as const;
export type Intake = (typeof intakes)[number];
export const intakeCentre = { lower: [0, 11.5], upper: [0, -6], east: [36.5, -15.5] } as const;
export const index = (x: number, z: number) => Math.floor(z + NZ / 2) * NX + Math.floor(x + NX / 2);
export const coords = (i: number) => [(i % NX) - NX / 2 + 0.5, Math.floor(i / NX) - NZ / 2 + 0.5];
export const roadX = (x: number) => Math.abs(x) < 10 || Math.abs(Math.abs(x) - 37) < 5;
export const roadZ = (z: number) =>
  Math.abs(z + 43) < 6 || Math.abs(z + 16) < 6 || Math.abs(z - 16) < 6 || Math.abs(z - 44) < 6;
export function lot(x: number, z: number) {
  return !roadX(x) && !roadZ(z);
}
const blockColumns = [
  [-56, -42],
  [-32, -10],
  [10, 32],
  [42, 56],
];
const blockRows = [
  [-64, -49],
  [-37, -22],
  [-10, 10],
  [22, 38],
  [50, 64],
];
export const blocks: { left: number; right: number; north: number; south: number }[] = [];
for (const [left, right] of blockColumns)
  for (const [north, south] of blockRows) {
    blocks.push({ left, right, north, south });
  }
// Hypothetical sunken avenue. All elevations are relative local metres.
export function street(x: number, z: number) {
  const ramp = 0.028 * Math.max(0, 12 - z) + 0.039 * Math.max(0, z - 13);
  const camber = 0.042 * (1 - Math.min(1, Math.abs(x) / 10));
  const offset = Math.min(1, Math.max(0, (Math.abs(x) - 10) / 14));
  let h = ramp + camber + offset * (0.25 + 0.21 * Math.sin(0.09 * z));
  // The east branch is a depression which takes diverted water.
  if (x >= 9 && z >= -22 && z <= -10) h -= Math.min(1, (x - 9) / 22) * 0.79;
  if (x > 30) h -= 0.65 * Math.min(1, (x - 30) / 6) * Math.exp(-((z + 16) ** 2) / 680);
  return h;
}
export function ground(x: number, z: number) {
  return street(x, z) + (lot(x, z) ? 0.18 : 0);
}
export function building(x: number, z: number) {
  // Two metres of open pavement around each solid block.
  return blocks.some((b) => x > b.left + 2 && x < b.right - 2 && z > b.north + 2 && z < b.south - 2);
}

const bed = new Float64Array(NX * NZ),
  wall = new Uint8Array(NX * NZ),
  friction = new Float64Array(NX * NZ);
const input: number[] = [],
  outlets: number[] = [],
  sump: number[] = [],
  protectedArea: number[] = [],
  upstream: number[] = [],
  barrier: number[] = [],
  east: number[] = [];
for (let i = 0; i < bed.length; i++) {
  const [x, z] = coords(i);
  bed[i] = ground(x, z);
  wall[i] = +building(x, z);
  friction[i] = lot(x, z) ? 0.052 : 0.027;
  if (wall[i]) continue;
  if (z < -59 && Math.abs(x) < 9) input.push(i);
  if (Math.abs(x) < 9 && z > 6 && z < 16) protectedArea.push(i);
  if (Math.abs(x) < 9 && z > -9 && z < GATE) upstream.push(i);
  if (Math.abs(x) < 10 && z === GATE - 0.5) barrier.push(i);
  if (x > 31 && x < 42 && z > -23 && z < -8) east.push(i);
  if (Math.abs(x) < 8 && z > 7 && z < 16) sump.push(i);
  if ((Math.abs(x) > 53 && roadZ(z)) || (z > 60 && roadX(x))) outlets.push(i);
}
const intakeCells = { lower: sump, upper: upstream, east };
const mean = (h: Float64Array, arr: number[]) => arr.reduce((sum, i) => sum + h[i], 0) / arr.length;
const area = DX * DX;
export const RATES = [40, 110, 180];
export const REACH = 180;
export const catchment = 810000; // effective contributing area in square metres
export function runoff(t: number, rate: number) {
  // A prescribed inflow hydrograph, explicitly independent of the city's
  // drainage capacity. The district already contains moving water at t=0.
  const fraction = t < 25 ? 0.45 + (0.55 * t) / 25 : t < 75 ? 1 : Math.max(0, 1 - (t - 75) / 60);
  return ((fraction * rate) / 3600000) * catchment;
}

export class StreetStorm {
  flow: Flow;
  gateHeight: number;
  removed: number;
  input: number;
  rain: number;
  outlet: number;
  start: number;
  constructor() {
    this.flow = new Flow(NX, NZ, DX, bed, wall, friction);
    this.gateHeight = 0;
    this.removed = 0;
    this.input = 0;
    this.rain = 0;
    this.outlet = 0;
    const { h, mz, cells } = this.flow;
    for (let k = 0; k < cells.length; k++) {
      const i = cells[k],
        [x, z] = coords(i);
      const main = Math.abs(x) < 10 && z < 20;
      const low = Math.max(0, 0.34 - bed[i]);
      const stream = main ? 0.14 + 0.075 * Math.exp(-((z + 15) ** 2) / 310) : 0.002;
      h[i] = Math.max(low, stream);
      mz[i] = main && z < 6 ? h[i] * Math.min(1.85, (6 - z) * 0.12) : 0;
    }
    this.start = this.flow.volume();
  }
  advance(
    seconds: number,
    {
      gate = false,
      pump = false,
      rate = 180,
      intake = "lower",
    }: { gate?: boolean; pump?: boolean; rate?: number; intake?: Intake } = {},
  ) {
    if (!intakes.includes(intake)) throw new RangeError("Unknown intake");
    const drainZone = intakeCells[intake];
    if (!Number.isFinite(rate) || rate < 0 || rate > 300 || !Number.isFinite(seconds) || seconds < 0)
      throw new RangeError("Invalid forcing");
    const f = this.flow,
      end = f.t + seconds;
    const { h, mx, mz, cells } = f;
    while (f.t < end - 1e-10) {
      for (const i of barrier) f.crestZ[i] = Math.max(bed[i], bed[i + NX]) + this.gateHeight;
      const t = f.t;
      const dt = f.step(Math.min(0.16, end - t));
      this.gateHeight = Math.max(0, Math.min(1.3, this.gateHeight + (gate ? 0.72 : -0.72) * dt));
      const storm = rate * Math.max(0, Math.min(1, (130 - t) / 40));
      const rain = (dt * storm) / 3600000;
      this.rain += rain * cells.length * area;
      if (rain > 0) for (let j = 0; j < cells.length; j++) h[cells[j]] += rain;
      const inflow = dt * runoff(t + dt * 0.5, rate);
      this.input += inflow;
      const source = inflow / input.length / area;
      for (let j = 0; j < input.length; j++) {
        const i = input[j];
        h[i] += source;
        mz[i] += 1.5 * source;
      }
      // Capacity-limited drainage. Remove momentum with the same fraction
      // of the local water column. Empty cells cannot discharge.
      for (let j = 0; j < outlets.length; j++) {
        const i = outlets[j];
        const dq = Math.min(h[i], dt * 0.28 * h[i]);
        if (dq > 0) {
          const ratio = 1 - dq / h[i];
          mx[i] *= ratio;
          mz[i] *= ratio;
          h[i] -= dq;
          this.outlet += dq * area;
        }
      }
      if (pump) {
        const available = mean(h, drainZone) * area * drainZone.length;
        const drain = Math.min(available, dt * PUMP_RATE);
        if (drain > 0) {
          const fraction = 1 - drain / available;
          for (const i of drainZone) {
            h[i] *= fraction;
            mx[i] *= fraction;
            mz[i] *= fraction;
          }
          this.removed += drain;
        }
      }
    }
  }
  metrics() {
    const f = this.flow,
      volume = f.volume();
    let peak = 0,
      wet = 0,
      fastest = 0;
    for (let k = 0; k < f.cells.length; k++) {
      const i = f.cells[k],
        h = f.h[i];
      peak = Math.max(peak, h);
      if (h > 0.1) {
        wet++;
        fastest = Math.max(fastest, Math.hypot(f.mx[i], f.mz[i]) / h);
      }
    }
    return {
      time: f.t,
      volume,
      peak,
      wet,
      fastest,
      lower: mean(f.h, protectedArea),
      upper: mean(f.h, upstream),
      east: mean(f.h, east),
      start: this.start,
      input: this.input,
      rain: this.rain,
      pumped: this.removed,
      discharged: this.outlet,
      error: this.start + this.input + this.rain - this.removed - this.outlet - volume,
      gate: this.gateHeight,
    };
  }
  // Only the visual transport is quantized. Diagnostics use Float64 state.
  encode() {
    const { h, mx, mz } = this.flow,
      out = new Float32Array(h.length * 3);
    for (let i = 0; i < h.length; i++) {
      out[i * 3] = h[i];
      if (h[i] < 0.002) continue;
      out[i * 3 + 1] = mx[i] / h[i];
      out[i * 3 + 2] = mz[i] / h[i];
    }
    return out;
  }
}
