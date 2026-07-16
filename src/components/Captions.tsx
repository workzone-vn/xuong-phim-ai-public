import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring } from "remotion";
import type { Caption } from "./types";

export const Captions: React.FC<{ captions: Caption[] }> = ({ captions }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  const active = captions.find((c) => t >= c.t[0] && t < c.t[1]);
  if (!active) return null;

  const localFrame = frame - active.t[0] * fps;
  const enter = spring({ fps, frame: localFrame, config: { damping: 12, stiffness: 90 } });
  const totalLocal = (active.t[1] - active.t[0]) * fps;
  const exit = interpolate(localFrame, [totalLocal - 8, totalLocal], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const opacity = enter * exit;
  const translateY = interpolate(enter, [0, 1], [40, 0]);

  return (
    <AbsoluteFill
      style={{
        justifyContent: "flex-end",
        alignItems: "center",
        paddingBottom: 280,
      }}
    >
      <div
        style={{
          fontFamily: "BeVietnamPro, sans-serif",
          fontWeight: 700,
          fontSize: 64,
          lineHeight: 1.2,
          color: "#fff",
          textAlign: "center",
          maxWidth: 920,
          padding: "20px 36px",
          background: "rgba(8, 14, 28, 0.55)",
          backdropFilter: "blur(12px)",
          borderRadius: 24,
          opacity,
          transform: `translateY(${translateY}px)`,
          letterSpacing: -0.5,
          textShadow: "0 4px 24px rgba(0,0,0,0.6)",
        }}
      >
        {active.text}
      </div>
    </AbsoluteFill>
  );
};
