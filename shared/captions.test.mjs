import { test } from "node:test";
import assert from "node:assert/strict";
import { splitSegments, autoCaptions, retimeCaptions, captionsWithAlignment, captionsToSrt } from "./captions.mjs";

test("splitSegments breaks on sentence punctuation", () => {
  assert.deepEqual(splitSegments("Câu một. Câu hai! Câu ba?"), [
    "Câu một.",
    "Câu hai!",
    "Câu ba?",
  ]);
});

test("splitSegments breaks a long sentence at commas", () => {
  const long =
    "Tự research lead, cá nhân hoá email, log CRM, theo dõi đối thủ và thị trường, gửi báo cáo daily vào Slack mỗi sáng.";
  const segs = splitSegments(long);
  assert.ok(segs.length >= 2, "should split long sentence");
  assert.ok(segs.every((s) => s.length <= 90), "each segment <= 90 chars");
});

test("splitSegments collapses whitespace and ignores empties", () => {
  assert.deepEqual(splitSegments("  A.   B.  "), ["A.", "B."]);
  assert.deepEqual(splitSegments("   "), []);
});

test("autoCaptions distributes time proportionally and ends exactly at duration", () => {
  const caps = autoCaptions("AA. BBBB.", 10);
  assert.equal(caps.length, 2);
  assert.equal(caps[0].t[0], 0);
  assert.equal(caps[caps.length - 1].t[1], 10);
  assert.equal(caps[0].t[1], caps[1].t[0]);
});

test("autoCaptions handles empty text", () => {
  assert.deepEqual(autoCaptions("", 10), []);
});

test("retimeCaptions distributes time over given texts and filters empties", () => {
  const caps = retimeCaptions(["AA", "  ", "BBBB"], 10);
  assert.equal(caps.length, 2);
  assert.equal(caps[0].t[0], 0);
  assert.equal(caps[0].t[1], caps[1].t[0]);
  assert.equal(caps[caps.length - 1].t[1], 10);
});

test("retimeCaptions handles empty input and non-positive duration", () => {
  assert.deepEqual(retimeCaptions([], 10), []);
  assert.deepEqual(retimeCaptions(["AA"], 0), []);
});

test("captionsWithAlignment uses Whisper result when align succeeds (no warning)", () => {
  let logged = null;
  const r = captionsWithAlignment({
    align: () => [{ t: [0, 1], text: "ok" }],
    fallback: () => { throw new Error("fallback must not run"); },
    log: (m) => { logged = m; },
  });
  assert.equal(r.aligned, true);
  assert.deepEqual(r.captions, [{ t: [0, 1], text: "ok" }]);
  assert.equal(logged, null, "no warning when alignment works");
});

test("captionsWithAlignment falls back LOUDLY when Whisper throws (regression: was silent catch{})", () => {
  let logged = null;
  const r = captionsWithAlignment({
    align: () => { throw new Error("faster-whisper chưa được cài"); },
    fallback: () => [{ t: [0, 2], text: "đỡ" }],
    log: (m) => { logged = m; },
  });
  assert.equal(r.aligned, false);
  assert.deepEqual(r.captions, [{ t: [0, 2], text: "đỡ" }]);
  assert.ok(logged && /Whisper/.test(logged), "must log a Whisper warning, not swallow it");
  assert.ok(/faster-whisper chưa được cài/.test(logged), "warning must include the underlying reason");
});

test("captionsToSrt: xuất chuẩn SRT (index, HH:MM:SS,mmm --> , dòng trống giữa các cue)", () => {
  const srt = captionsToSrt([
    { t: [0, 3.1], text: "Ngày 12 tháng 6 năm 2026," },
    { t: [3.1, 6.28], text: "chính phủ Mỹ ra lệnh." },
    { t: [3661.5, 3663.075], text: "Hết giờ." }, // > 1 tiếng → giờ phải nhảy 01
  ]);
  const blocks = srt.trimEnd().split("\n\n");
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0], "1\n00:00:00,000 --> 00:00:03,100\nNgày 12 tháng 6 năm 2026,");
  assert.equal(blocks[1], "2\n00:00:03,100 --> 00:00:06,280\nchính phủ Mỹ ra lệnh.");
  assert.equal(blocks[2], "3\n01:01:01,500 --> 01:01:03,075\nHết giờ.");
  assert.ok(srt.endsWith("\n")); // file kết thúc bằng newline
});

test("captionsToSrt: rỗng/thiếu dữ liệu → chuỗi rỗng, bỏ cue không hợp lệ", () => {
  assert.equal(captionsToSrt([]), "");
  assert.equal(captionsToSrt(null), "");
  const srt = captionsToSrt([{ t: [0, 1], text: "ok" }, { text: "thiếu t" }, { t: [2, 2], text: "dài 0s" }]);
  assert.equal(srt.split("\n\n").length, 1);
  assert.match(srt, /ok/);
  assert.ok(!/thiếu t|dài 0s/.test(srt));
});
