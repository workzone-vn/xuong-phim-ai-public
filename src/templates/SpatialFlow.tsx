import { AbsoluteFill, useCurrentFrame, useVideoConfig, interpolate, Sequence, Audio, staticFile } from "remotion";
import { Soundtrack } from "../components/Soundtrack";
import { EndCard } from "../components/EndCard";
import { Logo } from "../components/Logo";
import { Karaoke } from "../components/Karaoke";
import { BRAND } from "../brand/tokens";
import { Starfield } from "../components/spatial/Starfield";
import { FlowPath } from "../components/spatial/FlowPath";
import { StationNode } from "../components/spatial/StationNode";
import { RocketNode } from "../components/spatial/RocketNode";
import { Astronaut } from "../components/spatial/Astronaut";
import { CelebrationFX } from "../components/spatial/CelebrationFX";
import { SpaceStation } from "../components/spatial/SpaceStation";
import { NetworkBeams } from "../components/spatial/NetworkBeams";
import { LandingDust } from "../components/spatial/LandingDust";
import { Debris } from "../components/spatial/Debris";
import { StationCard, type StationData } from "../components/spatial/StationCard";
import { ImageCardOverlay, type ImageAsset, type ImageSpec } from "../components/ImageCardOverlay";
import { buildFlow, flowCameraAt, accentFor, planetVariantFor, rocketAt, flagPlantFrame, astronautWalk, beamIntensity, plantedCount, stationLandFrame } from "../../shared/flowLayout.mjs";
import { resolveImageWindows } from "../../shared/images.mjs";
import "../components/FontLoader";
import type { Caption } from "../components/types";

type Props = {
  voPath: string;
  captions: Caption[];
  stations: StationData[];
  flowLabel?: string;
  ctaText?: string;
  ctaSubtext?: string;
  ctaAudioPath?: string | null;
  musicPath?: string | null;
  musicVolume?: number;
  cta_duration?: number;
  hideOutro?: boolean;
  images?: ImageAsset[] | null;
  imageSpecs?: ImageSpec[] | null;
};

const ENDCARD_BASE_SEC = 4;

