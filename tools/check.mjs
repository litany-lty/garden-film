// Integration check: node tools/check.mjs [--boot]
// Static: every module parses; every imported name is exported; material hooks are known; GLSL declares no reserved word.
// Boot (--boot): the page builds the garden and renders four frames with no console or shader errors
// (needs `node tools/serve.mjs` running).
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rel = (f) => path.relative(ROOT, f);
const files = [];
(function walk(dir) {
  for (const f of readdirSync(dir)) {
    const p = path.join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (p.endsWith(".js")) files.push(p);
  }
})(path.join(ROOT, "src"));
const src = new Map(files.map((f) => [f, readFileSync(f, "utf8")]));
const problems = [];

// 1. syntax
for (const f of files) {
  const r = spawnSync(process.execPath, ["--check", f], { encoding: "utf8" });
  if (r.status !== 0) problems.push(`${rel(f)}: syntax: ${(r.stderr || "").split("\n")[0]}`);
}

// 2. every imported name is exported by the file it comes from
const exportsOf = (code) => {
  const names = new Set();
  for (const m of code.matchAll(/export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  for (const m of code.matchAll(/export\s*\{([^}]*)\}/g))
    m[1].split(",").forEach((s) => {
      const n = s.trim().split(/\s+as\s+/).pop();
      if (n) names.add(n);
    });
  if (/export\s+default/.test(code)) names.add("default");
  return names;
};
for (const [f, code] of src)
  for (const m of code.matchAll(/import\s+(?:([\w$]+)\s*,\s*)?(?:\{([^}]*)\}|\*\s+as\s+([\w$]+))?\s*from\s+["']([^"']+)["']/g)) {
    const spec = m[4];
    if (!spec.startsWith(".")) continue;
    const target = path.resolve(path.dirname(f), spec);
    if (!src.has(target)) {
      problems.push(`${rel(f)}: imports missing file ${spec}`);
      continue;
    }
    const ex = exportsOf(src.get(target));
    const wanted = [];
    if (m[1]) wanted.push(m[1]);
    if (m[2])
      m[2].split(",").forEach((s) => {
        const n = s.trim().split(/\s+as\s+/)[0];
        if (n) wanted.push(n);
      });
    for (const n of wanted) if (!ex.has(n)) problems.push(`${rel(f)}: ${spec} does not export ${n}`);
  }

// 3. material hooks: only the names inject() understands (ShaderMaterial and material options are not hooks)
const HOOKS = new Set(["vertexPars", "vertexTransform", "vertexWorld", "vertexWind", "vertexLocal", "fragmentPars", "fragmentColor", "fragmentTint", "fragmentRoughness", "fragmentNormal", "fragmentLight", "fragmentOut", "fragmentEnd"]);
const NOT_HOOKS = new Set(["vertexShader", "fragmentShader", "vertexColors"]);
for (const [f, code] of src) for (const m of code.matchAll(/\b((?:fragment|vertex)[A-Z]\w*)\s*:/g)) if (!HOOKS.has(m[1]) && !NOT_HOOKS.has(m[1])) problems.push(`${rel(f)}: unknown material hook ${m[1]}`);

// 4. GLSL: a reserved word as a declared name stops the shader compiling (this is how `float patch` got through)
const RESERVED = new Set(
  ("patch sample filter input output common active partition half fixed superp texture this template typedef union enum goto inline noinline public static extern external " +
    "interface long short double unsigned sizeof cast namespace using volatile coherent restrict readonly writeonly noperspective subroutine smooth flat layout centroid precise resource packed")
    .split(" "),
);
for (const [f, code] of src)
  for (const block of code.matchAll(/\/\* glsl \*\/`([\s\S]*?)`/g))
    for (const m of block[1].matchAll(/\b(?:float|int|bool|vec[234]|ivec[234]|bvec[234]|mat[234])\s+([A-Za-z_]\w*)/g))
      if (RESERVED.has(m[1])) problems.push(`${rel(f)}: GLSL declares reserved word "${m[1]}"`);

// 5. boot
if (process.argv.includes("--boot")) {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ channel: "chrome", headless: true, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message.slice(0, 300)));
  page.on("console", (m) => {
    const s = m.text();
    if ((m.type() === "error" || /Shader Error|not compiled|ERROR:/.test(s)) && !/404/.test(s)) errors.push("console: " + s.slice(0, 300));
  });
  try {
    await page.goto(`http://127.0.0.1:${process.env.PORT || 5173}/?spp=2`);
    await page.waitForFunction(() => window.__film && window.__film.ready, null, { timeout: 300000 });
    for (const t of [2, 11.5, 20, 28]) await page.evaluate((t) => window.__film.renderAt(t), t);
    const info = await page.evaluate(() => window.__film.info());
    if (!errors.length) console.log("boot ok:", JSON.stringify(info));
  } catch (e) {
    errors.push("boot failed: " + e.message.slice(0, 300));
  }
  await browser.close();
  problems.push(...errors.map((e) => "boot " + e));
}

if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`ok: ${files.length} modules checked`);
