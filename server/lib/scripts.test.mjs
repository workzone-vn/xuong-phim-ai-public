import { test } from "node:test";
import assert from "node:assert/strict";
import { nextId, remapImagePaths } from "./scripts.mjs";

test("nextId increments highest, zero-padded", () => {
  assert.equal(nextId(["wz_tiktok_001", "wz_tiktok_002"]), "wz_tiktok_003");
});
test("nextId starts at 001 when empty", () => {
  assert.equal(nextId([]), "wz_tiktok_001");
});
test("nextId ignores non-matching ids and gaps", () => {
  assert.equal(nextId(["foo", "wz_tiktok_005", "wz_tiktok_002"]), "wz_tiktok_006");
});

test("remapImagePaths rewrites images/<from>/ → images/<to>/ deeply, leaves other strings", () => {
  const src = {
    id: "wz_tiktok_040",
    title: "X",
    scenes: [{ image: "images/wz_tiktok_040/scene_1.png", prompt: "keep me" }],
    images: [{ file: "images/wz_tiktok_040/a.jpg" }],
    stations: [{ image: "images/wz_tiktok_040/s.png" }],
    note: "no image here",
  };
  const out = remapImagePaths(src, "wz_tiktok_040", "wz_tiktok_051");
  assert.equal(out.scenes[0].image, "images/wz_tiktok_051/scene_1.png");
  assert.equal(out.scenes[0].prompt, "keep me");
  assert.equal(out.images[0].file, "images/wz_tiktok_051/a.jpg");
  assert.equal(out.stations[0].image, "images/wz_tiktok_051/s.png");
  assert.equal(out.note, "no image here");
  // không đụng vào bản gốc (deep clone)
  assert.equal(src.scenes[0].image, "images/wz_tiktok_040/scene_1.png");
});

test("remapImagePaths cũng remap anim/<from>/ → anim/<to>/ (video chuyển động theo bản sao)", () => {
  const src = { scenes: [{ image: "images/wz_tiktok_040/s.png", anim: "anim/wz_tiktok_040/scene_0.mp4" }] };
  const out = remapImagePaths(src, "wz_tiktok_040", "wz_tiktok_051");
  assert.equal(out.scenes[0].anim, "anim/wz_tiktok_051/scene_0.mp4");
  assert.equal(out.scenes[0].image, "images/wz_tiktok_051/s.png");
});

test("remapImagePaths does NOT touch a different id that shares a prefix", () => {
  const out = remapImagePaths({ a: "images/wz_tiktok_04/x.png" }, "wz_tiktok_040", "wz_tiktok_051");
  assert.equal(out.a, "images/wz_tiktok_04/x.png");
});
