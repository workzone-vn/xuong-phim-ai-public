import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

// Thư viện luật Tự động hoá: mỗi luật định kỳ quét nguồn → tạo kịch bản nháp (auto:true).
// Khác auto_loop đơn (settings.mjs): đây là NHIỀU luật độc lập theo mockup.
// Lưu ở data/rules.json.

const HOUR = 3600 * 1000;
const rid = () => `rule_${crypto.randomBytes(4).toString("hex")}`;
const FILE = (dir) => path.join(dir, "rules.json");

export function seedRules() {
  return [
    { id: "rule_tech", name: "Tin công nghệ AI", sources: ["https://techcrunch.com/category/artificial-intelligence/"], every_hours: 1, platform: "tiktok", format: "short", style_id: "sty_sticky", enabled: true, next_run: null, last_run: null },
    { id: "rule_food", name: "Mẹo nấu ăn", sources: ["https://www.cooky.vn/blog"], every_hours: 6, platform: "youtube", format: "short", style_id: "sty_sticky", enabled: false, next_run: null, last_run: null },
  ];
}

function read(dir) {
  try {
    const arr = JSON.parse(fs.readFileSync(FILE(dir), "utf8"));
    if (Array.isArray(arr)) return arr;
  } catch { /* not seeded */ }
  return write(dir, seedRules());
}

function write(dir, arr) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(FILE(dir), JSON.stringify(arr, null, 2));
  return arr;
}

// ── Pure scheduling helpers ──────────────────────────────────────────────────
export function nextRun(rule, nowMs) {
  const hours = Math.max(1, Number(rule?.every_hours) || 1);
  return new Date(nowMs + hours * HOUR).toISOString();
}

export function dueRules(rules, nowMs) {
  return rules.filter((r) => r.enabled && r.next_run != null && Date.parse(r.next_run) <= nowMs);
}

// Đặt next_run cho các luật đang bật mà chưa được lên lịch (bootstrap khi server khởi động).
export function scheduleEnabled(rules, nowMs) {
  return rules.map((r) => (r.enabled && r.next_run == null ? { ...r, next_run: nextRun(r, nowMs) } : r));
}

// ── CRUD ─────────────────────────────────────────────────────────────────────
export function listRules(dir) { return read(dir); }
export function getRule(dir, id) { return read(dir).find((r) => r.id === id) || null; }

export function createRule(dir, fields = {}, idFn = rid) {
  const rules = read(dir);
  const rule = {
    id: idFn(),
    name: fields.name || "Lịch mới",
    sources: Array.isArray(fields.sources) ? fields.sources : [],
    every_hours: Math.max(1, Number(fields.every_hours) || 6),
    platform: fields.platform || "tiktok",
    format: fields.format || "short",
    style_id: fields.style_id || "sty_sticky",
    enabled: false,
    next_run: null,
    last_run: null,
  };
  write(dir, [...rules, rule]);
  return rule;
}

export function updateRule(dir, id, patch = {}) {
  const rules = read(dir);
  const i = rules.findIndex((r) => r.id === id);
  if (i < 0) return null;
  const next = { ...rules[i] };
  for (const k of ["name", "sources", "every_hours", "platform", "format", "style_id", "enabled", "next_run", "last_run"]) {
    if (k in patch) next[k] = patch[k];
  }
  rules[i] = next;
  write(dir, rules);
  return next;
}

export function deleteRule(dir, id) {
  write(dir, read(dir).filter((r) => r.id !== id));
  return { ok: true };
}

// Bật/tắt: khi bật thì đặt next_run kế tiếp; khi tắt thì xoá next_run.
export function toggleRule(dir, id, nowMs = Date.now()) {
  const r = getRule(dir, id);
  if (!r) return null;
  const enabled = !r.enabled;
  return updateRule(dir, id, { enabled, next_run: enabled ? nextRun(r, nowMs) : null });
}

// Chạy 1 luật: sinh kịch bản nháp (KHÔNG render). deps cho phép test thuần.
export async function runRule(dir, id, deps = {}) {
  const rule = getRule(dir, id);
  if (!rule) return { ok: false, error: "Không tìm thấy luật" };
  const { generateScriptFromTopic, createScript, fetchSourceText, nowMs = Date.now() } = deps;
  const topic = (rule.sources && rule.sources[0]) || rule.name;
  // Nguồn là URL → crawl nội dung thật của trang làm chất liệu (kịch bản bám nguồn, không bịa).
  // Crawl lỗi thì vẫn chạy tiếp với sourceText null (sinh từ chủ đề như cũ).
  let sourceText = null;
  if (fetchSourceText && /^https?:\/\//i.test(topic)) {
    try { sourceText = (await fetchSourceText(topic)) || null; } catch { sourceText = null; }
  }
  try {
    const gen = generateScriptFromTopic(topic, { platform: rule.platform, sourceText });
    const { id: _drop, ...content } = gen;
    const aspect = rule.format === "long" ? "16:9" : "9:16";
    const created = createScript({
      ...content,
      template: "stickman",
      aspect,
      format: rule.format,
      platform: rule.platform,
      style_id: rule.style_id,
      auto: true,
      status: "draft",
      source: `auto: ${rule.name}`,
      created_at: new Date(nowMs).toISOString().slice(0, 10),
    });
    updateRule(dir, id, { last_run: new Date(nowMs).toISOString(), next_run: nextRun(rule, nowMs) });
    return { ok: true, script_id: created.id };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}
