import React, { useEffect, useRef, useState } from "react";
import { C, FONT } from "../theme/tokens";
import { useStore } from "../store";
import * as api from "../api";
import { Button, Card, Spinner, ScreenHeader, scrollArea } from "../components/ui";
import { Icon } from "../components/Icon";
import { Dropdown } from "../components/Dropdown";

type State = { ctas: api.Cta[]; defaultId: string | null };

const fieldLabel: React.CSSProperties = {
  display: "block",
  fontSize: 11,
  fontWeight: 500,
  letterSpacing: ".6px",
  textTransform: "uppercase",
  color: C.mutedSoft,
  margin: "12px 0 5px",
};

const input: React.CSSProperties = {
  width: "100%",
  height: 38,
  boxSizing: "border-box",
  padding: "0 11px",
  background: C.canvas,
  border: `1px solid ${C.hairline}`,
  borderRadius: 8,
  color: C.ink,
  fontFamily: FONT.body,
  fontSize: 14,
  outline: "none",
};

export function Cta() {
  const store = useStore();
  const [state, setState] = useState<State>({ ctas: [], defaultId: null });
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState<Set<string>>(new Set());
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [voices, setVoices] = useState<api.Voice[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => { api.getOptions().then((o) => setVoices((o.voices || []).filter((v) => v.provider === "minimax"))).catch(() => {}); }, []);

  // Đổi giọng CTA → cập nhật + xoá audio cũ (server tự vô hiệu khi đổi voice).
  const setVoice = async (id: string, v: string) => {
    setState((p) => ({ ...p, ctas: p.ctas.map((c) => (c.id === id ? { ...c, voice: v, audio: null } : c)) }));
    await api.updateCta(id, { voice: v });
    load();
  };

  const preview = (cta: api.Cta) => {
    if (!cta.audio) return;
    if (playingId === cta.id) { audioRef.current?.pause(); setPlayingId(null); return; }
    audioRef.current?.pause();
    const a = new Audio(`/public/${cta.audio.path}`);
    audioRef.current = a;
    a.onended = () => setPlayingId(null);
    a.play().then(() => setPlayingId(cta.id)).catch(() => setPlayingId(null));
  };
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const load = () => {
    setLoading(true);
    api.getSettings()
      .then((s) => setState({ ctas: s.ctas, defaultId: s.default_cta_id }))
      .finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
    return () => { Object.values(timers.current).forEach(clearTimeout); };
  }, []);

  const create = async () => {
    await api.createCta({ label: "CTA mới" });
    load();
  };

  const setDefault = async (id: string) => {
    setState((p) => ({ ...p, defaultId: id })); // optimistic
    await api.saveSettings({ default_cta_id: id });
    load();
  };

  const logoInputs = useRef<Record<string, HTMLInputElement | null>>({});
  const uploadLogo = async (id: string, file: File | undefined) => {
    if (!file) return;
    try { await api.ctaLogo(id, file); } catch (e) { console.warn(e); }
    load();
  };
  const clearLogo = async (id: string) => { await api.updateCta(id, { brand_logo: null }); load(); };

  // Optimistic local edit + debounced PUT (per cta+field).
  const edit = (id: string, field: "label" | "cta_text" | "cta_subtext" | "brand_text", value: string) => {
    setState((p) => ({ ...p, ctas: p.ctas.map((c) => (c.id === id ? { ...c, [field]: value } : c)) }));
    const key = `${id}:${field}`;
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(() => { api.updateCta(id, { [field]: value }); }, 500);
  };

  const genVoice = async (id: string) => {
    setGenerating((p) => new Set(p).add(id));
    try {
      await api.ctaVoice(id);
      load(); // re-fetch: server generates VO (and may clear/replace audio)
    } finally {
      setGenerating((p) => { const n = new Set(p); n.delete(id); return n; });
    }
  };

  const del = async (id: string) => {
    await api.deleteCta(id);
    load();
  };

  return (
    <div style={scrollArea}>
      <ScreenHeader
        onBack={() => store.go("manager")}
        title="Thư viện CTA"
        subtitle={'Đoạn kêu gọi ghép cuối video. CTA "Mặc định" dùng cho project tạo mới.'}
        action={<Button variant="primary" icon={<Icon name="plus" size={17} sw={2} />} onClick={create}>CTA mới</Button>}
      />

      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: 60 }}>
          <Spinner size={26} color={C.primary} track={C.creamStrong} />
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 15, marginTop: 16 }}>
          {state.ctas.map((cta) => {
            const isDefault = cta.id === state.defaultId;
            const hasVoice = !!cta.audio;
            const busy = generating.has(cta.id);
            return (
              <Card key={cta.id} style={{ padding: "15px 17px" }}>
                {/* Top row: default radio + voice tag */}
                <div style={{ display: "flex", alignItems: "center", gap: 9, marginBottom: 13 }}>
                  <button
                    onClick={() => setDefault(cta.id)}
                    aria-label="Đặt làm mặc định"
                    style={{
                      width: 18, height: 18, borderRadius: 9999, boxSizing: "border-box",
                      border: `2px solid ${isDefault ? C.primary : C.hairline}`,
                      background: "transparent", padding: 0, cursor: "pointer",
                      display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
                    }}
                  >
                    {isDefault && <span style={{ width: 9, height: 9, borderRadius: 9999, background: C.primary }} />}
                  </button>
                  <span
                    onClick={() => setDefault(cta.id)}
                    style={{ fontWeight: 500, fontSize: 13.5, color: C.body, cursor: "pointer" }}
                  >
                    Mặc định
                  </span>
                  <span style={{ flex: 1 }} />
                  {hasVoice ? (
                    <span style={{
                      fontSize: 11, fontWeight: 500, color: C.success,
                      background: "rgba(45,210,132,.12)", border: "1px solid rgba(45,210,132,.28)",
                      borderRadius: 9999, padding: "3px 9px",
                    }}>
                      có giọng · {Math.round(cta.audio!.duration)}s
                    </span>
                  ) : (
                    <span style={{ fontSize: 11, fontWeight: 500, color: C.muted }}>chưa có giọng</span>
                  )}
                </div>

                {/* Fields */}
                <label style={fieldLabel}>Tên CTA</label>
                <input style={input} value={cta.label ?? ""} onChange={(e) => edit(cta.id, "label", e.target.value)} />

                <label style={fieldLabel}>CTA chính</label>
                <input style={input} value={cta.cta_text ?? ""} onChange={(e) => edit(cta.id, "cta_text", e.target.value)} />

                <label style={fieldLabel}>CTA phụ</label>
                <input style={input} value={cta.cta_subtext ?? ""} onChange={(e) => edit(cta.id, "cta_subtext", e.target.value)} />

                <label style={fieldLabel}>Thương hiệu (watermark + endcard) — chữ HOẶC ảnh logo</label>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <input
                    ref={(el) => { logoInputs.current[cta.id] = el; }}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    style={{ display: "none" }}
                    onChange={(e) => { uploadLogo(cta.id, e.target.files?.[0]); e.target.value = ""; }}
                  />
                  {cta.brand_logo ? (
                    <>
                      <img src={`/public/${cta.brand_logo}`} alt="logo" title="Logo thương hiệu" style={{ height: 38, maxWidth: 120, objectFit: "contain", borderRadius: 8, border: `1px solid ${C.hairline}`, background: C.canvas, padding: 2, boxSizing: "border-box" }} />
                      <span style={{ flex: 1 }} />
                      <Button variant="ghost" height={38} icon={<Icon name="image" size={14} sw={1.9} />} onClick={() => logoInputs.current[cta.id]?.click()}>Đổi logo</Button>
                      <Button variant="ghost" height={38} onClick={() => clearLogo(cta.id)} title="Gỡ logo để dùng chữ">Gỡ</Button>
                    </>
                  ) : (
                    <>
                      <input
                        style={{ ...input, flex: 1, minWidth: 0 }}
                        placeholder="Chữ thương hiệu — trống = không watermark"
                        value={cta.brand_text ?? ""}
                        onChange={(e) => edit(cta.id, "brand_text", e.target.value)}
                      />
                      <Button variant="ghost" height={38} icon={<Icon name="image" size={14} sw={1.9} />} title="Dùng ảnh logo thay chữ" onClick={() => logoInputs.current[cta.id]?.click()}>Dùng ảnh</Button>
                    </>
                  )}
                </div>

                <label style={{ ...fieldLabel, marginTop: 11 }}>Giọng đọc</label>
                <Dropdown
                  value={cta.voice || voices[0]?.id || "Vietnamese_Serene_Man"}
                  onChange={(v) => setVoice(cta.id, v)}
                  options={voices.map((v) => ({ id: v.id, label: v.label, left: <span style={{ fontFamily: FONT.mono, fontSize: 10, color: C.mutedSoft, border: `1px solid ${C.hairline}`, borderRadius: 4, padding: "1px 5px" }}>{(v.lang || "").toUpperCase() || "•"}</span> }))}
                />

                {/* Footer */}
                <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 14 }}>
                  <Button
                    variant="ghost"
                    height={36}
                    disabled={busy}
                    icon={busy ? <Spinner size={14} color={C.body} /> : <Icon name="mic" size={15} />}
                    onClick={() => genVoice(cta.id)}
                  >
                    {hasVoice ? "Tạo lại giọng" : "Tạo giọng đọc"}
                  </Button>
                  {hasVoice && (
                    <Button variant="ghost" height={36} onClick={() => preview(cta)} icon={<Icon name={playingId === cta.id ? "pause" : "play"} size={14} />}>
                      {playingId === cta.id ? "Đang phát" : "Nghe thử"}
                    </Button>
                  )}
                  <span style={{ flex: 1 }} />
                  <Button
                    variant="ghost"
                    height={36}
                    onClick={() => del(cta.id)}
                    style={{ border: "1px solid rgba(198,69,69,.4)", color: C.error, background: "transparent" }}
                  >
                    Xoá
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
