// Camera shots. apply(t, which) puts the camera where the film is at time t (seconds);
// which = -1 picks the shot by time, otherwise the shot with that index (used by dissolves).
// ?cam=x,y,z,tx,ty,tz[,fov] overrides the camera (for looking at a still while building).
import * as THREE from "three";

const H = 0.35; // half-length of a dissolve, seconds
export const SHOTS = [
  // 粉墙竹影：towards the moon gate, bamboo shadows on the white wall
  { t0: 0, t1: 8, a: { p: [-0.2, 1.6, -4.0], l: [-4.8, 1.9, -14], fov: 40, ap: 0.8 }, b: { p: [-3.3, 1.5, -8.4], l: [-5.2, 1.6, -14], fov: 36, ap: 1.0 } },
  // 太湖石：low, looking up into the sun through the stone's hollows
  { t0: 8, t1: 15, a: { p: [-12.9, 0.62, -10.6], l: [-10.3, 2.5, -7.4], fov: 36, ap: 0.7 }, b: { p: [-12.0, 0.72, -10.0], l: [-10.5, 2.6, -7.6], fov: 34, ap: 0.7 } },
  // 曲桥：a low glide over the water, the bridge crossing the frame, the pavilion beyond
  { t0: 15, t1: 23, a: { p: [-4.8, 0.45, 2.6], l: [10.5, 1.7, -5.2], fov: 40, ap: 1.0 }, b: { p: [0.4, 0.5, 3.8], l: [12.6, 2.2, -6.6], fov: 38, ap: 1.0 } },
  // 亭台：up and back over the whole garden, the hills beyond
  { t0: 23, t1: 30, a: { p: [8.6, 2.0, 2.6], l: [12.6, 2.8, -6.8], fov: 42, ap: 0.5 }, b: { p: [3.6, 11.0, 21.0], l: [5.6, 1.2, -6.0], fov: 46, ap: 0.2 } },
];
export const DURATION = 30;

// The point in the year as [time, season] keys per shot (0 spring, 1 summer, 2 autumn, 3 winter); each shot runs a
// little past its cut on both sides. Spring, summer and winter each own a shot; the pond shot starts in summer,
// among the lotus in full bloom, and turns to autumn while the camera glides on.
const SEASONS = [
  [
    [0, 0.0],
    [8.35, 0.22],
  ],
  [
    [7.65, 1.0],
    [15.35, 1.22],
  ],
  [
    [14.65, 1.0],
    [18.0, 1.05],
    [21.2, 2.1],
    [23.35, 2.22],
  ],
  [
    [22.65, 3.0],
    [30, 3.0], // winter stays winter: no drift towards spring, or the leaves start coming back
  ],
];

const ease = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * x));

export function createShots(engine) {
  const { camera } = engine;
  const q = new URLSearchParams(location.search);
  const cam = q.get("cam") ? q.get("cam").split(",").map(Number) : null;
  const target = new THREE.Vector3();
  function apply(t, which = -1) {
    let s = null,
      u = 0;
    if (cam) {
      camera.position.set(cam[0], cam[1], cam[2]);
      target.set(cam[3], cam[4], cam[5]);
      camera.fov = cam[6] || 40;
    } else {
      s = which >= 0 ? SHOTS[which] : SHOTS.find((x) => t >= x.t0 && t < x.t1) || SHOTS[SHOTS.length - 1];
      // each path runs a little past its cut on both sides, so both cameras keep moving through a dissolve
      const a = s.t0 === 0 ? 0 : s.t0 - H,
        b = s.t1 === DURATION ? DURATION : s.t1 + H;
      u = ease((t - a) / (b - a));
      camera.position.set(s.a.p[0] + (s.b.p[0] - s.a.p[0]) * u, s.a.p[1] + (s.b.p[1] - s.a.p[1]) * u, s.a.p[2] + (s.b.p[2] - s.a.p[2]) * u);
      target.set(s.a.l[0] + (s.b.l[0] - s.a.l[0]) * u, s.a.l[1] + (s.b.l[1] - s.a.l[1]) * u, s.a.l[2] + (s.b.l[2] - s.a.l[2]) * u);
      camera.fov = s.a.fov + (s.b.fov - s.a.fov) * u;
    }
    camera.updateProjectionMatrix();
    camera.lookAt(target);
    // the lens focuses on what the shot looks at; `ap` scales the aperture for this shot
    camera.userData.focus = camera.position.distanceTo(target);
    if (s) camera.userData.aperture = (s.a.ap ?? 1) + ((s.b.ap ?? 1) - (s.a.ap ?? 1)) * u;
  }
  /** In a dissolve: which shot is fading in, and how far (0..1). */
  function dissolve(t) {
    for (let i = 1; i < SHOTS.length; i++) {
      const T = SHOTS[i].t0;
      if (t > T - H && t < T + H) {
        const x = (t - (T - H)) / (2 * H);
        return { which: i, weight: x * x * (3 - 2 * x) };
      }
    }
    return null;
  }
  /** The point in the year at time t (0 spring, 1 summer, 2 autumn, 3 winter), from the shot's own keys. */
  function season(t, which = -1) {
    const i = which >= 0 ? which : Math.max(0, SHOTS.findIndex((x) => t >= x.t0 && t < x.t1));
    const keys = SEASONS[i];
    if (t <= keys[0][0]) return keys[0][1];
    for (let k = 1; k < keys.length; k++)
      if (t <= keys[k][0]) return keys[k - 1][1] + (keys[k][1] - keys[k - 1][1]) * ease((t - keys[k - 1][0]) / (keys[k][0] - keys[k - 1][0]));
    return keys[keys.length - 1][1];
  }
  return { duration: DURATION, apply, dissolve, season, shots: SHOTS };
}
