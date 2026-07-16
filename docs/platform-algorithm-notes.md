# Cơ sở thuật toán nền tảng cho "Tối ưu hoá kịch bản"

Nghiên cứu tháng 7/2026, dùng làm cơ sở cho `optimizeForPlatform()` trong
`server/lib/director.mjs` (nút **Tối ưu hoá nội dung** ở bước Kịch bản). Cập nhật file
này khi thuật toán đổi, rồi chỉnh `PLATFORM_GUIDE` cho khớp.

## TikTok (2026)

- **Watch time + completion rate = ~40–50% trọng số xếp hạng** — yếu tố mạnh nhất.
- Mốc để "qua vòng test": **completion ~70%**, **rewatch/replay 15–20%**.
- Thứ tự tín hiệu tương tác: **share (mạnh nhất) > lưu > bình luận > thích**. Share là
  tín hiệu ngoại mạnh nhất (người xem thấy đáng để "chen" vào feed người khác).
- **Replay** = tín hiệu chất lượng lớn (video đủ hay để xem lại).
- Follower count **không** phải yếu tố. Video đi qua 3 pha: test (200–500) → mở rộng
  (1K–50K) → viral (100K+).

**Hệ quả cho kịch bản:** hook cực mạnh trong 1–2s đầu; câu ngắn nhịp nhanh không câu
thừa (đẩy completion); thông tin đậm đặc + có thể nối vòng lặp (đẩy replay); kết bằng
điều đáng share/lưu + CTA ngắn.

## YouTube Shorts (2026)

- **Chỉ lượt xem hoàn thành + xem lại có trọng số** (swipe-away không còn tính nhiều như
  trước; watch time thay thế swipe rate).
- **Retention mục tiêu**: >80% ở 3 giây đầu ("swipe or stay"), >60% ở giữa, **>70% trung
  bình**. Ngưỡng đẩy rộng: ~65% cho Short <30s, ~50% cho 30–60s.
- **Hook**: 3 giây đầu quyết định; câu nói đầu tiên phải nêu giá trị/tạo tò mò ngay,
  không preamble, không giới thiệu bản thân.
- ~70% người xem để **tắt tiếng** → phụ đề on-screen quan trọng (app đã có karaoke).
- Swipe-away lành mạnh 10–30%; >40% là báo động (hook yếu / sai tệp).

**Hệ quả cho kịch bản:** giá trị/tò mò ngay câu đầu; open loops giữ retention tới >70%;
được phép sâu hơn TikTok chút nhưng vẫn chặt; payoff rõ ở cuối.

## YouTube video dài / long-form (2026)

Áp dụng khi **Nền tảng = YouTube** và **Định dạng = Ngang 16:9 (Long)**.

- Phương trình thuật toán tối ưu: **watch time + độ hài lòng = đóng góp phiên xem
  (session contribution)** — đây là tín hiệu dẫn dắt cho long-form. Cùng với **CTR**
  (lành mạnh 4–10%) và **thời lượng xem trung bình (AVD)**.
- **30 giây đầu = tín hiệu xếp hạng cốt lõi** (không chỉ là checkpoint). 55% người xem
  rớt trong phút đầu → hook phải nêu rõ giá trị/lời hứa ngay.
- **Bóp phân phối**: intro logo, "chào mừng quay lại kênh", tóm tắt/recap dài.
- **Satisfaction > raw watch time**: xem hết 100% video 8 phút mạnh hơn 40% video 25 phút
  → giao giá trị hiệu quả, không lấp lời thừa.
- **Session**: series/playlist + móc dẫn sang video kế tiếp làm tăng phiên xem.

**Hệ quả cho kịch bản:** hook 15–30s nêu rõ "sẽ nhận được gì", bỏ mọi intro; chia phần
rõ ràng, mỗi phần có mini-payoff + open loop; trả trọn lời hứa; kết thoả mãn + móc sang
nội dung tiếp theo + CTA đăng ký.

## ⚠️ Chính sách "inauthentic content" (YouTube, 7/2025 → 2026) — RỦI RO CỐT LÕI với app này

YouTube đổi "repetitious content" → **"inauthentic content"** (7/2025). Đầu 2026 hàng
nghìn kênh AI faceless bị **tắt kiếm tiền** vì: sản xuất hàng loạt, lặp template, giọng
AI đọc kịch bản **không có góc nhìn riêng**. Cụ thể KHÔNG kiếm tiền được với:
- Slideshow ảnh + text chạy, không bình luận/giá trị giáo dục.
- Nội dung dùng chung một template hàng loạt.
- Nội dung AI theo template chung chung, không có góc nhìn của người làm.

**Vẫn kiếm tiền tốt** nếu có vai trò sáng tạo rõ của con người: tự viết kịch bản, có
**quan điểm biên tập nhất quán**, nhịp dựng có chủ đích, và **lý do rõ để xem video của
bạn thay vì đọc nguồn gốc**.

**Vì app này (stickman + giọng AI + template) chính là dạng dễ dính**, mọi lần tối
ưu/sinh kịch bản đều nhét `AUTHENTICITY_CLAUSE` (director.mjs): cấm tóm tắt vô hồn/câu
template, bắt buộc có góc nhìn + lý do xem thay vì đọc nguồn + giọng biên tập nhất quán.
Thêm ô **"Góc nhìn biên tập"** (`script.angle`) để người dùng bơm quan điểm riêng, chảy
vào prompt tối ưu. Style stickman = "góc nhìn hình ảnh" riêng, là điểm cộng nếu kịch bản
có chất riêng.

Nguồn: Miraflow — YouTube inauthentic content policy; Google/YouTube Support (Shorts
monetization / inauthentic content).

## Chung cho cả hai
Văn nói tự nhiên; số viết bằng chữ số; không markdown/emoji/gạch ngang dài; tối ưu theo
đúng ngôn ngữ video đã chọn (vi/en).

## Nguồn
- Hootsuite — How the TikTok algorithm works in 2026: https://blog.hootsuite.com/tiktok-algorithm/
- Buffer — TikTok Algorithm Guide 2026: https://buffer.com/resources/tiktok-algorithm/
- go-viral — TikTok Algorithm 2026: Watch Time, Completion Rate: https://www.go-viral.app/blog/tiktok-algorithm-2026/
- vidIQ — How Does the YouTube Shorts Algorithm Work in 2026: https://vidiq.com/blog/post/youtube-shorts-algorithm/
- Humble & Brag — YouTube Shorts Benchmarks 2026 (retention): https://humbleandbrag.com/blog/youtube-shorts-benchmarks
- Shortimize — YouTube Shorts Retention Rate 2026: https://www.shortimize.com/blog/youtube-shorts-retention-rate
- Metricool — YouTube Shorts Algorithm 2026: https://metricool.com/youtube-shorts-algorithm/
