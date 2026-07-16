import fs from "node:fs";
import path from "node:path";
import { runClaude as _runClaude } from "./director.mjs";

// Vòng lặp TỰ HỌC (data-driven): số liệu hiệu quả video (data/performance.json)
// → phân tích (analyze) → Claude rút "bài học" (data/learnings.json)
// → bài học được nhét vào prompt Tối ưu hoá + Tự động hoá → video sau tốt hơn.

const PERF = (dir) => path.join(dir, "performance.json");
const LEARN = (dir) => path.join(dir, "learnings.json");

const readJson = (p, fb) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return fb; } };
const writeJson = (p, v) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, JSON.stringify(v, null, 2)); };

// ── Số liệu hiệu quả (nhập tay / API sau này) ────────────────────────────────
const METRIC_FIELDS = ["views", "avg_watch_pct", "completion_pct", "shares", "saves", "likes", "comments"];

export function listPerf(dir) {
  const arr = readJson(PERF(dir), []);
  return Array.isArray(arr) ? arr : [];
}

export function upsertPerf(dir, entry) {
  const id = String(entry?.script_id || "").trim();
  if (!id) return null;
  const arr = listPerf(dir);
  const i = arr.findIndex((x) => x.script_id === id);
  const cur = i >= 0 ? arr[i] : { script_id: id };
  const next = { ...cur };
  for (const k of METRIC_FIELDS) {
    if (k in entry && entry[k] != null && entry[k] !== "") next[k] = Number(entry[k]);
  }
  if ("published_url" in entry) next.published_url = String(entry.published_url || "").trim() || undefined;
  next.updated = new Date().toISOString();
  if (i >= 0) arr[i] = next; else arr.push(next);
  writeJson(PERF(dir), arr);
  return next;
}

// ── Phân tích thuần (test được) ──────────────────────────────────────────────
export function bucketDuration(sec) {
  const s = Number(sec) || 0;
  if (s < 20) return "<20s";
  if (s < 40) return "20-40s";
  if (s <= 60) return "40-60s";
  return ">60s";
}

const avg = (xs) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : 0);

function group(rows, keyFn) {
  const out = {};
  for (const r of rows) {
    const k = keyFn(r) || "khác";
    (out[k] = out[k] || []).push(r);
  }
  const summary = {};
  for (const [k, list] of Object.entries(out)) {
    summary[k] = {
      count: list.length,
      avgCompletion: avg(list.map((r) => r.completion_pct).filter((x) => x != null)),
      avgViews: avg(list.map((r) => r.views).filter((x) => x != null)),
      avgShares: avg(list.map((r) => r.shares).filter((x) => x != null)),
    };
  }
  return summary;
}

// rows = perf đã join thông tin script (platform, duration_sec, style_id, lang, title…)
export function analyze(rows) {
  const withData = rows.filter((r) => r.views != null || r.completion_pct != null);
  const score = (r) => (r.completion_pct || 0) * 10 + Math.log10((r.views || 0) + 1) * 20 + (r.shares || 0);
  return {
    count: withData.length,
    byPlatform: group(withData, (r) => r.platform),
    byDuration: group(withData, (r) => bucketDuration(r.duration_sec)),
    byStyle: group(withData, (r) => r.style_name || r.style_id),
    byLang: group(withData, (r) => r.lang),
    top: [...withData].sort((a, b) => score(b) - score(a)).slice(0, 5),
    bottom: [...withData].sort((a, b) => score(a) - score(b)).slice(0, 3),
  };
}

// ── Bài học (Claude tổng hợp) ────────────────────────────────────────────────
export function saveLearnings(dir, { general = [], tiktok = [], youtube = [] } = {}) {
  const obj = { updated: new Date().toISOString(), general, tiktok, youtube };
  writeJson(LEARN(dir), obj);
  return obj;
}

export function loadLearnings(dir) {
  return readJson(LEARN(dir), { updated: null, general: [], tiktok: [], youtube: [] });
}

// Chuỗi bài học để NHÉT VÀO PROMPT tối ưu/sinh kịch bản. "" nếu chưa học gì.
export function learningsForPrompt(dir, platform) {
  const l = loadLearnings(dir);
  const items = [...(l.general || []), ...((platform && l[platform]) || [])].filter(Boolean);
  if (!items.length) return "";
  return "BÀI HỌC TỪ DỮ LIỆU KÊNH CỦA BẠN (rút từ hiệu quả các video trước — hãy áp dụng):\n" +
    items.map((x) => `- ${x}`).join("\n");
}

// Claude đọc bảng số liệu + summary → rút 3-6 bài học hành động được cho mỗi nhóm.
export function synthesizeLearnings(dir, rows, { runClaude = _runClaude } = {}) {
  const summary = analyze(rows);
  if (!summary.count) throw new Error("Chưa có số liệu hiệu quả nào — nhập số liệu cho ít nhất 1 video trước.");
  const table = rows
    .filter((r) => r.views != null || r.completion_pct != null)
    .map((r) => `- [${r.platform || "?"}/${r.format || "?"}/${r.lang || "?"}] "${(r.title || r.script_id).slice(0, 60)}" · ${r.duration_sec || "?"}s · style:${r.style_name || r.style_id || "?"} · views:${r.views ?? "?"} · completion:${r.completion_pct ?? "?"}% · avg_watch:${r.avg_watch_pct ?? "?"}% · shares:${r.shares ?? "?"} · saves:${r.saves ?? "?"} · hook:"${(r.hook || "").slice(0, 80)}"`)
    .join("\n");
  const prompt = `Bạn là chiến lược gia nội dung video ngắn, phân tích dữ liệu hiệu quả kênh.
Dưới đây là số liệu các video đã đăng và phần tổng hợp. Hãy rút ra BÀI HỌC HÀNH ĐỘNG ĐƯỢC
để cải thiện kịch bản video sau (hook, độ dài, chủ đề, phong cách, nhịp).

SỐ LIỆU TỪNG VIDEO:
${table}

TỔNG HỢP:
${JSON.stringify({ byPlatform: summary.byPlatform, byDuration: summary.byDuration, byStyle: summary.byStyle, byLang: summary.byLang }, null, 1)}

Trả về DUY NHẤT một JSON hợp lệ (không markdown):
{"general":["bài học chung 1", ...], "tiktok":["bài học riêng cho TikTok", ...], "youtube":["bài học riêng cho YouTube", ...]}
Mỗi nhóm 1-4 mục, mỗi mục là MỘT câu tiếng Việt cụ thể, hành động được (vd "Mở đầu bằng câu hỏi trực diện, video dưới 25 giây có completion cao nhất").
Chỉ kết luận điều DỮ LIỆU ủng hộ; dữ liệu ít thì nói thận trọng ("dữ liệu ban đầu cho thấy...").`;
  const out = runClaude(prompt, { timeout: 240000 });
  const m = String(out).match(/\{[\s\S]*\}/);
  if (!m) throw new Error("Không đọc được bài học từ Claude.");
  const obj = JSON.parse(m[0]);
  return saveLearnings(dir, {
    general: Array.isArray(obj.general) ? obj.general.map(String) : [],
    tiktok: Array.isArray(obj.tiktok) ? obj.tiktok.map(String) : [],
    youtube: Array.isArray(obj.youtube) ? obj.youtube.map(String) : [],
  });
}
