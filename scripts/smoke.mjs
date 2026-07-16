// End-to-end smoke test: render a seed stickman project and assert a valid MP4 lands.
// Proves the real pipeline (registry → Remotion render → MP4) is wired correctly.
// Usage: node scripts/smoke.mjs [scriptId]   (default: wz_tiktok_900)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const id = process.argv[2] || "wz_tiktok_900";
const out = path.join(ROOT, "out", `${id}.mp4`);

console.log(`[smoke] building registry…`);
execFileSync(process.execPath, ["scripts/build-registry.mjs"], { cwd: ROOT, stdio: "inherit" });

console.log(`[smoke] rendering ${id}…`);
execFileSync(process.execPath, ["scripts/render-all.mjs", id], { cwd: ROOT, stdio: "inherit" });

if (!fs.existsSync(out)) { console.error(`[smoke] FAIL: ${out} not created`); process.exit(1); }
const size = fs.statSync(out).size;
if (size < 100_000) { console.error(`[smoke] FAIL: ${out} too small (${size} bytes)`); process.exit(1); }
console.log(`[smoke] PASS: ${path.relative(ROOT, out)} — ${(size / 1e6).toFixed(1)} MB`);
