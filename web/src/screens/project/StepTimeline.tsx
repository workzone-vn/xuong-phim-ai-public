import React, { useEffect, useMemo, useRef, useState } from "react";
import { Player, PlayerRef, CallbackListener } from "@remotion/player";
import { C, FONT, hueBg } from "../../theme/tokens";
import * as api from "../../api";
import { Button, Card, Display, Overline, Spinner } from "../../components/ui";
import { Icon } from "../../components/Icon";
import { hueOf, fmtDur } from "../../lib/format";
import { savePrefsFrom } from "../../lib/prefs";
import { STICKMAN, propsForScript, dimsOf } from "../../player/PlayerComposition";

type Props = { script: api.Script; reload: () => Promise<void>; setStep: (n: number) => void };

const WAVE = [0.4, 0.7, 1, 0.6, 0.85, 0.5, 0.9, 0.65, 1, 0.45, 0.75, 0.55, 0.95, 0.6, 0.8, 0.5, 1, 0.7, 0.6, 0.9, 0.5, 0.8];
const PXPS = 46; // px mỗi giây trên timeline

const mmss = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;
const mmssd = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}.${Math.floor((n % 1) * 10)}`;
function tc(t?: [number, number]): string { return t ? `${mmss(t[0])}–${mmss(t[1])}` : ""; }

// Thời lượng từng cảnh + tổng (giây) để dựng timeline. Dùng scene.t nếu có, không thì chia đều.
function sceneTiming(script: api.Script): { starts: number[]; durs: number[]; total: number } {
  const scenes = script.scenes || [];
  const body = Math.max(1, (script.duration_sec || 0) - (script.cta_duration || 0));
  const haveT = scenes.length > 0 && scenes.every((s) => Array.isArray(s.t) && s.t!.length === 2);
  if (haveT) {
    const starts = scenes.map((s) => s.t![0]);
    const durs = scenes.map((s) => Math.max(0.4, s.t![1] - s.t![0]));
    const total = Math.max(body, ...scenes.map((s) => s.t![1]));
    return { starts, durs, total };
  }
  const each = scenes.length ? body / scenes.length : 0;
  return { starts: scenes.map((_, i) => i * each), durs: scenes.map(() => each), total: body };
}

export function StepTimeline({ script, reload }: Props) {
  const scenes = script.scenes || [];
  const ytLong = script.platform === "youtube" && (script.aspect === "16:9" || script.format === "long");
  const burnCaptions = script.burn_captions ?? !ytLong; // mặc định tắt cho YouTube video dài
  const setBurn = async (v: boolean) => { savePrefsFrom({ burn_captions: v }); await api.updateScript(script.id, { burn_captions: v }); await reload(); };
  const keywordsOn = script.keywords_on ?? true;
  const setKeywords = async (v: boolean) => { savePrefsFrom({ keywords_on: v }); await api.updateScript(script.id, { keywords_on: v }); await reload(); };
  const kickersOn = script.kickers_on ?? true;
  const setKickers = async (v: boolean) => { savePrefsFrom({ kickers_on: v }); await api.updateScript(script.id, { kickers_on: v }); await reload(); };
  // Hiệu ứng liên tục trên ảnh (Ken Burns, hạt sáng…) — tắt thì chỉ giữ hiệu ứng lúc vào cảnh mới.
  const imageFxOn = script.image_fx ?? true;
  const setImageFx = async (v: boolean) => { savePrefsFrom({ image_fx: v }); await api.updateScript(script.id, { image_fx: v }); await reload(); };
  const [mode, setMode] = useState<"grid" | "timeline">("grid");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [genIdx, setGenIdx] = useState<Set<number>>(new Set());
  const [bulk, setBulk] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [vol, setVol] = useState(1);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const playerRef = useRef<PlayerRef>(null);
  const rafRef = useRef<number | undefined>(undefined);

  // Player Remotion ở panel phải là engine phát duy nhất (hình + tiếng, gồm CTA/nhạc/SFX).
  const dims = useMemo(() => dimsOf(script), [script]);
  const inputProps = useMemo(() => propsForScript(script, { bare: false }), [script]);

  useEffect(() => { setSelected(new Set()); }, [script.id]);
  useEffect(() => { playerRef.current?.setVolume(vol); }, [vol]);
  // Trạng thái phát + playhead bám theo Player (kể cả khi tua bằng thanh của Player).
  useEffect(() => {
    const p = playerRef.current; if (!p) return;
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onEnded = () => { setPlaying(false); p.seekTo(0); setCur(0); };
    const onSeeked: CallbackListener<"seeked"> = (e) => setCur(e.detail.frame / dims.fps);
    p.addEventListener("play", onPlay);
    p.addEventListener("pause", onPause);
    p.addEventListener("ended", onEnded);
    p.addEventListener("seeked", onSeeked);
    return () => {
      p.removeEventListener("play", onPlay);
      p.removeEventListener("pause", onPause);
      p.removeEventListener("ended", onEnded);
      p.removeEventListener("seeked", onSeeked);
    };
  }, [script.id, dims.fps]);
  // Cập nhật playhead mượt khi đang phát.
  useEffect(() => {
    if (!playing) { if (rafRef.current) cancelAnimationFrame(rafRef.current); return; }
    const tick = () => { const p = playerRef.current; if (p) setCur(p.getCurrentFrame() / dims.fps); rafRef.current = requestAnimationFrame(tick); };
    rafRef.current = requestAnimationFrame(tick);
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
  }, [playing, dims.fps]);
  const seek = (t: number) => {
    const p = playerRef.current; if (!p) return;
    const sec = Math.max(0, t);
    p.seekTo(Math.min(Math.round(sec * dims.fps), dims.durationInFrames - 1));
    setCur(sec);
  };

  const short = (script.aspect || "9:16") !== "16:9";
  const aspectRatio = short ? "9 / 16" : "16 / 9";
  const timing = useMemo(() => sceneTiming(script), [script]);

  const toggleAudio = () => {
    const p = playerRef.current; if (!p) return;
    if (p.isPlaying()) p.pause(); else p.play();
  };
  const openScene = (i: number) => { setLightbox(i); seek(timing.starts[i] || 0); };

  // "Tạo chuyển động": animate toàn bộ cảnh bằng LTXV local (SSE, chạy tuần tự từng cảnh).
  const [animating, setAnimating] = useState(false);
  const [animProg, setAnimProg] = useState<{ index: number; active?: number[]; done: number; total: number; line?: string } | null>(null);
  // Các cảnh đang được tạo chuyển động (server chạy song song nhiều tiến trình).
  const animActive: number[] = animating ? animProg?.active ?? (animProg ? [animProg.index] : []) : [];
  const allImagesReady = scenes.length > 0 && scenes.every((sc) => !!sc.image);
  const hasAnyAnim = scenes.some((sc) => !!sc.anim);
  const startAnimate = (indices?: number[]) => {
    if (animating) return;
    const force = !indices && hasAnyAnim && confirm("Một số cảnh đã có chuyển động. Tạo lại TOÀN BỘ từ đầu?\n(Bấm Cancel để chỉ tạo cho cảnh còn thiếu)");
    const qs = indices?.length ? `?indices=${indices.join(",")}` : force ? "?force=1" : "";
    setAnimating(true); setAnimProg(null);
    api.sse(`/api/scripts/${script.id}/animate${qs}`, {
      onProgress: async (d: any) => {
        setAnimProg(d);
        if (typeof d.line === "string" && d.line.startsWith("✓")) await reload(); // cảnh xong → preview cập nhật ngay
      },
      onDone: async (d: any) => {
        await reload(); setAnimating(false); setAnimProg(null);
        if (d?.errors?.length) alert(`Một số cảnh lỗi:\n${d.errors.join("\n")}`);
      },
      onError: (e) => { alert(`Tạo chuyển động lỗi: ${e}`); setAnimating(false); setAnimProg(null); reload(); },
    });
  };
  const regenOne = async (i: number, feedback?: string) => {
    setGenIdx((s) => new Set(s).add(i));
    // Lỗi phải hiện ra (vd prompt bị bộ lọc an toàn chặn) — nuốt im lặng làm user tưởng nút hỏng.
    try { await api.sceneImage(script.id, i, undefined, feedback); await reload(); }
    catch (e) { alert(`Đổi ảnh cảnh ${i + 1} thất bại: ${e instanceof Error ? e.message : e}`); }
    finally { setGenIdx((s) => { const n = new Set(s); n.delete(i); return n; }); }
  };
  const toggleSel = (i: number) => setSelected((s) => { const n = new Set(s); n.has(i) ? n.delete(i) : n.add(i); return n; });
  // Panel góp ý cho tạo lại hàng loạt: null = đóng; chuỗi = đang mở (nội dung góp ý).
  const [bulkFb, setBulkFb] = useState<string | null>(null);
  const bulkRegen = (feedback?: string) => {
    if (!selected.size) return;
    setBulk(true);
    setBulkFb(null);
    const fb = feedback?.trim() ? `&feedback=${encodeURIComponent(feedback.trim())}` : "";
    api.sse(`/api/scripts/${script.id}/gen-scene-images?indices=${[...selected].join(",")}${fb}`, {
      onDone: async () => { await reload(); setBulk(false); setSelected(new Set()); },
      onError: (e) => { alert(`Tạo lại ảnh hàng loạt thất bại: ${e}`); setBulk(false); },
    });
  };

  const dur = script.duration_sec || 0;

  const seg = (m: "grid" | "timeline", icon: any, label: string) => (
    <button onClick={() => setMode(m)} style={{ height: 36, padding: "0 14px", display: "inline-flex", alignItems: "center", gap: 7, border: `1px solid ${mode === m ? C.primary : C.hairline}`, background: mode === m ? C.primary : C.canvas, color: mode === m ? "#fff" : C.body, borderRadius: 8, fontSize: 13, fontWeight: 500, cursor: "pointer" }}>
      <Icon name={icon} size={15} sw={1.9} />{label}
    </button>
  );

  return (
    <div style={{ display: "flex", gap: 20, alignItems: "flex-start", animation: "wzup .25s ease" }}>
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap", marginBottom: 14 }}>
        <div>
          <Display size={28}>Timeline</Display>
          <p style={{ fontSize: 13.5, color: C.muted, margin: "3px 0 0" }}>Phụ đề căn theo giọng · bấm ảnh xem full · đổi ảnh từng cảnh.</p>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {mode === "grid" && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, background: C.surfaceCard, border: `1px solid ${C.hairline}`, borderRadius: 9999, padding: "7px 14px 7px 8px" }}>
              <button onClick={toggleAudio} style={{ width: 34, height: 34, borderRadius: 9999, border: "none", background: C.primary, color: "#fff", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                <Icon name={playing ? "pause" : "play"} size={15} />
              </button>
              <div style={{ display: "flex", alignItems: "center", gap: 2, height: 22 }}>
                {WAVE.map((h, i) => (<span key={i} style={{ width: 2.5, height: 22, borderRadius: 2, background: C.muted, transformOrigin: "center", transform: `scaleY(${h})`, animation: playing ? `wzeq ${0.6 + (i % 5) * 0.12}s ease infinite` : "none" }} />))}
              </div>
              <span style={{ fontFamily: FONT.mono, fontSize: 12, color: C.body }}>{fmtDur(dur)}</span>
            </div>
          )}
          {/* Tạo chuyển động cho toàn bộ cảnh bằng LTXV local (~1 phút/cảnh, chạy nền) */}
          <Button
            onClick={() => startAnimate()}
            disabled={!allImagesReady || animating}
            height={36}
            title={allImagesReady ? "Tạo chuyển động hoạt hình cho toàn bộ cảnh (LTXV local, ~1 phút/cảnh)" : "Cần đủ ảnh cho mọi cảnh trước"}
            icon={animating ? <Spinner size={13} color={C.primary} track={C.creamStrong} /> : <Icon name="anim" size={14} sw={1.9} />}
          >
            {animating ? `Đang tạo ${animProg ? `${animProg.done}/${animProg.total}` : "…"}` : "Tạo chuyển động"}
          </Button>
          {/* Toggle banner tiêu đề cảnh (kicker) */}
          <button onClick={() => setKickers(!kickersOn)} title={kickersOn ? "Đang hiện tiêu đề cảnh đầu mỗi cảnh" : "Đã tắt tiêu đề cảnh"} style={{ display: "inline-flex", alignItems: "center", gap: 8, height: 36, padding: "0 12px", borderRadius: 8, border: `1px solid ${C.hairline}`, background: C.canvas, cursor: "pointer" }}>
            <span style={{ fontSize: 12.5, fontWeight: 500, color: C.body }}>Tiêu đề cảnh</span>
            <span style={{ width: 34, height: 20, borderRadius: 9999, background: kickersOn ? C.primary : C.creamStrong, position: "relative", flex: "none", transition: "background .15s" }}>
              <span style={{ position: "absolute", top: 2, left: kickersOn ? 16 : 2, width: 16, height: 16, borderRadius: 9999, background: "#fff", transition: "left .15s" }} />
            </span>
          </button>
          {/* Toggle chip hiệu ứng ảnh (Ken Burns/hạt sáng) — tắt: chỉ giữ hiệu ứng vào cảnh mới */}
          <button onClick={() => setImageFx(!imageFxOn)} title={imageFxOn ? "Đang bật hiệu ứng chuyển động liên tục trên ảnh (Ken Burns, hạt sáng)" : "Đã tắt — ảnh đứng yên, chỉ còn hiệu ứng lúc chuyển sang cảnh mới"} style={{ display: "inline-flex", alignItems: "center", gap: 8, height: 36, padding: "0 12px", borderRadius: 8, border: `1px solid ${C.hairline}`, background: C.canvas, cursor: "pointer" }}>
            <span style={{ fontSize: 12.5, fontWeight: 500, color: C.body }}>Hiệu ứng ảnh</span>
            <span style={{ width: 34, height: 20, borderRadius: 9999, background: imageFxOn ? C.primary : C.creamStrong, position: "relative", flex: "none", transition: "background .15s" }}>
              <span style={{ position: "absolute", top: 2, left: imageFxOn ? 16 : 2, width: 16, height: 16, borderRadius: 9999, background: "#fff", transition: "left .15s" }} />
            </span>
          </button>
          {/* Toggle chip từ khoá nổi trên video */}
          <button onClick={() => setKeywords(!keywordsOn)} title={keywordsOn ? "Đang hiện từ khoá nổi trên video" : "Đã tắt toàn bộ từ khoá nổi"} style={{ display: "inline-flex", alignItems: "center", gap: 8, height: 36, padding: "0 12px", borderRadius: 8, border: `1px solid ${C.hairline}`, background: C.canvas, cursor: "pointer" }}>
            <span style={{ fontSize: 12.5, fontWeight: 500, color: C.body }}>Từ khoá nổi</span>
            <span style={{ width: 34, height: 20, borderRadius: 9999, background: keywordsOn ? C.primary : C.creamStrong, position: "relative", flex: "none", transition: "background .15s" }}>
              <span style={{ position: "absolute", top: 2, left: keywordsOn ? 16 : 2, width: 16, height: 16, borderRadius: 9999, background: "#fff", transition: "left .15s" }} />
            </span>
          </button>
          {/* Toggle phụ đề karaoke nướng cứng */}
          <button onClick={() => setBurn(!burnCaptions)} title={burnCaptions ? "Đang nướng phụ đề karaoke vào video" : "Tắt phụ đề karaoke (dùng CC của YouTube)"} style={{ display: "inline-flex", alignItems: "center", gap: 8, height: 36, padding: "0 12px", borderRadius: 8, border: `1px solid ${C.hairline}`, background: C.canvas, cursor: "pointer" }}>
            <span style={{ fontSize: 12.5, fontWeight: 500, color: C.body }}>Phụ đề karaoke</span>
            <span style={{ width: 34, height: 20, borderRadius: 9999, background: burnCaptions ? C.primary : C.creamStrong, position: "relative", flex: "none", transition: "background .15s" }}>
              <span style={{ position: "absolute", top: 2, left: burnCaptions ? 16 : 2, width: 16, height: 16, borderRadius: 9999, background: "#fff", transition: "left .15s" }} />
            </span>
          </button>
          <div style={{ display: "flex", gap: 6 }}>{seg("grid", "grid", "Lưới")}{seg("timeline", "list", "Timeline")}</div>
        </div>
      </div>

      {!burnCaptions && (
        <div style={{ display: "flex", alignItems: "flex-start", gap: 7, fontSize: 12, color: C.muted, background: C.surfaceCard, border: `1px solid ${C.hairline}`, borderRadius: 10, padding: "9px 12px", marginBottom: 12, lineHeight: 1.45 }}>
          <Icon name="warn" size={14} stroke={C.accentTeal} sw={1.9} style={{ flex: "none", marginTop: 1 }} />
          <span>Đã tắt phụ đề nướng cứng — hợp cho <b style={{ color: C.body, fontWeight: 500 }}>YouTube video dài</b>: giữ hình sạch, dùng phụ đề CC tự dịch + auto-dubbing đa ngôn ngữ (chữ nướng sẽ chặn dịch và đè lên CC).</span>
        </div>
      )}
      {burnCaptions && ytLong && (
        <div style={{ display: "flex", alignItems: "flex-start", gap: 7, fontSize: 12, color: C.accentAmber, marginBottom: 12, lineHeight: 1.45 }}>
          <Icon name="warn" size={14} stroke={C.accentAmber} sw={1.9} style={{ flex: "none", marginTop: 1 }} />
          <span>YouTube video dài: nên TẮT phụ đề karaoke để dùng CC đa ngôn ngữ + auto-dubbing. Chữ nướng cứng sẽ đè lên phụ đề dịch.</span>
        </div>
      )}

      {/* Selection bar (both modes) */}
      {selected.size > 0 && (
        <div style={{ marginBottom: 12, background: C.surfaceCard, border: `1px solid ${C.hairline}`, borderRadius: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 12px" }}>
            <span style={{ fontSize: 13, color: C.body }}>Đã chọn <b style={{ color: C.ink }}>{selected.size}</b> cảnh</span>
            <button onClick={() => setSelected(new Set(scenes.map((_, i) => i)))} style={txtBtn}>Chọn tất cả</button>
            <button onClick={() => setSelected(new Set())} style={txtBtn}>Bỏ chọn</button>
            <span style={{ flex: 1 }} />
            <Button
              onClick={() => { const idx = [...selected].filter((i) => scenes[i]?.image); setSelected(new Set()); startAnimate(idx); }}
              disabled={animating || ![...selected].some((i) => scenes[i]?.image)}
              title="Tạo chuyển động cho đúng các cảnh đã chọn (cảnh chưa có ảnh sẽ bị bỏ qua)"
              icon={animating ? <Spinner size={13} color={C.primary} track={C.creamStrong} /> : <Icon name="anim" size={14} sw={1.9} />}
              height={34}
            >
              Tạo chuyển động hàng loạt
            </Button>
            <Button onClick={() => setBulkFb(bulkFb === null ? "" : null)} disabled={bulk} icon={bulk ? <Spinner size={13} color={C.primary} track={C.creamStrong} /> : <Icon name="refresh" size={14} sw={1.9} />} height={34}>Tạo lại ảnh hàng loạt</Button>
          </div>
          {/* Góp ý áp cho MỌI cảnh được chọn trước khi tạo lại (vì sao ảnh sai / cần đổi gì) */}
          {bulkFb !== null && !bulk && (
            <div style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "0 12px 10px", borderTop: `1px solid ${C.hairline}`, paddingTop: 10 }}>
              <textarea
                value={bulkFb}
                onChange={(e) => setBulkFb(e.target.value)}
                placeholder="Góp ý cho AI (tuỳ chọn): vì sao ảnh sai / cần đổi gì — áp dụng cho tất cả cảnh đã chọn…"
                rows={2}
                autoFocus
                style={{ flex: 1, boxSizing: "border-box", resize: "vertical", background: C.canvas, border: `1px solid ${C.hairline}`, borderRadius: 8, color: C.body, fontSize: 12.5, fontFamily: "inherit", padding: "7px 9px", outline: "none" }}
              />
              <Button onClick={() => bulkRegen(bulkFb)} height={34} icon={<Icon name="refresh" size={14} sw={1.9} />}>Tạo lại {selected.size} ảnh</Button>
              <Button onClick={() => setBulkFb(null)} height={34}>Huỷ</Button>
            </div>
          )}
        </div>
      )}

      {mode === "grid" ? (
        <div style={{ display: "grid", gridTemplateColumns: `repeat(auto-fill,minmax(${short ? 118 : 200}px,1fr))`, gap: 12 }}>
          {scenes.map((sc, i) => {
            const sel = selected.has(i); const busy = genIdx.has(i);
            return (
              <div key={i} style={{ background: C.surfaceCard, border: `1px solid ${sel ? C.primary : C.hairline}`, borderRadius: 12, overflow: "hidden" }}>
                <div onClick={() => openScene(i)} style={{ position: "relative", aspectRatio, cursor: "pointer", background: hueBg(hueOf(script.id + i)) }}>
                  {sc.anim && !sc.anim_off ? (
                    // Cảnh đang dùng video → tile tự phát (muted, lặp) cho storyboard sống động
                    <video src={`/${sc.anim}`} autoPlay muted loop playsInline style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                  ) : (
                    sc.image && <img src={`/public/${sc.image}`} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", animation: `wzkb ${9 + (i % 4)}s ease-in-out ${-(i % 6) * 2}s infinite alternate` }} onError={(e) => (e.currentTarget.style.display = "none")} />
                  )}
                  <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg,rgba(0,0,0,.05),rgba(0,0,0,.35))", pointerEvents: "none" }} />
                  <span style={badge}>{String(i + 1).padStart(2, "0")}</span>
                  {sc.anim && (
                    <span title={sc.anim_off ? "Đã có video (đang dùng ảnh tĩnh)" : "Cảnh dùng video chuyển động"} style={{ ...animBadge, background: sc.anim_off ? "rgba(0,0,0,.5)" : C.primary }}>
                      <Icon name="anim" size={10} stroke="#fff" sw={2} />
                    </span>
                  )}
                  <button onClick={(e) => { e.stopPropagation(); toggleSel(i); }} style={checkBox(sel)}>{sel && <Icon name="check" size={12} stroke="#fff" sw={3} />}</button>
                  {sc.t && <span style={tcBadge}>{tc(sc.t)}</span>}
                  <button onClick={(e) => { e.stopPropagation(); regenOne(i); }} title="Đổi ảnh" style={regenBtn}><Icon name="refresh" size={12} sw={2} /></button>
                  {(busy || animActive.includes(i)) && <div style={busyOverlay}><Spinner size={20} /></div>}
                </div>
                <div style={{ padding: "8px 10px", fontSize: 11.5, lineHeight: 1.4, color: C.body, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }} title={sc.prompt}>{captionForScene(script, i) || sc.prompt}</div>
              </div>
            );
          })}
          <div style={{ border: `1px dashed ${C.hairline}`, borderRadius: 12, overflow: "hidden" }}>
            <div style={{ aspectRatio, background: "linear-gradient(140deg,#FE2C55,#C71840)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, padding: 10, textAlign: "center" }}>
              <span style={{ fontSize: 10, fontWeight: 600, letterSpacing: 1, color: "rgba(255,255,255,.8)" }}>CTA</span>
              <span style={{ fontFamily: FONT.display, fontSize: 15, color: "#fff" }}>{script.cta_text}</span>
              <span style={{ fontSize: 10.5, color: "rgba(255,255,255,.85)" }}>{script.cta_subtext}</span>
            </div>
            <div style={{ padding: "8px 10px", fontSize: 11, color: C.mutedSoft }}>Endcard</div>
          </div>
        </div>
      ) : (
        <TimelineView script={script} timing={timing} playing={playing} onPlay={toggleAudio} cur={cur} onSeek={seek} vol={vol} onVol={setVol} genIdx={genIdx} selected={selected} onToggleSel={toggleSel} onRegen={regenOne} onOpen={openScene} animActive={animActive} />
      )}
    </div>

    {/* Panel xem trước: video thật (Remotion Player) chạy song song khi chỉnh timeline */}
    <div style={{ flex: "none", width: short ? 250 : 320, position: "sticky", top: 0 }}>
      <Card style={{ padding: 12 }}>
        <div style={{ marginBottom: 8 }}><Overline>Xem trước</Overline></div>
        <div style={{ aspectRatio, borderRadius: 10, overflow: "hidden", background: "#000" }}>
          <Player
            ref={playerRef}
            component={STICKMAN}
            inputProps={inputProps}
            durationInFrames={dims.durationInFrames}
            compositionWidth={dims.width}
            compositionHeight={dims.height}
            fps={dims.fps}
            style={{ width: "100%", height: "100%" }}
            controls
          />
        </div>
      </Card>
    </div>

    {lightbox !== null && scenes[lightbox] && (
      <Lightbox
        script={script}
        index={lightbox}
        onClose={() => setLightbox(null)}
        onRegen={(feedback?: string) => regenOne(lightbox, feedback)}
        busy={genIdx.has(lightbox)}
        aspectRatio={aspectRatio}
        onAnimate={() => startAnimate([lightbox])}
        animBusy={animActive.includes(lightbox)}
        onAnimAction={async (action) => { await api.sceneAnim(script.id, lightbox, action); await reload(); }}
      />
    )}
    </div>
  );
}

// ── Timeline (dòng thời gian, scroll ngang: ruler + audio line + image line) ──
function TimelineView({ script, timing, playing, onPlay, cur, onSeek, vol, onVol, genIdx, selected, onToggleSel, onRegen, onOpen, animActive = [] }: {
  script: api.Script; timing: { starts: number[]; durs: number[]; total: number };
  playing: boolean; onPlay: () => void; cur: number; onSeek: (t: number) => void; vol: number; onVol: (v: number) => void;
  genIdx: Set<number>; selected: Set<number>;
  onToggleSel: (i: number) => void; onRegen: (i: number) => void; onOpen: (i: number) => void;
  animActive?: number[];
}) {
  const scenes = script.scenes || [];
  const { starts, durs, total } = timing;
  const totalVideo = script.duration_sec || total;
  const ctaDur = script.cta_duration || 0;
  // Vùng timeline phủ TOÀN BỘ video (thân + CTA) để ruler/sóng âm/ảnh khớp nhau về thời gian.
  const spanSec = total + ctaDur;
  const W = Math.max(600, spanSec * PXPS);
  const ticks: number[] = [];
  for (let t = 0; t <= spanSec; t += 5) ticks.push(t);
  // Mỗi thanh sóng chiếm 3px + 1.5px khe → tính số thanh theo đúng bề rộng, sóng kết thúc đúng cuối video.
  const bars = Math.max(1, Math.floor((W - 12) / 4.5));
  const scrollRef = useRef<HTMLDivElement>(null);

  // click/kéo trên dải để tua
  const seekFromClient = (clientX: number) => {
    const el = scrollRef.current; if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left + el.scrollLeft;
    onSeek(x / PXPS);
  };

  return (
    <div style={{ background: C.surfaceSoft, border: `1px solid ${C.hairline}`, borderRadius: 12, overflow: "hidden" }}>
      {/* Thanh điều khiển video */}
      <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "10px 16px", borderBottom: `1px solid ${C.hairline}`, background: C.surfaceCard }}>
        <button onClick={() => onSeek(0)} title="Về đầu" style={ctrlBtn}><Icon name="refresh" size={15} sw={1.9} /></button>
        <button onClick={onPlay} style={{ width: 38, height: 38, borderRadius: 9999, border: "none", background: C.primary, color: "#fff", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Icon name={playing ? "pause" : "play"} size={17} /></button>
        <span style={{ fontFamily: FONT.mono, fontSize: 13, color: C.body }}>{mmssd(cur)} <span style={{ color: C.mutedSoft }}>/ {mmssd(totalVideo)}</span></span>
        <span style={{ flex: 1 }} />
        <Icon name="volume" size={16} stroke={C.muted} sw={1.9} />
        <input type="range" min={0} max={1} step={0.01} value={vol} onChange={(e) => onVol(parseFloat(e.target.value))} style={{ width: 96, accentColor: C.primary as string }} />
      </div>

      <div style={{ display: "flex" }}>
        {/* gutter trái cố định: play + icon ảnh */}
        <div style={{ flex: "none", width: 46, borderRight: `1px solid ${C.hairline}`, display: "flex", flexDirection: "column" }}>
          <div style={{ height: 22, borderBottom: `1px solid ${C.hairlineSoft}` }} />
          <div style={{ height: 64, display: "flex", alignItems: "center", justifyContent: "center", borderBottom: `1px solid ${C.hairlineSoft}`, color: C.muted }}><Icon name="mic" size={16} sw={1.8} /></div>
          <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: C.accentTeal }}><Icon name="image" size={17} sw={1.8} /></div>
        </div>

        {/* vùng scroll ngang */}
        <div ref={scrollRef} style={{ flex: 1, overflowX: "auto", overflowY: "hidden", position: "relative" }} data-scroll>
        <div style={{ width: W, position: "relative" }}>
          {/* playhead */}
          <div style={{ position: "absolute", left: cur * PXPS, top: 0, bottom: 0, width: 2, background: C.primary, zIndex: 5, pointerEvents: "none" }}>
            <span style={{ position: "absolute", top: -1, left: -4, width: 10, height: 10, borderRadius: 3, background: C.primary }} />
          </div>
          {/* ruler (click để tua) */}
          <div onClick={(e) => seekFromClient(e.clientX)} style={{ height: 22, position: "relative", borderBottom: `1px solid ${C.hairlineSoft}`, cursor: "pointer" }}>
            {ticks.map((t) => (
              <span key={t} style={{ position: "absolute", left: t * PXPS, top: 0, fontFamily: FONT.mono, fontSize: 10, color: C.mutedSoft, paddingLeft: 4, borderLeft: `1px solid ${C.hairline}`, height: 22, lineHeight: "22px" }}>{mmss(t)}</span>
            ))}
          </div>

          {/* audio line (waveform) — click để tua */}
          <div onClick={(e) => seekFromClient(e.clientX)} style={{ height: 64, display: "flex", alignItems: "center", gap: 1.5, padding: "0 6px", borderBottom: `1px solid ${C.hairlineSoft}`, cursor: "pointer" }}>
            {Array.from({ length: bars }).map((_, i) => {
              const h = WAVE[i % WAVE.length];
              return <span key={i} style={{ width: 3, height: 40 * h, borderRadius: 2, background: C.muted, opacity: 0.85, animation: playing ? `wzeq ${0.6 + (i % 5) * 0.12}s ease infinite` : "none", transformOrigin: "center" }} />;
            })}
          </div>

          {/* image line: mỗi cảnh 1 tile, rộng theo thời lượng */}
          <div style={{ position: "relative", height: 150 }}>
            {scenes.map((sc, i) => {
              const left = starts[i] * PXPS;
              const w = Math.max(60, durs[i] * PXPS);
              const sel = selected.has(i); const busy = genIdx.has(i);
              return (
                <div key={i} style={{ position: "absolute", left, top: 8, width: w - 4, height: 134, display: "flex", flexDirection: "column" }}>
                  <div onClick={() => onOpen(i)} style={{ position: "relative", flex: "none", height: 84, borderRadius: 8, overflow: "hidden", cursor: "pointer", border: `1px solid ${sel ? C.primary : C.hairline}`, background: hueBg(hueOf(script.id + i)) }}>
                    {sc.anim && !sc.anim_off ? (
                      <video src={`/${sc.anim}`} autoPlay muted loop playsInline style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                    ) : (
                      sc.image && <img src={`/public/${sc.image}`} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", animation: `wzkb ${9 + (i % 4)}s ease-in-out ${-(i % 6) * 2}s infinite alternate` }} onError={(e) => (e.currentTarget.style.display = "none")} />
                    )}
                    <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg,rgba(0,0,0,.05),rgba(0,0,0,.4))", pointerEvents: "none" }} />
                    <span style={{ position: "absolute", top: 4, left: 4, fontFamily: FONT.mono, fontSize: 9, fontWeight: 600, color: "#fff", background: "rgba(0,0,0,.5)", borderRadius: 4, padding: "0 5px" }}>{String(i + 1).padStart(2, "0")}</span>
                    {sc.anim && <span title={sc.anim_off ? "Đã có video (đang dùng ảnh tĩnh)" : "Cảnh dùng video chuyển động"} style={{ position: "absolute", top: 4, left: 30, width: 16, height: 14, borderRadius: 4, background: sc.anim_off ? "rgba(0,0,0,.55)" : (C.primary as string), display: "inline-flex", alignItems: "center", justifyContent: "center" }}><Icon name="anim" size={9} stroke="#fff" sw={2} /></span>}
                    <button onClick={(e) => { e.stopPropagation(); onToggleSel(i); }} style={{ position: "absolute", top: 4, right: 4, width: 17, height: 17, borderRadius: 4, border: `1.5px solid ${sel ? C.primary : "rgba(255,255,255,.7)"}`, background: sel ? C.primary : "rgba(0,0,0,.35)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0 }}>{sel && <Icon name="check" size={10} stroke="#fff" sw={3} />}</button>
                    <span style={{ position: "absolute", bottom: 4, left: 4, fontFamily: FONT.mono, fontSize: 9, color: "#fff", background: "rgba(0,0,0,.55)", borderRadius: 4, padding: "0 5px" }}>{Math.round(durs[i])}s</span>
                    <button onClick={(e) => { e.stopPropagation(); onRegen(i); }} title="Đổi ảnh" style={{ position: "absolute", bottom: 4, right: 4, width: 18, height: 18, borderRadius: 5, border: "none", background: "rgba(0,0,0,.55)", color: "#fff", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0 }}><Icon name="refresh" size={10} sw={2} /></button>
                    {(busy || animActive.includes(i)) && <div style={busyOverlay}><Spinner size={16} /></div>}
                  </div>
                  <div style={{ marginTop: 5, fontSize: 10.5, lineHeight: 1.35, color: C.body, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", paddingRight: 4 }} title={captionForScene(script, i) || sc.prompt}>{captionForScene(script, i) || sc.prompt}</div>
                </div>
              );
            })}
            {/* endcard block ở cuối timeline */}
            {ctaDur > 0 && (
              <div style={{ position: "absolute", left: total * PXPS, top: 8, width: Math.max(70, ctaDur * PXPS) - 4, height: 84, borderRadius: 8, border: `1px dashed ${C.hairline}`, background: "linear-gradient(140deg,#FE2C55,#C71840)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2, padding: 6, textAlign: "center", overflow: "hidden" }}>
                <span style={{ fontSize: 8, fontWeight: 600, letterSpacing: 1, color: "rgba(255,255,255,.85)" }}>CTA</span>
                <span style={{ fontFamily: FONT.display, fontSize: 12, color: "#fff", lineHeight: 1.1 }}>{script.cta_text}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
    </div>
  );
}

function captionForScene(s: api.Script, i: number): string {
  const caps = s.captions || [];
  const sc = s.scenes?.[i];
  if (sc?.t && caps.length) {
    const inWin = caps.filter((c) => c.t[0] >= sc.t![0] - 0.1 && c.t[0] < sc.t![1]);
    if (inWin.length) return inWin.map((c) => c.text).join(" ");
  }
  return caps[i]?.text || "";
}

function Lightbox({ script, index, onClose, onRegen, busy, aspectRatio, onAnimate, animBusy, onAnimAction }: {
  script: api.Script; index: number; onClose: () => void; onRegen: (feedback?: string) => void; busy: boolean; aspectRatio: string;
  onAnimate: () => void; animBusy: boolean; onAnimAction: (action: "on" | "off" | "delete") => Promise<void>;
}) {
  const sc = script.scenes![index];
  const hasAnim = !!sc.anim;
  const usingAnim = hasAnim && !sc.anim_off;
  // Góp ý cho AI trước khi tạo lại ảnh: vì sao ảnh sai / cần đổi gì (một lần, không lưu).
  const [fb, setFb] = useState("");
  // Tab xem: mặc định theo lựa chọn đang dùng; đổi tab = đổi luôn lựa chọn dùng cho video cuối.
  const pick = async (v: "image" | "video") => {
    if (!hasAnim || busy) return;
    await onAnimAction(v === "video" ? "on" : "off");
  };
  return (
    <div onClick={onClose} style={{ position: "absolute", inset: 0, zIndex: 60, background: "rgba(0,0,0,.75)", display: "flex", alignItems: "center", justifyContent: "center", gap: 20, padding: 40 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ display: "flex", gap: 20, maxWidth: "90%", maxHeight: "90%" }}>
        <div style={{ position: "relative", height: 460, aspectRatio, borderRadius: 14, overflow: "hidden", background: hueBg(hueOf(script.id + index)) }}>
          {usingAnim ? (
            <video key={sc.anim!} src={`/${sc.anim}`} controls autoPlay loop style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
          ) : (
            sc.image && <img src={`/public/${sc.image}`} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          )}
          <span style={{ position: "absolute", top: 10, left: 10, fontFamily: FONT.mono, fontSize: 11, color: "#fff", background: "rgba(0,0,0,.5)", borderRadius: 6, padding: "3px 8px" }}>SC {index + 1}{sc.t ? ` · ${tc(sc.t)}` : ""}</span>
          {(busy || animBusy) && <div style={busyOverlay}><Spinner size={26} /></div>}
        </div>
        <div style={{ width: 300, color: C.ink }}>
          <div style={{ fontFamily: FONT.display, fontSize: 22, marginBottom: 10 }}>Cảnh {index + 1}</div>
          <div style={{ fontSize: 11, fontWeight: 500, letterSpacing: ".4px", textTransform: "uppercase", color: C.mutedSoft, marginBottom: 5 }}>Lời thoại</div>
          <p style={{ fontSize: 14, color: C.body, marginTop: 0 }}>{captionForScene(script, index)}</p>
          <div style={{ fontSize: 11, fontWeight: 500, letterSpacing: ".4px", textTransform: "uppercase", color: C.mutedSoft, margin: "12px 0 5px" }}>Prompt ảnh</div>
          <p style={{ fontSize: 13, color: C.muted, marginTop: 0 }}>{sc.prompt}</p>

          {/* Cảnh dùng ảnh tĩnh hay video (chỉ khi đã có video) */}
          {hasAnim && (
            <>
              <div style={{ fontSize: 11, fontWeight: 500, letterSpacing: ".4px", textTransform: "uppercase", color: C.mutedSoft, margin: "12px 0 5px" }}>Cảnh này dùng</div>
              <div style={{ display: "flex", gap: 6, marginBottom: 4 }}>
                {([["image", "Ảnh tĩnh"], ["video", "Video"]] as const).map(([v, label]) => {
                  const active = usingAnim ? v === "video" : v === "image";
                  return (
                    <button key={v} onClick={() => pick(v)} style={{ flex: 1, height: 34, borderRadius: 8, cursor: "pointer", fontSize: 12.5, fontWeight: 500, color: active ? C.ink : C.muted, background: active ? C.creamStrong : C.canvas, border: `1px solid ${active ? C.primary : C.hairline}` }}>{label}</button>
                  );
                })}
              </div>
            </>
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 500, letterSpacing: ".4px", textTransform: "uppercase", color: C.mutedSoft, marginBottom: 5 }}>Góp ý cho ảnh mới (tuỳ chọn)</div>
              <textarea
                value={fb}
                onChange={(e) => setFb(e.target.value)}
                placeholder="Vd: ảnh sai vì nhân vật cầm sách thay vì micro; đừng vẽ chữ trên nhãn…"
                rows={2}
                style={{ width: "100%", boxSizing: "border-box", resize: "vertical", background: C.canvas, border: `1px solid ${C.hairline}`, borderRadius: 8, color: C.body, fontSize: 12.5, fontFamily: "inherit", padding: "7px 9px", outline: "none" }}
              />
            </div>
            <Button onClick={() => { onRegen(fb.trim() || undefined); setFb(""); }} disabled={busy || animBusy} icon={<Icon name="refresh" size={14} sw={1.9} />} height={38}>Đổi ảnh khác</Button>
            <Button onClick={onAnimate} disabled={busy || animBusy || !sc.image} icon={animBusy ? <Spinner size={13} color={C.primary} track={C.creamStrong} /> : <Icon name="anim" size={14} sw={1.9} />} height={38}>
              {animBusy ? "Đang tạo chuyển động…" : hasAnim ? "Tạo chuyển động khác" : "Tạo chuyển động"}
            </Button>
            {hasAnim && (
              <Button onClick={() => { if (confirm("Xoá video của cảnh này? (Ảnh tĩnh vẫn giữ nguyên)")) onAnimAction("delete"); }} disabled={busy || animBusy} height={38} style={{ border: "1px solid rgba(198,69,69,.4)", color: C.error, background: "transparent" }}>
                Gỡ video
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const txtBtn: React.CSSProperties = { background: "transparent", border: "none", color: C.primary, fontSize: 13, fontWeight: 500, cursor: "pointer", padding: 0 };
const badge: React.CSSProperties = { position: "absolute", top: 6, left: 6, fontFamily: FONT.mono, fontSize: 10, fontWeight: 600, color: "#fff", background: "rgba(0,0,0,.5)", borderRadius: 5, padding: "1px 6px" };
const tcBadge: React.CSSProperties = { position: "absolute", bottom: 6, left: 6, fontFamily: FONT.mono, fontSize: 9.5, color: "#fff", background: "rgba(0,0,0,.5)", borderRadius: 4, padding: "1px 5px" };
const regenBtn: React.CSSProperties = { position: "absolute", bottom: 6, right: 6, width: 22, height: 22, borderRadius: 6, border: "none", background: "rgba(0,0,0,.5)", color: "#fff", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0 };
const busyOverlay: React.CSSProperties = { position: "absolute", inset: 0, background: "rgba(0,0,0,.55)", display: "flex", alignItems: "center", justifyContent: "center" };
const animBadge: React.CSSProperties = { position: "absolute", top: 6, left: 36, width: 20, height: 17, borderRadius: 5, background: "rgba(0,0,0,.5)", display: "inline-flex", alignItems: "center", justifyContent: "center" };
const ctrlBtn: React.CSSProperties = { width: 32, height: 32, borderRadius: 8, border: `1px solid ${C.hairline}`, background: C.canvas, color: C.body, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0 };
const checkBox = (sel: boolean): React.CSSProperties => ({ position: "absolute", top: 6, right: 6, width: 20, height: 20, borderRadius: 5, border: `1.5px solid ${sel ? C.primary : "rgba(255,255,255,.7)"}`, background: sel ? C.primary : "rgba(0,0,0,.35)", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0 });
