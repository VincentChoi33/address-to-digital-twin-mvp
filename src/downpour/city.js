import * as T from "three";
import { NX, NZ, blocks, ground, street, roadX, roadZ, lot, GATE } from "./district";

const PI = Math.PI;
import { drawLayer, randomStream } from "./pavement.js";
function texture(ctx) {
  const t = new T.CanvasTexture(ctx.canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function terrainMesh(map) {
  const geometry = new T.PlaneGeometry(NX, NZ, NX * 2, NZ * 2);
  geometry.rotateX(-PI / 2);
  const v = geometry.attributes.position;
  for (let i = 0; i < v.count; i++) v.setY(i, ground(v.getX(i), v.getZ(i)));
  geometry.computeVertexNormals();
  const m = new T.Mesh(geometry, new T.MeshStandardMaterial({ map, roughness: 0.52, metalness: 0.19 }));
  m.receiveShadow = true;
  return m;
}

function batches(scene) {
  const list = new Map();
  const boxShape = new T.BoxGeometry(1, 1, 1),
    poleShape = new T.CylinderGeometry(0.5, 0.5, 1, 9);
  const treeShape = new T.IcosahedronGeometry(0.5, 2);
  const vv = treeShape.attributes.position;
  for (let i = 0; i < vv.count; i++) {
    const x = vv.getX(i),
      y = vv.getY(i),
      z = vv.getZ(i),
      s = 1 + 0.14 * Math.sin(29 * x + 15 * y + 31 * z) + 0.09 * Math.sin(z * 41 - y * 33);
    vv.setXYZ(i, s * x, s * y, s * z);
  }
  treeShape.computeVertexNormals();
  const lit = new T.MeshStandardMaterial({ roughness: 0.73, metalness: 0.14 });
  const unlit = new T.MeshBasicMaterial();
  const matrix = new T.Matrix4(),
    q = new T.Quaternion(),
    p = new T.Vector3(),
    s = new T.Vector3();
  function put(x, y, z, w, h, d, color, rot = 0, light = false, shape = boxShape, rx = 0, rz = 0) {
    const key = shape.id + "_" + light;
    if (!list.has(key)) list.set(key, { shape, mat: light ? unlit : lit, items: [] });
    q.setFromEuler(new T.Euler(rx, rot, rz, "YXZ"));
    matrix.compose(p.set(x, y, z), q, s.set(w, h, d));
    list.get(key).items.push([matrix.clone(), new T.Color(color)]);
  }
  return {
    box: put,
    post: (x, y, z, w, h, color) => put(x, y, z, w, h, w, color, 0, false, poleShape),
    bush: (x, y, z, w, h, d, color, rot) => put(x, y, z, w, h, d, color, rot, false, treeShape),
    wheel: (x, y, z, w, h, color, rot) => put(x, y, z, w, h, w, color, rot, false, poleShape, 0, PI / 2),
    finish() {
      for (const { shape, mat, items } of list.values()) {
        const mesh = new T.InstancedMesh(shape, mat, items.length);
        items.forEach(([m, c], i) => {
          mesh.setMatrixAt(i, m);
          mesh.setColorAt(i, c);
        });
        mesh.castShadow = mat === lit;
        mesh.receiveShadow = mat === lit;
        scene.add(mesh);
      }
    },
  };
}
function glowTexture() {
  const c = drawLayer(96, 96);
  const g = c.createRadialGradient(48, 48, 0, 48, 48, 48);
  g.addColorStop(0, "#ffffffff");
  g.addColorStop(0.12, "#ffffff98");
  g.addColorStop(0.4, "#ffffff30");
  g.addColorStop(1, "#ffffff00");
  c.fillStyle = g;
  c.fillRect(0, 0, 96, 96);
  return texture(c);
}
function shopAtlas() {
  const c = drawLayer(1024, 1024);
  const labels = [
    "한빛약국   +",
    "24  MART",
    "한강 세탁",
    "COFFEE",
    "정원 부동산",
    "서울 문구",
    "BAKERY",
    "온도 사진관",
    "NIGHT BUS",
    "신호 전기",
    "도시 서점",
    "차고   P",
    "도담 분식",
    "한길 안경",
    "STUDIO",
    "서림 상가",
  ];
  const bg = ["#176556", "#952e28", "#192b38", "#165083", "#ecd6a2", "#063f48", "#253347", "#4c2c36"];
  for (let i = 0; i < labels.length; i++) {
    const x = (i % 2) * 512,
      y = (i >> 1) * 128;
    c.fillStyle = bg[i % 8];
    c.fillRect(x, y, 512, 128);
    c.fillStyle = i % 8 === 4 ? "#292c31" : i % 3 === 1 ? "#ffe5a8" : "#d6f2ff";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.font = "bold 69px sans-serif";
    c.fillText(labels[i], x + 256, y + 68, 460);
    c.fillRect(x + 25, y + 111, 462, 2);
  }
  return texture(c);
}
export function city(scene) {
  const rand = randomStream(77137);
  const { box, post, bush, wheel, finish } = batches(scene);
  const glow = glowTexture(),
    mats = new Map();
  const signs = [],
    uvs = [];
  function halo(x, y, z, size, color, power = 0.5) {
    const kind = color + "-" + power;
    if (!mats.has(kind))
      mats.set(
        kind,
        new T.SpriteMaterial({
          map: glow,
          color,
          transparent: true,
          depthWrite: false,
          opacity: power,
          blending: T.AdditiveBlending,
        }),
      );
    const light = new T.Sprite(mats.get(kind));
    light.position.set(x, y, z);
    light.scale.set(size, size, 1);
    scene.add(light);
  }
  function signage(x, y, z, angle, w, h, id) {
    const co = Math.cos(angle),
      si = Math.sin(angle);
    const u = (id % 2) * 0.5,
      v = 1 - ((id >> 1) + 1) * 0.125;
    for (const [a, b] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      signs.push(x + (a - 0.5) * w * co, y + (b - 0.5) * h, z - (a - 0.5) * w * si);
      uvs.push(u + 0.002 + a * 0.496, v + 0.002 + b * 0.121);
    }
  }
  // Terrain-adjacent geometry is set back two metres from the kerb.
  let nextSign = 0;
  function building(x, z, w, d, h, detail = true) {
    const g = street(x, z);
    const wall = [0x516173, 0x67727b, 0x445268, 0x817674, 0x364554, 0x53606b][Math.floor(rand() * 6)];
    const floor = 3.15;
    const y = g + h;
    box(x, g + h / 2 - 0.45, z, w, h + 0.9, d, wall);
    box(x, y + 0.16, z, w + 0.22, 0.36, d + 0.22, 0x71808d);
    box(x, y + 0.38, z, w - 0.45, 0.12, d - 0.45, 0x354455);
    box(x - w * 0.17, y + 1.14, z + d * 0.12, w * 0.29, 1.58, d * 0.26, 0x5b6973);
    if (detail) {
      for (let j = 0; j < 3; j++) {
        const px = x + w * (0.02 + j * 0.12),
          pz = z - 0.27 * d;
        box(px, y + 0.81, pz, 1, 0.78, 1.4, 0x93a1a4);
        box(px, y + 1.22, pz, 0.65, 0.03, 1, 0x2a3841);
      }
      post(x + w * 0.2, y + 1.7, z + d * 0.2, 0.06, 2.96, 0x3f4850);
    }
    for (let side = 0; side < 4; side++) {
      const angle = (side * PI) / 2,
        co = Math.cos(angle),
        si = Math.sin(angle);
      const length = side % 2 ? d : w,
        depth = side % 2 ? w : d;
      // Skip outside faces on the distant skyline.
      if (!detail && si * x + co * z > 0) continue;
      const px = x + si * (depth / 2 + 0.035),
        pz = z + co * (depth / 2 + 0.035);
      const cols = Math.max(2, Math.floor(length / (detail ? 2.25 : 3.7)));
      const step = length / cols;
      for (let row = 0; row < Math.floor((h - 1) / floor); row++) {
        const wy = g + row * floor + 1.85;
        const band = row === 0 && detail;
        if (detail) box(px, wy - 1.1, pz, length, 0.14, 0.19, 0x2b3b4b, angle);
        for (let i = 0; i < cols; i++) {
          const dx = step * (0.5 + i) - length / 2;
          const glass = rand(),
            on = band || glass > 0.67;
          const rgb = on
            ? glass > 0.83
              ? 0xffdb93
              : glass > 0.7
                ? 0xffb057
                : band
                  ? 0x7fa2b8
                  : 0xb2d5f1
            : 0x162433;
          const cx = px + dx * co,
            cz = pz - dx * si;
          box(cx, wy, cz, step * (band ? 0.9 : 0.69), band ? 2.35 : 1.55, 0.09, rgb, angle, on);
          if (detail) {
            box(cx + si * 0.05, wy, cz + co * 0.05, 0.065, band ? 2.38 : 1.57, 0.06, 0x193340, angle);
            if (i % 3 === 1 && row % 3 === 1)
              box(cx + si * 0.25, wy - 0.75, cz + co * 0.25, step * 0.9, 0.53, 0.52, 0x4e5a61, angle);
          }
        }
      }
      if (detail) {
        // Split larger facades into bays, with exposed columns and a canopy.
        for (let j = 0; j <= cols; j++) {
          const off = (j / cols - 0.5) * length;
          const facadeDepth = j % 3 === 0 ? 0.24 : 0.09;
          box(
            px + off * co + si * 0.06,
            g + h * 0.51,
            pz - off * si + co * 0.06,
            facadeDepth,
            h,
            0.17,
            0x8194a0,
            angle,
          );
        }
        for (let j = 0; j < cols; j++) {
          const off = ((j + 0.5) / cols - 0.5) * length;
          for (let layer = 0; layer < 3; layer++) {
            const px2 = px + off * co + si * 0.1,
              pz2 = pz - off * si + co * 0.1;
            box(px2, g + 0.5 + layer * 0.6, pz2, step * 0.87, 0.1, 0.05, 0x283c47, angle);
          }
        }
        const awningY = g + 3.13;
        box(px + 0.5 * si, awningY, pz + 0.5 * co, length + 0.05, 0.18, 1.28, 0x253645, angle);
        box(
          px + 1.08 * si,
          awningY + 0.07,
          pz + 1.08 * co,
          length,
          0.065,
          0.1,
          rand() > 0.6 ? 0xffb057 : 0xd2eafa,
          angle,
          true,
        );
        const count = Math.max(1, Math.floor(length / 6.5));
        for (let i = 0; i < count; i++) {
          const xx = ((i + 0.5) * length) / count - length / 2;
          signage(
            px + si * 0.17 + co * xx,
            awningY + 0.58,
            pz + co * 0.17 - si * xx,
            angle,
            length / count - 0.3,
            0.95,
            nextSign++ % 16,
          );
        }
      }
    }
  }
  for (const b of blocks) {
    const { left: l, right: r, south: s, north: n } = b;
    const x = (l + r) / 2,
      z = (s + n) / 2,
      near = Math.abs(x) < 34 && z < 23 && z > -52;
    const height = near ? (z < -20 ? 13 + rand() * 8 : 7.8 + rand() * 5) : 11 + rand() * 18;
    building(x, z, r - l - 4, s - n - 4, height, near);
    // Raised walkway, tactile paving, trees and bollards.

    for (let k = l + 1.5; k < r - 1; k += 3.4) {
      if (!near) continue;
      for (const z0 of [n + 0.65, s - 0.65]) {
        const y = street(k, z0);
        post(k, y + 0.45, z0, 0.12, 1.1, 0x2b3a44);
        box(k, y + 0.84, z0, 0.15, 0.1, 0.15, 0xffc576, 0, true);
      }
    }
    for (const xo of [l + 1.05, r - 1.05]) {
      for (const zo of [n + 2, s - 2]) {
        const level = street(xo, zo);
        if (rand() < 0.27) continue;
        post(xo, level + 1.63, zo, 0.21, 3.72, 0x534035);
        for (let m = 0; m < 5; m++)
          bush(
            xo + rand() * 1.42 - 0.7,
            level + 3.4 + rand() * 1.8,
            zo + rand() * 1.5 - 0.75,
            2 + rand(),
            2.6,
            2.2,
            rand() < 0.46 ? 0x2f614f : 0x325446,
            rand() * 3,
          );
      }
    }
  }
  for (let i = 0; i < 38; i++) {
    const side = i % 3,
      x = side === 0 ? (rand() - 0.5) * 155 : (side === 1 ? -1 : 1) * (68 + rand() * 23);
    const z = side === 0 ? -75 - rand() * 32 : (rand() - 0.62) * 140;
    building(x, z, 9 + rand() * 11, 10 + rand() * 10, 16 + rand() * 34, false);
  }
  // Street furniture, service cabinets, pedestrian rails and curbside boxes.
  for (const sign of [-1, 1]) {
    for (const z of [-29, -6, 4, 24]) {
      const x = sign * 11,
        level = street(x, z) + 0.21;
      box(x, level + 0.69, z, 0.79, 1.38, 0.95, 0x293d47);
      box(x, level + 1.4, z, 0.89, 0.1, 1.04, 0x6b848d);
      for (let h = 0; h < 5; h++) box(x - sign * 0.4, level + 0.89 + h * 0.08, z, 0.04, 0.034, 0.5, 0x0e2833);
      box(x - sign * 0.4, level + 0.68, z, 0.028, 0.11, 0.49, 0xe1ac38, 0, true);
    }
    for (const z of [-32, -4, 5]) {
      const x = sign * 10.18,
        level = street(x, z);
      for (let j = -2; j <= 2; j++) post(x, level + 0.59, z + j * 1.54, 0.072, 1.16, 0x8b9396);
      for (let j = 0; j < 3; j++) box(x, level + 0.49 + j * 0.3, z, 0.09, 0.09, 6.18, 0x667983);
    }
  }
  // Static vehicles establish scale. The water model does not include their displacement.
  function van(x, z, rot, color, bus = false) {
    const y = ground(x, z),
      c = Math.cos(rot),
      s = Math.sin(rot);
    const pos = (xx, zz) => [x + c * xx + s * zz, z - s * xx + c * zz];
    function part(xx, yy, zz, w, h, d, paint, lit = false) {
      const [a, b] = pos(xx, zz);
      box(a, y + yy, b, w, h, d, paint, rot, lit);
    }
    const length = bus ? 8.7 : 4.2,
      H = bus ? 2.95 : 1.67,
      W = bus ? 2.35 : 1.82;
    part(0, 0.69, 0, W, 0.73, length, color);
    part(0, (H + 1) / 2, -0.18, W - 0.12, H - 1, length * (bus ? 0.95 : 0.64), 0x142634);
    part(0, H, -0.18, W - 0.06, 0.16, length * (bus ? 0.97 : 0.66), color);
    for (let i = 0; i < (bus ? 8 : 2); i++)
      part(
        0,
        (H + 1) / 2,
        (i / (bus ? 7 : 1) - 0.5) * length * (bus ? 0.83 : 0.43) - 0.18,
        W - 0.05,
        H - 1,
        0.102,
        color,
      );
    part(0, 0.5, length / 2, 0.89, 0.21, 0.045, 0xb6b5a7);
    part(0, 0.52, -length / 2, 0.89, 0.18, 0.045, 0xb4b39e);
    part(0, 0.3, 0, W * 0.95, 0.15, length + 0.04, 0x16252e);
    part(0, 0.83, length / 2, 0.97, 0.19, 0.05, 0x121e25);
    for (const sign of [-1, 1]) {
      part(sign * W * 0.54, 1.18, 0.91, 0.23, 0.17, 0.28, color);
      for (const end of [-1, 1]) {
        const [a, b] = pos(sign * (W / 2 - 0.08), end * length * 0.34);
        wheel(a, y + 0.39, b, 0.79, 0.27, 0x14191f, rot);
        part(
          sign * W * 0.32,
          0.81,
          end * length * 0.5,
          0.38,
          0.17,
          0.17,
          end === 1 ? 0xffeab4 : 0xff3424,
          true,
        );
      }
    }
  }
  van(-6.2, -30, 0.02, 0xe5b14c);
  van(-6.3, -35, 0, 0x6e808e);
  van(7.2, -26, PI, 0xb1c5ca);
  van(17, -19, PI / 2, 0x468297, true);
  van(-17, -18.7, -PI / 2, 0xf6faf6);
  van(-26, 18, PI / 2, 0xdba75f);
  van(28, 12.9, -PI / 2, 0x526c82);
  van(-35, -9, 0, 0xb64737);
  van(-35, 7, 0, 0x41728b, true);
  // Street lamps cast visible pools, and their image is reflected in the water.
  for (const x of [-10.7, 10.7])
    for (const z of [-55, -35, -23, -8, 7, 23, 36, 54]) {
      const sign = Math.sign(x),
        h = street(x, z) + 6.1,
        X = x - sign * 1.8;
      post(x, h - 3.06, z, 0.14, 6.5, 0x293a42);
      box(x - sign * 0.93, h, z, 2, 0.105, 0.13, 0x304050);
      box(X, h - 0.03, z, 0.54, 0.14, 0.82, 0xffc576, 0, true);
      halo(X, h - 0.1, z, 4.1, 0xffbb66, 0.88);
      if (z >= -35 && z <= 7) box(x - sign * 0.1, h - 1.45, z, 0.12, 1.7, 0.72, 0x03787c, 0, true);
    }
  for (const z of [-23, -9, 9, 23]) {
    const sign = z < 0 ? -1 : 1,
      x = sign * 10.73,
      y = street(x, z);
    post(x, y + 3.01, z, 0.2, 6.2, 0x435161);
    box(x * 0.56, y + 5.7, z, 9.8, 0.14, 0.18, 0x353d49);
    for (const lane of [2.8, 7.1]) {
      box(sign * lane, y + 5.25, z, 1.4, 0.54, 0.41, 0x121a20);
      for (let i = -1; i < 2; i++) {
        box(
          sign * lane + 0.42 * i,
          y + 5.27,
          z + 0.24,
          0.27,
          0.27,
          0.09,
          i === -1 ? 0xff391b : 0x273541,
          0,
          i === -1,
        );
        box(sign * lane + 0.42 * i, y + 5.45, z + 0.32, 0.34, 0.046, 0.34, 0x14202a);
      }
      halo(sign * lane - 0.43, y + 5.27, z + 0.28, 1.9, 0xff4117, 0.95);
    }
  }
  for (const x of [-10.34, 10.34]) {
    const y = street(x, GATE);
    box(x, y + 1.75, GATE, 0.75, 3.6, 0.8, 0x3f4e54);
    for (let i = 0; i < 4; i++) box(x, y + 0.5 + i * 0.74, GATE, 0.77, 0.33, 0.82, 0xf9aa35, 0, true);
    box(x, y + 3.68, GATE, 0.53, 0.26, 0.52, 0xff882b, 0, true);
    halo(x, y + 3.75, GATE, 2.1, 0xff8124, 0.7);
  }
  // Tall illuminated corner signs and downlights.
  for (const direction of [-1, 1])
    for (let z of [-25, -7, 6]) {
      const x = direction * 11.88,
        y = street(x, z) + 6.6;
      const glowColor = (z === -7 && direction === 1) || (z === 6 && direction === -1) ? 0x11dee9 : 0xff8134;
      box(x - direction * 0.53, y, z, 0.93, 3.8, 0.32, 0x132b3a);
      box(x - direction * 0.53, y, z + 0.17, 0.82, 3.69, 0.035, glowColor, 0, true);
      for (let k = 0; k < 6; k++)
        box(x - direction * 0.53, y + 1.34 - k * 0.51, z + 0.2, 0.56, 0.09, 0.029, 0x142839);
      halo(x - direction * 0.53, y, z + 0.33, 6, glowColor, 0.42);
      for (let k = 0; k < 3; k++) {
        const px = x - direction * 0.9,
          pz = z - k * 0.86;
        const y0 = ground(px, pz);
        box(px, y0 + 0.42, pz, 0.49, 0.89, 0.72, 0x223546);
        box(px, y0 + 0.85, pz, 0.51, 0.09, 0.74, 0xe9b14d, 0, true);
      }
    }
  const geom = new T.BufferGeometry();
  geom.setAttribute("position", new T.Float32BufferAttribute(signs, 3));
  geom.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
  const signMesh = new T.Mesh(geom, new T.MeshBasicMaterial({ map: shopAtlas(), side: T.DoubleSide }));
  scene.add(signMesh);
  finish();
}
