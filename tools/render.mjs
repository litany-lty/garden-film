// The film, frame by frame: node tools/render.mjs <out.mp4> [WxH=1920x1080] [fps=30] [spp=8] [from=0] [to=frames]
// The page renders each frame at an exact time, the canvas is captured as PNG and piped straight into ffmpeg.
import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const [out = "out/garden.mp4", size = "1920x1080", fpsArg = "30", sppArg = "8", fromArg = "0", toArg = ""] = process.argv.slice(2);
const [w, h] = size.split("x").map(Number);
const fps = +fpsArg,
  spp = +sppArg;
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
page.on("pageerror", (e) => console.log("[pageerror]", e.message.slice(0, 600)));
page.on("console", (m) => {
  const s = m.text();
  if (/did not apply|error|Error/.test(s) && !/404/.test(s)) console.log("[page]", s.slice(0, 300));
});
await page.goto(`http://127.0.0.1:${process.env.PORT || 5173}/?w=${w}&h=${h}&spp=${spp}`);
await page.waitForFunction(() => window.__film && window.__film.ready, null, { timeout: 300000 });
const duration = await page.evaluate(() => window.__film.duration);
const total = Math.round(duration * fps);
const from = +fromArg,
  to = toArg ? +toArg : total;
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
const framesDir = process.env.FRAMES || "out/frames";
fs.mkdirSync(framesDir, { recursive: true });
const canvas = page.locator("canvas").first();
const t0 = Date.now();
for (let i = from; i < to; i++) {
  await page.evaluate((t) => window.__film.renderAt(t), i / fps);
  const png = await canvas.screenshot({ type: "png", timeout: 120000 });
  fs.writeFileSync(path.join(framesDir, `f${String(i).padStart(4, "0")}.png`), png);
  const done = i - from + 1;
  if (done % 30 === 0) {
    const el = (Date.now() - t0) / 1000;
    console.log(`${done}/${to - from} frames, ${el.toFixed(0)} s, ${(el / done).toFixed(2)} s/frame, eta ${((((to - from) - done) * el) / done / 60).toFixed(1)} min`);
  }
  // be kind to a GPU someone else is using: a short rest every frame, a longer one now and then
  await new Promise((r) => setTimeout(r, 20));
  if (done % 150 === 0) await new Promise((r) => setTimeout(r, 4000));
}
// the silent film from the frames just written
await new Promise((resolve, reject) => {
  const ff = spawn(
    "ffmpeg",
    ["-y", "-loglevel", "error", "-framerate", String(fps), "-start_number", String(from), "-i", path.join(framesDir, "f%04d.png"),
      "-frames:v", String(to - from), "-c:v", "libx264", "-profile:v", "high", "-pix_fmt", "yuv420p", "-crf", process.env.CRF || "12", "-preset", "medium", "-movflags", "+faststart", out],
    { stdio: "inherit" },
  );
  ff.on("close", (code) => (code === 0 ? resolve() : reject(new Error("ffmpeg exit " + code))));
});
await browser.close();
console.log(`done: ${out} (${to - from} frames in ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
