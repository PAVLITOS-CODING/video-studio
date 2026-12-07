"""Turns one product photo into the layers the `product` scene needs to show it in 3D.

  python product_cut.py <photo> <out dir>

Writes into <out dir>:
  product.png  the product cut out (transparent background), the real pixels of the photo
  depth.png    how far each point of the product stands out (white = nearest), 0 at the outline
  normal.png   which way each point faces (for the moving studio lights), RGB = xyz * 0.5 + 0.5, y up
  meta.json    {"width", "height", "depthModel", "relief", "color", "lum"}

Everything runs on the CPU with free local models (vision_models.py), each with a fallback:
  cut-out  the photo's own transparency (PNG) > ISNet > plain-background colour key
  depth    Depth Anything V2 Small (Apache-2.0) shaped by the outline > the outline alone (a soft rounded bulge)
Nothing is invented: the colours are the photo's, only the depth is estimated.
"""
import json
import os
import sys

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import vision_models  # noqa: E402  (optional; there is a fallback for every use)

MAX_SIDE = 1600  # the product is never shown larger than this on screen
MIN_SIDE = 900  # smaller photos are enlarged first (Real-ESRGAN) so the product stays sharp
RELIEF = 0.11  # how far the nearest point stands out, as a fraction of the product's longer side


def load(path):
    im = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if im is None:
        raise SystemExit(f"Cannot read the picture {path}")
    if im.ndim == 2:
        im = cv2.cvtColor(im, cv2.COLOR_GRAY2BGR)
    if im.shape[2] == 4:
        a = im[:, :, 3].astype(np.float32) / 255.0
        return im[:, :, :3].copy(), (a if a.min() < 0.5 else None)  # an opaque PNG has no usable cut-out
    return im, None


def fit_size(bgr, a):
    h, w = bgr.shape[:2]
    if max(h, w) < MIN_SIDE:
        up = None
        try:
            up = vision_models.upscale4x(bgr)
        except Exception as e:  # noqa: BLE001
            print(f"upscale skipped ({e})")
        if up is None:
            f = MIN_SIDE / max(h, w)
            up = cv2.resize(bgr, (round(w * f), round(h * f)), interpolation=cv2.INTER_CUBIC)
        if a is not None:
            a = cv2.resize(a, (up.shape[1], up.shape[0]), interpolation=cv2.INTER_CUBIC).clip(0, 1)
        bgr = up
        h, w = bgr.shape[:2]
    if max(h, w) > MAX_SIDE:
        f = MAX_SIDE / max(h, w)
        size = (round(w * f), round(h * f))
        bgr = cv2.resize(bgr, size, interpolation=cv2.INTER_AREA)
        if a is not None:
            a = cv2.resize(a, size, interpolation=cv2.INTER_AREA)
    return bgr, a


def colour_key(bgr):
    """Fallback cut-out for a product on a plain background: everything that differs from the border colour."""
    border = np.concatenate([bgr[0], bgr[-1], bgr[:, 0], bgr[:, -1]]).astype(np.float32)
    bg = np.median(border, axis=0)
    diff = np.linalg.norm(bgr.astype(np.float32) - bg, axis=2)
    return np.clip((diff - 18.0) / 30.0, 0, 1)


def clean_alpha(a):
    """Keeps the product (the big connected parts), drops specks, fills small holes."""
    hard = (a > 0.5).astype(np.uint8)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(hard, 8)
    if n <= 1:
        raise SystemExit("No product was found in the photo (the cut-out is empty).")
    areas = stats[1:, cv2.CC_STAT_AREA]
    keep = np.zeros(n, bool)
    keep[1:] = areas >= max(areas.max() * 0.04, 60)
    mask = keep[lab]
    # holes smaller than 0.2% of the product are dirt, not handles or gaps
    inv = (~mask).astype(np.uint8)
    n2, lab2, st2, _ = cv2.connectedComponentsWithStats(inv, 4)
    small = np.zeros(n2, bool)
    for i in range(1, n2):
        x, y, w, h, area = st2[i]
        touches = x == 0 or y == 0 or x + w >= a.shape[1] or y + h >= a.shape[0]
        small[i] = not touches and area < mask.sum() * 0.002
    mask |= small[lab2]
    soft = np.where(mask, np.maximum(a, 0.0), 0.0)
    soft[small[lab2]] = 1.0
    return cv2.GaussianBlur(soft.astype(np.float32), (3, 3), 0).clip(0, 1)


def crop(bgr, a, pad=0.04):
    ys, xs = np.where(a > 0.05)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    p = round(max(y1 - y0, x1 - x0) * pad)
    y0, x0 = max(0, y0 - p), max(0, x0 - p)
    y1, x1 = min(a.shape[0], y1 + p), min(a.shape[1], x1 + p)
    return bgr[y0:y1, x0:x1].copy(), a[y0:y1, x0:x1].copy()


