// Shared layout, noise and geometry helpers for the garden.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { patch, mulberry } from "../core/engine.js";

export { mergeGeometries, mulberry };

export const WATER_Y = -0.22;
export const POND = { cx: 3, cz: 1, rx: 11, rz: 7.5 };
export const WALL_H = 3.3;
export const PAVILION = { x: 13.2, z: -7.2 };
export const BRIDGE = [
  [-5.2, -4.4],
  [-1.6, -1.8],
  [2.4, -3.9],
  [6.4, -1.6],
  [10.2, -4.6],
];

export const distToSeg = (px, pz, a, b) => {
  const vx = b[0] - a[0],
    vz = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * vx + (pz - a[1]) * vz) / (vx * vx + vz * vz)));
  return Math.hypot(px - a[0] - vx * t, pz - a[1] - vz * t);
};
const PAVE = [
  [-13, -24, 3, -14.22],
  [-6.4, -13.78, -3.8, -4.0],
  [9.9, -10.7, 16.6, -4.2],
];
const ROCKS = [
  [-10.5, -7.6, 1.25],
  [-2.2, -9.4, 0.75],
  [0.9, -7.0, 0.8],
  [-7.6, -5.6, 0.5],
];
/** True where nothing should grow: paving, the pavilion, rocks, the bridge. */
export function blocked(x, z) {
  for (const [x0, z0, x1, z1] of PAVE) if (x > x0 - 0.05 && x < x1 + 0.05 && z > z0 - 0.05 && z < z1 + 0.05) return true;
  if (Math.abs(x - PAVILION.x) < 2.95 && Math.abs(z - PAVILION.z) < 2.95) return true;
  for (const [rx, rz, rr] of ROCKS) if (Math.hypot(x - rx, z - rz) < rr) return true;
  for (let i = 0; i < BRIDGE.length - 1; i++) if (distToSeg(x, z, BRIDGE[i], BRIDGE[i + 1]) < 1.0) return true;
  return false;
}

export function hash3(x, y, z) {
  const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return h - Math.floor(h);
}
export function vnoise3(x, y, z) {
  const xi = Math.floor(x),
    yi = Math.floor(y),
    zi = Math.floor(z);
  const xf = x - xi,
    yf = y - yi,
    zf = z - zi;
  const u = xf * xf * (3 - 2 * xf),
    v = yf * yf * (3 - 2 * yf),
    w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  return l(
    l(l(hash3(xi, yi, zi), hash3(xi + 1, yi, zi), u), l(hash3(xi, yi + 1, zi), hash3(xi + 1, yi + 1, zi), u), v),
    l(l(hash3(xi, yi, zi + 1), hash3(xi + 1, yi, zi + 1), u), l(hash3(xi, yi + 1, zi + 1), hash3(xi + 1, yi + 1, zi + 1), u), v),
    w,
  );
}
export function fbm3(x, y, z, oct = 4) {
  let a = 0.5,
    s = 0;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise3(x, y, z);
    x = x * 2.03 + 7.1;
    y = y * 2.03 + 3.3;
    z = z * 2.03 + 5.7;
    a *= 0.5;
  }
  return s;
}

const pondR = (a) => 1 + 0.12 * Math.sin(a * 2 + 0.6) + 0.07 * Math.sin(a * 3 + 2.1) + 0.04 * Math.sin(a * 5 + 4.0);

/** The pond's shore as points (x, z). */
export function pondOutline(n = 140) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = pondR(a);
    pts.push(new THREE.Vector2(POND.cx + Math.cos(a) * POND.rx * r, POND.cz + Math.sin(a) * POND.rz * r));
  }
  return pts;
}
export function inPond(x, z, margin = 0.9) {
  const dx = (x - POND.cx) / POND.rx,
    dz = (z - POND.cz) / POND.rz;
  return Math.hypot(dx, dz) < pondR(Math.atan2(dz, dx)) * margin;
}

/** The water plane's rectangle as (minX, minZ, 1/sizeX, 1/sizeZ): world xz -> texture uv. */
export function pondRect() {
  const sizeX = POND.rx * 2.7,
    sizeZ = POND.rz * 2.7;
  return new THREE.Vector4(POND.cx - sizeX / 2, POND.cz - sizeZ / 2, 1 / sizeX, 1 / sizeZ);
}

/** A Shape lying in the XZ plane (shape coords are x, -z). */
export function shapeXZ(pts) {
  const s = new THREE.Shape();
  pts.forEach((p, i) => (i ? s.lineTo(p.x, -p.y) : s.moveTo(p.x, -p.y)));
  s.closePath();
  return s;
}
export function flatXZ(shape, y = 0, curveSegments = 1) {
  const g = new THREE.ShapeGeometry(shape, curveSegments);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}
export const rect = (x0, z0, x1, z1) => shapeXZ([new THREE.Vector2(x0, z0), new THREE.Vector2(x1, z0), new THREE.Vector2(x1, z1), new THREE.Vector2(x0, z1)]);

