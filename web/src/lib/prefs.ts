// Lưu cấu hình lần chọn gần nhất (Style, nền tảng, định dạng, CTA, giọng đọc) vào
// localStorage để dự án mới tự dùng lại — đỡ phải chọn lại mỗi lần.
export type Prefs = {
  format?: string;   // "short" | "long"
  platform?: string; // "tiktok" | "youtube"
  lang?: string;     // "vi" | "en"
  style_id?: string;
  cta_id?: string;
  voice?: string;
  // Các toggle hiển thị video (bước Timeline) — project mới kế thừa lựa chọn gần nhất.
  kickers_on?: boolean;
  keywords_on?: boolean;
  burn_captions?: boolean;
  image_fx?: boolean;
};

const KEY = "wz_last_config";
const FIELDS: (keyof Prefs)[] = ["format", "platform", "lang", "style_id", "cta_id", "voice", "kickers_on", "keywords_on", "burn_captions", "image_fx"];

export function loadPrefs(): Prefs {
  try { return JSON.parse(localStorage.getItem(KEY) || "{}") as Prefs; } catch { return {}; }
}

// Chỉ lưu các field cấu hình xuất hiện trong patch (bỏ qua title/nội dung…).
export function savePrefsFrom(patch: Record<string, unknown>): void {
  const cur = loadPrefs();
  let changed = false;
  for (const k of FIELDS) {
    if (k in patch && patch[k] != null) { (cur as any)[k] = patch[k]; changed = true; }
  }
  if (changed) { try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* quota/blocked */ } }
}

export const aspectForFormat = (format?: string) => (format === "long" ? "16:9" : "9:16");
