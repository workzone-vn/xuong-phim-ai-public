import React, { useEffect, useRef, useState } from "react";
import { C, FONT, hueBg } from "../../theme/tokens";
import * as api from "../../api";
import { Button, Display, Spinner } from "../../components/ui";
import { Icon } from "../../components/Icon";
import { Dropdown } from "../../components/Dropdown";
import { hueOf, wordCount, estDurSec, fmtDur, detectLang, LANG_LABEL } from "../../lib/format";
import { savePrefsFrom } from "../../lib/prefs";
import { runGeneration } from "../../lib/gen";
import { useStore } from "../../store";
import type { GenState } from "../Project";

type Props = {
  script: api.Script;
  setScript: (s: api.Script) => void;
  reload: () => Promise<void>;
  setStep: (n: number) => void;
  setGen: (g: GenState) => void;
  openSettings: () => void;
};

const label: React.CSSProperties = { display: "block", fontSize: 13, fontWeight: 500, color: C.bodyStrong, marginBottom: 7 };
const input: React.CSSProperties = { width: "100%", height: 42, padding: "0 14px", border: `1px solid ${C.hairline}`, borderRadius: 8, background: C.canvas, fontSize: 15, color: C.ink, outline: "none" };
const cfgLabel: React.CSSProperties = { fontSize: 13, fontWeight: 500, color: C.bodyStrong, marginBottom: 8 };

