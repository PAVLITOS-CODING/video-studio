"""Sound for motion-design videos, numpy only. Everything here is synthesized, so it is original and free to use.

  python -I studio/py/motion_audio.py song  <out.wav> --bpm 120 --bars 8 [--seed 1] [--mood bright|calm|dark]
      a loopable royalty-free track (drums, bass, chords) exactly <bars> bars long
  python -I studio/py/motion_audio.py sounds <dir>
      UI sounds (click, tick, key, type, toggle, pop, swish, whoosh, success, drag) + sounds.json with each peak
  python -I studio/py/motion_audio.py mix <spec.json> <out.wav>
      spec: {"music": file|null, "musicStart": s, "duration": s, "sounds": dir, "events": [{"t": s, "sound": name, "gain": 1}],
             "loop": true, "musicGain": 0.8, "sfxGain": 0.7}
      Each sound is placed so that its measured peak lands exactly on its event time. With "loop", the music is cut
      on the bar line and its tail (and any sound running past the end) wraps to the start, so the loop is seamless.
"""
import json
import os
import subprocess
import sys
import wave

import numpy as np

SR = 48000


def write_wav(path, x):
    x = np.asarray(x, dtype=np.float64)
    if x.ndim == 1:
        x = np.stack([x, x], axis=1)
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2")
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(pcm.tobytes())


def read_audio(path):
    p = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True)
    if p.returncode != 0:
        raise SystemExit("ffmpeg could not read " + path + ": " + p.stderr.decode(errors="replace")[-300:])
    return np.frombuffer(p.stdout, dtype=np.float32).astype(np.float64).reshape(-1, 2)


def env(n, attack, decay):
    t = np.arange(n) / SR
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    return a * np.exp(-np.maximum(t - attack, 0) / decay)


def noise(n, rng):
    return rng.standard_normal(n)


def lowpass(x, cutoff):
    a = np.exp(-2 * np.pi * cutoff / SR)
    y = np.empty_like(x)
    acc = 0.0
    for i, v in enumerate(x):  # one-pole; sounds are short so a Python loop is fine
        acc = (1 - a) * v + a * acc
        y[i] = acc
    return y


def lp_fast(x, cutoff):
    """One-pole low-pass via FFT-domain filter (for long signals)."""
    X = np.fft.rfft(x, axis=0)
    f = np.fft.rfftfreq(x.shape[0], 1 / SR)
    h = 1 / np.sqrt(1 + (f / cutoff) ** 2)
    return np.fft.irfft(X * (h[:, None] if x.ndim == 2 else h), n=x.shape[0], axis=0)


def highpass(x, cutoff):
    return x - lowpass(x, cutoff)


# ------------------------------------------------------------------ UI sounds
def ui_sounds(rng):
    S = {}
    n = int(0.06 * SR)
    t = np.arange(n) / SR
    S["click"] = (0.6 * np.sin(2 * np.pi * 2400 * t) * env(n, 0.0005, 0.008) + 0.5 * highpass(noise(n, rng), 3000) * env(n, 0.0003, 0.004))
    n = int(0.04 * SR)
    t = np.arange(n) / SR
    S["tick"] = 0.5 * np.sin(2 * np.pi * 3600 * t) * env(n, 0.0003, 0.005)
    n = int(0.07 * SR)
    t = np.arange(n) / SR
    S["key"] = 0.45 * highpass(noise(n, rng), 1800) * env(n, 0.0004, 0.006) + 0.35 * np.sin(2 * np.pi * 900 * t) * env(n, 0.0005, 0.01)
    # three quick keystrokes; the peak is the first one
    typ = np.zeros(int(0.32 * SR))
    for k, (dt, g) in enumerate([(0.0, 1.0), (0.11, 0.8), (0.2, 0.9)]):
        a = int(dt * SR)
        typ[a : a + len(S["key"])] += g * S["key"]
    S["type"] = typ
    n = int(0.09 * SR)
    t = np.arange(n) / SR
    S["toggle"] = 0.5 * np.sin(2 * np.pi * (1300 + 500 * t / t[-1]) * t) * env(n, 0.001, 0.02) + 0.3 * highpass(noise(n, rng), 2500) * env(n, 0.0003, 0.004)
    n = int(0.12 * SR)
    t = np.arange(n) / SR
    f = 500 + 900 * np.exp(-t / 0.02)
    S["pop"] = 0.7 * np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.002, 0.04)
    n = int(0.32 * SR)
    t = np.arange(n) / SR
    sweep = noise(n, rng)
    shape = np.sin(np.pi * np.clip(t / t[-1], 0, 1)) ** 2
    S["swish"] = 0.35 * highpass(lowpass(sweep, 5000), 900) * shape * np.exp(-t / 0.2)
    n = int(0.5 * SR)
    t = np.arange(n) / SR
    shape = np.sin(np.pi * np.clip(t / t[-1], 0, 1)) ** 3
    S["whoosh"] = 0.45 * lowpass(noise(n, rng), 1600) * shape
    n = int(0.6 * SR)
    t = np.arange(n) / SR
    tone = lambda fr, d: np.sin(2 * np.pi * fr * t) * env(n, 0.002, d)
    s2 = np.zeros(n)
    s2[int(0.07 * SR) :] = (0.4 * np.sin(2 * np.pi * 1568 * t) * env(n, 0.002, 0.25))[: n - int(0.07 * SR)]
    S["success"] = 0.4 * tone(1175, 0.2) + s2
    n = int(0.2 * SR)
    t = np.arange(n) / SR
    S["drag"] = 0.3 * highpass(noise(n, rng), 2500) * env(n, 0.004, 0.05) + 0.2 * np.sin(2 * np.pi * 1800 * t) * env(n, 0.001, 0.015)
    return S


