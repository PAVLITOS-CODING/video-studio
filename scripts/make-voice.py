"""Generate one wav per narration line with local Kokoro-82M (kokoro-onnx).
Run with tools/tts-venv python:  python scripts/make-voice.py <narration.json> <out_dir>
Writes <out_dir>/<id>.wav (24 kHz mono) and <out_dir>/durations.json.
"""
import json
import os
import sys

import soundfile as sf
from kokoro_onnx import Kokoro

spec = json.load(open(sys.argv[1], encoding="utf-8-sig"))
out = sys.argv[2]
os.makedirs(out, exist_ok=True)
cache = os.path.join(os.path.expanduser("~"), ".cache", "hyperframes", "tts")
k = Kokoro(os.path.join(cache, "models", "kokoro-v1.0.onnx"), os.path.join(cache, "voices", "voices-v1.0.bin"))

durs = {}
for ln in spec["lines"]:
    samples, sr = k.create(ln["text"], voice=spec["voice"], speed=spec["speed"], lang="en-us")
    path = os.path.join(out, ln["id"] + ".wav")
    sf.write(path, samples, sr)
    durs[ln["id"]] = round(len(samples) / sr, 3)
    print(ln["id"], durs[ln["id"]])
json.dump(durs, open(os.path.join(out, "durations.json"), "w"), indent=1)
print("total speech", round(sum(durs.values()), 1), "s")
