"""Audio QA on audio-work/final-mix.m4a: intelligibility (Whisper vs script), ducking depth, clipping.
python scripts/audio-qa.py   (tools/whisper-venv python, ffmpeg on PATH)
"""
import json
import re
import subprocess
import warnings

import numpy as np
import whisper

warnings.filterwarnings("ignore")
ROOT = r"C:\Users\pavlo\Desktop\Projects\AI Video Editor"
tl = json.load(open(ROOT + r"\video-projects\remotion-studio\src\explainer2\timeline.json"))
SR = 16000


def decode(path, ac=1):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", str(ac), "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


mix = decode(ROOT + r"\audio-work\final-mix.m4a")
music = decode(ROOT + r"\background_music.mp3")[: len(mix)]
print("peak mix", round(float(np.abs(mix).max()), 3), "(1.0 = full scale)")

# ducking: music level (original) vs mix level in windows with/without speech
def rms(x):
    return float(np.sqrt(np.mean(x**2) + 1e-12))

speech = np.zeros(len(mix), dtype=bool)
for ln in tl["lines"].values():
    speech[int(ln["t"] * SR): int(ln["end"] * SR)] = True
loud_music = music > -1  # placeholder
seg = SR  # 1 s windows
db = lambda v: 20 * np.log10(v + 1e-9)
rows = []
for i in range(0, len(mix) - seg, seg):
    sp = speech[i: i + seg].mean() > 0.8
    ns = speech[i: i + seg].mean() < 0.05
    rows.append((i // SR, sp, ns, db(rms(mix[i: i + seg])), db(rms(music[i: i + seg]))))
sp_rows = [r for r in rows if r[1] and r[4] > -40]
ns_rows = [r for r in rows if r[2] and r[4] > -40]
print("windows with speech:", len(sp_rows), " music-only windows:", len(ns_rows))
print("mix-to-original-music level, speech windows (dB, avg):", round(np.mean([r[3] for r in sp_rows]) - np.mean([r[4] for r in sp_rows]), 1))
print("mix-to-original-music level, music-only windows (dB, avg):", round(np.mean([r[3] for r in ns_rows]) - np.mean([r[4] for r in ns_rows]), 1))

# intelligibility: transcribe the final mix and compare with the script
model = whisper.load_model("small", device="cuda")
res = model.transcribe(mix, language="en", fp16=False, condition_on_previous_text=False)
heard = re.sub(r"[^a-z0-9 ]", "", " ".join(s["text"] for s in res["segments"]).lower()).split()
script = re.sub(r"[^a-z0-9 ]", "", " ".join(l["text"] for l in tl["lines"].values()).lower()).split()
import difflib
sm = difflib.SequenceMatcher(None, script, heard)
print("words in script:", len(script), " heard:", len(heard), " match ratio:", round(sm.ratio(), 3))
miss = [(" ".join(script[a:b]), " ".join(heard[c:d])) for tag, a, b, c, d in sm.get_opcodes() if tag != "equal"]
print("differences:", miss[:25])
