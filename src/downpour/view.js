import * as T from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { city, terrainMesh } from "./city.js";
import { NX, NZ, ground, street, index, GATE, building, intakeCentre } from "./district";

import { surfaceOffset } from "./probe";
import { pavement } from "./pavement.js";
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

const tint = new T.Color(0x46677e);
const fieldVertex = `
attribute float floorY;
uniform sampler2D field;
uniform mat4 mirror;
varying vec4 mirrorPosition;
varying vec2 st;
varying vec3 world;
void main(){
  st=vec2(uv.x,1.-uv.y);
  vec3 p=position;
  p.y=floorY+texture2D(field,st).r*4.+.018;
  world=(modelMatrix*vec4(p,1.)).xyz;
  mirrorPosition=mirror*vec4(world,1.);
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}
`;
const fieldFragment = `
uniform sampler2D field;
uniform sampler2D reflected;
uniform sampler2D pavementMap;
uniform float time;
uniform float rainfall;

varying vec4 mirrorPosition;
varying vec2 st;
varying vec3 world;
float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
  q+=dot(q,q.yzx+19.19);
  return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
  vec2 a=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(a),hash(a+vec2(1,0)),f.x),mix(hash(a+vec2(0,1)),hash(a+1.),f.x),f.y);
}
float chop(vec2 p) {
  vec2 t=vec2(time*.11,time*.26);
  mat2 r=mat2(.80,.60,-.60,.80);
  float h=.51*noise(p-t);
  p=r*p*2.15;
  h+=.28*noise(p+t*1.4);
  #ifndef REDUCED_SHADING
  p=r*p*2.12;
  h+=.15*noise(p-t*1.75);
  h+=.06*noise(r*p*2.0+t*1.82);
  #endif
  return h;
}
vec2 detail(vec2 p,vec2 velocity){
  float a=fract(time*.39),b=fract(time*.39+.5);
  // Two periodic flow phases prevent the velocity warp from growing forever.
  vec2 u=(p-a*velocity*1.4)*vec2(.88,1.4);
  vec2 v=(p-b*velocity*1.4)*vec2(.88,1.4);
  vec2 gx=vec2(.072,0),gy=gx.yx;
  vec2 r1=vec2(chop(u+gx),chop(u+gy))-chop(u);
  vec2 r2=vec2(chop(v+gx),chop(v+gy))-chop(v);
  vec2 g=mix(r1,r2,abs(2.*a-1.));
  vec2 q=p*1.85;
  vec2 cell=floor(q);
  vec2 d=fract(q)-.5+.31*(vec2(hash(cell),hash(cell+17.))-.5);
  float phase=fract(time*2.1+hash(cell+6.)*8.);
  float radius=length(d)-.31*phase;
  float ring=sin(radius*85.)*(1.-smoothstep(0.,.094,abs(radius)))*(1.-phase);
  return g*8.0+rainfall*ring*normalize(d+.001)*.46;
}
void main(){
  vec4 values=texture2D(field,st);
  float depth=values.r*4.;
  if (depth<.003 || values.a<.3) discard;
  vec2 velocity=(values.gb*255.-128.)/14.;
  float speed=length(velocity);
  vec2 rip=detail(world.xz,velocity);
  vec3 viewDir=normalize(cameraPosition-world);
  vec3 N=normalize(vec3(rip.x*.19,1.,rip.y*.19));
  float fresnel=.1+.82*pow(1.-max(0.,dot(N,viewDir)),3.);
  vec2 projected=mirrorPosition.xy/mirrorPosition.w*.5+.5;
  vec2 offset=rip*vec2(.009,.019)*(1.+speed*.45);
  vec3 mirrorColor=texture2D(reflected,clamp(projected+offset,.002,.998)).rgb;
  vec3 pave=texture2D(pavementMap,vec2(st.x,1.-st.y)+rip*.0008).rgb;
  float deep=1.-exp(-3.9*depth);
  vec3 color=mix(pave*.72+vec3(.008,.025,.035),vec3(.012,.091,.105),deep);
  color=mix(color,mirrorColor*1.2,min(.84,.17+fresnel*.94));
  vec3 L=normalize(vec3(-.3,.49,-.80));
  float light=pow(max(0.,dot(reflect(-L,N),viewDir)),92.);
  color+=vec3(.50,.75,.98)*light*.095;
  // Advection-oriented streaks and compression foam. Sample velocity upstream
  // and downstream to identify converging fronts in the numerical field.
  vec2 stepUV=vec2(1./112.,1./128.);
  vec2 direction=velocity/max(.1,speed);
  float shear=dot(texture2D(field,st-direction*stepUV).gb-texture2D(field,st+direction*stepUV).gb,direction)*18.;
  float front=smoothstep(.3,2.0,shear);
  // Sample a stationary noise field along short local characteristics.
  // Rebase the advection pattern twice per cycle without a seam.
  float travel=fract(time*.38);
  float phase=fract(travel+.5);
  vec2 p1=world.xz-velocity*travel*1.3;
  vec2 p2=world.xz-velocity*phase*1.3;
  float f1=noise(p1*3.0)+.42*noise(p1*7.61);
  float f2=noise(p2*3.0)+.42*noise(p2*7.61);
  float lace=mix(f1,f2,abs(2.*travel-1.));
  float foam=(.68*front+.075*smoothstep(1.8,3.6,speed))*smoothstep(.72,1.18,lace);
  float edge=abs(abs(world.x)-9.87);
  foam+=.29*exp(-edge*1.4)*noise(world.xz*8.+time)*min(1.,speed);
  color+=vec3(.80,.96,1.)*foam;
  for(int side=0;side<2;side++){
    float x=side==0?-8.9:8.9;
    float spread=abs(world.x-x)+rip.x*1.2;
    float beam=exp(-abs(spread)*1.8)*(.3+.7*noise(world.xz*vec2(2.,7.)))*(.5+.5*cos(world.z*.27));
    color+=vec3(1.,.44,.11)*beam*1.28;
    float red=exp(-2.3*abs(world.x-(side==0?-3.1:6.9)+.7*rip.x))*(.65+.35*sin(world.z*.54));
    color+=vec3(1.,.028,.005)*red*.22*noise(world.xz*vec2(5.,11.));
  }
  float fog=1.-exp(-.000045*dot(world-cameraPosition,world-cameraPosition));
  gl_FragColor=vec4(mix(color,vec3(.15,.24,.34),fog),smoothstep(.002,.05,depth));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function sky(scene) {
  const sphere = new T.Mesh(
    new T.SphereGeometry(260, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 p;void main(){
      vec3 n=normalize(p);float edge=1.-smoothstep(-.05,.38,n.y);
      vec3 blue=mix(vec3(.008,.029,.077),vec3(.17,.31,.44),edge);
      blue+=vec3(.35,.22,.13)*pow(max(dot(n,normalize(vec3(-.4,.16,-1.))),0.),9.);
      gl_FragColor=vec4(blue,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  );
  scene.add(sphere);
  return sphere;
}
function barrier(root) {
  const gate = new T.Group();
  root.add(gate);
  const shape = new T.BoxGeometry();
  const mat = new Map();
  function panel(x, y, z, w, h, d, c) {
    if (!mat.has(c)) mat.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.55, metalness: 0.22 }));
    const o = new T.Mesh(shape, mat.get(c));
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    gate.add(o);
    return o;
  }
  panel(0, -0.69, 0, 20.2, 1.36, 0.42, 0xb74b1b);
  panel(0, -0.08, 0, 20.3, 0.16, 0.57, 0xffab25);
  for (let x = -9.6; x < 10; x += 1.6) {
    panel(x, -0.73, 0.262, 0.13, 1.18, 0.17, 0x39434c);
    const stripe = panel(x + 0.46, -0.52, 0.219, 0.54, 0.62, 0.016, 0xffedc4);
    stripe.rotation.z = -0.39;
  }
  gate.position.set(0, street(0, GATE), GATE);
  return gate;
}
function rainField(scene) {
  const n = 5600;
  const pos = new Float32Array(n * 6),
    offset = new Float32Array(2 * n);
  for (let i = 0; i < n; i++) {
    const x = ((i * 33.12377) % 92) - 46,
      z = ((i * 53.71931) % 110) - 62,
      y = (i * 23.717191) % 38;
    pos.set([x, y, z, x + 0.065, y, z + 0.03], i * 6);
    offset[2 * i + 1] = 0.69;
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(pos, 3));
  geo.setAttribute("lengthOffset", new T.BufferAttribute(offset, 1));
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { seconds: { value: 0 }, strength: { value: 1 } },
    vertexShader: `uniform float seconds;attribute float lengthOffset;varying float alpha;
      void main(){vec3 p=position;
      float y=mod(p.y-seconds*16.,38.);p.x+=.094*(y-p.y);p.y=y+lengthOffset;
      alpha=smoothstep(.5,2.,y)*(1.-smoothstep(25.,79.,length(cameraPosition-p)));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader: `uniform float strength;varying float alpha;
    void main(){gl_FragColor=vec4(.76,.89,1.,.22*strength*alpha);}`,
  });
  const rain = new T.LineSegments(geo, material);
  rain.frustumCulled = false;
  scene.add(rain);
  return rain;
}

