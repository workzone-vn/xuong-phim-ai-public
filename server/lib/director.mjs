import { spawnSync } from "node:child_process";
import path from "node:path";
import { resolveClaudeBin, spawnPath } from "./env.mjs";
import { stripEmoji } from "../../shared/captions.mjs";
import { loadStickers } from "./stickers.mjs";
import { parseScriptJson, validateScript } from "./scriptschema.mjs";

// Bộ "từ vựng hình ảnh" Remotion biết vẽ.
export const MOTIFS = ["ai_core", "growth", "bars", "money", "clock", "documents", "people", "compare", "alert", "spark", "chat", "email", "funnel", "gear", "target", "rocket", "shield", "calendar", "lightbulb", "database", "globe", "search", "robot", "chip", "cloud", "lock", "code", "link", "layers", "star", "play", "flag", "network", "trending_down"];
export const ACCENTS = ["cyan", "gold", "green", "purple", "orange"];
export const BG_PATTERNS = ["network", "dots", "grid", "rings", "rays"];

function buildPrompt(sceneTexts) {
  const list = sceneTexts.map((t, i) => `${i + 1}. ${t}`).join("\n");
  return `Bạn là ĐẠO DIỄN HÌNH ẢNH cho video dọc TikTok của thương hiệu Work Zone (AI Growth Solutions). Phong cách: đồ hoạ vector hiện đại, nền tối, nhấn cyan.
Nhiệm vụ: với MỖI cảnh (một câu thoại), quyết hình minh hoạ ĐÚNG nội dung câu đó.
Trả về DUY NHẤT một mảng JSON (không markdown, không giải thích), độ dài bằng đúng số cảnh, mỗi phần tử:
{"headline":"<2-4 từ tiếng Việt cô đọng Ý CHÍNH của câu, được IN HOA>","motif":"<1 trong: ${MOTIFS.join(", ")}>","stat":{"value":"<số hoặc % nếu câu có, vd 60%, 5 đêm; không có thì bỏ>","label":"<≤3 từ>"} hoặc null,"accent":"<1 trong: ${ACCENTS.join(", ")}>"}
Ý nghĩa motif: ai_core=AI/tự động hoá/hệ thống/agent; growth=tăng trưởng/kết quả/hiệu quả; bars=số liệu/thống kê/báo cáo dữ liệu; money=tiền/chi phí/doanh thu/lương; clock=thời gian/tốc độ/24-7; documents=giấy tờ/hoá đơn/kế toán/báo cáo; people=nhân sự/đội ngũ/khách hàng; compare=so sánh/trước-sau; alert=vấn đề/nỗi đau/cảnh báo; spark=câu chốt/CTA/khác; chat=tin nhắn/CSKH/chat/trả lời; email=email/marketing email; funnel=phễu/lead/chuyển đổi; gear=tự động hoá/quy trình; target=mục tiêu/KPI/chính xác; rocket=tăng tốc/scale/ra mắt; shield=bảo mật/uy tín/an toàn; calendar=lịch/đặt hẹn/nhắc; lightbulb=ý tưởng/giải pháp/insight; database=dữ liệu/lưu trữ/nguồn; globe=online/thị trường/phủ sóng; search=tìm kiếm/SEO/nghiên cứu; robot=chatbot/AI agent/trợ lý ảo; chip=AI/công nghệ/xử lý/máy tính; cloud=đám mây/SaaS/lưu trữ online; lock=bảo mật/quyền riêng tư/khoá; code=lập trình/code/dev/kỹ thuật; link=tích hợp/kết nối/liên kết API; layers=hệ thống/nền tảng/nhiều lớp; star=đánh giá/chất lượng/uy tín 5 sao; play=video/media/nội dung/khoá học; flag=mục tiêu/cột mốc/bắt đầu; network=mạng lưới/kết nối/cộng đồng; trending_down=giảm chi phí/tiết kiệm/giảm.
Chọn accent đa dạng giữa các cảnh cho sinh động. headline phải khác câu gốc (cô đọng hơn).
KHÔNG dùng cùng một motif cho 2 cảnh liền kề; chọn motif sát nghĩa nhất và đa dạng hoá xuyên suốt video.
Các cảnh:
${list}`;
}

// Tăng đa dạng: variant = lần xuất hiện thứ mấy của motif (0-based) để render khác đi;
// accent không trùng accent cảnh ngay trước.
export function applyVariety(specs) {
  const seen = {};
  let prevAccent = null;
  return specs.map((s, i) => {
    const motif = s.motif || "spark";
    const variant = seen[motif] || 0;
    seen[motif] = variant + 1;
    let accent = s.accent;
    if (accent === prevAccent) {
      const ai = ACCENTS.indexOf(accent);
      accent = ACCENTS[(ai + 1) % ACCENTS.length];
    }
    prevAccent = accent;
    const bg = BG_PATTERNS[i % BG_PATTERNS.length];
    return { ...s, accent, variant, bg };
  });
}

function normalize(arr, n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const s = arr[i] || {};
    out.push({
      headline: stripEmoji(s.headline || "").replace(/\s+/g, " ").trim().slice(0, 40),
      motif: MOTIFS.includes(s.motif) ? s.motif : "spark",
      stat: s.stat && s.stat.value ? { value: String(s.stat.value).slice(0, 10), label: String(s.stat.label || "").slice(0, 20) } : null,
      accent: ACCENTS.includes(s.accent) ? s.accent : ACCENTS[i % ACCENTS.length],
    });
  }
  return applyVariety(out);
}

// tools: chuỗi --allowedTools (vd "Read") để cho phép Claude dùng công cụ (vision qua Read).
export function runClaude(prompt, { tools = null, timeout = 180000 } = {}) {
  const bin = resolveClaudeBin();
  const args = ["-p", prompt, "--output-format", "text"];
  if (tools) args.push("--allowedTools", tools);
  const r = spawnSync(bin, args, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024, timeout, env: { ...process.env, PATH: spawnPath() } });
  if (r.error) throw new Error(`Không gọi được Claude CLI ("${bin}"): ${r.error.message}`);
  if (r.status !== 0) throw new Error(`Claude lỗi: ${(r.stderr || r.stdout || "").slice(0, 200)}`);
  return (r.stdout || "").trim();
}

// Timeout cho các tác vụ VIẾT LẠI kịch bản: tỷ lệ theo độ dài (kịch bản long-form 3-4k từ
// viết lại tiếng Anh mất >3 phút — mặc định 180s của runClaude gây ETIMEDOUT). Trần 15 phút.
export function rewriteTimeoutMs(text) {
  const words = String(text || "").trim().split(/\s+/).length;
  return Math.min(900000, Math.max(180000, words * 120));
}

// Tối ưu kịch bản theo thuật toán nền tảng (cơ sở: nghiên cứu 2026 — xem
// docs/platform-algorithm-notes.md). Trả về kịch bản đã tối ưu, giữ đúng ngôn ngữ.
const PLATFORM_GUIDE = {
  tiktok:
    "Tối ưu cho THUẬT TOÁN TIKTOK (2026): watch time + completion rate chiếm ~40-50% xếp hạng; share là tín hiệu MẠNH NHẤT (rồi mới đến lưu > bình luận > thích); replay/xem lại là tín hiệu chất lượng lớn. Vì vậy:\n" +
    "- HOOK cực mạnh trong 1-2 giây đầu: câu đầu tiên phải gây tò mò/bất ngờ hoặc hứa hẹn giá trị rõ ràng. TUYỆT ĐỐI không mở bài dài dòng, không 'xin chào mình là...'.\n" +
    "- Câu NGẮN, nhịp nhanh, dồn dập, không có câu thừa — để người xem xem HẾT (mục tiêu completion ~70%).\n" +
    "- Thông tin đậm đặc, dễ khiến người xem XEM LẠI; nếu hợp lý, để câu cuối nối vòng lặp về câu đầu.\n" +
    "- Kết bằng điều đáng CHIA SẺ hoặc LƯU LẠI (một tip bất ngờ, một câu chốt đắt) và một lời kêu gọi ngắn.",
  youtube:
    "Tối ưu cho THUẬT TOÁN YOUTUBE SHORTS (2026): chỉ lượt xem hoàn thành + xem lại mới có trọng số; retention mục tiêu >80% ở 3 giây đầu, >70% trung bình. Vì vậy:\n" +
    "- 3 GIÂY ĐẦU: nêu ngay giá trị hoặc tạo tò mò mạnh, không preamble, không giới thiệu bản thân.\n" +
    "- Giữ RETENTION: mỗi câu mở một vòng tò mò dẫn tới câu sau (open loop), mạch lạc, không lan man, không đoạn thừa làm tụt giữa video.\n" +
    "- Có thể thông tin sâu hơn TikTok một chút nhưng vẫn chặt chẽ, đi thẳng vào trọng tâm.\n" +
    "- Có PAYOFF rõ ràng ở cuối để trả công người xem, khuyến khích xem lại; kết bằng lời kêu gọi nhẹ.",
  youtube_long:
    "Tối ưu cho THUẬT TOÁN YOUTUBE VIDEO DÀI (long-form, 2026). Thuật toán tối ưu: watch time + độ hài lòng = đóng góp phiên xem (session contribution) — cùng với CTR và thời lượng xem trung bình (AVD). Vì vậy:\n" +
    "- HOOK trong 15-30 GIÂY ĐẦU (đây là tín hiệu xếp hạng cốt lõi — 55% người xem rớt trong phút đầu): nêu rõ NGƯỜI XEM SẼ NHẬN ĐƯỢC GÌ và vì sao đáng xem tiếp. TUYỆT ĐỐI bỏ intro kênh, 'chào mừng quay lại kênh', logo, và đoạn tóm tắt dài — những thứ này bóp phân phối.\n" +
    "- CẤU TRÚC rõ ràng theo các phần/đoạn (như chương), mỗi phần có một mini-payoff và mở vòng tò mò dẫn sang phần sau để giữ chân xuyên suốt.\n" +
    "- Ưu tiên GIÁ TRỊ HIỆU QUẢ (satisfaction) hơn kéo dài: không lấp đầy bằng lời thừa, mỗi đoạn phải xứng thời lượng; xem hết 100% video 8 phút mạnh hơn xem 40% video 25 phút.\n" +
    "- Trả trọn lời hứa của hook (không câu view kiểu clickbait rồi hụt).\n" +
    "- KẾT bằng phần chốt thoả mãn + một 'móc' dẫn sang video/nội dung tiếp theo để tăng thời lượng phiên xem, kèm lời kêu gọi (đăng ký/xem tiếp).",
};

