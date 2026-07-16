import { detectSource, youtubeId } from "./transcript.mjs";

// Tự kéo SỐ LIỆU CÔNG KHAI của video đã đăng từ link (không cần API key):
// - YouTube: youtubei.js (views, likes) — như đã dùng cho phụ đề.
// - TikTok: parse JSON nhúng trong trang video (play/digg/share/comment/collect).
// Lưu ý trung thực: % xem trung bình & completion là số liệu riêng của chủ kênh
// (YouTube Studio / TikTok Analytics) — không công khai, vẫn phải nhập tay.

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36";

// ── Pure helpers (test được) ─────────────────────────────────────────────────
export function parseCompactNumber(s) {
  const t = String(s ?? "").trim().replace(/,/g, "");
  if (!t) return null;
  const m = t.match(/^([\d.]+)\s*([KMB])?$/i);
  if (!m) return null;
  const mult = { K: 1e3, M: 1e6, B: 1e9 }[(m[2] || "").toUpperCase()] || 1;
  const n = Math.round(parseFloat(m[1]) * mult);
  return Number.isFinite(n) ? n : null;
}

// Trang TikTok nhúng stats trong JSON: "stats":{...} (số) hoặc "statsV2":{...} (chuỗi).
export function parseTikTokStats(html) {
  const h = String(html || "");
  const pick = (key) => {
    const m = h.match(new RegExp(`"${key}":"?([\\d.]+)"?`));
    return m ? Math.round(parseFloat(m[1])) : null;
  };
  return {
    views: pick("playCount"),
    likes: pick("diggCount"),
    shares: pick("shareCount"),
    comments: pick("commentCount"),
    saves: pick("collectCount"),
  };
}

// ── Network ──────────────────────────────────────────────────────────────────
async function fetchYouTubeStats(url) {
  const id = youtubeId(url);
  if (!id) return { ok: false, error: "Không đọc được ID video YouTube." };
  let Innertube, Log;
  try { ({ Innertube, Log } = await import("youtubei.js")); }
  catch { return { ok: false, error: "Thiếu thư viện youtubei.js." }; }
  try { Log.setLevel(Log.Level.NONE); } catch { /* noop */ }
  try {
    const yt = await Innertube.create({ lang: "en", location: "US" });
    const info = await yt.getBasicInfo(id);
    const b = info?.basic_info || {};
    return {
      ok: true,
      stats: { views: b.view_count ?? null, likes: b.like_count ?? null },
      title: b.title || null,
    };
  } catch (e) {
    return { ok: false, error: "Không lấy được số liệu YouTube: " + e.message.slice(0, 120) };
  }
}

async function fetchTikTokStats(url) {
  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 20000);
    const r = await fetch(url, { redirect: "follow", signal: ctrl.signal, headers: { "User-Agent": UA, Accept: "text/html" } });
    clearTimeout(to);
    if (!r.ok) return { ok: false, error: `TikTok trả HTTP ${r.status}` };
    const stats = parseTikTokStats(await r.text());
    if (stats.views == null) return { ok: false, error: "Không tìm thấy số liệu trong trang TikTok (video riêng tư hoặc TikTok chặn)." };
    return { ok: true, stats };
  } catch (e) {
    return { ok: false, error: e.name === "AbortError" ? "TikTok quá thời gian (20s)" : e.message };
  }
}

// Dispatcher: link → {ok, stats:{views,likes,shares,comments,saves?}, error?}
export async function fetchPublicStats(url) {
  const source = detectSource(url);
  if (source === "youtube") return { source, ...(await fetchYouTubeStats(url)) };
  if (source === "tiktok") return { source, ...(await fetchTikTokStats(url)) };
  return { source, ok: false, error: "Chỉ hỗ trợ link video TikTok hoặc YouTube." };
}
