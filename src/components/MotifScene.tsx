import { interpolate } from "remotion";
import { BRAND } from "../brand/tokens";

export type SceneSpec = {
  headline?: string;
  motif?: string;
  stat?: { value: string; label: string } | null;
  accent?: string;
  variant?: number;
  bg?: string;
};

export const ACCENT_HEX: Record<string, string> = {
  cyan: BRAND.cyan.primary,
  gold: BRAND.accent.gold,
  green: BRAND.accent.green,
  purple: BRAND.accent.purple,
  orange: BRAND.accent.orange,
};

// Một motif = cảnh đồ hoạ vector động (viewBox 0 0 200 200).
export const Motif: React.FC<{ name: string; size: number; color: string; frame: number; enter: number; variant?: number }> = ({ name, size, color, frame, enter, variant }) => {
  const st = Math.max(3, size * 0.018);
  const g = { fill: "none", stroke: color, strokeWidth: st, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const pulse = 0.5 + 0.5 * Math.sin(frame * 0.08);
  const draw = interpolate(enter, [0, 1], [0, 1]);
  const float = Math.sin(frame * 0.05) * (size * 0.015);
  const vt = ((variant ?? 0) % 3 + 3) % 3;
  const variantTransform = vt === 1 ? "translate(200,0) scale(-1,1)" : vt === 2 ? "rotate(-7 100 100)" : undefined;
  const wrap = (children: React.ReactNode) => (
    <svg width={size} height={size} viewBox="0 0 200 200" style={{ transform: `translateY(${float}px)`, filter: `drop-shadow(0 0 24px ${color}66)`, overflow: "visible" }}>
      {variantTransform ? <g transform={variantTransform}>{children}</g> : children}
    </svg>
  );

  switch (name) {
    case "ai_core": {
      const sat = [0, 1, 2, 3].map((i) => { const a = (frame * 0.6 + i * 90) * (Math.PI / 180); return { x: 100 + Math.cos(a) * 64, y: 100 + Math.sin(a) * 64 }; });
      return wrap(<g {...g}>
        {sat.map((s, i) => <line key={"l" + i} x1={100} y1={100} x2={s.x} y2={s.y} stroke={`${color}66`} />)}
        <g transform="translate(100 100)"><polygon points="0,-30 26,-15 26,15 0,30 -26,15 -26,-15" fill={`${color}22`} /><polygon points="0,-30 26,-15 26,15 0,30 -26,15 -26,-15" /><circle r={9} fill={color} stroke="none" opacity={0.6 + 0.4 * pulse} /></g>
        {sat.map((s, i) => <circle key={"c" + i} cx={s.x} cy={s.y} r={9} fill={color} stroke="none" />)}
      </g>);
    }
    case "growth":
      return wrap(<g {...g}>
        <line x1={34} y1={150} x2={166} y2={150} stroke={`${color}55`} /><line x1={40} y1={40} x2={40} y2={156} stroke={`${color}55`} />
        <polyline points="44,138 84,108 112,124 156,56" strokeDasharray={260} strokeDashoffset={260 * (1 - draw)} />
        <polygon points="138,56 156,56 156,74" fill={color} stroke="none" opacity={draw} />
        <polyline points="44,150 84,150 84,108" stroke="none" />
      </g>);
    case "bars": {
      const bs = [0, 1, 2, 3, 4];
      return wrap(<g {...g}>
        <line x1={30} y1={156} x2={170} y2={156} stroke={`${color}55`} />
        {bs.map((b) => { const h = (40 + b * 16) * (0.6 + 0.4 * Math.sin(frame * 0.07 + b)) * draw; return <rect key={b} x={40 + b * 25} y={156 - h} width={16} height={h} rx={3} fill={`${color}cc`} stroke="none" />; })}
      </g>);
    }
    case "money":
      return wrap(<g {...g}>
        <circle cx={100} cy={104} r={50} /><path d="M116 84 q-16 -12 -28 0 q-12 12 8 18 q20 6 8 18 q-12 12 -28 0" /><line x1={100} y1={62} x2={100} y2={74} /><line x1={100} y1={134} x2={100} y2={146} />
        <g opacity={0.5 + 0.5 * pulse}><path d="M150 50 l4 10 l10 4 l-10 4 l-4 10 l-4 -10 l-10 -4 l10 -4 z" fill={color} stroke="none" /></g>
      </g>);
    case "clock": {
      const h = frame * 1.4;
      return wrap(<g {...g}>
        <circle cx={100} cy={100} r={52} /><line x1={100} y1={100} x2={100} y2={66} transform={`rotate(${h} 100 100)`} /><line x1={100} y1={100} x2={128} y2={100} transform={`rotate(${h * 0.5} 100 100)`} /><circle cx={100} cy={100} r={6} fill={color} stroke="none" />
        <path d="M156 70 a60 60 0 0 1 0 60" stroke={`${color}66`} fill="none" /><path d="M168 64 a72 72 0 0 1 0 72" stroke={`${color}33`} fill="none" />
      </g>);
    }
    case "documents":
      return wrap(<g {...g}>
        <rect x={56} y={50} width={76} height={96} rx={8} transform="rotate(-8 94 98)" opacity={0.5} />
        <rect x={70} y={56} width={76} height={96} rx={8} />
        <line x1={84} y1={80} x2={132} y2={80} /><line x1={84} y1={98} x2={132} y2={98} /><line x1={84} y1={116} x2={116} y2={116} />
        <g transform="translate(120 130)" opacity={draw}><circle r={20} fill={`${color}22`} /><polyline points="-9,0 -2,8 11,-9" strokeWidth={st * 1.2} /></g>
      </g>);
    case "people": {
      const px = [60, 100, 140];
      return wrap(<g {...g}>
        {px.map((x, i) => <g key={i} transform={`translate(${x} ${110 + Math.sin(frame * 0.06 + i) * 4})`} opacity={i === 1 ? 1 : 0.7}><circle cx={0} cy={-22} r={14} /><path d="M-20 30 q0 -28 20 -28 q20 0 20 28" /></g>)}
        <line x1={74} y1={96} x2={86} y2={96} stroke={`${color}66`} /><line x1={114} y1={96} x2={126} y2={96} stroke={`${color}66`} />
      </g>);
    }
    case "compare":
      return wrap(<g {...g}>
        <rect x={28} y={56} width={64} height={88} rx={8} stroke={BRAND.accent.orange} opacity={0.8} /><line x1={40} y1={82} x2={80} y2={82} stroke={BRAND.accent.orange} /><line x1={40} y1={104} x2={80} y2={104} stroke={BRAND.accent.orange} opacity={0.6} />
        <rect x={108} y={56} width={64} height={88} rx={8} stroke={BRAND.accent.green} /><polyline points="120,104 134,118 158,80" stroke={BRAND.accent.green} strokeDasharray={90} strokeDashoffset={90 * (1 - draw)} />
        <text x={100} y={108} fontSize={22} fill={color} stroke="none" textAnchor="middle" fontFamily="sans-serif">vs</text>
      </g>);
    case "alert":
      return wrap(<g {...g}>
        <g opacity={0.6 + 0.4 * pulse}><polygon points="100,46 158,150 42,150" fill={`${color}1e`} /><polygon points="100,46 158,150 42,150" /></g>
        <line x1={100} y1={86} x2={100} y2={120} /><circle cx={100} cy={136} r={4} fill={color} stroke="none" />
      </g>);
    case "chat": {
      const dots = [82, 100, 118];
      return wrap(<g {...g}>
        <g opacity={0.55}><rect x={94} y={48} width={72} height={48} rx={16} stroke={`${color}88`} /><path d="M118 96 l0 16 l16 -16" stroke={`${color}88`} /></g>
        <rect x={40} y={78} width={86} height={56} rx={16} />
        <path d="M70 134 l-2 18 l18 -18" />
        {dots.map((cx, i) => <circle key={i} cx={cx} cy={106} r={5} fill={color} stroke="none" opacity={0.4 + 0.6 * (0.5 + 0.5 * Math.sin(frame * 0.12 + i * 1.2))} />)}
      </g>);
    }
    case "email": {
      const t = (frame % 90) / 90;
      const ex = 60 + t * 80, ey = 70 + Math.sin(t * Math.PI) * -26;
      return wrap(<g {...g}>
        <rect x={50} y={66} width={100} height={72} rx={10} />
        <polyline points="50,72 100,108 150,72" strokeDasharray={140} strokeDashoffset={140 * (1 - draw)} />
        <circle cx={ex} cy={ey} r={4} fill={BRAND.accent.gold} stroke="none" opacity={0.5 + 0.5 * Math.sin(t * Math.PI)} />
      </g>);
    }
    case "funnel": {
      const drops = [0, 1, 2].map((i) => ({ x: 88 + i * 12, y: 54 + ((frame * 1.6 + i * 34) % 86) }));
      return wrap(<g {...g}>
        <polygon points="50,52 150,52 116,104 116,140 84,140 84,104" />
        {drops.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={4} fill={`${color}cc`} stroke="none" opacity={d.y < 130 ? 1 : 0.2} />)}
        <g transform="translate(100 158)" opacity={0.6 + 0.4 * pulse}><circle r={14} stroke={BRAND.accent.gold} /><polyline points="-6,0 -1,6 8,-7" stroke={BRAND.accent.gold} strokeWidth={st * 1.1} /></g>
      </g>);
    }
    case "gear": {
      const teeth = (cx: number, cy: number, R: number, n: number) => Array.from({ length: n }, (_, i) => { const a = (i * 360 / n) * Math.PI / 180; return <line key={i} x1={cx + Math.cos(a) * R} y1={cy + Math.sin(a) * R} x2={cx + Math.cos(a) * (R + 12)} y2={cy + Math.sin(a) * (R + 12)} />; });
      return wrap(<g {...g}>
        <g transform={`rotate(${frame * 0.6} 86 90)`}><circle cx={86} cy={90} r={34} /><circle cx={86} cy={90} r={10} />{teeth(86, 90, 34, 8)}</g>
        <g transform={`rotate(${-frame * 1.0} 142 138)`} opacity={0.8} stroke={BRAND.accent.gold}><circle cx={142} cy={138} r={20} /><circle cx={142} cy={138} r={6} />{teeth(142, 138, 20, 6)}</g>
      </g>);
    }
    case "target": {
      return wrap(<g {...g}>
        <circle cx={100} cy={100} r={52} opacity={0.5} /><circle cx={100} cy={100} r={34} opacity={0.75} /><circle cx={100} cy={100} r={16} />
        <circle cx={100} cy={100} r={4} fill={color} stroke="none" />
        <g stroke={BRAND.accent.orange}><line x1={150} y1={50} x2={104} y2={96} strokeDasharray={70} strokeDashoffset={70 * (1 - draw)} /><polyline points="138,50 150,50 150,62" opacity={draw} /></g>
      </g>);
    }
    case "rocket": {
      const fl = 0.7 + 0.3 * pulse;
      return wrap(<g {...g}>
        <path d="M100 44 q22 26 22 64 l-44 0 q0 -38 22 -64 z" />
        <circle cx={100} cy={84} r={11} />
        <path d="M78 108 q-18 6 -18 30 l18 -10 z" /><path d="M122 108 q18 6 18 30 l-18 -10 z" />
        <path d={`M88 108 q12 ${20 * fl + 22} 12 ${30 * fl + 16} q0 -${8 * fl + 4} 12 -${30 * fl + 16}`} stroke={BRAND.accent.orange} fill={`${BRAND.accent.orange}33`} opacity={fl} />
        <line x1={150} y1={70} x2={158} y2={70} stroke={`${color}55`} /><line x1={150} y1={90} x2={162} y2={90} stroke={`${color}55`} />
      </g>);
    }
    case "shield":
      return wrap(<g {...g}>
        <g opacity={0.85 + 0.15 * pulse}><path d="M100 44 l46 18 l0 40 q0 38 -46 58 q-46 -20 -46 -58 l0 -40 z" /></g>
        <polyline points="78,102 94,120 126,80" stroke={BRAND.accent.green} strokeWidth={st * 1.3} strokeDasharray={90} strokeDashoffset={90 * (1 - draw)} />
      </g>);
    case "calendar": {
      const hi = Math.floor(frame * 0.05) % 6;
      const cells = Array.from({ length: 6 }, (_, i) => ({ x: 60 + (i % 3) * 30, y: 108 + Math.floor(i / 3) * 26, on: i === hi }));
      return wrap(<g {...g}>
        <rect x={50} y={64} width={100} height={88} rx={10} />
        <line x1={50} y1={92} x2={150} y2={92} stroke={`${color}88`} />
        <line x1={74} y1={52} x2={74} y2={72} stroke={BRAND.accent.gold} /><line x1={126} y1={52} x2={126} y2={72} stroke={BRAND.accent.gold} />
        {cells.map((c, i) => <rect key={i} x={c.x} y={c.y} width={18} height={16} rx={3} fill={c.on ? color : `${color}33`} stroke="none" opacity={c.on ? 0.6 + 0.4 * pulse : 0.5} />)}
      </g>);
    }
    case "lightbulb": {
      const rays = [0, 60, 120, 180, 240, 300];
      return wrap(<g {...g}>
        {rays.map((d) => { const a = d * Math.PI / 180; return <line key={d} x1={100 + Math.cos(a) * 50} y1={88 + Math.sin(a) * 50} x2={100 + Math.cos(a) * 64} y2={88 + Math.sin(a) * 64} stroke={BRAND.accent.gold} opacity={0.3 + 0.7 * pulse} />; })}
        <circle cx={100} cy={88} r={36} />
        <path d="M86 116 q14 10 28 0" /><rect x={88} y={124} width={24} height={16} rx={4} /><line x1={92} y1={148} x2={108} y2={148} />
        <path d="M100 70 l0 32 M88 84 l24 0" stroke={`${color}99`} />
      </g>);
    }
    case "database": {
      const scan = 70 + ((frame * 1.4) % 70);
      return wrap(<g {...g}>
        {[0, 1, 2].map((i) => { const y = 66 + i * 30; return <g key={i}><ellipse cx={100} cy={y} rx={44} ry={14} /><path d={`M56 ${y} l0 30`} /><path d={`M144 ${y} l0 30`} /><circle cx={100} cy={y} r={3} fill={`${color}88`} stroke="none" /></g>; })}
        <ellipse cx={100} cy={156} rx={44} ry={14} />
        <line x1={62} y1={scan} x2={138} y2={scan} stroke={BRAND.accent.teal} opacity={0.55} />
      </g>);
    }
    case "globe": {
      const nodes = [0, 1].map((i) => { const a = (frame * 1.2 + i * 180) * Math.PI / 180; return { x: 100 + Math.cos(a) * 52, y: 100 + Math.sin(a) * 30 }; });
      return wrap(<g {...g}>
        <circle cx={100} cy={100} r={52} />
        <ellipse cx={100} cy={100} rx={20} ry={52} /><ellipse cx={100} cy={100} rx={42} ry={52} opacity={0.55} />
        <line x1={50} y1={84} x2={150} y2={84} opacity={0.55} /><line x1={50} y1={116} x2={150} y2={116} opacity={0.55} />
        {nodes.map((n, i) => <circle key={i} cx={n.x} cy={n.y} r={5} fill={BRAND.accent.teal} stroke="none" />)}
      </g>);
    }
    case "search": {
      const nudge = Math.sin(frame * 0.06) * 4;
      return wrap(<g {...g}>
        <g transform={`translate(${nudge} ${nudge})`}>
          <circle cx={92} cy={88} r={36} />
          <line x1={118} y1={114} x2={150} y2={146} strokeWidth={st * 1.4} />
          <line x1={76} y1={80} x2={108} y2={80} stroke={`${color}aa`} /><line x1={76} y1={94} x2={100} y2={94} stroke={`${color}aa`} />
          <path d="M104 70 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3 l7 -3 z" fill={BRAND.accent.gold} stroke="none" opacity={0.4 + 0.6 * pulse} />
        </g>
      </g>);
    }
    case "robot": {
      const blink = Math.sin(frame * 0.12) > 0.86 ? 0.12 : 1;
      return wrap(<g {...g}>
        <line x1={100} y1={42} x2={100} y2={58} /><circle cx={100} cy={38} r={6} fill={color} stroke="none" opacity={0.5 + 0.5 * pulse} />
        <rect x={58} y={58} width={84} height={72} rx={18} />
        <rect x={46} y={80} width={10} height={28} rx={4} /><rect x={144} y={80} width={10} height={28} rx={4} />
        <g fill={BRAND.cyan.primary} stroke="none" opacity={blink}><circle cx={84} cy={90} r={9} /><circle cx={116} cy={90} r={9} /></g>
        <line x1={82} y1={114} x2={118} y2={114} stroke={`${color}aa`} />
        <line x1={80} y1={130} x2={80} y2={150} /><line x1={120} y1={130} x2={120} y2={150} />
      </g>);
    }
    case "chip": {
      const pins = [0, 1, 2, 3];
      return wrap(<g {...g}>
        <rect x={66} y={66} width={68} height={68} rx={8} />
        <rect x={84} y={84} width={32} height={32} rx={5} fill={`${color}22`} opacity={0.5 + 0.5 * pulse} />
        <circle cx={100} cy={100} r={5} fill={color} stroke="none" opacity={0.6 + 0.4 * pulse} />
        {pins.map((i) => <g key={i} stroke={`${color}cc`}>
          <line x1={78 + i * 16} y1={50} x2={78 + i * 16} y2={66} /><line x1={78 + i * 16} y1={134} x2={78 + i * 16} y2={150} />
          <line x1={50} y1={78 + i * 16} x2={66} y2={78 + i * 16} /><line x1={134} y1={78 + i * 16} x2={150} y2={78 + i * 16} />
        </g>)}
      </g>);
    }
    case "cloud": {
      const up = (frame * 1.6) % 46;
      return wrap(<g {...g}>
        <path d="M70 132 a26 26 0 0 1 -2 -50 a30 30 0 0 1 58 -6 a24 24 0 0 1 6 56 z" fill={`${color}14`} />
        <g opacity={0.5 + 0.5 * pulse} stroke={BRAND.cyan.primary}><line x1={100} y1={140 - up * 0.3} x2={100} y2={108 - up * 0.3} /><polyline points="92,118 100,106 108,118" opacity={draw} /></g>
      </g>);
    }
    case "lock": {
      return wrap(<g {...g}>
        <path d="M76 92 l0 -16 a24 24 0 0 1 48 0 l0 16" />
        <rect x={62} y={92} width={76} height={64} rx={12} />
        <circle cx={100} cy={116} r={8} fill={`${color}33`} /><line x1={100} y1={116} x2={100} y2={138} />
        <circle cx={100} cy={124} r={34} stroke={`${color}33`} fill="none" opacity={0.3 + 0.5 * pulse} />
      </g>);
    }
    case "code": {
      const car = Math.sin(frame * 0.2) > 0 ? 0.9 : 0.2;
      return wrap(<g {...g}>
        <rect x={44} y={56} width={112} height={88} rx={12} stroke={`${color}66`} />
        <line x1={44} y1={78} x2={156} y2={78} stroke={`${color}66`} />
        <circle cx={56} cy={67} r={3} fill={BRAND.accent.orange} stroke="none" /><circle cx={68} cy={67} r={3} fill={BRAND.accent.gold} stroke="none" /><circle cx={80} cy={67} r={3} fill={BRAND.accent.green} stroke="none" />
        <polyline points="84,98 70,112 84,126" strokeWidth={st * 1.2} strokeDasharray={70} strokeDashoffset={70 * (1 - draw)} />
        <polyline points="116,98 130,112 116,126" strokeWidth={st * 1.2} strokeDasharray={70} strokeDashoffset={70 * (1 - draw)} />
        <line x1={98} y1={130} x2={108} y2={94} stroke={BRAND.cyan.primary} />
        <line x1={120} y1={134} x2={132} y2={134} stroke={color} opacity={car} />
      </g>);
    }
    case "link": {
      return wrap(<g {...g}>
        <g transform="rotate(-45 100 100)">
          <rect x={54} y={86} width={54} height={28} rx={14} />
          <rect x={92} y={86} width={54} height={28} rx={14} />
          <line x1={94} y1={100} x2={106} y2={100} opacity={0.3 + 0.7 * pulse} />
        </g>
      </g>);
    }
    case "layers": {
      return wrap(<g {...g}>
        {[2, 1, 0].map((i) => { const yo = 118 - i * 30 + Math.sin(frame * 0.06 + i) * 3; return <polygon key={i} points={`100,${yo - 18} 152,${yo} 100,${yo + 18} 48,${yo}`} fill={i === 2 ? `${color}22` : "none"} opacity={i === 0 ? 1 : 0.55 + 0.18 * i} />; })}
      </g>);
    }
    case "star": {
      const sp = (cx: number, cy: number, r: number) => Array.from({ length: 10 }, (_, i) => { const rr = i % 2 ? r * 0.42 : r; const a = (i * 36 - 90) * Math.PI / 180; return `${cx + Math.cos(a) * rr},${cy + Math.sin(a) * rr}`; }).join(" ");
      return wrap(<g {...g} stroke={BRAND.accent.gold}>
        <polygon points={sp(100, 96, 50)} fill={`${BRAND.accent.gold}22`} opacity={0.7 + 0.3 * pulse} />
        <polygon points={sp(52, 150, 15)} fill={BRAND.accent.gold} stroke="none" opacity={0.5} />
        <polygon points={sp(150, 150, 12)} fill={BRAND.accent.gold} stroke="none" opacity={0.4} />
      </g>);
    }
    case "play": {
      return wrap(<g {...g}>
        <circle cx={100} cy={100} r={52} opacity={0.85} />
        <polygon points="88,76 88,124 128,100" fill={color} stroke="none" opacity={0.85} />
        <circle cx={100} cy={100} r={52 + 8 * pulse} stroke={`${color}55`} fill="none" opacity={0.4 * (1 - pulse) + 0.1} />
      </g>);
    }
    case "flag": {
      const wv = (k: number) => Math.sin(frame * 0.12 + k) * 4;
      return wrap(<g {...g}>
        <line x1={66} y1={48} x2={66} y2={156} />
        <path d={`M66 54 q26 ${10 + wv(0)} 52 0 q26 -${10 + wv(2)} 52 0 l0 44 q-26 ${10 + wv(1)} -52 0 q-26 -${10 + wv(3)} -52 0 z`} fill={`${BRAND.accent.orange}22`} stroke={BRAND.accent.orange} />
        <circle cx={66} cy={156} r={5} fill={color} stroke="none" />
      </g>);
    }
    case "network": {
      const pts = [{ x: 60, y: 70 }, { x: 150, y: 60 }, { x: 100, y: 110 }, { x: 64, y: 150 }, { x: 148, y: 148 }];
      const edges = [[0, 2], [1, 2], [2, 3], [2, 4], [0, 1]];
      return wrap(<g {...g}>
        {edges.map(([a, b], i) => <line key={i} x1={pts[a].x} y1={pts[a].y} x2={pts[b].x} y2={pts[b].y} stroke={`${color}66`} />)}
        {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={i === 2 ? 11 : 7} fill={i === 2 ? color : `${color}cc`} stroke="none" opacity={i === 2 ? 0.7 + 0.3 * pulse : 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(frame * 0.09 + i))} />)}
      </g>);
    }
    case "trending_down": {
      return wrap(<g {...g}>
        <line x1={36} y1={50} x2={36} y2={156} stroke={`${color}55`} /><line x1={36} y1={156} x2={166} y2={156} stroke={`${color}55`} />
        <polyline points="46,66 86,96 114,80 156,138" stroke={BRAND.accent.green} strokeDasharray={260} strokeDashoffset={260 * (1 - draw)} />
        <polygon points="156,138 136,138 156,118" fill={BRAND.accent.green} stroke="none" opacity={draw} />
        <text x={74} y={88} fontSize={26} fill={`${color}aa`} stroke="none" textAnchor="middle" fontFamily="sans-serif">₫</text>
      </g>);
    }
    default: { // spark — kim cương brand + tia
      const sc = 0.9 + 0.12 * pulse;
      return wrap(<g>
        {[0, 45, 90, 135].map((d) => <line key={d} x1={100} y1={100} x2={100 + Math.cos(d * Math.PI / 180) * 86} y2={100 + Math.sin(d * Math.PI / 180) * 86} stroke={`${color}44`} strokeWidth={st} />)}
        <g transform={`rotate(45 100 100) scale(${sc})`} style={{ transformOrigin: "100px 100px" }}><rect x={68} y={68} width={64} height={64} rx={12} fill={color} opacity={0.9} /><rect x={84} y={84} width={32} height={32} rx={6} fill={BRAND.bg.deep} /></g>
      </g>);
    }
  }
};

// Badge số liệu nổi bật (ad-style).
export const StatBadge: React.FC<{ value: string; label: string; color: string; size: number }> = ({ value, label, color, size }) => (
  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
    <div style={{ fontFamily: BRAND.font, fontWeight: 800, fontSize: Math.round(size * 0.16), color, lineHeight: 1, letterSpacing: -1, textShadow: `0 0 26px ${color}aa` }}>{value}</div>
    {label ? <div style={{ fontFamily: BRAND.font, fontWeight: 600, fontSize: Math.round(size * 0.045), color: BRAND.text.muted, textTransform: "uppercase", letterSpacing: 1 }}>{label}</div> : null}
  </div>
);
