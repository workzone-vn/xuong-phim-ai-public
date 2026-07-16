import fs from "node:fs";
import path from "node:path";

// YouTube Analytics API (OAuth) — kéo số liệu RIÊNG của chủ kênh mà public không có:
// averageViewPercentage (% xem TB), retention curve (→ completion), views/likes/shares/comments.
// Bước 2 của vòng lặp tự học: kết nối 1 lần, sync tự động về sau.
//
// Cần người dùng tạo OAuth Client (Web) trong Google Cloud Console, bật
// "YouTube Analytics API" + "YouTube Data API v3", thêm redirect URI:
//   http://localhost:7777/api/youtube/callback
// rồi dán Client ID + Secret vào Cài đặt.

const SCOPES = [
  "https://www.googleapis.com/auth/yt-analytics.readonly",
  "https://www.googleapis.com/auth/youtube.readonly",
];
const TOKENS = (dir) => path.join(dir, "youtube_oauth.json");

// ── Pure (test được) ─────────────────────────────────────────────────────────
export function buildAuthUrl({ clientId, redirectUri, state = "" }) {
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.searchParams.set("client_id", clientId);
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", SCOPES.join(" "));
  u.searchParams.set("access_type", "offline"); // để có refresh_token
  u.searchParams.set("prompt", "consent");
  if (state) u.searchParams.set("state", state);
  return u.toString();
}

// Report {columnHeaders,rows} → field của performance.json
export function mapReportToMetrics(report) {
  const headers = report?.columnHeaders?.map((h) => h.name) || [];
  const row = report?.rows?.[0];
  if (!row) return {};
  const get = (name) => { const i = headers.indexOf(name); return i >= 0 ? row[i] : undefined; };
  const out = {};
  if (get("views") != null) out.views = Math.round(get("views"));
  if (get("likes") != null) out.likes = Math.round(get("likes"));
  if (get("shares") != null) out.shares = Math.round(get("shares"));
  if (get("comments") != null) out.comments = Math.round(get("comments"));
  if (get("averageViewPercentage") != null) out.avg_watch_pct = Math.round(get("averageViewPercentage"));
  return out;
}

// Retention curve (elapsedVideoTimeRatio → audienceWatchRatio): điểm cuối ≈ completion %.
export function completionFromRetention(report) {
  const rows = report?.rows;
  if (!Array.isArray(rows) || !rows.length) return null;
  const last = rows[rows.length - 1];
  const ratio = Number(last[last.length - 1]);
  return Number.isFinite(ratio) ? Math.round(ratio * 100) : null;
}

// ── Token store (data/youtube_oauth.json — gitignored) ──────────────────────
export function loadTokens(dir) {
  try { return JSON.parse(fs.readFileSync(TOKENS(dir), "utf8")); } catch { return null; }
}
export function saveTokens(dir, t) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(TOKENS(dir), JSON.stringify(t, null, 2));
  return t;
}
export function clearTokens(dir) { try { fs.unlinkSync(TOKENS(dir)); } catch { /* noop */ } }

// ── OAuth network ────────────────────────────────────────────────────────────
async function tokenRequest(params) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(params).toString(),
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error_description || d.error || `OAuth HTTP ${r.status}`);
  return d;
}

export async function exchangeCode(dir, { code, clientId, clientSecret, redirectUri }) {
  const d = await tokenRequest({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: "authorization_code" });
  const tokens = {
    access_token: d.access_token,
    refresh_token: d.refresh_token || loadTokens(dir)?.refresh_token || null,
    expires_at: Date.now() + (d.expires_in || 3600) * 1000,
  };
  // Lấy tên kênh để hiển thị "đã kết nối với ..."
  try {
    const c = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", { headers: { Authorization: `Bearer ${tokens.access_token}` } }).then((r) => r.json());
    tokens.channel = c?.items?.[0]?.snippet?.title || null;
  } catch { /* không chặn */ }
  return saveTokens(dir, tokens);
}

// Trả access token còn hạn; tự refresh bằng refresh_token khi hết hạn.
export async function ensureAccessToken(dir, { clientId, clientSecret }) {
  const t = loadTokens(dir);
  if (!t) throw new Error("Chưa kết nối YouTube Analytics.");
  if (t.expires_at && Date.now() < t.expires_at - 60_000) return t.access_token;
  if (!t.refresh_token) throw new Error("Thiếu refresh token — hãy kết nối lại YouTube.");
  const d = await tokenRequest({ refresh_token: t.refresh_token, client_id: clientId, client_secret: clientSecret, grant_type: "refresh_token" });
  const next = { ...t, access_token: d.access_token, expires_at: Date.now() + (d.expires_in || 3600) * 1000 };
  saveTokens(dir, next);
  return next.access_token;
}

// ── Analytics fetch ──────────────────────────────────────────────────────────
async function report(accessToken, params) {
  const u = new URL("https://youtubeanalytics.googleapis.com/v2/reports");
  for (const [k, v] of Object.entries({ ids: "channel==MINE", startDate: "2020-01-01", endDate: new Date().toISOString().slice(0, 10), ...params })) u.searchParams.set(k, v);
  const r = await fetch(u, { headers: { Authorization: `Bearer ${accessToken}` } });
  const d = await r.json();
  if (!r.ok) throw new Error(d.error?.message || `Analytics HTTP ${r.status}`);
  return d;
}

// Số liệu chủ kênh cho 1 video: views/likes/shares/comments + % xem TB + completion (retention).
export async function fetchVideoAnalytics(accessToken, videoId) {
  const main = await report(accessToken, {
    metrics: "views,likes,shares,comments,averageViewDuration,averageViewPercentage",
    filters: `video==${videoId}`,
  });
  const out = mapReportToMetrics(main);
  try {
    const ret = await report(accessToken, {
      metrics: "audienceWatchRatio",
      dimensions: "elapsedVideoTimeRatio",
      filters: `video==${videoId}`,
    });
    const c = completionFromRetention(ret);
    if (c != null) out.completion_pct = c;
  } catch { /* retention không bắt buộc */ }
  return out;
}
