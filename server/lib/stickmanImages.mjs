import fs from "node:fs";
import path from "node:path";
import { generateImage } from "./composio.mjs";

// Mô tả nhân vật + phong cách cố định — nguồn chân lý duy nhất cho hình nhân vật.
// Phong cách: cartoon stickman NÉT ĐEN SẠCH trong CẢNH CÓ MÀU (giống ảnh tham chiếu
// hang lửa trại). Nhân vật giữ đồng nhất nhờ mô tả cố định này trong MỌI prompt.
export const STICKMAN_STYLE =
  "Clean 2D cartoon animation style with bold smooth black outlines and flat cartoon colors, like a modern doodle animation. " +
  "A single recurring cartoon character: a big round white head with two simple black dot eyes and a small friendly smile, " +
  "and a SOLID WHITE rounded oval/pill-shaped body — a filled bean-shaped torso with a bold black outline, NOT a single thin line — " +
  "with thin black stick arms and thin black stick legs. Always the exact same character design in every image. " +
  "Fully colored scenes with warm soft lighting and simple flat-color painted backgrounds. " +
  "Smooth clean line-art, NOT pencil sketch, NOT grayscale, vibrant but soft colors.";

// Compose the character + style description block from a Style object (data-driven).
// Mirrors the intent of STICKMAN_STYLE but built from the project's chosen Style:
// its `context` (bối cảnh chung) + each character's `prompt`. Pure.
// Falls back to the fixed STICKMAN_STYLE constant when no usable style is given,
// so the engine and its tests keep working unchanged.
export function composeStylePrompt(style) {
  if (!style) return STICKMAN_STYLE;
  const parts = [];
  const chars = Array.isArray(style.chars)
    ? style.chars.map((c) => String(c?.prompt || "").trim()).filter(Boolean)
    : [];
  if (chars.length === 1) {
    parts.push(`A single recurring cartoon character: ${chars[0]} Always the exact same character design in every image.`);
  } else if (chars.length > 1) {
    parts.push(
      `Recurring cartoon characters, always the exact same designs in every image: ` +
        chars.map((c, i) => `(${i + 1}) ${c}`).join(" ")
    );
  }
  const ctx = String(style.context || "").trim();
  if (ctx) parts.push(`Overall setting and art direction applied to every scene: ${ctx}`);
  const composed = parts.join(" ").replace(/\s+/g, " ").trim();
  return composed || STICKMAN_STYLE;
}

// Pure: prompt cho MỘT cảnh độc lập, đầy khung theo tỉ lệ video (vd 9:16).
// KHÔNG lưới, KHÔNG cắt — mỗi ảnh là một cảnh trọn vẹn nên không bao giờ lộ đường kẻ/seam.
// `style` (tuỳ chọn): Style object của dự án → mô tả nhân vật/bối cảnh; không có → STICKMAN_STYLE.
// lang: chữ xuất hiện trong ảnh phải theo NGÔN NGỮ VIDEO (en → dịch nhãn/biển sang tiếng Anh).
// feedback (tuỳ chọn): góp ý của người dùng khi TẠO LẠI ảnh — vì sao ảnh cũ sai,
// cần đổi gì — được ghép vào prompt như một yêu cầu chỉnh sửa bắt buộc, không lưu lại.
export function buildScenePrompt(scene, aspect, style, lang = "vi", feedback = "") {
  const action = String(scene?.prompt || "").replace(/\s+/g, " ").trim();
  const fix = String(feedback || "").replace(/\s+/g, " ").trim();
  const ar = aspect || "9:16";
  // Prompt cũ hardcode "vertical" → video 16:9 vẫn ra ảnh dọc kèm nền mờ hai bên.
  const orient = ar === "16:9" ? "wide horizontal (landscape)" : ar === "1:1" ? "square" : "vertical (portrait)";
  const textRule = lang === "en"
    ? "If any sign, label or text appears in the illustration, it MUST be written in natural ENGLISH — translate any non-English words from the scene description before rendering them. Keep on-image text minimal."
    : "Absolutely NO text, NO words, NO letters, NO captions, NO signs.";
  return (
    `${composeStylePrompt(style)} A single full-frame ${ar} ${orient} illustration of ONE scene only — ` +
    `NOT a grid, NO panels, NO dividing lines, NO borders, NO split screen. ` +
    `The artwork must FILL the entire ${ar} ${orient} canvas edge to edge: compose natively for ${ar}, ` +
    `do NOT draw a different aspect ratio inside the frame, NO blurred or plain side/top bars, NO letterboxing or pillarboxing. ` +
    `Keep the character and the key action CENTERED with clear margin so nothing is cut off at the edges. ` +
    `${textRule} Scene: ${action}.` +
    (fix ? ` The previous image was rejected — you MUST apply this correction from the user: ${fix}.` : "")
  ).replace(/\s+/g, " ").trim();
}

