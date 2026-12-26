import { N, cellCentre, pointIndex, type Domain, type Frame } from "./runoff";
import type { LocalPoint } from "../types/twin";

export type Hit = { cell: number; building?: number };
export type Pick = (target: Hit) => void;
export interface Display {
  show(frame: Frame, inlets: number[], placing: boolean, difference: boolean, rain: number): void;
  zoom(multiplier: number): void;
  reset(): void;
  destroy(): void;
}

// A single quantitative legend for the plan and the 3D model. Values above
// the last stop keep the darkest colour. The inspector shows the exact depth.
const stops = [
  [0, 230, 232, 228],
  [0.01, 187, 227, 237],
  [0.05, 95, 205, 234],
  [0.1, 29, 159, 220],
  [0.2, 16, 91, 188],
  [0.3, 18, 57, 136],
];
const savings = [
  [0, 230, 232, 228],
  [0.03, 157, 229, 199],
  [0.06, 49, 182, 155],
  [0.09, 0, 103, 89],
];
export function depthColour(value: number, table = stops) {
  if (value <= 0) return table[0].slice(1);
  const j = table.findIndex((t) => value <= t[0]);
  if (j === -1) return table[table.length - 1].slice(1);
  const a = table[j - 1],
    b = table[j],
    t = (value - a[0]) / (b[0] - a[0]);
  return a.slice(1).map((v, k) => Math.round(v + t * (b[k + 1] - v)));
}
const lookup = Array.from({ length: 302 }, (_, i) => depthColour(i / 1000));
const changes = Array.from({ length: 302 }, (_, i) => depthColour(i / 1000, savings));
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(x, b));
export function paintWater(
  context: CanvasRenderingContext2D,
  raw: CanvasRenderingContext2D,
  f: Frame,
  domain: Domain,
  difference: boolean,
) {
  const colours = difference ? changes : lookup;
  const pixels = context.createImageData(N, N);
  const p = pixels.data;
  for (let i = 0; i < N * N; i++) {
    const [r, g, b] = colours[clamp(Math.round(f.depth[i] * 1000), 0, 301)];
    p[i * 4] = r;
    p[i * 4 + 1] = g;
    p[i * 4 + 2] = b;
    p[i * 4 + 3] = domain.blocked[i] ? 0 : Math.min(255, f.depth[i] * 16000);
  }
  raw.putImageData(pixels, 0, 0);
  const size = context.canvas.width;
  context.clearRect(0, 0, size, size);
  context.drawImage(raw.canvas, 0, 0, size, size);
  // Trace five-centimetre depth bands, or three-centimetre reduction bands.
  // Intersections are linear interpolants between measured cell centres.
  context.save();
  context.scale(size / N, size / N);
  context.translate(0.5, 0.5);
  const interval = difference ? 0.03 : 0.05;
  context.lineWidth = 0.115;
  context.strokeStyle = "rgba(255,255,255,.52)";
  context.beginPath();
  for (let y = 0; y < N - 1; y++)
    for (let x = 0; x < N - 1; x++) {
      const i = y * N + x;
      if (domain.blocked[i] || domain.blocked[i + 1] || domain.blocked[i + N] || domain.blocked[i + N + 1])
        continue;
      const a = f.depth[i],
        b = f.depth[i + 1],
        c = f.depth[i + N + 1],
        d = f.depth[i + N];
      const hi = Math.max(a, b, c, d);
      for (let v = interval * (Math.floor(Math.min(a, b, c, d) / interval) + 1); v <= hi; v += interval) {
        const hits: number[] = [];
        if (a >= v !== b >= v) hits.push(x + (v - a) / (b - a), y);
        if (b >= v !== c >= v) hits.push(x + 1, y + (v - b) / (c - b));
        if (c >= v !== d >= v) hits.push(x + (v - d) / (c - d), y + 1);
        if (d >= v !== a >= v) hits.push(x, y + (v - a) / (d - a));
        if (hits.length >= 4) {
          context.moveTo(hits[0], hits[1]);
          context.lineTo(hits[2], hits[3]);
        }
        if (hits.length === 8) {
          context.moveTo(hits[4], hits[5]);
          context.lineTo(hits[6], hits[7]);
        }
      }
    }
  context.stroke();
  context.restore();
}

export function layer(width: number) {
  const c = document.createElement("canvas");
  c.width = c.height = width;
  return c.getContext("2d", { willReadFrequently: true })!;
}
export function ring(c: CanvasRenderingContext2D, points: LocalPoint[]) {
  c.beginPath();
  points.forEach(({ x, z }, i) => (i ? c.lineTo(x, z) : c.moveTo(x, z)));
  c.closePath();
}

