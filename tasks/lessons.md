# Xưởng Phim AI — Lessons

- Vendoring an ESM pipeline: the only fragile part is path anchors (`PIPELINE_ROOT`, `SCRIPTS_DIR`, `WEB_DIST`) and cross-dir imports (`../../gui/shared`). Fix those first, then `npm test` catches the rest.

- CTA/brand là NGUỒN SỰ THẬT ở thư viện (gui/settings.json); script chỉ giữ bản sao để render. Mọi chỗ gán `cta_id` phải đi qua `ctaScriptPatch` + propagation (`syncScriptsCta`) — đừng bao giờ lưu mỗi cái id.
- Đừng tự bịa fallback hiển thị thương hiệu (WORK•ZONE): user muốn "trống = ẩn hẳn". Với nội dung brand/hiển thị, trống nghĩa là không render, không phải giá trị mặc định.
- Timeline UI: mọi track (ruler/waveform/ảnh/playhead) phải cùng hệ toạ độ thời gian phủ TOÀN BỘ video (thân + CTA); số thanh waveform tính từ bề rộng thật (pitch px/thanh), không ước lượng.
- Server chạy `node server/index.mjs` KHÔNG watch — sửa server xong phải nhắc user restart `npm run gui`; chỉ frontend là HMR.

- Image-to-video local trên M5 Pro 48GB (benchmark 07/2026): LTXV 2B distilled là lựa chọn duy nhất dùng được (~60s/clip 4s 512x896, diffusers MPS bf16). LTX distilled BẮT BUỘC: timesteps [1000,993,987,981,975,909,725,0.03] + decode_timestep 0.05 + VAE cùng bản với transformer (lệch bản → frame vỡ nhiễu). SVD-XT: chết trên MPS (fp16 NaN đen, fp32 OOM). Wan2.2 5B: chạy nổi chỉ ở 416x736 và cháy màu neon — không dùng.
- HunyuanVideo trên M5 Pro 48GB: bản 13B loại từ vòng số học (weights 43.6GB bf16); bản 1.5 8.3B chạy hết 30 bước (~100s/bước, ~50 phút/clip 1.4s) rồi OOM lúc decode VAE — quá chậm bất kể OOM. Chi tiết: docs/benchmark-i2v-local.md.
- Thêm loại media mới dưới public/ (vd anim/) thì PHẢI thêm route proxy tương ứng vào web/vite.config.ts — thiếu là SPA fallback trả index.html với status 200, <video> đen hình không báo lỗi mạng (chỉ lộ qua video.error=4 + Range request trả 200 thay vì 206).
- Song song hoá LTXV trên MPS: GPU là nút cổ chai duy nhất — 2 tiến trình cùng lúc CHẬM hơn tuần tự ~30% (đo 296s vs ~230s cho 2 cảnh) + gấp đôi RAM. Worker pool giữ lại nhưng LTXV_CONCURRENCY mặc định 1; chỉ tăng trên GPU rời/CUDA.
