import { test } from "node:test";
import assert from "node:assert/strict";
import { SFX_LIBRARY, SFX_FILES, DEFAULT_TRANSITION, DEFAULT_IMPACT, isTransition, isImpact, transitionFileAt, NO_TRANSITION, VARIED_TRANSITION } from "./sfxLibrary.mjs";

test("library has transition + impact lists", () => {
  assert.ok(SFX_LIBRARY.transition.length >= 3);
  assert.ok(SFX_LIBRARY.impact.length >= 3);
});
test("SFX_FILES is the union, no duplicates", () => {
  assert.equal(new Set(SFX_FILES).size, SFX_FILES.length);
  assert.equal(SFX_FILES.length, SFX_LIBRARY.transition.length + SFX_LIBRARY.impact.length);
});
test("defaults belong to their lists", () => {
  assert.ok(isTransition(DEFAULT_TRANSITION));
  assert.ok(isImpact(DEFAULT_IMPACT));
});
test("isTransition / isImpact are exclusive", () => {
  assert.ok(!isImpact(DEFAULT_TRANSITION));
  assert.ok(!isTransition(DEFAULT_IMPACT));
});
test("transitionFileAt: none → null, varied → cycles, plain → itself/default", () => {
  assert.equal(transitionFileAt(NO_TRANSITION, 0), null);
  assert.equal(transitionFileAt(NO_TRANSITION, 5), null);
  assert.equal(transitionFileAt(VARIED_TRANSITION, 0), "sfx/whoosh-soft.mp3");
  assert.equal(transitionFileAt("sfx/pop.mp3", 3), "sfx/pop.mp3");
  assert.equal(transitionFileAt(undefined, 0), DEFAULT_TRANSITION);
});
test("every entry has file + label, file under sfx/", () => {
  for (const e of [...SFX_LIBRARY.transition, ...SFX_LIBRARY.impact]) {
    assert.match(e.file, /^sfx\/.+\.mp3$/);
    assert.ok(e.label && typeof e.label === "string");
  }
});
