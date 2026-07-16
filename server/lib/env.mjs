import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PIPELINE_ROOT = path.resolve(__dirname, "..", ".."); // remotion-pipeline/
export const ENV_PATH = path.join(PIPELINE_ROOT, ".env");

// Gọi Remotion CLI trực tiếp (không qua `npx`) để chạy được cả trong app đóng gói (Electron).
// process.execPath = node (dev) hoặc Electron (packaged); ELECTRON_RUN_AS_NODE=1 → chạy như node.
export const REMOTION_CLI = path.join(PIPELINE_ROOT, "node_modules", "@remotion", "cli", "remotion-cli.js");
export function remotionSpawnArgs(args) {
  return {
    cmd: process.execPath,
    args: [REMOTION_CLI, ...args],
    options: { cwd: PIPELINE_ROOT, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" } },
  };
}

// App đóng gói mở từ Finder chỉ thừa hưởng PATH tối thiểu (/usr/bin:/bin:/usr/sbin:/sbin),
// thiếu nơi cài CLI người dùng → spawn `claude` (hay node hệ thống) bị ENOENT. Bổ sung các
// thư mục bin phổ biến để resolve được binary cả khi chạy native.
const USER_BIN_DIRS = [
  path.join(os.homedir(), ".local", "bin"),
  path.join(os.homedir(), ".local", "share", "claude"), // launcher claude (symlink target dir)
  path.join(os.homedir(), ".claude", "local"),
  "/opt/homebrew/bin",
  "/usr/local/bin",
  path.join(os.homedir(), ".npm-global", "bin"),
  path.join(os.homedir(), ".bun", "bin"),
];

// PATH cho child process: PATH hiện có + các thư mục bin người dùng (khử trùng lặp, giữ thứ tự).
export function spawnPath() {
  const seen = new Set();
  return [...(process.env.PATH ? process.env.PATH.split(path.delimiter) : []), ...USER_BIN_DIRS]
    .filter((d) => d && !seen.has(d) && (seen.add(d), true))
    .join(path.delimiter);
}

// Đường dẫn tới Claude CLI: ưu tiên CLAUDE_BIN trong .env, rồi dò các vị trí cài phổ biến,
// cuối cùng fallback về "claude" (kèm spawnPath() khi spawn) để Finder-launch vẫn tìm thấy.
export function resolveClaudeBin() {
  const override = loadEnv().CLAUDE_BIN;
  if (override) return override;
  for (const dir of USER_BIN_DIRS) {
    const c = path.join(dir, "claude");
    try { fs.accessSync(c, fs.constants.X_OK); return c; } catch { /* dò tiếp */ }
  }
  return "claude";
}

export function loadEnv() {
  if (!fs.existsSync(ENV_PATH)) return {};
  return Object.fromEntries(
    fs.readFileSync(ENV_PATH, "utf8").split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"))
      .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })
  );
}

// Ghi/cập nhật một số biến vào .env, GIỮ NGUYÊN các dòng/comment khác.
export function updateEnv(patch) {
  const lines = fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, "utf8").split("\n") : [];
  const seen = new Set();
  const out = lines.map((line) => {
    const t = line.trim();
    if (!t || t.startsWith("#")) return line;
    const i = t.indexOf("=");
    if (i < 0) return line;
    const k = t.slice(0, i).trim();
    if (Object.prototype.hasOwnProperty.call(patch, k)) { seen.add(k); return `${k}=${patch[k]}`; }
    return line;
  });
  for (const k of Object.keys(patch)) if (!seen.has(k)) out.push(`${k}=${patch[k]}`);
  fs.writeFileSync(ENV_PATH, out.join("\n").replace(/\n+$/, "") + "\n");
}

// Trộn .env: GIỮ NGUYÊN mọi dòng/giá trị người dùng đã có; chỉ THÊM các khoá có trong
// `incoming` mà `existing` còn thiếu. Dùng khi app cập nhật để các khoá BẮT BUỘC mới
// (vd PYTHON_BIN, WHISPER_MODEL) lan tới install cũ — vì seed .env trước đây chỉ chạy
// một lần lúc cài, nên khoá thêm sau không bao giờ tới máy người dùng (gốc lỗi lệch phụ đề).
// Trả về { text, added: [keys] }.
export function mergeEnvText(existing = "", incoming = "") {
  const keyOf = (line) => {
    const t = String(line).trim();
    if (!t || t.startsWith("#")) return null;
    const i = t.indexOf("=");
    return i < 0 ? null : t.slice(0, i).trim();
  };
  const have = new Set(
    String(existing).split("\n").map(keyOf).filter(Boolean)
  );
  const added = [];
  const appended = [];
  for (const line of String(incoming).split("\n")) {
    const k = keyOf(line);
    if (!k || have.has(k)) continue;
    have.add(k);
    added.push(k);
    appended.push(line.trim());
  }
  if (!appended.length) return { text: existing, added };
  const base = String(existing).replace(/\n+$/, "");
  const text = (base ? base + "\n" : "") + appended.join("\n") + "\n";
  return { text, added };
}
