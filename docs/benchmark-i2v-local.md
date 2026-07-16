# Benchmark: Image-to-Video local trên MacBook M5 Pro 48GB

**Ngày:** 04–05/07/2026 · **Mục tiêu:** chọn model tạo chuyển động hoạt hình từ ảnh cảnh stickman
cho tính năng "Tạo chuyển động" (bước Timeline), chạy hoàn toàn local.

**Phương pháp:** cùng một ảnh cảnh thật (`scene_1` của WZ-JZLZ — robot trước tường 100 cánh cửa),
cùng prompt chuyển động nhẹ kiểu cartoon, đo thời gian + soi frame. Máy: MacBook Pro M5 Pro,
48GB unified memory, PyTorch MPS + diffusers (venv `WZ/.ltxv-venv`).

## Kết quả tổng hợp

| Model | Tham số | Tải về | Kết quả | Tốc độ đo được | Chất lượng |
|---|---|---|---|---|---|
| **LTX-Video 2B distilled 0.9.8** ✅ | 2B, 8 bước, không CFG | ~26GB (T5 19GB + 2B 6.3GB) | **Chạy ổn định** | **~60s / clip 4s** 512×896 | Tốt: chuyển động mượt, giữ nét cartoon; chi tiết phụ dày đặc (mũi tên, đám đông) hơi tan chảy ở giây cuối |
| LTX-Video 13B distilled | 13B | 28.6GB (chưa tải xong) | Chưa thử hết (phiên bị ngắt) | — | — |
| Wan2.2 TI2V-5B ❌ | 5B, CFG 2 lượt | 34GB | Chạy được sau 4 lần thử | ~4 phút / clip 1.4s 416×736 | **Cháy màu neon nặng** cả 2 cấu hình (20/30 bước) — do chạy xa resolution gốc 704×1280, cấu hình gốc thì OOM |
| SVD-XT (stability-ai) ❌ | ~2.3B UNet, 25 bước | 4.5GB | **Không ra nổi 1 frame hợp lệ** | (197s/lần chạy hỏng) | fp16 → NaN video đen (lỗi đã biết trên MPS); fp32 → OOM kill; 576×1024 → vượt buffer MPS |
| HunyuanVideo 1.5 480p I2V ❌ | 8.3B + text encoder 7B | 54GB | **OOM ở bước decode VAE** sau khi chạy hết 30 bước | ~100s/bước → **~50 phút / clip 1.4s** 480×832 | Không có output; kể cả thành công cũng chậm hơn LTXV ~140× tính trên mỗi giây video |
| HunyuanVideo I2V 13B (bản gốc user gửi) | 13B + LLaVA 8B | 43.6GB bf16 | **Không thử** — weights bf16 ≈ tổng RAM máy, chắc chắn OOM | — | — |
| Wan2.2 I2V/T2V-A14B, S2V, Animate-14B | 14B MoE | — | **Không thử** — yêu cầu ~80GB VRAM | — | — |

## Chi tiết từng model

### LTX-Video 2B distilled — ✅ CHỌN
- Repo: `Lightricks/LTX-Video` (diffusers) + single-file `ltxv-2b-0.9.8-distilled.safetensors`.
- Bẫy đã gặp và cách sửa (đều đã nằm trong `scripts/ltxv_animate.py`):
  1. Model distilled **bắt buộc** timesteps riêng `[1000, 993, 987, 981, 975, 909, 725, 0.03]`,
     `guidance_scale=1.0`, `decode_timestep=0.05`, `decode_noise_scale=0.025` — thiếu là frame vỡ nhiễu.
  2. **VAE phải cùng bản 0.9.8 với transformer** (load cả hai từ single-file); dùng VAE 0.9.5
     của repo gốc → nhiễu.
  3. Scheduler lấy từ `Lightricks/LTX-Video-0.9.7-distilled` (repo gốc bật dynamic_shifting,
     không nhận timesteps thủ công).
