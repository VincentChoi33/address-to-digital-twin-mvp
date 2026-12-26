import { MINUTES, STORM, type Run } from "./runoff";
import type { Pair } from "./solve.worker";

export function drawChart(canvas: HTMLCanvasElement, runs: Pair, minute: number, locale: string) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const ctx = canvas.getContext("2d")!;
  const dpr = Math.min(window.devicePixelRatio, 2);
  canvas.width = w * dpr;
  canvas.height = h * dpr;
  ctx.scale(dpr, dpr);
  const high = Math.max(100, Math.ceil(Math.max(...runs.base.frames.map((f) => f.volume)) / 100) * 100);
  const X = (m: number) => 40 + ((w - 52) * m) / MINUTES;
  const Y = (v: number) => h - 23 - ((h - 36) * v) / high;
  ctx.fillStyle = "#eaf4fc";
  ctx.fillRect(X(0), Y(high), X(STORM) - X(0), Y(0) - Y(high));
  ctx.textAlign = "right";
  ctx.font = "500 10px Plex,monospace";
  for (const y of [0, high / 2, high]) {
    ctx.strokeStyle = "#d6e3ec";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(40, Y(y));
    ctx.lineTo(w - 12, Y(y));
    ctx.stroke();
    ctx.fillStyle = "#50687e";
    ctx.fillText(y + (y === high ? " m³" : ""), 36, Y(y) + 3);
  }
  ctx.textAlign = "center";
  for (const m of [0, 15, 30, 45, 60]) {
    ctx.textAlign = m === 60 ? "right" : "center";
    ctx.fillText(m + (m === 60 ? (locale === "ko" ? "분" : " min") : ""), X(m), h - 5);
  }
  const stroke = (run: Run, colour: string, pattern: number[]) => {
    ctx.beginPath();
    ctx.strokeStyle = colour;
    ctx.lineWidth = 2.35;
    ctx.lineJoin = "round";
    ctx.setLineDash(pattern);
    for (const f of run.frames) ctx.lineTo(X(f.minute), Y(f.volume));
    ctx.stroke();
  };
  stroke(runs.base, "#155fc4", []);
  stroke(runs.expanded, "#078574", [6, 3]);
  ctx.beginPath();
  ctx.strokeStyle = "#1b3852";
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  ctx.moveTo(X(minute), Y(high) - 3);
  ctx.lineTo(X(minute), Y(0) + 2);
  ctx.stroke();
  for (const key of ["base", "expanded"] as const) {
    ctx.beginPath();
    ctx.fillStyle = key === "base" ? "#155fc4" : "#078574";
    ctx.strokeStyle = "white";
    ctx.lineWidth = 1.5;
    ctx.arc(X(minute), Y(runs[key].frames[minute].volume), 4.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}