export function StepScript({ script, setScript, reload, setStep, setGen, openSettings }: Props) {
  const store = useStore();
  const [styles, setStyles] = useState<api.Style[]>([]);
  const [ctas, setCtas] = useState<api.Cta[]>([]);
  const [voices, setVoices] = useState<api.Voice[]>([]);
  const [url, setUrl] = useState("");
  const [fetching, setFetching] = useState(false);
  const [fetchNote, setFetchNote] = useState(""); // nguồn nội dung vừa lấy (phiên âm / mô tả…)
  const [optimizing, setOptimizing] = useState(false);
  const [titling, setTitling] = useState(false);
  const [optimizedNote, setOptimizedNote] = useState("");
  const [taH, setTaH] = useState(300);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const belowRef = useRef<HTMLDivElement>(null);
  const [chat, setChat] = useState<{ role: "user" | "assistant"; text: string }[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatting, setChatting] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);
  useEffect(() => { chatEndRef.current?.scrollIntoView({ block: "end" }); }, [chat, chatting]);

  // Ô kịch bản tự lấp đầy chiều cao màn hình — chừa chỗ cho các nút + trợ lý bên dưới, không phải scroll.
  useEffect(() => {
    const recompute = () => {
      const ta = taRef.current; if (!ta) return;
      const top = ta.getBoundingClientRect().top;
      const belowH = belowRef.current?.getBoundingClientRect().height || 0;
      setTaH(Math.max(150, window.innerHeight - top - belowH - 28));
    };
    recompute();
    window.addEventListener("resize", recompute);
    return () => window.removeEventListener("resize", recompute);
  }, [chat, chatting, optimizedNote]);

  useEffect(() => {
    api.listStyles().then(setStyles).catch(() => {});
    api.listCtas().then(setCtas).catch(() => {});
    api.getOptions().then((o) => setVoices((o.voices || []).filter((v) => v.provider === "minimax"))).catch(() => {});
  }, []);

  // local mirrors for snappy typing; debounced PUT
  const [title, setTitle] = useState(script.title || "");
  const [text, setText] = useState(script.voiceover_vn || "");
  useEffect(() => { setTitle(script.title || ""); setText(script.voiceover_vn || ""); }, [script.id]);

  // Lịch sử chat trợ lý — lưu theo từng project (localStorage), không mất khi reload.
  const chatKey = `wz_chat_${script.id}`;
  useEffect(() => {
    try { setChat(JSON.parse(localStorage.getItem(`wz_chat_${script.id}`) || "[]")); } catch { setChat([]); }
  }, [script.id]);
  const persistChat = (next: { role: "user" | "assistant"; text: string }[]) => {
    try { localStorage.setItem(chatKey, JSON.stringify(next)); } catch { /* quota */ }
  };

  const patch = (p: Partial<api.Script>) => {
    const next = { ...script, ...p };
    setScript(next);
    savePrefsFrom(p as Record<string, unknown>); // ghi nhớ cấu hình lần gần nhất
    api.updateScript(script.id, p).catch(() => {});
  };

  const platform = script.platform || "tiktok";
  const format = script.aspect === "16:9" ? "long" : "short";
  const platformLabel = platform === "youtube" ? "YouTube" : "TikTok";
  const lang = script.lang || "vi";
  const langLabel = LANG_LABEL[lang] || "Tiếng Việt";
  const optTarget = platform === "youtube" ? (format === "long" ? "YouTube (video dài)" : "YouTube Shorts") : "TikTok";
  // Cảnh báo lệch ngôn ngữ (không khoá) cho giọng đọc + CTA.
  const curVoice = voices.find((v) => v.id === (script.voice || voices[0]?.id));
  const voiceMismatch = !!(curVoice?.lang && curVoice.lang !== lang);
  const curCta = ctas.find((c) => c.id === (script.cta_id || ctas[0]?.id));
  const ctaText = curCta ? `${curCta.cta_text || ""} ${curCta.cta_subtext || ""}`.trim() : "";
  const ctaMismatch = !!(ctaText && detectLang(ctaText) !== lang);

  const fetchUrl = async () => {
    if (!url.trim()) return;
    setFetching(true); setFetchNote("");
    try {
      const r = await api.fetchUrl(script.id, url.trim());
      const got = (r.text || "").trim();
      if (got) {
        setText(got);
        setFetchNote(r.note || "");
        const p: Partial<api.Script> = { voiceover_vn: got };
        if (r.title && (!title || title === "Video mới")) { setTitle(r.title); p.title = r.title; }
        patch(p);
      }
    } catch (e: any) { alert(`Không lấy được nội dung: ${e.message}`); } finally { setFetching(false); }
  };

  // Gợi ý tiêu đề từ kịch bản, đúng ngôn ngữ video. Mỗi lần bấm ra tiêu đề mới.
  const genTitle = async () => {
    if (titling) return;
    if (!text.trim()) { alert("Chưa có kịch bản để đặt tên."); return; }
    setTitling(true);
    try {
      const r = await api.suggestTitle(text, lang);
      const t = (r.titles || [])[0];
      if (t) { setTitle(t); patch({ title: t }); }
    } catch (e: any) { alert(`Không gợi ý được tiêu đề: ${e.message}`); }
    finally { setTitling(false); }
  };

  const optimize = async () => {
    if (!text.trim()) { alert("Chưa có nội dung để tối ưu."); return; }
    setOptimizing(true); setOptimizedNote("");
    try {
      // Tối ưu theo thuật toán nền tảng (cơ sở nghiên cứu 2026, xử lý ở backend) + ngôn ngữ.
      // AI tự chọn góc nhìn biên tập riêng (không cần người dùng nhập).
      const r = await api.optimizeScript(text, platform, lang, format);
      const fmtNote = platform === "youtube" ? (format === "long" ? " · video dài" : " · Shorts") : "";
      if (r.text) { setText(r.text); patch({ voiceover_vn: r.text }); setOptimizedNote(`Đã tối ưu cho ${platformLabel}${fmtNote} (${langLabel})`); }
      else alert("Không tối ưu được nội dung.");
    } catch (e: any) { alert(`Không tối ưu được: ${e.message}`); } finally { setOptimizing(false); }
  };

  // Trợ lý biên kịch: user nhắn yêu cầu → Claude sửa kịch bản hiện tại theo yêu cầu đó.
  const sendChat = async () => {
    const msg = chatInput.trim();
    if (!msg || chatting) return;
    const withUser: typeof chat = [...chat, { role: "user", text: msg }];
    setChat(withUser); persistChat(withUser);
    setChatInput("");
    setChatting(true);
    try {
      // Gửi kịch bản hiện tại + TOÀN BỘ hội thoại để AI giữ ngữ cảnh nhiều lượt.
      const r = await api.scriptChat(text, withUser, { lang, platform, format });
      const reply = r.text
        ? "Đã cập nhật kịch bản theo yêu cầu. Bạn xem lại ở ô nội dung nhé."
        : "Mình chưa chỉnh được, thử diễn đạt lại yêu cầu giúp mình.";
      if (r.text) { setText(r.text); patch({ voiceover_vn: r.text }); }
      const withReply: typeof chat = [...withUser, { role: "assistant", text: reply }];
      setChat(withReply); persistChat(withReply);
    } catch (e: any) {
      const withErr: typeof chat = [...withUser, { role: "assistant", text: `Lỗi: ${e.message}` }];
      setChat(withErr); persistChat(withErr);
    } finally { setChatting(false); }
  };

  const generate = async () => {
    const keys = await api.getKeys().catch(() => []);
    const minimax = keys.find((k) => k.key === "MINIMAX_API_KEY");
    if (!minimax?.set) { openSettings(); return; }
    if (!text.trim()) return;
    setGen({ active: true, stage: "Đang chuẩn bị…", pct: 4 });
    try {
      await runGeneration(script.id, { title, voiceover_vn: text }, (stage, pct) => setGen({ active: true, stage, pct }));
      await reload();
      setStep(1);
    } catch (e: any) {
      alert(`Tạo video lỗi: ${e.message}`);
    } finally {
      setGen({ active: false, stage: "", pct: 0 });
    }
  };

  const words = wordCount(text);
  const est = estDurSec(text);
  const curStyle = styles.find((s) => s.id === (script.style_id || styles[0]?.id));

  return (
    <div style={{ animation: "wzup .25s ease", display: "flex", gap: 24, alignItems: "flex-start", flexWrap: "wrap" }}>
      <div style={{ flex: 1, minWidth: 330 }}>
        <Display size={28}>Kịch bản</Display>
        <p style={{ fontSize: 13.5, color: C.muted, margin: "3px 0 10px" }}>Bấm <b style={{ color: C.bodyStrong, fontWeight: 500 }}>Tạo video</b> — AI đọc thành giọng nói &amp; tự vẽ ảnh từng cảnh.</p>

        <label style={label}>Tên video</label>
        <div style={{ position: "relative", marginBottom: 12 }}>
          <input value={title} onChange={(e) => setTitle(e.target.value)} onBlur={() => patch({ title })} style={{ ...input, paddingRight: 44 }} />
          <button
            onClick={genTitle}
            disabled={titling}
            title="AI đặt tên video từ kịch bản (đúng ngôn ngữ video) — bấm lại để đổi tên khác"
            style={{ position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)", width: 32, height: 32, borderRadius: 7, border: "none", background: "transparent", display: "inline-flex", alignItems: "center", justifyContent: "center", cursor: titling ? "default" : "pointer" }}
          >
            {titling ? <Spinner size={14} color={C.primary} track={C.creamStrong} /> : <Icon name="sparkle" size={16} stroke={C.primary} sw={1.9} />}
          </button>
        </div>

        <label style={label}>Nội dung kịch bản</label>
        <div style={{ display: "flex", gap: 8, marginBottom: 9 }}>
          <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 8, height: 40, padding: "0 12px", border: `1px solid ${C.hairline}`, borderRadius: 8, background: C.canvas }}>
            <Icon name="link" size={15} stroke={C.muted} sw={1.8} />
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Dán link web / YouTube / TikTok để lấy nội dung…" style={{ flex: 1, border: "none", background: "transparent", outline: "none", fontSize: 13.5, color: C.ink }} />
          </div>
          <Button onClick={fetchUrl} icon={fetching ? <Spinner size={14} /> : <Icon name="download" size={15} sw={2} />} height={40}>Lấy nội dung</Button>
        </div>
        {fetching && <div style={{ fontSize: 12, color: C.muted, marginTop: -3, marginBottom: 9 }}>Đang lấy lời thoại — video không có phụ đề sẽ được phiên âm, có thể mất vài phút…</div>}
        {!fetching && fetchNote && <div style={{ fontSize: 12, color: C.muted, marginTop: -3, marginBottom: 9 }}>{fetchNote}</div>}

        <div style={{ position: "relative" }}>
          <textarea ref={taRef} value={text} onChange={(e) => setText(e.target.value)} onBlur={() => patch({ voiceover_vn: text })} placeholder="Nhập kịch bản kể chuyện của bạn…" style={{ width: "100%", height: taH, padding: "12px 14px", border: `1px solid ${C.hairline}`, borderRadius: 12, background: C.canvas, fontSize: 15, lineHeight: 1.6, color: C.body, outline: "none", resize: "none", transition: "height .18s ease" }} />

          {/* Trợ lý biên kịch — popover nổi */}
          {chatOpen && (
            <div style={{ position: "absolute", right: 14, bottom: 68, width: 360, maxWidth: "calc(100% - 28px)", background: C.darkElevated, border: `1px solid ${C.hairline}`, borderRadius: 14, boxShadow: "0 20px 50px rgba(0,0,0,.5)", display: "flex", flexDirection: "column", overflow: "hidden", zIndex: 10, animation: "wzup .18s ease" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "11px 12px", borderBottom: `1px solid ${C.hairline}` }}>
                <Icon name="sparkle" size={14} stroke={C.primary} sw={1.9} />
                <span style={{ fontSize: 13, fontWeight: 500, color: C.ink }}>Trợ lý biên kịch</span>
                <span style={{ flex: 1 }} />
                <button onClick={() => setChatOpen(false)} style={{ width: 24, height: 24, border: "none", background: "transparent", color: C.muted, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0 }}><Icon name="x" size={14} sw={2} /></button>
              </div>
              <div style={{ maxHeight: 300, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8, padding: 12 }} data-scroll>
                {chat.length === 0 && !chatting && <div style={{ fontSize: 12.5, color: C.mutedSoft, lineHeight: 1.5 }}>Nhắn yêu cầu để bổ sung ý hoặc chỉnh sửa kịch bản. Vd: thêm mở đầu hấp dẫn · rút còn 30 giây · thêm lời kêu gọi mạnh hơn.</div>}
                {chat.map((m, i) => (
                  <div key={i} style={{ alignSelf: m.role === "user" ? "flex-end" : "flex-start", maxWidth: "85%", background: m.role === "user" ? C.primary : C.canvas, color: m.role === "user" ? "#fff" : C.body, border: m.role === "user" ? "none" : `1px solid ${C.hairline}`, borderRadius: 10, padding: "7px 11px", fontSize: 13, lineHeight: 1.45 }}>{m.text}</div>
                ))}
                {chatting && <div style={{ alignSelf: "flex-start", display: "inline-flex", alignItems: "center", gap: 8, color: C.muted, fontSize: 13 }}><Spinner size={14} color={C.primary} track={C.creamStrong} />Đang chỉnh sửa…</div>}
                <div ref={chatEndRef} />
              </div>
              <div style={{ display: "flex", gap: 8, padding: 10, borderTop: `1px solid ${C.hairline}` }}>
                <input value={chatInput} onChange={(e) => setChatInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendChat(); } }} placeholder="Nhắn yêu cầu chỉnh sửa…" autoFocus style={{ flex: 1, height: 38, padding: "0 12px", border: `1px solid ${C.hairline}`, borderRadius: 9, background: C.canvas, fontSize: 13.5, color: C.ink, outline: "none" }} />
                <Button variant="primary" height={38} disabled={chatting || !chatInput.trim()} onClick={sendChat} icon={chatting ? <Spinner size={14} /> : <Icon name="send" size={15} sw={1.9} stroke="#fff" />}> </Button>
              </div>
            </div>
          )}

          {/* Nút nổi mở trợ lý — dùng nền tối + icon teal, không dùng màu primary */}
          <button onClick={() => setChatOpen((v) => !v)} title="Trợ lý biên kịch — chỉnh sửa kịch bản" style={{ position: "absolute", right: 14, bottom: 14, width: 46, height: 46, borderRadius: 9999, border: `1px solid ${C.hairline}`, background: C.darkElevated, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", boxShadow: "0 6px 20px rgba(0,0,0,.45)", zIndex: 11 }}>
            <Icon name={chatOpen ? "x" : "sparkle"} size={19} sw={1.9} stroke={chatOpen ? C.body : C.accentTeal} />
          </button>
        </div>

        <div ref={belowRef}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 9 }}>
            <button onClick={optimize} style={{ height: 38, padding: "0 15px", background: C.surfaceCard, border: `1px solid ${C.hairline}`, borderRadius: 8, color: C.ink, fontFamily: FONT.body, fontWeight: 500, fontSize: 13, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}>
              {optimizing ? <Spinner size={13} color={C.primary} track={C.creamStrong} /> : <Icon name="sparkle" size={14} stroke={C.primary} sw={1.9} />}
              Tối ưu hoá nội dung
            </button>
            <span style={{ fontSize: 12, color: C.muted }}>cho <b style={{ color: C.bodyStrong, fontWeight: 500 }}>{optTarget}</b></span>
            <span style={{ flex: 1 }} />
            <span style={{ fontSize: 12, color: C.mutedSoft }}>{words} từ · ~{fmtDur(est)}</span>
          </div>
          {optimizedNote && (
            <div style={{ marginTop: 9, display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12.5, color: C.success }}>
              <Icon name="check" size={14} sw={2.2} />{optimizedNote}
            </div>
          )}
          <div style={{ marginTop: 16 }}>
            <Button variant="primary" height={46} onClick={generate} icon={<Icon name="sparkle" size={16} sw={1.9} stroke="#fff" />} style={{ fontSize: 15, padding: "0 22px" }}>Tạo video</Button>
          </div>
        </div>
      </div>

      {/* Config panel */}
      <div style={{ flex: "none", width: 280, background: C.surfaceCard, border: `1px solid ${C.hairline}`, borderRadius: 13, padding: 17 }}>
        <div style={{ fontSize: 12, fontWeight: 500, letterSpacing: "1.5px", textTransform: "uppercase", color: C.muted, marginBottom: 13 }}>Cấu hình video</div>

        <div style={cfgLabel}>Định dạng</div>
        <div style={{ marginBottom: 18 }}>
          <Dropdown
            value={format}
            onChange={(f) => patch({ aspect: f === "long" ? "16:9" : "9:16", format: f })}
            options={[{ id: "short", label: "Dọc 9:16 · Short" }, { id: "long", label: "Ngang 16:9 · Long" }]}
            renderValue={(o) => (<><span style={{ width: format === "long" ? 22 : 13, height: format === "long" ? 13 : 22, border: `2px solid ${C.muted}`, borderRadius: 3, flex: "none" }} /><span style={ellip}>{o?.label}</span></>)}
          />
        </div>

        <div style={cfgLabel}>Nền tảng</div>
        <div style={{ marginBottom: 18 }}>
          <Dropdown
            value={platform}
            onChange={(p) => patch({ platform: p })}
            options={[
              { id: "tiktok", label: "TikTok", left: <Icon name="tiktok" size={16} style={{ color: "#fff" }} /> },
              { id: "youtube", label: "YouTube", left: <Icon name="youtube" size={17} style={{ color: "#fff" }} /> },
            ]}
            renderValue={(o) => (<><Icon name={platform === "youtube" ? "youtube" : "tiktok"} size={platform === "youtube" ? 17 : 16} style={{ color: "#fff" }} /><span style={ellip}>{o?.label ?? platformLabel}</span></>)}
          />
        </div>

        <div style={cfgLabel}>Ngôn ngữ video</div>
        <div style={{ marginBottom: 18 }}>
          <Dropdown
            value={lang}
            onChange={(l) => patch({ lang: l })}
            options={[{ id: "vi", label: "Tiếng Việt" }, { id: "en", label: "English" }]}
          />
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={cfgLabel}>Style ảnh</div>
          <button onClick={() => store.go("styles")} style={linkBtn}>Quản lý</button>
        </div>
        <div style={{ marginBottom: 18 }}>
          <Dropdown
            value={script.style_id || styles[0]?.id || ""}
            onChange={(sid) => patch({ style_id: sid })}
            options={styles.map((s) => ({ id: s.id, label: s.name, left: <span style={{ width: 22, height: 22, borderRadius: 6, flex: "none", background: s.img ? undefined : hueBg(hueOf(s.id)), overflow: "hidden" }}>{s.img && <img src={`/public/${s.img}`} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}</span> }))}
            renderValue={(o) => (<><span style={{ width: 22, height: 22, borderRadius: 6, flex: "none", background: curStyle?.img ? undefined : hueBg(hueOf(curStyle?.id || "x")), overflow: "hidden" }}>{curStyle?.img && <img src={`/public/${curStyle.img}`} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}</span><span style={ellip}>{o?.label ?? curStyle?.name}</span></>)}
          />
        </div>

        {/* Nhân vật của style xuất hiện trong video — không phải ai cũng phải có mặt. */}
        {(curStyle?.chars?.length ?? 0) > 0 && (() => {
          const chars = curStyle!.chars!;
          const all = chars.map((c) => c.id);
          const sel = Array.isArray(script.char_ids) ? script.char_ids.filter((id) => all.includes(id)) : all;
          const toggleChar = (id: string) => {
            const next = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id];
            // Đủ mặt cả dàn → lưu null (mặc định): nhân vật thêm vào style sau này cũng tự xuất hiện.
            patch({ char_ids: all.every((x) => next.includes(x)) ? null : next });
          };
          return (
            <>
              <div style={cfgLabel}>Nhân vật trong video</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: sel.length ? 18 : 6 }}>
                {chars.map((ch) => {
                  const active = sel.includes(ch.id);
                  return (
                    <button
                      key={ch.id}
                      onClick={() => toggleChar(ch.id)}
                      title={ch.prompt}
                      style={{ display: "inline-flex", alignItems: "center", gap: 6, height: 30, padding: "0 11px", borderRadius: 9999, cursor: "pointer", fontSize: 12.5, fontWeight: 500, color: active ? C.ink : C.muted, background: active ? C.creamStrong : C.canvas, border: `1px solid ${active ? C.primary : C.hairline}` }}
                    >
                      {ch.img && <img src={`/public/${ch.img}`} alt="" style={{ width: 18, height: 18, borderRadius: 9999, objectFit: "cover", flex: "none" }} />}
                      {ch.name}
                    </button>
                  );
                })}
              </div>
              {!sel.length && <div style={{ fontSize: 11.5, color: C.mutedSoft, lineHeight: 1.4, marginBottom: 14 }}>Không chọn nhân vật nào — ảnh cảnh sẽ chỉ có bối cảnh, không có nhân vật cố định.</div>}
            </>
          );
        })()}

        <div style={cfgLabel}>CTA cuối video</div>
        <div style={{ marginBottom: ctaMismatch ? 6 : 18 }}>
          <Dropdown value={script.cta_id || ctas[0]?.id || ""} onChange={(cid) => patch({ cta_id: cid })} options={ctas.map((c) => ({ id: c.id, label: c.label || "CTA" }))} />
        </div>
        {ctaMismatch && <div style={warn}><Icon name="warn" size={13} stroke={C.accentAmber} sw={2} />CTA đang là {LANG_LABEL[detectLang(ctaText)]}, khác ngôn ngữ video ({langLabel}).</div>}

        <div style={cfgLabel}>Giọng đọc</div>
        <Dropdown
          value={script.voice || voices[0]?.id || "Vietnamese_Serene_Man"}
          onChange={(v) => patch({ voice: v })}
          options={voices.map((v) => ({ id: v.id, label: v.label, left: <span style={langTag}>{(v.lang || "").toUpperCase() || "•"}</span> }))}
          renderValue={(o) => (<><span style={langTag}>{(curVoice?.lang || "").toUpperCase() || "•"}</span><span style={ellip}>{o?.label ?? curVoice?.label}</span></>)}
        />
        {voiceMismatch && <div style={warn}><Icon name="warn" size={13} stroke={C.accentAmber} sw={2} />Giọng đọc là {LANG_LABEL[curVoice!.lang!] || curVoice!.lang}, khác ngôn ngữ video ({langLabel}).</div>}
      </div>
    </div>
  );
}

const linkBtn: React.CSSProperties = { background: "transparent", border: "none", color: C.primary, fontSize: 12, fontWeight: 500, cursor: "pointer", padding: 0 };
const ellip: React.CSSProperties = { flex: 1, minWidth: 0, textAlign: "left", fontSize: 14, fontWeight: 500, color: C.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" };
const warn: React.CSSProperties = { display: "flex", alignItems: "flex-start", gap: 6, fontSize: 11.5, color: C.accentAmber, lineHeight: 1.4, marginBottom: 14 };
const langTag: React.CSSProperties = { flex: "none", fontFamily: FONT.mono, fontSize: 10, color: C.mutedSoft, border: `1px solid ${C.hairline}`, borderRadius: 4, padding: "1px 5px" };
