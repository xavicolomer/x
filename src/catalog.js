/* =====================================================================
   Catalogue: vendors, the products they sell and their offers (docs/CATALOG.md).
   One document per vendor, shops/<id>: { name, url, about, logo, locations[], products[], offers[], ranges[] }.
   TYPES is the only place that knows what a product type is; the rest of the app reads allProducts().
   Affiliate tracking is Kobo's, set per shop website in Settings (settings/affiliates), not in the vendors' documents.
   ===================================================================== */

/* Units a spec or a price can be in. Units of the same dim convert into each other (to: its size in the base unit). */
const UNITS = {
  mm: { dim: 'length', to: 0.001, label: 'mm' }, cm: { dim: 'length', to: 0.01, label: 'cm' }, m: { dim: 'length', to: 1, label: 'm' },
  m2: { dim: 'area', to: 1, label: 'm²' },
  ml: { dim: 'volume', to: 0.001, label: 'ml' }, L: { dim: 'volume', to: 1, label: 'L' },
  g: { dim: 'mass', to: 0.001, label: 'g' }, kg: { dim: 'mass', to: 1, label: 'kg' },
  'm2/L': { dim: 'coverage', to: 1, label: 'm²/L' },
  h: { dim: 'time', to: 1, label: 'h' },
  piece: { dim: 'count', to: 1, label: 'piece' }, strip: { dim: 'count', to: 1, label: 'strip' }, tin: { dim: 'count', to: 1, label: 'tin' },
  roll: { dim: 'count', to: 1, label: 'roll' }, pack: { dim: 'count', to: 1, label: 'pack' }, sheet: { dim: 'count', to: 1, label: 'sheet' },
};
const CURRENCIES = { EUR: '€', GBP: '£', USD: '$' };
const unitLabel = (u) => (UNITS[u] ? UNITS[u].label : u || '');
const convert = (v, from, to) => (from === to ? v : UNITS[from] && UNITS[to] && UNITS[from].dim === UNITS[to].dim ? v * UNITS[from].to / UNITS[to].to : null);

/* A spec's value in the unit asked for, or the fallback when the product doesn't have it (or has it in a unit that won't convert). */
function specOf(p, key, unit, fallback) {
  const r = p.specs.find(s => s.key === key);
  if (!r || r.value === '' || r.value === null) return fallback;
  if (unit === undefined) return r.value;
  if (typeof r.value !== 'number') return fallback;
  const v = convert(r.value, r.unit, unit);
  return v === null ? fallback : v;
}

/* Spec rows each type starts with. need: the editor won't save without it. */
const dimSpecs = (h = 'Height') => [{ key: 'width', label: 'Width', unit: 'cm', need: true }, { key: 'depth', label: 'Depth', unit: 'cm', need: true }, { key: 'height', label: h, unit: 'cm', need: true }];
/* A cot's own rows: its official measures (cleanCot in app-data.js, drawn by engine.js's cotLayout), each as its shop gives it. */
const COT_SPECS = [{ key: 'bedWidth', label: 'Mattress width', unit: 'cm' }, { key: 'bedLength', label: 'Mattress length', unit: 'cm' },
  { key: 'under', label: 'Clear height under it', unit: 'cm' }, { key: 'barGap', label: 'Gap between bars', unit: 'mm' },
  { key: 'mattress', label: 'Mattress thickness', unit: 'cm' }, { key: 'drawerWidth', label: 'Drawer width inside', unit: 'cm' },
  { key: 'drawerDepth', label: 'Drawer depth inside', unit: 'cm' }];
const cotValues = (c) => ({ bedWidth: c.bed && c.bed[0], bedLength: c.bed && c.bed[1], under: c.under, barGap: c.gap, mattress: c.mattress,
  drawerWidth: c.drawer && c.drawer[0], drawerDepth: c.drawer && c.drawer[1] });
/* A cot's measures (cleanCot) as spec rows in their units, and back. */
const cotRows = (c) => { const v = cotValues(c); return COT_SPECS.map(r => ({ key: r.key, label: r.label, unit: r.unit, value: typeof v[r.key] === 'number' ? Math.round(v[r.key] / UNITS[r.unit].to * 1e4) / 1e4 : null })); };
function cotView(p) {
  const m = (key) => specOf(p, key, 'm', null);
  const cot = cleanCot({ bed: [m('bedWidth'), m('bedLength')], under: m('under'), gap: m('barGap'), mattress: m('mattress'), drawer: [m('drawerWidth'), m('drawerDepth')] });
  return cot ? { cot } : {};
}
const FURNITURE_VIEW = (p) => ({ w: num(specOf(p, 'width', 'm', 0.6), 0.05, 8, 0.6), d: num(specOf(p, 'depth', 'm', 0.6), 0.05, 8, 0.6), h: num(specOf(p, 'height', 'm', 0.6), 0.004, 4, 0.6) });

/* Every type of product. group: furniture is placed in rooms, wall goes on walls, floor is laid in a room. sold: units it can be sold by (first is the default).
   view(p, perUnit): what the app needs from it; perUnit(u) gives the price for one u (or null). */
