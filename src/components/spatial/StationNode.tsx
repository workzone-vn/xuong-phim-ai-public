// Một "hành tinh" cho mỗi trạm. Mỗi trạm một KIỂU khác nhau (Trái Đất, Sao Thổ có
// vành, Mặt Trăng, Sao Hỏa, Sao Hải Vương, Sao Mộc) để bản đồ trông đa dạng. Sáng rực
// khi đang tới (active), mờ khi còn ở phía trước. Khi rocket đã ghé qua thì CẮM CỜ
// (flagAnim chạy 0→1, cờ mọc lên rồi ở lại).

export type PlanetVariant = "earth" | "saturn" | "moon" | "mars" | "neptune" | "jupiter";

// Nền bề mặt từng kiểu hành tinh (xếp lớp radial/linear gradient, clip trong hình tròn).
const PLANET_BG: Record<PlanetVariant, string> = {
  earth: [
    "radial-gradient(circle at 30% 26%, rgba(255,255,255,0.55) 0%, transparent 16%)",
    "radial-gradient(40% 30% at 68% 70%, #2f9e5e 0%, transparent 62%)",
    "radial-gradient(34% 24% at 32% 62%, #2b8a52 0%, transparent 60%)",
    "radial-gradient(24% 18% at 60% 36%, #36a86a 0%, transparent 60%)",
    "radial-gradient(circle at 42% 40%, #2f7ddf 0%, #1b4ea0 60%, #0f2f6e 100%)",
  ].join(","),
  saturn: [
    "repeating-linear-gradient(0deg, rgba(150,110,60,0.16) 0px, rgba(150,110,60,0.16) 3px, transparent 3px, transparent 9px)",
    "radial-gradient(circle at 42% 36%, #f3dca8 0%, #d9b97c 55%, #b58f4f 100%)",
  ].join(","),
  moon: [
    "radial-gradient(circle at 62% 64%, rgba(60,60,70,0.45) 0%, transparent 9%)",
    "radial-gradient(circle at 40% 72%, rgba(60,60,70,0.4) 0%, transparent 7%)",
    "radial-gradient(circle at 70% 38%, rgba(60,60,70,0.35) 0%, transparent 6%)",
    "radial-gradient(circle at 30% 42%, rgba(60,60,70,0.3) 0%, transparent 8%)",
    "radial-gradient(circle at 42% 38%, #eef0f5 0%, #c5c8d2 55%, #9b9fae 100%)",
  ].join(","),
  mars: [
    "radial-gradient(circle at 50% 15%, rgba(255,255,255,0.75) 0%, transparent 9%)",
    "radial-gradient(22% 16% at 62% 60%, rgba(120,45,20,0.5) 0%, transparent 62%)",
    "radial-gradient(18% 14% at 34% 46%, rgba(120,45,20,0.45) 0%, transparent 62%)",
    "radial-gradient(circle at 42% 40%, #e08a5a 0%, #c1572f 55%, #8a371b 100%)",
  ].join(","),
  neptune: [
    "repeating-linear-gradient(0deg, rgba(255,255,255,0.06) 0px, rgba(255,255,255,0.06) 2px, transparent 2px, transparent 12px)",
    "radial-gradient(circle at 42% 38%, #6fb0ff 0%, #2f5fd0 55%, #173a86 100%)",
  ].join(","),
  jupiter: [
    "radial-gradient(14% 10% at 64% 62%, #b23b2a 0%, #b23b2a 60%, transparent 62%)",
    "repeating-linear-gradient(0deg, #e8c9a0 0px, #e8c9a0 5px, #c98a5a 5px, #c98a5a 10px, #dcae86 10px, #dcae86 15px, #b9764a 15px, #b9764a 20px)",
  ].join(","),
};

// Màu viền khí quyển theo kiểu hành tinh.
const ATMO: Record<PlanetVariant, string> = {
  earth: "rgba(90,160,255,0.6)",
  saturn: "rgba(240,219,176,0.4)",
  moon: "rgba(200,205,215,0.32)",
  mars: "rgba(224,138,90,0.42)",
  neptune: "rgba(90,150,255,0.55)",
  jupiter: "rgba(220,180,130,0.42)",
};

