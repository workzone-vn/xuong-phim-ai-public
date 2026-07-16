// Nguồn chân lý cho thư viện SFX: generator, server và GUI đều đọc file này.
export const SFX_LIBRARY = {
  transition: [
    { file: "sfx/whoosh-soft.mp3", label: "Whoosh nhẹ" },
    { file: "sfx/whoosh-air.mp3", label: "Whoosh airy" },
    { file: "sfx/swish-sharp.mp3", label: "Swish sắc" },
    { file: "sfx/sparkle-up.mp3", label: "Sparkle (lấp lánh)" },
    { file: "sfx/pop.mp3", label: "Pop" },
    { file: "sfx/riser.mp3", label: "Riser (vút lên)" },
    { file: "sfx/click.mp3", label: "Click" },
    { file: "sfx/soft-tick.mp3", label: "Tick nhẹ" },
  ],
  impact: [
    { file: "sfx/impact-soft.mp3", label: "Impact nhẹ" },
    { file: "sfx/chime.mp3", label: "Chime (chuông êm)" },
    { file: "sfx/shimmer.mp3", label: "Shimmer (lung linh)" },
    { file: "sfx/boom.mp3", label: "Boom" },
    { file: "sfx/ding.mp3", label: "Ding (chuông)" },
    { file: "sfx/thud.mp3", label: "Thud" },
    { file: "sfx/hit.mp3", label: "Hit" },
  ],
};
export const DEFAULT_TRANSITION = "sfx/whoosh-soft.mp3";
export const DEFAULT_IMPACT = "sfx/ding.mp3";

// Chế độ "đa dạng": xoay vòng nhiều tiếng chuyển cảnh trong cùng 1 video cho đỡ đơn điệu.
export const VARIED_TRANSITION = "__varied__";
// "Không có": tắt riêng tiếng whoosh chuyển cảnh (ding CTA vẫn giữ, khác với sfx_mode="off" tắt hết).
export const NO_TRANSITION = "__none__";
export const VARIED_SET = [
  "sfx/whoosh-soft.mp3", "sfx/whoosh-air.mp3", "sfx/swish-sharp.mp3",
  "sfx/sparkle-up.mp3", "sfx/pop.mp3", "sfx/soft-tick.mp3",
];
// Tiếng chuyển cảnh cho lần phát thứ i (xoay vòng nếu chọn "đa dạng"; null nếu "không có").
export function transitionFileAt(sfxTransition, i) {
  if (sfxTransition === NO_TRANSITION) return null;
  if (sfxTransition === VARIED_TRANSITION) return VARIED_SET[((i % VARIED_SET.length) + VARIED_SET.length) % VARIED_SET.length];
  return sfxTransition || DEFAULT_TRANSITION;
}

export const SFX_FILES = [...SFX_LIBRARY.transition, ...SFX_LIBRARY.impact].map((x) => x.file);
export function isTransition(file) { return SFX_LIBRARY.transition.some((x) => x.file === file); }
export function isImpact(file) { return SFX_LIBRARY.impact.some((x) => x.file === file); }
