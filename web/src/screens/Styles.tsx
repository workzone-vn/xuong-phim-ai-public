import React, { useEffect, useRef, useState } from "react";
import { C, FONT, hueBg } from "../theme/tokens";
import { useStore } from "../store";
import * as api from "../api";
import { Button, IconButton, Spinner, ScreenHeader, scrollArea } from "../components/ui";
import { Icon } from "../components/Icon";
import { hueOf } from "../lib/format";

const labelStyle: React.CSSProperties = {
  display: "block", fontSize: 11, fontWeight: 500, letterSpacing: ".4px",
  textTransform: "uppercase", color: C.mutedSoft, margin: "0 0 6px",
};

const areaBase: React.CSSProperties = {
  width: "100%", boxSizing: "border-box", border: `1px solid ${C.hairline}`,
  borderRadius: 9, color: C.body, fontFamily: FONT.body, fontSize: 12.5,
  lineHeight: 1.45, padding: "9px 11px", outline: "none", resize: "none",
};

// A rounded swatch: shows the generated image, else a hue gradient with an initial.
// When the image exists, clicking opens it in a fullscreen viewer (onView).
function Swatch({ img, seed, initial, size, gen, onView }: { img?: string | null; seed: string; initial: string; size: number; gen: boolean; onView?: () => void }) {
  const viewable = !!img && !!onView && !gen;
  return (
    <div
      onClick={viewable ? onView : undefined}
      title={viewable ? "Xem ảnh lớn" : undefined}
      style={{ position: "relative", flex: "none", width: size, height: size, borderRadius: 10, overflow: "hidden", border: `1px solid ${C.hairline}`, background: hueBg(hueOf(seed)), display: "flex", alignItems: "center", justifyContent: "center", cursor: viewable ? "zoom-in" : undefined }}
    >
      {img ? (
        <img src={"/public/" + img} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={(e) => (e.currentTarget.style.display = "none")} />
      ) : (
        <span style={{ fontFamily: FONT.display, fontWeight: 500, fontSize: size < 45 ? 18 : 24, color: "#fff" }}>{initial}</span>
      )}
      {gen && (
        <div style={{ position: "absolute", inset: 0, background: "rgba(0,0,0,.42)", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Spinner size={Math.round(size / 2.8)} color="#fff" track="rgba(255,255,255,.3)" />
        </div>
      )}
    </div>
  );
}

export function Styles() {
  const store = useStore();
  const [styles, setStyles] = useState<api.Style[]>([]);
  const [loading, setLoading] = useState(true);
  // Track in-flight preview-image generations. Styles by id, chars by `${id}:${cid}`.
  const [gen, setGen] = useState<Set<string>>(new Set());
  // Fullscreen image viewer: set when a swatch with an image is clicked.
  const [view, setView] = useState<{ img: string; title: string } | null>(null);
  // Debounce timers keyed by an edit target (e.g. `${id}` or `${id}:${cid}:name`).
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const load = () => {
    setLoading(true);
    api.listStyles().then(setStyles).finally(() => setLoading(false));
  };
  useEffect(load, []);
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

  const markGen = (key: string, on: boolean) =>
    setGen((prev) => {
      const next = new Set(prev);
      if (on) next.add(key); else next.delete(key);
      return next;
    });

  // Optimistic local update + debounced PUT.
  const debouncePut = (key: string, ms: number, run: () => Promise<unknown>) => {
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(() => { run().catch((e) => console.warn("save failed", e)); }, ms);
  };

  const editStyle = (id: string, patch: Partial<api.Style>, field: string) => {
    setStyles((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    debouncePut(`${id}:${field}`, 500, () => api.updateStyle(id, patch));
  };

  const editChar = (id: string, cid: string, patch: Partial<api.Char>, field: string) => {
    setStyles((prev) => prev.map((s) => (s.id === id ? { ...s, chars: (s.chars || []).map((c) => (c.id === cid ? { ...c, ...patch } : c)) } : s)));
    debouncePut(`${id}:${cid}:${field}`, 500, () => api.updateChar(id, cid, patch));
  };

  const refreshStyle = async (id: string) => {
    try {
      const list = await api.listStyles();
      setStyles(list);
    } catch (e) { console.warn("reload failed", e); }
  };

  const newStyle = async () => {
    await api.createStyle();
    load();
  };

  const removeStyle = async (id: string) => {
    setStyles((prev) => prev.filter((s) => s.id !== id));
    try { await api.deleteStyle(id); } catch (e) { console.warn(e); load(); }
  };

  const addCharacter = async (id: string) => {
    await api.addChar(id);
    load();
  };

  const removeChar = async (id: string, cid: string) => {
    setStyles((prev) => prev.map((s) => (s.id === id ? { ...s, chars: (s.chars || []).filter((c) => c.id !== cid) } : s)));
    try { await api.deleteChar(id, cid); } catch (e) { console.warn(e); load(); }
  };

  const genStylePreview = async (id: string) => {
    markGen(id, true);
    try {
      const r = await api.stylePreviewImage(id);
      if (!r.ok) console.warn("style preview failed:", r.error);
      await refreshStyle(id);
    } catch (e) { console.warn(e); }
    finally { markGen(id, false); }
  };

  const genCharPreview = async (id: string, cid: string) => {
    const key = `${id}:${cid}`;
    markGen(key, true);
    try {
      const r = await api.charPreviewImage(id, cid);
      if (!r.ok) console.warn("char preview failed:", r.error);
      await refreshStyle(id);
    } catch (e) { console.warn(e); }
    finally { markGen(key, false); }
  };

  // Upload ảnh mẫu → Vision tự sinh prompt mô tả nhân vật.
  const charFromImage = async (id: string, cid: string, file: File) => {
    const key = `${id}:${cid}`;
    markGen(key, true);
    try {
      const r = await api.charFromImage(id, cid, file);
      if (r.ok) await refreshStyle(id);
      else alert("Không tạo được prompt từ ảnh: " + r.error);
    } catch (e: any) { alert("Không tạo được prompt từ ảnh: " + e.message); }
    finally { markGen(key, false); }
  };

  return (
    <div style={scrollArea} data-scroll>
      <ScreenHeader
        onBack={() => store.go("manager")}
        title="Style ảnh"
        subtitle="Bộ prompt tạo nhân vật theo branding kênh. Đồ hoạ CTA cũng theo style này."
        action={<Button variant="primary" icon={<Icon name="plus" size={17} sw={2} />} onClick={newStyle}>Style mới</Button>}
      />

      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: 60 }}>
          <Spinner size={26} color={C.primary} track={C.creamStrong} />
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 13, marginTop: 16 }}>
          {styles.map((s) => {
            const chars = s.chars || [];
            return (
              <div key={s.id} style={{ background: C.surfaceCard, border: `1px solid ${C.hairline}`, borderRadius: 13, padding: "15px 17px" }}>
                {/* Header row */}
                <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 12 }}>
                  <Swatch img={s.img} seed={s.id} initial={(s.name || "?").trim().charAt(0).toUpperCase() || "?"} size={40} gen={gen.has(s.id)} onView={() => s.img && setView({ img: s.img, title: s.name || "Style" })} />
                  <input
                    className="wz-inline-input"
                    value={s.name || ""}
                    onChange={(e) => editStyle(s.id, { name: e.target.value }, "name")}
                    style={{ flex: 1, minWidth: 0, fontFamily: FONT.body, fontWeight: 500, fontSize: 17, color: C.ink, padding: "2px 0" }}
                  />
                  <span style={{ fontSize: 13, color: C.muted, whiteSpace: "nowrap" }}>{chars.length} nhân vật</span>
                  <Button variant="ghost" height={28} icon={<Icon name="sparkle" size={14} />} onClick={() => genStylePreview(s.id)} disabled={gen.has(s.id)} style={{ color: C.primary, padding: "0 11px", fontSize: 12.5 }}>Tạo ảnh</Button>
                  {!s.builtin && <IconButton name="trash" size={28} iconSize={14} onClick={() => removeStyle(s.id)} title="Xoá style" color={C.muted} />}
                </div>

                {/* Context */}
                <label style={labelStyle}>Bối cảnh chung · không gian, màu sắc, ánh sáng, phong cách</label>
                <textarea
                  value={s.context || ""}
                  placeholder="Mô tả bối cảnh chung áp dụng cho mọi cảnh…"
                  onChange={(e) => editStyle(s.id, { context: e.target.value }, "context")}
                  style={{ ...areaBase, height: 96, background: C.canvas, marginBottom: 14 }}
                />

                {/* Characters */}
                <label style={labelStyle}>Nhân vật</label>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {chars.map((c) => {
                    const key = `${s.id}:${c.id}`;
                    return (
                      <div key={c.id} style={{ display: "flex", gap: 12, background: C.canvas, border: `1px solid ${C.hairline}`, borderRadius: 10, padding: "11px 12px" }}>
                        <Swatch img={c.img} seed={c.id} initial={(c.name || "?").trim().charAt(0).toUpperCase() || "?"} size={56} gen={gen.has(key)} onView={() => c.img && setView({ img: c.img, title: c.name || "Nhân vật" })} />
                        <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
                          <input
                            className="wz-inline-input"
                            value={c.name || ""}
                            onChange={(e) => editChar(s.id, c.id, { name: e.target.value }, "name")}
                            style={{ fontFamily: FONT.body, fontWeight: 500, fontSize: 14, color: C.ink, padding: "2px 0" }}
                          />
                          <textarea
                            value={c.prompt || ""}
                            placeholder="Prompt tạo nhân vật này…"
                            onChange={(e) => editChar(s.id, c.id, { prompt: e.target.value }, "prompt")}
                            style={{ ...areaBase, height: 96, background: C.surfaceCard }}
                          />
                        </div>
                        <div style={{ flex: "none", display: "flex", flexDirection: "column", gap: 6 }}>
                          <label title="Upload ảnh mẫu → AI tự tạo prompt mô tả nhân vật" style={{ height: 28, padding: "0 10px", display: "inline-flex", alignItems: "center", gap: 5, background: C.canvas, border: `1px solid ${C.hairline}`, borderRadius: 7, color: C.primary, fontSize: 12, fontWeight: 500, cursor: gen.has(key) ? "default" : "pointer", opacity: gen.has(key) ? 0.55 : 1, whiteSpace: "nowrap" }}>
                            <Icon name="upload" size={13} sw={2} />Ảnh mẫu
                            <input type="file" accept="image/png,image/jpeg,image/webp" disabled={gen.has(key)} style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; if (f) charFromImage(s.id, c.id, f); e.currentTarget.value = ""; }} />
                          </label>
                          <Button variant="ghost" height={28} icon={<Icon name="sparkle" size={13} />} onClick={() => genCharPreview(s.id, c.id)} disabled={gen.has(key)} style={{ color: C.primary, padding: "0 10px", fontSize: 12 }}>Tạo ảnh</Button>
                          <IconButton name="trash" size={28} iconSize={14} onClick={() => removeChar(s.id, c.id)} title="Xoá nhân vật" color={C.muted} style={{ alignSelf: "flex-end" }} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <Button variant="dashed" icon={<Icon name="plus" size={15} sw={2} />} onClick={() => addCharacter(s.id)} height={34} style={{ marginTop: 10 }}>Thêm nhân vật</Button>
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen image viewer — click anywhere to close */}
      {view && (
        <div onClick={() => setView(null)} style={{ position: "fixed", inset: 0, zIndex: 60, background: "rgba(0,0,0,.78)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 14, padding: 40, cursor: "zoom-out", animation: "wzfade .15s ease" }}>
          <img src={"/public/" + view.img} alt={view.title} style={{ maxWidth: "88%", maxHeight: "82%", borderRadius: 14, border: `1px solid ${C.hairline}`, boxShadow: "0 30px 90px rgba(0,0,0,.6)", objectFit: "contain" }} />
          <span style={{ fontFamily: FONT.body, fontSize: 13, color: "#fff", background: "rgba(0,0,0,.5)", borderRadius: 7, padding: "4px 12px" }}>{view.title}</span>
        </div>
      )}
    </div>
  );
}
