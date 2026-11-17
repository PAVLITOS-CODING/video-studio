"""Animate the cut-out letters of a sign ("they come alive") on top of the clean wall plate.

Needs the output of sign_cut.py (<dir>/cut/plate.png, sprites/, sprites.json, photo.png).
Usage: letters_alive.py <dir> [--seconds 10] [--fps 30] [--blur 2] [--effect characters|bounce]
                        [--out clip.mp4] [--poster-at 6.0 --poster-out frame.png] [--stills]
Everything is plain numpy/OpenCV on the CPU; frames are piped to ffmpeg.
"""
import argparse
import json
import math
import os
import shutil
import subprocess
import sys

import cv2
import numpy as np


sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import letter_characters as lc  # noqa: E402


def clamp(x, a=0.0, b=1.0):
    return max(a, min(b, x))


def smoothstep(u):
    u = clamp(u)
    return u * u * (3 - 2 * u)


def win(t, a, b, ramp=0.9):
    """1 between a and b seconds, easing in and out."""
    return clamp(smoothstep((t - a) / ramp) - smoothstep((t - b) / ramp))


def ease_out_back(u, c1=0.9):
    """Glides in and overshoots just a little (c1 = how much), then settles."""
    c3 = c1 + 1
    return 1 + c3 * (u - 1) ** 3 + c1 * (u - 1) ** 2


def ease_in_out(u):
    return u * u * (3 - 2 * u)


class Sprite:
    def __init__(self, meta, folder, rng):
        self.name = meta["name"]
        self.x, self.y, self.w, self.h = meta["x"], meta["y"], meta["w"], meta["h"]
        rgba = cv2.imread(os.path.join(folder, self.name + ".png"), cv2.IMREAD_UNCHANGED)
        a = rgba[..., 3:4].astype(np.float32) / 255.0
        self.pm = np.dstack([rgba[..., :3].astype(np.float32) * a, a])  # premultiplied BGR + alpha
        self.kind = meta.get("kind", "letter")
        self.is_bar = self.kind == "bar"
        self.is_word = self.kind == "word"
        self.px, self.py = self.x + self.w / 2, self.y + self.h * 0.96  # pivot: bottom centre (letters stay grounded)
        self.rng = rng
        self.phase = rng.uniform(0, 6.28)
        # entrance randomness is chosen ONCE per sprite (drawing new random numbers every frame makes it jitter)
        self.ent = dict(ang=rng.uniform(0, 6.28), dist=rng.uniform(0.9, 1.3), rz=rng.uniform(-220, 220), ry=rng.uniform(-120, 120),
                        side=rng.choice([-1, 1]))


