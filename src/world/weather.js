// What falls from the sky: petals in spring, leaves in autumn, snow in winter. Every position is a pure function of
// time, so any frame can be rendered on its own; which particles show, and what they are, follows the season.
import * as THREE from "three";
import { U, mulberry } from "../core/engine.js";
import { NOISE, FOG_PARS, FOG_FRAG } from "../core/glsl.js";

const COUNT = 5000;
const UNIFORM_NAMES = ["uSunDir", "uFogAmbient", "uFogDensity", "uFogHeight", "uMist", "uCloud", "uSeason", "uLeafTint", "uLeafKeep", "uSnow", "uBlossom", "uPad", "uGrass", "uLotus"];

export function buildWeather(ctx) {
  const rnd = mulberry(4242);
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const seed = new Float32Array(COUNT * 4),
    home = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i++) {
    seed.set([rnd(), rnd(), rnd(), rnd()], i * 4);
    home.set([-24 + rnd() * 48, 0, -26 + rnd() * 44], i * 3);
  }
  geo.setAttribute("aSeed", new THREE.InstancedBufferAttribute(seed, 4));
  geo.setAttribute("aHome", new THREE.InstancedBufferAttribute(home, 3));
  geo.instanceCount = COUNT;
  const uniforms = { uTime: U.uTime, uClock: U.uTime, ...Object.fromEntries(UNIFORM_NAMES.map((k) => [k, U[k]])) };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; attribute vec3 aHome;
      uniform float uTime; uniform vec4 uSeason;
      varying vec2 vQ; varying vec3 vCol; varying float vSnow; varying vec3 vWPos;
      void main(){
        // petals in spring, leaves in autumn, snow in winter; summer is empty
        float snow = step(0.5, uSeason.w), leaf = step(0.5, uSeason.z) * (1.0 - snow), petal = 1.0 - snow - leaf;
        float show = step(aSeed.w, uSeason.x * 0.25 + uSeason.z * 0.3 + uSeason.w);
        float speed = (petal * 0.9 + leaf * 1.5 + snow * 1.1) * (0.7 + 0.6 * aSeed.y);
        const float H = 13.0;
        float y = H - mod(uTime * speed + aSeed.x * H * 7.0, H);
        float sway = sin(uTime * (1.1 + aSeed.y) + aSeed.x * 40.0) * mix(0.35, 0.18, snow) + uTime * 0.22;
        vec3 c = vec3(aHome.x + sway, y - 0.3, aHome.z + sin(uTime * 0.7 + aSeed.z * 30.0) * 0.25 + uTime * 0.08);
        // a tumbling quad that faces the camera; snow stays round, petals and leaves turn edge-on
        float size = (petal * 0.06 + leaf * 0.11 + snow * 0.04) * (0.7 + 0.6 * aSeed.z) * show;
        float spin = uTime * (2.0 + 3.0 * aSeed.y) + aSeed.x * 50.0;
        vec2 q = vec2(position.x * cos(spin) - position.y * sin(spin), position.x * sin(spin) + position.y * cos(spin));
        q.y *= mix(0.35 + 0.65 * abs(cos(spin * 0.7)), 1.0, snow);
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 wp = c + (right * q.x + up * q.y) * size;
        // nothing this close to the lens: a flake a hand's breadth away would fill the frame
        float near = smoothstep(0.9, 1.6, -(viewMatrix * vec4(c, 1.0)).z);
        vQ = position.xy * 2.0;
        vSnow = snow;
        vCol = petal * mix(vec3(0.98, 0.78, 0.84), vec3(0.95, 0.6, 0.7), aSeed.z)
             + leaf * mix(vec3(0.85, 0.55, 0.08), vec3(0.62, 0.14, 0.05), aSeed.z)
             + snow * vec3(0.96, 0.97, 1.0);
        vWPos = wp;
        gl_Position = show * near > 0.5 ? projectionMatrix * viewMatrix * vec4(wp, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vQ; varying vec3 vCol; varying float vSnow;
      ${NOISE}
      ${FOG_PARS}
      void main(){
        if (vSnow > 0.5) { if (length(vQ) > 1.0) discard; }
        else if (abs(vQ.x) + abs(vQ.y) * 1.6 > 1.0) discard; // a pointed oval
        gl_FragColor = vec4(vCol * uFogAmbient * 1.25, 1.0);
        ${FOG_FRAG}
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  ctx.scene.add(mesh);
  return mesh;
}
