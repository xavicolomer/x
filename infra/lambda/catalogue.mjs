/* The catalogue as the app lists it, on the server: the shops anyone reads (GET /api/shops) and every product they offer by the
   ref the app gives it, for the search index (search.mjs). The app's own code is src/catalog.js (cleanVendor, cleanRange,
   rangeProducts, cleanVariants, productView, allProducts), which runs in the browser's shared scope, not as a module; this copies
   only what a product's ref and the words it's found by need. A product the app would give a random id (its own isn't a plain
   one) is left out: no ref from here could ever match it. infra/test/catalogue.test.mjs holds this equal to the app's own list
   for every built-in catalogue. */
import ikea from '../../src/data/ikea-es.json' with { type: 'json' };
import serveiEstacio from '../../src/data/servei-estacio.json' with { type: 'json' };
import koboPaint from '../../src/data/kobo-paint.json' with { type: 'json' };
import bruguer from '../../src/data/bruguer.json' with { type: 'json' };
import titanlux from '../../src/data/titanlux.json' with { type: 'json' };
import proa from '../../src/data/proa.json' with { type: 'json' };
import dcFix from '../../src/data/dc-fix.json' with { type: 'json' };
import venilia from '../../src/data/venilia.json' with { type: 'json' };

/* Catalogues that ship with the app (read-only, so they cost nothing to store). Kobo Paint is provisional: a stand-in
   brand for wall paint, linking to Amazon. Bruguer and Titanlux are the brands' colour charts, PROA its enamels in RAL
   colours, and d-c-fix and Vénilia their adhesive films, kept compact as ranges of colours (docs/CATALOG.md); the app turns each
   colour into a product. */
export const BUILTIN_SHOPS = [['ikea-es', ikea], ['servei-estacio', serveiEstacio], ['kobo-paint', koboPaint], ['bruguer', bruguer], ['titanlux', titanlux], ['proa', proa], ['dc-fix', dcFix], ['venilia', venilia]]
  .map(([id, doc]) => ({ id, doc: JSON.stringify(doc) }));

/* The shops, as GET /api/shops sends them: the built-in catalogues, unless a stored shop has the same id, then every stored one.
   query(input, max): the API's paged Query (queryAll), so this reads what the route reads. */
export async function listShops(query, builtinShops) {
  const items = await query({ IndexName: 'GSI1', KeyConditionExpression: 'GSI1PK = :p', ExpressionAttributeValues: { ':p': 'SHOPS' } });
  const shops = items.map(i => ({ id: i.id, doc: i.doc }));
  return [...builtinShops.filter(b => !shops.some(x => x.id === b.id)), ...shops];
}

// the app's cleaners' rules (src/app-data.js, src/catalog.js)
const str = (v, max, d = '') => (typeof v === 'string' ? v.slice(0, max) : d);
const num = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) && v >= lo && v <= hi ? v : d);
const HEX = /^#[0-9a-f]{6}$/i, ID = /^[\w-]{1,40}$/, RANGE_ID = /^[a-z][\w-]{0,15}$/, COLOUR_ID = /^[\w-]{1,30}$/, SPEC_KEY = /^[a-z][\w-]{0,30}$/;
const MAX_CHARTED = 4000, VARIANTS_MAX = 60, RANGE_TYPES = ['paint', 'fabric', 'film'];
const is = (re, v) => typeof v === 'string' && re.test(v);            // the app's strIs: a pattern tests strings only
/* What can be placed in a room (engine.js, KINDS) and the materials (app-data.js, MATERIALS), by their English names: the app's
   product types (TYPES). infra/test/catalogue.test.mjs holds them equal to the app's. */
export const KIND_NAMES = { sofa: 'Sofa or armchair', bed: 'Bed', cot: 'Cot', wardrobe: 'Wardrobe', dresser: 'Chest of drawers',
  bookcase: 'Shelves or bookcase', table: 'Table or desk', chair: 'Chair', lamp: 'Floor lamp', rug: 'Rug', plant: 'Plant', box: 'Other (box shape)' };
