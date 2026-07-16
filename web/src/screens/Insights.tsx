import React, { useEffect, useRef, useState } from "react";
import { C, FONT } from "../theme/tokens";
import { useStore } from "../store";
import * as api from "../api";
import { Button, Spinner, ScreenHeader, scrollArea, Card } from "../components/ui";
import { Icon } from "../components/Icon";

// Màn "Hiệu quả & Tự học": nhập/kết nối số liệu video đã đăng → AI phân tích →
// rút bài học → tự áp vào Tối ưu hoá & Tự động hoá (vòng lặp data-driven).
export function Insights() {
  const store = useStore();
  const [rows, setRows] = useState<api.PerfRow[]>([]);
  const [learnings, setLearnings] = useState<api.Learnings | null>(null);
  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const load = () => {
    setLoading(true);
    Promise.all([api.listPerformance(), api.getInsights()])
      .then(([p, i]) => {
        // Video đã xuất lên đầu — đó là những video có số liệu để nhập.
        setRows(p.sort((a, b) => Number(b.hasVideo) - Number(a.hasVideo)));
        setLearnings(i.learnings);
      })
      .finally(() => setLoading(false));
  };
  useEffect(() => { load(); return () => Object.values(timers.current).forEach(clearTimeout); }, []);

  const edit = (id: string, field: keyof api.PerfRow, value: string) => {
    const num = value === "" ? undefined : Number(value);
    setRows((prev) => prev.map((r) => (r.script_id === id ? { ...r, [field]: num } : r)));
    const key = `${id}:${String(field)}`;
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(() => { api.updatePerformance(id, { [field]: num } as any).catch(() => {}); }, 600);
  };

  const [syncing, setSyncing] = useState<Set<string>>(new Set());
  const [yt, setYt] = useState<{ configured: boolean; connected: boolean; channel: string | null } | null>(null);
  useEffect(() => { api.youtubeStatus().then(setYt).catch(() => {}); }, []);

  // Kết nối OAuth: mở tab Google consent; khi user quay lại thì refresh trạng thái.
  const connectYt = () => {
    if (!yt?.configured) { alert("Dán YouTube OAuth Client ID + Secret vào Cài đặt trước (hướng dẫn trong Cài đặt)."); return; }
    window.open("/api/youtube/auth", "_blank");
    const timer = setInterval(async () => {
      const s = await api.youtubeStatus().catch(() => null);
      if (s?.connected) { setYt(s); clearInterval(timer); }
    }, 2000);
    setTimeout(() => clearInterval(timer), 120000);
  };
  const disconnectYt = async () => { await api.youtubeDisconnect(); setYt(await api.youtubeStatus()); };

  const editUrl = (id: string, value: string) => {
    setRows((prev) => prev.map((r) => (r.script_id === id ? { ...r, published_url: value } : r)));
    const key = `${id}:url`;
    clearTimeout(timers.current[key]);
    timers.current[key] = setTimeout(() => { api.updatePerformance(id, { published_url: value }).catch(() => {}); }, 600);
  };

  // Dán link video đã đăng → tự kéo views/likes/shares/comments/saves công khai.
  const sync = async (r: api.PerfRow) => {
    if (!r.published_url?.trim()) { alert("Dán link video đã đăng (TikTok/YouTube) vào ô Link trước."); return; }
    setSyncing((p) => new Set(p).add(r.script_id));
    try {
      const out = await api.syncPerformance(r.script_id, r.published_url);
      setRows((prev) => prev.map((x) => (x.script_id === r.script_id ? { ...x, ...out.perf } : x)));
    } catch (e: any) { alert("Đồng bộ lỗi: " + e.message); }
    finally { setSyncing((p) => { const n = new Set(p); n.delete(r.script_id); return n; }); }
  };

  const analyze = async () => {
    setAnalyzing(true);
    try {
      const r = await api.analyzeInsights();
      if (r.ok && r.learnings) setLearnings(r.learnings);
      else alert(r.error || "Chưa phân tích được.");
    } catch (e: any) { alert(e.message); } finally { setAnalyzing(false); }
  };

  const hasLearnings = !!(learnings && (learnings.general.length || learnings.tiktok.length || learnings.youtube.length));

  return (
    <div style={scrollArea} data-scroll>
      <ScreenHeader
        onBack={() => store.go("manager")}
        title="Hiệu quả & Tự học"
        subtitle="Nhập số liệu video đã đăng → AI rút bài học → tự áp vào Tối ưu hoá & Tự động hoá."
        action={<Button variant="primary" icon={analyzing ? <Spinner size={15} /> : <Icon name="sparkle" size={15} sw={1.9} stroke="#fff" />} onClick={analyze} disabled={analyzing}>Phân tích & tự học</Button>}
      />

      {loading ? (
        <div style={{ display: "flex", justifyContent: "center", padding: 60 }}><Spinner size={26} color={C.primary} track={C.creamStrong} /></div>
      ) : (
        <>
          {/* Bài học đã rút */}
          <Card style={{ padding: "15px 17px", marginTop: 16, marginBottom: 16 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: hasLearnings ? 12 : 0 }}>
              <Icon name="bulb" size={16} stroke={C.accentAmber} sw={1.8} />
              <span style={{ fontSize: 14, fontWeight: 500, color: C.ink }}>Bài học từ dữ liệu kênh</span>
              {learnings?.updated && <span style={{ fontSize: 11.5, color: C.mutedSoft }}>· cập nhật {new Date(learnings.updated).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "numeric", month: "numeric" })}</span>}
              <span style={{ flex: 1 }} />
              {hasLearnings && <span style={{ fontSize: 11.5, color: C.success, display: "inline-flex", alignItems: "center", gap: 5 }}><Icon name="check" size={13} sw={2.2} />đang tự áp vào Tối ưu hoá & Tự động hoá</span>}
            </div>
            {!hasLearnings && (
              <p style={{ fontSize: 13, color: C.muted, margin: "8px 0 0", lineHeight: 1.5 }}>
                Chưa có bài học. Nhập số liệu (views, % xem, completion, share…) cho các video đã đăng ở bảng dưới, rồi bấm <b style={{ color: C.body, fontWeight: 500 }}>Phân tích &amp; tự học</b>.
              </p>
            )}
            {hasLearnings && (
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {([["Chung", learnings!.general], ["TikTok", learnings!.tiktok], ["YouTube", learnings!.youtube]] as const).map(([label, items]) =>
                  items.length ? (
                    <div key={label}>
                      <div style={{ fontSize: 11, fontWeight: 500, letterSpacing: ".4px", textTransform: "uppercase", color: C.mutedSoft, marginBottom: 6 }}>{label}</div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        {items.map((it, i) => (
                          <div key={i} style={{ display: "flex", gap: 8, fontSize: 13, color: C.body, lineHeight: 1.5 }}>
                            <span style={{ color: C.accentAmber, flex: "none" }}>•</span>{it}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null
                )}
              </div>
            )}
          </Card>

          {/* Kết nối YouTube Analytics (số liệu chủ kênh) */}
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14, padding: "10px 14px", background: C.surfaceCard, border: `1px solid ${C.hairline}`, borderRadius: 10 }}>
            <Icon name="youtube" size={17} style={{ color: "#fff" }} />
            {yt?.connected ? (
              <>
                <span style={{ fontSize: 13, color: C.body }}>Đã kết nối YouTube Analytics{yt.channel ? <> — <b style={{ color: C.ink, fontWeight: 500 }}>{yt.channel}</b></> : null}</span>
                <span style={{ fontSize: 11.5, color: C.success, display: "inline-flex", alignItems: "center", gap: 5 }}><Icon name="check" size={12} sw={2.4} />sync tự kéo cả % xem TB + completion</span>
                <span style={{ flex: 1 }} />
                <button onClick={disconnectYt} style={{ background: "transparent", border: "none", color: C.mutedSoft, fontSize: 12, cursor: "pointer", padding: 0 }}>Ngắt kết nối</button>
              </>
            ) : (
              <>
                <span style={{ fontSize: 13, color: C.body }}>Kết nối YouTube Analytics để sync tự kéo cả <b style={{ color: C.ink, fontWeight: 500 }}>% xem TB + completion</b> (số liệu chủ kênh)</span>
                <span style={{ flex: 1 }} />
                <Button variant="ghost" height={32} onClick={connectYt} icon={<Icon name="youtube" size={14} style={{ color: "#fff" }} />}>Kết nối YouTube</Button>
              </>
            )}
          </div>

          {/* Bảng số liệu */}
          <div style={{ fontSize: 12, fontWeight: 500, letterSpacing: "1.5px", textTransform: "uppercase", color: C.muted, marginBottom: 10 }}>Số liệu video ({rows.length})</div>
          <div style={{ overflowX: "auto" }} data-scroll>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
              <thead>
                <tr>
                  {["Video", "Nền tảng", "Dài", "Link đã đăng", "Views", "% xem TB", "Completion %", "Shares", "Saves", "Likes"].map((h) => (
                    <th key={h} style={{ textAlign: "left", padding: "8px 10px", fontSize: 11, fontWeight: 500, letterSpacing: ".4px", textTransform: "uppercase", color: C.mutedSoft, borderBottom: `1px solid ${C.hairline}`, whiteSpace: "nowrap" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.script_id} style={{ borderBottom: `1px solid ${C.hairlineSoft}`, opacity: r.hasVideo ? 1 : 0.55 }}>
                    <td style={{ padding: "9px 10px", maxWidth: 280 }}>
                      <div style={{ color: C.ink, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.title}</div>
                      <div style={{ fontFamily: FONT.mono, fontSize: 10.5, color: C.mutedSoft }}>{r.script_id}{r.hasVideo ? " · đã xuất" : " · chưa xuất"}</div>
                    </td>
                    <td style={{ padding: "9px 10px", whiteSpace: "nowrap" }}>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 5, color: C.body }}>
                        <Icon name={r.platform === "youtube" ? "youtube" : "tiktok"} size={13} style={{ color: "#fff" }} />
                        {r.platform === "youtube" ? (r.format === "long" ? "YT dài" : "YT Shorts") : "TikTok"}
                      </span>
                    </td>
                    <td style={{ padding: "9px 10px", fontFamily: FONT.mono, color: C.muted, whiteSpace: "nowrap" }}>{r.duration_sec ? `${Math.round(r.duration_sec)}s` : "—"}</td>
                    <td style={{ padding: "6px 6px" }}>
                      <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
                        <input
                          value={r.published_url ?? ""}
                          onChange={(e) => editUrl(r.script_id, e.target.value)}
                          placeholder="Dán link TikTok/YouTube…"
                          style={{ width: 170, height: 30, padding: "0 8px", border: `1px solid ${C.hairline}`, borderRadius: 6, background: C.canvas, fontSize: 11.5, color: C.ink, outline: "none" }}
                        />
                        <button onClick={() => sync(r)} title="Tự kéo số liệu công khai từ link" disabled={syncing.has(r.script_id)} style={{ width: 30, height: 30, borderRadius: 6, border: `1px solid ${C.hairline}`, background: C.canvas, color: C.accentTeal, cursor: "pointer", display: "inline-flex", alignItems: "center", justifyContent: "center", padding: 0, flex: "none" }}>
                          {syncing.has(r.script_id) ? <Spinner size={13} color={C.accentTeal} track={C.creamStrong} /> : <Icon name="refresh" size={13} sw={2} />}
                        </button>
                      </div>
                    </td>
                    {(["views", "avg_watch_pct", "completion_pct", "shares", "saves", "likes"] as const).map((f) => (
                      <td key={f} style={{ padding: "6px 6px" }}>
                        <input
                          type="number"
                          value={r[f] ?? ""}
                          onChange={(e) => edit(r.script_id, f, e.target.value)}
                          placeholder="—"
                          style={{ width: f === "views" ? 84 : 68, height: 30, padding: "0 8px", border: `1px solid ${C.hairline}`, borderRadius: 6, background: C.canvas, fontFamily: FONT.mono, fontSize: 12, color: C.ink, outline: "none" }}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p style={{ fontSize: 11.5, color: C.mutedSoft, marginTop: 10, lineHeight: 1.5 }}>
            Nguồn số liệu: dán <b style={{ color: C.muted, fontWeight: 500 }}>link video đã đăng</b> rồi bấm nút đồng bộ ↻ — tự kéo views, likes, shares, comments, saves công khai (TikTok/YouTube).
            Riêng <b style={{ color: C.muted, fontWeight: 500 }}>% xem TB &amp; Completion</b> là số liệu riêng của chủ kênh (YouTube Studio / TikTok Analytics) nên nhập tay.
          </p>
        </>
      )}
    </div>
  );
}