export const StationNode: React.FC<{
  x: number;
  y: number;
  number: number;
  accent: string;
  variant: PlanetVariant;
  reached: boolean;
  active: boolean;
  flagAnim?: number;
  isFinal?: boolean;
  frame: number;
}> = ({ x, y, number, accent, variant, reached, active, flagAnim = 0, isFinal = false, frame }) => {
  const pulse = 0.5 + 0.5 * Math.sin(frame * 0.08 + number);
  const r = (active ? 44 : 34) * (isFinal ? 1.3 : 1);
  const D = r * 2;
  const glow = active ? 26 + pulse * 14 : reached ? 16 : 8;
  const opacity = active ? 1 : reached ? 0.9 : 0.42;
  const bg = PLANET_BG[variant] ?? PLANET_BG.earth;

  // Vành Sao Thổ — ellipse nghiêng, vẽ phía sau thân hành tinh.
  const ringW = D * 1.9;
  const ringH = D * 0.6;
  const badge = r * 0.72;

  // Cờ: cán + cờ tam giác, mọc lên từ cực bắc hành tinh (transformOrigin đáy).
  const flag = Math.max(0, Math.min(1, flagAnim));
  const wave = Math.sin(frame * 0.18) * 0.12;

  // Đích cuối: bùng sáng một nhịp khi cắm cờ.
  const burst = isFinal && flag > 0 && flag < 1;
  const burstScale = 0.3 + flag * 1.5;
  const burstOpacity = Math.max(0, 1 - flag) * 0.6;

  return (
    <div style={{ position: "absolute", left: x - r, top: y - r, width: D, height: D, opacity, pointerEvents: "none" }}>
      {burst ? (
        <div
          style={{
            position: "absolute",
            left: D / 2,
            top: D / 2,
            width: D,
            height: D,
            transform: `translate(-50%, -50%) scale(${burstScale})`,
            borderRadius: "50%",
            background: `radial-gradient(circle, ${accent} 0%, transparent 60%)`,
            opacity: burstOpacity,
          }}
        />
      ) : null}
      {variant === "saturn" ? (
        <div
          style={{
            position: "absolute",
            left: D / 2 - ringW / 2,
            top: D / 2 - ringH / 2,
            width: ringW,
            height: ringH,
            borderRadius: "50%",
            border: `${Math.max(4, r * 0.22)}px solid rgba(240,219,176,0.95)`,
            boxShadow: "0 0 12px rgba(240,219,176,0.55)",
            transform: "rotate(-20deg)",
          }}
        />
      ) : null}

      {/* Viền khí quyển */}
      <div
        style={{
          position: "absolute",
          left: -r * 0.1,
          top: -r * 0.1,
          width: D * 1.1,
          height: D * 1.1,
          borderRadius: "50%",
          boxShadow: `0 0 ${r * 0.4}px ${r * 0.14}px ${ATMO[variant] ?? ATMO.earth}`,
          opacity: reached ? 0.7 : 0.4,
        }}
      />
      {/* Thân hành tinh */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: D,
          height: D,
          borderRadius: "50%",
          overflow: "hidden",
          background: bg,
          boxShadow:
            `inset ${-r * 0.35}px ${-r * 0.3}px ${r * 0.6}px rgba(0,0,0,0.55),` +
            `inset ${r * 0.18}px ${r * 0.16}px ${r * 0.42}px rgba(255,255,255,0.18),` +
            `0 0 ${glow}px ${accent}`,
        }}
      >
        {/* Lớp bề mặt tự xoay chậm (đốm sáng/tối lệch tâm quay quanh → cảm giác hành tinh quay) */}
        <div
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: "50%",
            transform: `rotate(${(frame * 0.3) % 360}deg)`,
            background:
              "radial-gradient(circle at 62% 40%, rgba(255,255,255,0.16) 0%, transparent 22%)," +
              "radial-gradient(circle at 38% 66%, rgba(0,0,0,0.2) 0%, transparent 20%)",
            opacity: 0.5,
          }}
        />
      </div>

      {/* Cờ cắm trên hành tinh khi rocket đã ghé qua */}
      {flag > 0 ? (
        <div
          style={{
            position: "absolute",
            left: D / 2,
            top: 0,
            transform: `translate(-50%, -100%) scaleY(${flag})`,
            transformOrigin: "bottom center",
          }}
        >
          <div style={{ position: "relative", width: Math.max(2, r * 0.06), height: r * 1.1, background: "#dfe7f0", borderRadius: 2, boxShadow: "0 0 4px rgba(0,0,0,0.4)" }}>
            <div
              style={{
                position: "absolute",
                left: Math.max(2, r * 0.06),
                top: 0,
                transform: `skewY(${wave}rad)`,
                width: 0,
                height: 0,
                borderTop: `${r * 0.26}px solid transparent`,
                borderBottom: `${r * 0.26}px solid transparent`,
                borderLeft: `${r * 0.5}px solid ${accent}`,
                filter: `drop-shadow(0 0 4px ${accent})`,
              }}
            />
          </div>
        </div>
      ) : null}

      {/* Huy hiệu số thứ tự — đĩa nhỏ ở góc trên-phải, không che bề mặt hành tinh */}
      <div
        style={{
          position: "absolute",
          left: D - badge * 0.7,
          top: -badge * 0.15,
          width: badge,
          height: badge,
          borderRadius: "50%",
          display: "grid",
          placeItems: "center",
          background: accent,
          color: "#03050d",
          border: "1.5px solid rgba(255,255,255,0.7)",
          boxShadow: `0 0 8px ${accent}`,
          fontFamily: "BeVietnamPro, sans-serif",
          fontWeight: 800,
          fontSize: badge * 0.6,
        }}
      >
        {String(number).padStart(2, "0")}
      </div>
    </div>
  );
};
