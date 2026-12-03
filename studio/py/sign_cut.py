"""Cut the letters of a sign out of a photo and make a clean wall plate.

Input : a photo + groups.json (what is where on the sign; later written by Claude's vision pass).
Output: <out>/plate.png (photo with the sign removed), <out>/sprites/<name>.png (RGBA cut-outs),
        <out>/sprites.json (position of every sprite in the photo), <out>/debug.png

Usage: sign_cut.py <dir>      (reads <dir>/groups.json, writes <dir>/cut/)

groups.json:
{ "photo": "photo.jpg",                                   # path, relative to <dir> or absolute
  "units": "norm",                                        # "norm" = boxes are 0-1000 of the image width/height, "px" = pixels
  "groups": [ {"name": "T", "box": [x0,y0,x1,y1]}, ... ], # ONE letter (name = the letter) or ONE word/phrase per group
  "bars":   2,                                            # number of decorative bars (0 = none)
  "objects": [ {"name":"o01_lamp","label":"lamp","box":[...],"motion":"swing","character":false} ],  # anything that is not lettering
  "camera": {"move":"push-in","amount":1}, "overlays": [{"type":"sparkles","intensity":0.6}] }  # passed on to letters_alive.py
Letters are found by colour (face + dark sides); other objects are cut out with the ISNet model (GrabCut if it is unavailable).
Small photos are upscaled with Real-ESRGAN first. Everything runs on the CPU (numpy, OpenCV, onnxruntime).
"""
import json
import os
import sys

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import vision_models  # noqa: E402  (free local ONNX models; optional, every use has an OpenCV fallback)

MAX_EDGE = 2000  # the colour/size rules below are tuned for photos of about this size
MIN_EDGE = 1400  # smaller photos are upscaled first (Real-ESRGAN), so cut-outs and the final video stay crisp


def load(job):
    spec = json.load(open(os.path.join(job, "groups.json"), encoding="utf-8"))
    im = cv2.imread(os.path.join(job, spec["photo"]))
    if im is None:
        raise SystemExit("cannot read photo " + spec["photo"])
    H0, W0 = im.shape[:2]
    k = min(1.0, MAX_EDGE / max(H0, W0))
    if max(H0, W0) < MIN_EDGE:
        up = vision_models.upscale4x(im)
        if up is not None:
            k = MIN_EDGE * 1.25 / max(H0, W0)  # 4x then down to about 1750 px, which keeps the extra detail
            im = cv2.resize(up, (round(W0 * k), round(H0 * k)), interpolation=cv2.INTER_AREA)
            print("photo upscaled with Real-ESRGAN:", f"{W0}x{H0} ->", f"{im.shape[1]}x{im.shape[0]}")
    elif k < 1.0:
        im = cv2.resize(im, (round(W0 * k), round(H0 * k)), interpolation=cv2.INTER_AREA)
    H, W = im.shape[:2]
    def conv(box):
        x0, y0, x1, y1 = box
        if spec.get("units", "norm") == "norm":
            x0, x1 = x0 / 1000.0 * W, x1 / 1000.0 * W
            y0, y1 = y0 / 1000.0 * H, y1 / 1000.0 * H
        else:
            x0, x1, y0, y1 = x0 * k, x1 * k, y0 * k, y1 * k
        return [max(0, int(x0)), max(0, int(y0)), min(W, int(x1)), min(H, int(y1))]

    groups = [dict(g, box=conv(g["box"])) for g in spec.get("groups", [])]
    objects = [dict(o, box=conv(o["box"])) for o in spec.get("objects", [])]
    spec = dict(spec, groups=groups, objects=objects)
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


