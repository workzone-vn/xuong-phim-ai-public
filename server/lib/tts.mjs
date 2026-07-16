import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { loadEnv, PIPELINE_ROOT } from "./env.mjs";
import { probeDurationSec } from "./audio.mjs";
import { providerForVoice } from "../../shared/voices.mjs";
import { stripEmoji } from "../../shared/captions.mjs";

const AUDIO_DIR = path.join(PIPELINE_ROOT, "public/audio");

function buildWav(pcmBuf, sampleRate, bitsPerSample = 16, channels = 1) {
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcmBuf.length, 4); h.write("WAVE", 8);
  h.write("fmt ", 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20);
  h.writeUInt16LE(channels, 22); h.writeUInt32LE(sampleRate, 24);
  h.writeUInt32LE(byteRate, 28); h.writeUInt16LE(blockAlign, 32);
  h.writeUInt16LE(bitsPerSample, 34); h.write("data", 36);
  h.writeUInt32LE(pcmBuf.length, 40);
  return Buffer.concat([h, pcmBuf]);
}
const parseSampleRate = (m) => { const r = /rate=(\d+)/.exec(m || ""); return r ? parseInt(r[1], 10) : 24000; };

async function callTts({ model, text, voice, apiKey }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const body = {
    contents: [{ parts: [{ text }] }],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
    },
  };
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!res.ok) return { ok: false, status: res.status, error: await res.text() };
  const json = await res.json();
  const part = json?.candidates?.[0]?.content?.parts?.[0];
  if (!part?.inlineData?.data) return { ok: false, status: 200, error: JSON.stringify(json).slice(0, 400) };
  return { ok: true, base64: part.inlineData.data, mimeType: part.inlineData.mimeType };
}

async function callMiniMax({ text, voice, apiKey, model }) {
  const res = await fetch("https://api.minimax.io/v1/t2a_v2", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model, text, stream: false,
      voice_setting: { voice_id: voice, speed: 1, vol: 1, pitch: 0 },
      audio_setting: { sample_rate: 32000, bitrate: 128000, format: "mp3", channel: 1 },
    }),
  });
  if (!res.ok) return { ok: false, status: res.status, error: await res.text() };
  const json = await res.json();
  if (json?.base_resp?.status_code !== 0)
    return { ok: false, status: json?.base_resp?.status_code ?? -1, error: json?.base_resp?.status_msg || JSON.stringify(json).slice(0, 300) };
  const hex = json?.data?.audio;
  if (!hex) return { ok: false, status: 200, error: "MiniMax: response thiếu data.audio" };
  return { ok: true, mp3Buffer: Buffer.from(hex, "hex") };
}

// MiniMax t2a_v2 giới hạn ~5000 ký tự/lần — vượt là lỗi 2013 "text too long".
// Để an toàn (kể cả tiếng Việt nhiều dấu) cắt ở 2800, ưu tiên ranh giới câu.
const MINIMAX_MAX_CHARS = 2800;

// Cắt văn bản thành các đoạn ≤ maxLen theo ranh giới câu; câu đơn quá dài thì
// cắt tiếp theo khoảng trắng. Ghép lại các đoạn phải bằng đúng văn bản gốc.
export function splitTextForTts(text, maxLen = MINIMAX_MAX_CHARS) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  if (clean.length <= maxLen) return [clean];

  const sentences = clean.match(/[^.!?…]*[.!?…]+|[^.!?…]+$/g) || [clean];
  const pieces = [];
  for (const s of sentences) {
    if (s.length <= maxLen) { pieces.push(s); continue; }
    let rest = s;
    while (rest.length > maxLen) {
      let cut = rest.lastIndexOf(" ", maxLen);
      if (cut <= 0) cut = maxLen;
      pieces.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    if (rest.trim()) pieces.push(rest);
  }

  const chunks = [];
  let cur = "";
  for (const p of pieces) {
    if (cur && (cur + p).trim().length > maxLen) { chunks.push(cur.trim()); cur = ""; }
    cur += p;
  }
  if (cur.trim()) chunks.push(cur.trim());
  return chunks;
}