/* A length read from a spec row in cm, to the millimetre (140 cm is 1.4 m, not 1.4000000000000001). */
const nearMm = (m) => (typeof m === 'number' ? Math.round(m * 1000) / 1000 : m);
const TYPES = {
  ...Object.fromEntries(Object.entries(KINDS).map(([k, label]) => [k, { label, group: 'furniture', sold: ['piece'], specs: dimSpecs(k === 'rug' ? 'Thickness' : 'Height'), view: (p, per) => ({ ...FURNITURE_VIEW(p), price: per('piece') }) }])),
  cot: { label: KINDS.cot, group: 'furniture', sold: ['piece'], specs: [...dimSpecs(), ...COT_SPECS], view: (p, per) => ({ ...FURNITURE_VIEW(p), price: per('piece'), ...cotView(p) }) },
  wallpaper: { label: 'Wallpaper', group: 'wall', sold: ['roll', 'm2'],
    specs: [{ key: 'repeat', label: 'Pattern repeat (width)', unit: 'cm', need: true }, { key: 'rollWidth', label: 'Roll width', unit: 'cm' }, { key: 'rollLength', label: 'Roll length', unit: 'm' },
      { key: 'mural', label: 'Mural, made to measure', options: { no: 'No', yes: 'Yes' } }],
    view: (p, per) => {
      const mural = specOf(p, 'mural') === 'yes';
      return { price: mural ? per('m2') : per('roll'), wallpaper: { tile: p.image, aspect: p.imageAspect, mural, unit: mural ? 'm2' : 'roll',
        width: num(specOf(p, 'repeat', 'cm', 50), 5, 400, 50), rollW: num(specOf(p, 'rollWidth', 'cm', 53), 10, 300, 53), rollL: num(specOf(p, 'rollLength', 'cm', 1005), 50, 5000, 1005) } };
    } },
  paint: { label: 'Paint', group: 'wall', sold: ['tin', 'L'],
    specs: [{ key: 'tin', label: 'Tin size', unit: 'L', need: true }, { key: 'coverage', label: 'Covers', unit: 'm2/L', need: true }, { key: 'coats', label: 'Coats', unit: '' },
      { key: 'code', label: 'Colour code', unit: '' }, { key: 'finish', label: 'Finish', unit: '' },
      { key: 'mix', label: 'Colours', options: { no: 'One colour', yes: 'Any colour, mixed in the shop' } },
      // an enamel for wood (and metal) is what a piece of furniture's finish offers (How it's made, kits.js); a wall paint isn't
      // an enamel for tiles renews a kitchen's or a bathroom's tiles: a wall paint is for plaster (Ask Kobo's decorate keeps to those)
      { key: 'surfaces', label: 'For', options: { walls: 'Walls and ceilings', wood: 'Wood and furniture', tiles: 'Tiles' } },
      // for a finish's steps: the hours before the next coat, and a synthetic enamel's week's wait over a water-based primer
      { key: 'recoat', label: 'Next coat after', unit: 'h' },
      { key: 'base', label: 'Base', options: { water: 'Water', solvent: 'Solvent (a synthetic enamel)' } }],
    view: (p, per) => {
      const tinL = num(specOf(p, 'tin', 'L', 4), 0.1, 30, 4), perL = per('L');
      return { price: per('tin') ?? (perL !== null ? perL * tinL : null),
        paint: { tinL, coverage: num(specOf(p, 'coverage', 'm2/L', 10), 2, 25, 10), coats: num(Math.round(specOf(p, 'coats', '', 2)), 1, 4, 2),
          code: str(String(specOf(p, 'code', undefined, '')), 40), finish: str(String(specOf(p, 'finish', undefined, '')), 30), mix: specOf(p, 'mix') === 'yes',
          wood: specOf(p, 'surfaces') === 'wood', tiles: specOf(p, 'surfaces') === 'tiles', recoat: num(specOf(p, 'recoat', 'h', null), 0.5, 336, null), solvent: specOf(p, 'base') === 'solvent' } };
    } },
  moulding: { label: 'Moulding', group: 'wall', sold: ['strip', 'm'],
    specs: [{ key: 'width', label: 'Face width', unit: 'mm', need: true }, { key: 'thickness', label: 'Thickness', unit: 'mm', need: true }, { key: 'length', label: 'Strip length', unit: 'm', need: true },
      { key: 'shape', label: 'Shape', options: MOULD_SHAPES }],
    view: (p, per) => {
      const len = specOf(p, 'length', 'm', 2.4), perM = per('m');
      return { price: per('strip') ?? (perM !== null ? perM * len : null),
        moulding: mouldSize({ face: specOf(p, 'width', 'm', 0.02), depth: specOf(p, 'thickness', 'm', 0.01), len, shape: specOf(p, 'shape') }) };
    } },
  /* Laminate, parquet, tiles, vinyl, carpet. The picture is a straight-down photo cut so it tiles; "repeat" is the width of floor it shows.
     With a pack size it's bought in whole packs (priced per pack); without, by the m². */
  flooring: { label: 'Flooring', group: 'floor', sold: ['pack', 'm2'],
    specs: [{ key: 'pack', label: 'One pack covers', unit: 'm2' }, { key: 'repeat', label: 'Width the picture shows', unit: 'cm', need: true },
      { key: 'surface', label: 'Surface', options: FLOOR_SURFACES }],
    view: (p, per) => {
      const pack = num(specOf(p, 'pack', 'm2', null), 0.05, 100, null), perM2 = per('m2'), s = specOf(p, 'surface');
      return { price: pack ? per('pack') ?? (perM2 !== null ? perM2 * pack : null) : perM2,
        flooring: { tile: p.image, aspect: p.imageAspect, width: num(specOf(p, 'repeat', 'cm', 100), 10, 1000, 100), pack, unit: pack ? 'pack' : 'm2', surface: hasKey(FLOOR_SURFACES, s) ? s : 'wood' } };
    } },
  /* A fabric to cover a sofa, its cushions or a headboard, an upholsterer's work (a piece's work stacks, processes.js): sold by the
     metre off a roll its width. Its surface (the soft SURFACES, finish.js) draws it; its photo, when it has one, tiled at the width
     of fabric the photo shows (repeat). Martindale rubs: how much wear it takes (a sofa's cover wants 20,000 or more). */
  fabric: { label: 'Fabric', group: 'covers', sold: ['m'],
    specs: [{ key: 'width', label: 'Width', unit: 'cm', need: true }, { key: 'surface', label: 'Surface', options: FABRIC_SURFACES },
      { key: 'repeat', label: 'Width the picture shows', unit: 'cm' }, { key: 'composition', label: 'Made of', unit: '' },
      { key: 'rubs', label: 'Martindale rubs', unit: '' }, { key: 'code', label: 'Colour code', unit: '' }],
    view: (p, per) => ({ price: per('m'), fabric: { tile: p.image, aspect: p.imageAspect, width: num(nearMm(specOf(p, 'width', 'm', 1.4)), 0.3, 4, 1.4),
      repeat: num(nearMm(specOf(p, 'repeat', 'm', 0.5)), 0.02, 5, 0.5), surface: hasKey(FABRIC_SURFACES, specOf(p, 'surface')) ? specOf(p, 'surface') : 'weave',
      composition: str(String(specOf(p, 'composition', undefined, '')), 60), rubs: num(specOf(p, 'rubs', '', null), 1000, 500000, null),
      code: str(String(specOf(p, 'code', undefined, '')), 40) } }) },
  /* An adhesive vinyl film for furniture, doors or a wall (d-c-fix and the like): sold by the roll (its width and length), or by the
     metre off one. Its surface draws it (a wood printed on it takes the fine grain, a gloss reflects); its photo, when it has one,
     tiled at the width it shows. A piece's films are counted in rolls from the faces they cover (processes.js, filmLines). */
  film: { label: 'Adhesive film', group: 'covers', sold: ['roll', 'm'],
    specs: [{ key: 'rollWidth', label: 'Roll width', unit: 'cm', need: true }, { key: 'rollLength', label: 'Roll length', unit: 'm', need: true },
      { key: 'surface', label: 'Surface', options: FILM_SURFACES }, { key: 'repeat', label: 'Width the picture shows', unit: 'cm' }, { key: 'code', label: 'Code', unit: '' }],
    view: (p, per) => {
      const rollL = num(specOf(p, 'rollLength', 'm', 2), 0.5, 100, 2), perM = per('m');
      return { price: per('roll') ?? (perM !== null ? perM * rollL : null), film: { tile: p.image, aspect: p.imageAspect, rollW: num(nearMm(specOf(p, 'rollWidth', 'm', 0.45)), 0.1, 3, 0.45), rollL,
        repeat: num(nearMm(specOf(p, 'repeat', 'm', 0.5)), 0.02, 5, 0.5), surface: hasKey(FILM_SURFACES, specOf(p, 'surface')) ? specOf(p, 'surface') : 'foil', code: str(String(specOf(p, 'code', undefined, '')), 40) } };
    } },
  /* Wood to make things from (How it's made cuts cabinets from it): a sheet's length, width and thickness, its material, and whether
     the shop cuts it to size. Sold by the sheet, or by the m² (then a sheet is its area at that price). */
  board: { label: 'Board', group: 'wood', sold: ['sheet', 'm2'],
    specs: [{ key: 'length', label: 'Length', unit: 'mm', need: true }, { key: 'width', label: 'Width', unit: 'mm', need: true }, { key: 'thickness', label: 'Thickness', unit: 'mm', need: true },
      { key: 'material', label: 'Material', options: BOARD_MATERIALS }, { key: 'cut', label: 'Cuts to size', options: { no: 'No', yes: 'Yes, in the shop' } }],
    view: (p, per) => {
      const len = num(specOf(p, 'length', 'm', 2.44), 0.2, 6, 2.44), wid = num(specOf(p, 'width', 'm', 1.22), 0.05, 3, 1.22), perM2 = per('m2'), mat = specOf(p, 'material');
      return { price: per('sheet') ?? (perM2 !== null ? perM2 * len * wid : null),
        board: { len, wid, thick: num(specOf(p, 'thickness', 'm', 0.018), 0.002, 0.1, 0.018), material: hasKey(BOARD_MATERIALS, mat) ? mat : 'pine', cut: specOf(p, 'cut') === 'yes' } };
    } },
};

