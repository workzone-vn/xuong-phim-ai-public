import { test } from "node:test";
import assert from "node:assert/strict";
import { transitionFrames, SFX_MODES } from "./sfx.mjs";

const caps = [
  { t: [0, 2], text: "a" },
  { t: [2, 4], text: "b" },
  { t: [4, 6.4], text: "c" },
];
const specs = [{ motif: "spark", accent: "cyan" }, { motif: "spark", accent: "cyan" }, { motif: "money", accent: "gold" }];

test("SFX_MODES lists the modes", () => {
  assert.deepEqual(SFX_MODES, ["off", "every", "scene", "sparse", "key", "auto"]);
});
test("auto → uses Claude-chosen beats (caption indices) at their start frames", () => {
  assert.deepEqual(transitionFrames(caps, specs, "auto", 30, [0, 2]), [0, 120]);
});
test("auto → no valid beats falls back to the sparse pattern (audible SFX by default)", () => {
  // No beats yet (or all out-of-range) → behaves like "sparse", not a single whoosh.
  const sparse = transitionFrames(caps, specs, "sparse", 30);
  assert.deepEqual(transitionFrames(caps, specs, "auto", 30, undefined), sparse);
  assert.deepEqual(transitionFrames(caps, specs, "auto", 30, [5, -1]), sparse);
  assert.ok(sparse.length >= 1);
});
test("off → no frames", () => {
  assert.deepEqual(transitionFrames(caps, specs, "off", 30), []);
});
test("every → one frame per caption at rounded start", () => {
  assert.deepEqual(transitionFrames(caps, specs, "every", 30), [0, 60, 120]);
});
test("scene → only where motif/accent changes (+ index 0)", () => {
  assert.deepEqual(transitionFrames(caps, specs, "scene", 30), [0, 120]);
});
test("scene without sceneSpecs behaves like every", () => {
  assert.deepEqual(transitionFrames(caps, undefined, "scene", 30), [0, 60, 120]);
});
test("key → only the first caption frame", () => {
  assert.deepEqual(transitionFrames(caps, specs, "key", 30), [0]);
});
test("sparse → enforces a minimum ~4s gap between whooshes", () => {
  const dense = Array.from({ length: 10 }, (_, i) => ({ t: [i, i + 1] }));
  const out = transitionFrames(dense, undefined, "sparse", 30);
  assert.deepEqual(out, [0, 120, 240]);
  for (let i = 1; i < out.length; i++) assert.ok(out[i] - out[i - 1] >= 120);
});
test("empty captions → []", () => {
  assert.deepEqual(transitionFrames([], specs, "every", 30), []);
  assert.deepEqual(transitionFrames(undefined, specs, "key", 30), []);
});
test("output is ascending, de-duplicated integers", () => {
  const dup = [{ t: [1, 2] }, { t: [1.0, 3] }];
  assert.deepEqual(transitionFrames(dup, undefined, "every", 30), [30]);
});
