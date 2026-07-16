import { test } from "node:test";
import assert from "node:assert/strict";
import { ctaDurationFromAudioSec, OUTRO_BASE_SEC, CTA_LEAD_SEC } from "./timing.mjs";

test("OUTRO_BASE_SEC is 4", () => {
  assert.equal(OUTRO_BASE_SEC, 4);
});
test("no audio → base 4s", () => {
  assert.equal(ctaDurationFromAudioSec(null), 4);
  assert.equal(ctaDurationFromAudioSec(0), 4);
});
test("CTA_LEAD_SEC is 0.5", () => {
  assert.equal(CTA_LEAD_SEC, 0.5);
});
test("short audio → still at least 4s", () => {
  assert.equal(ctaDurationFromAudioSec(2.0), 4);
});
test("long audio → lead + audio + 0.8 padding", () => {
  // 0.5 lead (khoảng lặng trước CTA) + 5.0 audio + 0.8 tail = 6.3
  assert.equal(Number(ctaDurationFromAudioSec(5.0).toFixed(2)), 6.3);
});
