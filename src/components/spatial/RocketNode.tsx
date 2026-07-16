// Rocket du hành giữa các hành tinh. Khi BAY (traveling) thì mũi quay theo hướng đường
// bay, phụt lửa mạnh + nhả VỆT KHÓI phía sau; khi đã ĐẬU thì lơ lửng phía trên-trái hành
// tinh (chừa chỗ cắm cờ), đảo nhẹ + lửa nhỏ, không khói.
// Vị trí (x,y) là toạ độ "thế giới" — render trong lớp world nên tự scale/dịch theo camera.

export const RocketNode: React.FC<{
  x: number;
  y: number;
  angle: number; // radian, hướng đường bay (chỉ dùng khi traveling)
  traveling: boolean;
  planetR: number;
  accent: string;
  frame: number;
  lean?: number; // độ nghiêng (bank) vào khúc cua khi bay
}> = ({ x, y, angle, traveling, planetR, accent, frame, lean = 0 }) => {
  const s = planetR * 1.4; // bề ngang rocket
  const pulse = 0.5 + 0.5 * Math.sin(frame * 0.5);

  // Đậu: lơ lửng phía trên-TRÁI hành tinh (chừa chỗ cho cờ ở cực bắc), bob + đảo nhẹ, mũi
  // hướng lên. Bay: bám đường bay, mũi quay theo hướng.
  const bob = traveling ? 0 : Math.sin(frame * 0.12) * 4;
  const sway = traveling ? 0 : Math.sin(frame * 0.08) * 6; // độ
  const hoverY = traveling ? 0 : planetR * 1.25;
  const hoverX = traveling ? 0 : planetR * 0.85;
  const rotDeg = traveling ? (angle * 180) / Math.PI + 90 + lean : sway;
  const flame = traveling ? 0.85 + pulse * 0.4 : 0.4 + pulse * 0.2;

  // Vệt khói: các cụm mờ nhả ra phía sau động cơ (local +y, dưới đuôi lửa) khi đang bay.
  // Container đã xoay theo hướng bay nên "dưới đuôi" = phía sau rocket.
  const engineY = s * 1.24;
  const puffs = traveling
    ? Array.from({ length: 7 }, (_, k) => {
        const jitter = Math.sin(frame * 0.35 + k * 1.3) * (2 + k * 2.2);
        const size = (0.34 + k * 0.07) * s * (0.9 + 0.15 * Math.sin(frame * 0.3 + k));
        const op = Math.max(0.06, 0.72 - k * 0.1);
        return { top: engineY + k * s * 0.22, left: s / 2 + jitter, size, op, blur: 1.2 + k * 0.6 };
      })
    : [];

  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: `translate(calc(-50% - ${hoverX}px), calc(-50% - ${hoverY - bob}px)) rotate(${rotDeg}deg)`,
        transformOrigin: "center center",
        pointerEvents: "none",
        filter: `drop-shadow(0 0 6px ${accent})`,
      }}
    >
      {puffs.map((p, k) => (
        <div
          key={`smoke-${k}`}
          style={{
            position: "absolute",
            top: p.top,
            left: p.left,
            width: p.size,
            height: p.size,
            transform: "translate(-50%, -50%)",
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(224,229,238,0.9) 0%, rgba(198,204,216,0) 70%)",
            opacity: p.op,
            filter: `blur(${p.blur}px)`,
          }}
        />
      ))}
      <svg width={s} height={s * 1.5} viewBox="0 0 40 60" style={{ position: "relative", display: "block" }}>
        {/* Lửa phụt */}
        <g style={{ transformOrigin: "20px 45px", transform: `scaleY(${flame})` }}>
          <path d="M12 45 Q20 74 28 45 Q20 56 12 45 Z" fill="#ffb648" />
          <path d="M16 45 Q20 64 24 45 Q20 54 16 45 Z" fill="#ffe6a8" />
        </g>
        {/* Thân */}
        <path d="M20 2 C31 13 31 32 27 45 L13 45 C9 32 9 13 20 2 Z" fill="#eef2f8" stroke={accent} strokeWidth="1.6" />
        {/* Cửa sổ */}
        <circle cx="20" cy="22" r="5" fill="#7fd3ff" stroke="#2b6fd6" strokeWidth="1.6" />
        {/* Cánh */}
        <path d="M13 37 L4 49 L13 45 Z" fill={accent} />
        <path d="M27 37 L36 49 L27 45 Z" fill={accent} />
      </svg>
    </div>
  );
};
