// Tia sáng nối TRẠM TRUNG TÂM → mỗi hành tinh đã cắm cờ. Sáng dần sau khi cắm (intensity),
// khẽ đập. Vẽ ở lớp world (toạ độ thế giới) nên khớp scale/dịch camera; rõ nhất ở cảnh toàn cảnh.

export const NetworkBeams: React.FC<{
  center: { x: number; y: number };
  wps: { x: number; y: number }[];
  intensities: number[];
  frame: number;
  accent?: string;
}> = ({ center, wps, intensities, frame, accent = "#6cc4ff" }) => {
  return (
    <>
      {wps.map((p, i) => {
        const it = intensities[i] ?? 0;
        if (it <= 0.001) return null;
        const dx = p.x - center.x;
        const dy = p.y - center.y;
        const dist = Math.hypot(dx, dy);
        const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
        const pulse = 0.65 + 0.35 * Math.sin(frame * 0.15 + i);
        const thickness = 3 + 2 * it;
        return (
          <div
            key={`beam-${i}`}
            style={{
              position: "absolute",
              left: center.x,
              top: center.y,
              width: dist,
              height: thickness,
              transformOrigin: "0 50%",
              transform: `rotate(${ang}deg) translateY(-50%)`,
              background: `linear-gradient(90deg, ${accent}cc 0%, ${accent}55 55%, ${accent}11 100%)`,
              boxShadow: `0 0 ${8 * it}px ${accent}`,
              borderRadius: thickness,
              opacity: it * pulse,
            }}
          />
        );
      })}
    </>
  );
};
