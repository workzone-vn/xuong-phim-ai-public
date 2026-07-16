import fs from "node:fs";
import path from "node:path";
import { PIPELINE_ROOT } from "./env.mjs";

export const SCRIPTS_DIR = path.resolve(PIPELINE_ROOT, "scripts"); // repo-root/scripts

const ID_RE = /^wz_tiktok_\d+$/;
// Chặn path traversal: id luôn phải đúng định dạng wz_tiktok_NNN trước khi ghép vào đường dẫn file.
export const isValidId = (id) => typeof id === "string" && ID_RE.test(id);

export function nextId(existingIds) {
  let max = 0;
  for (const id of existingIds) {
    const m = /^wz_tiktok_(\d+)$/.exec(id);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `wz_tiktok_${String(max + 1).padStart(3, "0")}`;
}

export function listScriptFiles() {
  if (!fs.existsSync(SCRIPTS_DIR)) return [];
  return fs.readdirSync(SCRIPTS_DIR).filter((f) => /^wz_tiktok_\d+\.json$/.test(f)).sort();
}

export function listScripts() {
  return listScriptFiles().map((f) =>
    JSON.parse(fs.readFileSync(path.join(SCRIPTS_DIR, f), "utf8"))
  );
}

export function getScript(id) {
  if (!isValidId(id)) return null;
  const p = path.join(SCRIPTS_DIR, `${id}.json`);
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

export function writeScript(obj) {
  if (!isValidId(obj.id)) throw new Error(`id không hợp lệ: ${obj.id}`);
  fs.mkdirSync(SCRIPTS_DIR, { recursive: true });
  fs.writeFileSync(path.join(SCRIPTS_DIR, `${obj.id}.json`), JSON.stringify(obj, null, 2));
  return obj;
}

export function createScript(partial) {
  const id = nextId(listScripts().map((s) => s.id));
  const obj = { id, captions: [], duration_sec: 1, ...partial, id };
  return writeScript(obj);
}

export function deleteScript(id) {
  if (!isValidId(id)) return false;
  const p = path.join(SCRIPTS_DIR, `${id}.json`);
  if (fs.existsSync(p)) fs.unlinkSync(p);
  return true;
}

export function updateScript(id, patch) {
  const cur = getScript(id);
  if (!cur) throw new Error(`script not found: ${id}`);
  return writeScript({ ...cur, ...patch, id });
}

// Deep-clone obj, đổi mọi tham chiếu media theo id: "images/<fromId>/…" và "anim/<fromId>/…"
// → id mới (bất kể nằm sâu ở field nào: scenes[].image, scenes[].anim, images[].file…). Thuần, không I/O.
export function remapImagePaths(obj, fromId, toId) {
  const pairs = [[`images/${fromId}/`, `images/${toId}/`], [`anim/${fromId}/`, `anim/${toId}/`]];
  const walk = (v) => {
    if (typeof v === "string") return pairs.reduce((acc, [from, to]) => acc.split(from).join(to), v);
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") {
      const out = {};
      for (const k of Object.keys(v)) out[k] = walk(v[k]);
      return out;
    }
    return v;
  };
  return walk(obj);
}

// Nhân bản project: tạo id mới, copy toàn bộ nội dung kịch bản, đổi tham chiếu media sang id mới,
// đặt tiêu đề mới. Copy FILE trên đĩa (ảnh + giọng đọc + video cảnh) do caller (route) làm vì cần
// PUBLIC_DIR — giữ giọng/video là chủ đích: script giữ captions nên thiếu file sẽ câm preview.
export function duplicateScript(id, { title } = {}) {
  const src = getScript(id);
  if (!src) throw new Error(`script not found: ${id}`);
  const newId = nextId(listScripts().map((s) => s.id));
  const clone = remapImagePaths(src, id, newId);
  clone.id = newId;
  clone.title = title || `${src.title || "Work Zone video"} (bản sao)`;
  return writeScript(clone);
}
