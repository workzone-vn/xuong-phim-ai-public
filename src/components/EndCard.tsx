import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring } from "remotion";
import { Logo } from "./Logo";
import { BRAND } from "../brand/tokens";

// Co cỡ chữ CTA theo độ dài để câu dài vẫn nằm gọn (tối đa 2 dòng) trong vùng an toàn.
function ctaFontScale(len: number): number {
  if (len <= 16) return 1;
  if (len <= 24) return 0.82;
  if (len <= 34) return 0.66;
  if (len <= 44) return 0.56;
  return 0.48;
}

export const EndCard: React.FC<{ ctaText?: string; subText?: string }> = ({
  ctaText = "Đặt lịch tư vấn miễn phí →",
  subText = "workzone.vn · 30 phút Google Meet",
}) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const portrait = height >= width;
  const minDim = Math.min(width, height);

  // Bề rộng nội dung tối đa: tôn trọng vùng an toàn ở khung dọc, rộng hơn ở khung ngang.
  const contentWidth = Math.round(width * (portrait ? BRAND.safeZone.contentWidth : 0.7));
  const logoWidth = Math.round(Math.min(contentWidth * 0.9, minDim * 0.66));

  const logoSpring = spring({ fps, frame, config: { damping: 14, stiffness: 70 } });
  const logoScale = interpolate(logoSpring, [0, 1], [0.85, 1]);
  const underlineWidth = interpolate(frame, [10, 60], [0, logoWidth], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const ctaOpacity = interpolate(frame, [30, 55], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const subOpacity = interpolate(frame, [50, 75], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const ctaFont = Math.round(minDim * (portrait ? 0.062 : 0.05) * ctaFontScale(ctaText.length));
  const subFont = Math.round(minDim * (portrait ? 0.03 : 0.026));

  return (
    <AbsoluteFill
      style={{
        background: BRAND.gradients.endCard,
        justifyContent: "center",
        alignItems: "center",
        flexDirection: "column",
        gap: Math.round(minDim * 0.035),
        padding: `0 ${Math.round((width - contentWidth) / 2)}px`,
      }}
    >
      <div style={{ transform: `scale(${logoScale})` }}>
        <Logo width={logoWidth} />
      </div>
      <div
        style={{
          width: underlineWidth,
          height: 3,
          background: BRAND.gradients.underline,
          boxShadow: `0 0 20px ${BRAND.cyan.glow}`,
        }}
      />
      <div
        style={{
          fontFamily: BRAND.font,
          fontWeight: 700,
          fontSize: ctaFont,
          lineHeight: 1.18,
          color: BRAND.text.strong,
          letterSpacing: -0.5,
          opacity: ctaOpacity,
          textAlign: "center",
          marginTop: Math.round(minDim * 0.02),
          maxWidth: contentWidth,
          // Tối đa 2 dòng; câu quá dài bị cắt bằng "…" thay vì tràn màn hình.
          display: "-webkit-box",
          WebkitLineClamp: 2,
          WebkitBoxOrient: "vertical",
          overflow: "hidden",
          wordBreak: "break-word",
        }}
      >
        {ctaText}
      </div>
      <div
        style={{
          fontFamily: BRAND.font,
          fontWeight: 400,
          fontSize: subFont,
          color: BRAND.text.muted,
          opacity: subOpacity,
          letterSpacing: 0.5,
          textAlign: "center",
          maxWidth: contentWidth,
        }}
      >
        {subText}
      </div>
    </AbsoluteFill>
  );
};
