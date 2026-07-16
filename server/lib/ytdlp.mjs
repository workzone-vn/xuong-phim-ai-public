// Lấy LỜI NÓI thật trong video (YouTube/TikTok) khi không có phụ đề:
// yt-dlp tải audio → faster-whisper phiên âm. YouTube nay ép SABR streaming +
// chặn pot-token nên youtubei.js không tải được media — yt-dlp là đường ổn định.
// yt-dlp bản mới yêu cầu Python >= 3.10 → dùng venv riêng (.ytdlp-venv), KHÔNG
// đụng .whisper-venv (vốn có thể build bằng python 3.9 hệ thống).
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { loadEnv, PIPELINE_ROOT, spawnPath } from "./env.mjs";
import { ensureWhisperPython } from "./whisper-setup.mjs";

export function ytdlpVenvDir() {
  return path.join(PIPELINE_ROOT, "..", ".ytdlp-venv");
}
const venvPython = (dir) => path.join(dir, "bin", "python");
const spawnOpts = () => ({ encoding: "utf8", env: { ...process.env, PATH: spawnPath() } });

// pyBin có chạy được yt-dlp không?
export function ytdlpWorks(pyBin) {
  if (!pyBin) return false;
  try { return spawnSync(pyBin, ["-m", "yt_dlp", "--version"], spawnOpts()).status === 0; } catch { return false; }
}

// Tìm python >= 3.10 (yt-dlp mới yêu cầu; python CLT của macOS chỉ 3.9).
export function findModernPython() {
  const candidates = [
    "python3", "python3.13", "python3.12", "python3.11", "python3.10",
    "/opt/homebrew/bin/python3", "/opt/homebrew/bin/python3.13", "/opt/homebrew/bin/python3.12",
    "/usr/local/bin/python3", "/usr/local/bin/python3.12",
  ];
  for (const c of candidates) {
    try {
      const r = spawnSync(c, ["--version"], spawnOpts());
      if (r.status !== 0) continue;
      const m = /Python (\d+)\.(\d+)/.exec(`${r.stdout || ""}${r.stderr || ""}`);
      if (m && (Number(m[1]) > 3 || (Number(m[1]) === 3 && Number(m[2]) >= 10))) return c;
    } catch { /* thử cái kế */ }
  }
  return null;
}

let _cachedPy = null;
let _provisionTried = false;

