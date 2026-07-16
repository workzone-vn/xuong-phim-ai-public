// Tạo chuyển động cho ảnh cảnh bằng LTXV 2B distilled chạy local (scripts/ltxv_animate.py).
// Phần thuần (chọn cảnh, spec) tách riêng để test; phần spawn python ở dưới.
// Chi tiết chọn model + bẫy kỹ thuật: docs/benchmark-i2v-local.md.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { PIPELINE_ROOT, loadEnv } from "./env.mjs";
import { probeDurationSec } from "./audio.mjs";

// Prompt tiếng Anh chung cho mọi cảnh (LTXV huấn luyện chủ yếu tiếng Anh; nội dung đã
// nằm trong ảnh — prompt chỉ định hướng KIỂU chuyển động, nhẹ nhàng để tranh không "tan chảy").
export const ANIM_BASE_PROMPT =
  "2D cartoon animation, smooth subtle motion, characters move naturally and blink, " +
  "gentle slow camera drift, keep the original illustration style, no morphing";

// fx của cảnh → cụm chuyển động bổ sung.
const FX_PROMPT = {
  music: "musical notes float upward gently",
  sparkle: "small sparkles twinkle softly around the character",
  pop: "a quick energetic pop of motion as the scene starts",
};

// Engine tạo chuyển động: local (LTXV, miễn phí) hoặc model qua CometAPI (trả phí, chất lượng cao).
// Chọn ở màn Cài đặt (settings.anim_engine). Model IDs PHẢI khớp GET /v1/models của CometAPI —
// id sai là 503 model_not_found "no available channel" (đối chiếu lần cuối 2026-07-06).
export const ANIM_ENGINES = [
  { id: "local", label: "Local — LTXV 2B (miễn phí, chạy trên máy, ~1 phút/cảnh)" },
  { id: "doubao-seedance-2-0", label: "Seedance 2.0 — CometAPI (trả phí)" },
  { id: "doubao-seedance-1-5-pro", label: "Seedance 1.5 Pro — CometAPI (trả phí)" },
  { id: "wan2.7", label: "Wan 2.7 — CometAPI (trả phí)" },
  { id: "veo3.1-fast", label: "Veo 3.1 Fast — CometAPI (trả phí)" },
];

// Engine từng phát hành nhưng id model sai/không còn trên CometAPI → model thay thế gần nhất.
export const ANIM_ENGINE_REMAP = { "doubao-seedance-2-5": "doubao-seedance-2-0" };

// Giây hợp lệ theo model CometAPI: veo chỉ nhận 4/6/8 (làm tròn LÊN cho phủ đủ cảnh);
// seedance/wan nhận số nguyên, kẹp 4..12 (an toàn cho mọi thế hệ model).
export function cometSecondsFor(model, sec) {
  if (String(model).startsWith("veo")) {
    for (const v of [4, 6, 8]) if (sec <= v) return v;
    return 8;
  }
  return Math.min(12, Math.max(4, Math.round(sec)));
}

// Kích thước theo model: seedance/wan nhận ratio preset ("9:16"…); veo cần WxH cụ thể.
export function cometSizeFor(model, aspect) {
  const ar = aspect || "9:16";
  if (String(model).startsWith("veo")) {
    return ar === "16:9" ? "1280x720" : ar === "1:1" ? "960x960" : "720x1280";
  }
  return ar;
}

// Cảnh nào cần animate: có ảnh, và (thiếu anim hoặc force).
// indices chỉ định → tạo lại đúng các cảnh đó (kể cả đã có anim), vẫn đòi có ảnh.
export function scenesToAnimate(script, { force = false, indices = null } = {}) {
  const scenes = script.scenes || [];
  if (Array.isArray(indices)) {
    return [...new Set(indices)]
      .filter((i) => Number.isInteger(i) && scenes[i]?.image)
      .sort((a, b) => a - b);
  }
  return scenes
    .map((sc, i) => (sc && sc.image && (force || !sc.anim) ? i : -1))
    .filter((i) => i >= 0);
}

// Kích thước sinh video theo tỷ lệ dự án (chia hết 32 — ràng buộc LTXV).
const DIMS = { "16:9": [896, 512], "1:1": [704, 704], "9:16": [512, 896] };

