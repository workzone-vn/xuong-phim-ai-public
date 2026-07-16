import { AbsoluteFill, Img, spring, interpolate, staticFile } from "remotion";
import type { Caption } from "./types";

type Props = {
  captions: Caption[];
  stickerSpecs?: (string | null)[] | null;
  stickersOn?: boolean;
  frame: number;
  fps: number;
  width: number;
  height: number;
  endCardStart: number;
  // Kiểu đặt (ưu tiên theo thứ tự):
  //  • centerBottom → GIỮA ngang, MÉP DƯỚI cách đáy `centerBottom` (đặt vào khoảng trống
  //    giữa khối stat/headline và phụ đề — tránh đè chữ lớn ở Kinetic).
  //  • centerTop    → GIỮA ngang, mép trên ở centerTop (ngay dưới icon).
  //  • mặc định     → góc dưới-phải, phía trên dải phụ đề (captionBottom).
  centerTop?: number;
  centerBottom?: number;
  captionBottom?: number;
  sizeFactor?: number;
};

// Overlay sticker mascot theo từng cảnh (pop-in). Chỉ hiện ở cảnh active có sticker được gán.
export const StickerOverlay: React.FC<Props> = ({
  captions, stickerSpecs, stickersOn, frame, fps, width, height, endCardStart, centerTop, centerBottom, captionBottom, sizeFactor,
}) => {
  if (!stickersOn || !Array.isArray(stickerSpecs) || frame >= endCardStart) return null;
  const t = frame / fps;
  const idx = captions.findIndex((c) => t >= c.t[0] && t < c.t[1]);
  if (idx < 0) return null;
  const src = stickerSpecs[idx];
  if (!src) return null;

  const minDim = Math.min(width, height);
  const local = frame - captions[idx].t[0] * fps;
  const enter = spring({ fps, frame: local, config: { damping: 11, stiffness: 140, mass: 0.7 } });
  const total = (captions[idx].t[1] - captions[idx].t[0]) * fps;
  const exit = interpolate(local, [total - 8, total], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const opacity = Math.min(1, enter * 1.2) * exit;
  const scale = interpolate(enter, [0, 1], [0.5, 1]);
  const tilt = interpolate(enter, [0, 1], [-8, 0]);
  const w = Math.round(minDim * (sizeFactor ?? (centerTop != null || centerBottom != null ? 0.2 : 0.26)));

  const img = (
    <Img
      src={staticFile(src)}
      style={{
        width: w, height: "auto",
        opacity, transform: `scale(${scale}) rotate(${tilt}deg)`,
        filter: "drop-shadow(0 8px 18px rgba(0,0,0,0.55))",
      }}
    />
  );

  if (centerBottom != null) {
    return (
      <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: centerBottom }}>
        {img}
      </AbsoluteFill>
    );
  }
  if (centerTop != null) {
    return (
      <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: centerTop }}>
        {img}
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{
      justifyContent: "flex-end", alignItems: "flex-end",
      paddingRight: Math.round(width * 0.06),
      paddingBottom: (captionBottom ?? 0) + Math.round(minDim * 0.26),
    }}>
      {img}
    </AbsoluteFill>
  );
};
