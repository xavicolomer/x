"""Kobo's IKEA España catalogue (src/data/ikea-es.json): refresh it, search IKEA for more, add what was picked.

  python3 tools/fetch_ikea.py src/data/ikea-es.json
      Refresh. Reads every product already in the file from its own page and updates its price. Products are never dropped:
      one whose page is gone (404) or can't be checked is kept as it is and listed at the end, for a person to decide.
      Sizes the page now gives differently are listed too, and changed only with --sizes.
  python3 tools/fetch_ikea.py src/data/ikea-es.json --search "cómoda" "estantería"
      Lists IKEA's search results, best first by rank() below, marking what the catalogue already has. Changes nothing.
  python3 tools/fetch_ikea.py src/data/ikea-es.json --popular dresser bed [--top 20]
      Lists IKEA's own "Más popular" order in the categories each Kobo kind comes from (POPULAR below; a category's key works
      too, e.g. 10451), marking what the catalogue already has. Changes nothing. IKEA never says how many it sells: this order
      is the nearest there is, and a category list holds only furniture, where a word search also finds bulbs and tea towels.
  python3 tools/fetch_ikea.py src/data/ikea-es.json --add dresser 60474072 29517045 ...
      Adds these products as that Kobo kind, sized from their own pages, each after the last product of its kind.
      Give a combination's number without its s (29517045 for s29517045): IKEA's search finds it that way.

  python3 tools/fetch_ikea.py src/data/ikea-es.json --fabrics [--dry-run]
      Lays FABRICS (IKEA's fabrics by name, each a surface) on the covers already in the catalogue, reading no page.

  python3 tools/fetch_ikea.py src/data/ikea-es.json --variants [--only ...] [--resume]
      Reads each product's other covers, colours and frames from its page's style picker (STYLES), each from its own page: its
      price, its colour and its surface (surface_of), kept as the product's styles and variants (catalog.js). A variant of another size
      is never one. Slow (every variant is a page, a second each): it saves every ten products, and --resume skips those that
      have variants already. A plain refresh updates the variants' prices from the product's own page.

  A cot also gets its official measures (cot_measures: its bed, the clear height under it, the gap between its bars, the
  mattress IKEA pairs it with), on every refresh and add; the room draws it from them (engine.js, cotLayout).

  --only 20275814,s89442641   refresh just these        --sizes   on a refresh, also take the sizes the pages give now
  --dry-run                   print, write nothing      --about "..."   replace the catalogue's about line
Then npm run build.

Reads www.ikea.com/es/es/p/... and sik.search.blue.cdtapps.com (both allowed to all robots), one page a second. A page counts only
when its measurements are this product's own: for an article, the productId just before them and its itemNo in the packaging; for
a combination (s…), its first package being its number. Fetching sometimes gets another product's page back (seen in Korean,
Galician and Portuguese), so each product gets up to five tries and a wrong page is never used; the refresh ends with the command
to try those it couldn't check again (--only). Prices are the page's own (its
analytics block), else the search's.

The KALLAX shelves draw as grids of cubes only when engine.js's KALLAX table knows their product: add a new size there too.
Bunk beds (litera) and sets of chairs (juego) don't draw well; leave them out.
"""
import argparse, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request

sys.stdout.reconfigure(encoding='utf-8', errors='replace')
HEAD = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'Accept': 'text/html', 'Accept-Language': 'es-ES,es;q=0.9'}
KINDS = ('sofa', 'bed', 'cot', 'wardrobe', 'dresser', 'bookcase', 'table', 'chair', 'lamp', 'rug', 'plant', 'box')  # engine.js
MONTHS = ('January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December')
today = lambda: f'{time.localtime().tm_mday} {MONTHS[time.localtime().tm_mon - 1]} {time.localtime().tm_year}'


def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=HEAD), timeout=40) as r:
        return r.geturl(), r.read().decode('utf-8', 'ignore')


def search(q):
    url = 'https://sik.search.blue.cdtapps.com/es/es/search-result-page?' + urllib.parse.urlencode({'q': q, 'types': 'PRODUCT', 'size': 40})
    items = json.loads(get(url)[1]).get('searchResultPage', {}).get('products', {}).get('main', {}).get('items', [])
    return [it['product'] for it in items if it.get('product')]