export const SpatialFlow: React.FC<Props> = ({
  voPath, captions, stations, flowLabel = "SPATIAL FLOW",
  ctaText, ctaSubtext, ctaAudioPath, musicPath, musicVolume, cta_duration, hideOutro,
  images, imageSpecs,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames, width, height } = useVideoConfig();
  const safeStations = Array.isArray(stations) ? stations : [];
  const n = safeStations.length;

  const endCardSec = hideOutro ? 0 : (cta_duration ?? ENDCARD_BASE_SEC);
  const ENDCARD_START = durationInFrames - Math.round(fps * endCardSec);
  const ENDCARD_FADE = Math.round(fps * 0.5);
  const endCardOpacity = interpolate(frame, [ENDCARD_START - ENDCARD_FADE, ENDCARD_START], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  // Chưa có trạm nào (project vừa tạo, chưa soạn nội dung) → chỉ nền + gợi ý,
  // tránh crash preview.
  if (n === 0) {
    return (
      <AbsoluteFill style={{ background: BRAND.gradients.bgMain, justifyContent: "center", alignItems: "center" }}>
        <Soundtrack voPath={voPath} musicPath={musicPath} musicVolume={musicVolume} />
        <div style={{ fontFamily: BRAND.font, color: BRAND.text.muted, fontSize: Math.round(width * 0.032), textAlign: "center", maxWidth: width * 0.7 }}>
          Thêm các “trạm” (stations) để dựng bản đồ hành tinh
        </div>
      </AbsoluteFill>
    );
  }

  // Kịch bản camera 3 pha: toàn bản đồ → zoom hành tinh 1 → du hành → zoom out.
  // Truyền captions để NEO mỗi trạm theo nhóm caption (camera khớp giọng đọc).
  const flow = buildFlow({ stations: safeStations, captions, bodyFrames: ENDCARD_START, W: width, H: height, fps });
  const { wps, ranges } = flow;
  const cam = flowCameraAt(frame, flow);
  const active = cam.index;
  const rkt = rocketAt(frame, flow);
  // Bụi hạ cánh: cửa sổ ngắn ngay sau khi rocket chạm hành tinh đang hoạt động.
  const dustWin = Math.round(fps * 0.45);
  const landT = frame - stationLandFrame(active, flow);
  const activeR = 44 * (active === n - 1 ? 1.3 : 1);

  // Trôi nhẹ khi đã hạ cánh (pha tour) để khung hình "thở", không đứng chết.
  const settle = cam.phase === "tour" ? (cam.settle ?? 1) : 0;
  const driftX = Math.sin(frame * 0.02) * width * 0.012 * settle;
  const driftY = Math.cos(frame * 0.017) * height * 0.01 * settle;
  const camX = cam.x + driftX;
  const camY = cam.y + driftY;

  // Vùng an toàn TikTok (tỉ lệ W/H, khung dọc 9:16). Né: trên = status bar + tabs/
  // search (~130px); phải = cột like/comment/share/bookmark (~140px); dưới = tên +
  // caption + nhạc + nav (~25%); trái = mép nhỏ (~44px). Nội dung dồn vào tâm-an-toàn
  // (hơi lệch trái) để chừa cột nút bên phải.
  const TT = { top: 0.1, bottom: 0.2, left: 0.05, right: 0.14 };
  const safeCx = width * (TT.left + (1 - TT.right)) / 2;
  const safeW = width * (1 - TT.left - TT.right);

  // Lớp thế giới: đưa điểm camera về NEO AN TOÀN (lệch trái, cao hơn giữa) rồi scale.
  const anchorX = safeCx;
  const anchorY = height * 0.36;
  const worldTransform = `translate(${anchorX}px, ${anchorY}px) scale(${cam.scale}) translate(${-camX}px, ${-camY}px)`;

  // Kích thước "thế giới" để SVG đường bay phủ hết vòng lặp các trạm.
  const worldW = Math.max(width, ...wps.map((p) => p.x)) + width;
  const worldH = Math.max(height, ...wps.map((p) => p.y)) + height;

  const accent = accentFor(safeStations[active], active);

  // Phụ đề karaoke dưới đáy.
  const t = frame / fps;

  // Ảnh minh hoạ đang hiển thị? → thay thế thẻ nội dung ở giữa để không chồng nhau.
  const imgWindows = (Array.isArray(images) && images.length && Array.isArray(imageSpecs) && imageSpecs.length)
    ? resolveImageWindows(captions, imageSpecs, images, { minSec: 3, endSec: ENDCARD_START / fps })
    : [];
  const imageActive = imgWindows.some((w: { from: number; to: number }) => t >= w.from && t < w.to);

  // Thẻ nội dung chỉ hiện khi đã zoom sát (scale≈1); ẩn ở cảnh toàn bản đồ và khi có ảnh.
  const zoomMid = flow.ovScale + (1 - flow.ovScale) * 0.6;
  const zoomedIn = interpolate(cam.scale, [zoomMid, 0.99], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  // Chỉ hiện thẻ khi đã zoom sát hành tinh (scale≈1). Trong lúc lướt giữa hai hành tinh
  // (camera lùi ra) hoặc outro toàn cảnh thì ẩn thẻ để không bị tràn/cắt ngoài mép.
  const showCard = !imageActive && cam.scale > 0.9 && (cam.phase === "tour" || (cam.phase === "intro" && zoomedIn > 0.01));
  const cap = captions.find((c) => t >= c.t[0] && t < c.t[1]) || null;
  const capFont = Math.round(width * 0.05);

  // Thanh tiến độ đáy.
  const progress = interpolate(frame, [0, Math.max(1, ENDCARD_START)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ background: BRAND.gradients.bgMain, overflow: "hidden" }}>
      <Soundtrack voPath={voPath} musicPath={musicPath} musicVolume={musicVolume} />

      <Starfield width={width} height={height} frame={frame} camX={camX} camY={camY} />

      {frame < ENDCARD_START ? (
        <>
          {/* Lớp THẾ GIỚI: đường bay + hành tinh + thẻ, dịch + zoom theo camera */}
          <AbsoluteFill>
            <div style={{ position: "absolute", left: 0, top: 0, transformOrigin: "0 0", transform: worldTransform }}>
              <FlowPath points={wps} worldW={worldW} worldH={worldH} camX={camX} camY={camY} accent={accent} />
              {/* Tia sáng nối trạm → các hành tinh đã cắm cờ (mạng lưới bừng sáng) */}
              <NetworkBeams
                center={flow.center}
                wps={wps}
                intensities={wps.map((_, i) => beamIntensity(i, frame, flow, fps))}
                frame={frame}
              />
              {/* Trạm không gian ở TÂM vòng lặp — nạp năng lượng theo tiến độ; rocket quay về khi kết */}
              <SpaceStation x={flow.center.x} y={flow.center.y} size={Math.round(width * 0.15)} frame={frame} power={n > 0 ? plantedCount(frame, flow) / n : 0} />
              {wps.map((p, i) => {
                const plantF = flagPlantFrame(i, flow);
                const flagAnim = Number.isFinite(plantF)
                  ? interpolate(frame, [plantF, plantF + Math.round(fps * 0.45)], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
                  : 0;
                return (
                  <StationNode
                    key={`node-${i}`}
                    x={p.x}
                    y={p.y}
                    number={(safeStations[i] as any)?.number ?? i + 1}
                    accent={accentFor(safeStations[i], i)}
                    variant={planetVariantFor(safeStations[i], i)}
                    reached={i <= active}
                    active={i === active && cam.phase === "tour"}
                    flagAnim={flagAnim}
                    isFinal={i === n - 1}
                    frame={frame}
                  />
                );
              })}
              {/* Phi hành gia ra cắm cờ rồi về tên lửa (EVA) */}
              {(() => {
                const a = astronautWalk(frame, flow, active);
                if (!a.visible) return null;
                const pr = 44 * (active === n - 1 ? 1.3 : 1);
                return (
                  <>
                    {a.phase === "celebrate" ? (
                      <CelebrationFX x={wps[active].x - pr * 0.18} y={wps[active].y - pr * 1.2} r={pr} t={a.phaseT} frame={frame} index={active} />
                    ) : null}
                    <Astronaut
                      planetX={wps[active].x}
                      planetY={wps[active].y}
                      planetR={pr}
                      pos={a.pos}
                      phase={a.phase}
                      phaseT={a.phaseT}
                      index={active}
                      accent={accent}
                      frame={frame}
                    />
                  </>
                );
              })()}
              {/* Bụi hạ cánh khi rocket vừa chạm hành tinh đang hoạt động */}
              {landT >= 0 && landT < dustWin ? (
                <LandingDust
                  x={wps[active].x - activeR * 0.7}
                  y={wps[active].y - activeR * 0.6}
                  progress={landT / dustWin}
                  r={activeR}
                />
              ) : null}
              {/* Rocket du hành giữa các hành tinh, khớp pha camera */}
              {(() => {
                return (
                  <RocketNode
                    x={rkt.x}
                    y={rkt.y}
                    angle={rkt.angle}
                    traveling={rkt.traveling}
                    lean={rkt.lean}
                    planetR={44 * (rkt.index === n - 1 ? 1.3 : 1)}
                    accent={accentFor(safeStations[rkt.index], rkt.index)}
                    frame={frame}
                  />
                );
              })()}
              {/* Chỉ render thẻ của trạm hiện tại; ẩn ở cảnh toàn bản đồ (zoomedIn) */}
              {showCard && ranges[active] ? (
                <div style={{ opacity: cam.phase === "intro" ? zoomedIn : 1 }}>
                  <StationCard
                    data={safeStations[active]}
                    x={wps[active].x}
                    y={wps[active].y}
                    accent={accent}
                    localFrame={frame - ranges[active].start}
                    enterFrame={frame - stationLandFrame(active, flow)}
                    frames={ranges[active].frames}
                    fps={fps}
                    width={width}
                    maxWidth={safeW}
                  />
                </div>
              ) : null}
            </div>
          </AbsoluteFill>

          {/* Mảnh vụn trôi ngang tạo parallax khi rocket đang bay */}
          {rkt.traveling ? <Debris frame={frame} width={width} height={height} /> : null}

          {/* Ảnh minh hoạ — thay thế thẻ ở giữa khi caption có ảnh; trong vùng an toàn */}
          <ImageCardOverlay
            captions={captions} images={images} imageSpecs={imageSpecs}
            frame={frame} fps={fps} width={width} height={height}
            endCardStart={ENDCARD_START}
            centerXPx={safeCx} centerYRatio={0.55}
            maxWidthPx={Math.round(safeW)} maxHeightPx={Math.round(height * 0.36)}
          />

          {/* Logo mờ trên cùng — dưới vùng tabs/search (safe top) */}
          <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", paddingTop: Math.round(height * (TT.top + 0.02)), pointerEvents: "none" }}>
            <div style={{ opacity: 0.32 }}><Logo width={Math.round(width * 0.24)} /></div>
          </AbsoluteFill>

          {/* Thanh tiến độ — đặt ngay dưới logo, trong bề rộng an toàn (né cột nút phải) */}
          <div style={{ position: "absolute", top: Math.round(height * (TT.top + 0.075)), left: Math.round(width * TT.left), width: Math.round(safeW), height: 3, background: "rgba(255,255,255,0.12)", borderRadius: 3 }}>
            <div style={{ width: `${progress * 100}%`, height: "100%", background: BRAND.cyan.primary, borderRadius: 3, boxShadow: `0 0 10px ${BRAND.cyan.glow}` }} />
          </div>

          {/* Phụ đề karaoke — căn giữa trong dải an toàn (né cột nút phải + dải dưới) */}
          {cap ? (
            <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingLeft: Math.round(width * TT.left), paddingRight: Math.round(width * TT.right), paddingBottom: Math.round(height * TT.bottom) }}>
              <div style={{ fontFamily: BRAND.font, fontWeight: 700, fontSize: capFont, lineHeight: 1.28, color: BRAND.text.strong, textAlign: "center", maxWidth: Math.round(safeW), padding: "14px 28px", background: BRAND.caption.veil, backdropFilter: `blur(${BRAND.caption.blur}px)`, borderRadius: BRAND.caption.radius, letterSpacing: -0.4, textShadow: BRAND.caption.shadow, borderBottom: `3px solid ${accent}` }}>
                <Karaoke caption={cap} t={t} accent={accent} />
              </div>
            </AbsoluteFill>
          ) : null}
        </>
      ) : null}

      {!hideOutro && frame >= ENDCARD_START - ENDCARD_FADE ? (
        <AbsoluteFill style={{ opacity: endCardOpacity }}><EndCard ctaText={ctaText} subText={ctaSubtext} /></AbsoluteFill>
      ) : null}
      {/* Giọng đọc CTA phát trên end-card, lệch CTA_LEAD để không dính giọng bài đọc. */}
      {!hideOutro && ctaAudioPath ? (
        <Sequence from={ENDCARD_START + Math.round(fps * 0.5)}>
          <Audio src={staticFile(ctaAudioPath)} />
        </Sequence>
      ) : null}
    </AbsoluteFill>
  );
};
