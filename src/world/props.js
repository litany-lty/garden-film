// Small things that make the garden read as a garden: lotus flowers, a stone lantern, stepping stones, a pebble strip.
import * as THREE from "three";
import { patch, mulberry } from "../core/engine.js";
import { WATER_Y, inPond, rockGeometry, stoneMaterial, rect, flatXZ, mergeGeometries } from "./layout.js";
import { WIND_PARS, WIND_WORLD } from "./bamboo.js";

const CLUSTERS = [
  [-1.5, 2.6, 2.4, 5],
  [5.5, 3.4, 2.6, 6],
  [1.5, -0.6, 1.6, 3],
  [8.5, 0.6, 1.4, 2],
];

export function buildLotusFlowers(ctx) {
  const { scene } = ctx;
  const rnd = mulberry(808);
  const pos = [],
    col = [],
    idx = [];
  const petal = (az, tilt, len, wid, y0) => {
    const base = pos.length / 3;
    for (let i = 0; i <= 3; i++) {
      const t = i / 3;
      const w = wid * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.08)) * (1 - t * 0.25);
      const out = len * t * Math.cos(tilt * (0.4 + 0.6 * t)),
        up = y0 + len * t * Math.sin(tilt * (0.4 + 0.6 * t));
      const cx = Math.cos(az) * out,
        cz = Math.sin(az) * out,
        px = -Math.sin(az) * w,
        pz = Math.cos(az) * w;
      pos.push(cx - px, up, cz - pz, cx, up + w * 0.35, cz, cx + px, up, cz + pz);
      for (let k = 0; k < 3; k++) col.push(1, 0.93 - 0.32 * t, 0.94 - 0.26 * t);
    }
    for (let i = 0; i < 3; i++) {
      const a = base + i * 3,
        b = a + 3;
      idx.push(a, a + 1, b + 1, a, b + 1, b, a + 1, a + 2, b + 2, a + 1, b + 2, b + 1);
    }
  };
  for (let i = 0; i < 9; i++) petal((i / 9) * 6.283, 0.5, 0.2, 0.06, 0);
  for (let i = 0; i < 7; i++) petal((i / 7) * 6.283 + 0.3, 0.95, 0.16, 0.05, 0.01);
  const pod = pos.length / 3;
  pos.push(0, 0.08, 0);
  col.push(0.9, 0.75, 0.2);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.283;
    pos.push(Math.cos(a) * 0.03, 0.035, Math.sin(a) * 0.03);
    col.push(0.85, 0.7, 0.18);
  }
  for (let i = 0; i < 6; i++) idx.push(pod, pod + 1 + ((i + 1) % 6), pod + 1 + i);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide }), {
    key: "lotusflower",
    vertexPars: WIND_PARS,
    vertexTransform: "transformed *= uLotus;",
    vertexWorld: WIND_WORLD,
  });

  const spots = [];
  for (const [cx, cz, rad, n] of CLUSTERS)
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.283,
        r = Math.sqrt(rnd()) * rad;
      const x = cx + Math.cos(a) * r,
        z = cz + Math.sin(a) * r;
      if (inPond(x, z, 0.84) && !spots.some((o) => Math.hypot(o.x - x, o.z - z) < 0.7)) spots.push({ x, z, y: WATER_Y + 0.3 + rnd() * 0.35, bud: rnd() < 0.4 });
    }
  const flowers = spots.filter((o) => !o.bud),
    buds = spots.filter((o) => o.bud);
  const m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    e = new THREE.Euler(),
    s = new THREE.Vector3(),
    p = new THREE.Vector3(),
    c = new THREE.Color();
  const wind = new Float32Array(flowers.length * 3);
  const fm = new THREE.InstancedMesh(geo, mat, flowers.length);
  flowers.forEach((o, i) => {
    p.set(o.x, o.y, o.z);
    e.set((rnd() - 0.5) * 0.3, rnd() * 6.283, (rnd() - 0.5) * 0.3);
    q.setFromEuler(e);
    s.setScalar(0.9 + rnd() * 0.45);
    fm.setMatrixAt(i, m4.compose(p, q, s));
    fm.setColorAt(i, c.setRGB(1, 0.86 + rnd() * 0.14, 0.9 + rnd() * 0.1));
    wind.set([0.25, rnd() * 6.283, 0.6], i * 3);
  });
  geo.setAttribute("aWind", new THREE.InstancedBufferAttribute(wind, 3));
  fm.castShadow = fm.receiveShadow = true;
  fm.frustumCulled = false;
  scene.add(fm);

  const budGeo = new THREE.ConeGeometry(0.038, 0.13, 8).translate(0, 0.065, 0);
  const budMat = patch(new THREE.MeshStandardMaterial({ color: 0xe78aa2, roughness: 0.6 }), {
    key: "lotusbud",
    vertexPars: WIND_PARS,
    vertexTransform: "transformed *= uLotus;",
    vertexWorld: WIND_WORLD,
  });
  const bwind = new Float32Array(buds.length * 3);
  const bm = new THREE.InstancedMesh(budGeo, budMat, buds.length);
  buds.forEach((o, i) => {
    p.set(o.x, o.y - 0.05, o.z);
    e.set((rnd() - 0.5) * 0.4, rnd() * 6.283, (rnd() - 0.5) * 0.4);
    q.setFromEuler(e);
    s.setScalar(1);
    bm.setMatrixAt(i, m4.compose(p, q, s));
    bwind.set([0.25, rnd() * 6.283, 0.6], i * 3);
  });
  budGeo.setAttribute("aWind", new THREE.InstancedBufferAttribute(bwind, 3));
  bm.castShadow = true;
  bm.frustumCulled = false;
  scene.add(bm);

  const stems = [];
  for (const o of spots) {
    const h = o.y - WATER_Y + 0.5;
    stems.push(new THREE.CylinderGeometry(0.011, 0.014, h, 6).translate(o.x, o.y - h / 2, o.z));
  }
  const sm = new THREE.Mesh(mergeGeometries(stems), patch(new THREE.MeshStandardMaterial({ color: 0x4c6a2c, roughness: 0.6 }), { key: "stem" }));
  sm.castShadow = true;
  scene.add(sm);
}