- 3 clip mẫu: `public/demo-ltxv/scene1_robot-nervous.mp4`, `scene4_robot-overwhelmed.mp4`,
  `scene8_mcp-hero-punch.mp4`.
- Ước tính video 15 cảnh: **~15–17 phút** chạy nền (model giữ trong RAM, nạp 1 lần ~18s).

### Wan2.2 TI2V-5B — ❌ (giới hạn phần cứng, không phải model tồi)
- Repo: `Wan-AI/Wan2.2-TI2V-5B-Diffusers`. Script: `scripts/wan_animate.py`.
- 4 lần thử: 480×864×49f OOM → +free text encoder + attention slicing vẫn bị OS kill →
  chỉ sống ở 416×736×33f. Ở mức đó màu cháy sáng neon (2 mẫu: `scene1_wan.mp4`, `scene1_wan30.mp4`).
- Trên GPU CUDA 24GB+ chạy đúng 704×1280 sẽ khác — giữ script để dùng khi có máy mạnh.

### SVD-XT (`stability-ai/generative-models`) — ❌
- Repo: `stabilityai/stable-video-diffusion-img2vid-xt`. Script: `scripts/svd_animate.py`.
- Kiến trúc 2023, **không nhận text prompt** (chỉ ảnh + motion_bucket_id) — vốn đã không hợp
  use case cần điều khiển nội dung chuyển động.
- 4 cấu hình đều fail trên MPS: buffer 39.5GB / OOM kill / fp16 NaN đen / fp32 OOM.

### HunyuanVideo (Tencent) — ❌
- Bản 13B gốc: loại từ vòng tính toán (weights 43.6GB bf16 ≈ RAM máy).
- Bản 1.5 (8.3B, mới 11/2025): `hunyuanvideo-community/HunyuanVideo-1.5-Diffusers-480p_i2v`,
  script `scripts/hyv_animate.py`. Nạp bf16 ổn (99s), sinh 30 bước @480×832×33f hết ~50 phút
  rồi **OOM đúng lúc decode VAE**. Tốc độ ~100s/bước là án loại độc lập với lỗi OOM.
- Bẫy vặt: pipeline không nhận `width/height` (tự suy từ ảnh vào); HF hub revalidate cache
  có thể treo vô hạn khi mạng chập chờn → chạy `HF_HUB_OFFLINE=1` khi cache đã đủ.

## Kết luận & khuyến nghị

1. **Tích hợp LTXV 2B distilled** làm engine mặc định cho "Tạo chuyển động" — lựa chọn duy nhất
   vừa chạy ổn định vừa đủ nhanh để dùng hằng ngày trên máy 48GB.
2. Thiết kế lớp engine **cắm được** (mỗi model = 1 script Python cùng giao diện CLI:
   `<image> <output> --prompt --seconds --width --height`): đã có sẵn 4 script, sau này có máy
   CUDA chỉ việc trỏ sang `wan_animate.py`/`hyv_animate.py`.
3. Mẹo prompt cho LTXV với tranh cartoon: chuyển động nhẹ + camera tĩnh hoặc push-in chậm;
   tránh cảnh nhiều vật thể nhỏ dày đặc (dễ tan chảy); clip 2–4s.
4. Bài học MPS chung: fp16 dễ NaN (dùng bf16/fp32); model >5B phải giải phóng text encoder
   sau encode; luôn bật attention slicing + VAE tiling; RAM 48GB là trần thực dụng cho ~2–3B.

## Tài sản

- Scripts: `scripts/ltxv_animate.py` · `scripts/wan_animate.py` · `scripts/svd_animate.py` · `scripts/hyv_animate.py`
- Video mẫu: `public/demo-ltxv/`
- Venv: `WZ/.ltxv-venv` (PyTorch 2.8 MPS + diffusers 0.36) · Cache model: `~/.cache/huggingface` (~120GB — có thể xoá phần Wan/Hunyuan nếu cần lấy lại đĩa)
