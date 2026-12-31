# Draws the app icon: a code listing on a green board, with the current line in gold and a red breakpoint.
# Usage: python3 make-icons.py
from PIL import Image, ImageDraw
from pathlib import Path
OUT = Path(__file__).resolve().parent.parent / 'icons'
S = 2048
def draw(margin):
    im = Image.new('RGB', (S, S), '#0e2f26')
    d = ImageDraw.Draw(im)
    u = (S - 2 * margin) / 100
    X = lambda v: margin + v * u
    def bar(y, x, w, color, h=9): d.rounded_rectangle([X(x), X(y), X(x + w), X(y + h)], radius=h * u / 2, fill=color)
    band_l, band_r = (0, S) if margin < S * .15 else (0, S)
    d.rectangle([band_l, X(40), band_r, X(63)], fill='#f0bd55')
    d.rectangle([X(28) - u * .6, 0, X(28) + u * .6, X(40)], fill='#2b5f4e'); d.rectangle([X(28) - u * .6, X(63), X(28) + u * .6, S], fill='#2b5f4e')
    d.polygon([(X(9), X(43.5)), (X(9), X(59.5)), (X(22), X(51.5))], fill='#0e2f26')
    r = 6.2
    d.ellipse([X(14.5 - r), X(22 - r), X(14.5 + r), X(22 + r)], fill='#ff6b4a')
    bar(17.5, 38, 44, '#e8f3eb'); bar(47, 38, 34, '#0e2f26'); bar(47, 76, 13, '#0e2f26'); bar(76.5, 38, 28, '#8fb3a3')
    return im
OUT.mkdir(exist_ok=True)
base = draw(S * .10)
for n in (180, 192, 512): base.resize((n, n), Image.LANCZOS).save(OUT / f'icon-{n}.png', optimize=True)
draw(S * .20).resize((512, 512), Image.LANCZOS).save(OUT / 'icon-maskable-512.png', optimize=True)