// Yêu cầu TÍNH XÁC THỰC — chống chính sách "inauthentic content" của YouTube (2025/2026):
// hàng nghìn kênh AI faceless bị tắt kiếm tiền vì nội dung hàng loạt, template, giọng AI đọc
// kịch bản không có góc nhìn riêng. Áp cho MỌI lần tối ưu/sinh kịch bản.
export const AUTHENTICITY_CLAUSE =
  "TÍNH XÁC THỰC (BẮT BUỘC — nếu không sẽ bị coi là 'nội dung không xác thực' và mất kiếm tiền): " +
  "KHÔNG tóm tắt hay chép lại nguồn một cách vô hồn, KHÔNG dùng câu chữ template chung chung sáo rỗng. " +
  "Kịch bản PHẢI có GÓC NHÌN/QUAN ĐIỂM riêng của người làm (nhận định, đánh giá, ví dụ hoặc trải nghiệm cụ thể), " +
  "có một lý do rõ ràng để người xem chọn video NÀY thay vì đọc thẳng nguồn gốc, và giữ giọng biên tập nhất quán.";

// Quy tắc chống "AI slop" cho kịch bản TIẾNG ANH — chưng cất từ skill stop-slop
// (Hardik Pandya, MIT — github.com/hardikpandya/stop-slop), copy thẳng vào nguồn
// để không phụ thuộc internet. Chỉ tiêm khi lang === "en".
export const STOP_SLOP_EN = `ENGLISH WRITING RULES (anti AI-slop — MANDATORY for the rewritten script):
- Cut throat-clearing openers: "Here's the thing/why/what…", "The truth is", "Let me be clear", "It turns out", "Can we talk about".
- No emphasis crutches: "Full stop", "Period", "Let that sink in", "Make no mistake", "This matters because".
- No business jargon: navigate, unpack, lean into, landscape, game-changer, double down, deep dive, circle back, moving forward.
- Kill adverbs and filler: really, just, literally, genuinely, honestly, simply, actually, truly, fundamentally; "at its core", "in today's world", "at the end of the day", "when it comes to", "the reality is".
- No formulaic contrasts: "It's not X, it's Y", "The answer isn't X. It's Y", "not just X but also Y", "X isn't the problem. Y is." State Y directly, drop the negation.
- No negative listing ("It wasn't X. It wasn't Y. It was Z.") — state Z straight away.
- No dramatic fragments ("[Noun]. That's it."), no rhetorical setups ("What if…?", "Think about it:", "Here's what I mean:").
- Active voice with a human subject; no false agency ("the data tells us", "the market rewards", "the decision emerges") — name who acts, or use "you" to put the viewer in the scene.
- Be specific: no vague declaratives ("The implications are significant", "The stakes are high"), no lazy extremes (every, always, never, nobody).
- Vary rhythm: mix sentence lengths, prefer two items over three, no em dashes, don't stack short punchy fragments.
- Trust the viewer: state facts directly, skip softening and hand-holding; if a line sounds like a pull-quote, rewrite it plainly.`;

export function optimizeForPlatform(text, platform = "tiktok", lang = "vi", format = "short", angle = "", learnings = "") {
  const src = String(text || "").trim();
  if (!src) return "";
  const key = platform === "youtube" ? (format === "long" ? "youtube_long" : "youtube") : "tiktok";
  const guide = PLATFORM_GUIDE[key] || PLATFORM_GUIDE.tiktok;
  const langLine = lang === "en"
    ? "VIẾT LẠI TOÀN BỘ BẰNG TIẾNG ANH (English), văn nói tự nhiên, thân thiện."
    : "Viết bằng tiếng Việt, văn nói tự nhiên, gần gũi.";
  // Có angle (script cũ/pipeline tự động truyền vào) thì dùng; không thì AI TỰ CHỌN —
  // người dùng không phải nhập góc nhìn, nhưng kịch bản vẫn phải có chính kiến.
  const angleLine = String(angle || "").trim()
    ? `\nGÓC NHÌN/QUAN ĐIỂM cần thể hiện xuyên suốt kịch bản: ${String(angle).trim()}`
    : `\nTỰ CHỌN MỘT GÓC NHÌN BIÊN TẬP CỤ THỂ cho chủ đề (một nhận định/quan điểm cá nhân rõ ràng: đồng tình có điều kiện, phản biện, bài học tự rút ra, kinh nghiệm thực chiến…) và thể hiện NHẤT QUÁN xuyên suốt kịch bản — như người làm video có chính kiến, không phải bản tóm tắt trung tính.`;
  const learningsBlock = String(learnings || "").trim() ? `\n${String(learnings).trim()}\n` : "";
  // Kịch bản tiếng Anh → chống AI slop (bộ quy tắc stop-slop vendored ở trên).
  const slopBlock = lang === "en" ? `\n${STOP_SLOP_EN}\n` : "";
  const prompt = `Bạn là chuyên gia viết kịch bản video, nắm rõ thuật toán nền tảng.
Nhiệm vụ: TỐI ƯU lại kịch bản lồng tiếng dưới đây để tăng khả năng lan truyền theo thuật toán, đồng thời ĐẢM BẢO TÍNH XÁC THỰC.

${guide}
${learningsBlock}${slopBlock}
${AUTHENTICITY_CLAUSE}${angleLine}

Ngôn ngữ: ${langLine}
Nguyên tắc chung:
- Giữ đúng thông điệp/ý chính; KHÔNG bịa số liệu, sự kiện mới.
- Viết số bằng CHỮ SỐ (3 tuần, 30 phút, 50%, 2026) cho phụ đề dễ đọc.
- BỎ markdown, gạch đầu dòng, emoji, ký hiệu, đường link, ngoặc kép bao ngoài.
- KHÔNG dùng dấu gạch ngang dài (— hoặc –) trong câu; ngắt bằng phẩy/chấm.
CHỈ trả về kịch bản đã tối ưu. KHÔNG giải thích, KHÔNG tiêu đề, KHÔNG lời dẫn.

Kịch bản hiện tại:
${src}`;
  return tidyScript(runClaude(prompt, { timeout: rewriteTimeoutMs(src) }));
}

