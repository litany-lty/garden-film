// Trees and grass: the tree line beyond the walls, willows, blossom trees and grass tufts.
import * as THREE from "three";
import { Tree } from "@dgreenheck/ez-tree";
import { patch, patchExisting, makeDepth, mulberry } from "../core/engine.js";
import { tube, mergeGeometries, rockGeometry, mergeVertices, inPond, blocked, fbm3 } from "./layout.js";
import { WIND_PARS, WIND_WORLD, WIND_DEPTH, makeLeafMaterial, makeLeafDepth, leafInstances } from "./bamboo.js";
import { SEASON_PARS, leafTint } from "./season.js";

const Y = new THREE.Vector3(0, 1, 0);
const BARK = [0.2, 0.165, 0.13];

function woodMesh(geos, key, snowBias = 0, tint = "") {
  const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), {
    key: tint ? `${key}:tint` : key,
    snowBias,
    vertexPars: WIND_PARS,
    vertexWorld: WIND_WORLD,
    fragmentTint: tint || undefined,
  });
  const m = new THREE.Mesh(mergeGeometries(geos), mat);
  m.castShadow = m.receiveShadow = true;
  m.customDepthMaterial = makeDepth({ key, vertexPars: WIND_PARS, vertexWind: WIND_DEPTH });
  return m;
}

/**
 * Trees just outside the walls: green tops above the white wall, and long shadows into the garden.
 * Real branching trees from ez-tree (MIT), instanced; `?ez=0` falls back to noise lumps.
 */
