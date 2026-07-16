// Hiệu ứng ăn mừng khi cắm cờ. Mỗi trạm LUÂN PHIÊN một trong 5 hiệu ứng theo index:
// pháo hoa, thả bong bóng, thả pháo sáng, thả drone, nốt nhạc bay. Xoay vòng tất định
// (không dùng Math.random) để Remotion render ổn định, đồng thời đảm bảo cả 5 hiệu ứng đều
// xuất hiện và hai trạm liền nhau không trùng.
// t = tiến độ pha ăn mừng (0..1). (x,y) toạ độ thế giới, ở trên chỗ phi hành gia nhảy.

const PALETTE = ["#6cc4ff", "#ffe6a8", "#a880ff", "#5dd17b", "#ffaa6c", "#ff6b9d"];

// Fade vào nhanh, giữ, rồi phai ở cuối vòng đời.
const lifeFade = (p: number) => Math.max(0, Math.min(1, p * 4)) * Math.max(0, Math.min(1, (1 - p) * 4));

// Thứ tự xoay vòng đã sắp xen kẽ: pháo hoa → drone → bong bóng → nốt nhạc → pháo sáng.
const VARIANT_ORDER = [0, 3, 1, 4, 2];
const pickVariant = (n: number) => VARIANT_ORDER[((n % VARIANT_ORDER.length) + VARIANT_ORDER.length) % VARIANT_ORDER.length];

export const CelebrationFX: React.FC<{ x: number; y: number; r: number; t: number; frame: number; index?: number }> = ({ x, y, r, t, frame, index = 0 }) => {
  const p = Math.max(0, Math.min(1, t));
  const variant = pickVariant(index);
  return (
    <div style={{ position: "absolute", left: x, top: y, pointerEvents: "none" }}>
      {variant === 0 ? <Fireworks r={r} p={p} frame={frame} /> : null}
      {variant === 1 ? <Balloons r={r} p={p} frame={frame} /> : null}
      {variant === 2 ? <Flares r={r} p={p} frame={frame} /> : null}
      {variant === 3 ? <Drones r={r} p={p} frame={frame} /> : null}
      {variant === 4 ? <MusicNotes r={r} p={p} frame={frame} /> : null}
    </div>
  );
};

type FXProps = { r: number; p: number; frame: number };

// ── Pháo hoa: nhiều cụm nổ lệch nhau, hạt sáng tròn nhiều màu bung ra rồi rơi + lấp lánh ──
const Fireworks: React.FC<FXProps> = ({ r, p, frame }) => {
  const bursts = [
    { ox: 0, oy: -r * 0.2, delay: 0.0, color: "#6cc4ff", n: 18, spread: 1.0 },
    { ox: -r * 1.6, oy: -r * 1.0, delay: 0.2, color: "#ffe6a8", n: 14, spread: 0.72 },
    { ox: r * 1.7, oy: -r * 0.5, delay: 0.34, color: "#ff6b9d", n: 14, spread: 0.8 },
    { ox: r * 0.4, oy: -r * 1.7, delay: 0.5, color: "#a880ff", n: 12, spread: 0.68 },
  ];
  const confetti = Array.from({ length: 22 }, (_, i) => {
    const ang = (i / 22) * Math.PI * 2 + (i % 5) * 0.25;
    const speed = r * (1.1 + (i % 4) * 0.55);
    const dx = Math.cos(ang) * speed * p;
    const dy = Math.sin(ang) * speed * p + r * 2.4 * p * p;
    return { dx, dy, rot: i * 47 + p * 720, size: r * 0.15, op: Math.max(0, 1 - p * 0.85), color: PALETTE[i % PALETTE.length], i };
  });
  return (
    <>
      {bursts.map((b, bi) => {
        const lp = Math.max(0, Math.min(1, (p - b.delay) / (1 - b.delay)));
        if (lp <= 0) return null;
        const outEase = 1 - (1 - lp) * (1 - lp);
        const maxD = r * 2.3 * b.spread;
        const flashOp = Math.max(0, 1 - lp * 4) * 0.65;
        const flashScale = 0.3 + Math.min(1, lp * 4) * 1.4;
        return (
          <div key={`b-${bi}`} style={{ position: "absolute", left: b.ox, top: b.oy }}>
            {flashOp > 0 ? (
              <div style={{ position: "absolute", left: 0, top: 0, width: r * 2.2, height: r * 2.2, transform: `translate(-50%, -50%) scale(${flashScale})`, borderRadius: "50%", background: `radial-gradient(circle, ${b.color} 0%, transparent 65%)`, opacity: flashOp }} />
            ) : null}
            {Array.from({ length: b.n }, (_, i) => {
              const ang = (i / b.n) * Math.PI * 2 + bi * 0.4;
              const dist = maxD * (0.85 + (i % 3) * 0.22) * outEase;
              const dx = Math.cos(ang) * dist;
              const dy = Math.sin(ang) * dist + r * 1.8 * lp * lp;
              const twinkle = 0.55 + 0.45 * Math.abs(Math.sin(lp * 26 + i * 1.3));
              const op = Math.max(0, 1 - lp) * twinkle;
              const size = r * 0.13 * (1 - lp * 0.4);
              const color = i % 4 === 0 ? "#ffffff" : b.color;
              return <div key={`sp-${bi}-${i}`} style={{ position: "absolute", left: dx, top: dy, width: size, height: size, transform: "translate(-50%, -50%)", borderRadius: "50%", background: color, boxShadow: `0 0 ${size * 1.6}px ${color}`, opacity: op }} />;
            })}
          </div>
        );
      })}
      {confetti.map((c) => (
        <div key={`cf-${c.i}`} style={{ position: "absolute", left: c.dx, top: c.dy, width: c.size, height: c.size * 0.6, transform: `translate(-50%, -50%) rotate(${c.rot}deg)`, background: c.color, opacity: c.op, borderRadius: 1 }} />
      ))}
    </>
  );
};