// Trợ lý biên kịch nhiều lượt: đọc TOÀN BỘ cuộc trò chuyện + kịch bản hiện tại →
// cập nhật kịch bản theo yêu cầu mới nhất, vẫn giữ ý đã thống nhất ở các lượt trước.
export function chatReviseScript(script, messages, { lang = "vi", platform = "tiktok", format = "short" } = {}) {
  const src = String(script || "").trim();
  const conv = (Array.isArray(messages) ? messages : [])
    .filter((m) => m && m.text)
    .map((m) => `${m.role === "user" ? "NGƯỜI DÙNG" : "TRỢ LÝ"}: ${String(m.text).trim()}`)
    .join("\n");
  if (!src && !conv) return "";
  const langName = lang === "en" ? "TIẾNG ANH (English)" : "tiếng Việt";
  const guideKey = platform === "youtube" ? (format === "long" ? "youtube_long" : "youtube") : "tiktok";
  const target = platform === "youtube" ? (format === "long" ? "YouTube video dài" : "YouTube Shorts") : "TikTok";
  const slopBlock = lang === "en" ? `\n${STOP_SLOP_EN}\n` : "";
  const prompt = `Bạn là biên kịch voiceover video (TikTok/Reels/YouTube).
Bạn đang CÙNG NGƯỜI DÙNG chỉnh sửa MỘT kịch bản qua NHIỀU LƯỢT trò chuyện. Hãy đọc TOÀN BỘ cuộc trò chuyện để hiểu ý định tổng thể, rồi cập nhật kịch bản cho khớp yêu cầu MỚI NHẤT của người dùng, ĐỒNG THỜI giữ các thay đổi đã thống nhất ở những lượt trước.

CẤU HÌNH VIDEO (BẮT BUỘC tuân theo, bất kể người dùng nhắn bằng ngôn ngữ gì):
- NGÔN NGỮ KỊCH BẢN: ${langName} — kịch bản đầu ra PHẢI viết bằng ${langName}, kể cả khi yêu cầu chỉnh sửa được nhắn bằng ngôn ngữ khác. Chỉ đổi khi người dùng yêu cầu RÕ RÀNG đổi ngôn ngữ kịch bản.
- NỀN TẢNG ĐÍCH: ${target}.
${PLATFORM_GUIDE[guideKey] || PLATFORM_GUIDE.tiktok}${slopBlock}

KỊCH BẢN HIỆN TẠI:
${src || "(chưa có — hãy soạn mới theo yêu cầu)"}

CUỘC TRÒ CHUYỆN (từ cũ đến mới nhất):
${conv}

Nguyên tắc:
- Trả về TOÀN BỘ kịch bản mới đã hoàn chỉnh (không phải chỉ phần thay đổi).
- GIỮ NGUYÊN góc nhìn/quan điểm biên tập riêng đang có trong kịch bản (nhận định, đánh giá, trải nghiệm cá nhân) — đừng trung tính hoá thành bản tóm tắt, trừ khi người dùng yêu cầu khác.
- Giữ VĂN PHONG NÓI tự nhiên để lồng tiếng, đúng NGÔN NGỮ KỊCH BẢN đã chỉ định ở trên.
- KHÔNG bịa số liệu/sự kiện mới trừ khi người dùng yêu cầu rõ.
- BỎ markdown, gạch đầu dòng, emoji, ký hiệu, đường link, và ngoặc kép bao ngoài.
- KHÔNG dùng dấu gạch ngang dài (— hoặc –) trong câu.
CHỈ trả về kịch bản mới. KHÔNG giải thích, KHÔNG tiêu đề, KHÔNG lời dẫn.`;
  return tidyScript(runClaude(prompt, { timeout: rewriteTimeoutMs(src) }));
}

