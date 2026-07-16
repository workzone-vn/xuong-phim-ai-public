import { spawnSync } from "node:child_process";
import path from "node:path";
import { loadEnv, PIPELINE_ROOT } from "./env.mjs";
import { ensureWhisperPython } from "./whisper-setup.mjs";
import { splitTimedSegment, stripEmoji } from "../../shared/captions.mjs";

const round2 = (n) => Math.round(n * 100) / 100;

// Chạy faster-whisper, trả { segments, words, duration } (word-level timestamps).
// ensureWhisperPython: dùng PYTHON_BIN nếu chạy được, không thì TỰ CÀI venv+faster-whisper
// lần đầu (auto-provision) thay vì để forced-align fail → lệch phụ đề.
function runWhisper(audioPath, lang = "vi") {
  const env = loadEnv();
  const py = ensureWhisperPython();
  const model = env.WHISPER_MODEL || "base";
  const script = path.join(PIPELINE_ROOT, "scripts", "whisper_transcribe.py");
  const r = spawnSync(py, [script, audioPath, lang, model], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw new Error(`Không chạy được "${py}" (cần Python 3 + faster-whisper): ${r.error.message}`);
  if (r.status !== 0) {
    const errOut = (r.stderr || "").trim();
    let msg = errOut;
    try { const j = JSON.parse(errOut.split("\n").pop()); if (j.error) msg = j.error; } catch { /* keep raw */ }
    throw new Error(`Whisper thất bại: ${msg || "lỗi không rõ"}`);
  }
  try { return JSON.parse((r.stdout || "").trim().split("\n").pop()); }
  catch { throw new Error("Whisper: không đọc được kết quả JSON từ script Python"); }
}

// Gom các từ (mốc thời gian THẬT) thành màn ~secondsPerScreen, kèm word-timings (karaoke).
function groupTimedWords(items, secondsPerScreen, maxChars) {
  const caps = [];
  let cur = null;
  let words = [];
  const wt = (w) => ({ t: [round2(w.start), round2(w.end)], text: w.text });
  for (const w of items) {
    if (!w.text) continue;
    if (!cur) { cur = { start: w.start, end: w.end, text: w.text }; words = [wt(w)]; continue; }
    const nextText = `${cur.text} ${w.text}`;
    if (w.end - cur.start > secondsPerScreen || nextText.length > maxChars) {
      caps.push({ t: [round2(cur.start), round2(cur.end)], text: cur.text, words });
      cur = { start: w.start, end: w.end, text: w.text };
      words = [wt(w)];
    } else {
      cur.text = nextText;
      cur.end = w.end;
      words.push(wt(w));
    }
  }
  if (cur) caps.push({ t: [round2(cur.start), round2(cur.end)], text: cur.text, words });
  return caps;
}

// Forced alignment: GIỮ text gốc (đúng chính tả), gán mốc thời gian từ Whisper words
// theo ánh xạ tỉ lệ chỉ số từ → bám nhịp nói thật (ngắt/nghỉ) mà không sai chữ.
function forcedAlign(originalText, whisperWords, secondsPerScreen, maxChars, totalDur) {
  const ow = originalText.split(/\s+/).filter(Boolean);
  const ww = whisperWords.filter((w) => w.end > w.start);
  if (!ow.length) return [];
  const start = ww.length ? ww[0].start : 0;
  const times = ow.map((_, i) => {
    if (!ww.length) return start + (i / ow.length) * (totalDur - start);
    const j = Math.min(ww.length - 1, Math.floor((i / ow.length) * ww.length));
    return ww[j].start;
  });
  for (let i = 1; i < times.length; i++) if (times[i] < times[i - 1]) times[i] = times[i - 1];
  const wend = (i) => (i + 1 < ow.length ? times[i + 1] : totalDur);

  const caps = [];
  let gi = 0;
  for (let i = 1; i <= ow.length; i++) {
    const closing = i === ow.length;
    const segText = ow.slice(gi, i).join(" ");
    const exceeds = !closing && (times[i] - times[gi] > secondsPerScreen || segText.length + 1 + ow[i].length > maxChars);
    if (closing || exceeds) {
      const words = [];
      for (let k = gi; k < i; k++) words.push({ t: [round2(times[k]), round2(wend(k))], text: ow[k] });
      caps.push({ t: [round2(times[gi]), round2(wend(i - 1))], text: segText, words });
      gi = i;
    }
  }
  return caps;
}

// Căn caption theo audio thật. Có originalText → forced-align (giữ chữ gốc);
// không có → dùng luôn phiên âm Whisper.
export function alignCaptions(audioPath, { originalText = "", secondsPerScreen = 3, lang = "vi", maxChars = 50 } = {}) {
  const data = runWhisper(audioPath, lang);
  const words = data.words || [];
  const dur = data.duration || (words.length ? words[words.length - 1].end : 0);
  const ot = stripEmoji(originalText).replace(/\s+/g, " ").trim();

  let captions;
  if (ot && words.length) {
    captions = forcedAlign(ot, words, secondsPerScreen, maxChars, dur);
  } else if (words.length) {
    captions = groupTimedWords(words, secondsPerScreen, maxChars);
  } else {
    captions = (data.segments || []).filter((s) => s.text && s.end > s.start).flatMap((s) => splitTimedSegment(s.start, s.end, s.text));
  }
  if (!captions.length) throw new Error("Whisper không nhận diện được lời nói nào trong audio.");
  return { captions, durationSec: dur || captions[captions.length - 1].t[1] };
}

// Tương thích cũ (upload voice không có text gốc): phiên âm Whisper.
export function transcribeToCaptions(audioPath, lang = "vi") {
  return alignCaptions(audioPath, { secondsPerScreen: 3, lang });
}
