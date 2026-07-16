import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { PIPELINE_ROOT } from "./env.mjs";

const THUMB_DIR = path.join(PIPELINE_ROOT, "public", "thumbs");
const OUT_DIR = path.join(PIPELINE_ROOT, "out");

// Trả đường dẫn jpg thumbnail (trích từ mp4 đã render), null nếu chưa có video.
export function ensureThumb(id) {
  if (!/^wz_tiktok_\d+$/.test(id)) return null;
  const mp4 = path.join(OUT_DIR, `${id}.mp4`);
  if (!fs.existsSync(mp4)) return null;
  fs.mkdirSync(THUMB_DIR, { recursive: true });
  const thumb = path.join(THUMB_DIR, `${id}.jpg`);
  const fresh = fs.existsSync(thumb) && fs.statSync(thumb).mtimeMs >= fs.statSync(mp4).mtimeMs;
  if (!fresh) {
    execFileSync("ffmpeg", ["-y", "-ss", "0.5", "-i", mp4, "-frames:v", "1", "-vf", "scale=360:-1", thumb],
      { stdio: ["ignore", "ignore", "pipe"] });
  }
  return thumb;
}