function streamlines(scene) {
  const count = 560,
    seed = new Float32Array(count * 3),
    data = new Float32Array(count * 6);
  let seq = 2311;
  const rnd = () => {
    seq = (Math.imul(seq, 1664525) + 1013904223) >>> 0;
    return seq / 4294967296;
  };
  function spawn(i) {
    const x = (rnd() - 0.5) * (rnd() < 0.74 ? 19 : 80),
      z = rnd() * 86 - 55;
    seed.set([x, z, rnd() * 2], 3 * i);
  }
  for (let i = 0; i < count; i++) spawn(i);
  const geom = new T.BufferGeometry();
  const attr = new T.BufferAttribute(data, 3).setUsage(T.DynamicDrawUsage);
  geom.setAttribute("position", attr);
  const lines = new T.LineSegments(
    geom,
    new T.LineBasicMaterial({ color: 0xc6faff, transparent: true, opacity: 0.57, depthWrite: false }),
  );
  lines.frustumCulled = false;
  lines.renderOrder = 4;
  scene.add(lines);
  let previous = null;
  return (f, dt) => {
    if (!lines.visible || (!dt && f === previous)) return;
    previous = f;
    for (let j = 0; j < count; j++) {
      const k = 3 * j,
        q = 6 * j,
        x = seed[k],
        z = seed[k + 1],
        i = index(x, z) * 3;
      const h = f[i],
        u = f[i + 1],
        v = f[i + 2],
        vel = Math.hypot(u, v);
      if (
        Math.abs(x) > 52 ||
        Math.abs(z) > 60 ||
        !Number.isFinite(vel) ||
        h < 0.026 ||
        vel < 0.2 ||
        seed[k + 2] > 3
      ) {
        spawn(j);
        data.fill(0, q, q + 6);
        continue;
      }
      const y = ground(x, z) + h + 0.142;
      const stroke = 0.12 + 0.13 * Math.min(1, vel);
      data.set([x - stroke * u, y, z - stroke * v, x, y + 0.006, z], q);
      seed[k] += u * dt;
      seed[k + 1] += v * dt;
      seed[k + 2] += dt;
    }
    attr.needsUpdate = true;
  };
}

