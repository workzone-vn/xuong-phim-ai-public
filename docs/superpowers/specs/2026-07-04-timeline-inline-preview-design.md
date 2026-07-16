# Spec: Video xem trước ngay trên màn Timeline

**Ngày:** 2026-07-04 · **Nguồn:** page feedback trên `StepTimeline` — "thêm cái video xem trước ở đây luôn" (kèm ảnh player TikTok 9:16).

## Mục tiêu

Người dùng xem được video preview (đúng như bản render cuối: stickman, ảnh cảnh, phụ đề, CTA, âm thanh) ngay tại bước Timeline, song song khi chỉnh sửa — không phải chuyển sang bước "Xem trước & xuất".

## Quyết định thiết kế (đã chốt với user)

- **Vị trí:** panel phải cố định (~280px), hiển thị ở **cả hai** chế độ (lưới + timeline).
- **Nguồn preview:** Remotion `<Player>` live (`@remotion/player`), cùng cơ chế `StepPreview.tsx:67` — dùng `STICKMAN` + `propsForScript` từ `web/src/player/PlayerComposition.tsx`. **Không** dùng MP4 đã render (thường chưa tồn tại ở bước này).

## Kiến trúc

### Bố cục
`StepTimeline` bọc nội dung trong flex row:
- Trái: toàn bộ nội dung hiện tại (header, banner, lưới cảnh / TimelineView).
- Phải: cột cố định chứa `Card` nhãn "Xem trước", bên trong là Player theo đúng tỷ lệ dự án qua `dimsOf` (9:16 dọc cho TikTok, 16:9 ngang cho YouTube — panel co giãn theo).

### Engine phát duy nhất = Player (chống đôi tiếng)
Hiện Timeline phát audio qua `<audio>` ẩn (`StepTimeline.tsx:92`) + waveform giả. Player tự có audio → nếu giữ cả hai sẽ đôi tiếng. Thay đổi:
- **Bỏ** thẻ `<audio>` ẩn; Player là nguồn playback duy nhất.
- Nút play/pause (pill header + control bar của TimelineView) gọi `playerRef.play()/pause()`.
- Playhead + timecode lấy từ sự kiện `frameupdate`/`timeupdate` của Player (quy đổi frame ↔ giây theo fps composition).
- Click ruler / click cảnh → `playerRef.seekTo(frame)` tới đầu cảnh đó.

### Toggle "Phụ đề karaoke"
Trạng thái toggle truyền vào `propsForScript` → preview phản ánh ngay khi bật/tắt.

## Ràng buộc DESIGN.md

- Tái dùng `Card`, token màu `C` / `--wz-*`; không hardcode hex/px rời.
- Không thêm nút `primary` mới (control của Player là nội bộ player).
- Nhãn tiếng Việt: "Xem trước".

## Kiểm chứng

- `npm run test:web` xanh (unit cho helper quy đổi frame/giây & timing nếu tách được logic thuần).
- `npm run build:web` xanh.
- Xem thật trên trình duyệt: play/pause đồng bộ pill + control bar, playhead chạy đúng, click cảnh seek đúng, **không đôi tiếng**, toggle karaoke phản ánh trên player, đúng tỷ lệ 9:16 và 16:9.

## Ngoài phạm vi

- Không đổi pipeline render, API server, hay `StepPreview`.
- Không thêm scrubbing kéo-thả trên waveform (giữ click-to-seek như hiện tại).

## Trade-off chấp nhận

Player live tốn CPU hơn ảnh tĩnh; `StepPreview` đã dùng cùng cơ chế nên không phải rủi ro mới.
