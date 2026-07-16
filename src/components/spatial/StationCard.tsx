import { spring, interpolate } from "remotion";
import { BRAND } from "../../brand/tokens";

export type StationColumn = { label?: string; text?: string };
export type StationData = {
  card?: "hero" | "compare";
  kicker?: string;
  title?: string;
  subtitle?: string;
  left?: StationColumn;
  right?: StationColumn;
  accent?: string;
  duration?: number;
};

// Thẻ nội dung của một trạm, đặt ngay dưới "hành tinh". Hiện lên sau khi camera
// hạ cánh (localFrame), mờ đi trước khi rời trạm.
export const StationCard: React.FC<{
  data: StationData;
  x: number;
  y: number;
  accent: string;
  localFrame: number;
  // Số frame kể từ lúc thẻ THỰC SỰ hiện ra (camera đã zoom vào trạm). Dùng để canh hiệu ứng
  // xuất hiện — nếu canh theo localFrame (đầu segment) thì các spring đã chạy xong lúc còn ẩn.
  enterFrame: number;
  frames: number;
  fps: number;
  width: number;
  maxWidth?: number;
}> = ({ data, x, y, accent, localFrame, enterFrame, frames, fps, width, maxWidth }) => {
  const enter = spring({ fps, frame: enterFrame - Math.round(fps * 0.1), config: { damping: 13, stiffness: 95, mass: 0.8 } });
  const exit = interpolate(localFrame, [frames - 12, frames], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const op = enter * exit;
  const ty = interpolate(enter, [0, 1], [34, 0]);

  // Hiệu ứng xuất hiện lần lượt của từng cụm chữ: fade + trượt lên + nét dần.
  // delaySec tính từ lúc thẻ hiện ra (enterFrame) → mỗi cụm vào sau một nhịp.
  const reveal = (delaySec: number): React.CSSProperties => {
    const s = spring({
      fps,
      frame: enterFrame - Math.round(fps * (0.16 + delaySec)),
      config: { damping: 15, stiffness: 130, mass: 0.6 },
    });
    return {
      opacity: s,
      transform: `translateY(${interpolate(s, [0, 1], [16, 0])}px)`,
      filter: `blur(${interpolate(s, [0, 1], [5, 0])}px)`,
    };
  };
  // Bề rộng thẻ: mặc định 0.78W nhưng KHÔNG vượt vùng an toàn TikTok (maxWidth).
  const cardW = Math.round(Math.min(width * 0.78, maxWidth ?? width * 0.78));
  const isHero = (data.card ?? "hero") === "hero";

  const wrap: React.CSSProperties = {
    position: "absolute",
    left: x - cardW / 2,
    top: y + Math.round(width * 0.085),
    width: cardW,
    opacity: op,
    transform: `translateY(${ty}px)`,
    fontFamily: BRAND.font,
    textAlign: "center",
  };

  if (isHero) {
    return (
      <div style={wrap}>
        {data.kicker ? (
          <div style={{ ...reveal(0), fontSize: Math.round(width * 0.028), fontWeight: 700, letterSpacing: 3, color: accent, textTransform: "uppercase", marginBottom: 14, textShadow: `0 0 16px ${accent}88` }}>
            {data.kicker}
          </div>
        ) : null}
        <div style={{ ...reveal(0.1), fontSize: Math.round(width * 0.092), fontWeight: 800, lineHeight: 1.02, color: BRAND.text.strong, letterSpacing: -1.5, textShadow: "0 4px 30px rgba(0,0,0,0.6)" }}>
          {data.title}
        </div>
        {data.subtitle ? (
          <div style={{ ...reveal(0.2), fontSize: Math.round(width * 0.032), fontWeight: 500, color: BRAND.text.muted, marginTop: 16, letterSpacing: 0.5 }}>
            {data.subtitle}
          </div>
        ) : null}
      </div>
    );
  }

  // compare: thẻ bo góc, header pill + tiêu đề, hai cột ngăn bởi vạch dọc.
  const colTitle = Math.round(width * 0.05);
  const labelFont = Math.round(width * 0.026);
  const textFont = Math.round(width * 0.034);
  return (
    <div style={wrap}>
      <div
        style={{
          background: "rgba(10,18,48,0.72)",
          backdropFilter: "blur(14px)",
          border: `1px solid ${accent}55`,
          borderRadius: 26,
          boxShadow: `0 18px 60px rgba(0,0,0,0.5), 0 0 30px ${accent}22`,
          padding: "26px 26px 30px",
          textAlign: "left",
        }}
      >
        {data.kicker ? (
          <div style={{ ...reveal(0), display: "inline-block", fontSize: labelFont, fontWeight: 700, letterSpacing: 2, color: accent, textTransform: "uppercase", padding: "5px 12px", borderRadius: 999, background: `${accent}1f`, marginBottom: 14 }}>
            {data.kicker}
          </div>
        ) : null}
        {data.title ? (
          <div style={{ ...reveal(0.1), fontSize: colTitle, fontWeight: 800, color: BRAND.text.strong, letterSpacing: -0.6, marginBottom: 22, lineHeight: 1.08 }}>
            {data.title}
          </div>
        ) : null}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1px 1fr", gap: 18, alignItems: "stretch" }}>
          <div style={reveal(0.2)}>
            <Col col={data.left} labelFont={labelFont} textFont={textFont} accent={accent} />
          </div>
          <div style={{ ...reveal(0.28), background: `linear-gradient(${accent}00, ${accent}66, ${accent}00)` }} />
          <div style={reveal(0.32)}>
            <Col col={data.right} labelFont={labelFont} textFont={textFont} accent={accent} />
          </div>
        </div>
      </div>
    </div>
  );
};

const Col: React.FC<{ col?: StationColumn; labelFont: number; textFont: number; accent: string }> = ({ col, labelFont, textFont, accent }) => (
  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
    <div style={{ fontSize: labelFont, fontWeight: 700, letterSpacing: 1.5, color: accent, textTransform: "uppercase" }}>
      {col?.label}
    </div>
    <div style={{ fontSize: textFont, fontWeight: 600, color: "rgba(255,255,255,0.9)", lineHeight: 1.25 }}>
      {col?.text}
    </div>
  </div>
);
