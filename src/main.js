// The page: builds the garden, exposes window.__film = { ready, info, renderAt(t), duration, fps }.
import * as THREE from "three";
import { createEngine, U } from "./core/engine.js";
import { buildWorld } from "./world/index.js";
import { createShots } from "./shots.js";
import { applySeason } from "./world/season.js";

const q = new URLSearchParams(location.search);
const W = +(q.get("w") || innerWidth);
const H = +(q.get("h") || innerHeight);
const spp = +(q.get("spp") || 8);

const engine = createEngine({ canvas: document.getElementById("c"), width: W, height: H, center: new THREE.Vector3(0, 0, -3), radius: 34, sunAz: 32, sunEl: 30 });
if (q.has("fog")) U.uFogDensity.value = +q.get("fog");
if (q.has("shaft")) engine.look.shaftGain = +q.get("shaft");
if (q.has("airdbg")) engine.look.airDebug = +q.get("airdbg");
if (q.has("god")) engine.look.godrays = +q.get("god");
if (q.has("dof")) engine.look.aperture = +q.get("dof");
if (q.has("mist")) U.uMist.value = +q.get("mist");
if (q.has("cloud")) U.uCloud.value = +q.get("cloud");
const world = buildWorld(engine);
const shots = createShots(engine, world);
// ?season=2.1 pins the time of year (0 spring, 1 summer, 2 autumn, 3 winter) for looking at one season
const forcedSeason = q.has("season") ? +q.get("season") : null;
const seasonAt = (t, which) => forcedSeason ?? shots.season(t, which);
engine.onTime = (t) => {
  shots.apply(t);
  if (world.update) world.update(t);
  applySeason(engine, seasonAt(t));
};
engine.bakeAir();

// textures that decode asynchronously (ez-tree embeds its bark and leaf maps as data URIs) must be in before the first frame
const pendingTextures = () => {
  const all = new Set();
  engine.scene.traverse((o) => {
    const m = o.material;
    if (!m) return;
    for (const k of ["map", "normalMap", "roughnessMap", "aoMap", "alphaMap", "emissiveMap"]) if (m[k]) all.add(m[k]);
  });
  return [...all].filter((t) => t.image && t.image.complete === false);
};
const waitForTextures = () =>
  new Promise((resolve) => {
    const t0 = performance.now();
    const tick = () => (pendingTextures().length === 0 || performance.now() - t0 > 20000 ? resolve() : setTimeout(tick, 50));
    tick();
  });

const info = () => ({ three: THREE.REVISION, ...engine.info(), spp, duration: shots.duration });
window.__film = {
  ready: false,
  engine,
  world,
  shots,
  info,
  duration: shots.duration,
  fps: 30,
  renderAt(t) {
    const d = shots.dissolve(t);
    const leaving = d ? d.which - 1 : -1; // in a dissolve the first pass is the shot we are leaving, for the whole dissolve
    shots.apply(t, leaving);
    const p = engine.camera.position;
    if (!Number.isFinite(p.x + p.y + p.z + engine.camera.fov)) throw new Error(`camera is not finite at t=${t}`);
    const put = (which) => (tt) => {
      shots.apply(tt, which);
      if (world.update) world.update(tt);
      applySeason(engine, seasonAt(tt, which));
    };
    engine.renderFrame(t, { spp, onTime: put(leaving), mix: d ? { weight: d.weight, onTime: put(d.which) } : null });
    engine.renderer.getContext().finish();
  },
};

await waitForTextures();
window.__film.ready = true;

// ?play : a live preview for people, at low quality
if (q.has("play")) {
  const t0 = performance.now();
  const loop = () => {
    engine.renderFrame(((performance.now() - t0) / 1000) % shots.duration, { spp: 2 });
    requestAnimationFrame(loop);
  };
  loop();
}
