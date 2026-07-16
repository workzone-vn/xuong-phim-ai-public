import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { PIPELINE_ROOT, remotionSpawnArgs } from "./env.mjs";
import { stripEmoji } from "../../shared/captions.mjs";

const THUMB_DIR = path.join(PIPELINE_ROOT, "public", "thumbs");
const ACCENT_HEX = { cyan: "#6cc4ff", gold: "#ffe6a8", green: "#5dd17b", purple: "#a880ff", orange: "#ffaa6c" };

// Làm sạch tiêu đề cho ảnh bìa: bỏ emoji, KHÔNG dùng gạch ngang dài (— –), và bớt
// "AI slop" — nếu tiêu đề có mệnh đề hype sau dấu gạch dài thì chỉ giữ ý chính trước
// đó; bỏ dấu chấm than/hỏi cuối.
export function cleanCoverHook(title) {
  let t = stripEmoji(String(title || "")).trim();
  const parts = t.split(/\s*[—–]\s*/);
  // Có gạch dài + vế đầu đủ dài → bỏ vế hype phía sau; nếu không thì thay gạch bằng " · ".
  if (parts.length > 1 && parts[0].trim().length >= 12) t = parts[0].trim();
  else t = parts.join(" · ");
  t = t.replace(/\s*[!?]+\s*$/g, "").replace(/\s{2,}/g, " ").trim();
  return t || "Work Zone";
}

// Chọn nội dung cover từ script: hook = tiêu đề đã làm sạch, accent từ cảnh đầu, mascot nếu có.
export function coverArgsFor(s) {
  const hook = cleanCoverHook(s.title);
  const accent = ACCENT_HEX[s.scene_specs?.[0]?.accent] || null;
  // Brand theo CTA của script (trống → CoverCard tự ẩn pill).
  const brand = { brandText: s.brand_text ?? null, brandLogoPath: s.brand_logo ?? null };
  // Stickman: dùng ảnh cảnh làm nền bìa để đúng phong cách template (thay vì bìa brand tối).
  if (s.template === "stickman") {
    const bgImage = (Array.isArray(s.scenes) ? s.scenes : []).map((sc) => sc && sc.image).find(Boolean) || null;
    if (bgImage) return { hook, accent, bgImage, ...brand };
  }
  const sticker = (s.sticker_specs || []).find(Boolean) || "assets/stickers/wz_confident.png";
  return { hook, accent, sticker, ...brand };
}

// Render ảnh bìa bằng Remotion still. Trả URL phục vụ qua /public. Throw nếu lỗi.
// wide=true → bản 16:9 (1280×720) cho thumbnail YouTube; mặc định 9:16 (TikTok).
export function renderCover(id, args, { wide = false } = {}) {
  if (!/^wz_tiktok_\d+$/.test(id)) throw new Error("id không hợp lệ");
  fs.mkdirSync(THUMB_DIR, { recursive: true });
  const outRel = `public/thumbs/${id}-cover${wide ? "-wide" : ""}.jpg`;
  const out = path.join(PIPELINE_ROOT, outRel);
  const comp = wide ? "cover-wide" : "cover";
  const { cmd, args: a, options } = remotionSpawnArgs(["still", comp, out, "--props", JSON.stringify(args)]);
  execFileSync(cmd, a, { ...options, stdio: ["ignore", "ignore", "pipe"] });
  return `/${outRel}`;
}
