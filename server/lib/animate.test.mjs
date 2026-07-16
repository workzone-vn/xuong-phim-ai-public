import { test } from "node:test";
import assert from "node:assert/strict";
import { scenesToAnimate, animSpecFor, ANIM_BASE_PROMPT, ANIM_ENGINES, cometSecondsFor, cometSizeFor } from "./animate.mjs";

const script = (over = {}) => ({
  id: "wz_tiktok_900", aspect: "9:16", duration_sec: 20, cta_duration: 4,
  scenes: [
    { prompt: "robot đứng im", image: "images/x/1.png", t: [0, 6] },
    { prompt: "robot chạy", image: "images/x/2.png", t: [6, 16], fx: "sparkle" },
    { prompt: "chưa có ảnh", t: [16, 16.5] },
  ],
  ...over,
});

test("scenesToAnimate: chỉ cảnh có ảnh; bỏ qua cảnh đã có anim trừ khi force", () => {
  const s = script();
  assert.deepEqual(scenesToAnimate(s), [0, 1]); // cảnh 2 không có ảnh
  s.scenes[0].anim = "anim/wz_tiktok_900/scene_0.mp4";
  assert.deepEqual(scenesToAnimate(s), [1]);
  assert.deepEqual(scenesToAnimate(s, { force: true }), [0, 1]);
  assert.deepEqual(scenesToAnimate({ scenes: [] }), []);
});

test("scenesToAnimate: indices chỉ định → tạo lại đúng các cảnh đó (kể cả đã có anim), vẫn cần ảnh", () => {
  const s = script();
  s.scenes[0].anim = "anim/wz_tiktok_900/scene_0.mp4";
  assert.deepEqual(scenesToAnimate(s, { indices: [0] }), [0]);      // có anim vẫn tạo lại
  assert.deepEqual(scenesToAnimate(s, { indices: [2] }), []);       // không ảnh → loại
  assert.deepEqual(scenesToAnimate(s, { indices: [1, 0, 9] }), [0, 1]); // sort + bỏ index ảo
});

test("animSpecFor: thời lượng = cửa sổ cảnh + 1s đệm crossfade, kẹp [1..6]s", () => {
  const s = script();
  assert.equal(animSpecFor(s, 0).seconds, 6);        // 6s + 1 đệm → kẹp 6
  assert.equal(animSpecFor(s, 1).seconds, 6);        // 10s → kẹp 6
  assert.equal(animSpecFor(s, 2).seconds, 1.5);      // 0.5s + 1 đệm
  // không có t → chia đều thân video (20-4)/3 ≈ 5.33 + 1 → kẹp 6
  const noT = script({ scenes: script().scenes.map(({ t, ...sc }) => sc) });
  assert.equal(animSpecFor(noT, 0).seconds, 6);
});

test("animSpecFor: kích thước theo aspect, chia hết cho 32", () => {
  for (const [aspect, w, h] of [["9:16", 512, 896], ["16:9", 896, 512], ["1:1", 704, 704]]) {
    const spec = animSpecFor(script({ aspect }), 0);
    assert.equal(spec.width, w);
    assert.equal(spec.height, h);
    assert.equal(spec.width % 32, 0);
    assert.equal(spec.height % 32, 0);
  }
});

test("animSpecFor: prompt tiếng Anh chung + cụm fx; đường ra theo id/cảnh", () => {
  const s = script();
  const p0 = animSpecFor(s, 0);
  assert.ok(p0.prompt.startsWith(ANIM_BASE_PROMPT));
  const p1 = animSpecFor(s, 1);
  assert.ok(p1.prompt.includes("sparkle")); // fx=sparkle được dịch thành cụm chuyển động
  assert.equal(p0.outRel, "anim/wz_tiktok_900/scene_0.mp4");
  assert.equal(p1.outRel, "anim/wz_tiktok_900/scene_1.mp4");
});

test("ANIM_ENGINES: local mặc định + 4 model CometAPI có thật (id phải khớp /v1/models của CometAPI)", () => {
  const ids = ANIM_ENGINES.map((e) => e.id);
  assert.equal(ids[0], "local");
  // Đối chiếu GET /v1/models ngày 2026-07-06: doubao-seedance-2-5 KHÔNG tồn tại → model_not_found (503).
  assert.ok(!ids.includes("doubao-seedance-2-5"), "doubao-seedance-2-5 không có trên CometAPI");
  for (const m of ["doubao-seedance-2-0", "doubao-seedance-1-5-pro", "wan2.7", "veo3.1-fast"]) assert.ok(ids.includes(m), m);
});

test("cometSecondsFor: veo chỉ nhận 4/6/8 (làm tròn lên); seedance/wan kẹp 4..12 nguyên", () => {
  assert.equal(cometSecondsFor("veo3.1-fast", 3), 4);
  assert.equal(cometSecondsFor("veo3.1-fast", 5), 6);
  assert.equal(cometSecondsFor("veo3.1-fast", 6.5), 8);
  assert.equal(cometSecondsFor("veo3.1-fast", 12), 8);
  assert.equal(cometSecondsFor("doubao-seedance-2-0", 2), 4);
  assert.equal(cometSecondsFor("doubao-seedance-2-0", 9.4), 9);
  assert.equal(cometSecondsFor("wan2.7", 20), 12);
});

test("cometSizeFor: seedance/wan dùng ratio preset; veo dùng WxH cụ thể", () => {
  assert.equal(cometSizeFor("doubao-seedance-1-5-pro", "9:16"), "9:16");
  assert.equal(cometSizeFor("wan2.7", "16:9"), "16:9");
  assert.equal(cometSizeFor("veo3.1-fast", "9:16"), "720x1280");
  assert.equal(cometSizeFor("veo3.1-fast", "16:9"), "1280x720");
  assert.equal(cometSizeFor("veo3.1-fast", "1:1"), "960x960");
});

test("animSpecFor: maxSec tuỳ engine (remote cho clip dài hơn 6s)", () => {
  const s = script();
  s.scenes[1].t = [6, 16]; // 10s
  assert.equal(animSpecFor(s, 1).seconds, 6);                    // local cap 6
  assert.equal(animSpecFor(s, 1, { maxSec: 12 }).seconds, 11);   // remote: 10+1 đệm, cap 12
});
