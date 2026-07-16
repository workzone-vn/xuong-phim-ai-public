#!/usr/bin/env python3
"""Stable Video Diffusion (SVD-XT) image-to-video — thử nghiệm trên Apple Silicon MPS.

Khác LTXV: KHÔNG có text prompt — chỉ ảnh + motion_bucket_id (cường độ chuyển động).
25 frames cố định (xt) @ fps tuỳ chọn → clip ~3-4s.

Usage:
  svd_animate.py <image> <output.mp4> [--motion 127] [--fps 7] [--width 576] [--height 1024] [--steps 25]
"""
import argparse
import sys
import time

import torch
from diffusers import StableVideoDiffusionPipeline
from diffusers.utils import export_to_video, load_image

REPO = "stabilityai/stable-video-diffusion-img2vid-xt"


def log(msg):
    print(f"[svd] {msg}", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("image")
    ap.add_argument("output")
    ap.add_argument("--motion", type=int, default=127, help="motion_bucket_id 1-255, càng cao chuyển động càng mạnh")
    ap.add_argument("--fps", type=int, default=7)
    ap.add_argument("--width", type=int, default=512)
    ap.add_argument("--height", type=int, default=896)
    ap.add_argument("--steps", type=int, default=25)
    ap.add_argument("--frames", type=int, default=25, help="số frame (14 = nhẹ RAM hơn)")
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    device = "mps" if torch.backends.mps.is_available() else "cpu"
    # fp16 trên MPS sinh NaN (video đen) với SVD → buộc dùng fp32, chậm hơn ~2x nhưng đúng.
    log(f"device={device} dtype=fp32")

    t0 = time.time()
    log("tải/nap SVD-XT (fp16 ~4.5GB lần đầu, nâng lên fp32 khi nạp)…")
    pipe = StableVideoDiffusionPipeline.from_pretrained(REPO, torch_dtype=torch.float32, variant="fp16")
    pipe.to(device)
    # MPS giới hạn kích thước buffer đơn — cắt attention thành lát để khỏi cấp phát ~40GB một khối.
    pipe.enable_attention_slicing()
    log(f"nạp model xong sau {time.time()-t0:.0f}s")

    image = load_image(args.image).resize((args.width, args.height))
    gen = torch.Generator(device=device).manual_seed(args.seed)
    t1 = time.time()
    log(f"sinh video {args.width}x{args.height} x{args.frames}f ({args.steps} bước, motion={args.motion})…")
    frames = pipe(
        image=image,
        width=args.width,
        height=args.height,
        num_frames=args.frames,
        num_inference_steps=args.steps,
        motion_bucket_id=args.motion,
        noise_aug_strength=0.02,
        fps=args.fps,
        decode_chunk_size=4,  # giảm RAM khi decode VAE
        generator=gen,
    ).frames[0]
    gen_s = time.time() - t1
    export_to_video(frames, args.output, fps=args.fps)
    log(f"XONG: {args.output} | sinh {gen_s:.0f}s | tổng {time.time()-t0:.0f}s")


if __name__ == "__main__":
    sys.exit(main())