def cut_object_isnet(crop, rect):
    """ISNet cut-out of the main object in the box. None when the model is unavailable or the result looks wrong (GrabCut is used then)."""
    rx, ry, rw, rh = rect
    alpha = vision_models.cutout_alpha(crop)
    if alpha is None:
        return None
    m = (alpha > 0.5).astype(np.uint8)
    inside = np.zeros_like(m)
    inside[ry:ry + rh, rx:rx + rw] = 1
    m &= cv2.dilate(inside, np.ones((9, 9), np.uint8))  # the object is what the box says, not whatever else is nearby
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
    if n < 2:
        return None
    m = (lab == 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))).astype(np.uint8)
    cnts, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    m = np.zeros_like(m)
    cv2.drawContours(m, cnts, -1, 1, -1)
    if not (0.10 * rw * rh < m.sum() < 0.97 * rw * rh):
        return None
    print("object cut with ISNet")
    return m


def cut_object(im, box):
    """Cut one object out of the photo: GrabCut inside its box (a little bigger). Falls back to an ellipse if it fails."""
    H, W = im.shape[:2]
    bx0, by0, bx1, by1 = box
    bw, bh = bx1 - bx0, by1 - by0
    mx, my = int(bw * 0.08) + 2, int(bh * 0.08) + 2
    x0, y0, x1, y1 = max(0, bx0 - mx), max(0, by0 - my), min(W, bx1 + mx), min(H, by1 + my)
    crop = im[y0:y1, x0:x1]
    full = np.zeros((H, W), bool)
    rect = (bx0 - x0, by0 - y0, max(2, bw), max(2, bh))
    try:
        m = cut_object_isnet(crop, rect)
        if m is not None:
            full[y0:y1, x0:x1] = m.astype(bool)
            return full
        mask = np.zeros(crop.shape[:2], np.uint8)
        bgd, fgd = np.zeros((1, 65), np.float64), np.zeros((1, 65), np.float64)
        cv2.grabCut(crop, mask, rect, bgd, fgd, 5, cv2.GC_INIT_WITH_RECT)
        m = ((mask == cv2.GC_FGD) | (mask == cv2.GC_PR_FGD)).astype(np.uint8)
        n, lab, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
        if n > 1:
            m = (lab == 1 + int(np.argmax(st[1:, cv2.CC_STAT_AREA]))).astype(np.uint8)
        cnts, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        m = np.zeros_like(m)
        cv2.drawContours(m, cnts, -1, 1, -1)  # fill holes
        ok = 0.10 * bw * bh < m.sum() < 0.97 * bw * bh
    except cv2.error:
        ok = False
    if not ok:
        print("object cut-out fell back to an ellipse")
        m = np.zeros(crop.shape[:2], np.uint8)
        cv2.ellipse(m, (rect[0] + rect[2] // 2, rect[1] + rect[3] // 2), (rect[2] // 2, rect[3] // 2), 0, 0, 360, 1, -1)
    full[y0:y1, x0:x1] = m.astype(bool)
    return full


def fill_generic(im, cover):
    """Paint over the places objects left (any background): smooth inpainting plus matching grain."""
    H, W = im.shape[:2]
    c8 = cv2.dilate(cover.astype(np.uint8) * 255, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (17, 17)))
    sc = 3
    small = cv2.resize(im, (W // sc, H // sc), interpolation=cv2.INTER_AREA)
    ms = cv2.dilate(cv2.resize(c8, (W // sc, H // sc), interpolation=cv2.INTER_NEAREST), np.ones((3, 3), np.uint8))
    fill = cv2.inpaint(small, ms, 6, cv2.INPAINT_TELEA)
    fill = cv2.GaussianBlur(cv2.resize(fill, (W, H), interpolation=cv2.INTER_CUBIC), (0, 0), 2)
    ring = cv2.dilate(c8, np.ones((41, 41), np.uint8)) > 0
    ring &= c8 == 0
    resid = im.astype(np.float32) - cv2.GaussianBlur(im, (0, 0), 3).astype(np.float32)
    grain = float(resid[ring].std()) if ring.sum() > 500 else 2.0
    noise = np.random.RandomState(2).normal(0, grain, (H, W, 1)).astype(np.float32)
    fill = np.clip(fill.astype(np.float32) + noise, 0, 255)
    soft = cv2.GaussianBlur(c8, (0, 0), 2.0).astype(np.float32)[..., None] / 255.0
    return (im.astype(np.float32) * (1 - soft) + fill * soft).astype(np.uint8)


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


def sky_mask(im):
    """The blue sky that touches the top edge of the photo."""
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    skylike = ((hsv[..., 0] >= 85) & (hsv[..., 0] <= 125) & (hsv[..., 1] >= 18) & (hsv[..., 2] >= 200)).astype(np.uint8)
    _, sl = cv2.connectedComponents(skylike, connectivity=8)
    return np.isin(sl, list(set(np.unique(sl[0:5, :])) - {0}))


def make_plate_surface(im, letters, rough):
    """Remove the sign by replacing the wall under and between its letters with wall measured around it.

    The letters leave soft shadows and dark edges that a plain fill from the nearest neighbours copies back in (dark ghosts of
    the letters). So: (1) cover the letters, their shadows, the gaps between them and every counter, generously; (2) measure
    the wall only in a ring well outside that cover (plain wall pixels, no sky, no ceiling, no letters); (3) fill the cover from
    that ring, coarse to fine, blending smoothly between scales so there are no seams; (4) add the wall's own grain.
    Returns (plate, cover) or None when there is not enough wall to measure.
    """
    H, W = im.shape[:2]
    c8 = letters.astype(np.uint8) * 255
    # shadows fall down and to the right: stretch the cover that way as well
    spread = np.maximum.reduce([c8, np.roll(np.roll(c8, 8, 0), 6, 1), np.roll(np.roll(c8, 16, 0), 12, 1), np.roll(np.roll(c8, 26, 0), 20, 1)])
    cover = cv2.dilate(spread, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (47, 47)))
    cover = cv2.morphologyEx(cover, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (81, 81)))
    cnts, _ = cv2.findContours(cover, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    cover = np.zeros_like(cover)
    cv2.drawContours(cover, cnts, -1, 255, -1)  # counters and gaps inside the sign are covered too
    sky = cv2.dilate(sky_mask(im).astype(np.uint8), np.ones((9, 9), np.uint8)).astype(bool)
    cover[sky] = 0  # never paint over the sky

    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    hh, ss, vv = hsv[..., 0].astype(int), hsv[..., 1].astype(int), hsv[..., 2].astype(int)
    wall = (ss < 28) & (vv > 110) & (vv < 215) & ~((hh >= 10) & (hh <= 35) & (ss >= 20)) & ~sky
    near = cv2.dilate(cover, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * 38 + 1, 2 * 38 + 1))) > 0
    near |= cv2.dilate(sky.astype(np.uint8), np.ones((31, 31), np.uint8)) > 0  # the bright edge of the roof is not wall either
    ring = cv2.erode((wall & ~near).astype(np.uint8), np.ones((5, 5), np.uint8)).astype(np.float32)
    if float(ring.sum()) < 4000:
        print("wall fill: not enough plain wall around the sign, using the neighbour fill")
        return None

    sc = 4
    sw, sh = W // sc, H // sc
    wk = cv2.resize(ring, (sw, sh), interpolation=cv2.INTER_AREA)
    num = cv2.resize(im, (sw, sh), interpolation=cv2.INTER_AREA).astype(np.float32) * wk[..., None]
    fill = None
    for sigma in (64, 32, 16, 8, 4):  # coarse first; each finer scale takes over where it has enough wall nearby
        den = cv2.GaussianBlur(wk, (0, 0), sigma)
        est = cv2.GaussianBlur(num, (0, 0), sigma) / np.maximum(den, 1e-9)[..., None]
        a = np.clip(den / 0.35, 0.0, 1.0)[..., None]
        fill = est if fill is None else fill * (1 - a) + est * a
    fill = cv2.GaussianBlur(cv2.resize(fill, (W, H), interpolation=cv2.INTER_CUBIC), (0, 0), 3)
    rng = np.random.RandomState(1)
    fill = np.clip(fill + rng.normal(0, rough, (H, W, 1)).astype(np.float32), 0, 255)
    soft = cv2.GaussianBlur(cover, (0, 0), 3.0).astype(np.float32)[..., None] / 255.0
    out = im.astype(np.float32) * (1 - soft) + fill * soft
    print(f"wall fill: measured on {int(ring.sum())} wall pixels")
    return out.astype(np.uint8), cover


def main():
    job = sys.argv[1]
    spec, im = load(job)
    H, W = im.shape[:2]
    out = os.path.join(job, "cut")
    os.makedirs(os.path.join(out, "sprites"), exist_ok=True)
    cv2.imwrite(os.path.join(out, "photo.png"), im)  # the (possibly resized) photo everything else is measured on
    groups, objects = spec["groups"], spec["objects"]
    kinds = {}
    if groups:
        max_h = max(g["box"][3] - g["box"][1] for g in groups)
        kinds = {g["name"]: g.get("kind") or ("letter" if len(g["name"]) == 1 and (g["box"][3] - g["box"][1]) >= 0.5 * max_h else "word") for g in groups}

    roi = (0, 0, W, H)
    items = []  # (name, mask, extra fields)
    if groups:
        gmap, bars, roi = segment(im, spec)
        for i, g in enumerate(groups):
            m = gmap == i + 1
            keep = np.zeros_like(m)
            b = g["box"]
            keep[max(0, b[1] - 18):b[3] + 18, max(0, b[0] - 18):b[2] + 18] = True
            items.append((g["name"], m & keep, {"kind": kinds[g["name"]]}))
        for bi, b in enumerate(bars):
            items.append((f"bar{bi + 1}", b, {"kind": "bar"}))
    for o in objects:
        items.append((o["name"], cut_object(im, o["box"]), {"kind": "object", "motion": o.get("motion", "float"), "character": bool(o.get("character", False)),
                                                           "label": o.get("label", "")}))

    letters_cover = np.zeros((H, W), bool)
    objects_cover = np.zeros((H, W), bool)
    sprites = []
    for name, m, extra in items:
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
        sprites.append(dict({"name": name, "x": int(x0), "y": int(y0), "w": int(x1 - x0), "h": int(y1 - y0), "cx": float(xs.mean()), "cy": float(ys.mean())}, **extra))
        if extra["kind"] == "object":
            objects_cover |= m8.astype(bool)
        else:
            letters_cover |= m8.astype(bool)

    plate = im.copy()
    if letters_cover.any():
        # grain level of the wall, measured on wall pixels outside the sign
        hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
        wall = (hsv[..., 1] < 25) & (hsv[..., 2] > 135) & (hsv[..., 2] < 185) & ~cv2.dilate(letters_cover.astype(np.uint8), np.ones((25, 25), np.uint8)).astype(bool)
        wall[:roi[1], :] = False
        wall[roi[3]:, :] = False
        resid = im.astype(np.float32) - cv2.GaussianBlur(im, (0, 0), 3).astype(np.float32)
        rough = float(resid[wall].std()) if wall.sum() > 1000 else 2.0
        print("wall grain:", round(rough, 2))
        made = make_plate_surface(im, letters_cover, rough)
        plate = made[0] if made else make_plate(im, letters_cover, rough)[0]
    if objects_cover.any():
        plate = fill_generic(plate, objects_cover)
    cv2.imwrite(os.path.join(out, "plate.png"), plate)
    plan = {k: spec[k] for k in ("camera", "overlays", "effect") if k in spec}
    json.dump({"width": W, "height": H, "sprites": sprites, "plan": plan}, open(os.path.join(out, "sprites.json"), "w"), indent=1)

    dbg = im.copy()
    for sp in sprites:
        cv2.rectangle(dbg, (sp["x"], sp["y"]), (sp["x"] + sp["w"], sp["y"] + sp["h"]), (0, 0, 255), 2)
        cv2.putText(dbg, sp.get("label") or sp["name"], (sp["x"], sp["y"] - 4), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 0, 255), 2)
    cv2.imwrite(os.path.join(out, "debug.png"), dbg[roi[1]:roi[3], roi[0]:roi[2]])
    print("sprites:", len(sprites))


if __name__ == "__main__":
    main()
