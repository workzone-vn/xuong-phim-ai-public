// Lấy nội dung từ link: website (readable) HOẶC phụ đề (sub) của YouTube/TikTok.
// Phần parser là thuần (test được); phần network bọc ngoài, luôn trả {ok, title?, text?, error?}.

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36";

// ── Pure helpers ─────────────────────────────────────────────────────────────
export function detectSource(url) {
  const s = String(url || "");
  if (/(?:youtube\.com|youtu\.be)/i.test(s)) return "youtube";
  if (/tiktok\.com/i.test(s)) return "tiktok";
  return "web";
}

export function youtubeId(url) {
  const s = String(url || "");
  const m =
    s.match(/[?&]v=([\w-]{11})/) ||
    s.match(/youtu\.be\/([\w-]{11})/) ||
    s.match(/\/shorts\/([\w-]{11})/) ||
    s.match(/\/embed\/([\w-]{11})/);
  return m ? m[1] : null;
}

const decodeEntities = (t) =>
  String(t)
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#([0-9]+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&nbsp;/g, " ");

const tidy = (t) => decodeEntities(t).replace(/\s+/g, " ").trim();

// YouTube timedtext XML: <text start=".." dur="..">line</text>
export function parseTimedTextXml(xml) {
  const out = [];
  const re = /<text[^>]*>([\s\S]*?)<\/text>/g;
  let m;
  while ((m = re.exec(String(xml)))) {
    const line = tidy(m[1].replace(/<[^>]+>/g, " "));
    if (line) out.push(line);
  }
  return out.join(" ").replace(/\s+/g, " ").trim();
}

// YouTube json3: { events: [ { segs: [ {utf8} ] } ] }
export function parseJson3(json) {
  let data = json;
  if (typeof json === "string") { try { data = JSON.parse(json); } catch { return ""; } }
  const events = Array.isArray(data?.events) ? data.events : [];
  const parts = [];
  for (const ev of events) {
    if (!Array.isArray(ev.segs)) continue;
    const line = ev.segs.map((sg) => sg?.utf8 || "").join("");
    const t = tidy(line);
    if (t) parts.push(t);
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}

// WebVTT (TikTok / chung): bỏ header, timestamp, số cue → còn text.
export function parseVtt(vtt) {
  const lines = String(vtt).split(/\r?\n/);
  const out = [];
  for (const raw of lines) {
    const l = raw.trim();
    if (!l) continue;
    if (/^WEBVTT/i.test(l)) continue;
    if (/^\d+$/.test(l)) continue; // cue number
    if (/-->/.test(l)) continue; // timestamp
    if (/^(NOTE|STYLE|REGION)\b/i.test(l)) continue;
    out.push(tidy(l.replace(/<[^>]+>/g, "")));
  }
  // gộp + khử lặp liên tiếp (VTT hay lặp dòng chồng)
  const dedup = [];
  for (const l of out) if (l && l !== dedup[dedup.length - 1]) dedup.push(l);
  return dedup.join(" ").replace(/\s+/g, " ").trim();
}

// ── Network ──────────────────────────────────────────────────────────────────
async function getText(url, accept = "text/html") {
  const ctrl = new AbortController();
  const to = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(url, { redirect: "follow", signal: ctrl.signal, headers: { "User-Agent": UA, Accept: accept } });
    if (!r.ok) return { ok: false, error: `HTTP ${r.status}` };
    return { ok: true, body: await r.text() };
  } catch (e) {
    return { ok: false, error: e.name === "AbortError" ? "quá thời gian (20s)" : e.message };
  } finally { clearTimeout(to); }
}

// Ghép kết quả YouTube theo thứ tự ưu tiên: phụ đề (nhanh, sẵn) → phiên âm Whisper
// (lời nói THẬT trong video) → mô tả video (fallback cuối, kèm note rõ ràng).
export function composeYouTubeResult({ title = "YouTube", transcriptText = null, speechText = null, desc = null } = {}) {
  if (transcriptText) return { ok: true, title, text: transcriptText };
  if (speechText) return { ok: true, title, text: speechText, note: "Video không có phụ đề — đã phiên âm lời nói bằng Whisper." };
  if (desc) return { ok: true, title, text: String(desc).replace(/\s+/g, " ").trim(), note: "Video không có phụ đề và không phiên âm được — dùng mô tả video." };
  return { ok: false, error: "Video này không có phụ đề (và không có mô tả) để lấy." };
}

