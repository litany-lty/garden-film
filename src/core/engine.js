// The look: sun, sky, haze, sub-frame accumulation, light shafts, AO, bloom, AgX.
import * as THREE from "three";
import { NOISE, FOG_PARS, FOG_FRAG, CLOUD_SHADOW, SEASON, snowFrag, WPOS_VERT, QUAD_VS, AGX } from "./glsl.js";

export function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function halton(i, b) {
  let f = 1,
    r = 0;
  while (i > 0) {
    f /= b;
    r += f * (i % b);
    i = Math.floor(i / b);
  }
  return r;
}

/** Uniforms shared by every patched material and pass. */
export const U = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.5, 0.3, 0.75).normalize() },
  uSunColor: { value: new THREE.Color(1, 0.9, 0.75) },
  uFogDensity: { value: 0.006 },
  uFogHeight: { value: 8 },
  uMist: { value: 0.03 },
  uCloud: { value: 0.55 },
  // the time of year (see world/season.js)
  uSeason: { value: new THREE.Vector4(1, 0, 0, 0) },
  uLeafTint: { value: new THREE.Color(1, 1, 1) },
  uLeafKeep: { value: 1 },
  uSnow: { value: 0 },
  uBlossom: { value: 1 },
  uPad: { value: 1 },
  uGrass: { value: 1 },
  uLotus: { value: 1 },
  uFogAmbient: { value: new THREE.Color(0.64, 0.72, 0.8) },
  uFogSun: { value: new THREE.Color(1, 0.9, 0.75) },
  uWind: { value: new THREE.Vector4(0.8, 0.6, 1, 0) }, // xz direction, strength
  uShadowMatrix: { value: new THREE.Matrix4() },
  uAir: { value: null },
  uShadowSeed: { value: new THREE.Vector2() },
};
const SEASON_UNIFORMS = ["uSeason", "uLeafTint", "uLeafKeep", "uSnow", "uBlossom", "uPad", "uGrass", "uLotus"];
const FOG_UNIFORMS = ["uSunDir", "uFogAmbient", "uFogDensity", "uFogHeight", "uMist", "uCloud", ...SEASON_UNIFORMS];

// three's PCF rotates its taps with a noise that is fixed per pixel; turn it per sub-frame so accumulation averages it out
const SHADOW_PARS = THREE.ShaderChunk.shadowmap_pars_fragment.replace(/interleavedGradientNoise\(\s*gl_FragCoord\.xy\s*\)/g, "interleavedGradientNoise( gl_FragCoord.xy + uShadowSeed )");
if (SHADOW_PARS === THREE.ShaderChunk.shadowmap_pars_fragment) console.warn("shadow noise seed patch did not apply");

/**
 * Give a built-in material the garden's haze and, optionally, procedural hooks.
 * hooks: { key, uniforms, vertexPars, vertexTransform, fragmentPars, fragmentColor, fragmentRoughness,
 *          fragmentNormal, fragmentLight, fragmentOut, fragmentEnd }
 */
export function inject(shader, hooks = {}) {
  {
    for (const k of FOG_UNIFORMS) shader.uniforms[k] = U[k];
    if (!hooks.noTime) shader.uniforms.uTime = U.uTime;
    shader.uniforms.uClock = U.uTime;
    shader.uniforms.uWind = U.uWind;
    shader.uniforms.uShadowSeed = U.uShadowSeed;
    if (hooks.uniforms) Object.assign(shader.uniforms, hooks.uniforms);
    let vs = shader.vertexShader;
    let fs = shader.fragmentShader;
    vs = vs.replace(
      "#include <common>",
      "#include <common>\nvarying vec3 vWPos;\n" + (hooks.noTime ? "" : "uniform float uTime;\n") + "uniform vec4 uWind;\n" + SEASON + (hooks.vertexPars || ""),
    );
    vs = vs.replace(
      "#include <project_vertex>",
      (hooks.vertexTransform || "") + "\n#include <project_vertex>\n" + WPOS_VERT,
    );
    if (hooks.vertexWorld) vs = vs.replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\n" + hooks.vertexWorld);
    fs = fs.replace(
      "#include <common>",
      "#include <common>\n" + (hooks.noTime ? "" : "uniform float uTime;\n") + "uniform vec2 uShadowSeed;\n" + NOISE + FOG_PARS + (hooks.fragmentPars || ""),
    );
    fs = fs.replace("#include <shadowmap_pars_fragment>", SHADOW_PARS);
    fs = fs.replace("#include <map_fragment>", (hooks.fragmentColor || "") + "\n#include <map_fragment>");
    // after the instance colour: a tint that depends on it, then snow, which covers everything, and the roughness that follows
    if (hooks.fragmentTint) fs = fs.replace("#include <color_fragment>", "#include <color_fragment>\n" + hooks.fragmentTint);
    if (!hooks.noSnow) {
      fs = fs.replace("#include <color_fragment>", "#include <color_fragment>\n" + snowFrag(hooks.snowBias || 0));
      fs = fs.replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, sn_);");
    }
    if (hooks.fragmentRoughness)
      fs = fs.replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n" + hooks.fragmentRoughness);
    if (hooks.fragmentNormal)
      fs = fs.replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + hooks.fragmentNormal);
    if (hooks.fragmentLight) fs = fs.replace("#include <lights_fragment_begin>", "#include <lights_fragment_begin>\n" + CLOUD_SHADOW + hooks.fragmentLight);
    else fs = fs.replace("#include <lights_fragment_begin>", "#include <lights_fragment_begin>\n" + CLOUD_SHADOW);
    if (hooks.fragmentOut) fs = fs.replace("#include <opaque_fragment>", hooks.fragmentOut + "\n#include <opaque_fragment>");
    fs = fs.replace("#include <fog_fragment>", FOG_FRAG + (hooks.fragmentEnd || ""));
    shader.vertexShader = vs;
    shader.fragmentShader = fs;
  }
}

