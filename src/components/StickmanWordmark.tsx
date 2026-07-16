import { Img, staticFile } from "remotion";
import { BRAND } from "../brand/tokens";

// Watermark/logo kiểu STICKMAN: viên thuốc trắng viền đen dày (hoà phong cách cartoon).
// Nội dung theo brand của CTA: ảnh logo > brand text. Không có brand → không render gì.
export const StickmanWordmark: React.FC<{ width: number; text?: string | null; logoPath?: string | null }> = ({ width, text, logoPath }) => {
  if (!logoPath && !text) return null;
  const fs = Math.round(width * 0.17);
  const bw = Math.max(3, Math.round(width * 0.012));
  return (
    <div style={{
      display: "inline-flex", alignItems: "center", gap: Math.round(fs * 0.16),
      background: "#fffdf7", border: `${bw}px solid #161616`, borderRadius: 999,
      padding: `${Math.round(fs * 0.42)}px ${Math.round(fs * 0.7)}px`,
      boxShadow: "0 6px 0 rgba(0,0,0,0.16)", fontFamily: BRAND.font, fontWeight: 900,
      letterSpacing: -0.5, lineHeight: 1,
    }}>
      {logoPath ? (
        <Img src={staticFile(logoPath)} style={{ height: Math.round(fs * 1.35), maxWidth: Math.round(width * 0.9), objectFit: "contain", display: "block" }} />
      ) : (
        <span style={{ color: "#161616", fontSize: fs, whiteSpace: "nowrap" }}>{text}</span>
      )}
    </div>
  );
};
