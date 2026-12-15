# Draws the app icons (the globe mark from index.html's favicon) as PNGs for the web app manifest.
# Usage: python3 scripts/make_icons.py   -> public/icons/
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / 'public' / 'icons'
BRAND, WHITE = (36, 67, 176, 255), (255, 255, 255, 255)
SS = 4  # draw large, then scale down for smooth edges


def bezier(p0, p1, p2, p3, n=48, trim=0.04):
    # trimmed a little at both ends, so the line's square ends stay inside the circle's stroke
    ts = (trim + (1 - 2 * trim) * i / n for i in range(n + 1))
    return [tuple((1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d for a, b, c, d in zip(p0, p1, p2, p3)) for t in ts]


def icon(size, maskable=False):
    s = size * SS
    img = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if maskable:
        d.rectangle([0, 0, s, s], fill=BRAND)
        k = s / 24  # the globe (radius 9) fills the maskable safe zone (radius 40%)
        off = s / 2 - 16 * k
    else:
        k, off = s / 32, 0
        d.rounded_rectangle([0, 0, s - 1, s - 1], radius=8 * k, fill=BRAND)
    P = lambda x, y: (off + x * k, off + y * k)
    r = 9 * k
    cx, cy = P(16, 16)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=WHITE, width=round(2.2 * k))
    w = round(1.6 * k)
    d.line([P(7, 16), P(25, 16)], fill=WHITE, width=w)
    for sgn in (1, -1):
        pts = bezier((16, 7), (16 + 3 * sgn, 10), (16 + 3 * sgn, 22), (16, 25))
        d.line([P(x, y) for x, y in pts], fill=WHITE, width=w, joint='curve')
    return img.resize((size, size), Image.LANCZOS)


OUT.mkdir(parents=True, exist_ok=True)
for size in (192, 512):
    icon(size).save(OUT / f'icon-{size}.png', optimize=True)
icon(512, maskable=True).save(OUT / 'icon-maskable-512.png', optimize=True)
icon(180, maskable=True).convert('RGB').save(OUT / 'apple-touch-icon.png', optimize=True)
print('wrote', sorted(p.name for p in OUT.iterdir()))
