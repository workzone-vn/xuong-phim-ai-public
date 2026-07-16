import React from "react";
import { C, FONT } from "../theme/tokens";
import { Icon } from "./Icon";

export function Window({ onSettings, onHome, children }: { onSettings: () => void; onHome: () => void; children: React.ReactNode }) {
  return (
    // App fills the whole browser viewport.
    <div data-theme="dark" style={{ width: "100vw", height: "100vh", background: C.canvas, display: "flex", flexDirection: "column", overflow: "hidden" }}>
      {/* Title bar */}
      <div style={{ height: 44, flex: "none", display: "flex", alignItems: "center", padding: "0 16px", background: C.surfaceSoft, borderBottom: `1px solid ${C.hairline}` }}>
        <span style={{ width: 30 }} />
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <button onClick={onHome} title="Về trang dự án" style={{ display: "inline-flex", alignItems: "center", gap: 9, background: "transparent", border: "none", cursor: "pointer", padding: "4px 8px", borderRadius: 8 }}>
            <span style={{ width: 26, height: 26, borderRadius: 8, background: "linear-gradient(140deg,#FE2C55,#C71840)", display: "inline-flex", alignItems: "center", justifyContent: "center", boxShadow: "0 2px 10px rgba(254,44,85,.45),inset 0 1px 0 rgba(255,255,255,.25)" }}>
              <Icon name="film" size={15} stroke="#fff" sw={1.9} />
            </span>
            <span style={{ fontFamily: FONT.display, fontWeight: 500, fontSize: 16, color: C.ink, letterSpacing: "-.3px" }}>Xưởng Phim AI</span>
          </button>
        </div>
        <button onClick={onSettings} title="Cài đặt" style={iconBtn}>
          <Icon name="gear" size={15} />
        </button>
      </div>
      {/* Content area — fills remaining height */}
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>{children}</div>
    </div>
  );
}

const iconBtn: React.CSSProperties = { width: 30, height: 26, borderRadius: 7, border: `1px solid ${C.hairline}`, background: C.canvas, color: C.body, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0 };
