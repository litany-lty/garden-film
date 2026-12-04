// The Taihu stone: a signed distance field (blobs, wrinkles, holes) meshed with surface nets.
import * as THREE from "three";
import { mulberry } from "../core/engine.js";
import { fbm3, stoneMaterial } from "./layout.js";

const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
const smax = (a, b, k) => -smin(-a, -b, k);

export function rockGeometry(seed, sight = null) {
  const rnd = mulberry(seed);
  const blobs = [
    { c: [0.0, 1.05, 0.0], r: [0.52, 1.05, 0.42] },
    { c: [0.16, 2.25, 0.04], r: [0.46, 0.95, 0.38] },
    { c: [-0.18, 3.05, -0.04], r: [0.36, 0.62, 0.3] },
    { c: [0.38, 1.55, 0.16], r: [0.3, 0.62, 0.28] },
    { c: [-0.36, 1.9, -0.1], r: [0.26, 0.55, 0.26] },
  ];
  const holes = [];
  for (let i = 0; i < 46; i++) {
    const a = rnd() * Math.PI * 2,
      rr = Math.sqrt(rnd()) * 0.52;
    // tall ovals: the stone is eaten out along its length
    holes.push({ c: [Math.cos(a) * rr, 0.5 + rnd() * 3.0, Math.sin(a) * rr * 0.8], r: 0.1 + rnd() * rnd() * 0.22, e: 1.2 + rnd() * 0.8 });
  }
  const ox = rnd() * 40,
    oy = rnd() * 40,
    oz = rnd() * 40;
  const sdf = (x, y, z) => {
    let d = 1e9;
    for (const b of blobs) {
      const qx = (x - b.c[0]) / b.r[0],
        qy = (y - b.c[1]) / b.r[1],
        qz = (z - b.c[2]) / b.r[2];
      d = smin(d, (Math.sqrt(qx * qx + qy * qy + qz * qz) - 1) * Math.min(b.r[0], b.r[1], b.r[2]), 0.22);
    }
    d += (fbm3(x * 2.4 + ox, y * 2.4 + oy, z * 2.4 + oz) - 0.5) * 0.3 + (fbm3(x * 5.2 + ox, y * 5.2 + oy, z * 5.2 + oz) - 0.5) * 0.05;
    for (const h of holes) {
      const dx = x - h.c[0],
        dy = (y - h.c[1]) / h.e,
        dz = z - h.c[2];
      d = smax(d, h.r - Math.sqrt(dx * dx + dy * dy + dz * dz), 0.1);
    }
    if (sight) {
      // a tunnel along the line of sight to the sun, so the stone is see-through (透) from the middle of the shot
      const px = x - sight.o[0],
        py = y - sight.o[1],
        pz = z - sight.o[2];
      const t = px * sight.d[0] + py * sight.d[1] + pz * sight.d[2];
      if (t > 0.4) {
        const cx = px - sight.d[0] * t,
          cy = py - sight.d[1] * t,
          cz = pz - sight.d[2] * t;
        const rr = sight.r * (1.0 + 0.2 * Math.sin(t * 4.3 + 1.0));
        d = smax(d, rr - Math.sqrt(cx * cx + cy * cy + cz * cz), 0.09);
      }
    }
    return Math.max(d, -y);
  };

  const res = 0.023;
  const min = [-1.1, -0.03, -0.95],
    max = [1.1, 3.9, 0.95];
  const nx = Math.ceil((max[0] - min[0]) / res) + 1,
    ny = Math.ceil((max[1] - min[1]) / res) + 1,
    nz = Math.ceil((max[2] - min[2]) / res) + 1;
  const vals = new Float32Array(nx * ny * nz);
  let q = 0;
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) vals[q++] = sdf(min[0] + i * res, min[1] + j * res, min[2] + k * res);
  // Opening (erode, then dilate) with a small cube. A sheet thinner than two cells would be meshed as two surfaces
  // a hair apart, and those shade as a patch of triangles. Away from thin parts the field comes back unchanged.
  {
    const w = 2,
      total = nx * ny * nz,
      a = new Float32Array(total),
      b = new Float32Array(total);
    const sweep = (src, dst, axis, fn) => {
      const n = axis === 0 ? nx : axis === 1 ? ny : nz,
        step = axis === 0 ? 1 : axis === 1 ? nx : nx * ny;
      for (let p = 0; p < total; p++) {
        const c = Math.floor(p / step) % n,
          lo = Math.max(0, c - w),
          hi = Math.min(n - 1, c + w);
        let v = src[p];
        for (let t = lo; t <= hi; t++) {
          const u = src[p + (t - c) * step];
          if (fn === 0 ? u < v : u > v) v = u;
        }
        dst[p] = v;
      }
    };
    sweep(vals, a, 0, 0);
    sweep(a, b, 1, 0);
    sweep(b, a, 2, 0);
    sweep(a, b, 0, 1);
    sweep(b, a, 1, 1);
    sweep(a, vals, 2, 1);
  }
  const at = (i, j, k) => vals[i + nx * (j + ny * k)];
  const sample = (x, y, z) => {
    const fx = Math.min(nx - 1.001, Math.max(0, (x - min[0]) / res)),
      fy = Math.min(ny - 1.001, Math.max(0, (y - min[1]) / res)),
      fz = Math.min(nz - 1.001, Math.max(0, (z - min[2]) / res));
    const i = Math.floor(fx),
      j = Math.floor(fy),
      k = Math.floor(fz);
    const tx = fx - i,
      ty = fy - j,
      tz = fz - k;
    const l = (a, b, t) => a + (b - a) * t;
    return l(
      l(l(at(i, j, k), at(i + 1, j, k), tx), l(at(i, j + 1, k), at(i + 1, j + 1, k), tx), ty),
      l(l(at(i, j, k + 1), at(i + 1, j, k + 1), tx), l(at(i, j + 1, k + 1), at(i + 1, j + 1, k + 1), tx), ty),
      tz,
    );
  };

  // ---- surface nets
  const cellV = new Int32Array((nx - 1) * (ny - 1) * (nz - 1)).fill(-1);
  const cidx = (i, j, k) => i + (nx - 1) * (j + (ny - 1) * k);
  const verts = [];
  const CO = [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
    [1, 1, 0],
    [0, 0, 1],
    [1, 0, 1],
    [0, 1, 1],
    [1, 1, 1],
  ];
  const ED = [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
    [0, 2],
    [1, 3],
    [4, 6],
    [5, 7],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ];
  const cv = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        let mask = 0;
        for (let c = 0; c < 8; c++) {
          const v = at(i + CO[c][0], j + CO[c][1], k + CO[c][2]);
          cv[c] = v;
          if (v < 0) mask |= 1 << c;
        }
        if (mask === 0 || mask === 255) continue;
        let sx = 0,
          sy = 0,
          sz = 0,
          n = 0;
        for (const [a, b] of ED) {
          const va = cv[a],
            vb = cv[b];
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          sx += CO[a][0] + (CO[b][0] - CO[a][0]) * t;
          sy += CO[a][1] + (CO[b][1] - CO[a][1]) * t;
          sz += CO[a][2] + (CO[b][2] - CO[a][2]) * t;
          n++;
        }
        cellV[cidx(i, j, k)] = verts.length / 3;
        verts.push(min[0] + (i + sx / n) * res, min[1] + (j + sy / n) * res, min[2] + (k + sz / n) * res);
      }
  const indices = [];
  const quad = (a, b, c, d) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    indices.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const v0 = at(i, j, k);
        if (v0 < 0 !== at(i + 1, j, k) < 0) quad(cellV[cidx(i, j - 1, k - 1)], cellV[cidx(i, j, k - 1)], cellV[cidx(i, j, k)], cellV[cidx(i, j - 1, k)]);
        if (v0 < 0 !== at(i, j + 1, k) < 0) quad(cellV[cidx(i - 1, j, k - 1)], cellV[cidx(i - 1, j, k)], cellV[cidx(i, j, k)], cellV[cidx(i, j, k - 1)]);
        if (v0 < 0 !== at(i, j, k + 1) < 0) quad(cellV[cidx(i - 1, j - 1, k)], cellV[cidx(i, j - 1, k)], cellV[cidx(i, j, k)], cellV[cidx(i - 1, j, k)]);
      }

  // ---- normals from the field, and a cavity term for the vertex colours
  const nv = verts.length / 3;
  const pos = new Float32Array(verts);
  const nor = new Float32Array(nv * 3);
  const col = new Float32Array(nv * 3);
  const e = res * 1.5;
  const grad = [0, 0, 0];
  for (let i = 0; i < nv; i++) {
    const x = pos[i * 3],
      y = pos[i * 3 + 1],
      z = pos[i * 3 + 2];
    grad[0] = sample(x + e, y, z) - sample(x - e, y, z);
    grad[1] = sample(x, y + e, z) - sample(x, y - e, z);
    grad[2] = sample(x, y, z + e) - sample(x, y, z - e);
    const gl = Math.hypot(grad[0], grad[1], grad[2]) || 1;
    const ax = grad[0] / gl,
      ay = grad[1] / gl,
      az = grad[2] / gl;
    nor[i * 3] = ax;
    nor[i * 3 + 1] = ay;
    nor[i * 3 + 2] = az;
    let ao = 0;
    for (const d of [0.05, 0.12, 0.26]) ao += Math.min(1, Math.max(0, sample(x + ax * d, y + ay * d, z + az * d) / d));
    const c = 0.34 + 0.66 * (ao / 3);
    col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = c;
  }
  // ---- make every triangle face outwards
  for (let t = 0; t < indices.length; t += 3) {
    const a = indices[t] * 3,
      b = indices[t + 1] * 3,
      c = indices[t + 2] * 3;
    const ux = pos[b] - pos[a],
      uy = pos[b + 1] - pos[a + 1],
      uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a],
      vy = pos[c + 1] - pos[a + 1],
      vz = pos[c + 2] - pos[a + 2];
    const fx = uy * vz - uz * vy,
      fy = uz * vx - ux * vz,
      fz = ux * vy - uy * vx;
    if (fx * (nor[a] + nor[b] + nor[c]) + fy * (nor[a + 1] + nor[b + 1] + nor[c + 1]) + fz * (nor[a + 2] + nor[b + 2] + nor[c + 2]) < 0) {
      const tmp = indices[t + 1];
      indices[t + 1] = indices[t + 2];
      indices[t + 2] = tmp;
    }
  }
  // the cavity term is per vertex: average it over the neighbours a few times, so it reads as soft darkening and not as triangles
  {
    const nbr = Array.from({ length: nv }, () => []);
    for (let t = 0; t < indices.length; t += 3) {
      const a = indices[t],
        b = indices[t + 1],
        c = indices[t + 2];
      nbr[a].push(b, c);
      nbr[b].push(a, c);
      nbr[c].push(a, b);
    }
    let cur = new Float32Array(nv),
      nxt = new Float32Array(nv);
    for (let i = 0; i < nv; i++) cur[i] = col[i * 3];
    for (let it = 0; it < 4; it++) {
      for (let i = 0; i < nv; i++) {
        let s = cur[i] * 2,
          w = 2;
        for (const j of nbr[i]) {
          s += cur[j];
          w++;
        }
        nxt[i] = s / w;
      }
      [cur, nxt] = [nxt, cur];
    }
    for (let i = 0; i < nv; i++) col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = cur[i];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(indices);
  return g;
}

