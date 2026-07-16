// Độ dài tối đa mỗi caption (ký tự). Giữ ngắn ~1 dòng để phụ đề không quá dày chữ.
const MAX_CHARS = 42;

const round2 = (n) => Math.round(n * 100) / 100;

// Bỏ emoji/pictograph khỏi text (không hiện trên phụ đề, không đọc trong TTS).
export function stripEmoji(s) {
  return String(s || "").replace(/[\p{Extended_Pictographic}\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}️‍]/gu, " ");
}
const cleanText = (s) =>
  stripEmoji(s)
    .replace(/\s+/g, " ")
    .replace(/\s+([.,:;!?…)\]])/g, "$1") // bỏ khoảng trắng trước dấu câu (do gỡ emoji)
    .trim();

// Mốc thời gian TỪNG TỪ trong một cụm (cho hiệu ứng karaoke), chia [start,end] theo độ dài từ.
export function wordTimings(text, start, end) {
  const ws = cleanText(text).split(/\s+/).filter(Boolean);
  if (!ws.length) return [];
  if (!(end > start)) return ws.map((w) => ({ t: [round2(start), round2(start)], text: w }));
  const total = ws.reduce((a, w) => a + w.length, 0) || 1;
  let acc = start;
  const out = [];
  for (let i = 0; i < ws.length; i++) {
    const st = round2(acc);
    acc += ((end - start) * ws[i].length) / total;
    const en = i === ws.length - 1 ? round2(end) : round2(acc);
    out.push({ t: [st, en], text: ws[i] });
  }
  return out;
}

// Tạo 1 caption kèm word-timings (karaoke).
const mkCap = (text, start, end) => ({ t: [round2(start), round2(end)], text, words: wordTimings(text, start, end) });

// Gom các từ thành cụm <= maxChars.
export function packWords(words, maxChars = MAX_CHARS) {
  const out = [];
  let buf = "";
  for (const w of words) {
    const cand = buf ? `${buf} ${w}` : w;
    if (cand.length > maxChars && buf) {
      out.push(buf);
      buf = w;
    } else {
      buf = cand;
    }
  }
  if (buf) out.push(buf);
  return out;
}

// Tách văn bản thành các cụm ngắn: theo câu trước, rồi gói từ <= MAX_CHARS.
export function splitSegments(text) {
  const clean = cleanText(text);
  if (!clean) return [];
  const sentences = clean.match(/[^.!?…]+[.!?…]*/g) || [clean];
  const out = [];
  for (const raw of sentences) {
    const s = raw.trim();
    if (!s) continue;
    out.push(...packWords(s.split(/\s+/).filter(Boolean), MAX_CHARS));
  }
  return out;
}

export function autoCaptions(voText, audioDurationSec) {
  const segments = splitSegments(voText);
  if (!segments.length || !(audioDurationSec > 0)) return [];
  const lens = segments.map((s) => s.length);
  const total = lens.reduce((a, b) => a + b, 0);
  const caps = [];
  let acc = 0;
  for (let i = 0; i < segments.length; i++) {
    const start = round2(acc);
    acc += (audioDurationSec * lens[i]) / total;
    const end = i === segments.length - 1 ? round2(audioDurationSec) : round2(acc);
    caps.push(mkCap(segments[i], start, end));
  }
  return caps;
}

// Dùng khi user sửa text caption trong UI: giữ số dòng, phân bổ lại giờ theo độ dài.
export function retimeCaptions(texts, audioDurationSec) {
  const segs = texts.map((t) => cleanText(t)).filter(Boolean);
  if (!segs.length || !(audioDurationSec > 0)) return [];
  const lens = segs.map((s) => s.length);
  const total = lens.reduce((a, b) => a + b, 0);
  const caps = [];
  let acc = 0;
  for (let i = 0; i < segs.length; i++) {
    const start = round2(acc);
    acc += (audioDurationSec * lens[i]) / total;
    const end = i === segs.length - 1 ? round2(audioDurationSec) : round2(acc);
    caps.push(mkCap(segs[i], start, end));
  }
  return caps;
}

