import test from "node:test";
import assert from "node:assert/strict";
import { fallbackThumbHook, parseThumbHook, buildThumbHookPrompt, buildThumbImagePrompt } from "./thumbnail.mjs";

test("fallbackThumbHook: rút tiêu đề còn ≤4 từ, IN HOA, bỏ emoji/dấu câu thừa", () => {
  assert.equal(fallbackThumbHook("Anthropic's 90-Minute Government AI Shutdown Order"), "ANTHROPIC'S 90-MINUTE GOVERNMENT AI");
  assert.equal(fallbackThumbHook("Vì sao AI nguy hiểm?"), "VÌ SAO AI NGUY");
  assert.equal(fallbackThumbHook("Ngắn 🎬"), "NGẮN");
  assert.equal(fallbackThumbHook(""), "WORK ZONE");
});

test("parseThumbHook: lấy hook từ JSON của Claude, kẹp ≤4 từ, fallback khi hỏng", () => {
  assert.equal(parseThumbHook('{"hook":"90 MINUTES TO SHUTDOWN"}', "FB"), "90 MINUTES TO SHUTDOWN");
  // Kẹp 4 từ + in hoa
  assert.equal(parseThumbHook('{"hook":"chính phủ ra lệnh tắt AI ngay"}', "FB"), "CHÍNH PHỦ RA LỆNH");
  // Có chữ thừa quanh JSON vẫn parse được
  assert.equal(parseThumbHook('Đây là kết quả: {"hook":"AI BỊ TẮT"} xong', "FB"), "AI BỊ TẮT");
  // Hỏng → fallback
  assert.equal(parseThumbHook("không phải json", "FB"), "FB");
  assert.equal(parseThumbHook('{"hook":""}', "FB"), "FB");
});

test("buildThumbHookPrompt: đúng ngôn ngữ, yêu cầu 2-4 từ, trả JSON, không lặp nguyên văn tiêu đề", () => {
  const vi = buildThumbHookPrompt("Tiêu đề X", "nội dung...", "vi");
  assert.match(vi, /2.4 từ|2-4 từ/i);
  assert.match(vi, /tiếng Việt/i);
  assert.match(vi, /JSON/);
  assert.ok(vi.includes("Tiêu đề X"));
  const en = buildThumbHookPrompt("Title Y", "content...", "en");
  assert.match(en, /TIẾNG ANH|English/i);
});

test("buildThumbImagePrompt: chuẩn thumbnail YouTube — 1 nhân vật biểu cảm mạnh, 16:9, KHÔNG chữ, nền gọn", () => {
  const style = { context: "dark 3D tech world", chars: [{ id: "a", name: "Robo", prompt: "a cute orange robot" }] };
  const p = buildThumbImagePrompt({ title: "AI Shutdown", scene: { prompt: "nhân vật kéo cần tắt AI" }, style, lang: "vi" });
  assert.match(p, /16:9/);
  assert.match(p, /NO text|no words/i);              // chữ để lớp Remotion vẽ, ảnh AI phải sạch chữ
  assert.match(p, /exaggerated|shocked|expressive/i); // biểu cảm mạnh (+20-30% CTR)
  assert.match(p, /close-up|large in frame/i);        // chủ thể to, đọc được ở cỡ mobile
  assert.match(p, /single|ONE/i);                     // 1 tiêu điểm, tối giản
  assert.ok(p.includes("a cute orange robot"));       // giữ đúng nhân vật của style
  assert.ok(p.includes("nhân vật kéo cần tắt AI"));   // bám nội dung cảnh
  // Chủ thể phải né 1/3 trái (chỗ đặt chữ) — prompt phải dặn bố cục lệch phải.
  assert.match(p, /right/i);
});
