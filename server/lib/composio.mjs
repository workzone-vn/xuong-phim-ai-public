// Composio MCP HTTP client (JSON-RPC over SSE) — sinh ảnh bằng Gemini image model.
// Port từ docs/Tạo ảnh qua Composio MCP HTTP/composio_gen_image.py. Không thêm dependency.
import fs from "node:fs";
import path from "node:path";
import { loadEnv } from "./env.mjs";

// Tách JSON đầu tiên từ dòng "data:" trong response SSE.
export function parseSse(rawText) {
  for (const line of String(rawText).split(/\r?\n/)) {
    if (line.startsWith("data:")) {
      const payload = line.slice(5).trim();
      if (payload) { try { return JSON.parse(payload); } catch { /* keep scanning */ } }
    }
  }
  return null;
}

// Lấy s3url từ kết quả tools/call: thử JSON (data.image.s3url | image.s3url) rồi regex.
export function extractS3Url(mcpResult) {
  const content = mcpResult?.result?.content;
  if (!Array.isArray(content)) return null;
  for (const item of content) {
    const text = item?.text;
    if (typeof text !== "string") continue;
    try {
      const data = JSON.parse(text);
      const s3 = data?.data?.image?.s3url || data?.image?.s3url;
      if (s3) return s3;
    } catch { /* fall through to regex */ }
    const m = text.match(/"s3url"\s*:\s*"(https:\/\/[^"]+)"/);
    if (m) return m[1];
  }
  return null;
}

// Đọc lỗi nghiệp vụ nhúng trong content của tools/call (successful:false — Composio
// đôi khi viết sai chính tả "successfull"). Trả message lỗi, hoặc null nếu không có lỗi.
export function extractToolError(mcpResult) {
  const content = mcpResult?.result?.content;
  if (!Array.isArray(content)) return null;
  for (const item of content) {
    const text = item?.text;
    if (typeof text !== "string") continue;
    try {
      const data = JSON.parse(text);
      const ok = data?.successful ?? data?.successfull;
      if (ok === false) return String(data?.error || data?.data?.message || "tool call thất bại");
    } catch { /* text không phải JSON — bỏ qua */ }
  }
  return null;
}

function creds(opts = {}) {
  const env = loadEnv();
  return {
    key: opts.key || env.COMPOSIO_API_KEY || process.env.COMPOSIO_API_KEY || "",
    url: opts.url || env.COMPOSIO_MCP_URL || process.env.COMPOSIO_MCP_URL || "",
  };
}

async function rpc(url, key, body, signal) {
  const res = await fetch(url, {
    method: "POST", signal,
    headers: {
      "Content-Type": "application/json",
      "Accept": "application/json, text/event-stream",
      "x-api-key": key,
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) return { httpError: res.status, text };
  return { data: parseSse(text) };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Sinh 1 ảnh: initialize → notifications/initialized → tools/call (retry 429) → tải về outPath.
// Trả { ok:false, error } thay vì throw để caller xử lý từng ảnh (partial success).
export async function generateImage(prompt, outPath, opts = {}) {
  const { key, url } = creds(opts);
  if (!key || !url) return { ok: false, error: "Thiếu COMPOSIO_API_KEY / COMPOSIO_MCP_URL" };
  const signal = opts.signal;
  try {
    const init = await rpc(url, key, {
      jsonrpc: "2.0", id: 1, method: "initialize",
      params: { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "wz-gui", version: "1.0" } },
    }, signal);
    if (!init.data?.result) return { ok: false, error: `Initialize lỗi (HTTP ${init.httpError ?? "?"})` };

    try {
      await rpc(url, key, { jsonrpc: "2.0", method: "notifications/initialized", params: {} }, signal);
    } catch { /* no response expected */ }

    let lastErr = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      if (signal?.aborted) return { ok: false, error: "aborted" };
      if (attempt > 0) await sleep(2000 * 2 ** (attempt - 1)); // 2s, 4s
      const r = await rpc(url, key, {
        jsonrpc: "2.0", id: 3 + attempt, method: "tools/call",
        params: {
          name: "GEMINI_GENERATE_IMAGE",
          arguments: {
            prompt,
            aspect_ratio: opts.aspect_ratio || "4:5",
            model: opts.model || "gemini-3-pro-image-preview",
            image_size: opts.image_size || "2K",
          },
        },
      }, signal);
      if (r.httpError === 429) continue;
      if (!r.data) continue;
      if (r.data.error) {
        const msg = String(r.data.error.message || "");
        if (msg.includes("429")) continue;
        return { ok: false, error: `MCP error: ${msg}` };
      }
      const toolErr = extractToolError(r.data);
      if (toolErr) {
        // Bộ lọc an toàn chặn prompt → retry vô ích, trả lỗi rõ ràng ngay để user sửa prompt.
        if (/block|safety/i.test(toolErr))
          return { ok: false, error: `Ảnh bị bộ lọc an toàn của API chặn — hãy sửa mô tả cảnh (hoặc nhập góp ý khi Đổi ảnh khác) rồi thử lại. Chi tiết: ${toolErr}` };
        lastErr = toolErr;
        continue;
      }
      const s3 = extractS3Url(r.data);
      if (!s3) continue;
      const img = await fetch(s3, { headers: { "User-Agent": "curl/7.0" }, signal });
      if (!img.ok) continue; // s3 url hết hạn / lỗi → thử lại
      const buf = Buffer.from(await img.arrayBuffer());
      if (buf.length < 10000) continue; // s3 trả error page
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
      fs.writeFileSync(outPath, buf);
      return { ok: true, file: outPath };
    }
    return { ok: false, error: lastErr ? `Không tạo được ảnh sau 3 lần thử. Lỗi gần nhất: ${lastErr}` : "Không tạo được ảnh sau 3 lần thử" };
  } catch (e) {
    if (signal?.aborted) return { ok: false, error: "aborted" };
    return { ok: false, error: e.message };
  }
}
