// Typed fetch wrappers over the Express backend. All state lives server-side.

async function j<T>(url: string, opts?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    headers: { "content-type": "application/json" },
    ...opts,
  });
  if (!r.ok) {
    let msg = `${r.status}`;
    try { msg = (await r.json()).error || msg; } catch { /* noop */ }
    throw new Error(msg);
  }
  return r.json() as Promise<T>;
}

// ── Types (loose — server is source of truth) ────────────────────────────────
export type Scene = { prompt: string; kicker?: string; fx?: string; keywords?: string[]; t?: [number, number]; image?: string; anim?: string | null; anim_sec?: number; anim_off?: boolean };
export type Caption = { t: [number, number]; text: string; words?: { t: [number, number]; text: string }[] };
export type Script = {
  id: string; title: string; template: string; mode?: string;
  aspect?: string; format?: string; platform?: string; lang?: string;
  style_id?: string; cta_id?: string;
  // Nhân vật của style xuất hiện trong video: mảng id; null/undefined = tất cả.
  char_ids?: string[] | null;
  duration_sec?: number; cta_duration?: number;
  voiceover_vn?: string; script_raw?: string;
  captions?: Caption[]; scenes?: Scene[];
  cta_text?: string; cta_subtext?: string; cta_audio_path?: string | null;
  brand_text?: string | null; brand_logo?: string | null;
  width?: number; height?: number; fps?: number; voice?: string;
  auto?: boolean; status?: string; source?: string; angle?: string; burn_captions?: boolean; keywords_on?: boolean; kickers_on?: boolean;
  // false = tắt hiệu ứng liên tục trên ảnh (Ken Burns/hạt sáng) — chỉ giữ hiệu ứng vào cảnh mới.
  image_fx?: boolean;
  hasAudio?: boolean; hasVideo?: boolean; videoUrl?: string | null;
  coverUrl?: string | null; coverWideUrl?: string | null;
};
export type Char = { id: string; name: string; prompt: string; img?: string | null };
export type Style = { id: string; name: string; builtin?: boolean; context?: string; img?: string | null; chars?: Char[] };
export type Cta = { id: string; label: string; cta_text?: string; cta_subtext?: string; voice?: string; audio?: { path: string; duration: number } | null; brand_text?: string | null; brand_logo?: string | null };
export type Rule = { id: string; name: string; sources: string[]; every_hours: number; platform: string; format: string; style_id: string; enabled: boolean; next_run: string | null; last_run: string | null };
export type KeyStatus = { key: string; label: string; hint: string; set: boolean; masked: string };
export type ProjectSummary = { id: string; title: string; template: string; aspect: string; duration_sec: number; captionsCount: number; hasAudio: boolean; hasVideo: boolean; videoUrl: string | null; mtime: number };

