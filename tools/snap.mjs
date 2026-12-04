// One still from the page: node tools/snap.mjs <out.png> [WxH=1920x1080] [t=0] [query]
// The page exposes window.__film = { ready, info, renderAt(t) }.
import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const [out = "out/snap.png", size = "1920x1080", t = "0", query = ""] = process.argv.slice(2);
const [w, h] = size.split("x").map(Number);
const browser = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--enable-unsafe-webgpu"],
});
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
page.on("console", (m) => {
  const s = m.text();
  if (!/GPU stall|GL Driver Message/.test(s)) console.log("[page]", s.slice(0, 300));
});
page.on("pageerror", (e) => console.log("[pageerror]", e.message.slice(0, 600)));
await page.goto(`http://127.0.0.1:${process.env.PORT || 5173}/?${query}`);
await page.waitForFunction(() => window.__film && window.__film.ready, null, { timeout: 300000 });
const info = await page.evaluate(() => (window.__film.info ? window.__film.info() : null));
const t0 = Date.now();
await page.evaluate((t) => window.__film.renderAt(t), +t);
const ms = Date.now() - t0;
fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
await page.locator("canvas").first().screenshot({ path: out });
console.log(JSON.stringify({ out, size, t: +t, ms, info }));
await browser.close();
