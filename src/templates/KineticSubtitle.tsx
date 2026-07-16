import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, spring, Sequence, Audio, staticFile } from "remotion";
import { transitionFrames } from "../../shared/sfx.mjs";
import { transitionFileAt, NO_TRANSITION } from "../../shared/sfxLibrary.mjs";
import { Soundtrack } from "../components/Soundtrack";
import { EndCard } from "../components/EndCard";
import { Logo } from "../components/Logo";
import { BRAND } from "../brand/tokens";
import { Motif, StatBadge, ACCENT_HEX, type SceneSpec } from "../components/MotifScene";
import { SceneBg } from "../components/SceneBg";
import { StickerOverlay } from "../components/StickerOverlay";
import { ImageCardOverlay, type ImageAsset, type ImageSpec } from "../components/ImageCardOverlay";
import "../components/FontLoader";
import type { Caption } from "../components/types";

type Props = {
  voPath: string;
  captions: Caption[];
  ctaText?: string;
  ctaSubtext?: string;
  musicPath?: string | null;
  musicVolume?: number;
  title?: string;
  sceneSpecs?: SceneSpec[];
  ctaAudioPath?: string | null;
  cta_duration?: number;
  sfxMode?: string;
  sfxVolume?: number;
  sfxTransition?: string;
  sfxImpact?: string;
  sfxBeats?: number[] | null;
  stickerSpecs?: (string | null)[] | null;
  stickersOn?: boolean;
  hideOutro?: boolean;
  images?: ImageAsset[] | null;
  imageSpecs?: ImageSpec[] | null;
};

const ACCENTS = [BRAND.cyan.primary, BRAND.accent.gold, BRAND.accent.purple, BRAND.accent.green, BRAND.accent.orange];
const GENERIC_ENDCARD_SEC = 4;

type Cat = "ai" | "money" | "time" | "data" | "message" | "growth" | "spark";
const KEYWORDS: [Cat, string[]][] = [
  ["money", ["doanh thu", "chi phí", "tiền", "lương", "ngân sách", "roi", "lợi nhuận", "tiết kiệm", "phần trăm", "%", "triệu", "tỷ", "đồng", "giá"]],
  ["time", ["thời gian", "phút", "giờ", "ngày", "đêm", "nhanh", "tức thì", "realtime", "real-time", "liên tục", "24"]],
  ["data", ["báo cáo", "report", "dữ liệu", "data", "dashboard", "số liệu", "phân tích", "thống kê", "biểu đồ", "kpi"]],
  ["message", ["email", "tin nhắn", "cskh", "khách", "chat", "trả lời", "nội dung", "marketing", "slack", "kênh"]],
  ["growth", ["tăng", "giảm", "hiệu quả", "tối ưu", "cải thiện", "vượt", "tăng trưởng", "doanh số"]],
  ["ai", ["ai", "agent", "tự động", "automation", "robot", "mô hình", "thông minh", "claude", "gpt", "core", "hệ thống"]],
];
function categoryFor(text: string): Cat {
  const t = ` ${text.toLowerCase()} `;
  for (const [cat, kws] of KEYWORDS) if (kws.some((k) => t.includes(k))) return cat;
  return "spark";
}

