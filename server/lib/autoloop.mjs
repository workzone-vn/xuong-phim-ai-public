import fs from "node:fs";
import path from "node:path";
import { PIPELINE_ROOT } from "./env.mjs";
import { nextPending as _nextPending, markDone as _markDone, markFailed as _markFailed } from "./autoqueue.mjs";
import { createScript as _createScript, updateScript as _updateScript, getScript as _getScript } from "./scripts.mjs";
import { getSettings as _getSettings } from "./settings.mjs";
import { generateScriptFromTopic as _genScript, directScenes as _directScenes, directSfxBeats as _directSfxBeats, assignStickers as _assignStickers, socialCaption as _socialCaption } from "./director.mjs";
import { genVO as _genVO } from "./tts.mjs";
import { alignCaptions as _alignCaptions } from "./whisper.mjs";
import { autoCaptions as _autoCaptions, captionsWithAlignment as _captionsWithAlignment } from "../../shared/captions.mjs";
import { ctaDurationFromAudioSec } from "./timing.mjs";
import { buildRegistry as _buildRegistry } from "./registry.mjs";
import { renderVideo as _renderVideo } from "./render.mjs";
import { renderCover as _renderCover, coverArgsFor as _coverArgsFor } from "./cover.mjs";
import { probeDurationSec as _probe } from "./audio.mjs";

const RUNS_PATH = path.join(PIPELINE_ROOT, "gui", "auto-loop-runs.json");
const runsFile = () => process.env.AUTO_RUNS_PATH || RUNS_PATH;
const OUTPUT_JSON = path.join(PIPELINE_ROOT, "..", "output.json");
const PUBLIC_AUDIO = path.join(PIPELINE_ROOT, "public", "audio");

export function recentRuns(limit = 20) {
  try {
    const arr = JSON.parse(fs.readFileSync(runsFile(), "utf8"));
    return Array.isArray(arr) ? arr.slice(0, limit) : [];
  } catch { return []; }
}

export function recordRun(entry) {
  const arr = recentRuns(1000);
  arr.unshift({ ts: new Date().toISOString(), ...entry });
  const p = runsFile();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(arr.slice(0, 20), null, 2));
}

function appendOutputDefault(entry) {
  let o = { videos: [] };
  try { o = JSON.parse(fs.readFileSync(OUTPUT_JSON, "utf8")); } catch {}
  if (!Array.isArray(o.videos)) o.videos = [];
  o.videos = o.videos.filter((v) => v.script_id !== entry.script_id);
  o.videos.push(entry);
  fs.writeFileSync(OUTPUT_JSON, JSON.stringify(o, null, 2) + "\n");
}

function buildCaptionsForDefault(voFile, voiceover, durationSec, sps, log) {
  // KHÔNG nuốt lỗi im lặng: nếu Whisper fail → log cảnh báo (qua autoloop UI) rồi fallback tỉ lệ.
  return _captionsWithAlignment({
    align: () => _alignCaptions(voFile, { originalText: voiceover, secondsPerScreen: sps }).captions,
    fallback: () => _autoCaptions(voiceover, durationSec),
    log: typeof log === "function" ? (m) => log(`[autoloop] ${m}`) : undefined,
  }).captions;
}

