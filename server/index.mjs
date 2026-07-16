import express from "express";
import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { PIPELINE_ROOT, loadEnv, updateEnv } from "./lib/env.mjs";
import { alignCaptions } from "./lib/whisper.mjs";
import { directScenes, directStations, directSceneImages, socialCaption, chaptersFromScenes, retitleChapters, directSfxBeats, spokenize, assignStickers, suggestHooks, suggestTitle, assignImages, assignImagesVision, planImagePrompts, reviseScript, generateScriptFromTopic, describeCharacterFromImage, chatReviseScript, optimizeForPlatform } from "./lib/director.mjs";
import { generateImage } from "./lib/composio.mjs";
import { runClaude } from "./lib/director.mjs";
import { fallbackThumbHook, parseThumbHook, buildThumbHookPrompt, buildThumbImagePrompt } from "./lib/thumbnail.mjs";
import { genSceneImages, genOneSceneImage } from "./lib/stickmanImages.mjs";
import * as styles from "./lib/styles.mjs";
import * as rules from "./lib/rules.mjs";
import { startScheduler } from "./lib/scheduler.mjs";
import { detectSource, fetchTranscript } from "./lib/transcript.mjs";
import { speechTextFromVideo } from "./lib/ytdlp.mjs";
import { listPerf, upsertPerf, synthesizeLearnings, loadLearnings, learningsForPrompt, analyze as analyzePerf } from "./lib/insights.mjs";
import { fetchPublicStats } from "./lib/stats.mjs";
import { buildAuthUrl as ytAuthUrl, exchangeCode as ytExchangeCode, loadTokens as ytTokens, clearTokens as ytClearTokens, ensureAccessToken as ytAccessToken, fetchVideoAnalytics } from "./lib/ytAnalytics.mjs";
import { youtubeId } from "./lib/transcript.mjs";
import { loadStickers, updateSticker, fileForKey } from "./lib/stickers.mjs";
import { renderCover, coverArgsFor } from "./lib/cover.mjs";
import {
  getSettings, saveSettings, getCta, ctaScriptPatch,
  createCtaOnDisk, updateCtaOnDisk, deleteCtaOnDisk, setCtaAudioOnDisk, ctaNarrationText,
} from "./lib/settings.mjs";
import { ctaDurationFromAudioSec } from "./lib/timing.mjs";
import * as tiktok from "./lib/tiktok.mjs";
import { listScripts, getScript, createScript, updateScript, deleteScript, duplicateScript, SCRIPTS_DIR } from "./lib/scripts.mjs";
import { genVO } from "./lib/tts.mjs";
import { autoCaptions, retimeCaptions, captionsByDuration, captionsWithAlignment, captionsToSrt } from "../shared/captions.mjs";
import { sceneCaptionRanges } from "../shared/scenes.mjs";
import { dimsFor, FPS } from "../shared/aspect.mjs";
import { VOICES, DEFAULT_VOICE } from "../shared/voices.mjs";
import { SFX_LIBRARY, DEFAULT_TRANSITION, DEFAULT_IMPACT } from "../shared/sfxLibrary.mjs";
import { buildRegistry } from "./lib/registry.mjs";
import { renderVideo } from "./lib/render.mjs";
import { listQueue, addTopic, removeTopic, reorderQueue, retry as retryTopic } from "./lib/autoqueue.mjs";
import { runOnce as autoRunOnce, recentRuns } from "./lib/autoloop.mjs";
import { createScheduler } from "./lib/autoloop-scheduler.mjs";
import { isBusy, setBusy } from "./lib/jobstate.mjs";
import { probeDurationSec } from "./lib/audio.mjs";
import { scenesToAnimate, animateScene, animateSceneComet, assertLtxvReady, ANIM_ENGINES } from "./lib/animate.mjs";
import { ensureThumb } from "./lib/thumb.mjs";
import { imageSize } from "./lib/imagemeta.mjs";
import crypto from "node:crypto";

const PORT = process.env.GUI_PORT || 7777;

function djb2(str) { let h = 5381; const s = String(str || ""); for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); }
const ttsSig = (voice, text) => `${voice}:${djb2(text)}`;
const PUBLIC_DIR = path.join(PIPELINE_ROOT, "public");
const DATA_DIR = path.join(PIPELINE_ROOT, "data");
const MUSIC_LIB = path.join(PUBLIC_DIR, "music", "library");
const MUSIC_UP = path.join(PUBLIC_DIR, "music", "uploads");
fs.mkdirSync(MUSIC_UP, { recursive: true });

const IMAGES_DIR = path.join(PUBLIC_DIR, "images");
const MAX_IMAGES = 8;
const imageUpload = multer({
  dest: path.join(PUBLIC_DIR, "images", "_tmp"),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_r, file, cb) => cb(null, /\.(png|jpe?g|webp)$/i.test(file.originalname)),
});

const app = express();
app.use(express.json({ limit: "1mb" }));
app.use("/public", express.static(PUBLIC_DIR));
app.use("/out", express.static(path.join(PIPELINE_ROOT, "out")));

const wrap = (fn) => (req, res) => fn(req, res).catch((e) => res.status(500).json({ error: e.message }));

const TEMPLATES = [
  { id: "kinetic", label: "Kinetic — chữ động theo từng câu (mọi tỉ lệ)", mode: "any", aspects: ["9:16", "16:9", "1:1"], fields: [] },
  { id: "explainer_list", label: "Explainer List (brand, dọc)", mode: "informative", aspects: ["9:16"], fields: ["hook", "sections"] },
  { id: "spatial_flow", label: "Spatial Flow — du hành giữa các hành tinh (dọc)", mode: "any", aspects: ["9:16"], fields: ["stations"] },
  { id: "stickman", label: "Stickman — hoạt hình kể chuyện (AI, mọi tỉ lệ)", mode: "any", aspects: ["9:16", "16:9", "1:1"], fields: ["scenes"] },
];

// Template hỗ trợ nhiều tỉ lệ (ngoài 9:16) và có end-card outro 4s.
const MULTI_ASPECT = new Set(["kinetic", "stickman"]);
const DEFAULT_TEMPLATE = "kinetic";

// Trạm mẫu cho project spatial_flow vừa tạo (chưa soạn nội dung) — để preview chạy
// được ngay; người dùng sửa lại nội dung từng trạm sau.
function defaultStations(title) {
  const t = String(title || "Chủ đề").trim();
  return [
    { card: "hero", kicker: "Mở đầu", title: t.toUpperCase().slice(0, 28), subtitle: "Bắt đầu hành trình", accent: "cyan", duration: 5 },
    { card: "compare", kicker: "So sánh", title: "A vs. B", left: { label: "Cách cũ", text: "Mô tả ngắn" }, right: { label: "Cách mới", text: "Mô tả ngắn" }, accent: "gold", duration: 6 },
    { card: "hero", kicker: "Chốt lại", title: "THÔNG ĐIỆP", subtitle: "Câu chốt cuối cùng", accent: "green", duration: 5 },
  ];
}

// Dữ liệu mẫu cho explainer_list khi đổi sang template này mà chưa có hook/sections,
// để preview không lỗi. Người dùng sửa lại nội dung sau (hoặc để Claude dựng).
function defaultExplainer(title) {
  const t = String(title || "Chủ đề").trim().slice(0, 40) || "Chủ đề";
  return {
    hook: { headline: t, subhead: "", duration: 3 },
    sections: [1, 2, 3].map((n) => ({ number: n, title: `Ý chính ${n}`, bullets: ["Nội dung ngắn"], duration: 6 })),
    recap: { title: "Tóm lại", duration: 4 },
  };
}

// Cảnh mẫu cho project stickman vừa tạo (chưa soạn nội dung) — preview chạy ngay,
// người dùng bấm "Dựng" để Claude soạn cảnh thật rồi sinh ảnh.
function defaultScenes(title) {
  const t = String(title || "Chủ đề").trim().slice(0, 40) || "Chủ đề";
  return [
    { prompt: `nhân vật giới thiệu chủ đề: ${t}`, kicker: "Mở đầu" },
    { prompt: "nhân vật gặp vấn đề, bối rối", kicker: "Vấn đề" },
    { prompt: "nhân vật vui mừng khi tìm ra giải pháp", kicker: "Giải pháp" },
  ];
}

// Template có end-card CTA động (giãn outro theo độ dài giọng CTA). kinetic +
// spatial_flow đều dùng EndCard + giọng CTA nên cần giãn đủ; explainer_list giữ ngắn.
const DYNAMIC_CTA = new Set(["kinetic", "spatial_flow", "stickman"]);

// Outro thực tế cho 1 script: kinetic/spatial_flow giãn theo giọng CTA (nếu có file),
// template brand giữ 0.5s. Trả về số giây.
function outroSecFor(s) {
  if (!DYNAMIC_CTA.has(s.template)) return 0.5;
  const p = s.cta_audio_path;
  if (!p) return ctaDurationFromAudioSec(null);
  const abs = path.join(PUBLIC_DIR, p); // p dạng "audio/cta_xxx.mp3"
  if (!fs.existsSync(abs)) return ctaDurationFromAudioSec(null);
  try { return ctaDurationFromAudioSec(probeDurationSec(abs)); } catch { return ctaDurationFromAudioSec(null); }
}

// Ưu tiên căn caption CHÍNH XÁC theo audio bằng Whisper; lỗi/chưa cài → ước lượng tỉ lệ
// (KHÔNG im lặng: captionsWithAlignment log cảnh báo rõ khi phải fallback).
function buildCaptions(voFile, voiceover, durationSec, sps) {
  return captionsWithAlignment({
    align: () => alignCaptions(voFile, { originalText: voiceover, secondsPerScreen: sps }).captions,
    fallback: () => autoCaptions(voiceover, durationSec),
  }).captions;
}

app.get("/api/options", (_req, res) => {
  const scanMusic = (dir, prefix) =>
    fs.existsSync(dir)
      ? fs.readdirSync(dir).filter((f) => /\.(mp3|m4a|wav)$/i.test(f))
          .map((f) => ({ id: `${prefix}/${f}`, label: (prefix === "uploads" ? "(upload) " : "") + f.replace(/\.[^.]+$/, ""), file: `music/${prefix}/${f}` }))
      : [];
  const music = [...scanMusic(MUSIC_LIB, "library"), ...scanMusic(MUSIC_UP, "uploads")];
  res.json({ templates: TEMPLATES, voices: VOICES, music, aspects: ["9:16", "16:9", "1:1"], timeline_seconds_per_screen: getSettings().timeline_seconds_per_screen, animEngines: ANIM_ENGINES, anim_engine: getSettings().anim_engine });
});

// ── Phiên bản app + changelog từ git log ─────────────────────────────────────
app.get("/api/version", (_req, res) => {
  let version = "0.0.0";
  try { version = JSON.parse(fs.readFileSync(path.join(PIPELINE_ROOT, "package.json"), "utf8")).version || version; } catch { /* noop */ }
  let commits = [];
  try {
    const out = execFileSync("git", ["log", "--pretty=format:%h%x1f%ad%x1f%s", "--date=short", "-n", "80"],
      { cwd: PIPELINE_ROOT, encoding: "utf8" });
    commits = out.split("\n").filter(Boolean).map((l) => {
      const [hash, date, subject] = l.split("\x1f");
      return { hash, date, subject };
    });
  } catch { /* không phải git repo / không có git */ }
  res.json({ version, commits });
});

// ── API keys (Gemini TTS / MiniMax) — người dùng tự thiết lập trong Settings ──
// Chỉ hiện MiniMax trong Settings (giống mockup). Composio (API key + MCP URL) đọc từ
// .env của repo — không cần nhập trong Settings.
const API_KEYS = [
  { key: "MINIMAX_API_KEY", label: "MiniMax API Key", hint: "Giọng đọc tiếng Việt (Vietnamese Serene Man). Tạo ở minimaxi.com" },
  { key: "COMETAPI_KEY", label: "CometAPI Key", hint: "Tạo chuyển động cảnh bằng model đám mây (Seedance/Wan/Veo). Tạo key ở cometapi.com — chọn model ở mục bên dưới." },
  { key: "YT_OAUTH_CLIENT_ID", label: "YouTube OAuth Client ID", hint: "Tự kéo retention/% xem từ kênh của bạn. Tạo OAuth Client (Web) ở console.cloud.google.com, bật YouTube Analytics API + Data API v3, thêm redirect http://localhost:7777/api/youtube/callback" },
  { key: "YT_OAUTH_CLIENT_SECRET", label: "YouTube OAuth Client Secret", hint: "Secret của OAuth Client ở trên" },
];
const maskKey = (v) => (v ? "•".repeat(Math.max(0, Math.min(8, v.length - 4))) + v.slice(-4) : "");
function keysStatus() {
  const e = loadEnv();
  return API_KEYS.map(({ key, label, hint }) => ({ key, label, hint, set: !!e[key], masked: maskKey(e[key] || "") }));
}
app.get("/api/keys", (_req, res) => res.json(keysStatus()));
app.put("/api/keys", wrap(async (req, res) => {
  const patch = {};
  for (const { key } of API_KEYS) {
    const v = req.body?.[key];
    if (typeof v === "string" && v.trim()) patch[key] = v.trim();
  }
  if (Object.keys(patch).length) updateEnv(patch);
  res.json(keysStatus());
}));

