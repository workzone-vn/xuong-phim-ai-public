// Tự cài Python + faster-whisper lần đầu (auto-provision) để forced-align caption chạy được
// trên máy người dùng mà KHÔNG cần thao tác tay. App đóng gói không ship được venv chạy được
// (venv phụ thuộc CLT Python của máy build), nên thay vì im lặng fallback canh giờ theo ký tự
// (gây lệch phụ đề), ta dựng 1 venv riêng trong userData từ python3 hệ thống rồi pip install.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { loadEnv, updateEnv, PIPELINE_ROOT, spawnPath } from "./env.mjs";

// venv tự cài nằm cạnh PIPELINE_ROOT (= userData khi đóng gói, = repo khi dev) → bền qua update app.
export function whisperVenvDir() {
  return path.join(PIPELINE_ROOT, "..", ".whisper-venv");
}
const venvPython = (dir) => path.join(dir, "bin", "python");

const spawnOpts = () => ({ encoding: "utf8", env: { ...process.env, PATH: spawnPath() } });

// pyBin import được faster_whisper không? (rẻ, dùng để kiểm tra readiness)
export function whisperImports(pyBin) {
  if (!pyBin) return false;
  try {
    const r = spawnSync(pyBin, ["-c", "import faster_whisper"], spawnOpts());
    return r.status === 0;
  } catch { return false; }
}

// Tìm python3 hệ thống >= 3.8 để tạo venv. Trả path hoặc null.
export function findSystemPython() {
  const candidates = [
    "python3",
    "/opt/homebrew/bin/python3",
    "/usr/local/bin/python3",
    "/usr/bin/python3",
    "/Library/Developer/CommandLineTools/usr/bin/python3",
  ];
  for (const c of candidates) {
    try {
      const r = spawnSync(c, ["--version"], spawnOpts());
      if (r.status !== 0) continue;
      const m = /Python (\d+)\.(\d+)/.exec(`${r.stdout || ""}${r.stderr || ""}`);
      if (m && (Number(m[1]) > 3 || (Number(m[1]) === 3 && Number(m[2]) >= 8))) return c;
    } catch { /* thử cái kế */ }
  }
  return null;
}

let _cachedPy = null;     // python đã xác nhận chạy được whisper (nhớ trong RAM, khỏi kiểm tra lại)
let _provisionTried = false;

// Tạo venv + pip install faster-whisper. Đồng bộ (spawnSync) nhưng chỉ chạy MỘT lần. Ném nếu thất bại.
export function provisionWhisper({ log } = {}) {
  const say = (m) => { if (typeof log === "function") log(m); else console.log(m); };
  const dir = whisperVenvDir();
  const py = venvPython(dir);

  // venv đã có sẵn whisper rồi → chỉ ghi lại PYTHON_BIN.
  if (whisperImports(py)) { updateEnv({ PYTHON_BIN: py }); return py; }

  const sys = findSystemPython();
  if (!sys) {
    throw new Error("Không tìm thấy python3 trên máy để tự cài faster-whisper. Cài Python 3.8+ rồi thử lại.");
  }
  say("[whisper-setup] Đang cài bộ căn phụ đề (faster-whisper) lần đầu — mất ~1-2 phút…");
  // 1) tạo venv (--copies để khỏi symlink tự-trỏ như bug venv đóng gói trước đây).
  // Một số bản python (framework build) không hỗ trợ --copies → thử lại venv thường.
  let r = spawnSync(sys, ["-m", "venv", "--copies", dir], spawnOpts());
  if (r.status !== 0) {
    fs.rmSync(dir, { recursive: true, force: true });
    r = spawnSync(sys, ["-m", "venv", dir], spawnOpts());
  }
  if (r.status !== 0) throw new Error(`Tạo venv thất bại: ${(r.stderr || "").trim() || "lỗi không rõ"}`);
  // 2) pip + faster-whisper (nâng pip trước cho có wheel mới)
  spawnSync(py, ["-m", "pip", "install", "--upgrade", "--quiet", "pip"], spawnOpts());
  say("[whisper-setup] Đang tải faster-whisper…");
  r = spawnSync(py, ["-m", "pip", "install", "--quiet", "faster-whisper"], { ...spawnOpts(), maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`pip install faster-whisper thất bại: ${(r.stderr || "").trim().split("\n").slice(-3).join(" ") || "lỗi không rõ"}`);
  if (!whisperImports(py)) throw new Error("Cài xong nhưng vẫn không import được faster_whisper.");
  updateEnv({ PYTHON_BIN: py });
  say("[whisper-setup] ✓ Sẵn sàng căn phụ đề chính xác theo giọng đọc.");
  return py;
}

// Trả về python chạy được whisper: ưu tiên PYTHON_BIN trong .env, rồi venv tự cài, cuối cùng tự cài mới.
// Kết quả được cache để các lần render sau không phải kiểm tra lại.
export function ensureWhisperPython({ log } = {}) {
  if (_cachedPy && whisperImports(_cachedPy)) return _cachedPy;

  const configured = loadEnv().PYTHON_BIN;
  if (configured && fs.existsSync(configured) && whisperImports(configured)) {
    _cachedPy = configured; return _cachedPy;
  }
  const venvPy = venvPython(whisperVenvDir());
  if (whisperImports(venvPy)) { _cachedPy = venvPy; updateEnv({ PYTHON_BIN: venvPy }); return _cachedPy; }

  if (_provisionTried) {
    throw new Error("faster-whisper chưa sẵn sàng (đã thử tự cài trước đó nhưng thất bại).");
  }
  _provisionTried = true;
  _cachedPy = provisionWhisper({ log });
  return _cachedPy;
}

// Cho test: xoá cache giữa các lần kiểm tra.
export function _resetWhisperCache() { _cachedPy = null; _provisionTried = false; }
