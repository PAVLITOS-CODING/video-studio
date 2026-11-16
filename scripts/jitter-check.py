"""Compare ambient micro-motion between two silent renders.
python scripts/jitter-check.py a.mp4 b.mp4
Micro-motion frame = mean abs luminance change vs previous frame between 0.01 and 0.5 (on 0-255 scale,
480x270): too small to be an intentional move, but not zero -> reads as shimmer/trembling.
"""
import subprocess
import sys

import numpy as np

W, H = 480, 270


def diffs(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vf", f"scale={W}:{H},format=gray", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
    f = np.frombuffer(raw, dtype=np.uint8).reshape(-1, H, W).astype(np.float32)
    return np.abs(np.diff(f, axis=0)).mean(axis=(1, 2))


a, b = diffs(sys.argv[1]), diffs(sys.argv[2])
n = min(len(a), len(b))
a, b = a[:n], b[:n]
for name, d in (("v1", a), ("v2", b)):
    micro = ((d > 0.01) & (d < 0.5)).mean()
    still = (d <= 0.01).mean()
    print("%s: micro-motion frames %.1f%% | fully still frames %.1f%% | mean motion %.3f" % (name, micro * 100, still * 100, d.mean()))
print()
print("windows (4 s) where v2 still has sustained micro-motion (>0.12 avg while below 0.5):")
for s in range(0, n // 30 - 3, 4):
    seg = b[s * 30:(s + 4) * 30]
    mm = seg[(seg > 0.01) & (seg < 0.5)]
    if len(mm) > 60 and mm.mean() > 0.12:
        print("  %3d-%3ds  v1 mean %.3f -> v2 mean %.3f  (micro frames %d/120)" % (s, s + 4, a[s * 30:(s + 4) * 30].mean(), seg.mean(), len(mm)))