export const KineticSubtitle: React.FC<Props> = ({ voPath, captions, ctaText, ctaSubtext, musicPath, musicVolume, sceneSpecs, ctaAudioPath, cta_duration, sfxMode, sfxVolume, sfxTransition, sfxImpact, sfxBeats, stickerSpecs, stickersOn, hideOutro, images, imageSpecs }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames, width, height } = useVideoConfig();
  const portrait = height >= width;
  const minDim = Math.min(width, height);

  const endCardSec = hideOutro ? 0 : (cta_duration ?? GENERIC_ENDCARD_SEC);
  const ENDCARD_START = durationInFrames - Math.round(fps * endCardSec);
  // Khoảng lặng trước khi đọc CTA (giọng bài đọc kết thúc ở ENDCARD_START) — đồng bộ
  // với CTA_LEAD_SEC trong gui/server/lib/timing.mjs (đã cộng vào cta_duration).
  const CTA_LEAD = Math.round(fps * 0.5);
  const SFX_WHOOSH = sfxTransition || "sfx/whoosh-soft.mp3";
  const SFX_IMPACT = sfxImpact || "sfx/ding.mp3";
  const sfxOn = !!sfxMode && sfxMode !== "off";
  const sfxVol = sfxVolume ?? 0.25;
  // "Không có" tắt riêng tiếng chuyển cảnh (ding CTA vẫn giữ vì dùng sfxOn bên dưới).
  const whooshOff = sfxTransition === NO_TRANSITION;
  const sfxFrames = sfxOn && !whooshOff ? transitionFrames(captions, sceneSpecs, sfxMode, fps, sfxBeats ?? undefined).filter((f) => f < ENDCARD_START) : [];
  // End-card fade in NGAY TRƯỚC ENDCARD_START (crossfade đè lên cảnh cuối) để không có
  // khoảng trống đen khi caption cuối biến mất trước lúc end-card hiện.
  const ENDCARD_FADE = Math.round(fps * 0.5);
  const endCardOpacity = interpolate(frame, [ENDCARD_START - ENDCARD_FADE, ENDCARD_START], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  const t = frame / fps;
  const idx = captions.findIndex((c) => t >= c.t[0] && t < c.t[1]);
  const active = idx >= 0 ? captions[idx] : null;
  const spec = idx >= 0 && sceneSpecs ? sceneSpecs[idx] : undefined;
  const accent = spec?.accent ? (ACCENT_HEX[spec.accent] || BRAND.cyan.primary) : ACCENTS[(idx < 0 ? 0 : idx) % ACCENTS.length];
  const cat = active ? categoryFor(active.text) : "spark";

  let enter = 0, exit = 1, localFrame = 0;
  if (active) {
    localFrame = frame - active.t[0] * fps;
    const total = (active.t[1] - active.t[0]) * fps;
    enter = spring({ fps, frame: localFrame, config: { damping: 11, stiffness: 110, mass: 0.8 } });
    exit = interpolate(localFrame, [total - 9, total], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  }
  const sceneOp = enter * exit;
  const iconTop = Math.round(height * (portrait ? 0.2 : 0.1));
  const iconSize = Math.round(minDim * (portrait ? 0.32 : 0.27));
  const capFont = Math.round(minDim * (portrait ? 0.05 : 0.044));

  // Khi cảnh có chữ ở giữa (headline/stat) hoặc phụ đề dài → khoảng trống giữa stat và phụ đề
  // quá hẹp, sticker sẽ đè chữ. Trường hợp này: đặt sticker VÀO Ô ICON (thay icon) ở trên,
  // nơi luôn trống. Cảnh thưa (không headline/stat + phụ đề ngắn) thì giữ sticker ở dải dưới.
  const stickerKey = active && Array.isArray(stickerSpecs) ? stickerSpecs[idx] : null;
  const estCharsPerLine = Math.max(8, Math.round((width * (portrait ? BRAND.safeZone.contentWidth : 0.84)) / (capFont * 0.62)));
  const capLines = active ? Math.ceil(active.text.length / estCharsPerLine) : 1;
  const stickerInIcon = !!stickerKey && stickersOn && (!!spec?.headline || !!spec?.stat || capLines >= 3);
  // Frame 0 = HOOK: ẩn logo trong cảnh mở đầu, fade vào sau hook (brand để cuối + end-card).
  const hookEndFrame = Math.round((captions[0]?.t?.[1] ?? 2.5) * fps);
  const logoOpacity = frame >= ENDCARD_START ? 0
    : interpolate(frame, [hookEndFrame, hookEndFrame + fps * 0.5], [0, 0.8], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ background: BRAND.gradients.bgMain, overflow: "hidden" }}>
      <Soundtrack voPath={voPath} musicPath={musicPath} musicVolume={musicVolume} />

      <SceneBg name={spec?.bg || "network"} accent={accent} frame={frame} width={width} height={height} />
      <GlowBlobs accent={accent} frame={frame} width={width} height={height} />

      <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: Math.round(height * (portrait ? BRAND.safeZone.top : 0.045)) }}>
        <div style={{ opacity: logoOpacity }}><Logo width={Math.round(width * 0.3)} /></div>
      </AbsoluteFill>

      {active && frame < ENDCARD_START ? (
        <>
          {/* Hero visual: Claude-directed motif (nếu có spec) hoặc icon theo keyword.
              Ẩn khi sticker chiếm ô icon (stickerInIcon) để sticker thay thế icon. */}
          {!stickerInIcon && (
            <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: iconTop }}>
              <div style={{ position: "relative", width: iconSize, height: iconSize, opacity: sceneOp, transform: `scale(${interpolate(enter, [0, 1], [0.55, 1])})` }}>
                <Burst size={iconSize} accent={accent} localFrame={localFrame} />
                {spec ? (
                  <Motif name={spec.motif || "spark"} size={iconSize} color={accent} frame={frame} enter={enter} variant={spec.variant} />
                ) : (
                  <>
                    <OrbitRing size={iconSize} accent={accent} frame={frame} />
                    <div style={{ position: "absolute", inset: "16%", display: "grid", placeItems: "center" }}>
                      <Icon cat={cat} size={Math.round(iconSize * 0.66)} accent={accent} frame={frame} enter={enter} />
                    </div>
                  </>
                )}
              </div>
            </AbsoluteFill>
          )}

          {/* Headline + stat (chỉ khi có spec từ Claude) hoặc visualizer */}
          <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
            <div style={{ marginTop: portrait ? height * 0.02 : 0, opacity: sceneOp, display: "flex", flexDirection: "column", alignItems: "center", gap: Math.round(minDim * 0.02) }}>
              {spec ? (
                <>
                  {spec.headline ? (
                    <div style={{ fontFamily: BRAND.font, fontWeight: 800, fontSize: Math.round(minDim * (portrait ? 0.058 : 0.05)), color: BRAND.text.strong, textAlign: "center", maxWidth: width * (portrait ? BRAND.safeZone.contentWidth : 0.86), letterSpacing: -0.8, textShadow: `0 2px 20px rgba(0,0,0,0.5)`, transform: `translateY(${interpolate(enter, [0, 1], [16, 0])}px)` }}>
                      {spec.headline}
                    </div>
                  ) : null}
                  {spec.stat ? <StatBadge value={spec.stat.value} label={spec.stat.label} color={accent} size={minDim} /> : null}
                </>
              ) : (
                <Waveform accent={accent} frame={frame} width={Math.round(width * 0.7)} bars={portrait ? 26 : 40} />
              )}
            </div>
          </AbsoluteFill>

          {/* Phụ đề karaoke */}
          <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: Math.round(height * (portrait ? BRAND.safeZone.bottom : 0.08)) }}>
            <div style={{
              fontFamily: BRAND.font, fontWeight: 700, fontSize: capFont, lineHeight: 1.28, color: BRAND.text.strong,
              textAlign: "center", maxWidth: Math.round(width * (portrait ? BRAND.safeZone.contentWidth : 0.84)), padding: "14px 28px",
              background: BRAND.caption.veil, backdropFilter: `blur(${BRAND.caption.blur}px)`, borderRadius: BRAND.caption.radius,
              letterSpacing: -0.4, textShadow: BRAND.caption.shadow, opacity: sceneOp,
              transform: `translateY(${interpolate(enter, [0, 1], [26, 0])}px)`, borderBottom: `3px solid ${accent}`,
            }}>
              <Karaoke caption={active} t={t} accent={accent} />
            </div>
          </AbsoluteFill>
        </>
      ) : null}

      <ImageCardOverlay
        captions={captions} images={images} imageSpecs={imageSpecs}
        frame={frame} fps={fps} width={width} height={height}
        endCardStart={ENDCARD_START}
      />
      {/* stickerInIcon: cảnh nhiều chữ → sticker thay icon ở ô trên (cỡ ~icon, luôn trống).
          Ngược lại: đặt vào dải trống giữa stat/headline và phụ đề, cỡ nhỏ để lọt. */}
      <StickerOverlay
        captions={captions} stickerSpecs={stickerSpecs} stickersOn={stickersOn}
        frame={frame} fps={fps} width={width} height={height}
        endCardStart={ENDCARD_START}
        {...(stickerInIcon
          ? { centerTop: iconTop, sizeFactor: portrait ? 0.3 : 0.26 }
          : { centerBottom: Math.round(height * (portrait ? 0.3 : 0.18)), sizeFactor: 0.15 })}
      />

      {!hideOutro && frame >= ENDCARD_START - ENDCARD_FADE ? (
        <AbsoluteFill style={{ opacity: endCardOpacity }}><EndCard ctaText={ctaText} subText={ctaSubtext} /></AbsoluteFill>
      ) : null}
      {ctaAudioPath ? (
        <Sequence from={ENDCARD_START + CTA_LEAD}>
          <Audio src={staticFile(ctaAudioPath)} />
        </Sequence>
      ) : null}
      {sfxFrames.map((f, i) => {
        const src = transitionFileAt(SFX_WHOOSH, i);
        return src ? (
          <Sequence key={`sfx-${f}`} from={f} durationInFrames={Math.round(fps * 0.6)}><Audio src={staticFile(src)} volume={sfxVol} /></Sequence>
        ) : null;
      })}
      {sfxOn ? (
        <Sequence from={ENDCARD_START} durationInFrames={Math.round(fps * 1.2)}><Audio src={staticFile(SFX_IMPACT)} volume={sfxVol} /></Sequence>
      ) : null}
    </AbsoluteFill>
  );
};

