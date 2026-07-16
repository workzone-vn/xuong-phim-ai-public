import { test } from "node:test";
import assert from "node:assert/strict";
import { ASPECTS, FPS, dimsFor } from "./aspect.mjs";

test("dimsFor maps each ratio", () => {
  assert.deepEqual(dimsFor("9:16"), { width: 1080, height: 1920 });
  assert.deepEqual(dimsFor("16:9"), { width: 1920, height: 1080 });
  assert.deepEqual(dimsFor("1:1"), { width: 1080, height: 1080 });
});

test("dimsFor falls back to 9:16 for unknown", () => {
  assert.deepEqual(dimsFor("weird"), { width: 1080, height: 1920 });
});

test("FPS is 30", () => assert.equal(FPS, 30));
