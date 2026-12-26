import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { N, cellCentre, grade, pointIndex, type Domain } from "./runoff";
import { baseTexture, clamp, layer, paintWater, type Display, type Pick } from "./display";

const HALF = N / 2;
const angular = Math.PI / 2;

// An orthographic model built directly from the local metre coordinates.
// Architectural edges and facade strips are schematic, not survey information.
export function blockView(host: HTMLElement, grid: Domain, pick: Pick, onLost: () => void): Display {
  const target = document.createElement("canvas");
  const context = target.getContext("webgl2", { antialias: true, alpha: true, powerPreference: "low-power" });
  if (!context) throw new Error("WebGL2 unavailable");
  const gl = new T.WebGLRenderer({
    canvas: target,
    context,
    antialias: true,
    alpha: true,
    powerPreference: "low-power",
  });
  gl.setPixelRatio(Math.min(window.devicePixelRatio, 1.8));
  gl.shadowMap.enabled = true;
  gl.shadowMap.type = T.PCFSoftShadowMap;
  gl.shadowMap.autoUpdate = false;
  gl.shadowMap.needsUpdate = true;
  const canvas = gl.domElement;
  canvas.addEventListener("webglcontextlost", lost);
  function lost(event: Event) {
    event.preventDefault();
    onLost();
  }
  host.appendChild(canvas);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-80, 80, 55, -55, 1, 700);
  const orbit = new OrbitControls(camera, canvas);
  orbit.enablePan = false;
  orbit.enableDamping = false;
  orbit.rotateSpeed = 0.66;
  orbit.minZoom = 0.72;
  orbit.maxZoom = 3.3;
  orbit.minPolarAngle = 0.15;
  orbit.maxPolarAngle = 1.29;
  orbit.target.set(0, 1.8, 0);
  function place() {
    camera.position.set(77, 119, 137);
    camera.zoom = 1;
    camera.lookAt(orbit.target);
    camera.updateProjectionMatrix();
    orbit.update();
  }
  place();
  const sun = new T.DirectionalLight(0xfff5df, 2.35);
  sun.position.set(-54, 97, 35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -79, right: 79, top: 79, bottom: -79, near: 2, far: 260 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00035;
  sun.shadow.normalBias = 0.045;
  sun.shadow.radius = 3;
  scene.add(sun, new T.HemisphereLight(0xeff7ff, 0xb9cad9, 1.85));
  const group = new T.Group();
  scene.add(group);
  const cube = new T.BoxGeometry(1, 1, 1);
  const solid = (colour: number) => new T.MeshStandardMaterial({ color: colour, roughness: 0.9 });
  function box(w: number, h: number, d: number, cy: number, colour: number) {
    const mesh = new T.Mesh(cube, solid(colour));
    mesh.scale.set(w, h, d);
    mesh.position.y = cy;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  box(99.9, 1.25, 99.9, -2.28, 0x637d90);
  box(100, 0.18, 100, -1.59, 0xb4c3ca);
  box(100, 1.32, 100, -0.92, 0x8b9fab);
  const square = new T.PlaneGeometry(100, 100, 100, 100);
  square.rotateX(-angular);
  const pos = square.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, grade(pos.getX(i), pos.getZ(i)));
  square.computeVertexNormals();
  const landTexture = new T.CanvasTexture(baseTexture(grid, 1024));
  landTexture.colorSpace = T.SRGBColorSpace;
  landTexture.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
  const land = new T.Mesh(square, new T.MeshStandardMaterial({ map: landTexture, roughness: 0.95 }));
  land.receiveShadow = true;
  group.add(land);
  const rim: number[] = [];
  for (let n = -HALF; n < HALF; n++) {
    const edge = (x: number, z: number, u: number, v: number) => {
      const y0 = grade(x, z),
        y1 = grade(u, v);
      rim.push(x, y0, z, x, -0.27, z, u, y1, v, u, y1, v, x, -0.27, z, u, -0.27, v);
    };
    edge(n, -HALF, n + 1, -HALF);
    edge(n, HALF, n + 1, HALF);
    edge(HALF, n, HALF, n + 1);
    edge(-HALF, n, -HALF, n + 1);
  }
  const edgeGeo = new T.BufferGeometry();
  edgeGeo.setAttribute("position", new T.Float32BufferAttribute(rim, 3));
  edgeGeo.computeVertexNormals();
  const edgeMaterial = solid(0xbfcbd0);
  edgeMaterial.side = T.DoubleSide;
  group.add(new T.Mesh(edgeGeo, edgeMaterial));

  // One instanced draw for the massing details, including facade strips and parapets.
  const details: Array<[T.Matrix4, T.Color]> = [];
  const addDetail = (
    x: number,
    y: number,
    z: number,
    width: number,
    h: number,
    d: number,
    angle: number,
    colour: number,
  ) => {
    const m = new T.Matrix4().makeRotationY(angle);
    m.scale(new T.Vector3(width, h, d));
    m.setPosition(x, y, z);
    details.push([m, new T.Color(colour)]);
  };
  const buildings: T.Mesh[] = [];
  const edgeMat = new T.LineBasicMaterial({ color: 0x667c83, transparent: true, opacity: 0.29 });
  const roofPoint = new T.Vector3();
  for (const [index, f] of grid.buildings.entries()) {
    const pts = f.footprint.filter((p, j, all) => j < all.length - 1 || p.x !== all[0].x || p.z !== all[0].z);
    const hot = f.role === "target";
    const x = pts.reduce((sum, p) => sum + p.x, 0) / pts.length;
    const z = pts.reduce((sum, p) => sum + p.z, 0) / pts.length;
    const floor = grade(x, z),
      roof = floor + f.height_m;
    const shape = new T.Shape(pts.map((p) => new T.Vector2(p.x, -p.z)));
    const geo = new T.ExtrudeGeometry(shape, { depth: roof + 0.32, bevelEnabled: false, steps: 1 });
    geo.rotateX(-angular);
    geo.translate(0, -0.32, 0);
    const mesh = new T.Mesh(geo, [solid(hot ? 0xff9355 : 0xfffdfa), solid(hot ? 0xfb6435 : 0xe1e7e7)]);
    mesh.userData.index = index;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    buildings.push(mesh);
    group.add(mesh);
    group.add(new T.LineSegments(new T.EdgesGeometry(geo, 16), edgeMat));
    if (hot) roofPoint.set(x, roof + 0.5, z);
    const floors = Math.max(1, Math.round(f.height_m / 3.2));
    for (const [j, a] of pts.entries()) {
      const b = pts[(j + 1) % pts.length],
        dx = b.x - a.x,
        dz = b.z - a.z;
      const len = Math.hypot(dx, dz),
        rot = -Math.atan2(dz, dx);
      if (len < 0.2) continue;
      addDetail(
        a.x + dx / 2,
        roof + 0.16,
        a.z + dz / 2,
        len + 0.05,
        0.32,
        0.19,
        rot,
        hot ? 0xffbc88 : 0xf8f7f1,
      );
      if (len < 2.3) continue;
      const cols = Math.max(1, Math.floor(len / 2.55));
      for (let row = 0; row < floors; row++) {
        for (let col = 0; col < cols; col++) {
          const s = (col + 0.5) / cols;
          const cy = floor + ((row + 0.54) * f.height_m) / floors;
          const tone = (row + col + index) % 4;
          addDetail(
            a.x + dx * s,
            cy,
            a.z + dz * s,
            Math.min(1.58, (len / cols) * 0.57),
            1.29,
            0.085,
            rot,
            hot
              ? [0x983e2c, 0x833f37, 0xb04b30, 0xa84f38][tone]
              : [0x8297a1, 0x9bacb3, 0x8b9ca6, 0xa6b9bd][tone],
          );
        }
      }
    }
  }
  const units = new T.InstancedMesh(cube, solid(0xffffff), details.length);
  details.forEach(([m, c], i) => {
    units.setMatrixAt(i, m);
    units.setColorAt(i, c);
  });
  units.receiveShadow = true;
  group.add(units);

  const field = layer(700),
    raw = layer(N);
  const texture = new T.CanvasTexture(field.canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = T.LinearFilter;
  const surfaceGeo = square.clone();
  const surface = new T.Mesh(
    surfaceGeo,
    new T.MeshStandardMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      roughness: 0.45,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  surface.receiveShadow = true;
  group.add(surface);

  const outer = new T.CylinderGeometry(1, 1, 0.18, 28);
  const inner = new T.CylinderGeometry(0.7, 0.7, 0.2, 28);
  const dark = solid(0x102f49),
    white = solid(0xfffdf1),
    gold = solid(0xffca28);
  const drains = new T.Group();
  group.add(drains);
  // Only animate during an explicitly playing rain interval.
  const maxDrops = 950;
  const rainGeo = new T.BufferGeometry(),
    positions = new Float32Array(maxDrops * 6);
  const attribute = new T.BufferAttribute(positions, 3).setUsage(T.DynamicDrawUsage);
  rainGeo.setAttribute("position", attribute);
  const drops = new T.LineSegments(
    rainGeo,
    new T.LineBasicMaterial({ color: 0x539fc9, transparent: true, opacity: 0.43, depthWrite: false }),
  );
  drops.frustumCulled = false;
  drops.visible = false;
  scene.add(drops);
  let rainHandle = 0;
  function rainTick(t: number) {
    if (disposed || !drops.visible) return;
    for (let i = 0; i < rainGeo.drawRange.count / 2; i++) {
      const x = ((i * 73.519) % 99) - 49.5,
        z = ((i * 32.179) % 99) - 49.5;
      const y = 35 - ((t * 0.024 + i * 2.339) % 35);
      const k = i * 6;
      positions[k] = x;
      positions[k + 1] = y;
      positions[k + 2] = z;
      positions[k + 3] = x + 0.13;
      positions[k + 4] = y + 1.45;
      positions[k + 5] = z + 0.025;
    }
    attribute.needsUpdate = true;
    schedule();
    rainHandle = requestAnimationFrame(rainTick);
  }
  const tag = document.createElement("span");
  tag.className = "roof-tag";
  tag.setAttribute("aria-hidden", "true");
  host.appendChild(tag);
  const labelPos = new T.Vector3();
  const marker = new T.Mesh(
    new T.RingGeometry(0.84, 1.15, 24),
    new T.MeshBasicMaterial({ color: 0xfff37d, side: T.DoubleSide }),
  );
  marker.rotation.x = -angular;
  marker.visible = false;
  group.add(marker);
  let disposed = false,
    dirty = false,
    handle = 0;
  function draw() {
    if (disposed) return;
    dirty = false;
    gl.render(scene, camera);
    host.setAttribute("aria-busy", "false");
    const p = labelPos.copy(roofPoint).project(camera);
    tag.style.left = (1 + p.x) * 50 + "%";
    tag.style.top = (1 - p.y) * 50 + "%";
    tag.hidden = !buildings.length || Math.abs(p.x) > 0.9 || Math.abs(p.y) > 0.86;
  }
  function schedule() {
    if (!dirty && !disposed) {
      dirty = true;
      handle = requestAnimationFrame(draw);
    }
  }
  orbit.addEventListener("change", schedule);
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    const aspect = w / h;
    const span = Math.max(103, 149 / aspect);
    camera.left = (-span * aspect) / 2;
    camera.right = -camera.left;
    camera.top = span / 2;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    gl.setSize(w, h, false);
    schedule();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();
  const caster = new T.Raycaster(),
    point = new T.Vector2();
  let start: number[] | undefined;
  canvas.addEventListener("pointerdown", (e) => {
    start = e.isPrimary ? [e.clientX, e.clientY] : undefined;
  });
  canvas.addEventListener("pointerup", (e) => {
    if (!start || Math.hypot(start[0] - e.clientX, start[1] - e.clientY) > 4) return;
    start = undefined;
    const r = canvas.getBoundingClientRect();
    point.set(((e.clientX - r.left) * 2) / r.width - 1, 1 - ((e.clientY - r.top) * 2) / r.height);
    caster.setFromCamera(point, camera);
    const [hit] = caster.intersectObjects([land, ...buildings], false);
    if (!hit) return;
    const idx = pointIndex(hit.point.x, hit.point.z);
    if (idx < 0) return;
    marker.visible = hit.object === land;
    marker.position.set(hit.point.x, hit.point.y + 0.52, hit.point.z);
    schedule();
    pick({ cell: idx, building: hit.object.userData.index });
  });
  return {
    show(f, ids, placing, difference, rain) {
      const raining = rain > 0 && !matchMedia("(prefers-reduced-motion: reduce)").matches;
      rainGeo.setDrawRange(0, Math.round((maxDrops * rain) / 200) * 2);
      if (raining !== drops.visible) {
        drops.visible = raining;
        if (raining) rainHandle = requestAnimationFrame(rainTick);
        else cancelAnimationFrame(rainHandle);
      }
      canvas.style.cursor = placing ? "crosshair" : "grab";
      paintWater(field, raw, f, grid, difference);
      texture.needsUpdate = true;
      const attr = surfaceGeo.attributes.position;
      for (let i = 0; i < attr.count; i++) {
        const col = clamp(i % (N + 1), 0, N - 1),
          row = clamp(Math.floor(i / (N + 1)), 0, N - 1);
        attr.setY(i, pos.getY(i) + 0.008 + (difference ? 0 : f.depth[row * N + col]));
      }
      attr.needsUpdate = true;
      surfaceGeo.computeVertexNormals();
      if (drains.userData.ids !== ids) {
        drains.clear();
        drains.userData.ids = ids;
        for (const i of ids) {
          const p = cellCentre(i),
            extra = !grid.inlets.includes(i);
          const plate = new T.Mesh(outer, extra ? dark : white);
          const cap = new T.Mesh(inner, extra ? gold : dark);
          plate.position.set(p.x, grade(p.x, p.z) + 0.34, p.z);
          cap.position.copy(plate.position);
          cap.position.y += 0.04;
          drains.add(plate, cap);
        }
      }
      schedule();
    },
    zoom(f) {
      camera.zoom = clamp(camera.zoom * f, orbit.minZoom, orbit.maxZoom);
      camera.updateProjectionMatrix();
      schedule();
    },
    reset() {
      place();
      marker.visible = false;
      schedule();
    },
    destroy() {
      disposed = true;
      cancelAnimationFrame(handle);
      cancelAnimationFrame(rainHandle);
      canvas.removeEventListener("webglcontextlost", lost);
      ro.disconnect();
      orbit.dispose();
      tag.remove();
      const geometry = new Set<T.BufferGeometry>([outer, inner, cube]),
        mats = new Set<T.Material>([dark, white, gold]);
      scene.traverse((obj) => {
        if (obj instanceof T.Mesh || obj instanceof T.LineSegments) {
          geometry.add(obj.geometry);
          for (const m of Array.isArray(obj.material) ? obj.material : [obj.material]) mats.add(m);
        }
      });
      units.dispose();
      geometry.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
      landTexture.dispose();
      texture.dispose();
      sun.shadow.dispose();
      gl.dispose();
      gl.forceContextLoss();
      canvas.remove();
    },
  };
}