/* ---------- Cleaning what comes from storage (other people's shops: untrusted) ---------- */
const SPEC_KEY = /^[a-z][\w-]{0,30}$/;
function cleanSpec(r) {
  if (!r || typeof r !== 'object' || !strIs(SPEC_KEY, r.key)) return null;
  const value = typeof r.value === 'number' && isFinite(r.value) ? Math.round(r.value * 1e6) / 1e6 : str(r.value, 60);
  return { key: r.key, label: str(r.label, 40, r.key), value, unit: str(r.unit, 12), price: num(r.price, 0, 1e6, null), currency: hasKey(CURRENCIES, r.currency) ? r.currency : 'EUR' };
}
function cleanCatalogProduct(p, variantUrl) {
  p = p && typeof p === 'object' ? p : {};
  const type = hasKey(TYPES, p.type) ? p.type : 'box', T = TYPES[type], vs = KINDS[type] ? cleanVariants(p, variantUrl) : null;
  const specs = (Array.isArray(p.specs) ? p.specs.slice(0, 30) : []).map(cleanSpec).filter(Boolean).filter((s, i, a) => a.findIndex(x => x.key === s.key) === i);
  const make = SPEC_KINDS.has(type) ? productMake(p.make) : null;
  return { id: strIs(/^[\w-]{1,40}$/, p.id) ? p.id : newId('p'), type, name: str(p.name, 80, 'Product'), about: str(p.about, 600), material: str(p.material, 60),
    unit: T.sold.includes(p.unit) ? p.unit : T.sold[0], price: num(p.price, 0, 1e6, null), currency: hasKey(CURRENCIES, p.currency) ? p.currency : 'EUR',
    color: strIs(HEX, p.color) ? p.color : '#d4dad5', image: strIs(ASSET, p.image) ? p.image : null, imageAspect: num(p.imageAspect, 0.05, 20, 1),
    model: strIs(ASSET, p.model) ? p.model : null, specs, ...(make ? { make } : {}), ...(KINDS[type] ? surfaceFields({ surface: p.surface, trim: p.trim }) : {}),
    ...(vs || {}) };
}
/* ---------- Variants: one product in other covers, colours, frames or finishes (IKEA's style picker, a vendor's options) ----------
   A product's `styles` are its choices, in order (at most three of STYLE_NAMES), and each of its `variants` (at most VARIANTS_MAX,
   the product itself among them, IKEA's first) is a real article: its id, its `pick` (a value for each style), the `design` IKEA
   names it by when the picks don't say it, its price, link, colour, surface and trim. A variant's link is its own, else made from its
   shop's `variantUrl` ({id} the variant's id, {code} its last part: IKEA's article number), which IKEA sends on to the article's page.
   Every variant is the product's size: tools/fetch_ikea.py never keeps one of another size. Placing one copies it onto the piece
   (withVariant), and Shopping buys that article. */
const STYLE_NAMES = { cover: 'Cover', colour: 'Colour', frame: 'Frame', finish: 'Finish' }, VARIANTS_MAX = 60;
function cleanVariants(p, variantUrl) {
  const styles = (Array.isArray(p.styles) ? p.styles : []).filter(x => hasKey(STYLE_NAMES, x)).filter((x, i, a) => a.indexOf(x) === i).slice(0, 3);
  if (!styles.length || !Array.isArray(p.variants)) return null;
  const tpl = typeof variantUrl === 'string' && LINK.test(variantUrl) && variantUrl.length <= 200 ? variantUrl : null;
  const variants = p.variants.slice(0, VARIANTS_MAX).map(v => {
    if (!v || typeof v !== 'object' || !strIs(VARIANT_ID, v.id) || !Array.isArray(v.pick) || v.pick.length !== styles.length) return null;
    const pick = v.pick.map(x => str(x, 60));
    if (pick.some(x => !x)) return null;
    const made = tpl && tpl.split('{id}').join(encodeURIComponent(v.id)).split('{code}').join(encodeURIComponent(v.id.split('-').pop()));
    return { id: v.id, pick, ...(str(v.design, 80) ? { design: str(v.design, 80) } : {}), price: num(v.price, 0, 1e6, null),
      url: safeUrl(v.url) || safeUrl(made), color: strIs(HEX, v.color) ? v.color : '#d4dad5', ...surfaceFields({ surface: v.surface, trim: v.trim }) };
  }).filter(Boolean).filter((v, i, a) => a.findIndex(x => x.id === v.id) === i);
  return variants.length > 1 ? { styles, variants } : null;
}
/* Which variant a product, or a piece placed from it, is: the one it was placed as, else the product itself, else the first. */
const variantNow = (p) => p.variants.find(v => v.id === p.variant) || p.variants.find(v => v.id === p.id) || p.variants[0];
const variantName = (v) => v.design || v.pick.join(' / ');
/* The product as one of its variants: that variant's name (the product's own before its design, then the variant's, as IKEA names
   them), price, link, colour, surface and trim, and `variant`, its id. Null when the product has no such variant. Pure. */
function withVariant(p, id) {
  const v = p && Array.isArray(p.variants) ? p.variants.find(x => x.id === id) : null;
  if (!v) return null;
  const tail = ', ' + variantName(variantNow(p)), name = String(p.name || '');
  const base = name.toLowerCase().endsWith(tail.toLowerCase()) ? name.slice(0, -tail.length) : name.split(', ')[0];
  const { surface, trim, ...rest } = p;
  return { ...rest, name: `${base}, ${variantName(v)}`.slice(0, 80), price: v.price, url: v.url || p.url, color: v.color,
    ...(v.surface ? { surface: v.surface } : {}), ...(v.trim ? { trim: v.trim } : {}), variant: v.id };
}
/* The variant to show when someone picks `value` for style i: the one that keeps what the other styles are now (POÄNG's frame when its
   cover changes), else the first with that value. Pure. */
