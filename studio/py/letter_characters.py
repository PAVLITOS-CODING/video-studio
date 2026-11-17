"""Cartoon character parts for a letter: eyes, mouth, arms with gloves, legs with shoes ("rubber hose" style).

Pure drawing code (OpenCV, supersampled for smooth edges). Nothing here is AI: limbs are curves driven by
simple sine-wave animation, so the result is repeatable and runs on any CPU.
"""
import math
import types

import cv2
import numpy as np

SS = 2  # supersampling factor
INK = (22, 22, 24)  # limb / outline colour (BGR)
GLOVE = (250, 250, 252)
SHOE = (30, 34, 48)
SHOE_HI = (210, 215, 235)


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def prepare(sp):
    """Find where eyes, shoulders and hips go on this letter (once per letter)."""
    a = sp.pm[..., 3]
    mask = (a > 0.5).astype(np.uint8)
    h, w = mask.shape
    # eyes: centred on the letter, a bit above the middle, same size on every letter (opaque, so they sit fine over any shape)
    ys_, xs_ = np.nonzero(mask[: int(h * 0.7)])
    ex = float(np.median(xs_)) if len(xs_) else w / 2
    sp.eye = (0.5 * ex + 0.5 * (w / 2), h * 0.38, h * 0.105)

    def edge_x(row, side):
        y0, y1 = max(0, int(row) - 4), min(h, int(row) + 5)
        cols = np.nonzero(mask[y0:y1].any(axis=0))[0]
        if len(cols) == 0:
            return 0.0 if side < 0 else float(w)
        return float(cols.min() if side < 0 else cols.max())

    sy_ = h * 0.55
    sp.shoulder = ((edge_x(sy_, -1) + 3, sy_), (edge_x(sy_, 1) - 3, sy_))

    def bottom_y(x):
        x0, x1 = max(0, int(x) - 6), min(w, int(x) + 7)
        rows = np.nonzero(mask[:, x0:x1].any(axis=1))[0]
        return float(rows.max()) if len(rows) else float(h)

    hips = []
    for fx in (0.32, 0.68):
        x = w * fx
        hips.append((x, bottom_y(x) - 4))
    sp.hip = tuple(hips)
    sp.arm_len = h * 0.46
    sp.leg_len = h * 0.30
    sp.limb_w = max(5.0, h * 0.058)
    sp.margin = (int(sp.arm_len + 26), int(h * 0.12 + 16), int(sp.arm_len + 26), int(sp.leg_len + h * 0.14 + 16))  # l, t, r, b


def _bez(p0, c, p1, n=18):
    ts = np.linspace(0, 1, n)[:, None]
    p0, c, p1 = (np.array(v, np.float32) for v in (p0, c, p1))
    return (1 - ts) ** 2 * p0 + 2 * ts * (1 - ts) * c + ts ** 2 * p1


def _pts(a):
    return (a * SS).astype(np.int32).reshape(-1, 1, 2)


def _tube(img, p0, c, p1, width, color=INK):
    cv2.polylines(img, [_pts(_bez(p0, c, p1))], False, color + (255,), int(max(1, width * SS)), cv2.LINE_AA)


def _circle(img, c, r, color, thick=-1):
    cv2.circle(img, (int(c[0] * SS), int(c[1] * SS)), int(max(1, r * SS)), color + (255,), thick if thick < 0 else int(thick * SS), cv2.LINE_AA)


def _ellipse(img, c, ax, angle, color, start=0, end=360, thick=-1):
    cv2.ellipse(img, (int(c[0] * SS), int(c[1] * SS)), (int(max(1, ax[0] * SS)), int(max(1, ax[1] * SS))), angle, start, end, color + (255,),
                thick if thick < 0 else int(thick * SS), cv2.LINE_AA)


def _glove(img, c, r):
    _circle(img, c, r + 2.2, INK)
    _circle(img, c, r, GLOVE)
    # little finger bumps
    for ang in (-50, 0, 50):
        d = (c[0] + math.cos(math.radians(ang - 90)) * r * 0.95, c[1] + math.sin(math.radians(ang - 90)) * r * 0.95)
        _circle(img, d, r * 0.34 + 1.6, INK)
        _circle(img, d, r * 0.34, GLOVE)
    _circle(img, c, r * 0.97, GLOVE)


