import { test } from "node:test";
import assert from "node:assert/strict";
import { applyVariety, MOTIFS, ACCENTS, BG_PATTERNS, parseImagePlacements, parseImagePromptPlan, normalizeStations, buildScenePlanPrompt, buildScenesFromPlan, buildTopicScriptPrompt, tidyScript, buildSocialPrompt, chaptersFromScenes, retitleChapters } from "./director.mjs";

test("normalizeStations: hero + compare shapes, strips emoji, cycles accents", () => {
  const out = normalizeStations([
    { card: "hero", kicker: "Mở đầu", title: "🤖 CHỦ ĐỀ", subtitle: "Bắt đầu", accent: "cyan" },
    { card: "compare", kicker: "So sánh", title: "A vs B", left: { label: "Cũ", text: "x" }, right: { label: "Mới", text: "y" }, accent: "cyan" },
    { card: "weird", title: "Kết" },
  ]);
  assert.equal(out.length, 3);
  assert.equal(out[0].card, "hero");
  assert.equal(out[0].title, "CHỦ ĐỀ"); // emoji stripped
  assert.equal(out[1].card, "compare");
  assert.deepEqual(Object.keys(out[1].left), ["label", "text"]);
  assert.notEqual(out[1].accent, out[0].accent); // no two consecutive equal
  assert.equal(out[2].card, "hero"); // unknown card → hero
  for (const s of out) assert.ok(["cyan", "gold", "purple", "green", "orange"].includes(s.accent));
  for (const s of out) assert.equal(s.caps, undefined); // no N → no caption range
});

test("normalizeStations with N: attaches contiguous caps covering 0..N-1", () => {
  const out = normalizeStations(
    [
      { card: "hero", title: "Mở đầu", from: 1, to: 3 },
      { card: "compare", title: "Ý chính", from: 4, to: 8 },
      { card: "hero", title: "Chốt", from: 9, to: 12 },
    ],
    12
  );
  assert.deepEqual(out[0].caps, [0, 2]);
  assert.deepEqual(out[1].caps, [3, 7]);
  assert.deepEqual(out[2].caps, [8, 11]); // last always ends at N-1
  // contiguous, no gaps/overlap
  assert.equal(out[1].caps[0], out[0].caps[1] + 1);
  assert.equal(out[2].caps[0], out[1].caps[1] + 1);
});

test("normalizeStations with N: repairs bad/missing from-to into valid contiguous caps", () => {
  const out = normalizeStations(
    [{ card: "hero", title: "A" }, { card: "hero", title: "B", from: 99 }, { card: "hero", title: "C" }],
    9
  );
  assert.equal(out[0].caps[0], 0);
  for (let i = 1; i < out.length; i++) assert.ok(out[i].caps[0] > out[i - 1].caps[0]); // strictly increasing
  assert.equal(out[out.length - 1].caps[1], 8); // covers to N-1
});

test("MOTIFS includes the new vocabulary", () => {
  for (const m of ["chat","email","funnel","gear","target","rocket","shield","calendar","lightbulb","database","globe","search"]) {
    assert.ok(MOTIFS.includes(m), `missing ${m}`);
  }
  assert.ok(MOTIFS.length >= 22);
});
test("applyVariety assigns per-motif occurrence index as variant", () => {
  const specs = [{ motif: "ai_core", accent: "cyan" }, { motif: "ai_core", accent: "cyan" }, { motif: "money", accent: "gold" }, { motif: "ai_core", accent: "cyan" }];
  const out = applyVariety(specs);
  assert.equal(out[0].variant, 0);
  assert.equal(out[1].variant, 1);
  assert.equal(out[2].variant, 0);
  assert.equal(out[3].variant, 2);
});
test("applyVariety makes no two consecutive accents equal", () => {
  const specs = [{ motif: "a", accent: "cyan" }, { motif: "b", accent: "cyan" }, { motif: "c", accent: "cyan" }];
  const out = applyVariety(specs);
  for (let i = 1; i < out.length; i++) assert.notEqual(out[i].accent, out[i - 1].accent);
});
test("applyVariety keeps a differing accent as-is", () => {
  const out = applyVariety([{ motif: "a", accent: "cyan" }, { motif: "b", accent: "gold" }]);
  assert.equal(out[0].accent, "cyan");
  assert.equal(out[1].accent, "gold");
});
test("BG_PATTERNS has 5 distinct patterns", () => {
  assert.equal(BG_PATTERNS.length, 5);
  assert.equal(new Set(BG_PATTERNS).size, 5);
});
test("applyVariety assigns bg by index, no two consecutive equal", () => {
  const specs = Array.from({ length: 7 }, () => ({ motif: "ai_core", accent: "cyan" }));
  const out = applyVariety(specs);
  out.forEach((s, i) => assert.equal(s.bg, BG_PATTERNS[i % BG_PATTERNS.length]));
  for (let i = 1; i < out.length; i++) assert.notEqual(out[i].bg, out[i - 1].bg);
});

