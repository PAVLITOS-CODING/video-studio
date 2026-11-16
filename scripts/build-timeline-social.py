"""Timeline for the vertical social ad (≈37 s, 1080x1920).
Music: source 1.18 s (first downbeat) .. a downbeat ≈32 s, then the outro bars (185.3 ..), faded at the end.
The first drop (6.92 s in the source) lands on the logo reveal.
-> video-projects/remotion-studio/src/social/timeline.json
"""
import json
import os
import re

ROOT = r"C:\Users\pavlo\Desktop\Projects\AI Video Editor"
OUT = ROOT + r"\video-projects\remotion-studio\src\social\timeline.json"
FPS = 30

dur = json.load(open(ROOT + r"\audio-work\voice-social\durations.json"))
words = json.load(open(ROOT + r"\audio-work\words-social.json"))
music = json.load(open(ROOT + r"\audio-work\music-analysis.json"))
script = json.load(open(ROOT + r"\scripts\narration-social.json", encoding="utf-8-sig"))
text = {l["id"]: l["text"] for l in script["lines"]}
# what the captions show (brand spelling for the URL)
CAPTION = dict(text)
CAPTION["a10"] = "Ads in Text. See it in action at adsintxt.com"
SB, SD = music["beats"], music["downbeats"]


def nearest(arr, t):
    return min(arr, key=lambda x: abs(x - t))


# ---- music edit list -----------------------------------------------------------
EDL_RAW = [(1.18, 32.39), (185.3, 195.2)]
segs, v = [], 0.0
for a, b in EDL_RAW:
    a, b = nearest(SD, a), (195.2 if b == 195.2 else nearest(SD, b))
    segs.append({"src0": round(a, 3), "src1": round(b, 3), "v0": round(v, 3)})
    v += b - a
MUSIC_LEN = v


def vt(src):
    for s in segs:
        if s["src0"] - 1e-6 <= src <= s["src1"] + 1e-6:
            return s["v0"] + src - s["src0"]
    return None


def mapped(arr):
    return sorted({round(vt(t), 3) for t in arr if vt(t) is not None})


beats, downbeats = mapped(SB), mapped(SD)
VD = lambda t: nearest(downbeats, t)
DROP = vt(6.92)
CUT = segs[1]["v0"]  # outro starts here
print("segments", segs, "drop", round(DROP, 2), "outro at", round(CUT, 2))

# ---- narration placement -----------------------------------------------------------
S = {}
S["a1"] = 0.3
S["a2"] = S["a1"] + dur["a1"] + 0.25
S["a3"] = DROP + 0.4  # let the impact decay so the brand name is not masked
S["a4"] = S["a3"] + dur["a3"] + 0.2
SC_DEMO = VD(S["a4"] + dur["a4"] + 0.2)
S["a5"] = SC_DEMO + 0.3
S["a6"] = S["a5"] + dur["a5"] + 0.3
SC_HOW = VD(S["a6"] + dur["a6"] + 0.25)
S["a7"] = SC_HOW + 0.3
SC_SETUP = VD(S["a7"] + dur["a7"] + 0.2)
S["a8"] = SC_SETUP + 0.3
SC_GAIN = VD(S["a8"] + dur["a8"] + 0.2)
S["a9"] = SC_GAIN + 0.3
SC_CLOSE = max(VD(S["a9"] + dur["a9"] + 0.3), CUT)
S["a10"] = SC_CLOSE + 0.35
TOTAL = round(min(MUSIC_LEN, S["a10"] + dur["a10"] + 2.4), 3)


def norm(s):
    return re.sub(r"[^a-z0-9]", "", s.lower())


lines, prev = {}, 0.0
for i in text:
    t0, d = S[i], dur[i]
    if t0 < prev + 0.1:
        print(f"WARN overlap {i}: {t0:.2f} < {prev:.2f}")
    prev = t0 + d
    ws = [{"w": w["w"], "s": round(t0 + w["s"], 3), "e": round(t0 + w["e"], 3)} for w in words[i]]
    # caption tokens: script spelling, timed by character position against Whisper's words
    toks = CAPTION[i].split()
    wn = [norm(w["w"]) for w in ws]
    wc, acc = [], 0
    for n in wn:
        wc.append(acc)
        acc += max(1, len(n))
    tc_total = sum(max(1, len(norm(x))) for x in toks)
    caps, acc2 = [], 0
    for x in toks:
        f = acc2 / max(1, tc_total) * acc
        k = max(j for j in range(len(wc)) if wc[j] <= f + 1e-9)
        nxt_c = wc[k + 1] if k + 1 < len(wc) else acc
        frac = (f - wc[k]) / max(1, nxt_c - wc[k])
        s = ws[k]["s"] + frac * (ws[k]["e"] - ws[k]["s"])
        caps.append({"w": x, "s": round(s, 3)})
        acc2 += max(1, len(norm(x)))
    lines[i] = {"t": round(t0, 3), "d": round(d, 3), "end": round(t0 + d, 3), "text": text[i], "words": ws, "caps": caps}


