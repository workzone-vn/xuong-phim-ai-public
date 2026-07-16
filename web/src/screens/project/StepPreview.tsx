import React, { useEffect, useMemo, useState } from "react";
import { Player } from "@remotion/player";
import { C, FONT } from "../../theme/tokens";
import * as api from "../../api";
import { Button, Display, Spinner } from "../../components/ui";
import { Icon } from "../../components/Icon";
import { fmtDur, codeFor } from "../../lib/format";
import { STICKMAN, propsForScript, dimsOf } from "../../player/PlayerComposition";

type Props = { script: api.Script; reload: () => Promise<void>; setStep: (n: number) => void };
const RES = [{ id: "1080", label: "1080p" }, { id: "2k", label: "2K" }, { id: "4k", label: "4K" }];

export function StepPreview({ script }: Props) {
  const dims = useMemo(() => dimsOf(script), [script]);
  const props = useMemo(() => propsForScript(script, { bare: false }), [script]);
  const short = (script.aspect || "9:16") !== "16:9";
  const ytLong = script.platform === "youtube" && (script.aspect === "16:9" || script.format === "long");

  const [res, setRes] = useState("1080");
  const [rendering, setRendering] = useState(false);
  const [renderLine, setRenderLine] = useState("");
  const [pct, setPct] = useState(0);
  const [outUrl, setOutUrl] = useState<string | null>(script.videoUrl || null);
  // Video đã render từ trước (vào lại màn này) → hiện lại nút tải, đừng bắt render lại.
  useEffect(() => { if (script.videoUrl && !rendering) setOutUrl((u) => u || script.videoUrl!); }, [script.videoUrl, rendering]);

  const [sugPlatform, setSugPlatform] = useState<"tiktok" | "youtube">(script.platform === "youtube" ? "youtube" : "tiktok");
  const [caption, setCaption] = useState("");
  const [copied, setCopied] = useState<null | "all" | "title" | "desc">(null);
  const [suggesting, setSuggesting] = useState(false);
  // Kết quả gợi ý gần nhất (đã lưu vào project) — để copy nhanh riêng tiêu đề/mô tả.
  const [social, setSocial] = useState<api.Social | null>((script as any).social || null);
  // Ảnh bìa theo nền tảng: lấy bản có sẵn trên đĩa, đè bằng bản vừa tạo trong phiên.
  const [freshCovers, setFreshCovers] = useState<{ tiktok?: string; youtube?: string }>({});
  const [covering, setCovering] = useState(false);
  const coverUrl = freshCovers[sugPlatform] || (sugPlatform === "youtube" ? script.coverWideUrl : script.coverUrl) || null;
  const genCover = async () => {
    if (covering) return;
    setCovering(true);
    try {
      const r = await api.makeCover(script.id, sugPlatform);
      setFreshCovers((p) => ({ ...p, [sugPlatform]: `${r.coverUrl}?t=${Date.now()}` }));
    } catch (e: any) { alert(`Không tạo được ảnh bìa: ${e.message}`); }
    finally { setCovering(false); }
  };

  const startRender = () => {
    setRendering(true); setPct(0); setRenderLine("Đang khởi động…"); setOutUrl(null);
    api.sse(`/api/scripts/${script.id}/render`, {
      onProgress: (d) => {
        setRenderLine(d.line || "");
        const m = /(\d+)\s*[/]\s*(\d+)/.exec(d.line || "");
        if (m) setPct(Math.round((+m[1] / +m[2]) * 100));
      },
      onDone: (d) => { setOutUrl(d.outUrl); setRendering(false); setPct(100); },
      onError: (e) => { setRenderLine(`Lỗi: ${e}`); setRendering(false); },
    });
  };

  const suggest = async () => {
    if (suggesting) return;
    setSuggesting(true);
    try {
      const { social: s } = await api.social(script.id, sugPlatform);
      setSocial(s);
      const tags = (s.hashtags || []).join(" ");
      setCaption(sugPlatform === "youtube"
        ? [s.title, s.description, tags].filter(Boolean).join("\n\n")
        : [s.description || s.title, tags].filter(Boolean).join("\n"));
    } catch {
      // client fallback matching the mockup — theo ngôn ngữ video
      const title = script.title || "";
      const en = script.lang === "en";
      setCaption(sugPlatform === "youtube"
        ? `${title}\n${(script.voiceover_vn || "").split(/[.!?]/)[0]}…\n${en ? "Watch till the end!" : "Xem hết video nhé!"}\n#shorts`
        : `${title}\n${en ? "👀 Save this for later!\n#fyp #ai #tech" : "👀 Lưu lại ngay nha!\n#fyp #xuhuong #reviewvietnam"}`);
    } finally { setSuggesting(false); }
  };

  const copyAs = (kind: "all" | "title" | "desc", text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(kind); setTimeout(() => setCopied(null), 1500);
  };
  const copy = () => copyAs("all", caption);
  // Mô tả dán vào YouTube Studio = description + hashtags (YouTube đọc hashtag từ mô tả).
  const descForCopy = [social?.description, (social?.hashtags || []).join(" ")].filter(Boolean).join("\n\n");

  // scale player to fit the panel
  const boxH = short ? 380 : 236;
  const scale = boxH / dims.height;
  const boxW = dims.width * scale;

  return (
    <div style={{ animation: "wzup .25s ease" }}>
      <div style={{ display: "flex", gap: 24, alignItems: "flex-start", flexWrap: "wrap" }}>
        {/* Preview player */}
        <div style={{ flex: "none", width: Math.max(boxW, 220), display: "flex", justifyContent: "center" }}>
          <div style={{ width: boxW, height: boxH, borderRadius: 14, overflow: "hidden", boxShadow: "0 20px 60px rgba(0,0,0,.5)", background: "#000" }}>
            <Player
              component={STICKMAN}
              inputProps={props}
              durationInFrames={dims.durationInFrames}
              compositionWidth={dims.width}
              compositionHeight={dims.height}
              fps={dims.fps}
              style={{ width: "100%", height: "100%" }}
              controls
              loop
            />
          </div>
        </div>

        {/* Export panel */}
        <div style={{ flex: 1, minWidth: 320 }}>
          <Display size={28}>Xem trước &amp; xuất</Display>
          <p style={{ fontSize: 13.5, color: C.muted, margin: "3px 0 16px" }}>Chạy thử toàn bộ (gồm CTA cuối). Ưng rồi thì xuất.</p>

          <Row k="Định dạng" v={short ? "Dọc 9:16" : "Ngang 16:9"} />
          <Row k="Thời lượng" v={fmtDur(script.duration_sec || 0)} />
          <Row k="Cảnh · CTA" v={`${script.scenes?.length || 0} cảnh · ${script.cta_text || "—"}`} />
          {/* YouTube video dài: xuất phụ đề .srt để upload lên CC (nhất là khi tắt phụ đề nướng cứng) */}
          {ytLong && (script.captions?.length ?? 0) > 0 && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 0", borderBottom: `1px solid ${C.hairlineSoft}` }}>
              <span style={{ fontSize: 13, color: C.muted }}>Phụ đề CC cho YouTube</span>
              <a href={`/api/scripts/${script.id}/subtitles.srt`} download style={{ textDecoration: "none" }}>
                <Button height={32} icon={<Icon name="download" size={13} sw={2} />}>Tải file .srt</Button>
              </a>
            </div>
          )}

          <div style={{ fontSize: 13, fontWeight: 500, color: C.bodyStrong, margin: "16px 0 8px" }}>Chất lượng</div>
          <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
            {RES.map((r) => (
              <button key={r.id} onClick={() => setRes(r.id)} style={{ flex: 1, height: 40, borderRadius: 8, cursor: "pointer", fontFamily: FONT.mono, fontSize: 13, fontWeight: 500, color: res === r.id ? C.ink : C.muted, background: res === r.id ? C.creamStrong : C.canvas, border: `${res === r.id ? 1.5 : 1}px solid ${res === r.id ? C.primary : C.hairline}` }}>{r.label}</button>
            ))}
          </div>

          {!rendering && !outUrl && (
            <Button variant="primary" height={46} onClick={startRender} icon={<Icon name="film" size={16} stroke="#fff" />} style={{ width: "100%", justifyContent: "center", fontSize: 15 }}>Ghép &amp; xuất video</Button>
          )}
          {rendering && (
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: C.body, marginBottom: 7 }}><span>Đang dựng… {renderLine}</span><span style={{ fontFamily: FONT.mono }}>{pct}%</span></div>
              <div style={{ height: 8, background: C.creamStrong, borderRadius: 9999, overflow: "hidden" }}><div style={{ width: `${pct}%`, height: "100%", background: C.primary, transition: "width .3s" }} /></div>
            </div>
          )}
          {outUrl && !rendering && (
            <div style={{ background: C.surfaceCard, border: `1px solid ${C.hairline}`, borderRadius: 12, padding: 16 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, color: C.success, fontWeight: 500, marginBottom: 4 }}><Icon name="check" size={16} sw={2.4} />Video đã sẵn sàng!</div>
              <div style={{ fontSize: 13, color: C.muted, marginBottom: 12 }}>{script.title} · {fmtDur(script.duration_sec || 0)}</div>
              <div style={{ display: "flex", gap: 10 }}>
                <a href={outUrl} download={`${codeFor(script.id)}.mp4`} style={{ textDecoration: "none" }}><Button variant="primary" height={40} icon={<Icon name="download" size={15} stroke="#fff" sw={2} />}>Tải video</Button></a>
                <Button height={40} icon={<Icon name="share" size={15} sw={1.9} />} onClick={() => navigator.clipboard.writeText(location.origin + outUrl)}>Chia sẻ</Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* AI gợi ý đăng bài */}
      <div style={{ marginTop: 26 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <Icon name="sparkle" size={16} stroke={C.primary} sw={1.9} />
          <span style={{ fontSize: 15, fontWeight: 500, color: C.ink }}>AI gợi ý đăng bài</span>
          <span style={{ flex: 1 }} />
          <div style={{ display: "flex", gap: 6 }}>
            {(["tiktok", "youtube"] as const).map((p) => (
              <button key={p} onClick={() => setSugPlatform(p)} style={{ height: 30, padding: "0 14px", borderRadius: 7, cursor: "pointer", fontSize: 12.5, fontWeight: 500, display: "inline-flex", alignItems: "center", gap: 6, color: sugPlatform === p ? C.ink : C.muted, background: sugPlatform === p ? C.creamStrong : C.canvas, border: `1px solid ${sugPlatform === p ? C.primary : C.hairline}` }}>
                <Icon name={p} size={13} />{p === "tiktok" ? "TikTok" : "YouTube"}
              </button>
            ))}
          </div>
        </div>
        <div style={{ background: C.surfaceCard, border: `1px solid ${C.hairline}`, borderRadius: 12, padding: 16 }}>
          <textarea value={caption} onChange={(e) => setCaption(e.target.value)} placeholder={sugPlatform === "youtube" ? "Tiêu đề + mô tả…" : "Caption + hashtag…"} style={{ width: "100%", height: 92, padding: "10px 12px", border: `1px solid ${C.hairline}`, borderRadius: 8, background: C.canvas, fontSize: 13.5, lineHeight: 1.5, color: C.body, outline: "none", resize: "none" }} />
          <div style={{ display: "flex", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
            <Button onClick={suggest} disabled={suggesting} icon={suggesting ? <Spinner size={13} color={C.primary} track={C.creamStrong} /> : <Icon name="sparkle" size={14} stroke={C.primary} sw={1.9} />} height={36}>{suggesting ? "Đang gợi ý…" : "Gợi ý bằng AI"}</Button>
            <span style={{ flex: 1 }} />
            {/* Copy nhanh từng phần — YouTube Studio có ô Tiêu đề và Mô tả riêng */}
            {sugPlatform === "youtube" && social?.title && (
              <>
                <Button onClick={() => copyAs("title", social.title || "")} height={36} icon={<Icon name="check" size={14} sw={2.2} />}>{copied === "title" ? "Đã chép" : "Chép tiêu đề"}</Button>
                <Button onClick={() => copyAs("desc", descForCopy)} height={36} icon={<Icon name="check" size={14} sw={2.2} />}>{copied === "desc" ? "Đã chép" : "Chép mô tả"}</Button>
              </>
            )}
            <Button onClick={copy} height={36} icon={<Icon name="check" size={14} sw={2.2} />}>{copied === "all" ? "Đã chép" : "Sao chép"}</Button>
          </div>

          {/* Ảnh bìa (thumbnail) theo nền tảng đang chọn */}
          <div style={{ display: "flex", gap: 14, alignItems: "flex-start", marginTop: 16, paddingTop: 16, borderTop: `1px solid ${C.hairlineSoft}` }}>
            <div style={{ flex: "none", width: sugPlatform === "youtube" ? 232 : 118, aspectRatio: sugPlatform === "youtube" ? "16 / 9" : "9 / 16", borderRadius: 10, overflow: "hidden", border: `1px solid ${C.hairline}`, background: C.canvas, display: "flex", alignItems: "center", justifyContent: "center" }}>
              {coverUrl ? (
                <img src={coverUrl} alt="Ảnh bìa" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                <Icon name="image" size={22} stroke={C.mutedSoft} sw={1.6} />
              )}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 500, color: C.ink }}>Ảnh bìa {sugPlatform === "youtube" ? "YouTube · 16:9 (1280×720)" : "TikTok · 9:16"}</div>
              <p style={{ fontSize: 12.5, color: C.muted, margin: "4px 0 12px", lineHeight: 1.5 }}>Dựng từ cảnh + tiêu đề video (kèm brand). Tạo riêng cho từng nền tảng khi đăng bài.</p>
              <div style={{ display: "flex", gap: 10 }}>
                <Button onClick={genCover} disabled={covering} height={36} icon={covering ? <Spinner size={13} color={C.primary} track={C.creamStrong} /> : <Icon name="image" size={14} sw={1.9} />}>{covering ? "Đang tạo…" : coverUrl ? "Tạo lại ảnh bìa" : "Tạo ảnh bìa"}</Button>
                {coverUrl && (
                  <a href={coverUrl.split("?")[0]} download={`${codeFor(script.id)}-${sugPlatform}.jpg`} style={{ textDecoration: "none" }}>
                    <Button height={36} icon={<Icon name="download" size={14} sw={1.9} />}>Tải ảnh</Button>
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 0", borderBottom: `1px solid ${C.hairlineSoft}` }}>
      <span style={{ fontSize: 13, color: C.muted }}>{k}</span>
      <span style={{ fontSize: 13.5, color: C.ink, fontWeight: 500, textAlign: "right", maxWidth: "70%" }}>{v}</span>
    </div>
  );
}
