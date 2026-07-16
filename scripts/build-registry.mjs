#!/usr/bin/env node
/**
 * Aggregate canonical script files (../../scripts/wz_tiktok_*.json)
 * into src/data/scripts.json so Remotion can statically bundle them.
 *
 * Run before render or gen-vo whenever scripts are added/changed.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { endcardFor } from "../server/lib/styles.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SCRIPTS_DIR = path.resolve(ROOT, "scripts");
const DATA_DIR = path.join(ROOT, "data");
const REGISTRY_PATH = path.join(ROOT, "src/data/scripts.json");

if (!fs.existsSync(SCRIPTS_DIR)) {
  console.error(`[build-registry] No scripts dir at ${SCRIPTS_DIR}`);
  process.exit(1);
}

const files = fs
  .readdirSync(SCRIPTS_DIR)
  .filter((f) => /^wz_tiktok_\d+\.json$/.test(f))
  .sort();

const scripts = files.map((f) => {
  const full = path.join(SCRIPTS_DIR, f);
  const json = JSON.parse(fs.readFileSync(full, "utf8"));
  if (!json.id || !json.template || !json.duration_sec) {
    console.error(`[build-registry] ${f}: missing required fields (id, template, duration_sec)`);
    process.exit(1);
  }
  // End-card CTA theo style của dự án (null → bong bóng doodle mặc định).
  return { ...json, endcard_theme: endcardFor(DATA_DIR, json.style_id) };
});

fs.mkdirSync(path.dirname(REGISTRY_PATH), { recursive: true });
fs.writeFileSync(REGISTRY_PATH, JSON.stringify({ scripts }, null, 2));

console.log(`[build-registry] ${scripts.length} script(s) → ${path.relative(ROOT, REGISTRY_PATH)}`);
for (const s of scripts) {
  console.log(`  · ${s.id}  [${s.template}]  ${s.duration_sec}s  "${s.title}"`);
}
