import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { STICKMAN_STYLE } from "./stickmanImages.mjs";

// Thư viện Style ảnh: mỗi style là 1 bộ prompt tạo nhân vật theo branding kênh.
// Sinh ra khối mô tả nhân vật/bối cảnh được nhét vào MỌI prompt ảnh (buildScenePrompt).
// Lưu ở data/styles.json. Tự seed 4 style của bản thiết kế khi trống.

const rid = (p) => `${p}_${crypto.randomBytes(4).toString("hex")}`;
const FILE = (dir) => path.join(dir, "styles.json");

// 4 style mặc định theo mockup. "Sticky Man" là builtin (không xoá được) và tái tạo
// đúng nhân vật/khung của STICKMAN_STYLE gốc qua context + char.prompt.
export function seedStyles() {
  return [
    {
      id: "sty_sticky",
      name: "Sticky Man",
      builtin: true,
      context:
        "Clean 2D cartoon animation style with bold smooth black outlines and flat cartoon colors, like a modern doodle animation. " +
        "Fully colored scenes with warm soft lighting and simple flat-color painted backgrounds. Smooth clean line-art, NOT pencil sketch, NOT grayscale, vibrant but soft colors.",
      img: null,
      chars: [
        {
          id: "ch_sticky",
          name: "Nhân vật chính",
          prompt:
            "a big round white head with two simple black dot eyes and a small friendly smile, and a SOLID WHITE rounded oval/pill-shaped body — a filled bean-shaped torso with a bold black outline, NOT a single thin line — with thin black stick arms and thin black stick legs",
          img: null,
        },
      ],
    },
    {
      id: "sty_3d",
      name: "3D Character",
      builtin: false,
      context: "Modern 3D animated movie style, soft global illumination, subsurface scattering, cinematic depth of field, colorful painted environments.",
      img: null,
      chars: [
        { id: "ch_3d", name: "Nhân vật chính", prompt: "a friendly rounded 3D cartoon character with big expressive eyes and smooth soft-shaded skin, Pixar-like proportions", img: null },
      ],
    },
    {
      id: "sty_water",
      name: "Màu nước",
      builtin: false,
      context: "Hand-painted watercolor illustration style, soft washes, visible paper texture, gentle bleeding edges, warm pastel palette.",
      img: null,
      chars: [
        { id: "ch_water", name: "Nhân vật chính", prompt: "a gentle watercolor-painted character with loose brush outlines and soft translucent colors", img: null },
      ],
    },
    {
      id: "sty_funzoo",
      name: "Thú Vui Nhộn",
      builtin: false,
      context: "Playful flat-color cartoon style with thick outlines, bright saturated colors, simple cheerful backgrounds.",
      img: null,
      chars: [
        { id: "ch_fox", name: "Cáo", prompt: "a cheerful orange cartoon fox standing upright with a big fluffy tail and rounded friendly features", img: null },
        { id: "ch_bear", name: "Gấu", prompt: "a chubby brown cartoon bear with round ears and a warm smile", img: null },
        { id: "ch_rabbit", name: "Thỏ", prompt: "a small white cartoon rabbit with long floppy ears and pink cheeks", img: null },
      ],
    },
  ];
}

function read(dir) {
  try {
    const arr = JSON.parse(fs.readFileSync(FILE(dir), "utf8"));
    if (Array.isArray(arr) && arr.length) return arr;
  } catch { /* not seeded yet */ }
  const seeded = seedStyles();
  write(dir, seeded);
  return seeded;
}

function write(dir, arr) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(FILE(dir), JSON.stringify(arr, null, 2));
  return arr;
}

export function listStyles(dir) {
  return read(dir);
}

export function getStyle(dir, id) {
  return read(dir).find((s) => s.id === id) || null;
}

export function createStyle(dir, { name = "Style mới" } = {}, idFn = () => rid("sty")) {
  const styles = read(dir);
  const style = { id: idFn(), name, builtin: false, context: "", img: null, chars: [] };
  write(dir, [...styles, style]);
  return style;
}

export function updateStyle(dir, id, patch = {}) {
  const styles = read(dir);
  const i = styles.findIndex((s) => s.id === id);
  if (i < 0) return null;
  const next = { ...styles[i] };
  for (const k of ["name", "context", "img", "endcard"]) if (k in patch) next[k] = patch[k];
  styles[i] = next;
  write(dir, styles);
  return next;
}

export function deleteStyle(dir, id) {
  const styles = read(dir);
  const s = styles.find((x) => x.id === id);
  if (!s) return { ok: true };
  if (s.builtin) throw new Error("Không thể xoá style mặc định (builtin).");
  write(dir, styles.filter((x) => x.id !== id));
  return { ok: true };
}

export function duplicateStyle(dir, id, idFn = () => rid("sty"), charIdFn = () => rid("ch")) {
  const src = getStyle(dir, id);
  if (!src) return null;
  const copy = {
    ...src,
    id: idFn(),
    name: `${src.name} (bản sao)`,
    builtin: false,
    chars: (src.chars || []).map((c) => ({ ...c, id: charIdFn(), img: null })),
  };
  write(dir, [...read(dir), copy]);
  return copy;
}

export function addChar(dir, id, { name = "Nhân vật" } = {}, idFn = () => rid("ch")) {
  const styles = read(dir);
  const i = styles.findIndex((s) => s.id === id);
  if (i < 0) return null;
  const char = { id: idFn(), name, prompt: "", img: null };
  styles[i] = { ...styles[i], chars: [...(styles[i].chars || []), char] };
  write(dir, styles);
  return char;
}

export function updateChar(dir, id, cid, patch = {}) {
  const styles = read(dir);
  const i = styles.findIndex((s) => s.id === id);
  if (i < 0) return null;
  const chars = (styles[i].chars || []).map((c) => {
    if (c.id !== cid) return c;
    const next = { ...c };
    for (const k of ["name", "prompt", "img"]) if (k in patch) next[k] = patch[k];
    return next;
  });
  styles[i] = { ...styles[i], chars };
  write(dir, styles);
  return chars.find((c) => c.id === cid) || null;
}

export function deleteChar(dir, id, cid) {
  const styles = read(dir);
  const i = styles.findIndex((s) => s.id === id);
  if (i < 0) return null;
  styles[i] = { ...styles[i], chars: (styles[i].chars || []).filter((c) => c.id !== cid) };
  write(dir, styles);
  return styles[i];
}

// Trả style theo id; không có thì rơi về style mặc định (Sticky Man) để illustrate luôn chạy.
export function resolveStyle(dir, id) {
  return getStyle(dir, id) || read(dir).find((s) => s.builtin) || seedStyles()[0];
}

// Bản sao style CHỈ gồm các nhân vật video chọn (char_ids của script). Không phải mảng
// (chưa từng chọn) → giữ nguyên mọi nhân vật; mảng rỗng → video không có nhân vật cố định.
export function styleWithChars(style, charIds) {
  if (!style || !Array.isArray(charIds)) return style;
  const chars = Array.isArray(style.chars) ? style.chars.filter((c) => charIds.includes(c.id)) : [];
  return { ...style, chars };
}

// Theme end-card CTA của style (bg/border/text/subtext/shadow) — null nếu style không
// khai báo, để StickmanEndCard giữ mặc định bong bóng doodle. KHÔNG rơi về style khác.
export function endcardFor(dir, id) {
  if (!id) return null;
  return getStyle(dir, id)?.endcard || null;
}
