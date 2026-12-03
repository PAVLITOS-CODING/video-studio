"""Cuts a logo picture into its separate pieces (letters, emblem, bars) as transparent PNGs.

Used by the `logos3d` scene: every piece becomes a flat 3D object that flies in from the horizon and lands
exactly where it sits in the picture. Nothing is invented; the pieces are the real pixels of the logo.

  python logo_pieces.py <logo image> <out dir> [--max-pieces 36] [--whole]

Writes <out dir>/p01.png ... and <out dir>/pieces.json:
  {"width": W, "height": H, "pieces": [{"file": "p01.png", "x": .., "y": .., "w": .., "h": ..}, ...]}
x, y, w, h are the pixel box of each piece inside the (possibly rescaled) logo of size W x H.

How the background is removed, best first:
  1. the picture already has transparency (PNG)            -> used as it is
  2. a plain colour background (most logos, white or black) -> colour key with clean soft edges
  3. anything else (a photo of a sign)                      -> the free local ISNet cut-out model (vision_models.py)
"""
import argparse
import json
import os
import sys

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import vision_models  # noqa: E402  (optional; there is a fallback for every use)

MAX_SIDE = 1600  # the logo is shown at most this large on screen, a bigger picture is wasted memory
MIN_SIDE = 700  # smaller logos are enlarged first so they stay sharp in 3D


def load(path):
    im = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if im is None:
        raise SystemExit(f"Cannot read the picture {path}")
    if im.ndim == 2:
        im = cv2.cvtColor(im, cv2.COLOR_GRAY2BGR)
    if im.shape[2] == 4:
        bgr, a = im[:, :, :3], im[:, :, 3].astype(np.float32) / 255.0
    else:
        bgr, a = im, None
    return bgr, a


def resize_to_range(bgr, a):
    h, w = bgr.shape[:2]
    m = max(h, w)
    if m < MIN_SIDE:
        up = None
        try:
            up = vision_models.upscale4x(bgr)  # free local Real-ESRGAN, CPU
        except Exception as e:  # noqa: BLE001
            print(f"upscale skipped ({e})")
        if up is None:
            up = cv2.resize(bgr, (w * 3, h * 3), interpolation=cv2.INTER_CUBIC)
        a = None if a is None else cv2.resize(a, (up.shape[1], up.shape[0]), interpolation=cv2.INTER_CUBIC).clip(0, 1)
        bgr = up
        h, w = bgr.shape[:2]
        m = max(h, w)
    if m > MAX_SIDE:
        k = MAX_SIDE / m
        size = (max(1, round(w * k)), max(1, round(h * k)))
        bgr = cv2.resize(bgr, size, interpolation=cv2.INTER_AREA)
        a = None if a is None else cv2.resize(a, size, interpolation=cv2.INTER_AREA)
    return bgr, a


