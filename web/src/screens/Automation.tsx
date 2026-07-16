import React, { useEffect, useRef, useState } from "react";
import { C, FONT, hueBg } from "../theme/tokens";
import { useStore } from "../store";
import * as api from "../api";
import { Button, IconButton, Spinner, ScreenHeader, scrollArea } from "../components/ui";
import { Icon } from "../components/Icon";
import { hueOf, codeFor } from "../lib/format";

const labelStyle: React.CSSProperties = {
  display: "block", fontSize: 11, fontWeight: 500, letterSpacing: ".4px",
  textTransform: "uppercase", color: C.mutedSoft, margin: "0 0 6px",
};

const fieldBase: React.CSSProperties = {
  width: "100%", boxSizing: "border-box", background: C.canvas,
  border: `1px solid ${C.hairline}`, borderRadius: 8, color: C.body,
  fontFamily: FONT.body, fontSize: 12.5, lineHeight: 1.45,
  padding: "8px 10px", outline: "none",
};

// ISO → short local time like "14:30 4/7", or "—".
function fmtNextRun(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "numeric" });
}

// 40×23 pill toggle track with a 17px white knob.
function Toggle({ on, onClick }: { on: boolean; onClick: () => void }) {
  return (
    <div
      onClick={onClick}
      role="switch"
      aria-checked={on}
      style={{
        flex: "none", width: 40, height: 23, borderRadius: 9999, cursor: "pointer",
        background: on ? C.primary : C.creamStrong, position: "relative",
        transition: "background .18s ease",
      }}
    >
      <span style={{
        position: "absolute", top: 3, left: 3, width: 17, height: 17, borderRadius: 9999,
        background: "#fff", transform: on ? "translateX(17px)" : "translateX(0)",
        transition: "transform .18s ease", boxShadow: "0 1px 3px rgba(0,0,0,.4)",
      }} />
    </div>
  );
}

