// The four seasons. A shot owns one season; inside the shot the year creeps a little, and the dissolve is where it changes.
// Everything that depends on the time of year reads these uniforms or asks the engine for the sky and light.
import { U } from "../core/engine.js";

// values per season: spring, summer, autumn, winter
const K = {
  sunColor: [
    [1.0, 0.9, 0.78],
    [1.0, 0.95, 0.86],
    [1.0, 0.76, 0.52],
    [0.86, 0.9, 1.0],
  ],
  sunPower: [9.5, 12.0, 9.0, 5.0],
  sunGlow: [
    [0.5, 0.4, 0.29],
    [0.5, 0.42, 0.32],
    [0.62, 0.42, 0.22],
    [0.2, 0.2, 0.22],
  ],
  zenith: [
    [0.2, 0.38, 0.72],
    [0.12, 0.3, 0.72],
    [0.24, 0.36, 0.6],
    [0.42, 0.48, 0.56],
  ],
  horizon: [
    [0.76, 0.84, 0.92],
    [0.62, 0.76, 0.92],
    [0.88, 0.78, 0.64],
    [0.8, 0.82, 0.85],
  ],
  fogAmbient: [
    [0.66, 0.74, 0.8],
    [0.62, 0.72, 0.84],
    [0.76, 0.7, 0.62],
    [0.74, 0.77, 0.82],
  ],
  fogDensity: [0.0075, 0.004, 0.0065, 0.011],
  mist: [0.05, 0.012, 0.028, 0.04],
  cloud: [0.45, 0.5, 0.45, 0.25],
  leafTint: [
    [1.12, 1.2, 0.82],
    [0.84, 0.95, 0.76],
    [0.95, 0.9, 0.6],
    [0.8, 0.78, 0.6],
  ],
  leafKeep: [0.72, 1.0, 0.82, 0.0], // deciduous leaves: bare in winter
  snow: [0, 0, 0, 0.85],
  blossom: [1.0, 0.0, 0.0, 0.7], // the flowering trees: petals in spring, bare in summer and autumn, plum blossom in winter
  pad: [0.45, 1.0, 0.8, 0.0], // lotus leaves: small in spring, full in summer, withered in autumn, gone in winter
  grass: [0.8, 1.0, 0.85, 0.12],
  lotus: [0.5, 1.0, 0.25, 0.0], // lotus flowers: buds in spring, full in summer, a few left in autumn, none in winter
};

/** Weights of spring, summer, autumn, winter at a point in the year (0 spring, 1 summer, 2 autumn, 3 winter; wraps at 4). */
export function seasonWeights(s) {
  const w = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) {
    let d = Math.abs(s - k) % 4;
    if (d > 2) d = 4 - d;
    w[k] = Math.max(0, 1 - d);
  }
  return w;
}

/** Set every season-dependent value for the point in the year `s`. */
export function applySeason(engine, s) {
  const w = seasonWeights(s);
  const val = (arr) => arr[0] * w[0] + arr[1] * w[1] + arr[2] * w[2] + arr[3] * w[3];
  const col = (arr) => [0, 1, 2].map((i) => val(arr.map((c) => c[i])));
  U.uSeason.value.set(w[0], w[1], w[2], w[3]);
  U.uLeafTint.value.setRGB(...col(K.leafTint));
  U.uLeafKeep.value = val(K.leafKeep);
  U.uSnow.value = val(K.snow);
  U.uBlossom.value = val(K.blossom);
  U.uPad.value = val(K.pad);
  U.uGrass.value = val(K.grass);
  U.uLotus.value = val(K.lotus);
  engine.setSeason({
    sunColor: col(K.sunColor),
    sunPower: val(K.sunPower),
    sunGlow: col(K.sunGlow),
    zenith: col(K.zenith),
    horizon: col(K.horizon),
    fogAmbient: col(K.fogAmbient),
    fogDensity: val(K.fogDensity),
    mist: val(K.mist),
    cloud: val(K.cloud),
  });
}

// ---- GLSL shared by the plants (the season uniforms themselves come from core/glsl.js)

export const SEASON_PARS = /* glsl */ `varying float vSeasonH;`;

/** Leaves drop one by one as uLeafKeep falls; `floor` keeps a plant evergreen. Needs SEASON_PARS and vSeasonH set. */
export const leafKeep = (scale = 1, floor = 0) => /* glsl */ `
  #ifdef USE_INSTANCING
    vSeasonH = seasonHash(instanceMatrix[3].xyz);
    transformed *= smoothstep(0.0, 0.12, max(uLeafKeep * ${scale.toFixed(2)}, ${floor.toFixed(2)}) - vSeasonH - 0.001);
  #else
    vSeasonH = 0.5;
  #endif
`;

/** Green leaves take the season's tint, turn one after another in autumn, and go brown in winter.
 *  `green`: two GLSL colours mixed per leaf; the leaf's own texture then only gives the pattern, not the hue. */
export const leafTint = (autumn = 1, brown = 0.8, green = null) => /* glsl */ `
{
  vec3 autumnCol = mix(vec3(0.8, 0.5, 0.06), vec3(0.62, 0.13, 0.04), smoothstep(0.25, 0.85, vSeasonH));
  float turn = smoothstep(vSeasonH * 0.55, vSeasonH * 0.55 + 0.4, uSeason.z) * ${autumn.toFixed(2)};
  float lum = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
  vec3 leaf = ${green ? `mix(${green[0]}, ${green[1]}, vSeasonH) * (0.3 + 2.4 * lum)` : "diffuseColor.rgb"};
  diffuseColor.rgb = mix(leaf * uLeafTint, autumnCol * (0.35 + 2.2 * lum), turn);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.22, 0.13) * (0.5 + 3.0 * lum), uSeason.w * ${brown.toFixed(2)});
}`;