export const MATERIAL_NAMES = { wallpaper: 'Wallpaper', paint: 'Paint', moulding: 'Moulding', flooring: 'Flooring', board: 'Boards', fabric: 'Fabric', film: 'Adhesive film' };
export const PLACED = Object.keys(KIND_NAMES), MATERIAL_TYPES = Object.keys(MATERIAL_NAMES);
/* What a piece is for, finer than its kind (src/fits.js, FIND_ROLES and pieceRole, held equal by a test): the first role whose kinds
   hold the piece's and whose pattern matches its name, accents folded and in lower case. Each kind's last role takes the rest. */
export const ROLES = [
  ['changing-table', 'Changing table', ['dresser', 'table'], /cambiador|changing/],
  ['bedside', 'Bedside table', ['dresser', 'table'], /mesita de noche|bedside|nightstand/],
  ['shoes', 'Shoe cabinet', ['dresser', 'bookcase', 'wardrobe'], /zapatero|shoe/],
  ['tv', 'TV bench', ['dresser', 'bookcase', 'table'], /mueble tv|\btv\b/],
  ['chest', 'Chest of drawers or other cabinet', ['dresser'], /./],
  ['desk', 'Desk', ['table'], /escritorio|desk/],
  ['coffee-table', 'Coffee table', ['table'], /mesa de centro|coffee/],
  ['side-table', 'Side table', ['table'], /mesa auxiliar|side table/],
  ['dressing-table', 'Dressing table', ['table'], /tocador|dressing/],
  ['table', 'Dining or other table', ['table'], /./],
  ['sofa-bed', 'Sofa bed', ['sofa'], /sofa cama|sofa bed/],
  ['armchair', 'Armchair', ['sofa'], /sillon|armchair/],
  ['sofa', 'Sofa', ['sofa'], /./],
  ['desk-chair', 'Desk chair', ['chair'], /silla (de trabajo|giratoria|gaming)|office|desk chair|swivel/],
  ['chair', 'Chair', ['chair'], /./],
  ['day-bed', 'Day bed', ['bed'], /divan|day ?bed/],
  ['bed', 'Bed', ['bed'], /./],
  ['cot', 'Cot', ['cot'], /./],
  ['wardrobe', 'Wardrobe', ['wardrobe'], /./],
  ['toy-storage', 'Toy storage', ['bookcase'], /almacenaje con cajas|toy/],
  ['display-cabinet', 'Display cabinet', ['bookcase'], /vitrina|display/],
  ['bookcase', 'Bookcase or shelves', ['bookcase'], /./],
  ['lamp', 'Floor lamp', ['lamp'], /./],
  ['rug', 'Rug', ['rug'], /./],
  ['plant', 'Plant', ['plant'], /./],
  ['box', 'Other piece', ['box'], /./],
].map(([id, name, kinds, re]) => ({ id, name, kinds, re }));
const fold = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const roleOf = (it) => { const n = fold(it.name); return ROLES.find(r => r.kinds.includes(it.kind) && r.re.test(n)) || null; };
const TYPE_IDS = new Set([...PLACED, ...MATERIAL_TYPES]), STYLES = new Set(['cover', 'colour', 'frame', 'finish']);
const has = (set, k) => typeof k === 'string' && set.has(k);

/* A product's variants (cleanVariants): its styles' picks, a design's name and its colour; null when it has fewer than two. */
function variantsOf(p) {
  const styles = (Array.isArray(p.styles) ? p.styles : []).filter(x => has(STYLES, x)).filter((x, i, a) => a.indexOf(x) === i).slice(0, 3);
  if (!styles.length || !Array.isArray(p.variants)) return null;
  const out = p.variants.slice(0, VARIANTS_MAX).map(v => {
    if (!v || typeof v !== 'object' || !is(ID, v.id) || !Array.isArray(v.pick) || v.pick.length !== styles.length) return null;
    const pick = v.pick.map(x => str(x, 60));
    if (pick.some(x => !x)) return null;
    return { id: v.id, pick, design: str(v.design, 80) || null, color: is(HEX, v.color) ? v.color : '#d4dad5' };
  }).filter(Boolean).filter((v, i, a) => a.findIndex(x => x.id === v.id) === i);
  return out.length > 1 ? out : null;
}
/* A colour code as the app reads one (cleanSpec's value, then specOf and str(String(...), 40)): '' when there's none. */
const codeText = (v) => { const c = typeof v === 'number' && isFinite(v) ? Math.round(v * 1e6) / 1e6 : str(v, 60); return c === '' ? '' : str(String(c), 40); };
const CODED = ['paint', 'fabric', 'film'];             // the types whose view carries a code (TYPES' views: paint.code, fabric.code, film.code)
/* One product (cleanCatalogProduct), or null when the app would give it a random id. A shop saved before offers (legacyProduct:
   IKEA España's and Servei Estació's) keeps no material, and a paint's code is in its paint block. */
