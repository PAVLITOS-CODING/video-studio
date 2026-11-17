"""Cut the letters of a sign out of a photo and make a clean wall plate.

Input : a photo + groups.json (what is where on the sign; later written by Claude's vision pass).
Output: <out>/plate.png (photo with the sign removed), <out>/sprites/<name>.png (RGBA cut-outs),
        <out>/sprites.json (position of every sprite in the photo), <out>/debug.png

Usage: sign_cut.py <dir>      (reads <dir>/groups.json, writes <dir>/cut/)

groups.json:
{ "photo": "photo.jpg",                                   # path, relative to <dir> or absolute
  "units": "norm",                                        # "norm" = boxes are 0-1000 of the image width/height, "px" = pixels
  "groups": [ {"name": "T", "box": [x0,y0,x1,y1]}, ... ], # ONE letter (name = the letter) or ONE word/phrase per group
  "bars":   2 }                                           # number of decorative bars (0 = none)
Everything runs on the CPU with numpy + OpenCV.
"""
import json
import os
import sys

import cv2
import numpy as np


MAX_EDGE = 2000  # the colour/size rules below are tuned for photos of about this size


def load(job):
    spec = json.load(open(os.path.join(job, "groups.json"), encoding="utf-8"))
    im = cv2.imread(os.path.join(job, spec["photo"]))
    if im is None:
        raise SystemExit("cannot read photo " + spec["photo"])
    H0, W0 = im.shape[:2]
    k = min(1.0, MAX_EDGE / max(H0, W0))
    if k < 1.0:
        im = cv2.resize(im, (round(W0 * k), round(H0 * k)), interpolation=cv2.INTER_AREA)
    H, W = im.shape[:2]
    groups = []
    for g in spec["groups"]:
        x0, y0, x1, y1 = g["box"]
        if spec.get("units", "norm") == "norm":
            x0, x1 = x0 / 1000.0 * W, x1 / 1000.0 * W
            y0, y1 = y0 / 1000.0 * H, y1 / 1000.0 * H
        else:
            x0, x1, y0, y1 = x0 * k, x1 * k, y0 * k, y1 * k
        groups.append(dict(g, box=[max(0, int(x0)), max(0, int(y0)), min(W, int(x1)), min(H, int(y1))]))
    spec = dict(spec, groups=groups)
    return spec, im


