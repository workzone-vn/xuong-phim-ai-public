// Phi hành gia đi từ tên lửa (pos=0) ra chỗ cắm cờ (pos=1) rồi về, với hoạt ảnh ĐA DẠNG:
// - Khi di chuyển (out/back): đi bộ / chạy / nhảy nhót (kiểu đổi theo hành tinh).
// - Khi ở cờ (celebrate): ăn mừng — nhảy lên / nhảy liên tục / xoay người (kiểu đổi theo hành tinh).
// Tay/chân khớp nối; nảy (jump) + xoay thân tùy pha. Toạ độ thế giới (theo camera).

type Phase = "none" | "out" | "celebrate" | "back";
const LOCO = ["walk", "run", "hop"] as const;
const CELEB = ["jump", "hops", "wave"] as const;

export const Astronaut: React.FC<{
  planetX: number;
  planetY: number;
  planetR: number;
  pos: number;
  phase: Phase;
  phaseT: number;
  index: number;
  accent: string;
  frame: number;
}> = ({ planetX, planetY, planetR, pos, phase, phaseT, index, accent, frame }) => {
  const from = { x: planetX - planetR * 0.85, y: planetY - planetR * 1.05 };
  const to = { x: planetX - planetR * 0.18, y: planetY - planetR * 0.98 };
  const x = from.x + (to.x - from.x) * pos;
  const y = from.y + (to.y - from.y) * pos;
  const s = planetR * 0.62;

  const loco = LOCO[index % LOCO.length];
  const celeb = CELEB[index % CELEB.length];
  const moving = phase === "out" || phase === "back";
  const facing = phase === "back" ? -1 : 1;

  // Mặc định (đứng yên)
  let jumpY = 0;       // dịch dọc (âm = lên) tính theo px
  let legSwing = 0;    // độ, đảo hai chân
  let armSwing = 0;    // độ, đảo hai tay khi đi
  let armsUp = 0;      // 0..1 giơ tay ăn mừng
  let bodyRot = 0;     // độ, nghiêng/xoay thân

  if (moving) {
    if (loco === "run") {
      legSwing = Math.sin(frame * 0.7) * 26;
      armSwing = -Math.sin(frame * 0.7) * 20;
      jumpY = -Math.abs(Math.sin(frame * 0.7)) * s * 0.09;
      bodyRot = 10 * facing; // chồm về trước khi chạy
    } else if (loco === "hop") {
      jumpY = -Math.abs(Math.sin(frame * 0.35)) * s * 0.42; // nhảy nhót cao
      legSwing = Math.sin(frame * 0.35) * 6;
      armSwing = Math.sin(frame * 0.35) * 14;
    } else {
      legSwing = Math.sin(frame * 0.4) * 13;
      armSwing = -Math.sin(frame * 0.4) * 10;
      jumpY = -Math.abs(Math.sin(frame * 0.4)) * s * 0.05;
    }
  } else if (phase === "celebrate") {
    armsUp = 1;
    if (celeb === "hops") {
      jumpY = -Math.abs(Math.sin(frame * 0.6)) * s * 0.55; // nhảy cẫng liên tục
      legSwing = Math.sin(frame * 0.6) * 10;
    } else if (celeb === "wave") {
      jumpY = -Math.abs(Math.sin(frame * 0.45)) * s * 0.45; // nhún nhảy vui
      bodyRot = Math.sin(frame * 0.4) * 8; // nghiêng người nhẹ (không xoay vòng)
    } else {
      jumpY = -Math.sin(Math.PI * phaseT) * s * 1.05; // bật nhảy cẫng thật cao
    }
  }

  // Góc tay: khi ăn mừng giơ lên chữ V; khi đi thì vung nhẹ.
  const armL = armsUp ? 155 : armSwing;
  const armR = armsUp ? -155 : -armSwing;

  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y + jumpY,
        transform: `translate(-50%, -100%) rotate(${bodyRot}deg) scaleX(${facing})`,
        transformOrigin: "center bottom",
        pointerEvents: "none",
        filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.5))",
      }}
    >
      <svg width={s} height={s * 1.5} viewBox="0 0 24 34">
        {/* Chân trái/phải (đảo khi đi) */}
        <g style={{ transformOrigin: "10px 22px", transform: `rotate(${legSwing}deg)` }}>
          <rect x="8.5" y="21" width="3.2" height="10" rx="1.5" fill="#dfe7f0" />
        </g>
        <g style={{ transformOrigin: "13px 22px", transform: `rotate(${-legSwing}deg)` }}>
          <rect x="12.3" y="21" width="3.2" height="10" rx="1.5" fill="#c7d0dc" />
        </g>
        {/* Ba lô */}
        <rect x="5" y="12" width="4" height="10" rx="1.6" fill="#b9c2d0" />
        {/* Tay trái/phải (giơ lên khi ăn mừng) */}
        <g style={{ transformOrigin: "9px 13px", transform: `rotate(${armL}deg)` }}>
          <rect x="7.6" y="12.5" width="2.6" height="9" rx="1.3" fill="#dfe7f0" />
        </g>
        <g style={{ transformOrigin: "15px 13px", transform: `rotate(${armR}deg)` }}>
          <rect x="13.8" y="12.5" width="2.6" height="9" rx="1.3" fill="#dfe7f0" />
        </g>
        {/* Thân */}
        <rect x="8" y="11" width="8" height="12" rx="3.5" fill="#eef2f8" stroke={accent} strokeWidth="0.8" />
        {/* Mũ + kính */}
        <circle cx="12" cy="7" r="5.4" fill="#eef2f8" stroke={accent} strokeWidth="0.8" />
        <ellipse cx="13" cy="7" rx="2.9" ry="3.3" fill={accent} opacity="0.9" />
      </svg>
    </div>
  );
};