# IKEA España's categories each Kobo kind's products come from (the categoryPath of the products already in the catalogue,
# 8 December 2026). 'box' has none: Kobo's boxes are its own.
POPULAR = {
    'sofa': {'fu003': 'Sofás'},
    'bed': {'16284': 'Camas de matrimonio', '16285': 'Camas individuales', '25205': 'Canapés y camas con cajones', '19037': 'Divanes'},
    'cot': {'45781': 'Cunas y minicunas'},
    'wardrobe': {'43631': 'Armarios independientes', '24337': 'Armarios PAX con puertas'},
    'dresser': {'10451': 'Cómodas'},
    'bookcase': {'11465': 'Estanterías', '10382': 'Librerías'},
    'table': {'21825': 'Mesas de comedor y cocina', '20651': 'Escritorios'},
    'chair': {'25220': 'Sillas de comedor y cocina', '20654': 'Sillas de oficina'},
    'lamp': {'10731': 'Lámparas de pie'},
    'rug': {'10692': 'Alfombras grandes y medianas'},
    'plant': {'700520': 'Plantas artificiales grandes'},
}
# what the room can't draw as one piece, by IKEA's type name: bunk beds, sets, beds sold with their mattresses, and parts or
# accessories that share a category with furniture (a KALLAX insert, a BILLY shelf, a chair's floor protector). Marked -- in the lists.
UNDRAWN = re.compile(r'litera|juego|colch[oó]n|mois[eé]s|barandilla|funda|coj[ií]n'
                     r'|^(accesorio|protector|reposapi|reposabrazos|balda|altillo|puerta|tablero|[aá]rbol)', re.I)  # "Silla ... con reposabrazos" is a chair


def popular(key, top):
    """IKEA's own order ("Más popular") in one category, its first `top` products."""
    url = 'https://sik.search.blue.cdtapps.com/es/es/product-list-page/more-products?' + urllib.parse.urlencode(
        {'category': key, 'sort': 'MOST_POPULAR', 'start': 0, 'end': top})
    return json.loads(get(url)[1]).get('moreProducts', {}).get('productWindow', [])


# What a product's stars are pulled towards until it has ratings of its own: the average of IKEA's stars over the 195 products in
# its "Más popular" lists for Kobo's kinds (4.32, 8 December 2026), and how many ratings weigh as much as that average (Kobo's own
# choice: about the lower quartile of those products' counts, 72; their median is 328).
RANK_PRIOR, RANK_WEIGHT = 4.3, 100


def rank(stars, count):
    """How good a product looks by its ratings, in stars: --search lists by it, best first, and --popular shows it beside IKEA's
    own order. stars: IKEA's average, 1 to 5 (None when nobody rated it). count: how many people rated it (None or 0 if nobody).
    A weighted average: the product's stars counted `count` times and the typical product's RANK_WEIGHT times. Stars alone would
    put a product one person gave 5 stars above BRIMNES's 4.4 from 1,333 people (here 4.31 against 4.39); the count alone would
    put a well-known product people dislike above a good one (STRANDAD's 3.1 from 331 people stays at 3.38)."""
    n = count or 0
    return (n * (stars or 0) + RANK_WEIGHT * RANK_PRIOR) / (n + RANK_WEIGHT)


def line(s, have):
    """One product as a row: whether Kobo has it, its id, name, size, price, stars (count) and rank."""
    mark = 'HAVE' if s['id'] in have else ' -- ' if UNDRAWN.search(s.get('typeName') or '') else '    '
    stars, count = s.get('ratingValue'), s.get('ratingCount') or 0
    return ' | '.join([mark, s['id'], f"{s['name']} {s.get('typeName', '')}, {s.get('validDesignText', '')}"[:70],
                       s.get('itemMeasureReferenceText') or '', str((s.get('salesPrice') or {}).get('numeral')),
                       f'{stars or "-"}★ ({count})', f'rank {rank(stars, count):.2f}'])


def read_page(page, pid):
    """The page's measurement rows and price, when they are this product's own; else (None, why)."""
    i = page.find('"measurementsProps"')
    if i < 0: return None, 'no measurements on the page'
    j = page.find('"measurements":[', i)
    if j < 0: return None, 'no measurements on the page'
    a = page.find('[', j); b = page.find(']', a)
    try: rows = [(r['name'], r['measure']) for r in json.loads(page[a:b + 1])]
    except (ValueError, KeyError, TypeError): return None, 'measurements unreadable'
    pk = page.find('"packaging"', b)
    pkg = page[pk:pk + 6000] if pk >= 0 else ''
    items = re.findall(r'"itemNo":"([^"]+)"', pkg)
    bare = re.sub(r'^s', '', pid, flags=re.I)
    if pid[:1].lower() == 's':
        if not items or items[0] != bare: return None, f'first package {items[:1]}'
    else:
        m = re.search(r'"productId":"([^"]+)"[^{}]{0,120}\}\s*,\s*"measurementsProps"', page[max(0, i - 400):i + 20])
        if not m or m.group(1) != pid or pid not in items: return None, f'productId {m and m.group(1)}, packages {items[:3]}'
    pm = re.search(r'"price":\["([\d.]+)"\][^{}]{0,400}?"product_ids":\["' + re.escape(bare) + r'"\]', page, re.I)
    return {'rows': rows, 'price': float(pm.group(1)) if pm else None, 'page': page}, None