function productOf(p, type, legacy) {
  if (!p || typeof p !== 'object' || !is(ID, p.id)) return null;
  const row = legacy ? null : (Array.isArray(p.specs) ? p.specs.slice(0, 30) : []).find(s => s && typeof s === 'object' && is(SPEC_KEY, s.key) && s.key === 'code');
  const code = !CODED.includes(type) ? '' : legacy ? (type === 'paint' && p.paint && typeof p.paint === 'object' ? codeText(p.paint.code) : '') : row ? codeText(row.value) : '';
  return { id: p.id, kind: type, name: str(p.name, 80, 'Product'), about: str(p.about, 600), material: legacy ? '' : str(p.material, 60), line: '',
    color: is(HEX, p.color) ? p.color : '#d4dad5', code, variants: PLACED.includes(type) ? variantsOf(p) : null };
}
/* A brand's colour chart, each colour a product (cleanRange, rangeProducts). */
function chartedOf(ranges) {
  const out = [], seen = new Set();
  for (const r of Array.isArray(ranges) ? ranges.slice(0, 30) : []) {
    if (!r || typeof r !== 'object' || !is(RANGE_ID, r.id) || !Array.isArray(r.colours) || seen.has(r.id)) continue;
    seen.add(r.id);
    const type = RANGE_TYPES.includes(r.type) ? r.type : 'paint', ids = new Set();
    for (const c of r.colours.slice(0, MAX_CHARTED)) {
      if (!Array.isArray(c) || !is(COLOUR_ID, c[0]) || !is(HEX, c[3]) || ids.has(c[0])) continue;
      ids.add(c[0]);
      if (out.length >= MAX_CHARTED) break;
      const name = str(c[1], 60), code = str(c[2], 40);
      out.push({ id: `${r.id}-${c[0]}`.slice(0, 40), kind: type, name: name || code || 'Colour', about: str(r.about, 600), material: type === 'fabric' ? str(r.composition, 60) : '',
        line: str(r.line, 60), color: c[3].toLowerCase(), code, variants: null });
    }
  }
  return out;
}
/* Every product the shops offer, in the app's order (allProducts: shop by shop, offer by offer, each ref once): { ref, shopId, shop,
   kind, name, line, material, about, color, code, variants }. shops: [{ id, doc }] as listShops gives them, doc a JSON string. */
export function catalogueItems(shops) {
  const items = [], seen = new Set();
  for (const { id, doc } of shops) {
    let s;
    try { s = typeof doc === 'string' ? JSON.parse(doc) : doc; } catch (e) { continue; }
    if (!s || typeof s !== 'object') continue;
    const own = [];
    try {                                        // a shop that can't be read is left out, as the app leaves it out (readShops)
      const raw = Array.isArray(s.products) ? s.products.slice(0, 400) : [];
      let products, offers;
      if (Array.isArray(s.offers)) {
        products = raw.map(p => productOf(p, p && has(TYPE_IDS, p.type) ? p.type : 'box', false));
        offers = s.offers.slice(0, 800).filter(o => o && typeof o === 'object' && is(ID, o.productId) && products.some(p => p && p.id === o.productId)).map(o => o.productId);
      } else {                                     // a shop saved before offers: one each, its own
        products = raw.map(p => productOf(p, p && (PLACED.includes(p.kind) || MATERIAL_TYPES.includes(p.kind)) ? p.kind : 'box', true));
        offers = products.filter(Boolean).map(p => p.id);
      }
      const charted = chartedOf(s.ranges), all = [...products.filter(Boolean), ...charted], byId = new Map(all.map(p => [p.id, p]));
      const shop = str(s.name, 60, 'Shop');
      for (const pid of [...offers, ...charted.map(p => p.id)]) { const p = byId.get(pid); if (p) own.push({ ref: `shop:${id}:${p.id}`, shopId: id, shop, ...p }); }
    } catch (e) { continue; }
    for (const it of own) if (!seen.has(it.ref)) { seen.add(it.ref); items.push(it); }
  }
  return items;
}
