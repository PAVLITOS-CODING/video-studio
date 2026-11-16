"""Social ad mix (same chain as v3): re-cut music + voice + SFX, ducking, loudness.
python scripts/mix-audio-social.py  -> audio-work/final-mix-social.m4a
"""
import json
import os
import subprocess

import numpy as np
import soundfile as sf
import soxr

ROOT = r"C:\Users\pavlo\Desktop\Projects\AI Video Editor"
SR = 48000
tl = json.load(open(ROOT + r"\video-projects\remotion-studio\src\social\timeline.json"))
TOTAL = tl["total"]
N = int(TOTAL * SR) + SR  # 1 s of headroom
SFX_DIR = ROOT + r"\.claude\skills\media-use\audio\assets\sfx"
os.makedirs(ROOT + r"\audio-work\stems-social", exist_ok=True)


def ff_decode(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64)


# ---- music: concatenate bar-aligned segments, crossfading each junction ----
src = ff_decode(ROOT + r"\background_music.mp3")
XF = 0.14
nx = int(XF * SR)
t_ = np.linspace(0, np.pi / 2, nx)
fin, fout = np.sin(t_)[:, None], np.cos(t_)[:, None]  # equal power
music = np.zeros((N, 2))
for i, s in enumerate(tl["music"]):
    a, b = int(s["src0"] * SR), int(s["src1"] * SR)
    v0 = int(round(s["v0"] * SR))
    seg = src[a:b].copy()
    if i > 0:
        seg[:nx] *= fin
    seg = seg[: N - v0]  # the ad ends before the music does; the tail is faded out in the mix
    music[v0: v0 + len(seg)] += seg
    if i + 1 < len(tl["music"]):
        tail = src[b: b + nx].copy() * fout  # continue past the cut and fade out under the next segment's fade-in
        music[v0 + len(seg): v0 + len(seg) + nx] += tail
sf.write(ROOT + r"\audio-work\stems-social\music.wav", music.astype(np.float32), SR)


def put(buf, sig, t, gain=1.0):
    i = int(round(t * SR))
    j = min(len(buf), i + len(sig))
    if j > i:
        buf[i:j] += sig[: j - i] * gain


# ---- voice ----
voice = np.zeros(N)
for lid, ln in tl["lines"].items():
    x, sr = sf.read(ROOT + rf"\audio-work\voice-social\{lid}.wav")
    if x.ndim > 1:
        x = x.mean(axis=1)
    x = soxr.resample(x, sr, SR)
    f = int(0.008 * SR)
    x[:f] *= np.linspace(0, 1, f)
    x[-f:] *= np.linspace(1, 0, f)
    put(voice, x, ln["t"])
voice *= 0.89 / np.abs(voice).max()
sf.write(ROOT + r"\audio-work\stems-social\voice.wav", voice.astype(np.float32), SR)


# ---- sfx (first audible hit aligned to the cue) ----
def load_sfx(name, src_start=0.0, dur=None):
    a = ff_decode(os.path.join(SFX_DIR, name + ".mp3"))[int(src_start * SR):]
    if dur is not None:
        a = a[: int(dur * SR)]
        f = int(0.05 * SR)
        a[-f:] *= np.linspace(1, 0, f)[:, None]
    return a


sfx = np.zeros((N, 2))
cache = {}
for c in tl["sfx"]:
    key = (c["name"], c.get("srcStart", 0.0), c.get("dur"))
    if key not in cache:
        cache[key] = load_sfx(*key)
    a = cache[key]
    pk = np.abs(a).max() or 1.0
    onset = 0.0
    if c["name"] not in ("riser", "glitch-1", "glitch-2", "glitch-3", "whoosh-cinematic"):
        env = np.convolve(np.abs(a).max(axis=1), np.ones(480) / 480, mode="valid")
        onset = float(np.argmax(env > 0.25 * env.max())) / SR
    i = int(round((c["t"] - onset) * SR))
    j = min(N, i + len(a))
    if i < 0 or j <= i:
        continue
    sfx[i:j] += a[: j - i] * (c["vol"] * 0.8 / pk)
sf.write(ROOT + r"\audio-work\stems-social\sfx.wav", sfx.astype(np.float32), SR)

# ---- mix ----
flt = (
    f"[0:a]atrim=0:{TOTAL},asetpts=PTS-STARTPTS,aformat=sample_rates={SR}:channel_layouts=stereo,"
    f"volume=0.7,afade=t=in:st=0:d=0.25,afade=t=out:st={TOTAL - 1.8}:d=1.8[m];"
    f"[1:a]aformat=sample_rates={SR}:channel_layouts=mono,highpass=f=75,"
    f"acompressor=threshold=0.09:ratio=3:attack=6:release=140:makeup=2,"
    f"equalizer=f=3200:t=q:w=1.0:g=2.5,equalizer=f=250:t=q:w=1.0:g=-1.5,"
    f"pan=stereo|c0=c0|c1=c0,asplit=2[v1][v2];"
    f"[m][v2]sidechaincompress=threshold=0.03:ratio=5:attack=18:release=520:makeup=1:level_sc=1[md];"
    f"[2:a]aformat=sample_rates={SR}:channel_layouts=stereo,volume=1.0[fx];"
    f"[md][v1][fx]amix=inputs=3:normalize=0:duration=longest,"
    f"loudnorm=I=-14:TP=-1.5:LRA=8,alimiter=limit=0.84:attack=3:release=60:level=disabled,atrim=0:{TOTAL}[out]"
)
out = ROOT + r"\audio-work\final-mix-social.m4a"
subprocess.run(
    ["ffmpeg", "-y", "-v", "error", "-i", ROOT + r"\audio-work\stems-social\music.wav", "-i", ROOT + r"\audio-work\stems-social\voice.wav",
     "-i", ROOT + r"\audio-work\stems-social\sfx.wav", "-filter_complex", flt, "-map", "[out]", "-c:a", "aac", "-b:a", "320k", "-ar", str(SR), out],
    check=True,
)
print("wrote", out)
