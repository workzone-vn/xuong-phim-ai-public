import test from "node:test";
import assert from "node:assert/strict";
import { buildScenePrompt, composeStylePrompt, STICKMAN_STYLE, selectSceneIndices, genSceneImages } from "./stickmanImages.mjs";

test("buildScenePrompt embeds style, scene action, and aspect", () => {
  const p = buildScenePrompt({ prompt: "ngồi bên lửa trại trong hang" }, "9:16");
  assert.ok(p.includes(STICKMAN_STYLE));
  assert.match(p, /ngồi bên lửa trại trong hang/);
  assert.match(p, /9:16/);
});

test("buildScenePrompt: lang=en yêu cầu mọi chữ trong ảnh là TIẾNG ANH (dịch từ mô tả)", () => {
  const p = buildScenePrompt({ prompt: 'sếp chỉ vào bảng ghi chữ "NGÂN SÁCH"' }, "9:16", undefined, "en");
  assert.ok(p.includes("ENGLISH"));
  assert.ok(!p.includes("Absolutely NO text")); // en: cho phép chữ nhưng phải là tiếng Anh
  const pvi = buildScenePrompt({ prompt: "x" }, "9:16");
  assert.ok(pvi.includes("Absolutely NO text")); // mặc định giữ nguyên hành vi cũ
});

test("buildScenePrompt: 16:9 phải là ảnh NGANG full khung (không còn chữ vertical, cấm letterbox)", () => {
  const p = buildScenePrompt({ prompt: "x" }, "16:9");
  assert.ok(p.includes("landscape"));
  assert.ok(!p.includes("vertical"));
  assert.ok(/fill the entire/i.test(p));
  const psq = buildScenePrompt({ prompt: "x" }, "1:1");
  assert.ok(psq.includes("square"));
});

test("buildScenePrompt forbids grid and text (single clean frame)", () => {
  const p = buildScenePrompt({ prompt: "x" }, "9:16");
  assert.match(p, /NOT a grid|NO panels|NO dividing lines/i);
  assert.match(p, /NO text/i);
});

test("buildScenePrompt collapses whitespace and defaults aspect", () => {
  const p = buildScenePrompt({ prompt: "  a   b  " });
  assert.ok(!/\s{2,}/.test(p));
  assert.match(p, /9:16/); // default
});

test("composeStylePrompt: no style → STICKMAN_STYLE constant", () => {
  assert.equal(composeStylePrompt(null), STICKMAN_STYLE);
  assert.equal(composeStylePrompt({}), STICKMAN_STYLE);
});

test("composeStylePrompt: uses context + single character prompt", () => {
  const s = composeStylePrompt({ context: "hang lửa trại ấm áp", chars: [{ prompt: "gấu trúc mập" }] });
  assert.match(s, /gấu trúc mập/);
  assert.match(s, /hang lửa trại ấm áp/);
  assert.match(s, /single recurring cartoon character/i);
});

test("composeStylePrompt: numbers multiple characters", () => {
  const s = composeStylePrompt({ chars: [{ prompt: "cáo cam" }, { prompt: "thỏ trắng" }] });
  assert.match(s, /\(1\) cáo cam/);
  assert.match(s, /\(2\) thỏ trắng/);
});

test("buildScenePrompt: style replaces the fixed constant", () => {
  const style = { context: "rừng xanh", chars: [{ prompt: "cáo cam" }] };
  const out = buildScenePrompt({ prompt: "chạy nhảy" }, "9:16", style);
  assert.match(out, /cáo cam/);
  assert.match(out, /rừng xanh/);
  assert.match(out, /Scene: chạy nhảy/);
  assert.ok(!out.includes(STICKMAN_STYLE)); // constant not used when a style is given
});

test("selectSceneIndices: no indices → tất cả cảnh", () => {
  assert.deepEqual(selectSceneIndices(3), [0, 1, 2]);
  assert.deepEqual(selectSceneIndices(3, []), [0, 1, 2]);
});

test("selectSceneIndices: chỉ các cảnh chọn, khử trùng, bỏ chỉ số ngoài range", () => {
  assert.deepEqual(selectSceneIndices(5, [2, 0, 2, 9, -1]), [2, 0]); // giữ thứ tự, 9/-1 loại, 2 trùng bỏ
});

test("buildScenePrompt: kèm góp ý người dùng (feedback) khi tạo lại ảnh", () => {
  const p = buildScenePrompt({ prompt: "nhân vật đứng trên bục" }, "9:16", undefined, "vi", "đừng vẽ chữ trên nhãn");
  assert.ok(p.includes("đừng vẽ chữ trên nhãn"), "phải chứa góp ý");
  assert.ok(/correction/i.test(p), "phải đánh dấu là chỉnh sửa");
  const p0 = buildScenePrompt({ prompt: "nhân vật đứng trên bục" }, "9:16");
  assert.ok(!/correction/i.test(p0), "không có feedback thì không thêm khối chỉnh sửa");
});

test("genSceneImages: feedback áp vào prompt của MỌI cảnh được tạo lại (hàng loạt)", async () => {
  const os = await import("node:os");
  const fs = await import("node:fs");
  const path = await import("node:path");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gsi_"));
  const calls = [];
  const genFn = async (prompt, outPath) => { calls.push(prompt); return { ok: true, file: outPath }; };
  const scenes = [{ prompt: "cảnh một" }, { prompt: "cảnh hai" }, { prompt: "cảnh ba" }];
  const { errors } = await genSceneImages({
    scenes, dir, relBase: "images/x", aspect: "9:16", key: "k", url: "u",
    indices: [0, 2], feedback: "bớt chi tiết thừa, nhân vật nhìn thẳng", genFn,
  });
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(errors.length, 0);
  assert.equal(calls.length, 2); // chỉ 2 cảnh được chọn
  for (const p of calls) assert.ok(p.includes("bớt chi tiết thừa, nhân vật nhìn thẳng"), p.slice(-120));
  // Không có feedback → prompt không chứa khối chỉnh sửa.
  calls.length = 0;
  const dir2 = fs.mkdtempSync(path.join(os.tmpdir(), "gsi2_"));
  await genSceneImages({ scenes, dir: dir2, relBase: "images/x", aspect: "9:16", key: "k", url: "u", indices: [1], genFn });
  fs.rmSync(dir2, { recursive: true, force: true });
  assert.equal(calls.length, 1);
  assert.ok(!/correction/i.test(calls[0]));
});