def border_pixels(bgr):
    h, w = bgr.shape[:2]
    t = max(2, min(h, w) // 60)
    return np.concatenate([bgr[:t].reshape(-1, 3), bgr[-t:].reshape(-1, 3), bgr[:, :t].reshape(-1, 3), bgr[:, -t:].reshape(-1, 3)]).astype(np.float32)


def colour_key(bgr, bg):
    """Soft alpha = how far each pixel is from the background colour, and the colour with the background removed."""
    f = bgr.astype(np.float32)
    d = np.linalg.norm(f - bg[None, None, :], axis=2)
    a = ((d - 14.0) / (70.0 - 14.0)).clip(0, 1)
    a = a * a * (3 - 2 * a)  # smoothstep
    safe = np.maximum(a, 0.04)[:, :, None]
    clean = ((f - (1 - a)[:, :, None] * bg[None, None, :]) / safe).clip(0, 255)
    return clean.astype(np.uint8), a


def make_alpha(bgr, a):
    """Returns (bgr, alpha float 0-1, plain background colour as [b, g, r] or None)."""
    if a is not None and float(a.min()) < 0.98:
        print("background: the picture's own transparency")
        return bgr, a, None
    border = border_pixels(bgr)
    bg = np.median(border, axis=0)
    spread = float(np.percentile(np.linalg.norm(border - bg[None, :], axis=1), 95))
    if spread < 16.0:
        print(f"background: plain colour {bg.astype(int).tolist()}")
        clean, al = colour_key(bgr, bg)
        return clean, al, bg.tolist()
    al = vision_models.cutout_alpha(bgr)
    if al is not None:
        print("background: removed with the ISNet model")
        return bgr, al, None
    print("background: not removable here, the whole picture is one piece")
    return bgr, np.ones(bgr.shape[:2], np.float32), None


def box_gap(a, b):
    """Distance between two boxes (x0, y0, x1, y1); 0 when they touch or overlap."""
    dx = max(0, max(a[0], b[0]) - min(a[2], b[2]))
    dy = max(0, max(a[1], b[1]) - min(a[3], b[3]))
    return float(np.hypot(dx, dy))


def split_pieces(alpha, max_pieces, whole):
    """Label map (0 = nothing) of the pieces, small specks merged into their nearest neighbour."""
    h, w = alpha.shape
    solid = (alpha > 0.35).astype(np.uint8)
    if whole or solid.sum() == 0:
        return (alpha > 0.02).astype(np.int32)
    r = max(1, int(round(0.004 * max(h, w))))
    grow = cv2.dilate(solid, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1)))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(grow, connectivity=8)
    boxes = {i: (stats[i, 0], stats[i, 1], stats[i, 0] + stats[i, 2], stats[i, 1] + stats[i, 3]) for i in range(1, n)}
    area = {i: int(((labels == i) & (solid > 0)).sum()) for i in range(1, n)}
    total = max(1, sum(area.values()))
    parent = {i: i for i in boxes}

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    def group_stats():
        g = {}
        for i in boxes:
            k = find(i)
            b = boxes[i]
            if k not in g:
                g[k] = [b[0], b[1], b[2], b[3], area[i]]
            else:
                g[k] = [min(g[k][0], b[0]), min(g[k][1], b[1]), max(g[k][2], b[2]), max(g[k][3], b[3]), g[k][4] + area[i]]
        return g

    def merge_smallest(limit_area):
        g = group_stats()
        if len(g) < 2:
            return False
        k = min(g, key=lambda x: g[x][4])
        if limit_area is not None and g[k][4] > limit_area:
            return False
        others = [x for x in g if x != k]
        near = min(others, key=lambda x: box_gap(g[k][:4], g[x][:4]))
        parent[k] = near
        return True

    # specks (dots of an i, stray marks) belong to their nearest neighbour; then respect the piece limit
    while merge_smallest(0.004 * total):
        pass
    while len(group_stats()) > max_pieces:
        merge_smallest(None)
    out = np.zeros_like(labels, dtype=np.int32)
    ids = {k: j + 1 for j, k in enumerate(sorted(group_stats(), key=lambda k: group_stats()[k][0]))}  # left to right
    for i in boxes:
        out[(labels == i)] = ids[find(i)]
    out[alpha <= 0.02] = 0
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("image")
    ap.add_argument("out")
    ap.add_argument("--max-pieces", type=int, default=36)
    ap.add_argument("--whole", action="store_true", help="keep the logo as one piece")
    args = ap.parse_args()

    bgr, a = load(args.image)
    bgr, a = resize_to_range(bgr, a)
    bgr, alpha, plain_bg = make_alpha(bgr, a)
    h, w = alpha.shape
    # how bright the logo itself is (0 dark - 1 light): the 3D scene picks a backdrop that keeps it readable
    wsum = max(float(alpha.sum()), 1.0)
    lum = float((alpha * (0.114 * bgr[:, :, 0] + 0.587 * bgr[:, :, 1] + 0.299 * bgr[:, :, 2]) / 255.0).sum() / wsum)
    labels = split_pieces(alpha, args.max_pieces, args.whole)

    os.makedirs(args.out, exist_ok=True)
    for f in os.listdir(args.out):
        if f.startswith("p") and f.endswith(".png"):
            os.remove(os.path.join(args.out, f))
    pieces = []
    pad = 3
    for k in range(1, int(labels.max()) + 1):
        ys, xs = np.nonzero(labels == k)
        if len(xs) < 12:
            continue
        x0, x1 = max(0, xs.min() - pad), min(w, xs.max() + 1 + pad)
        y0, y1 = max(0, ys.min() - pad), min(h, ys.max() + 1 + pad)
        m = (labels[y0:y1, x0:x1] == k).astype(np.float32)
        # the soft edge may reach a little beyond the label, keep it
        al = alpha[y0:y1, x0:x1] * cv2.dilate(m, np.ones((2 * pad + 1, 2 * pad + 1), np.uint8))
        rgba = np.dstack([bgr[y0:y1, x0:x1], (al.clip(0, 1) * 255 + 0.5).astype(np.uint8)])
        name = f"p{len(pieces) + 1:02d}.png"
        cv2.imwrite(os.path.join(args.out, name), rgba)
        pieces.append({"file": name, "x": int(x0), "y": int(y0), "w": int(x1 - x0), "h": int(y1 - y0)})
    if not pieces:
        raise SystemExit("No logo found in the picture.")
    with open(os.path.join(args.out, "pieces.json"), "w", encoding="utf8") as f:
        json.dump({"width": int(w), "height": int(h), "lum": round(lum, 3), "bg": None if plain_bg is None else "#%02x%02x%02x" % (int(plain_bg[2]), int(plain_bg[1]), int(plain_bg[0])), "pieces": pieces}, f)
    print(f"{len(pieces)} pieces from a {w}x{h} logo")


if __name__ == "__main__":
    main()
