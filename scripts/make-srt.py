import json

ROOT = r"C:\Users\pavlo\Desktop\Projects\AI Video Editor"
tl = json.load(open(ROOT + r"\video-projects\remotion-studio\src\explainer2\timeline.json"))


def ts(t):
    ms = int(round(t * 1000))
    return "%02d:%02d:%02d,%03d" % (ms // 3600000, ms // 60000 % 60, ms // 1000 % 60, ms % 1000)


out = []
for i, (lid, ln) in enumerate(sorted(tl["lines"].items(), key=lambda kv: kv[1]["t"]), 1):
    out.append(f"{i}\n{ts(ln['t'])} --> {ts(ln['end'])}\n{ln['text']}\n")
open(ROOT + r"\exports\adsintxt-final-explainer.srt", "w", encoding="utf-8").write("\n".join(out))
print(len(out), "cues")