def pose_for(sp, t, order, count, cfg):
    """Return dict(dx, dy, sx, sy, rz, ry, rx, z, opacity, shadow) for sprite `sp` at time t."""
    T = cfg["seconds"]
    out = dict(dx=0.0, dy=0.0, sx=1.0, sy=1.0, rz=0.0, ry=0.0, rx=0.0, z=0.0, opacity=1.0,
               wave=0.0, march=0.0, dance=0.0, hop=0.0, lift=0.0, present=0.0)
    rng = sp.rng

    # ---- entrance
    en = sp.ent
    if sp.is_bar:
        delay = 1.6 + 0.3 * order
        dur = 1.1
        u = clamp((t - delay) / dur)
        e = ease_out_back(u, 0.5) if u < 1 else 1.0
        side = -1 if sp.x < cfg["W"] / 2 else 1
        out["dx"] = (1 - e) * side * (cfg["W"] * 0.9)
        out["opacity"] = smoothstep(u * 3)
    elif sp.is_word:
        delay = 2.6 + 0.28 * order
        dur = 1.0
        u = clamp((t - delay) / dur)
        e = ease_out_back(u, 0.9) if u < 1 else 1.0
        out["sx"] = out["sy"] = max(0.001, 0.2 + 0.8 * e)
        out["dy"] = (1 - e) * 60
        out["rz"] = (1 - e) * en["side"] * 25
        out["opacity"] = smoothstep(u * 3)
    else:
        delay = 0.35 + 0.16 * order
        dur = 1.5
        u = clamp((t - delay) / dur)
        e = ease_out_back(u, 0.9) if u < 1 else 1.0
        slow = 1 - (1 - u) ** 3 if u < 1 else 1.0  # smooth glide for the travel, the overshoot only decorates the end
        trav = 0.5 * (1 - slow) + 0.5 * (1 - e)
        dist = en["dist"] * cfg["W"]
        out["dx"] = trav * math.cos(en["ang"]) * dist
        out["dy"] = trav * (math.sin(en["ang"]) * dist * 0.8 - cfg["H"] * 0.25)
        out["rz"] = trav * en["rz"]
        out["ry"] = trav * en["ry"]
        out["sx"] = out["sy"] = max(0.001, 0.3 + 0.7 * e)
        out["z"] = trav * -500.0
        out["opacity"] = smoothstep(u * 4)
    out["entered"] = u >= 1.0
    out["flying"] = 1.0 - (ease_out_back(u) if u < 1 else 1.0)

    # ---- "alive" idle motion (fades in after landing, fades out before the end)
    idle_w = smoothstep((t - (delay + dur)) / 0.8) * (1 - ease_in_out(clamp((t - (T - 1.6)) / 1.0)))
    if idle_w > 0:
        if sp.is_word:
            out["dy"] += idle_w * 5 * math.sin(t * 2.2 + sp.phase)
            out["rz"] += idle_w * 1.4 * math.sin(t * 1.7 + sp.phase)
        elif sp.is_bar:
            out["sy"] *= 1 + idle_w * 0.04 * math.sin(t * 2.4 + sp.phase)
        else:
            # breathing + wobble
            br = 1 + idle_w * 0.018 * math.sin(t * 2.6 + sp.phase)
            out["sx"] *= br
            out["sy"] *= br
            out["rz"] += idle_w * 2.5 * math.sin(t * 1.9 + sp.phase)
            # what the letters do, and when (seconds): hello -> march -> hop wave -> dance -> bye
            tl = cfg["timeline"]
            hop_w = win(t, *tl["hop"])
            march_w = win(t, *tl["march"])
            dance_w = win(t, *tl["dance"])
            wave_w = max(win(t, *tl["hello"]), win(t, *tl["bye"]))
            out["wave"], out["march"], out["dance"], out["hop"] = wave_w, march_w, dance_w, hop_w
            # hop wave left -> right. Every phase of a hop is one smooth curve: crouch -> jump -> land -> settle.
            period = 2.6
            tt = (t - 0.22 * order) % period
            crouch, air, settle = 0.35, 0.8, 0.7
            lift = 0.0
            if tt < crouch:  # anticipation: sink a little
                k = smoothstep(tt / crouch)
                out["sy"] *= 1 - hop_w * 0.07 * math.sin(math.pi * k * 0.5)
                out["sx"] *= 1 + hop_w * 0.04 * math.sin(math.pi * k * 0.5)
            elif tt < crouch + air:  # in the air
                k = (tt - crouch) / air
                lift = math.sin(math.pi * k) ** 1.15
                out["sy"] *= 1 + hop_w * (0.06 * lift - 0.07 * (1 - k) ** 2)
                out["sx"] *= 1 - hop_w * (0.035 * lift - 0.04 * (1 - k) ** 2)
            elif tt < crouch + air + settle:  # landing squash, eased back to normal
                g = (tt - crouch - air) / settle
                squash = (1 - g) ** 2 * math.sin(math.pi * min(1.0, g * 1.5))
                out["sy"] *= 1 - hop_w * 0.10 * squash
                out["sx"] *= 1 + hop_w * 0.07 * squash
            out["dy"] -= hop_w * sp.h * 0.50 * lift
            tilt = math.sin(math.pi * clamp((tt - crouch) / air)) if crouch <= tt < crouch + air else 0.0
            out["rz"] += hop_w * 5 * tilt * (1 if order % 2 else -1)
            out["lift"] = lift
            # march in place: gentle bounce on every step + sway
            out["dy"] -= march_w * sp.h * 0.025 * (0.5 - 0.5 * math.cos(2 * math.pi * 1.0 * 2 * t + sp.phase))
            out["rz"] += march_w * 2.5 * math.sin(2 * math.pi * 0.7 * t + sp.phase)
            # dance: side to side + sway
            out["dx"] += dance_w * 12 * math.sin(2 * math.pi * 0.8 * t + order * 0.5)
            out["rz"] += dance_w * 6 * math.sin(2 * math.pi * 0.8 * t + order * 0.5 + 1.2)
            out["sy"] *= 1 + dance_w * 0.03 * math.sin(2 * math.pi * 1.6 * t + order)
    # characters (eyes, arms, legs) appear a moment after the letter lands and leave before the end
    out["present"] = smoothstep((t - (delay + dur + 0.1)) / 0.9) * (1 - smoothstep((t - (T - 2.0)) / 0.8))
    return out


