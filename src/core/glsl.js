// Shared GLSL chunks.

export const NOISE = /* glsl */ `
float hash13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1,0,0)), f.x), mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x), mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++){ s += a * vnoise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;

// The time of year: weights of spring, summer, autumn, winter, and what the plants do with them.
export const SEASON = /* glsl */ `
uniform vec4 uSeason; uniform vec3 uLeafTint; uniform float uLeafKeep; uniform float uSnow; uniform float uBlossom; uniform float uPad; uniform float uGrass; uniform float uLotus;
float seasonHash(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
`;

// Snow settles on whatever faces up. Needs SEASON and a normal; materials without one pass noSnow.
// `bias` lets it cling to thin things (branches, strands), whose sides face sideways rather than up.
export const snowFrag = (bias = 0) => /* glsl */ `
  vec3 snN_ = inverseTransformDirection(normalize(vNormal), viewMatrix);
  float sn_ = smoothstep(${(0.35 - bias).toFixed(2)}, ${(0.75 - bias).toFixed(2)}, snN_.y + 0.3 * (fbm(vWPos * 2.5) - 0.5)) * uSnow;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.89, 0.94), sn_);
`;

// Height fog as an analytic integral along the view ray. The sun's share of the in-scatter is added
// separately by the shafts pass (it is the part that the crowns and walls shadow).
export const FOG_PARS = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uFogAmbient;
uniform float uFogDensity;
uniform float uFogHeight;
uniform float uMist;
uniform float uCloud;
uniform float uClock; // the same clock as uTime, for materials that bring their own uTime
${SEASON}
varying vec3 vWPos;
float fogOpticalDepth(vec3 ro, vec3 wp, float dist){
  float dz = wp.y - ro.y;
  float k = abs(dz) > 1e-3 ? (1.0 - exp(-dz / uFogHeight)) / (dz / uFogHeight) : 1.0;
  return uFogDensity * exp(-max(ro.y, 0.0) / uFogHeight) * dist * k;
}
// morning mist: a thin layer that hugs the ground and the water, in drifting patches
float mistOpticalDepth(vec3 ro, vec3 wp, float dist){
  const float H = 0.8;
  float dz = wp.y - ro.y;
  float k = abs(dz) > 1e-3 ? (1.0 - exp(-dz / H)) / (dz / H) : 1.0;
  float patches = smoothstep(0.3, 0.7, fbm(vec3(wp.xz * 0.07 + uClock * vec2(0.012, 0.007), 1.0)));
  return uMist * patches * exp(-max(ro.y, 0.0) / H) * dist * k;
}
`;

export const FOG_FRAG = /* glsl */ `
{
  float dist_ = length(vWPos - cameraPosition);
  float T_ = exp(-fogOpticalDepth(cameraPosition, vWPos, dist_));
  gl_FragColor.rgb = gl_FragColor.rgb * T_ + uFogAmbient * (1.0 - T_);
  float M_ = exp(-mistOpticalDepth(cameraPosition, vWPos, dist_));
  gl_FragColor.rgb = gl_FragColor.rgb * M_ + uFogAmbient * 1.08 * (1.0 - M_);
}
`;

// Cloud shadows drifting over the garden: scales the direct light of every patched material.
export const CLOUD_SHADOW = /* glsl */ `
{
  float cs_ = smoothstep(0.43, 0.56, fbm(vec3(vWPos.xz * 0.035 + uClock * vec2(0.012, 0.007), 3.0)));
  reflectedLight.directDiffuse *= 1.0 - uCloud * cs_;
  reflectedLight.directSpecular *= 1.0 - uCloud * cs_;
}
`;

export const WPOS_VERT = /* glsl */ `
{
  vec4 wp_ = vec4(transformed, 1.0);
  #ifdef USE_BATCHING
    wp_ = batchingMatrix * wp_;
  #endif
  #ifdef USE_INSTANCING
    wp_ = instanceMatrix * wp_;
  #endif
  vWPos = (modelMatrix * wp_).xyz;
}
`;

export const QUAD_VS = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// Minimal AgX (Troy Sobotka), fit by Benjamin Wrensch.
export const AGX = /* glsl */ `
vec3 agxContrast(vec3 x){ vec3 x2 = x * x; vec3 x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; }
vec3 agx(vec3 v){
  const mat3 m = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051,
                      0.0784335999999992, 0.878468636469772, 0.0784336,
                      0.0792237451477643, 0.0791661274605434, 0.879142973793104);
  const float minEv = -12.47393, maxEv = 4.026069;
  v = m * v;
  v = clamp(log2(max(v, 1e-10)), minEv, maxEv);
  v = (v - minEv) / (maxEv - minEv);
  return agxContrast(v);
}
vec3 agxEotf(vec3 v){
  const mat3 mi = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438,
                       -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
                       -0.0989611768448433, -0.0989611768448433, 1.15107367264116);
  return pow(max(mi * v, 0.0), vec3(2.2));
}
`;
