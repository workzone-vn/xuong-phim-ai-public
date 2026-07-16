import { useMemo } from "react";

// PRNG xác định (mulberry32) để các ngôi sao cố định qua mọi lần render.
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Star = { x: number; y: number; r: number; base: number; tw: number; ph: number };

// Trường sao có parallax: lớp nền trôi chậm hơn camera (factor < 1) để tạo chiều sâu
// như đang bay trong vũ trụ. camX/camY là vị trí camera (toạ độ thế giới).
export const Starfield: React.FC<{
  width: number;
  height: number;
  frame: number;
  camX: number;
  camY: number;
}> = ({ width, height, frame, camX, camY }) => {
  const layers = useMemo(() => {
    const rng = mulberry32(20260627);
    // 3 lớp parallax: xa (mờ, nhỏ, chậm) → gần (sáng, to, nhanh hơn chút).
    const specs = [
      { count: 70, factor: 0.12, rMin: 0.6, rMax: 1.3, opacity: 0.5 },
      { count: 45, factor: 0.22, rMin: 1.0, rMax: 2.0, opacity: 0.7 },
      { count: 22, factor: 0.34, rMin: 1.6, rMax: 2.8, opacity: 0.9 },
    ];
    return specs.map((spec) => {
      const tile = Math.max(width, height) * 2.2;
      const stars: Star[] = Array.from({ length: spec.count }, () => ({
        x: rng() * tile,
        y: rng() * tile,
        r: spec.rMin + rng() * (spec.rMax - spec.rMin),
        base: spec.opacity,
        tw: 0.3 + rng() * 0.7,
        ph: rng() * Math.PI * 2,
      }));
      return { stars, factor: spec.factor, tile };
    });
  }, [width, height]);

  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
      {layers.map((layer, li) => {
        // Cuộn tuần hoàn theo tile để sao không bao giờ "hết".
        const ox = -(camX * layer.factor) % layer.tile;
        const oy = -(camY * layer.factor) % layer.tile;
        return (
          <svg
            key={li}
            width={width}
            height={height}
            style={{ position: "absolute", inset: 0 }}
          >
            {layer.stars.map((s, i) => {
              const tw = 0.55 + 0.45 * Math.sin(frame * 0.05 * s.tw + s.ph);
              // Lặp star trên 2x2 ô tile để phủ kín khung sau khi dịch.
              const cells = [
                [0, 0],
                [layer.tile, 0],
                [0, layer.tile],
                [layer.tile, layer.tile],
              ];
              return cells.map(([cx, cy], ci) => {
                const x = ((s.x + ox + cx) % layer.tile + layer.tile) % layer.tile - layer.tile / 4;
                const y = ((s.y + oy + cy) % layer.tile + layer.tile) % layer.tile - layer.tile / 4;
                if (x < -10 || x > width + 10 || y < -10 || y > height + 10) return null;
                return (
                  <circle
                    key={`${i}-${ci}`}
                    cx={x}
                    cy={y}
                    r={s.r}
                    fill="#cfe6ff"
                    opacity={s.base * tw}
                  />
                );
              });
            })}
          </svg>
        );
      })}
    </div>
  );
};