def homography(sp, pz, f=2200.0):
    """Sprite pixel coords -> canvas coords for the pose (scale, 3D tilt, lift, shift around the pivot)."""
    corners = np.array([[0, 0], [sp.w, 0], [sp.w, sp.h], [0, sp.h]], np.float32)
    rel = corners + np.array([sp.x - sp.px, sp.y - sp.py], np.float32)  # relative to pivot
    # the sprite's own centre line is above the pivot, so rotate about the pivot
    X = rel[:, 0] * pz["sx"]
    Y = rel[:, 1] * pz["sy"]
    Z = np.zeros_like(X)
    rz, ry, rx = (math.radians(pz[k]) for k in ("rz", "ry", "rx"))
    # rotate about Y (flip), then X, then Z
    X, Z = X * math.cos(ry) + Z * math.sin(ry), -X * math.sin(ry) + Z * math.cos(ry)
    Y, Z = Y * math.cos(rx) - Z * math.sin(rx), Y * math.sin(rx) + Z * math.cos(rx)
    X, Y = X * math.cos(rz) - Y * math.sin(rz), X * math.sin(rz) + Y * math.cos(rz)
    Z = Z + pz["z"]
    s = f / np.maximum(f + Z, 50.0)
    dst = np.stack([X * s + sp.px + pz["dx"], Y * s + sp.py + pz["dy"]], 1).astype(np.float32)
    return cv2.getPerspectiveTransform(corners, dst), dst


