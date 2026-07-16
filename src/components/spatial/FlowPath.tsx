// Đường bay nối các trạm — đường cong mượt (Catmull-Rom → Bézier), phát sáng,
// rải chấm nhỏ; phần đã đi qua (tới camera) sáng hơn phần phía trước.

type Pt = { x: number; y: number };

// Dựng path "d" cong mượt đi qua tất cả waypoint bằng Catmull-Rom.
export function smoothPath(pts: Pt[]): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] || p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

// Vòng lặp khép kín: Catmull-Rom có hàng xóm cuộn vòng → đường cong liền mạch và
// đóng lại (Z) thành một vòng tròn/elip.
export function smoothPathClosed(pts: Pt[]): string {
  const n = pts.length;
  if (n < 3) return smoothPath(pts);
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`;
  }
  return d + " Z";
}

export const FlowPath: React.FC<{
  points: Pt[];
  worldW: number;
  worldH: number;
  camX: number;
  camY: number;
  accent: string;
}> = ({ points, worldW, worldH, camX, camY, accent }) => {
  const d = smoothPathClosed(points);
  return (
    <svg
      width={worldW}
      height={worldH}
      style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}
    >
      <defs>
        <radialGradient id="flow-travelglow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={accent} stopOpacity={0.9} />
          <stop offset="60%" stopColor={accent} stopOpacity={0.25} />
          <stop offset="100%" stopColor={accent} stopOpacity={0} />
        </radialGradient>
      </defs>
      {/* Quầng sáng lan toả dưới đường đi */}
      <path d={d} fill="none" stroke={accent} strokeWidth={14} strokeOpacity={0.08} strokeLinecap="round" style={{ filter: "blur(8px)" }} />
      {/* Đường chấm mảnh (rail) */}
      <path d={d} fill="none" stroke="#6cc4ff" strokeWidth={2.5} strokeOpacity={0.35} strokeLinecap="round" strokeDasharray="2 18" />
      {/* Đường nét liền mờ làm xương sống */}
      <path d={d} fill="none" stroke="#6cc4ff" strokeWidth={1.2} strokeOpacity={0.18} strokeLinecap="round" />
      {/* Điểm sáng "đang du hành" bám theo camera */}
      <circle cx={camX} cy={camY} r={worldH * 0.18} fill="url(#flow-travelglow)" />
    </svg>
  );
};
