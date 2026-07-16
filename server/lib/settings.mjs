import fs from "node:fs";
import path from "node:path";
import { PIPELINE_ROOT } from "./env.mjs";
import { DEFAULT_VOICE } from "../../shared/voices.mjs";
import { DEFAULT_TRANSITION, DEFAULT_IMPACT } from "../../shared/sfxLibrary.mjs";
import { ANIM_ENGINES, ANIM_ENGINE_REMAP } from "./animate.mjs";

const FILE = path.join(PIPELINE_ROOT, "gui", "settings.json");

// Chuẩn hoá settings về dạng có ctas[] + default_cta_id. Tự gói cấu hình CTA cũ
// (cta_text/cta_subtext đơn lẻ) thành 1 preset để không mất dữ liệu.
export function migrateSettings(raw = {}) {
  const music_path = raw.music_path ?? null;
  // Xưởng Phim AI không dùng SFX (đồ thừa kế pipeline cũ, UI không có control) — mặc định tắt.
  const sfx_mode = raw.sfx_mode ?? "off";
  const sfx_volume = typeof raw.sfx_volume === "number" ? raw.sfx_volume : 0.5;
  const sfx_transition = raw.sfx_transition ?? DEFAULT_TRANSITION;
  const sfx_impact = raw.sfx_impact ?? DEFAULT_IMPACT;
  const timeline_seconds_per_screen = typeof raw.timeline_seconds_per_screen === "number" ? raw.timeline_seconds_per_screen : 4;
  // Engine tạo chuyển động: local (LTXV) | model CometAPI. Engine đã lưu nhưng model không còn
  // tồn tại (vd doubao-seedance-2-5 → 503 model_not_found) → remap sang model thay thế, lạ → local.
  const rawEngine = ANIM_ENGINE_REMAP[raw.anim_engine] || raw.anim_engine || "local";
  const anim_engine = ANIM_ENGINES.some((e) => e.id === rawEngine) ? rawEngine : "local";
  const al = raw.auto_loop || {};
  const auto_loop = {
    enabled: typeof al.enabled === "boolean" ? al.enabled : false,
    interval_hours: typeof al.interval_hours === "number" && al.interval_hours > 0 ? al.interval_hours : 12,
    voice: al.voice || DEFAULT_VOICE,
    last_run_at: al.last_run_at ?? null,
    next_run_at: al.next_run_at ?? null,
  };
  const base = { music_path, sfx_mode, sfx_volume, sfx_transition, sfx_impact, timeline_seconds_per_screen, anim_engine, auto_loop };
  if (Array.isArray(raw.ctas)) {
    return { ctas: raw.ctas.map((c) => ({ ...c })), default_cta_id: raw.default_cta_id ?? (raw.ctas[0]?.id ?? null), ...base };
  }
  if (raw.cta_text || raw.cta_subtext) {
    const cta = {
      id: "cta_001", label: "Mặc định",
      cta_text: raw.cta_text || "", cta_subtext: raw.cta_subtext || "",
      voice: DEFAULT_VOICE, audio: null,
    };
    return { ctas: [cta], default_cta_id: "cta_001", ...base };
  }
  return { ctas: [], default_cta_id: null, ...base };
}

export function nextCtaId(ctas = []) {
  const max = ctas.reduce((m, c) => {
    const n = parseInt(String(c.id).replace(/^cta_/, ""), 10);
    return Number.isFinite(n) && n > m ? n : m;
  }, 0);
  return `cta_${String(max + 1).padStart(3, "0")}`;
}

export function addCta(settings, { label = "", cta_text = "", cta_subtext = "", voice = DEFAULT_VOICE, brand_text = null, brand_logo = null } = {}) {
  const id = nextCtaId(settings.ctas);
  const cta = { id, label, cta_text, cta_subtext, voice, audio: null, brand_text, brand_logo };
  const ctas = [...settings.ctas, cta];
  const default_cta_id = settings.default_cta_id ?? id;
  return { ...settings, ctas, default_cta_id };
}

