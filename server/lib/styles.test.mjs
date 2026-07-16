import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  seedStyles, listStyles, getStyle, createStyle, updateStyle, deleteStyle,
  duplicateStyle, addChar, updateChar, deleteChar, resolveStyle, endcardFor, styleWithChars,
} from "./styles.mjs";

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "sty-"));
const seq = () => { let n = 0; return () => `id${n++}`; };

test("seedStyles returns the 4 mockup styles; Sticky Man is builtin & first", () => {
  const s = seedStyles();
  assert.equal(s.length, 4);
  assert.equal(s[0].name, "Sticky Man");
  assert.equal(s[0].builtin, true);
  assert.ok(s.map((x) => x.name).includes("3D Character"));
  assert.ok(s.map((x) => x.name).includes("Màu nước"));
  assert.ok(s.map((x) => x.name).includes("Thú Vui Nhộn"));
});

test("first listStyles auto-seeds and persists", () => {
  const d = tmp();
  assert.equal(listStyles(d).length, 4);
  assert.ok(fs.existsSync(path.join(d, "styles.json")));
});

test("create + update + addChar + updateChar", () => {
  const d = tmp();
  const idFn = seq();
  const st = createStyle(d, { name: "Test" }, idFn);
  assert.equal(st.name, "Test");
  assert.equal(st.builtin, false);
  updateStyle(d, st.id, { context: "bối cảnh abc" });
  assert.equal(getStyle(d, st.id).context, "bối cảnh abc");
  const c = addChar(d, st.id, { name: "Nhân A" }, idFn);
  assert.equal(getStyle(d, st.id).chars.length, 1);
  updateChar(d, st.id, c.id, { prompt: "mèo vàng" });
  assert.equal(getStyle(d, st.id).chars[0].prompt, "mèo vàng");
  deleteChar(d, st.id, c.id);
  assert.equal(getStyle(d, st.id).chars.length, 0);
});

test("deleteStyle refuses builtin, allows custom", () => {
  const d = tmp();
  const builtin = listStyles(d).find((x) => x.builtin);
  assert.throws(() => deleteStyle(d, builtin.id), /builtin|không thể|mặc định/i);
  const st = createStyle(d, { name: "X" }, seq());
  deleteStyle(d, st.id);
  assert.equal(getStyle(d, st.id), null);
});

test("duplicateStyle clones as non-builtin with new ids", () => {
  const d = tmp();
  const builtin = listStyles(d).find((x) => x.builtin);
  const copy = duplicateStyle(d, builtin.id, seq());
  assert.notEqual(copy.id, builtin.id);
  assert.equal(copy.builtin, false);
  assert.match(copy.name, /copy|sao chép|\(2\)|bản/i);
});

test("resolveStyle returns the style, or a usable default for unknown id", () => {
  const d = tmp();
  const builtin = listStyles(d).find((x) => x.builtin);
  assert.equal(resolveStyle(d, builtin.id).id, builtin.id);
  const def = resolveStyle(d, "nope");
  assert.ok(def && Array.isArray(def.chars)); // falls back to default (Sticky Man)
});

test("endcardFor returns the style's endcard theme, else null (no doodle fallback)", () => {
  const d = tmp();
  const idFn = seq();
  const theme = { bg: "#111A2E", border: "#4D8DFF", text: "#fff", subtext: "rgba(255,255,255,.6)", shadow: "0 0 40px rgba(77,141,255,.35)" };
  const st = createStyle(d, { name: "Dark" }, idFn);
  updateStyle(d, st.id, { endcard: theme });
  assert.deepEqual(endcardFor(d, st.id), theme);
  // Style tồn tại nhưng không khai báo endcard → null (end-card giữ mặc định doodle).
  const plain = createStyle(d, { name: "Plain" }, idFn);
  assert.equal(endcardFor(d, plain.id), null);
  // style_id không tồn tại / không set → null.
  assert.equal(endcardFor(d, "nope"), null);
  assert.equal(endcardFor(d, undefined), null);
});

test("styleWithChars: lọc nhân vật theo lựa chọn của video (char_ids)", () => {
  const style = { id: "sty_x", name: "X", context: "ctx", chars: [
    { id: "ch_a", name: "A", prompt: "pa" },
    { id: "ch_b", name: "B", prompt: "pb" },
  ] };
  // Không phải mảng → giữ nguyên mọi nhân vật (mặc định cũ).
  assert.equal(styleWithChars(style, undefined), style);
  assert.equal(styleWithChars(style, null), style);
  // Chọn 1 → chỉ còn nhân vật đó, style gốc không bị sửa.
  const one = styleWithChars(style, ["ch_b"]);
  assert.deepEqual(one.chars.map((c) => c.id), ["ch_b"]);
  assert.equal(style.chars.length, 2);
  assert.equal(one.context, "ctx");
  // Mảng rỗng → video không có nhân vật cố định nào.
  assert.deepEqual(styleWithChars(style, []).chars, []);
  // id lạ bị bỏ qua.
  assert.deepEqual(styleWithChars(style, ["ch_a", "ch_zzz"]).chars.map((c) => c.id), ["ch_a"]);
  assert.equal(styleWithChars(null, ["ch_a"]), null);
});
