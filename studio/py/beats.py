"""Beat grid of a song with numpy only (no librosa): BPM, beat times, downbeats, strongest peaks.
Usage: python -I studio/py/beats.py <song> <out.json> [--bpm-hint 120]
Same keys as scripts/analyze-music.py, plus "downbeat" (the first downbeat to start the video on) and "peaks".
The audio is decoded by ffmpeg into 22.05 kHz mono floats.
"""
import json
import subprocess
import sys

import numpy as np

SR = 22050
HOP = 256
NFFT = 2048
# A spectral-flux peak shows up this long before the attack that causes it (window latency), measured with a
# click train at known times (studio/test/motion.test.mjs checks it stays within 10 ms).
ONSET_LAG = 0.079


def load(path):
    p = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True)
    if p.returncode != 0:
        raise SystemExit("ffmpeg could not read the song: " + p.stderr.decode(errors="replace")[-300:])
    y = np.frombuffer(p.stdout, dtype=np.float32).astype(np.float64)
    if y.size < SR:
        raise SystemExit("The song is shorter than one second.")
    return y


def spectrogram(y):
    win = np.hanning(NFFT)
    n = 1 + (len(y) - NFFT) // HOP
    idx = np.arange(NFFT)[None, :] + HOP * np.arange(n)[:, None]
    frames = y[idx] * win
    return np.abs(np.fft.rfft(frames, axis=1))


def flux(mag, lo=0, hi=None):
    band = np.log1p(100 * mag[:, lo:hi])
    d = np.diff(band, axis=0, prepend=band[:1])
    env = np.maximum(d, 0).sum(axis=1)
    env -= np.convolve(env, np.ones(16) / 16, mode="same")  # remove slow loudness changes
    env = np.maximum(env, 0)
    return env / (env.max() or 1)


def tempo(env, hint):
    fps = SR / HOP
    ac = np.correlate(env - env.mean(), env - env.mean(), mode="full")[len(env) - 1 :]
    lags = np.arange(len(ac))
    bpm = np.where(lags > 0, 60 * fps / np.maximum(lags, 1), 0)
    ok = (bpm >= 60) & (bpm <= 200)
    # prefer tempos near the hint (log-normal weight), as most beat trackers do
    weight = np.exp(-0.5 * (np.log2(np.maximum(bpm, 1) / hint) / 0.6) ** 2)
    score = np.where(ok, ac * weight, -np.inf)
    lag = int(np.argmax(score))
    # parabolic refinement of the peak
    if 1 <= lag < len(ac) - 1:
        a, b, c = ac[lag - 1], ac[lag], ac[lag + 1]
        den = a - 2 * b + c
        lag = lag + (0.5 * (a - c) / den if den else 0)
    return 60 * fps / lag


def grid(env, period_frames):
    """Phase of a constant beat grid that best fits the onsets, then a least-squares fit to the local peaks."""
    n = len(env)
    best, phase = -1, 0.0
    for ph in np.arange(0, period_frames, 0.25):
        pos = np.arange(ph, n, period_frames)
        s = np.interp(pos, np.arange(n), env).sum()
        if s > best:
            best, phase = s, ph
    pos = np.arange(phase, n - 1, period_frames)
    # each beat's actual onset: the strongest frame within +-10% of a period
    w = max(1, int(period_frames * 0.1))
    found = []
    for k, p in enumerate(pos):
        a, b = max(0, int(p) - w), min(n, int(p) + w + 1)
        seg = env[a:b]
        if seg.size and seg.max() > 0.15:
            found.append((k, a + int(np.argmax(seg))))
    if len(found) >= 8:
        k, f = np.array(found).T
        slope, icpt = np.polyfit(k, f, 1)
        if abs(slope / period_frames - 1) < 0.03:
            period_frames, phase = slope, icpt % slope
    return phase, period_frames


