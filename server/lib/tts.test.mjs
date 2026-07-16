import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { splitTextForTts, concatMp3 } from "./tts.mjs";

test("splitTextForTts: văn bản ngắn giữ nguyên 1 đoạn", () => {
  assert.deepEqual(splitTextForTts("Xin chào các bạn.", 2800), ["Xin chào các bạn."]);
  assert.deepEqual(splitTextForTts("", 2800), []);
  assert.deepEqual(splitTextForTts("   ", 2800), []);
});

test("splitTextForTts: cắt theo ranh giới câu, mỗi đoạn không vượt maxLen", () => {
  const sentence = "Trí tuệ nhân tạo đang thay đổi cách chúng ta làm việc mỗi ngày. ";
  const text = sentence.repeat(200); // ~13k ký tự
  const chunks = splitTextForTts(text, 2800);
  assert.ok(chunks.length >= 4, `cần nhiều đoạn, được ${chunks.length}`);
  for (const c of chunks) {
    assert.ok(c.length <= 2800, `đoạn dài ${c.length} > 2800`);
    assert.ok(c.trim().length > 0, "không có đoạn rỗng");
    // Cắt ở ranh giới câu → mỗi đoạn kết thúc bằng dấu kết câu.
    assert.match(c, /[.!?…]$/, `đoạn không kết thúc bằng dấu câu: "...${c.slice(-40)}"`);
  }
  // Không mất nội dung: ghép lại phải bằng văn bản gốc (sau chuẩn hoá khoảng trắng).
  const norm = (s) => s.replace(/\s+/g, " ").trim();
  assert.equal(norm(chunks.join(" ")), norm(text));
});

test("splitTextForTts: câu đơn siêu dài vẫn bị cắt (theo khoảng trắng), không vượt maxLen", () => {
  const text = ("từ ".repeat(3000)).trim(); // 1 "câu" ~12k ký tự không có dấu chấm
  const chunks = splitTextForTts(text, 2800);
  assert.ok(chunks.length >= 4);
  for (const c of chunks) assert.ok(c.length <= 2800, `đoạn dài ${c.length}`);
  const norm = (s) => s.replace(/\s+/g, " ").trim();
  assert.equal(norm(chunks.join(" ")), norm(text));
});

test("concatMp3: ghép nhiều mp3 thành một file, thời lượng ≈ tổng các phần", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ttscat_"));
  try {
    const parts = [];
    for (let i = 0; i < 3; i++) {
      const p = path.join(dir, `part${i}.mp3`);
      execFileSync("ffmpeg", ["-y", "-f", "lavfi", "-i", "anullsrc=r=32000:cl=mono",
        "-t", "1", "-b:a", "128k", "-acodec", "libmp3lame", p], { stdio: ["ignore", "ignore", "pipe"] });
      parts.push(p);
    }
    const out = path.join(dir, "out.mp3");
    concatMp3(parts, out);
    assert.ok(fs.existsSync(out));
    const dur = parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration",
      "-of", "default=noprint_wrappers=1:nokey=1", out]).toString());
    assert.ok(Math.abs(dur - 3) < 0.5, `thời lượng ${dur}s, kỳ vọng ≈3s`);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("concatMp3: một phần duy nhất thì copy thẳng", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ttscat1_"));
  try {
    const p = path.join(dir, "only.mp3");
    execFileSync("ffmpeg", ["-y", "-f", "lavfi", "-i", "anullsrc=r=32000:cl=mono",
      "-t", "1", "-acodec", "libmp3lame", p], { stdio: ["ignore", "ignore", "pipe"] });
    const out = path.join(dir, "out.mp3");
    concatMp3([p], out);
    assert.ok(fs.existsSync(out) && fs.statSync(out).size > 0);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