// Sinh timeline theo "số giây mỗi màn hình": tổng thời lượng / secondsPerScreen
// → số màn N; chia kịch bản thành N cụm ~đều (theo ký tự) rồi gán thời gian theo tỉ lệ.
export function captionsByDuration(voText, audioDurationSec, secondsPerScreen = 3) {
  const clean = cleanText(voText);
  const sps = Math.max(0.8, Number(secondsPerScreen) || 3);
  if (!clean || !(audioDurationSec > 0)) return [];
  const words = clean.split(/\s+/).filter(Boolean);
  const N = Math.max(1, Math.min(words.length, Math.round(audioDurationSec / sps)));
  const perChunk = clean.length / N;
  const chunks = [];
  let buf = "";
  for (const w of words) {
    const cand = buf ? `${buf} ${w}` : w;
    if (buf && buf.length >= perChunk && chunks.length < N - 1) {
      chunks.push(buf);
      buf = w;
    } else {
      buf = cand;
    }
  }
  if (buf) chunks.push(buf);

  const total = chunks.reduce((a, c) => a + c.length, 0) || 1;
  const caps = [];
  let acc = 0;
  for (let i = 0; i < chunks.length; i++) {
    const start = round2(acc);
    acc += (audioDurationSec * chunks[i].length) / total;
    const end = i === chunks.length - 1 ? round2(audioDurationSec) : round2(acc);
    caps.push(mkCap(chunks[i], start, end));
  }
  return caps;
}

// Ưu tiên căn caption CHÍNH XÁC theo audio (Whisper forced-align); nếu lỗi/chưa cài
// Whisper thì KHÔNG nuốt lỗi im lặng — log cảnh báo rõ ràng rồi mới fallback canh giờ
// theo tỉ lệ ký tự (phụ đề/khung cảnh có thể lệch nhịp nói). align()/fallback() là thunk.
export function captionsWithAlignment({ align, fallback, log } = {}) {
  try {
    return { captions: align(), aligned: true };
  } catch (e) {
    const msg =
      `[captions] Whisper forced-align THẤT BẠI → tạm canh giờ theo tỉ lệ ký tự ` +
      `(phụ đề & khung cảnh có thể lệch nhịp nói). Cài faster-whisper + đặt PYTHON_BIN để hết lệch. ` +
      `Lý do: ${e && e.message ? e.message : e}`;
    if (typeof log === "function") log(msg);
    else console.warn(msg);
    return { captions: fallback(), aligned: false };
  }
}

// Chia một segment có sẵn mốc thời gian (vd từ Whisper) thành các caption ngắn,
// phân bổ [start,end] theo độ dài ký tự từng cụm.
export function splitTimedSegment(start, end, text) {
  const clean = cleanText(text);
  if (!clean || !(end > start)) return [];
  const chunks = packWords(clean.split(/\s+/).filter(Boolean), MAX_CHARS);
  if (!chunks.length) return [];
  const total = chunks.reduce((a, c) => a + c.length, 0) || 1;
  const dur = end - start;
  const caps = [];
  let acc = start;
  for (let i = 0; i < chunks.length; i++) {
    const st = round2(acc);
    acc += (dur * chunks[i].length) / total;
    const en = i === chunks.length - 1 ? round2(end) : round2(acc);
    caps.push(mkCap(chunks[i], st, en));
  }
  return caps;
}

// Xuất captions thành file SRT (upload phụ đề lên YouTube). Bỏ cue thiếu mốc thời gian
// hoặc dài 0s. Trả "" khi không có gì — caller tự quyết định báo lỗi.
export function captionsToSrt(captions) {
  if (!Array.isArray(captions)) return "";
  const pad = (n, w) => String(n).padStart(w, "0");
  const ts = (sec) => {
    const ms = Math.round(sec * 1000);
    const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
    const s = Math.floor((ms % 60000) / 1000), r = ms % 1000;
    return `${pad(h, 2)}:${pad(m, 2)}:${pad(s, 2)},${pad(r, 3)}`;
  };
  const cues = captions.filter((c) => Array.isArray(c?.t) && c.t.length === 2 && c.t[1] > c.t[0] && String(c.text || "").trim());
  if (!cues.length) return "";
  return cues.map((c, i) => `${i + 1}\n${ts(c.t[0])} --> ${ts(c.t[1])}\n${String(c.text).trim()}`).join("\n\n") + "\n";
}