def _shoe(img, c, size, facing):
    rx, ry = size * 0.95, size * 0.52
    _ellipse(img, (c[0] + facing * rx * 0.25, c[1]), (rx + 2, ry + 2), 0, INK)
    _ellipse(img, (c[0] + facing * rx * 0.25, c[1]), (rx, ry), 0, SHOE)
    _ellipse(img, (c[0] + facing * rx * 0.5, c[1] - ry * 0.25), (rx * 0.35, ry * 0.22), 0, SHOE_HI)


def state(t, order, phase, lift, hop_w, march_w, dance_w, wave_w, present):
    """Everything the drawing needs, from the timeline weights."""
    return dict(t=t, order=order, phase=phase, lift=lift, hop=hop_w, march=march_w, dance=dance_w, wave=wave_w, present=present)


def compose(sp, st):
    """Return a sprite-like object: the letter plus its character, in one RGBA image with a bigger canvas."""
    ml, mt, mr, mb = sp.margin
    W = sp.w + ml + mr
    Hh = sp.h + mt + mb
    pres = clamp(st["present"])
    t, ph = st["t"], st["phase"]

    back = np.zeros((Hh * SS, W * SS, 4), np.uint8)
    face = np.zeros((Hh * SS, W * SS, 4), np.uint8)

    if pres > 0.01:
        ease = 1 + 1.7 * (pres - 1) ** 3 + 0.7 * (pres - 1) ** 2  # gentle overshoot pop
        k = max(0.0, ease)
        lw = sp.limb_w
        R = sp.arm_len * k
        Ll = sp.leg_len * k
        glove_r = sp.limb_w * 1.55

        # --- arms (behind the letter)
        for side, (sx, sy) in zip((-1, 1), sp.shoulder):
            S = (ml + sx, mt + sy)
            sw = 0.0 + 0.0
            # rest: hang down and out
            hx, hy = side * 0.40 * R, 0.82 * R
            # hello / bye wave: the right arm up and waving
            if st["wave"] > 0.01 and side == 1:
                wx = side * (0.55 * R) + 0.22 * R * math.sin(t * 8.5 + ph)
                wy = -0.80 * R
                hx += (wx - hx) * st["wave"]
                hy += (wy - hy) * st["wave"]
            # march: arms swing opposite to each other
            if st["march"] > 0.01:
                sw = math.sin(t * 2 * math.pi * 1.0 + ph + (0 if side == 1 else math.pi))
                hx += st["march"] * side * 0.05 * R
                hy += st["march"] * (-0.30 * R * sw)
            # hop: both arms up in a V
            if st["hop"] > 0.01:
                up = 0.35 + 0.65 * clamp(st["lift"])
                hx += (side * 0.72 * R - hx) * st["hop"] * up
                hy += (-0.80 * R * up - hy * 0.0 - hy) * st["hop"] * up * 0.9
            # dance: alternate arm up / down
            if st["dance"] > 0.01:
                s2 = math.sin(t * 2 * math.pi * 0.8 + ph + (0 if side == 1 else math.pi))
                hx += st["dance"] * (side * 0.35 * R * (0.5 + 0.5 * s2) - 0.0)
                hy += st["dance"] * (-0.9 * R * (0.5 + 0.5 * s2))
            H = (S[0] + hx, S[1] + hy)
            mid = ((S[0] + H[0]) / 2, (S[1] + H[1]) / 2)
            bend = 0.28 * R * math.sin(t * 3.1 + ph * 1.3 + side)
            nx, ny = -(H[1] - S[1]), (H[0] - S[0])
            nl = max(1.0, math.hypot(nx, ny))
            C = (mid[0] + nx / nl * bend, mid[1] + ny / nl * bend)
            _tube(back, S, C, H, lw)
            _glove(back, H, glove_r * min(1.0, k))

        # --- legs (behind the letter)
        walk_phase = t * 2 * math.pi * 1.0 + ph
        for idx, (hx_, hy_) in enumerate(sp.hip):
            side = -1 if idx == 0 else 1
            Hp = (ml + hx_, mt + hy_)
            foot_dx = side * 0.14 * Ll
            foot_dy = 0.92 * Ll
            kick = 0.0
            if st["march"] > 0.01:
                s_ = math.sin(walk_phase + (0 if idx == 0 else math.pi))
                foot_dx += st["march"] * 0.30 * Ll * math.cos(walk_phase + (0 if idx == 0 else math.pi))
                foot_dy -= st["march"] * 0.45 * Ll * max(0.0, s_)
                kick = st["march"] * max(0.0, s_)
            if st["hop"] > 0.01:
                foot_dy -= st["hop"] * 0.55 * Ll * clamp(st["lift"])  # tuck legs while in the air
                foot_dx += st["hop"] * side * 0.10 * Ll * clamp(st["lift"])
            if st["dance"] > 0.01:
                s_ = math.sin(t * 2 * math.pi * 1.6 + ph + (0 if idx == 0 else math.pi))
                foot_dx += st["dance"] * 0.18 * Ll * s_
                foot_dy -= st["dance"] * 0.28 * Ll * max(0.0, s_)
            F = (Hp[0] + foot_dx, Hp[1] + foot_dy)
            C = (Hp[0] + (F[0] - Hp[0]) * 0.5 + side * 0.18 * Ll + 0.12 * Ll * kick, Hp[1] + (F[1] - Hp[1]) * 0.5)
            _tube(back, Hp, C, F, lw)
            _shoe(back, (F[0], F[1] + lw * 0.4), glove_r * 1.05 * min(1.0, k), 1)

        # --- face (in front of the letter)
        ex, ey, er = sp.eye
        ex += ml
        ey += mt
        er *= min(1.0, ease)
        gap = er * 1.15
        blink_t = (t + ph * 0.5) % 3.1
        blink = 1.0 - (math.sin(math.pi * blink_t / 0.16) if blink_t < 0.16 else 0.0) * 0.92
        happy = clamp(st["hop"] * clamp(st["lift"] + 0.3))
        look = (0.34 * math.cos(t * 0.9 + ph), 0.28 * math.sin(t * 0.7 + ph) - 0.30 * happy)
        for dx in (-gap, gap):
            c = (ex + dx, ey)
            _ellipse(face, c, (er + 2.2, er * blink + 2.2), 0, INK)
            _ellipse(face, c, (er, max(1.0, er * blink)), 0, (255, 255, 255))
            if blink > 0.35:
                pr = er * 0.50
                _circle(face, (c[0] + look[0] * er * 0.9, c[1] + look[1] * er * 0.9), pr, INK)
                _circle(face, (c[0] + look[0] * er * 0.9 - pr * 0.3, c[1] + look[1] * er * 0.9 - pr * 0.3), pr * 0.28, (255, 255, 255))
        # mouth under the eyes: smile, wide open when jumping
        my = ey + er * 1.9
        if happy > 0.2:
            _ellipse(face, (ex, my), (er * 0.95, er * (0.45 + 0.55 * happy)), 0, INK, 0, 180)
            _ellipse(face, (ex, my + er * 0.18), (er * 0.55, er * 0.28 * happy), 0, (70, 70, 220), 0, 180)
        else:
            _ellipse(face, (ex, my - er * 0.2), (er * 0.95, er * 0.55), 0, INK, 20, 160, thick=max(2.0, lw * 0.5))

    def down(img):
        return cv2.resize(img, (W, Hh), interpolation=cv2.INTER_AREA).astype(np.float32) / 255.0

    b = down(back)
    f = down(face)
    # premultiplied composite: back, then the letter, then the face
    canvas = np.zeros((Hh, W, 4), np.float32)
    canvas[..., :3] = b[..., :3] * 255.0
    canvas[..., 3] = b[..., 3]
    spm = sp.pm
    y0, x0 = mt, ml
    reg = canvas[y0:y0 + sp.h, x0:x0 + sp.w]
    reg[...] = spm + reg * (1 - spm[..., 3:4])
    fa = f[..., 3:4]
    canvas[...] = f * np.array([255, 255, 255, 1], np.float32) + canvas * (1 - fa)

    out = types.SimpleNamespace()
    out.name = sp.name
    out.pm = canvas
    out.x, out.y = sp.x - ml, sp.y - mt
    out.w, out.h = W, Hh
    out.px = sp.px
    out.py = sp.y + sp.h + sp.leg_len * 0.9 * clamp(st["present"])  # grounded on the feet
    return out