def peak_offset(x):
    """Seconds from the start of the sound to its measured peak (max of a 2 ms smoothed envelope)."""
    e = np.convolve(np.abs(x), np.ones(96) / 96, mode="same")
    return float(np.argmax(e)) / SR


def cmd_sounds(out_dir):
    os.makedirs(out_dir, exist_ok=True)
    rng = np.random.default_rng(7)
    S = ui_sounds(rng)
    info = {}
    for name, x in S.items():
        x = x / (np.max(np.abs(x)) or 1) * 0.9
        write_wav(os.path.join(out_dir, f"{name}.wav"), x)
        info[name] = {"file": f"{name}.wav", "peak": round(peak_offset(x), 5), "seconds": round(len(x) / SR, 4)}
    with open(os.path.join(out_dir, "sounds.json"), "w") as f:
        json.dump(info, f, indent=1)
    print("SOUNDS", " ".join(f"{k}@{v['peak']}" for k, v in info.items()))


# ------------------------------------------------------------------ song
MOODS = {
    # chord roots (semitones from A2) and chord type per bar, tempo feel
    "bright": {"key": 3, "prog": [(0, "maj"), (7, "maj"), (9, "min"), (5, "maj")]},
    "calm": {"key": 0, "prog": [(0, "min7"), (5, "min7"), (8, "maj7"), (7, "min7")]},
    "dark": {"key": 0, "prog": [(0, "min"), (8, "maj"), (3, "maj"), (10, "maj")]},
}
CHORDS = {"maj": [0, 4, 7], "min": [0, 3, 7], "maj7": [0, 4, 7, 11], "min7": [0, 3, 7, 10]}


def hz(semi):
    return 110.0 * 2 ** (semi / 12)


def cmd_song(out, bpm, bars, seed, mood):
    rng = np.random.default_rng(seed)
    beat = 60.0 / bpm
    total = int(round(bars * 4 * beat * SR))
    tail = int(1.5 * SR)
    mix = np.zeros((total + tail, 2))
    m = MOODS.get(mood, MOODS["bright"])

    def add(x, start, pan=0.0, g=1.0):
        a = int(round(start * SR))
        if a >= len(mix):
            return
        b = min(len(mix), a + len(x))
        L, R = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        mix[a:b, 0] += g * L * x[: b - a] * np.sqrt(2)
        mix[a:b, 1] += g * R * x[: b - a] * np.sqrt(2)

    # drums
    n = int(0.35 * SR)
    t = np.arange(n) / SR
    kick = np.sin(2 * np.pi * np.cumsum(45 + 110 * np.exp(-t / 0.03)) / SR) * env(n, 0.001, 0.16)
    kick += 0.15 * highpass(noise(n, rng), 2000) * env(n, 0.0005, 0.003)
    n = int(0.25 * SR)
    t = np.arange(n) / SR
    clap = highpass(noise(n, rng), 1200) * env(n, 0.002, 0.07) * 0.6 + 0.2 * np.sin(2 * np.pi * 190 * t) * env(n, 0.001, 0.05)
    n = int(0.06 * SR)
    hat = highpass(noise(n, rng), 7000) * env(n, 0.0005, 0.018)
    hat_open = highpass(noise(int(0.2 * SR), rng), 6500) * env(int(0.2 * SR), 0.001, 0.08)

    for b in range(bars * 4):
        tb = b * beat
        add(kick, tb, 0, 0.85)
        if b % 2 == 1:
            add(clap, tb, 0.05, 0.45)
        add(hat, tb + beat / 2, -0.3, 0.22 + 0.06 * rng.random())
        add(hat, tb, 0.3, 0.1)
        if b % 4 == 3:
            add(hat_open, tb + beat / 2, -0.2, 0.18)

    # bass and chords
    for bar in range(bars):
        root, kind = m["prog"][bar % len(m["prog"])]
        root += m["key"]
        tb = bar * 4 * beat
        for k, off in enumerate([0, 0.75, 1.5, 2, 2.75, 3.5]):
            n = int((0.45 if off in (0, 2) else 0.25) * beat * SR * 2)
            t = np.arange(n) / SR
            f = hz(root - 12 + (12 if k == 4 else 0))
            x = np.tanh(2.2 * np.sin(2 * np.pi * f * t)) * env(n, 0.004, 0.18)
            add(lp_fast(x, 600), tb + off * beat, 0, 0.32)
        n = int(4 * beat * SR)
        t = np.arange(n) / SR
        pad = np.zeros(n)
        for iv in CHORDS[kind]:
            f = hz(root + 12 + iv)
            for det in (-0.08, 0.08):
                ph = rng.random() * 2 * np.pi
                pad += np.sign(np.sin(2 * np.pi * f * (1 + det / 100) * t + ph)) * 0.5 + np.sin(2 * np.pi * f * t + ph) * 0.5
        shape = np.clip(t / 0.25, 0, 1) * np.clip((4 * beat - t) / 0.5, 0, 1) + 0.0
        pad = lp_fast(pad * shape, 1400) * 0.06
        add(pad, tb, -0.15, 1)
        add(pad * 0.8, tb, 0.15, 1)
        # a soft pluck arpeggio on the off-beats
        for k in range(8):
            iv = CHORDS[kind][k % len(CHORDS[kind])]
            n2 = int(0.3 * SR)
            t2 = np.arange(n2) / SR
            f = hz(root + 24 + iv)
            pl = (np.sin(2 * np.pi * f * t2) + 0.3 * np.sin(4 * np.pi * f * t2)) * env(n2, 0.002, 0.09)
            add(pl, tb + (k * 0.5 + 0.25) * beat, 0.4 if k % 2 else -0.4, 0.07)

    # loop: the tail after the last bar wraps onto the start
    out_x = mix[:total].copy()
    out_x[:tail] += mix[total:]
    out_x /= np.max(np.abs(out_x)) or 1
    out_x *= 0.89
    write_wav(out, out_x)
    print(f"SONG bpm={bpm} bars={bars} seconds={total / SR:.3f}")


