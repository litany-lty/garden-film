// Bamboo: culms with nodes, branches and leaves, grown in code and moved by one wind function.
import * as THREE from "three";
import { patch, makeDepth, mulberry } from "../core/engine.js";
import { tube, mergeGeometries } from "./layout.js";
import { SEASON_PARS, leafKeep, leafTint } from "./season.js";

export const WIND_PARS = /* glsl */ `
attribute vec3 aWind; // x: height along the culm (0..1), y: phase, z: flutter
vec3 gardenWind(vec3 wp, vec3 aw){
  // gusts travel along the wind across the whole garden; each plant adds a little of its own
  float travel = dot(wp.xz, normalize(uWind.xy)) * 0.21 - uTime * 1.05;
  float gust = 0.55 + 0.32 * sin(travel) + 0.13 * sin(travel * 2.7 + aw.y) + 0.1 * sin(uTime * 2.3 + aw.y * 1.7);
  float amp = uWind.z * aw.x * aw.x * 0.26;
  vec3 d = vec3(uWind.x, 0.0, uWind.y) * amp * gust;
  d.y -= amp * amp * 0.5;
  d.y += aw.z * uWind.z * (0.010 * sin(uTime * 6.3 + aw.y * 31.0 + wp.x * 9.0) + 0.005 * sin(uTime * 11.0 + wp.z * 13.0));
  return d;
}`;
const WIND_MOVE = /* glsl */ `
{
  vec4 wpw = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wpw = instanceMatrix * wpw;
  #endif
  wpw = modelMatrix * wpw;
  wpw.xyz += gardenWind(wpw.xyz, aWind);
  mvPosition = viewMatrix * wpw;
  gl_Position = projectionMatrix * mvPosition;
`;
export const WIND_WORLD = WIND_MOVE + /* glsl */ `
  #if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
    worldPosition = wpw;
  #endif
}`;
export const WIND_DEPTH = WIND_MOVE + /* glsl */ `}`;

const Y = new THREE.Vector3(0, 1, 0);

