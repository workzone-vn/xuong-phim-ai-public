import React from "react";
import { C, FONT } from "../theme/tokens";
import { Icon } from "./Icon";

type BtnVariant = "primary" | "ghost" | "dashed";
export function Button({ variant = "ghost", icon, children, onClick, disabled, title, style, height = 42 }: {
  variant?: BtnVariant; icon?: React.ReactNode; children?: React.ReactNode; onClick?: () => void; disabled?: boolean; title?: string; style?: React.CSSProperties; height?: number;
}) {
  const base: React.CSSProperties = {
    height, padding: "0 16px", borderRadius: 9, fontFamily: FONT.body, fontWeight: 500, fontSize: 13.5,
    cursor: disabled ? "default" : "pointer", display: "inline-flex", alignItems: "center", gap: 7, whiteSpace: "nowrap",
    opacity: disabled ? 0.55 : 1, border: "1px solid transparent",
  };
  const variants: Record<BtnVariant, React.CSSProperties> = {
    primary: { background: C.primary, color: "#fff", border: "none" },
    ghost: { background: C.canvas, color: C.ink, borderColor: C.hairline },
    dashed: { background: "transparent", color: C.primary, border: `1px dashed ${C.hairline}` },
  };
  return <button title={title} disabled={disabled} onClick={onClick} style={{ ...base, ...variants[variant], ...style }}>{icon}{children}</button>;
}

export function IconButton({ name, onClick, title, size = 30, iconSize = 15, style, color = C.body }: { name: any; onClick?: () => void; title?: string; size?: number; iconSize?: number; style?: React.CSSProperties; color?: string }) {
  return (
    <button title={title} onClick={onClick} style={{ width: size, height: size, borderRadius: 8, border: `1px solid ${C.hairline}`, background: C.canvas, color, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0, ...style }}>
      <Icon name={name} size={iconSize} />
    </button>
  );
}

export function Display({ children, size = 34, style }: { children: React.ReactNode; size?: number; style?: React.CSSProperties }) {
  return <h1 style={{ fontFamily: FONT.display, fontWeight: 500, fontSize: size, letterSpacing: "-.5px", color: C.ink, margin: 0, ...style }}>{children}</h1>;
}

export function Overline({ children }: { children: React.ReactNode }) {
  return <span style={{ fontSize: 12, fontWeight: 500, letterSpacing: "1.5px", textTransform: "uppercase", color: C.primary }}>{children}</span>;
}

export function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ background: C.surfaceCard, border: `1px solid ${C.hairline}`, borderRadius: 13, ...style }}>{children}</div>;
}

export function Spinner({ size = 16, color = "#fff", track = "rgba(255,255,255,.25)" }: { size?: number; color?: string; track?: string }) {
  return <span style={{ width: size, height: size, border: `${Math.max(2, size / 7)}px solid ${track}`, borderTopColor: color, borderRadius: 9999, animation: "wzspin .8s linear infinite", display: "inline-block" }} />;
}

export function Pill({ children, color = C.muted, bg = C.canvas, dot }: { children: React.ReactNode; color?: string; bg?: string; dot?: string }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 11, fontWeight: 500, color, background: bg, border: `1px solid ${C.hairline}`, borderRadius: 9999, padding: "3px 9px" }}>
      {dot && <span style={{ width: 7, height: 7, borderRadius: 9999, background: dot }} />}
      {children}
    </span>
  );
}

// A screen with a back button + title + subtitle + optional action, matching Styles/CTA/Auto headers.
export function ScreenHeader({ onBack, title, subtitle, action }: { onBack?: () => void; title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14, position: "sticky", top: 0, zIndex: 6, background: C.canvas, padding: "22px 0 12px" }}>
      {onBack && <IconButton name="back" onClick={onBack} size={36} iconSize={17} />}
      <div style={{ flex: 1 }}>
        <Display size={28}>{title}</Display>
        {subtitle && <p style={{ fontSize: 13.5, color: C.muted, margin: "2px 0 0" }}>{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Modal({ onClose, width = 440, children }: { onClose: () => void; width?: number; children: React.ReactNode }) {
  return (
    <div onClick={onClose} style={{ position: "absolute", inset: 0, zIndex: 50, background: "rgba(0,0,0,.55)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, animation: "wzfade .15s ease" }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width, maxWidth: "100%", background: C.darkElevated, border: `1px solid ${C.hairline}`, borderRadius: 16, boxShadow: "0 30px 90px rgba(0,0,0,.6)" }}>
        {children}
      </div>
    </div>
  );
}

export const scrollArea: React.CSSProperties = { flex: 1, overflow: "auto", padding: "0 44px 28px" };