// Spec cho 1 cảnh: thời lượng đúng cửa sổ cảnh trên timeline (kẹp 1..6s — clip dài
// hơn 6s chất lượng LTXV giảm rõ), kích thước theo aspect, prompt + đường file ra.
export function animSpecFor(script, i, { maxSec = 6 } = {}) {
  const scenes = script.scenes || [];
  const sc = scenes[i] || {};
  let seconds;
  if (Array.isArray(sc.t) && sc.t.length === 2) {
    seconds = sc.t[1] - sc.t[0];
  } else {
    const body = Math.max(1, (script.duration_sec || 0) - (script.cta_duration || 0));
    seconds = scenes.length ? body / scenes.length : 4;
  }
  // +1s đệm: crossfade giữa cảnh lấn ±0.4s ra ngoài cửa sổ — video phải phủ đủ, thiếu là lỗi render.
  // maxSec theo engine: local LTXV 6s (dài hơn giảm chất lượng); model remote chịu được dài hơn.
  seconds = Math.min(maxSec, Math.max(1, seconds + 1));
  const [width, height] = DIMS[script.aspect] || DIMS["9:16"];
  const fx = FX_PROMPT[sc.fx] ? `, ${FX_PROMPT[sc.fx]}` : "";
  return {
    seconds,
    width,
    height,
    prompt: `${ANIM_BASE_PROMPT}${fx}`,
    outRel: `anim/${script.id}/scene_${i}.mp4`,
  };
}

// ── Phần chạy thật (spawn python, không unit-test) ───────────────────────────

export function ltxvPython() {
  const override = loadEnv().LTXV_PYTHON;
  if (override) return override;
  return path.join(PIPELINE_ROOT, "..", ".ltxv-venv", "bin", "python");
}

export function assertLtxvReady() {
  const py = ltxvPython();
  if (!fs.existsSync(py)) {
    throw new Error(
      `Chưa có môi trường LTXV (${py}). Tạo bằng:\n` +
      `python3 -m venv <WZ>/.ltxv-venv && <venv>/bin/pip install torch torchvision diffusers transformers accelerate sentencepiece imageio imageio-ffmpeg pillow safetensors`
    );
  }
  return py;
}

// Model đã nằm đủ trong cache HF → chạy offline để khỏi treo vì revalidate mạng
// (đã gặp: kết nối CLOSE_WAIT làm process đứng vô hạn).
function hfEnv() {
  const cached = fs.existsSync(path.join(os.homedir(), ".cache", "huggingface", "hub", "models--Lightricks--LTX-Video"));
  return cached ? { ...process.env, HF_HUB_OFFLINE: "1" } : { ...process.env };
}

// Clip → boomerang (xuôi + ngược nối liền): cảnh dài hơn clip sẽ LẶP mượt (không giật mối nối,
// không đứng hình đoạn cuối). Ghi đè file gốc; trả về thời lượng (giây) của file cuối.
export function makeBoomerang(absPath) {
  const tmp = `${absPath}.pingpong.mp4`;
  execFileSync("ffmpeg", [
    "-y", "-i", absPath,
    "-filter_complex", "[0:v]split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1[v]",
    "-map", "[v]", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", tmp,
  ], { stdio: ["ignore", "ignore", "pipe"] });
  fs.renameSync(tmp, absPath);
  return probeDurationSec(absPath);
}

const COMET_BASE = "https://api.cometapi.com";