def cot_measures(rows, page):
    """A cot's official measures (engine.js, cotLayout): the bed it takes, the clear height under it, the gap between its bars and
    the inside of a drawer under it (MYLLRA's), from its Medidas rows, and how thick the mattress IKEA pairs it with is ("Complétalo
    con": 60x120x8 cm), in metres; None for what the page doesn't give. IKEA writes the bed as "ancho de cama" on some cots and "Ancho del colchón" on others. SMÅGÖRA's page gave
    its gap as "55 cm" (9 December 2026): a gap between a cot's bars is millimetres (MYLLRA's page: 52 mm), so one over 10 cm is read
    as millimetres."""
    gap = row(rows, 'Distancia entre barrotes')
    if gap and gap > 0.1: gap = gap / 10
    c = {'bed': [row(rows, 'ancho de cama', 'Ancho del colchón'), row(rows, 'largo de cama', 'Largo del colchón')],
         'under': row(rows, 'Altura libre bajo cuna'), 'gap': gap, 'mattress': None,
         'drawer': [row(rows, 'Ancho de cajón (int)'), row(rows, 'Fondo de cajón (int)')]}
    i = page.find('Complétalo con')
    m = re.search(r'para cuna, (\d+)x(\d+)x(\d+) cm', page[i:i + 20000]) if i >= 0 else None
    if m and [int(m.group(1)) / 100, int(m.group(2)) / 100] == c['bed']: c['mattress'] = int(m.group(3)) / 100
    c['bed'] = [r3(v) for v in c['bed']] if all(c['bed']) else None
    c['drawer'] = [r3(v) for v in c['drawer']] if all(c['drawer']) else None
    return {k: (r3(v) if isinstance(v, float) else v) for k, v in c.items()}


def fetch(url, pid):
    """Up to five tries for the product's own page, waiting longer each time: (data, None), or (None, why). 'gone' when IKEA no
    longer has the page. A wrong page can come back four times running (the VIMLE sofa did, 3 December 2026)."""
    why = 'not fetched'
    for n in range(5):
        if n: time.sleep(2.5 * n)
        try:
            final, page = get(url)
            if '/p/' not in final: return None, f'gone (sent to {final})'
            got, why = read_page(page, pid)
            if got: return got, None
        except urllib.error.HTTPError as e:
            if e.code in (404, 410): return None, f'gone ({e.code})'
            why = f'HTTP {e.code}'
        except Exception as e:  # noqa: BLE001 (a timeout or a dropped connection: try again)
            why = str(e)[:80]
    return None, why


# ---- sizes, in metres, from the page's rows (IKEA's names: "Longitud", not "Largo"; "Altura cabecero"; "fondo máximo") ----
def cm(s):
    m = re.search(r'([\d.,]+)\s*(cm|mm|m)\b', str(s or ''))
    if not m: return None
    v = float(m.group(1).replace(',', '.'))
    return v if m.group(2) == 'm' else v / 1000 if m.group(2) == 'mm' else v / 100


def row(rows, *names):
    for n in names:
        for k, v in rows:
            if k.lower() == n.lower(): return cm(v)
    return None


def size(kind, rows):
    if kind == 'rug': return row(rows, 'Ancho'), row(rows, 'Longitud', 'Largo'), 0.01
    if kind == 'plant':
        pot = row(rows, 'Diámetro de la maceta', 'Diámetro maceta')
        return pot and pot * 2, pot and pot * 2, row(rows, 'Altura de la planta', 'Altura')
    if kind == 'lamp':
        w = max(row(rows, n) or 0 for n in ('Diámetro de la pantalla', 'Diámetro del pie', 'Diámetro de la base', 'Diámetro', 'Ancho')) or None
        return w, w, row(rows, 'Altura', 'Altura máxima')
    # a cot's page gives its length and width (the catalogue's cots were sized this way by hand, 30 November)
    if kind == 'cot': return row(rows, 'Longitud', 'Largo'), row(rows, 'Ancho'), row(rows, 'Altura')
    # a bed is as tall as its headboard (the bed builder draws the headboard that tall)
    if kind == 'bed': return row(rows, 'Ancho'), row(rows, 'Longitud', 'Largo'), row(rows, 'Altura cabecero', 'Altura del cabecero', 'Altura')
    # a table's length is its width in the room; an extending one, closed
    length = row(rows, 'Longitud mínima', 'Largo mínimo', 'Longitud', 'Largo')
    if kind == 'table' and length: return length, row(rows, 'Ancho'), row(rows, 'Altura', 'altura máxima')
    # a sofa with a chaiselongue is as deep as the chaise
    if kind == 'sofa':
        return (row(rows, 'Ancho', 'anchura máxima'), row(rows, 'fondo máximo', 'Fondo', 'profundidad máxima'),
                row(rows, 'Altura', 'Altura incl. cojines del respaldo', 'Altura del respaldo'))
    return (row(rows, 'Ancho', 'Ancho total', 'Estructura, ancho', 'ancho estructura'), row(rows, 'Fondo', 'Profundidad', 'Fondo total', 'Estructura, fondo'),
            row(rows, 'Altura', 'Altura total', 'Altura máxima', 'Altura de estructura'))