export function leafGeometry() {
  const ts = [0, 0.3, 0.7, 1.0];
  const ws = [0.0, 1.0, 0.8, 0.0];
  const pos = [];
  const idx = [];
  for (let i = 0; i < ts.length; i++) {
    const w = ws[i] * 0.5;
    pos.push(-w, ts[i], w * 0.25, w, ts[i], w * 0.25);
  }
  for (let i = 0; i < ts.length - 1; i++) {
    const a = i * 2,
      b = a + 2;
    idx.push(a, a + 1, b + 1, a, b + 1, b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function culm(out, rnd, x, z, h, leafStart, leafEnd) {
  const phase = rnd() * 6.283;
  const r0 = 0.006 * h + 0.009;
  const leanA = rnd() * 6.283,
    lean = 0.02 + rnd() * 0.05;
  const bendA = rnd() * 6.283,
    bend = 0.05 + rnd() * 0.1;
  const center = (y) => {
    const u = y / h;
    return new THREE.Vector3(x + Math.cos(leanA) * lean * y + Math.cos(bendA) * bend * u * u * h, y, z + Math.sin(leanA) * lean * y + Math.sin(bendA) * bend * u * u * h);
  };
  const nodeEvery = 0.26 + rnd() * 0.1;
  const nodes = [];
  for (let y = nodeEvery * (0.6 + rnd() * 0.5); y < h; y += nodeEvery * (0.85 + rnd() * 0.3)) nodes.push(y);
  const segs = Math.max(20, Math.round(h / 0.07));
  const pts = [],
    rad = [];
  for (let i = 0; i <= segs; i++) {
    const y = (i / segs) * h;
    let bump = 0;
    for (const ny of nodes) {
      const d = (y - ny) / 0.014;
      if (Math.abs(d) < 3) bump = Math.max(bump, Math.exp(-d * d));
    }
    pts.push(center(y));
    rad.push(r0 * (1 - 0.82 * Math.pow(y / h, 1.7)) * (1 + 0.13 * bump));
  }
  out.culm.push(
    tube(
      pts,
      rad,
      8,
      (i) => {
        const y = (i / segs) * h,
          u = y / h;
        let ring = 0;
        for (const ny of nodes) {
          const d = (y - ny + 0.02) / 0.012;
          if (Math.abs(d) < 2.5) ring = Math.max(ring, Math.exp(-d * d));
        }
        return [0.16 + 0.12 * u + 0.34 * ring, 0.28 + 0.1 * u + 0.3 * ring, 0.09 + 0.05 * u + 0.3 * ring];
      },
      (i) => [i / segs, phase, 0],
    ),
  );

  for (let k = 0; k < nodes.length; k++) {
    const y = nodes[k];
    if (y < leafStart || y > h * leafEnd) continue;
    const t = (y - leafStart) / (h * leafEnd - leafStart);
    const base = center(y);
    const nBr = y > h * 0.9 ? 2 : 3;
    for (let b = 0; b < nBr; b++) {
      const az = k * 2.39996 + b * Math.PI + (rnd() - 0.5) * 0.6;
      const up = 0.55 + rnd() * 0.35 - 0.35 * t;
      const L = (0.28 + 0.75 * Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.12))) * (0.7 + 0.6 * rnd());
      const dir = new THREE.Vector3(Math.cos(az), up, Math.sin(az)).normalize();
      const p0 = base.clone();
      const p1 = p0.clone().addScaledVector(dir, L * 0.5);
      const p2 = p1.clone().addScaledVector(dir, L * 0.35).add(new THREE.Vector3(0, -L * 0.16, 0));
      const p3 = p2.clone().addScaledVector(dir, L * 0.25).add(new THREE.Vector3(0, -L * 0.2, 0));
      const hf = y / h;
      out.branch.push(tube([p0, p1, p2, p3], [0.0045, 0.0035, 0.0025, 0.0015], 4, () => [0.3, 0.36, 0.14], () => [hf, phase, 0.3]));
      for (const s of [0.3, 0.45, 0.58, 0.7, 0.8, 0.9, 1.0]) {
        const bp = s < 0.5 ? p0.clone().lerp(p1, s * 2) : s < 0.85 ? p1.clone().lerp(p2, (s - 0.5) / 0.35) : p2.clone().lerp(p3, (s - 0.85) / 0.15);
        const n = 3 + Math.floor(rnd() * 3);
        for (let l = 0; l < n; l++) {
          const d = dir.clone().applyAxisAngle(Y, (rnd() - 0.5) * 1.5);
          d.y -= 0.25 + rnd() * 0.75;
          d.normalize();
          out.leaves.push({ p: bp, d, len: 0.1 + rnd() * 0.1, w: 0.018 + rnd() * 0.012, roll: rnd() * 6.283, tint: rnd(), hf, phase });
        }
      }
    }
  }
}

const GROVES = [
  { x0: -19, x1: -12.6, z0: -13.3, z1: -10.6, n: 22, h: [3.6, 6.2], leaf: [0.32, 0.97] }, // west of the gate, along the wall
  { x0: -12.2, x1: -7.0, z0: -13.3, z1: -11.6, n: 14, h: [3.6, 5.8], leaf: [0.3, 0.97] },
  { x0: -2.6, x1: 9.5, z0: -13.35, z1: -11.3, n: 28, h: [3.4, 5.6], leaf: [0.3, 0.97] }, // east of the gate
  { x0: -2.6, x1: 9.5, z0: -13.4, z1: -12.7, n: 22, h: [2.4, 3.6], leaf: [0.22, 0.97] }, // low bamboo at the wall's foot
  { x0: -9.9, x1: -7.6, z0: -6.2, z1: -3.9, n: 12, h: [4.0, 6.0], leaf: [0.3, 0.97] }, // behind the rock
  { x0: -14.2, x1: -11.8, z0: -5.6, z1: -3.4, n: 13, h: [4.0, 6.4], leaf: [0.3, 0.97] },
  { x0: 15.6, x1: 19.2, z0: -9.5, z1: 2.5, n: 24, h: [4.2, 6.6], leaf: [0.3, 0.97] }, // east, behind the pavilion
  { x0: -19, x1: -13, z0: 4, z1: 12, n: 18, h: [4.0, 6.4], leaf: [0.3, 0.97] }, // south-west
];

export function buildBamboo(ctx) {
  const { scene } = ctx;
  const rnd = mulberry(77);
  const out = { culm: [], branch: [], leaves: [] };
  for (const g of GROVES)
    for (let i = 0; i < g.n; i++) {
      const x = g.x0 + rnd() * (g.x1 - g.x0),
        z = g.z0 + rnd() * (g.z1 - g.z0);
      const h = g.h[0] + rnd() * (g.h[1] - g.h[0]);
      culm(out, rnd, x, z, h, h * g.leaf[0], g.leaf[1]);
    }

  const culmMat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 }), {
    key: "culm",
    snowBias: 0.3,
    vertexPars: WIND_PARS,
    vertexWorld: WIND_WORLD,
  });
  const culmDepth = makeDepth({ key: "culm", vertexPars: WIND_PARS, vertexWind: WIND_DEPTH });
  const culms = new THREE.Mesh(mergeGeometries([...out.culm, ...out.branch]), culmMat);
  culms.castShadow = culms.receiveShadow = true;
  culms.customDepthMaterial = culmDepth;
  scene.add(culms);

  const leafMat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, side: THREE.DoubleSide }), {
    key: "leaf",
    snowBias: 0.35,
    vertexPars: WIND_PARS + SEASON_PARS,
    vertexTransform: leafKeep(1, 0.9), // bamboo is evergreen: it only ever sheds a few leaves
    vertexWorld: WIND_WORLD,
    fragmentPars: SEASON_PARS,
    fragmentTint: leafTint(0.35, 0.0),
    fragmentLight: /* glsl */ `
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      {
        // light coming through the blade from behind
        DirectionalLightShadow dls = directionalLightShadows[ 0 ];
        float sh = getShadow( directionalShadowMap[ 0 ], dls.shadowMapSize, dls.shadowIntensity, dls.shadowBias, dls.shadowRadius, vDirectionalShadowCoord[ 0 ] );
        float back = max( dot( - normal, directionalLights[ 0 ].direction ), 0.0 );
        reflectedLight.directDiffuse += directionalLights[ 0 ].color * diffuseColor.rgb * vec3( 1.25, 1.35, 0.55 ) * back * sh * 0.42 * RECIPROCAL_PI;
      }
      #endif`,
  });
  const leafDepth = makeDepth({ key: "leaf", vertexPars: WIND_PARS, vertexLocal: leafKeep(1, 0.9), vertexWind: WIND_DEPTH });
  leafDepth.side = THREE.DoubleSide;

  const n = out.leaves.length;
  const geo = leafGeometry();
  const wind = new Float32Array(n * 3);
  const leaves = new THREE.InstancedMesh(geo, leafMat, n);
  const m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    qr = new THREE.Quaternion(),
    s = new THREE.Vector3(),
    c = new THREE.Color();
  out.leaves.forEach((lf, i) => {
    q.setFromUnitVectors(Y, lf.d);
    qr.setFromAxisAngle(Y, lf.roll);
    q.multiply(qr);
    s.set(lf.w, lf.len, lf.w);
    leaves.setMatrixAt(i, m4.compose(lf.p, q, s));
    const yellow = lf.tint > 0.94 ? 1 : 0;
    c.setRGB(0.12 + 0.15 * lf.tint + 0.3 * yellow, 0.28 + 0.14 * lf.tint + 0.1 * yellow, 0.07 + 0.05 * lf.tint);
    leaves.setColorAt(i, c);
    wind.set([lf.hf, lf.phase, 1], i * 3);
  });
  geo.setAttribute("aWind", new THREE.InstancedBufferAttribute(wind, 3));
  leaves.castShadow = leaves.receiveShadow = true;
  leaves.customDepthMaterial = leafDepth;
  leaves.frustumCulled = false;
  scene.add(leaves);
  return { culms, leaves, count: n };
}