// ── TikTok Content Posting (OAuth + upload) ───────────────────────────────────
app.get("/api/tiktok/status", (_req, res) => res.json({ configured: tiktok.isConfigured(), connected: tiktok.isConnected() }));
app.get("/api/tiktok/auth", (_req, res) => {
  if (!tiktok.isConfigured()) return res.status(400).send("Chưa cấu hình TIKTOK_CLIENT_KEY / TIKTOK_CLIENT_SECRET trong remotion-pipeline/.env");
  res.redirect(tiktok.authUrl());
});
app.get("/api/tiktok/callback", wrap(async (req, res) => {
  if (req.query.error) return res.status(400).send(`TikTok từ chối: ${req.query.error_description || req.query.error}`);
  if (!req.query.code) return res.status(400).send("Thiếu authorization code");
  await tiktok.exchangeCode(String(req.query.code));
  res.send(`<!doctype html><meta charset=utf-8><body style="background:#0a0e1a;color:#cdeaff;font-family:system-ui;padding:40px">✓ Đã kết nối TikTok. Có thể đóng tab này.<script>setTimeout(()=>{location.href='http://localhost:5173/'},1500)</script></body>`);
}));
app.post("/api/tiktok/disconnect", (_req, res) => { tiktok.disconnect(); res.json({ ok: true }); });
app.get("/api/tiktok/creator-info", wrap(async (_req, res) => res.json(await tiktok.creatorInfo())));
app.post("/api/scripts/:id/tiktok-post", wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy script" });
  const mp4 = path.join(PIPELINE_ROOT, "out", `${s.id}.mp4`);
  if (!fs.existsSync(mp4)) return res.status(400).json({ error: "Chưa có video render." });
  const title = (req.body && req.body.title) || s.social?.title || s.title || "Work Zone";
  const privacy = (req.body && req.body.privacy) || "SELF_ONLY";
  const r = await tiktok.postVideo(mp4, { title, privacy });
  res.json(r);
}));

app.get("/api/settings", (_req, res) => res.json(getSettings()));
app.get("/api/sfx", (_req, res) => {
  const exists = (f) => fs.existsSync(path.join(PUBLIC_DIR, f));
  res.json({
    transition: SFX_LIBRARY.transition.filter((e) => exists(e.file)),
    impact: SFX_LIBRARY.impact.filter((e) => exists(e.file)),
    defaults: { transition: DEFAULT_TRANSITION, impact: DEFAULT_IMPACT },
  });
});
app.put("/api/settings", wrap(async (req, res) => res.json(saveSettings(req.body || {}))));

// Seed 2 CTA mặc định theo mockup nếu thư viện trống (giống styles/rules auto-seed).
function ensureCtasSeeded() {
  const set = getSettings();
  if (set.ctas && set.ctas.length) return set;
  createCtaOnDisk({ label: "Mặc định", cta_text: "workzone.ai.vn", cta_subtext: "Đặt lịch tư vấn miễn phí →" });
  createCtaOnDisk({ label: "CTA nhắn Tiktok", cta_text: "Nhắn tin ngay để được tư vấn", cta_subtext: "Work Zone · AI thực chiến" });
  return getSettings();
}
app.get("/api/ctas", (_req, res) => res.json(ensureCtasSeeded().ctas));

app.post("/api/ctas", wrap(async (req, res) => {
  const b = req.body || {};
  const next = createCtaOnDisk({ label: b.label, cta_text: b.cta_text, cta_subtext: b.cta_subtext, voice: b.voice });
  res.json(next.ctas[next.ctas.length - 1]);
}));

app.put("/api/ctas/:id", wrap(async (req, res) => {
  const before = getCta(getSettings(), req.params.id);
  if (!before) return res.status(404).json({ error: "Không tìm thấy CTA" });
  const next = updateCtaOnDisk(req.params.id, req.body || {});
  const after = getCta(next, req.params.id);
  // Nếu audio bị vô hiệu (do đổi text/voice) → xoá file mp3 cũ.
  if (before.audio && !after.audio) {
    const abs = path.join(PUBLIC_DIR, before.audio.path);
    try { fs.unlinkSync(abs); } catch {}
  }
  // Gỡ logo → xoá file ảnh cũ.
  if (before.brand_logo && !after.brand_logo) {
    try { fs.unlinkSync(path.join(PUBLIC_DIR, before.brand_logo)); } catch {}
  }
  syncScriptsCta(after);
  res.json(after);
}));

// CTA trong thư viện thay đổi (text/giọng/brand) → đồng bộ bản sao trên mọi script đang
// dùng CTA đó; audio đổi thì tính lại thời lượng outro/video. CTA là nguồn sự thật,
// script chỉ giữ bản sao để render.
function syncScriptsCta(cta) {
  if (!cta) return;
  const patch = ctaScriptPatch(cta);
  let touched = 0;
  for (const s of listScripts()) {
    if (s.cta_id !== cta.id) continue;
    if (!Object.keys(patch).some((k) => (s[k] ?? null) !== (patch[k] ?? null))) continue;
    const audioChanged = (s.cta_audio_path ?? null) !== (patch.cta_audio_path ?? null);
    const script = updateScript(s.id, patch);
    touched++;
    const voFile = path.join(PUBLIC_DIR, "audio", `vo_${s.id}.mp3`);
    if (audioChanged && fs.existsSync(voFile)) {
      const cta_duration = outroSecFor(script);
      updateScript(s.id, { cta_duration, duration_sec: probeDurationSec(voFile) + cta_duration });
    }
  }
  if (touched) buildRegistry();
}

// Logo thương hiệu cho 1 CTA (hiện ở watermark + endcard). PUT brand_logo:null để gỡ.
app.post("/api/ctas/:id/logo", imageUpload.single("file"), wrap(async (req, res) => {
  const cta = getCta(getSettings(), req.params.id);
  if (!cta) { if (req.file) fs.rmSync(req.file.path, { force: true }); return res.status(404).json({ error: "Không tìm thấy CTA" }); }
  if (!req.file) return res.status(400).json({ error: "File không hợp lệ (png/jpg/webp, ≤10MB)" });
  const dir = path.join(IMAGES_DIR, "brand");
  fs.mkdirSync(dir, { recursive: true });
  const ext = (req.file.originalname.match(/\.(png|jpe?g|webp)$/i)?.[0] || ".png").toLowerCase();
  const fname = `${cta.id}_${Date.now()}${ext}`;
  fs.renameSync(req.file.path, path.join(dir, fname));
  if (cta.brand_logo) { try { fs.unlinkSync(path.join(PUBLIC_DIR, cta.brand_logo)); } catch {} }
  const next = updateCtaOnDisk(cta.id, { brand_logo: `images/brand/${fname}` });
  syncScriptsCta(getCta(next, cta.id));
  res.json(getCta(next, cta.id));
}));

app.delete("/api/ctas/:id", wrap(async (req, res) => {
  const cta = getCta(getSettings(), req.params.id);
  if (!cta) return res.status(404).json({ error: "Không tìm thấy CTA" });
  if (cta?.audio?.path) { try { fs.unlinkSync(path.join(PUBLIC_DIR, cta.audio.path)); } catch {} }
  const next = deleteCtaOnDisk(req.params.id);
  res.json({ ok: true, default_cta_id: next.default_cta_id });
}));

// Bake giọng đọc cho 1 CTA (đọc "chính. phụ" bằng voice của CTA).
app.post("/api/ctas/:id/voice", wrap(async (req, res) => {
  const cta = getCta(getSettings(), req.params.id);
  if (!cta) return res.status(404).json({ error: "Không tìm thấy CTA" });
  const text = ctaNarrationText(cta);
  if (!text) return res.status(400).json({ error: "CTA trống — không có nội dung để đọc." });
  const { relPath, durationSec } = await genVO({ id: cta.id, text, voice: cta.voice, prefix: "cta" });
  const next = setCtaAudioOnDisk(cta.id, { path: relPath, duration: durationSec });
  syncScriptsCta(getCta(next, cta.id));
  res.json(getCta(next, cta.id));
}));

// ── Style ảnh (thư viện + nhân vật) ───────────────────────────────────────────
const composioKeys = () => {
  const env = loadEnv();
  return { key: env.COMPOSIO_API_KEY || process.env.COMPOSIO_API_KEY, url: env.COMPOSIO_MCP_URL || process.env.COMPOSIO_MCP_URL };
};
// Sinh 1 ảnh minh hoạ (đại diện style hoặc nhân vật) từ prompt mô tả, lưu vào public/images/styles.
async function genPreviewImage(prompt, filename) {
  const { key, url } = composioKeys();
  if (!key || !url) return { ok: false, error: "Chưa cấu hình COMPOSIO_API_KEY / COMPOSIO_MCP_URL." };
  const dir = path.join(IMAGES_DIR, "styles");
  fs.mkdirSync(dir, { recursive: true });
  const name = `${filename}_${Date.now().toString(36)}.png`;
  const r = await generateImage(prompt, path.join(dir, name), { aspect_ratio: "1:1", image_size: "1K", key, url });
  return r.ok ? { ok: true, image: `images/styles/${name}` } : { ok: false, error: r.error };
}
const previewPromptFor = (charPrompt, context) =>
  `${charPrompt || "friendly cartoon character"}. ${context || ""} Single centered full character portrait, plain soft background, absolutely NO text, NO letters.`.replace(/\s+/g, " ").trim();

app.get("/api/styles", (_req, res) => res.json(styles.listStyles(DATA_DIR)));
app.post("/api/styles", wrap(async (req, res) => res.json(styles.createStyle(DATA_DIR, { name: req.body?.name }))));
app.get("/api/styles/:id", (req, res) => {
  const s = styles.getStyle(DATA_DIR, req.params.id);
  return s ? res.json(s) : res.status(404).json({ error: "Không tìm thấy style" });
});
app.put("/api/styles/:id", wrap(async (req, res) => {
  const s = styles.updateStyle(DATA_DIR, req.params.id, req.body || {});
  return s ? res.json(s) : res.status(404).json({ error: "Không tìm thấy style" });
}));
app.delete("/api/styles/:id", wrap(async (req, res) => {
  try { styles.deleteStyle(DATA_DIR, req.params.id); res.json({ ok: true }); }
  catch (e) { res.status(400).json({ error: e.message }); }
}));
app.post("/api/styles/:id/duplicate", wrap(async (req, res) => {
  const s = styles.duplicateStyle(DATA_DIR, req.params.id);
  return s ? res.json(s) : res.status(404).json({ error: "Không tìm thấy style" });
}));
app.post("/api/styles/:id/chars", wrap(async (req, res) => {
  const c = styles.addChar(DATA_DIR, req.params.id, { name: req.body?.name });
  return c ? res.json(c) : res.status(404).json({ error: "Không tìm thấy style" });
}));
app.put("/api/styles/:id/chars/:cid", wrap(async (req, res) => {
  const c = styles.updateChar(DATA_DIR, req.params.id, req.params.cid, req.body || {});
  return c ? res.json(c) : res.status(404).json({ error: "Không tìm thấy nhân vật" });
}));
app.delete("/api/styles/:id/chars/:cid", wrap(async (req, res) => {
  styles.deleteChar(DATA_DIR, req.params.id, req.params.cid);
  res.json({ ok: true });
}));
app.post("/api/styles/:id/preview-image", wrap(async (req, res) => {
  const s = styles.getStyle(DATA_DIR, req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy style" });
  const r = await genPreviewImage(previewPromptFor(s.chars?.[0]?.prompt, s.context), `sty_${s.id}`);
  if (!r.ok) return res.status(502).json(r);
  styles.updateStyle(DATA_DIR, s.id, { img: r.image });
  res.json({ ok: true, image: r.image });
}));
app.post("/api/styles/:id/chars/:cid/preview-image", wrap(async (req, res) => {
  const s = styles.getStyle(DATA_DIR, req.params.id);
  const c = s?.chars?.find((x) => x.id === req.params.cid);
  if (!c) return res.status(404).json({ error: "Không tìm thấy nhân vật" });
  const r = await genPreviewImage(previewPromptFor(c.prompt, s.context), `ch_${c.id}`);
  if (!r.ok) return res.status(502).json(r);
  styles.updateChar(DATA_DIR, s.id, c.id, { img: r.image });
  res.json({ ok: true, image: r.image });
}));
// Upload ảnh mẫu → Claude Vision tự sinh prompt mô tả nhân vật + đặt ảnh làm đại diện.
app.post("/api/styles/:id/chars/:cid/from-image", imageUpload.single("file"), wrap(async (req, res) => {
  const s = styles.getStyle(DATA_DIR, req.params.id);
  const c = s?.chars?.find((x) => x.id === req.params.cid);
  if (!c) { if (req.file) fs.rmSync(req.file.path, { force: true }); return res.status(404).json({ error: "Không tìm thấy nhân vật" }); }
  if (!req.file) return res.status(400).json({ error: "File ảnh không hợp lệ (png/jpg/webp ≤10MB)." });
  const ext = (req.file.originalname.match(/\.(png|jpe?g|webp)$/i)?.[0] || ".png").toLowerCase();
  const dir = path.join(IMAGES_DIR, "styles");
  fs.mkdirSync(dir, { recursive: true });
  const name = `chref_${c.id}_${Date.now().toString(36)}${ext}`;
  const dest = path.join(dir, name);
  fs.renameSync(req.file.path, dest);
  let prompt;
  try { prompt = describeCharacterFromImage(dest); }
  catch (e) { return res.status(502).json({ error: "Không phân tích được ảnh (cần Claude CLI): " + e.message }); }
  if (!prompt) return res.status(502).json({ error: "Vision không trả về mô tả." });
  const image = `images/styles/${name}`;
  styles.updateChar(DATA_DIR, s.id, c.id, { prompt, img: image });
  res.json({ ok: true, prompt, image });
}));

// ── Tự động hoá (nhiều luật + lịch nền) ───────────────────────────────────────
// Crawl URL → text đọc được (kịch bản tự động bám nội dung thật của nguồn). Lỗi → null.
async function fetchReadableText(url) {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(url, {
      redirect: "follow", signal: ctrl.signal,
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36", "Accept": "text/html,application/xhtml+xml" },
    });
    if (!r.ok) return null;
    return extractReadable(await r.text()).text || null;
  } catch { return null; } finally { clearTimeout(to); }
}
async function runRuleAsync(rule) {
  return rules.runRule(DATA_DIR, rule.id, {
    // Draft tự động cũng áp dụng "bài học" đã rút từ dữ liệu kênh (vòng lặp tự học).
    generateScriptFromTopic: (topic, opts) =>
      generateScriptFromTopic(topic, { ...opts, learnings: learningsForPrompt(DATA_DIR, rule.platform) }),
    createScript: (obj) => { const c = createScript(obj); buildRegistry(); return c; },
    fetchSourceText: fetchReadableText,
  });
}
app.get("/api/rules", (_req, res) => res.json(rules.listRules(DATA_DIR)));
app.post("/api/rules", wrap(async (req, res) => res.json(rules.createRule(DATA_DIR, req.body || {}))));
app.put("/api/rules/:id", wrap(async (req, res) => {
  const r = rules.updateRule(DATA_DIR, req.params.id, req.body || {});
  return r ? res.json(r) : res.status(404).json({ error: "Không tìm thấy luật" });
}));
app.delete("/api/rules/:id", wrap(async (req, res) => { rules.deleteRule(DATA_DIR, req.params.id); res.json({ ok: true }); }));
app.post("/api/rules/:id/toggle", wrap(async (req, res) => {
  const r = rules.toggleRule(DATA_DIR, req.params.id);
  return r ? res.json(r) : res.status(404).json({ error: "Không tìm thấy luật" });
}));
app.post("/api/rules/:id/run", wrap(async (req, res) => {
  const out = await runRuleAsync({ id: req.params.id });
  return out.ok ? res.json(out) : res.status(400).json(out);
}));