export function buildStoneLantern(ctx, x, z) {
  const parts = [
    new THREE.CylinderGeometry(0.2, 0.26, 0.14, 6).translate(0, 0.07, 0),
    new THREE.CylinderGeometry(0.075, 0.09, 0.75, 6).translate(0, 0.515, 0),
    new THREE.CylinderGeometry(0.2, 0.11, 0.1, 6).translate(0, 0.94, 0),
    new THREE.CylinderGeometry(0.02, 0.34, 0.16, 4, 1).rotateY(Math.PI / 4).translate(0, 1.31, 0),
    new THREE.SphereGeometry(0.05, 8, 6).translate(0, 1.42, 0),
  ];
  for (const [sx, sz] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ])
    parts.push(new THREE.BoxGeometry(0.035, 0.24, 0.035).translate(sx * 0.11, 1.11, sz * 0.11));
  const g = new THREE.Group();
  const m = new THREE.Mesh(mergeGeometries(parts), stoneMaterial(0x8a8982, "lantern"));
  m.castShadow = m.receiveShadow = true;
  g.add(m);
  const core = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.2, 0.15).translate(0, 1.11, 0),
    patch(new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb45a, emissiveIntensity: 1.6, roughness: 0.8 }), { key: "lanterncore" }),
  );
  g.add(core);
  g.position.set(x, 0, z);
  g.rotation.y = 0.4;
  ctx.scene.add(g);
}

export function buildSteppingStones(ctx) {
  const { scene } = ctx;
  const rnd = mulberry(909);
  const pts = [
    [-6.95, -9.3],
    [-7.6, -9.0],
    [-8.25, -8.75],
    [-8.9, -8.5],
    [-9.5, -8.2],
    [9.2, -3.4],
    [9.5, -2.5],
    [9.9, -1.6],
  ];
  const stones = new THREE.InstancedMesh(rockGeometry(31, 2, 0.22), stoneMaterial(0x9a988f, "stepping"), pts.length);
  const m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    s = new THREE.Vector3(),
    p = new THREE.Vector3();
  pts.forEach(([x, z], i) => {
    p.set(x, 0.025, z);
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.283);
    s.set(0.3 + rnd() * 0.1, 0.07, 0.25 + rnd() * 0.08);
    stones.setMatrixAt(i, m4.compose(p, q, s));
  });
  stones.receiveShadow = true;
  stones.castShadow = true;
  scene.add(stones);
}

/** A strip of pebbles at the foot of the north wall. */
export function buildPebbles(ctx) {
  const mat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }), {
    key: "pebbles",
    fragmentColor: /* glsl */ `
      vec2 p = vWPos.xz / 0.085;
      vec2 ip = floor(p), fp = fract(p);
      float md = 9.0; vec2 mr = vec2(0.0);
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 g = vec2(float(i), float(j));
        vec2 o = vec2(hash13(vec3(ip + g, 1.0)), hash13(vec3(ip + g, 2.0)));
        vec2 r = g + o - fp;
        float d = dot(r, r);
        if (d < md) { md = d; mr = r; }
      }
      float edge = sqrt(md);
      float tone = hash13(vec3(ip + floor(mr + fp + 0.5), 3.0));
      vec3 peb = mix(vec3(0.30, 0.29, 0.28), vec3(0.74, 0.72, 0.68), tone);
      peb = mix(peb, vec3(0.13, 0.12, 0.11), smoothstep(0.78, 0.95, tone) * 0.8);
      diffuseColor.rgb = peb * (0.3 + 0.7 * smoothstep(0.75, 0.2, edge));
    `,
  });
  for (const [x0, x1] of [
    [-19.75, -6.5],
    [-3.5, 19.75],
  ]) {
    const m = new THREE.Mesh(flatXZ(rect(x0, -13.78, x1, -13.05), 0.012), mat);
    m.receiveShadow = true;
    ctx.scene.add(m);
  }
}
