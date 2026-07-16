#!/usr/bin/env python3
"""LTXV image-to-video (local, Apple Silicon MPS).

Usage:
  ltxv_animate.py <image> <output.mp4> --prompt "..." [--seconds 4] [--width 512] [--height 896] [--steps 8]

Model: LTX-Video 2B distilled (Lightricks) — 8 steps, guidance 1.0.
Weights cache: HF_HOME (mặc định ~/.cache/huggingface).
"""
import argparse
import sys
import time

import torch
from diffusers import (
    AutoencoderKLLTXVideo,
    FlowMatchEulerDiscreteScheduler,
    LTXConditionPipeline,
    LTXVideoTransformer3DModel,
)
from diffusers.pipelines.ltx.pipeline_ltx_condition import LTXVideoCondition
from diffusers.utils import export_to_video, load_image

REPO = "Lightricks/LTX-Video"  # diffusers layout: tokenizer + text_encoder + vae + scheduler
DISTILLED_FILES = {
    "2b": "https://huggingface.co/Lightricks/LTX-Video/blob/main/ltxv-2b-0.9.8-distilled.safetensors",
    "13b": "https://huggingface.co/Lightricks/LTX-Video/blob/main/ltxv-13b-0.9.8-distilled.safetensors",
}
# Model distilled: BẮT BUỘC timesteps custom + decode_timestep, không thì frame vỡ nhiễu.
DISTILLED_TIMESTEPS = [1000, 993, 987, 981, 975, 909, 725, 0.03]


def log(msg):
    print(f"[ltxv] {msg}", flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("image")
    ap.add_argument("output")
    ap.add_argument("--prompt", required=True)
    ap.add_argument("--negative", default="worst quality, inconsistent motion, blurry, jittery, distorted, watermark, text artifacts")
    ap.add_argument("--seconds", type=float, default=4.0)
    ap.add_argument("--fps", type=int, default=24)
    ap.add_argument("--width", type=int, default=512)
    ap.add_argument("--height", type=int, default=896)
    ap.add_argument("--steps", type=int, default=8)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--model", choices=["2b", "13b"], default="2b")
    args = ap.parse_args()

    device = "mps" if torch.backends.mps.is_available() else "cpu"
    dtype = torch.bfloat16
    log(f"device={device} dtype=bf16")

    # num_frames phải ≡ 1 (mod 8) với LTX
    n = int(round(args.seconds * args.fps))
    num_frames = max(9, (n // 8) * 8 + 1)

    t0 = time.time()
    distilled_file = DISTILLED_FILES[args.model]
    log(f"tải/nap transformer {args.model} distilled…")
    try:
        transformer = LTXVideoTransformer3DModel.from_single_file(distilled_file, torch_dtype=dtype)
        # VAE cũng lấy từ chính file distilled — VAE 0.9.5 của repo gốc không khớp 0.9.8.
        vae = AutoencoderKLLTXVideo.from_single_file(distilled_file, torch_dtype=dtype)
        log(f"transformer+vae: {args.model}-0.9.8-distilled (8 bước)")
    except Exception as e:  # mapping single-file lỗi → dùng component mặc định của repo (dev, nhiều bước hơn)
        log(f"single-file thất bại ({type(e).__name__}: {e}) — fallback component repo")
        transformer = vae = None

    log("tải/nap pipeline (T5 text encoder ~19GB lần đầu)…")
    kwargs = {"torch_dtype": dtype}
    if transformer is not None:
        kwargs["transformer"] = transformer
        kwargs["vae"] = vae
    pipe = LTXConditionPipeline.from_pretrained(REPO, **kwargs)
    # Scheduler của repo gốc bật dynamic_shifting → không nhận timesteps thủ công của bản
    # distilled; dùng scheduler config của repo distilled chính chủ.
    pipe.scheduler = FlowMatchEulerDiscreteScheduler.from_pretrained(
        "Lightricks/LTX-Video-0.9.7-distilled", subfolder="scheduler")
    pipe.to(device)
    pipe.vae.enable_tiling()
    log(f"nạp model xong sau {time.time()-t0:.0f}s")

    image = load_image(args.image)
    cond = LTXVideoCondition(image=image, frame_index=0)
    gen = torch.Generator(device=device).manual_seed(args.seed)

    common = dict(
        width=args.width,
        height=args.height,
        num_frames=num_frames,
        timesteps=DISTILLED_TIMESTEPS,
        guidance_scale=1.0,  # distilled: không CFG → không cần negative embeds
        decode_timestep=0.05,
        decode_noise_scale=0.025,
        generator=gen,
    )
    if args.model == "13b":
        # 13B bf16 ~27GB — encode prompt xong giải phóng T5 (~9.5GB) để khỏi chạm trần RAM.
        import gc
        with torch.no_grad():
            pe, pam, _, _ = pipe.encode_prompt(
                prompt=args.prompt, negative_prompt=None,
                do_classifier_free_guidance=False, device=device)
        pipe.text_encoder = None
        gc.collect()
        torch.mps.empty_cache()
        log("đã giải phóng text encoder")
        common.update(prompt_embeds=pe, prompt_attention_mask=pam)
    else:
        common.update(prompt=args.prompt, negative_prompt=args.negative)

    t1 = time.time()
    log(f"sinh video {args.width}x{args.height} x{num_frames}f (distilled {len(DISTILLED_TIMESTEPS)} bước)…")
    frames = pipe(conditions=[cond], **common).frames[0]
    gen_s = time.time() - t1
    export_to_video(frames, args.output, fps=args.fps)
    log(f"XONG: {args.output} | sinh {gen_s:.0f}s | tổng {time.time()-t0:.0f}s")


if __name__ == "__main__":
    sys.exit(main())
