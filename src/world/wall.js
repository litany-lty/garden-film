// The white walls: plaster, a moon gate, lattice windows and a tiled cap.
import * as THREE from "three";
import { patch } from "../core/engine.js";
import { WALL_H, mergeGeometries } from "./layout.js";

const plaster = () =>
  patch(new THREE.MeshStandardMaterial({ color: 0xcfcabd, roughness: 0.93 }), {
    key: "plaster",
    fragmentColor: /* glsl */ `
      float n1 = fbm(vWPos * 1.1);
      float fine = fbm(vWPos * 17.0);
      // rain streaks run down from under the cap
      float streak = fbm(vec3((vWPos.x + vWPos.z) * 2.6, vWPos.y * 0.22, 3.0));
      float streak2 = fbm(vec3((vWPos.x + vWPos.z) * 9.0, vWPos.y * 0.5, 11.0));
      float top = smoothstep(0.6, 3.3, vWPos.y);
      diffuseColor.rgb *= 0.92 + 0.08 * n1 + 0.05 * (fine - 0.5);
      diffuseColor.rgb *= 1.0 - 0.22 * smoothstep(0.5, 0.78, streak) * top - 0.1 * smoothstep(0.55, 0.8, streak2) * top;
      // the plinth: grey stone in uneven courses
      float plinth = smoothstep(0.52, 0.46, vWPos.y + 0.05 * (n1 - 0.5));
      vec3 stone = vec3(0.3, 0.31, 0.3) * (0.75 + 0.5 * fbm(vWPos * 5.0));
      stone *= 1.0 - 0.35 * smoothstep(0.0, 0.02, abs(fract(vWPos.y / 0.24) - 0.5) - 0.47);
      diffuseColor.rgb = mix(diffuseColor.rgb, stone, plinth);
      // damp at the foot, and moss where the water stays: low down, and under the cap
      float damp = smoothstep(1.1, 0.0, vWPos.y);
      diffuseColor.rgb *= mix(1.0, 0.8, damp * (0.4 + 0.6 * n1));
      float moss = smoothstep(0.52, 0.72, fbm(vWPos * 2.3 + 7.0)) * max(smoothstep(0.9, 0.1, vWPos.y), 0.7 * smoothstep(2.6, 3.25, vWPos.y));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.23, 0.09) * (0.7 + 0.6 * fine), moss * 0.8);
    `,
  });
const tile = () =>
  patch(new THREE.MeshStandardMaterial({ color: 0x35383c, roughness: 0.7 }), {
    key: "tile",
    fragmentColor: /* glsl */ `diffuseColor.rgb *= 0.78 + 0.45 * fbm(vWPos * 6.0);`,
  });
const brick = () =>
  patch(new THREE.MeshStandardMaterial({ color: 0x7b7c7d, roughness: 0.9 }), {
    key: "brick",
    fragmentColor: /* glsl */ `diffuseColor.rgb *= 0.8 + 0.4 * fbm(vWPos * 8.0);`,
  });

function lattice(group, cx, cy, size, mat) {
  const half = size / 2;
  const bars = [];
  const step = size / 4;
  const add = (x0, y0, x1, y1, t = 0.035, d = 0.07) => {
    const g = new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0), t, d);
    g.rotateZ(Math.atan2(y1 - y0, x1 - x0));
    g.translate(cx + (x0 + x1) / 2, cy + (y0 + y1) / 2, 0);
    bars.push(g);
  };
  for (let c = -size + step / 2; c < size; c += step) {
    for (const s of [1, -1]) {
      // the line x - s*y = c, clipped to the square
      const t0 = s > 0 ? Math.max(-half, -half - c) : Math.max(-half, c - half);
      const t1 = s > 0 ? Math.min(half, half - c) : Math.min(half, c + half);
      if (t1 - t0 > 0.08) add(c + s * t0, t0, c + s * t1, t1);
    }
  }
  add(-half, -half, half, -half, 0.06, 0.1);
  add(-half, half, half, half, 0.06, 0.1);
  add(-half, -half, -half, half, 0.06, 0.1);
  add(half, -half, half, half, 0.06, 0.1);
  const m = new THREE.Mesh(mergeGeometries(bars), mat);
  m.castShadow = m.receiveShadow = true;
  group.add(m);
}

