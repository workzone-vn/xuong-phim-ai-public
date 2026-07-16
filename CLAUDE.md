# CLAUDE.md — Xưởng Phim AI

Hướng dẫn bắt buộc cho mọi agent khi làm việc trong repo này.

## ⚠️ QUY ĐỊNH DESIGN — BẮT BUỘC

**Trước khi chạm vào BẤT KỲ phần UI nào** (thêm/sửa màn hình, component, màu, chữ, layout),
**PHẢI đọc [`DESIGN.md`](./DESIGN.md) và tuân thủ tuyệt đối.** Không có ngoại lệ.

Tóm tắt ràng buộc cứng (chi tiết trong DESIGN.md):
- **Chỉ dùng token**: màu qua `C` (`web/src/theme/tokens.ts`) hoặc `--wz-*`; **không** hardcode
  hex/px rời. Đổi design = đổi token.
- **Chữ**: tiêu đề = Cormorant Garamond serif **weight 500** (không bold); body/UI = Inter;
  mã/timecode/% = JetBrains Mono.
- **Màu thương hiệu**: primary `#FE2C55` trên canvas `#121212` (dark-only).
- **Tái dùng component** ở `web/src/components/` (`Button`, `Card`, `Icon`, `Dropdown`,
  `Modal`, `ScreenHeader`…) — đừng vẽ lại. Icon mới → thêm vào bảng `PATHS` của `Icon.tsx`.
- **Mỗi màn tối đa 1 nút `primary`**. Nút phụ = `ghost`, "Thêm…" = `dashed`.
- **Nhãn UI tiếng Việt**, đúng nguyên văn mockup Claude Design.
- App **chiếm trọn viewport** trình duyệt; title bar chỉ có logo giữa + nút Cài đặt.
- Chạy checklist cuối `DESIGN.md` trước khi coi như xong.

Nếu một yêu cầu mâu thuẫn với DESIGN.md → nói rõ mâu thuẫn và xin xác nhận trước khi phá quy chuẩn.

## Kiến trúc (tóm tắt — chi tiết ở README.md)

Một gói npm: `src/` (Remotion + template Stickman) · `shared/` (logic thuần, có test) ·
`server/` (Express API :7777) · `web/` (frontend Vite :5173, design-faithful) ·
`data/` (styles/rules tự seed) · `scripts/` · `public/`.

- **Đúng logic**: pipeline thật (MiniMax TTS · Composio image · Whisper · Remotion render),
  tự chứa hoàn toàn trong repo này — không phụ thuộc repo ngoài. Không mock.
- **Đúng design**: khớp bản Claude Design `Xưởng Phim AI.dc.html`.

## Chạy & kiểm thử

```bash
npm run gui            # UI :5173 + API :7777  (TTS_DRY=1 để test không cần key)
npm test               # unit test node (shared + server/lib)
npm run test:web       # unit test frontend (Vitest)
npm run build:web      # build production
node scripts/smoke.mjs # render thử 1 dự án → kiểm tra MP4
```

## Quy tắc làm việc

- **TDD cho logic backend** (`server/lib`, `shared`): viết test trước, giữ `npm test` xanh.
- **Verify trước khi báo xong**: build xanh + (với UI) xem thật trên trình duyệt.
- **Commit thường xuyên**, message rõ ràng theo task.
- Key (MiniMax/Composio) nằm trong `.env` (gitignored), lấy từ source repo — **không commit**.
- Tài liệu: spec/plan ở `docs/superpowers/`, hệ thiết kế ở `DESIGN.md`, tổng quan ở `README.md`.
