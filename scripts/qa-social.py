"""Social ad QA: intelligibility, music-cut seamlessness, ducking, sync at key hits."""
import difflib
import json
import re
import subprocess
import warnings

import librosa
import numpy as np
import whisper

warnings.filterwarnings("ignore")
ROOT = r"C:\Users\pavlo\Desktop\Projects\AI Video Editor"
tl = json.load(open(ROOT + r"\video-projects\remotion-studio\src\social\timeline.json"))
SR = 16000


def decode(path, ac=1, sr=SR):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", str(ac), "-ar", str(sr), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


# 1) intelligibility of the final mix
mix = decode(ROOT + r"\exports\adsintxt-social-ad.mp4")
model = whisper.load_model("small", device="cuda")
res = model.transcribe(mix, language="en", fp16=False, condition_on_previous_text=False)
heard = re.sub(r"[^a-z0-9 ]", "", " ".join(s["text"] for s in res["segments"]).lower()).split()
script = re.sub(r"[^a-z0-9 ]", "", " ".join(l["text"] for l in tl["lines"].values()).lower()).split()
sm = difflib.SequenceMatcher(None, script, heard)
print("intelligibility: script words %d, heard %d, match %.3f" % (len(script), len(heard), sm.ratio()))
print("  differences:", [(" ".join(script[a:b]), " ".join(heard[c:d])) for t, a, b, c, d in sm.get_opcodes() if t != "equal"][:12])

# 2) music cuts: do mapped beats still line up with real onsets across every junction?
music = decode(ROOT + r"\audio-work\stems-social\music.wav", sr=22050)
env = librosa.onset.onset_strength(y=music, sr=22050, hop_length=256)
et = librosa.frames_to_time(np.arange(len(env)), sr=22050, hop_length=256)
beats = np.array(tl["beats"])
for s in tl["music"][1:]:
    j = s["v0"]
    near = beats[(beats > j - 3) & (beats < j + 3)]
    offs = []
    for b in near:
        w = (et > b - 0.12) & (et < b + 0.12)
        if w.any():
            offs.append(abs(et[w][np.argmax(env[w])] - b))
    print("junction at V=%.1fs: mean beat/onset misalignment %.0f ms over %d beats" % (j, 1000 * np.mean(offs), len(offs)))

# 3) ducking depth (music stem vs mix level while narrator speaks)
vo = np.zeros(len(mix), dtype=bool)
for ln in tl["lines"].values():
    vo[int(ln["t"] * SR): int(ln["end"] * SR)] = True
mus16 = decode(ROOT + r"\audio-work\stems-social\music.wav")[: len(mix)]
db = lambda x: 20 * np.log10(np.sqrt(np.mean(x ** 2)) + 1e-9)
sp = [db(mix[i:i + SR]) - db(mus16[i:i + SR]) for i in range(0, len(mix) - SR, SR) if vo[i:i + SR].mean() > 0.8 and db(mus16[i:i + SR]) > -45]
ns = [db(mix[i:i + SR]) - db(mus16[i:i + SR]) for i in range(0, len(mix) - SR, SR) if vo[i:i + SR].mean() < 0.05 and db(mus16[i:i + SR]) > -45]
print("mix vs raw music level: speech windows %.1f dB, speech-free %.1f dB" % (np.mean(sp), np.mean(ns)))
