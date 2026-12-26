// Cell-centred finite-volume shallow water. Local metres (x east, z south),
// seconds and discharges in m²/s. No rendering or browser dependencies.
export const gravity = 9.81;
const halfG = 0.5 * gravity,
  epsilon = 1e-6;

export class Flow {
  readonly nx: number;
  readonly nz: number;
  readonly dx: number;
  bed: Float64Array;
  walls: Uint8Array;
  roughness: Float64Array;
  h: Float64Array;
  mx: Float64Array;
  mz: Float64Array;
  u: Float64Array;
  v: Float64Array;
  dh: Float64Array;
  dmx: Float64Array;
  dmz: Float64Array;
  wave: Float64Array;
  crestX: Float64Array;
  crestZ: Float64Array;
  t: number;
  lastStep: number;
  cells: Int32Array;
  sides: Int32Array;
  across: Int32Array;
  along: Int32Array;
  constructor(
    nx: number,
    nz: number,
    dx: number,
    terrain?: Float64Array,
    walls?: Uint8Array,
    roughness?: Float64Array,
  ) {
    if (![nx, nz].every((n) => Number.isInteger(n) && n > 0 && n <= 1024) || !(dx > 0 && Number.isFinite(dx)))
      throw new RangeError("Invalid grid");
    this.nx = nx;
    this.nz = nz;
    this.dx = dx;
    const n = nx * nz;
    const field = () => new Float64Array(n);
    this.bed = terrain || field();
    this.walls = walls || new Uint8Array(n);
    this.roughness = roughness || field();
    if (
      [this.bed, this.walls, this.roughness].some((a) => a.length !== n || !a.every(Number.isFinite)) ||
      this.roughness.some((x) => x < 0)
    )
      throw new RangeError("Bad terrain");
    this.h = field();
    this.mx = field();
    this.mz = field();
    this.u = field();
    this.v = field();
    this.dh = field();
    this.dmx = field();
    this.dmz = field();
    this.wave = field();
    this.t = 0;
    this.lastStep = 0;
    this.crestX = field().fill(-Infinity);
    this.crestZ = field().fill(-Infinity);
    const cells = [],
      sides = [],
      across = [],
      along = [];
    for (let i = 0; i < n; i++) {
      if (this.walls[i]) continue;
      cells.push(i);
      const x = i % nx;
      if (!x || this.walls[i - 1]) sides.push(i, 0, -1);
      if (x === nx - 1 || this.walls[i + 1]) sides.push(i, 0, 1);
      else across.push(i);
      if (i < nx || this.walls[i - nx]) sides.push(i, 1, -1);
      if (i >= n - nx || this.walls[i + nx]) sides.push(i, 1, 1);
      else along.push(i);
    }
    this.cells = Int32Array.from(cells);
    this.sides = Int32Array.from(sides);
    this.across = Int32Array.from(across);
    this.along = Int32Array.from(along);
  }
  volume() {
    let sum = 0;
    const h = this.h,
      c = this.cells;
    for (let j = 0; j < c.length; j++) sum += h[c[j]];
    return sum * this.dx * this.dx;
  }
  // Hydrostatic reconstruction at the higher bed (or a raised sill).
  // One Rusanov flux per shared edge. Only the normal pressure correction
  // differs between its two faces. This preserves a still lake exactly.
  faces(
    ids: Int32Array,
    stride: number,
    normal: Float64Array,
    tangent: Float64Array,
    dn: Float64Array,
    dt: Float64Array,
    crest: Float64Array,
  ) {
    const { bed, h, dh, wave } = this;
    for (let k = 0; k < ids.length; k++) {
      const a = ids[k],
        b = a + stride,
        ha = h[a],
        hb = h[b];
      if (ha === 0 && hb === 0) continue;
      const top = Math.max(bed[a], bed[b], crest[a]);
      const left = Math.max(0, ha + (bed[a] - top)),
        right = Math.max(0, hb + (bed[b] - top));
      const ua = normal[a],
        ub = normal[b],
        va = tangent[a],
        vb = tangent[b];
      const alpha = Math.max(wave[a] + Math.abs(ua), wave[b] + Math.abs(ub));
      const qa = ua * left,
        qb = ub * right;
      const water = 0.5 * (qa + qb - alpha * (right - left));
      const push = 0.5 * (qa * ua + qb * ub + halfG * (left * left + right * right) - alpha * (qb - qa));
      const shear = 0.5 * (qa * va + qb * vb - alpha * (right * vb - left * va));
      dh[a] -= water;
      dh[b] += water;
      dn[a] -= push + halfG * (ha * ha - left * left);
      dn[b] += push + halfG * (hb * hb - right * right);
      dt[a] -= shear;
      dt[b] += shear;
    }
  }
  // cap is a requested physical interval, not a frame delta. Rain, sources
  // and pumping are operator-split after the conservative transport step.
  step(cap = 0.15) {
    if (!(Number.isFinite(cap) && cap > 0)) throw new RangeError("Invalid time step");
    const { h, mx, mz, u, v, dmx, dmz, dh, roughness, wave, cells, sides, nx, dx } = this;
    let speed = 0.001;
    for (let k = 0; k < cells.length; k++) {
      const i = cells[k],
        d = h[i];
      if (d > epsilon) {
        u[i] = mx[i] / d;
        v[i] = mz[i] / d;
      } else {
        u[i] = v[i] = mx[i] = mz[i] = 0;
      }
      wave[i] = Math.sqrt(gravity * d);
      speed = Math.max(speed, wave[i] + Math.max(Math.abs(u[i]), Math.abs(v[i])));
      dh[i] = dmx[i] = dmz[i] = 0;
    }
    // 2D CFL bound. Using a single maximum over both axes is conservative.
    const dt = Math.min(cap, (0.42 * dx) / (2 * speed));
    this.faces(this.across, 1, u, v, dmx, dmz, this.crestX);
    this.faces(this.along, nx, v, u, dmz, dmx, this.crestZ);
    for (let k = 0; k < sides.length; k += 3) {
      const i = sides[k],
        z = sides[k + 1],
        sign = sides[k + 2],
        d = h[i];
      const vn = z ? v[i] : u[i];
      const pressure = sign * d * (vn * vn + halfG * d) + d * vn * (Math.abs(vn) + wave[i]);
      if (z) dmz[i] -= pressure;
      else dmx[i] -= pressure;
    }
    const factor = dt / dx;
    for (let k = 0; k < cells.length; k++) {
      const i = cells[k],
        d = h[i] + factor * dh[i];
      if (!(d >= -1e-10 && Number.isFinite(d))) throw new RangeError("Nonphysical water state");
      h[i] = Math.max(0, d);
      if (d < epsilon) {
        mx[i] = mz[i] = 0;
        continue;
      }
      const ax = mx[i] + factor * dmx[i],
        az = mz[i] + factor * dmz[i];
      // Semi-implicit Manning friction in discharge form.
      const n = roughness[i];
      const drag = n ? 1 + (dt * gravity * n * n * Math.sqrt(ax * ax + az * az)) / (d * d * Math.cbrt(d)) : 1;
      mx[i] = ax / drag;
      mz[i] = az / drag;
    }
    this.t += dt;
    this.lastStep = dt;
    return dt;
  }
  advance(duration: number) {
    if (!Number.isFinite(duration) || duration < 0) throw new RangeError("Bad duration");
    const end = this.t + duration;
    while (this.t < end - 1e-10) this.step(end - this.t);
  }
}