function pickVariant(p, i, value, nowId) {
  const vs = (p && p.variants) || [], now = vs.find(v => v.id === nowId) || vs[0];
  return vs.find(v => v.pick[i] === value && v.pick.every((x, j) => j === i || !now || x === now.pick[j])) || vs.find(v => v.pick[i] === value) || null;
}
/* A style's values, in IKEA's order, each with the colour its chip shows (a frame's its trim's) and the variant it would pick. */
function styleValues(p, i, nowId) {
  const seen = new Map(), frame = p.styles[i] === 'frame';
  for (const v of p.variants) if (!seen.has(v.pick[i])) seen.set(v.pick[i], { value: v.pick[i], color: frame && v.trim ? v.trim.color : v.color });
  return [...seen.values()].map(x => ({ ...x, id: (pickVariant(p, i, x.value, nowId) || {}).id }));
}
/* How a product you buy opens (its structure, design.js): the layout, and the runners and hinges that set how its drawers and doors
   move (soft, push). None of what Kobo cuts (boards, finish, a maker's holes): a shop's product isn't cut by Kobo. Null with no layout:
   it's shown in 3D only. */
function productMake(m) {
  const spec = m && typeof m === 'object' ? cleanLayout(m.spec) : null;
  if (!spec || spec.frame) return null;      // a metal frame is one Kobo works out, never how a shop's product opens
  // how a shop's product is hung is its maker's to say: Kobo only hangs the pieces it makes
  if (spec.base.type === 'wall') spec.base = { type: 'none', h: 0 };
  return { spec, ...(hasKey(RUNNERS, m.runners) ? { runners: m.runners } : {}), ...(hasKey(HINGES, m.hinges) ? { hinges: m.hinges } : {}) };
}
/* How the products of catalogues Kobo copied in (IKEA's) open, set by an admin from a product's 3D view (settings/structures): a
   product's make (productMake) by its ref. Kept apart from the product because those catalogues are bundled: saving one through For
   shops would store a copy that hides every later refresh of the bundled file. */
const STRUCTURE_REF = /^shop:[\w-]{1,80}:[\w-]{1,40}$/, STRUCTURES = 500;
function cleanStructures(d) {
  const src = d && typeof d === 'object' && d.products && typeof d.products === 'object' && !Array.isArray(d.products) ? d.products : {}, products = {};
  for (const [ref, m] of Object.entries(src).slice(0, STRUCTURES)) { const c = STRUCTURE_REF.test(ref) ? productMake(m) : null; if (c) products[ref] = c; }
  return { products };
}
function cleanOffer(o) {
  if (!o || typeof o !== 'object' || !strIs(/^[\w-]{1,40}$/, o.productId)) return null;
  return { id: strIs(/^[\w-]{1,40}$/, o.id) ? o.id : newId('o'), productId: o.productId, url: safeUrl(o.url), sku: str(o.sku, 40),
    price: num(o.price, 0, 1e6, null), currency: hasKey(CURRENCIES, o.currency) ? o.currency : null, unit: hasKey(UNITS, o.unit) ? o.unit : null };
}
/* Affiliate tracking Kobo adds to a vendor's links (docs/CATALOG.md): wrap the link in a network's deep link
   (Awin, CJ, Impact, Tradedoubler: a template with {url}), or add a parameter (Amazon: tag=yourtag-21). */
