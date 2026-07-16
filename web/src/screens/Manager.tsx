import React, { useEffect, useState } from "react";
import { C, FONT, hueBg } from "../theme/tokens";
import { useStore } from "../store";
import * as api from "../api";
import { Button, Display, Overline, Spinner } from "../components/ui";
import { Icon } from "../components/Icon";
import { codeFor, hueOf, statusOf, formatBadge } from "../lib/format";
import { loadPrefs, aspectForFormat } from "../lib/prefs";

const STATUS_META = {
  rendered: { label: "Đã xuất", color: C.success },
  voiced: { label: "Đã tạo giọng", color: C.accentTeal },
  draft: { label: "Bản nháp", color: C.accentAmber },
} as const;

export function Manager() {
  const store = useStore();
  const [projects, setProjects] = useState<api.ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [menu, setMenu] = useState<string | null>(null);
  // Multi-select for bulk delete.
  const [sel, setSel] = useState<Set<string>>(new Set());

  const load = () => {
    setLoading(true);
    api.listProjects().then((p) => setProjects(p.sort((a, b) => b.mtime - a.mtime))).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const newProject = async () => {
    const p = loadPrefs();
    const aspect = aspectForFormat(p.format);
    const s = await api.createScript({ title: "Video mới", template: "stickman", mode: "ad", aspect, voice: p.voice, cta_id: p.cta_id });
    // Áp cấu hình lần gần nhất (style/nền tảng/định dạng) cho dự án mới.
    const cfg: Partial<api.Script> = { aspect, format: p.format || "short", platform: p.platform || "tiktok", lang: p.lang || "vi" };
    if (p.style_id) cfg.style_id = p.style_id;
    // Kế thừa các toggle hiển thị video từ lần chỉnh gần nhất.
    if (typeof p.kickers_on === "boolean") cfg.kickers_on = p.kickers_on;
    if (typeof p.keywords_on === "boolean") cfg.keywords_on = p.keywords_on;
    if (typeof p.burn_captions === "boolean") cfg.burn_captions = p.burn_captions;
    if (typeof p.image_fx === "boolean") cfg.image_fx = p.image_fx;
    await api.updateScript(s.id, cfg);
    store.openProject(s.id);
  };
  const duplicate = async (id: string) => { setMenu(null); await api.duplicateScript(id); load(); };
  const del = async (id: string) => { setMenu(null); await api.deleteScript(id); load(); };

  const toggleSel = (id: string) =>
    setSel((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  const delSelected = async () => {
    if (!sel.size || !confirm(`Xoá ${sel.size} dự án đã chọn? Không thể hoàn tác.`)) return;
    await Promise.all([...sel].map((id) => api.deleteScript(id)));
    setSel(new Set());
    load();
  };

  return (
    <div style={{ flex: 1, overflow: "auto", padding: "0 44px 32px" }} onClick={() => menu && setMenu(null)}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 20, flexWrap: "wrap", position: "sticky", top: 0, zIndex: 6, background: C.canvas, padding: "26px 0 16px" }}>
        <div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginBottom: 2 }}>
            <Overline>Xưởng phim</Overline>
            <Display size={34} style={{ letterSpacing: "-.8px", whiteSpace: "nowrap" }}>Dự án video</Display>
          </div>
          <p style={{ fontSize: 15, color: C.muted, margin: 0 }}>Mỗi video có ID riêng · trộn lẫn dọc &amp; ngang · style &amp; CTA riêng.</p>
        </div>
        <div style={{ display: "flex", gap: 9, flexWrap: "wrap" }}>
          {sel.size > 0 ? (
            <>
              <span style={{ alignSelf: "center", fontSize: 13.5, fontWeight: 500, color: C.body, marginRight: 4 }}>Đã chọn {sel.size} dự án</span>
              <Button onClick={() => setSel(new Set())}>Bỏ chọn</Button>
              <Button icon={<Icon name="trash" size={15} sw={1.9} />} onClick={delSelected} style={{ border: "1px solid rgba(198,69,69,.4)", color: C.error, background: "transparent" }}>
                Xoá {sel.size} dự án
              </Button>
            </>
          ) : (
            <>
              <Button icon={<Icon name="chart" size={16} />} onClick={() => store.go("insights")}>Hiệu quả</Button>
              <Button icon={<Icon name="sun" size={16} />} onClick={() => store.go("auto")}>Tự động</Button>
              <Button icon={<Icon name="palette" size={16} />} onClick={() => store.go("styles")}>Style</Button>
              <Button icon={<Icon name="send" size={16} />} onClick={() => store.go("cta")}>CTA</Button>
              <Button variant="primary" icon={<Icon name="plus" size={17} sw={2} />} onClick={newProject}>Dự án mới</Button>
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: 60 }}><Spinner size={26} color={C.primary} track={C.creamStrong} /></div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(320px,1fr))", gap: 13, alignItems: "start" }}>
          {projects.map((p) => {
            const st = STATUS_META[statusOf({ hasAudio: p.hasAudio, hasVideo: p.hasVideo, captions: Array(p.captionsCount) })];
            const hue = hueOf(p.id);
            const thumb = p.hasVideo ? undefined : undefined; // real thumb via /api/scripts/:id/thumbnail
            const selected = sel.has(p.id);
            return (
              <div key={p.id} style={{ position: "relative", display: "flex", gap: 12, alignItems: "center", background: C.surfaceCard, border: `1px solid ${selected ? C.primary : C.hairline}`, borderRadius: 12, padding: "10px 11px", height: 88 }}>
                <div onClick={() => (sel.size ? toggleSel(p.id) : store.openProject(p.id))} style={{ position: "relative", flex: "none", width: 66, height: 66, borderRadius: 9, overflow: "hidden", cursor: "pointer", background: hueBg(hue) }}>
                  <img src={api.thumbnailUrl(p.id)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} onError={(e) => ((e.currentTarget.style.display = "none"))} />
                  <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg,rgba(20,18,16,.05),rgba(20,18,16,.4))" }} />
                </div>
                <button
                  onClick={(e) => { e.stopPropagation(); toggleSel(p.id); }}
                  title={selected ? "Bỏ chọn" : "Chọn dự án"}
                  style={{ position: "absolute", top: 8, left: 8, width: 20, height: 20, borderRadius: 6, border: `1px solid ${selected ? C.primary : C.hairline}`, background: selected ? C.primary : "rgba(0,0,0,.45)", color: "#fff", cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0 }}
                >
                  {selected && <Icon name="check" size={12} sw={2.4} />}
                </button>
                <div onClick={() => (sel.size ? toggleSel(p.id) : store.openProject(p.id))} style={{ flex: 1, minWidth: 0, cursor: "pointer" }}>
                  <div style={{ fontWeight: 500, fontSize: 14, color: C.ink, lineHeight: 1.3, marginBottom: 7, paddingRight: 44, display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{p.title}</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 500, color: st.color, background: C.canvas, border: `1px solid ${C.hairline}`, borderRadius: 9999, padding: "3px 9px" }}>
                      <span style={{ width: 7, height: 7, borderRadius: 9999, background: st.color }} />{st.label}
                    </span>
                    <span style={{ fontFamily: FONT.mono, fontSize: 10, color: C.muted, background: C.canvas, border: `1px solid ${C.hairline}`, padding: "2px 6px", borderRadius: 5 }}>{formatBadge(p.aspect)}</span>
                    <span style={{ fontFamily: FONT.mono, fontSize: 10.5, color: C.mutedSoft }}>{codeFor(p.id)}</span>
                  </div>
                </div>
                <div style={{ position: "absolute", top: 8, right: 8 }}>
                  <button onClick={(e) => { e.stopPropagation(); setMenu(menu === p.id ? null : p.id); }} title="Tùy chọn" style={{ width: 26, height: 26, borderRadius: 7, border: `1px solid ${C.hairline}`, background: C.canvas, color: C.muted, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0 }}>
                    <Icon name="kebab" size={15} />
                  </button>
                  {menu === p.id && (
                    <div onClick={(e) => e.stopPropagation()} style={{ position: "absolute", right: 0, top: 32, zIndex: 20, background: C.darkElevated, border: `1px solid ${C.hairline}`, borderRadius: 10, boxShadow: "0 10px 30px rgba(0,0,0,.5)", padding: 5, minWidth: 150 }}>
                      <button onClick={() => duplicate(p.id)} style={menuItem(C.ink)}><Icon name="duplicate" size={14} sw={1.8} />Nhân bản</button>
                      <button onClick={() => del(p.id)} style={menuItem(C.error)}><Icon name="trash" size={14} sw={1.8} />Xoá dự án</button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

const menuItem = (color: string): React.CSSProperties => ({ width: "100%", height: 34, padding: "0 11px", background: "transparent", border: "none", borderRadius: 7, color, fontFamily: FONT.body, fontWeight: 500, fontSize: 13, cursor: "pointer", display: "flex", alignItems: "center", gap: 9 });