def W(line, token, nth=0, end=False):
    hits = [w for w in lines[line]["words"] if norm(w["w"]).startswith(norm(token))]
    if len(hits) > nth:
        return hits[nth]["e" if end else "s"]
    print(f"WARN word fallback {line}:{token}")
    tl = text[line].lower()
    return lines[line]["t"] + max(0, tl.find(token.lower())) / len(tl) * lines[line]["d"]


scenes = {
    "hook": {"start": 0.0, "end": DROP},
    "reveal": {"start": DROP, "end": SC_DEMO},
    "demo": {"start": SC_DEMO, "end": SC_HOW},
    "how": {"start": SC_HOW, "end": SC_SETUP},
    "setup": {"start": SC_SETUP, "end": SC_GAIN},
    "gain": {"start": SC_GAIN, "end": SC_CLOSE},
    "close": {"start": SC_CLOSE, "end": TOTAL},
}
scenes = {k: {"start": round(v["start"], 3), "end": round(v["end"], 3)} for k, v in scenes.items()}

bt = lambda a, b: [x for x in beats if a <= x < b]
E = {}
E["adPops"] = bt(W("a1", "cover") - 0.05, lines["a1"]["end"] + 0.6)[::2][:4]
E["ignore"] = W("a2", "ignore")
E["loses"] = W("a2", "loses")
E["drop"] = DROP
E["inside"] = W("a4", "inside")
E["glow"] = W("a5", "glows")
E["tap"] = W("a5", "tap")
E["opens"] = W("a5", "opens")
E["noPop"] = W("a6", "pop")
E["noBan"] = W("a6", "banners")
E["noCov"] = W("a6", "nothing")
E["reads"] = W("a7", "reads")
E["finds"] = W("a7", "finds")
E["matches"] = W("a7", "matches")
E["fits"] = W("a7", "fits")
E["owners"] = W("a8", "owners")
E["line"] = W("a8", "line")
E["code"] = W("a8", "code", end=True)
E["readers"] = W("a9", "readers")
E["story"] = W("a9", "story")
E["biz"] = W("a9", "businesses")
E["interested"] = W("a9", "interested")
E["closeLogo"] = lines["a10"]["t"]
E["action"] = W("a10", "action")
E["url"] = lines["a10"]["caps"][-1]["s"] - 0.1  # Whisper hears the URL as one odd token

# ---- sound design --------------------------------------------------------------------
sfx = []


def fx(name, t, vol=0.35, **kw):
    sfx.append({"name": name, "t": round(t, 3), "vol": vol, **kw})


for i, t in enumerate(E["adPops"]):
    fx("pop", t, 0.5 - 0.04 * i)
    fx("whoosh-short", t - 0.08, 0.18)
fx("glitch-1", E["ignore"], 0.22)
fx("riser", DROP - 2.3, 0.55, srcStart=1.2, dur=3.0)
fx("whoosh", DROP - 0.12, 0.5)
fx("impact-bass-1", DROP, 0.95)
fx("sparkle", DROP + 0.15, 0.4)
fx("pop", E["inside"], 0.4)
for k in ("demo", "how", "setup", "gain"):
    fx("whoosh-short", scenes[k]["start"] - 0.15, 0.42)
fx("ping", E["glow"], 0.32)
fx("click", E["tap"] + 0.05, 0.6)
fx("pop", E["opens"], 0.5)
for k in ("noPop", "noBan"):
    fx("click-soft", E[k], 0.45)
fx("chime", E["noCov"], 0.3)
fx("click-soft", E["reads"], 0.35)
fx("pop", E["finds"] + 0.1, 0.32)
fx("pop", E["finds"] + 0.35, 0.3)
fx("pop", E["finds"] + 0.6, 0.28)
fx("ping", E["matches"] + 0.2, 0.3)
fx("ping", E["matches"] + 0.6, 0.28)
fx("typing", E["owners"] + 0.1, 0.4)
fx("click", E["code"] + 0.25, 0.5)
fx("chime", E["code"] + 0.35, 0.35)
fx("pop", E["readers"], 0.42)
fx("pop", E["biz"], 0.42)
fx("whoosh", SC_CLOSE - 0.12, 0.4)
fx("impact-bass-2", E["closeLogo"], 0.8)
fx("sparkle", E["closeLogo"] + 0.15, 0.35)
fx("pop", E["url"], 0.42)
sfx.sort(key=lambda s: s["t"])

out = {
    "fps": FPS,
    "total": TOTAL,
    "frames": int(round(TOTAL * FPS)),
    "bpm": music["bpm"],
    "beats": beats,
    "downbeats": downbeats,
    "music": segs,
    "scenes": scenes,
    "lines": lines,
    "events": {k: (round(x, 3) if not isinstance(x, list) else [round(y, 3) for y in x]) for k, x in E.items()},
    "sfx": sfx,
}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump(out, open(OUT, "w"), indent=1)
print("scenes", {k: (v["start"], v["end"]) for k, v in scenes.items()})
print("lines", {k: (v["t"], v["end"]) for k, v in lines.items()})
print("events", out["events"])
print("total", TOTAL, "frames", out["frames"])