/** A tube through points with per-point radii. Optional color(i) and wind(i) -> [r,g,b] / [h,phase,flutter]. */
export function tube(points, radii, radial = 8, color = null, wind = null) {
  const n = points.length;
  const pos = new Float32Array(n * radial * 3);
  const nor = new Float32Array(n * radial * 3);
  const col = color ? new Float32Array(n * radial * 3) : null;
  const win = wind ? new Float32Array(n * radial * 3) : null;
  const idx = [];
  const dir = new THREE.Vector3(),
    n1 = new THREE.Vector3(),
    n2 = new THREE.Vector3(),
    ref = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    dir.subVectors(points[Math.min(i + 1, n - 1)], points[Math.max(i - 1, 0)]).normalize();
    ref.set(0, 1, 0);
    if (Math.abs(dir.y) > 0.95) ref.set(1, 0, 0);
    n1.crossVectors(dir, ref).normalize();
    n2.crossVectors(dir, n1).normalize();
    const c = color ? color(i) : null,
      w = wind ? wind(i) : null;
    for (let r = 0; r < radial; r++) {
      const a = (r / radial) * Math.PI * 2,
        cs = Math.cos(a),
        sn = Math.sin(a);
      const nx = n1.x * cs + n2.x * sn,
        ny = n1.y * cs + n2.y * sn,
        nz = n1.z * cs + n2.z * sn;
      const o = (i * radial + r) * 3;
      pos[o] = points[i].x + nx * radii[i];
      pos[o + 1] = points[i].y + ny * radii[i];
      pos[o + 2] = points[i].z + nz * radii[i];
      nor[o] = nx;
      nor[o + 1] = ny;
      nor[o + 2] = nz;
      if (col) {
        col[o] = c[0];
        col[o + 1] = c[1];
        col[o + 2] = c[2];
      }
      if (win) {
        win[o] = w[0];
        win[o + 1] = w[1];
        win[o + 2] = w[2];
      }
    }
  }
  for (let i = 0; i < n - 1; i++)
    for (let r = 0; r < radial; r++) {
      const a = i * radial + r,
        b = i * radial + ((r + 1) % radial),
        c = a + radial,
        d = b + radial;
      idx.push(a, b, c, b, d, c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  if (col) g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  if (win) g.setAttribute("aWind", new THREE.BufferAttribute(win, 3));
  g.setIndex(idx);
  return g;
}

/** A lumpy stone (unit size) for banks and accents. */
export function rockGeometry(seed, detail = 2, amp = 0.3) {
  let g = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute("uv");
  g.deleteAttribute("normal");
  g = mergeVertices(g);
  const rnd = mulberry(seed);
  const ox = rnd() * 50,
    oy = rnd() * 50,
    oz = rnd() * 50;
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const s = 1 + (fbm3(x * 1.4 + ox, y * 1.4 + oy, z * 1.4 + oz) - 0.5) * 2 * amp;
    p.setXYZ(i, x * s, y * s * 0.75, z * s);
  }
  g.computeVertexNormals();
  return g;
}

export function mergeVertices(g) {
  // local copy of the three.js helper's behaviour for position-only merging
  const pos = g.attributes.position;
  if (!g.index) {
    const seq = new Uint32Array(pos.count);
    for (let i = 0; i < pos.count; i++) seq[i] = i;
    g.setIndex(new THREE.BufferAttribute(seq, 1));
  }
  const map = new Map();
  const keep = [];
  const remap = new Int32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const key = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    let j = map.get(key);
    if (j === undefined) {
      j = keep.length;
      keep.push(i);
      map.set(key, j);
    }
    remap[i] = j;
  }
  const out = new THREE.BufferGeometry();
  const arr = new Float32Array(keep.length * 3);
  keep.forEach((i, j) => arr.set([pos.getX(i), pos.getY(i), pos.getZ(i)], j * 3));
  out.setAttribute("position", new THREE.BufferAttribute(arr, 3));
  if (g.index) {
    const src = g.index.array;
    const idx = new Uint32Array(src.length);
    for (let i = 0; i < src.length; i++) idx[i] = remap[src[i]];
    out.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  return out;
}

let crackTex = null;
/** Distance to the nearest cell border of a 3D Voronoi pattern, tiled every 8 cells: a cheap stand-in for a joint network. */
function crackTexture(n = 48, cells = 8) {
  if (crackTex) return crackTex;
  const data = new Uint8Array(n * n * n);
  const h = (x, y, z) => {
    const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const wrap = (c) => ((c % cells) + cells) % cells;
  for (let k = 0; k < n; k++)
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const px = (i / n) * cells,
          py = (j / n) * cells,
          pz = (k / n) * cells;
        const ix = Math.floor(px),
          iy = Math.floor(py),
          iz = Math.floor(pz);
        let d1 = 9,
          d2 = 9;
        for (let dz = -1; dz <= 1; dz++)
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              const cx = ix + dx,
                cy = iy + dy,
                cz = iz + dz;
              const wx = wrap(cx),
                wy = wrap(cy),
                wz = wrap(cz);
              const d = Math.hypot(cx + h(wx, wy, wz) - px, cy + h(wx + 31, wy + 17, wz + 5) - py, cz + h(wx + 7, wy + 43, wz + 23) - pz);
              if (d < d1) {
                d2 = d1;
                d1 = d;
              } else if (d < d2) d2 = d;
            }
        data[i + n * (j + n * k)] = Math.min(255, Math.round((d2 - d1) * 170));
      }
  crackTex = new THREE.Data3DTexture(data, n, n, n);
  crackTex.format = THREE.RedFormat;
  crackTex.type = THREE.UnsignedByteType;
  crackTex.minFilter = crackTex.magFilter = THREE.LinearFilter;
  crackTex.wrapS = crackTex.wrapT = crackTex.wrapR = THREE.RepeatWrapping;
  crackTex.unpackAlignment = 1;
  crackTex.needsUpdate = true;
  return crackTex;
}

