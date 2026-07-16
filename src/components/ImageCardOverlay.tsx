import { AbsoluteFill, Img, spring, interpolate, staticFile } from "remotion";
import { resolveImageWindows } from "../../shared/images.mjs";
import { BRAND } from "../brand/tokens";
import type { Caption } from "./types";

export type ImageAsset = { id: string; file: string; w: number; h: number; name?: string };
export type ImageSpec = { imageId: string; captionIndex: number };

type Props = {
  captions: Caption[];
  images?: ImageAsset[] | null;
  imageSpecs?: ImageSpec[] | null;
  frame: number;
  fps: number;
  width: number;
  height: number;
  endCardStart: number;     // frame
  captionBottom?: number;   // px chiều cao dải phụ đề (để không đè lên)
  // Đặt thủ công (spatial_flow): tâm ngang + tỉ lệ tâm dọc + cỡ tối đa (vùng an toàn).
  centerXPx?: number;
  centerYRatio?: number;
  maxWidthPx?: number;
  maxHeightPx?: number;
};

export const ImageCardOverlay: React.FC<Props> = ({
  captions, images, imageSpecs, frame, fps, width, height, endCardStart, captionBottom,
  centerXPx, centerYRatio, maxWidthPx, maxHeightPx,
}) => {
  if (!Array.isArray(images) || !images.length || !Array.isArray(imageSpecs) || !imageSpecs.length) return null;
  if (frame >= endCardStart) return null;
  const windows = resolveImageWindows(captions, imageSpecs, images, { minSec: 3, endSec: endCardStart / fps });
  const t = frame / fps;
  const win = windows.find((w: { from: number; to: number }) => t >= w.from && t < w.to);
  if (!win) return null;

  const local = frame - Math.round(win.from * fps);
  const totalF = Math.round((win.to - win.from) * fps);
  const enter = spring({ fps, frame: local, config: { damping: 14, stiffness: 130, mass: 0.8 } });
  const exit = interpolate(local, [totalF - 8, totalF], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const opacity = Math.min(1, enter * 1.2) * exit;
  const scale = interpolate(enter, [0, 1], [0.86, 1]);

  const maxW = maxWidthPx ?? Math.round(width * 0.82);
  const maxH = maxHeightPx ?? Math.round(height * 0.46);

  const card = (
    <div style={{
      maxWidth: maxW, maxHeight: maxH,
      borderRadius: 18, overflow: "hidden",
      border: `3px solid ${BRAND.cyan.primary}`,
      boxShadow: "0 18px 50px rgba(0,0,0,0.6)",
      background: "rgba(6,12,31,0.6)",
    }}>
      <Img src={staticFile(win.file)} style={{ display: "block", maxWidth: maxW, maxHeight: maxH, width: "auto", height: "auto", objectFit: "contain" }} />
    </div>
  );

  // Đặt thủ công theo tâm (spatial_flow) — né cột nút phải + dải dưới.
  if (centerXPx != null) {
    return (
      <AbsoluteFill style={{ pointerEvents: "none" }}>
        <div style={{ position: "absolute", left: centerXPx, top: Math.round((centerYRatio ?? 0.5) * height), transform: `translate(-50%, -50%) scale(${scale})`, opacity }}>
          {card}
        </div>
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", paddingBottom: (captionBottom ?? 0) + Math.round(height * 0.06) }}>
      <div style={{ opacity, transform: `scale(${scale})` }}>{card}</div>
    </AbsoluteFill>
  );
};
