import React, { useEffect, useState } from "react";
import { C, FONT } from "../theme/tokens";
import { getKeys, saveKeys, getOptions, saveSettings, type KeyStatus } from "../api";
import { Dropdown } from "./Dropdown";
import { Modal, Button, IconButton, Spinner } from "./ui";
import { Icon } from "./Icon";

export function Settings({ onClose }: { onClose: () => void }) {
  const [keys, setKeys] = useState<KeyStatus[]>([]);
  const [edited, setEdited] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [animEngines, setAnimEngines] = useState<{ id: string; label: string }[]>([]);
  const [animEngine, setAnimEngine] = useState("local");

  useEffect(() => {
    let alive = true;
    getKeys()
      .then((ks) => { if (alive) setKeys(ks); })
      .catch(() => { if (alive) setKeys([]); });
    getOptions()
      .then((o: any) => { if (alive) { setAnimEngines(o.animEngines || []); setAnimEngine(o.anim_engine || "local"); } })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  // Đổi engine là lưu ngay (không cần bấm Lưu) — giá trị nằm ở gui/settings.json phía server.
  const pickEngine = async (id: string) => {
    setAnimEngine(id);
    try { await saveSettings({ anim_engine: id }); } catch { /* server sẽ đọc lại lần sau */ }
  };

  async function save() {
    setSaving(true);
    const patch: Record<string, string> = {};
    for (const [k, v] of Object.entries(edited)) {
      const t = v.trim();
      if (t) patch[k] = t;
    }
    try {
      await saveKeys(patch);
    } catch { /* ignore — still close */ }
    setSaving(false);
    onClose();
  }

  const labelStyle: React.CSSProperties = {
    display: "block", fontSize: 11, fontWeight: 500, letterSpacing: ".4px",
    textTransform: "uppercase", color: C.mutedSoft, marginBottom: 6,
  };
  const inputStyle: React.CSSProperties = {
    fontFamily: FONT.mono, height: 40, width: "100%", boxSizing: "border-box",
    background: C.canvas, border: `1px solid ${C.hairline}`, borderRadius: 8,
    padding: "0 12px", color: C.ink, fontSize: 13, outline: "none",
  };

  return (
    <Modal onClose={onClose} width={440}>
      <div style={{ padding: 22 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 4 }}>
          <h2 style={{ fontFamily: FONT.display, fontWeight: 500, fontSize: 24, color: C.ink, margin: 0 }}>Cài đặt</h2>
          <IconButton name="x" onClick={onClose} title="Đóng" />
        </div>

        {keys.map((k) => {
          const isUrl = k.key === "COMPOSIO_MCP_URL";
          return (
            <div key={k.key} style={{ marginTop: 14 }}>
              <label style={labelStyle}>{k.label}</label>
              <input
                type={isUrl ? "text" : "password"}
                value={edited[k.key] ?? ""}
                onChange={(e) => setEdited((p) => ({ ...p, [k.key]: e.target.value }))}
                placeholder={k.set ? k.masked : `Nhập ${k.label}…`}
                style={inputStyle}
                autoComplete="off"
                spellCheck={false}
              />
              <div style={{ color: C.mutedSoft, fontSize: 11.5, marginTop: 5 }}>{k.hint}</div>
            </div>
          );
        })}

        {/* Model tạo chuyển động (image-to-video): local miễn phí hoặc CometAPI trả phí */}
        {animEngines.length > 0 && (
          <div style={{ marginTop: 16 }}>
            <label style={labelStyle}>Model tạo chuyển động (image-to-video)</label>
            <Dropdown value={animEngine} onChange={pickEngine} options={animEngines.map((e) => ({ id: e.id, label: e.label }))} />
            <div style={{ color: C.mutedSoft, fontSize: 11.5, marginTop: 5 }}>
              {animEngine === "local" ? "Chạy trên máy, miễn phí. Đổi sang model đám mây cần CometAPI Key ở trên." : "Chạy qua CometAPI (tính phí theo video) — nhớ nhập CometAPI Key ở trên."}
            </div>
          </div>
        )}

        <div style={{ marginTop: 16, background: C.surfaceCard, border: `1px solid ${C.hairline}`, borderRadius: 10, padding: "12px 14px", display: "flex", gap: 10, alignItems: "center" }}>
          <Icon name="mic" size={18} style={{ color: C.primary, flexShrink: 0 }} />
          <div>
            <div style={{ fontWeight: 500, fontSize: 13.5, color: C.ink }}>Giọng đọc — MiniMax (Tiếng Việt / English)</div>
            <div style={{ color: C.mutedSoft, fontSize: 12 }}>Chọn giọng cho từng video ở bước Kịch bản</div>
          </div>
        </div>

        <div style={{ marginTop: 12, color: C.mutedSoft, fontSize: 12 }}>Key lưu cục bộ trong .env, dùng chung mọi dự án.</div>

        <div style={{ marginTop: 18 }}>
          <Button variant="primary" icon={saving ? <Spinner size={15} /> : <Icon name="check" size={15} />} onClick={save} disabled={saving} style={{ width: "100%", justifyContent: "center" }}>
            Lưu & đóng
          </Button>
        </div>
      </div>
    </Modal>
  );
}