# ---- a colour for the model, from the colour IKEA names; a sofa shows its fabric (IKEA capitalises fabrics: Knisa, Gunnared) ----
SHADES = [(r'tinte blanco|blanco tinte', '#ece8df'), (r'alto brillo blanco', '#f6f6f3'), (r'blanco', '#f3f2ed'), (r'hueso|sin blanquear', '#ece6da'),
          (r'antracita', '#4a4a48'), (r'negro-marr[oó]n', '#3d312b'), (r'marr[oó]n oscuro|nogal', '#6e4a33'), (r'negro', '#2f2f2f'), (r'gris oscuro', '#6a6c6c'),
          (r'gris claro', '#bdbdb8'), (r'beige oscuro', '#b9a78c'), (r'beige gris[aá]ceo|gris beige', '#c9c0b0'), (r'turquesa', '#6f9c9a'),
          (r'rosa', '#d4aea6'), (r'amarillo|mostaza', '#d2b15e'), (r'burdeos|granate', '#7a3d3d'), (r'lila|violeta', '#9c90b2'), (r'gris', '#9a9a98'),
          (r'beige|beis', '#d8cbb5'), (r'verde claro', '#a9b89a'), (r'verde oscuro', '#4d5e4a'), (r'verde', '#8a9a7a'), (r'azul oscuro', '#3e4a5c'), (r'azul', '#7f8fa0'), (r'naranja|rojizo|rojo', '#b8674a'),
          (r'efecto roble|roble', '#cfa77a'), (r'abedul', '#dcc29b'), (r'fresno', '#d6bf9a'), (r'acacia', '#a87a52'), (r'pino', '#d8b98c'),
          (r'bamb[uú]', '#cdb17f'), (r'[aá]lamo', '#ddd2b8'), (r'marr[oó]n', '#8a6a4e'), (r'natural', '#cdb995'), (r'lat[oó]n|dorado', '#b8975a'),
          (r'cromado|niquelado|aluminio', '#c9cacb'), (r'transparente', '#dfe3e3')]


def colour(kind, design):
    if kind == 'plant': return '#6f8f5c'
    parts = str(design or '').split('/')
    fabric = next((i for i, p in enumerate(parts) if re.search(r'\b[A-ZÅÄÖ][a-zåäöé]{2,}', p)), None) if kind == 'sofa' else None
    for p in ([parts[fabric]] + parts[:fabric] + parts[fabric + 1:]) if fabric is not None else parts:
        for pattern, hex_ in SHADES:
            if re.search(pattern, p.lower()): return hex_
    return '#d8cbb5'


r3 = lambda v: round(v, 3)


# ---- variants: the same product in IKEA's other covers, colours and frames (its page's style picker, "Elige funda") ----
# IKEA's choice axes Kobo reads, by the picker's code, and what the app calls them (catalog.js, STYLE_NAMES). Any other (a size,
# a number of seats) is another product to Kobo: its options are never followed, and the run lists the codes it skipped.
STYLES = {'COVER': 'cover', 'COLOUR': 'colour', 'COLOR': 'colour', 'FRAME': 'frame', 'FINISH': 'finish'}
VARIANTS_MAX = 60   # catalog.js keeps no more (VARIANTS_MAX there too)
# a variant's link, from its article number: IKEA sends this short form on to the product's page (301, checked 9 December 2026)
VARIANT_URL = 'https://www.ikea.com/es/es/p/-{code}/'   # {code}: the id's last part, IKEA's number (catalog.js)


def picker(page):
    """The page's choices, from IKEA's own style picker: [{code, chosen, options: [{id, title, url, alt, diff}]}], diff being the
    option's price against this page's (None when the page doesn't say). Empty when the product comes one way only."""
    i = page.find('"productStylePickerProps":')
    if i < 0: return []
    try: o, _ = json.JSONDecoder().raw_decode(page, page.find('{', i))
    except ValueError: return []
    out = []
    for st in o.get('variationStyles') or []:
        opts = []
        for x in st.get('allOptions') or []:
            d = x.get('priceDifferenceProps') or {}
            pp = d.get('priceProps') or {}
            diff = None
            if re.fullmatch(r'\d+', str(pp.get('integerValue') or '')):
                dec = str(pp.get('decimalValue') or pp.get('decimals') or '0')
                diff = float(f"{pp['integerValue']}.{dec if dec.isdigit() else 0}") * (-1 if d.get('sign') == '-' else 1)
            alt = ' '.join(str((x.get(k) or {}).get('alt') or '') for k in ('valueImage', 'image'))
            if x.get('linkId'): opts.append({'id': x['linkId'], 'title': x.get('title') or '', 'url': x.get('url'), 'alt': alt, 'diff': diff})
        out.append({'code': st.get('code') or '', 'chosen': st.get('selectedOption') or '', 'options': opts})
    return out


