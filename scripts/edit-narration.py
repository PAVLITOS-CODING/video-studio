import json
p = r"C:\Users\pavlo\Desktop\Projects\AI Video Editor\scripts\narration.json"
j = json.load(open(p, encoding="utf-8-sig"))
lines = [l for l in j["lines"] if l["id"] != "h0"]
have = {l["id"] for l in lines}
extra = [
    ("k6", "how", "Think of it like a helpful signpost, placed exactly where you are already looking."),
    ("k7", "how", "And it works for any topic. A football story can lead to a sports shop. A car review can lead to car insurance."),
    ("k8", "how", "Whatever the article is about, the ad matches it."),
]
out = []
for l in lines:
    out.append(l)
    if l["id"] == "k5":
        for i, s, t in extra:
            if i not in have:
                out.append({"id": i, "scene": s, "text": t})
j["lines"] = out
json.dump(j, open(p, "w", encoding="utf-8"), indent=2, ensure_ascii=False)
print(len(out), "lines")
