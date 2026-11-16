"""Local Whisper transcription -> .srt, .vtt, .json (word timestamps), .txt

Usage (from the project root):
  tools\\whisper-venv\\Scripts\\python.exe scripts\\transcribe.py <audio-or-video> [--model small] [--language en] [--out DIR]

Runs fully offline once the model is cached. Uses the GPU when available.
Needs ffmpeg on PATH (scripts\\env.ps1 handles that).
"""
import argparse
import json
import sys
from pathlib import Path

import torch
import whisper
from whisper.utils import get_writer


def main() -> int:
    p = argparse.ArgumentParser()
    p.add_argument("media")
    p.add_argument("--model", default="small", help="tiny|base|small|medium (small fits a 4 GB GPU)")
    p.add_argument("--language", default=None, help="e.g. en; omit to auto-detect")
    p.add_argument("--out", default=None, help="output dir (default: next to the media file)")
    a = p.parse_args()

    media = Path(a.media).resolve()
    out = Path(a.out).resolve() if a.out else media.parent
    out.mkdir(parents=True, exist_ok=True)

    device = "cuda" if torch.cuda.is_available() else "cpu"
    print(f"[whisper] model={a.model} device={device}", file=sys.stderr)
    model = whisper.load_model(a.model, device=device)
    # fp16=False: GTX 16xx cards have unreliable fp16 and Whisper's fp32 path is safe.
    result = model.transcribe(
        str(media), language=a.language, word_timestamps=True, fp16=False, verbose=False
    )

    for fmt in ("srt", "vtt", "txt"):
        get_writer(fmt, str(out))(result, str(media), {"max_line_width": 42, "max_line_count": 2, "highlight_words": False})
    (out / f"{media.stem}.json").write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
    print(result["text"].strip())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
