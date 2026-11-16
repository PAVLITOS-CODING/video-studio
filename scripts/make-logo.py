"""Rebuild a crisp high-resolution AdsInTxt logo from the only source the site provides (201x50 px).
Method: split the logo into its three flat colour layers (black silhouette, white letters, orange dot),
upscale each layer's soft mask with Lanczos, trace its contours at 16x, smooth every contour along its
length (removes the source's pixel noise but keeps the letterforms), rasterise the smooth shapes with
even-odd fill, composite the layers and downsample to the final size (anti-aliased).
python scripts/make-logo.py <src.png> <out.png> [final_width]
"""
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, gaussian_filter1d
from skimage.draw import polygon
from skimage.measure import find_contours

src, out = sys.argv[1], sys.argv[2]
FINAL_W = int(sys.argv[3]) if len(sys.argv) > 3 else 2400
K = 16
SMOOTH = {"sil": 36, "white": 10, "orange": 22}  # contour smoothing sigma (points ~ px at 16x)
BLUR = {"sil": 1.2, "white": 0.55, "orange": 0.7}  # source-space blur (px) before upscaling

im = Image.open(src).convert("RGBA")
a = np.asarray(im).astype(np.float32) / 255.0
rgb, alpha = a[..., :3], a[..., 3]
lum = rgb @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
orange = np.clip(rgb[..., 0] - rgb[..., 2], 0, 1)  # ~1 on the orange dot, ~0 on black/white
# white strokes: luminance, with the orange dot's luminance removed; 0.5 = true black/white boundary
white = np.clip(lum - 0.55 * orange, 0, 1)
masks = {"sil": alpha, "white": alpha * white, "orange": alpha * orange}
thr = {"sil": 0.5, "white": 0.5, "orange": 0.5}

H, W = im.height * K, im.width * K


def smooth_shape(name):
    # smooth the soft mask in source space first (iso-contours of a smooth field have no pixel staircase)
    m = gaussian_filter(masks[name], BLUR[name])
    big = Image.fromarray(m, mode="F").resize((W, H), Image.BICUBIC)
    big = gaussian_filter(np.asarray(big), K * 0.25)
    big = np.pad(big, 2)  # so contours close at the border
    canvas = np.zeros((H, W), dtype=bool)
    for c in find_contours(big, thr[name]):
        if len(c) < 24:
            continue
        c = c - 2
        closed = np.allclose(c[0], c[-1])
        if closed:
            c = c[:-1]
        c = gaussian_filter1d(c, SMOOTH[name], axis=0, mode="wrap" if closed else "nearest")
        rr, cc = polygon(c[:, 0], c[:, 1], shape=(H, W))
        canvas[rr, cc] ^= True  # even-odd: holes toggle off
    return canvas.astype(np.float32)


S = smooth_shape("sil")
Wm = smooth_shape("white") * S
O = smooth_shape("orange") * S

final_h = round(FINAL_W * H / W)


def down(m):
    return np.asarray(Image.fromarray(m, mode="F").resize((FINAL_W, final_h), Image.LANCZOS)).clip(0, 1)


s, w, o = down(S), down(Wm), down(O)
col = np.zeros((final_h, FINAL_W, 3), dtype=np.float32)
col = col * (1 - w[..., None]) + np.array([1.0, 1.0, 1.0], dtype=np.float32) * w[..., None]
orange_rgb = np.array([255, 122, 0], dtype=np.float32) / 255.0
col = col * (1 - o[..., None]) + orange_rgb * o[..., None]
rgba = np.dstack([col, s])
Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), "RGBA").save(out)
print("wrote", out, FINAL_W, "x", final_h)