app.get("/api/scripts", (_req, res) => res.json(listScripts()));
// Đính kèm trạng thái file dẫn xuất (video đã render, ảnh bìa) — script JSON không lưu
// mấy field này, phải soi đĩa; thiếu nó thì UI vào lại sẽ tưởng chưa render.
function withDerived(s) {
  const hasVideo = fs.existsSync(path.join(PIPELINE_ROOT, "out", `${s.id}.mp4`));
  const coverRel = `thumbs/${s.id}-cover.jpg`;
  const coverWideRel = `thumbs/${s.id}-cover-wide.jpg`;
  return {
    ...s,
    // Theme end-card CTA theo style của dự án (null → bong bóng doodle mặc định).
    endcard_theme: styles.endcardFor(DATA_DIR, s.style_id),
    hasVideo,
    videoUrl: hasVideo ? `/out/${s.id}.mp4` : null,
    coverUrl: fs.existsSync(path.join(PUBLIC_DIR, coverRel)) ? `/public/${coverRel}` : null,
    coverWideUrl: fs.existsSync(path.join(PUBLIC_DIR, coverWideRel)) ? `/public/${coverWideRel}` : null,
  };
}

app.get("/api/scripts/:id", (req, res) => {
  const s = getScript(req.params.id);
  return s ? res.json(withDerived(s)) : res.status(404).json({ error: "Không tìm thấy script" });
});