// Ghép các mp3 cùng codec/bitrate (concat demuxer, copy stream — không re-encode).
export function concatMp3(parts, outPath) {
  if (parts.length === 1) { fs.copyFileSync(parts[0], outPath); return; }
  const listPath = `${outPath}.concat.txt`;
  fs.writeFileSync(listPath, parts.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"));
  try {
    execFileSync("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", listPath, "-c", "copy", outPath],
      { stdio: ["ignore", "ignore", "pipe"] });
  } finally {
    fs.rmSync(listPath, { force: true });
  }
}

// Trả { mp3Path, relPath, durationSec }. Ném Error với message tiếng Việt khi lỗi.
export async function genVO({ id, text, voice, prefix = "vo" }) {
  text = stripEmoji(text).replace(/\s+/g, " ").trim();
  if (!text) throw new Error("Kịch bản trống — không có nội dung để đọc.");
  fs.mkdirSync(AUDIO_DIR, { recursive: true });
  const mp3Path = path.join(AUDIO_DIR, `${prefix}_${id}.mp3`);
  const relPath = `audio/${prefix}_${id}.mp3`;

  if (process.env.TTS_DRY === "1") {
    const seconds = Math.max(3, Math.round(text.length / 15));
    execFileSync("ffmpeg", ["-y", "-f", "lavfi", "-i", `anullsrc=r=44100:cl=mono`,
      "-t", String(seconds), "-acodec", "libmp3lame", mp3Path], { stdio: ["ignore", "ignore", "pipe"] });
    return { mp3Path, relPath, durationSec: probeDurationSec(mp3Path) };
  }

  if (providerForVoice(voice) === "minimax") {
    const env = loadEnv();
    const apiKey = env.MINIMAX_API_KEY;
    if (!apiKey) throw new Error("Chưa cấu hình MINIMAX_API_KEY trong remotion-pipeline/.env");
    const model = env.MINIMAX_TTS_MODEL || "speech-02-hd";
    // Video dài: voiceover vượt giới hạn MiniMax → đọc từng đoạn rồi ghép mp3.
    const chunks = splitTextForTts(text);
    const partPaths = [];
    try {
      for (let i = 0; i < chunks.length; i++) {
        const r = await callMiniMax({ text: chunks[i], voice, apiKey, model });
        if (!r.ok) {
          const where = chunks.length > 1 ? ` (đoạn ${i + 1}/${chunks.length})` : "";
          throw new Error(`MiniMax TTS thất bại${where} (HTTP ${r.status}). Chi tiết: ${String(r.error).slice(0, 600)}`);
        }
        const p = chunks.length === 1 ? mp3Path : path.join(AUDIO_DIR, `${prefix}_${id}.part${i}.mp3`);
        fs.writeFileSync(p, r.mp3Buffer);
        partPaths.push(p);
      }
      if (chunks.length > 1) concatMp3(partPaths, mp3Path);
    } finally {
      for (const p of partPaths) if (p !== mp3Path) fs.rmSync(p, { force: true });
    }
    return { mp3Path, relPath, durationSec: probeDurationSec(mp3Path) };
  }

  const env = loadEnv();
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Chưa cấu hình GEMINI_API_KEY trong remotion-pipeline/.env");
  const model = env.GEMINI_TTS_MODEL || "gemini-3.1-flash-tts-preview";
  const fallback = env.GEMINI_TTS_FALLBACK_MODEL || "gemini-2.5-flash-preview-tts";
  const chosenVoice = voice || env.GEMINI_TTS_VOICE || "Algenib";

  let r = await callTts({ model, text, voice: chosenVoice, apiKey });
  if (!r.ok && fallback && fallback !== model) r = await callTts({ model: fallback, text, voice: chosenVoice, apiKey });
  if (!r.ok) {
    throw new Error(`TTS thất bại (HTTP ${r.status}). Gemini TTS preview chỉ chạy trên Paid tier. Chi tiết: ${String(r.error).slice(0, 600)}`);
  }

  const pcm = Buffer.from(r.base64, "base64");
  const wavPath = path.join(AUDIO_DIR, `${prefix}_${id}.wav`);
  fs.writeFileSync(wavPath, buildWav(pcm, parseSampleRate(r.mimeType)));
  execFileSync("ffmpeg", ["-y", "-i", wavPath, "-acodec", "libmp3lame", "-ab", "192k", "-ar", "44100", mp3Path],
    { stdio: ["ignore", "ignore", "pipe"] });
  fs.unlinkSync(wavPath);
  return { mp3Path, relPath, durationSec: probeDurationSec(mp3Path) };
}