// ── Scripts / projects ───────────────────────────────────────────────────────
export const listProjects = () => j<ProjectSummary[]>("/api/projects");
export const getScript = (id: string) => j<Script>(`/api/scripts/${id}`);
export const createScript = (body: Partial<Script>) => j<Script>("/api/scripts", { method: "POST", body: JSON.stringify(body) });
export const updateScript = (id: string, patch: Partial<Script>) => j<Script>(`/api/scripts/${id}`, { method: "PUT", body: JSON.stringify(patch) });
export const deleteScript = (id: string) => j<{ ok: boolean }>(`/api/scripts/${id}`, { method: "DELETE" });
export const duplicateScript = (id: string) => j<Script>(`/api/scripts/${id}/duplicate`, { method: "POST" });
export const ttsScript = (id: string, body: Record<string, unknown> = {}) => j<{ audioUrl: string; durationSec: number; captions: Caption[]; script: Script }>(`/api/scripts/${id}/tts`, { method: "POST", body: JSON.stringify(body) });
export const illustrate = (id: string) => j<{ scenes: Scene[]; script: Script; imageErrors?: string[] }>(`/api/scripts/${id}/illustrate`, { method: "POST" });
export const sceneImage = (id: string, index: number, prompt?: string, feedback?: string) => j<{ ok: boolean; image?: string }>(`/api/scripts/${id}/scene-image`, { method: "POST", body: JSON.stringify({ index, prompt, feedback }) });
export const sceneAnim = (id: string, index: number, action: "on" | "off" | "delete") => j<{ script: Script }>(`/api/scripts/${id}/scene-anim`, { method: "POST", body: JSON.stringify({ index, action }) });
export type Social = { title?: string; description?: string; hashtags?: string[]; keywords?: string[]; chapters?: string[] };
export const social = (id: string, platform?: "tiktok" | "youtube") => j<{ social: Social; script: Script }>(`/api/scripts/${id}/social`, { method: "POST", body: JSON.stringify({ platform }) });
export const spokenize = (text: string, platform?: string) => j<{ text: string }>("/api/spokenize", { method: "POST", body: JSON.stringify({ text, platform }) });
export const reviseScript = (text: string, instruction: string) => j<{ text: string }>("/api/revise-script", { method: "POST", body: JSON.stringify({ text, instruction }) });
export const scriptChat = (script: string, messages: { role: string; text: string }[], cfg?: { lang?: string; platform?: string; format?: string }) => j<{ text: string }>("/api/script-chat", { method: "POST", body: JSON.stringify({ script, messages, ...cfg }) });
export const optimizeScript = (text: string, platform: string, lang: string, format: string) => j<{ text: string }>("/api/optimize-script", { method: "POST", body: JSON.stringify({ text, platform, lang, format }) });
export const fetchUrl = (id: string, url: string) => j<{ title?: string; text?: string; source?: string; note?: string }>(`/api/scripts/${id}/fetch-url`, { method: "POST", body: JSON.stringify({ url }) });
export const suggestTitle = (text: string, lang: string) => j<{ titles: string[] }>("/api/suggest-title", { method: "POST", body: JSON.stringify({ text, lang }) });
export const thumbnailUrl = (id: string) => `/api/scripts/${id}/thumbnail`;
export const makeCover = (id: string, platform: "tiktok" | "youtube", hook?: string) => j<{ coverUrl: string }>(`/api/scripts/${id}/cover`, { method: "POST", body: JSON.stringify({ platform, hook }) });

// ── Styles ───────────────────────────────────────────────────────────────────
export const listStyles = () => j<Style[]>("/api/styles");
export const createStyle = (name?: string) => j<Style>("/api/styles", { method: "POST", body: JSON.stringify({ name }) });
export const updateStyle = (id: string, patch: Partial<Style>) => j<Style>(`/api/styles/${id}`, { method: "PUT", body: JSON.stringify(patch) });
export const deleteStyle = (id: string) => j<{ ok: boolean }>(`/api/styles/${id}`, { method: "DELETE" });
export const duplicateStyle = (id: string) => j<Style>(`/api/styles/${id}/duplicate`, { method: "POST" });
export const addChar = (id: string, name?: string) => j<Char>(`/api/styles/${id}/chars`, { method: "POST", body: JSON.stringify({ name }) });
export const updateChar = (id: string, cid: string, patch: Partial<Char>) => j<Char>(`/api/styles/${id}/chars/${cid}`, { method: "PUT", body: JSON.stringify(patch) });
export const deleteChar = (id: string, cid: string) => j<{ ok: boolean }>(`/api/styles/${id}/chars/${cid}`, { method: "DELETE" });
export const stylePreviewImage = (id: string) => j<{ ok: boolean; image?: string; error?: string }>(`/api/styles/${id}/preview-image`, { method: "POST" });
export const charPreviewImage = (id: string, cid: string) => j<{ ok: boolean; image?: string; error?: string }>(`/api/styles/${id}/chars/${cid}/preview-image`, { method: "POST" });
export async function charFromImage(id: string, cid: string, file: File): Promise<{ ok: boolean; prompt?: string; image?: string; error?: string }> {
  const fd = new FormData();
  fd.append("file", file);
  const r = await fetch(`/api/styles/${id}/chars/${cid}/from-image`, { method: "POST", body: fd });
  if (!r.ok) { let m = `${r.status}`; try { m = (await r.json()).error || m; } catch { /* noop */ } throw new Error(m); }
  return r.json();
}

