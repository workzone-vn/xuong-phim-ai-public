// Seed mặc định cho thư viện sticker mascot Work Zone + nhãn cảm xúc.
// Metadata (label/emotion/keywords/when/enabled) chỉnh sửa được trong Settings và lưu ở
// gui/stickers.json (xem gui/server/lib/stickers.mjs). File ảnh: public/assets/stickers/.
export const DEFAULT_STICKERS = [
  {
    key: "wz_confident", file: "assets/stickers/wz_confident.png",
    label: "Tự tin / Chốt hạ", emotion: "confident",
    keywords: ["thành công", "giải pháp", "làm được", "hiệu quả", "tự tin", "chuyên nghiệp", "kết quả", "tăng trưởng", "chốt", "giải quyết", "cam kết", "dễ dàng"],
    when: "Khẳng định năng lực, kết quả tốt, câu chốt mạnh, hoặc lời kêu gọi hành động (CTA).",
  },
  {
    key: "wz_playful", file: "assets/stickers/wz_playful.png",
    label: "Vui / Dí dỏm", emotion: "playful",
    keywords: ["vui", "nhẹ nhàng", "hài", "thân thiện", "đơn giản", "thử", "nha", "nhé", "đúng không", "kiểu như"],
    when: "Ý nhẹ nhàng, câu đùa, giọng gần gũi, đoạn chuyển ý thoải mái.",
  },
  {
    key: "wz_love", file: "assets/stickers/wz_love.png",
    label: "Thích thú / Mê", emotion: "delight",
    keywords: ["tuyệt vời", "thích", "mê", "xịn", "ấn tượng", "wow", "tiết kiệm", "lợi ích", "miễn phí", "hấp dẫn", "bùng nổ", "yêu thích"],
    when: "Nhấn một lợi ích lớn, điều hấp dẫn/thú vị, sự phấn khích, điểm cộng nổi bật.",
  },
  {
    key: "wz_curious", file: "assets/stickers/wz_curious.png",
    label: "Thắc mắc / Tò mò", emotion: "curious",
    keywords: ["tại sao", "làm sao", "liệu", "thắc mắc", "tò mò", "bạn có biết", "công nghệ", "máy tính", "khám phá", "hỏi"],
    when: "Đặt câu hỏi, mở đầu gây tò mò, hoặc nói về công nghệ/công cụ.",
  },
  {
    key: "wz_panic", file: "assets/stickers/wz_panic.png",
    label: "Hoảng / Quá tải", emotion: "stressed",
    keywords: ["quá tải", "deadline", "áp lực", "rối", "nhiều việc", "không kịp", "stress", "ngập", "lo lắng", "gấp", "chạy deadline"],
    when: "Mô tả sự quá tải, áp lực, hỗn loạn, hoặc nỗi đau khiến người xem thấy căng thẳng.",
  },
  {
    key: "wz_laugh", file: "assets/stickers/wz_laugh.png",
    label: "Cười / Buồn cười", emotion: "joy",
    keywords: ["buồn cười", "hài hước", "cười", "vui", "haha", "thú vị", "lầy", "trời ơi", "vui sướng"],
    when: "Câu hài hước, tình huống buồn cười, khoảnh khắc vui sướng nhẹ nhàng.",
  },
  {
    key: "wz_angry", file: "assets/stickers/wz_angry.png",
    label: "Bực bội / Khó chịu", emotion: "frustrated",
    keywords: ["bực", "khó chịu", "phiền", "lỗi", "hỏng", "lãng phí", "mất", "chậm", "thủ công", "mệt mỏi", "ngán", "phát điên"],
    when: "Nỗi đau gây bực bội: lỗi, phiền toái, lãng phí thời gian/tiền, việc thủ công chán nản.",
  },
  {
    key: "wz_note", file: "assets/stickers/wz_note.png",
    label: "Ghi chú / Lưu ý", emotion: "thoughtful",
    keywords: ["mẹo", "lưu ý", "bước", "cách", "ghi nhớ", "học", "chú ý", "bí quyết", "hướng dẫn", "danh sách", "ghi chú"],
    when: "Mẹo, lưu ý quan trọng, bước hướng dẫn, điều đáng ghi nhớ/học hỏi.",
  },
  {
    key: "wz_cheer", file: "assets/stickers/wz_cheer.png",
    label: "Ăn mừng / Hào hứng", emotion: "celebrate",
    keywords: ["ăn mừng", "hào hứng", "tuyệt", "thành tích", "chiến thắng", "đạt được", "bứt phá", "vô địch", "yeah", "cột mốc", "tin vui"],
    when: "Ăn mừng thành tích, cột mốc, tin vui, kết quả bứt phá đáng tự hào.",
  },
  {
    key: "wz_relaxed", file: "assets/stickers/wz_relaxed.png",
    label: "Thảnh thơi / Nhẹ nhõm", emotion: "relaxed",
    keywords: ["thảnh thơi", "nhẹ nhõm", "nghỉ ngơi", "rảnh", "tự động", "để AI lo", "khỏe re", "nhàn", "thư giãn", "tiết kiệm thời gian", "không phải lo"],
    when: "Khi AI/tự động hoá gánh việc giúp bạn nhàn hơn, nhẹ nhõm, có thêm thời gian.",
  },
  {
    key: "wz_partner", file: "assets/stickers/wz_partner.png",
    label: "Đồng hành / Tin tưởng", emotion: "trust",
    keywords: ["đồng hành", "tin tưởng", "cùng nhau", "hỗ trợ", "trợ lý", "gắn bó", "an tâm", "bạn đồng hành", "song hành", "tin cậy"],
    when: "Nhấn AI là trợ lý/đồng hành đáng tin, sự gắn bó, an tâm khi có Work Zone bên cạnh.",
  },
  {
    key: "wz_present", file: "assets/stickers/wz_present.png",
    label: "Giới thiệu / Mách nước", emotion: "presenting",
    keywords: ["giới thiệu", "đây là", "mách", "gợi ý", "bật mí", "ra mắt", "cùng xem", "lưu ý này", "điểm qua", "giải thích"],
    when: "Giới thiệu/mách nước một tính năng, bật mí điều hay, dẫn dắt người xem theo dõi.",
  },
  {
    key: "wz_excited", file: "assets/stickers/wz_excited.png",
    label: "Phấn khích / Cực đã", emotion: "excited",
    keywords: ["phấn khích", "cực đã", "đỉnh", "bùng nổ", "hứng khởi", "năng lượng", "mê luôn", "quá đã", "sướng", "tuyệt đỉnh", "đã ghê"],
    when: "Cao trào hứng khởi, năng lượng bùng nổ, trải nghiệm cực đã, điểm khiến người xem phấn khích.",
  },
  {
    key: "wz_shock", file: "assets/stickers/wz_shock.png",
    label: "Choáng / Sốc", emotion: "shocked",
    keywords: ["sốc", "choáng", "bất ngờ", "không thể tin", "giật mình", "ơ", "ủa", "trời ơi", "ngỡ ngàng", "gây sốc", "khó tin"],
    when: "Tình huống/con số gây sốc, bất ngờ lớn, điều khó tin khiến người xem giật mình.",
  },
  {
    key: "wz_weary", file: "assets/stickers/wz_weary.png",
    label: "Mệt mỏi / Được tiếp sức", emotion: "weary",
    keywords: ["mệt mỏi", "nản", "kiệt sức", "đuối", "chán nản", "vất vả", "cần hỗ trợ", "động viên", "gồng gánh", "quá sức", "đuối sức"],
    when: "Mệt mỏi, nản lòng, kiệt sức vì việc nặng — nhưng có AI/Work Zone tiếp sức, đồng cảm.",
  },
  {
    key: "wz_cool", file: "assets/stickers/wz_cool.png",
    label: "Ngầu / Đẳng cấp", emotion: "cool",
    keywords: ["ngầu", "đẳng cấp", "chất", "pro", "chuyên nghiệp", "trùm", "bảnh", "phong cách", "xịn sò", "đỉnh cao", "cao thủ"],
    when: "Thể hiện sự ngầu, đẳng cấp, phong cách pro/chuyên nghiệp, vị thế dẫn đầu tự tin.",
  },
];

export const STICKER_KEYS = DEFAULT_STICKERS.map((s) => s.key);
export function defaultStickerFile(key) {
  const s = DEFAULT_STICKERS.find((x) => x.key === key);
  return s ? s.file : null;
}
