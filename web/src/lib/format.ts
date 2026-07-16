// Pure helpers shared across screens.

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// WZ-XXXX display code. Accepts an injectable rng for deterministic tests.
export function genCode(rng: () => number = Math.random): string {
  let s = "";
  for (let i = 0; i < 4; i++) s += CODE_ALPHABET[Math.floor(rng() * CODE_ALPHABET.length)];
  return `WZ-${s}`;
}

// A stable short code derived from a script id (so existing projects show a code).
export function codeFor(id: string): string {
  let h = 5381;
  for (let i = 0; i < id.length; i++) h = ((h << 5) + h + id.charCodeAt(i)) >>> 0;
  let s = "";
  for (let i = 0; i < 4; i++) {
    s += CODE_ALPHABET[h % CODE_ALPHABET.length];
    h = Math.floor(h / CODE_ALPHABET.length) + 7;
  }
  return `WZ-${s}`;
}

export type ScriptLike = {
  scenes?: { image?: string }[];
  captions?: unknown[];
  hasAudio?: boolean;
  hasVideo?: boolean;
  rendered?: boolean;
  status?: string;
};

// draft | voiced | rendered → Vietnamese label + status key.
export function statusOf(s: ScriptLike): "rendered" | "voiced" | "draft" {
  if (s.hasVideo || s.rendered) return "rendered";
  if (s.hasAudio || (Array.isArray(s.captions) && s.captions.length > 0)) return "voiced";
  return "draft";
}

export function statusLabel(s: ScriptLike): string {
  return { rendered: "Đã xuất", voiced: "Đã tạo giọng", draft: "Bản nháp" }[statusOf(s)];
}

export function formatBadge(aspect?: string, format?: string): string {
  if (aspect === "16:9" || format === "long") return "16:9";
  if (aspect === "1:1") return "1:1";
  return "9:16";
}

// deterministic hue from an id, for placeholder gradients
export function hueOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 360;
  return h;
}

export function wordCount(text: string): number {
  return String(text || "").trim().split(/\s+/).filter(Boolean).length;
}

// ~ estimated spoken seconds from word count (mockup: max(6, words/2.6)).
export function estDurSec(text: string): number {
  return Math.max(6, Math.round(wordCount(text) / 2.6));
}

export const LANG_LABEL: Record<string, string> = { vi: "Tiếng Việt", en: "English" };

// Phát hiện ngôn ngữ thô: có dấu tiếng Việt → "vi", ngược lại → "en".
const VN_DIACRITICS = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;
export function detectLang(text: string): "vi" | "en" {
  return VN_DIACRITICS.test(String(text || "")) ? "vi" : "en";
}

export function fmtDur(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}:${String(r).padStart(2, "0")}` : `${r}s`;
}
