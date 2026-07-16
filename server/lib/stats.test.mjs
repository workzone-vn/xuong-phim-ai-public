import test from "node:test";
import assert from "node:assert/strict";
import { parseTikTokStats, parseCompactNumber } from "./stats.mjs";

test("parseCompactNumber handles plain, K, M, comma", () => {
  assert.equal(parseCompactNumber("1234"), 1234);
  assert.equal(parseCompactNumber("12.5K"), 12500);
  assert.equal(parseCompactNumber("1.2M"), 1200000);
  assert.equal(parseCompactNumber("3,456"), 3456);
  assert.equal(parseCompactNumber(""), null);
});

test("parseTikTokStats extracts counts from embedded JSON", () => {
  const html = `...{"stats":{"diggCount":8123,"shareCount":456,"commentCount":321,"playCount":98765,"collectCount":210},"video":{}}...`;
  const s = parseTikTokStats(html);
  assert.equal(s.views, 98765);
  assert.equal(s.likes, 8123);
  assert.equal(s.shares, 456);
  assert.equal(s.comments, 321);
  assert.equal(s.saves, 210);
});

test("parseTikTokStats falls back to statsV2 string counts", () => {
  const html = `..."statsV2":{"diggCount":"1200","shareCount":"88","commentCount":"45","playCount":"56000","collectCount":"12"}...`;
  const s = parseTikTokStats(html);
  assert.equal(s.views, 56000);
  assert.equal(s.saves, 12);
});

test("parseTikTokStats returns nulls when nothing found", () => {
  const s = parseTikTokStats("<html>nothing here</html>");
  assert.equal(s.views, null);
});