function wallRun(ctx, { from, to, gate = null, windows = [] }) {
  const dx = to[0] - from[0],
    dz = to[1] - from[1];
  const len = Math.hypot(dx, dz);
  const group = new THREE.Group();
  group.position.set(from[0], 0, from[1]);
  group.rotation.y = Math.atan2(-dz, dx);
  const H = WALL_H,
    T = 0.4;

  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(len, 0);
  s.lineTo(len, H);
  s.lineTo(0, H);
  s.closePath();
  if (gate) {
    // a circle cut flat at the threshold
    const h = new THREE.Path();
    const dy = gate.floor - gate.cy;
    const half = Math.sqrt(gate.r * gate.r - dy * dy);
    const a0 = Math.atan2(dy, half);
    const a1 = Math.atan2(dy, -half) + Math.PI * 2;
    h.moveTo(gate.at + Math.cos(a0) * gate.r, gate.floor);
    for (let i = 1; i <= 48; i++) {
      const a = a0 + ((a1 - a0) * i) / 48;
      h.lineTo(gate.at + Math.cos(a) * gate.r, gate.cy + Math.sin(a) * gate.r);
    }
    h.closePath();
    s.holes.push(h);
  }
  for (const w of windows) {
    const h = new THREE.Path();
    const x0 = w.at - w.size / 2,
      x1 = w.at + w.size / 2,
      y0 = w.cy - w.size / 2,
      y1 = w.cy + w.size / 2;
    h.moveTo(x0, y0);
    h.lineTo(x1, y0);
    h.lineTo(x1, y1);
    h.lineTo(x0, y1);
    h.closePath();
    s.holes.push(h);
  }
  const body = new THREE.ExtrudeGeometry(s, { depth: T, bevelEnabled: false });
  body.translate(0, 0, -T / 2);
  const wall = new THREE.Mesh(body, plaster());
  wall.castShadow = wall.receiveShadow = true;
  group.add(wall);

  const br = brick();
  if (gate) {
    const ring = new THREE.RingGeometry(gate.r, gate.r + 0.17, 64);
    for (const z of [-T / 2 - 0.004, T / 2 + 0.004]) {
      const m = new THREE.Mesh(ring, br);
      m.position.set(gate.at, gate.cy, z);
      if (z < 0) m.rotation.y = Math.PI;
      m.receiveShadow = true;
      group.add(m);
    }
    const sill = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, T + 0.24), br);
    sill.position.set(gate.at, 0.07, 0);
    sill.castShadow = sill.receiveShadow = true;
    group.add(sill);
  }
  for (const w of windows) lattice(group, w.at, w.cy, w.size, br);

  // the tiled cap
  const tl = tile();
  const cap = new THREE.Shape();
  cap.moveTo(-0.48, 0);
  cap.lineTo(0.48, 0);
  cap.lineTo(0.08, 0.3);
  cap.lineTo(-0.08, 0.3);
  cap.closePath();
  const capGeo = new THREE.ExtrudeGeometry(cap, { depth: len, bevelEnabled: false });
  capGeo.rotateY(Math.PI / 2);
  capGeo.translate(0, H, 0);
  const capMesh = new THREE.Mesh(capGeo, tl);
  capMesh.castShadow = capMesh.receiveShadow = true;
  group.add(capMesh);
  const n = Math.floor(len / 0.26);
  const ridges = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.05, 0.5), tl, n * 2);
  const m4 = new THREE.Matrix4(),
    q = new THREE.Quaternion(),
    p = new THREE.Vector3(),
    one = new THREE.Vector3(1, 1, 1),
    ax = new THREE.Vector3(1, 0, 0);
  const slope = Math.atan2(0.3, 0.4);
  for (let i = 0; i < n; i++)
    for (const side of [-1, 1]) {
      p.set(0.13 + i * 0.26, H + 0.18, side * 0.28);
      q.setFromAxisAngle(ax, side > 0 ? -slope : Math.PI + slope);
      ridges.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), m4.compose(p, q, one));
    }
  ridges.castShadow = ridges.receiveShadow = true;
  group.add(ridges);
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(len, 0.1, 0.16), tl);
  ridge.position.set(len / 2, H + 0.33, 0);
  ridge.castShadow = true;
  group.add(ridge);

  ctx.scene.add(group);
  return group;
}

export function buildWalls(ctx) {
  wallRun(ctx, {
    from: [-20, -14],
    to: [20, -14],
    gate: { at: 15, cy: 1.32, r: 1.28, floor: 0.12 },
    windows: [
      { at: 22.5, cy: 1.8, size: 1.25 },
      { at: 29.5, cy: 1.8, size: 1.25 },
    ],
  });
  wallRun(ctx, { from: [-20, 16], to: [-20, -14], windows: [{ at: 14, cy: 1.8, size: 1.25 }] });
  wallRun(ctx, { from: [20, -14], to: [20, 6], windows: [{ at: 10, cy: 1.8, size: 1.25 }] });
}