export function patch(material, hooks = {}) {
  const key = (hooks.key || Math.random().toString(36).slice(2)) + ":" + (hooks.snowBias || 0);
  material.onBeforeCompile = (shader) => inject(shader, hooks);
  material.customProgramCacheKey = () => "garden:" + key;
  return material;
}

/** Wrap a material that already has its own onBeforeCompile (a library's wind shader, say) with our haze. */
export function patchExisting(material, hooks = {}) {
  const prev = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    prev.call(material, shader, renderer);
    if (hooks.fix) hooks.fix(shader);
    inject(shader, hooks);
  };
  material.customProgramCacheKey = () => "garden-wrap:" + (hooks.key || "x") + ":" + (hooks.snowBias || 0);
  return material;
}

/** A depth material that follows the same vertex motion (so shadows move with the wind) and the same seasons. */
export function makeDepth(hooks = {}) {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = U.uTime;
    shader.uniforms.uWind = U.uWind;
    for (const k of SEASON_UNIFORMS) shader.uniforms[k] = U[k];
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform vec4 uWind;\n" + SEASON + "varying float vSeasonH;\n" + (hooks.vertexPars || ""))
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n" + (hooks.vertexLocal || ""))
      .replace("#include <project_vertex>", "#include <project_vertex>\n" + (hooks.vertexWind || ""));
    if (hooks.fragmentColor || hooks.fragmentPars)
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\n" + SEASON + (hooks.fragmentPars || ""))
        .replace("#include <map_fragment>", (hooks.fragmentColor || "") + "\n#include <map_fragment>");
  };
  m.customProgramCacheKey = () => "garden-depth:" + (hooks.key || "x");
  return m;
}

