"""Master timeline for v3 (concise cut).
Music is re-cut on bar boundaries (downbeats) so its drops still land on the key moments.
-> video-projects/remotion-studio/src/explainer3/timeline.json
"""
import json
import re

ROOT = r"C:\Users\pavlo\Desktop\Projects\AI Video Editor"
OUT = ROOT + r"\video-projects\remotion-studio\src\explainer3\timeline.json"
FPS = 30

dur = json.load(open(ROOT + r"\audio-work\voice3\durations.json"))
words = json.load(open(ROOT + r"\audio-work\words3.json"))
music = json.load(open(ROOT + r"\audio-work\music-analysis.json"))
script = json.load(open(ROOT + r"\scripts\narration3.json", encoding="utf-8-sig"))
text = {l["id"]: l["text"] for l in script["lines"]}
SB, SD = music["beats"], music["downbeats"]


def nearest(arr, t):
    return min(arr, key=lambda x: abs(x - t))


# ---- music edit decision list (source seconds, snapped to downbeats) ---------
EDL_RAW = [(0.0, 27.5), (34.1, 39.0), (45.6, 78.4), (93.3, 122.8), (139.3, 167.2), (185.3, 195.2)]
segs = []
v = 0.0
for a, b in EDL_RAW:
    a = 0.0 if a == 0.0 else nearest(SD, a)
    b = 195.2 if b == 195.2 else nearest(SD, b)
    segs.append({"src0": round(a, 3), "src1": round(b, 3), "v0": round(v, 3)})
    v += b - a
TOTAL = round(v, 3)


def vt(src):
    """video time of a source-music time (None if that moment was cut)."""
    for s in segs:
        if s["src0"] - 1e-6 <= src <= s["src1"] + 1e-6:
            return s["v0"] + src - s["src0"]
    return None


def mapped(arr):
    out = []
    for t in arr:
        x = vt(t)
        if x is not None:
            out.append(round(x, 3))
    return sorted(set(out))


beats, downbeats = mapped(SB), mapped(SD)
VD = lambda t: nearest(downbeats, t)
beats_after = lambda t: min([b for b in beats if b >= t - 0.02], default=t)

DROP2, DROP3, DROP4 = vt(nearest(SB, 59.0)), vt(nearest(SD, 111.3)), vt(nearest(SD, 150.8))
print("music segments:", [(s["src0"], s["src1"], s["v0"]) for s in segs], "total", TOTAL)
print("drops in video time: card-drop", round(DROP2, 2), "step-4 drop", round(DROP3, 2), "toggle drop", round(DROP4, 2))

# ---- narration placement ------------------------------------------------------
G = 0.6  # default gap between lines
START = {"h1": 1.4, "b1": 6.55, "b2": 9.65, "b3": 13.0, "w1": 17.9}
START["w2"] = START["w1"] + dur["w1"] + 0.5
S_IDEA = downbeats and VD(27.5)
START["i1"] = S_IDEA + 0.5
START["i2"] = START["i1"] + dur["i1"] + 0.6
HIT_LOGO = vt(47.2)
START["r1"] = HIT_LOGO + 0.5
START["p1"] = START["r1"] + dur["r1"] + 0.7
S_DEMO = START["p1"] + dur["p1"] + 0.6
START["d1"] = S_DEMO + 0.3
START["d2"] = START["d1"] + dur["d1"] + 0.6
START["d3"] = START["d2"] + dur["d2"] + 0.6
S_HOW = segs[2]["v0"] + segs[2]["src1"] - segs[2]["src0"]  # end of demo music segment
START["k0"] = S_HOW + 0.5
START["k1"] = START["k0"] + dur["k0"] + 0.6
START["k2"] = START["k1"] + dur["k1"] + 0.5
START["k3"] = START["k2"] + dur["k2"] + 0.5
START["k4"] = max(START["k3"] + dur["k3"] + 0.4, DROP3)
START["k7"] = START["k4"] + dur["k4"] + 0.6
S_START = segs[3]["v0"] + segs[3]["src1"] - segs[3]["src0"]
START["s1"] = S_START + 0.5
START["s2"] = START["s1"] + dur["s1"] + 0.6
START["s3"] = max(START["s2"] + dur["s2"] + 0.5, DROP4 - 0.1)
START["g1"] = START["s3"] + dur["s3"] + 0.8
S_CLOSE = segs[4]["v0"] + segs[4]["src1"] - segs[4]["src0"]
START["c1"] = S_CLOSE + 0.4
START["c2"] = START["c1"] + dur["c1"] + 0.6

lines, prev_end = {}, 0.0
for i in text:
    t0, d = START[i], dur[i]
    if t0 < prev_end + 0.1:
        print(f"WARN overlap: {i} starts {t0:.2f}, previous ends {prev_end:.2f}")
    prev_end = t0 + d
    ws = [{"w": w["w"], "s": round(t0 + w["s"], 3), "e": round(t0 + w["e"], 3)} for w in words[i]]
    lines[i] = {"t": round(t0, 3), "d": round(d, 3), "end": round(t0 + d, 3), "text": text[i], "words": ws}
if prev_end > TOTAL - 1.5:
    print("WARN narration ends", prev_end, "total", TOTAL)

# ---- scenes ---------------------------------------------------------------------
SC = {
    "problem": 0.0,
    "why": VD(17.6),
    "idea": S_IDEA,
    "reveal": HIT_LOGO,
    "who": VD(lines["r1"]["end"] + 0.5),
    "demo": S_DEMO,
    "how": S_HOW,
    "start": S_START,
    "gain": lines["s3"]["end"] + 0.5,
    "close": S_CLOSE,
}
order = list(SC)
scenes = {k: {"start": round(SC[k], 3), "end": round(SC[order[i + 1]] if i + 1 < len(order) else TOTAL, 3)} for i, k in enumerate(order)}


