// The zigzag bridge: stone slabs on piers, low railings, square landings at the turns.
import * as THREE from "three";
import { BRIDGE, mergeGeometries, stoneMaterial } from "./layout.js";

export function buildBridge(ctx) {
  const deckY = 0.3,
    W = 1.5,
    T = 0.16;
  const geos = [];
  const place = (g, lx, ly, lz, ang, cx, cz) => {
    g.translate(lx, ly, lz);
    g.rotateY(ang);
    g.translate(cx, 0, cz);
    geos.push(g);
  };
  for (let s = 0; s < BRIDGE.length - 1; s++) {
    const [x0, z0] = BRIDGE[s],
      [x1, z1] = BRIDGE[s + 1];
    const len = Math.hypot(x1 - x0, z1 - z0),
      ang = Math.atan2(-(z1 - z0), x1 - x0);
    const cx = (x0 + x1) / 2,
      cz = (z0 + z1) / 2;
    place(new THREE.BoxGeometry(len, T, W), 0, deckY - T / 2, 0, ang, cx, cz);
    const n = Math.max(2, Math.round(len / 2.2));
    for (let i = 1; i < n; i++) place(new THREE.BoxGeometry(0.42, deckY - T + 1.0, W * 0.78), -len / 2 + (len * i) / n, (deckY - T - 1.0) / 2, 0, ang, cx, cz);
    for (const side of [-1, 1]) {
      const m = Math.max(2, Math.round(len / 1.3));
      for (let i = 0; i <= m; i++) place(new THREE.BoxGeometry(0.13, 0.5, 0.13), -len / 2 + (len * i) / m, deckY + 0.25, side * (W / 2 - 0.1), ang, cx, cz);
      place(new THREE.BoxGeometry(len, 0.07, 0.09), 0, deckY + 0.46, side * (W / 2 - 0.1), ang, cx, cz);
      place(new THREE.BoxGeometry(len, 0.05, 0.06), 0, deckY + 0.2, side * (W / 2 - 0.1), ang, cx, cz);
    }
  }
  // landings at the turns, a little proud so the decks do not fight where they meet
  for (const [x, z] of BRIDGE) {
    geos.push(new THREE.BoxGeometry(W + 0.36, T + 0.03, W + 0.36).translate(x, deckY - T / 2 + 0.015, z));
    geos.push(new THREE.BoxGeometry(0.5, deckY - T + 1.0, 0.5).translate(x, (deckY - T - 1.0) / 2, z));
  }
  // a step down to the path at the west end
  geos.push(new THREE.BoxGeometry(W + 0.2, 0.16, 0.6).translate(BRIDGE[0][0], 0.08, BRIDGE[0][1] - 1.15));
  const mesh = new THREE.Mesh(mergeGeometries(geos), stoneMaterial(0xa3a199, "bridge"));
  mesh.castShadow = mesh.receiveShadow = true;
  ctx.scene.add(mesh);
  return mesh;
}
