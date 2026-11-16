"""Kokoro text-to-speech for the Studio. Run with tools/tts-venv python:
    python studio/py/tts.py <spec.json> <out_dir>
spec = {"voice": "af_heart", "speed": 1.0, "lines": [{"id": "s1", "text": "..."}]}
Writes <out_dir>/<id>.wav and prints one JSON object {id: seconds} on the last line.
"""
import json
import os
import sys

import soundfile as sf
from kokoro_onnx import Kokoro

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))


def find_models():
    candidates = [
        (os.path.join(ROOT, "tools", "models", "kokoro", "kokoro-v1.0.onnx"), os.path.join(ROOT, "tools", "models", "kokoro", "voices-v1.0.bin")),
        (
            os.path.join(os.path.expanduser("~"), ".cache", "hyperframes", "tts", "models", "kokoro-v1.0.onnx"),
            os.path.join(os.path.expanduser("~"), ".cache", "hyperframes", "tts", "voices", "voices-v1.0.bin"),
        ),
    ]
    for m, v in candidates:
        if os.path.exists(m) and os.path.exists(v):
            return m, v
    sys.exit("Kokoro voice model not found. Run Install (scripts/install.ps1) to download it.")


spec = json.load(open(sys.argv[1], encoding="utf-8-sig"))
out = sys.argv[2]
os.makedirs(out, exist_ok=True)
model, voices = find_models()
k = Kokoro(model, voices)
lang = "en-gb" if spec["voice"].startswith("b") else "en-us"

durs = {}
for ln in spec["lines"]:
    samples, sr = k.create(ln["text"], voice=spec["voice"], speed=float(spec.get("speed", 1.0)), lang=lang)
    sf.write(os.path.join(out, ln["id"] + ".wav"), samples, sr)
    durs[ln["id"]] = round(len(samples) / sr, 3)
    print(f"voice {ln['id']} {durs[ln['id']]}s", flush=True)
print("DURATIONS " + json.dumps(durs))
