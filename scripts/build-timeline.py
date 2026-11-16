"""Build the master timeline (visuals + audio share it).
python scripts/build-timeline.py  ->  video-projects/remotion-studio/src/explainer2/timeline.json
Inputs: audio-work/voice/durations.json, audio-work/words.json, audio-work/music-analysis.json, scripts/narration.json
"""
import json
import re

ROOT = r"C:\Users\pavlo\Desktop\Projects\AI Video Editor"
OUT = ROOT + r"\video-projects\remotion-studio\src\explainer2\timeline.json"
FPS = 30
TOTAL = 197.0

dur = json.load(open(ROOT + r"\audio-work\voice\durations.json"))
words = json.load(open(ROOT + r"\audio-work\words.json"))
music = json.load(open(ROOT + r"\audio-work\music-analysis.json"))
script = json.load(open(ROOT + r"\scripts\narration.json", encoding="utf-8-sig"))
text = {l["id"]: l["text"] for l in script["lines"]}
beats = music["beats"]
downbeats = music["downbeats"]


def nearest(arr, t):
    return min(arr, key=lambda x: abs(x - t))


# ---- scenes (boundaries on the music grid) --------------------------------
S = {
    "hook": 0.0,
    "banner": 6.92,      # first drop
    "why": nearest(downbeats, 20.9),
    "idea": nearest(downbeats, 35.7),
    "reveal": nearest(downbeats, 47.2),
    "who": nearest(downbeats, 60.3),
    "demo": nearest(downbeats, 70.2),
    "how": nearest(downbeats, 93.3),
    "start": nearest(downbeats, 139.3),
    "gain": 164.0,
    "close": nearest(downbeats, 182.0),
}
order = list(S.keys())
scenes = {}
for i, k in enumerate(order):
    scenes[k] = {"start": round(S[k], 3), "end": round(S[order[i + 1]] if i + 1 < len(order) else TOTAL, 3)}

# ---- narration placement ----------------------------------------------------
START = {
    "h1": 0.9, "h2": 3.5,
    "b1": 6.55, "b2": 10.0, "b3": 16.0,
    "w1": 21.1, "w2": 28.4,
    "i1": 36.05, "i2": 38.7, "i3": 42.2,
    "r1": 47.5, "r2": 50.65, "r3": 54.85,
    "p1": 60.6, "p2": 62.7,
    "d1": 70.5, "d1b": 77.0, "d2": 82.6, "d3": 89.6,
    "k0": 93.6, "k1": 96.6, "k2": 101.4, "k3": 107.9, "k4": 112.0, "k5": 116.2,
    "k6": 120.3, "k7": 125.1, "k8": 132.6,
    "s1": 139.8, "s2": 147.0, "s3": 152.3, "s4": 157.3,
    "g1": 164.3, "g2": 166.5, "g3": 172.2, "g4": 176.5,
    "c1": 182.4, "c2": 187.0,
}
ids = list(text.keys())
lines = {}
prev_end = 0.0
for i in ids:
    t0 = START[i]
    d = dur[i]
    if t0 < prev_end + 0.15:
        print(f"WARN overlap/tight: {i} starts {t0:.2f}, previous ends {prev_end:.2f}")
    prev_end = t0 + d
    ws = [{"w": w["w"], "s": round(t0 + w["s"], 3), "e": round(t0 + w["e"], 3)} for w in words[i]]
    lines[i] = {"t": round(t0, 3), "d": round(d, 3), "end": round(t0 + d, 3), "text": text[i], "words": ws}
for k, sc in scenes.items():
    pass


def norm(s):
    return re.sub(r"[^a-z0-9]", "", s.lower())


ALIAS = {"one": ["one", "1"], "two": ["two", "2"], "three": ["three", "3"], "four": ["four", "4"],
         "ferry": ["fairy", "ferry", "fary"], "crete": ["crete", "creet"], "pop": ["pop", "popup"], "x": ["x", "ex"]}


def W(line, token, nth=0, end=False):
    """absolute time of a spoken word (start, or end if end=True)."""
    cands = ALIAS.get(norm(token), [norm(token)])
    hits = [w for w in lines[line]["words"] if any(norm(w["w"]).startswith(c) for c in cands)]
    if len(hits) > nth:
        return hits[nth]["e" if end else "s"]
    # fallback: proportional position of the token inside the script text
    tl = text[line].lower()
    pos = tl.find(token.lower())
    frac = max(0.0, pos) / max(1, len(tl))
    t = lines[line]["t"] + frac * lines[line]["d"]
    print(f"WARN word fallback {line}:{token}")
    return t + (0.3 if end else 0.0)


