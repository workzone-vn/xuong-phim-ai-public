// Trạm không gian ở TÂM vòng lặp — "nhà" mà các hành tinh xoay quanh và rocket quay về khi
// kết (outro). Chỉ lọt khung ở cảnh toàn bản đồ (intro hold + outro), nên là điểm nhấn trung tâm.
// Lõi + 2 tấm pin mặt trời + ăng-ten, vành cyan quay chậm, đèn cửa sổ nhấp nháy.

export const SpaceStation: React.FC<{
  x: number;
  y: number;
  size: number;
  frame: number;
  power?: number; // 0..1 mức nạp (số hành tinh đã cắm cờ / tổng)
}> = ({ x, y, size, frame, power = 0 }) => {
  const w = size;
  const h = size * 0.5;
  const spin = (frame * 0.4) % 360;
  const blink = 0.5 + 0.5 * Math.sin(frame * 0.15);
  const bob = Math.sin(frame * 0.05) * (size * 0.012);
  const cyan = "#6cc4ff";
  const pw = Math.max(0, Math.min(1, power));
  // Vành nạp năng lượng: cung tròn chạy theo tiến độ; sáng thêm khi đầy.
  const ringR = w * 0.42;
  const circ = 2 * Math.PI * ringR;
  const glowBoost = 6 + pw * 16;

  return (
    <div style={{ position: "absolute", left: x, top: y, transform: `translate(-50%, calc(-50% + ${bob}px))`, pointerEvents: "none" }}>
      {/* Vành quỹ đạo cyan quay chậm quanh trạm */}
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: w * 0.96,
          height: w * 0.96,
          transform: `translate(-50%, -50%) rotate(${spin}deg)`,
          borderRadius: "50%",
          border: "1.5px dashed rgba(108,196,255,0.35)",
        }}
      />
      {/* Vành nạp năng lượng theo tiến độ (cung chạy từ đỉnh) */}
      <svg
        width={w}
        height={w}
        viewBox={`0 0 ${w} ${w}`}
        style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%) rotate(-90deg)" }}
      >
        <circle cx={w / 2} cy={w / 2} r={ringR} fill="none" stroke="rgba(108,196,255,0.15)" strokeWidth={Math.max(2, w * 0.012)} />
        <circle
          cx={w / 2}
          cy={w / 2}
          r={ringR}
          fill="none"
          stroke={cyan}
          strokeWidth={Math.max(2, w * 0.016)}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - pw)}
          style={{ filter: `drop-shadow(0 0 ${4 + pw * 8}px ${cyan})` }}
        />
      </svg>
      <svg width={w} height={h} viewBox="0 0 120 60" style={{ position: "relative", display: "block", filter: `drop-shadow(0 0 ${glowBoost}px rgba(108,196,255,${0.4 + pw * 0.5}))` }}>
        {/* Giàn nối */}
        <rect x="28" y="28" width="64" height="4" fill="#8a93a6" />
        {/* Tấm pin mặt trời trái */}
        <rect x="2" y="14" width="26" height="32" rx="2" fill="#12345e" stroke={cyan} strokeWidth="1.2" />
        {[1, 2, 3].map((i) => (
          <line key={`l${i}`} x1={2 + i * 6.5} y1="14" x2={2 + i * 6.5} y2="46" stroke={cyan} strokeWidth="0.6" opacity="0.5" />
        ))}
        <line x1="2" y1="30" x2="28" y2="30" stroke={cyan} strokeWidth="0.6" opacity="0.5" />
        {/* Tấm pin mặt trời phải */}
        <rect x="92" y="14" width="26" height="32" rx="2" fill="#12345e" stroke={cyan} strokeWidth="1.2" />
        {[1, 2, 3].map((i) => (
          <line key={`r${i}`} x1={92 + i * 6.5} y1="14" x2={92 + i * 6.5} y2="46" stroke={cyan} strokeWidth="0.6" opacity="0.5" />
        ))}
        <line x1="92" y1="30" x2="118" y2="30" stroke={cyan} strokeWidth="0.6" opacity="0.5" />
        {/* Lõi trung tâm */}
        <rect x="46" y="18" width="28" height="24" rx="8" fill="#e9eef6" stroke={cyan} strokeWidth="1.6" />
        <circle cx="55" cy="30" r="2.6" fill={cyan} opacity={0.4 + 0.6 * blink} />
        <circle cx="65" cy="30" r="2.6" fill="#ffe6a8" opacity={0.4 + 0.6 * (1 - blink)} />
        {/* Ăng-ten / cổng docking */}
        <rect x="59" y="8" width="2" height="10" fill="#8a93a6" />
        <circle cx="60" cy="7" r="2.6" fill={cyan} opacity={0.5 + 0.5 * blink} />
      </svg>
    </div>
  );
};