// Tải phụ đề SRT — upload lên YouTube (nhất là video dài tắt phụ đề nướng cứng, dùng CC).
app.get("/api/scripts/:id/subtitles.srt", (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy script" });
  const srt = captionsToSrt(s.captions);
  if (!srt) return res.status(400).json({ error: "Chưa có phụ đề — bấm Tạo video/giọng đọc trước." });
  res.setHeader("Content-Type", "application/x-subrip; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${s.id}.srt"`);
  res.send(srt);
});

app.post("/api/scripts", wrap(async (req, res) => {
  const b = req.body;
  const set = getSettings(); // giá trị mặc định global cho project mới
  const template = b.template || DEFAULT_TEMPLATE;
  const aspect = (MULTI_ASPECT.has(template) ? b.aspect : "9:16") || "9:16";
  const { width, height } = dimsFor(aspect);
  const defCta = getCta(set, set.default_cta_id);
  // CTA thực sự áp cho script: cta_id client gửi lên (nếu có trong thư viện), không thì CTA mặc định.
  const chosenCta = getCta(set, b.cta_id) ?? defCta;
  const script = createScript({
    title: b.title || "Work Zone video",
    template,
    mode: b.mode,
    voiceover_vn: b.voiceover_vn || "",
    voice: b.voice || DEFAULT_VOICE,
    aspect, width, height, fps: FPS,
    music_path: b.music_path ?? set.music_path ?? null,
    music_volume: typeof b.music_volume === "number" ? b.music_volume : 0.12,
    cta_id: chosenCta?.id ?? null,
    cta_text: b.cta_text || chosenCta?.cta_text || "Đặt lịch tư vấn miễn phí →",
    cta_subtext: b.cta_subtext || chosenCta?.cta_subtext || "workzone.vn · 30 phút Google Meet",
    cta_audio_path: b.cta_audio_path ?? chosenCta?.audio?.path ?? null,
    brand_text: b.brand_text ?? chosenCta?.brand_text ?? null,
    brand_logo: b.brand_logo ?? chosenCta?.brand_logo ?? null,
    sfx_mode: b.sfx_mode ?? set.sfx_mode ?? "off", // app không dùng SFX — chỉ bật nếu chỉ định rõ
    sfx_volume: typeof b.sfx_volume === "number" ? b.sfx_volume : (set.sfx_volume ?? 0.5),
    sfx_transition: b.sfx_transition ?? set.sfx_transition,
    sfx_impact: b.sfx_impact ?? set.sfx_impact,
    stickers_on: b.stickers_on ?? true,
    ...(b.hook ? { hook: b.hook } : {}),
    ...(b.sections ? { sections: b.sections } : {}),
    ...(template === "spatial_flow"
      ? { flow_label: b.flow_label || "SPATIAL FLOW", stations: Array.isArray(b.stations) && b.stations.length ? b.stations : defaultStations(b.title) }
      : {}),
    ...(template === "stickman"
      ? { scenes: Array.isArray(b.scenes) && b.scenes.length ? b.scenes : defaultScenes(b.title) }
      : {}),
  });
  buildRegistry();
  res.json({ id: script.id, script });
}));

app.put("/api/scripts/:id", wrap(async (req, res) => {
  if (!getScript(req.params.id)) return res.status(404).json({ error: "Không tìm thấy script" });
  let script = updateScript(req.params.id, req.body || {});
  // Đổi TEMPLATE/TỈ LỆ: ép tỉ lệ hợp lệ theo template + tính lại kích thước, và seed
  // dữ liệu mặc định cho template mới nếu còn thiếu (để preview không lỗi).
  if (script && req.body && ("template" in req.body || "aspect" in req.body)) {
    const tpl = TEMPLATES.find((t) => t.id === script.template);
    const allowed = tpl?.aspects?.length ? tpl.aspects : ["9:16", "16:9", "1:1"];
    const aspect = allowed.includes(script.aspect) ? script.aspect : allowed[0];
    const { width, height } = dimsFor(aspect);
    const patch = { aspect, width, height };
    if (script.template === "spatial_flow" && !(Array.isArray(script.stations) && script.stations.length)) {
      patch.flow_label = script.flow_label || "SPATIAL FLOW";
      patch.stations = defaultStations(script.title);
    }
    if (script.template === "explainer_list" && !(script.hook && script.hook.headline)) {
      Object.assign(patch, defaultExplainer(script.title));
    }
    if (script.template === "stickman" && !(Array.isArray(script.scenes) && script.scenes.length)) {
      patch.scenes = defaultScenes(script.title);
    }
    script = updateScript(script.id, patch);
  }
  // Đổi CTA theo id → kế thừa TOÀN BỘ nội dung CTA từ thư viện (text/giọng/brand);
  // nếu chỉ lưu cta_id thì video hiển thị text cũ và câm phần CTA.
  if (script && req.body && "cta_id" in req.body) {
    const cta = getCta(getSettings(), script.cta_id);
    if (cta) {
      const patch = ctaScriptPatch(cta);
      for (const k of Object.keys(patch)) if (k in req.body) delete patch[k]; // client gửi đè thì tôn trọng
      script = updateScript(script.id, patch);
    }
  }
  // Đổi CTA (text/audio) trên template có outro động → tính lại độ dài video.
  const touchesCta = ["cta_id", "cta_audio_path", "cta_text", "cta_subtext"].some((k) => req.body && k in req.body);
  if (script && touchesCta) {
    const voFile = path.join(PUBLIC_DIR, "audio", `vo_${script.id}.mp3`);
    if (fs.existsSync(voFile)) {
      const cta_duration = outroSecFor(script);
      const duration_sec = probeDurationSec(voFile) + cta_duration;
      script = updateScript(script.id, { cta_duration, duration_sec });
    }
  }
  buildRegistry();
  res.json({ script });
}));

app.delete("/api/scripts/:id", wrap(async (req, res) => {
  const id = req.params.id;
  if (!getScript(id)) return res.status(404).json({ error: "Không tìm thấy project" });
  deleteScript(id);
  for (const f of [
    path.join(PUBLIC_DIR, "audio", `vo_${id}.mp3`),
    path.join(PIPELINE_ROOT, "out", `${id}.mp4`),
    path.join(PUBLIC_DIR, "thumbs", `${id}.jpg`),
  ]) fs.rmSync(f, { force: true });
  fs.rmSync(path.join(IMAGES_DIR, id), { recursive: true, force: true }); // ← thêm dòng này
  buildRegistry();
  res.json({ ok: true });
}));

// Nhân bản project: kịch bản + ảnh cảnh sang id mới độc lập (KHÔNG copy VO/MP4 — tạo lại khi cần).
app.post("/api/scripts/:id/duplicate", wrap(async (req, res) => {
  const id = req.params.id;
  if (!getScript(id)) return res.status(404).json({ error: "Không tìm thấy project" });
  const dup = duplicateScript(id, { title: req.body?.title });
  // Copy FILE trên đĩa (script đã trỏ sẵn sang id mới):
  // 1) ảnh cảnh; 2) giọng đọc — script giữ captions nên THIẾU file vo là preview câm; 3) video cảnh.
  const srcDir = path.join(IMAGES_DIR, id);
  if (fs.existsSync(srcDir)) fs.cpSync(srcDir, path.join(IMAGES_DIR, dup.id), { recursive: true });
  const voSrc = path.join(PUBLIC_DIR, "audio", `vo_${id}.mp3`);
  if (fs.existsSync(voSrc)) fs.cpSync(voSrc, path.join(PUBLIC_DIR, "audio", `vo_${dup.id}.mp3`));
  const animSrc = path.join(PUBLIC_DIR, "anim", id);
  if (fs.existsSync(animSrc)) fs.cpSync(animSrc, path.join(PUBLIC_DIR, "anim", dup.id), { recursive: true });
  buildRegistry();
  res.json({ id: dup.id, script: dup });
}));

app.post("/api/scripts/:id/tts", wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy script" });
  if (!s.voiceover_vn || !s.voiceover_vn.trim())
    return res.status(400).json({ error: "Kịch bản trống — hãy nhập nội dung trước khi tạo giọng." });
  const voice = (req.body && req.body.voice) || s.voice || DEFAULT_VOICE;
  const force = !!(req.body && req.body.force);
  const voFile = path.join(PUBLIC_DIR, "audio", `vo_${s.id}.mp3`);
  const sig = ttsSig(voice, s.voiceover_vn);

  // Tái dùng audio cũ nếu kịch bản + voice không đổi. Vẫn tính lại captions từ
  // kịch bản hiện tại (để áp logic chia caption mới mà không phải gọi lại TTS).
  if (!force && fs.existsSync(voFile) && s.tts_sig === sig && s.captions?.length) {
    const durationSec = probeDurationSec(voFile);
    const captions = buildCaptions(voFile, s.voiceover_vn, durationSec, s.seconds_per_screen || 3);
    const cta_duration = outroSecFor(s);
    const duration_sec = durationSec + cta_duration;
    const updated = updateScript(s.id, { captions, duration_sec, cta_duration });
    const _imgPatch = autoPlaceImages(getScript(s.id));
    if (_imgPatch) updateScript(s.id, _imgPatch);
    buildRegistry();
    return res.json({ audioUrl: `/public/audio/vo_${s.id}.mp3`, durationSec, captions, script: getScript(s.id), reused: true });
  }

  const { relPath, durationSec } = await genVO({ id: s.id, text: s.voiceover_vn, voice });
  const captions = buildCaptions(voFile, s.voiceover_vn, durationSec, s.seconds_per_screen || 3);
  // kinetic có end-card outro 4s sau khi VO kết thúc → cộng đủ 4s
  // để mọi caption hiển thị xong trước end-card. Template brand giữ overlap cũ (0.5s).
  const cta_duration = outroSecFor(s);
  const duration_sec = durationSec + cta_duration;
  const updated = updateScript(s.id, { voice, captions, duration_sec, cta_duration, tts_sig: sig });
  const _imgPatch = autoPlaceImages(getScript(s.id));
  if (_imgPatch) updateScript(s.id, _imgPatch);
  buildRegistry();
  res.json({ audioUrl: `/public/${relPath}`, durationSec, captions, script: getScript(s.id), reused: false });
}));

app.post("/api/scripts/:id/retime", wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy script" });
  const audioDur = Math.max(0.1, (s.duration_sec || 1) - 0.5);
  const captions = retimeCaptions(req.body.texts || [], audioDur);
  const updated = updateScript(s.id, { captions });
  const _imgPatch = autoPlaceImages(getScript(s.id));
  if (_imgPatch) updateScript(s.id, _imgPatch);
  buildRegistry();
  res.json({ captions, script: getScript(s.id) });
}));

// Tạo lại timeline theo "số giây mỗi màn hình" (không gọi lại TTS, cần audio sẵn).
app.post("/api/scripts/:id/timeline", wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy script" });
  const voFile = path.join(PUBLIC_DIR, "audio", `vo_${s.id}.mp3`);
  if (!fs.existsSync(voFile)) return res.status(400).json({ error: "Chưa có giọng đọc — tạo giọng ở bước Voice trước." });
  const secondsPerScreen = Math.max(0.8, Math.min(15, Number(req.body && req.body.secondsPerScreen) || 3));
  const durationSec = probeDurationSec(voFile);
  // Ưu tiên căn CHÍNH XÁC theo audio bằng Whisper (khớp giọng); nếu Whisper lỗi/chưa
  // cài thì fallback chia theo tỉ lệ (ước lượng).
  let captions;
  let aligned = false;
  try {
    captions = alignCaptions(voFile, { originalText: s.voiceover_vn, secondsPerScreen }).captions;
    aligned = true;
  } catch (e) {
    captions = captionsByDuration(s.voiceover_vn, durationSec, secondsPerScreen);
  }
  const cta_duration = outroSecFor(s);
  const duration_sec = durationSec + cta_duration;
  const updated = updateScript(s.id, { captions, duration_sec, cta_duration, seconds_per_screen: secondsPerScreen });
  const _imgPatch = autoPlaceImages(getScript(s.id));
  if (_imgPatch) updateScript(s.id, _imgPatch);
  buildRegistry();
  res.json({ captions, secondsPerScreen, aligned, script: getScript(s.id) });
}));

// Tự gán ảnh vào caption nếu còn ảnh chưa được gán. Không ném lỗi (TTS không phụ thuộc).
function autoPlaceImages(script) {
  try {
    const images = Array.isArray(script.images) ? script.images : [];
    if (!images.length || !script.captions?.length) return null;
    const placed = new Set((script.image_specs || []).map((sp) => sp.imageId));
    if (images.every((im) => placed.has(im.id))) return null; // đã gán hết
    const image_specs = assignImages(script.captions, images);
    return { image_specs };
  } catch { return null; }
}

// Gán ảnh thủ công bằng Claude VISION (Claude mở & nhìn từng ảnh; yêu cầu đã có captions).
app.post("/api/scripts/:id/place-images", wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy script" });
  if (!s.captions?.length) return res.status(400).json({ error: "Chưa có timeline — tạo giọng/timeline trước." });
  const images = Array.isArray(s.images) ? s.images : [];
  if (!images.length) return res.status(400).json({ error: "Chưa có ảnh nào." });
  const image_specs = assignImagesVision(s.captions, images, PUBLIC_DIR);
  const updated = updateScript(s.id, { image_specs });
  buildRegistry();
  res.json({ script: updated });
}));

// Sinh ảnh minh hoạ bằng AI (Composio): Claude chọn cảnh + prompt → sinh ảnh (batch 3) → gán vào caption.
app.get("/api/scripts/:id/gen-images", (req, res) => {
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const ac = new AbortController();
  req.on("close", () => ac.abort());
  (async () => {
    try {
      const s = getScript(req.params.id);
      if (!s) return send("error", { error: "Không tìm thấy script" });
      if (!s.captions?.length) return send("error", { error: "Chưa có timeline — tạo giọng trước." });
      const env = loadEnv();
      const key = env.COMPOSIO_API_KEY || process.env.COMPOSIO_API_KEY;
      const url = env.COMPOSIO_MCP_URL || process.env.COMPOSIO_MCP_URL;
      if (!key || !url) return send("error", { error: "Chưa cấu hình COMPOSIO_API_KEY / COMPOSIO_MCP_URL trong .env" });
      const images = Array.isArray(s.images) ? s.images : [];
      const slots = MAX_IMAGES - images.length;
      if (slots <= 0) return send("error", { error: `Đã đủ ${MAX_IMAGES} ảnh — xoá bớt trước khi sinh thêm.` });

      send("progress", { line: "Claude đang chọn cảnh…" });
      const plan = planImagePrompts(s.captions);
      if (!plan.length) return send("error", { error: "Claude không chọn được cảnh nào để minh hoạ." });
      // Mỗi lần chỉ tạo 1 ảnh: chọn cảnh quan trọng ĐẦU TIÊN chưa được gán ảnh nào (bấm thêm để có nhiều).
      const usedCaptions = new Set((Array.isArray(s.image_specs) ? s.image_specs : []).map((sp) => sp.captionIndex));
      const item = plan.find((p) => !usedCaptions.has(p.captionIndex));
      if (!item) return send("error", { error: "Đã minh hoạ hết các cảnh quan trọng Claude chọn." });

      const dir = path.join(IMAGES_DIR, s.id);
      fs.mkdirSync(dir, { recursive: true });
      send("progress", { line: "Đang tạo ảnh…" });
      const fname = `${Date.now()}_${crypto.randomBytes(3).toString("hex")}.jpg`;
      const outPath = path.join(dir, fname);
      const r = await generateImage(item.prompt, outPath, { key, url, signal: ac.signal });
      if (ac.signal.aborted) return;
      if (!r.ok) return send("error", { error: `Tạo ảnh thất bại: ${r.error || "lỗi không rõ"}` });
      let dim = { w: 0, h: 0 };
      try { dim = imageSize(fs.readFileSync(outPath)) || dim; } catch { /* giữ 0 */ }
      const img = { id: crypto.randomBytes(6).toString("hex"), file: `images/${s.id}/${fname}`, w: dim.w, h: dim.h, name: `AI: ${item.prompt.slice(0, 40)}` };
      const prevSpecs = Array.isArray(s.image_specs) ? s.image_specs : [];
      const mergedSpecs = [...prevSpecs.filter((sp) => sp.captionIndex !== item.captionIndex), { imageId: img.id, captionIndex: item.captionIndex }];
      const updated = updateScript(s.id, { images: [...images, img], image_specs: mergedSpecs });
      buildRegistry();
      send("done", { script: updated, added: 1 });
    } catch (e) {
      if (!ac.signal.aborted) send("error", { error: e?.message ?? String(e) });
    } finally {
      res.end();
    }
  })();
});

// Sinh ảnh cho các scene của template stickman: MỘT ảnh storyboard nhiều khung (nhân vật đồng nhất)
// rồi cắt bằng ffmpeg. Ghi đường dẫn vào scenes[].image. SSE để báo tiến độ.
app.get("/api/scripts/:id/gen-scene-images", (req, res) => {
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const ac = new AbortController();
  req.on("close", () => ac.abort());
  (async () => {
    try {
      const s = getScript(req.params.id);
      if (!s) return send("error", { error: "Không tìm thấy script" });
      if (s.template !== "stickman") return send("error", { error: "Chỉ dùng cho template stickman" });
      if (!Array.isArray(s.scenes) || !s.scenes.length) return send("error", { error: "Chưa có scenes — bấm Dựng trước." });
      const env = loadEnv();
      const key = env.COMPOSIO_API_KEY || process.env.COMPOSIO_API_KEY;
      const url = env.COMPOSIO_MCP_URL || process.env.COMPOSIO_MCP_URL;
      if (!key || !url) return send("error", { error: "Chưa cấu hình COMPOSIO_API_KEY / COMPOSIO_MCP_URL trong .env" });
      const aspect = s.aspect || "9:16";
      const dir = path.join(IMAGES_DIR, s.id);
      const scenes = s.scenes.map((sc) => ({ ...sc }));
      // ?indices=0,2,5 → chỉ sinh các cảnh đó; bỏ trống → sinh tất cả.
      const indices = typeof req.query.indices === "string" && req.query.indices.trim()
        ? req.query.indices.split(",").map((x) => parseInt(x, 10)).filter((x) => Number.isInteger(x))
        : undefined;
      // ?feedback=... → góp ý một lần (vì sao ảnh sai) áp cho MỌI cảnh tạo lại đợt này.
      const feedback = typeof req.query.feedback === "string" ? req.query.feedback.trim() : "";
      const { scenes: filled, errors } = await genSceneImages({
        scenes, dir, relBase: `images/${s.id}`, aspect, key, url, indices, feedback,
        lang: s.lang || "vi",
        style: styles.styleWithChars(styles.resolveStyle(DATA_DIR, s.style_id), s.char_ids),
        signal: ac.signal, onProgress: (line) => send("progress", { line }),
      });
      if (ac.signal.aborted) return;
      if (errors.length) return send("error", { error: `Một số cảnh lỗi: ${errors.join("; ")}` });
      // Ảnh đổi → animation cũ của cảnh đó thành stale: xoá file + gỡ link.
      for (let i = 0; i < filled.length; i++) {
        if (filled[i]?.anim && filled[i].image !== s.scenes[i]?.image) {
          try { fs.unlinkSync(path.join(PUBLIC_DIR, filled[i].anim)); } catch { /* đã mất */ }
          filled[i] = { ...filled[i], anim: null };
        }
      }
      const updated = updateScript(s.id, { scenes: filled });
      buildRegistry();
      send("done", { script: updated });
    } catch (e) {
      if (!ac.signal.aborted) send("error", { error: e?.message ?? String(e) });
    } finally {
      res.end();
    }
  })();
});

// Tạo lại ảnh cho MỘT cảnh stickman (regenerate), kèm prompt sửa tùy chọn.
app.post("/api/scripts/:id/scene-image", wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy script" });
  if (s.template !== "stickman") return res.status(400).json({ error: "Chỉ dùng cho template stickman" });
  const index = Number(req.body?.index);
  const scenes = Array.isArray(s.scenes) ? s.scenes.map((sc) => ({ ...sc })) : [];
  if (!Number.isInteger(index) || index < 0 || index >= scenes.length) return res.status(400).json({ error: "Chỉ số cảnh không hợp lệ" });
  const newPrompt = typeof req.body?.prompt === "string" ? req.body.prompt.trim() : "";
  if (newPrompt) scenes[index].prompt = newPrompt; // lưu prompt sửa để lần sau vẫn đúng
  // Góp ý một lần khi tạo lại (vì sao ảnh cũ sai) — chỉ dùng cho lần sinh này, không lưu.
  const feedback = typeof req.body?.feedback === "string" ? req.body.feedback.trim() : "";
  if (!scenes[index].prompt) return res.status(400).json({ error: "Cảnh chưa có mô tả (prompt)" });
  const env = loadEnv();
  const key = env.COMPOSIO_API_KEY || process.env.COMPOSIO_API_KEY;
  const url = env.COMPOSIO_MCP_URL || process.env.COMPOSIO_MCP_URL;
  if (!key || !url) return res.status(400).json({ error: "Chưa cấu hình COMPOSIO_API_KEY / COMPOSIO_MCP_URL trong .env" });
  const dir = path.join(IMAGES_DIR, s.id);
  const r = await genOneSceneImage({ scene: scenes[index], dir, relBase: `images/${s.id}`, index, aspect: s.aspect || "9:16", key, url, lang: s.lang || "vi", style: styles.styleWithChars(styles.resolveStyle(DATA_DIR, s.style_id), s.char_ids), feedback });
  if (!r.ok) return res.status(502).json({ error: `Tạo lại ảnh thất bại: ${r.error || "không rõ"}` });
  // Ghi AN TOÀN khi nhiều "Tạo lại" chạy song song: đọc lại bản mới nhất rồi CHỈ vá
  // ảnh (+prompt) của đúng cảnh này. Đoạn getScript→updateScript đồng bộ nên không có
  // await xen giữa ⇒ các lần ghi song song không đè ảnh của nhau.
  const fresh = getScript(s.id);
  const freshScenes = Array.isArray(fresh?.scenes) ? fresh.scenes.map((sc) => ({ ...sc })) : scenes;
  if (freshScenes[index]) {
    freshScenes[index].image = scenes[index].image;
    if (newPrompt) freshScenes[index].prompt = newPrompt;
    // Ảnh mới → animation cũ stale: xoá file + gỡ link.
    if (freshScenes[index].anim) {
      try { fs.unlinkSync(path.join(PUBLIC_DIR, freshScenes[index].anim)); } catch { /* đã mất */ }
      freshScenes[index].anim = null;
    }
  }
  const updated = updateScript(s.id, { scenes: freshScenes });
  buildRegistry();
  res.json({ script: updated });
}));

// Tách 1 cảnh stickman theo khoảng caption: cảnh cũ giữ caption [from..endCaption] (kèm ảnh),
// phần dư [endCaption+1..to] tách thành CẢNH MỚI chưa có ảnh (prompt ghép từ text caption).
app.post("/api/scripts/:id/scene-split", wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy script" });
  if (s.template !== "stickman") return res.status(400).json({ error: "Chỉ dùng cho template stickman" });
  const index = Number(req.body?.index);
  const endCaption = Number(req.body?.endCaption); // số caption (1-based) mà cảnh cũ kết thúc
  const scenes = Array.isArray(s.scenes) ? s.scenes.map((sc) => ({ ...sc })) : [];
  const caps = Array.isArray(s.captions) ? s.captions : [];
  if (!Number.isInteger(index) || index < 0 || index >= scenes.length) return res.status(400).json({ error: "Chỉ số cảnh không hợp lệ" });
  const ranges = sceneCaptionRanges(scenes, caps);
  const r = ranges[index];
  if (!r || r.to <= r.from) return res.status(400).json({ error: "Cảnh này chỉ phủ 1 caption, không tách được." });
  const k = endCaption - 1; // 0-based, cảnh cũ kết ở caption k
  if (!Number.isInteger(k) || k < r.from || k >= r.to) return res.status(400).json({ error: "Điểm tách không hợp lệ." });
  if (!Array.isArray(caps[k]?.t) || !Array.isArray(caps[k + 1]?.t) || !Array.isArray(caps[r.to]?.t)) {
    return res.status(400).json({ error: "Caption chưa có mốc thời gian — tạo timeline trước." });
  }
  scenes[index].t = [caps[r.from].t[0], caps[k].t[1]]; // cảnh cũ co lại, giữ ảnh + prompt
  const newPrompt = caps.slice(k + 1, r.to + 1).map((c) => String(c.text || "").trim()).filter(Boolean).join(" ").slice(0, 300);
  const newScene = { prompt: newPrompt, t: [caps[k + 1].t[0], caps[r.to].t[1]] }; // cảnh mới, chưa có ảnh
  scenes.splice(index + 1, 0, newScene);
  const updated = updateScript(s.id, { scenes });
  buildRegistry();
  res.json({ script: updated });
}));

// Claude (CLI subscription) làm "đạo diễn": sinh scene-spec minh hoạ cho từng caption.
app.post("/api/scripts/:id/illustrate", wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy script" });
  if (!s.captions?.length) return res.status(400).json({ error: "Chưa có timeline — tạo giọng/timeline trước." });
  if (s.template === "stickman") {
    // 1) Claude gộp caption thành các cảnh (prompt + kicker + fx).
    const scenes = directSceneImages(s.captions, s.title);
    if (!scenes.length) return res.status(400).json({ error: "Claude không dựng được cảnh nào." });
    // 2) Sinh MỘT ảnh storyboard (nhân vật đồng nhất) rồi cắt thành ảnh từng cảnh.
    const env = loadEnv();
    const key = env.COMPOSIO_API_KEY || process.env.COMPOSIO_API_KEY;
    const url = env.COMPOSIO_MCP_URL || process.env.COMPOSIO_MCP_URL;
    if (!key || !url) return res.status(400).json({ error: "Chưa cấu hình COMPOSIO_API_KEY / COMPOSIO_MCP_URL trong .env để sinh ảnh stickman." });
    const dir = path.join(IMAGES_DIR, s.id);
    fs.rmSync(dir, { recursive: true, force: true }); // dựng lại từ đầu
    const { errors } = await genSceneImages({ scenes, dir, relBase: `images/${s.id}`, aspect: s.aspect || "9:16", key, url, lang: s.lang || "vi", style: styles.styleWithChars(styles.resolveStyle(DATA_DIR, s.style_id), s.char_ids) });
    const withImg = scenes.filter((sc) => sc.image).length;
    if (withImg === 0) return res.status(502).json({ error: `Sinh ảnh stickman thất bại: ${errors.join("; ") || "không rõ"}` });
    const updated = updateScript(s.id, { scenes });
    buildRegistry();
    return res.json({ scenes, script: updated, imageErrors: errors });
  }
  // spatial_flow: "dựng" = sinh các TRẠM (hành tinh nội dung) từ kịch bản, thay vì
  // scene_specs (chỉ template kinetic dùng).
  if (s.template === "spatial_flow") {
    // Gộp caption thành trạm (mỗi trạm kèm khoảng caption) → camera khớp giọng đọc.
    const stations = directStations(s.captions, s.title);
    const updated = updateScript(s.id, { stations });
    buildRegistry();
    return res.json({ stations, script: updated });
  }
  const specs = directScenes(s.captions.map((c) => c.text));
  const updated = updateScript(s.id, { scene_specs: specs });
  buildRegistry();
  res.json({ scene_specs: specs, script: updated });
}));

// Thư viện sticker: liệt kê + chỉnh sửa metadata (correct nhãn/cảm xúc/keyword) trong Settings.
app.get("/api/stickers", (_req, res) => res.json(loadStickers()));
app.put("/api/stickers/:key", wrap(async (req, res) => {
  try { res.json(updateSticker(req.params.key, req.body || {})); }
  catch (e) { res.status(400).json({ error: e.message }); }
}));

// Thay ảnh sticker: ghi đè PNG TẠI CHỖ (giữ nguyên đường dẫn) → mọi script/template tham
// chiếu file cũ tự dùng ảnh mới, không cần đổi sticker_specs. Chỉ nhận PNG (giữ nền trong suốt).
const STICKER_TMP = path.join(PUBLIC_DIR, "assets", "stickers", "_tmp");
fs.mkdirSync(STICKER_TMP, { recursive: true });
const stickerUpload = multer({
  dest: STICKER_TMP,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_r, file, cb) => cb(null, /\.png$/i.test(file.originalname)),
});
app.post("/api/stickers/:key/image", stickerUpload.single("file"), wrap(async (req, res) => {
  const rel = fileForKey(req.params.key);
  if (!rel) { if (req.file) fs.unlinkSync(req.file.path); return res.status(404).json({ error: `Không có sticker: ${req.params.key}` }); }
  if (!req.file) return res.status(400).json({ error: "Chỉ nhận file PNG (≤5 MB)." });
  fs.renameSync(req.file.path, path.join(PUBLIC_DIR, rel));
  res.json({ ok: true, file: rel, rev: Date.now() });
}));

// Claude gán sticker cảm xúc cho từng cảnh hợp; lưu sticker_specs (đường dẫn file|null) + bật stickers_on.
app.post("/api/scripts/:id/stickers", wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy script" });
  if (!s.captions?.length) return res.status(400).json({ error: "Chưa có timeline — tạo giọng/timeline trước." });
  const keys = assignStickers(s.captions.map((c) => c.text));
  const sticker_specs = keys.map((k) => (k ? fileForKey(k) : null));
  const updated = updateScript(s.id, { sticker_specs, stickers_on: true });
  buildRegistry();
  res.json({ sticker_specs, script: updated });
}));

// Claude gợi ý hook mở đầu (stateless: chạy trên text đang gõ ở bước Kịch bản).
app.post("/api/hooks", wrap(async (req, res) => {
  const text = String(req.body?.text || "").trim();
  if (!text) return res.status(400).json({ error: "Chưa có nội dung để gợi ý hook." });
  res.json({ hooks: suggestHooks(text, req.body?.title || "") });
}));

// Claude gợi ý tiêu đề project từ nội dung voiceover (stateless: chạy trên text đang gõ).
app.post("/api/suggest-title", wrap(async (req, res) => {
  const text = String(req.body?.text || "").trim();
  if (!text) return res.status(400).json({ error: "Chưa có nội dung để gợi ý tiêu đề." });
  res.json({ titles: suggestTitle(text, req.body?.template || "", req.body?.lang || "vi") });
}));

// Claude viết lại văn bản viết → văn phong nói (stateless: chạy trên text đang gõ, chưa cần lưu).
app.post("/api/spokenize", wrap(async (req, res) => {
  const text = String(req.body?.text || "").trim();
  if (!text) return res.status(400).json({ error: "Chưa có nội dung để chuyển." });
  res.json({ text: spokenize(text) });
}));

// Sửa lại kịch bản theo nhận xét người dùng (Claude). Stateless trên text + instruction.
app.post("/api/revise-script", wrap(async (req, res) => {
  const text = String(req.body?.text || "").trim();
  const instruction = String(req.body?.instruction || "").trim();
  if (!text) return res.status(400).json({ error: "Chưa có kịch bản để sửa." });
  if (!instruction) return res.status(400).json({ error: "Chưa nhập nhận xét." });
  res.json({ text: reviseScript(text, instruction) });
}));

// Tối ưu kịch bản theo thuật toán nền tảng (TikTok / YouTube Shorts) + ngôn ngữ.
// Tự nhét "bài học" đã rút từ dữ liệu hiệu quả kênh (nếu có) → càng dùng càng khôn.
app.post("/api/optimize-script", wrap(async (req, res) => {
  const text = String(req.body?.text || "").trim();
  if (!text) return res.status(400).json({ error: "Chưa có nội dung để tối ưu." });
  const platform = req.body?.platform === "youtube" ? "youtube" : "tiktok";
  const lang = req.body?.lang === "en" ? "en" : "vi";
  const format = req.body?.format === "long" ? "long" : "short";
  const angle = String(req.body?.angle || "");
  const learnings = learningsForPrompt(DATA_DIR, platform);
  res.json({ text: optimizeForPlatform(text, platform, lang, format, angle, learnings), usedLearnings: !!learnings });
}));

// ── Hiệu quả & Tự học (data-driven loop) ─────────────────────────────────────
// Join số liệu hiệu quả với thông tin script để hiển thị + phân tích.
function perfRows() {
  const perf = listPerf(DATA_DIR);
  const styleList = styles.listStyles(DATA_DIR);
  return listScripts().map((s) => {
    const p = perf.find((x) => x.script_id === s.id) || {};
    const firstCap = Array.isArray(s.captions) && s.captions[0] ? s.captions[0].text : "";
    return {
      script_id: s.id, title: s.title, platform: s.platform || "tiktok",
      format: s.aspect === "16:9" ? "long" : "short", lang: s.lang || "vi",
      style_id: s.style_id, style_name: styleList.find((x) => x.id === s.style_id)?.name,
      duration_sec: s.duration_sec, hook: firstCap,
      hasVideo: fs.existsSync(path.join(PIPELINE_ROOT, "out", `${s.id}.mp4`)),
      ...p,
    };
  });
}
app.get("/api/performance", (_req, res) => res.json(perfRows()));
app.put("/api/performance/:id", wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy video" });
  res.json(upsertPerf(DATA_DIR, { ...req.body, script_id: req.params.id }));
}));
// ── YouTube Analytics OAuth (số liệu chủ kênh: % xem TB + retention/completion) ─
const YT_REDIRECT = `http://localhost:${PORT}/api/youtube/callback`;
const ytClientCfg = () => {
  const e = loadEnv();
  return {
    clientId: e.YT_OAUTH_CLIENT_ID || process.env.YT_OAUTH_CLIENT_ID,
    clientSecret: e.YT_OAUTH_CLIENT_SECRET || process.env.YT_OAUTH_CLIENT_SECRET,
  };
};
app.get("/api/youtube/status", (_req, res) => {
  const { clientId, clientSecret } = ytClientCfg();
  const t = ytTokens(DATA_DIR);
  res.json({ configured: !!(clientId && clientSecret), connected: !!t?.refresh_token || !!t?.access_token, channel: t?.channel || null });
});
app.get("/api/youtube/auth", (req, res) => {
  const { clientId, clientSecret } = ytClientCfg();
  if (!clientId || !clientSecret) return res.status(400).send("Chưa cấu hình YT_OAUTH_CLIENT_ID / SECRET trong Cài đặt.");
  res.redirect(ytAuthUrl({ clientId, redirectUri: YT_REDIRECT }));
});
app.get("/api/youtube/callback", wrap(async (req, res) => {
  const code = String(req.query?.code || "");
  if (!code) return res.status(400).send("Thiếu code từ Google.");
  const { clientId, clientSecret } = ytClientCfg();
  const t = await ytExchangeCode(DATA_DIR, { code, clientId, clientSecret, redirectUri: YT_REDIRECT });
  res.send(`<html><body style="font-family:sans-serif;background:#121212;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh"><div style="text-align:center"><h2>✓ Đã kết nối YouTube${t.channel ? ` — ${t.channel}` : ""}</h2><p>Đóng tab này và quay lại Xưởng Phim AI.</p></div></body></html>`);
}));
app.post("/api/youtube/disconnect", (_req, res) => { ytClearTokens(DATA_DIR); res.json({ ok: true }); });

// Dán link video đã đăng → tự kéo số liệu công khai (views/likes/shares/comments/saves).
// Nếu đã kết nối YouTube Analytics và là video YouTube của kênh → kéo thêm số liệu
// chủ kênh: % xem TB (averageViewPercentage) + completion (điểm cuối retention curve).
app.post("/api/performance/:id/sync", wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy video" });
  const url = String(req.body?.url || listPerf(DATA_DIR).find((x) => x.script_id === req.params.id)?.published_url || "").trim();
  if (!url) return res.status(400).json({ error: "Chưa có link video đã đăng — dán link TikTok/YouTube vào trước." });
  const r = await fetchPublicStats(url);
  if (!r.ok) return res.status(502).json({ error: r.error });
  let stats = { ...r.stats };
  let analytics = false;
  // Merge số liệu OAuth (ghi đè public vì chính xác hơn) — best-effort, không chặn sync.
  if (r.source === "youtube" && ytTokens(DATA_DIR)) {
    try {
      const vid = youtubeId(url);
      const token = await ytAccessToken(DATA_DIR, ytClientCfg());
      const owner = await fetchVideoAnalytics(token, vid);
      if (Object.keys(owner).length) { stats = { ...stats, ...owner }; analytics = true; }
    } catch (e) { console.log("[yt-analytics] bỏ qua:", e.message); }
  }
  const saved = upsertPerf(DATA_DIR, { script_id: req.params.id, published_url: url, ...stats });
  res.json({ ok: true, source: r.source, analytics, perf: saved });
}));
app.get("/api/insights", (_req, res) => res.json({ learnings: loadLearnings(DATA_DIR), summary: analyzePerf(perfRows()) }));
app.post("/api/insights/analyze", wrap(async (_req, res) => {
  try {
    const learnings = synthesizeLearnings(DATA_DIR, perfRows());
    res.json({ ok: true, learnings });
  } catch (e) { res.status(400).json({ ok: false, error: e.message }); }
}));

// Trợ lý biên kịch nhiều lượt: gửi kịch bản hiện tại + toàn bộ hội thoại.
app.post("/api/script-chat", wrap(async (req, res) => {
  const script = String(req.body?.script || "");
  const messages = Array.isArray(req.body?.messages) ? req.body.messages : [];
  if (!script.trim() && !messages.length) return res.status(400).json({ error: "Chưa có nội dung để chỉnh." });
  res.json({ text: chatReviseScript(script, messages, { lang: req.body?.lang || "vi", platform: req.body?.platform || "tiktok", format: req.body?.format || "short" }) });
}));

// ── Fetch nội dung từ URL (server-side → tránh CORS) → trích text đọc được để fill kịch bản ──
function decodeEntities(s) {
  return s
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#0*39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => { try { return String.fromCodePoint(+d); } catch { return ""; } })
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch { return ""; } });
}
function extractReadable(html) {
  const ogt = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']*)["']/i);
  const tt = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = decodeEntities((ogt?.[1] || tt?.[1] || "").trim()).replace(/\s+/g, " ").trim();
  let h = html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|noscript|svg|iframe|template|head)\b[\s\S]*?<\/\1>/gi, "")
    .replace(/<(nav|header|footer|aside|form)\b[\s\S]*?<\/\1>/gi, " ");
  const art = h.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i) || h.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  let body = art ? art[1] : (h.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? h);
  body = body
    .replace(/<li\b[^>]*>/gi, "• ")
    .replace(/<\/(p|div|section|article|li|h[1-6]|tr|blockquote|ul|ol)>/gi, "\n")
    .replace(/<br\s*\/?>(?=)/gi, "\n");
  let text = decodeEntities(body.replace(/<[^>]+>/g, " "));
  text = text.replace(/[ \t ]+/g, " ").replace(/\n[ \t]+/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length > 12000) text = text.slice(0, 12000).trim() + "…";
  return { title, text };
}
// Với URL proxy ảnh của Next.js (/_next/image?url=ENCODED&w=…) → lấy URL gốc bên trong.
function unwrapNextImage(absUrl) {
  try {
    const u = new URL(absUrl);
    if (/\/_next\/image/i.test(u.pathname)) {
      const real = u.searchParams.get("url");
      if (real) return new URL(real, u.origin).href;
    }
  } catch { /* noop */ }
  return absUrl;
}
// Khoá dedup: bỏ query (?w=,?h=,version) để cùng 1 ảnh ở nhiều kích thước chỉ tính 1 lần.
function imgDedupKey(absUrl) {
  try { const u = new URL(unwrapNextImage(absUrl)); return u.origin + u.pathname; } catch { return absUrl; }
}
// Ảnh "rác" loại bỏ theo URL/tên file (icon, logo, pixel tracking…).
const IMG_JUNK_RE = /(sprite|icon|logo|avatar|favicon|pixel|tracking|1x1|placeholder|spacer|emoji|badge|loading)/i;
// Quét mọi src ảnh thô (og:image + <img>/<source>, srcset/data-src) theo thứ tự xuất hiện trong HTML.
function collectRawSrcs(html) {
  const raw = [];
  const og = html.match(/<meta[^>]+property=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']+)["']/i);
  if (og) raw.push(og[1]);
  const tagRe = /<(?:img|source)\b[^>]*>/gi;
  let m;
  while ((m = tagRe.exec(html))) {
    const tag = m[0];
    const ss = tag.match(/srcset=["']([^"']+)["']/i);
    if (ss) { const c = ss[1].split(",").map((s) => s.trim().split(/\s+/)[0]).filter(Boolean); if (c.length) raw.push(c[c.length - 1]); }
    const src = tag.match(/\bsrc=["']([^"']+)["']/i) || tag.match(/\bdata-src=["']([^"']+)["']/i);
    if (src) raw.push(src[1]);
  }
  return raw;
}
// Trích URL ảnh đáng dùng từ HTML: resolve tuyệt đối, gỡ proxy Next.js, lọc icon/logo/svg, dedup theo ảnh gốc.
function extractImageUrls(html, baseUrl, max = 20) {
  const seen = new Set();
  const out = [];
  for (let u of collectRawSrcs(html)) {
    try { u = new URL(u, baseUrl).href; } catch { continue; }
    u = unwrapNextImage(u);
    if (!/^https?:/i.test(u)) continue;
    if (/\.svg(\?|$)/i.test(u)) continue;
    if (IMG_JUNK_RE.test(u)) continue;
    const key = imgDedupKey(u);
    if (seen.has(key)) continue;
    seen.add(key); out.push(u);
    if (out.length >= max) break;
  }
  return out;
}
// Ext ảnh từ content-type / tên file / data-uri subtype.
function imgExtFrom(s) { const x = String(s || ""); return /png/i.test(x) ? ".png" : /webp/i.test(x) ? ".webp" : /jpe?g|jpg/i.test(x) ? ".jpg" : null; }
// Ghi buffer ảnh xuống dir nếu hợp lệ (12KB–12MB, cạnh nhỏ ≥ 200px). Trả {fname,w,h} hoặc null.
function saveImageBuffer(buf, ext, dir) {
  if (!ext || buf.length < 12000 || buf.length > 12 * 1024 * 1024) return null;
  let dim; try { dim = imageSize(buf); } catch { return null; }
  if (!dim || Math.min(dim.w || 0, dim.h || 0) < 200) return null;
  const fname = `${Date.now()}_${crypto.randomBytes(3).toString("hex")}${ext}`;
  fs.writeFileSync(path.join(dir, fname), buf);
  return { fname, w: dim.w, h: dim.h };
}
// Tải 1 ảnh về dir nếu hợp lệ (image/*, 12KB–12MB, cạnh nhỏ ≥ 200px). Trả {fname,w,h} hoặc null.
async function downloadImageTo(url, dir) {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(url, { redirect: "follow", signal: ctrl.signal, headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36" } });
    if (!r.ok) return null;
    return saveImageBuffer(Buffer.from(await r.arrayBuffer()), imgExtFrom(r.headers.get("content-type") || ""), dir);
  } catch { return null; } finally { clearTimeout(to); }
}

// Fetch nội dung từ URL → trích text + tải ảnh trong bài, thêm vào script.images (hiện ở bước Animation).
app.post("/api/scripts/:id/fetch-url", wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy script" });
  let url = String(req.body?.url || "").trim();
  if (!url) return res.status(400).json({ error: "Chưa nhập URL." });
  if (!/^https?:\/\//i.test(url)) url = "https://" + url;
  let u;
  try { u = new URL(url); } catch { return res.status(400).json({ error: "URL không hợp lệ." }); }
  if (!/^https?:$/.test(u.protocol)) return res.status(400).json({ error: "Chỉ hỗ trợ http/https." });

  // YouTube / TikTok → lấy LỜI NÓI trong video: phụ đề trước, không có thì
  // phiên âm audio bằng yt-dlp + Whisper (có thể mất vài phút với video dài).
  const source = detectSource(u.href);
  if (source !== "web") {
    const tr = await fetchTranscript(u.href, { speech: (link) => speechTextFromVideo(link, { lang: s.lang || "vi" }) });
    if (tr.ok && tr.text) return res.json({ title: tr.title, text: tr.text, source, note: tr.note, addedImages: 0, script: s });
    return res.status(422).json({ error: tr.error || "Không lấy được phụ đề từ link này." });
  }
  let html;
  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 20000);
    const r = await fetch(u.href, {
      redirect: "follow", signal: ctrl.signal,
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36", "Accept": "text/html,application/xhtml+xml" },
    });
    clearTimeout(to);
    if (!r.ok) return res.status(400).json({ error: `Tải URL thất bại (HTTP ${r.status}).` });
    const ct = r.headers.get("content-type") || "";
    if (ct && !/text\/html|application\/xhtml|text\/plain/i.test(ct)) return res.status(400).json({ error: `URL không phải trang HTML (${ct}).` });
    html = await r.text();
  } catch (e) {
    return res.status(400).json({ error: "Không tải được URL: " + (e.name === "AbortError" ? "quá thời gian (20s)" : e.message) });
  }
  const { title, text } = extractReadable(html);
  if (!text) return res.status(422).json({ error: "Không trích được nội dung văn bản từ trang." });

  // Tải ảnh trong bài vào các "slot" còn trống (tối đa MAX_IMAGES). Không gán caption (chưa chắc có timeline).
  const images = Array.isArray(s.images) ? s.images : [];
  const slots = MAX_IMAGES - images.length;
  const added = [];
  if (slots > 0) {
    const dir = path.join(IMAGES_DIR, s.id);
    fs.mkdirSync(dir, { recursive: true });
    for (const cu of extractImageUrls(html, u.href)) {
      if (added.length >= slots) break;
      const d = await downloadImageTo(cu, dir);
      if (d) added.push({ id: crypto.randomBytes(6).toString("hex"), file: `images/${s.id}/${d.fname}`, w: d.w, h: d.h, name: `URL: ${(title || u.hostname).slice(0, 30)}` });
    }
  }
  let script = s;
  if (added.length) { script = updateScript(s.id, { images: [...images, ...added] }); buildRegistry(); }
  res.json({ title, text, addedImages: added.length, script });
}));

