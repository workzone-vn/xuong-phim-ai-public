// Cụm bụi/khói bung nhẹ khi rocket vừa chạm bề mặt hành tinh. progress 0→1 trong ~0.45s.
// Toạ độ thế giới (đặt ở bề mặt dưới chỗ rocket đậu).

export const LandingDust: React.FC<{ x: number; y: number; progress: number; r: number }> = ({ x, y, progress, r }) => {
  const p = Math.max(0, Math.min(1, progress));
  const puffs = [-1, -0.4, 0.3, 1];
  return (
    <div style={{ position: "absolute", left: x, top: y, pointerEvents: "none" }}>
      {puffs.map((off, k) => {
        const size = r * (0.25 + p * 0.55);
        const dx = off * r * (0.3 + p * 0.6);
        const dy = -p * r * 0.25;
        const op = (1 - p) * 0.5;
        return (
          <div
            key={k}
            style={{
              position: "absolute",
              left: dx,
              top: dy,
              width: size,
              height: size,
              transform: "translate(-50%, -50%)",
              borderRadius: "50%",
              background: "radial-gradient(circle, rgba(220,224,232,0.85) 0%, rgba(200,205,215,0) 70%)",
              opacity: op,
              filter: "blur(2px)",
            }}
          />
        );
      })}
    </div>
  );
};