// Software renderers can spend most of a frame redrawing the same buildings.
// Keep their colour AND depth until the view changes. The moving water,
// rainfall, gate and flow tracers still use the normal 3D depth test.
function backgroundPass(gl, scene, camera, objects) {
  const stage = new T.WebGLRenderTarget(1, 1, {
    depthBuffer: true,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
    minFilter: T.LinearFilter,
    magFilter: T.LinearFilter,
  });
  const plate = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      depthFunc: T.AlwaysDepth,
      uniforms: { colour: { value: stage.texture }, distanceMap: { value: stage.depthTexture } },
      vertexShader: `varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `uniform sampler2D colour,distanceMap;
      varying vec2 st;
      void main(){
        gl_FragDepth=texture2D(distanceMap,st).x;
        gl_FragColor=texture2D(colour,st);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }),
  );
  plate.renderOrder = -100;
  plate.frustumCulled = false;
  scene.add(plate);
  return {
    draw() {
      const temporary = scene.children.filter((o) => o.visible && !objects.includes(o) && !o.isLight);
      temporary.forEach((o) => (o.visible = false));
      try {
        gl.setRenderTarget(stage);
        gl.render(scene, camera);
      } finally {
        gl.setRenderTarget(null);
        temporary.forEach((o) => (o.visible = true));
      }
    },
    render() {
      objects.forEach((o) => (o.visible = false));
      try {
        gl.render(scene, camera);
      } finally {
        objects.forEach((o) => (o.visible = true));
      }
    },
    resize() {
      stage.setSize(Math.ceil(gl.domElement.width * 1.3), Math.ceil(gl.domElement.height * 1.3));
    },
    dispose() {
      stage.dispose();
    },
  };
}

