import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import {
  ytdlpVenvDir, ytdlpWorks, findModernPython, ytDlpArgs, segmentsToText,
} from "./ytdlp.mjs";

test("ytdlpVenvDir nằm cạnh PIPELINE_ROOT, tách khỏi .whisper-venv", () => {
  const d = ytdlpVenvDir();
  assert.ok(path.isAbsolute(d));
  assert.equal(path.basename(d), ".ytdlp-venv");
});

test("ytDlpArgs: chọn bestaudio, không playlist, ghi ra outPath, URL đứng cuối", () => {
  const args = ytDlpArgs("https://youtu.be/abc12345678", "/tmp/x.m4a");
  assert.deepEqual(args.slice(0, 2), ["-m", "yt_dlp"]);
  assert.ok(args.includes("--no-playlist"));
  assert.ok(args.includes("-f") && args[args.indexOf("-f") + 1].startsWith("ba"));
  assert.equal(args[args.indexOf("-o") + 1], "/tmp/x.m4a");
  assert.equal(args[args.length - 1], "https://youtu.be/abc12345678");
});

test("segmentsToText ghép text các segment, bỏ đoạn rỗng, gọn khoảng trắng", () => {
  const segs = [{ text: " xin chào " }, { text: "" }, { text: "các bạn" }, {}];
  assert.equal(segmentsToText(segs), "xin chào các bạn");
  assert.equal(segmentsToText([]), "");
  assert.equal(segmentsToText(null), "");
});

test("ytdlpWorks false với python không tồn tại; findModernPython không ném lỗi", () => {
  assert.equal(ytdlpWorks("/no/such/python"), false);
  assert.equal(ytdlpWorks(""), false);
  const p = findModernPython();
  assert.ok(p === null || typeof p === "string");
});