// Import trang HTML đã lưu (Save Page As): upload file .html + (tuỳ chọn) ảnh trong thư mục _files.
// Trích text + gán ảnh: data: base64 → giải mã · http(s) → tải · đường dẫn tương đối → khớp tên file đã upload.
fs.mkdirSync(path.join(IMAGES_DIR, "_tmp"), { recursive: true });
const htmlUpload = multer({ dest: path.join(IMAGES_DIR, "_tmp"), limits: { fileSize: 25 * 1024 * 1024 } });
app.post("/api/scripts/:id/import-html", htmlUpload.array("files", 400), wrap(async (req, res) => {
  const files = Array.isArray(req.files) ? req.files : [];
  const cleanup = () => files.forEach((f) => { try { fs.rmSync(f.path, { force: true }); } catch { /* noop */ } });
  const s = getScript(req.params.id);
  if (!s) { cleanup(); return res.status(404).json({ error: "Không tìm thấy script" }); }
  const htmlFiles = files.filter((f) => /\.html?$/i.test(f.originalname) || /text\/html/i.test(f.mimetype || ""));
  if (!htmlFiles.length) { cleanup(); return res.status(400).json({ error: "Không thấy file .html trong lựa chọn." }); }
  const htmlFile = htmlFiles.sort((a, b) => b.size - a.size)[0]; // nhiều .html → lấy file lớn nhất (trang chính)
  let html;
  try { html = fs.readFileSync(htmlFile.path, "utf8"); } catch { cleanup(); return res.status(400).json({ error: "Không đọc được file HTML." }); }
  const { title, text } = extractReadable(html);
  if (!text) { cleanup(); return res.status(422).json({ error: "Không trích được nội dung văn bản từ HTML." }); }

  // Map basename(thường hoá) → file ảnh đã upload (để khớp src tương đối kiểu ./X_files/anh.png).
  const assets = new Map();
  for (const f of files) {
    if (f === htmlFile) continue;
    const base = path.basename(f.originalname).toLowerCase();
    if (!assets.has(base)) assets.set(base, f);
  }

  const images = Array.isArray(s.images) ? s.images : [];
  const slots = MAX_IMAGES - images.length;
  const added = [];
  if (slots > 0) {
    const dir = path.join(IMAGES_DIR, s.id);
    fs.mkdirSync(dir, { recursive: true });
    const seen = new Set();
    for (const rawSrc of collectRawSrcs(html)) {
      if (added.length >= slots) break;
      const src = String(rawSrc || "").trim();
      let saved = null;
      if (/^data:image\//i.test(src)) {
        const mm = src.match(/^data:image\/(png|jpe?g|webp);base64,([\s\S]+)$/i);
        if (!mm) continue;
        const key = "data:" + djb2(mm[2].slice(0, 256));
        if (seen.has(key)) continue; seen.add(key);
        let buf; try { buf = Buffer.from(mm[2], "base64"); } catch { continue; }
        saved = saveImageBuffer(buf, imgExtFrom(mm[1]), dir);
      } else if (/^https?:\/\//i.test(src)) {
        const u = unwrapNextImage(src);
        if (/\.svg(\?|$)/i.test(u) || IMG_JUNK_RE.test(u)) continue;
        const key = imgDedupKey(u);
        if (seen.has(key)) continue; seen.add(key);
        saved = await downloadImageTo(u, dir);
      } else {
        const base = path.basename(src.split(/[?#]/)[0]).toLowerCase();
        if (!base || /\.svg$/i.test(base) || IMG_JUNK_RE.test(base)) continue;
        if (seen.has("rel:" + base)) continue; seen.add("rel:" + base);
        const f = assets.get(base);
        if (!f) continue;
        let buf; try { buf = fs.readFileSync(f.path); } catch { continue; }
        saved = saveImageBuffer(buf, imgExtFrom(base) || imgExtFrom(f.mimetype || ""), dir);
      }
      if (saved) added.push({ id: crypto.randomBytes(6).toString("hex"), file: `images/${s.id}/${saved.fname}`, w: saved.w, h: saved.h, name: `HTML: ${(title || htmlFile.originalname).slice(0, 30)}` });
    }
  }
  cleanup();
  let script = s;
  if (added.length) { script = updateScript(s.id, { images: [...images, ...added] }); buildRegistry(); }
  res.json({ title, text, addedImages: added.length, script });
}));

// Claude chọn điểm nhấn SFX (các caption-index) cho mode "auto".
app.post("/api/scripts/:id/sfx-beats", wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy script" });
  if (!s.captions?.length) return res.status(400).json({ error: "Chưa có timeline — tạo giọng/timeline trước." });
  const beats = directSfxBeats(s.captions.map((c) => c.text));
  const updated = updateScript(s.id, { sfx_beats: beats, sfx_mode: "auto" });
  buildRegistry();
  res.json({ sfx_beats: beats, script: updated });
}));

// Claude sinh caption TikTok (title/description/hashtag/keyword).
app.post("/api/scripts/:id/social", wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy script" });
  if (!s.voiceover_vn?.trim()) return res.status(400).json({ error: "Chưa có kịch bản." });
  // Gợi ý theo NGÔN NGỮ VIDEO + nền tảng đang chọn trên UI (mặc định: nền tảng của project).
  const platform = req.body?.platform === "youtube" || req.body?.platform === "tiktok" ? req.body.platform : (s.platform || "tiktok");
  const ytLong = platform === "youtube" && (s.format === "long" || s.aspect === "16:9");
  // YouTube video dài: chapters từ kicker + mốc cảnh. Kicker có thể khác ngôn ngữ video
  // → đưa vào prompt để Claude dịch/viết lại, rồi ghép với timestamp gốc (giữ chính xác).
  const chapters = ytLong ? chaptersFromScenes(s.scenes) : "";
  const chapterTitles = chapters ? chapters.split("\n").map((l) => l.replace(/^\S+\s/, "")) : null;
  const social = socialCaption(s.voiceover_vn, s.title || "", { lang: s.lang || "vi", platform, format: s.format || "short", chapterTitles });
  if (chapters) {
    const localized = retitleChapters(chapters, social.chapters);
    social.description = `${social.description}\n\n${s.lang === "en" ? "Chapters:" : "Các phần:"}\n${localized}`.slice(0, 4900);
  }
  delete social.chapters; // đã nhập vào description — không lưu trường thừa
  const updated = updateScript(s.id, { social });
  buildRegistry();
  res.json({ social, script: updated });
}));