def materials(page):
    """What the page says it's made of: [(part, material)], e.g. ('Tela:', '100 % poliéster'), ('Frente de cajón:', 'Lámina de papel')."""
    i = page.find('"productDetailsProps":')
    if i < 0: return []
    try: o, _ = json.JSONDecoder().raw_decode(page, page.find('{', i))
    except ValueError: return []
    care = (((o.get('accordionObject') or {}).get('materialsAndCare') or {}).get('contentProps') or {})
    return [(m.get('part') or '', m.get('material') or '') for g in care.get('materials') or [] for m in g.get('materials') or []]


def design(page):
    """The design part of the page's own name: 'Tallmyra verde oscuro' from 'KIVIK sofá de 3 plazas, Tallmyra verde oscuro - IKEA'."""
    m = re.search(r'<title>([^<]+)</title>', page)
    name = re.sub(r'\s+-\s+IKEA\s*$', '', m.group(1)).strip() if m else ''
    # without the size some titles end with ("antracita, 140x200 cm"): every variant is the product's size
    return SIZE_TAIL.sub('', name.split(', ', 1)[1]) if ', ' in name else ''


SIZE_TAIL = re.compile(r'[,\s]+[\d.,/]+\s*x\s*[\d.,/]+(\s*x\s*[\d.,/]+)?\s*cm(\s*,\s*altura:\s*[\d.,]+\s*cm)?\s*$', re.I)   # '77x39 cm, Altura: 147 cm', '140/196x85 cm'


FABRIC_PART = re.compile(r'tela|funda|tapiz|revestim|piel|cuero|superficie', re.I)

# IKEA's fabrics by their name (the capitalised word in a cover's design: "Tallmyra verde oscuro", "Kelinge gris turquesa"), each one
# of Kobo's soft surfaces: 'weave', 'linen', 'textured' (bouclé, chenille), 'velvet' or 'leather'. Looked at before surface_of's words.
# TODO(owner): which IKEA fabric reads as which. IKEA's pages name the fabric but rarely what it is: on 9 December 2026 every IKEA
# sofa but one HYLTARP came out a plain weave, so no velvet or bouclé shows until this says which they are (from IKEA's own
# description of each fabric, never a guess). Keys in lower case, e.g. 'tallmyra': 'textured'.
FABRICS = {}
FABRIC_NAME = re.compile(r'\b[A-ZÅÄÖ][a-zåäöé]{2,}')


def is_soft(kind, rows):
    """Whether the product's main surface is a cover: a sofa's always is, a bed's when its page lists a fabric (SLATTUM's, not
    MALM's foil frame), anything else never."""
    return kind == 'sofa' or (kind == 'bed' and any(FABRIC_PART.search(part) for part, _ in rows))


def surface_of(soft, words, rows):
    """Which of Kobo's surfaces (finish.js, SURFACES) a variant draws in, from IKEA's own words: None keeps what it always drew.
    soft: True for a cover (is_soft), False for boards, a frame or legs.
    words: the variant's design ('chapa abedul', 'alto brillo blanco') and its photo's description ('Sofá KIVIK de terciopelo...').
    rows: its materials, [(part, material)], from the page.
    TODO(owner): how a material should read is the owner's rule to write. IKEA never names a weave outright, so a velvet only
    shows as one when its photo's description says so; and whether a wood-effect foil ("efecto roble") shows a printed grain
    (print) or reads as a plain foil (foil) is a call about taste.
    Until then, the first word that matches decides, in this order."""
    if soft:
        named = next((FABRICS[w.lower()] for w in FABRIC_NAME.findall(words) if w.lower() in FABRICS), None)
        if named: return named
        text = (words + ' ' + ' '.join(m for part, m in rows if FABRIC_PART.search(part))).lower()
        for pattern, look in ((r'\bpiel|cuero', 'leather'), (r'terciopelo', 'velvet'), (r'boucl|chenill|\bpana\b', 'textured'),
                              (r'\blino\b', 'linen')):
            if re.search(pattern, text): return look
        return 'weave'
    text = (words + ' ' + ' '.join(m for _, m in rows)).lower()
    for pattern, look in ((r'alto brillo|brillante', 'gloss'), (r'\bchapa\b', 'veneer'), (r'efecto', 'print'), (r'l[aá]mina|melamina', 'foil'),
                          (r'madera maciza|\btinte\b', 'wood'), (r'pintura|pintad|lacad', 'matte'), (r'acero|cromad|alumin|metal', 'metal')):
        if re.search(pattern, text): return look
    return None


def priced(page, pid):
    """The page's price for pid, when the page gives it."""
    m = re.search(r'"price":\["([\d.]+)"\][^{}]{0,400}?"product_ids":\["' + re.escape(re.sub(r'^s', '', pid, flags=re.I)) + r'"\]', page, re.I)
    return float(m.group(1)) if m else None


