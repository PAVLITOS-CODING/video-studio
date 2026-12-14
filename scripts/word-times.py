"""Whisper word timestamps for every narration wav. Run with tools/whisper-venv python.
python scripts/word-times.py <voice_dir> <out.json>
"""
import json
import os
import sys
import warnings

warnings.filterwarnings("ignore")
import torch
import whisper

vd, out = sys.argv[1], sys.argv[2]
model = whisper.load_model("small", device="cuda" if torch.cuda.is_available() else "cpu")
res = {}
for f in sorted(os.listdir(vd)):
    if not f.endswith(".wav"):
        continue
    r = model.transcribe(os.path.join(vd, f), language="en", word_timestamps=True, fp16=False, condition_on_previous_text=False)
    words = []
    for seg in r["segments"]:
        for w in seg.get("words", []):
            words.append({"w": w["word"].strip(), "s": round(float(w["start"]), 3), "e": round(float(w["end"]), 3)})
    res[f[:-4]] = words
    print(f, " ".join(w["w"] for w in words))
json.dump(res, open(out, "w", encoding="utf-8"), indent=1)
