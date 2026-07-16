import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSse, extractS3Url, extractToolError } from "./composio.mjs";

test("parseSse extracts JSON from a data: line", () => {
  const raw = 'event: message\ndata: {"jsonrpc":"2.0","id":3,"result":{"ok":true}}\n\n';
  assert.deepEqual(parseSse(raw), { jsonrpc: "2.0", id: 3, result: { ok: true } });
});

test("parseSse returns null when no data line", () => {
  assert.equal(parseSse("event: ping\n\n"), null);
});

test("extractS3Url reads nested data.image.s3url", () => {
  const result = { result: { content: [{ type: "text", text: JSON.stringify({ data: { image: { s3url: "https://s3/a.jpg" } } }) }] } };
  assert.equal(extractS3Url(result), "https://s3/a.jpg");
});

test("extractS3Url reads image.s3url", () => {
  const result = { result: { content: [{ type: "text", text: JSON.stringify({ image: { s3url: "https://s3/b.jpg" } }) }] } };
  assert.equal(extractS3Url(result), "https://s3/b.jpg");
});

test("extractS3Url falls back to regex in non-JSON text", () => {
  const result = { result: { content: [{ type: "text", text: 'noise "s3url": "https://s3/c.jpg" more' }] } };
  assert.equal(extractS3Url(result), "https://s3/c.jpg");
});

test("extractS3Url returns null when absent", () => {
  assert.equal(extractS3Url({ result: { content: [{ type: "text", text: "{}" }] } }), null);
  assert.equal(extractS3Url({}), null);
});

test("extractToolError: đọc lỗi từ payload successful:false (kể cả key sai chính tả 'successfull')", () => {
  const blocked = { result: { isError: true, content: [{ type: "text", text: JSON.stringify({ successfull: false, error: "Image generation was blocked by the API. Reason: OTHER." }) }] } };
  assert.match(extractToolError(blocked), /blocked/);
  const ok = { result: { content: [{ type: "text", text: JSON.stringify({ successful: true, data: { image: { s3url: "https://s3/x.jpg" } } }) }] } };
  assert.equal(extractToolError(ok), null);
  assert.equal(extractToolError({}), null);
  assert.equal(extractToolError({ result: { content: [{ type: "text", text: "not json" }] } }), null);
});
