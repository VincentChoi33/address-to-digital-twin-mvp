import { NX, NZ, blocks, roadX, roadZ } from "./district";
const PI = Math.PI;
export function randomStream(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function drawLayer(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d");
}
// The pavement drawing uses the same metre coordinates as the hydraulic grid.
export function pavement() {
  const q = drawLayer(1344, 1536);
  const rand = randomStream(123);
  q.scale(12, 12);
  q.translate(NX / 2, NZ / 2);
  q.fillStyle = "#3a4856";
  q.fillRect(-56, -64, 112, 128);
  for (const a of blocks) {
    const { left: x, right: r, north: z, south: s } = a;
    q.fillStyle = "#a2afb1";
    q.fillRect(x, z, r - x, s - z);
    q.fillStyle = "#747e86";
    q.fillRect(x + 0.23, z + 0.23, r - x - 0.46, s - z - 0.46);
    q.fillStyle = "#636c75";
    for (let i = x + 1; i < r; i += 1.1) q.fillRect(i, z, 0.035, s - z);
    for (let k = z + 1; k < s; k += 1.1) q.fillRect(x, k, r - x, 0.035);
    q.fillStyle = "#d2a359";
    q.fillRect(x + 0.85, z + 0.85, r - x - 1.7, 0.23);
  }
  const stripe = (x, z, w, d, c) => {
    q.fillStyle = c;
    q.fillRect(x, z, w, d);
  };
  for (const [cx, w] of [
    [-37, 5],
    [0, 10],
    [37, 5],
  ])
    for (let i = -64; i < 64; i += 0.2) {
      if (roadZ(i)) continue;
      stripe(cx - 0.18, i, 0.095, 0.201, "#f3b963");
      stripe(cx + 0.08, i, 0.095, 0.201, "#f3b963");
      for (const sign of [-1, 1]) {
        stripe(cx + sign * (w - 0.4), i, 0.12, 0.202, "#d2a152");
        if (w > 5 && Math.abs(i % 5) > 2) stripe(cx + sign * 4.5, i, 0.12, 0.202, "#e4e6db");
        stripe(cx + sign * (w - 0.1), i, 0.11, 0.201, "#1e2732");
      }
    }
  for (const cz of [-43, -16, 16, 44]) {
    for (let i = -56; i < 56; i += 0.18) {
      if (roadX(i)) continue;
      stripe(i, cz, 0.19, 0.14, "#edb568");
      stripe(i, cz + 5.55, 0.19, 0.1, "#d7dbd7");
      stripe(i, cz - 5.55, 0.19, 0.1, "#d7dbd7");
    }
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 21; i++) stripe(-9.55 + i * 0.91, cz + sign * 7.4 - 1.1, 0.49, 2.2, "#e0e2dc");
      stripe(-9.6, cz + sign * 9.35, 19.2, 0.22, "#eee9dd");
      for (let i = 0; i < 13; i++) stripe(sign * 11.5 - 1.2, cz - 5.45 + i * 0.86, 2.4, 0.46, "#e5e2d4");
    }
  }
  for (const x of [-6.6, -2.3, 2.3, 6.6])
    for (const z of [-31, -1, 30]) {
      q.save();
      q.translate(x, z);
      q.rotate(x > 0 ? 0 : PI);
      q.fillStyle = "#d2dbda";
      q.fillRect(-0.13, -1, 0.26, 2.2);
      q.beginPath();
      q.moveTo(0, -2.1);
      q.lineTo(0.68, -0.6);
      q.lineTo(-0.68, -0.6);
      q.closePath();
      q.fill();
      q.restore();
    }
  for (let i = 0; i < 65000; i++) {
    q.fillStyle = rand() > 0.5 ? "#ffffff0c" : "#0a0c1315";
    q.fillRect(rand() * 112 - 56, rand() * 128 - 64, 0.1 + rand() * 0.2, 0.06 + rand() * 0.22);
  }
  return q.canvas;
}