// Lấy LỜI NÓI trong video YouTube: phụ đề qua Innertube (youtubei.js) trước; không có
// thì phiên âm audio bằng Whisper (opts.speech — tiêm từ ngoài để test được); cuối cùng
// mới rơi về mô tả video.
export async function fetchYouTubeTranscript(url, { speech = null } = {}) {
  const id = youtubeId(url);
  if (!id) return { ok: false, error: "Không đọc được ID video YouTube." };
  let Innertube, Log;
  try { ({ Innertube, Log } = await import("youtubei.js")); }
  catch { return { ok: false, error: "Thiếu thư viện youtubei.js." }; }
  try { Log.setLevel(Log.Level.NONE); } catch { /* noop */ }

  let title = "YouTube";
  let desc = "";
  // get_transcript đôi lúc trả 400 (YouTube throttle/anti-bot) → thử lại vài lần với session mới.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const yt = await Innertube.create({ lang: "en", location: "US" });
      const info = await yt.getInfo(id);
      title = info?.basic_info?.title || title;
      desc = info?.basic_info?.short_description || desc;
      let tr = await info.getTranscript();
      // ưu tiên phụ đề tiếng Việt nếu có nhiều ngôn ngữ
      const langs = tr?.languages || [];
      const vi = langs.find((l) => /viet|tiếng việt/i.test(String(l)));
      if (vi) { try { tr = await tr.selectLanguage(vi); } catch { /* giữ mặc định */ } }
      const segs = tr?.transcript?.content?.body?.initial_segments || [];
      const text = segs.map((s) => s?.snippet?.text || "").join(" ").replace(/\s+/g, " ").trim();
      if (text) return composeYouTubeResult({ title, transcriptText: text });
    } catch { /* thử lại */ }
    await new Promise((r) => setTimeout(r, 600));
  }
  // Không có phụ đề → phiên âm lời nói thật (yt-dlp + Whisper, có thể mất vài phút).
  let speechText = null;
  if (speech) { try { speechText = await speech(url); } catch (e) { console.log("[transcript] phiên âm thất bại:", e.message); } }
  return composeYouTubeResult({ title, speechText, desc });
}

// Mô tả video từ trang watch (shortDescription trong ytInitialPlayerResponse), fallback og:description.
export function extractYouTubeDescription(html) {
  const sd = String(html).match(/"shortDescription":"((?:[^"\\]|\\.)*)"/);
  if (sd) { try { const t = tidy(JSON.parse(`"${sd[1]}"`)); if (t) return t; } catch { /* noop */ } }
  const og = String(html).match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i);
  return og ? tidy(og[1]) : "";
}

export async function fetchTikTokContent(url, { speech = null } = {}) {
  const page = await getText(url);
  if (!page.ok) return { ok: false, error: `Không tải được TikTok: ${page.error}` };
  const html = page.body;
  // 1) thử tìm URL phụ đề (webvtt) trong state
  const vttUrl = html.match(/"[Uu]rl":"(https:[^"]*?\.vtt[^"]*)"/)?.[1]?.replace(/\\u002F/g, "/").replace(/\\\//g, "/");
  if (vttUrl) {
    const v = await getText(vttUrl, "text/vtt");
    if (v.ok) { const t = parseVtt(v.body); if (t) return { ok: true, title: "TikTok", text: t }; }
  }
  // 2) không có phụ đề → phiên âm lời nói thật (yt-dlp + Whisper)
  if (speech) {
    try {
      const t = await speech(url);
      if (t) return { ok: true, title: "TikTok", text: t, note: "Video không có phụ đề — đã phiên âm lời nói bằng Whisper." };
    } catch (e) { console.log("[transcript] phiên âm TikTok thất bại:", e.message); }
  }
  // 3) fallback: mô tả video (desc) trong SIGI_STATE / universal data
  const desc = html.match(/"desc":"([^"]{8,})"/)?.[1];
  if (desc) {
    const t = tidy(desc.replace(/\\n/g, " "));
    if (t) return { ok: true, title: "TikTok", text: t, note: "Không lấy được lời nói — dùng mô tả video." };
  }
  // 4) fallback cuối: og:description
  const og = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)?.[1];
  if (og) return { ok: true, title: "TikTok", text: tidy(og), note: "Không lấy được lời nói — dùng mô tả video." };
  return { ok: false, error: "Không trích được phụ đề/nội dung TikTok." };
}

// Dispatcher: trả {ok, source, title?, text?, error?}. 'web' → caller tự xử lý (readable).
// opts.speech = async (url) => text — phiên âm lời nói khi không có phụ đề (tiêm từ server).
export async function fetchTranscript(url, opts = {}) {
  const source = detectSource(url);
  if (source === "youtube") return { source, ...(await fetchYouTubeTranscript(url, opts)) };
  if (source === "tiktok") return { source, ...(await fetchTikTokContent(url, opts)) };
  return { source, ok: false, error: "web" };
}