export function buildRock(ctx, x, z, scale = 1, seed = 3, rot = 0, sight = null) {
  let local = null;
  if (sight) {
    // the line of sight in the mesh's own space (it stands at y = 0.32, turned by rot, scaled)
    const c = Math.cos(rot),
      s = Math.sin(rot);
    const tx = (sight.o[0] - x) / scale,
      ty = (sight.o[1] - 0.32) / scale,
      tz = (sight.o[2] - z) / scale;
    const [dx, dy, dz] = sight.d;
    local = { o: [tx * c - tz * s, ty, tx * s + tz * c], d: [dx * c - dz * s, dy, dx * s + dz * c], r: (sight.r || 0.17) / scale };
  }
  const mat = stoneMaterial(0x8f8b83, "taihu", { vertexColors: true }, { moss: 0.75, bump: 0.03, streak: 0.5, crack: 1 });
  const rock = new THREE.Mesh(rockGeometry(seed, local), mat);
  rock.position.set(x, 0.32, z);
  rock.rotation.y = rot;
  rock.scale.setScalar(scale);
  rock.castShadow = rock.receiveShadow = true;
  ctx.scene.add(rock);
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.9 * scale, 0.34, 1.5 * scale), stoneMaterial(0x77766f, "rockbase"));
  base.position.set(x, 0.17, z);
  base.rotation.y = rot;
  base.castShadow = base.receiveShadow = true;
  ctx.scene.add(base);
  return rock;
}
