import { AbsoluteFill, Img, useVideoConfig, staticFile } from "remotion";
import { BRAND } from "../brand/tokens";
import { Logo } from "../components/Logo";
import { StickmanWordmark } from "../components/StickmanWordmark";
import { SceneBg } from "../components/SceneBg";
import "../components/FontLoader";

type Props = {
  hook?: string;
  accent?: string | null;
  sticker?: string | null;
  bgImage?: string | null; // stickman: dùng ảnh cảnh làm nền bìa (đúng phong cách template)
  brandText?: string | null;     // brand của CTA — trống thì không hiện pill
  brandLogoPath?: string | null;
  // Thumbnail YouTube video dài (CTR-first): chữ ≤4 từ IN HOA cực to bên TRÁI trên nền
  // gradient tối, chủ thể ảnh lệch phải, né góc dưới-phải (badge thời lượng của YouTube).
  thumb?: boolean;
};

// Ảnh bìa (cover) cho feed — render still bằng `remotion still cover`.
// Chữ hook to ở giữa, mascot góc dưới, brand ở dưới cùng.
export const CoverCard: React.FC<Props> = ({ hook, accent, sticker, bgImage, brandText, brandLogoPath, thumb }) => {
  const { width, height } = useVideoConfig();
  const minDim = Math.min(width, height);
  const ac = accent || BRAND.cyan.primary;
  const text = (hook || "").trim() || "Work Zone";
  // Cỡ chữ co theo độ dài hook để luôn vừa khung.
  const fs = Math.round(minDim * (text.length > 60 ? 0.066 : text.length > 36 ? 0.082 : 0.1));

  // Thumbnail YouTube video dài: chữ IN HOA cực to khối TRÁI (đọc được ở ~168px),
  // gradient tối chỉ phủ bên trái để chủ thể bên phải giữ nguyên tương phản.
  if (thumb && bgImage) {
    const t = text.toUpperCase();
    const tfs = Math.round(height * (t.length > 22 ? 0.13 : t.length > 13 ? 0.155 : 0.19));
    return (
      <AbsoluteFill style={{ background: "#0b0d14", overflow: "hidden" }}>
        <Img src={staticFile(bgImage)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        {/* Gradient tối từ trái để chữ nổi — không phủ tối toàn ảnh */}
        <AbsoluteFill style={{ background: "linear-gradient(90deg, rgba(5,7,12,0.88) 0%, rgba(5,7,12,0.55) 34%, rgba(5,7,12,0) 58%)" }} />
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "flex-start", padding: `${Math.round(height * 0.06)}px ${Math.round(width * 0.045)}px` }}>
          <div style={{ maxWidth: Math.round(width * 0.56), display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
            <div style={{ fontFamily: BRAND.font, fontWeight: 900, fontSize: tfs, color: "#fff", textAlign: "left", lineHeight: 1.04, letterSpacing: -1.5, textShadow: "0 4px 0 rgba(0,0,0,0.85), 0 10px 34px rgba(0,0,0,0.9)", WebkitTextStroke: `${Math.max(2, Math.round(height * 0.006))}px rgba(0,0,0,0.9)` } as React.CSSProperties}>{t}</div>
            <div style={{ width: Math.round(width * 0.15), height: Math.max(8, Math.round(height * 0.016)), background: ac, borderRadius: 6, marginTop: Math.round(height * 0.035), boxShadow: `0 0 24px ${ac}` }} />
          </div>
        </AbsoluteFill>
        {/* Brand nhỏ góc TRÊN-trái (góc dưới-phải bị badge thời lượng của YouTube đè) */}
        {(brandText || brandLogoPath) ? (
          <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "flex-start", padding: `${Math.round(height * 0.045)}px ${Math.round(width * 0.045)}px` }}>
            <StickmanWordmark width={Math.round(width * 0.17)} text={brandText} logoPath={brandLogoPath} />
          </AbsoluteFill>
        ) : null}
      </AbsoluteFill>
    );
  }

  // Bìa kiểu STICKMAN: nền là ảnh cảnh (cartoon có màu) + tiêu đề trên + logo dưới.
  if (bgImage) {
    return (
      <AbsoluteFill style={{ background: BRAND.gradients.bgMain, overflow: "hidden" }}>
        <Img src={staticFile(bgImage)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        {/* Làm tối nhẹ toàn ảnh để chữ luôn đọc được */}
        <AbsoluteFill style={{ background: "rgba(0,0,0,0.3)" }} />
        {/* Tiêu đề CĂN GIỮA theo chiều dọc, trên một tấm nền mờ để nổi bật */}
        <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: `0 ${Math.round(width * 0.06)}px` }}>
          <div style={{ background: "rgba(8,10,18,0.5)", backdropFilter: "blur(3px)", borderRadius: Math.round(minDim * 0.045), padding: `${Math.round(minDim * 0.06)}px ${Math.round(minDim * 0.06)}px`, display: "flex", flexDirection: "column", alignItems: "center", maxWidth: Math.round(width * 0.9) }}>
            <div style={{ fontFamily: BRAND.font, fontWeight: 900, fontSize: fs, color: "#fff", textAlign: "center", lineHeight: 1.12, letterSpacing: -1, textShadow: "0 3px 16px rgba(0,0,0,0.9), 0 0 3px rgba(0,0,0,0.95)" }}>{text}</div>
            <div style={{ width: Math.round(minDim * 0.22), height: 8, background: ac, borderRadius: 5, marginTop: Math.round(minDim * 0.035), boxShadow: `0 0 20px ${ac}` }} />
            {/* Watermark ngay dưới tiêu đề — theo brand của CTA, trống thì tự ẩn */}
            {(brandText || brandLogoPath) ? (
              <div style={{ marginTop: Math.round(minDim * 0.05) }}><StickmanWordmark width={Math.round(width * 0.42)} text={brandText} logoPath={brandLogoPath} /></div>
            ) : null}
          </div>
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  return (
    <AbsoluteFill style={{ background: BRAND.gradients.bgMain, overflow: "hidden" }}>
      <SceneBg name="network" accent={ac} frame={0} width={width} height={height} />

      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", padding: `0 ${Math.round(width * 0.08)}px` }}>
        <div style={{
          fontFamily: BRAND.font, fontWeight: 800, fontSize: fs, color: BRAND.text.strong,
          textAlign: "center", lineHeight: 1.12, letterSpacing: -1,
          textShadow: "0 6px 36px rgba(0,0,0,0.65)", maxWidth: Math.round(width * 0.86),
        }}>{text}</div>
        <div style={{ width: Math.round(minDim * 0.2), height: 7, background: ac, borderRadius: 4, marginTop: Math.round(minDim * 0.045), boxShadow: `0 0 24px ${ac}` }} />
      </AbsoluteFill>

      {sticker ? (
        <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "flex-end", padding: Math.round(width * 0.05), paddingBottom: Math.round(height * 0.12) }}>
          <Img src={staticFile(sticker)} style={{ width: Math.round(minDim * 0.32), filter: "drop-shadow(0 8px 18px rgba(0,0,0,0.55))" }} />
        </AbsoluteFill>
      ) : null}

      <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: Math.round(height * 0.05) }}>
        <Logo width={Math.round(width * 0.4)} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