app.get("/api/projects", (_req, res) => {
  const mtimeOf = (p) => { try { return fs.statSync(p).mtimeMs; } catch { return 0; } };
  const items = listScripts().map((s) => {
    const videoPath = path.join(PIPELINE_ROOT, "out", `${s.id}.mp4`);
    const audioPath = path.join(PUBLIC_DIR, "audio", `vo_${s.id}.mp3`);
    const hasAudio = fs.existsSync(audioPath);
    const hasVideo = fs.existsSync(videoPath);
    // mtime = mốc hoạt động gần nhất (video > audio > file script) để sort "mới nhất".
    const mtime = Math.max(mtimeOf(path.join(SCRIPTS_DIR, `${s.id}.json`)), hasAudio ? mtimeOf(audioPath) : 0, hasVideo ? mtimeOf(videoPath) : 0);
    return {
      id: s.id, title: s.title, template: s.template, aspect: s.aspect || "9:16",
      duration_sec: s.duration_sec, captionsCount: s.captions?.length || 0,
      hasAudio, hasVideo, videoUrl: hasVideo ? `/out/${s.id}.mp4` : null, mtime,
    };
  });
  res.json(items);
});

app.get("/api/voices-generated", (_req, res) => {
  const items = [];
  for (const s of listScripts()) {
    const af = path.join(PUBLIC_DIR, "audio", `vo_${s.id}.mp3`);
    if (!fs.existsSync(af)) continue;
    let durationSec = 0;
    try { durationSec = probeDurationSec(af); } catch { /* skip unreadable */ }
    items.push({
      id: s.id, title: s.title, voice: s.voice,
      durationSec: Math.round(durationSec * 10) / 10,
      captionsCount: s.captions?.length || 0,
      textPreview: (s.voiceover_vn || "").slice(0, 80),
      audioUrl: `/public/audio/vo_${s.id}.mp3`,
    });
  }
  res.json(items);
});

