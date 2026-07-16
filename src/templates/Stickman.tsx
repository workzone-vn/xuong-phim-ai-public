import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, Easing, Loop, Sequence, Audio, staticFile, Img, OffthreadVideo } from "remotion";
import { Soundtrack } from "../components/Soundtrack";
import { StickmanEndCard, type EndcardTheme } from "../components/StickmanEndCard";
import { StickmanWordmark } from "../components/StickmanWordmark";
import { Karaoke } from "../components/Karaoke";
import { BRAND } from "../brand/tokens";
import { sceneWindows } from "../../shared/scenes.mjs";
import { extractKeywords } from "../../shared/keywords.mjs";
import { transitionFileAt, NO_TRANSITION } from "../../shared/sfxLibrary.mjs";
import "../components/FontLoader";
import type { Caption } from "../components/types";

type Fx = "music" | "sparkle" | "pop" | "shake" | "none";
type Scene = { prompt: string; kicker?: string; accent?: string; t?: [number, number]; image?: string; anim?: string | null; anim_sec?: number; anim_off?: boolean; fx?: Fx; keywords?: string[] };

type Props = {
  voPath: string;
  captions: Caption[];
  scenes?: Scene[];
  ctaText?: string;
  ctaSubtext?: string;
  ctaAudioPath?: string | null;
  cta_duration?: number;
  musicPath?: string | null;
  musicVolume?: number;
  sfxMode?: string;
  sfxVolume?: number;
  sfxTransition?: string;
  sfxImpact?: string;
  sfxBeats?: number[] | null;
  hideOutro?: boolean;
  subtitles?: boolean; // false = tắt phụ đề karaoke nướng cứng (dùng CC của YouTube thay thế)
  keywordsOn?: boolean; // false = tắt toàn bộ chip từ khoá nổi trên video
  kickersOn?: boolean;  // false = tắt banner tiêu đề cảnh (kicker) đầu mỗi cảnh
  imageFxOn?: boolean;  // false = tắt hiệu ứng LIÊN TỤC trên ảnh (Ken Burns, hạt sáng, hoạ tiết
                        // lặp) — chỉ giữ hiệu ứng lúc VÀO cảnh mới (crossfade + trượt + pop)
  brandText?: string | null;      // brand của CTA: watermark + endcard
  brandLogoPath?: string | null;  // logo ưu tiên hơn text; không có cả hai → WORK•ZONE
  endcardTheme?: EndcardTheme | null; // theme end-card theo style (null → doodle mặc định)
};

const ACCENTS = [BRAND.cyan.primary, BRAND.accent.gold, BRAND.accent.purple, BRAND.accent.green, BRAND.accent.orange];
// 6 kiểu Ken Burns nhẹ [scaleĐầu, scaleCuối, panXĐầu, panXCuối, panYĐầu, panYCuối] (% cho pan).
// Biên độ nhỏ + một chiều để không lộ mép, không giật. Xoay vòng theo cảnh cho đa dạng.
const KENBURNS = [
  [1.06, 1.15, 0, 0, 0, 0],            // zoom in
  [1.15, 1.06, 0, 0, 0, 0],            // zoom out
  [1.10, 1.14, -2, 2, 0, 0],           // lia trái -> phải
  [1.10, 1.14, 2, -2, 0, 0],           // lia phải -> trái
  [1.10, 1.15, 0, 0, 2, -2],           // lia dưới -> lên
  [1.11, 1.15, -1.6, 1.6, 1.3, -1.3],  // lia chéo
];
const ENDCARD_BASE_SEC = 4;
// Mực đen cho các hoạ tiết vẽ thêm (nốt nhạc, sparkle, pop) để hoà vào nét phác thảo đen-trắng.
const INK = "#161616";