// Animate 1 cảnh qua CometAPI: POST /v1/videos (multipart, input_reference = ảnh cảnh)
// → poll GET /v1/videos/{id} → tải /{id}/content. Cùng hợp đồng {rel, seconds} với local.
export async function animateSceneComet(script, i, { model, key, log, signal } = {}) {
  const say = (m) => { if (typeof log === "function") log(`[comet] ${m}`); };
  const spec = animSpecFor(script, i, { maxSec: String(model).startsWith("veo") ? 8 : 12 });
  const imageAbs = path.join(PIPELINE_ROOT, "public", script.scenes[i].image);
  const outAbs = path.join(PIPELINE_ROOT, "public", spec.outRel);
  fs.mkdirSync(path.dirname(outAbs), { recursive: true });

  const form = new FormData();
  form.append("model", model);
  form.append("prompt", spec.prompt);
  form.append("seconds", String(cometSecondsFor(model, spec.seconds)));
  form.append("size", cometSizeFor(model, script.aspect));
  const ext = path.extname(imageAbs).toLowerCase();
  const mime = ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : ext === ".webp" ? "image/webp" : "image/png";
  form.append("input_reference", new Blob([fs.readFileSync(imageAbs)], { type: mime }), `scene${ext || ".png"}`);

  say(`gửi task ${model}…`);
  const headers = { Authorization: `Bearer ${key}` };
  const created = await fetch(`${COMET_BASE}/v1/videos`, { method: "POST", headers, body: form, signal });
  if (!created.ok) throw new Error(`CometAPI tạo task lỗi (${created.status}): ${(await created.text()).slice(0, 200)}`);
  const task = await created.json();
  const id = task.id || task.task_id;
  if (!id) throw new Error(`CometAPI không trả task id: ${JSON.stringify(task).slice(0, 200)}`);

  // Poll tối đa 15 phút, mỗi 5s.
  const t0 = Date.now();
  for (;;) {
    if (signal?.aborted) throw new Error("Đã hủy tạo chuyển động.");
    if (Date.now() - t0 > 15 * 60 * 1000) throw new Error(`CometAPI quá 15 phút chưa xong (task ${id}).`);
    await new Promise((r) => setTimeout(r, 5000));
    const st = await fetch(`${COMET_BASE}/v1/videos/${id}`, { headers, signal });
    if (!st.ok) { say(`poll ${st.status} — thử lại`); continue; }
    const info = await st.json();
    const status = String(info.status || "").toLowerCase();
    say(`task ${status}${info.progress != null ? ` ${info.progress}%` : ""}`);
    if (status === "completed" || status === "succeeded" || status === "success") break;
    if (status === "failed" || status === "error" || status === "cancelled") {
      throw new Error(`CometAPI task thất bại: ${JSON.stringify(info.error || info).slice(0, 200)}`);
    }
  }

  say("tải video về…");
  const content = await fetch(`${COMET_BASE}/v1/videos/${id}/content`, { headers, signal });
  if (!content.ok) throw new Error(`CometAPI tải video lỗi (${content.status}).`);
  fs.writeFileSync(outAbs, Buffer.from(await content.arrayBuffer()));
  const seconds = makeBoomerang(outAbs);
  return { rel: spec.outRel, seconds };
}

// Animate MỘT cảnh. Trả Promise<{rel, seconds}> (seconds = độ dài clip boomerang cuối cùng).
// signal (AbortSignal) để hủy giữa chừng.
export function animateScene(script, i, { log, signal } = {}) {
  const py = assertLtxvReady();
  const spec = animSpecFor(script, i);
  const imageAbs = path.join(PIPELINE_ROOT, "public", script.scenes[i].image);
  const outAbs = path.join(PIPELINE_ROOT, "public", spec.outRel);
  fs.mkdirSync(path.dirname(outAbs), { recursive: true });
  const args = [
    path.join(PIPELINE_ROOT, "scripts", "ltxv_animate.py"),
    imageAbs, outAbs,
    "--prompt", spec.prompt,
    "--seconds", String(spec.seconds),
    "--width", String(spec.width),
    "--height", String(spec.height),
    // Seed ngẫu nhiên mỗi lần → "Tạo chuyển động khác" ra kết quả khác thật sự.
    "--seed", String(Math.floor(Math.random() * 1e6)),
  ];
  return new Promise((resolve, reject) => {
    const child = spawn(py, args, { env: hfEnv() });
    let tail = "";
    const onLine = (buf) => {
      const s = buf.toString();
      tail = (tail + s).slice(-4000);
      if (typeof log === "function") {
        for (const line of s.split("\n")) if (line.includes("[ltxv]")) log(line.trim());
      }
    };
    child.stdout.on("data", onLine);
    child.stderr.on("data", onLine);
    const onAbort = () => { try { child.kill("SIGKILL"); } catch { /* đã chết */ } };
    if (signal) signal.addEventListener("abort", onAbort, { once: true });
    child.on("close", (code) => {
      if (signal) signal.removeEventListener("abort", onAbort);
      if (signal?.aborted) return reject(new Error("Đã hủy tạo chuyển động."));
      if (code !== 0 || !fs.existsSync(outAbs)) {
        return reject(new Error(`LTXV lỗi cảnh ${i + 1} (exit ${code}): ${tail.split("\n").slice(-3).join(" ")}`));
      }
      try {
        const seconds = makeBoomerang(outAbs);
        resolve({ rel: spec.outRel, seconds });
      } catch (e) {
        reject(new Error(`ffmpeg boomerang lỗi cảnh ${i + 1}: ${e.message}`));
      }
    });
    child.on("error", (e) => reject(new Error(`Không chạy được python LTXV: ${e.message}`)));
  });
}
