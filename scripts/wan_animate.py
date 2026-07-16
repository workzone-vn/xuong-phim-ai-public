#!/usr/bin/env python3
"""Wan2.2 TI2V-5B image-to-video — thử nghiệm trên Apple Silicon MPS (diffusers).

Có text prompt như LTXV. Chậm hơn nhiều (CFG 2 lượt forward/bước, mặc định 50 bước).
Ràng buộc: width/height chia hết 16; num_frames = 4k+1.

Usage:
  wan_animate.py <image> <output.mp4> --prompt "..." [--seconds 2] [--width 480] [--height 864] [--steps 30]
"""
import argparse
import sys
import time

import torch
from diffusers import WanImageToVideoPipeline
from diffusers.utils import export_to_video, load_image

REPO = "Wan-AI/Wan2.2-TI2V-5B-Diffusers"
NEG = "màu sắc loè loẹt, quá sáng, tĩnh, chi tiết mờ, phụ đề, chữ, watermark, biến dạng, dị dạng, tay lỗi, ngón tay dính nhau, hình tĩnh không chuyển động"


def log(msg):
    print(f"[wan] {msg}", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("image")
    ap.add_argument("output")
    ap.add_argument("--prompt", required=True)
    ap.add_argument("--negative", default=NEG)
    ap.add_argument("--seconds", type=float, default=2.0)
    ap.add_argument("--fps", type=int, default=24)
    ap.add_argument("--width", type=int, default=480)
    ap.add_argument("--height", type=int, default=864)
    ap.add_argument("--steps", type=int, default=30)
    ap.add_argument("--guidance", type=float, default=5.0)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    device = "mps" if torch.backends.mps.is_available() else "cpu"
    log(f"device={device} dtype=bf16")

    t0 = time.time()
    log("tải/nap Wan2.2 TI2V-5B (~34GB lần đầu)…")
    pipe = WanImageToVideoPipeline.from_pretrained(REPO, torch_dtype=torch.bfloat16)
    pipe.to(device)
    try:
        pipe.vae.enable_tiling()
    except Exception:
        pass
    pipe.enable_attention_slicing()
    log(f"nạp model xong sau {time.time()-t0:.0f}s")

    # num_frames = 4k+1
    n = int(round(args.seconds * args.fps))
    num_frames = max(5, (n // 4) * 4 + 1)

    image = load_image(args.image).resize((args.width, args.height))
    gen = torch.Generator(device=device).manual_seed(args.seed)

    # Encode prompt xong giải phóng UMT5 (~6GB) trước khi sinh — RAM 48GB rất sát trần.
    import gc
    with torch.no_grad():
        pe, npe = pipe.encode_prompt(
            prompt=args.prompt, negative_prompt=args.negative,
            do_classifier_free_guidance=True, device=device)
    pipe.text_encoder = None
    gc.collect()
    torch.mps.empty_cache()
    log("đã giải phóng text encoder")

    t1 = time.time()
    log(f"sinh video {args.width}x{args.height} x{num_frames}f ({args.steps} bước, CFG {args.guidance})…")
    frames = pipe(
        image=image,
        prompt_embeds=pe,
        negative_prompt_embeds=npe,
        width=args.width,
        height=args.height,
        num_frames=num_frames,
        num_inference_steps=args.steps,
        guidance_scale=args.guidance,
        generator=gen,
    ).frames[0]
    gen_s = time.time() - t1
    export_to_video(frames, args.output, fps=args.fps)
    log(f"XONG: {args.output} | sinh {gen_s:.0f}s | tổng {time.time()-t0:.0f}s")


if __name__ == "__main__":
    sys.exit(main())
