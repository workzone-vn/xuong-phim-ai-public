import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring } from "remotion";

const ACCENT_PALETTE = ["#6cc4ff", "#a880ff", "#ffaa6c", "#5dd17b", "#ffe6a8"];

export const RecapGrid: React.FC<{
  title: string;
  sections: { number: number; title: string }[];
  startFrame: number;
  endFrame: number;
}> = ({ title, sections, startFrame, endFrame }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (frame < startFrame || frame > endFrame) return null;

  const localFrame = frame - startFrame;
  const totalLocal = endFrame - startFrame;

  const titleSpring = spring({ fps, frame: localFrame, config: { damping: 14 } });
  const titleOp = interpolate(titleSpring, [0, 1], [0, 1]);
  const titleY = interpolate(titleSpring, [0, 1], [-20, 0]);

  const fadeOut = interpolate(localFrame, [totalLocal - 18, totalLocal], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const cellW = 420;
  const cellH = 280;
  const gap = 30;
  const gridW = cellW * 2 + gap;
  const startX = (1080 - gridW) / 2;
  const baseY = 700;

  return (
    <AbsoluteFill style={{ opacity: fadeOut }}>
      <div
        style={{
          position: "absolute",
          top: 280,
          left: 0,
          right: 0,
          textAlign: "center",
          fontFamily: "BeVietnamPro, sans-serif",
          fontSize: 64,
          fontWeight: 800,
          color: "#fff",
          letterSpacing: -1,
          opacity: titleOp,
          transform: `translateY(${titleY}px)`,
          padding: "0 60px",
          lineHeight: 1.1,
        }}
      >
        {title}
      </div>

      {sections.slice(0, 4).map((s, i) => {
        const accent = ACCENT_PALETTE[i % ACCENT_PALETTE.length];
        const col = i % 2;
        const row = Math.floor(i / 2);
        const x = startX + col * (cellW + gap);
        const y = baseY + row * (cellH + gap);

        const delay = 12 + i * 8;
        const cardSpring = spring({
          fps,
          frame: Math.max(0, localFrame - delay),
          config: { damping: 14, stiffness: 95 },
        });
        const scale = interpolate(cardSpring, [0, 1], [0.6, 1]);
        const op = interpolate(cardSpring, [0, 1], [0, 1]);

        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: x,
              top: y,
              width: cellW,
              height: cellH,
              transform: `scale(${scale})`,
              opacity: op,
              transformOrigin: "center",
            }}
          >
            <div
              style={{
                width: "100%",
                height: "100%",
                background: "rgba(15, 30, 60, 0.85)",
                border: `1.5px solid ${accent}55`,
                borderRadius: 28,
                boxShadow: `0 12px 40px rgba(0, 0, 0, 0.5), 0 0 40px ${accent}25`,
                padding: 32,
                display: "flex",
                flexDirection: "column",
                gap: 18,
                fontFamily: "BeVietnamPro, sans-serif",
              }}
            >
              <div
                style={{
                  fontSize: 96,
                  fontWeight: 800,
                  color: accent,
                  lineHeight: 1,
                  letterSpacing: -3,
                  filter: `drop-shadow(0 0 14px ${accent}50)`,
                }}
              >
                {String(s.number).padStart(2, "0")}
              </div>
              <div
                style={{
                  fontSize: 38,
                  fontWeight: 700,
                  color: "#e6f4ff",
                  lineHeight: 1.15,
                  letterSpacing: -0.3,
                }}
              >
                {s.title}
              </div>
            </div>
          </div>
        );
      })}

      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 280,
          textAlign: "center",
          fontFamily: "BeVietnamPro, sans-serif",
          fontSize: 32,
          fontWeight: 500,
          color: "rgba(255, 255, 255, 0.55)",
          letterSpacing: 0.5,
          opacity: interpolate(localFrame, [40, 70], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          }),
        }}
      >
        liên kết bằng AI Core của Work Zone
      </div>
    </AbsoluteFill>
  );
};