export function Automation() {
  const store = useStore();
  const [rules, setRules] = useState<api.Rule[]>([]);
  const [styles, setStyles] = useState<api.Style[]>([]);
  const [projects, setProjects] = useState<api.ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const loadRules = () => api.listRules().then(setRules).catch((e) => console.warn("rules load failed", e));
  const loadProjects = () => api.listProjects().then(setProjects).catch((e) => console.warn("projects load failed", e));

  const load = () => {
    setLoading(true);
    Promise.all([
      api.listRules().then(setRules),
      api.listStyles().then(setStyles),
      api.listProjects().then(setProjects),
    ]).catch((e) => console.warn("load failed", e)).finally(() => setLoading(false));
  };
  useEffect(load, []);
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

  const styleName = (id: string) => styles.find((s) => s.id === id)?.name || "Style mặc định";

  const markRunning = (id: string, on: boolean) =>
    setRunning((prev) => {
      const next = new Set(prev);
      if (on) next.add(id); else next.delete(id);
      return next;
    });

  const toggleExpanded = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });

  // Optimistic local update + debounced PUT.
  const editRule = (id: string, patch: Partial<api.Rule>, field: string, ms = 500) => {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    clearTimeout(timers.current[`${id}:${field}`]);
    timers.current[`${id}:${field}`] = setTimeout(() => {
      api.updateRule(id, patch).catch((e) => console.warn("save failed", e));
    }, ms);
  };

  const newRule = async () => {
    try {
      await api.createRule({ name: "Lịch mới", every_hours: 6 });
      loadRules();
    } catch (e) { console.warn(e); }
  };

  const removeRule = async (id: string) => {
    setRules((prev) => prev.filter((r) => r.id !== id));
    try { await api.deleteRule(id); } catch (e) { console.warn(e); loadRules(); }
  };

  const onToggle = async (id: string) => {
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));
    try { await api.toggleRule(id); } finally { loadRules(); }
  };

  const onRun = async (id: string) => {
    markRunning(id, true);
    try {
      const r = await api.runRule(id);
      if (!r.ok) console.warn("run failed:", r.error);
      await Promise.all([loadRules(), loadProjects()]);
    } catch (e) { console.warn(e); }
    finally { markRunning(id, false); }
  };

  const drafts = projects.filter((p) => p.hasAudio === false);

  return (
    <div style={scrollArea} data-scroll>
      <ScreenHeader
        onBack={() => store.go("manager")}
        title="Tự động hoá"
        subtitle="Định kỳ quét web → tạo kịch bản đã tối ưu ở trạng thái nháp. Bạn chỉ xem & tạo video."
        action={<Button variant="primary" icon={<Icon name="plus" size={17} sw={2} />} onClick={newRule}>Lịch mới</Button>}
      />

      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: 60 }}>
          <Spinner size={26} color={C.primary} track={C.creamStrong} />
        </div>
      ) : (
        <>
          <div style={{ display: "flex", flexDirection: "column", gap: 13, marginTop: 16 }}>
            {rules.map((r) => {
              const isRunning = running.has(r.id);
              const isOpen = expanded.has(r.id);
              return (
                <div key={r.id} style={{ background: C.surfaceCard, border: `1px solid ${C.hairline}`, borderRadius: 13, padding: "16px 18px" }}>
                  {/* Header row */}
                  <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 12 }}>
                    <div style={{
                      flex: "none", width: 36, height: 36, borderRadius: 10,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      background: r.enabled ? "rgba(45,210,132,.15)" : C.hairline,
                      color: r.enabled ? C.success : C.muted,
                    }}>
                      <Icon name="sun" size={18} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <input
                        className="wz-inline-input"
                        value={r.name || ""}
                        onChange={(e) => editRule(r.id, { name: e.target.value }, "name")}
                        style={{ display: "block", width: "100%", fontFamily: FONT.body, fontWeight: 500, fontSize: 16, color: C.ink, padding: "1px 0", border: "none", background: "transparent", outline: "none" }}
                      />
                      <div style={{ fontSize: 12.5, color: C.muted, marginTop: 2 }}>
                        {`Mỗi ${r.every_hours} giờ · ${r.platform} · ${styleName(r.style_id)} · ${r.sources.length} nguồn`}
                      </div>
                    </div>
                    <Toggle on={r.enabled} onClick={() => onToggle(r.id)} />
                  </div>

                  {/* Source chips */}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 13 }}>
                    {r.sources.length === 0 ? (
                      <span style={{ fontSize: 12.5, color: C.muted }}>Chưa có nguồn</span>
                    ) : (
                      r.sources.map((src, i) => (
                        <span key={i} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, color: C.body, background: C.canvas, border: `1px solid ${C.hairline}`, borderRadius: 9999, padding: "4px 10px", maxWidth: 320, overflow: "hidden" }}>
                          <Icon name="globe" size={12} style={{ color: C.muted, flex: "none" }} />
                          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{src}</span>
                        </span>
                      ))
                    )}
                  </div>

                  {/* Editable area (collapsible) */}
                  {isOpen && (
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12, marginBottom: 13 }}>
                      <div>
                        <label style={labelStyle}>Tần suất (giờ)</label>
                        <input
                          type="number"
                          min={1}
                          value={r.every_hours}
                          onChange={(e) => editRule(r.id, { every_hours: Math.max(1, Number(e.target.value) || 1) }, "every_hours")}
                          style={fieldBase}
                        />
                      </div>
                      <div>
                        <label style={labelStyle}>Nền tảng</label>
                        <select value={r.platform} onChange={(e) => editRule(r.id, { platform: e.target.value }, "platform", 0)} style={fieldBase}>
                          <option value="tiktok">tiktok</option>
                          <option value="youtube">youtube</option>
                        </select>
                      </div>
                      <div>
                        <label style={labelStyle}>Định dạng</label>
                        <select value={r.format} onChange={(e) => editRule(r.id, { format: e.target.value }, "format", 0)} style={fieldBase}>
                          <option value="short">short</option>
                          <option value="long">long</option>
                        </select>
                      </div>
                      <div>
                        <label style={labelStyle}>Style ảnh</label>
                        <select value={r.style_id} onChange={(e) => editRule(r.id, { style_id: e.target.value }, "style_id", 0)} style={fieldBase}>
                          <option value="">— Chọn style —</option>
                          {styles.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                      </div>
                      <div style={{ gridColumn: "1 / -1" }}>
                        <label style={labelStyle}>Nguồn (mỗi dòng 1 URL)</label>
                        <textarea
                          defaultValue={r.sources.join("\n")}
                          key={`src-${r.id}-${r.sources.length}`}
                          placeholder="https://…"
                          onBlur={(e) => {
                            const next = e.target.value.split("\n").map((x) => x.trim()).filter(Boolean);
                            editRule(r.id, { sources: next }, "sources", 0);
                          }}
                          style={{ ...fieldBase, height: 72, resize: "none" }}
                        />
                      </div>
                    </div>
                  )}

                  {/* Footer row */}
                  <div style={{ display: "flex", alignItems: "center", gap: 12, paddingTop: 12, borderTop: `1px solid ${C.hairline}` }}>
                    <span style={{
                      display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 500,
                      color: r.enabled ? C.success : C.muted, background: C.canvas,
                      border: `1px solid ${C.hairline}`, borderRadius: 9999, padding: "3px 10px",
                    }}>
                      <span style={{ width: 7, height: 7, borderRadius: 9999, background: r.enabled ? C.success : C.mutedSoft }} />
                      {r.enabled ? "Đang chạy" : "Tạm dừng"}
                    </span>
                    <div style={{ flex: 1 }} />
                    <span style={{ fontSize: 12, color: C.mutedSoft, whiteSpace: "nowrap" }}>{`Lần tới: ${fmtNextRun(r.next_run)}`}</span>
                    <button
                      onClick={() => toggleExpanded(r.id)}
                      style={{ background: "none", border: "none", color: C.muted, fontFamily: FONT.body, fontSize: 12.5, fontWeight: 500, cursor: "pointer", padding: "0 4px" }}
                    >
                      {isOpen ? "Xong" : "Sửa"}
                    </button>
                    <IconButton name="trash" size={30} iconSize={14} onClick={() => removeRule(r.id)} title="Xoá lịch" color={C.muted} />
                    <Button variant="ghost" height={34} icon={isRunning ? <Spinner size={14} color={C.ink} /> : <Icon name="play" size={13} />} onClick={() => onRun(r.id)} disabled={isRunning} style={{ padding: "0 12px", fontSize: 12.5 }}>Chạy ngay</Button>
                  </div>
                </div>
              );
            })}
            {rules.length === 0 && (
              <div style={{ textAlign: "center", color: C.muted, fontSize: 13.5, padding: "32px 0" }}>
                Chưa có lịch nào. Bấm "Lịch mới" để bắt đầu.
              </div>
            )}
          </div>

          {/* Auto drafts */}
          <div style={{ fontSize: 11.5, fontWeight: 500, letterSpacing: "1.5px", textTransform: "uppercase", color: C.muted, marginTop: 22 }}>
            {`Nháp tạo tự động (${drafts.length})`}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
            {drafts.map((p) => (
              <div
                key={p.id}
                onClick={() => store.openProject(p.id)}
                style={{ display: "flex", alignItems: "center", gap: 12, background: C.surfaceCard, border: `1px solid ${C.hairline}`, borderRadius: 11, padding: "9px 12px", cursor: "pointer" }}
              >
                <div style={{ flex: "none", width: 34, height: 34, borderRadius: 8, background: hueBg(hueOf(p.id)) }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 500, color: C.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.title || "Chưa đặt tên"}</div>
                  <div style={{ fontFamily: FONT.mono, fontSize: 11, color: C.mutedSoft, marginTop: 1 }}>
                    {`${codeFor(p.id)} · ${new Date(p.mtime).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "numeric" })}`}
                  </div>
                </div>
                <span style={{ fontSize: 11, fontWeight: 500, color: C.accentAmber, background: "rgba(255,179,50,.14)", border: `1px solid rgba(255,179,50,.3)`, borderRadius: 9999, padding: "3px 9px", whiteSpace: "nowrap" }}>Nháp</span>
                <Icon name="chevronR" size={16} style={{ color: C.mutedSoft, flex: "none" }} />
              </div>
            ))}
            {drafts.length === 0 && (
              <div style={{ fontSize: 13, color: C.mutedSoft, padding: "6px 2px" }}>Chưa có bản nháp tự động nào.</div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
