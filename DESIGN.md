# Xưởng Phim AI — Design System

Quy chuẩn thiết kế cho **mọi** thay đổi UI. Nguồn chân lý: bản Claude Design gốc
(`Xưởng Phim AI.dc.html`) + `_ds/wz/colors_and_type.css`. Code hoá tại
`web/src/theme/tokens.ts` (JS) và `web/src/theme/global.css` (CSS vars).

> **Nguyên tắc số 1:** không hardcode màu/px rời rạc. Dùng token trong `tokens.ts`
> (`C`, `FONT`) hoặc CSS var `--wz-*`. Sửa design = sửa token, không rải giá trị khắp nơi.

---

## 1. Chủ đề & nền

- Luôn `data-theme="dark"`. Chỉ có dark mode.
- App **chiếm trọn viewport trình duyệt** (`100vw × 100vh`), không phải card nổi.
  Bố cục: cột dọc `flex` → title bar 44px (cố định) + vùng nội dung `flex:1`.
- Nền canvas `#121212`. Không dùng trắng thuần ở đâu cả.

## 2. Màu (token `C` / `--wz-*`)

| Token | Hex | Dùng cho |
|---|---|---|
| `canvas` | `#121212` | nền chính, nền input/nút phụ |
| `surfaceSoft` | `#161618` | title bar, tab strip |
| `surfaceCard` | `#1c1c1e` | thẻ nội dung, panel |
| `creamStrong` | `#2a2a2c` | tab/segment được chọn, track spinner |
| `darkElevated` | `#242426` | dropdown menu, modal |
| `hairline` | `#2f2f2f` | viền 1px chuẩn |
| `hairlineSoft` | `#262628` | divider trong thẻ |
| `ink` | `#fff` | tiêu đề, chữ chính |
| `bodyStrong` | `rgba(255,255,255,.92)` | đoạn nhấn |
| `body` | `rgba(255,255,255,.74)` | chữ thường |
| `muted` | `rgba(255,255,255,.58)` | phụ đề, nhãn |
| `mutedSoft` | `rgba(255,255,255,.42)` | caption, mã, chú thích mờ |
| **`primary`** | **`#FE2C55`** | CTA chính, nhấn thương hiệu (đỏ TikTok) |
| `primaryActive` | `#C71840` | trạng thái nhấn / gradient logo |
| `success` | `#2DD284` | trạng thái "đã xuất/xong" |
| `accentTeal` | `#25F4EE` | trạng thái "đã tạo giọng" |
| `accentAmber` | `#FFB332` | badge "nháp", tự động |
| `error` | `#c64545` | xoá, huỷ |

- Gradient thương hiệu: `linear-gradient(140deg,#FE2C55,#C71840)` (logo, endcard, cover CTA).
- **Ảnh chưa sinh** → placeholder gradient theo hue: `hueBg(h)` (radial warm). Không để ô trống.

## 3. Typography

3 họ chữ (Google Fonts, khai báo ở `index.html`):

| Vai trò | Font | Quy tắc |
|---|---|---|
| **Display** | `"Cormorant Garamond"` serif | **weight 500** (không bao giờ bold), letter-spacing âm (−.3 → −.8px). Dùng cho H1/H2, wordmark, số lớn. |
| **Body/UI** | `"Inter"` | 400 chữ thường · 500 nhãn/nút/tiêu đề nhỏ. |
| **Mono** | `"JetBrains Mono"` | mã (`WZ-XXXX`), timecode, %, số độ phân giải. |

Cỡ tiêu biểu: H1 trang 28–34px (display), H2 22–24, tiêu đề nhỏ 14–16 (Inter 500),
chữ thường 13.5–15, nhãn uppercase 11–12px letter-spacing 1.5px `muted`.

## 4. Hình khối & khoảng cách

- **Bo góc:** pill/switch/dot `9999px` · control nhỏ 5–8 · thẻ 12–13 · modal 16.
- **Viền:** luôn `1px solid var(--wz-hairline)` (đừng chế màu viền khác).
- **Padding màn hình:** ngang **44px**. Thẻ 15–18px. Gap lưới 12–15.
- **Nút:** cao 34/38/40/42/46px tuỳ ngữ cảnh.

## 5. Component chuẩn (dùng lại, đừng vẽ lại)

Ở `web/src/components/` — **ưu tiên tái sử dụng**, chỉ tạo mới khi thật sự khác:

- `ui.tsx`: `Button` (`variant: primary | ghost | dashed`), `IconButton`, `Display`,
  `Overline`, `Card`, `Spinner`, `Pill`, `ScreenHeader`, `Modal`, `scrollArea`.
- `Icon.tsx`: `<Icon name=… />` — SVG stroke 1.9, `viewBox 0 0 24 24`. Thêm icon mới vào
  bảng `PATHS`, đừng nhúng SVG rời trong screen.
- `Dropdown.tsx`: dropdown tuỳ biến (trigger + menu darkElevated + check chọn).
- `Window.tsx`: khung app (title bar + nội dung). Title bar: spacer trái · logo+wordmark
  giữa · nút Cài đặt phải. **Không** traffic-lights, **không** nút fullscreen.

Mẫu nút:
- **primary** = nền `primary`, chữ trắng, không viền — hành động chính mỗi màn (1 cái).
- **ghost** = nền `canvas` + viền hairline — hành động phụ.
- **dashed** = viền đứt + chữ `primary` — "Thêm …".

## 6. Trạng thái & phản hồi

- **Trạng thái video:** `Bản nháp` (amber) · `Đã tạo giọng` (teal) · `Đã xuất` (success).
  Pill có chấm 7px cùng màu. Logic ở `web/src/lib/format.ts` (`statusOf/statusLabel`).
- **Đang xử lý:** dùng `Spinner` (animation `wzspin`), không đổi layout.
- **Overlay tạo video:** che toàn màn, spinner 52px + stage text (`wzpulse`) + thanh %.
- Animation dùng chung (global.css): `wzeq` (equalizer), `wzspin`, `wzup` (vào step),
  `wzpulse`, `wzfade`. Đừng tự chế keyframe trùng mục đích.

## 7. Ngôn ngữ & giọng điệu

- **Toàn bộ UI tiếng Việt**, đúng nguyên văn nhãn trong mockup (vd "Dự án video",
  "Tạo video", "Xem trước & xuất", "Bản nháp"). Không tự dịch lại.
- Ngắn gọn, thân thiện. Phụ đề mô tả 1 dòng dưới tiêu đề.

## 8. Layout khung

- Title bar 44px `surfaceSoft`, viền dưới hairline; logo 26px gradient bo 8 + wordmark serif 16px.
- Màn quản lý/thư viện: header sticky (`top:0`, nền canvas) + vùng cuộn `scrollArea`.
- Editor (Project): tab strip → step rail (3 bước, khoá bằng icon `lock` đến khi có giọng)
  → thân cuộn. Bước bị khoá mờ 0.55, không cho click.

## 9. Checklist trước khi merge UI

- [ ] Chỉ dùng token `C`/`FONT`/`--wz-*`, không hardcode hex/px lạ.
- [ ] Tiêu đề dùng Display serif 500; mã/timecode dùng mono.
- [ ] Tái dùng `Button`/`Card`/`Icon`/`Dropdown`… thay vì vẽ lại.
- [ ] Mỗi màn tối đa 1 nút `primary`.
- [ ] Nhãn tiếng Việt đúng mockup.
- [ ] Có trạng thái loading/empty; ảnh trống → `hueBg`.
- [ ] `npx vite build --config web/vite.config.ts` xanh, không lỗi type.