def sweep(p):
    """p's variants, each read from its own page: (styles, variants, notes). The product itself is the first; a variant counts only
    when its page is its own (read_page's checks) and its measurements are the product's within a centimetre, so another size is
    never a variant. Pages are walked from the product's picker, then each variant's, until no new ones are left or VARIANTS_MAX."""
    pid = p['id'].removeprefix('ikea-')
    notes, queue, seen, found, alts = [], [(pid, p['url'])], {pid}, [], {}
    codes = None
    while queue and len(found) < VARIANTS_MAX:
        vid, url = queue.pop(0)
        got, why = fetch(url, vid)
        time.sleep(1)
        if not got: notes.append(f'unread {vid}: {why}'); continue
        page, choices = got['page'], picker(got['page'])
        if codes is None:   # the product's own page says which axes there are
            codes = [c['code'] for c in choices if c['code'] in STYLES]
            skipped = [c['code'] for c in choices if c['code'] not in STYLES]
            if skipped: notes.append(f'choices not read: {", ".join(skipped)}')
            if not codes:   # one way only: no variants, but its own surface (the product is its only variant)
                surface = surface_of(is_soft(p['kind'], materials(page)), f'{design(page)} {next((o["alt"] for c in choices for o in c["options"] if o["id"] == vid), "")}', materials(page))
                return [], ([{'id': p['id'], **({'surface': surface} if surface else {})}] if surface else []), notes
        for c in choices:
            if c['code'] not in codes: continue
            for o in c['options']:
                alts.setdefault(o['id'], o['alt'])
                if o['id'] not in seen and o['url']: seen.add(o['id']); queue.append((o['id'], o['url']))
        pick = [next((c['chosen'] for c in choices if c['code'] == code), '') for code in codes]
        if not all(pick): notes.append(f'{vid}: its page doesn\'t say its {codes}'); continue
        w, d, h = size(p['kind'], got['rows'])
        # within a centimetre: 0.87 - 0.86 is 0.010000000000000009 in floating point, hence the hair over it
        if not (w and d and h) or max(abs(w - p['w']), abs(d - p['d']), abs(h - p['h'])) > 0.01 + 1e-9:
            notes.append(f'{vid} {" / ".join(pick)}: another size ({w} x {d} x {h})'); continue
        price = got['price'] or priced(page, vid)
        if not price: notes.append(f'{vid}: no price on its page'); continue
        des, rows, alt = design(page), materials(page), alts.get(vid, '')
        soft = is_soft(p['kind'], rows)
        # the design only when the picks don't already say it (the app names a variant from them), and no link: the catalogue's
        # variantUrl makes it from the id, which IKEA sends on to the page (catalog.js; a link per variant would double the file)
        v = {'id': 'ikea-' + vid, 'pick': pick, **({} if des.lower() == '/'.join(pick).lower() else {'design': des}),
             'price': price, 'color': colour(p['kind'], des)}
        surface = surface_of(soft, f'{des} {alt}', rows)
        if surface: v['surface'] = surface
        if 'FRAME' in codes and len(codes) > 1:   # a second surface: the frame's own colour and look
            fr = pick[codes.index('FRAME')]
            ts = surface_of(False, fr, [])
            v['trim'] = {'color': colour('frame', fr), **({'surface': ts} if ts else {})}
        found.append(v)
    if queue: notes.append(f'stopped at {VARIANTS_MAX} variants')
    return [STYLES[c] for c in codes or []], found, notes


def variants(cat, only, path, resume):
    """--variants: every product's (or only's) variants, written every ten products so a long run keeps what it has read."""
    done, retry, left = 0, [], []
    cat['variantUrl'] = VARIANT_URL
    for n, p in enumerate(cat['products']):
        pid = p['id'].removeprefix('ikea-')
        if (only and pid not in only) or (resume and p.get('variants')): continue
        styles, found, notes = sweep(p)
        for k in ('styles', 'variants', 'surface', 'trim'): p.pop(k, None)
        if found and found[0]['id'] != p['id']: notes.append('its own page was not read; kept without variants'); found = []
        if len(found) > 1:
            p['styles'], p['variants'] = styles, found
            if found[0].get('surface'): p['surface'] = found[0]['surface']
            if found[0].get('trim'): p['trim'] = found[0]['trim']
        elif found and found[0].get('surface'): p['surface'] = found[0]['surface']
        if any(x.startswith('unread') for x in notes): retry.append(pid)
        left += [f"{p['id']} {p['name'][:40]}: {x}" for x in notes]
        print('VARS ', p['id'], p['name'][:44], f"{len(found)} ({' x '.join(styles or []) or 'one way only'})", p.get('surface') or '')
        done += 1
        if done % 10 == 0 and path: save(path, cat); print('     saved')
    size_kb = len(json.dumps(cat, ensure_ascii=False).encode('utf-8')) / 1024
    print(f"\n{done} products read; {sum(len(p.get('variants') or []) for p in cat['products'])} variants in all; the file is {size_kb:.0f} KB.")
    if left: print('\nLeft out, or to check by hand:\n  ' + '\n  '.join(left))
    if retry: print(f'\nTry these again: python3 tools/fetch_ikea.py {path or "src/data/ikea-es.json"} --variants --only {",".join(retry)}')
    return done


