import { Fragment } from "react";
import { BRAND } from "../brand/tokens";
import type { Caption } from "./types";

// Phụ đề karaoke: từ đã đọc = sáng, từ đang đọc = bật màu accent + nhảy lên, từ
// chưa tới = mờ. Nếu caption không có mốc từng từ thì chia đều theo độ dài chữ để
// vẫn highlight tuần tự.
export const Karaoke: React.FC<{ caption: Caption; t: number; accent: string }> = ({ caption, t, accent }) => {
  const words = caption.words && caption.words.length
    ? caption.words
    : evenWords(caption);
  return (
    <span style={{ display: "inline" }}>
      {words.map((w, i) => {
        const done = t >= w.t[1];
        const current = t >= w.t[0] && t < w.t[1];
        const color = current ? accent : done ? BRAND.text.strong : "rgba(255,255,255,0.4)";
        // Khoảng trắng phải là text-node RIÊNG ngoài span inline-block, nếu để bên
        // trong sẽ bị thu gọn và các từ dính vào nhau.
        return (
          <Fragment key={i}>
            <span
              style={{
                color,
                fontWeight: current ? 800 : 700,
                display: "inline-block",
                transform: current ? "translateY(-3px) scale(1.06)" : "none",
                transition: "transform .08s, color .08s",
                textShadow: current ? `0 0 22px ${accent}aa` : undefined,
              }}
            >
              {w.text}
            </span>
            {i < words.length - 1 ? " " : ""}
          </Fragment>
        );
      })}
    </span>
  );
};

function evenWords(caption: Caption) {
  const parts = caption.text.split(/\s+/).filter(Boolean);
  const [a, b] = caption.t;
  const span = (b - a) / Math.max(1, parts.length);
  return parts.map((text, i) => ({ t: [a + i * span, a + (i + 1) * span] as [number, number], text }));
}
