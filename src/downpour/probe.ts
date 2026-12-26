import { NX, NZ } from "./district";

// The vertex shader samples an RGBA depth texture. Replicate its texel
// centres, linear filtering and clamped edges when placing the pick mesh.
export function surfaceOffset(pixels: Uint8Array, x: number, z: number) {
  const u = Math.max(0, Math.min(NX - 1, x + NX / 2 - 0.5));
  const v = Math.max(0, Math.min(NZ - 1, z + NZ / 2 - 0.5));
  const i = Math.floor(u),
    j = Math.floor(v);
  const right = Math.min(i + 1, NX - 1),
    below = Math.min(j + 1, NZ - 1);
  const dx = u - i,
    dz = v - j;
  const a = pixels[4 * (i + j * NX)] * (1 - dx) + pixels[4 * (right + j * NX)] * dx;
  const b = pixels[4 * (i + below * NX)] * (1 - dx) + pixels[4 * (right + below * NX)] * dx;
  const depth = ((a * (1 - dz) + b * dz) * 4) / 255;
  return depth < 0.003 ? 0 : depth + 0.018;
}