export function baseTexture(domain: Domain, size = 1024) {
  const c = layer(size);
  c.scale(size / N, size / N);
  c.translate(N / 2, N / 2);
  c.fillStyle = "#e1e3de";
  c.fillRect(-50, -50, 100, 100);
  // Contours at 5 cm intervals on the modelled relief, plus a 10 m grid.
  c.strokeStyle = "#a3b1b1";
  c.lineWidth = 0.075;
  for (let i = -50; i <= 50; i += 10) {
    c.beginPath();
    c.moveTo(-50, i);
    c.lineTo(50, i);
    c.moveTo(i, -50);
    c.lineTo(i, 50);
    c.stroke();
  }
  c.fillStyle = "#68827f27";
  for (let j = 1; j < N; j++)
    for (let i = 1; i < N; i++) {
      const k = j * N + i;
      if (
        Math.floor(domain.ground[k] * 20) !== Math.floor(domain.ground[k - 1] * 20) ||
        Math.floor(domain.ground[k] * 20) !== Math.floor(domain.ground[k - N] * 20)
      ) {
        c.fillRect(i - 50, j - 50, 0.24, 0.24);
      }
    }
  // A contact shadow grounds each footprint. No fabricated streets or parcels.
  c.save();
  c.shadowColor = "#23374299";
  c.shadowBlur = size * 0.025;
  for (const b of domain.buildings) {
    ring(c, b.footprint);
    c.fillStyle = "#829195";
    c.fill();
  }
  c.restore();
  return c.canvas;
}

export function planView(host: HTMLElement, grid: Domain, pick: Pick): Display {
  const canvas = document.createElement("canvas");
  host.appendChild(canvas);
  const c = canvas.getContext("2d")!,
    wet = layer(600),
    raw = layer(N),
    map = baseTexture(grid);
  let scale = 1,
    size = 0,
    width = 0,
    height = 0,
    zoom = 1,
    x = 0,
    y = 0;
  let frame: Frame | undefined,
    inlets: number[] = [],
    difference = false;
  let drag: { x: number; y: number; a: number; b: number } | null = null;
  function draw() {
    if (!frame) return;
    width = host.clientWidth;
    height = host.clientHeight;
    if (!width || !height) return;
    const dpr = Math.min(devicePixelRatio, 2);
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, width, height);
    size = Math.min(height * 0.91, width * 0.94) * zoom;
    scale = size / N;
    x = clamp(x, -Math.max(0, (size - width * 0.75) / 2), Math.max(0, (size - width * 0.75) / 2));
    y = clamp(y, -Math.max(0, (size - height * 0.75) / 2), Math.max(0, (size - height * 0.75) / 2));
    c.translate(width / 2 + x, height / 2 + y);
    c.scale(scale, scale);
    c.shadowColor = "#1a33473d";
    c.shadowBlur = 26;
    c.shadowOffsetY = 7;
    c.drawImage(map, -50, -50, 100, 100);
    c.shadowBlur = 0;
    c.shadowOffsetY = 0;
    paintWater(wet, raw, frame, grid, difference);
    c.drawImage(wet.canvas, -50, -50, 100, 100);
    grid.buildings.forEach((b) => {
      ring(c, b.footprint);
      c.shadowColor = "#14314155";
      c.shadowBlur = 6;
      c.shadowOffsetX = scale * 0.6;
      c.shadowOffsetY = scale * 0.9;
      c.fillStyle = b.role === "target" ? "#ef6c3b" : "#fefffa";
      c.fill();
      c.shadowBlur = 0;
      c.shadowOffsetX = c.shadowOffsetY = 0;
      c.strokeStyle = b.role === "target" ? "#8b411a" : "#76858b";
      c.lineWidth = 0.2;
      c.stroke();
    });
    for (const i of inlets) {
      const q = cellCentre(i);
      const extra = !grid.inlets.includes(i);
      c.beginPath();
      c.arc(q.x, q.z, Math.max(4 / scale, 0.85), 0, Math.PI * 2);
      c.fillStyle = extra ? "#ffcd45" : "#183655";
      c.fill();
      c.strokeStyle = extra ? "#39404b" : "white";
      c.lineWidth = 1.4 / scale;
      c.stroke();
    }
  }
  function point(e: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.x, y: e.clientY - rect.y };
  }
  canvas.onpointerdown = (e) => {
    const p = point(e);
    canvas.setPointerCapture(e.pointerId);
    drag = { ...p, a: x, b: y };
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    const p = point(e);
    if (Math.hypot(p.x - drag.x, p.y - drag.y) > 4) {
      x = drag.a + p.x - drag.x;
      y = drag.b + p.y - drag.y;
      draw();
    }
  };
  canvas.onpointercancel = () => {
    drag = null;
  };
  canvas.onpointerup = (e) => {
    if (!drag) return;
    const p = point(e),
      d = Math.hypot(p.x - drag.x, p.y - drag.y);
    drag = null;
    if (d > 4) return;
    const wx = (p.x - x - width / 2) / scale,
      wz = (p.y - y - height / 2) / scale;
    const cell = pointIndex(wx, wz);
    if (cell < 0) return;
    // Picking uses the same footprint geometry that was drawn.
    let building: number | undefined;
    grid.buildings.forEach((b, j) => {
      ring(c, b.footprint);
      if (
        c.isPointInPath(
          new DOMPoint(wx, wz).matrixTransform(c.getTransform()).x,
          new DOMPoint(wx, wz).matrixTransform(c.getTransform()).y,
        )
      )
        building = j;
    });
    pick({ cell, building });
  };
  const observer = new ResizeObserver(draw);
  observer.observe(host);
  return {
    show(f, inputs, placing, delta) {
      frame = f;
      difference = delta;
      inlets = inputs;
      canvas.style.cursor = placing ? "crosshair" : "pointer";
      draw();
    },
    zoom(factor) {
      zoom = clamp(zoom * factor, 0.8, 3.5);
      draw();
    },
    reset() {
      zoom = 1;
      x = 0;
      y = 0;
      draw();
    },
    destroy() {
      observer.disconnect();
      canvas.remove();
    },
  };
}
