import fs from "node:fs";
import path from "node:path";
import { loadEnv, PIPELINE_ROOT } from "./env.mjs";

const TOKENS_FILE = path.join(PIPELINE_ROOT, "gui", "tiktok-tokens.json");
const AUTHORIZE = "https://www.tiktok.com/v2/auth/authorize/";
const TOKEN_URL = "https://open.tiktokapis.com/v2/oauth/token/";
const API = "https://open.tiktokapis.com/v2";

export function cfg() {
  const e = loadEnv();
  return {
    key: e.TIKTOK_CLIENT_KEY || "",
    secret: e.TIKTOK_CLIENT_SECRET || "",
    redirect: e.TIKTOK_REDIRECT_URI || "http://localhost:7777/api/tiktok/callback",
    scope: e.TIKTOK_SCOPE || "video.publish",
  };
}
export const isConfigured = () => !!(cfg().key && cfg().secret);

function readTokens() { try { return JSON.parse(fs.readFileSync(TOKENS_FILE, "utf8")); } catch { return null; } }
function writeTokens(t) { fs.mkdirSync(path.dirname(TOKENS_FILE), { recursive: true }); fs.writeFileSync(TOKENS_FILE, JSON.stringify(t, null, 2)); }
export const isConnected = () => !!readTokens()?.access_token;
export function disconnect() { try { fs.rmSync(TOKENS_FILE, { force: true }); } catch { /* noop */ } }

export function authUrl(state = "wz") {
  const c = cfg();
  const p = new URLSearchParams({ client_key: c.key, response_type: "code", scope: c.scope, redirect_uri: c.redirect, state });
  return `${AUTHORIZE}?${p.toString()}`;
}

export async function exchangeCode(code) {
  const c = cfg();
  const body = new URLSearchParams({ client_key: c.key, client_secret: c.secret, code, grant_type: "authorization_code", redirect_uri: c.redirect });
  const r = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  const j = await r.json();
  if (!j.access_token) throw new Error(`TikTok token lỗi: ${JSON.stringify(j).slice(0, 200)}`);
  j.obtained_at = Math.floor(Date.now() / 1000);
  writeTokens(j);
  return j;
}

async function validAccessToken() {
  let t = readTokens();
  if (!t?.access_token) throw new Error("Chưa kết nối TikTok.");
  const age = Math.floor(Date.now() / 1000) - (t.obtained_at || 0);
  if (t.expires_in && t.refresh_token && age > t.expires_in - 60) {
    const c = cfg();
    const body = new URLSearchParams({ client_key: c.key, client_secret: c.secret, grant_type: "refresh_token", refresh_token: t.refresh_token });
    const r = await fetch(TOKEN_URL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
    const j = await r.json();
    if (j.access_token) { j.obtained_at = Math.floor(Date.now() / 1000); writeTokens(j); t = j; }
  }
  return t.access_token;
}

const MB = 1024 * 1024;
const MAX_CHUNK = 64 * MB; // TikTok: chunk 5MB–64MB

// Đăng video trực tiếp (FILE_UPLOAD). Tự chia chunk nếu video > 64MB.
// App chưa audit → privacy mặc định SELF_ONLY.
export async function postVideo(filePath, { title = "", privacy = "SELF_ONLY" } = {}) {
  const token = await validAccessToken();
  const size = fs.statSync(filePath).size;
  // Số chunk tối thiểu để mỗi chunk ≤ 64MB; chia đều, chunk cuối ôm phần dư.
  const count = Math.max(1, Math.ceil(size / MAX_CHUNK));
  const chunkSize = count === 1 ? size : Math.floor(size / count);

  const init = await fetch(`${API}/post/publish/video/init/`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      post_info: { title, privacy_level: privacy, disable_comment: false, disable_duet: false, disable_stitch: false },
      source_info: { source: "FILE_UPLOAD", video_size: size, chunk_size: chunkSize, total_chunk_count: count },
    }),
  });
  const ij = await init.json();
  if (ij?.error && ij.error.code && ij.error.code !== "ok") throw new Error(`TikTok init: ${ij.error.message || ij.error.code}`);
  const { publish_id, upload_url } = ij.data || {};
  if (!upload_url) throw new Error(`TikTok không trả upload_url: ${JSON.stringify(ij).slice(0, 200)}`);

  const buf = fs.readFileSync(filePath);
  for (let i = 0; i < count; i++) {
    const start = i * chunkSize;
    const end = i === count - 1 ? size - 1 : start + chunkSize - 1;
    const chunk = buf.subarray(start, end + 1);
    const put = await fetch(upload_url, {
      method: "PUT",
      headers: { "Content-Type": "video/mp4", "Content-Length": String(chunk.length), "Content-Range": `bytes ${start}-${end}/${size}` },
      body: chunk,
    });
    if (![200, 201, 206].includes(put.status)) {
      throw new Error(`Upload chunk ${i + 1}/${count} lỗi HTTP ${put.status}: ${(await put.text().catch(() => "")).slice(0, 120)}`);
    }
  }
  return { publish_id, privacy, chunks: count };
}

// Lấy thông tin creator + các mức privacy được phép (phụ thuộc app đã audit hay chưa).
export async function creatorInfo() {
  const token = await validAccessToken();
  const r = await fetch(`${API}/post/publish/creator/info/query/`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: "{}",
  });
  const j = await r.json();
  if (j?.error && j.error.code && j.error.code !== "ok") throw new Error(j.error.message || j.error.code);
  return j.data || {};
}

export async function postStatus(publishId) {
  const token = await validAccessToken();
  const r = await fetch(`${API}/post/publish/status/fetch/`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ publish_id: publishId }),
  });
  return r.json();
}
