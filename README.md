# 🎬 Xưởng Phim AI

**Biến một ý tưởng thành video hoàn chỉnh — chỉ trong vài phút.**

Xưởng Phim AI là studio làm video bằng trí tuệ nhân tạo. Bạn đưa vào một chủ đề, một
đường link hay một đoạn kịch bản; phần còn lại — viết lời, đọc giọng, vẽ minh hoạ từng
cảnh, chạy phụ đề, dựng và xuất video — hệ thống lo hết. Kết quả là một video dọc cho
TikTok/Reels hoặc video ngang cho YouTube, sẵn sàng đăng.

Không cần biết dựng phim. Không cần phần mềm chỉnh sửa. Chỉ cần ý tưởng.

![Màn Timeline — video người thật](docs/screenshots/timeline-real.png)

---

## Làm được gì?

- **Từ ý tưởng ra kịch bản** — nhập chủ đề hoặc dán link (bài báo, video YouTube/TikTok),
  AI viết lời thoại mạch lạc, đúng giọng kể, đúng độ dài cho từng nền tảng.
- **Giọng đọc tự nhiên** — lời thoại được đọc thành tiếng bằng giọng AI truyền cảm
  (tiếng Việt hoặc tiếng Anh).
- **Tự vẽ minh hoạ từng cảnh** — mỗi câu nói được minh hoạ bằng một hình riêng, nhân vật
  giữ đồng nhất xuyên suốt video. Không ưng cảnh nào, tạo lại chỉ cảnh đó.
- **Phụ đề chạy theo giọng** — chữ hiện đúng nhịp người nói, kiểu karaoke.
- **Hiệu ứng & chuyển động** — hiệu ứng vào cảnh, tiêu đề cảnh, từ khoá nổi bật, chuyển
  động nhẹ cho ảnh — bật/tắt tuỳ ý.
- **Thẻ kêu gọi (CTA)** cuối video — mời nhắn tin, đăng ký, để lại liên hệ… theo thương hiệu.
- **Xuất là đăng được ngay** — kèm gợi ý tiêu đề, mô tả, hashtag và ảnh bìa chuẩn SEO cho
  YouTube/TikTok; xuất cả file phụ đề `.srt`.
- **Tự động hoá** — đặt luật để hệ thống tự quét nguồn tin và dựng sẵn video nháp mỗi ngày.

---

## Ba bước, từ trắng đến video

| Bước | Tên | Việc của bạn |
|------|-----|--------------|
| 1 | **Kịch bản** | Nhập chủ đề / link / lời thoại → bấm *Tạo video*. AI đọc giọng, dựng cảnh và vẽ ảnh. |
| 2 | **Timeline** | Duyệt từng cảnh, đổi ảnh, chỉnh phụ đề, bật/tắt hiệu ứng. |
| 3 | **Xem trước & xuất** | Xem thử bản dựng thật → xuất MP4 + lấy gợi ý đăng bài. |

Ở bước Timeline bạn thấy toàn bộ video dưới dạng lưới các cảnh, khung xem trước cập nhật
theo thời gian thực bên phải — bấm *Ghép & xuất* là ra video hoàn chỉnh.

---

## Nhiều phong cách hình ảnh

Mỗi dự án chọn một **Style** riêng — bộ mô tả nhân vật và bối cảnh mà AI bám theo để vẽ.
Cùng một quy trình, bạn có thể ra video người thật, nhân vật hoạt hoạ doodle dễ thương,
hay nhân vật 3D điện ảnh:

![Phong cách doodle hoạt hoạ](docs/screenshots/timeline-doodle.png)

![Phong cách 3D điện ảnh](docs/screenshots/timeline-3d.png)

---

## Bên trong xưởng phim

Sản phẩm gồm các khu vực làm việc quen thuộc:

- **Dự án video** — thư viện mọi video của bạn, mỗi video một mã riêng.
- **Style ảnh** — quản lý phong cách nhân vật/bối cảnh, xem trước ảnh mẫu.
- **Thư viện CTA** — các thẻ kêu gọi để ghép cuối video.
- **Tự động hoá** — các luật chạy nền, tự tạo video nháp từ nguồn tin bạn chỉ định.
- **Thống kê** — kết nối kênh YouTube để theo dõi hiệu quả và rút kinh nghiệm cho video sau.

Mọi thứ chạy trong một giao diện tối, gọn, tiếng Việt — chiếm trọn màn hình trình duyệt.

---

## Cần key AI để bật đầy đủ tính năng

Xưởng Phim AI dùng vài dịch vụ AI để đọc giọng và vẽ ảnh. Bạn cần điền khoá của mình vào
file `.env` (giọng đọc MiniMax, sinh ảnh qua Composio). Có thể chạy thử ở chế độ không cần
key để xem giao diện và luồng làm việc.

## Chạy thử

```bash
npm install
cp .env.example .env    # điền khoá AI của bạn
npm run gui             # mở http://localhost:5173
```

> Muốn xem giao diện trước khi có khoá? Chạy `TTS_DRY=1 npm run gui` để dùng chế độ thử.

---

*Chi tiết kỹ thuật, kiến trúc mã nguồn và quy chuẩn thiết kế xem trong
[`CLAUDE.md`](./CLAUDE.md), [`DESIGN.md`](./DESIGN.md) và thư mục `docs/`.*