// ── CTAs (backed by settings.mjs ctas[]) ─────────────────────────────────────
export const listCtas = () => j<Cta[]>("/api/ctas");
export const createCta = (body: Partial<Cta>) => j<Cta>("/api/ctas", { method: "POST", body: JSON.stringify(body) });
export const updateCta = (id: string, patch: Partial<Cta>) => j<Cta>(`/api/ctas/${id}`, { method: "PUT", body: JSON.stringify(patch) });
export const deleteCta = (id: string) => j<{ ok: boolean; default_cta_id: string | null }>(`/api/ctas/${id}`, { method: "DELETE" });
export const ctaVoice = (id: string) => j<Cta>(`/api/ctas/${id}/voice`, { method: "POST" });
export async function ctaLogo(id: string, file: File): Promise<Cta> {
  const fd = new FormData();
  fd.append("file", file);
  const r = await fetch(`/api/ctas/${id}/logo`, { method: "POST", body: fd });
  if (!r.ok) { let m = `${r.status}`; try { m = (await r.json()).error || m; } catch { /* noop */ } throw new Error(m); }
  return r.json();
}
export const getSettings = () => j<{ ctas: Cta[]; default_cta_id: string | null }>("/api/settings");
export const saveSettings = (patch: Record<string, unknown>) => j<unknown>("/api/settings", { method: "PUT", body: JSON.stringify(patch) });

// ── Rules (automation) ───────────────────────────────────────────────────────
export const listRules = () => j<Rule[]>("/api/rules");
export const createRule = (body: Partial<Rule>) => j<Rule>("/api/rules", { method: "POST", body: JSON.stringify(body) });
export const updateRule = (id: string, patch: Partial<Rule>) => j<Rule>(`/api/rules/${id}`, { method: "PUT", body: JSON.stringify(patch) });
export const deleteRule = (id: string) => j<{ ok: boolean }>(`/api/rules/${id}`, { method: "DELETE" });
export const toggleRule = (id: string) => j<Rule>(`/api/rules/${id}/toggle`, { method: "POST" });
export const runRule = (id: string) => j<{ ok: boolean; script_id?: string; error?: string }>(`/api/rules/${id}/run`, { method: "POST" });

// ── Hiệu quả & Tự học (data-driven loop) ─────────────────────────────────────
export type PerfRow = {
  script_id: string; title: string; platform: string; format: string; lang: string;
  style_id?: string; style_name?: string; duration_sec?: number; hook?: string; hasVideo?: boolean;
  views?: number; avg_watch_pct?: number; completion_pct?: number; shares?: number; saves?: number; likes?: number; comments?: number; updated?: string;
  published_url?: string;
};
export type Learnings = { updated: string | null; general: string[]; tiktok: string[]; youtube: string[] };
export const listPerformance = () => j<PerfRow[]>("/api/performance");
export const updatePerformance = (id: string, patch: Partial<PerfRow>) => j<PerfRow>(`/api/performance/${id}`, { method: "PUT", body: JSON.stringify(patch) });
export const syncPerformance = (id: string, url?: string) => j<{ ok: boolean; source: string; analytics?: boolean; perf: PerfRow }>(`/api/performance/${id}/sync`, { method: "POST", body: JSON.stringify({ url }) });
export const youtubeStatus = () => j<{ configured: boolean; connected: boolean; channel: string | null }>("/api/youtube/status");
export const youtubeDisconnect = () => j<{ ok: boolean }>("/api/youtube/disconnect", { method: "POST" });
export const getInsights = () => j<{ learnings: Learnings; summary: any }>("/api/insights");
export const analyzeInsights = () => j<{ ok: boolean; learnings?: Learnings; error?: string }>("/api/insights/analyze", { method: "POST" });

// ── Keys / options ───────────────────────────────────────────────────────────
export const getKeys = () => j<KeyStatus[]>("/api/keys");
export const saveKeys = (patch: Record<string, string>) => j<KeyStatus[]>("/api/keys", { method: "PUT", body: JSON.stringify(patch) });
export type Voice = { id: string; label: string; provider?: string; lang?: string };
export const getOptions = () => j<{ templates: string[]; voices: Voice[]; music: unknown[]; aspects: string[] }>("/api/options");

// ── SSE helper (render, gen-scene-images) ────────────────────────────────────
export function sse(
  url: string,
  { onProgress, onDone, onError }: { onProgress?: (d: any) => void; onDone?: (d: any) => void; onError?: (e: string) => void }
): () => void {
  const es = new EventSource(url);
  es.addEventListener("progress", (e) => onProgress?.(JSON.parse((e as MessageEvent).data)));
  es.addEventListener("done", (e) => { onDone?.(JSON.parse((e as MessageEvent).data)); es.close(); });
  es.addEventListener("error", (e) => {
    let msg = "Lỗi kết nối";
    try { msg = JSON.parse((e as MessageEvent).data).error || msg; } catch { /* connection error */ }
    onError?.(msg); es.close();
  });
  return () => es.close();
}
