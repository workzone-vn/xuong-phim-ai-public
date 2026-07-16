import { BRAND } from "../brand/tokens";

// Per-scene background pattern. Faint, accent-tinted, full-frame, cheap.
export const SceneBg: React.FC<{ name?: string; accent: string; frame: number; width: number; height: number }> = ({ name, accent, frame, width, height }) => {
  switch (name) {
    case "dots": {
      const cols = 8, rows = 6;
      const dx = width / cols, dy = height / rows;
      return (
        <svg width={width} height={height} style={{ position: "absolute", inset: 0, opacity: 0.18 }}>
          {Array.from({ length: cols * rows }, (_, i) => {
            const cx = (i % cols) * dx + dx / 2 + Math.sin(frame * 0.02 + i) * 6;
            const cy = Math.floor(i / cols) * dy + dy / 2 + Math.cos(frame * 0.02 + i) * 6;
            return <circle key={i} cx={cx} cy={cy} r={2.5} fill={accent} />;
          })}
        </svg>
      );
    }
    case "grid": {
      const vSpacing = width / 8, hSpacing = height / 12;
      const driftX = (frame * 0.3) % vSpacing;
      const driftY = (frame * 0.3) % hSpacing;
      const vLines = Array.from({ length: 9 }, (_, i) => i * vSpacing);
      const hLines = Array.from({ length: 13 }, (_, i) => i * hSpacing);
      return (
        <svg width={width} height={height} style={{ position: "absolute", inset: 0, opacity: 0.12 }}>
          <g transform={`translate(${driftX} ${driftY})`}>
            {vLines.map((x, i) => <line key={`v${i}`} x1={x} y1={-hSpacing} x2={x} y2={height + hSpacing} stroke={accent} strokeWidth={1} />)}
            {hLines.map((y, i) => <line key={`h${i}`} x1={-vSpacing} y1={y} x2={width + vSpacing} y2={y} stroke={accent} strokeWidth={1} />)}
          </g>
        </svg>
      );
    }
    case "rings": {
      const cx = width / 2, cy = height * 0.4;
      const base = Math.min(width, height) * 0.16 * (1 + 0.12 * Math.sin(frame * 0.04));
      return (
        <svg width={width} height={height} style={{ position: "absolute", inset: 0, opacity: 0.16 }}>
          {[1, 2, 3, 4].map((k) => <circle key={k} cx={cx} cy={cy} r={base * k} fill="none" stroke={accent} strokeWidth={1.5} />)}
        </svg>
      );
    }
    case "rays": {
      const cx = width / 2, cy = height * 0.45;
      const len = Math.hypot(width, height);
      return (
        <svg width={width} height={height} style={{ position: "absolute", inset: 0, opacity: 0.12 }}>
          <g transform={`rotate(${frame * 0.25} ${cx} ${cy})`}>
            {Array.from({ length: 12 }, (_, i) => {
              const a = (i / 12) * Math.PI * 2;
              return <line key={i} x1={cx} y1={cy} x2={cx + Math.cos(a) * len} y2={cy + Math.sin(a) * len} stroke={accent} strokeWidth={1} />;
            })}
          </g>
        </svg>
      );
    }
    case "network":
    default: {
      const nodes = Array.from({ length: 14 }, (_, i) => {
        const bx = ((i * 97) % 100) / 100, by = ((i * 53) % 100) / 100;
        return { x: bx * width + Math.sin(frame * 0.01 + i) * 26, y: by * height + Math.cos(frame * 0.012 + i * 1.3) * 26 };
      });
      const lines: [number, number][] = [];
      for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[i].x - nodes[j].x, dy = nodes[i].y - nodes[j].y;
        if (dx * dx + dy * dy < (width * 0.28) ** 2) lines.push([i, j]);
      }
      return (
        <svg width={width} height={height} style={{ position: "absolute", inset: 0, opacity: 0.22 }}>
          {lines.map(([a, b], k) => <line key={k} x1={nodes[a].x} y1={nodes[a].y} x2={nodes[b].x} y2={nodes[b].y} stroke={accent} strokeWidth={1} />)}
          {nodes.map((n, i) => <circle key={i} cx={n.x} cy={n.y} r={2.5 + 1.5 * Math.abs(Math.sin(frame * 0.05 + i))} fill={accent} />)}
        </svg>
      );
    }
  }
};
