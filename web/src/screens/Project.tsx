import React, { useEffect, useState, useCallback } from "react";
import { C, FONT } from "../theme/tokens";
import { useStore } from "../store";
import * as api from "../api";
import { Icon } from "../components/Icon";
import { Spinner } from "../components/ui";
import { codeFor } from "../lib/format";
import { StepScript } from "./project/StepScript";
import { StepTimeline } from "./project/StepTimeline";
import { StepPreview } from "./project/StepPreview";

const STEPS = [
  { vi: "Kịch bản", en: "Script" },
  { vi: "Timeline", en: "Lời thoại & ảnh" },
  { vi: "Xem trước", en: "Preview & xuất" },
];

export type GenState = { active: boolean; stage: string; pct: number };

export function Project() {
  const store = useStore();
  const id = store.activeTab;
  const [script, setScript] = useState<api.Script | null>(null);
  const [step, setStep] = useState(0);
  const [gen, setGen] = useState<GenState>({ active: false, stage: "", pct: 0 });
  const [titles, setTitles] = useState<Record<string, string>>({});

  const reload = useCallback(async () => {
    if (!id) return;
    const s = await api.getScript(id);
    setScript(s);
    setTitles((t) => ({ ...t, [id]: s.title }));
  }, [id]);

  useEffect(() => { setScript(null); setStep(0); reload(); }, [id, reload]);

  const hasVoice = !!(script?.captions && script.captions.length > 0);

  if (!id) return null;

  const goStep = (i: number) => {
    if (i > 0 && !hasVoice) return; // locked until voiced
    setStep(i);
  };

  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", minHeight: 0, position: "relative" }}>
      {gen.active && <GeneratingOverlay gen={gen} />}

      {/* Tab strip */}
      <div style={{ flex: "none", display: "flex", alignItems: "center", gap: 4, padding: "6px 12px", background: C.surfaceSoft, borderBottom: `1px solid ${C.hairline}`, overflowX: "auto" }}>
        <button onClick={() => store.go("manager")} title="Tất cả dự án" style={sqBtn}>
          <Icon name="grid" size={16} />
        </button>
        {store.tabs.map((t) => {
          const active = t.id === id;
          return (
            <div key={t.id} onClick={() => store.setActiveTab(t.id)} style={{ display: "flex", alignItems: "center", gap: 7, height: 32, padding: "0 8px 0 11px", borderRadius: 8, cursor: "pointer", background: active ? C.canvas : "transparent", border: `1px solid ${active ? C.hairline : "transparent"}` }}>
              <span style={{ width: 7, height: 7, borderRadius: 9999, background: active ? C.primary : C.mutedSoft }} />
              <span style={{ maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 13, fontWeight: 500, color: C.ink }}>{titles[t.id] || "Dự án"}</span>
              <span style={{ fontFamily: FONT.mono, fontSize: 9.5, color: C.mutedSoft }}>{codeFor(t.id)}</span>
              <span onClick={(e) => { e.stopPropagation(); store.closeTab(t.id); }} title="Đóng" style={{ flex: "none", width: 18, height: 18, borderRadius: 5, display: "inline-flex", alignItems: "center", justifyContent: "center", color: C.mutedSoft }}>
                <Icon name="x" size={12} sw={2.2} />
              </span>
            </div>
          );
        })}
      </div>

      {/* Step rail */}
      <div style={{ flex: "none", display: "flex", alignItems: "center", padding: "11px 44px", borderBottom: `1px solid ${C.hairline}` }}>
        {STEPS.map((st, i) => {
          const state = i < step ? "done" : i === step ? "active" : "todo";
          const locked = i > 0 && !hasVoice;
          return (
            <React.Fragment key={i}>
              <div onClick={() => goStep(i)} style={{ display: "flex", alignItems: "center", gap: 10, cursor: locked ? "default" : "pointer", opacity: locked ? 0.55 : 1 }}>
                <span style={{ width: 26, height: 26, borderRadius: 9999, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12.5, fontWeight: 600, fontFamily: FONT.mono, background: state === "active" ? C.primary : "transparent", color: state === "active" ? "#fff" : state === "done" ? C.success : C.muted, border: state === "todo" ? `1px solid ${C.hairline}` : state === "done" ? `1px solid ${C.success}` : "none" }}>
                  {locked ? <Icon name="lock" size={13} sw={2} /> : state === "done" ? <Icon name="check" size={13} sw={2.4} /> : i + 1}
                </span>
                <span style={{ display: "flex", flexDirection: "column", lineHeight: 1.2 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 500, color: state === "active" ? C.ink : C.body }}>{st.vi}</span>
                  <span style={{ fontSize: 11, color: C.mutedSoft }}>{st.en}</span>
                </span>
              </div>
              {i < STEPS.length - 1 && <div style={{ flex: 1, height: 1, background: C.hairline, margin: "0 16px", maxWidth: 90 }} />}
            </React.Fragment>
          );
        })}
        <span style={{ flex: 1 }} />
        <span style={{ fontFamily: FONT.mono, fontSize: 11, color: C.mutedSoft }}>ID {codeFor(id)}</span>
      </div>

      {/* Step body */}
      <div style={{ flex: 1, overflow: "auto", padding: "16px 44px" }} data-scroll>
        {!script ? (
          <div style={{ display: "flex", justifyContent: "center", padding: 60 }}><Spinner size={26} color={C.primary} track={C.creamStrong} /></div>
        ) : step === 0 ? (
          <StepScript script={script} setScript={setScript} reload={reload} setStep={setStep} setGen={setGen} openSettings={store.openSettings} />
        ) : step === 1 ? (
          <StepTimeline script={script} reload={reload} setStep={setStep} />
        ) : (
          <StepPreview script={script} reload={reload} setStep={setStep} />
        )}
      </div>
    </div>
  );
}

const sqBtn: React.CSSProperties = { flex: "none", width: 32, height: 32, borderRadius: 8, border: `1px solid ${C.hairline}`, background: C.canvas, color: C.body, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0 };

function GeneratingOverlay({ gen }: { gen: GenState }) {
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 30, background: C.canvas, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 22, padding: 40, textAlign: "center", animation: "wzfade .2s ease" }}>
      <Spinner size={52} color={C.primary} track={C.creamStrong} />
      <div>
        <div style={{ fontFamily: FONT.display, fontWeight: 500, fontSize: 28, letterSpacing: "-.3px", color: C.ink }}>Đang tạo video…</div>
        <div style={{ fontSize: 14, color: C.muted, marginTop: 6, animation: "wzpulse 1.3s ease infinite" }}>{gen.stage}</div>
      </div>
      <div style={{ width: 300, maxWidth: "70%", height: 8, background: C.creamStrong, borderRadius: 9999, overflow: "hidden" }}>
        <div style={{ width: `${gen.pct}%`, height: "100%", background: C.primary, borderRadius: 9999, transition: "width .4s ease" }} />
      </div>
    </div>
  );
}
