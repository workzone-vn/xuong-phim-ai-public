#!/usr/bin/env node
/**
 * Generate Vietnamese voiceovers for every script in ../scripts/*.json
 * via Gemini TTS, save to public/audio/vo_<script_id>.mp3.
 *
 * Usage:
 *   node scripts/gen-vo.mjs                 # gen all that are missing
 *   node scripts/gen-vo.mjs --force         # regen all
 *   node scripts/gen-vo.mjs wz_tiktok_003   # gen only one
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { genVO } from "../gui/server/lib/tts.mjs";
import { probeDurationSec } from "../gui/server/lib/audio.mjs";
import { loadEnv } from "../gui/server/lib/env.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SCRIPTS_DIR = path.resolve(ROOT, "scripts");
const AUDIO_DIR = path.join(ROOT, "public/audio");

const args = process.argv.slice(2);
const force = args.includes("--force");
const onlyId = args.find((a) => /^wz_tiktok_/.test(a));

const env = loadEnv();

const VOICE = env.GEMINI_TTS_VOICE || "Algenib";
const MODEL = env.GEMINI_TTS_MODEL || "gemini-3.1-flash-tts-preview";
const FALLBACK = env.GEMINI_TTS_FALLBACK_MODEL || "gemini-2.5-flash-preview-tts";

fs.mkdirSync(AUDIO_DIR, { recursive: true });

async function generateOne(script) {
  const text = script.voiceover_vn;
  if (!text) {
    console.warn(`[gen-vo] ${script.id}: no voiceover_vn — skip`);
    return null;
  }
  const mp3Path = path.join(AUDIO_DIR, `vo_${script.id}.mp3`);
  if (!force && fs.existsSync(mp3Path)) {
    console.log(`[gen-vo] ${script.id}: mp3 exists, skip (use --force to regen)`);
    return { script_id: script.id, mp3Path, duration: probeDurationSec(mp3Path) };
  }
  const { durationSec } = await genVO({ id: script.id, text, voice: script.voice || VOICE });
  console.log(`[gen-vo] ✓ vo_${script.id}.mp3 (${durationSec.toFixed(2)}s)`);
  return { script_id: script.id, mp3Path, duration: durationSec };
}

async function main() {
  const files = fs
    .readdirSync(SCRIPTS_DIR)
    .filter((f) => /^wz_tiktok_\d+\.json$/.test(f))
    .sort();
  let scripts = files.map((f) => JSON.parse(fs.readFileSync(path.join(SCRIPTS_DIR, f), "utf8")));
  if (onlyId) scripts = scripts.filter((s) => s.id === onlyId);

  console.log(`[gen-vo] Model=${MODEL}, Voice=${VOICE}, Targets=${scripts.length}`);
  const results = [];
  for (const s of scripts) {
    const r = await generateOne(s);
    if (r) results.push(r);
  }

  const summaryPath = path.join(AUDIO_DIR, "vo-summary.json");
  fs.writeFileSync(
    summaryPath,
    JSON.stringify(
      {
        model: MODEL,
        voice: VOICE,
        generated_at: new Date().toISOString(),
        items: results.map((r) => ({
          script_id: r.script_id,
          path: path.relative(ROOT, r.mp3Path),
          duration_sec: r.duration,
        })),
      },
      null,
      2
    )
  );
  console.log(`\n[gen-vo] Summary → ${path.relative(ROOT, summaryPath)}`);
}

main().catch((err) => {
  console.error("[gen-vo] FATAL:", err);
  process.exit(1);
});
