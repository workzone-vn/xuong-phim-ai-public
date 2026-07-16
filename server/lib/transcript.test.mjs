import test from "node:test";
import assert from "node:assert/strict";
import { detectSource, youtubeId, parseTimedTextXml, parseJson3, parseVtt } from "./transcript.mjs";

test("detectSource", () => {
  assert.equal(detectSource("https://www.youtube.com/watch?v=abc"), "youtube");
  assert.equal(detectSource("https://youtu.be/abcdefghijk"), "youtube");
  assert.equal(detectSource("https://www.tiktok.com/@x/video/123"), "tiktok");
  assert.equal(detectSource("https://vnexpress.net/bai-viet"), "web");
});

test("youtubeId from various URL shapes", () => {
  assert.equal(youtubeId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(youtubeId("https://youtu.be/dQw4w9WgXcQ?t=5"), "dQw4w9WgXcQ");
  assert.equal(youtubeId("https://www.youtube.com/shorts/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(youtubeId("https://example.com"), null);
});

test("parseTimedTextXml strips tags + decodes entities", () => {
  const xml = `<transcript><text start="0" dur="2">Xin ch&#224;o c&#225;c b&#7841;n</text><text start="2" dur="2">h&#244;m nay</text></transcript>`;
  assert.equal(parseTimedTextXml(xml), "Xin chào các bạn hôm nay");
});

test("parseJson3 joins segs", () => {
  const json = { events: [{ segs: [{ utf8: "Chào " }, { utf8: "bạn" }] }, { segs: [{ utf8: "nhé" }] }] };
  assert.equal(parseJson3(json), "Chào bạn nhé");
  assert.equal(parseJson3('{"events":[{"segs":[{"utf8":"a"}]}]}'), "a");
});

test("parseVtt drops timestamps/cues and dedups", () => {
  const vtt = `WEBVTT

1
00:00:00.000 --> 00:00:02.000
Ngày nào tôi cũng ngập việc

2
00:00:02.000 --> 00:00:04.000
Ngày nào tôi cũng ngập việc
Rồi tôi để AI lo hết`;
  assert.equal(parseVtt(vtt), "Ngày nào tôi cũng ngập việc Rồi tôi để AI lo hết");
});

test("composeYouTubeResult: ưu tiên phụ đề > phiên âm Whisper > mô tả (kèm note) > lỗi", async () => {
  const { composeYouTubeResult } = await import("./transcript.mjs");
  const base = { title: "T", desc: "mô tả video" };
  const a = composeYouTubeResult({ ...base, transcriptText: "phụ đề", speechText: "lời nói" });
  assert.deepEqual([a.ok, a.text, a.note], [true, "phụ đề", undefined]);
  const b = composeYouTubeResult({ ...base, speechText: "lời nói whisper" });
  assert.equal(b.ok, true);
  assert.equal(b.text, "lời nói whisper");
  assert.match(b.note, /phiên âm/i);
  const c = composeYouTubeResult({ ...base });
  assert.equal(c.ok, true);
  assert.equal(c.text, "mô tả video");
  assert.match(c.note, /mô tả/i);
  const d = composeYouTubeResult({ title: "T" });
  assert.equal(d.ok, false);
});