def main():
    src, out = sys.argv[1], sys.argv[2]
    hint = float(sys.argv[sys.argv.index("--bpm-hint") + 1]) if "--bpm-hint" in sys.argv else 120.0
    y = load(src)
    dur = len(y) / SR
    mag = spectrogram(y)
    fps = SR / HOP
    env = flux(mag)
    hz = np.fft.rfftfreq(NFFT, 1 / SR)
    low = flux(mag, 0, int(np.searchsorted(hz, 180)))  # kick drum band

    bpm = tempo(env, hint)
    phase, pf = grid(env, fps * 60 / bpm)
    bpm = 60 * fps / pf
    t0 = phase / fps + ONSET_LAG
    period = pf / fps
    while t0 - period >= 0:
        t0 -= period
    beats = np.arange(t0, dur - 1e-6, period)

    # downbeat: chords change on the bar line (spectral novelty one beat before vs after), the kick lands on it,
    # the snare/clap usually does not (beats 2 and 4)
    at = lambda e, t: np.interp((t - ONSET_LAG) * fps, np.arange(len(e)), e)
    snare = flux(mag, int(np.searchsorted(hz, 1500)), int(np.searchsorted(hz, 5000)))
    chroma = np.log1p(mag[:, int(np.searchsorted(hz, 80)) : int(np.searchsorted(hz, 1000))])
    cf = lambda t: int(np.clip((t - ONSET_LAG) * fps, 0, len(chroma) - 1))
    w = max(1, int(period * fps * 0.9))

    def novelty(t):
        a, b = cf(t), cf(t)
        before = chroma[max(0, a - w) : a].mean(axis=0) if a > 1 else None
        after = chroma[b : min(len(chroma), b + w)].mean(axis=0) if b < len(chroma) - 2 else None
        if before is None or after is None:
            return 0.0
        return float(np.linalg.norm(after - before) / (np.linalg.norm(after) + np.linalg.norm(before) + 1e-9))

    def norm(v):
        v = np.array(v, dtype=float)
        return (v - v.min()) / ((v.max() - v.min()) or 1)

    nov = norm([np.mean([novelty(t) for t in beats[i::4]]) for i in range(4)])
    kik = norm([at(low, beats[i::4]).mean() for i in range(4)])
    sn = norm([at(snare, beats[i::4]).mean() for i in range(4)])
    scores = nov + 0.5 * kik - 0.5 * sn
    ph = int(np.argmax(scores))
    downbeats = beats[ph::4]

    # peaks: strongest onsets (accents), at least an eighth note apart
    thr = np.percentile(env, 97)
    cand = [i for i in range(1, len(env) - 1) if env[i] >= thr and env[i] >= env[i - 1] and env[i] >= env[i + 1]]
    peaks = []
    for i in sorted(cand, key=lambda i: -env[i]):
        t = i / fps
        if all(abs(t - p) > period / 2 for p in peaks):
            peaks.append(t)
    peaks = sorted(p + ONSET_LAG for p in peaks)

    rms = np.sqrt(np.convolve(y**2, np.ones(SR) / SR, mode="valid")[::SR]) if len(y) > SR else np.array([np.sqrt(np.mean(y**2))])
    report = {
        "duration": round(dur, 3),
        "bpm": round(float(bpm), 3),
        "beat_period": round(float(period), 5),
        "first_beat": round(float(beats[0]), 4) if len(beats) else None,
        "downbeat": round(float(downbeats[0]), 4) if len(downbeats) else 0.0,
        "beats": [round(float(t), 4) for t in beats],
        "downbeats": [round(float(t), 4) for t in downbeats],
        "peaks": [round(float(t), 4) for t in peaks],
        "energy_per_second": [round(float(e), 4) for e in rms],
        "method": "numpy spectral flux + autocorrelation, constant grid fitted to onsets",
    }
    with open(out, "w") as f:
        json.dump(report, f, indent=1)
    print(f"BEATS bpm={report['bpm']} beats={len(beats)} downbeat={report['downbeat']} duration={report['duration']}")


if __name__ == "__main__":
    main()