// Karaoke: từ đã đọc = sáng, từ đang đọc = bật màu accent + nhảy lên, từ chưa tới = mờ.
const Karaoke: React.FC<{ caption: Caption; t: number; accent: string }> = ({ caption, t, accent }) => {
  const words = caption.words && caption.words.length
    ? caption.words
    : caption.text.split(/\s+/).filter(Boolean).map((w) => ({ t: caption.t, text: w }));
  return (
    <span style={{ display: "inline" }}>
      {words.map((w, i) => {
        const done = t >= w.t[1];
        const current = t >= w.t[0] && t < w.t[1];
        const color = current ? accent : done ? BRAND.text.strong : "rgba(255,255,255,0.4)";
        return (
          <span
            key={i}
            style={{
              color,
              fontWeight: current ? 800 : 700,
              display: "inline-block",
              transform: current ? "translateY(-3px) scale(1.06)" : "none",
              transition: "transform .08s, color .08s",
              textShadow: current ? `0 0 22px ${accent}aa` : undefined,
            }}
          >
            {w.text}
            {i < words.length - 1 ? " " : ""}
          </span>
        );
      })}
    </span>
  );
};

// Visualizer: dải cột nhún lên xuống (mirror), trông như sóng âm.
const Waveform: React.FC<{ accent: string; frame: number; width: number; bars: number }> = ({ accent, frame, width, bars }) => {
  const gap = 4;
  const bw = Math.max(3, Math.round((width - gap * (bars - 1)) / bars));
  const maxH = Math.round(width * 0.14);
  return (
    <div style={{ display: "flex", alignItems: "center", gap, height: maxH * 2 }}>
      {Array.from({ length: bars }, (_, i) => {
        const env = 0.4 + 0.6 * Math.sin((i / bars) * Math.PI); // cao ở giữa
        const h = Math.max(4, (0.25 + 0.75 * Math.abs(Math.sin(frame * 0.16 + i * 0.5))) * maxH * env);
        return <div key={i} style={{ width: bw, height: h, borderRadius: bw, background: `linear-gradient(${accent}, ${BRAND.cyan.soft})`, opacity: 0.85 }} />;
      })}
    </div>
  );
};