// Tên file có stamp để URL luôn mới sau mỗi lần sinh -> tránh trình duyệt cache ảnh cũ.
const stampName = (i, stamp) => `scene_${i + 1}_${stamp}.png`;

// Sinh ảnh cho TỪNG cảnh riêng biệt (mỗi ảnh 9:16 đầy khung, sạch, không seam).
// Trước đây dùng 1 storyboard lưới rồi cắt -> lộ đường kẻ + dính panel bên cạnh. Bỏ hẳn.
// Chạy song song theo lô (CONC ảnh cùng lúc) để nhiều cảnh không quá lâu.
// Chọn danh sách chỉ số cảnh cần sinh: có `indices` → lọc hợp lệ + khử trùng (giữ thứ tự);
// không → tất cả. Pure để test được.
export function selectSceneIndices(count, indices) {
  if (Array.isArray(indices) && indices.length) {
    return [...new Set(indices)].filter((i) => Number.isInteger(i) && i >= 0 && i < count);
  }
  return Array.from({ length: count }, (_, i) => i);
}

// `indices`: nếu truyền (mảng chỉ số cảnh) thì CHỈ sinh những cảnh đó; không thì sinh tất cả.
// `feedback`: góp ý một lần khi TẠO LẠI hàng loạt — áp cho mọi cảnh được chọn, không lưu.
// `genFn`: hàm sinh ảnh (mặc định generateImage) — tiêm được để test không gọi mạng.
// Luôn dùng chỉ số cảnh THẬT cho tên file để sinh subset không đè/nhầm file của cảnh khác.
export async function genSceneImages({ scenes, dir, relBase, aspect, key, url, signal, onProgress, indices, style, lang, feedback, genFn = generateImage }) {
  fs.mkdirSync(dir, { recursive: true });
  const errors = [];
  const list = selectSceneIndices(scenes.length, indices);
  const n = list.length;
  const stamp = Date.now().toString(36);
  const CONC = 3;
  let done = 0;
  for (let start = 0; start < n; start += CONC) {
    if (signal?.aborted) break;
    const batch = [];
    for (let k = start; k < Math.min(start + CONC, n); k++) {
      const i = list[k];
      batch.push((async () => {
        const name = stampName(i, stamp);
        const r = await genFn(buildScenePrompt(scenes[i], aspect, style, lang, feedback), path.join(dir, name), {
          aspect_ratio: aspect || "9:16", image_size: "2K", key, url, signal,
        });
        if (r.ok) scenes[i].image = `${relBase}/${name}`;
        else errors.push(`cảnh ${i + 1}: ${r.error}`);
        done++;
        onProgress?.(`Đã tạo ${done}/${n} cảnh…`);
      })());
    }
    await Promise.all(batch);
  }
  return { scenes, errors };
}

// Tạo lại ảnh cho MỘT cảnh (regenerate), có thể kèm prompt sửa. Trả { ok, image?, error? }.
export async function genOneSceneImage({ scene, dir, relBase, index, aspect, key, url, signal, style, lang, feedback }) {
  fs.mkdirSync(dir, { recursive: true });
  const name = stampName(index, Date.now().toString(36));
  const r = await generateImage(buildScenePrompt(scene, aspect, style, lang, feedback), path.join(dir, name), {
    aspect_ratio: aspect || "9:16", image_size: "2K", key, url, signal,
  });
  if (r.ok) { scene.image = `${relBase}/${name}`; return { ok: true, image: scene.image }; }
  return { ok: false, error: r.error };
}