export function buildTreeLine(ctx) {
  const { scene } = ctx;
  const q = new URLSearchParams(location.search);
  const rnd = mulberry(301);
  const spots = [];
  const bands = [
    [-36, 36, -31, -16.6], // north
    [-33, -22.2, -16, 24], // west
    [22.2, 33, -16, 14], // east
    [-32, 32, 19, 31], // south
  ];
  for (const [x0, x1, z0, z1] of bands) {
    const n = Math.round((x1 - x0) * (z1 - z0) * 0.06);
    for (let i = 0; i < n; i++) {
      const x = x0 + rnd() * (x1 - x0),
        z = z0 + rnd() * (z1 - z0);
      if (x > -14.5 && x < 4.5 && z > -25.5) continue; // keep the entrance court open
      if (x > -8 && x < 16 && z > 14) continue; // and the last shot's camera path
      spots.push([x, z]);
    }
  }
  const m4 = new THREE.Matrix4(),
    quat = new THREE.Quaternion(),
    s = new THREE.Vector3(),
    p = new THREE.Vector3(),
    c = new THREE.Color();
  const tris = (g) => Math.round((g.index ? g.index.count : g.attributes.position.count) / 3);

  if (q.get("ez") !== "0") {
    const presets = ["Ash Medium", "Oak Medium", "Aspen Medium"];
    const trees = presets.map((name, i) => {
      const t = new Tree();
      t.loadPreset(name);
      t.options.seed = 101 + i * 13;
      t.options.leaves.size *= 2.0; // the presets are bare at our scale: larger leaf cards read as a crown
      t.generate();
      // alpha test kills the leaves at a distance (mipmapped alpha falls under the threshold): hash it instead,
      // and let the sub-frame accumulation average the hash into soft coverage
      t.leavesMesh.material.alphaHash = true;
      return t;
    });
    const box = new THREE.Box3();
    for (const t of trees) {
      t.branchesMesh.geometry.computeBoundingBox();
      box.union(t.branchesMesh.geometry.boundingBox);
    }
    const height = box.max.y - box.min.y;
    const scale = 8.5 / height;
    trees.forEach((t, i) => {
      const mine = spots.filter((_, k) => k % trees.length === i);
      const bark = patchExisting(t.branchesMesh.material, { key: "ezbark" + i, noTime: true, snowBias: 0.45 });
      const leaf = patchExisting(t.leavesMesh.material, {
        key: "ezleaf" + i,
        noTime: true,
        snowBias: 0.3,
        // ez-tree's leaf shader replaces <project_vertex> with its own code that has no instancing step
        fix: (shader) => {
          shader.vertexShader = shader.vertexShader
            .replace(
              "mvPosition = modelViewMatrix * mvPosition;",
              "#ifdef USE_INSTANCING\n mvPosition = instanceMatrix * mvPosition;\n#endif\n mvPosition = modelViewMatrix * mvPosition;",
            )
            .replace("#include <common>", "#include <common>\nvarying float vSeasonH;\nvarying vec3 vLeafP;")
            .replace("#include <begin_vertex>", "#include <begin_vertex>\n vSeasonH = seasonHash(instanceMatrix[3].xyz);\n vLeafP = position;");
        },
        fragmentPars: "varying float vSeasonH; varying vec3 vLeafP;",
        fragmentTint: /* glsl */ `
          // the crown thins out card by card as the leaves fall (>= : a hash that rounds to 0 must go too, or a few cards survive a bare winter)
          if (seasonHash(floor(vLeafP * 0.25) + 3.7) >= uLeafKeep) discard;
          // the leaf textures carry their own hue (the aspen's is autumn yellow): the season decides the colour, the texture only the pattern
          ${leafTint(1.0, 0.8, ["vec3(0.2, 0.34, 0.1)", "vec3(0.3, 0.44, 0.15)"])}`,
      });
      const leafDepth = makeDepth({
        key: "ezleafdepth" + i,
        vertexPars: "varying vec3 vLeafP;",
        vertexLocal: "vLeafP = position;",
        fragmentPars: "varying vec3 vLeafP;",
        fragmentColor: "if (seasonHash(floor(vLeafP * 0.25) + 3.7) >= uLeafKeep) discard;",
      });
      const bm = new THREE.InstancedMesh(t.branchesMesh.geometry, bark, mine.length);
      const lm = new THREE.InstancedMesh(t.leavesMesh.geometry, leaf, mine.length);
      mine.forEach(([x, z], k) => {
        const sc = scale * (0.8 + rnd() * 0.5);
        p.set(x, 0, z);
        quat.setFromAxisAngle(Y, rnd() * 6.283);
        s.set(sc, sc, sc);
        m4.compose(p, quat, s);
        bm.setMatrixAt(k, m4);
        lm.setMatrixAt(k, m4);
        const tone = rnd();
        lm.setColorAt(k, c.setRGB(0.72 + 0.28 * tone, 0.84 + 0.16 * tone, 0.66 + 0.24 * tone));
      });
      bm.castShadow = lm.castShadow = true;
      bm.receiveShadow = lm.receiveShadow = true;
      bm.frustumCulled = lm.frustumCulled = false;
      lm.customDepthMaterial = leafDepth;
      scene.add(bm, lm);
      console.log(`ez-tree ${presets[i]}: branches ${tris(t.branchesMesh.geometry)} tris, leaves ${tris(t.leavesMesh.geometry)} tris, height ${height.toFixed(1)}, x${mine.length}`);
    });
    return { update: (time) => trees.forEach((t) => t.update(time)) };
  }

  // fallback: noise lumps
  const lumps = [];
  for (let i = 0; i < 11; i++) {
    const lump = rockGeometry(210 + i, 2, 0.5);
    const ls = 0.34 + rnd() * 0.36;
    lump.scale(ls, ls * 0.8, ls);
    const la = rnd() * 6.283,
      lr = Math.sqrt(rnd()) * 0.85;
    lump.translate(Math.cos(la) * lr, (rnd() - 0.5) * 0.7 + 0.2, Math.sin(la) * lr);
    lumps.push(lump);
  }
  const mat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }), {
    key: "treeline",
    fragmentColor: /* glsl */ `
      vec3 tN = inverseTransformDirection(normalize(vNormal), viewMatrix);
      diffuseColor.rgb *= (0.4 + 1.0 * fbm(vWPos * 4.5)) * (0.5 + 0.5 * smoothstep(-0.6, 0.5, tN.y));
    `,
    fragmentNormal: /* glsl */ `
      normal = normalize(normal + (vec3(vnoise(vWPos * 5.0), vnoise(vWPos * 5.0 + 7.3), vnoise(vWPos * 5.0 + 13.1)) - 0.5) * 1.3);
    `,
  });
  const trees = new THREE.InstancedMesh(mergeGeometries(lumps), mat, spots.length);
  spots.forEach(([x, z], i) => {
    const r = 2.3 + rnd() * 1.3;
    p.set(x, 2.6 + r * 0.6 + rnd() * 0.8, z);
    quat.setFromAxisAngle(Y, rnd() * 6.283);
    s.set(r, r * (0.85 + rnd() * 0.3), r);
    trees.setMatrixAt(i, m4.compose(p, quat, s));
    const t = rnd();
    trees.setColorAt(i, c.setRGB(0.05 + 0.06 * t, 0.13 + 0.09 * t, 0.04 + 0.03 * t));
  });
  trees.castShadow = true;
  scene.add(trees);
  return { update: () => {} };
}