const Burst: React.FC<{ size: number; accent: string; localFrame: number }> = ({ size, accent, localFrame }) => {
  if (localFrame > 26) return null;
  const p = interpolate(localFrame, [0, 26], [0, 1], { extrapolateRight: "clamp" });
  const dist = p * size * 0.8;
  const op = 1 - p;
  return (
    <svg width={size} height={size} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
      {Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2;
        return <circle key={i} cx={size / 2 + Math.cos(a) * dist} cy={size / 2 + Math.sin(a) * dist} r={4 * op + 1} fill={accent} opacity={op} />;
      })}
    </svg>
  );
};

const OrbitRing: React.FC<{ size: number; accent: string; frame: number }> = ({ size, accent, frame }) => {
  const rot = frame * 0.6;
  const r = size / 2 - 4;
  return (
    <svg width={size} height={size} style={{ position: "absolute", inset: 0 }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={`${accent}33`} strokeWidth={2} strokeDasharray="3 14" transform={`rotate(${rot} ${size / 2} ${size / 2})`} />
      <circle cx={size / 2} cy={size / 2} r={r - 14} fill={`${accent}12`} />
      {[0, 120, 240].map((deg) => {
        const a = ((rot + deg) * Math.PI) / 180;
        return <circle key={deg} cx={size / 2 + Math.cos(a) * r} cy={size / 2 + Math.sin(a) * r} r={5} fill={accent} />;
      })}
    </svg>
  );
};

const GlowBlobs: React.FC<{ accent: string; frame: number; width: number; height: number }> = ({ accent, frame, width, height }) => {
  const r = Math.round(Math.min(width, height) * 0.6);
  const blob = (x: number, y: number, color: string): React.CSSProperties => ({ position: "absolute", left: x - r / 2, top: y - r / 2, width: r, height: r, borderRadius: "50%", background: `radial-gradient(circle, ${color}, transparent 70%)` });
  return (
    <AbsoluteFill style={{ opacity: 0.5 }}>
      <div style={blob(width * 0.3 + Math.sin(frame * 0.012) * width * 0.12, height * 0.4 + Math.cos(frame * 0.01) * height * 0.1, `${accent}3a`)} />
      <div style={blob(width * 0.7 + Math.cos(frame * 0.009) * width * 0.12, height * 0.62 + Math.sin(frame * 0.013) * height * 0.1, `${BRAND.cyan.soft}22`)} />
    </AbsoluteFill>
  );
};

const Icon: React.FC<{ cat: Cat; size: number; accent: string; frame: number; enter: number }> = ({ cat, size, accent, frame, enter }) => {
  const s = size, col = accent;
  const w2 = Math.max(3, Math.round(size * 0.028));
  const common = { fill: "none", stroke: col, strokeWidth: w2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const float = Math.sin(frame * 0.06) * (size * 0.02);
  const pulse = 0.5 + 0.5 * Math.sin(frame * 0.08);
  const wrap = (children: React.ReactNode) => <svg width={s} height={s} viewBox="0 0 100 100" style={{ transform: `translateY(${float}px)`, filter: `drop-shadow(0 0 18px ${col}77)` }}>{children}</svg>;
  switch (cat) {
    case "ai":
      return wrap(<g {...common}><rect x={28} y={30} width={44} height={38} rx={10} /><line x1={50} y1={18} x2={50} y2={30} /><circle cx={50} cy={14} r={4} fill={col} /><circle cx={41} cy={47} r={4} fill={col} stroke="none" opacity={0.5 + 0.5 * pulse} /><circle cx={59} cy={47} r={4} fill={col} stroke="none" opacity={0.5 + 0.5 * pulse} /><line x1={42} y1={59} x2={58} y2={59} /><line x1={24} y1={44} x2={28} y2={44} /><line x1={72} y1={44} x2={76} y2={44} /></g>);
    case "money":
      return wrap(<g {...common}><circle cx={50} cy={50} r={26} /><path d="M58 40 q-8 -6 -14 0 q-6 6 4 9 q10 3 4 9 q-6 6 -14 0" /><line x1={50} y1={28} x2={50} y2={34} /><line x1={50} y1={66} x2={50} y2={72} /></g>);
    case "time": {
      const hand = frame * 1.5;
      return wrap(<g {...common}><circle cx={50} cy={50} r={28} /><line x1={50} y1={50} x2={50} y2={32} transform={`rotate(${hand} 50 50)`} /><line x1={50} y1={50} x2={64} y2={50} transform={`rotate(${hand * 0.5} 50 50)`} /><circle cx={50} cy={50} r={3} fill={col} stroke="none" /></g>);
    }
    case "data":
      return wrap(<g {...common}><line x1={24} y1={74} x2={78} y2={74} />{[0, 1, 2, 3].map((b) => { const h = (18 + b * 10) * (0.6 + 0.4 * Math.sin(frame * 0.07 + b)); return <rect key={b} x={28 + b * 13} y={74 - h} width={8} height={h} rx={2} fill={`${col}cc`} stroke="none" />; })}</g>);
    case "message":
      return wrap(<g {...common}><path d="M26 36 q0 -8 8 -8 h32 q8 0 8 8 v18 q0 8 -8 8 H44 l-12 10 v-10 h-2 q-4 0 -4 -8 z" />{[40, 50, 60].map((cx, i) => <circle key={cx} cx={cx} cy={46} r={3} fill={col} stroke="none" opacity={0.4 + 0.6 * Math.abs(Math.sin(frame * 0.1 + i))} />)}</g>);
    case "growth": {
      const draw = interpolate(enter, [0, 1], [0, 1]);
      return wrap(<g {...common}><polyline points="26,68 42,52 54,60 74,32" strokeDasharray={120} strokeDashoffset={120 * (1 - draw)} /><polyline points="62,32 74,32 74,44" /></g>);
    }
    default: {
      const sc = 0.9 + 0.1 * pulse;
      return wrap(<g transform={`rotate(45 50 50) scale(${sc})`} style={{ transformOrigin: "50px 50px" }}><rect x={34} y={34} width={32} height={32} rx={6} fill={col} opacity={0.9} /><rect x={42} y={42} width={16} height={16} rx={3} fill={BRAND.bg.deep} /></g>);
    }
  }
};
