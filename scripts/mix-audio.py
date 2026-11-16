"""Assemble voice + SFX tracks from timeline.json and mix with the music (ducking + loudness).
Run with tools/whisper-venv python (needs numpy, soundfile, soxr) and ffmpeg on PATH:
  python scripts/mix-audio.py  ->  audio-work/final-mix.m4a (+ stems in audio-work/stems)
"""
import json
import os
import subprocess

import numpy as np
import soundfile as sf
import soxr

ROOT = r"C:\Users\pavlo\Desktop\Projects\AI Video Editor"
SR = 48000
tl = json.load(open(ROOT + r"\video-projects\remotion-studio\src\explainer2\timeline.json"))
TOTAL = tl["total"]
N = int(TOTAL * SR)
SFX_DIR = ROOT + r"\.claude\skills\media-use\audio\assets\sfx"
os.makedirs(ROOT + r"\audio-work\stems", exist_ok=True)


def put(buf, sig, t, gain=1.0):
    i = int(round(t * SR))
    if i < 0:
        sig = sig[-i:]
        i = 0
    j = min(N, i + len(sig))
    if j > i:
        buf[i:j] += sig[: j - i] * gain


# ---- voice ----
voice = np.zeros(N, dtype=np.float64)
for lid, ln in tl["lines"].items():
    x, sr = sf.read(ROOT + rf"\audio-work\voice\{lid}.wav")
    if x.ndim > 1:
        x = x.mean(axis=1)
    x = soxr.resample(x, sr, SR)
    # tiny fade in/out to avoid clicks
    f = int(0.008 * SR)
    x[:f] *= np.linspace(0, 1, f)
    x[-f:] *= np.linspace(1, 0, f)
    put(voice, x, ln["t"])
peak = np.abs(voice).max()
voice *= 0.89 / peak  # peak ~ -1 dBFS before mix processing
sf.write(ROOT + r"\audio-work\stems\voice.wav", voice.astype(np.float32), SR)


# ---- sfx ----
def load_sfx(name, src_start=0.0, dur=None):
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", os.path.join(SFX_DIR, name + ".mp3"), "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"],
        capture_output=True, check=True,
    ).stdout
    a = np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64)
    a = a[int(src_start * SR):]
    if dur is not None:
        a = a[: int(dur * SR)]
        f = int(0.05 * SR)
        a[-f:] *= np.linspace(1, 0, f)[:, None]
    return a


sfx = np.zeros((N, 2), dtype=np.float64)
cache = {}
for c in tl["sfx"]:
    key = (c["name"], c.get("srcStart", 0.0), c.get("dur"))
    if key not in cache:
        cache[key] = load_sfx(*key)
    a = cache[key]
    # normalise each effect to a comparable peak so the manifest volume means the same thing
    pk = np.abs(a).max() or 1.0
    # align the first audible hit of the effect (not its silent lead-in) to the cue time
    onset = 0.0
    if c["name"] not in ("riser", "glitch-1", "glitch-2", "glitch-3", "whoosh-cinematic"):
        env = np.convolve(np.abs(a).max(axis=1), np.ones(480) / 480, mode="valid")
        onset = float(np.argmax(env > 0.25 * env.max())) / SR
    i = int(round((c["t"] - onset) * SR))
    j = min(N, i + len(a))
    if i < 0 or j <= i:
        continue
    sfx[i:j] += a[: j - i] * (c["vol"] * 0.8 / pk)
sf.write(ROOT + r"\audio-work\stems\sfx.wav", sfx.astype(np.float32), SR)

# ---- mix ----
music = ROOT + r"\background_music.mp3"
fade_out_start = TOTAL - 6.0
flt = (
    f"[0:a]atrim=0:{TOTAL},asetpts=PTS-STARTPTS,aformat=sample_rates={SR}:channel_layouts=stereo,"
    f"volume=0.62,afade=t=in:st=0:d=1.2,afade=t=out:st={fade_out_start}:d=6[m];"
    f"[1:a]aformat=sample_rates={SR}:channel_layouts=mono,highpass=f=75,"
    f"acompressor=threshold=0.09:ratio=3:attack=6:release=140:makeup=2,"
    f"equalizer=f=3200:t=q:w=1.0:g=2.5,equalizer=f=250:t=q:w=1.0:g=-1.5,"
    f"pan=stereo|c0=c0|c1=c0,asplit=2[v1][v2];"
    f"[m][v2]sidechaincompress=threshold=0.03:ratio=5:attack=18:release=520:makeup=1:level_sc=1[md];"
    f"[2:a]aformat=sample_rates={SR}:channel_layouts=stereo,volume=1.0[fx];"
    f"[md][v1][fx]amix=inputs=3:normalize=0:duration=longest,"
    f"loudnorm=I=-16:TP=-2.0:LRA=9,alimiter=limit=0.84:attack=3:release=60:level=disabled,atrim=0:{TOTAL}[out]"
)
out = ROOT + r"\audio-work\final-mix.m4a"
subprocess.run(
    ["ffmpeg", "-y", "-v", "error", "-i", music, "-i", ROOT + r"\audio-work\stems\voice.wav",
     "-i", ROOT + r"\audio-work\stems\sfx.wav", "-filter_complex", flt, "-map", "[out]",
     "-c:a", "aac", "-b:a", "320k", "-ar", str(SR), out],
    check=True,
)
print("wrote", out)
