import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring } from "remotion";

export const HookSection: React.FC<{
  headline: string;
  subhead?: string;
  startFrame: number;
  endFrame: number;
}> = ({ headline, subhead, startFrame, endFrame }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (frame < startFrame || frame > endFrame) return null;

  const localFrame = frame - startFrame;
  const totalLocal = endFrame - startFrame;

  const headlineSpring = spring({
    fps,
    frame: localFrame,
    config: { damping: 14, stiffness: 90 },
  });
  const headlineOp = interpolate(headlineSpring, [0, 1], [0, 1]);
  const headlineY = interpolate(headlineSpring, [0, 1], [40, 0]);

  const subheadOp = interpolate(localFrame, [16, 36], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  const fadeOut = interpolate(
    localFrame,
    [totalLocal - 18, totalLocal],
    [1, 0],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
  );

  const bgPulse = 0.5 + 0.5 * Math.sin(localFrame * 0.06);

  return (
    <AbsoluteFill
      style={{
        opacity: fadeOut,
        justifyContent: "center",
        alignItems: "center",
        flexDirection: "column",
        gap: 32,
        padding: "0 90px",
      }}
    >
      <div
        style={{
          position: "absolute",
          width: 700,
          height: 700,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(108, 196, 255, 0.18) 0%, transparent 60%)",
          opacity: bgPulse,
          filter: "blur(40px)",
        }}
      />
      <div
        style={{
          fontFamily: "BeVietnamPro, sans-serif",
          fontSize: 36,
          fontWeight: 600,
          color: "#6cc4ff",
          letterSpacing: 8,
          textTransform: "uppercase",
          opacity: subheadOp,
        }}
      >
        Work Zone Insight
      </div>
      <div
        style={{
          fontFamily: "BeVietnamPro, sans-serif",
          fontSize: 96,
          fontWeight: 800,
          color: "#fff",
          textAlign: "center",
          letterSpacing: -1.5,
          lineHeight: 1.1,
          opacity: headlineOp,
          transform: `translateY(${headlineY}px)`,
          textShadow: "0 8px 40px rgba(108, 196, 255, 0.3)",
          maxWidth: 900,
        }}
      >
        {headline}
      </div>
      {subhead && (
        <div
          style={{
            fontFamily: "BeVietnamPro, sans-serif",
            fontSize: 40,
            fontWeight: 400,
            color: "rgba(255, 255, 255, 0.65)",
            textAlign: "center",
            letterSpacing: 0.2,
            opacity: subheadOp,
            maxWidth: 800,
          }}
        >
          {subhead}
        </div>
      )}
    </AbsoluteFill>
  );
};