const AUDIO_INVALIDATING = ["cta_text", "cta_subtext", "voice"];
export function updateCta(settings, id, patch = {}) {
  const i = settings.ctas.findIndex((c) => c.id === id);
  if (i < 0) return settings;
  const prev = settings.ctas[i];
  const next = { ...prev };
  for (const k of ["label", "cta_text", "cta_subtext", "voice", "brand_text", "brand_logo"]) if (k in patch) next[k] = patch[k];
  // Brand là MỘT-TRONG-HAI: đặt chữ thì bỏ ảnh, đặt ảnh thì bỏ chữ (gỡ về null/rỗng thì không đụng bên kia).
  if (patch.brand_text) next.brand_logo = null;
  else if (patch.brand_logo) next.brand_text = null;
  const invalidated = AUDIO_INVALIDATING.some((k) => k in patch && patch[k] !== prev[k]);
  if (invalidated) next.audio = null;
  const ctas = settings.ctas.map((c, j) => (j === i ? next : c));
  return { ...settings, ctas };
}

// Các field script KẾ THỪA từ CTA trong thư viện (CTA là nguồn sự thật; script chỉ giữ
// bản sao để render). Dùng khi gán CTA cho script và khi CTA thay đổi.
export function ctaScriptPatch(cta = {}) {
  return {
    cta_text: cta.cta_text ?? "",
    cta_subtext: cta.cta_subtext ?? "",
    cta_audio_path: cta.audio?.path ?? null,
    brand_text: cta.brand_text ?? null,
    brand_logo: cta.brand_logo ?? null,
  };
}

// No-op on unknown id by design — HTTP routes always look up the CTA via getCta first.
export function setCtaAudio(settings, id, audio) {
  const ctas = settings.ctas.map((c) => (c.id === id ? { ...c, audio } : c));
  return { ...settings, ctas };
}

// No-op on unknown id by design — HTTP routes always look up the CTA via getCta first.
// Deleting the CTA's audio mp3 file from disk is the route layer's responsibility (kept out here so the helper stays pure).
export function deleteCta(settings, id) {
  const ctas = settings.ctas.filter((c) => c.id !== id);
  let default_cta_id = settings.default_cta_id;
  if (default_cta_id === id) default_cta_id = ctas[0]?.id ?? null;
  return { ...settings, ctas, default_cta_id };
}

// Nội dung đọc của CTA: "chính. phụ" (bỏ phụ nếu rỗng).
export function ctaNarrationText({ cta_text = "", cta_subtext = "" } = {}) {
  return [cta_text, cta_subtext].map((s) => String(s).trim()).filter(Boolean).join(". ");
}

export function getCta(settings, id) {
  return settings.ctas.find((c) => c.id === id) || null;
}

// ── Disk I/O (wrappers quanh các helper thuần ở trên) ────────────────────────
export function getSettings() {
  try {
    return migrateSettings(JSON.parse(fs.readFileSync(FILE, "utf8")));
  } catch {
    return migrateSettings({});
  }
}

function writeSettings(next) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(next, null, 2));
  return next;
}

// Chỉ cho phép sửa music_path + default_cta_id qua route settings chung.
const ALLOWED = ["music_path", "default_cta_id", "sfx_mode", "sfx_volume", "sfx_transition", "sfx_impact", "timeline_seconds_per_screen", "anim_engine", "auto_loop"];
export function saveSettings(patch = {}) {
  const cur = getSettings();
  const clean = {};
  for (const k of ALLOWED) if (k in patch) clean[k] = patch[k];
  return writeSettings({ ...cur, ...clean });
}

// Mutators có ghi đĩa cho route /api/ctas.
export function createCtaOnDisk(fields) { return writeSettings(addCta(getSettings(), fields)); }
export function updateCtaOnDisk(id, patch) { return writeSettings(updateCta(getSettings(), id, patch)); }
export function deleteCtaOnDisk(id) { return writeSettings(deleteCta(getSettings(), id)); }
export function setCtaAudioOnDisk(id, audio) { return writeSettings(setCtaAudio(getSettings(), id, audio)); }