SOFT = {'weave', 'linen', 'textured', 'velvet', 'leather'}


def fabrics(cat):
    """--fabrics: FABRICS laid on the covers already in the catalogue, from their names, without reading a page (FABRICS is looked
    at first by surface_of, so a --variants run gives the same). Returns how many changed."""
    n = 0
    for p in cat['products']:
        covers = [(v, v.get('design') or '/'.join(v['pick'])) for v in p.get('variants') or [] if v.get('surface') in SOFT]
        if not p.get('variants') and p.get('surface') in SOFT: covers = [(p, p['name'].split(', ', 1)[-1])]
        for v, words in covers:
            named = next((FABRICS[w.lower()] for w in FABRIC_NAME.findall(words) if w.lower() in FABRICS), None)
            if named and named != v['surface']: v['surface'] = named; n += 1
        own = next((v for v in p.get('variants') or [] if v['id'] == p['id']), None)
        if own and own.get('surface') and own['surface'] != p.get('surface'): p['surface'] = own['surface']
    print(f'{n} covers given their fabric\'s surface ({len(FABRICS)} fabrics in FABRICS).')
    return n


def load(path):
    with open(path, encoding='utf-8') as f: return json.load(f)


def save(path, cat):
    cat['updatedAt'] = int(time.time() * 1000)
    with open(path + '.part', 'w', encoding='utf-8', newline='') as f: f.write(json.dumps(cat, ensure_ascii=False))  # one line, as it has always been
    os.replace(path + '.part', path)   # whole or not at all: a long run saves while the app's tests read it


def refresh(cat, only, sizes, path):
    changed, kept, moved, retry = 0, [], [], []
    for p in cat['products']:
        pid = p['id'].removeprefix('ikea-')
        if only and pid not in only: continue
        got, why = fetch(p['url'], pid)
        time.sleep(1)
        if not got:
            kept.append(f"{p['id']}  {p['name']}  ({why})"); retry.append(pid); print('KEPT ', p['id'], why); continue
        note = ''
        if got['price'] and got['price'] != p['price']:
            note = f"price {p['price']} -> {got['price']}"; p['price'] = got['price']; changed += 1
        w, d, h = size(p['kind'], got['rows'])
        if w and d and h and max(abs(w - p['w']), abs(d - p['d']), abs(h - p['h'])) > 0.01:
            line = f"{p['id']}  {p['name']}  {p['w']}x{p['d']}x{p['h']} -> {r3(w)}x{r3(d)}x{r3(h)}"
            if sizes: p['w'], p['d'], p['h'] = r3(w), r3(d), r3(h); changed += 1
            moved.append(line)
        if p.get('variants'):   # the variants its page lists, priced against it (two-axis products: only those one choice away)
            base = got['price'] or p['price']
            diffs = {'ikea-' + o['id']: o['diff'] for c in picker(got['page']) for o in c['options'] if o['diff'] is not None}
            for v in p['variants']:
                new = base if v['id'] == p['id'] else round(base + diffs[v['id']], 2) if v['id'] in diffs else v['price']
                if new != v['price']: v['price'] = new; changed += 1
        if p['kind'] == 'cot':
            c = cot_measures(got['rows'], got['page'])
            if c != p.get('cot'): note = (note + '; ' if note else '') + f"cot {p.get('cot')} -> {c}"; p['cot'] = c; changed += 1
        print('OK   ', p['id'], p['name'][:50], note or ('' if got['price'] else '(no price on the page)'))
    print(f'\n{changed} changes.')
    if moved: print(f"\nSizes the pages give differently ({'taken' if sizes else 'not taken; --sizes takes them'}):\n  " + '\n  '.join(moved))
    if kept:
        print('\nKept as they were (gone from IKEA, or never checked out; delete them by hand if IKEA no longer sells them):\n  ' + '\n  '.join(kept))
        print(f'Try them again: python3 tools/fetch_ikea.py {path} --only {",".join(retry)}')
    # the about line says when prices were last checked, and only a whole refresh checks them all
    if not only:
        if 'Prices checked on' not in cat['about']:
            cat['about'] = cat['about'].replace(' Not listed by IKEA itself.', ' Prices checked on X. Not listed by IKEA itself.')
        cat['about'] = re.sub(r'Prices checked on [^.]+\.', f'Prices checked on {today()}.', cat['about'])
        changed += 1
    return changed


