import { NX, NZ, blocks, index, GATE, building, intakeCentre } from "./district";
import { pavement } from "./pavement.js";

const clamp = (v, max = 1) => Math.max(0, Math.min(v, max));
const blend = (a, b, t) => a.map((k, i) => k + (b[i] - k) * t);

// Both the difference and the depth view use the same cell centres, cell
// areas and timestamp as the solver. No reprojection from the 3D image.
export function overhead(host, { onPick }) {
  const canvas = document.createElement("canvas");
  canvas.className = "plan-view";
  const ctx = canvas.getContext("2d");
  const road = pavement(),
    base = road.getContext("2d");
  base.save();
  base.resetTransform();
  base.fillStyle = "rgba(4,18,30,.57)";
  base.fillRect(0, 0, road.width, road.height);
  base.restore();
  // Fixed block footprints, sunlit perimeter and roof equipment.
  for (const b of blocks) {
    const x = b.left + 2,
      z = b.north + 2,
      w = b.right - b.left - 4,
      h = b.south - b.north - 4;
    base.fillStyle = "#031321b0";
    base.fillRect(x + 0.85, z + 1.15, w, h);
    base.fillStyle = "#8298a6";
    base.fillRect(x, z, w, h);
    base.fillStyle = "#465b69";
    base.fillRect(x + 0.16, z + 0.27, w - 0.29, h - 0.4);
    base.fillStyle = "#253d50";
    base.fillRect(x + 0.57, z + 0.57, w - 1.14, h - 1.14);
    base.fillStyle = "#344e60";
    base.fillRect(x + 0.85, z + 0.92, w - 1.68, h - 1.54);
    base.fillStyle = "#556e7b";
    base.fillRect(x + 1.35, z + 1.4, Math.min(w * 0.33, 4), Math.min(h * 0.36, 3.2));
    for (let i = 0; i < 2; i++) {
      const cx = x + w - 1.96 - 2.12 * i,
        cz = z + h - 2.05;
      base.fillStyle = "#132939";
      base.fillRect(cx - 0.9, cz - 0.9, 1.8, 1.8);
      base.strokeStyle = "#6e838e";
      base.lineWidth = 0.16;
      base.beginPath();
      base.arc(cx, cz, 0.58, 0, 2 * Math.PI);
      base.stroke();
    }
  }
  const layer = document.createElement("canvas");
  layer.width = NX;
  layer.height = NZ;
  const paint = layer.getContext("2d"),
    image = paint.createImageData(NX, NZ);
  let size = 1,
    x0 = 0,
    y0 = 0,
    current,
    phase = 0,
    difference = false,
    dirty = true;
  const position = (x, z) => ({ x: x0 + x * size, y: y0 + z * size, visible: true });
  function raster() {
    const f = current.field,
      r = current.referenceField;
    for (let i = 0; i < NX * NZ; i++) {
      const depth = f[3 * i];
      let rgb, alpha;
      if (difference && r) {
        const d = depth - r[3 * i];
        rgb = d < 0 ? [45, 224, 222] : [255, 135, 58];
        alpha = 0.93 * clamp(Math.sqrt(Math.abs(d) / 0.85));
      } else {
        rgb =
          depth < 0.7
            ? blend([62, 238, 224], [25, 126, 217], depth / 0.7)
            : blend([25, 126, 217], [157, 93, 238], clamp((depth - 0.7) / 0.8));
        alpha = 0.89 * clamp(Math.sqrt(depth / 0.08));
      }
      image.data.set(rgb, 4 * i);
      image.data[4 * i + 3] = alpha * 255;
    }
    paint.putImageData(image, 0, 0);
    dirty = false;
  }
  function render(dt) {
    if (!current) return;
    phase += dt;
    const w = host.clientWidth,
      h = host.clientHeight,
      r = Math.min(devicePixelRatio, 2);
    const a = Math.round(w * r),
      b = Math.round(h * r);
    if (canvas.width !== a || canvas.height !== b) {
      canvas.width = a;
      canvas.height = b;
    }
    const narrow = w < 816 && w < h,
      landscape = h < 540 && w > h;
    size = narrow
      ? Math.min(w / 90, h / 95)
      : Math.min(w / 117, h / 85, landscape ? (w * 0.53 - 209) / 36.5 : (w * 0.53 - 249) / 36.5);
    size = Math.max(1.1, size);
    x0 = w * (narrow ? 0.37 : 0.47);
    y0 = h * (narrow ? 0.56 : landscape ? 0.5 : 0.46);
    const f = current.field;
    ctx.setTransform(r * size, 0, 0, r * size, r * x0, r * y0);
    ctx.fillStyle = "#0a1b2a";
    ctx.fillRect(-w / size, -h / size, (2 * w) / size, (2 * h) / size);
    ctx.lineWidth = 0.5 / size;
    ctx.strokeStyle = "#63869642";
    ctx.beginPath();
    for (let x = -250; x < 250; x += 10) {
      ctx.moveTo(x, -210);
      ctx.lineTo(x, 210);
      ctx.moveTo(-250, x);
      ctx.lineTo(250, x);
    }
    ctx.stroke();
    ctx.drawImage(road, -NX / 2, -NZ / 2, NX, NZ);
    if (dirty) raster();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(layer, -NX / 2, -NZ / 2, NX, NZ);
    ctx.imageSmoothingEnabled = true;
    ctx.strokeStyle = "#eafaffb8";
    ctx.lineWidth = 1.2 / size;
    ctx.beginPath();
    for (let x = -52; x < 53; x += 3.1)
      for (let z = -58; z < 61; z += 3.5) {
        const i = index(x, z) * 3,
          u = f[i + 1],
          v = f[i + 2],
          speed = Math.hypot(u, v);
        if (f[i] < 0.04 || speed < 0.18) continue;
        const p = (phase * 0.69 + Math.abs(x * 3.13 + z * 4.62)) % 1;
        const a = x + u * p,
          b = z + v * p,
          s = Math.min(0.42, 0.74 / speed);
        ctx.moveTo(a - u * s, b - v * s);
        ctx.lineTo(a, b);
        if (size > 5 && speed > 1) {
          ctx.lineTo(a - 0.38 * s * (u + v), b - 0.38 * s * (v - u));
          ctx.moveTo(a, b);
          ctx.lineTo(a - 0.38 * s * (u - v), b - 0.38 * s * (v + u));
        }
      }
    ctx.stroke();
    const raised = current.metrics.gate;
    ctx.fillStyle = raised > 0 ? "#ffc060" : "#c3c6b9";
    for (let x = -10; x < 10; x += 1.25)
      ctx.fillRect(x, GATE - 0.14, raised > 0 ? 1.25 : 0.61, 0.21 + 0.42 * raised);
    if (current.pump) {
      const [x, z] = intakeCentre[current.intake];
      for (let i = 0; i < 2; i++) {
        const alpha = (phase * 0.55 + i * 0.5) % 1;
        ctx.strokeStyle = `rgba(244,255,255,${1 - alpha})`;
        ctx.lineWidth = 1.8 / size;
        ctx.beginPath();
        ctx.arc(x, z, 2 + alpha * 7, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  canvas.onclick = (e) => {
    const x = (e.offsetX - x0) / size,
      z = (e.offsetY - y0) / size;
    onPick(Math.abs(x) < NX / 2 && Math.abs(z) < NZ / 2 && !building(x, z) ? index(x, z) : -1);
  };
  return {
    canvas,
    refresh(s) {
      current = s;
      dirty = true;
    },
    render,
    project: position,
    layer(change) {
      if (difference !== change) dirty = true;
      difference = change;
    },
    destroy() {
      canvas.remove();
    },
  };
}