// Venv + pip install yt-dlp lần đầu (auto-provision, ~30s). Ném nếu thất bại.
export function provisionYtDlp({ log } = {}) {
  const say = (m) => { if (typeof log === "function") log(m); else console.log(m); };
  const dir = ytdlpVenvDir();
  const py = venvPython(dir);
  if (ytdlpWorks(py)) return py;

  const sys = findModernPython();
  if (!sys) throw new Error("Cần Python 3.10+ để tự cài yt-dlp (tải audio video). Cài Python mới rồi thử lại.");
  say("[ytdlp-setup] Đang cài yt-dlp lần đầu (tải audio để phiên âm lời nói)…");
  let r = spawnSync(sys, ["-m", "venv", "--copies", dir], spawnOpts());
  if (r.status !== 0) {
    fs.rmSync(dir, { recursive: true, force: true });
    r = spawnSync(sys, ["-m", "venv", dir], spawnOpts());
  }
  if (r.status !== 0) throw new Error(`Tạo venv yt-dlp thất bại: ${(r.stderr || "").trim() || "lỗi không rõ"}`);
  r = spawnSync(py, ["-m", "pip", "install", "--quiet", "--upgrade", "pip", "yt-dlp"], { ...spawnOpts(), maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0 || !ytdlpWorks(py)) throw new Error(`pip install yt-dlp thất bại: ${(r.stderr || "").trim().split("\n").slice(-3).join(" ") || "lỗi không rõ"}`);
  say("[ytdlp-setup] ✓ yt-dlp sẵn sàng.");
  return py;
}

export function ensureYtDlp({ log } = {}) {
  if (_cachedPy && ytdlpWorks(_cachedPy)) return _cachedPy;
  const py = venvPython(ytdlpVenvDir());
  if (ytdlpWorks(py)) { _cachedPy = py; return py; }
  if (_provisionTried) throw new Error("yt-dlp chưa sẵn sàng (đã thử tự cài trước đó nhưng thất bại).");
  _provisionTried = true;
  _cachedPy = provisionYtDlp({ log });
  return _cachedPy;
}
export function _resetYtDlpCache() { _cachedPy = null; _provisionTried = false; }

// Args tải audio: bestaudio (ưu tiên m4a), 1 video, ghi thẳng ra outPath.
export function ytDlpArgs(url, outPath) {
  return ["-m", "yt_dlp", "-f", "ba[ext=m4a]/ba/b", "--no-playlist", "--no-progress", "-o", outPath, url];
}

// Ghép text các segment Whisper thành một đoạn.
export function segmentsToText(segments) {
  return (Array.isArray(segments) ? segments : [])
    .map((s) => String(s?.text || "").trim()).filter(Boolean)
    .join(" ").replace(/\s+/g, " ").trim();
}

// spawn async (không chặn event loop như spawnSync — phiên âm có thể mất vài phút).
function run(bin, args, { timeoutMs }) {
  return new Promise((resolve) => {
    const p = spawn(bin, args, { env: { ...process.env, PATH: spawnPath() } });
    let out = "", err = "";
    const to = setTimeout(() => { try { p.kill("SIGKILL"); } catch { /* noop */ } }, timeoutMs);
    p.stdout.on("data", (d) => { out += d; });
    p.stderr.on("data", (d) => { err += d; });
    p.on("error", (e) => { clearTimeout(to); resolve({ status: -1, out, err: e.message }); });
    p.on("close", (status) => { clearTimeout(to); resolve({ status, out, err }); });
  });
}

// Tải audio của video về file tạm. Trả đường dẫn file; ném nếu thất bại.
export async function downloadAudio(url, { log } = {}) {
  const py = ensureYtDlp({ log });
  const out = path.join(os.tmpdir(), `yta_${crypto.randomBytes(5).toString("hex")}.m4a`);
  const r = await run(py, ytDlpArgs(url, out), { timeoutMs: 5 * 60e3 });
  if (r.status !== 0 || !fs.existsSync(out)) {
    throw new Error(`yt-dlp tải audio thất bại: ${(r.err || "").trim().split("\n").pop() || "lỗi không rõ"}`);
  }
  return out;
}

// Phiên âm lời nói trong video thành text (tải audio → faster-whisper).
// Model mặc định "small": "base" phiên âm tiếng Việt quá kém.
export async function speechTextFromVideo(url, { lang = "vi", log } = {}) {
  const audio = await downloadAudio(url, { log });
  try {
    const py = ensureWhisperPython({ log });
    const model = loadEnv().YT_WHISPER_MODEL || "small";
    const script = path.join(PIPELINE_ROOT, "scripts", "whisper_transcribe.py");
    const r = await run(py, [script, audio, lang, model], { timeoutMs: 15 * 60e3 });
    if (r.status !== 0) {
      let msg = (r.err || "").trim();
      try { const j = JSON.parse(msg.split("\n").pop()); if (j.error) msg = j.error; } catch { /* giữ raw */ }
      throw new Error(`Whisper phiên âm thất bại: ${msg || "lỗi không rõ"}`);
    }
    let data;
    try { data = JSON.parse((r.out || "").trim().split("\n").pop()); }
    catch { throw new Error("Whisper: không đọc được kết quả JSON."); }
    const text = segmentsToText(data.segments);
    if (!text) throw new Error("Whisper không nhận diện được lời nói nào trong video.");
    return text;
  } finally {
    fs.rmSync(audio, { force: true });
  }
}