def segment(im, spec):
    H, W = im.shape[:2]
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    h, s, v = (hsv[..., i].astype(int) for i in range(3))

    boxes = [g["box"] for g in spec["groups"]]
    pad = 30
    x0 = max(0, min(b[0] for b in boxes) - pad)
    y0 = max(0, min(b[1] for b in boxes) - pad)
    x1 = min(W, max(b[2] for b in boxes) + pad)
    y1 = min(H, max(b[3] for b in boxes) + pad)
    roi = np.zeros((H, W), bool)
    roi[y0:y1, x0:x1] = True

    bluish = (h >= 90) & (h <= 118) & (s >= 38)
    dark = v < 105
    yellow = (h >= 12) & (h <= 32) & (s >= 55) & (v >= 100)
    warm = (h >= 10) & (h <= 35) & (s >= 20)  # beige plaster / ceiling, never part of a letter
    bright = (v >= 190) & ~warm

    # the sky is the blue area that touches the top of the picture
    _, lab = cv2.connectedComponents((bluish | (bright & (h >= 85))).astype(np.uint8), connectivity=8)
    sky = np.isin(lab, list(set(np.unique(lab[0:5, :])) - {0}))

    # only look inside the boxes Claude gave for the sign (a little bigger), nowhere else
    boxmask = np.zeros((H, W), bool)
    for b in boxes:
        boxmask[max(0, b[1] - 10):b[3] + 10, max(0, b[0] - 10):b[2] + 10] = True
    rect = roi.copy()
    roi = roi & boxmask

    bl = bluish & ~sky & roi
    face = bl & (v >= 125)
    fg = bl | (dark & roi) | (bright & ~sky & roi)

    k5 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
    ng, glab, _, _ = cv2.connectedComponentsWithStats(cv2.dilate(face.astype(np.uint8), k5), connectivity=8)
    ring_k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))
    dark_u8 = (dark & roi).astype(np.uint8)

    comps = []  # (mask, centroid)
    for i in range(1, ng):
        m = (glab == i) & face
        if m.sum() < 40:
            continue
        ring = cv2.dilate(m.astype(np.uint8), ring_k).astype(bool) & ~m
        if ring.any() and dark_u8[ring].mean() < 0.12:
            continue  # a bluish patch of wall, not a letter
        ys, xs = np.nonzero(m)
        bw, bh = xs.max() - xs.min(), ys.max() - ys.min()
        if m.sum() > 8000 and bw > 1.5 * bh:
            comps.extend(split_touching(m))
        else:
            comps.append(m)

    # which sprite group does each face fragment belong to? (smallest box containing its centre)
    owner = np.zeros((H, W), np.int32)
    for m in comps:
        ys, xs = np.nonzero(m)
        cx, cy = xs.mean(), ys.mean()
        best, best_area = -1, 1e18
        for gi, g in enumerate(spec["groups"]):
            bx0, by0, bx1, by1 = g["box"]
            if bx0 <= cx <= bx1 and by0 <= cy <= by1:
                a = (bx1 - bx0) * (by1 - by0)
                if a < best_area:
                    best, best_area = gi, a
        if best >= 0:
            owner[m] = best + 1

    # dark sides / outline: give each pixel to the nearest face fragment
    inv = (owner == 0).astype(np.uint8)
    dist, labels = cv2.distanceTransformWithLabels(inv, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    lut = np.zeros(labels.max() + 1, np.int32)
    ys, xs = np.nonzero(owner)
    lut[labels[ys, xs]] = owner[ys, xs]
    near = lut[labels]
    gmap = np.where(fg & (dist < 40), near, 0)
    gmap[owner > 0] = owner[owner > 0]

    # gold bars
    bars = []
    n, blab, bst, _ = cv2.connectedComponentsWithStats((yellow & rect).astype(np.uint8), connectivity=8)
    cand = []
    for i in range(1, n):
        if bst[i, cv2.CC_STAT_AREA] < 6000:
            continue
        yy, xx = np.nonzero(blab == i)
        (_, _), (w, hh), _ = cv2.minAreaRect(np.stack([xx, yy], 1).astype(np.float32))
        if max(w, hh) / max(1, min(w, hh)) > 5:
            cand.append((bst[i, cv2.CC_STAT_AREA], i))
    for _, i in sorted(cand, reverse=True)[: int(spec.get("bars", 2))]:
        bars.append(blab == i)
    return gmap, bars, (x0, y0, x1, y1)


def split_touching(mask):
    """Two letters whose faces touch (T and O): cut at the thin neck with a distance transform."""
    m8 = mask.astype(np.uint8)
    d = cv2.distanceTransform(m8, cv2.DIST_L2, 5)
    core = (d > 0.5 * d.max()).astype(np.uint8)
    n, lab = cv2.connectedComponents(core)
    if n < 3:
        return [mask]
    inv = (lab == 0).astype(np.uint8)
    _, labels = cv2.distanceTransformWithLabels(inv, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    lut = np.zeros(labels.max() + 1, np.int32)
    ys, xs = np.nonzero(lab)
    lut[labels[ys, xs]] = lab[ys, xs]
    near = lut[labels]
    return [mask & (near == k) for k in range(1, n)]


def make_plate(im, cover, rough):
    """Remove the sign: fill the covered pixels with the surrounding wall (smooth fill + matching grain)."""
    H, W = im.shape[:2]
    c8 = cover.astype(np.uint8) * 255
    # letters cast soft shadows down and to the right: cover those too
    shifted = np.roll(np.roll(c8, 9, axis=0), 7, axis=1)
    cover_u8 = cv2.dilate(np.maximum(c8, shifted), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (41, 41)))
    src_excl = cv2.dilate(cover_u8, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25)))
    # never paint over the sky (the sign sits right under the roof edge)
    hsv0 = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    skylike = ((hsv0[..., 0] >= 85) & (hsv0[..., 0] <= 125) & (hsv0[..., 1] >= 18) & (hsv0[..., 2] >= 200)).astype(np.uint8)
    _, sl = cv2.connectedComponents(skylike, connectivity=8)
    sky = np.isin(sl, list(set(np.unique(sl[0:5, :])) - {0}))
    cover_u8[cv2.dilate(sky.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)] = 0
    # Source pixels: only plain grey wall (not sky, not letters, not beige ceiling, not lamps).
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    hh, ss, vv = hsv[..., 0].astype(int), hsv[..., 1].astype(int), hsv[..., 2].astype(int)
    wall = (ss < 28) & (vv > 120) & (vv < 200) & ~((hh >= 10) & (hh <= 35) & (ss >= 20))
    wall &= src_excl == 0
    wall &= ~sky
    wall = cv2.erode(wall.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(np.float32)
    sc = 4
    sw, sh = W // sc, H // sc
    w_s = cv2.resize(wall, (sw, sh), interpolation=cv2.INTER_AREA)
    img_s = cv2.resize(im, (sw, sh), interpolation=cv2.INTER_AREA).astype(np.float32)
    num = img_s * w_s[..., None]
    fill = np.zeros_like(img_s)
    done = np.zeros((sh, sw), bool)
    for sigma, need in ((3, 0.25), (6, 0.2), (12, 0.12), (24, 0.06), (48, 0.03), (96, 0.01), (192, 1e-5)):
        den = cv2.GaussianBlur(w_s, (0, 0), sigma)
        est = cv2.GaussianBlur(num, (0, 0), sigma) / np.maximum(den, 1e-9)[..., None]
        ok = (den > need) & ~done
        fill[ok] = est[ok]
        done |= ok
    print("wall-fill: unfilled pixels (small):", int((~done).sum()), "valid fraction:", round(float(w_s.mean()), 3))
    fill = cv2.resize(fill, (W, H), interpolation=cv2.INTER_CUBIC)
    rng = np.random.RandomState(1)
    grain = rng.normal(0, rough, (H, W, 1)).astype(np.float32)
    fill = np.clip(fill.astype(np.float32) + grain, 0, 255).astype(np.uint8)
    soft = cv2.GaussianBlur(cover_u8, (0, 0), 2.0).astype(np.float32)[..., None] / 255.0
    out = im.astype(np.float32) * (1 - soft) + fill.astype(np.float32) * soft
    return out.astype(np.uint8), cover_u8


def main():
    job = sys.argv[1]
    spec, im = load(job)
    H, W = im.shape[:2]
    out = os.path.join(job, "cut")
    os.makedirs(os.path.join(out, "sprites"), exist_ok=True)
    cv2.imwrite(os.path.join(out, "photo.png"), im)  # the (possibly resized) photo everything else is measured on
    max_h = max(g["box"][3] - g["box"][1] for g in spec["groups"])
    kinds = {g["name"]: g.get("kind") or ("letter" if len(g["name"]) == 1 and (g["box"][3] - g["box"][1]) >= 0.5 * max_h else "word") for g in spec["groups"]}

    gmap, bars, roi = segment(im, spec)
    items = []
    for i, g in enumerate(spec["groups"]):
        m = gmap == i + 1
        keep = np.zeros_like(m)
        b = g["box"]
        keep[max(0, b[1] - 18):b[3] + 18, max(0, b[0] - 18):b[2] + 18] = True
        items.append((g["name"], m & keep))
    for bi, b in enumerate(bars):
        items.append((f"bar{bi + 1}", b))

    cover = np.zeros((H, W), bool)
    sprites = []
    for name, m in items:
        if m.sum() < 30:
            print("skip (empty):", name)
            continue
        m8 = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
        a = cv2.GaussianBlur(cv2.erode(m8, np.ones((2, 2), np.uint8)).astype(np.float32), (0, 0), 0.9)
        ys, xs = np.nonzero(m8)
        pad = 4
        x0, y0 = max(0, xs.min() - pad), max(0, ys.min() - pad)
        x1, y1 = min(W, xs.max() + pad + 1), min(H, ys.max() + pad + 1)
        rgba = np.dstack([im[y0:y1, x0:x1], (a[y0:y1, x0:x1] * 255).astype(np.uint8)])
        cv2.imwrite(os.path.join(out, "sprites", name + ".png"), rgba)
        sprites.append({"name": name, "kind": "bar" if name.startswith("bar") and name not in kinds else kinds.get(name, "word"),
                        "x": int(x0), "y": int(y0), "w": int(x1 - x0), "h": int(y1 - y0),
                        "cx": float(xs.mean()), "cy": float(ys.mean())})
        cover |= m8.astype(bool)

    # grain level of the wall, measured on wall pixels outside the sign
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    wall = (hsv[..., 1] < 25) & (hsv[..., 2] > 135) & (hsv[..., 2] < 185) & ~cv2.dilate(cover.astype(np.uint8), np.ones((25, 25), np.uint8)).astype(bool)
    wall[:roi[1], :] = False
    wall[roi[3]:, :] = False
    resid = im.astype(np.float32) - cv2.GaussianBlur(im, (0, 0), 3).astype(np.float32)
    rough = float(resid[wall].std()) if wall.sum() > 1000 else 2.0
    print("wall grain:", round(rough, 2))

    plate, cover_u8 = make_plate(im, cover, rough)
    cv2.imwrite(os.path.join(out, "plate.png"), plate)
    json.dump({"width": W, "height": H, "sprites": sprites}, open(os.path.join(out, "sprites.json"), "w"), indent=1)

    dbg = im.copy()
    for sp in sprites:
        cv2.rectangle(dbg, (sp["x"], sp["y"]), (sp["x"] + sp["w"], sp["y"] + sp["h"]), (0, 0, 255), 2)
        cv2.putText(dbg, sp["name"], (sp["x"], sp["y"] - 4), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 255), 2)
    cv2.imwrite(os.path.join(out, "debug.png"), dbg[roi[1]:roi[3], roi[0]:roi[2]])
    print("sprites:", len(sprites))


if __name__ == "__main__":
    main()