export async function runOnce(deps = {}) {
  const d = {
    nextPending: _nextPending, markDone: _markDone, markFailed: _markFailed,
    generateScriptFromTopic: _genScript, createScript: _createScript, updateScript: _updateScript, getScript: _getScript,
    genVO: _genVO, voFilePath: (id) => path.join(PUBLIC_AUDIO, `vo_${id}.mp3`),
    buildCaptionsFor: buildCaptionsForDefault,
    directScenes: _directScenes, directSfxBeats: _directSfxBeats, assignStickers: _assignStickers, socialCaption: _socialCaption,
    ctaDuration: () => ctaDurationFromAudioSec(null),
    configVoice: () => { try { return _getSettings().auto_loop?.voice || null; } catch { return null; } },
    buildRegistry: _buildRegistry, renderVideo: _renderVideo, renderCover: _renderCover, coverArgsFor: _coverArgsFor,
    appendOutput: appendOutputDefault, log: (m) => console.log(m),
    ...deps,
  };

  const item = d.nextPending();
  if (!item) { d.log("[autoloop] hàng đợi rỗng"); return { skipped: true }; }

  let script_id = null;
  try {
    // Bước 1: sinh kịch bản (dùng giọng đã cấu hình trong auto_loop)
    const cfgVoice = d.configVoice();
    const gen = d.generateScriptFromTopic(item.topic, { mode: item.mode || null, voice: cfgVoice || undefined });
    const { id: _drop, ...content } = gen;
    const voice = cfgVoice || gen.voice || undefined;
    const created = d.createScript({ ...content, voice, source: `auto-loop: ${item.topic}`, created_at: new Date().toISOString().slice(0, 10) });
    script_id = created.id;

    // Bước 2: TTS
    const { durationSec } = await d.genVO({ id: script_id, text: created.voiceover_vn, voice });

    // Bước 3: captions + duration
    const voFile = d.voFilePath(script_id);
    const sps = 3;
    const captions = d.buildCaptionsFor(voFile, created.voiceover_vn, durationSec, sps, d.log);
    const cta_duration = d.ctaDuration();
    const duration_sec = Math.round(durationSec + cta_duration);
    d.updateScript(script_id, { voice, captions, duration_sec, cta_duration });

    // Bước 4: animation (non-fatal mỗi cái) — bật cờ sfx_mode/stickers_on để render THỰC SỰ dùng
    // (giống nút "Claude dựng tất cả": Root.tsx đọc sfx_mode ?? "off" và stickers_on, không bật thì bị bỏ qua).
    const texts = captions.map((c) => c.text);
    try { d.updateScript(script_id, { scene_specs: d.directScenes(texts) }); } catch (e) { d.log(`[autoloop] scenes lỗi: ${e.message}`); }
    try { d.updateScript(script_id, { sfx_beats: d.directSfxBeats(texts), sfx_mode: "auto" }); } catch (e) { d.log(`[autoloop] sfx lỗi: ${e.message}`); }
    try { d.updateScript(script_id, { sticker_specs: d.assignStickers(texts), stickers_on: true }); } catch (e) { d.log(`[autoloop] stickers lỗi: ${e.message}`); }

    // Bước 5: render
    d.buildRegistry();
    const { outRel } = await d.renderVideo(script_id);
    try { d.renderCover(script_id, d.coverArgsFor(d.getScript(script_id))); } catch (e) { d.log(`[autoloop] cover lỗi: ${e.message}`); }
    // Caption TikTok (giống nút "✨ Gợi ý caption TikTok") — non-fatal, lưu kèm để bước Share dùng sẵn.
    try { d.updateScript(script_id, { social: d.socialCaption(created.voiceover_vn, created.title) }); } catch (e) { d.log(`[autoloop] caption lỗi: ${e.message}`); }

    d.appendOutput({ script_id, title: created.title, mode: created.mode, template: created.template, duration_sec, video_path: `remotion-pipeline/${outRel}`, source: `auto-loop`, rendered_at: new Date().toISOString() });
    d.markDone(item.id, script_id);
    recordRun({ status: "ok", topic: item.topic, script_id, video_path: `remotion-pipeline/${outRel}` });
    d.log(`[autoloop] ✓ ${item.topic} → ${script_id}`);
    return { ok: true, script_id };
  } catch (e) {
    d.markFailed(item.id, e.message);
    recordRun({ status: "failed", topic: item.topic, script_id, error: e.message });
    d.log(`[autoloop] ✗ ${item.topic}: ${e.message}`);
    return { failed: true, error: e.message };
  }
}