// Xem ảnh mẫu (qua Read tool) → sinh MÔ TẢ NGOẠI HÌNH nhân vật (tiếng Anh) để nạp vào
// prompt sinh ảnh. Chỉ tả nhân vật, không tả bối cảnh/hành động.
export function describeCharacterFromImage(imagePath) {
  const prompt =
    `Use the Read tool to open and look at this image file: ${imagePath}\n\n` +
    `Describe ONLY the main character's visual appearance, in ENGLISH, as one concise phrase ` +
    `(about 20-40 words) suitable as a cartoon character image-generation prompt. ` +
    `Cover: overall body shape, head/face, colors, outfit, and distinctive features. ` +
    `Do NOT describe the background, the scene, the action, the mood, or any text. ` +
    `Output ONLY the description itself — no preamble, no quotes, no markdown.`;
  return runClaude(prompt, { tools: "Read", timeout: 180000 })
    .replace(/^["'\s]+|["'\s]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Sinh nội dung đăng TikTok tối ưu (title, description, hashtag, keyword) từ kịch bản.
// Chapters YouTube từ cảnh (kicker + mốc t) — mô tả có chapters giúp video dài được đề xuất
// tốt hơn và hiện key moments trong search. YouTube yêu cầu: bắt đầu 0:00, tối thiểu 3 chapter.
export function chaptersFromScenes(scenes) {
  if (!Array.isArray(scenes)) return "";
  const ts = (sec) => {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
  };
  const rows = scenes
    .filter((sc) => sc && String(sc.kicker || "").trim() && Array.isArray(sc.t))
    .map((sc, i) => `${ts(i === 0 ? 0 : sc.t[0])} ${String(sc.kicker).trim()}`);
  if (rows.length < 3) return "";
  // Chapter đầu bắt buộc 0:00 (cảnh đầu có kicker luôn tính từ 0).
  if (!rows[0].startsWith("0:00 ")) rows[0] = `0:00 ${rows[0].replace(/^\S+\s/, "")}`;
  return rows.join("\n");
}

// Thay tiêu đề từng dòng chapter ("<timestamp> <title>") bằng bản dịch, GIỮ NGUYÊN timestamp.
// Chỉ thay khi số dòng khớp số tiêu đề mới — lệch là dấu hiệu Claude trả sai, giữ bản gốc.
export function retitleChapters(chapters, newTitles) {
  const lines = String(chapters || "").split("\n").filter(Boolean);
  if (!lines.length || !Array.isArray(newTitles) || newTitles.length !== lines.length) return chapters || "";
  return lines.map((line, i) => {
    const m = line.match(/^(\d+(?::\d{2})+)\s/);
    const t = String(newTitles[i] || "").trim();
    return m && t ? `${m[1]} ${t}` : line;
  }).join("\n");
}

// Prompt gợi ý đăng bài theo NGÔN NGỮ VIDEO + nền tảng + định dạng. Pure để test.
// YouTube long-form theo chuẩn SEO 2026: title ≤60 ký tự (keyword chính trong 40 ký tự đầu),
// description 200-300 từ với keyword ở 1-2 câu đầu (phần hiện trước "Show more"), 3-5 hashtag
// (YouTube chỉ hiện 3 cái đầu trên tiêu đề), CTA đăng ký kênh.
export function buildSocialPrompt(voiceover, title, { lang = "vi", platform = "tiktok", format = "short", chapterTitles = null } = {}) {
  const langName = lang === "en" ? "TIẾNG ANH (English)" : "tiếng Việt";
  const noDash = `TUYỆT ĐỐI không dùng dấu gạch ngang dài (— hoặc –) để chèn/ngắt ý — tách thành câu riêng hoặc dùng dấu phẩy/dấu chấm.`;
  const tail = `KHÔNG giải thích.
${noDash}
Tiêu đề video: ${title}
Kịch bản:
${voiceover}`;

  if (platform === "youtube" && format === "long") {
    const hasChapters = Array.isArray(chapterTitles) && chapterTitles.length > 0;
    const chaptersField = hasChapters
      ? `,"chapters":["<viết lại NGẮN GỌN (≤6 từ) từng mục chapter bên dưới bằng ${langName}, GIỮ ĐÚNG THỨ TỰ và ĐÚNG SỐ LƯỢNG ${chapterTitles.length} mục>"]`
      : "";
    const chaptersBlock = hasChapters ? `\nDanh sách chapter gốc (dịch/viết lại theo đúng thứ tự):\n${chapterTitles.map((t, i) => `${i + 1}. ${t}`).join("\n")}` : "";
    return `Bạn là chuyên gia YouTube SEO cho video DÀI (long-form).
Dựa trên kịch bản dưới đây, viết TITLE + DESCRIPTION tối ưu tìm kiếm và đề xuất. Trả về DUY NHẤT một JSON object (không markdown):
{"title":"<≤60 ký tự, KEYWORD CHÍNH nằm trong 40 ký tự đầu, rõ ràng + gây tò mò, không clickbait rỗng>","description":"<200-300 từ: 1-2 câu ĐẦU TIÊN phải chứa keyword chính và tóm được giá trị video (phần này hiện trước nút Show more và trong search snippet); sau đó 2-3 đoạn mô tả nội dung với từ khoá liên quan tự nhiên; kết bằng lời kêu gọi ĐĂNG KÝ KÊNH (subscribe)>","hashtags":["<3-5 hashtag, YouTube chỉ hiện 3 cái đầu phía trên tiêu đề>"],"keywords":["<8-12 từ khoá/tags cho phần tags của video>"]${chaptersField}}
TOÀN BỘ title/description/hashtags${hasChapters ? "/chapters" : ""} phải bằng ${langName} — đúng ngôn ngữ của video. ${tail}${chaptersBlock}`;
  }

  if (platform === "youtube") {
    return `Bạn là chuyên gia content YouTube Shorts.
Dựa trên kịch bản dưới đây, viết nội dung đăng Shorts TỐI ƯU. Trả về DUY NHẤT một JSON object (không markdown):
{"title":"<≤60 ký tự, keyword chính ở đầu, giật nhưng đúng nội dung>","description":"<2-3 dòng: câu đầu chứa keyword + hook, kết bằng call-to-action>","hashtags":["<3-5 hashtag, BẮT BUỘC có #shorts>"],"keywords":["<6-10 từ khoá>"]}
TOÀN BỘ nội dung phải bằng ${langName} — đúng ngôn ngữ của video. ${tail}`;
  }

  return `Bạn là chuyên gia content TikTok.
Dựa trên kịch bản video dưới đây, viết nội dung đăng TikTok TỐI ƯU để tăng tiếp cận. Trả về DUY NHẤT một JSON object (không markdown):
{"title":"<tiêu đề ngắn giật, <=80 ký tự>","description":"<caption 2-4 dòng có hook + call-to-action, tự nhiên, <=300 ký tự>","hashtags":["<8-12 hashtag không dấu cách, gồm hashtag rộng + ngách>"],"keywords":["<6-10 từ khoá để tối ưu tìm kiếm>"]}
Tiêu đề/caption phải bằng ${langName} — đúng ngôn ngữ của video, giọng tự tin, thực dụng. ${tail}`;
}

export function socialCaption(voiceover, title, opts = {}) {
  const out = runClaude(buildSocialPrompt(voiceover, title, opts));
  const m = out.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("Claude không trả JSON hợp lệ cho caption.");
  let j;
  try { j = JSON.parse(m[0]); } catch { throw new Error("Không parse được JSON caption từ Claude."); }
  const arr = (x) => (Array.isArray(x) ? x.map((s) => String(s).trim()).filter(Boolean) : []);
  return {
    title: tidyScript(j.title || "").slice(0, 150),
    description: tidyScript(j.description || "").slice(0, 2000),
    hashtags: arr(j.hashtags).map((h) => (h.startsWith("#") ? h : `#${h}`)).slice(0, 15),
    keywords: arr(j.keywords).slice(0, 15),
    chapters: arr(j.chapters), // bản dịch tiêu đề chapter theo ngôn ngữ video (nếu có yêu cầu)
  };
}

// Gọi Claude Code CLI (headless, dùng subscription) để sinh scene-spec cho từng cảnh.
export function directScenes(sceneTexts) {
  if (!sceneTexts.length) return [];
  const bin = resolveClaudeBin();
  const r = spawnSync(bin, ["-p", buildPrompt(sceneTexts), "--output-format", "text"], {
    encoding: "utf8", maxBuffer: 16 * 1024 * 1024, timeout: 180000, env: { ...process.env, PATH: spawnPath() },
  });
  if (r.error) throw new Error(`Không gọi được Claude CLI ("${bin}"): ${r.error.message}`);
  if (r.status !== 0) throw new Error(`Claude director lỗi: ${(r.stderr || r.stdout || "").slice(0, 200)}`);
  const out = (r.stdout || "").trim();
  const m = out.match(/\[[\s\S]*\]/);
  if (!m) throw new Error("Claude không trả về JSON array hợp lệ.");
  let arr;
  try { arr = JSON.parse(m[0]); } catch { throw new Error("Không parse được JSON từ Claude."); }
  if (!Array.isArray(arr)) throw new Error("Claude trả về không phải array.");
  return normalize(arr, sceneTexts.length);
}

// ── Spatial Flow: sinh "trạm" (hành tinh nội dung) từ kịch bản ──────────────
const STATION_ACCENTS = ["cyan", "gold", "purple", "green", "orange"];

function buildStationsPrompt(captionLines, title) {
  const list = captionLines.map((t, i) => `${i + 1}. ${t}`).join("\n");
  return `Bạn là ĐẠO DIỄN cho video dọc TikTok kiểu "du hành giữa các hành tinh" của Work Zone (AI Growth Solutions). Mỗi "trạm" là một hành tinh nội dung mà camera bay tới khi giọng đọc nói đến ý đó.
Dưới đây là ${captionLines.length} DÒNG phụ đề (lời đọc) THEO ĐÚNG THỨ TỰ thời gian.
Nhiệm vụ: GỘP các dòng LIÊN TIẾP thành các TRẠM. SỐ TRẠM = SỐ Ý CHÍNH có thật trong kịch bản — mỗi ý chính một trạm, KHÔNG ép theo con số định trước (kịch bản có mấy ý chính thì bấy nhiêu trạm). Thường 3 đến 8 trạm tuỳ nội dung. Trạm 1 = mở đầu, trạm cuối = chốt. PHẢI phủ kín mọi dòng, KHÔNG bỏ sót, KHÔNG chồng lấn.
RẤT QUAN TRỌNG: mỗi trạm kèm "from" và "to" = SỐ THỨ TỰ DÒNG (1-based) mà trạm đó bao trùm. Liên tục: trạm đầu from=1; trạm sau from = (to của trạm trước)+1; trạm cuối to=${captionLines.length}. Nội dung trạm phải ĐÚNG với các dòng từ "from" đến "to".
Mỗi trạm dùng 1 trong 2 loại thẻ:
- "hero" (tiêu đề lớn, cho trạm mở đầu và trạm chốt): {"card":"hero","kicker":"<2-4 từ nhãn nhỏ IN HOA>","title":"<2-4 TỪ IN HOA cô đọng>","subtitle":"<1 câu ngắn>","accent":"<màu>","from":<số>,"to":<số>}
- "compare" (so sánh 2 vế, khi ý có dạng A vs B / trước-sau / cũ-mới / sai-đúng): {"card":"compare","kicker":"<nhãn nhỏ>","title":"<tiêu đề ý>","left":{"label":"<vế trái>","text":"<mô tả ngắn>"},"right":{"label":"<vế phải>","text":"<mô tả ngắn>"},"accent":"<màu>","from":<số>,"to":<số>}
  → Với "compare": label ≤ 3 từ; "text" là CỤM TỪ NGẮN HOÀN CHỈNH (≤ 6 từ, ~40 ký tự), KHÔNG viết cả câu dài, KHÔNG để bị cắt cụt. Hai vế cân nhau về độ dài.
accent chọn 1 trong: ${STATION_ACCENTS.join(", ")} (đa dạng, KHÔNG trùng trạm liền trước).
Trả về DUY NHẤT một mảng JSON (độ dài = số ý chính bạn xác định), KHÔNG markdown, KHÔNG giải thích. Tiếng Việt, cô đọng, KHÔNG dùng gạch ngang dài (— hoặc –).
Tiêu đề video: ${title}
Các dòng phụ đề:
${list}`;
}

function clampStr(x, n) {
  // Bỏ emoji + gạch ngang dài (— –) theo quy tắc "không dùng em dash trong nội dung".
  const s = stripEmoji(String(x || "")).replace(/\s*[—–]\s*/g, " ").replace(/\s+/g, " ").trim();
  if (s.length <= n) return s;
  // Cắt theo RANH GIỚI TỪ + thêm "…" (không cắt cụt giữa từ). Chừa 1 ký tự cho dấu "…".
  let cut = s.slice(0, n - 1);
  const sp = cut.lastIndexOf(" ");
  // Chỉ lùi về khoảng trắng nếu không làm mất quá nhiều (tránh còn quá ngắn khi từ cuối dài).
  if (sp >= Math.floor((n - 1) * 0.55)) cut = cut.slice(0, sp);
  return cut.replace(/[\s,.;:!?]+$/, "") + "…";
}

// Ép các trạm phủ kín 0..N-1 caption, liên tục & tăng dần, dùng "from" của Claude làm
// điểm cắt (bền với giá trị thiếu/sai). Trả mảng [from0, to0] (0-based) theo trạm.
function enforceCaps(arr, n, N) {
  const starts = [];
  for (let i = 0; i < n; i++) {
    let f = Number.isInteger(arr[i] && arr[i].from) ? arr[i].from - 1 : Math.floor((i * N) / n);
    if (i === 0) f = 0;
    else f = Math.max(starts[i - 1] + 1, Math.min(f, N - (n - i)));
    starts.push(Math.max(0, Math.min(N - 1, f)));
  }
  return starts.map((s, i) => [s, i < n - 1 ? Math.max(s, starts[i + 1] - 1) : N - 1]);
}

// N>0: gắn caps=[fromIdx,toIdx] (0-based) cho mỗi trạm để template NEO theo caption.
export function normalizeStations(arr, N = 0) {
  let prevAccent = null;
  const caps = N > 0 ? enforceCaps(arr, arr.length, N) : null;
  return arr.map((s, i) => {
    const card = s && s.card === "compare" ? "compare" : "hero";
    let accent = STATION_ACCENTS.includes(s && s.accent) ? s.accent : STATION_ACCENTS[i % STATION_ACCENTS.length];
    if (accent === prevAccent) accent = STATION_ACCENTS[(STATION_ACCENTS.indexOf(accent) + 1) % STATION_ACCENTS.length];
    prevAccent = accent;
    const base = { card, kicker: clampStr(s && s.kicker, 28), accent, duration: 5 };
    if (caps) base.caps = caps[i];
    if (card === "compare") {
      const col = (c) => ({ label: clampStr(c && c.label, 16), text: clampStr(c && c.text, 48) });
      return { ...base, title: clampStr(s && s.title, 40), left: col(s && s.left), right: col(s && s.right) };
    }
    return { ...base, title: clampStr(s && s.title, 28), subtitle: clampStr(s && s.subtitle, 60) };
  });
}

// Gọi Claude gộp các caption thành trạm cho spatial_flow. SỐ TRẠM do Claude tự suy
// theo số ý chính (không ép). Mỗi trạm kèm caps (khoảng caption) để camera khớp đúng
// lúc giọng đọc nói sang ý đó.
export function directStations(captions, title) {
  const lines = (Array.isArray(captions) ? captions : [])
    .map((c) => stripEmoji(typeof c === "string" ? c : (c && c.text) || "").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (!lines.length) return [];
  const N = lines.length;
  const out = runClaude(buildStationsPrompt(lines, String(title || "").trim()));
  const m = out.match(/\[[\s\S]*\]/);
  if (!m) throw new Error("Claude không trả về JSON array trạm hợp lệ.");
  let arr;
  try { arr = JSON.parse(m[0]); } catch { throw new Error("Không parse được JSON trạm từ Claude."); }
  if (!Array.isArray(arr) || !arr.length) throw new Error("Claude trả về danh sách trạm rỗng.");
  // Tôn trọng số trạm Claude chọn; chỉ chặn biên an toàn: tối đa N (mỗi trạm cần ≥1
  // caption) và trần 10 cho layout vòng lặp đỡ chật.
  const maxN = Math.min(N, 10);
  const stations = arr.length > maxN ? arr.slice(0, maxN) : arr;
  return normalizeStations(stations, N);
}

// ── Stickman: sinh CẢNH (scene) + prompt vẽ từ caption ──────────────────────
export function buildScenePlanPrompt(lines, title) {
  const list = lines.map((t, i) => `${i + 1}. ${t}`).join("\n");
  return `Bạn là ĐẠO DIỄN hình ảnh cho một video hoạt hình stickman của Work Zone.
Phong cách hình đã cố định: cartoon nét đen sạch, nhân vật que đầu tròn mắt to, CẢNH CÓ MÀU, biểu cảm hài hước.
Nhiệm vụ: chia các câu thoại dưới đây thành các CẢNH (scene) kể chuyện. Mỗi cảnh mô tả HÀNH ĐỘNG + BỐI CẢNH để vẽ 1 khung hình.
QUY TẮC prompt: chỉ mô tả hành động/bối cảnh/cảm xúc (KHÔNG tả ngoại hình nhân vật — đã cố định). Ngắn gọn, cụ thể, bằng tiếng Việt.
NHỊP NHANH cho short video: cắt cảnh liên tục — MỖI CẢNH chỉ phủ 1–2 câu. Tạo CÀNG NHIỀU cảnh càng tốt (khuyến nghị ~1 cảnh cho mỗi 1–2 câu, tối đa 16 cảnh). Đừng gộp nhiều câu vào một cảnh.
"fx" (tùy chọn) chọn hoạ tiết động vẽ thêm cho cảnh, MỘT trong: "music" (nốt nhạc bay), "sparkle" (lấp lánh/ý tưởng), "pop" (tia bung nhấn mạnh), "shake" (rung), "none". Bỏ trống nếu không cần.
"keywords" (tùy chọn): 0–2 TỪ KHOÁ / THUẬT NGỮ QUAN TRỌNG NHẤT trong lời thoại của cảnh, để làm nổi bật (badge bay lên) trên màn hình. Chọn từ đắt giá, ngắn gọn (vd: "Transformer", "RNN", "Self-Attention", "tự động hoá", "AI Agent"). Nếu cảnh không có ý nào đáng nhấn thì để mảng rỗng.
Trả về DUY NHẤT một mảng JSON, mỗi phần tử: {"prompt": "...", "kicker": "cụm từ ngắn tùy chọn", "fx": "none", "keywords": ["..."], "from": số_câu_bắt_đầu_1based, "to": số_câu_kết_1based}. KHÔNG markdown, KHÔNG giải thích.
Các câu:
${list}`;
}

// Pure: mảng cảnh Claude trả về + danh sách caption đã lọc (kèm .t) -> scenes có t
// (căn theo caption). Clamp from/to vào [0, N-1]; nếu caption không có timing thì bỏ t
// (renderer tự chia đều). Tách riêng để test được.
export function buildScenesFromPlan(arr, capObjs, maxN) {
  const N = capObjs.length;
  const kept = arr.length > maxN ? arr.slice(0, maxN) : arr;
  const allTimed = N > 0 && capObjs.every((c) => c && Array.isArray(c.t) && c.t.length === 2);
  return kept.map((s, i) => {
    const from = Number.isInteger(s.from)
      ? Math.max(0, Math.min(N - 1, s.from - 1))
      : Math.max(0, Math.min(N - 1, Math.floor((i * N) / kept.length)));
    const rawTo = Number.isInteger(s.to)
      ? s.to - 1
      : (i < kept.length - 1 ? Math.floor(((i + 1) * N) / kept.length) - 1 : N - 1);
    const to = Math.max(from, Math.min(N - 1, rawTo));
    const scene = { prompt: String(s.prompt || "").trim() };
    if (s.kicker) scene.kicker = String(s.kicker).slice(0, 28);
    if (["music", "sparkle", "pop", "shake"].includes(s.fx)) scene.fx = s.fx;
    if (Array.isArray(s.keywords)) {
      const kw = s.keywords.map((k) => String(k).trim()).filter(Boolean).slice(0, 2);
      if (kw.length) scene.keywords = kw;
    }
    if (allTimed) scene.t = [capObjs[from].t[0], capObjs[to].t[1]];
    return scene;
  }).filter((s) => s.prompt);
}

// Gọi Claude gộp caption thành CẢNH (scene) kèm prompt vẽ, dùng cho dự án
// stickman được tạo qua GUI (endpoint "illustrate"). Kịch bản do skill
// wz-create-video tự soạn cảnh trực tiếp nên không cần hàm này.
export function directSceneImages(captions, title) {
  const capObjs = (Array.isArray(captions) ? captions : [])
    .map((c) => (typeof c === "string" ? { text: c } : c))
    .filter((c) => stripEmoji((c && c.text) || "").replace(/\s+/g, " ").trim());
  const lines = capObjs.map((c) => stripEmoji(c.text).replace(/\s+/g, " ").trim());
  if (!lines.length) return [];
  const N = lines.length;
  const out = runClaude(buildScenePlanPrompt(lines, String(title || "").trim()));
  const m = out.match(/\[[\s\S]*\]/);
  if (!m) throw new Error("Claude không trả về JSON array cảnh hợp lệ.");
  let arr;
  try { arr = JSON.parse(m[0]); } catch { throw new Error("Không parse được JSON cảnh từ Claude."); }
  if (!Array.isArray(arr) || !arr.length) throw new Error("Claude trả về danh sách cảnh rỗng.");
  return buildScenesFromPlan(arr, capObjs, Math.min(N, 16));
}

function buildSfxPrompt(sceneTexts) {
  const list = sceneTexts.map((t, i) => `${i + 1}. ${t}`).join("\n");
  return `Bạn là người DỰNG ÂM THANH cho video dọc TikTok ngắn của Work Zone (AI Growth Solutions).
Nhiệm vụ: chọn những CÂU (cảnh) đáng gắn HIỆU ỨNG CHUYỂN CẢNH (tiếng "whoosh") để nhấn nhịp video.
Chọn các điểm QUAN TRỌNG: câu mở đầu/hook, lúc chuyển ý lớn, câu chứa con số gây ấn tượng, và câu chốt.
KHÔNG chọn mọi câu (sẽ dày tiếng, mất tác dụng). Chọn lọc khoảng 30–50% số câu, tối thiểu 1 câu.
Trả về DUY NHẤT một mảng JSON gồm các SỐ THỨ TỰ câu (1-based) cần gắn, tăng dần, KHÔNG markdown, KHÔNG giải thích. Ví dụ: [1, 4, 7]
Các câu:
${list}`;
}

// Viết lại văn bản (văn phong VIẾT) → văn phong NÓI tự nhiên để lồng tiếng video MXH.
// Dọn output kịch bản từ Claude: bỏ rào markdown / câu dẫn / kẻ ngang / ngoặc kép bao ngoài,
// và bỏ dấu gạch ngang (—, –) dùng làm dấu câu (không hợp văn nói) → thay bằng phẩy.
export function tidyScript(raw) {
  let out = String(raw || "").trim();
  out = out.replace(/^```[a-z]*\s*/i, "").replace(/\s*```$/i, "").trim();
  out = out.replace(/^\s*(?:đây là|sau đây là|dưới đây là)[^\n:]*:[ \t]*\n/i, "").trim();
  out = out.replace(/^(?:[ \t]*(?:[-*_]{3,})[ \t]*\n+)+/, "").trim();
  // Số có dấu chấm phân tách hàng nghìn (3.200, 1.000.000) → bỏ dấu chấm (3200, 1000000),
  // vì TTS (Minimax) đọc "3.200" nhầm thành "ba phẩy hai trăm". Chỉ khớp nhóm hàng nghìn thực
  // (1–3 chữ số rồi các cụm ".###"); lookahead (?!\d) tránh đụng số thập phân / chuỗi số dài.
  out = out.replace(/\d{1,3}(?:\.\d{3})+(?!\d)/g, (m) => m.replace(/\./g, ""));
  // Gạch ngang/gạch dài (—, –) dùng ngắt ý → phẩy. KHÔNG đụng gạch nối "-" trong từ ghép.
  out = out.replace(/\s*[—–]\s*/g, ", ");
  // Dọn dấu câu thừa sinh ra do thay thế: ".," → ".", ",," → ",", ", ." → ".".
  out = out.replace(/([.!?;:])\s*,\s*/g, "$1 ").replace(/,\s*([.!?;:])/g, "$1").replace(/,\s*,/g, ",");
  out = out.replace(/[ \t]{2,}/g, " ").trim();
  if (out.length > 1 && out.startsWith('"') && out.endsWith('"')) out = out.slice(1, -1).trim();
  return out;
}

export function spokenize(text) {
  const src = String(text || "").trim();
  if (!src) return "";
  const prompt = `Bạn là biên kịch SHORT-VIDEO (TikTok/Reels/YouTube Shorts) tiếng Việt cho thương hiệu Work Zone (AI Growth Solutions).
Nhiệm vụ: viết lại nội dung dưới đây thành KỊCH BẢN LỒNG TIẾNG tối ưu cho short video — mục tiêu là GIỮ CHÂN người xem tới cuối và KÍCH BÌNH LUẬN (vì comment đẩy reach).

CẤU TRÚC BẮT BUỘC (đúng thứ tự):
1) HOOK — 3 giây đầu, 1 câu duy nhất: phải "chặn ngón tay lướt". Đưa thứ GIẬT NHẤT lên ngay đầu: con số sốc, tuyên bố ngược đời, nỗi đau cụ thể, hoặc câu hỏi xoáy. TUYỆT ĐỐI không dẫn nhập / không chào / không "hôm nay mình sẽ nói về…". Vài công thức tham khảo: "Đừng [làm X] cho tới khi xem hết video này.", "[Con số] mà gần như không ai để ý…", "Sự thật là [điều ngược kỳ vọng].", "Nếu bạn từng [tình huống], thì bạn cần nghe cái này.".
2) THÂN — giữ nhịp & giá trị: triển khai 1 ý chính, mỗi câu một nhịp, đi thẳng vào giá trị. Ưu tiên chi tiết & con số CỤ THỂ thay vì nói chung chung. Cài "vòng mở" (hé lộ điều sẽ được giải đáp ở phần sau) để người xem ở lại. Cắt sạch câu thừa, đoạn lan man, định nghĩa hiển nhiên.
3) CHỐT + CÂU HỎI MỞ — cuối: một câu chốt ngắn gọn (insight/đúc kết), rồi MỘT CÂU HỎI MỞ kêu gọi để lại bình luận, bám sát nội dung (vd: "Bạn nghĩ sao?", "Bạn đã gặp tình huống này chưa?", "Bạn sẽ chọn cách nào?"). Câu hỏi tự nhiên, không sáo rỗng.

NGUYÊN TẮC VIẾT:
- GIỮ NGUYÊN ý chính, thông tin và con số gốc. KHÔNG bịa thêm dữ kiện/sự kiện mới.
- Văn NÓI tự nhiên, xưng "bạn", câu NGẮN, nhịp nhanh như đang nói trực tiếp với một người. Bỏ từ sách vở, cụm rườm rà, câu bị động dài, câu lồng nhiều mệnh đề.
- Mỗi ý gói trong ~1 câu; tổng độ dài gọn, hợp video ~20–45 giây. Thà ngắn và chặt hơn là dài và loãng.
- BỎ mọi yếu tố chỉ dành cho văn bản: gạch đầu dòng, ký hiệu, emoji, "như sau:", chú thích, đường link, ngoặc trích nguồn, và KHÔNG ghi nhãn phần như "Hook:", "Thân:", "CTA:".
- KHÔNG dùng dấu gạch ngang (— hoặc –) để chèn/ngắt ý — viết như lời nói: tách thành câu riêng hoặc dùng dấu phẩy/dấu chấm. (Gạch nối "-" trong từ ghép thì giữ.)
- Viết số bằng CHỮ SỐ cho dễ đọc phụ đề (TTS hiện đọc tốt số): số đếm/số lượng (3 tuần, 3 ngày, 5 cách), đơn vị & phần trăm (30 phút, 50%), năm (2026), ngày/tháng (ngày 9 tháng 6). CHỈ viết dạng chữ khi số dễ bị đọc sai: số điện thoại, số thập phân, mã số.

CHỈ trả về lời thoại liền mạch (các đoạn cách nhau bằng một dòng trống). KHÔNG markdown, KHÔNG giải thích, KHÔNG tiêu đề, KHÔNG nhãn phần, KHÔNG ngoặc kép bao ngoài.
Nội dung:
${src}`;
  const out = tidyScript(runClaude(prompt));
  if (!out) throw new Error("Claude không trả về nội dung.");
  return out;
}

// Sửa lại kịch bản voiceover theo nhận xét/yêu cầu của người dùng (giữ văn phong nói).
export function reviseScript(text, instruction) {
  const src = String(text || "").trim();
  const ins = String(instruction || "").trim();
  if (!src) return "";
  if (!ins) return src;
  const prompt = `Bạn là biên kịch voiceover video ngắn (TikTok/Reels) tiếng Việt cho Work Zone (AI Growth Solutions).
Nhiệm vụ: SỬA LẠI kịch bản lồng tiếng dưới đây theo đúng YÊU CẦU/NHẬN XÉT của người dùng.
Yêu cầu của người dùng: "${ins}"
Nguyên tắc:
- Bám sát yêu cầu trên; chỉ thay đổi những gì cần để đáp ứng, giữ nguyên phần còn lại nếu không liên quan.
- GIỮ NGUYÊN góc nhìn/quan điểm biên tập riêng đang có trong kịch bản (nhận định, đánh giá, trải nghiệm cá nhân) — đừng trung tính hoá thành bản tóm tắt, trừ khi yêu cầu của người dùng nói khác.
- Giữ VĂN PHONG NÓI tự nhiên để đọc lồng tiếng: câu ngắn, gần gũi, xưng "bạn".
- KHÔNG bịa thêm số liệu/sự kiện mới trừ khi người dùng yêu cầu rõ.
- BỎ markdown, gạch đầu dòng, emoji, ký hiệu, chú thích, đường link.
- KHÔNG dùng dấu gạch ngang (— hoặc –) trong câu — viết như lời nói, ngắt bằng phẩy/chấm hoặc tách câu. (Gạch nối "-" trong từ ghép thì giữ.)
- Viết số bằng CHỮ SỐ cho dễ đọc phụ đề (TTS hiện đọc tốt số): số đếm/số lượng (3 tuần, 3 ngày, 5 cách), đơn vị & phần trăm (30 phút, 50%), năm (2026), ngày/tháng (ngày 9 tháng 6). CHỈ viết dạng chữ khi số dễ bị đọc sai: số điện thoại, số thập phân, mã số.
CHỈ trả về kịch bản đã sửa. KHÔNG markdown, KHÔNG giải thích, KHÔNG tiêu đề, KHÔNG ngoặc kép bao ngoài.
Kịch bản hiện tại:
${src}`;
  const out = tidyScript(runClaude(prompt));
  if (!out) throw new Error("Claude không trả về nội dung.");
  return out;
}

function buildStickerPrompt(sceneTexts, stickers) {
  const opts = stickers.map((s) => `- ${s.key} (${s.label}): ${s.when}`).join("\n");
  const keys = stickers.map((s) => `"${s.key}"`).join(" | ");
  const list = sceneTexts.map((t, i) => `${i + 1}. ${t}`).join("\n");
  return `Bạn là người DỰNG STICKER CẢM XÚC cho video dọc TikTok ngắn của Work Zone (AI Growth Solutions).
Có ${stickers.length} sticker mascot, mỗi cái mang một cảm xúc:
${opts}
Nhiệm vụ: với MỖI câu (cảnh), quyết định có dán sticker hay không để video sinh động, cá nhân hoá.
QUY TẮC:
- CHỈ dán ở câu có cảm xúc RÕ RỆT khớp đúng 1 sticker (hook, lợi ích, câu chốt, nỗi đau, câu hỏi, mẹo...). Câu trung tính → null.
- Chọn LỌC, KHÔNG dán quá nhiều: tối đa ~40% số câu. TRÁNH 2 câu liền nhau cùng có sticker, và tránh lặp lại 1 sticker quá dày.
- Chọn sticker SÁT nghĩa cảm xúc của câu nhất.
Trả về DUY NHẤT một mảng JSON dài đúng ${sceneTexts.length} phần tử; mỗi phần tử là ${keys} hoặc null. KHÔNG markdown, KHÔNG giải thích.
Các câu:
${list}`;
}

// Claude gợi ý 5 câu HOOK mở đầu (giữ chân 3 giây đầu) cho video ngắn.
export function suggestHooks(voiceover, title) {
  const src = String(voiceover || "").trim();
  if (!src) return [];
  const prompt = `Bạn là chuyên gia viết HOOK mở đầu cho video ngắn TikTok/Reels tiếng Việt của Work Zone (AI Growth Solutions).
Viết 5 câu hook mở đầu KHÁC NHAU để giữ người xem trong 3 giây đầu (quyết định lướt hay ở lại).
Yêu cầu mỗi hook:
- 1 câu NGẮN (≤ 14 từ), đọc lên tự nhiên như đang nói.
- Đa dạng kiểu: câu hỏi gây tò mò; con số/sự thật bất ngờ; pattern-interrupt; lời hứa lợi ích rõ; hoặc "đừng… nếu…".
- Bám sát chủ đề bên dưới, KHÔNG bịa số liệu mới.
Trả về DUY NHẤT một mảng JSON gồm 5 chuỗi tiếng Việt, KHÔNG markdown, KHÔNG giải thích.
Tiêu đề: ${title || "(không có)"}
Nội dung:
${src}`;
  const out = runClaude(prompt);
  const m = out.match(/\[[\s\S]*\]/);
  if (!m) throw new Error("Claude không trả về mảng hook hợp lệ.");
  let arr;
  try { arr = JSON.parse(m[0]); } catch { throw new Error("Không parse được hook từ Claude."); }
  return (Array.isArray(arr) ? arr : []).map((s) => stripEmoji(String(s)).trim()).filter(Boolean).slice(0, 6);
}

// Claude gợi ý 3 TIÊU ĐỀ project dựa trên nội dung voiceover (đặt tên nhanh, không phải hook).
export function suggestTitle(voiceover, template, lang = "vi") {
  const src = String(voiceover || "").trim();
  if (!src) return [];
  const langLine = lang === "en" ? "3 chuỗi TIẾNG ANH (English)" : "3 chuỗi tiếng Việt";
  const prompt = `Bạn đặt TIÊU ĐỀ cho một project video ngắn TikTok/Reels của Work Zone (AI Growth Solutions).
Đây là tên NỘI BỘ để nhận diện project trong thư viện (không phải caption hay hook), dựa trên nội dung bên dưới.
Viết 3 tiêu đề KHÁC NHAU:
- Ngắn gọn, rõ chủ đề (≤ 10 từ), dễ tìm lại sau này.
- Bám sát nội dung, KHÔNG bịa số liệu mới, KHÔNG dùng emoji.
Trả về DUY NHẤT một mảng JSON gồm ${langLine}, KHÔNG markdown, KHÔNG giải thích.
Nội dung:
${src.slice(0, 4000)}`;
  const out = runClaude(prompt);
  const m = out.match(/\[[\s\S]*\]/);
  if (!m) throw new Error("Claude không trả về mảng tiêu đề hợp lệ.");
  let arr;
  try { arr = JSON.parse(m[0]); } catch { throw new Error("Không parse được tiêu đề từ Claude."); }
  return (Array.isArray(arr) ? arr : []).map((s) => stripEmoji(String(s)).trim()).filter(Boolean).slice(0, 3);
}

// Claude gán sticker cảm xúc cho từng cảnh; trả mảng key|null dài bằng số cảnh.
export function assignStickers(sceneTexts) {
  if (!sceneTexts.length) return [];
  const stickers = loadStickers().filter((s) => s.enabled !== false);
  if (!stickers.length) throw new Error("Chưa có sticker nào được bật trong thư viện.");
  const out = runClaude(buildStickerPrompt(sceneTexts, stickers));
  const m = out.match(/\[[\s\S]*\]/);
  if (!m) throw new Error("Claude không trả về mảng sticker hợp lệ.");
  let arr;
  try { arr = JSON.parse(m[0]); } catch { throw new Error("Không parse được mảng sticker từ Claude."); }
  if (!Array.isArray(arr)) throw new Error("Claude trả về không phải mảng.");
  const valid = new Set(stickers.map((s) => s.key));
  const res = [];
  for (let i = 0; i < sceneTexts.length; i++) res.push(valid.has(arr[i]) ? arr[i] : null);
  return res;
}

// Claude chọn các caption-index (0-based) đáng gắn SFX chuyển cảnh cho mode "auto".
export function directSfxBeats(sceneTexts) {
  if (!sceneTexts.length) return [];
  const out = runClaude(buildSfxPrompt(sceneTexts));
  const m = out.match(/\[[\s\S]*?\]/);
  if (!m) throw new Error("Claude không trả về mảng số hợp lệ cho SFX.");
  let arr;
  try { arr = JSON.parse(m[0]); } catch { throw new Error("Không parse được mảng SFX từ Claude."); }
  if (!Array.isArray(arr)) throw new Error("Claude trả về không phải mảng.");
  const n = sceneTexts.length;
  const idx = Array.from(new Set(
    arr.map((x) => Math.round(Number(x)) - 1).filter((i) => Number.isInteger(i) && i >= 0 && i < n)
  )).sort((a, b) => a - b);
  return idx.length ? idx : [0];
}

// Build prompt cho Claude: gán mỗi ảnh vào caption (câu) liên quan nhất.
function buildImagePrompt(captionTexts, images) {
  const caps = captionTexts.map((t, i) => `${i + 1}. ${t}`).join("\n");
  const imgs = images.map((im) => `- ${im.id}: ${im.name || im.file}`).join("\n");
  return `Bạn đang biên tập video ngắn. Dưới đây là các câu phụ đề (đánh số 1-based) và danh sách ảnh screenshot.
Hãy gán MỖI ảnh vào ĐÚNG MỘT câu phụ đề mà ảnh đó minh hoạ hợp lý nhất (theo nội dung/tên ảnh).
Mỗi câu chỉ nhận tối đa 1 ảnh. Nếu không ảnh nào hợp một câu thì bỏ qua câu đó.
Trả về DUY NHẤT một JSON array, không markdown, dạng:
[{"imageId":"<id ảnh>","captionIndex":<số câu 1-based>}]

PHỤ ĐỀ:
${caps}

ẢNH:
${imgs}`;
}

// Chuẩn hoá output Claude: 1-based → 0-based, loại id lạ / index ngoài range,
// mỗi caption tối đa 1 ảnh, mỗi ảnh tối đa 1 lần (giữ phần tử xuất hiện trước).
export function parseImagePlacements(rawText, images, captionCount) {
  const m = String(rawText || "").match(/\[[\s\S]*\]/);
  if (!m) return [];
  let arr;
  try { arr = JSON.parse(m[0]); } catch { return []; }
  if (!Array.isArray(arr)) return [];
  const validId = new Set(images.map((im) => im.id));
  const usedCaption = new Set();
  const usedImage = new Set();
  const out = [];
  for (const it of arr) {
    if (!it || typeof it !== "object") continue;
    const imageId = it.imageId;
    const captionIndex = Math.round(Number(it.captionIndex)) - 1; // 1-based → 0-based
    if (!validId.has(imageId)) continue;
    if (!Number.isInteger(captionIndex) || captionIndex < 0 || captionIndex >= captionCount) continue;
    if (usedCaption.has(captionIndex) || usedImage.has(imageId)) continue;
    usedCaption.add(captionIndex); usedImage.add(imageId);
    out.push({ imageId, captionIndex });
  }
  return out;
}

export function assignImages(captions, images) {
  if (!captions.length || !images.length) return [];
  const out = runClaude(buildImagePrompt(captions.map((c) => c.text), images));
  return parseImagePlacements(out, images, captions.length);
}

// Vision: Claude MỞ từng ảnh (qua công cụ Read) để NHÌN nội dung thật rồi gán vào caption hợp nhất.
function buildImageVisionPrompt(captionTexts, images, imageDir) {
  const caps = captionTexts.map((t, i) => `${i + 1}. ${t}`).join("\n");
  const imgs = images.map((im) => `- ID ${im.id}: ${path.join(imageDir, im.file)}`).join("\n");
  return `Bạn đang biên tập một video ngắn. Dưới đây là các câu phụ đề (đánh số 1-based) và danh sách ẢNH kèm ĐƯỜNG DẪN FILE.

BƯỚC 1 — XEM ẢNH: dùng công cụ Read để MỞ từng đường dẫn ảnh và QUAN SÁT nội dung thật trong ảnh (sơ đồ, biểu đồ, ảnh chụp màn hình, chữ, chủ thể...). Phải xem hết tất cả ảnh.
BƯỚC 2 — GÁN: gán MỖI ảnh vào ĐÚNG MỘT câu phụ đề mà ảnh đó minh hoạ hợp lý nhất, DỰA TRÊN NHỮNG GÌ BẠN NHÌN THẤY trong ảnh (không chỉ dựa vào tên file). Mỗi câu nhận tối đa 1 ảnh; nếu không ảnh nào hợp một câu thì bỏ qua câu đó.

Sau khi đã xem hết ảnh, trả về DUY NHẤT một JSON array (không markdown, không giải thích), dạng:
[{"imageId":"<id ảnh>","captionIndex":<số câu 1-based>}]

PHỤ ĐỀ:
${caps}

ẢNH (Read từng đường dẫn để xem nội dung):
${imgs}`;
}

// Gán ảnh bằng Claude VISION: Claude tự mở & nhìn ảnh rồi gán vào caption hợp nội dung nhất.
// imageDir: thư mục gốc (PUBLIC_DIR) để dựng đường dẫn tuyệt đối từ im.file.
export function assignImagesVision(captions, images, imageDir) {
  if (!captions.length || !images.length) return [];
  const out = runClaude(buildImageVisionPrompt(captions.map((c) => c.text), images, imageDir), { tools: "Read", timeout: 240000 });
  return parseImagePlacements(out, images, captions.length);
}

// Parse output Claude → [{captionIndex, prompt}] hợp lệ (pure, test được).
export function parseImagePromptPlan(out, captionsLen, max = 6) {
  const m = String(out).match(/\[[\s\S]*\]/);
  if (!m) return [];
  let arr;
  try { arr = JSON.parse(m[0]); } catch { return []; }
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const result = [];
  for (const item of arr) {
    const ci = item?.captionIndex;
    const prompt = typeof item?.prompt === "string" ? item.prompt.trim() : "";
    if (!Number.isInteger(ci) || ci < 0 || ci >= captionsLen) continue;
    if (!prompt || seen.has(ci)) continue;
    seen.add(ci);
    result.push({ captionIndex: ci, prompt });
    if (result.length >= max) break;
  }
  return result;
}

// Claude chọn ≤6 cảnh đáng minh hoạ + viết prompt sinh ảnh (tiếng Anh, phong cách trung tính).
export function planImagePrompts(captions) {
  if (!captions?.length) return [];
  const list = captions.map((c, i) => `${i}. ${c.text}`).join("\n");
  const prompt = `Bạn là đạo diễn hình ảnh cho video dọc ngắn (TikTok/Reels) tiếng Việt.
Dưới đây là các caption (mỗi dòng: "<index>. <nội dung>"). Chọn TỐI ĐA 6 cảnh đáng minh hoạ nhất (câu hook mở đầu, con số/dữ liệu ấn tượng, ý chính, câu chốt). Tránh câu trung tính/chuyển ý mờ nhạt; không chọn quá dày.
Với MỖI cảnh đã chọn, viết MỘT prompt sinh ảnh BẰNG TIẾNG ANH, mô tả rõ ràng một hình minh hoạ phù hợp nội dung cảnh (phong cách tự nhiên, KHÔNG ép thương hiệu), KHÔNG cần chữ trong ảnh, hợp làm thẻ ảnh trong video dọc.
Trả về DUY NHẤT một mảng JSON, KHÔNG markdown, KHÔNG giải thích, dạng:
[{"captionIndex": <số 0-based>, "prompt": "<english image prompt>"}]
Các caption:
${list}`;
  return parseImagePromptPlan(runClaude(prompt), captions.length, 6);
}

// Prompt sinh kịch bản từ chủ đề. Có sourceText (nội dung crawl từ nguồn) → bắt bám sát
// nguồn, không bịa; và tuyệt đối KHÔNG chèn CTA chào hàng vào voiceover (CTA đã có end-card).
export function buildTopicScriptPrompt(topic, { mode = null, learnings = "", sourceText = null } = {}) {
  const t = String(topic || "").trim();
  if (!t) throw new Error("topic trống");
  const modeLine = mode === "ad" || mode === "informative"
    ? `Dùng mode "${mode}".`
    : `Tự chọn mode "ad" (16-22s, hook+body+CTA) hoặc "informative" (30-55s, hook + 3-5 sections + recap + CTA) cho hợp chủ đề.`;
  const learningsBlock = String(learnings || "").trim() ? `\n${String(learnings).trim()}\n` : "";
  const src = String(sourceText || "").trim();
  const openLine = src
    ? `Tạo MỘT kịch bản TikTok 9:16 hoàn chỉnh thuật lại NỘI DUNG NGUỒN bên dưới (crawl từ: "${t}").`
    : `Tạo MỘT kịch bản TikTok 9:16 hoàn chỉnh từ chủ đề: "${t}".`;
  const sourceBlock = src
    ? `\nNỘI DUNG NGUỒN:\n"""\n${src.slice(0, 8000)}\n"""\nYÊU CẦU: viết CHỈ dựa trên NỘI DUNG NGUỒN ở trên — thuật lại trung thực thông tin của trang (dịch sang tiếng Việt nếu cần), KHÔNG tự bịa thêm sự kiện/số liệu ngoài nguồn.\n`
    : "";
  return `Bạn là biên kịch short-video tiếng Việt cho thương hiệu Work Zone (AI Growth Solutions).
${openLine}
${modeLine}
${learningsBlock}${sourceBlock}
${AUTHENTICITY_CLAUSE}

Trả về DUY NHẤT một JSON hợp lệ (không markdown, không giải thích) theo schema:
- Chung: { "title", "mode": "ad"|"informative", "template", "duration_sec" (số nguyên), "narrative", "voiceover_vn", "captions": [{"t":[start,end],"text"}], "cta_text", "cta_subtext" }
- mode "ad": template "kinetic"; 4 captions; duration 16-22; voiceover 240-340 ký tự.
- mode "informative": template "explainer_list"; thêm "hook":{"headline","subhead","duration"}, "sections":[{"number","title","bullets":[..],"duration"}] (3-5 mục), "recap":{"title","duration"}; 6-8 captions; duration 30-55; voiceover 450-800 ký tự.

QUY TẮC voiceover_vn: văn nói, câu ngắn, xưng "bạn"; KHÔNG dùng gạch ngang dài (— hoặc –); viết số bằng CHỮ SỐ cho dễ đọc phụ đề, TTS đọc tốt số (3 tuần, 30 phút, 50%, năm 2026, ngày 9 tháng 6), chỉ viết dạng chữ khi số dễ đọc sai (số điện thoại, số thập phân, mã số); KHÔNG chèn câu chào hàng/kêu gọi đặt lịch tư vấn vào voiceover — CTA hiển thị ở end-card riêng.
captions: mỗi caption <= 40 ký tự; end của caption cuối = duration_sec. cta_text mặc định "Đặt lịch tư vấn miễn phí →", cta_subtext "workzone.vn · 30 phút Google Meet".`;
}

// Sinh kịch bản Work Zone hoàn chỉnh (JSON) từ một chủ đề. Trả object script (chưa có id).
export function generateScriptFromTopic(topic, { mode = null, voice = null, learnings = "", sourceText = null } = {}) {
  const prompt = buildTopicScriptPrompt(topic, { mode, learnings, sourceText });
  const out = runClaude(prompt, { timeout: 240000 });
  const obj = parseScriptJson(out);
  if (voice) obj.voice = voice;
  const v = validateScript(obj);
  if (!v.ok) throw new Error("Script Claude sinh ra không hợp lệ: " + v.errors.join("; "));
  return obj;
}