// Gắn một giọng đã tạo (mp3 + timeline) từ project nguồn vào project hiện tại.
app.post("/api/scripts/:id/use-audio", wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy script" });
  const sourceId = req.body && req.body.sourceId;
  const src = getScript(sourceId);
  const srcAudio = path.join(PUBLIC_DIR, "audio", `vo_${sourceId}.mp3`);
  if (!src || !fs.existsSync(srcAudio)) return res.status(400).json({ error: "Giọng nguồn không tồn tại" });
  const destAudio = path.join(PUBLIC_DIR, "audio", `vo_${s.id}.mp3`);
  fs.copyFileSync(srcAudio, destAudio);
  const durationSec = probeDurationSec(destAudio);
  // Copy CẢ timeline (captions + duration) để animation khớp chính xác với giọng.
  const cta_duration = outroSecFor(s);
  const updated = updateScript(s.id, {
    voice: src.voice,
    captions: src.captions || [],
    duration_sec: durationSec + cta_duration,
    cta_duration,
    tts_sig: ttsSig(src.voice, s.voiceover_vn),
  });
  const _imgPatch = autoPlaceImages(getScript(s.id));
  if (_imgPatch) updateScript(s.id, _imgPatch);
  buildRegistry();
  res.json({ audioUrl: `/public/audio/vo_${s.id}.mp3`, durationSec, captions: updated.captions, script: getScript(s.id), reused: true });
}));

app.get("/api/scripts/:id/thumbnail", (req, res) => {
  try {
    const t = ensureThumb(req.params.id);
    if (!t) return res.status(404).end();
    res.sendFile(t);
  } catch (e) { res.status(500).end(); }
});

const upload = multer({
  storage: multer.diskStorage({
    destination: (_r, _f, cb) => cb(null, MUSIC_UP),
    filename: (_r, file, cb) => cb(null, `${Date.now()}_${file.originalname.replace(/[^\w.\-]/g, "_")}`),
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_r, file, cb) => cb(null, /\.(mp3|m4a|wav)$/i.test(file.originalname)),
});
app.post("/api/music/upload", upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "File không hợp lệ (chỉ mp3/m4a/wav, ≤15MB)" });
  res.json({ file: `music/uploads/${req.file.filename}`, label: req.file.originalname });
});

const voiceUpload = multer({
  dest: path.join(PIPELINE_ROOT, "public", "audio", "_tmp"),
  limits: { fileSize: 60 * 1024 * 1024 },
  fileFilter: (_r, file, cb) => cb(null, /\.(mp3|m4a|wav|ogg|aac|flac)$/i.test(file.originalname)),
});
// Upload file voice có sẵn → chuẩn hoá mp3 → Whisper tạo timeline.
app.post("/api/scripts/:id/voice-file", voiceUpload.single("file"), wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) { if (req.file) fs.rmSync(req.file.path, { force: true }); return res.status(404).json({ error: "Không tìm thấy script" }); }
  if (!req.file) return res.status(400).json({ error: "File không hợp lệ (mp3/m4a/wav/ogg/aac/flac, ≤60MB)" });
  const dest = path.join(PUBLIC_DIR, "audio", `vo_${s.id}.mp3`);
  try {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    execFileSync("ffmpeg", ["-y", "-i", req.file.path, "-acodec", "libmp3lame", "-ar", "44100", "-ac", "1", dest], { stdio: ["ignore", "ignore", "pipe"] });
  } finally {
    fs.rmSync(req.file.path, { force: true });
  }
  // Có kịch bản gốc → forced-align giữ chữ gốc; không → dùng phiên âm Whisper.
  const { captions, durationSec } = alignCaptions(dest, { originalText: s.voiceover_vn || "", secondsPerScreen: s.seconds_per_screen || 3 });
  const cta_duration = outroSecFor(s);
  const duration_sec = durationSec + cta_duration;
  const updated = updateScript(s.id, { captions, duration_sec, cta_duration, voice: "(file tải lên)", tts_sig: `upload:${djb2(String(durationSec))}` });
  const _imgPatch = autoPlaceImages(getScript(s.id));
  if (_imgPatch) updateScript(s.id, _imgPatch);
  buildRegistry();
  res.json({ audioUrl: `/public/audio/vo_${s.id}.mp3`, durationSec, captions, script: getScript(s.id) });
}));

// Upload ảnh screenshot cho project → public/images/<id>/<file>, thêm vào script.images.
app.post("/api/scripts/:id/images", imageUpload.single("file"), wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) { if (req.file) fs.rmSync(req.file.path, { force: true }); return res.status(404).json({ error: "Không tìm thấy script" }); }
  if (!req.file) return res.status(400).json({ error: "File không hợp lệ (png/jpg/webp, ≤10MB)" });
  const images = Array.isArray(s.images) ? s.images : [];
  if (images.length >= MAX_IMAGES) { fs.rmSync(req.file.path, { force: true }); return res.status(400).json({ error: `Tối đa ${MAX_IMAGES} ảnh` }); }

  const dir = path.join(IMAGES_DIR, s.id);
  fs.mkdirSync(dir, { recursive: true });
  const ext = (req.file.originalname.match(/\.(png|jpe?g|webp)$/i)?.[0] || ".png").toLowerCase();
  const fname = `${Date.now()}_${crypto.randomBytes(3).toString("hex")}${ext}`;
  fs.renameSync(req.file.path, path.join(dir, fname));

  let dim;
  try {
    const buf = fs.readFileSync(path.join(dir, fname));
    dim = imageSize(buf) || { w: 0, h: 0 };
  } catch (e) {
    fs.rmSync(path.join(dir, fname), { force: true });
    throw e;
  }
  const img = { id: crypto.randomBytes(6).toString("hex"), file: `images/${s.id}/${fname}`, w: dim.w, h: dim.h, name: req.file.originalname };
  const updated = updateScript(s.id, { images: [...images, img] });
  buildRegistry();
  res.json({ script: updated });
}));

// Xoá 1 ảnh: gỡ file + gỡ khỏi images và image_specs liên quan.
app.delete("/api/scripts/:id/images/:imageId", wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy script" });
  const images = Array.isArray(s.images) ? s.images : [];
  const img = images.find((im) => im.id === req.params.imageId);
  if (img) fs.rmSync(path.join(PUBLIC_DIR, img.file), { force: true });
  const nextImages = images.filter((im) => im.id !== req.params.imageId);
  const nextSpecs = Array.isArray(s.image_specs) ? s.image_specs.filter((sp) => sp.imageId !== req.params.imageId) : s.image_specs;
  const updated = updateScript(s.id, { images: nextImages, image_specs: nextSpecs ?? null });
  buildRegistry();
  res.json({ script: updated });
}));