const LINK = /^https:\/\/[^\s"'<>]+$/;
function cleanAffiliate(a) {
  if (!a || typeof a !== 'object') return null;
  const disclosure = str(a.disclosure, 300);
  if (a.mode === 'wrap' && typeof a.template === 'string' && LINK.test(a.template) && a.template.includes('{url}') && a.template.length <= 400) return { mode: 'wrap', template: a.template, disclosure };
  if (a.mode === 'param' && strIs(/^[\w-]{1,30}$/, a.param) && strIs(/^[\w.-]{1,60}$/, a.value)) return { mode: 'param', param: a.param, value: a.value, disclosure };
  return null;
}
/* A link with tracking added: a = { mode: 'wrap', template } or { mode: 'param', param, value }. */
function trackedUrl(a, url) {
  if (!url || !a || !a.mode) return url;
  let out = url;
  if (a.mode === 'wrap') out = a.template.split('{url}').join(encodeURIComponent(url));
  else { try { const u = new URL(url); u.searchParams.set(a.param, a.value); out = u.toString(); } catch (e) { return url; } }
  return LINK.test(out) ? out : url;
}
/* Kobo's affiliate programmes (Settings, admins only; settings/affiliates): one per shop website, each adding its tracking to
   every link to that website, whichever vendor's product it is. hosts: the website's domain, which covers its subdomains
   (amazon.es is www.amazon.es too). A programme can have no tracking yet and still keep prices on the shop's site (Amazon's rule). */
const HOST = /^(?=.{3,80}$)([a-z0-9-]+\.)+[a-z]{2,}$/;
const cleanHost = (h) => String(h || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '').replace(/^www\./, '');
function cleanProgramme(p) {
  if (!p || typeof p !== 'object') return null;
  const hosts = [...new Set((Array.isArray(p.hosts) ? p.hosts : []).slice(0, 6).map(cleanHost).filter(h => HOST.test(h)))];
  if (!hosts.length) return null;
  const a = cleanAffiliate(p) || { mode: '', disclosure: str(p.disclosure, 300) };
  return { id: strIs(/^[\w-]{1,40}$/, p.id) ? p.id : newId('a'), name: str(p.name, 60) || hosts[0], hosts, ...a, priceOnSite: !!p.priceOnSite };
}
const cleanAffiliates = (d) => ({ programmes: (d && Array.isArray(d.programmes) ? d.programmes.slice(0, 30) : []).map(cleanProgramme).filter(Boolean) });
const hostOf = (url) => { try { return new URL(url).hostname.toLowerCase(); } catch (e) { return ''; } };
function programmeFor(url) {
  const h = typeof url === 'string' ? hostOf(url) : '';
  return (h && S.affiliates.programmes.find(p => p.hosts.some(x => h === x || h.endsWith('.' + x)))) || null;
}
/* Where a "Shop" link really goes. Rooms keep the plain link; the tracking is added when the link is drawn, so a new affiliate
   ID reaches every room already made: the programme for the link's website, else what the vendor carried before Settings
   existed. ref is a product's "shop:<vendor>:<product>". */
const vendorOf = (ref) => (typeof ref === 'string' && ref.startsWith('shop:') ? S.shops.get(ref.split(':')[1]) || null : null);
const priceOnSite = (ref, url) => !!(vendorOf(ref) || {}).priceOnSite || !!(programmeFor(url) || {}).priceOnSite;
function buyLink(url, ref) {
  const v = vendorOf(ref), prog = programmeFor(url), a = prog && prog.mode ? prog : v && v.affiliate, href = trackedUrl(a, url);
  return { href, sponsored: !!href && href !== url, vendor: v, disclosure: (a && a.disclosure) || '' };
}
const cleanLocation = (l) => (l && typeof l === 'object' && (l.name || l.address) ? { name: str(l.name, 60), address: str(l.address, 160), map: safeUrl(l.map) } : null);

/* A brand's colour chart, kept compact in its vendor document (a paint's, a fabric's or an adhesive film's: `type`, paint when it's
   left out, so the charts kept before there were others read as they did): ranges of colours that share a line name, tin, coverage, coats, finish
   and link pattern, each colour a row [id, name, code, hex, tin when it differs]. Each colour becomes a paint product and its offer
   (rangeProducts), marked with its range, so saving the vendor writes the compact ranges, not a thousand products. A link pattern
   can hold {id}, {code}, {slug} (the name as a page address: "Rojo Inglés" -> rojo-ingles) and {q} (the name as search words).
   A colour can also have a link of its own, its product's own page (`links`, by colour id), which wins over the pattern: Bruguer's
   ready-made colours each link to their own Amazon listing, and the pattern, Bruguer's page for the range, is for those Amazon doesn't
   sell (docs/CATALOG.md, "Built-in catalogues"; never a search). */
const RANGE_ID = /^[a-z][\w-]{0,15}$/, COLOUR_ID = /^[\w-]{1,30}$/, MAX_CHARTED = 4000;
const slugOf = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const searchWords = (s) => s.split(/\s+/).filter(Boolean).map(encodeURIComponent).join('+');
const ownLink = (links, id) => (links && typeof links === 'object' && Object.prototype.hasOwnProperty.call(links, id) ? links[id] : null);
const RANGE_TYPES = ['paint', 'fabric', 'film'];
function cleanRange(r) {
  if (!r || typeof r !== 'object' || !strIs(RANGE_ID, r.id) || !Array.isArray(r.colours)) return null;
  const type = RANGE_TYPES.includes(r.type) ? r.type : 'paint';
  // a colour's row: [id, name, code, hex], then a paint's tin when it differs, a film's surface when it differs from its line's
  const colours = r.colours.slice(0, MAX_CHARTED).filter(c => Array.isArray(c) && strIs(COLOUR_ID, c[0]) && strIs(HEX, c[3])).map(c => {
    const row = [c[0], str(c[1], 60), str(c[2], 40), c[3].toLowerCase()];
    if (type === 'film') return hasKey(FILM_SURFACES, c[4]) ? [...row, c[4]] : row;
    const tin = type === 'paint' ? num(c[4], 0.1, 30, null) : null;
    return tin ? [...row, tin] : row;
  }).filter((c, i, a) => a.findIndex(x => x[0] === c[0]) === i);
  const okLink = (u) => typeof u === 'string' && LINK.test(u) && u.length <= 300;
  const links = Object.fromEntries(colours.map(c => [c[0], ownLink(r.links, c[0])]).filter(([, u]) => okLink(u)));
  // a photo of a colour, a vendor's own upload (an asset id, as a product's picture), with its aspect; imageW: the width of it the photos show, in cm
  const images = Object.fromEntries(colours.map(c => [c[0], ownLink(r.images, c[0])]).filter(([, im]) => im && typeof im === 'object' && strIs(ASSET, im.src))
    .map(([id, im]) => [id, { src: im.src, aspect: num(im.aspect, 0.05, 20, 1) }]));
  const common = { id: r.id, line: str(r.line, 60), about: str(r.about, 600), link: okLink(r.link) ? r.link : null, links, colours,
    ...(Object.keys(images).length ? { images, imageW: num(r.imageW, 2, 500, 50) } : {}) };
  if (type === 'fabric') return { type, ...common, width: num(r.width, 30, 400, 140), surface: hasKey(FABRIC_SURFACES, r.surface) ? r.surface : 'weave',
    price: num(r.price, 0, 10000, null), composition: str(r.composition, 60), rubs: num(r.rubs, 1000, 500000, null) };
  if (type === 'film') return { type, ...common, rollW: num(r.rollW, 10, 300, 45), rollL: num(r.rollL, 0.5, 100, 2), surface: hasKey(FILM_SURFACES, r.surface) ? r.surface : 'foil',
    price: num(r.price, 0, 10000, null) };
  return { id: r.id, line: str(r.line, 60), about: str(r.about, 600), finish: str(r.finish, 30), tin: num(r.tin, 0.1, 30, 4), coverage: num(r.coverage, 2, 25, 10),
    coats: num(Math.round(r.coats), 1, 4, 2), link: okLink(r.link) ? r.link : null, links, colours,
    ...(r.wood === true ? { wood: true } : {}),             // its maker sells it for wood (an enamel), not for walls
    ...(r.tiles === true && r.wood !== true ? { tiles: true } : {}),   // or for tiles (a kitchen's, a bathroom's), not plain walls
    ...(num(r.recoat, 0.5, 336, null) ? { recoat: num(r.recoat, 0.5, 336, null) } : {}),   // hours before the next coat, from its maker's page
    ...(r.solvent === true ? { solvent: true } : {}) };     // a synthetic (solvent) enamel, not a water-based one
}
const rangeLink = (r, c) => (ownLink(r.links, c[0]) ? safeUrl(ownLink(r.links, c[0])) : r.link ? safeUrl(r.link.split('{id}').join(encodeURIComponent(c[0])).split('{code}').join(encodeURIComponent(c[2]))
  .split('{slug}').join(slugOf(c[1])).split('{q}').join(searchWords(c[1] || c[2]))) : null);
function rangeProducts(ranges) {
  const products = [], offers = [], row = (key, label, value, unit) => ({ key, label, value, unit, price: null, currency: 'EUR' });
  for (const r of ranges) for (const c of r.colours) {
    if (products.length >= MAX_CHARTED) break;
    const id = `${r.id}-${c[0]}`.slice(0, 40);
    if (r.type === 'fabric' || r.type === 'film') {
      const im = r.images && ownLink(r.images, c[0]), fabric = r.type === 'fabric';
      products.push({ id, type: r.type, name: c[1] || c[2] || 'Colour', about: r.about, material: fabric ? r.composition : '', unit: fabric ? 'm' : 'roll', price: r.price, currency: 'EUR',
        color: c[3], image: im ? im.src : null, imageAspect: im ? im.aspect : 1, model: null, line: r.line, range: r.id,
        specs: [...(fabric ? [row('width', 'Width', r.width, 'cm'), row('surface', 'Surface', r.surface, ''), ...(r.composition ? [row('composition', 'Made of', r.composition, '')] : []),
          ...(r.rubs ? [row('rubs', 'Martindale rubs', r.rubs, '')] : [])]
          : [row('rollWidth', 'Roll width', r.rollW, 'cm'), row('rollLength', 'Roll length', r.rollL, 'm'), row('surface', 'Surface', c[4] || r.surface, '')]),
          row('code', fabric ? 'Colour code' : 'Code', c[2], ''), ...(im ? [row('repeat', 'Width the picture shows', r.imageW, 'cm')] : [])] });
      offers.push({ id: 'o-' + id, productId: id, url: rangeLink(r, c), sku: '', price: null, currency: null, unit: null });
      continue;
    }
    products.push({ id, type: 'paint', name: c[1] || c[2] || 'Colour', about: r.about, material: '', unit: 'tin', price: null, currency: 'EUR', color: c[3],
      image: null, imageAspect: 1, model: null, line: r.line, range: r.id,
      specs: [row('tin', 'Tin size', c[4] || r.tin, 'L'), row('coverage', 'Covers', r.coverage, 'm2/L'), row('coats', 'Coats', r.coats, ''), row('code', 'Colour code', c[2], ''), row('finish', 'Finish', r.finish, ''),
        ...(r.wood ? [row('surfaces', 'For', 'wood', '')] : r.tiles ? [row('surfaces', 'For', 'tiles', '')] : []), ...(r.recoat ? [row('recoat', 'Next coat after', r.recoat, 'h')] : []),
        ...(r.solvent ? [row('base', 'Base', 'solvent', '')] : [])] });
    offers.push({ id: 'o-' + id, productId: id, url: rangeLink(r, c), sku: '', price: null, currency: null, unit: null });
  }
  return { products, offers };
}

/* A product as old shops saved it (kind, sizes in metres, paint / wallpaper / moulding blocks, its own price and link): product + offer. */
function legacyProduct(p, variantUrl) {
  p = p && typeof p === 'object' ? p : {};
  const row = (key, label, value, unit) => ({ key, label, value, unit });
  let type = hasKey(KINDS, p.kind) || hasKey(MATERIALS, p.kind) ? p.kind : 'box', specs = [], unit, image = p.photo, aspect = 1;
  if (type === 'paint') { const t = p.paint || {}; specs = [row('tin', 'Tin size', t.tinL, 'L'), row('coverage', 'Covers', t.coverage, 'm2/L'), row('coats', 'Coats', t.coats, ''), row('code', 'Colour code', t.code, ''), row('finish', 'Finish', t.finish, '')]; unit = 'tin'; }
  else if (type === 'wallpaper') { const t = p.wallpaper || {}; specs = [row('repeat', 'Pattern repeat (width)', t.width, 'cm'), row('rollWidth', 'Roll width', t.rollW, 'cm'), row('rollLength', 'Roll length', typeof t.rollL === 'number' ? t.rollL / 100 : t.rollL, 'm'), row('mural', 'Mural, made to measure', t.mural ? 'yes' : 'no', '')]; unit = t.unit === 'm2' ? 'm2' : 'roll'; image = t.tile; aspect = t.aspect; }
  else if (type === 'moulding') { const t = p.moulding || {}; specs = [row('width', 'Face width', typeof t.face === 'number' ? t.face * 1000 : t.face, 'mm'), row('thickness', 'Thickness', typeof t.depth === 'number' ? t.depth * 1000 : t.depth, 'mm'), row('length', 'Strip length', t.len, 'm'), row('shape', 'Shape', t.shape, '')]; unit = 'strip'; }
  else specs = [row('width', 'Width', p.w * 100, 'cm'), row('depth', 'Depth', p.d * 100, 'cm'), row('height', type === 'rug' ? 'Thickness' : 'Height', p.h * 100, 'cm'),
    ...(type === 'cot' && cleanCot(p.cot) ? cotRows(cleanCot(p.cot)) : [])];
  const product = cleanCatalogProduct({ id: p.id, type, name: p.name, about: p.about, unit, price: p.price, color: p.color, image, imageAspect: aspect, model: p.model, make: p.make,
    surface: p.surface, trim: p.trim, styles: p.styles, variants: p.variants, specs: specs.filter(s => s.value !== undefined && s.value !== null && !(typeof s.value === 'number' && !isFinite(s.value))) }, variantUrl);
  return { product, offer: cleanOffer({ id: 'o-' + product.id, productId: product.id, url: p.url }) };
}

function cleanVendor(s, id) {
  s = s && typeof s === 'object' ? s : {};
  let products, offers;
  const variantUrl = typeof s.variantUrl === 'string' && LINK.test(s.variantUrl) && s.variantUrl.length <= 200 ? s.variantUrl : null;
  if (Array.isArray(s.offers)) {
    products = (Array.isArray(s.products) ? s.products.slice(0, 400) : []).map(x => cleanCatalogProduct(x, variantUrl));
    offers = s.offers.slice(0, 800).map(cleanOffer).filter(o => o && products.some(p => p.id === o.productId));
  } else {                                // an old shop: one offer per product, with the product's link
    const old = (Array.isArray(s.products) ? s.products.slice(0, 400) : []).map(x => legacyProduct(x, variantUrl));
    products = old.map(x => x.product); offers = old.map(x => x.offer);
  }
  const ranges = (Array.isArray(s.ranges) ? s.ranges.slice(0, 30) : []).map(cleanRange).filter(Boolean).filter((r, i, a) => a.findIndex(x => x.id === r.id) === i);
  const charted = rangeProducts(ranges);
  return { id, name: str(s.name, 60, 'Shop'), url: safeUrl(s.url), about: str(s.about, 400), logo: strIs(ASSET, s.logo) ? s.logo : null, curated: !!s.curated,
    locations: (Array.isArray(s.locations) ? s.locations.slice(0, 20) : []).map(cleanLocation).filter(Boolean),
    products: [...products, ...charted.products], offers: [...offers, ...charted.offers], ranges, updatedAt: num(s.updatedAt, 0, 1e14, 0),
    affiliate: cleanAffiliate(s.affiliate), priceOnSite: !!s.priceOnSite, ...(variantUrl ? { variantUrl } : {}) };     // priceOnSite: the shop's rules keep prices on its own site (Amazon)
}
const cleanShop = cleanVendor;

/* ---------- Prices ---------- */
/* The price of one `unit` of a product at an offer: the offer's own, else the product's, else the first spec row with a price.
   A spec row's price is for one of what the product is sold by (a strip, a metre), whatever unit the row's value is in. */
function priceOf(p, o, unit) {
  const from = (amount, u) => { if (amount === null || amount === undefined) return null; const k = convert(1, unit, u); return k === null ? null : amount * k; };
  const own = o && o.price !== null ? from(o.price, o.unit || p.unit) : null;
  if (own !== null) return own;
  const base = p.price !== null ? from(p.price, p.unit) : null;
  if (base !== null) return base;
  const row = p.specs.find(s => s.price !== null);
  return row ? from(row.price, p.unit) : null;
}

/* ---------- RAL ----------
   RAL Classic is a colour standard most paint shops can mix (src/data/ral.json, inlined as RAL: its flat colours, each with a screen
   colour from Wikipedia's list). Every paint in the catalogue gets its RAL (`ral`, set by allProducts): exactly when its colour code is
   one ("RAL 7016": PROA's enamels), else the nearest RAL when it is close enough on screen ("≈ RAL 7035"). A paint Amazon doesn't sell
   (Bruguer's mixed colours, Titanlux's chart, eleven Dux colours) also gets `standIn`: the nearest RAL colour Amazon does sell, when it
   is close enough, until its own tin turns up there (the owner, 4 December 2026: "Use RAL until we find the equivalent in Amazon").
   Close is CIEDE2000 (ΔE00) in CIELAB, the difference people see: about 1 only side by side and to a trained eye, 2 to 3 noticeable
   side by side, over 5 another colour. Both sides are screen colours, so even 0 means close, never the same paint. */
const RAL_CODE = /^RAL\s*(\d{4})$/i;
/* How close counts, in ΔE00. RAL_NEAR decides which colours say "≈ RAL" (a default). RAL_STAND_IN, which offer another brand's tin,
   is the owner's: strict, 3, close side by side (4 December 2026, "Keep it strict (3)"). That day 3 gave 17 of Bruguer's 384 mixed
   colours, 15 of Titanlux's 852 and one Dux colour a stand-in; 5 would have given 57, 96 and 6, many visibly another colour. */
const RAL_NEAR = 5, RAL_STAND_IN = 3;
function hexLab(hex) {                       // sRGB (D65) to CIELAB
  const n = parseInt(String(hex).slice(1), 16), lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const r = lin((n >> 16 & 255) / 255), g = lin((n >> 8 & 255) / 255), b = lin((n & 255) / 255);
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const x = f((r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047), y = f(r * 0.2126729 + g * 0.7151522 + b * 0.072175), z = f((r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
function deltaE00([L1, a1, b1], [L2, a2, b2]) {
  const rad = Math.PI / 180, p7 = (c) => Math.sqrt(c ** 7 / (c ** 7 + 25 ** 7));
  const G = 0.5 * (1 - p7((Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2)), A1 = a1 * (1 + G), A2 = a2 * (1 + G);
  const C1 = Math.hypot(A1, b1), C2 = Math.hypot(A2, b2), hue = (a, b) => (a === 0 && b === 0 ? 0 : (Math.atan2(b, a) / rad + 360) % 360);
  const h1 = hue(A1, b1), h2 = hue(A2, b2), both = C1 * C2 !== 0;
  let dh = both ? h2 - h1 : 0; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360;
  const dL = L2 - L1, dC = C2 - C1, dH = 2 * Math.sqrt(C1 * C2) * Math.sin(dh / 2 * rad), L = (L1 + L2) / 2, C = (C1 + C2) / 2;
  const H = !both ? h1 + h2 : Math.abs(h1 - h2) <= 180 ? (h1 + h2) / 2 : (h1 + h2 + (h1 + h2 < 360 ? 360 : -360)) / 2;
  const T = 1 - 0.17 * Math.cos((H - 30) * rad) + 0.24 * Math.cos(2 * H * rad) + 0.32 * Math.cos((3 * H + 6) * rad) - 0.2 * Math.cos((4 * H - 63) * rad);
  const SL = 1 + 0.015 * (L - 50) ** 2 / Math.sqrt(20 + (L - 50) ** 2), SC = 1 + 0.045 * C, SH = 1 + 0.015 * C * T;
  const RT = -2 * p7(C) * Math.sin(60 * Math.exp(-(((H - 275) / 25) ** 2)) * rad);
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}
let ralCache = null;
const ralTable = () => ralCache || (ralCache = RAL.colours.map(([code, name, hex]) => ({ code, name, hex, lab: hexLab(hex) })));
/* The colour in list nearest to lab, and how near (ΔE00). CIEDE2000 is slow (about 1,400 paints against 194 RAL colours), so it only
   weighs the 12 nearest by plain Lab distance; for every built-in colour within RAL_NEAR that gives the same answer as weighing them
   all (infra/test/catalog.test.mjs). */
function ralNearest(lab, list, k = 12) {
  const few = [];                          // [squared Lab distance, colour], nearest first
  for (const r of list) {
    const q = (lab[0] - r.lab[0]) ** 2 + (lab[1] - r.lab[1]) ** 2 + (lab[2] - r.lab[2]) ** 2;
    if (few.length < k || q < few[few.length - 1][0]) { let i = few.length; while (i > 0 && few[i - 1][0] > q) i--; few.splice(i, 0, [q, r]); if (few.length > k) few.pop(); }
  }
  let best = null;
  for (const [, r] of few) { const d = deltaE00(lab, r.lab); if (!best || d < best.d) best = { r, d }; }
  return best;
}
const onAmazon = (url) => /(^|\.)amazon\.[a-z.]+$/.test(hostOf(url || ''));
/* Marks the catalogue's paints with their RAL and stand-in (by ref too, for the shopping list: paintStandIn). The RAL colours Amazon
   sells are the paints whose code is a RAL and whose link is an Amazon listing; when several lines sell one, the first listed wins
   (PROA's water-based Proalux before its solvent enamels). */
const ralStandIns = new Map();
function ralMark(views) {
  const table = ralTable(), byCode = new Map(table.map(r => [r.code, r])), sold = [], paints = views.filter(p => p.kind === 'paint' && p.paint && !p.paint.mix);
  ralStandIns.clear();
  for (const p of paints) {
    const m = RAL_CODE.exec(p.paint.code), r = m && byCode.get(m[1]);
    p.ral = r ? { code: r.code, name: r.name, exact: true, d: 0 } : null;
    if (r && onAmazon(p.url) && !sold.some(s => s.code === r.code)) sold.push({ ...r, p });
  }
  for (const p of paints) {
    if (p.ral || !HEX.test(p.color || '')) continue;
    const lab = hexLab(p.color), near = ralNearest(lab, table), round = (d) => Math.round(d * 10) / 10;
    if (near.d <= RAL_NEAR) p.ral = { code: near.r.code, name: near.r.name, exact: false, d: round(near.d) };
    const s = !onAmazon(p.url) && sold.length ? ralNearest(lab, sold) : null;
    if (s && s.d <= RAL_STAND_IN) { p.standIn = { ref: s.r.p.ref, url: s.r.p.url, code: s.r.code, name: s.r.name, shop: shopName(s.r.p), d: round(s.d) }; ralStandIns.set(p.ref, p.standIn); }
  }
}
const paintStandIn = (ref) => { if (!shopViews) allProducts(); return ralStandIns.get(ref) || null; };

/* ---------- What the rest of the app reads ---------- */
/* One product at one offer, in the shape rooms, walls and the shopping list use (and copy into homes). */
function productView(v, p, o) {
  const T = TYPES[p.type], per = (u) => priceOf(p, o, u), out = T.view(p, per), onSite = v.priceOnSite || !!(programmeFor(o && o.url) || {}).priceOnSite;
  return { ref: `shop:${v.id}:${p.id}`, id: p.id, kind: p.type, name: p.name, about: p.about, material: p.material, color: p.color, photo: ['wallpaper', 'paint', 'flooring', 'fabric', 'film'].includes(p.type) ? null : p.image,
    image: p.image, model: p.model, w: 0.6, d: 0.6, h: 0.6, ...out, price: onSite ? null : out.price ?? null, priceOnSite: onSite, currency: (o && o.currency) || p.currency,
    url: (o && o.url) || null, sku: (o && o.sku) || '', shop: v.name, line: p.line || '', shopId: v.id, shopUrl: v.url, curated: v.curated, editable: false,
    ...(p.make ? { make: p.make } : {}), ...(p.surface ? { surface: p.surface } : {}), ...(p.trim ? { trim: p.trim } : {}),
    ...(p.variants ? { styles: p.styles, variants: onSite ? p.variants.map(x => ({ ...x, price: null })) : p.variants } : {}) };
}
/* Every product anyone can use: Kobo's basics (furniture and boards), then each vendor's offers, then the tools, fixings and supplies
   How it's made uses (toolProducts and fixingProducts, assembly.js), last so they don't crowd Everything. The vendors' part is kept
   until a vendor or Kobo's affiliate programmes change (catalogueChanged): a brand's colour chart is over a thousand paints, and the
   screens ask for the catalogue often. Callers copy a product before changing it (cleanProduct, cleanPaint). */
let shopViews = null;
const catalogueChanged = () => { shopViews = null; };
function allProducts() {
  if (!shopViews) {
    shopViews = []; const seen = new Set();
    for (const [, v] of S.shops) {
      const byId = new Map(v.products.map(p => [p.id, p]));
      for (const o of v.offers) {
        const p = byId.get(o.productId), ref = p && `shop:${v.id}:${p.id}`;
        if (!p || seen.has(ref)) continue;
        seen.add(ref);
        const view = productView(v, p, o), set = S.structures.products[ref];
        if (set && !view.make && SPEC_KINDS.has(view.kind)) view.make = set;      // a structure an admin set (settings/structures); a vendor's own wins
        shopViews.push(view);
      }
    }
    ralMark(shopViews);
  }
  return [...[...BASICS, ...BASIC_BOARDS].map(b => ({ ...b })), ...shopViews, ...toolProducts(), ...fixingProducts()];
}

/* ---------- Saving a vendor ---------- */
const myShop = () => S.shops.get(S.uid) || null;
/* The vendors this person can edit: their own shop, and any vendor at all for Kobo's admins. */
const editableVendors = () => [...S.shops.values()].filter(v => v.id === S.uid || S.isAdmin);
async function saveVendor(v) {                // a colour chart's products go back as its compact ranges
  const own = v.products.filter(p => !p.range), ids = new Set(own.map(p => p.id));
  const body = JSON.parse(JSON.stringify({ name: v.name, url: v.url, about: v.about, logo: v.logo, curated: !!v.curated && S.isAdmin, locations: v.locations,
    products: own, offers: v.offers.filter(o => ids.has(o.productId)), ranges: v.ranges || [], affiliate: v.affiliate || null, priceOnSite: !!v.priceOnSite, updatedAt: Date.now() }));
  await S.db.doc('shops/' + (v.id || S.uid)).set(body);
}
const saveShop = saveVendor;
/* How a product opens (productMake), saved by an admin for a catalogue Kobo copied in (settings/structures); null takes it out, so
   the product shows in 3D only. Read again first, so two admins working on different products don't undo each other. */
async function saveStructure(ref, make) {
  if (!STRUCTURE_REF.test(ref)) throw new Error('bad-ref');
  let now = S.structures;
  try { const d = await S.db.doc('settings/structures').get(); now = cleanStructures(d && d.exists ? d.data() : null); } catch (e) { /* the copy we have */ }
  const products = { ...now.products }, c = make && productMake(make);
  if (c) products[ref] = c; else delete products[ref];
  const doc = cleanStructures({ products });
  await S.db.doc('settings/structures').set(JSON.parse(JSON.stringify(doc)));
  S.structures = doc; catalogueChanged(); render();
}
/* Kobo's affiliate programmes, saved by an admin from Settings. */
async function saveAffiliates(list) {
  const doc = cleanAffiliates({ programmes: list });
  await S.db.doc('settings/affiliates').set(JSON.parse(JSON.stringify(doc)));
  S.affiliates = doc; catalogueChanged();
}

/* ---------- A product put on a wall or a floor ----------
   What a pick writes, whoever picks: the studio's pickers (ui/studio/walls.jsx, room.jsx) and Ask Kobo's decorate (ask.js) both go
   through these, so a look Kobo made is kept exactly as one picked by hand. f: a wall part's finish (cleanFinish); r: a room. */
/* A paint for a painted or panelled finish: a ready-made colour sets the finish's colour; one mixed in the shop keeps the colour and
   the code typed for it. null: the person's own colour, not from a shop. */
function setFinishPaint(f, p) {
  if (!p) f.paint = null;
  else if (p.paint.mix) f.paint = cleanPaint({ ref: p.ref, name: p.name, shop: shopName(p), url: p.url, price: p.price, ...p.paint, mix: true, color: f.color, code: f.paint && f.paint.mix ? f.paint.code : '' });
  else { f.color = p.color; f.paint = shopPaint(p); }
}
/* A shop's wallpaper (a product with its tile), at its own width. Whether the finish is papered is the caller's (its type). */
function setFinishPaper(f, p) {
  const wp = p.wallpaper;
  f.img = cleanImg({ src: '/_blob/' + wp.tile, aspect: wp.aspect, width: wp.width, mural: wp.mural, name: p.name, ref: p.ref, shop: p.shop, url: p.url, price: p.price, unit: wp.unit, rollW: wp.rollW, rollL: wp.rollL });
  f.imgW = wp.width;
}
/* An adhesive film: the finish becomes it, keeping its own colour for when it's painted again. false: no film Kobo can use. */
function setFinishFilm(f, p) {
  const film = p && coverFromProduct(p, 'film');
  if (!film) return false;
  f.film = film; f.type = 'film';
  return true;
}
/* A floor: one of Kobo's own (a pick with kobo, a key of FLOORS) or a shop's flooring, keeping the room's extra for cuts. */
function setRoomFloor(r, p) {
  if (p.kobo) { r.floor = p.kobo; r.flooring = null; } else r.flooring = shopFlooring(p, r.flooring);
}
/* A shop's moulding as a frame or a rail keeps it; null: any moulding, which Kobo draws plain and leaves off the shopping list. */
const shopMoulding = (p) => (p ? cleanMoulding({ ref: p.ref, name: p.name, shop: p.shop, url: p.url, price: p.price, ...p.moulding }) : null);

/* ---------- Products in words: who sells one, and a moulding's or a board's size as shops label it (screens and How it's made) ---------- */
/* Who sells a product, with its line when it has one ("Bruguer Dux enamel, gloss"): on cards, and what a paint's copy keeps as its shop. */
const shopName = (p) => (p.line ? `${p.shop} ${p.line}` : p.shop || '');
/* A moulding's size the way shops label it: face × thickness in mm, and the strip's length. */
const mm = (m) => Math.round(m * 1000);
const mouldText = (m) => `${MOULD_SHAPES[m.shape]} · ${mm(m.face)} × ${mm(m.depth)} mm · ${uRun(m.len, 2)} strip`;
/* A board's sheet the way wood shops label it: material, length × width × thickness in mm, and whether they cut it to size. */
const boardText = (b) => `${BOARD_MATERIALS[b.material]} · ${mm(b.len)} × ${mm(b.wid)} × ${mm(b.thick)} mm${b.cut ? ' · cut to size' : ''}`;
