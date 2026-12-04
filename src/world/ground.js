// The ground: moss and soil with the pond cut out, paved paths, the bank, shore stones and lotus leaves.
import * as THREE from "three";
import { patch, mulberry } from "../core/engine.js";
import { WATER_Y, POND, BRIDGE, PAVILION, pondOutline, inPond, shapeXZ, flatXZ, rect, rockGeometry, stoneMaterial, distToSeg } from "./layout.js";

const nearBridge = (x, z, d) => BRIDGE.slice(1).some((b, i) => distToSeg(x, z, BRIDGE[i], b) < d);

/** A lotus leaf painted on a canvas: paler navel, dark blade, brown rim, forked ribs (after the koi-pond garden's lily texture, MIT). */
function lilyTexture() {
  const N = 512,
    cv = document.createElement("canvas");
  cv.width = cv.height = N;
  const g = cv.getContext("2d"),
    c = N / 2;
  const grd = g.createRadialGradient(c, c, 4, c, c, c);
  grd.addColorStop(0, "#93a653");
  grd.addColorStop(0.1, "#66853a");
  grd.addColorStop(0.7, "#4a6b2e");
  grd.addColorStop(0.93, "#42612b");
  grd.addColorStop(1, "#70442f");
  g.fillStyle = grd;
  g.fillRect(0, 0, N, N);
  // blotches, so no two leaves look alike
  const rnd = mulberry(23);
  for (let i = 0; i < 90; i++) {
    const a = rnd() * 6.283,
      r = Math.sqrt(rnd()) * c * 0.95,
      s = 8 + rnd() * 26;
    g.fillStyle = rnd() < 0.5 ? "rgba(30,50,16,0.10)" : "rgba(150,170,80,0.08)";
    g.beginPath();
    g.ellipse(c + Math.cos(a) * r, c + Math.sin(a) * r, s, s * (0.5 + rnd() * 0.5), rnd() * 3.14, 0, 6.283);
    g.fill();
  }
  g.lineCap = "round";
  const ribs = 22;
  for (let i = 0; i < ribs; i++) {
    const a = (i / ribs) * Math.PI * 2 + 0.14;
    g.strokeStyle = "rgba(176,200,112,0.46)";
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(c, c);
    g.lineTo(c + Math.cos(a) * c * 0.96, c + Math.sin(a) * c * 0.96);
    g.stroke();
    g.strokeStyle = "rgba(176,200,112,0.26)";
    g.lineWidth = 1.4;
    for (const s of [-1, 1]) {
      const a2 = a + s * 0.07,
        r0 = c * 0.62;
      g.beginPath();
      g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
      g.lineTo(c + Math.cos(a2) * c * 0.96, c + Math.sin(a2) * c * 0.96);
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** A soft round shadow for under the floating leaves: the water takes no shadow maps. */
function blobTexture() {
  const N = 128,
    cv = document.createElement("canvas");
  cv.width = cv.height = N;
  const g = cv.getContext("2d"),
    c = N / 2;
  const grd = g.createRadialGradient(c, c, 0, c, c, c);
  grd.addColorStop(0, "rgba(0,0,0,0.9)");
  grd.addColorStop(0.62, "rgba(0,0,0,0.75)");
  grd.addColorStop(0.84, "rgba(0,0,0,0.3)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, N, N);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildGround(ctx) {
  const { scene } = ctx;
  const rnd = mulberry(11);
  const outline = pondOutline();

  // ---- land
  const land = shapeXZ([new THREE.Vector2(-600, -600), new THREE.Vector2(600, -600), new THREE.Vector2(600, 600), new THREE.Vector2(-600, 600)]);
  const hole = new THREE.Path();
  outline.forEach((p, i) => (i ? hole.lineTo(p.x, -p.y) : hole.moveTo(p.x, -p.y)));
  hole.closePath();
  land.holes.push(hole);
  const earth = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), {
    key: "earth",
    fragmentColor: /* glsl */ `
      float n = fbm(vWPos * 1.7), n2 = fbm(vWPos * 9.0 + 11.0), n3 = fbm(vWPos * 31.0 + 5.0);
      float big = fbm(vWPos * 0.33 + 4.0);
      vec3 moss = vec3(0.16, 0.27, 0.09), soil = vec3(0.24, 0.21, 0.15);
      vec3 col = mix(soil, moss, smoothstep(0.3, 0.5, n + (n2 - 0.5) * 0.5 + (big - 0.5) * 0.35)) * (0.66 + 0.45 * n2 + 0.3 * n3);
      // deeper moss cushions, and small stones showing through
      col = mix(col, vec3(0.09, 0.18, 0.06) * (0.7 + 0.6 * n3), smoothstep(0.55, 0.75, fbm(vWPos * 4.3 + 9.0)) * 0.6);
      col = mix(col, vec3(0.42, 0.41, 0.38) * (0.7 + 0.5 * n3), smoothstep(0.8, 0.86, vnoise(vWPos * 21.0)) * 0.75);
      // fallen leaves in autumn
      col = mix(col, mix(vec3(0.72, 0.44, 0.07), vec3(0.55, 0.15, 0.05), hash13(floor(vWPos * 8.0))), smoothstep(0.7, 0.78, vnoise(vWPos * 8.0)) * uSeason.z * 0.85);
      diffuseColor.rgb = col;
    `,
  });
  const landMesh = new THREE.Mesh(flatXZ(land, 0), earth);
  landMesh.receiveShadow = true;
  scene.add(landMesh);

  // ---- paving: stone slabs laid in a running bond
  const paveMat = patch(new THREE.MeshStandardMaterial({ color: 0x9d9b92, roughness: 0.86 }), {
    key: "pave",
    fragmentColor: /* glsl */ `
      vec2 p = vWPos.xz / vec2(0.9, 0.55);
      p.x += step(1.0, mod(p.y, 2.0)) * 0.5;
      vec2 cell = floor(p), f = fract(p);
      float edge = min(min(f.x, 1.0 - f.x) * 0.9, min(f.y, 1.0 - f.y) * 0.55);
      float j = smoothstep(0.0, 0.024, edge);
      float r = hash13(vec3(cell, 7.0));
      float grain = fbm(vWPos * 9.0);
      diffuseColor.rgb *= mix(0.3, 1.0, j) * (0.76 + 0.3 * r) * (0.88 + 0.24 * grain);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.22, 0.09), (1.0 - j) * smoothstep(0.45, 0.7, fbm(vWPos * 2.3)) * 0.7);
      // a few fallen leaves in autumn
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.72, 0.44, 0.07), vec3(0.55, 0.15, 0.05), hash13(floor(vWPos * 6.0))), smoothstep(0.8, 0.86, vnoise(vWPos * 6.0)) * uSeason.z * 0.8);
    `,
  });
  const pave = (shape, y = 0.015) => {
    const m = new THREE.Mesh(flatXZ(shape, y), paveMat);
    m.receiveShadow = true;
    scene.add(m);
  };
  pave(rect(-13, -24, 3, -14.22)); // the entrance court, north of the wall
  pave(rect(-6.4, -13.78, -3.8, -4.0)); // from the moon gate to the bridge
  pave(rect(9.9, -10.7, 16.6, -4.2)); // around the pavilion

  // ---- the bank: a band from the shore down under the water
  const bp = [];
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i],
      b = outline[(i + 1) % outline.length];
    bp.push(a.x, 0.03, a.y, b.x, 0.03, b.y, b.x, -0.8, b.y, a.x, 0.03, a.y, b.x, -0.8, b.y, a.x, -0.8, a.y);
  }
  const bankGeo = new THREE.BufferGeometry();
  bankGeo.setAttribute("position", new THREE.Float32BufferAttribute(bp, 3));
  bankGeo.computeVertexNormals();
  const bank = new THREE.Mesh(bankGeo, stoneMaterial(0x6c6b63, "bank", { side: THREE.DoubleSide }));
  bank.receiveShadow = true;
  scene.add(bank);

  // ---- shore stones
  const stoneGeo = rockGeometry(5, 2, 0.32);
  const count = 70;
  const stones = new THREE.InstancedMesh(stoneGeo, stoneMaterial(0x86857e, "shore"), count);
  const m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    e = new THREE.Euler(),
    s = new THREE.Vector3(),
    p = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const o = outline[Math.floor((i / count) * outline.length)];
    const dx = o.x - POND.cx,
      dz = o.y - POND.cz,
      dl = Math.hypot(dx, dz);
    const out = -0.05 + rnd() * 0.7;
    p.set(o.x + (dx / dl) * out, -0.2 + rnd() * 0.14, o.y + (dz / dl) * out);
    e.set((rnd() - 0.5) * 1.3, rnd() * 6.28, (rnd() - 0.5) * 1.3);
    q.setFromEuler(e);
    const big = rnd() < 0.22 ? 1.7 : 1;
    s.set((0.3 + rnd() * 0.55) * big, (0.22 + rnd() * 0.3) * big, (0.3 + rnd() * 0.5) * big);
    stones.setMatrixAt(i, m4.compose(p, q, s));
  }
  stones.castShadow = stones.receiveShadow = true;
  scene.add(stones);

  // ---- lotus leaves: floating pads, and a few raised on stems
  const pad = new THREE.CircleGeometry(1, 56, 0.1, Math.PI * 2 - 0.2);
  pad.rotateX(-Math.PI / 2);
  const pp = pad.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const x = pp.getX(i),
      z = pp.getZ(i),
      r = Math.hypot(x, z),
      a = Math.atan2(z, x);
    // a shallow dish with a ruffled, uneven rim
    const w = r > 0.5 ? 1 + 0.045 * Math.sin(a * 5.0 + 1.3) + 0.02 * Math.sin(a * 11.0) : 1;
    pp.setXYZ(i, x * w, 0.05 * r * r + (r > 0.5 ? 0.03 * Math.sin(a * 7.0) : 0), z * w);
  }
  pad.computeVertexNormals();
  const lotusMat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, map: lilyTexture(), roughness: 0.42, side: THREE.DoubleSide }), {
    key: "lotus",
    // small in spring, full in summer, withered and brown in autumn, gone in winter
    vertexTransform: "transformed.xz *= uPad;",
    fragmentColor: /* glsl */ `diffuseColor.rgb *= 0.86 + 0.28 * fbm(vWPos * 7.0);`,
    fragmentTint: "diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.33, 0.25, 0.1) * (0.6 + 0.8 * fbm(vWPos * 7.0)), uSeason.z * 0.85);",
  });
  const spots = [];
  const clusters = [
    [-1.5, 2.6, 2.6, 34],
    [5.5, 3.4, 2.8, 36],
    [1.5, -0.6, 1.8, 16],
    [8.5, 0.6, 1.6, 14],
  ];
  for (const [cx, cz, rad, n] of clusters) {
    for (let i = 0; i < n; i++) {
      const a = rnd() * 6.283,
        r = Math.sqrt(rnd()) * rad;
      const x = cx + Math.cos(a) * r,
        z = cz + Math.sin(a) * r;
      if (!inPond(x, z, 0.86) || nearBridge(x, z, 1.5)) continue;
      if (x > PAVILION.x - 3.2 && z < PAVILION.z + 3.2) continue;
      if (spots.some((o) => Math.hypot(o.x - x, o.z - z) < 0.62)) continue;
      spots.push({ x, z, r: 0.26 + rnd() * 0.3 });
    }
  }
  const raised = spots.filter((_, i) => i % 6 === 0);
  const pads = new THREE.InstancedMesh(pad, lotusMat, spots.length);
  const floating = spots.filter((o) => !raised.includes(o));
  const blobMat = patch(new THREE.MeshBasicMaterial({ map: blobTexture(), color: 0x000000, transparent: true, opacity: 0.6, depthWrite: false }), {
    key: "blob",
    noSnow: true,
    vertexTransform: "transformed.xz *= uPad;",
  });
  const blobs = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), blobMat, floating.length);
  const col = new THREE.Color();
  const stems = [];
  let nb = 0;
  spots.forEach((o, i) => {
    const up = raised.includes(o);
    p.set(o.x, WATER_Y + (up ? 0.28 + rnd() * 0.4 : 0.012), o.z);
    e.set(up ? (rnd() - 0.5) * 0.7 : 0, rnd() * 6.28, up ? (rnd() - 0.5) * 0.7 : 0);
    q.setFromEuler(e);
    s.setScalar(up ? o.r * 0.85 : o.r);
    pads.setMatrixAt(i, m4.compose(p, q, s));
    // the texture carries the colour; the instance only tints it, so no two leaves match
    pads.setColorAt(i, col.setRGB(0.82 + rnd() * 0.34, 0.88 + rnd() * 0.26, 0.72 + rnd() * 0.34));
    if (up) stems.push([o.x, o.z, p.y]);
    else {
      p.set(o.x, WATER_Y + 0.004, o.z);
      s.setScalar(o.r * 1.2);
      blobs.setMatrixAt(nb++, m4.compose(p, q, s));
    }
  });
  pads.castShadow = pads.receiveShadow = true;
  scene.add(pads);
  blobs.renderOrder = 1;
  scene.add(blobs);
  if (stems.length) {
    const sg = [];
    for (const [x, z, y] of stems) {
      const g = new THREE.CylinderGeometry(0.012, 0.016, y - WATER_Y + 0.5, 6);
      g.translate(x, (y + WATER_Y - 0.5) / 2, z);
      sg.push(g);
    }
    const stemMesh = new THREE.Mesh(
      mergeGeometriesLocal(sg),
      patch(new THREE.MeshStandardMaterial({ color: 0x4c6a2c, roughness: 0.6 }), {
        key: "stem",
        // the stems go down with the leaves
        vertexTransform: `transformed.y = mix(${WATER_Y - 0.6}, transformed.y, smoothstep(0.05, 0.3, uPad));`,
      }),
    );
    stemMesh.castShadow = true;
    scene.add(stemMesh);
  }
}

// mergeGeometries needs every geometry to carry the same attributes; boxes and cylinders both have position/normal/uv.
import { mergeGeometries as mergeGeometriesLocal } from "three/addons/utils/BufferGeometryUtils.js";