app.get("/api/scripts/:id/render", (req, res) => {
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const s = getScript(req.params.id);
  if (!s) { send("error", { error: "Không tìm thấy script" }); return res.end(); }
  const voFile = path.join(PUBLIC_DIR, "audio", `vo_${s.id}.mp3`);
  if (!fs.existsSync(voFile) || !s.captions?.length) {
    send("error", { error: "Chưa có giọng đọc — hãy bấm \"Lưu & tạo giọng đọc\" trước khi render." });
    return res.end();
  }
  if (isBusy()) {
    send("error", { error: "Đang có tác vụ khác đang chạy (render hoặc Auto Looping). Thử lại sau." });
    return res.end();
  }
  // CTA audio đã bị xoá (vd: sửa text CTA ở Settings sau khi project đã chọn) → bỏ link
  // để template không gọi staticFile vào file thiếu (gây fail render); thu outro về 4s im lặng.
  if (s.cta_audio_path && !fs.existsSync(path.join(PUBLIC_DIR, s.cta_audio_path))) {
    let cleared = updateScript(s.id, { cta_audio_path: null });
    const cta_duration = outroSecFor(cleared);
    updateScript(s.id, { cta_duration, duration_sec: probeDurationSec(voFile) + cta_duration });
  }
  buildRegistry();
  // Client đóng kết nối (bấm "Huỷ render" → EventSource.close()) → abort tiến trình render.
  setBusy(true);
  const ac = new AbortController();
  req.on("close", () => ac.abort());
  renderVideo(req.params.id, (line) => send("progress", { line }), ac.signal)
    .then(({ outRel }) => {
      // Ảnh bìa tự động (không chặn — lỗi cover không làm hỏng render).
      let coverUrl = null;
      try { send("progress", { line: "Đang tạo ảnh bìa…" }); coverUrl = renderCover(s.id, coverArgsFor(getScript(s.id) || s)); }
      catch (e) { send("progress", { line: `Bỏ qua ảnh bìa: ${e.message}` }); }
      send("done", { outUrl: `/${outRel}`, coverUrl });
      res.end();
    })
    .catch((e) => {
      // Huỷ do client ngắt kết nối → không ghi thêm vào stream đã đóng.
      if (e?.canceled || ac.signal.aborted) return;
      send("error", { error: e.message });
      res.end();
    })
    .finally(() => setBusy(false));
});

// Tạo chuyển động cho toàn bộ cảnh bằng LTXV local (SSE, tuần tự từng cảnh).
// ?force=1 → tạo lại cả cảnh đã có animation. Client đóng kết nối → hủy, cảnh đã xong giữ lại.
app.get("/api/scripts/:id/animate", (req, res) => {
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
  const send = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  const s = getScript(req.params.id);
  if (!s) { send("error", { error: "Không tìm thấy script" }); return res.end(); }
  if (isBusy()) { send("error", { error: "Đang có tác vụ khác đang chạy (render/animate/Auto). Thử lại sau." }); return res.end(); }
  // Engine: local (LTXV) hoặc model CometAPI — chọn ở Cài đặt.
  const engine = getSettings().anim_engine || "local";
  const cometKey = loadEnv().COMETAPI_KEY || process.env.COMETAPI_KEY;
  if (engine === "local") {
    try { assertLtxvReady(); } catch (e) { send("error", { error: e.message }); return res.end(); }
  } else if (!ANIM_ENGINES.some((x) => x.id === engine)) {
    send("error", { error: `Engine không hợp lệ: ${engine}` }); return res.end();
  } else if (!cometKey) {
    send("error", { error: "Chưa có CometAPI Key — nhập ở màn Cài đặt (⚙) trước khi dùng model đám mây." }); return res.end();
  }
  const force = req.query.force === "1";
  // ?indices=0,3 → tạo lại đúng các cảnh đó (dùng cho nút trong lightbox từng cảnh).
  const only = typeof req.query.indices === "string" && req.query.indices.trim()
    ? req.query.indices.split(",").map((x) => parseInt(x, 10)).filter(Number.isInteger)
    : null;
  const indices = scenesToAnimate(s, { force, indices: only });
  if (!indices.length) { send("error", { error: "Không có cảnh nào cần tạo chuyển động (cần ảnh cảnh trước)." }); return res.end(); }

  setBusy(true);
  const ac = new AbortController();
  req.on("close", () => ac.abort());
  // Worker pool: LTXV_CONCURRENCY tiến trình cùng lúc (kẹp 1..4). MẶC ĐỊNH 1 — đo thật trên
  // M5 Pro 48GB: GPU MPS là nút cổ chai duy nhất, 2 tiến trình song song CHẬM hơn tuần tự ~30%
  // (296s vs ~230s cho 2 cảnh) và tốn gấp đôi RAM. Chỉ tăng khi engine chạy trên GPU khác.
  const CONC = Math.max(1, Math.min(4, parseInt(loadEnv().LTXV_CONCURRENCY || "1", 10) || 1));
  const queue = [...indices];
  const active = new Set();
  const errors = [];
  let done = 0;
  const sendProg = (index, line) => send("progress", { index, active: [...active], done, total: indices.length, line });
  const worker = async () => {
    while (queue.length && !ac.signal.aborted) {
      const i = queue.shift();
      active.add(i);
      sendProg(i, `Cảnh ${i + 1}/${s.scenes.length}…`);
      try {
        const cur = getScript(s.id) || s; // đọc lại — ảnh có thể vừa đổi
        if (cur.scenes?.[i]?.image) {
          const run = engine === "local"
            ? animateScene(cur, i, { log: (line) => sendProg(i, line), signal: ac.signal })
            : animateSceneComet(cur, i, { model: engine, key: cometKey, log: (line) => sendProg(i, line), signal: ac.signal });
          const { rel, seconds } = await run;
          // Tạo xong → bật dùng video cho cảnh này. getScript→updateScript đồng bộ (không có
          // await xen giữa) nên các worker song song không đè cảnh của nhau.
          const scenes = (getScript(s.id)?.scenes || []).map((sc, j) => (j === i ? { ...sc, anim: rel, anim_sec: seconds, anim_off: false } : sc));
          updateScript(s.id, { scenes });
        }
        done++;
        active.delete(i);
        sendProg(i, `✓ cảnh ${i + 1}`);
      } catch (e) {
        active.delete(i);
        if (ac.signal.aborted) return;
        // 1 cảnh lỗi không chặn các cảnh còn lại — gom lỗi báo ở cuối.
        errors.push(`cảnh ${i + 1}: ${e.message}`);
        done++;
        sendProg(i, `✗ cảnh ${i + 1} lỗi`);
      }
    }
  };
  (async () => {
    await Promise.all(Array.from({ length: Math.min(CONC, indices.length) }, worker));
    buildRegistry();
    if (ac.signal.aborted) return; // cảnh đã xong vẫn được giữ
    if (errors.length === indices.length) { send("error", { error: errors.join("; ") }); return res.end(); }
    send("done", { script: getScript(s.id), errors });
    res.end();
  })()
    .catch((e) => {
      if (ac.signal.aborted) { buildRegistry(); return; }
      send("error", { error: e.message });
      res.end();
    })
    .finally(() => setBusy(false));
});

// Trạng thái video của 1 cảnh: dùng video ("on") / dùng ảnh tĩnh ("off") / xoá hẳn video ("delete").
app.post("/api/scripts/:id/scene-anim", wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy script" });
  const index = Number(req.body?.index);
  const action = String(req.body?.action || "");
  const scenes = Array.isArray(s.scenes) ? s.scenes.map((sc) => ({ ...sc })) : [];
  if (!Number.isInteger(index) || !scenes[index]) return res.status(400).json({ error: "Chỉ số cảnh không hợp lệ" });
  if (!["on", "off", "delete"].includes(action)) return res.status(400).json({ error: "action phải là on | off | delete" });
  const sc = scenes[index];
  if (action === "delete") {
    if (sc.anim) { try { fs.unlinkSync(path.join(PUBLIC_DIR, sc.anim)); } catch { /* đã mất */ } }
    sc.anim = null;
    sc.anim_off = false;
  } else {
    if (!sc.anim) return res.status(400).json({ error: "Cảnh chưa có video — bấm Tạo chuyển động trước." });
    sc.anim_off = action === "off";
  }
  const updated = updateScript(s.id, { scenes });
  buildRegistry();
  res.json({ script: updated });
}));

// Tạo lại ảnh bìa thủ công (tuỳ chọn override hook).
// Tạo ảnh bìa/thumbnail theo nền tảng: tiktok → 9:16, youtube → 16:9 (1280×720).
app.post("/api/scripts/:id/cover", wrap(async (req, res) => {
  const s = getScript(req.params.id);
  if (!s) return res.status(404).json({ error: "Không tìm thấy script" });
  const args = coverArgsFor(s);
  if (typeof req.body?.hook === "string" && req.body.hook.trim()) args.hook = req.body.hook.trim();
  const wide = req.body?.platform === "youtube";
  // YouTube VIDEO DÀI: thumbnail tối ưu CTR — chữ ≤4 từ (Claude viết, bổ trợ tiêu đề),
  // ảnh nền AI sinh riêng (1 nhân vật biểu cảm mạnh, tiêu điểm lệch phải, không chữ),
  // layout chữ trái + né góc dưới-phải. Xem server/lib/thumbnail.mjs.
  if (wide && (s.format === "long" || s.aspect === "16:9")) {
    args.thumb = true;
    if (!(typeof req.body?.hook === "string" && req.body.hook.trim())) {
      try { args.hook = parseThumbHook(runClaude(buildThumbHookPrompt(s.title, s.voiceover_vn, s.lang || "vi")), fallbackThumbHook(s.title)); }
      catch { args.hook = fallbackThumbHook(s.title); }
    }
    const env = loadEnv();
    const key = env.COMPOSIO_API_KEY || process.env.COMPOSIO_API_KEY;
    const url = env.COMPOSIO_MCP_URL || process.env.COMPOSIO_MCP_URL;
    if (key && url) {
      const style = styles.styleWithChars(styles.resolveStyle(DATA_DIR, s.style_id), s.char_ids);
      const bgAbs = path.join(PUBLIC_DIR, "thumbs", `${s.id}-ytbg.png`);
      const r = await generateImage(
        buildThumbImagePrompt({ title: s.title, scene: s.scenes?.[0], style, lang: s.lang || "vi" }),
        bgAbs, { aspect_ratio: "16:9", image_size: "2K", key, url },
      );
      if (r.ok) args.bgImage = `thumbs/${s.id}-ytbg.png`; // lỗi sinh ảnh → giữ ảnh cảnh như cũ
    }
  }
  res.json({ coverUrl: renderCover(s.id, args, { wide }) });
}));

// Phục vụ SPA đã build (cho app desktop Electron / chạy production trên 1 cổng).
// Bỏ qua khi chưa build (dev dùng Vite ở :5173). Hash-router nên chỉ cần trả index.html.
const WEB_DIST = path.join(PIPELINE_ROOT, "web", "dist");
if (fs.existsSync(WEB_DIST)) {
  app.use(express.static(WEB_DIST));
  app.get(/^(?!\/(api|public|out)\/).*/, (_req, res) => res.sendFile(path.join(WEB_DIST, "index.html")));
}

// ---- Auto Looping ----
const autoScheduler = createScheduler({
  getSettings, saveSettings,
  runOnce: async () => { setBusy(true); try { return await autoRunOnce(); } finally { setBusy(false); } },
  isBusy, log: (m) => console.log(m),
});

app.get("/api/auto-loop", wrap(async (_req, res) => {
  res.json({ config: getSettings().auto_loop, queue: listQueue(), runs: recentRuns(), running: isBusy() });
}));
app.put("/api/auto-loop/config", wrap(async (req, res) => {
  const cur = getSettings().auto_loop;
  const b = req.body || {};
  const auto_loop = {
    ...cur,
    enabled: typeof b.enabled === "boolean" ? b.enabled : cur.enabled,
    interval_hours: typeof b.interval_hours === "number" && b.interval_hours > 0 ? b.interval_hours : cur.interval_hours,
    voice: b.voice || cur.voice,
    next_run_at: null,
  };
  saveSettings({ auto_loop });
  autoScheduler.restart();
  res.json({ config: getSettings().auto_loop });
}));
app.post("/api/auto-loop/queue", wrap(async (req, res) => {
  const { topic, note, mode } = req.body || {};
  if (!topic || !String(topic).trim()) return res.status(400).json({ error: "Thiếu chủ đề" });
  res.json({ item: addTopic({ topic, note, mode }), queue: listQueue() });
}));
app.delete("/api/auto-loop/queue/:id", wrap(async (req, res) => {
  removeTopic(req.params.id);
  res.json({ queue: listQueue() });
}));
app.put("/api/auto-loop/queue/order", wrap(async (req, res) => {
  res.json({ queue: reorderQueue(req.body?.orderedIds || []) });
}));
app.post("/api/auto-loop/queue/:id/retry", wrap(async (req, res) => {
  retryTopic(req.params.id);
  res.json({ queue: listQueue() });
}));
app.post("/api/auto-loop/run-now", wrap(async (_req, res) => {
  if (isBusy()) return res.status(409).json({ error: "Đang có tác vụ chạy, thử lại sau." });
  setBusy(true);
  autoRunOnce().catch((e) => console.log("[autoloop] run-now lỗi:", e.message)).finally(() => setBusy(false));
  res.json({ started: true });
}));

// Lịch nền cho các luật Tự động hoá (nhiều luật độc lập). Bỏ qua trong test.
const rulesScheduler = startScheduler({
  listRules: () => rules.listRules(DATA_DIR),
  runRuleAsync,
  isBusy,
  intervalMs: 60_000,
  log: (m) => console.log(m),
});

app.listen(PORT, () => {
  console.log(`[gui] server on http://localhost:${PORT}`);
  autoScheduler.start();
  // Lên lịch cho các luật đang bật chưa có next_run, rồi khởi động vòng lặp.
  try {
    const scheduled = rules.scheduleEnabled(rules.listRules(DATA_DIR), Date.now());
    scheduled.forEach((r) => rules.updateRule(DATA_DIR, r.id, { next_run: r.next_run }));
  } catch (e) { console.log("[scheduler] bootstrap lỗi:", e.message); }
  rulesScheduler.start();
});
