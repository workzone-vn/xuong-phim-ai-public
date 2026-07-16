import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanCoverHook } from "./cover.mjs";

test("cleanCoverHook: drops the hype clause after an em/en dash", () => {
  assert.equal(
    cleanCoverHook("🤖 9 Kỹ Năng AI Miễn Phí Mạnh Như Cheat Code – Bạn Phải Thử Ngay Hôm Nay!"),
    "9 Kỹ Năng AI Miễn Phí Mạnh Như Cheat Code"
  );
});

test("cleanCoverHook: never leaves an em/en dash in the result", () => {
  for (const t of ["A — B", "Ngắn – dài", "x—y—z"]) {
    assert.ok(!/[—–]/.test(cleanCoverHook(t)), `still has dash: ${t}`);
  }
});

test("cleanCoverHook: short first clause → join with middle dot, not dropped", () => {
  // first clause < 12 chars → keep both sides joined cleanly
  assert.equal(cleanCoverHook("AI – Tự động hoá"), "AI · Tự động hoá");
});

test("cleanCoverHook: strips trailing ! and ?, collapses spaces", () => {
  assert.equal(cleanCoverHook("Tiêu đề giật gân!!!"), "Tiêu đề giật gân");
  assert.equal(cleanCoverHook("Thế là xong??"), "Thế là xong");
});

test("cleanCoverHook: empty/emoji-only → Work Zone fallback", () => {
  assert.equal(cleanCoverHook(""), "Work Zone");
  assert.equal(cleanCoverHook("🤖✨"), "Work Zone");
});
