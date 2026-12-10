"""Kobo's board photos (src/textures/*.jpg): CC0 scans, toned to each board's colour and shrunk to 512 px.

  python -I tools/board_textures.py <folder with the downloads> src/textures

Download these into a folder of their own first (src/textures/CREDITS.md says where each comes from):
  Wood096_1K-JPG.zip                  ambientCG, Wood096, 1K-JPG (only its _Color.jpg is read)
  plywood_diff_1k.jpg                 Poly Haven, plywood, diffuse 1k
  oriented_strand_board_diff_1k.jpg   Poly Haven, oriented_strand_board, diffuse 1k
  mdf_1k_c.png                        OpenGameArt, "MDF Wood Texture, 1K seamless", colour

Needs Pillow and numpy (a venv: uv venv venv && uv pip install pillow numpy). Each photo is tiled 3 x 3 before it's shrunk, so its
edges still meet, then cut back to one tile. The colours they're toned to are BOARD_LOOK's in src/finish.js: change both together.
"""
import sys, zipfile, io, os
import numpy as np
from PIL import Image

src, out = sys.argv[1], sys.argv[2]


def load(name):
    if name.endswith('.zip'):
        return Image.open(io.BytesIO(zipfile.ZipFile(f'{src}/{name}').read('Wood096_1K-JPG_Color.jpg'))).convert('RGB')
    return Image.open(f'{src}/{name}').convert('RGB')


def shrink(a, n=512):
    big = Image.fromarray(np.tile(a, (3, 3, 1)).clip(0, 255).astype(np.uint8))
    s = big.resize((n * 3, n * 3), Image.LANCZOS)
    return s.crop((n, n, 2 * n, 2 * n))


def per_channel(a, target):
    """Keeps the photo's own hues (a knot's red), moved to the board's colour."""
    return a * (np.array(target) / a.reshape(-1, 3).mean(0))


def by_light(a, target, c):
    """The photo's light and shade only, over the board's colour, c times as strong."""
    lum = a @ [0.2126, 0.7152, 0.0722]
    r = 1 + c * (lum / lum.mean() - 1)
    return r[..., None] * np.array(target)


def glued(a, n=1024, seed=7):
    """A pine board as the shops sell it, 1 m square at n px: strips 5 to 11 cm wide glued edge to edge (no tree is 1.22 m wide), each
    made of three or four lengths finger-jointed end to end, every length cut from the scan at its own place and a shade lighter or
    darker, so the knots never line up. The scan (50 cm at 1024 px) is shrunk to n / 2 first, so no length repeats within itself.
    A strip wraps round at its ends and the strips stack to n, so the board still tiles."""
    rnd = np.random.default_rng(seed)
    t = np.asarray(shrink(a, n // 2)).astype(float)
    T, W, cm = t.shape[0], t.shape[1], n / 100
    out, y = np.zeros((n, n, 3)), 0
    while y < n:
        h = int(rnd.uniform(5, 11) * cm)
        if n - (y + h) < 4 * cm: h = n - y                 # no sliver at the end: the last strip takes it
        r = np.arange(h)[:, None]
        tooth = np.abs((r / (0.8 * cm)) % 2 - 1) * 1.2 * cm  # a finger joint: teeth 1.6 cm apart, 1.2 cm long, along the grain
        m = int(rnd.integers(3, 5))                        # its lengths, 20 to 40 cm each
        wts = rnd.uniform(0.8, 1.2, m)
        joints = np.concatenate([[0], np.round(np.cumsum(wts / wts.sum()) * n)]).astype(int)   # 0 … n, measured from x0
        x0 = int(rnd.integers(0, n))
        X = np.arange(n)[None, :]                          # columns measured from x0
        # which length each pixel is in: past a joint's teeth it's the next one; before the first teeth, the last (it wraps round)
        own = np.zeros((h, n), int)
        for i, j in enumerate(joints[1:-1], start=1): own[X >= j + tooth] = i
        wrap = X < tooth
        own[wrap] = m - 1
        off = X - joints[own] + np.where(wrap, n, 0)       # how far into its length
        strip = np.zeros((h, n, 3))
        for i in range(m):
            ry, rx = int(rnd.integers(0, T)), int(rnd.integers(0, W))
            sel = own == i
            rows = (ry + np.broadcast_to(r, (h, n))[sel]) % T
            cols = (rx + off[sel]) % W
            strip[sel] = t[rows, cols] * rnd.uniform(0.95, 1.05)
        strip[-1] *= 0.86                                  # the glue line under each strip, a shade darker
        out[y:y + h] = np.roll(strip, x0, axis=1)
        y += h
    return out


JOBS = {
    # raw pine with its knots, turned so its grain runs along the image's width, as asmGrainUV (assembly.jsx) lays a board's length,
    # glued up in strips as the shops' boards are; 1 m at 1024 px (BOARD_LOOK.pine.photo)
    'pine': ('Wood096_1K-JPG.zip', lambda a: per_channel(glued(np.rot90(a)), (224, 194, 145)), 1024),
    # a plywood's peeled veneer, toned to birch's pale cream and a little softer
    'plywood': ('plywood_diff_1k.jpg', lambda a: by_light(a, (233, 207, 166), 0.75)),
    'osb': ('oriented_strand_board_diff_1k.jpg', lambda a: per_channel(a, (200, 162, 112))),
    'mdf': ('mdf_1k_c.png', lambda a: by_light(a, (190, 159, 124), 1.3)),
    # no free scan of hardboard exists: it's pressed from the same fibres as MDF, denser and darker, so the MDF scan in its brown
    'hardboard': ('mdf_1k_c.png', lambda a: by_light(a, (142, 108, 76), 1.0)),
}
for k, (f, fn, *size) in JOBS.items():
    a = fn(np.asarray(load(f)).astype(float))
    img = Image.fromarray(a.clip(0, 255).astype(np.uint8)) if size else shrink(a)
    p = os.path.join(out, f'{k}.jpg')
    img.save(p, quality=80, optimize=True, progressive=True)
    print(k, os.path.getsize(p) // 1024, 'KB')