def draw(canvas, sp, pz, glint):
    if pz["opacity"] <= 0.001:
        return
    Hm, dst = homography(sp, pz)
    Hc, Wc = canvas.shape[:2]
    pad = 40
    x0 = int(max(0, math.floor(dst[:, 0].min()) - pad))
    y0 = int(max(0, math.floor(dst[:, 1].min()) - pad))
    x1 = int(min(Wc, math.ceil(dst[:, 0].max()) + pad))
    y1 = int(min(Hc, math.ceil(dst[:, 1].max()) + pad))
    if x1 - x0 < 2 or y1 - y0 < 2:
        return
    M = np.array([[1, 0, -x0], [0, 1, -y0], [0, 0, 1]], np.float64) @ Hm
    patch = cv2.warpPerspective(sp.pm, M, (x1 - x0, y1 - y0), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
    a = patch[..., 3:4] * pz["opacity"]
    rgb = patch[..., :3] * pz["opacity"]

    # soft shadow on the wall while the letter is away from its place
    lift = clamp(pz["flying"] * 3) if pz["flying"] > 0.02 else 0.0
    off = int(abs(pz["dy"]) * 0.0)
    if lift > 0.05 or abs(pz["dy"]) > 8:
        amt = clamp(max(lift, abs(pz["dy"]) / 90.0)) * 0.30
        sh = cv2.GaussianBlur(a[..., 0], (0, 0), 7)
        sh = np.roll(np.roll(sh, 14, axis=0), 10, axis=1)[..., None] * amt
        roi = canvas[y0:y1, x0:x1]
        canvas[y0:y1, x0:x1] = roi * (1 - sh)

    if glint is not None:
        # glint: diagonal band of light sliding across (only on the letter itself)
        gx, gy = np.meshgrid(np.arange(x0, x1, dtype=np.float32), np.arange(y0, y1, dtype=np.float32))
        d = (gx * 0.866 + gy * -0.5) - glint["pos"]
        band = np.exp(-(d / glint["width"]) ** 2)[..., None]
        rgb = rgb + band * a * 170.0 * glint["power"]

    roi = canvas[y0:y1, x0:x1]
    canvas[y0:y1, x0:x1] = rgb + roi * (1 - a)


def camera_matrix(t, T, cfg):
    W, H = cfg["W"], cfg["H"]
    ow, oh = cfg["out_w"], cfg["out_h"]
    z = 1 + cfg["zoom"] * ease_in_out(clamp(t / T))
    fx, fy = cfg["focus"]
    k = 1 - 1 / z
    cx = W / 2 + (fx - W / 2) * k
    cy = H / 2 + (fy - H / 2) * k
    s = (ow / W) * z
    return np.array([[s, 0, ow / 2 - cx * s], [0, s, oh / 2 - cy * s]], np.float64)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("job")
    ap.add_argument("--seconds", type=float, default=10)
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--out", default=None)
    ap.add_argument("--blur", type=int, default=1, help="sub-frames per frame for motion blur (1 = off)")
    ap.add_argument("--effect", default="characters", choices=["characters", "bounce"], help="characters = eyes, arms and legs; bounce = the letters only")
    ap.add_argument("--poster-at", type=float, default=None, help="render only the frame at this second")
    ap.add_argument("--poster-out", default=None)
    ap.add_argument("--stills", action="store_true")
    a = ap.parse_args()

    cut = os.path.join(a.job, "cut")
    meta = json.load(open(os.path.join(cut, "sprites.json")))
    plate = cv2.imread(os.path.join(cut, "plate.png")).astype(np.float32)
    photo = cv2.imread(os.path.join(cut, "photo.png")).astype(np.float32)
    H, W = plate.shape[:2]
    out_w = 1080
    out_h = int(round(out_w * H / W / 2) * 2)
    k = a.seconds / 10.0  # the timeline below is written for 10 s
    timeline = dict(hello=(2.6 * k, 3.9 * k), march=(4.0 * k, 5.7 * k), hop=(5.4 * k, 7.2 * k), dance=(6.9 * k, 8.0 * k), bye=(7.7 * k, 8.5 * k))
    cfg = dict(seconds=a.seconds, W=W, H=H, out_w=out_w, out_h=out_h, zoom=0.07, focus=(W * 0.52, H * 0.40), timeline=timeline)

    rng = np.random.RandomState(7)
    sprites = [Sprite(m, os.path.join(cut, "sprites"), np.random.RandomState(rng.randint(1e6))) for m in meta["sprites"]]
    letters = sorted([s for s in sprites if not s.is_bar and not s.is_word], key=lambda s: s.x)
    words = sorted([s for s in sprites if s.is_word], key=lambda s: (s.y, s.x))
    bars = sorted([s for s in sprites if s.is_bar], key=lambda s: s.x)
    order = {}
    for i, s in enumerate(letters):
        order[s.name] = i
    for i, s in enumerate(words):
        order[s.name] = i
    for i, s in enumerate(bars):
        order[s.name] = i
    draw_order = bars + letters + words
    if a.effect == "characters":
        for s in letters:
            lc.prepare(s)  # where the eyes, shoulders and hips of this letter go

    n = int(round(a.seconds * a.fps))
    out_path = a.out or os.path.join(a.job, "clip.mp4")

    still_times = [2.0, 3.0, 4.2, 5.3, 5.7, 7.4, 8.4, 9.9, 9.99]
    stills = {}
    G0, G1 = 4.6 * k, 6.0 * k  # glint window (seconds)

    def render_canvas(t):
        canvas = plate.copy()
        glint = None
        if G0 <= t <= G1:
            u = (t - G0) / (G1 - G0)
            glint = dict(pos=(-200 + u * 1900) * 0.866 - 0.5 * 500, width=70.0, power=math.sin(math.pi * u))
        for sp in draw_order:
            pz = pose_for(sp, t, order[sp.name], 1, cfg)
            target = sp
            if hasattr(sp, "eye"):  # a letter: put its character (eyes, arms, legs) around it
                cs = lc.state(t, order[sp.name], sp.phase, pz["lift"], pz["hop"], pz["march"], pz["dance"], pz["wave"], pz["present"])
                target = lc.compose(sp, cs)
            draw(canvas, target, pz, glint)
        # crossfade to the untouched photo at the very end so the last frame is exactly the real sign
        fade = smoothstep((t - (a.seconds - 1.0)) / 0.6)
        if fade > 0:
            canvas = canvas * (1 - fade) + photo * fade
        return canvas

    if a.poster_at is not None:  # just one picture (used for the storyboard preview)
        t = min(a.poster_at, a.seconds - 0.01)
        frame = cv2.warpAffine(np.clip(render_canvas(t), 0, 255).astype(np.uint8), camera_matrix(t, a.seconds, cfg), (out_w, out_h), flags=cv2.INTER_LINEAR)
        cv2.imwrite(a.poster_out or os.path.join(a.job, "poster.png"), frame)
        print("wrote poster", a.poster_out)
        return

    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    ff = shutil.which("ffmpeg")
    if not ff:
        raise SystemExit("ffmpeg not found")
    proc = subprocess.Popen(
        [ff, "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{out_w}x{out_h}", "-r", str(a.fps), "-i", "-",
         "-an", "-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out_path],
        stdin=subprocess.PIPE)

    for fi in range(n):
        t = fi / a.fps
        if fi % 10 == 0:
            print(f"progress {fi / n:.3f}", flush=True)
        if a.blur > 1:  # motion blur: average a few moments inside a half-frame "shutter"
            canvas = sum(render_canvas(t + ((j + 0.5) / a.blur - 0.5) * 0.5 / a.fps) for j in range(a.blur)) / a.blur
        else:
            canvas = render_canvas(t)
        M = camera_matrix(t, a.seconds, cfg)
        frame = cv2.warpAffine(np.clip(canvas, 0, 255).astype(np.uint8), M, (out_w, out_h), flags=cv2.INTER_AREA if False else cv2.INTER_LINEAR)
        proc.stdin.write(frame.tobytes())
        if a.stills:
            for st in still_times:
                if abs(t - st) < 0.5 / a.fps:
                    stills[st] = frame.copy()
    proc.stdin.close()
    proc.wait()
    if a.stills and stills:
        tiles = []
        for st in sorted(stills):
            f = cv2.resize(stills[st], (out_w // 3, out_h // 3))
            cv2.putText(f, f"{st:.1f}s", (8, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 255), 2)
            tiles.append(f)
        while len(tiles) % 3:
            tiles.append(np.zeros_like(tiles[0]))
        sheet = np.vstack([np.hstack(tiles[i:i + 3]) for i in range(0, len(tiles), 3)])
        cv2.imwrite(os.path.join(a.job, "stills.png"), sheet)
    print("wrote", out_path, f"{out_w}x{out_h}", n, "frames")


if __name__ == "__main__":
    main()