def add(cat, kind, ids):
    have = {p['id'] for p in cat['products']}
    added = 0
    for raw in ids:
        bare = raw.removeprefix('ikea-').lstrip('sS')
        found = [s for s in search(bare) if s['id'].lstrip('s') == bare]
        time.sleep(0.4)
        if not found: print('NOT FOUND', raw); continue
        s = found[0]
        if 'ikea-' + s['id'] in have: print('HAVE ', s['id'], s['name']); continue
        got, why = fetch(s['pipUrl'], s['id'])
        time.sleep(1)
        if not got: print('BAD  ', s['id'], s['name'], why); continue
        w, d, h = size(kind, got['rows'])
        price = got['price'] or float((s.get('salesPrice') or {}).get('numeral') or 0)
        name = f"{s['name']} {s.get('typeName', '')[:1].lower()}{s.get('typeName', '')[1:]}" + (f", {s['validDesignText']}" if s.get('validDesignText') else '')
        if not (w and d and h and price):
            print('UNSIZED', s['id'], name, '|', '; '.join(f'{k} {v}' for k, v in got['rows'])); continue
        p = {'id': 'ikea-' + s['id'], 'kind': kind, 'name': name, 'w': r3(w), 'd': r3(d), 'h': r3(h), 'color': colour(kind, s.get('validDesignText')),
             'price': float(price), 'url': s['pipUrl']}
        if s.get('itemMeasureReferenceText'): p['about'] = s['itemMeasureReferenceText']
        if kind == 'cot': p['cot'] = cot_measures(got['rows'], got['page'])
        at = max((i for i, q in enumerate(cat['products']) if q['kind'] == kind), default=len(cat['products']) - 1)
        cat['products'].insert(at + 1, p); have.add(p['id']); added += 1
        print('ADD  ', p['id'], name[:50], f"{p['w']}x{p['d']}x{p['h']}", p['price'], p['color'])
        if s['name'] == 'KALLAX': print('     a KALLAX: add its columns and rows to KALLAX in src/engine.js, or it draws as a plain bookcase')
    print(f'\n{added} added -> {len(cat["products"])} products.')
    return added


def main():
    ap = argparse.ArgumentParser(description='Refresh, search or add to the IKEA España catalogue.')
    ap.add_argument('catalogue')
    ap.add_argument('--search', nargs='+', metavar='TERM')
    ap.add_argument('--popular', nargs='+', metavar='KIND')
    ap.add_argument('--top', type=int, default=12)
    ap.add_argument('--add', nargs='+', metavar=('KIND', 'ID'))
    ap.add_argument('--only', default='')
    ap.add_argument('--sizes', action='store_true')
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--about')
    ap.add_argument('--variants', action='store_true')
    ap.add_argument('--resume', action='store_true')
    ap.add_argument('--fabrics', action='store_true')
    a = ap.parse_args()
    cat = load(a.catalogue)
    have = {p['id'].removeprefix('ikea-') for p in cat['products']}
    if a.search:
        seen = {}
        for q in a.search:
            for s in search(q): seen.setdefault(s['id'], s)
            time.sleep(0.4)
        for s in sorted(seen.values(), key=lambda s: -rank(s.get('ratingValue'), s.get('ratingCount') or 0)): print(line(s, have))
        return
    if a.popular:
        for kind in a.popular:
            cats = POPULAR.get(kind) or ({kind: kind} if re.fullmatch(r'[a-z]{0,3}\d+', kind) else None)
            if not cats: ap.error(f'--popular KIND ...; KIND is one of {", ".join(POPULAR)}, or a category key such as 10451')
            for key, label in cats.items():
                got = popular(key, a.top)
                print(f'\n{kind}: {label} ({key}), IKEA\'s most popular first; {sum(s["id"] in have for s in got)} of {len(got)} in Kobo')
                for s in got: print(line(s, have))
                time.sleep(0.6)
        print('\nAdd with: --add KIND ID ... (a combination without its s). -- marks what the room can\'t draw as one piece.')
        return
    if a.fabrics:
        if fabrics(cat) and not a.dry_run: save(a.catalogue, cat)
        return
    if a.variants:
        changed = variants(cat, {x.strip().removeprefix('ikea-') for x in a.only.split(',') if x.strip()}, None if a.dry_run else a.catalogue, a.resume)
    elif a.add:
        if len(a.add) < 2 or a.add[0] not in KINDS: ap.error(f'--add KIND ID ...; KIND is one of {", ".join(KINDS)}')
        changed = add(cat, a.add[0], a.add[1:])
    else:
        changed = refresh(cat, {x.strip().removeprefix('ikea-') for x in a.only.split(',') if x.strip()}, a.sizes, a.catalogue)
    if a.about: cat['about'] = a.about; changed += 1
    if changed and not a.dry_run:
        save(a.catalogue, cat); print('wrote', a.catalogue, '- now npm run build')
    elif changed: print('dry run: nothing written')


if __name__ == '__main__':
    main()
