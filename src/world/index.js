// The garden. Each module adds its part to the scene.
import { U } from "../core/engine.js";
import { SHOTS } from "../shots.js";
import { buildGround } from "./ground.js";
import { buildWater } from "./water.js";
import { buildKoi } from "./koi.js";
import { buildWeather } from "./weather.js";
import { buildWalls } from "./wall.js";
import { buildBamboo } from "./bamboo.js";
import { buildRock } from "./rock.js";
import { buildBridge } from "./bridge.js";
import { buildPavilion } from "./pavilion.js";
import { buildTreeLine, buildWillow, buildBlossomTree, buildGrass } from "./trees.js";
import { buildLotusFlowers, buildStoneLantern, buildSteppingStones, buildPebbles } from "./props.js";

export function buildWorld(engine) {
  const ctx = { engine, scene: engine.scene };
  ctx.koi = buildKoi(ctx); // the fish layer has to exist before the water that reads it
  buildGround(ctx);
  buildWater(ctx);
  buildWalls(ctx);
  const bamboo = buildBamboo(ctx);
  // the stone of the second shot gets a tunnel along the line of sight to the sun, so the sun shows through it mid-shot
  const s2 = SHOTS[1];
  const mid = [0, 1, 2].map((k) => (s2.a.p[k] + s2.b.p[k]) / 2);
  buildRock(ctx, -10.5, -7.6, 1.0, 3, 0.5, { o: mid, d: U.uSunDir.value.toArray(), r: 0.17 });
  buildRock(ctx, -2.2, -9.4, 0.45, 8, 2.1);
  buildRock(ctx, 0.9, -7.0, 0.5, 12, 4.0);
  buildBridge(ctx);
  buildPavilion(ctx);
  const treeLine = buildTreeLine(ctx);
  buildWillow(ctx, -8.4, -1.0, [0.6, 0.5], 6.2, 41); // west bank, leaning over the water
  buildWillow(ctx, 15.4, 2.0, [-0.7, -0.2], 6.8, 42); // east bank, south of the pavilion
  buildBlossomTree(ctx, -7.2, -10.4, 4.2, 51);
  buildBlossomTree(ctx, 9.0, -9.4, 4.6, 52);
  buildBlossomTree(ctx, -11.6, 1.6, 3.9, 53);
  const grass = buildGrass(ctx);
  buildLotusFlowers(ctx);
  buildStoneLantern(ctx, -7.6, -5.6);
  buildSteppingStones(ctx);
  buildPebbles(ctx);
  buildWeather(ctx);
  return {
    bamboo,
    grass,
    update: (t) => {
      treeLine.update(t);
      ctx.koi.update(t);
    },
  };
}
