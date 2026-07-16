import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";

const require = createRequire(import.meta.url);

// App desktop mở từ Finder/Dock chỉ nhận PATH tối thiểu của macOS (không có /opt/homebrew/bin)
// → "ffprobe" trần báo ENOENT dù máy đã cài. Dùng binary bundle (@ffprobe-installer/ffprobe,
// native darwin-arm64) qua đường dẫn tuyệt đối để portable; fallback "ffprobe" hệ thống khi
// vì lý do nào đó binary bundle không tồn tại (vd dev chưa cài dep).
function resolveFfprobe() {
  try {
    const mod = require("@ffprobe-installer/ffprobe");
    const p = mod?.path || mod?.default?.path;
    if (p && fs.existsSync(p)) return p;
  } catch { /* fallthrough */ }
  return "ffprobe";
}
const FFPROBE = resolveFfprobe();

export function probeDurationSec(filePath) {
  const out = execFileSync(FFPROBE, [
    "-v", "error", "-show_entries", "format=duration",
    "-of", "default=noprint_wrappers=1:nokey=1", filePath,
  ]).toString().trim();
  const dur = parseFloat(out);
  if (!(dur > 0)) throw new Error(`ffprobe could not read duration of ${filePath}`);
  return dur;
}
