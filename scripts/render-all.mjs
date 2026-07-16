#!/usr/bin/env node
/**
 * Render every composition in src/data/scripts.json to out/<id>.mp4 via Remotion CLI.
 * Usage:
 *   node scripts/render-all.mjs                  # render all
 *   node scripts/render-all.mjs wz_tiktok_003    # render only one
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const REGISTRY_PATH = path.join(ROOT, "src/data/scripts.json");
const OUT_DIR = path.join(ROOT, "out");

if (!fs.existsSync(REGISTRY_PATH)) {
  console.error("[render] registry missing — run `npm run registry` first.");
  process.exit(1);
}
fs.mkdirSync(OUT_DIR, { recursive: true });

const onlyId = process.argv[2];
const data = JSON.parse(fs.readFileSync(REGISTRY_PATH, "utf8"));
const targets = onlyId ? data.scripts.filter((s) => s.id === onlyId) : data.scripts;

if (!targets.length) {
  console.error(onlyId ? `[render] no script with id=${onlyId}` : "[render] empty registry");
  process.exit(1);
}

for (const s of targets) {
  const compositionId = s.id.replace(/_/g, "-");
  const outPath = path.join(OUT_DIR, `${s.id}.mp4`);
  console.log(`\n[render] ${s.id} (composition=${compositionId}) → ${path.relative(ROOT, outPath)}`);
  const r = spawnSync("npx", ["remotion", "render", compositionId, outPath], {
    cwd: ROOT,
    stdio: "inherit",
  });
  if (r.status !== 0) {
    console.error(`[render] FAIL on ${s.id}`);
    process.exit(r.status || 1);
  }
}

console.log(`\n[render] All done.`);