test("parseImagePlacements: 1-based → 0-based, lọc & khử trùng", () => {
  const imgs = [{ id: "a" }, { id: "b" }, { id: "c" }];
  const raw = `Đây là kết quả:
  [{"imageId":"a","captionIndex":1},{"imageId":"b","captionIndex":3},
   {"imageId":"c","captionIndex":99},{"imageId":"zzz","captionIndex":2},
   {"imageId":"b","captionIndex":3}]`;
  const out = parseImagePlacements(raw, imgs, 5);
  assert.deepEqual(out, [
    { imageId: "a", captionIndex: 0 },
    { imageId: "b", captionIndex: 2 },
  ]); // c: index 99 ngoài range; zzz: id lạ; b thứ 2: trùng caption → bỏ
});

test("parseImagePlacements: không có JSON → []", () => {
  assert.deepEqual(parseImagePlacements("không có gì", [{ id: "a" }], 3), []);
});

test("parseImagePlacements: 1 ảnh chỉ gán 1 lần (giữ caption đầu)", () => {
  const out = parseImagePlacements(
    '[{"imageId":"a","captionIndex":2},{"imageId":"a","captionIndex":4}]',
    [{ id: "a" }], 5
  );
  assert.deepEqual(out, [{ imageId: "a", captionIndex: 1 }]);
});

test("parseImagePromptPlan keeps valid items", () => {
  const out = 'noise [{"captionIndex":0,"prompt":"a city"},{"captionIndex":2,"prompt":"a chart"}] end';
  assert.deepEqual(parseImagePromptPlan(out, 5), [
    { captionIndex: 0, prompt: "a city" },
    { captionIndex: 2, prompt: "a chart" },
  ]);
});

test("parseImagePromptPlan drops out-of-range index, empty prompt, duplicates", () => {
  const out = '[{"captionIndex":9,"prompt":"x"},{"captionIndex":1,"prompt":"  "},{"captionIndex":0,"prompt":"ok"},{"captionIndex":0,"prompt":"dup"}]';
  assert.deepEqual(parseImagePromptPlan(out, 3), [{ captionIndex: 0, prompt: "ok" }]);
});

test("parseImagePromptPlan caps at max", () => {
  const items = Array.from({ length: 8 }, (_, i) => ({ captionIndex: i, prompt: `p${i}` }));
  const res = parseImagePromptPlan(JSON.stringify(items), 8, 6);
  assert.equal(res.length, 6);
});

test("parseImagePromptPlan returns [] on garbage", () => {
  assert.deepEqual(parseImagePromptPlan("not json", 3), []);
  assert.deepEqual(parseImagePromptPlan('{"a":1}', 3), []);
});

test("buildScenePlanPrompt lists captions and asks for scene prompts", () => {
  const p = buildScenePlanPrompt(["Câu một", "Câu hai"], "Chủ đề");
  assert.match(p, /Câu một/);
  assert.match(p, /Câu hai/);
  assert.match(p, /prompt/i);
  assert.match(p, /JSON/i);
});

