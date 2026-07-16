// Vệt mảnh vụn nhỏ trôi ngang tạo parallax khi rocket đang bay. Lớp màn hình (không theo world).
// Vị trí suy từ frame + index (không dùng random để giữ tính tất định của Remotion).

export const Debris: React.FC<{ frame: number; width: number; height: number; opacity?: number }> = ({ frame, width, height, opacity = 1 }) => {
  const specks = Array.from({ length: 16 }, (_, i) => {
    const seed = i * 97 + 13;
    const speed = 5 + (i % 5) * 3;
    const span = width + 120;
    const raw = ((seed * 7 + frame * speed) % span + span) % span;
    const dir = i % 2 === 0 ? 1 : -1;
    const x = dir > 0 ? raw - 60 : width - (raw - 60);
    const y = (seed * 29) % height;
    const len = 8 + (i % 4) * 12;
    const op = (0.12 + (i % 3) * 0.07) * opacity;
    return { x, y, len, op, dir };
  });
  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
      {specks.map((s, i) => (
        <div
          key={i}
          style={{
            position: "absolute",
            left: s.x,
            top: s.y,
            width: s.len,
            height: 2,
            background: "linear-gradient(90deg, rgba(180,200,230,0) 0%, rgba(180,200,230,0.7) 100%)",
            opacity: s.op,
            borderRadius: 2,
            transform: `scaleX(${s.dir})`,
          }}
        />
      ))}
    </div>
  );
};
