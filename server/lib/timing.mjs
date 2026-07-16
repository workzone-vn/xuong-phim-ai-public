// Độ dài outro (end-card) tính theo độ dài giọng đọc CTA. Không có giọng → 4s.
export const OUTRO_BASE_SEC = 4;
export const OUTRO_PAD_SEC = 0.8;
// Khoảng lặng TRƯỚC khi đọc CTA, để giọng bài đọc và giọng CTA không dính sát nhau.
// Đồng bộ với CTA_LEAD_SEC trong các template (Kinetic/Generic Subtitle).
export const CTA_LEAD_SEC = 0.5;

export function ctaDurationFromAudioSec(audioSec) {
  if (!(audioSec > 0)) return OUTRO_BASE_SEC;
  return Math.max(OUTRO_BASE_SEC, CTA_LEAD_SEC + audioSec + OUTRO_PAD_SEC);
}