/** Weathered grey stone; moss grows where water sits and the sun does not. Options add rain streaks, relief, joints and lichen. */
export function stoneMaterial(color = 0x8d8c86, key = "stone", extra = {}, opts = {}) {
  const mossAmt = opts.moss ?? 1,
    bumpAmt = opts.bump ?? 0,
    streakAmt = opts.streak ?? 0,
    crackAmt = opts.crack ?? 0;
  return patch(new THREE.MeshStandardMaterial({ color, roughness: 0.88, ...extra }), {
    key: `${key}:${mossAmt}:${bumpAmt}:${streakAmt}:${crackAmt}`,
    uniforms: crackAmt > 0 ? { tCrack: { value: crackTexture() } } : undefined,
    fragmentPars: crackAmt > 0 ? "precision highp sampler3D;\nuniform sampler3D tCrack;" : undefined,
    fragmentColor: /* glsl */ `
      float sn = fbm(vWPos * 3.0), sn2 = fbm(vWPos * 14.0);
      diffuseColor.rgb *= 0.72 + 0.4 * sn + 0.16 * (sn2 - 0.5);
      ${
        streakAmt > 0
          ? `// rain streaks down the faces
      diffuseColor.rgb *= 1.0 - ${(streakAmt * 0.4).toFixed(3)} * smoothstep(0.42, 0.7, fbm(vec3(vWPos.x * 7.0, vWPos.y * 0.9, vWPos.z * 7.0)));`
          : ""
      }
      ${
        crackAmt > 0
          ? `// hairline joints, and the dark seepage that runs down from them
      vec3 cq = vWPos * vec3(1.5, 0.85, 1.5) / 8.0;
      float ce = texture(tCrack, cq).r * 1.5;
      float crack = 1.0 - smoothstep(0.0, 0.05, ce);
      float seep = (1.0 - smoothstep(0.0, 0.24, texture(tCrack, cq + vec3(0.0, 0.012, 0.0)).r * 1.5)) * 0.6
                 + (1.0 - smoothstep(0.0, 0.24, texture(tCrack, cq + vec3(0.0, 0.03, 0.0)).r * 1.5)) * 0.4;
      diffuseColor.rgb *= 1.0 - ${(crackAmt * 0.5).toFixed(3)} * crack - ${(crackAmt * 0.28).toFixed(3)} * seep * (1.0 - crack);
      // lichen: pale blotches on the weathered faces
      float li = smoothstep(0.6, 0.68, fbm(vWPos * 5.0 + 21.0)) * smoothstep(0.35, 0.6, sn);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.5, 0.52, 0.4) * (0.8 + 0.4 * sn2), li * 0.55);`
          : ""
      }
      vec3 nW = inverseTransformDirection(normalize(vNormal), viewMatrix);
      // habitat: up-facing, low down, on the side away from the sun
      float hab = smoothstep(0.35, 0.8, nW.y) * (0.35 + 0.65 * smoothstep(1.8, 0.3, vWPos.y)) * (0.55 + 0.45 * smoothstep(-0.3, 0.4, -dot(nW, uSunDir)));
      float moss = smoothstep(0.42, 0.6, fbm(vWPos * 2.1 + 3.0) + 0.3 * (sn2 - 0.5)) * hab;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.24, 0.09) * (0.7 + 0.6 * sn2), moss * ${(mossAmt * 0.85).toFixed(3)});
    `,
    fragmentRoughness: /* glsl */ `roughnessFactor = clamp(roughnessFactor + (fbm(vWPos * 9.0) - 0.5) * 0.2, 0.3, 1.0);`,
    // fine relief from the same world-space noise that shapes the mesh, so the grain belongs to the form
    fragmentNormal:
      bumpAmt > 0
        ? /* glsl */ `{
      float e = 0.014;
      vec3 q = vWPos * 9.0;
      float n0 = fbm(q);
      vec3 g = vec3(fbm(q + vec3(e * 9.0, 0.0, 0.0)) - n0, fbm(q + vec3(0.0, e * 9.0, 0.0)) - n0, fbm(q + vec3(0.0, 0.0, e * 9.0)) - n0) / e;
      vec3 gv = (viewMatrix * vec4(g, 0.0)).xyz;
      gv -= normal * dot(gv, normal);
      normal = normalize(normal - gv * ${bumpAmt.toFixed(4)});
    }`
        : undefined,
  });
}
