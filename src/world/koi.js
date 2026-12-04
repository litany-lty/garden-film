// Koi under the pond's surface. The pond is an opaque surface that fakes transparency, so fish cannot simply sit in
// the scene: they are drawn from straight above into a small layer, and the water shader reads that layer at the
// fishes' depth along the refracted ray. They wobble with the ripples and fade with the water like anything else.
import * as THREE from "three";
import { mulberry } from "../core/engine.js";
import { POND, inPond, pondRect } from "./layout.js";

export const KOI_DEPTH = 0.3; // metres below the surface
const COUNT = 22;

/** A fish along +x (head at +x), unit length: a spindle with a tail fan and two pectoral fins. */
function koiGeometry() {
  const N = 14,
    R = 8,
    pos = [],
    idx = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N, // 0 tail .. 1 head
      x = t - 0.5;
    const r = 0.15 * Math.pow(Math.sin(Math.PI * (0.04 + 0.92 * t)), 0.7) * (0.5 + 0.5 * t);
    for (let j = 0; j < R; j++) {
      const a = (j / R) * Math.PI * 2;
      pos.push(x, Math.cos(a) * r * 0.8, Math.sin(a) * r);
    }
  }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < R; j++) {
      const a = i * R + j,
        b = i * R + ((j + 1) % R),
        c = a + R,
        d = b + R;
      idx.push(a, b, c, b, d, c);
    }
  const fin = (pts) => {
    const base = pos.length / 3;
    pts.forEach((p) => pos.push(...p));
    idx.push(base, base + 1, base + 2);
  };
  fin([
    [-0.46, 0, 0],
    [-0.74, 0, 0.14],
    [-0.74, 0, -0.14],
  ]);
  fin([
    [0.08, 0, 0.08],
    [-0.12, 0, 0.21],
    [-0.06, 0, 0.08],
  ]);
  fin([
    [0.08, 0, -0.08],
    [-0.12, 0, -0.21],
    [-0.06, 0, -0.08],
  ]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export function buildKoi(ctx) {
  const rect = pondRect();
  const rnd = mulberry(77);
  // each fish circles a point of its own on an ellipse that stays inside the pond
  const fish = [];
  while (fish.length < COUNT) {
    // the first few live in the west of the pond, where the bridge shot glides low over the water
    const west = fish.length < 9;
    const cx = POND.cx + (west ? -0.75 + rnd() * 0.65 : (rnd() - 0.5) * 1.3) * POND.rx,
      cz = POND.cz + (west ? -0.3 + rnd() * 1.05 : (rnd() - 0.5) * 1.3) * POND.rz;
    const a = 0.8 + rnd() * 2.2,
      b = 0.5 + rnd() * 1.4;
    let ok = true;
    for (let k = 0; k < 12 && ok; k++) {
      const th = (k / 12) * Math.PI * 2;
      if (!inPond(cx + Math.cos(th) * a, cz + Math.sin(th) * b, 0.8)) ok = false;
    }
    if (!ok) continue;
    fish.push({
      cx,
      cz,
      a,
      b,
      w: (rnd() < 0.5 ? -1 : 1) * (0.16 + rnd() * 0.22),
      ph: rnd() * 6.283,
      len: 0.45 + rnd() * 0.35,
      seed: rnd() * 50,
      red: rnd() < 0.78 ? 1 : 0,
      black: rnd() < 0.35 ? 1 : 0,
    });
  }
  const geo = koiGeometry();
  const aKoi = new Float32Array(COUNT * 4);
  fish.forEach((k, i) => aKoi.set([k.ph * 3.0, k.seed, k.red, k.black], i * 4));
  geo.setAttribute("aKoi", new THREE.InstancedBufferAttribute(aKoi, 4));
  const uniforms = { uTime: { value: 0 }, uPondRect: { value: rect } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aKoi; // tail-beat phase, pattern seed, red patches, black patches
      uniform float uTime; uniform vec4 uPondRect;
      varying vec3 vP; varying vec4 vKoi;
      void main(){
        vec3 p = position;
        float t = 0.5 - p.x; // 0 at the head, 1 at the tail root
        p.z += sin(p.x * 7.0 + uTime * 6.0 + aKoi.x) * 0.055 * t * (1.0 + t);
        vec4 wp = instanceMatrix * vec4(p, 1.0);
        vP = position; vKoi = aKoi;
        // straight into the layer: world xz -> clip space, no camera involved
        gl_Position = vec4((wp.xz - uPondRect.xy) * uPondRect.zw * 2.0 - 1.0, 0.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vP; varying vec4 vKoi;
      float kHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float kNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(kHash(i), kHash(i + vec2(1.0, 0.0)), f.x), mix(kHash(i + vec2(0.0, 1.0)), kHash(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main(){
        vec2 q = vec2(vP.x * 3.2 + vKoi.y, vP.z * 9.0 + vKoi.y * 1.7);
        float n = kNoise(q) * 0.65 + kNoise(q * 2.3) * 0.35;
        vec3 col = mix(vec3(0.86, 0.83, 0.76), vec3(0.86, 0.2, 0.05), smoothstep(0.46, 0.56, n) * vKoi.z);
        col = mix(col, vec3(0.03), smoothstep(0.6, 0.68, kNoise(q * 1.7 + 11.0)) * vKoi.w);
        // the back catches the light, the flanks fall away; the fins are thin and paler
        col *= mix(1.0, 0.7, smoothstep(0.03, 0.09, abs(vP.z)));
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const cam = new THREE.Camera();
  const rt = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, depthBuffer: false });
  const m = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    p = new THREE.Vector3(),
    sc = new THREE.Vector3(),
    up = new THREE.Vector3(0, 1, 0);
  /** Put every fish where it is at time t and draw the layer. */
  function update(t) {
    fish.forEach((k, i) => {
      const th = k.ph + k.w * t;
      const x = k.cx + Math.cos(th) * k.a,
        z = k.cz + Math.sin(th) * k.b;
      const vx = -Math.sin(th) * k.a * k.w,
        vz = Math.cos(th) * k.b * k.w;
      q.setFromAxisAngle(up, Math.atan2(-vz, vx));
      mesh.setMatrixAt(i, m.compose(p.set(x, 0, z), q, sc.setScalar(k.len)));
    });
    mesh.instanceMatrix.needsUpdate = true;
    uniforms.uTime.value = t;
    const r = ctx.engine.renderer,
      prev = r.getRenderTarget();
    r.setRenderTarget(rt);
    r.setClearColor(0x000000, 0);
    r.clear(true, false, false);
    r.render(scene, cam);
    r.setRenderTarget(prev);
  }
  return { layer: rt.texture, update };
}
