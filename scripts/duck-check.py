"""Measure how much the music is ducked while the narrator speaks (music stem only)."""
import json
import subprocess

import numpy as np

ROOT = r"C:\Users\pavlo\Desktop\Projects\AI Video Editor"
tl = json.load(open(ROOT + r"\video-projects\remotion-studio\src\explainer2\timeline.json"))
SR = 16000
TOTAL = tl["total"]
flt = (
    f"[0:a]atrim=0:{TOTAL},asetpts=PTS-STARTPTS,aformat=sample_rates=48000:channel_layouts=stereo,volume=0.62[m];"
    f"[1:a]aformat=sample_rates=48000:channel_layouts=mono,highpass=f=75,acompressor=threshold=0.09:ratio=3:attack=6:release=140:makeup=2,"
    f"pan=stereo|c0=c0|c1=c0[v];"
    f"[m][v]sidechaincompress=threshold=0.03:ratio=5:attack=18:release=520:makeup=1:level_sc=1[md];"
    f"[md]aresample={SR},pan=mono|c0=0.5*c0+0.5*c1[o]"
)
raw = subprocess.run(["ffmpeg", "-v", "error", "-i", ROOT + r"\background_music.mp3", "-i", ROOT + r"\audio-work\stems\voice.wav",
                      "-filter_complex", flt, "-map", "[o]", "-f", "f32le", "-"], capture_output=True, check=True).stdout
duck = np.frombuffer(raw, dtype=np.float32)
raw0 = subprocess.run(["ffmpeg", "-v", "error", "-i", ROOT + r"\background_music.mp3", "-af", f"atrim=0:{TOTAL},volume=0.62,aresample={SR},pan=mono|c0=0.5*c0+0.5*c1", "-f", "f32le", "-"],
                      capture_output=True, check=True).stdout
orig = np.frombuffer(raw0, dtype=np.float32)
n = min(len(duck), len(orig))
speech = np.zeros(n, dtype=bool)
for ln in tl["lines"].values():
    speech[int(ln["t"] * SR): int(ln["end"] * SR)] = True
db = lambda x: 20 * np.log10(np.sqrt(np.mean(x**2)) + 1e-9)
sp, ns = [], []
for i in range(0, n - SR, SR):
    o = db(orig[i:i + SR])
    if o < -35:
        continue
    d = db(duck[i:i + SR]) - o
    (sp if speech[i:i + SR].mean() > 0.8 else ns if speech[i:i + SR].mean() < 0.05 else []).append(d)
print("music gain change while narrator speaks: %.1f dB (n=%d)" % (np.mean(sp), len(sp)))
print("music gain change in speech-free passages: %.1f dB (n=%d)" % (np.mean(ns), len(ns)))
