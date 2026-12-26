"""Builds the app icons from the MI icon artwork (design/mi-icon-source.png, 1536 px with the rounded square
at 296-1242 px). Usage: python3 scripts/make-icons.py [source.png] [out folder]

- mi-icon-192/512.png: rounded square with transparent corners (desktop install, browser tab);
- mi-maskable-512.png: full-bleed, mark scaled to 82 % so it sits inside Android's 80 % safe circle;
- mi-apple-touch-icon.png: full-bleed 180 px (iOS rounds the corners itself).
The background is a quadratic gradient fitted to the artwork's own inside; the mark and its glow are added
onto it as a difference, so the icons have no seam at any size.

Border: 2 px on the 180 px iPhone icon, the same share of the size on the others (size / 90), a gradient
from the M's silver (top left) to the I's cyan (bottom right). It follows the rounded square on the "any"
icons, Apple's icon outline (a superellipse) on the iPhone icon, and a circle on the maskable icon for
round Android launchers (Pixel-style). Chrome draws a maskable icon at 83 dp inside Android's 108 dp adaptive
layer (Chromium, installable_icon_fetcher.cc: "The ideal icon size is 83dp"), and a round launcher shows a
72 dp circle of it: 72/83 = 86.7 % of the icon's width. The ring sits just inside that circle. On a phone
with rounded-square icons it would show as a ring inside the icon instead.
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

import sys, os
SRC = sys.argv[1] if len(sys.argv) > 1 else 'design/mi-icon-source.png'
OUT = sys.argv[2] if len(sys.argv) > 2 else 'public/icons'
src = np.asarray(Image.open(SRC).convert('RGB')).astype(np.float64)
X0, X1 = 296, 1242            # the rounded square in the source
SQ = X1 - X0                  # 946 px
GX0, GX1, GY0, GY1 = 340, 1210, 450, 1030   # the MI mark with its glow, with margin
FEATHER = 50

# 1) Background model: a quadratic gradient per channel, fitted on the plain inside of the square
ys, xs = np.mgrid[X0 + 40:X1 - 40:6, X0 + 40:X1 - 40:6]
keep = ~((xs >= GX0) & (xs <= GX1) & (ys >= GY0) & (ys <= GY1))
cx = np.minimum(xs - X0, X1 - xs); cy = np.minimum(ys - X0, X1 - ys)
keep &= ~((cx < 230) & (cy < 230))          # stay clear of the rounded corners
u = (xs[keep] - X0) / SQ; v = (ys[keep] - X0) / SQ
A = np.stack([np.ones_like(u), u, v, u * u, u * v, v * v], 1)
coef = [np.linalg.lstsq(A, src[ys[keep], xs[keep], c], rcond=None)[0] for c in range(3)]
res = np.stack([src[ys[keep], xs[keep], c] - A @ coef[c] for c in range(3)], 1)
print('background fit: samples', len(u), 'residual RMS', np.sqrt((res ** 2).mean(0)).round(2))

def background(size):
    vv, uu = np.mgrid[0:size, 0:size] / (size - 1)
    B = np.stack([coef[c][0] + coef[c][1] * uu + coef[c][2] * vv + coef[c][3] * uu * uu + coef[c][4] * uu * vv + coef[c][5] * vv * vv for c in range(3)], -1)
    return B

# 2) The mark as a difference from the gradient (glyph, glow and the image's own shading), taken from the
#    inside of the square and faded out before its rounded rim; added onto any size of the gradient, so no seam.
delta = src[X0:X1, X0:X1] - background(SQ)
ss = 4
inner = Image.new('L', (SQ * ss, SQ * ss), 0)
ImageDraw.Draw(inner).rounded_rectangle([40 * ss, 40 * ss, (SQ - 40) * ss, (SQ - 40) * ss], radius=190 * ss, fill=255)
inner = inner.resize((SQ, SQ), Image.LANCZOS).filter(ImageFilter.GaussianBlur(18))
mask = np.asarray(inner).astype(np.float64)[..., None] / 255
D = delta * mask

def render(size, k=1.0):
    """Full-bleed icon: the fitted gradient plus the mark (and its shading) scaled by k about the centre."""
    out = background(size)
    w = max(1, round(size * k))
    chans = []
    for c in range(3):
        ch = Image.fromarray(D[..., c].astype(np.float32), 'F').resize((w, w), Image.LANCZOS)
        chans.append(np.asarray(ch, dtype=np.float64))
    d = np.stack(chans, -1)
    o = (size - w) // 2
    out[o:o + w, o:o + w] += d
    return Image.fromarray(np.clip(out + 0.5, 0, 255).astype(np.uint8), 'RGB')

SILVER = np.array([215, 221, 228], dtype=np.float64)
CYAN = np.array([56, 217, 232], dtype=np.float64)

def border_width(size):
    return size / 90

def _gradient_rgba(size, alpha):
    vv, uu = np.mgrid[0:size, 0:size] / (size - 1)
    t = np.clip((uu + vv) / 2, 0, 1)[..., None]
    rgb = SILVER * (1 - t) + CYAN * t
    return np.dstack([rgb, alpha * 255]).astype(np.uint8)

def _ring_rounded(size, width, radius_frac, ss=4):
    """Anti-aliased ring just inside a rounded square of the given corner radius."""
    S = size * ss
    outer = Image.new('L', (S, S), 0); inner = Image.new('L', (S, S), 0)
    ImageDraw.Draw(outer).rounded_rectangle([0, 0, S - 1, S - 1], radius=radius_frac * S, fill=255)
    w = width * ss
    ImageDraw.Draw(inner).rounded_rectangle([w, w, S - 1 - w, S - 1 - w], radius=max(radius_frac * S - w, 0), fill=255)
    ring = np.asarray(outer, dtype=np.float64) - np.asarray(inner, dtype=np.float64)
    ring = Image.fromarray(np.clip(ring, 0, 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)
    return np.asarray(ring, dtype=np.float64) / 255

def _ring_superellipse(size, width, n=5.0, inset=1.8, ss=4):
    """Ring along Apple's icon outline (|x|^n + |y|^n = 1), a little inside the edge so iOS's mask keeps it whole."""
    S = size * ss
    c = (S - 1) / 2
    yy, xx = np.mgrid[0:S, 0:S]
    def inside(r):
        return (np.abs((xx - c) / r) ** n + np.abs((yy - c) / r) ** n) <= 1
    r_out = c - inset * ss
    ring = inside(r_out) & ~inside(r_out - width * ss)
    ring = Image.fromarray((ring * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)
    return np.asarray(ring, dtype=np.float64) / 255

ANDROID_VISIBLE = 72 / 83     # share of a maskable icon's width that a round Android launcher shows

def _ring_circle(size, width, radius, ss=4):
    """Anti-aliased circular ring whose outer edge has the given radius (px), centred."""
    S = size * ss; c = (S - 1) / 2
    yy, xx = np.mgrid[0:S, 0:S]
    d = np.hypot(xx - c, yy - c)
    ring = (d <= radius * ss) & (d > (radius - width) * ss)
    ring = Image.fromarray((ring * 255).astype(np.uint8)).resize((size, size), Image.LANCZOS)
    return np.asarray(ring, dtype=np.float64) / 255

def with_border(img, ring):
    """Lay the gradient border over an icon; keeps its alpha channel if it has one."""
    rgba = img.convert('RGBA')
    a = np.asarray(rgba, dtype=np.float64)
    g = _gradient_rgba(img.size[0], np.ones(ring.shape))[..., :3].astype(np.float64)
    k = ring[..., None]
    a[..., :3] = a[..., :3] * (1 - k) + g * k
    out = Image.fromarray(np.clip(a + 0.5, 0, 255).astype(np.uint8), 'RGBA')
    return out if img.mode == 'RGBA' else out.convert('RGB')

def rounded(img, radius_frac=0.225):
    """Rounded-square version with transparent corners (for the 'any' icons)."""
    size = img.size[0]; ss = 4
    m = Image.new('L', (size * ss, size * ss), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, size * ss - 1, size * ss - 1], radius=radius_frac * size * ss, fill=255)
    m = m.resize((size, size), Image.LANCZOS)
    rgba = img.convert('RGBA'); rgba.putalpha(m)
    return rgba

for size in (512, 192):
    with_border(rounded(render(size)), _ring_rounded(size, border_width(size), 0.225)).save(os.path.join(OUT, f'mi-icon-{size}.png'), optimize=True)
visible = 512 * ANDROID_VISIBLE
with_border(render(512, k=0.82), _ring_circle(512, visible / 90, visible / 2 - visible * 0.01)).save(os.path.join(OUT, 'mi-maskable-512.png'), optimize=True)
with_border(render(180), _ring_superellipse(180, border_width(180))).save(os.path.join(OUT, 'mi-apple-touch-icon.png'), optimize=True)
