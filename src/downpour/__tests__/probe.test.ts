import { it, expect } from "vitest";
import { NX, NZ } from "../district";
import { surfaceOffset } from "../probe";

it("picks the displaced water surface, including interpolation across cell edges", () => {
  const p = new Uint8Array(4 * NX * NZ);
  const at = (i: number, j: number) => 4 * (i + j * NX);
  p[at(0, 0)] = 51;
  p[at(0, 1)] = 102;
  p[at(1, 1)] = 153;
  const x = -NX / 2,
    z = -NZ / 2;
  expect(surfaceOffset(p, x, z)).toBeCloseTo(0.818, 8);
  expect(surfaceOffset(p, x + 0.5, z + 0.5)).toBeCloseTo(0.818, 8);
  expect(surfaceOffset(p, x + 1, z + 1)).toBeCloseTo(1.218, 8);
  expect(surfaceOffset(p, x + 1.5, z + 0.5)).toBe(0);
  expect(surfaceOffset(p, -x, -z)).toBe(0);
  p[at(NX - 1, NZ - 1)] = 255;
  expect(surfaceOffset(p, -x, -z)).toBeCloseTo(4.018, 8);
});

it("returns a water point closer to the camera than the underlying street", () => {
  // A one-in-five downward sight line starts at 2 m above a flat road.
  // The pitched ray meets the raised surface before reaching the ground.
  const field = new Uint8Array(NX * NZ * 4).fill(51);
  const offset = surfaceOffset(field, 0, 1);
  expect((2 - offset) * 5).toBeCloseTo(5.91, 6);
  expect((2 - surfaceOffset(field.fill(0), 0, 1)) * 5).toBe(10);
});
