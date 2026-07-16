import { test } from "node:test";
import assert from "node:assert/strict";
import { imageSize } from "./imagemeta.mjs";

test("PNG 2x3", () => {
  // PNG signature + IHDR width=2 height=3
  const b = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    Buffer.from([0, 0, 0, 13]), Buffer.from("IHDR"),
    Buffer.from([0, 0, 0, 2, 0, 0, 0, 3]),
  ]);
  assert.deepEqual(imageSize(b), { w: 2, h: 3 });
});

test("JPEG 16x8 (SOF0)", () => {
  const b = Buffer.from([
    0xff, 0xd8,                         // SOI
    0xff, 0xc0, 0x00, 0x11, 0x08,       // SOF0, len, precision
    0x00, 0x08,                         // height = 8
    0x00, 0x10,                         // width = 16
    0x03,                               // components
  ]);
  assert.deepEqual(imageSize(b), { w: 16, h: 8 });
});

test("WebP VP8X 16x8", () => {
  // RIFF signature + WEBP + VP8X chunk with width-1=15, height-1=7
  const b = Buffer.concat([
    Buffer.from("RIFF"),
    Buffer.from([0x20, 0x00, 0x00, 0x00]), // size (little-endian)
    Buffer.from("WEBP"),
    Buffer.from("VP8X"),
    Buffer.from([0x0a, 0x00, 0x00, 0x00]), // chunk size (little-endian)
    Buffer.from([0x00, 0x00, 0x00, 0x00]), // flags + reserved
    Buffer.from([0x0f, 0x00, 0x00]),       // width-1=15 (3-byte LE)
    Buffer.from([0x07, 0x00, 0x00]),       // height-1=7 (3-byte LE)
  ]);
  assert.deepEqual(imageSize(b), { w: 16, h: 8 });
});

test("không nhận dạng → null", () => {
  assert.equal(imageSize(Buffer.from("hello world xxxxxxx")), null);
});
