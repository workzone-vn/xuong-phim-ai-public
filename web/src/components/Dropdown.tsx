import React, { useState, useRef, useEffect } from "react";
import { C } from "../theme/tokens";
import { Icon } from "./Icon";

export type Opt = { id: string; label: string; left?: React.ReactNode };

export function Dropdown({ value, options, onChange, renderValue }: {
  value: string;
  options: Opt[];
  onChange: (id: string) => void;
  renderValue?: (o: Opt | undefined) => React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const cur = options.find((o) => o.id === value);
  return (
    <div ref={ref} style={{ position: "relative" }}>
      <button onClick={() => setOpen(!open)} style={{ width: "100%", height: 44, display: "flex", alignItems: "center", gap: 10, padding: "0 12px", border: `1px solid ${C.hairline}`, borderRadius: 8, background: C.canvas, cursor: "pointer", minWidth: 0, overflow: "hidden" }}>
        <span style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 10, overflow: "hidden" }}>
          {renderValue ? renderValue(cur) : <span style={{ flex: 1, minWidth: 0, textAlign: "left", fontSize: 14, fontWeight: 500, color: C.ink, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{cur?.label ?? "—"}</span>}
        </span>
        <Icon name="chevronD" size={16} stroke={C.muted} sw={2} />
      </button>
      {open && (
        <div style={{ position: "absolute", top: 48, left: 0, right: 0, zIndex: 20, background: C.darkElevated, border: `1px solid ${C.hairline}`, borderRadius: 10, boxShadow: "0 12px 34px rgba(0,0,0,.5)", padding: 5, maxHeight: 260, overflow: "auto" }}>
          {options.map((o) => (
            <button key={o.id} onClick={() => { onChange(o.id); setOpen(false); }} style={{ width: "100%", display: "flex", alignItems: "center", gap: 9, height: 38, padding: "0 10px", background: "transparent", border: "none", borderRadius: 7, color: C.ink, fontSize: 13.5, fontWeight: 500, cursor: "pointer" }}>
              {o.left}
              <span style={{ flex: 1, textAlign: "left", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{o.label}</span>
              {o.id === value && <Icon name="check" size={15} stroke={C.primary} sw={2.2} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
