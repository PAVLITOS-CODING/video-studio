// Photo shape vs clip shape. A start/end frame whose shape differs from the clip's aspect ratio is cropped (or padded /
// extended) by the model: a square product still in a 16:9 clip lost the top of its cap (first Flow clip, 2026-12-07).
// Advisory only: it never blocks a run, but it stops auto-approve, so the person sees it before anything is spent.

const ratio = (ar) => {
  const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(String(ar ?? ""));
  return m ? Number(m[1]) / Number(m[2]) : null;
};
const TOLERANCE = 1.12; // 12 %: 4:3 vs 16:9 is flagged, 1080×1920 vs 9:16 is not

/** Common name of a photo's shape ("1:1", "16:9" ...) or its pixel size when none is close. */
export function shapeName(w, h, names = ["16:9", "9:16", "1:1", "4:3", "3:4", "3:2", "2:3", "21:9", "4:5", "5:4"]) {
  const r = w / h;
  const best = names.map((n) => [n, Math.abs(Math.log(r / ratio(n)))]).sort((a, b) => a[1] - b[1])[0];
  return best && best[1] < Math.log(1.04) ? best[0] : `${w}×${h}`;
}

/**
 * frames: [{ role: "start" | "end", w, h }]; aspectRatio: the clip's ("16:9"), null when the model follows the photo;
 * choices: the aspect ratios this model offers. Returns plain-language warnings.
 */
export function shapeWarnings(frames, aspectRatio, choices = []) {
  const target = ratio(aspectRatio);
  if (!target) return [];
  const out = [];
  for (const f of frames) {
    if (!f?.w || !f?.h) continue;
    const r = f.w / f.h;
    if (Math.abs(Math.log(r / target)) <= Math.log(TOLERANCE)) continue;
    const lost = r < target ? "the top and bottom" : "the sides";
    const closest = (choices ?? []).filter((c) => ratio(c)).sort((a, b) => Math.abs(Math.log(r / ratio(a))) - Math.abs(Math.log(r / ratio(b))))[0];
    const better = closest && closest !== aspectRatio && Math.abs(Math.log(r / ratio(closest))) < Math.abs(Math.log(r / target)) ? ` or choose ${closest} for the clip` : "";
    out.push(`The ${f.role} photo is ${shapeName(f.w, f.h)} but the clip is ${aspectRatio}: the model will crop or extend it, so ${lost} of the picture (part of the product) can be lost. Use a ${aspectRatio} photo${better}.`);
  }
  return out;
}