def norm(s):
    return re.sub(r"[^a-z0-9]", "", s.lower())


ALIAS = {"ferry": ["fairy", "ferry", "fary"], "crete": ["crete", "creet"], "x": ["x", "ex"]}


def W(line, token, nth=0, end=False):
    cands = ALIAS.get(norm(token), [norm(token)])
    hits = [w for w in lines[line]["words"] if any(norm(w["w"]).startswith(c) for c in cands)]
    if len(hits) > nth:
        return hits[nth]["e" if end else "s"]
    tl = text[line].lower()
    frac = max(0.0, tl.find(token.lower())) / max(1, len(tl))
    print(f"WARN word fallback {line}:{token}")
    return lines[line]["t"] + frac * lines[line]["d"] + (0.3 if end else 0.0)


E = {}
E["slam"] = 6.92
E["adPops"] = [b for b in beats if 7.7 < b < 13.5][::3][:4]
E["xTiny"] = W("b3", "tiny")
E["xClick"] = W("b3", "x", nth=0, end=True) + 0.5
E["wIgnore"] = W("w1", "ignore")
E["wReader"] = W("w2", "reader")
E["wBusiness"] = W("w2", "business")
E["wWebsite"] = W("w2", "website")
E["iCurious"] = W("i2", "curious")
E["logoHit"] = HIT_LOGO
E["pReader"] = W("p1", "reader")
E["pOwner"] = W("p1", "website")
E["pBusiness"] = W("p1", "business")
E["dGlow"] = W("d1", "glows")
E["dHotel"] = W("d1", "hotel")
E["dKeyword"] = W("d2", "keyword")
E["dTap"] = W("d2", "tap")
E["dClick"] = W("d2", "tap", end=True) + 0.25
E["cardOpen"] = E["dClick"] + 0.12
E["dCovered"] = W("d3", "covered")
E["k1"], E["k2"], E["k3"], E["k4"] = (lines[k]["t"] for k in ("k1", "k2", "k3", "k4"))
E["kCrete"] = W("k2", "crete")
E["kHotel"] = W("k2", "hotel")
E["kFerry"] = W("k2", "ferry")
E["kMatches"] = W("k3", "matches")
E["kCard"] = W("k4", "card")
E["kFootball"] = W("k7", "football")
E["kCar"] = W("k7", "car", nth=1)
E["sLine"] = W("s1", "line")
E["sFooter"] = W("s1", "footer")
E["sDash"] = W("s2", "dashboard")
E["sWords"] = W("s2", "words")
E["toggle"] = beats_after(W("s3", "switch", end=True) + 0.1)
E["gReader"] = W("g1", "readers")
E["gOwner"] = W("g1", "owners")
E["gBiz"] = W("g1", "businesses")
E["closeLogo"] = lines["c1"]["t"]
E["closeUrl"] = lines["c2"]["end"] - 0.7

# ---- sound effects (lean) ---------------------------------------------------------
sfx = []


def fx(name, t, vol=0.35, **kw):
    sfx.append({"name": name, "t": round(t, 3), "vol": vol, **kw})


fx("riser", E["slam"] - 2.3, 0.6, srcStart=1.2, dur=3.0)
fx("impact-bass-1", E["slam"], 0.95)
fx("whoosh", E["slam"] - 0.12, 0.5)
for i, t in enumerate(E["adPops"]):
    fx("pop", t, 0.36 - 0.03 * i)
fx("click", E["xClick"], 0.5)
for k in ("why", "who", "demo", "how", "start", "gain"):
    fx("whoosh-short", scenes[k]["start"] - 0.2, 0.4)
for k in ("wReader", "wBusiness", "wWebsite"):
    fx("pop", E[k], 0.3)
fx("sparkle", E["iCurious"], 0.3)
fx("riser", E["logoHit"] - 2.3, 0.5, srcStart=1.2, dur=3.0)
fx("impact-bass-2", E["logoHit"], 0.9)
fx("sparkle", E["logoHit"] + 0.2, 0.4)
for k in ("pReader", "pOwner", "pBusiness"):
    fx("pop", E[k], 0.4)
fx("ping", E["dKeyword"], 0.3)
fx("click", E["dClick"], 0.6)
fx("pop", E["cardOpen"], 0.5)
for k in ("k1", "k2", "k3", "k4"):
    fx("click-soft", E[k] - 0.1, 0.45)
for k in ("kCrete", "kHotel", "kFerry"):
    fx("pop", E[k], 0.35)
fx("ping", E["kMatches"] + 0.5, 0.3)
fx("ping", E["kMatches"] + 1.4, 0.3)
fx("impact-bass-1", E["kCard"] - 0.2, 0.7)
fx("pop", E["kFootball"] + 0.4, 0.35)
fx("pop", E["kCar"] + 0.4, 0.35)
fx("typing", E["sLine"], 0.4)
fx("pop", E["sDash"] + 0.2, 0.35)
fx("pop", E["sWords"] + 0.2, 0.35)
fx("click", E["toggle"], 0.6)
fx("chime", E["toggle"] + 0.15, 0.4)
for k in ("gReader", "gOwner", "gBiz"):
    fx("pop", E[k], 0.35)
fx("impact-bass-2", E["closeLogo"], 0.8)
fx("pop", E["closeUrl"], 0.4)
fx("chime", E["closeUrl"] + 0.4, 0.3)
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
import os

os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump(out, open(OUT, "w"), indent=1)
print("scenes:", {k: (v["start"], v["end"]) for k, v in scenes.items()})
print("lines:", {k: (v["t"], v["end"]) for k, v in lines.items()})
print("events", len(E), "sfx", len(sfx), "frames", out["frames"])
