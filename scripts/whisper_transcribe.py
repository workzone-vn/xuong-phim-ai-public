#!/usr/bin/env python3
"""Transcribe an audio file to timestamped segments using faster-whisper.
Usage: whisper_transcribe.py <audio_path> [lang] [model]
Prints JSON {"segments":[{"start","end","text"}], "duration"} to stdout.
On missing dependency, prints {"error": ...} to stderr and exits 2."""
import sys, json

def main():
    if len(sys.argv) < 2:
        print(json.dumps({"error": "thiếu đường dẫn audio"}), file=sys.stderr); sys.exit(2)
    audio = sys.argv[1]
    lang = sys.argv[2] if len(sys.argv) > 2 else "vi"
    model_name = sys.argv[3] if len(sys.argv) > 3 else "base"
    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print(json.dumps({"error": "faster-whisper chưa được cài. Chạy: pip install faster-whisper"}), file=sys.stderr); sys.exit(2)
    try:
        model = WhisperModel(model_name, device="cpu", compute_type="int8")
        segments, info = model.transcribe(audio, language=lang, vad_filter=True, word_timestamps=True)
        segs = []
        words = []
        for s in segments:
            segs.append({"start": round(s.start, 2), "end": round(s.end, 2), "text": s.text.strip()})
            for w in (s.words or []):
                txt = w.word.strip()
                if txt:
                    words.append({"start": round(w.start, 2), "end": round(w.end, 2), "text": txt})
        print(json.dumps({"segments": segs, "words": words, "duration": round(getattr(info, "duration", 0.0), 2)}))
    except Exception as e:
        print(json.dumps({"error": str(e)}), file=sys.stderr); sys.exit(3)

if __name__ == "__main__":
    main()