test("buildScenesFromPlan derives t from caption ranges and clamps indices", () => {
  const capObjs = [{ text: "a", t: [0, 2] }, { text: "b", t: [2, 5] }, { text: "c", t: [5, 9] }];
  const arr = [{ prompt: "p1", from: 1, to: 2 }, { prompt: "p2", from: 3, to: 9 }];
  const out = buildScenesFromPlan(arr, capObjs, 8);
  assert.equal(out.length, 2);
  assert.deepEqual(out[0].t, [0, 5]);   // from 1->idx0, to 2->idx1  => [t0.start, t1.end]
  assert.deepEqual(out[1].t, [5, 9]);   // from/to clamped to last idx 2 => [t2.start, t2.end]
});

test("buildScenesFromPlan omits t entirely when captions lack timing", () => {
  const out = buildScenesFromPlan([{ prompt: "p" }], [{ text: "a" }, { text: "b" }], 8);
  assert.equal(out[0].t, undefined);
  assert.equal(out[0].prompt, "p");
});

test("tidyScript strips dot thousands-separators so TTS reads numbers correctly", () => {
  // Ca lỗi gốc: "3.200" bị Minimax đọc thành "ba phẩy hai trăm".
  assert.equal(tidyScript("kết nối hơn 3.200 công cụ"), "kết nối hơn 3200 công cụ");
  assert.equal(tidyScript("doanh thu 1.000.000 đồng mỗi tháng"), "doanh thu 1000000 đồng mỗi tháng");
  assert.equal(tidyScript("có 12.500 lượt xem"), "có 12500 lượt xem");
});

test("tidyScript does NOT touch decimals, plain numbers, or sentence boundaries", () => {
  assert.equal(tidyScript("tăng 3,5 lần"), "tăng 3,5 lần");        // dấu phẩy = thập phân VN, giữ nguyên
  assert.equal(tidyScript("năm 2026 có 50%"), "năm 2026 có 50%");   // số thường không nhóm nghìn
  assert.equal(tidyScript("dùng model. 3 connector"), "dùng model. 3 connector"); // chấm câu + số, không dính
});

test("buildTopicScriptPrompt: có sourceText → bắt bám nội dung nguồn, không bịa", () => {
  const p = buildTopicScriptPrompt("https://techcrunch.com/ai", { sourceText: "Anthropic ra mắt tính năng X hôm nay." });
  assert.ok(p.includes("Anthropic ra mắt tính năng X hôm nay."));
  assert.match(p, /CHỈ dựa trên NỘI DUNG NGUỒN/);
  assert.match(p, /KHÔNG tự bịa/);
});

test("buildTopicScriptPrompt: không ép CTA 'Đặt lịch tư vấn' vào voiceover", () => {
  for (const p of [buildTopicScriptPrompt("chủ đề AI"), buildTopicScriptPrompt("u", { sourceText: "nội dung" })]) {
    assert.ok(!p.includes("Đặt lịch tư vấn miễn phí, 30 phút Google Meet"));
    assert.ok(!p.includes("kết bằng CTA"));
    assert.match(p, /KHÔNG chèn.*(CTA|chào hàng|kêu gọi)/i);
  }
});

test("buildSocialPrompt: YouTube long-form EN — đúng ngôn ngữ + chuẩn SEO (title ≤60, keyword đầu, mô tả 2 câu đầu, hashtag 3-5, CTA subscribe)", () => {
  const p = buildSocialPrompt("the script content", "My Video", { lang: "en", platform: "youtube", format: "long" });
  assert.match(p, /TIẾNG ANH|English/i);          // toàn bộ output phải theo ngôn ngữ video
  assert.match(p, /60/);                            // title ≤60 ký tự
  assert.match(p, /40/);                            // keyword chính trong 40 ký tự đầu
  assert.match(p, /YouTube/i);
  assert.ok(!/TikTok/i.test(p), "long-form YouTube không phải prompt TikTok");
  assert.match(p, /2 câu đầu|câu đầu tiên|first/i); // keyword trong phần hiện trước Show more
  assert.match(p, /200|300/);                       // mô tả 200-300 từ
  assert.match(p, /3-5|3 đến 5/);                   // 3-5 hashtag
  assert.match(p, /subscribe|đăng ký/i);            // CTA
});