def bleed(bgr, a):
    """Fills the transparent area with the colours of the nearest edge, so scaled or filtered edges never get dark fringes."""
    out = bgr.astype(np.float32)
    w = (a > 0.5).astype(np.float32)
    acc = out * w[..., None]
    for k in (5, 11, 25, 61, 151):
        num = cv2.blur(acc, (k, k))
        den = cv2.blur(w, (k, k))
        fill = (w < 0.5) & (den > 1e-3)
        out[fill] = num[fill] / den[fill][:, None]
        w = np.maximum(w, (den > 1e-3).astype(np.float32))
        acc = out * w[..., None]
    return out.clip(0, 255).astype(np.uint8)


def height_map(bgr, a):
    """0 at the outline, 1 at the nearest point. The outline gives the overall rounded shape; Depth Anything adds the detail."""
    h, w = a.shape
    mask = (a > 0.5).astype(np.uint8)
    L = float(max(h, w))
    dt = cv2.distanceTransform(mask, cv2.DIST_L2, 5)
    # rounded like a bottle or a pillow, not a pyramid: the raw distance has sharp ridges along the middle, so it is
    # softened, then brought smoothly back to 0 at the outline
    dome = np.sqrt((dt / max(float(dt.max()), 1e-6)).clip(0, 1))
    dome = cv2.GaussianBlur(dome.astype(np.float32), (0, 0), L / 40.0)
    edge = (dt / max(L / 28.0, 1.0)).clip(0, 1)
    dome = dome * edge * edge * (3 - 2 * edge)
    dome /= max(float(dome.max()), 1e-6)
    model = "outline"
    d = None
    try:
        d = vision_models.depth_map(bgr)
    except Exception as e:  # noqa: BLE001
        print(f"depth model skipped ({e})")
    if d is not None:
        inside = d[mask > 0]
        lo, hi = np.percentile(inside, 2), np.percentile(inside, 98)
        d = ((d - lo) / max(hi - lo, 1e-6)).clip(0, 1)
        H = dome * (0.5 + 0.5 * d)
        model = "depth-anything-v2-small"
    else:
        H = dome
    s = max(1.0, max(h, w) / 220.0)
    H = cv2.GaussianBlur(H.astype(np.float32), (0, 0), s) * mask
    H = cv2.GaussianBlur(H, (0, 0), 1.0)
    return (H / max(float(H.max()), 1e-6)).clip(0, 1), model


def normal_map(H, relief_px):
    """Surface normal from the height map, in the picture's frame with y up (what the renderer's lights expect)."""
    z = H * relief_px
    gx = cv2.Sobel(z, cv2.CV_32F, 1, 0, ksize=3) / 8.0
    gy = cv2.Sobel(z, cv2.CV_32F, 0, 1, ksize=3) / 8.0
    n = np.dstack([-gx, gy, np.ones_like(z)])  # image y points down, so up-facing slopes have +gy
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    rgb = ((n * 0.5 + 0.5) * 255.0 + 0.5).clip(0, 255).astype(np.uint8)
    return cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)


def main():
    if len(sys.argv) < 3:
        raise SystemExit(__doc__)
    src, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    bgr, a = load(src)
    bgr, a = fit_size(bgr, a)
    if a is None:
        try:
            a = vision_models.cutout_alpha(bgr)
        except Exception as e:  # noqa: BLE001
            print(f"cut-out model skipped ({e})")
    if a is None:
        a = colour_key(bgr)
    a = clean_alpha(a)
    bgr, a = crop(bgr, a)
    H, model = height_map(bgr, a)
    h, w = a.shape
    relief_px = RELIEF * max(h, w)

    rgba = np.dstack([bleed(bgr, a), (a * 255.0 + 0.5).astype(np.uint8)])
    cv2.imwrite(os.path.join(out, "product.png"), rgba)
    cv2.imwrite(os.path.join(out, "depth.png"), (H * 255.0 + 0.5).astype(np.uint8))
    cv2.imwrite(os.path.join(out, "normal.png"), normal_map(H, relief_px))

    m = a > 0.5
    mean = bgr[m].reshape(-1, 3).mean(axis=0)[::-1]  # RGB
    lum = float((0.299 * mean[0] + 0.587 * mean[1] + 0.114 * mean[2]) / 255.0)
    meta = {
        "width": int(w),
        "height": int(h),
        "depthModel": model,
        "relief": RELIEF,
        "color": "#" + "".join(f"{int(c):02x}" for c in mean),
        "lum": round(lum, 3),
    }
    with open(os.path.join(out, "meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f)
    print(f"product {w}x{h}, depth: {model}")


if __name__ == "__main__":
    main()
