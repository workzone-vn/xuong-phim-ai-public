#!/usr/bin/env python3
"""HunyuanVideo 1.5 (8.3B) image-to-video 480p — thử nghiệm trên Apple Silicon MPS.

Usage:
  hyv_animate.py <image> <output.mp4> --prompt "..." [--seconds 1.4] [--width 480] [--height 832] [--steps 30]
"""
import argparse
import gc
import sys
import time

import torch
from diffusers import HunyuanVideo15ImageToVideoPipeline
from diffusers.utils import export_to_video, load_image

REPO = "hunyuanvideo-community/HunyuanVideo-1.5-Diffusers-480p_i2v"


def log(msg):
    print(f"[hyv] {msg}", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("image")
    ap.add_argument("output")
    ap.add_argument("--prompt", required=True)
    ap.add_argument("--seconds", type=float, default=1.4)
    ap.add_argument("--fps", type=int, default=24)
    ap.add_argument("--width", type=int, default=480)
    ap.add_argument("--height", type=int, default=832)
    ap.add_argument("--steps", type=int, default=30)
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    device = "mps" if torch.backends.mps.is_available() else "cpu"
    log(f"device={device} dtype=bf16")

    t0 = time.time()
    log("tải/nap HunyuanVideo 1.5 480p i2v (~54GB fp32 lần đầu, nạp bf16)…")
    pipe = HunyuanVideo15ImageToVideoPipeline.from_pretrained(REPO, torch_dtype=torch.bfloat16)
    pipe.to(device)
    for fn in ("enable_attention_slicing",):
        try:
            getattr(pipe, fn)()
        except Exception:
            pass
    try:
        pipe.vae.enable_tiling()
    except Exception:
        pass
    log(f"nạp model xong sau {time.time()-t0:.0f}s")

    n = int(round(args.seconds * args.fps))
    num_frames = max(5, (n // 4) * 4 + 1)  # 4k+1

    image = load_image(args.image).resize((args.width, args.height))
    gen = torch.Generator(device=device).manual_seed(args.seed)
    t1 = time.time()
    log(f"sinh video {args.width}x{args.height} x{num_frames}f ({args.steps} bước)…")
    # Pipeline tự suy kích thước từ ảnh vào (đã resize ở trên) — không nhận width/height.
    frames = pipe(
        image=image,
        prompt=args.prompt,
        num_frames=num_frames,
        num_inference_steps=args.steps,
        generator=gen,
    ).frames[0]
    gen_s = time.time() - t1
    export_to_video(frames, args.output, fps=args.fps)
    log(f"XONG: {args.output} | sinh {gen_s:.0f}s | tổng {time.time()-t0:.0f}s")


if __name__ == "__main__":
    sys.exit(main())