/** A willow: a leaning trunk, a dome of scaffold branches and long hanging strands with small leaves. */
export function buildWillow(ctx, x, z, lean, h, seed) {
  const { scene } = ctx;
  const rnd = mulberry(seed);
  const phase = rnd() * 6.283;
  const wood = [],
    strands = [],
    leaves = [];
  const top = new THREE.Vector3(x + lean[0] * 0.9, h * 0.48, z + lean[1] * 0.9);
  const tpts = [],
    trad = [];
  for (let i = 0; i <= 6; i++) {
    const u = i / 6;
    tpts.push(new THREE.Vector3(x + lean[0] * 0.9 * u * u, h * 0.48 * u, z + lean[1] * 0.9 * u * u));
    trad.push(0.2 - 0.07 * u);
  }
  wood.push(tube(tpts, trad, 8, () => BARK, () => [0, phase, 0]));
  const domeR = h * 0.42;
  const centre = new THREE.Vector3(top.x, h * 0.86, top.z);
  const domeY = (r) => centre.y - ((r * r) / (domeR * domeR)) * h * 0.22; // where the strands start
  const OLIVE = [0.3, 0.31, 0.14]; // young willow wood
  const nb = 8;
  for (let b = 0; b < nb; b++) {
    const az = (b / nb) * 6.283 + rnd() * 0.5;
    const R = domeR * (0.55 + rnd() * 0.35);
    // the scaffold arches up under the crown and its tip droops, so it never shows above the strands;
    // it thins and turns olive towards the tip, like the young wood it is
    const pts = [],
      rad = [],
      col = [],
      win = [];
    for (let i = 0; i <= 5; i++) {
      const t = i / 5,
        r = R * t;
      pts.push(new THREE.Vector3(top.x + Math.cos(az) * r, top.y + (domeY(R) - 0.3 - top.y) * Math.sin(t * Math.PI * 0.5) - 0.35 * t * t * t, top.z + Math.sin(az) * r));
      rad.push(0.085 - 0.065 * t);
      col.push([0, 1, 2].map((k) => BARK[k] + (OLIVE[k] - BARK[k]) * t));
      win.push([0.2 + t * 0.2, phase, 0]);
    }
    wood.push(tube(pts, rad, 6, (i) => col[i], (i) => win[i]));
  }
  for (let i = 0; i < 460; i++) {
    const a = rnd() * 6.283,
      r = Math.sqrt(rnd()) * domeR;
    const start = new THREE.Vector3(centre.x + Math.cos(a) * r, centre.y - ((r * r) / (domeR * domeR)) * h * 0.22 + rnd() * 0.3, centre.z + Math.sin(a) * r);
    const drop = start.y - (0.35 + rnd() * 0.9);
    const out = 0.3 + rnd() * 0.9;
    const wob = (rnd() - 0.5) * 0.25;
    const pts = [],
      rad = [],
      wf = [];
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const arc = Math.sqrt(t);
      pts.push(new THREE.Vector3(start.x + Math.cos(a) * out * arc - Math.sin(a) * wob * t, start.y - drop * t * t * (0.6 + 0.4 * t), start.z + Math.sin(a) * out * arc + Math.cos(a) * wob * t));
      rad.push(0.007 - 0.004 * t);
      wf.push(t * 0.9);
    }
    const ph = phase + i * 0.37;
    strands.push(tube(pts, rad, 3, () => [0.36, 0.42, 0.14], (k) => [wf[k], ph, 0.2]));
    const nl = Math.floor(drop / 0.04);
    for (let l = 0; l < nl; l++) {
      const t = (l + rnd()) / nl;
      const arc = Math.sqrt(t);
      const lp = new THREE.Vector3(start.x + Math.cos(a) * out * arc - Math.sin(a) * wob * t, start.y - drop * t * t * (0.6 + 0.4 * t), start.z + Math.sin(a) * out * arc + Math.cos(a) * wob * t);
      const d = new THREE.Vector3((rnd() - 0.5) * 1.2 + Math.cos(a) * 0.3, -1, (rnd() - 0.5) * 1.2 + Math.sin(a) * 0.3).normalize();
      leaves.push({ p: lp, d, len: 0.07 + rnd() * 0.045, w: 0.015 + rnd() * 0.008, roll: rnd() * 6.283, tint: rnd(), hf: t * 0.9, phase: ph });
    }
  }
  // winter: with the leaves gone, the green strands and olive shoots dry to tan, so a bare willow does not stay green;
  // the bark is brown already, so only the green wood is tinted. The gate keeps it to the winter shot: the pond shot
  // ends at a winter weight of 0.22, and every frame before the last dissolve must stay exactly as it was
  const WITHER = /* glsl */ `
  {
    float wl_lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
    float wl_green = smoothstep(0.9, 1.03, diffuseColor.g / max(diffuseColor.r, 0.01));
    float wl_winter = smoothstep(0.3, 1.0, uSeason.w);
    diffuseColor.rgb = mix(diffuseColor.rgb, wl_lum * vec3(0.9, 0.66, 0.33), wl_winter * wl_green);
  }`;
  scene.add(woodMesh([...wood, ...strands], "willow", 0.45, WITHER));
  scene.add(
    leafInstances(leaves, (lf, c) => c.setRGB(0.26 + 0.12 * lf.tint, 0.4 + 0.1 * lf.tint, 0.1 + 0.04 * lf.tint), makeLeafMaterial("willowleaf", 0.5, { keep: 1, autumn: 1, brown: 0.85, snow: 0.3 }), makeLeafDepth("willowleaf", 1)),
  );
}

