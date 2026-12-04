// Debug: render one pass of a dissolve on its own. node tools/dbg_pass.mjs <t> <which|-1> <out.png>
import { chromium } from "playwright-core";
const [t = "8.3", which = "1", out = "out/dbg_pass.png"] = process.argv.slice(2);
const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
page.on("pageerror", (e) => console.log("[pageerror]", e.message.slice(0, 300)));
await page.goto("http://127.0.0.1:5173/?spp=4");
await page.waitForFunction(() => window.__film && window.__film.ready, null, { timeout: 300000 });
const info = await page.evaluate(
  ([t, which]) => {
    const f = window.__film;
    const d = f.shots.dissolve(t);
    f.engine.renderFrame(t, { spp: 4, onTime: (tt) => { f.shots.apply(tt, which); f.world.update(tt); } });
    f.engine.renderer.getContext().finish();
    return { dissolve: d, season: f.shots.season(t, which), cam: f.engine.camera.position.toArray().map((v) => +v.toFixed(2)) };
  },
  [+t, +which],
);
console.log(JSON.stringify(info));
await page.locator("canvas").first().screenshot({ path: out });
await browser.close();
