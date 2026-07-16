// Thư viện sticker có thể chỉnh sửa (persisted). Seed từ DEFAULT_STICKERS, lưu ở
// gui/stickers.json. Người dùng correct nhãn/cảm xúc/keyword trong Settings.
import fs from "node:fs";
import path from "node:path";
import { PIPELINE_ROOT } from "./env.mjs";
import { DEFAULT_STICKERS } from "../../shared/stickerLibrary.mjs";

const FILE = path.join(PIPELINE_ROOT, "gui", "stickers.json");
// Chỉ các trường này được sửa qua Settings; key + file là cố định (gắn với ảnh đã cắt).
const EDITABLE = ["label", "emotion", "keywords", "when", "enabled"];

function normalize(entry, def) {
  return {
    key: def.key,
    file: def.file,
    label: typeof entry.label === "string" && entry.label.trim() ? entry.label.trim() : def.label,
    emotion: typeof entry.emotion === "string" && entry.emotion.trim() ? entry.emotion.trim() : def.emotion,
    keywords: Array.isArray(entry.keywords) ? entry.keywords.map((k) => String(k).trim()).filter(Boolean) : def.keywords,
    when: typeof entry.when === "string" && entry.when.trim() ? entry.when.trim() : def.when,
    enabled: entry.enabled === false ? false : true,
  };
}

// Trả danh sách sticker (default ⊕ override đã lưu). Tự thêm sticker default mới nếu có.
export function loadStickers() {
  let saved = {};
  try {
    if (fs.existsSync(FILE)) {
      const arr = JSON.parse(fs.readFileSync(FILE, "utf8"));
      if (Array.isArray(arr)) for (const s of arr) if (s && s.key) saved[s.key] = s;
    }
  } catch { saved = {}; }
  return DEFAULT_STICKERS.map((def) => normalize(saved[def.key] ?? {}, def));
}

function writeAll(list) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(list, null, 2));
}

// Cập nhật metadata 1 sticker theo key; trả lại danh sách đầy đủ sau khi lưu.
export function updateSticker(key, patch) {
  const def = DEFAULT_STICKERS.find((s) => s.key === key);
  if (!def) throw new Error(`Không có sticker: ${key}`);
  const list = loadStickers();
  const next = list.map((s) => {
    if (s.key !== key) return s;
    const merged = { ...s };
    for (const f of EDITABLE) if (f in patch) merged[f] = patch[f];
    return normalize(merged, def);
  });
  writeAll(next);
  return next;
}

// Map key → file (cố định theo ảnh đã cắt).
export function fileForKey(key) {
  const def = DEFAULT_STICKERS.find((s) => s.key === key);
  return def ? def.file : null;
}
