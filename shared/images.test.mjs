import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveImageWindows } from "./images.mjs";

const caps = [
  { t: [0, 2] },   // 0
  { t: [2, 4] },   // 1
  { t: [4, 10] },  // 2
];
const imgs = [
  { id: "a", file: "images/x/a.png", w: 800, h: 600 },
  { id: "b", file: "images/x/b.png", w: 400, h: 400 },
];

test("trả cửa sổ theo caption, giãn tối thiểu minSec", () => {
  const out = resolveImageWindows(caps, [{ imageId: "a", captionIndex: 0 }], imgs, { minSec: 3 });
  assert.equal(out.length, 1);
  assert.equal(out[0].file, "images/x/a.png");
  assert.equal(out[0].from, 0);
  assert.equal(out[0].to, 3); // caption dài 2s < 3s → giãn tới 3s
});

test("caption đủ dài thì giữ nguyên độ dài caption", () => {
  const out = resolveImageWindows(caps, [{ imageId: "a", captionIndex: 2 }], imgs, { minSec: 3 });
  assert.deepEqual([out[0].from, out[0].to], [4, 10]);
});

test("clamp không chồng ảnh kế tiếp", () => {
  const out = resolveImageWindows(
    caps,
    [{ imageId: "a", captionIndex: 0 }, { imageId: "b", captionIndex: 1 }],
    imgs, { minSec: 3 }
  );
  assert.equal(out.length, 2);
  assert.equal(out[0].from, 0);
  assert.equal(out[0].to, 2); // bị clamp tới from của ảnh b (=2) dù minSec muốn 3
  assert.equal(out[1].from, 2);
});

test("clamp tới endSec (EndCard)", () => {
  const out = resolveImageWindows(caps, [{ imageId: "a", captionIndex: 2 }], imgs, { minSec: 3, endSec: 7 });
  assert.equal(out[0].to, 7);
});

test("bỏ spec có imageId/captionIndex không hợp lệ; input rỗng → []", () => {
  assert.deepEqual(resolveImageWindows(caps, null, imgs, {}), []);
  assert.deepEqual(resolveImageWindows(caps, [{ imageId: "zzz", captionIndex: 0 }], imgs, {}), []);
  assert.deepEqual(resolveImageWindows(caps, [{ imageId: "a", captionIndex: 9 }], imgs, {}), []);
});