def beat_after(t):
    return min([b for b in beats if b >= t - 0.02], default=t)


E = {}
E["slam"] = 6.92
E["adPops"] = [b for b in beats if 7.7 < b < 13.0][::2][:7]
E["xTiny"] = W("b3", "tiny")
E["xClick"] = W("b3", "back", end=True) - 0.2
E["annoying"] = W("w1", "annoying")
E["ignore"] = W("w1", "ignore")
E["wReader"] = W("w2", "reader")
E["wBusiness"] = W("w2", "business")
E["wWebsite"] = W("w2", "website")
E["wEverybody"] = W("w2", "everybody")
E["iHelp"] = W("i1", "help")
E["iCurious"] = W("i2", "curious")
E["iPopup"] = W("i3", "pop")
E["iBanner"] = W("i3", "banner")
E["iCard"] = W("i3", "card")
E["iText"] = W("i3", "text")
E["logoHit"] = scenes["reveal"]["start"]
E["rInside"] = W("r2", "inside")
E["rItself"] = W("r2", "itself")
E["rAbout"] = W("r3", "about")
E["rWord"] = W("r3", "right", nth=1)
E["cardHit"] = nearest(beats, 59.0)
E["pReader"] = W("p2", "reader")
E["pOwner"] = W("p2", "website")
E["pBusiness"] = W("p2", "business")
E["dHotel"] = W("d1", "hotel")
E["dGlow"] = W("d1", "glows")
E["dKeyword"] = W("d1b", "keyword")
E["dTap"] = W("d2", "tap")
E["dClick"] = W("d2", "tap", end=True) + 0.25
E["cardOpen"] = E["dClick"] + 0.12
E["dThinking"] = W("d2", "thinking")
E["dCovered"] = W("d3", "covered")
E["dStory"] = W("d3", "story")
E["k1"] = W("k1", "one")
E["k2"] = W("k2", "two")
E["k3"] = W("k3", "three")
E["k4"] = lines["k4"]["t"]
E["kCrete"] = W("k2", "crete")
E["kHotel"] = W("k2", "hotel")
E["kFerry"] = W("k2", "ferry")
E["kMatches"] = W("k3", "matches")
E["kCard"] = W("k4", "card")
E["kAuto"] = W("k5", "automatically")
E["kSign"] = W("k6", "signpost")
E["kFootball"] = W("k7", "football")
E["kCar"] = W("k7", "car", nth=1) if len([w for w in lines["k7"]["words"] if norm(w["w"]).startswith("car")]) > 1 else W("k7", "car")
E["kAny"] = W("k8", "whatever")
E["sLine"] = W("s1", "line")
E["sFooter"] = W("s1", "footer")
E["sDash"] = W("s2", "dashboard")
E["sWords"] = W("s2", "words")
E["toggle"] = beat_after(W("s3", "switch", end=True) + 0.1)
E["sRedesign"] = W("s4", "redesign")
E["gReader"] = W("g1", "readers")
E["gOwner"] = W("g2", "owners")
E["gOlder"] = W("g2", "older")
E["gBiz"] = W("g3", "businesses")
E["gInterest"] = W("g3", "interest")
E["gUseful"] = W("g4", "useful")
E["closeLogo"] = lines["c1"]["t"]
E["closeUrl"] = W("c2", "article", end=True)

# ---- sound effects ------------------------------------------------------------
sfx = []


def fx(name, t, vol=0.35, **kw):
    sfx.append({"name": name, "t": round(t, 3), "vol": vol, **kw})


fx("riser", E["slam"] - 2.3, 0.6, srcStart=1.2, dur=3.0)
fx("impact-bass-1", E["slam"], 0.95)
fx("whoosh", E["slam"] - 0.12, 0.5)
for i, t in enumerate(E["adPops"]):
    fx("pop", t, 0.38 - 0.02 * i)
fx("glitch-3", E["adPops"][3], 0.28)
fx("whoosh-short", E["xTiny"], 0.3)
fx("click", E["xClick"], 0.5)
fx("error", E["xClick"] + 0.15, 0.22)
for k in ("why", "who", "demo", "start", "gain", "close"):
    fx("whoosh-short", scenes[k]["start"] - 0.2, 0.42)
