"""Analyze background_music.mp3: BPM, beat grid, bars, energy per bar, section changes, drops.
Usage: python scripts/analyze-music.py <music.mp3> <out.json>
"""
import json
import sys

import librosa
import numpy as np

src, out = sys.argv[1], sys.argv[2]
y, sr = librosa.load(src, sr=22050, mono=True)
dur = len(y) / sr

tempo, beats = librosa.beat.beat_track(y=y, sr=sr, units="time", trim=False)
tempo = float(np.atleast_1d(tempo)[0])
beats = [float(b) for b in beats]

hop = 512
rms = librosa.feature.rms(y=y, hop_length=hop)[0]
rt = librosa.frames_to_time(np.arange(len(rms)), sr=sr, hop_length=hop)
onset_env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop)
low = librosa.feature.rms(y=librosa.effects.preemphasis(y, coef=-0.97), hop_length=hop)[0]  # bass-heavy proxy


def at(arr, t):
    return float(arr[min(len(arr) - 1, int(np.searchsorted(rt, t)))])


# Energy (RMS, 1 s windows) -> sections where the 4 s mean changes sharply
sec = np.arange(0, dur, 1.0)
energy = [float(np.mean(rms[(rt >= t) & (rt < t + 1.0)])) for t in sec]
energy = np.array(energy)
smooth = np.convolve(energy, np.ones(4) / 4, mode="same")
jumps = []
for i in range(4, len(energy) - 4):
    before = energy[i - 4 : i].mean()
    after = energy[i : i + 4].mean()
    if before > 0 and after / before > 1.35:
        jumps.append((float(sec[i]), float(after / before)))
# keep the strongest local jumps, at least 6 s apart
jumps.sort(key=lambda j: -j[1])
drops = []
for t, r in jumps:
    if all(abs(t - d["t"]) > 6 for d in drops):
        drops.append({"t": t, "ratio": round(r, 2)})
drops.sort(key=lambda d: d["t"])

# Strong onsets (accent hits)
onsets = librosa.onset.onset_detect(onset_envelope=onset_env, sr=sr, hop_length=hop, units="time", backtrack=False)
strength = [float(onset_env[min(len(onset_env) - 1, int(t * sr / hop))]) for t in onsets]
thr = float(np.percentile(strength, 85))
accents = [round(float(t), 3) for t, s in zip(onsets, strength) if s >= thr]

# Bars (assume 4/4): downbeat guess = beat with max summed onset strength modulo 4
b = np.array(beats)
bstr = np.array([onset_env[min(len(onset_env) - 1, int(t * sr / hop))] for t in b])
phase = int(np.argmax([bstr[i::4].sum() for i in range(4)]))
downbeats = [float(t) for t in b[phase::4]]

report = {
    "duration": round(dur, 3),
    "bpm": round(tempo, 2),
    "beat_period": round(60.0 / tempo, 4),
    "first_beat": round(beats[0], 3) if beats else None,
    "beats": [round(t, 3) for t in beats],
    "downbeats": [round(t, 3) for t in downbeats],
    "energy_per_second": [round(float(e), 4) for e in energy],
    "section_jumps": drops,
    "accents": accents,
}
json.dump(report, open(out, "w"), indent=1)
print("duration", report["duration"], "bpm", report["bpm"], "beats", len(beats), "downbeats", len(downbeats))
print("energy per 5s:", [round(float(energy[i : i + 5].mean()), 3) for i in range(0, len(energy), 5)])
print("jumps:", drops)
print("first downbeats:", report["downbeats"][:10])
