import test from "node:test";
import assert from "node:assert/strict";
import { sceneWindows, sceneCaptionRanges } from "./scenes.mjs";

test("sceneWindows distributes evenly when no t", () => {
  const w = sceneWindows([{ prompt: "a" }, { prompt: "b" }, { prompt: "c" }], 300, 30);
  assert.deepEqual(w, [
    { startFrame: 0, endFrame: 100 },
    { startFrame: 100, endFrame: 200 },
    { startFrame: 200, endFrame: 300 },
  ]);
});

test("sceneWindows honors explicit t (seconds -> frames), clamped to body", () => {
  const w = sceneWindows([{ prompt: "a", t: [0, 6] }, { prompt: "b", t: [6, 12] }], 300, 30);
  assert.deepEqual(w, [
    { startFrame: 0, endFrame: 180 },
    { startFrame: 180, endFrame: 300 },
  ]);
});

test("sceneWindows returns [] for empty input", () => {
  assert.deepEqual(sceneWindows([], 300, 30), []);
  assert.deepEqual(sceneWindows(null, 300, 30), []);
});

test("sceneWindows clamps both bounds to [0, bodyFrames] for out-of-range t", () => {
  const w = sceneWindows([{ prompt: "a", t: [15, 20] }], 300, 30);
  assert.deepEqual(w, [{ startFrame: 300, endFrame: 300 }]);
});

test("sceneWindows extends the last scene to cover the body tail (no blank gap before end card)", () => {
  // Cảnh cuối kết ở 111.84s nhưng vùng thân dài tới ~119.7s (3591f). Phải phủ hết
  // để ảnh cảnh cuối giữ tới lúc end-card, không để nền trống (bug wz_tiktok_902).
  const w = sceneWindows([{ t: [0, 100.44] }, { t: [100.44, 111.84] }], 3591, 30);
  assert.equal(w[w.length - 1].endFrame, 3591);
});

test("sceneWindows closes an interior gap between non-overlapping scenes", () => {
  // Cảnh 1 kết ở 4s, cảnh 2 bắt đầu ở 6s → khoảng 4-6s không được phủ. Kéo dài
  // cảnh 1 tới lúc cảnh 2 bắt đầu; cảnh cuối phủ hết body.
  const w = sceneWindows([{ t: [0, 4] }, { t: [6, 10] }], 300, 30);
  assert.equal(w[0].endFrame, 180); // 6s * 30fps
  assert.equal(w[1].endFrame, 300);
});

test("sceneWindows preserves existing overlap (crossfade) between scenes", () => {
  // Cảnh chồng lấn sẵn (t2.start < t1.end) → giữ nguyên, không rút ngắn.
  const w = sceneWindows([{ t: [0, 6] }, { t: [3, 10] }], 600, 30);
  assert.equal(w[0].endFrame, 180); // 6s, không bị kéo về 3s
});

test("sceneCaptionRanges: mỗi caption vào 1 cảnh, chia sạch phủ hết", () => {
  const caps = [
    { t: [0, 2] }, { t: [2, 4] }, { t: [4, 6] }, { t: [6, 8] }, { t: [8, 10] },
  ];
  const scenes = [{ t: [0, 4] }, { t: [4, 10] }];
  const r = sceneCaptionRanges(scenes, caps);
  assert.deepEqual(r, [{ from: 0, to: 1 }, { from: 2, to: 4 }]);
});

test("sceneCaptionRanges: cảnh chồng giờ vẫn không trùng caption (theo start)", () => {
  const caps = [{ t: [0, 2] }, { t: [2, 4] }, { t: [4, 6] }];
  const scenes = [{ t: [0, 5] }, { t: [4, 6] }]; // chồng: cảnh 1 kết ở 5 > start cảnh 2 (4)
  const r = sceneCaptionRanges(scenes, caps);
  assert.deepEqual(r, [{ from: 0, to: 1 }, { from: 2, to: 2 }]); // caption 4-6 (start 4) thuộc cảnh 2
});

test("sceneCaptionRanges: cảnh cuối ôm hết caption dư khi timeline dài hơn", () => {
  const caps = [{ t: [0, 2] }, { t: [2, 4] }, { t: [4, 6] }, { t: [6, 8] }];
  const scenes = [{ t: [0, 2] }, { t: [2, 4] }]; // 2 cảnh, timeline 4 caption
  const r = sceneCaptionRanges(scenes, caps);
  assert.deepEqual(r, [{ from: 0, to: 0 }, { from: 1, to: 3 }]); // cảnh cuối ôm 2..3
});
