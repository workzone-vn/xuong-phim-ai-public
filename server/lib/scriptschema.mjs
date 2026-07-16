// Trích object JSON đầu tiên cân bằng ngoặc từ text Claude trả về.
export function parseScriptJson(rawText) {
  const s = String(rawText || "");
  const start = s.indexOf("{");
  if (start < 0) throw new Error("Không tìm thấy JSON trong output Claude");
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === "{") depth++;
    else if (c === "}") { depth--; if (depth === 0) return JSON.parse(s.slice(start, i + 1)); }
  }
  throw new Error("JSON trong output Claude không cân bằng ngoặc");
}

function isCaptionArray(c) {
  return Array.isArray(c) && c.length > 0 && c.every((x) => x && Array.isArray(x.t) && x.t.length === 2 && typeof x.text === "string");
}

export function validateScript(obj) {
  const errors = [];
  const o = obj || {};
  if (!o.title || typeof o.title !== "string") errors.push("thiếu title");
  if (o.mode !== "ad" && o.mode !== "informative") errors.push("mode phải là ad|informative");
  if (!o.template || typeof o.template !== "string") errors.push("thiếu template");
  if (!Number.isInteger(o.duration_sec)) errors.push("duration_sec phải là số nguyên");
  if (!o.voiceover_vn || !String(o.voiceover_vn).trim()) errors.push("thiếu voiceover_vn");
  else if (/[—–]/.test(o.voiceover_vn)) errors.push("voiceover_vn không được chứa gạch ngang dài");
  if (!isCaptionArray(o.captions)) errors.push("captions không hợp lệ");
  if (o.template === "spatial_flow") {
    if (!Array.isArray(o.stations) || o.stations.length < 1) errors.push("spatial_flow thiếu stations");
    else if (!o.stations.every((s) => s && (s.title || s.kicker))) errors.push("mỗi station cần title hoặc kicker");
  } else if (o.template === "stickman") {
    if (!Array.isArray(o.scenes) || o.scenes.length < 1) errors.push("stickman thiếu scenes");
    else if (!o.scenes.every((s) => s && typeof s.prompt === "string" && s.prompt.trim())) errors.push("mỗi scene cần prompt");
    else {
      const withT = o.scenes.filter((s) => Array.isArray(s.t) && s.t.length === 2).length;
      if (withT !== 0 && withT !== o.scenes.length) errors.push("scenes: t phải có ở tất cả hoặc không scene nào");
    }
  } else if (o.mode === "informative") {
    if (!o.hook || !o.hook.headline) errors.push("informative thiếu hook.headline");
    if (!Array.isArray(o.sections) || o.sections.length < 1) errors.push("informative thiếu sections");
    if (!o.recap || !o.recap.title) errors.push("informative thiếu recap.title");
  }
  return { ok: errors.length === 0, errors };
}