/** A small tree in blossom: a forking trunk, pink blossom clusters and a few young leaves. */
export function buildBlossomTree(ctx, x, z, h, seed) {
  const { scene } = ctx;
  const rnd = mulberry(seed);
  const phase = rnd() * 6.283;
  const wood = [],
    nodes = [];
  const fork = new THREE.Vector3(x + (rnd() - 0.5) * 0.3, h * 0.32, z + (rnd() - 0.5) * 0.3);
  wood.push(tube([new THREE.Vector3(x, 0, z), new THREE.Vector3(x, h * 0.16, z), fork], [0.1, 0.085, 0.07], 7, () => [0.17, 0.13, 0.11], () => [0, phase, 0]));
  const branch = (p0, dir, L, r, depth) => {
    const p1 = p0.clone().addScaledVector(dir, L * 0.5);
    p1.y += L * 0.06;
    const p2 = p1.clone().addScaledVector(dir, L * 0.5);
    wood.push(tube([p0, p1, p2], [r, r * 0.7, r * 0.4], 5, () => [0.17, 0.13, 0.11], (i) => [0.3 + depth * 0.2 + i * 0.1, phase, 0]));
    nodes.push(p2, p1.clone().lerp(p2, 0.6));
    if (depth < 2)
      for (let k = 0; k < 3; k++) {
        const d2 = dir.clone().applyAxisAngle(Y, (rnd() - 0.5) * 2.2);
        d2.y = 0.2 + rnd() * 0.7;
        d2.normalize();
        branch(p1.clone().lerp(p2, rnd()), d2, L * (0.55 + rnd() * 0.2), r * 0.55, depth + 1);
      }
  };
  for (let i = 0; i < 5; i++) {
    const az = (i / 5) * 6.283 + rnd() * 0.6;
    const dir = new THREE.Vector3(Math.cos(az) * 0.75, 0.65 + rnd() * 0.3, Math.sin(az) * 0.75).normalize();
    branch(fork.clone(), dir, h * (0.36 + rnd() * 0.12), 0.05, 0);
  }
  scene.add(woodMesh(wood, "blossomwood", 0.45));

  const blossoms = [];
  const leaves = [];
  // The crown as an oblate dome. Flowers open where light reaches: Beer-Lambert along two paths,
  // up through the crown to the sky and sideways out through the flank (after sakura-realm).
  const cx = fork.x,
    cz = fork.z,
    y0 = fork.y;
  let crownR = 0.3,
    crownH = 0.3;
  for (const n of nodes) {
    crownR = Math.max(crownR, Math.hypot(n.x - cx, n.z - cz));
    crownH = Math.max(crownH, n.y - y0);
  }
  crownR *= 1.08;
  crownH *= 1.08;
  const SKY = 0.64,
    skyDepth = crownH * 0.6,
    sideDepth = crownR * 0.8;
  const lit = (p) => {
    const r = Math.hypot(p.x - cx, p.z - cz);
    const top = y0 + crownH * Math.sqrt(Math.max(0, 1 - (r / crownR) ** 2));
    const flank = crownR * Math.sqrt(Math.max(0, 1 - ((p.y - y0) / crownH) ** 2));
    const dUp = Math.max(0, top - p.y),
      dSide = Math.max(0, flank - r);
    return { rate: Math.max(0.42, SKY * Math.exp(-dUp / skyDepth) + (1 - SKY) * Math.exp(-dSide / sideDepth)), open: SKY * Math.exp(-dUp / (skyDepth * 1.25)) + (1 - SKY) * Math.exp(-dSide / (sideDepth * 1.25)) };
  };
  for (const n of nodes) {
    for (let k = 0; k < 40; k++) {
      const p = n.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.4, (rnd() - 0.5) * 0.5));
      const L = lit(p);
      if (rnd() > L.rate) continue; // the flowering rate is the probability that a bud opens
      blossoms.push({ p, s: 0.018 + rnd() * 0.018, tint: rnd(), open: L.open });
    }
    for (let k = 0; k < 3; k++) {
      const p = n.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.3, (rnd() - 0.5) * 0.25, (rnd() - 0.5) * 0.3));
      const d = new THREE.Vector3(rnd() - 0.5, rnd() * 0.6 - 0.2, rnd() - 0.5).normalize();
      leaves.push({ p, d, len: 0.06 + rnd() * 0.04, w: 0.028 + rnd() * 0.014, roll: rnd() * 6.283, tint: rnd(), hf: Math.min(1, p.y / h), phase });
    }
  }
  const bMat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, emissive: 0x1c0a10 }), {
    key: "blossom",
    vertexPars: WIND_PARS + SEASON_PARS,
    // petals in spring, none in summer and autumn, plum blossom (redder) in winter
    vertexTransform: "vSeasonH = seasonHash(instanceMatrix[3].xyz);\ntransformed *= uBlossom;",
    vertexWorld: WIND_WORLD,
    fragmentPars: SEASON_PARS,
    fragmentTint: "diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.0, 0.4, 0.5), uSeason.w);",
  });
  const ball = mergeVertices(new THREE.IcosahedronGeometry(1, 0));
  ball.computeVertexNormals();
  const bm = new THREE.InstancedMesh(ball, bMat, blossoms.length);
  const m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    s = new THREE.Vector3(),
    c = new THREE.Color();
  const wind = new Float32Array(blossoms.length * 3);
  blossoms.forEach((b, i) => {
    q.setFromAxisAngle(Y, b.tint * 6.283);
    s.set(b.s, b.s * 0.8, b.s);
    bm.setMatrixAt(i, m4.compose(b.p, q, s));
    // baked crown occlusion: only the interior darkens, the rim keeps its full brightness
    const o = 0.5 + 0.5 * Math.min(1, b.open);
    bm.setColorAt(i, b.tint > 0.85 ? c.setRGB(0.86 * o, 0.36 * o, 0.5 * o) : c.setRGB(0.98 * o, (0.66 + 0.22 * b.tint) * o, (0.72 + 0.18 * b.tint) * o));
    wind.set([Math.min(1, b.p.y / h), phase, 0.5], i * 3);
  });
  ball.setAttribute("aWind", new THREE.InstancedBufferAttribute(wind, 3));
  bm.castShadow = bm.receiveShadow = true;
  bm.customDepthMaterial = makeDepth({ key: "blossom", vertexPars: WIND_PARS, vertexLocal: "transformed *= uBlossom;", vertexWind: WIND_DEPTH });
  bm.frustumCulled = false;
  scene.add(bm);
  scene.add(leafInstances(leaves, (lf, c) => c.setRGB(0.2 + 0.1 * lf.tint, 0.38 + 0.1 * lf.tint, 0.1), makeLeafMaterial("blossomleaf", 0.5, { keep: 1, autumn: 1, brown: 0.8, snow: 0.3 }), makeLeafDepth("blossomleaf", 1)));
}