// ── Thả bong bóng: bay lên + đung đưa nhẹ, có dây + đốm sáng phản quang ──
const Balloons: React.FC<FXProps> = ({ r, p, frame }) => {
  const N = 9;
  return (
    <>
      {Array.from({ length: N }, (_, i) => {
        const spread = ((i / (N - 1)) - 0.5) * r * 3.6;
        const rise = r * (5.5 + (i % 3) * 0.8) * p;
        const sway = Math.sin(frame * 0.06 + i * 1.1) * r * 0.35 * p;
        const bx = spread + sway;
        const by = -rise - (i % 4) * r * 0.35;
        const w = r * 0.5 * (0.85 + (i % 3) * 0.14);
        const h = w * 1.22;
        const color = PALETTE[i % PALETTE.length];
        const op = lifeFade(p) * 0.95;
        const tilt = Math.sin(frame * 0.06 + i) * 6;
        return (
          <div key={`bl-${i}`} style={{ position: "absolute", left: bx, top: by, transform: `translate(-50%, -50%) rotate(${tilt}deg)`, opacity: op }}>
            {/* dây */}
            <div style={{ position: "absolute", left: "50%", top: h * 0.5, width: 1.5, height: r * 1.1, transform: "translateX(-50%)", background: `linear-gradient(${color}cc, ${color}22)`, borderRadius: 2 }} />
            {/* nút thắt */}
            <div style={{ position: "absolute", left: "50%", top: h * 0.5, width: w * 0.16, height: w * 0.16, transform: "translate(-50%, -40%) rotate(45deg)", background: color }} />
            {/* bóng */}
            <div style={{ width: w, height: h, borderRadius: "50%", background: `radial-gradient(circle at 34% 28%, rgba(255,255,255,0.85), ${color} 52%, ${color}cc 100%)`, boxShadow: `0 0 ${w * 0.5}px ${color}66` }} />
          </div>
        );
      })}
    </>
  );
};

// ── Thả pháo sáng: quả cầu cháy sáng, vọt lên rồi rơi chậm, để lại vệt sáng dọc + nhấp nháy ──
const Flares: React.FC<FXProps> = ({ r, p, frame }) => {
  const N = 5;
  const FLARE = ["#ffaa6c", "#ff6b9d", "#ffe6a8", "#5dd17b", "#6cc4ff"];
  return (
    <>
      {Array.from({ length: N }, (_, i) => {
        const up = Math.sin(Math.min(1, p * 1.6) * Math.PI * 0.5) * r * (2.4 + (i % 3) * 0.5);
        const down = r * 2.0 * p * p;
        const fx = ((i / (N - 1)) - 0.5) * r * 3.0 + Math.sin(frame * 0.04 + i) * r * 0.25;
        const fy = -up + down;
        const flick = 0.6 + 0.4 * Math.abs(Math.sin(frame * 0.5 + i * 2));
        const op = lifeFade(p) * flick;
        const color = FLARE[i % FLARE.length];
        const orb = r * 0.22;
        const trailH = r * 1.7;
        return (
          <div key={`fl-${i}`} style={{ position: "absolute", left: fx, top: fy, transform: "translate(-50%, -50%)", opacity: op }}>
            {/* vệt sáng dọc phía trên (hướng đi lên) */}
            <div style={{ position: "absolute", left: "50%", bottom: orb * 0.3, width: orb * 0.5, height: trailH, transform: "translateX(-50%)", background: `linear-gradient(to top, ${color}, ${color}00)`, filter: "blur(2px)", borderRadius: orb }} />
            {/* quả cầu cháy */}
            <div style={{ width: orb, height: orb, borderRadius: "50%", background: `radial-gradient(circle, #ffffff 0%, ${color} 55%, ${color}00 100%)`, boxShadow: `0 0 ${orb * 3}px ${color}, 0 0 ${orb * 6}px ${color}88` }} />
          </div>
        );
      })}
    </>
  );
};