test("buildSocialPrompt: TikTok tiếng Việt giữ nguyên chuẩn cũ; YouTube short có #shorts", () => {
  const tk = buildSocialPrompt("kịch bản", "Tên video", { lang: "vi", platform: "tiktok", format: "short" });
  assert.match(tk, /TikTok/);
  assert.match(tk, /tiếng Việt/);
  const ys = buildSocialPrompt("script", "Title", { lang: "en", platform: "youtube", format: "short" });
  assert.match(ys, /#shorts/i);
});

test("chaptersFromScenes: sinh chapters YouTube từ kicker + mốc thời gian cảnh (bắt đầu 0:00, bỏ cảnh thiếu kicker)", () => {
  const scenes = [
    { kicker: "Mở đầu", t: [0, 9.2] },
    { prompt: "không kicker", t: [9.2, 15] },
    { kicker: "Bi kịch", t: [15, 75.5] },
    { kicker: "Hồi kết", t: [75.5, 130] },
  ];
  assert.equal(chaptersFromScenes(scenes), "0:00 Mở đầu\n0:15 Bi kịch\n1:15 Hồi kết");
  // >1 giờ → định dạng H:MM:SS
  assert.match(chaptersFromScenes([{ kicker: "A", t: [0, 10] }, { kicker: "B", t: [3675, 3700] }, { kicker: "C", t: [3700, 3800] }]), /1:01:15 B/);
  // <3 chapter hợp lệ → "" (YouTube yêu cầu tối thiểu 3)
  assert.equal(chaptersFromScenes([{ kicker: "A", t: [0, 10] }, { kicker: "B", t: [10, 20] }]), "");
  assert.equal(chaptersFromScenes([]), "");
  assert.equal(chaptersFromScenes(null), "");
});

test("buildSocialPrompt: YouTube long kèm chapterTitles → yêu cầu dịch chapters đúng ngôn ngữ, giữ thứ tự", () => {
  const p = buildSocialPrompt("script", "Title", { lang: "en", platform: "youtube", format: "long", chapterTitles: ["90 phút định mệnh", "phép thử đạo đức"] });
  assert.match(p, /"chapters"/);
  assert.ok(p.includes("90 phút định mệnh"));
  assert.ok(p.includes("phép thử đạo đức"));
  assert.match(p, /thứ tự|đúng thứ tự/i);
  // Không truyền chapterTitles → không đòi trường chapters.
  const p0 = buildSocialPrompt("script", "Title", { lang: "en", platform: "youtube", format: "long" });
  assert.ok(!/"chapters"/.test(p0));
});

test("retitleChapters: thay tiêu đề từng dòng giữ nguyên timestamp; lệch số lượng → giữ nguyên gốc", () => {
  const src = "0:00 90 phút định mệnh\n0:15 phép thử đạo đức\n1:15 hồi kết";
  assert.equal(
    retitleChapters(src, ["The Fateful 90 Minutes", "The Ethics Test", "The Ending"]),
    "0:00 The Fateful 90 Minutes\n0:15 The Ethics Test\n1:15 The Ending",
  );
  assert.equal(retitleChapters(src, ["chỉ một"]), src); // lệch số lượng → giữ gốc
  assert.equal(retitleChapters("", ["x"]), "");
  assert.equal(retitleChapters(src, null), src);
  // Timestamp H:MM:SS vẫn giữ đúng.
  assert.equal(retitleChapters("1:01:15 cũ", ["mới", "b", "c"]), "1:01:15 cũ"); // <3 dòng thì thôi? không — chỉ thay khi khớp số dòng
  assert.equal(retitleChapters("1:01:15 cũ", ["mới"]), "1:01:15 mới");
});
