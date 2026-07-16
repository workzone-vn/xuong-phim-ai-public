import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring } from "remotion";

const ACCENT_PALETTE = ["#6cc4ff", "#a880ff", "#ffaa6c", "#5dd17b", "#ffe6a8"];

export type ExplainerSectionData = {
  number: number;
  title: string;
  bullets: string[];
  duration: number;
};

export const ExplainerSection: React.FC<{
  data: ExplainerSectionData;
  startFrame: number;
  endFrame: number;
  index: number;
  totalSections: number;
}> = ({ data, startFrame, endFrame, index, totalSections }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (frame < startFrame || frame > endFrame) return null;

  const localFrame = frame - startFrame;
  const totalLocal = endFrame - startFrame;
  const accent = ACCENT_PALETTE[index % ACCENT_PALETTE.length];

  const enterSpring = spring({
    fps,
    frame: localFrame,
    config: { damping: 16, stiffness: 75 },
  });
  const enterX = interpolate(enterSpring, [0, 1], [80, 0]);
  const enterOp = interpolate(enterSpring, [0, 1], [0, 1]);

  const fadeOut = interpolate(localFrame, [totalLocal - 18, totalLocal], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const numberSpring = spring({
    fps,
    frame: Math.max(0, localFrame - 6),
    config: { damping: 12, stiffness: 110 },
  });
  const numberScale = interpolate(numberSpring, [0, 1], [0.5, 1]);

  const titleOp = interpolate(localFrame, [14, 30], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const progressT = interpolate(
    localFrame,
    [0, totalLocal],
    [(index) / totalSections, (index + 1) / totalSections]
  );

  return (
    <AbsoluteFill
      style={{
        opacity: enterOp * fadeOut,
        transform: `translateX(${enterX}px)`,
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 130,
          left: 90,
          right: 90,
          height: 6,
          background: "rgba(255, 255, 255, 0.08)",
          borderRadius: 3,
        }}
      >
        <div
          style={{
            width: `${progressT * 100}%`,
            height: "100%",
            background: accent,
            borderRadius: 3,
            boxShadow: `0 0 12px ${accent}`,
          }}
        />
      </div>
      <div
        style={{
          position: "absolute",
          top: 160,
          right: 90,
          fontFamily: "BeVietnamPro, sans-serif",
          fontSize: 28,
          fontWeight: 600,
          color: "rgba(255, 255, 255, 0.5)",
          letterSpacing: 2,
        }}
      >
        {String(index + 1).padStart(2, "0")} / {String(totalSections).padStart(2, "0")}
      </div>

      <div
        style={{
          position: "absolute",
          top: 360,
          left: 90,
          fontFamily: "BeVietnamPro, sans-serif",
          fontSize: 360,
          fontWeight: 800,
          lineHeight: 0.85,
          letterSpacing: -10,
          background: `linear-gradient(180deg, ${accent} 0%, ${accent}55 90%)`,
          WebkitBackgroundClip: "text",
          backgroundClip: "text",
          WebkitTextFillColor: "transparent",
          color: "transparent",
          transform: `scale(${numberScale})`,
          transformOrigin: "left top",
          filter: `drop-shadow(0 0 50px ${accent}50)`,
        }}
      >
        {String(data.number).padStart(2, "0")}
      </div>

      <div
        style={{
          position: "absolute",
          top: 760,
          left: 90,
          right: 90,
          fontFamily: "BeVietnamPro, sans-serif",
          fontSize: 92,
          fontWeight: 800,
          color: "#fff",
          letterSpacing: -1.5,
          lineHeight: 1.05,
          opacity: titleOp,
          textShadow: `0 4px 30px ${accent}40`,
        }}
      >
        {data.title}
      </div>

      <div
        style={{
          position: "absolute",
          top: 1020,
          left: 90,
          right: 90,
          display: "flex",
          flexDirection: "column",
          gap: 28,
        }}
      >
        {data.bullets.map((b, i) => {
          const delay = 30 + i * 18;
          const op = interpolate(localFrame, [delay, delay + 16], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });
          const tx = interpolate(op, [0, 1], [-30, 0]);
          return (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 24,
                opacity: op,
                transform: `translateX(${tx}px)`,
              }}
            >
              <div
                style={{
                  flexShrink: 0,
                  marginTop: 18,
                  width: 16,
                  height: 16,
                  borderRadius: 8,
                  background: accent,
                  boxShadow: `0 0 14px ${accent}`,
                }}
              />
              <div
                style={{
                  fontFamily: "BeVietnamPro, sans-serif",
                  fontSize: 44,
                  fontWeight: 500,
                  color: "rgba(230, 244, 255, 0.92)",
                  lineHeight: 1.35,
                  letterSpacing: -0.3,
                }}
              >
                {b}
              </div>
            </div>
          );
        })}
      </div>

      <div
        style={{
          position: "absolute",
          right: -100,
          top: 240,
          width: 600,
          height: 600,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${accent}30 0%, transparent 60%)`,
          filter: "blur(40px)",
        }}
      />
    </AbsoluteFill>
  );
};