// ── Thả drone: đội hình vòng cung bay tới, chong chóng quay, đèn LED nhấp nháy, chùm sáng xuống ──
const Drones: React.FC<FXProps> = ({ r, p, frame }) => {
  const N = 5;
  const enter = Math.min(1, p * 2.2);
  const body = r * 0.34;
  const arm = r * 0.3;
  const rotor = r * 0.16;
  return (
    <>
      {Array.from({ length: N }, (_, i) => {
        const t = i / (N - 1);
        const targetX = (t - 0.5) * r * 3.2;
        const targetY = -r * 2.1 - Math.sin(t * Math.PI) * r * 0.9;
        const dx = targetX * enter;
        const dy = r * 2.2 + (targetY - r * 2.2) * enter + Math.sin(frame * 0.11 + i) * r * 0.12;
        const color = PALETTE[i % PALETTE.length];
        const blinkOn = Math.floor(frame * 0.3 + i) % 2 === 0;
        const spin = 0.4 + 0.35 * Math.abs(Math.sin(frame * 0.9 + i));
        const op = lifeFade(p);
        return (
          <div key={`dr-${i}`} style={{ position: "absolute", left: dx, top: dy, transform: "translate(-50%, -50%)", opacity: op }}>
            {/* chùm sáng chiếu xuống */}
            <div style={{ position: "absolute", left: "50%", top: body * 0.4, width: r * 0.9, height: r * 1.6, transform: "translateX(-50%)", background: `linear-gradient(to bottom, ${color}55, transparent)`, clipPath: "polygon(40% 0, 60% 0, 100% 100%, 0 100%)", opacity: blinkOn ? 0.7 : 0.35 }} />
            {/* 4 tay + chong chóng */}
            {[-1, 1].map((sx) => [-1, 1].map((sy) => (
              <div key={`a-${sx}-${sy}`}>
                <div style={{ position: "absolute", left: "50%", top: "50%", width: arm, height: 2, transformOrigin: "0 50%", transform: `translateY(-50%) rotate(${sx * sy > 0 ? (sx > 0 ? 35 : 215) : (sx > 0 ? -35 : 145)}deg)`, background: "#c7d4ff" }} />
                <div style={{ position: "absolute", left: `calc(50% + ${sx * arm * 0.72}px)`, top: `calc(50% + ${sy * arm * 0.5}px)`, width: rotor, height: rotor, transform: "translate(-50%, -50%)", borderRadius: "50%", background: "rgba(200,220,255,0.5)", opacity: spin, boxShadow: "0 0 4px rgba(200,220,255,0.6)" }} />
              </div>
            )))}
            {/* thân drone */}
            <div style={{ position: "absolute", left: "50%", top: "50%", width: body, height: body * 0.6, transform: "translate(-50%, -50%)", borderRadius: body * 0.24, background: "linear-gradient(#2a3566, #10162f)", border: "1px solid #5a6cae" }} />
            {/* đèn LED nhấp nháy */}
            <div style={{ position: "absolute", left: "50%", top: `calc(50% + ${body * 0.42}px)`, width: rotor * 0.6, height: rotor * 0.6, transform: "translate(-50%, -50%)", borderRadius: "50%", background: color, boxShadow: `0 0 ${rotor}px ${color}`, opacity: blinkOn ? 1 : 0.2 }} />
          </div>
        );
      })}
    </>
  );
};

// ── Nốt nhạc bay: khoá Sol + nốt nhạc bay lên, đung đưa + xoay nhẹ, nhiều màu, có quầng sáng ──
const MusicNotes: React.FC<FXProps> = ({ r, p, frame }) => {
  const GLYPHS = ["\u{1D11E}", "♫", "♪", "♬", "♩"]; // 𝄞 ♫ ♪ ♬ ♩
  const N = 10;
  return (
    <>
      {Array.from({ length: N }, (_, i) => {
        const spread = ((i / (N - 1)) - 0.5) * r * 3.4;
        const rise = r * (4.8 + (i % 3) * 1.0) * p;
        const sway = Math.sin(frame * 0.08 + i * 1.3) * r * 0.4 * p;
        const mx = spread + sway;
        const my = -rise - (i % 4) * r * 0.3;
        const color = PALETTE[i % PALETTE.length];
        const glyph = GLYPHS[i % GLYPHS.length];
        const big = i % GLYPHS.length === 0; // khoá Sol to hơn
        const size = r * (big ? 0.95 : 0.55);
        const rot = Math.sin(frame * 0.08 + i) * 16;
        const op = lifeFade(p);
        return (
          <div key={`mn-${i}`} style={{ position: "absolute", left: mx, top: my, transform: `translate(-50%, -50%) rotate(${rot}deg)`, fontSize: size, lineHeight: 1, color, textShadow: `0 0 ${size * 0.4}px ${color}, 0 0 ${size * 0.8}px ${color}88`, opacity: op, fontFamily: "serif" }}>
            {glyph}
          </div>
        );
      })}
    </>
  );
};
