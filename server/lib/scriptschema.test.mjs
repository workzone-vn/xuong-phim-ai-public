import test from "node:test";
import assert from "node:assert/strict";
import { validateScript, parseScriptJson } from "./scriptschema.mjs";

const adOk = {
  title: "T", mode: "ad", template: "kinetic", duration_sec: 18,
  voiceover_vn: "Một câu đọc.", captions: [{ t: [0, 18], text: "x" }],
  cta_text: "CTA", cta_subtext: "sub",
};
const infoOk = {
  title: "T", mode: "informative", template: "explainer_list", duration_sec: 38,
  voiceover_vn: "Đọc.", captions: [{ t: [0, 4], text: "a" }, { t: [4, 38], text: "b" }],
  hook: { headline: "H", duration: 4 },
  sections: [{ number: 1, title: "N", bullets: ["x"], duration: 7 }],
  recap: { title: "R", duration: 5 }, cta_text: "CTA", cta_subtext: "s",
};

test("validateScript accepts valid ad and informative", () => {
  assert.equal(validateScript(adOk).ok, true);
  assert.equal(validateScript(infoOk).ok, true);
});

test("validateScript rejects missing voiceover, non-integer duration, empty captions", () => {
  assert.equal(validateScript({ ...adOk, voiceover_vn: "" }).ok, false);
  assert.equal(validateScript({ ...adOk, duration_sec: 18.5 }).ok, false);
  assert.equal(validateScript({ ...adOk, captions: [] }).ok, false);
});

test("validateScript rejects informative missing hook/sections/recap", () => {
  const { hook, ...noHook } = infoOk;
  assert.equal(validateScript(noHook).ok, false);
  assert.equal(validateScript({ ...infoOk, sections: [] }).ok, false);
});

test("validateScript rejects em-dash in voiceover", () => {
  assert.equal(validateScript({ ...adOk, voiceover_vn: "Câu một — câu hai." }).ok, false);
});

test("parseScriptJson extracts JSON from surrounding text", () => {
  const raw = "Đây là kịch bản:\n```json\n{\"a\":1,\"b\":[2,3]}\n```\nxong.";
  assert.deepEqual(parseScriptJson(raw), { a: 1, b: [2, 3] });
});

test("parseScriptJson throws on no JSON", () => {
  assert.throws(() => parseScriptJson("không có json ở đây"));
});

const stickmanOk = {
  title: "T", mode: "ad", template: "stickman", duration_sec: 18,
  voiceover_vn: "Một câu đọc.", captions: [{ t: [0, 18], text: "x" }],
  scenes: [
    { prompt: "ngồi trên giường lúc 3h sáng, kiệt sức", kicker: "3h sáng" },
    { prompt: "bừng tỉnh, mắt sáng lên khi thấy giải pháp" },
  ],
  cta_text: "CTA", cta_subtext: "sub",
};

test("validateScript accepts valid stickman", () => {
  assert.equal(validateScript(stickmanOk).ok, true);
});

test("validateScript rejects stickman without scenes", () => {
  const { scenes, ...noScenes } = stickmanOk;
  assert.equal(validateScript(noScenes).ok, false);
  assert.equal(validateScript({ ...stickmanOk, scenes: [] }).ok, false);
});

test("validateScript rejects stickman scene missing prompt", () => {
  assert.equal(validateScript({ ...stickmanOk, scenes: [{ kicker: "x" }] }).ok, false);
  assert.equal(validateScript({ ...stickmanOk, scenes: [{ prompt: "" }] }).ok, false);
});

test("validateScript rejects stickman with inconsistent t (some have t, some don't)", () => {
  const mixed = [{ prompt: "a", t: [0, 9] }, { prompt: "b" }];
  assert.equal(validateScript({ ...stickmanOk, scenes: mixed }).ok, false);
});