/** Grass tufts on the moss: denser along the pond bank and at the foot of the walls. */
export function buildGrass(ctx) {
  const { scene } = ctx;
  const rnd = mulberry(555);
  const pos = [],
    idx = [];
  for (let b = 0; b < 7; b++) {
    const a = rnd() * 6.283,
      r = rnd() * 0.05,
      lean = 0.2 + rnd() * 0.5,
      hh = 0.5 + rnd() * 0.5,
      w = 0.022;
    const bx = Math.cos(a) * r,
      bz = Math.sin(a) * r,
      dx = Math.cos(a),
      dz = Math.sin(a),
      px = -dz * w,
      pz = dx * w;
    const base = pos.length / 3;
    pos.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, bx + dx * lean * hh * 0.4 - px * 0.6, hh * 0.55, bz + dz * lean * hh * 0.4 - pz * 0.6, bx + dx * lean * hh * 0.4 + px * 0.6, hh * 0.55, bz + dz * lean * hh * 0.4 + pz * 0.6, bx + dx * lean * hh, hh, bz + dz * lean * hh);
    idx.push(base, base + 1, base + 3, base, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const nrm = geo.attributes.normal;
  for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0); // light the blades like the ground they stand on
  const mat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, side: THREE.DoubleSide }), {
    key: "grass",
    vertexPars: WIND_PARS,
    // tufts thin out in winter, and the survivors are dry
    vertexTransform: "transformed *= smoothstep(0.0, 0.15, uGrass - seasonHash(instanceMatrix[3].xyz));",
    vertexWorld: WIND_WORLD,
    fragmentTint: "diffuseColor.rgb *= mix(vec3(1.0), vec3(1.25, 1.02, 0.5), uSeason.z) * mix(vec3(1.0), vec3(0.85, 0.8, 0.7), uSeason.w);",
  });
  const spots = [];
  // grass grows in patches; the bank and the foot of the wall are always lush
  const tryAdd = (x, z, lush = false) => {
    if (x < -19.7 || x > 19.7 || z < -23.6 || z > 15.8) return;
    if (inPond(x, z, 1.05) || blocked(x, z)) return;
    if (!lush && fbm3(x * 0.4, 0, z * 0.4, 3) < 0.42) return;
    spots.push([x, z]);
  };
  for (let i = 0; i < 36000; i++) tryAdd(-19.7 + rnd() * 39.4, -23.6 + rnd() * 39.4);
  for (let i = 0; i < 6000; i++) {
    // along the bank
    const a = rnd() * 6.283,
      k = 1.05 + rnd() * 0.22;
    tryAdd(3 + Math.cos(a) * 11 * k, 1 + Math.sin(a) * 7.5 * k, true);
  }
  for (let i = 0; i < 4000; i++) tryAdd(-19.6 + rnd() * 39.2, -13.7 + rnd() * 1.6, true); // at the foot of the north wall
  const grass = new THREE.InstancedMesh(geo, mat, spots.length);
  const depth = makeDepth({ key: "grass", vertexPars: WIND_PARS, vertexLocal: "transformed *= smoothstep(0.0, 0.15, uGrass - seasonHash(instanceMatrix[3].xyz));", vertexWind: WIND_DEPTH });
  depth.side = THREE.DoubleSide;
  const m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    s = new THREE.Vector3(),
    p = new THREE.Vector3(),
    c = new THREE.Color();
  const wind = new Float32Array(spots.length * 3);
  spots.forEach(([x, z], i) => {
    const sc = 0.07 + rnd() * rnd() * 0.17;
    p.set(x, 0, z);
    q.setFromAxisAngle(Y, rnd() * 6.283);
    s.set(sc * (1 + rnd() * 0.6), sc, sc * (1 + rnd() * 0.6));
    grass.setMatrixAt(i, m4.compose(p, q, s));
    const t = rnd(),
      dry = rnd() < 0.22 ? 1 : 0; // a few tufts have gone yellow
    grass.setColorAt(i, c.setRGB(0.24 + 0.16 * t + 0.2 * dry, 0.42 + 0.14 * t - 0.04 * dry, 0.11 + 0.06 * t));
    wind.set([0.25, rnd() * 6.283, 0.9], i * 3);
  });
  geo.setAttribute("aWind", new THREE.InstancedBufferAttribute(wind, 3));
  grass.receiveShadow = true;
  grass.customDepthMaterial = depth;
  grass.frustumCulled = false;
  scene.add(grass);
  return spots.length;
}