fx("whoosh-cinematic", scenes["banner"]["end"] - 1.0, 0.0001)  # placeholder (kept silent; documented)
fx("pop", E["wReader"], 0.3)
fx("pop", E["wBusiness"], 0.3)
fx("pop", E["wWebsite"], 0.3)
fx("glitch-1", E["wEverybody"] + 0.05, 0.3)
fx("ping", E["annoying"], 0.22)
fx("whoosh-short", E["ignore"] - 0.1, 0.3)
fx("sparkle", E["iHelp"], 0.3)
fx("click-soft", E["iPopup"] + 0.35, 0.4)
fx("click-soft", E["iBanner"] + 0.35, 0.4)
fx("pop", E["iCard"], 0.4)
fx("riser", E["logoHit"] - 2.3, 0.5, srcStart=1.2, dur=3.0)
fx("impact-bass-2", E["logoHit"], 0.9)
fx("sparkle", E["logoHit"] + 0.2, 0.45)
fx("whoosh-short", E["rInside"] - 0.1, 0.3)
fx("pop", E["rInside"] + 0.3, 0.4)
fx("sparkle", E["rAbout"], 0.28)
fx("impact-bass-1", E["cardHit"], 0.7)
fx("ping", E["cardHit"] + 0.05, 0.4)
fx("pop", E["pReader"], 0.42)
fx("pop", E["pOwner"], 0.42)
fx("pop", E["pBusiness"], 0.42)
fx("sparkle", E["dGlow"], 0.3)
fx("ping", E["dKeyword"], 0.3)
fx("click", E["dClick"], 0.6)
fx("pop", E["cardOpen"], 0.5)
fx("sparkle", E["cardOpen"] + 0.1, 0.35)
fx("chime", E["dThinking"], 0.28)
fx("chime", E["dCovered"] + 0.6, 0.25)
for i, k in enumerate(("k1", "k2", "k3")):
    fx("click-soft", E[k] - 0.1, 0.5)
fx("whoosh-short", lines["k0"]["t"], 0.3)
fx("pop", E["kCrete"], 0.4)
fx("pop", E["kHotel"], 0.4)
fx("pop", E["kFerry"], 0.4)
fx("ping", E["kMatches"] + 0.5, 0.3)
fx("ping", E["kMatches"] + 1.4, 0.3)
fx("impact-bass-1", E["k4"] + 0.5, 0.75)
fx("sparkle", E["k4"] + 0.5, 0.4)
fx("pop", E["kSign"], 0.3)
fx("whoosh-short", E["kFootball"] - 0.2, 0.35)
fx("pop", E["kFootball"] + 0.4, 0.4)
fx("whoosh-short", E["kCar"] - 0.2, 0.35)
fx("pop", E["kCar"] + 0.4, 0.4)
fx("chime", E["kAny"] + 0.5, 0.28)
fx("typing", E["sLine"], 0.4)
fx("key-press", E["sLine"] + 1.6, 0.4)
fx("pop", E["sDash"] + 0.2, 0.35)
fx("pop", E["sWords"] + 0.2, 0.4)
fx("click", E["toggle"], 0.6)
fx("chime", E["toggle"] + 0.15, 0.4)
fx("sparkle", E["toggle"] + 0.2, 0.3)
fx("ping", E["sRedesign"] + 0.3, 0.3)
fx("pop", E["gReader"], 0.4)
fx("pop", E["gOwner"], 0.4)
fx("ping", E["gOlder"], 0.28)
fx("pop", E["gBiz"], 0.4)
fx("sparkle", E["gInterest"], 0.3)
fx("chime", E["gUseful"], 0.3)
fx("impact-bass-2", E["closeLogo"], 0.8)
fx("sparkle", E["closeLogo"] + 0.3, 0.4)
fx("pop", E["closeUrl"], 0.4)
fx("chime", E["closeUrl"] + 0.4, 0.3)
sfx = [s for s in sfx if s["vol"] > 0.001]
sfx.sort(key=lambda s: s["t"])

out = {
    "fps": FPS,
    "total": TOTAL,
    "frames": int(round(TOTAL * FPS)),
    "bpm": music["bpm"],
    "beats": [round(b, 3) for b in beats if b < TOTAL],
    "downbeats": [round(b, 3) for b in downbeats if b < TOTAL],
    "scenes": scenes,
    "lines": lines,
    "events": {k: (round(v, 3) if not isinstance(v, list) else [round(x, 3) for x in v]) for k, v in E.items()},
    "sfx": sfx,
}
json.dump(out, open(OUT, "w"), indent=1)
print("scenes:", {k: (v["start"], v["end"]) for k, v in scenes.items()})
print("events:", len(E), "sfx:", len(sfx), "frames:", out["frames"])
