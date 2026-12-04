// The pond: a planar reflection (three's Reflector) under a material of our own. The material takes the sun's shadows,
// shows a refracted pond floor through depth-dependent absorption (Beer-Lambert: red goes first), lays the reflection
// over it by Fresnel, and adds sun glitter only where the surface is lit.
import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { patch } from "../core/engine.js";
import { POND, WATER_Y, pondOutline, pondRect } from "./layout.js";

// metres: the stone bank drops straight to SHORE_DEPTH, then the floor shelves down to SHORE_DEPTH + SHELF_DEPTH
const SHORE_DEPTH = 0.6,
  SHELF_DEPTH = 1.0,
  SHELF_WIDTH = 3.0,
  KOI_DEPTH = 0.3; // where the fish swim, below the surface (keep in step with koi.js)

/** Water depth in metres on a grid covering the water plane. Outside the pond it stays at the shore depth (the land hides it). */
function pondDepthTexture(pts, minX, minZ, sizeX, sizeZ, n = 256) {
  const data = new Uint16Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const x = minX + ((i + 0.5) / n) * sizeX,
        z = minZ + ((j + 0.5) / n) * sizeZ;
      let inside = false,
        d = 1e9;
      for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
        const pa = pts[a],
          pb = pts[b];
        if (pa.y > z !== pb.y > z && x < ((pb.x - pa.x) * (z - pa.y)) / (pb.y - pa.y) + pa.x) inside = !inside;
        const ex = pa.x - pb.x,
          ez = pa.y - pb.y;
        const t = Math.max(0, Math.min(1, ((x - pb.x) * ex + (z - pb.y) * ez) / (ex * ex + ez * ez)));
        d = Math.min(d, Math.hypot(x - pb.x - ex * t, z - pb.y - ez * t));
      }
      const u = Math.min(1, d / SHELF_WIDTH);
      data[j * n + i] = THREE.DataUtils.toHalfFloat(inside ? SHORE_DEPTH + SHELF_DEPTH * u * u * (3 - 2 * u) : SHORE_DEPTH);
    }
  const tex = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.HalfFloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export function buildWater(ctx) {
  const rect = pondRect();
  const sizeX = 1 / rect.z,
    sizeZ = 1 / rect.w,
    minX = rect.x,
    minZ = rect.y;
  const water = new Reflector(new THREE.PlaneGeometry(sizeX, sizeZ), {
    textureWidth: 1280,
    textureHeight: 1280,
    clipBias: 0.03,
    multisample: 4,
    color: 0x0c1a15,
    // the Reflector only needs these three uniforms; the look comes from our own material, set below
    shader: {
      name: "PondWater",
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
      vertexShader: "void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "void main(){ gl_FragColor = vec4(0.0); }",
    },
  });
  const ru = water.material.uniforms;
  const mat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }), {
    key: "water",
    noSnow: true, // the pond takes ice, not snow: see fragmentColor
    uniforms: {
      tDiffuse: ru.tDiffuse,
      textureMatrix: ru.textureMatrix,
      tPond: { value: pondDepthTexture(pondOutline(), minX, minZ, sizeX, sizeZ) },
      tKoi: { value: ctx.koi ? ctx.koi.layer : null },
      uKoiDepth: { value: ctx.koi ? KOI_DEPTH : 0 },
      uPondRect: { value: rect },
    },
    vertexPars: /* glsl */ `uniform mat4 textureMatrix; varying vec4 vUv4;`,
    vertexTransform: /* glsl */ `vUv4 = textureMatrix * vec4(position, 1.0);`,
    fragmentPars: /* glsl */ `
      uniform sampler2D tDiffuse; varying vec4 vUv4;
      uniform sampler2D tPond; uniform vec4 uPondRect;
      uniform sampler2D tKoi; uniform float uKoiDepth;
      #if NUM_DIR_LIGHT_SHADOWS > 0
        uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
      #endif
      vec3 wN; vec3 wFloor; float wDist;
      float pondDepth(vec2 p){ return texture2D(tPond, (p - uPondRect.xy) * uPondRect.zw).r; }
      vec2 hash22(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
      // distance to the nearest cell border of a Voronoi pattern: 0 on the borders
      float cellEdge(vec2 p){
        vec2 i = floor(p), f = fract(p);
        float d1 = 8.0, d2 = 8.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
          vec2 g = vec2(float(x), float(y));
          float d = length(g + hash22(i + g) - f);
          if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) { d2 = d; }
        }
        return d2 - d1;
      }
      // two layers of cell borders multiplied: bright where both have a line
      float caustics(vec2 q, float t){
        float a = 1.0 - smoothstep(0.0, 0.42, cellEdge(q * 1.7 + vec2(t * 0.10, t * 0.06)));
        float b = 1.0 - smoothstep(0.0, 0.42, cellEdge(q * 2.3 + vec2(-t * 0.08, t * 0.09) + 5.3));
        return pow(a * b, 0.75);
      }
      vec3 pondFloor(vec2 q){
        float n = fbm(vec3(q * 1.3, 2.0)), n2 = fbm(vec3(q * 7.0, 5.0));
        vec3 mud = mix(vec3(0.17, 0.15, 0.11), vec3(0.27, 0.24, 0.18), n);
        mud = mix(mud, vec3(0.10, 0.17, 0.07), smoothstep(0.5, 0.72, fbm(vec3(q * 0.8, 13.0))) * 0.55);
        float peb = smoothstep(0.6, 0.72, vnoise(vec3(q * 11.0, 9.0)));
        mud = mix(mud, vec3(0.34, 0.33, 0.30) * (0.6 + 0.8 * n2), peb * 0.65);
        return mud * (0.8 + 0.4 * n2);
      }`,
    fragmentColor: /* glsl */ `{
      vec2 wp = vWPos.xz;
      vec3 toCam = cameraPosition - vWPos;
      wDist = length(toCam);
      vec3 V = toCam / wDist;
      float e = 0.06;
      vec3 q1 = vec3(wp * 1.3 + vec2(uTime * 0.09, uTime * 0.05), uTime * 0.10);
      vec3 q2 = vec3(wp * 3.7 - vec2(uTime * 0.12, uTime * 0.07), uTime * 0.17);
      float h0 = vnoise(q1) + 0.3 * vnoise(q2);
      float hx = vnoise(q1 + vec3(e * 1.3, 0.0, 0.0)) + 0.3 * vnoise(q2 + vec3(e * 3.7, 0.0, 0.0));
      float hz = vnoise(q1 + vec3(0.0, e * 1.3, 0.0)) + 0.3 * vnoise(q2 + vec3(0.0, e * 3.7, 0.0));
      wN = normalize(vec3(-(hx - h0) / e * 0.032, 1.0, -(hz - h0) / e * 0.032));
      // into the water: refract, find the floor, and let the water take its colour on the way back
      vec3 Rr = refract(-V, wN, 0.75);
      float d0 = pondDepth(wp);
      vec2 pb = wp + Rr.xz * (d0 / max(-Rr.y, 0.25));
      float depth = pondDepth(pb);
      float pathLen = depth / max(-Rr.y, 0.25);
      vec3 sigma = vec3(1.25, 0.45, 0.62);
      vec3 T = exp(-sigma * pathLen);
      float sunFloor = 1.0;
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        sunFloor = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0] + directionalShadowMatrix[0] * vec4(0.0, -depth, 0.0, 0.0));
      #endif
      vec3 fl = pondFloor(pb) * T;
      // winter: a skin of ice creeps out from the bank over the shallows, and the fish go deep
      float ice = uSnow * smoothstep(1.0, 0.62, depth) * (0.65 + 0.35 * fbm(vec3(wp * 1.3, 4.0)));
      fl = mix(fl, vec3(0.6, 0.66, 0.72), ice * 0.85);
      // koi: a layer drawn from straight above, read at the fishes' depth along the refracted ray
      float koiPath = uKoiDepth / max(-Rr.y, 0.25);
      vec2 pk = wp + Rr.xz * koiPath;
      vec4 kv = texture2D(tKoi, (pk - uPondRect.xy) * uPondRect.zw);
      float koi = kv.a * (1.0 - 0.7 * uSeason.w);
      fl = mix(fl, kv.rgb * exp(-sigma * koiPath), koi);
      // and their shadows on the floor, thrown away from the sun
      vec2 ps = pb + uSunDir.xz * (max(depth - uKoiDepth, 0.0) / max(uSunDir.y, 0.2));
      fl *= 1.0 - 0.45 * texture2D(tKoi, (ps - uPondRect.xy) * uPondRect.zw).a * (1.0 - koi);
      wFloor = fl * (1.0 + 1.4 * caustics(pb, uTime)) * sunFloor * mix(exp(-0.8 * depth), 1.0, koi * 0.7);
      // what the surface shows: the floor (or a fish) through the water under sky light only, plus the water's own murk
      diffuseColor.rgb = fl * mix(0.3, 0.55, koi) + vec3(0.03, 0.075, 0.045) * (1.0 - T);
    }`,
    fragmentNormal: /* glsl */ `normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz);`,
    // the floor's sunlight (with caustics), shadowed where the floor is shadowed
    fragmentLight: /* glsl */ `
      #if NUM_DIR_LIGHTS > 0
        reflectedLight.directDiffuse += wFloor * directionalLights[0].color * max(uSunDir.y, 0.0) * RECIPROCAL_PI;
      #endif`,
    fragmentOut: /* glsl */ `{
      vec3 Vv = normalize(vViewPosition);
      float F = 0.02 + 0.98 * pow(1.0 - max(dot(normal, Vv), 0.0), 5.0);
      vec4 uvp = vUv4;
      uvp.xy += wN.xz * uvp.w * 0.26 / (1.0 + wDist * 0.06);
      vec3 refl = texture2DProj(tDiffuse, uvp).rgb;
      float lit = 1.0;
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        lit = getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity, directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
      #endif
      vec3 sunV = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
      vec3 H = normalize(Vv + sunV);
      outgoingLight = mix(totalDiffuse, refl, F) + directionalLights[0].color * pow(max(dot(normal, H), 0.0), 900.0) * 2.5 * lit;
    }`,
  });
  water.material = mat;
  water.receiveShadow = true;
  water.rotation.x = -Math.PI / 2;
  water.position.set(POND.cx, WATER_Y, POND.cz);
  ctx.scene.add(water);
  return water;
}
