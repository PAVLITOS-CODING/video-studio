"""Place narration wavs on one timeline. Run with tools/tts-venv python:
    python studio/py/voice_track.py <layout.json> <out.wav>
layout = {"total": seconds, "items": [{"file": "path.wav", "start": seconds}]}
"""
import json
import sys

import numpy as np
import soundfile as sf

SR = 24000
layout = json.load(open(sys.argv[1], encoding="utf-8-sig"))
track = np.zeros(int(layout["total"] * SR) + SR, dtype=np.float64)
for it in layout["items"]:
    x, sr = sf.read(it["file"])
    if x.ndim > 1:
        x = x.mean(axis=1)
    if sr != SR:  # Kokoro is 24 kHz; resample defensively
        idx = np.linspace(0, len(x) - 1, int(len(x) * SR / sr))
        x = np.interp(idx, np.arange(len(x)), x)
    f = int(0.008 * SR)
    x = x.copy()
    x[:f] *= np.linspace(0, 1, f)
    x[-f:] *= np.linspace(1, 0, f)
    i = int(round(it["start"] * SR))
    j = min(len(track), i + len(x))
    track[i:j] += x[: j - i]
peak = np.abs(track).max()
if peak > 0:
    track *= 0.89 / peak
sf.write(sys.argv[2], track.astype(np.float32), SR)
print("ok")