export function openCity(host, events) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", {
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  if (!context) throw Error("WebGL 2 unavailable");
  const gl = new T.WebGLRenderer({ canvas, context, antialias: true });
  const scene = new T.Scene(),
    cityLayer = new T.Group();
  gl.toneMapping = T.ACESFilmicToneMapping;
  gl.toneMappingExposure = 1.06;
  const ext = context.getExtension("WEBGL_debug_renderer_info");
  const software =
    !!ext &&
    /swiftshader|llvmpipe|software rasterizer/i.test(context.getParameter(ext.UNMASKED_RENDERER_WEBGL));
  if (software) host.classList.add("software");
  let density = 1,
    lastWidth = 0,
    slow = 0;
  scene.background = tint;
  scene.fog = new T.FogExp2(tint, 0.0158);
  const camera = new T.PerspectiveCamera(49, 1, 0.2, 480);
  const ctl = new OrbitControls(camera, canvas);
  ctl.enableDamping = true;
  ctl.dampingFactor = 0.12;
  ctl.minDistance = 10;
  ctl.maxDistance = 143;
  ctl.enablePan = false;
  ctl.minPolarAngle = 0.035;
  ctl.maxPolarAngle = 1.49;
  const ambient = new T.HemisphereLight(0xc1dcff, 0x8395a2, 1.44);
  const light = new T.DirectionalLight(0xb8d6ff, 1.53);
  light.position.set(-33, 85, -64);
  scene.add(ambient, light, cityLayer);
  const dome = sky(scene);
  city(cityLayer);
  const map = new T.CanvasTexture(pavement());
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const road = terrainMesh(map);
  scene.add(road);
  const gate = barrier(scene);
  const pixels = new Uint8Array(NX * NZ * 4);
  const dataTexture = new T.DataTexture(pixels, NX, NZ);
  dataTexture.minFilter = dataTexture.magFilter = T.LinearFilter;
  const reflection = new T.WebGLRenderTarget(780, 520, { depthBuffer: true });
  const mirrorCamera = new T.PerspectiveCamera();
  const groundPlane = new T.Mesh(
    new T.PlaneGeometry(600, 600),
    new T.MeshLambertMaterial({ color: 0x253249 }),
  );
  groundPlane.rotation.x = -Math.PI / 2;
  groundPlane.position.y = -0.95;
  scene.add(groundPlane);
  const uniforms = {
    field: { value: dataTexture },
    reflected: { value: reflection.texture },
    pavementMap: { value: map },
    time: { value: 0 },
    rainfall: { value: 1 },
    mirror: { value: new T.Matrix4() },
  };
  // Use the full 1 m simulation grid on software. Hardware subdivides
  // those same cells once more for smooth shading near the curbs.
  const geom = software ? new T.PlaneGeometry(NX, NZ, NX, NZ).rotateX(-Math.PI / 2) : road.geometry.clone();
  if (software) {
    const p = geom.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, ground(p.getX(i), p.getZ(i)));
  }
  const attr = geom.attributes.position;
  const heights = new Float32Array(attr.count);
  for (let i = 0; i < attr.count; i++) heights[i] = attr.getY(i);
  geom.setAttribute("floorY", new T.BufferAttribute(heights, 1));
  const water = new T.Mesh(
    geom,
    new T.ShaderMaterial({
      uniforms,
      vertexShader: fieldVertex,
      fragmentShader: software ? "#define REDUCED_SHADING 1\n" + fieldFragment : fieldFragment,
      transparent: true,
      depthWrite: false,
      side: T.FrontSide,
    }),
  );
  water.renderOrder = 1;
  scene.add(water);
  const rain = rainField(scene),
    flow = streamlines(scene);
  const layer = new T.Group();
  scene.add(layer);
  const haloGeom = new T.RingGeometry(1, 1.05, 48);
  const pumpRings = [0, 1, 2].map(() => {
    const r = new T.Mesh(
      haloGeom,
      new T.MeshBasicMaterial({ color: 0x45ffe6, side: T.DoubleSide, transparent: true, depthWrite: false }),
    );
    r.renderOrder = 4;
    r.rotation.x = -Math.PI / 2;
    layer.add(r);
    return r;
  });
  let pump = false,
    current,
    elapsed = 0,
    needsMirror = true,
    mode = "junction",
    disposed = false;
  ctl.addEventListener("change", () => {
    needsMirror = true;
  });
  const backdrop = software ? backgroundPass(gl, scene, camera, [cityLayer, dome, road, groundPlane]) : null;
  let drawn = null;
  const position = new T.Vector3();
  function setCamera(value) {
    mode = value;
    const mobile = host.clientWidth < 700;
    const target = mobile ? [0, 0.6, -9] : [-1, 0.05, -8];
    if (value === "street") {
      camera.position.set(3.4, 3.5, 6.7);
      ctl.target.set(-1.4, 2.35, -11);
      camera.fov = mobile ? 73 : 60;
    } else {
      camera.position.set(...(mobile ? [8.0, 17.8, 23.5] : [8.2, 13.8, 21.7]));
      ctl.target.set(...target);
      camera.fov = mobile ? 62 : 48;
    }
    camera.updateProjectionMatrix();
    ctl.update();
    needsMirror = true;
  }
  function mirror() {
    const level = 0.85;
    mirrorCamera.copy(camera, false);
    mirrorCamera.position.y = level * 2 - camera.position.y;
    mirrorCamera.up.set(0, -1, 0);
    const dest = ctl.target.clone();
    dest.y = 2 * level - dest.y;
    mirrorCamera.lookAt(dest);
    mirrorCamera.updateMatrixWorld();
    uniforms.mirror.value.multiplyMatrices(mirrorCamera.projectionMatrix, mirrorCamera.matrixWorldInverse);
    // Only the built geometry and sky belong in the reflected pass.
    const hidden = scene.children.filter(
      (o) =>
        o.visible && o !== cityLayer && o !== ambient && o !== light && o.geometry?.type !== "SphereGeometry",
    );
    hidden.forEach((o) => (o.visible = false));
    gl.setRenderTarget(reflection);
    gl.render(scene, mirrorCamera);
    gl.setRenderTarget(null);
    hidden.forEach((o) => (o.visible = true));
    needsMirror = false;
  }
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (w < 2 || h < 2) return;
    if (lastWidth !== w) {
      lastWidth = w;
      slow = 0;
      density = software ? Math.min(1, 850 / w) : Math.min(window.devicePixelRatio, w < 720 ? 1.48 : 1.3);
    }
    if (gl.getPixelRatio() !== density) gl.setPixelRatio(density);
    gl.setSize(w, h, false);
    backdrop?.resize();
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    reflection.setSize(Math.min(software ? 486 : 1024, w), Math.min(software ? 340 : 700, h));
    needsMirror = true;
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  host.appendChild(canvas);
  resize();
  setCamera(mode);
  function refresh(sample) {
    current = sample;
    pump = sample.pump;
    const f = sample.field;
    for (let i = 0; i < NX * NZ; i++) {
      pixels[i * 4] = clamp(Math.round(f[i * 3] * 63.75), 0, 255);
      pixels[i * 4 + 1] = clamp(Math.round(f[i * 3 + 1] * 14) + 128, 0, 255);
      pixels[i * 4 + 2] = clamp(Math.round(f[i * 3 + 2] * 14) + 128, 0, 255);
      pixels[i * 4 + 3] = f[i * 3] > 0 ? 255 : 0;
    }
    dataTexture.needsUpdate = true;
    gate.position.y = street(0, GATE) + sample.metrics.gate;
    gate.visible = sample.metrics.gate > 0.03;
  }
  function project(x, z, h = 0) {
    position.set(x, ground(x, z) + h, z).project(camera);
    return {
      x: ((position.x + 1) * host.clientWidth) / 2,
      y: ((1 - position.y) * host.clientHeight) / 2,
      visible: Math.abs(position.z) < 1,
    };
  }
  function render(dt, simDt) {
    if (disposed || !current) return;
    if (dt > 0.055) slow++;
    else slow = Math.max(0, slow - 1);
    if (slow > 9 && density > 0.72) {
      density = Math.max(0.72, density * 0.77);
      resize();
      slow = 0;
    }
    elapsed += dt;
    ctl.update();
    camera.updateMatrixWorld();
    if (!dt && !needsMirror && drawn === current) return;
    if (needsMirror) {
      mirror();
      backdrop?.draw();
    }
    drawn = current;
    const intensity = Math.min(1, current.rate / 165) * clamp((130 - current.time) / 40, 0, 1);
    uniforms.rainfall.value = intensity;
    uniforms.time.value = elapsed;
    rain.visible = intensity > 0.01;
    rain.material.uniforms.seconds.value = elapsed;
    rain.material.uniforms.strength.value = intensity;
    flow(current.field, simDt);
    pumpRings.forEach((o, i) => {
      o.visible = pump;
      const a = (elapsed * 0.56 + i / 3) % 1;
      const [x, z] = intakeCentre[current.intake];
      o.scale.setScalar(4.3 * (1 - a) + 0.4);
      o.position.set(x, current.field[index(x, z) * 3] + ground(x, z) + 0.11, z);
      o.material.opacity = 0.28 + 0.62 * a;
    });
    if (backdrop) backdrop.render();
    else gl.render(scene, camera);
  }
  const down = (e) => {
    if (e.isPrimary) pointer = [e.clientX, e.clientY];
    else pointer = null;
  };
  let pointer = null,
    probe = null;
  // Raycaster sees the undeformed plane unless we lift its vertices as the
  // water shader does. Rebuild the picking surface only on an actual tap.
  function pickPoint(ray) {
    probe ??= new T.Mesh(geom.clone(), water.material);
    const g = probe.geometry;
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, heights[i] + surfaceOffset(pixels, pos.getX(i), pos.getZ(i)));
    }
    g.computeBoundingSphere();
    const hit = ray.intersectObject(probe, false)[0];
    if (!hit) return null;
    if (gate.visible) {
      const block = ray.intersectObject(gate, true)[0];
      if (block && block.distance < hit.distance) return null;
    }
    return hit.point;
  }
  const pick = (e) => {
    if (!pointer || Math.hypot(e.clientX - pointer[0], e.clientY - pointer[1]) > 5) return;
    const b = canvas.getBoundingClientRect(),
      ray = new T.Raycaster();
    ray.setFromCamera(
      { x: ((e.clientX - b.left) * 2) / b.width - 1, y: 1 - ((e.clientY - b.top) * 2) / b.height },
      camera,
    );
    const q = pickPoint(ray);
    if (q && Math.abs(q.x) < NX / 2 && Math.abs(q.z) < NZ / 2 && !building(q.x, q.z))
      events.onPick(index(q.x, q.z));
    else events.onPick(-1);
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointerup", pick);
  canvas.addEventListener("webglcontextlost", events.onLost);
  return {
    refresh,
    render,
    project,
    setCamera,
    canvas,

    destroy() {
      disposed = true;
      ro.disconnect();
      ctl.dispose();
      canvas.removeEventListener("webglcontextlost", events.onLost);
      scene.traverse((m) => {
        m.geometry?.dispose();
        if (m.isInstancedMesh) m.dispose();
        m.material?.map?.dispose();
        m.material?.dispose();
      });
      probe?.geometry.dispose();
      dataTexture.dispose();
      reflection.dispose();
      backdrop?.dispose();
      gl.dispose();
      canvas.remove();
    },
  };
}
