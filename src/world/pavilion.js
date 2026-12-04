// The pavilion: a square ting on a stone platform, with a curved pyramidal roof, tile rows, hip ridges and a gilt finial.
import * as THREE from "three";
import { patch } from "../core/engine.js";
import { PAVILION, tube, mergeGeometries, stoneMaterial } from "./layout.js";

export function buildPavilion(ctx) {
  const g = new THREE.Group();
  g.position.set(PAVILION.x, 0, PAVILION.z);
  const stone = stoneMaterial(0x9a988f, "platform");
  const red = patch(new THREE.MeshStandardMaterial({ color: 0x7c2418, roughness: 0.55 }), {
    key: "lacquer",
    fragmentColor: /* glsl */ `diffuseColor.rgb *= 0.78 + 0.45 * fbm(vWPos * vec3(9.0, 1.5, 9.0));`,
  });
  const paint = patch(new THREE.MeshStandardMaterial({ color: 0x1f4a4c, roughness: 0.6 }), { key: "paint" });
  const gold = patch(new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.32, metalness: 1.0 }), { key: "gold" });
  const tile = patch(new THREE.MeshStandardMaterial({ color: 0x33363a, roughness: 0.68, side: THREE.DoubleSide }), {
    key: "rooftile",
    fragmentColor: /* glsl */ `
      if (!gl_FrontFacing) diffuseColor.rgb = vec3(0.16, 0.07, 0.05);
      diffuseColor.rgb *= 0.75 + 0.5 * fbm(vWPos * 7.0);
    `,
  });
  const S = { stone: [], red: [], paint: [], gold: [] };
  const box = (list, w, h, d, x, y, z, a = 0) => {
    const b = new THREE.BoxGeometry(w, h, d);
    b.translate(x, y, z);
    if (a) b.rotateY(a);
    list.push(b);
  };

  const PH = 0.45,
    col = 1.9,
    CH = 3.0;
  box(S.stone, 5.4, PH, 5.4, 0, PH / 2, 0);
  for (let i = 0; i < 2; i++) box(S.stone, 0.32, 0.15, 2.2, -2.7 - 0.16 - i * 0.32, PH - 0.15 * (i + 1) + 0.075, 0);
  for (const [sx, sz] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]) {
    S.red.push(new THREE.CylinderGeometry(0.15, 0.16, CH, 20).translate(sx * col, PH + CH / 2, sz * col));
    S.stone.push(new THREE.CylinderGeometry(0.2, 0.26, 0.12, 20).translate(sx * col, PH + 0.06, sz * col));
  }
  const by = PH + CH - 0.16;
  for (let s = 0; s < 4; s++) {
    const a = (s * Math.PI) / 2;
    box(S.paint, 2 * col + 0.3, 0.32, 0.2, 0, by, col, a);
    box(S.gold, 2 * col + 0.32, 0.05, 0.22, 0, by + 0.19, col, a);
    for (let i = -2; i <= 2; i++) {
      box(S.paint, 0.3, 0.13, 0.3, i * 0.85, by + 0.3, col, a);
      box(S.paint, 0.5, 0.1, 0.7, i * 0.85, by + 0.42, col + 0.2, a);
    }
  }
  // the bench rail on three sides (the west side, towards the bridge, stays open)
  for (const s of [0, 1, 2]) {
    const a = (s * Math.PI) / 2;
    box(S.red, 2 * col - 0.3, 0.06, 0.38, 0, PH + 0.45, col, a);
    const back = new THREE.BoxGeometry(2 * col - 0.3, 0.5, 0.05);
    back.rotateX(0.35);
    back.translate(0, PH + 0.72, col + 0.2);
    back.rotateY(a);
    S.red.push(back);
    for (let i = -3; i <= 3; i++) box(S.red, 0.05, 0.45, 0.05, i * 0.52, PH + 0.225, col + 0.12, a);
  }
  for (const [list, mat] of [
    [S.stone, stone],
    [S.red, red],
    [S.paint, paint],
    [S.gold, gold],
  ]) {
    const m = new THREE.Mesh(mergeGeometries(list), mat);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
  }

  // ---- the roof: four curved slopes meeting at the apex, corners lifting and reaching out
  const y0 = PH + CH + 0.28,
    E = 2.8,
    H = 2.35,
    lift = 0.62;
  const P = (side, u, v, out = new THREE.Vector3()) => {
    const k = 1 - v,
      au = Math.abs(u);
    const ext = 1 + 0.08 * au * au * au * k;
    const lx = u * E * k * ext,
      lz = E * k * ext;
    out.set(lx, y0 + lift * au * au * au * k * k + H * Math.pow(v, 1.55), lz);
    const a = (side * Math.PI) / 2,
      c = Math.cos(a),
      s = Math.sin(a);
    const x = out.x * c + out.z * s,
      z = -out.x * s + out.z * c;
    out.x = x;
    out.z = z;
    return out;
  };
  const NU = 28,
    NV = 16;
  const rpos = [],
    ridx = [];
  for (let s = 0; s < 4; s++) {
    const base = rpos.length / 3;
    for (let j = 0; j <= NV; j++)
      for (let i = 0; i <= NU; i++) {
        const p = P(s, -1 + (2 * i) / NU, j / NV);
        rpos.push(p.x, p.y, p.z);
      }
    for (let j = 0; j < NV; j++)
      for (let i = 0; i < NU; i++) {
        const a = base + j * (NU + 1) + i,
          b = a + 1,
          c = a + NU + 1,
          d = c + 1;
        ridx.push(a, b, d, a, d, c);
      }
  }
  const roofGeo = new THREE.BufferGeometry();
  roofGeo.setAttribute("position", new THREE.Float32BufferAttribute(rpos, 3));
  roofGeo.setIndex(ridx);
  roofGeo.computeVertexNormals();
  const roof = new THREE.Mesh(roofGeo, tile);
  roof.castShadow = roof.receiveShadow = true;
  g.add(roof);

  // tile rows and hip ridges
  const rows = [];
  const NR = 26;
  for (let s = 0; s < 4; s++) {
    for (let r = 0; r < NR; r++) {
      const u = -0.94 + (1.88 * r) / (NR - 1);
      const pts = [],
        rad = [];
      for (let j = 0; j <= 10; j++) {
        const p = P(s, u, 0.02 + (0.9 * j) / 10);
        p.y += 0.03;
        pts.push(p);
        rad.push(0.038);
      }
      rows.push(tube(pts, rad, 5));
    }
    const pts = [],
      rad = [];
    for (let j = 0; j <= 12; j++) {
      const v = j / 12;
      const p = P(s, 1, v);
      p.y += 0.07;
      pts.push(p);
      rad.push(0.075 - 0.02 * v);
    }
    const tip = P(s, 1, 0);
    const out = new THREE.Vector3(tip.x, 0, tip.z).normalize();
    pts.unshift(new THREE.Vector3(tip.x + out.x * 0.22, tip.y + 0.2, tip.z + out.z * 0.22));
    rad.unshift(0.05);
    rows.push(tube(pts, rad, 6));
  }
  const rowMesh = new THREE.Mesh(mergeGeometries(rows), tile);
  rowMesh.castShadow = rowMesh.receiveShadow = true;
  g.add(rowMesh);

  // the eave board
  const fpos = [],
    fidx = [];
  for (let s = 0; s < 4; s++) {
    const base = fpos.length / 3;
    for (let i = 0; i <= NU; i++) {
      const p = P(s, -1 + (2 * i) / NU, 0);
      fpos.push(p.x, p.y + 0.005, p.z, p.x, p.y - 0.1, p.z);
    }
    for (let i = 0; i < NU; i++) {
      const a = base + i * 2;
      fidx.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }
  }
  const fasciaGeo = new THREE.BufferGeometry();
  fasciaGeo.setAttribute("position", new THREE.Float32BufferAttribute(fpos, 3));
  fasciaGeo.setIndex(fidx);
  fasciaGeo.computeVertexNormals();
  const fascia = new THREE.Mesh(fasciaGeo, red);
  fascia.castShadow = true;
  g.add(fascia);

  // the finial
  const prof = [
    [0, 0],
    [0.26, 0],
    [0.28, 0.07],
    [0.18, 0.13],
    [0.13, 0.22],
    [0.22, 0.34],
    [0.26, 0.48],
    [0.2, 0.62],
    [0.09, 0.72],
    [0.05, 0.9],
    [0, 1.05],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  const finial = new THREE.Mesh(new THREE.LatheGeometry(prof, 24).translate(0, y0 + H - 0.05, 0), gold);
  finial.castShadow = true;
  g.add(finial);

  // red lanterns under the eaves
  const lant = [],
    lgold = [];
  for (const [sx, sz] of [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ]) {
    const lx = sx * 2.2,
      lz = sz * 2.2,
      ly = y0 - 0.28;
    lant.push(new THREE.SphereGeometry(0.17, 14, 10).scale(1, 1.15, 1).translate(lx, ly, lz));
    lant.push(new THREE.CylinderGeometry(0.012, 0.012, 0.24, 6).translate(lx, ly - 0.36, lz));
    lgold.push(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 10).translate(lx, ly + 0.2, lz));
    lgold.push(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 10).translate(lx, ly - 0.2, lz));
    lgold.push(new THREE.CylinderGeometry(0.006, 0.006, 0.5, 5).translate(lx, ly + 0.46, lz));
  }
  const lanternMat = patch(new THREE.MeshStandardMaterial({ color: 0xb8281c, roughness: 0.55, emissive: 0x7a1408, emissiveIntensity: 0.5 }), { key: "lanternred" });
  const lm = new THREE.Mesh(mergeGeometries(lant), lanternMat);
  lm.castShadow = true;
  g.add(lm);
  const gm = new THREE.Mesh(mergeGeometries(lgold), gold);
  g.add(gm);

  ctx.scene.add(g);
  return g;
}