export function createEngine({ canvas, width, height, center = new THREE.Vector3(0, 0, -3), radius = 26, sunAz = 55, sunEl = 16 }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.autoClear = false;
  const gl = renderer.getContext();
  const dbg = gl.getExtension("WEBGL_debug_renderer_info");
  const gpu = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : "unknown";

  const az = THREE.MathUtils.degToRad(sunAz);
  const el = THREE.MathUtils.degToRad(sunEl);
  U.uSunDir.value.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).normalize();

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, width / height, 0.1, 3000);

  // ---- the sun
  const sunColor = new THREE.Color(1.0, 0.83, 0.62);
  const sun = new THREE.DirectionalLight(sunColor, 11);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const sc = sun.shadow.camera;
  sc.left = -radius;
  sc.right = radius;
  sc.top = radius;
  sc.bottom = -radius;
  sc.near = 20;
  sc.far = 140;
  sc.updateProjectionMatrix();
  sun.shadow.bias = -0.0007;
  sun.shadow.normalBias = 0.06;
  sun.shadow.radius = 5;
  scene.add(sun, sun.target);
  U.uSunColor.value.copy(sunColor).multiplyScalar(sun.intensity);
  U.uFogSun.value.copy(sunColor).multiplyScalar(sun.intensity * 0.07);

  const sunRight = new THREE.Vector3().crossVectors(U.uSunDir.value, new THREE.Vector3(0, 1, 0)).normalize();
  const sunUp = new THREE.Vector3().crossVectors(sunRight, U.uSunDir.value).normalize();
  function aimSun(jx = 0, jy = 0) {
    sun.position.copy(center).addScaledVector(U.uSunDir.value, 80).addScaledVector(sunRight, jx).addScaledVector(sunUp, jy);
    sun.target.position.copy(center);
    sun.updateMatrixWorld();
    sun.target.updateMatrixWorld();
  }
  aimSun();

  // ---- the sky: a gradient with a warm side towards the sun, hazed at the horizon
  const skyUniforms = {
    uSunDir: U.uSunDir,
    uZenith: { value: new THREE.Color(0.15, 0.33, 0.7) },
    uHorizon: { value: new THREE.Color(0.7, 0.8, 0.92) },
    uSunGlow: { value: new THREE.Color(1.0, 0.8, 0.58).multiplyScalar(0.5) },
    uFogAmbient: U.uFogAmbient,
    uSunDisc: { value: 1 },
    uGround: { value: 1 },
    uTime: U.uTime,
  };
  const SKY_VS = /* glsl */ `varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
  const SKY_FS = /* glsl */ `
    uniform vec3 uSunDir; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uSunGlow; uniform vec3 uFogAmbient; uniform float uSunDisc; uniform float uGround; uniform float uTime;
    varying vec3 vDir;
    ${NOISE}
    float skyCloud(vec2 q, float t){
      return fbm(vec3(q * 1.1 + vec2(t * 0.006, t * 0.003), 2.0)) * 0.7 + fbm(vec3(q * 3.4 + vec2(t * 0.01, 0.0) + 9.0, 5.0)) * 0.38;
    }
    void main(){
      vec3 d = normalize(vDir);
      float h = d.y;
      float mu = max(dot(d, uSunDir), 0.0);
      vec3 col = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.5));
      float haze = exp(-max(h, 0.0) * 7.0);
      col = mix(col, uFogAmbient + uSunGlow * 0.3 * pow(mu, 5.0), haze * 0.9);
      col += uSunGlow * (0.35 * pow(mu, 5.0) + 0.9 * pow(mu, 40.0));
      // clouds over the haze: a broken layer with lit tops and grey bases, thin cirrus above it
      vec2 cuv = d.xz / (abs(d.y) + 0.22);
      float c = skyCloud(cuv, uTime);
      float c2 = skyCloud(cuv + uSunDir.xz * 0.3, uTime);
      float cloud = smoothstep(0.42, 0.6, c) * smoothstep(0.04, 0.22, h);
      vec3 cloudCol = mix(vec3(0.55, 0.6, 0.68), vec3(1.0, 0.99, 0.96), clamp((c - c2) * 5.0 + 0.5, 0.0, 1.0));
      cloudCol = mix(cloudCol, uSunGlow * 2.4 + 0.25, pow(mu, 2.5) * 0.6);
      col = mix(col, cloudCol, cloud * 0.9);
      float cirrus = smoothstep(0.52, 0.8, fbm(vec3(cuv * vec2(0.6, 2.6) + 21.0, 7.0))) * smoothstep(0.1, 0.5, h);
      col = mix(col, vec3(0.95, 0.96, 0.98), cirrus * 0.3);
      col += uSunDisc * uSunGlow * smoothstep(0.99955, 0.99985, mu) * 30.0;
      // far mountains: three ranges with sharper ridges and overlapping spurs, each paler with distance, their feet in mist
      float az = atan(d.z, d.x);
      for (int i = 0; i < 3; i++) {
        float fi = float(i);
        float f = 1.1 + fi * 0.9;
        vec2 ring = vec2(cos(az), sin(az)) * f;
        float base = fbm(vec3(ring + fi * 7.3, 1.7 + fi));
        float ridge = 1.0 - abs(2.0 * fbm(vec3(ring * 1.9 + fi * 3.1, 5.3 + fi)) - 1.0);
        float n = mix(base, ridge, 0.45) + 0.06 * vnoise(vec3(ring * 14.0, 4.0 + fi));
        float peak = (0.42 - fi * 0.11) * (0.35 + 1.1 * n);
        float below = smoothstep(peak, peak - 0.004, h);
        vec3 mcol = mix(vec3(0.13, 0.22, 0.28), uFogAmbient, 0.5 + fi * 0.2);
        // wooded slopes: darker in the folds, a touch warmer on the sun side
        mcol *= 0.9 + 0.2 * fbm(vec3(ring * 5.0, h * 26.0 + fi * 9.0));
        mcol = mix(mcol, mcol * vec3(1.12, 1.06, 0.94), smoothstep(0.0, 0.6, mu) * 0.5);
        // a nearer spur of the same range
        float spur = peak * 0.55 * (0.5 + 0.9 * fbm(vec3(ring * 2.3 + 11.0, 8.0 + fi)));
        mcol = mix(mcol, mcol * 0.9, smoothstep(spur, spur - 0.004, h) * 0.7);
        mcol = mix(mcol, uFogAmbient, smoothstep(peak, 0.0, h) * 0.78);
        col = mix(col, mcol, below);
      }
      if (h < 0.0) col = mix(col, uFogAmbient * uGround, smoothstep(0.0, -0.06, h));
      gl_FragColor = vec4(col, 1.0);
    }`;
  const skyMat = new THREE.ShaderMaterial({ uniforms: skyUniforms, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, depthTest: false });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 48, 24), skyMat);
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  scene.add(sky);

  // ---- image-based light from the sky (no sun disc: the directional light is the sun)
  renderer.autoClear = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envMat = new THREE.ShaderMaterial({
    uniforms: { ...skyUniforms, uSunDisc: { value: 0 }, uGround: { value: 0.4 } },
    vertexShader: SKY_VS,
    fragmentShader: SKY_FS,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
  });
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), envMat));
  const env = pmrem.fromScene(envScene, 0, 0.1, 1000);
  scene.environment = env.texture;
  scene.environmentIntensity = 0.8;
  renderer.autoClear = false;

  // ---- the time of year: sun, sky, haze. The image-based light is rebuilt when the sky has changed enough.
  let envKey = "",
    envRT = env;
  function setSeason(o) {
    sunColor.setRGB(...o.sunColor);
    sun.intensity = o.sunPower;
    U.uSunColor.value.copy(sunColor).multiplyScalar(sun.intensity);
    skyUniforms.uZenith.value.setRGB(...o.zenith);
    skyUniforms.uHorizon.value.setRGB(...o.horizon);
    skyUniforms.uSunGlow.value.setRGB(...o.sunGlow);
    U.uFogAmbient.value.setRGB(...o.fogAmbient);
    U.uFogDensity.value = o.fogDensity;
    U.uMist.value = o.mist;
    U.uCloud.value = o.cloud;
    const key = [...o.zenith, ...o.horizon, ...o.sunGlow].map((v) => v.toFixed(3)).join();
    if (key !== envKey) {
      envKey = key;
      renderer.autoClear = true;
      const next = pmrem.fromScene(envScene, 0, 0.1, 1000);
      renderer.autoClear = false;
      renderer.setRenderTarget(null);
      scene.environment = next.texture;
      envRT.dispose();
      envRT = next;
    }
  }

  // ---- targets
  const rtScene = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(width, height, THREE.FloatType) });
  const flat = (type = THREE.HalfFloatType) => new THREE.WebGLRenderTarget(width, height, { type, depthBuffer: false });
  const rtAO = flat(THREE.UnsignedByteType);
  const rtShafts = flat();
  const rtGod = flat();
  const rtAccum = flat();
  const rtNorm = flat();
  const rtNormB = flat();
  const rtMix = flat();
  const BLOOM = 5;
  const bDown = [];
  const bUp = [];
  for (let i = 0; i < BLOOM; i++) {
    const w = Math.max(2, width >> (i + 1));
    const h = Math.max(2, height >> (i + 1));
    bDown.push(new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }));
    if (i < BLOOM - 1) bUp.push(new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false }));
  }

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
  quad.frustumCulled = false;
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pass = (material, target, layer = 0) => {
    quad.material = material;
    renderer.setRenderTarget(target, layer);
    renderer.render(quad, quadCam);
  };
  const flatMat = (uniforms, fragmentShader, extra = {}) =>
    new THREE.ShaderMaterial({ uniforms, vertexShader: QUAD_VS, fragmentShader, depthTest: false, depthWrite: false, ...extra });

  // ---- ambient obscuration from depth (Scalable Ambient Obscurance), normals rebuilt from depth
  const aoMat = flatMat(
    {
      tDepth: { value: rtScene.depthTexture },
      uProj: { value: camera.projectionMatrix },
      uProjInv: { value: camera.projectionMatrixInverse },
      uRes: { value: new THREE.Vector2(width, height) },
      uRadius: { value: 0.5 },
      uIntensity: { value: 1.0 },
      uSeed: { value: 0 },
    },
    /* glsl */ `
    uniform sampler2D tDepth; uniform mat4 uProj; uniform mat4 uProjInv; uniform vec2 uRes; uniform float uRadius; uniform float uIntensity; uniform float uSeed;
    varying vec2 vUv;
    ${NOISE}
    vec3 vpos(vec2 uv){ float d = texture(tDepth, uv).r; vec4 v = uProjInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
    void main(){
      float d = texture(tDepth, vUv).r;
      if (d >= 0.99999) { gl_FragColor = vec4(1.0); return; }
      vec3 C = vpos(vUv);
      vec2 px = 1.0 / uRes;
      vec3 r = vpos(vUv + vec2(px.x, 0.0)) - C, l = C - vpos(vUv - vec2(px.x, 0.0));
      vec3 u = vpos(vUv + vec2(0.0, px.y)) - C, b = C - vpos(vUv - vec2(0.0, px.y));
      vec3 dx = abs(r.z) < abs(l.z) ? r : l, dy = abs(u.z) < abs(b.z) ? u : b;
      vec3 n = normalize(cross(dx, dy));
      float ssR = min(uRadius * uProj[1][1] * 0.5 / max(-C.z, 0.1), 0.15);
      float ang = hash13(vec3(gl_FragCoord.xy, uSeed + 0.5)) * 6.2831853;
      float sum = 0.0;
      const int NS = 16;
      for (int i = 0; i < NS; i++) {
        float a = (float(i) + 0.5) / float(NS);
        float th = ang + a * 6.2831853 * 2.61;
        vec2 o = vec2(cos(th), sin(th)) * a * ssR; o.x *= uRes.y / uRes.x;
        vec3 v = vpos(vUv + o) - C;
        float vv = dot(v, v), vn = dot(v, n);
        float f = max(uRadius * uRadius - vv, 0.0);
        sum += f * f * f * max((vn - 0.015) / (vv + 0.01), 0.0);
      }
      float ao = max(0.0, 1.0 - sum * uIntensity * 5.0 / (pow(uRadius, 6.0) * float(NS)));
      gl_FragColor = vec4(ao, ao, ao, 1.0);
    }`,
  );

  // ---- light shafts: march the haze, ask the baked sun volume who is lit
  const shaftsMat = flatMat(
    {
      tDepth: { value: rtScene.depthTexture },
      uAir: U.uAir,
      uShadowMatrix: U.uShadowMatrix,
      uProjInv: { value: camera.projectionMatrixInverse },
      uCamWorld: { value: camera.matrixWorld },
      uSunDir: U.uSunDir,
      uFogSun: U.uFogSun,
      uFogDensity: U.uFogDensity,
      uFogHeight: U.uFogHeight,
      uMarch: { value: 110 },
      uSeed: { value: 0 },
      uDbg: { value: 0 },
    },
    /* glsl */ `
    precision highp sampler3D;
    uniform sampler2D tDepth; uniform sampler3D uAir; uniform mat4 uShadowMatrix; uniform mat4 uProjInv; uniform mat4 uCamWorld;
    uniform vec3 uSunDir; uniform vec3 uFogSun; uniform float uFogDensity; uniform float uFogHeight; uniform float uMarch; uniform float uSeed; uniform float uDbg;
    varying vec2 vUv;
    ${NOISE}
    void main(){
      float d = texture(tDepth, vUv).r;
      vec4 vp = uProjInv * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vp /= vp.w;
      float dist = length(vp.xyz);
      vec3 rd = normalize((uCamWorld * vec4(vp.xyz, 0.0)).xyz);
      vec3 ro = uCamWorld[3].xyz;
      float t1 = min(dist, uMarch);
      float jitter = hash13(vec3(gl_FragCoord.xy, uSeed + 1.5));
      const int STEPS = 28;
      float dt = t1 / float(STEPS);
      float cosS = dot(rd, uSunDir);
      float g1 = 0.72, g2 = 0.15;
      float hg1 = (1.0 - g1 * g1) / pow(1.0 + g1 * g1 - 2.0 * g1 * cosS, 1.5);
      float hg2 = (1.0 - g2 * g2) / pow(1.0 + g2 * g2 - 2.0 * g2 * cosS, 1.5);
      vec3 sunL = uFogSun * mix(hg2, hg1, 0.6) * 0.0796;
      vec3 L = vec3(0.0); float Tr = 1.0;
      if (uDbg > 0.5) {
        // debug: what the baked air says at a few metres along each ray
        vec3 q = (uShadowMatrix * vec4(ro + rd * uDbg, 1.0)).xyz;
        gl_FragColor = vec4(vec3(texture(uAir, q).r), 1.0);
        return;
      }
      for (int i = 0; i < STEPS; i++) {
        float t = (float(i) + jitter) * dt;
        vec3 p = ro + rd * t;
        float s = uFogDensity * exp(-max(p.y, 0.0) / uFogHeight);
        float keep = exp(-s * dt);
        vec3 q = (uShadowMatrix * vec4(p, 1.0)).xyz;
        float vis = (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 && q.z > 0.0 && q.z < 1.0) ? texture(uAir, q).r : 1.0;
        L += sunL * vis * Tr * (1.0 - keep);
        Tr *= keep;
      }
      gl_FragColor = vec4(L, 1.0);
    }`,
  );

  // ---- screen-space radial god rays: march from each pixel towards the sun, only bright open sky counts
  const godMat = flatMat(
    {
      tColor: { value: rtScene.texture },
      tDepth: { value: rtScene.depthTexture },
      uSunUV: { value: new THREE.Vector2(0.5, 0.5) },
      uSunTint: { value: new THREE.Color(1.0, 0.78, 0.46) },
      uStrength: { value: 0 },
      uSeed: { value: 0 },
    },
    /* glsl */ `
    uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 uSunUV; uniform vec3 uSunTint; uniform float uStrength; uniform float uSeed;
    varying vec2 vUv;
    ${NOISE}
    void main(){
      vec2 toSun = uSunUV - vUv;
      float gain = uStrength * (1.0 - smoothstep(0.0, 1.15, length(toSun)));
      vec3 acc = vec3(0.0);
      if (gain > 0.001) {
        const int N = 20;
        vec2 delta = toSun * (0.85 / float(N));
        vec2 coord = vUv + delta * hash13(vec3(gl_FragCoord.xy, uSeed + 0.5));
        float illum = 1.0;
        for (int i = 0; i < N; i++) {
          coord += delta;
          vec2 c = clamp(coord, 0.001, 0.999);
          float sky = step(0.9995, texture(tDepth, c).r);
          vec3 s = texture(tColor, c).rgb;
          float luma = dot(s, vec3(0.2126, 0.7152, 0.0722));
          acc += s * sky * smoothstep(0.2, 0.5, luma) * illum;
          illum *= 0.94;
        }
        // one beam per few degrees, so the light reads as shafts rather than a wash
        float ang = atan(toSun.y, toSun.x);
        acc *= gain * (0.55 + 0.45 * sin(ang * 14.0 + 1.2) * cos(ang * 7.0 - 0.5)) * (0.85 + 0.15 * sin(ang * 37.0 + 0.7)) / float(N);
      }
      // the shafts hang in the air behind whatever stands in front of the sun: keep them off solid surfaces
      vec2 px = 1.5 / vec2(textureSize(tDepth, 0));
      float open = (step(0.9995, texture(tDepth, vUv).r) * 2.0
        + step(0.9995, texture(tDepth, vUv + vec2(px.x, 0.0)).r) + step(0.9995, texture(tDepth, vUv - vec2(px.x, 0.0)).r)
        + step(0.9995, texture(tDepth, vUv + vec2(0.0, px.y)).r) + step(0.9995, texture(tDepth, vUv - vec2(0.0, px.y)).r)) / 6.0;
      gl_FragColor = vec4(acc * uSunTint * mix(0.22, 1.0, open), 1.0);
    }`,
  );

  // ---- accumulate one sub-frame
  const accMat = flatMat(
    { tScene: { value: rtScene.texture }, tAO: { value: rtAO.texture }, tShafts: { value: rtShafts.texture }, tGod: { value: rtGod.texture }, uAo: { value: 0.85 } },
    /* glsl */ `
    uniform sampler2D tScene; uniform sampler2D tAO; uniform sampler2D tShafts; uniform sampler2D tGod; uniform float uAo; varying vec2 vUv;
    void main(){
      vec3 c = texture(tScene, vUv).rgb;
      vec2 px = 1.0 / vec2(textureSize(tAO, 0));
      float ao = (texture(tAO, vUv).r * 2.0 + texture(tAO, vUv + vec2(px.x, 0.0)).r + texture(tAO, vUv - vec2(px.x, 0.0)).r
                + texture(tAO, vUv + vec2(0.0, px.y)).r + texture(tAO, vUv - vec2(0.0, px.y)).r) / 6.0;
      c *= mix(1.0, ao, uAo);
      c += texture(tShafts, vUv).rgb;
      c += texture(tGod, vUv).rgb;
      gl_FragColor = vec4(c, 1.0);
    }`,
    { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor },
  );

  const normMat = flatMat(
    { tSrc: { value: rtAccum.texture }, uInv: { value: 1 } },
    /* glsl */ `uniform sampler2D tSrc; uniform float uInv; varying vec2 vUv; void main(){ vec3 c = texture(tSrc, vUv).rgb * uInv; if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0); gl_FragColor = vec4(c, 1.0); }`,
  );

  // ---- bloom: a small down/up chain
  const downMat = flatMat(
    { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0 } },
    /* glsl */ `
    uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThreshold; varying vec2 vUv;
    void main(){
      vec3 c = texture(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb
             + texture(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
      c *= 0.25;
      if (uThreshold > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(uThreshold, uThreshold * 2.5, l); c = min(c, vec3(40.0)); }
      gl_FragColor = vec4(c, 1.0);
    }`,
  );
  const upMat = flatMat(
    { tSrc: { value: null }, tAdd: { value: null }, uTexel: { value: new THREE.Vector2() } },
    /* glsl */ `
    uniform sampler2D tSrc; uniform sampler2D tAdd; uniform vec2 uTexel; varying vec2 vUv;
    void main(){
      vec3 c = texture(tSrc, vUv).rgb * 4.0;
      c += (texture(tSrc, vUv + uTexel * vec2(-1.0, 0.0)).rgb + texture(tSrc, vUv + uTexel * vec2(1.0, 0.0)).rgb
          + texture(tSrc, vUv + uTexel * vec2(0.0, -1.0)).rgb + texture(tSrc, vUv + uTexel * vec2(0.0, 1.0)).rgb) * 2.0;
      c += texture(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb
         + texture(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
      gl_FragColor = vec4(c / 16.0 + texture(tAdd, vUv).rgb, 1.0);
    }`,
  );

  // ---- the lens: exposure, bloom, AgX, a light grade, vignette, grain
  const look = { exposure: 1.0, bloom: 0.3, bloomThreshold: 1.0, ao: 0.85, grain: 0.016, shaftGain: 4, airDebug: 0, godrays: 1.4, aperture: 0.012 };
  const finalMat = flatMat(
    { tColor: { value: rtNorm.texture }, tBloom: { value: bUp[0].texture }, uBloom: { value: look.bloom }, uExposure: { value: look.exposure }, uGrain: { value: look.grain }, uSeed: { value: 0 }, uRes: { value: new THREE.Vector2(width, height) } },
    /* glsl */ `
    uniform sampler2D tColor; uniform sampler2D tBloom; uniform float uBloom; uniform float uExposure; uniform float uGrain; uniform float uSeed; uniform vec2 uRes;
    varying vec2 vUv;
    ${NOISE}
    ${AGX}
    void main(){
      vec3 c = texture(tColor, vUv).rgb + texture(tBloom, vUv).rgb * uBloom;
      // a NaN or an infinity anywhere in the chain would spread through the bloom and black out the frame: drop it here
      if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
      c = agx(c * uExposure);
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = pow(max(c, 0.0), vec3(1.18));
      l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = l + 1.34 * (c - l);
      vec2 q = (vUv - 0.5) * vec2(1.0, uRes.y / uRes.x) * 1.7;
      c *= mix(0.7, 1.0, smoothstep(0.95, 0.3, length(q)));
      c = agxEotf(c);
      c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
      c += (hash13(vec3(gl_FragCoord.xy, uSeed * 13.7 + 0.5)) - 0.5) * uGrain;
      gl_FragColor = vec4(c, 1.0);
    }`,
  );

  // ---- bake the sun's light in the air into a 3D texture in the sun's frame (static, once)
  const bakeMat = flatMat(
    { uSunDepth: { value: null }, uLayer: { value: 0 }, uLayers: { value: 64 }, uSize: { value: 768 }, uBias: { value: 0.0006 } },
    /* glsl */ `
    precision highp sampler2DShadow;
    uniform sampler2DShadow uSunDepth; uniform float uLayer; uniform float uLayers; uniform float uSize; uniform float uBias; varying vec2 vUv;
    void main(){
      float sum = 0.0;
      for (int sy = 0; sy < 4; sy++) for (int sx = 0; sx < 4; sx++) {
        vec2 f = (vec2(float(sx), float(sy)) + 0.5) / 4.0;
        float fz = mod(float(sx * 3 + sy * 5), 16.0) / 16.0 + 1.0 / 32.0;
        vec2 uv = vUv + (f - 0.5) / uSize;
        float z = (uLayer + fz) / uLayers;
        sum += texture(uSunDepth, vec3(uv, z - uBias));
      }
      gl_FragColor = vec4(vec3(sum / 16.0), 1.0);
    }`,
  );
  function bakeAir() {
    aimSun(0, 0);
    renderer.autoClear = true;
    renderer.setRenderTarget(rtScene);
    renderer.render(scene, camera); // draws the sun's shadow map for the unjittered sun
    const size = 768;
    const layers = 64;
    const rt3 = new THREE.WebGL3DRenderTarget(size, size, layers, {
      format: THREE.RedFormat,
      type: THREE.UnsignedByteType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: false,
    });
    bakeMat.uniforms.uSunDepth.value = sun.shadow.map.depthTexture;
    for (let k = 0; k < layers; k++) {
      bakeMat.uniforms.uLayer.value = k;
      pass(bakeMat, rt3, k);
    }
    renderer.autoClear = false;
    renderer.setRenderTarget(null);
    if (new URLSearchParams(location.search).has("airlog")) {
      const dt = sun.shadow.map.depthTexture;
      console.log("shadow tex", dt.image.width, "compare", dt.compareFunction, "near/far", sun.shadow.camera.near, sun.shadow.camera.far, "light dist", sun.position.distanceTo(center).toFixed(1));
      const buf = new Uint8Array(64 * 64 * 4);
      for (const k of [4, 20, 30, 36, 44, 60]) {
        renderer.readRenderTargetPixels(rt3, 0, 0, 64, 64, buf, k);
        let mn = 255, mx = 0, sum = 0;
        for (let i = 0; i < buf.length; i += 4) { mn = Math.min(mn, buf[i]); mx = Math.max(mx, buf[i]); sum += buf[i]; }
        console.log("air layer", k, "min", mn, "max", mx, "mean", (sum / (buf.length / 4)).toFixed(1));
      }
    }
    U.uAir.value = rt3.texture;
    U.uShadowMatrix.value.copy(sun.shadow.matrix);
  }

  let onTime = null;
  let frameSeed = 0;
  const _sun = new THREE.Vector3(),
    _fwd = new THREE.Vector3(),
    _right = new THREE.Vector3(),
    _up = new THREE.Vector3();

  const mixMat = flatMat(
    { tA: { value: rtNorm.texture }, tB: { value: rtNormB.texture }, uW: { value: 0 } },
    /* glsl */ `uniform sampler2D tA; uniform sampler2D tB; uniform float uW; varying vec2 vUv;
    // Blend in a compressed space (x / (1 + max)), so a sun thirty times brighter than the wall does not
    // punch through at a weight of one or two percent; the inverse brings it back to scene light.
    void main(){
      vec3 a = texture(tA, vUv).rgb, b = texture(tB, vUv).rgb;
      a /= 1.0 + max(a.r, max(a.g, a.b)); b /= 1.0 + max(b.r, max(b.g, b.b));
      vec3 c = mix(a, b, uW);
      gl_FragColor = vec4(c / max(1.0 - max(c.r, max(c.g, c.b)), 0.02), 1.0);
    }`,
  );

  /** spp sub-frames at time t with camera, sun and shutter jitter, averaged into `out`. `timeFn` puts the world at each sub-frame's time. */
  function accumulate(t, spp, shutter, fps, sunJitter, out, timeFn = onTime) {
    const dt = 1 / fps;
    frameSeed = Math.floor(t * fps + 0.5);
    renderer.setRenderTarget(rtAccum);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    accMat.uniforms.uAo.value = look.ao;
    U.uFogSun.value.copy(sunColor).multiplyScalar(sun.intensity * 0.07 * look.shaftGain);
    for (let k = 0; k < spp; k++) {
      const u = (k + 0.5) / spp;
      const tk = t + (u - 0.5) * shutter * dt;
      U.uTime.value = tk;
      if (timeFn) timeFn(tk);
      // the lens: a point on the aperture disk. The camera slides sideways and the frustum shears back, so the focal plane stays put.
      const zf = camera.userData.focus || 12;
      const ap = look.aperture * (camera.userData.aperture ?? 1);
      let ox = 0,
        oy = 0;
      if (ap > 0) {
        camera.updateMatrixWorld();
        _right.setFromMatrixColumn(camera.matrixWorld, 0);
        _up.setFromMatrixColumn(camera.matrixWorld, 1);
        // the aperture pattern is the same on every frame: rotating it per frame makes out-of-focus edges shimmer
        const rr = Math.sqrt(halton(k + 1, 17)) * ap,
          ra = halton(k + 1, 19) * Math.PI * 2;
        const dx = Math.cos(ra) * rr,
          dy = Math.sin(ra) * rr;
        camera.position.addScaledVector(_right, dx).addScaledVector(_up, dy);
        const f = height / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
        ox = (-f * dx) / zf;
        oy = (f * dy) / zf;
      }
      camera.setViewOffset(width, height, halton(k + 1, 2) - 0.5 + ox, halton(k + 1, 3) - 0.5 + oy, width, height);
      const r = Math.sqrt(halton(k + 1, 5)) * sunJitter;
      const a = halton(k + 1, 7) * Math.PI * 2;
      aimSun(Math.cos(a) * r, Math.sin(a) * r);
      U.uShadowSeed.value.set(halton(k + 1, 11) * 97, halton(k + 1, 13) * 89);
      camera.updateMatrixWorld();

      renderer.setRenderTarget(rtScene);
      renderer.clear(false, true, false);
      renderer.render(scene, camera);

      aoMat.uniforms.uSeed.value = frameSeed * 7 + k;
      pass(aoMat, rtAO);
      shaftsMat.uniforms.uSeed.value = frameSeed * 7 + k;
    shaftsMat.uniforms.uDbg.value = look.airDebug || 0;
      pass(shaftsMat, rtShafts);
      // where the sun is on screen, and how much of the effect is allowed (fade, never a hard cut, as it leaves the frame)
      _sun.copy(camera.position).addScaledVector(U.uSunDir.value, 1000).project(camera);
      camera.getWorldDirection(_fwd);
      const facing = _fwd.dot(U.uSunDir.value);
      let nx = Number.isFinite(_sun.x) ? _sun.x : 4,
        ny = Number.isFinite(_sun.y) ? _sun.y : 4;
      if (facing <= 0) {
        nx = -nx * 4; // behind the camera: undo the mirror and throw it off frame
        ny = -ny * 4;
      }
      const off = Math.max(Math.abs(nx), Math.abs(ny));
      const onScreen = 1 - THREE.MathUtils.smoothstep(off, 0.55, 1.45);
      godMat.uniforms.uSunUV.value.set(THREE.MathUtils.clamp((nx + 1) / 2, -1, 2), THREE.MathUtils.clamp((ny + 1) / 2, -1, 2));
      godMat.uniforms.uStrength.value = facing > 0 ? look.godrays * THREE.MathUtils.smoothstep(facing, 0.05, 0.55) * onScreen : 0;
      godMat.uniforms.uSeed.value = frameSeed * 5 + k;
      pass(godMat, rtGod);
      pass(accMat, rtAccum);
    }
    camera.clearViewOffset();

    normMat.uniforms.uInv.value = 1 / spp;
    pass(normMat, out);
  }

  /**
   * One finished frame at time t (seconds). `mix` = { weight, onTime } dissolves in a second shot
   * (same time, another camera) by rendering it too and blending the two in linear light.
   * Each pass gets its own time function, so the outgoing shot stays the outgoing shot for the whole dissolve.
   */
  function renderFrame(t, { spp = 8, shutter = 0.5, fps = 30, sunJitter = 0.85, mix = null, onTime: timeFn = onTime } = {}) {
    accumulate(t, spp, shutter, fps, sunJitter, rtNorm, timeFn);
    let src = rtNorm;
    if (mix) {
      accumulate(t, spp, shutter, fps, sunJitter, rtNormB, mix.onTime || timeFn);
      mixMat.uniforms.uW.value = mix.weight;
      pass(mixMat, rtMix);
      src = rtMix;
    }
    const base = src; // the frame itself (the two shots mixed, in a dissolve); the bloom chain below reads it but leaves it be
    for (let i = 0; i < BLOOM; i++) {
      downMat.uniforms.tSrc.value = src.texture;
      downMat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      downMat.uniforms.uThreshold.value = i === 0 ? look.bloomThreshold : 0;
      pass(downMat, bDown[i]);
      src = bDown[i];
    }
    for (let i = BLOOM - 2; i >= 0; i--) {
      upMat.uniforms.tSrc.value = src.texture;
      upMat.uniforms.tAdd.value = bDown[i].texture;
      upMat.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      pass(upMat, bUp[i]);
      src = bUp[i];
    }
    finalMat.uniforms.tColor.value = base.texture;
    finalMat.uniforms.uBloom.value = look.bloom;
    finalMat.uniforms.uExposure.value = look.exposure;
    finalMat.uniforms.uSeed.value = frameSeed;
    pass(finalMat, null);
  }

  return {
    renderer,
    scene,
    camera,
    sun,
    look,
    gpu,
    width,
    height,
    setSeason,
    bakeAir,
    renderFrame,
    aimSun,
    set onTime(fn) {
      onTime = fn;
    },
    info: () => ({ gpu, tris: renderer.info.render.triangles, calls: renderer.info.render.calls, programs: renderer.info.programs?.length }),
  };
}