export const Stickman: React.FC<Props> = ({
  voPath, captions, scenes, ctaText, ctaSubtext, ctaAudioPath, cta_duration,
  musicPath, musicVolume, sfxMode, sfxVolume, sfxTransition, sfxImpact, hideOutro, subtitles = true,
  keywordsOn = true, kickersOn = true, imageFxOn = true, brandText, brandLogoPath, endcardTheme,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames, width, height } = useVideoConfig();
  const minDim = Math.min(width, height);
  const safeScenes = Array.isArray(scenes) ? scenes : [];

  const endCardSec = hideOutro ? 0 : (cta_duration ?? ENDCARD_BASE_SEC);
  const ENDCARD_START = durationInFrames - Math.round(fps * endCardSec);
  const ENDCARD_FADE = Math.round(fps * 0.5);
  const endCardOpacity = interpolate(frame, [ENDCARD_START - ENDCARD_FADE, ENDCARD_START], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  const windows = sceneWindows(safeScenes, ENDCARD_START, fps);
  const XFADE = Math.round(fps * 0.4);
  const t = frame / fps;

  // Caption + accent hiện tại (karaoke).
  const cap = captions.find((c) => t >= c.t[0] && t < c.t[1]) || null;
  const activeSceneIdx = windows.findIndex((w) => frame >= w.startFrame && frame < w.endFrame);
  const accent = ACCENTS[(activeSceneIdx < 0 ? 0 : activeSceneIdx) % ACCENTS.length];
  const capFont = Math.round(Math.min(width, height) * (height >= width ? 0.05 : 0.044));

  // SFX ở ranh giới scene (whoosh) + impact khi vào end-card.
  const sfxOn = !!sfxMode && sfxMode !== "off";
  const sfxVol = sfxVolume ?? 0.25;
  const SFX_WHOOSH = sfxTransition || "sfx/whoosh-soft.mp3";
  const SFX_IMPACT = sfxImpact || "sfx/ding.mp3";
  // "Không có" tắt riêng tiếng chuyển cảnh (ding CTA vẫn giữ vì dùng sfxOn bên dưới).
  const whooshOff = sfxTransition === NO_TRANSITION;
  const sfxFrames = sfxOn && !whooshOff ? windows.map((w) => w.startFrame).filter((f) => f > 0 && f < ENDCARD_START) : [];

  return (
    <AbsoluteFill style={{ background: BRAND.gradients.bgMain, overflow: "hidden" }}>
      <Soundtrack voPath={voPath} musicPath={musicPath} musicVolume={musicVolume} />

      {/* Các cảnh: ảnh phác thảo full-bleed + "code làm sống động" (trượt vào + rung nhẹ
          "boil" + lắc) + crossfade. KHÔNG Ken Burns. */}
      {frame < ENDCARD_START ? safeScenes.map((sc, i) => {
        const w = windows[i];
        if (!w) return null;
        const inScene = frame >= w.startFrame - XFADE && frame < w.endFrame + XFADE;
        if (!inScene) return null;
        const local = frame - w.startFrame;

        // crossfade vào/ra
        const opIn = interpolate(frame, [w.startFrame - XFADE, w.startFrame], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        const opOut = interpolate(frame, [w.endFrame - XFADE, w.endFrame], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
        const opacity = Math.min(opIn, opOut);

        // Chuyển động MƯỢT: trượt vào ngắn lúc mở cảnh + zoom Ken Burns chậm.
        // KHÔNG xoay, KHÔNG rung, KHÔNG dao động tuần hoàn -> không gây nhức đầu.
        const dur = Math.max(1, w.endFrame - w.startFrame);
        const inT = interpolate(local, [0, fps * 0.3], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
        const dir = i % 2 === 0 ? 1 : -1;
        const slideX = (1 - inT) * dir * 2.5; // % trượt vào ngắn rồi dừng hẳn
        // KB tiến theo THỜI GIAN THỰC thay vì trải đều cả cảnh (cảnh 18s mà chia đều thì ~0.5%/s,
        // mắt không thấy). Chu kỳ 6s cho trọn dải; cảnh dài hơn ping-pong bằng cosine → luôn
        // chuyển động rõ (~1.5%/s), đảo chiều mượt, không vượt biên ảnh.
        const KB_CYCLE = fps * 6;
        const kb = (1 - Math.cos(Math.PI * ((local % (2 * KB_CYCLE)) / KB_CYCLE))) / 2;
        // 6 kiểu Ken Burns NHẸ (một chiều, không dao động -> không "lắc"), xoay vòng theo
        // cảnh cho ĐA DẠNG: [scaleĐầu, scaleCuối, panXĐầu, panXCuối, panYĐầu, panYCuối] (đơn vị %).
        // imageFxOn=false → ảnh đứng yên tuyệt đối sau khi trượt vào (chỉ giữ hiệu ứng vào cảnh).
        const KB = KENBURNS[i % KENBURNS.length];
        const scale = imageFxOn ? KB[0] + (KB[1] - KB[0]) * kb : 1;
        const panX = slideX + (imageFxOn ? KB[2] + (KB[3] - KB[2]) * kb : 0);
        const panY = imageFxOn ? KB[4] + (KB[5] - KB[4]) * kb : 0;

        return (
          <AbsoluteFill key={i} style={{ opacity }}>
            {sc.anim && !sc.anim_off ? (
              // Cảnh có animation LTXV → phát video thật, bỏ Ken Burns. Sequence đặt mốc để
              // video chạy từ 0 tại lúc cảnh bắt đầu hiện (gồm cả đoạn crossfade vào).
              // Clip là boomerang (xuôi+ngược) → Loop theo đúng độ dài clip: cảnh dài hơn clip
              // vẫn chuyển động suốt, không đứng hình đoạn cuối, mối lặp không giật.
              <Sequence from={Math.max(0, w.startFrame - XFADE)} layout="none">
                <Loop durationInFrames={Math.max(1, Math.round((sc.anim_sec || 8) * fps) - 1)} layout="none">
                  <OffthreadVideo muted src={staticFile(sc.anim)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                </Loop>
              </Sequence>
            ) : sc.image ? (
              <Img src={staticFile(sc.image)} style={{ width: "100%", height: "100%", objectFit: "cover", transform: `translate(${panX}%, ${panY}%) scale(${scale})` }} />
            ) : (
              <AbsoluteFill style={{ background: BRAND.gradients.bgMain, justifyContent: "center", alignItems: "center" }}>
                <div style={{ fontFamily: BRAND.font, color: BRAND.text.muted, fontSize: capFont, padding: 40, textAlign: "center" }}>{sc.prompt}</div>
              </AbsoluteFill>
            )}

            {/* Lớp hạt sáng bay nhẹ trên MỌI cảnh -> không bao giờ trông tĩnh (êm dịu, chậm) */}
            {imageFxOn && <AmbientFx localFrame={local} width={width} height={height} />}
            {/* Hoạ tiết vẽ thêm theo fx của cảnh. Tắt hiệu ứng ảnh → chỉ giữ "pop" (bung một
                lần lúc VÀO cảnh), bỏ nốt nhạc/lấp lánh chạy lặp suốt cảnh. */}
            {(imageFxOn || sc.fx === "pop") && <Accents fx={sc.fx} localFrame={local} width={width} height={height} />}

            {kickersOn && sc.kicker ? (
              <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: Math.round(height * 0.12) }}>
                <div style={{ fontFamily: BRAND.font, fontWeight: 800, fontSize: Math.round(Math.min(width, height) * 0.06), color: BRAND.text.strong, background: BRAND.caption.veil, padding: "8px 22px", borderRadius: BRAND.caption.radius, letterSpacing: -0.5, textShadow: BRAND.caption.shadow, borderBottom: `3px solid ${accent}` }}>
                  {sc.kicker}
                </div>
              </AbsoluteFill>
            ) : null}
          </AbsoluteFill>
        );
      }) : null}

      {/* Từ khoá / thuật ngữ nổi bật "float to the top" — ngay dưới tiêu đề.
          Ưu tiên keywords do Claude chọn cho cảnh; nếu không có thì tự bắt acronym. */}
      {keywordsOn && activeSceneIdx >= 0 && frame < ENDCARD_START ? (() => {
        const asc = safeScenes[activeSceneIdx];
        const kws = ((asc?.keywords && asc.keywords.length) ? asc.keywords : extractKeywords(cap?.text || "", 2)).slice(0, 2);
        if (!kws.length) return null;
        const lf = frame - windows[activeSceneIdx].startFrame; // frame kể từ lúc cảnh bắt đầu
        return (
          <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: Math.round(height * 0.2), pointerEvents: "none" }}>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", maxWidth: "88%" }}>
              {kws.map((kw, i) => {
                const d = i * 5;
                const rise = interpolate(lf, [d, d + 12], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }); // trồi lên
                const op = interpolate(lf, [d, d + 10], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
                const bob = Math.sin(frame * 0.06 + i) * 3; // đung đưa nhẹ
                return (
                  <div key={kw} style={{ transform: `translateY(${rise * 34 + bob}px)`, opacity: op, fontFamily: BRAND.font, fontWeight: 900, fontSize: Math.round(minDim * 0.052), color: "#fff", background: accent, padding: "6px 18px", borderRadius: 999, border: "3px solid #ffffff", boxShadow: `0 8px 22px ${accent}99`, letterSpacing: 0.4, textShadow: "0 1px 3px rgba(0,0,0,0.45)", whiteSpace: "nowrap" }}>
                    {kw}
                  </div>
                );
              })}
            </div>
          </AbsoluteFill>
        );
      })() : null}

      {/* Watermark góc trên trái — chỉ khi CTA có brand (text/logo); trống thì không hiện */}
      {(brandText || brandLogoPath) ? (
        <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "flex-start", paddingTop: Math.round(height * 0.03), paddingLeft: Math.round(width * 0.04), pointerEvents: "none" }}>
          <div style={{ opacity: frame >= ENDCARD_START ? 0 : 0.92 }}><StickmanWordmark width={Math.round(width * 0.24)} text={brandText} logoPath={brandLogoPath} /></div>
        </AbsoluteFill>
      ) : null}

      {/* Phụ đề karaoke (tắt được khi dùng CC của YouTube) */}
      {subtitles && cap && frame < ENDCARD_START ? (
        <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: Math.round(height * (height >= width ? 0.14 : 0.08)) }}>
          <div style={{ fontFamily: BRAND.font, fontWeight: 700, fontSize: capFont, lineHeight: 1.28, color: BRAND.text.strong, textAlign: "center", maxWidth: Math.round(width * (height >= width ? 0.86 : 0.84)), padding: "14px 28px", background: BRAND.caption.veil, backdropFilter: `blur(${BRAND.caption.blur}px)`, borderRadius: BRAND.caption.radius, letterSpacing: -0.4, textShadow: BRAND.caption.shadow, borderBottom: `3px solid ${accent}` }}>
            <Karaoke caption={cap} t={t} accent={accent} />
          </div>
        </AbsoluteFill>
      ) : null}

      {!hideOutro && frame >= ENDCARD_START - ENDCARD_FADE ? (
        <Sequence from={ENDCARD_START - ENDCARD_FADE}>
          <AbsoluteFill style={{ opacity: endCardOpacity }}>
            <StickmanEndCard ctaText={ctaText} subText={ctaSubtext} bgImage={safeScenes[safeScenes.length - 1]?.image ?? null} brandText={brandText} brandLogoPath={brandLogoPath} theme={endcardTheme} />
          </AbsoluteFill>
        </Sequence>
      ) : null}
      {ctaAudioPath ? (
        <Sequence from={ENDCARD_START + Math.round(fps * 0.5)}>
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

// Lớp "khí quyển": vài hạt sáng ấm bay lên chậm + lấp lánh nhẹ, phủ mọi cảnh.
// Rất êm (chu kỳ ~5s, opacity thấp) nên không gây nhức mắt, chỉ để cảnh không bị tĩnh.
const AmbientFx: React.FC<{ localFrame: number; width: number; height: number }> = ({ localFrame, width, height }) => {
  const N = 9;
  const s0 = Math.min(width, height);
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {Array.from({ length: N }).map((_, i) => {
        const period = 150 + i * 19; // ~5-6s: chậm, dịu
        const p = ((localFrame + i * 43) % period) / period;
        const x = width * (0.08 + 0.84 * ((i * 0.137 + 0.2) % 1)) + Math.sin(localFrame * 0.03 + i) * width * 0.03;
        const y = height * (1.02 - 1.04 * p); // trôi lên từ dưới
        const twinkle = 0.4 + 0.4 * Math.sin(localFrame * 0.07 + i * 2);
        const op = Math.sin(p * Math.PI) * twinkle * 0.62; // nhẹ nhưng thấy được
        const size = Math.round(s0 * 0.012 * (0.7 + 0.6 * ((i * 0.31) % 1))) + 3;
        return (
          <div key={i} style={{ position: "absolute", left: x, top: y, width: size, height: size, borderRadius: "50%", background: "rgba(255,250,235,0.95)", opacity: op, filter: "blur(0.5px)", boxShadow: "0 0 6px rgba(255,238,200,0.7)" }} />
        );
      })}
    </AbsoluteFill>
  );
};

// Hoạ tiết động vẽ bằng code, mực đen để hoà vào nét phác thảo đen-trắng.
// music: nốt nhạc trôi lên; sparkle: lấp lánh quanh đầu; pop: tia bung lúc mở cảnh; shake/none: không có.
const Accents: React.FC<{ fx?: Fx; localFrame: number; width: number; height: number }> = ({ fx, localFrame, width, height }) => {
  if (!fx || fx === "none" || fx === "shake") return null;
  const min = Math.min(width, height);

  if (fx === "music") {
    const glyphs = ["♪", "♫", "♩", "♬", "♪", "♫"];
    return (
      <AbsoluteFill style={{ pointerEvents: "none" }}>
        {glyphs.map((g, i) => {
          const period = 90;
          const p = ((localFrame + i * 22) % period) / period;
          const x = width * (0.16 + 0.12 * i) + Math.sin((localFrame + i * 30) * 0.1) * 12;
          const y = height * 0.3 - p * height * 0.16;
          const op = Math.sin(p * Math.PI) * 0.8;
          return (
            <div key={i} style={{ position: "absolute", left: x, top: y, fontSize: Math.round(min * (0.045 + 0.012 * (i % 2))), color: INK, opacity: op, transform: `rotate(${(i % 2 ? 1 : -1) * 12}deg)` }}>{g}</div>
          );
        })}
      </AbsoluteFill>
    );
  }

  if (fx === "sparkle") {
    return (
      <AbsoluteFill style={{ pointerEvents: "none" }}>
        {Array.from({ length: 7 }).map((_, i) => {
          const period = 45;
          const p = ((localFrame + i * 13) % period) / period;
          const op = Math.sin(p * Math.PI);
          const ang = (i / 7) * Math.PI * 2;
          const cx = width * 0.5 + Math.cos(ang) * width * 0.3;
          const cy = height * 0.28 + Math.sin(ang) * height * 0.14;
          const s = Math.round(min * 0.03 * op + 4);
          return (
            <div key={i} style={{ position: "absolute", left: cx, top: cy, color: INK, opacity: op, fontSize: s, transform: "translate(-50%, -50%)" }}>{"✦"}</div>
          );
        })}
      </AbsoluteFill>
    );
  }

  // pop: tia ngắn bung ra từ giữa-trên lúc mở cảnh rồi tắt.
  const p = interpolate(localFrame, [0, 18], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const op = 1 - p;
  if (op <= 0.02) return null;
  const cx = width * 0.5, cy = height * 0.3, R = min * 0.22 * p;
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <svg width={width} height={height} style={{ position: "absolute", inset: 0 }}>
        {Array.from({ length: 10 }).map((_, i) => {
          const a = (i / 10) * Math.PI * 2;
          return <line key={i} x1={cx + Math.cos(a) * R * 0.5} y1={cy + Math.sin(a) * R * 0.5} x2={cx + Math.cos(a) * R} y2={cy + Math.sin(a) * R} stroke={INK} strokeWidth={3} opacity={op} strokeLinecap="round" />;
        })}
      </svg>
    </AbsoluteFill>
  );
};