/** A leaf material with light coming through the blade; shared by the bamboo, the willows and the blossom trees. `season`: { keep, autumn, brown, snow }. */
export function makeLeafMaterial(key, trans = 0.42, season = {}) {
  const keep = season.keep ?? 1,
    autumn = season.autumn ?? 1,
    brown = season.brown ?? 0.8,
    snow = season.snow ?? 0;
  return patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, side: THREE.DoubleSide }), {
    key: `${key}:${keep}:${autumn}:${brown}:${snow}`,
    snowBias: snow,
    vertexPars: WIND_PARS + SEASON_PARS,
    vertexTransform: leafKeep(keep),
    vertexWorld: WIND_WORLD,
    fragmentPars: SEASON_PARS,
    fragmentTint: leafTint(autumn, brown),
    fragmentLight: /* glsl */ `
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      {
        DirectionalLightShadow dls = directionalLightShadows[ 0 ];
        float sh = getShadow( directionalShadowMap[ 0 ], dls.shadowMapSize, dls.shadowIntensity, dls.shadowBias, dls.shadowRadius, vDirectionalShadowCoord[ 0 ] );
        float back = max( dot( - normal, directionalLights[ 0 ].direction ), 0.0 );
        reflectedLight.directDiffuse += directionalLights[ 0 ].color * diffuseColor.rgb * vec3( 1.25, 1.35, 0.55 ) * back * sh * ${trans.toFixed(2)} * RECIPROCAL_PI;
      }
      #endif`,
  });
}
export function makeLeafDepth(key, keep = 1) {
  const d = makeDepth({ key: `${key}:${keep}`, vertexPars: WIND_PARS, vertexLocal: leafKeep(keep), vertexWind: WIND_DEPTH });
  d.side = THREE.DoubleSide;
  return d;
}
/** list: [{ p, d, len, w, roll, hf, phase }], colorOf(leaf, color) fills the instance colour. */
export function leafInstances(list, colorOf, material, depth) {
  const n = list.length;
  const geo = leafGeometry();
  const wind = new Float32Array(n * 3);
  const mesh = new THREE.InstancedMesh(geo, material, n);
  const m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    qr = new THREE.Quaternion(),
    s = new THREE.Vector3(),
    c = new THREE.Color();
  list.forEach((lf, i) => {
    q.setFromUnitVectors(Y, lf.d);
    qr.setFromAxisAngle(Y, lf.roll);
    q.multiply(qr);
    s.set(lf.w, lf.len, lf.w);
    mesh.setMatrixAt(i, m4.compose(lf.p, q, s));
    mesh.setColorAt(i, colorOf(lf, c));
    wind.set([lf.hf, lf.phase, 1], i * 3);
  });
  geo.setAttribute("aWind", new THREE.InstancedBufferAttribute(wind, 3));
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.customDepthMaterial = depth;
  mesh.frustumCulled = false;
  return mesh;
}
