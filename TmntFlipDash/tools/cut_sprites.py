"""Kolbo white-background PNGs -> trimmed transparent webp sprites in src/assets/.

The white key is a FLOOD FILL from the image border, so white inside the ink
lines (eyes, glasses, teeth) is kept. A run-cycle sheet is split into frames on
fully transparent columns, and every frame is placed on one shared canvas with
the feet on the bottom edge, so the animation does not jitter.

usage: python3 tools/cut_sprites.py <raw dir>     (from TmntFlipDash/)
Raw files expected: run2.png ball.png hurt.png mouser.png foot.png drone.png pizza.png
"""
import sys, os
import numpy as np
from PIL import Image, ImageDraw

RAW = sys.argv[1]
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'assets')
os.makedirs(OUT, exist_ok=True)


def key_white(im):
    im = im.convert('RGBA')
    a = np.asarray(im).astype(np.int32)
    m = a[..., :3].min(axis=2)
    mask = Image.fromarray(np.where(m >= 225, 255, 0).astype(np.uint8), 'L').copy()   # fromarray shares a read-only buffer: floodfill would silently do nothing
    W, H = mask.size
    px = mask.load()
    for x in range(W):
        for y in (0, H - 1):
            if px[x, y] == 255: ImageDraw.floodfill(mask, (x, y), 128)
    for y in range(H):
        for x in (0, W - 1):
            if px[x, y] == 255: ImageDraw.floodfill(mask, (x, y), 128)
    bg = np.asarray(mask) == 128
    alpha = np.where(bg, np.clip((245 - m) * 255 // 20, 0, 255), 255).astype(np.uint8)
    a[..., 3] = alpha
    return Image.fromarray(a.astype(np.uint8), 'RGBA')


def save(im, name, max_h):
    im = im.crop(im.getbbox())
    if im.height > max_h:
        im = im.resize((round(im.width * max_h / im.height), max_h), Image.LANCZOS)
    p = os.path.join(OUT, name + '.webp')
    im.save(p, 'WEBP', quality=88, method=6)
    print(p, im.size)


def main_component(im):
    """Keep only the connected shape under the frame's busiest point (drops a neighbour's staff tip)."""
    al = np.asarray(im)[..., 3]
    mask = Image.fromarray(np.where(al > 40, 255, 0).astype(np.uint8), 'L').copy()
    ys, xs = np.nonzero(al > 200)
    cy, cx = int(np.median(ys)), int(np.median(xs))
    best = min(zip(xs, ys), key=lambda q: (q[0] - cx) ** 2 + (q[1] - cy) ** 2)
    ImageDraw.floodfill(mask, (int(best[0]), int(best[1])), 128)
    keep = np.asarray(mask) == 128
    a = np.asarray(im).copy(); a[..., 3] = np.where(keep, a[..., 3], 0)
    return Image.fromarray(a, 'RGBA')


def frames(sheet, n, drop=()):
    """Cut an n-frame row at the emptiest column near each slot boundary."""
    al = np.asarray(sheet)[..., 3]
    colsum = (al > 40).sum(axis=0)
    W = sheet.width
    cuts = [0]
    for k in range(1, n):
        c = round(k * W / n); lo, hi = c - W // (n * 3), c + W // (n * 3)
        cuts.append(lo + int(np.argmin(colsum[lo:hi])))
    cuts.append(W)
    crops = []
    for k in range(n):
        if k in drop: continue
        c = main_component(sheet.crop((cuts[k], 0, cuts[k + 1], sheet.height)))
        crops.append(c.crop(c.getbbox()))
    Wm = max(c.width for c in crops); Hm = max(c.height for c in crops)
    out = []
    for c in crops:
        f = Image.new('RGBA', (Wm, Hm), (0, 0, 0, 0))
        f.paste(c, ((Wm - c.width) // 2, Hm - c.height), c)
        out.append(f)
    return out


run = key_white(Image.open(os.path.join(RAW, 'run2.png')))
fr = frames(run, 6, drop=(3,))          # frame 4 turns to camera: off-model, dropped
H = 320
for i, f in enumerate(fr):
    f = f.resize((round(f.width * H / f.height), H), Image.LANCZOS)
    p = os.path.join(OUT, f'donnie_run{i}.webp'); f.save(p, 'WEBP', quality=88, method=6); print(p, f.size)

for name, h in [('ball', 260), ('hurt', 320), ('mouser', 260), ('foot', 320), ('drone', 260), ('pizza', 140)]:
    save(key_white(Image.open(os.path.join(RAW, name + '.png'))), name if name != 'ball' and name != 'hurt' else 'donnie_' + name, h)


def run_from_files(paths, height=320):
    """A run cycle from separate frame images (edits of frame 1): each keyed,
    trimmed, scaled to one figure height, then bottom-aligned and centred on one
    shared canvas so the cycle neither jumps nor breathes."""
    cut = [main_component(key_white(Image.open(p))) for p in paths]
    cut = [c.crop(c.getbbox()) for c in cut]
    cut = [c.resize((round(c.width * height / c.height), height), Image.LANCZOS) for c in cut]
    Wm = max(c.width for c in cut)
    out = []
    for c in cut:
        f = Image.new('RGBA', (Wm, height), (0, 0, 0, 0)); f.paste(c, ((Wm - c.width) // 2, 0), c); out.append(f)
    return out
