import { test } from "node:test";
import assert from "node:assert/strict";
import { providerForVoice, DEFAULT_VOICE, VOICES } from "./voices.mjs";

test("providerForVoice resolves minimax and gemini", () => {
  assert.equal(providerForVoice("Vietnamese_Serene_Man"), "minimax");
  assert.equal(providerForVoice("Algenib"), "gemini");
});
test("providerForVoice defaults to gemini for unknown", () => {
  assert.equal(providerForVoice("nope"), "gemini");
});
test("DEFAULT_VOICE is a known voice", () => {
  assert.ok(VOICES.some((v) => v.id === DEFAULT_VOICE));
});
