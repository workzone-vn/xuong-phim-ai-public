// Thumbnail YouTube tối ưu CTR cho video dài — dựa trên các nguyên tắc đã kiểm chứng:
// chữ ≤4 từ (+30% CTR), nhân vật biểu cảm mạnh (+20-35%), 1 tiêu điểm/tối giản (+18%),
// tương phản cao, đọc được ở cỡ mobile (~168px), né góc dưới-phải (badge thời lượng).
// Ảnh nền do AI sinh RIÊNG cho thumbnail (không tái dùng ảnh cảnh), chữ do Remotion vẽ đè.
import { stripEmoji } from "../../shared/captions.mjs";
import { composeStylePrompt } from "./stickmanImages.mjs";

// Fallback không cần AI: rút tiêu đề còn ≤4 từ đầu, IN HOA.
export function fallbackThumbHook(title) {
  const words = stripEmoji(String(title || "")).replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const hook = words.slice(0, 4).join(" ").replace(/[!?.,:;]+$/, "").trim();
  return (hook || "WORK ZONE").toUpperCase();
}

// Lấy hook từ output Claude ({"hook":"..."}), kẹp ≤4 từ + IN HOA; hỏng → fallback.
export function parseThumbHook(out, fallback) {
  const m = String(out || "").match(/\{[\s\S]*?\}/);
  if (m) {
    try {
      const hook = stripEmoji(String(JSON.parse(m[0]).hook || "")).replace(/\s+/g, " ").trim();
      if (hook) return hook.split(" ").slice(0, 4).join(" ").toUpperCase();
    } catch { /* rơi xuống fallback */ }
  }
  return fallback;
}

// Prompt cho Claude viết hook chữ trên thumbnail (KHÁC tiêu đề — bổ trợ, không lặp lại).
export function buildThumbHookPrompt(title, voiceover, lang = "vi") {
  const langLine = lang === "en" ? "TIẾNG ANH (English)" : "tiếng Việt";
  return `Bạn viết CHỮ IN TRÊN THUMBNAIL YouTube (không phải tiêu đề video).
Quy tắc thumbnail CTR cao: chỉ 2-4 từ, gây tò mò/cảm xúc mạnh, đọc được trong 1 giây,
BỔ TRỢ cho tiêu đề chứ KHÔNG lặp nguyên văn tiêu đề (người xem thấy cả hai cạnh nhau).
Viết bằng ${langLine}, không emoji, không dấu chấm than chồng.
Trả về DUY NHẤT JSON: {"hook":"..."} — KHÔNG markdown, KHÔNG giải thích.
Tiêu đề video: ${title || "(không có)"}
Nội dung video:
${String(voiceover || "").slice(0, 3000)}`;
}

// Prompt cho AI sinh ẢNH NỀN thumbnail (16:9, không chữ — chữ do Remotion vẽ đè bên trái).
export function buildThumbImagePrompt({ title, scene, style, lang = "vi" } = {}) {
  const subject = String(scene?.prompt || title || "").replace(/\s+/g, " ").trim();
  return (
    `${composeStylePrompt(style)} ` +
    `A single full-frame 16:9 wide YouTube thumbnail illustration — NOT a grid, NO panels, NO borders. ` +
    `Composition rules for maximum click-through: ONE single main character only, drawn LARGE in frame ` +
    `(close-up, upper body or face filling most of the height) with an EXAGGERATED, highly expressive ` +
    `emotion (shocked / amazed / worried eyes wide open) clearly readable even at 168px wide. ` +
    `Place the character and key object on the RIGHT two-thirds of the frame, keep the LEFT third ` +
    `simple and uncluttered (bold text will be overlaid there), and keep the bottom-right corner clear. ` +
    `Very high contrast between subject and background, bold simple shapes, strong saturated accent colors, ` +
    `minimal clean background with a soft vignette, single clear focal point, no clutter. ` +
    `Absolutely NO text, no words, no letters, no captions, no logos in the image. ` +
    `Scene to depict: ${subject}.`
  ).replace(/\s+/g, " ").trim();
}
