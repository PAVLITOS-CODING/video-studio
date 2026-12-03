"""Draws the xFlow mark (same as the logo in the web UI) and saves it as a Windows icon.
python scripts/make-icon.py studio/ui/public/xflow.ico
Needs Pillow (in tools/tts-venv)."""
import sys

from PIL import Image, ImageChops, ImageDraw

S = 1024  # drawn large, shrunk with anti-aliasing for each icon size


def bez(p0, p1, p2, p3, n=400):
    pts = []
    for i in range(n + 1):
        t = i / n
        u = 1 - t
        pts.append((u**3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t**3 * p3[0],
                    u**3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t**3 * p3[1]))
    return pts


def gradient(c0, c1, flip):
    g = Image.new("RGB", (S, S))
    px = g.load()
    for y in range(S):
        for x in range(S):
            t = ((x / S) + ((1 - y / S) if flip else (y / S))) / 2
            px[x, y] = tuple(round(c0[i] + (c1[i] - c0[i]) * t) for i in range(3))
    return g


def stroke_mask(pts, width):
    m = Image.new("L", (S, S), 0)
    d = ImageDraw.Draw(m)
    k = S / 32
    r = width * k / 2
    for x, y in pts:  # a round brush stamped along the curve: clean edges, round ends
        x, y = x * k, y * k
        d.ellipse([x - r, y - r, x + r, y + r], fill=255)
    return m


bg = Image.new("RGBA", (S, S), (0, 0, 0, 0))
tile = Image.new("L", (S, S), 0)
ImageDraw.Draw(tile).rounded_rectangle([0, 0, S - 1, S - 1], radius=round(10 * S / 32), fill=255)
bg.paste(Image.new("RGBA", (S, S), (10, 19, 29, 255)), mask=tile)

a = stroke_mask(bez((8, 9), (14, 9), (18, 23), (24, 23)), 3.2)  # M8 9 c6 0 10 14 16 14
b = stroke_mask(bez((8, 23), (14, 23), (18, 9), (24, 9)), 3.2)  # M8 23 c6 0 10-14 16-14
bg.paste(gradient((0xBA, 0xD7, 0xF6), (0x5C, 0xA7, 0xCA), False).convert("RGBA"), mask=a)
bg.paste(gradient((0x7C, 0x8C, 0xFF), (0xBA, 0xD7, 0xF6), True).convert("RGBA"), mask=b)
bg.save(sys.argv[1], format="ICO", sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (24, 24), (16, 16)])
bg.resize((256, 256), Image.LANCZOS).save(sys.argv[1].replace(".ico", "-preview.png"))
print("icon written")
