import { AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig, spring, interpolate } from "remotion";
import { BRAND } from "../brand/tokens";

// Theme end-card theo Style ảnh của dự án (data/styles.json → style.endcard, truyền qua
// prop endcard_theme). Thiếu field nào thì rơi về mặc định doodle (Sticky Man).
export type EndcardTheme = {
  bg?: string;      // nền thẻ CTA
  border?: string;  // màu viền (và đuôi bong bóng)
  text?: string;    // màu chữ CTA / brand text
  subtext?: string; // màu dòng phụ
  shadow?: string;  // box-shadow của thẻ
};
const DOODLE: Required<EndcardTheme> = {
  bg: "#fffdf7", border: "#161616", text: "#161616", subtext: "#6a6154",
  shadow: "0 16px 0 rgba(0,0,0,0.16)",
};

// End-card kiểu stickman: nền là cảnh cuối (nhân vật) + BONG BÓNG THOẠI cartoon
// (viền đen dày, bo tròn, có đuôi) chứa brand của CTA (logo > text; trống thì ẩn)
// + CTA. Nhân vật "nói" CTA. Có theme → cùng bố cục nhưng màu theo style.
export const StickmanEndCard: React.FC<{ ctaText?: string; subText?: string; bgImage?: string | null; brandText?: string | null; brandLogoPath?: string | null; theme?: EndcardTheme | null }> = ({ ctaText, subText, bgImage, brandText, brandLogoPath, theme }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const min = Math.min(width, height);
  const th = { ...DOODLE, ...(theme || {}) };

  const pop = spring({ fps, frame, config: { damping: 12, stiffness: 130, mass: 0.7 } });
  const scale = interpolate(pop, [0, 1], [0.6, 1]);
  const wob = Math.sin(frame * 0.11) * 0.8; // lắc nhẹ như vẽ tay

  const border = Math.max(4, Math.round(min * 0.007));
  const tail = Math.round(min * 0.05);

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      {bgImage ? (
        <Img src={staticFile(bgImage)} style={{ width: "100%", height: "100%", objectFit: "cover", transform: "scale(1.08)", filter: "saturate(1.05)" }} />
      ) : (
        <AbsoluteFill style={{ background: "linear-gradient(160deg,#ffd9a8,#ff9e6b)" }} />
      )}
      {/* làm dịu nền để bong bóng nổi bật */}
      <AbsoluteFill style={{ background: "rgba(18,14,8,0.3)" }} />

      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: Math.round(width * 0.07) }}>
        <div style={{ transform: `scale(${scale}) rotate(${-1.6 + wob}deg)`, transformOrigin: "center bottom", position: "relative", maxWidth: width * 0.86 }}>
          {/* bong bóng thoại */}
          <div style={{
            background: th.bg, border: `${border}px solid ${th.border}`, borderRadius: Math.round(min * 0.055),
            padding: `${Math.round(min * 0.055)}px ${Math.round(min * 0.065)}px`, boxShadow: th.shadow,
            display: "flex", flexDirection: "column", alignItems: "center", gap: Math.round(min * 0.028),
          }}>
            {(brandLogoPath || brandText) ? (
              <div style={{ fontFamily: BRAND.font, fontWeight: 900, fontSize: Math.round(min * 0.075), letterSpacing: -1.2, display: "flex", alignItems: "center", gap: Math.round(min * 0.012), lineHeight: 1 }}>
                {brandLogoPath ? (
                  // Có theme (thẻ tối) → kê logo lên chip trắng bo góc để logo nền sáng luôn đọc được.
                  <div style={theme ? { background: "#fff", borderRadius: Math.round(min * 0.02), padding: `${Math.round(min * 0.012)}px ${Math.round(min * 0.02)}px` } : undefined}>
                    <Img src={staticFile(brandLogoPath)} style={{ height: Math.round(min * 0.11), maxWidth: Math.round(min * 0.6), objectFit: "contain", display: "block" }} />
                  </div>
                ) : (
                  <span style={{ color: th.text }}>{brandText}</span>
                )}
              </div>
            ) : null}
            <div style={{ fontFamily: BRAND.font, fontWeight: 800, fontSize: Math.round(min * 0.056), color: th.text, textAlign: "center", letterSpacing: -0.5, lineHeight: 1.15 }}>
              {ctaText || "Đặt lịch tư vấn miễn phí"}
            </div>
            {subText ? (
              <div style={{ fontFamily: BRAND.font, fontWeight: 600, fontSize: Math.round(min * 0.036), color: th.subtext, textAlign: "center" }}>{subText}</div>
            ) : null}
          </div>
          {/* đuôi bong bóng (viền + ruột cùng màu thẻ) trỏ xuống nhân vật */}
          <div style={{ position: "absolute", left: "34%", bottom: -tail, width: 0, height: 0, borderLeft: `${tail}px solid transparent`, borderRight: `${tail}px solid transparent`, borderTop: `${tail}px solid ${th.border}` }} />
          <div style={{ position: "absolute", left: "34%", bottom: -tail + border * 1.4, width: 0, height: 0, borderLeft: `${tail - border}px solid transparent`, borderRight: `${tail - border}px solid transparent`, borderTop: `${tail - border}px solid ${th.bg}` }} />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
