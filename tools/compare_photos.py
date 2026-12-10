"""The tool comparisons' photos: each product's own photo from its maker's site (src/data/compare/*.json, `photo.src`), made
into a WebP no bigger than 640 px in landing/img/compare/<product id>.webp, which kobo.design serves (the landing deploy's
pictures) and the app shows from there (src/ui/pages/compare.jsx).

The photos are the makers', used with their name under each ("Photo: Bosch") and taken down if a maker asks: the repo is public
and holds no third-party photos, so landing/img/compare is in .gitignore and only ever exists where this script has run. A
checkout without it builds pages with no photos (tools/compare-pages.mjs leaves out a missing one) and a landing deploy from it
takes the photos off kobo.design: run this first. Amazon's photos are never used: they need its Creators API, which opens only
to an Associates account with 10 sales in the last 30 days.

    python -I tools/compare_photos.py            # fetch the ones missing
    python -I tools/compare_photos.py --force    # fetch them all again (after a photo's address changes)
    python -I tools/compare_photos.py --file black-decker-bes602=C:/Users/you/Downloads/BES602_1.jpg
                                                 # one saved by hand from its maker's page, for a site that refuses scripts
                                                 # (BLACK+DECKER's do: Kobo doesn't get round that)

Needs Pillow with WebP. Downloads nothing but the photos named in the articles, each to memory, decoded by Pillow and written
again as WebP: no file from a maker's site is kept as it came.
"""
import io
import json
import sys
import urllib.request
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ARTICLES = ROOT / 'src' / 'data' / 'compare'
OUT = ROOT / 'landing' / 'img' / 'compare'
SIZE = 640                  # the longest side; a card shows it at about 300 px, twice over on a sharp screen
QUALITY = 82
MAX_BYTES = 8_000_000       # a product photo is well under this; anything bigger isn't what we asked for
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'


def fetch(url, referer):
    req = urllib.request.Request(url, headers={'User-Agent': UA, 'Referer': referer, 'Accept': 'image/avif,image/webp,image/png,image/jpeg,*/*;q=0.5'})
    with urllib.request.urlopen(req, timeout=30) as r:
        body = r.read(MAX_BYTES + 1)
    if len(body) > MAX_BYTES:
        raise ValueError('bigger than %d bytes' % MAX_BYTES)
    return body


def webp(body):
    im = Image.open(io.BytesIO(body))
    im.load()
    im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB')
    if im.mode == 'RGBA' and im.getextrema()[3][0] == 255:
        im = im.convert('RGB')          # an alpha channel with nothing see-through in it only costs bytes
    im.thumbnail((SIZE, SIZE), Image.LANCZOS)
    out = io.BytesIO()
    im.save(out, 'WEBP', quality=QUALITY, method=6)
    return out.getvalue(), im.size


def main(force, files):
    OUT.mkdir(parents=True, exist_ok=True)
    failed = 0
    for pid, path in files.items():
        data, (w, h) = webp(Path(path).read_bytes())
        (OUT / (pid + '.webp')).write_bytes(data)
        print('%-32s from %s -> %3d KB  %dx%d' % (pid, Path(path).name, len(data) // 1024, w, h))
    for f in sorted(ARTICLES.glob('*.json')):
        for p in json.loads(f.read_text(encoding='utf-8'))['products']:
            dest = OUT / (p['id'] + '.webp')
            if (dest.exists() and not force) or p['id'] in files:
                continue
            try:
                body = fetch(p['photo']['src'], p['source'])
                data, (w, h) = webp(body)
                dest.write_bytes(data)
                print('%-32s %4d KB -> %3d KB  %dx%d  %s' % (p['id'], len(body) // 1024, len(data) // 1024, w, h, p['photo']['credit']))
            except Exception as e:      # one maker's site down shouldn't stop the rest
                failed += 1
                print('%-32s FAILED: %s' % (p['id'], str(e)[:120]))
    print('%d failed' % failed if failed else 'all done')
    return 1 if failed else 0


if __name__ == '__main__':
    args = sys.argv[1:]
    files = dict(args[i + 1].split('=', 1) for i, a in enumerate(args) if a == '--file')
    sys.exit(main('--force' in args, files))
