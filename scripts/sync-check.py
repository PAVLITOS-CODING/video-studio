"""For key events: time of the biggest visual change (video) vs biggest audio onset (mix) in +-0.4 s."""
import json
import subprocess

import numpy as np

ROOT = r"C:\Users\pavlo\Desktop\Projects\AI Video Editor"
tl = json.load(open(ROOT + r"\video-projects\remotion-studio\src\explainer2\timeline.json"))
E = tl["events"]
VID = ROOT + r"\temp-render\final-silent.mp4"
AUD = ROOT + r"\audio-work\final-mix.m4a"
SR = 16000
W, H = 192, 108


def audio_env():
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", AUD, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    a = np.abs(np.frombuffer(raw, dtype=np.float32))
    w = int(0.005 * SR)
    return np.convolve(a, np.ones(w) / w, mode="same")


def frames(t0, t1):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(t0), "-t", str(t1 - t0), "-i", VID, "-vf", f"scale={W}:{H},format=gray", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
    f = np.frombuffer(raw, dtype=np.uint8).reshape(-1, H, W).astype(np.float32)
    return f


env = audio_env()
cases = [("banner slam", E["slam"]), ("logo hit", E["logoHit"]), ("card on drop", E["cardHit"]), ("tap click", E["dClick"]),
         ("card opens", E["cardOpen"]), ("step-4 card", E["k4"] + 0.55), ("toggle on", E["toggle"]), ("close logo", E["closeLogo"])]
for name, t in cases:
    a0, a1 = t - 0.4, t + 0.4
    seg = env[int(a0 * SR): int(a1 * SR)]
    # onset = biggest positive jump in the smoothed envelope
    d = np.diff(seg)
    at = a0 + np.argmax(d) / SR
    f = frames(a0, a1)
    diffs = np.abs(np.diff(f, axis=0)).mean(axis=(1, 2))
    vt = a0 + (np.argmax(diffs) + 1) / 30.0
    print("%-14s expected %.2f | audio onset %.2f | biggest visual change %.2f | audio-video offset %+.0f ms" % (name, t, at, vt, (at - vt) * 1000))