# ------------------------------------------------------------------ mix
def cmd_mix(spec_path, out):
    with open(spec_path) as f:
        spec = json.load(f)
    dur = float(spec["duration"])
    n = int(round(dur * SR))
    loop = spec.get("loop", True)
    pad = int(2 * SR)
    music = np.zeros((n + pad, 2))
    if spec.get("music"):
        src = read_audio(spec["music"])
        start = int(round(float(spec.get("musicStart", 0)) * SR))
        src = src[start:]
        if len(src) == 0:
            raise SystemExit("The song starts after its own end (musicStart too large).")
        while len(src) < n + pad:  # a short song repeats
            src = np.concatenate([src, src])
        music[:] = src[: n + pad]
        if not loop:
            fade = int(1.5 * SR)
            music[n - fade : n] *= np.linspace(1, 0, fade)[:, None]
            music[n:] = 0
    sfx = np.zeros((n + pad, 2))
    with open(os.path.join(spec["sounds"], "sounds.json")) as f:
        info = json.load(f)
    cache = {}
    for e in spec.get("events", []):
        name = e.get("sound")
        if not name or name == "none":
            continue
        if name not in info:
            raise SystemExit(f'Unknown UI sound "{name}". Known: {", ".join(info)}')
        if name not in cache:
            cache[name] = read_audio(os.path.join(spec["sounds"], info[name]["file"]))
        x = cache[name] * float(e.get("gain", 1))
        a = int(round((float(e["t"]) - info[name]["peak"]) * SR))  # the peak lands on the event
        if a < 0:
            if loop:
                a += n
            else:
                x, a = x[-a:], 0
        b = min(len(sfx), a + len(x))
        sfx[a:b] += x[: b - a]
    mixed = float(spec.get("musicGain", 0.8)) * music + float(spec.get("sfxGain", 0.7)) * sfx
    if loop:
        mixed[:pad] += mixed[n : n + pad]  # wrap tails onto the start: the end flows into the beginning
    mixed = mixed[:n]
    peak = np.max(np.abs(mixed)) or 1
    if peak > 0.95:
        mixed *= 0.95 / peak
    write_wav(out, mixed)
    print(f"MIX seconds={dur:.3f} events={len(spec.get('events', []))}")


def main():
    a = sys.argv[1:]
    if not a:
        raise SystemExit(__doc__)
    flag = lambda k, d: a[a.index(k) + 1] if k in a else d
    if a[0] == "song":
        cmd_song(a[1], float(flag("--bpm", 120)), int(flag("--bars", 8)), int(flag("--seed", 1)), flag("--mood", "bright"))
    elif a[0] == "sounds":
        cmd_sounds(a[1])
    elif a[0] == "mix":
        cmd_mix(a[1], a[2])
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main()
