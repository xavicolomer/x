/* =====================================================================
   Kobo's tool comparisons (src/data/compare/*.json, docs/CATALOG.md "Comparisons"): the words, the spec formatting and the check
   every article must pass. Pure, an ES module: the app loads it with the articles (compare/articles.js, a lazy import()), the build
   reads it to write kobo.design's pages (tools/compare-pages.mjs), and the tests check the articles with it.

   An article compares makers' published specifications, never tests of our own: each product's numbers come from its maker's page
   (`source`), and its photo is the maker's. Its price (`price`) is what a named seller's own page asked on the day it was read: a
   big Spanish DIY shop for hand tools, whose makers sell only through shops, and the maker's own European store for printers and
   lasers, which are sold direct (the owner, 11 December 2026). Never Amazon's pictures or prices: Amazon's rules allow those only
   through its product API, which isn't open to Kobo yet. So the links to Amazon carry no Associates tag either (his choice, the
   same day): Amazon's agreement lets a site that tags its links show prices only from that API.
   ===================================================================== */
/* The articles, in the order the Catalogue and kobo.design list them: the tools a Kobo cabinet takes first, then the machines. */
export const COMPARE_ORDER = ['drill-drivers', 'board-saws', 'sanders', 'clamps', '3d-printers', 'resin-printers', 'laser-cutters'];

/* What each product is in its article: one pick and one for a smaller budget in every article, then any that go further and any
   worth a look for one reason (its badge says which). */
export const ROLES = {
  pick: { en: 'Our pick', es: 'Nuestra elección' },
  value: { en: 'On a budget', es: 'Con poco presupuesto' },
  'step-up': { en: 'Step up', es: 'Para ir más allá' },
  alternative: { en: 'Also consider', es: 'Otra opción' },
};
export const ROLE_ORDER = ['pick', 'value', 'step-up', 'alternative'];

export const WORDS = {
  en: {
    compare: 'Compare before you buy', compareShort: 'Compare',
    matters: 'What matters', side: 'Side by side', verdict: 'Our verdict', products: 'The tools',
    forWho: 'Who it’s for', kit: 'In the box', good: 'Good', bad: 'Not so good',
    amazon: 'See it on Amazon', maker: 'Maker’s page',
    none: '—', yes: 'Yes', no: 'No', kitUnknown: 'Check the listing',
    price: 'Price', about: 'about', at: 'at', noPrice: 'none found',
    how: 'How we compare: with what each maker publishes on its own page. We haven’t tested these tools ourselves, so this can’t tell you how long one lasts or how it feels in use. Prices are rounded, from the shop or maker named on each, as its site showed them in the month given. They change often, and other shops may charge less.',
    checked: 'Checked',
    all: 'All comparisons', back: 'Back to the Catalogue', made: 'Made with Kobo', photo: 'Photo',
  },
  es: {
    compare: 'Compara antes de comprar', compareShort: 'Comparar',
    matters: 'Lo que importa', side: 'Lado a lado', verdict: 'Nuestra conclusión', products: 'Las herramientas',
    forWho: 'Para quién', kit: 'En la caja', good: 'A favor', bad: 'En contra',
    amazon: 'Ver en Amazon', maker: 'Página del fabricante',
    none: '—', yes: 'Sí', no: 'No', kitUnknown: 'Mira el anuncio',
    price: 'Precio', about: 'unos', at: 'en', noPrice: 'no lo hemos encontrado',
    how: 'Cómo comparamos: con lo que cada fabricante publica en su propia página. No hemos probado estas herramientas, así que esto no te dice cuánto dura cada una ni qué tal va en el uso. Los precios están redondeados y son los de la tienda o el fabricante que se indica en cada uno, tal como los mostraba su web en el mes indicado. Cambian a menudo, y otras tiendas pueden cobrar menos.',
    checked: 'Revisado',
    all: 'Todas las comparativas', back: 'Volver al Catálogo', made: 'Hecho con Kobo', photo: 'Foto',
  },
};
export const LANGS = ['en', 'es'];

/* A number as each language writes it: 1.3 and 1,630 in English, 1,3 and 1630 in Spanish (Spanish groups from five digits). */
const NUM = { en: new Intl.NumberFormat('en-GB', { maximumFractionDigits: 2 }), es: new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 }) };
export const numText = (n, lang) => NUM[lang === 'es' ? 'es' : 'en'].format(n);
/* A size written in the data ("153.36 × 77.76 × 165", "4.75") takes the decimal comma in Spanish. */
const decimals = (s, lang) => (lang === 'es' ? s.replace(/(\d)\.(\d)/g, '$1,$2') : s);

/* A row's label, its unit after it: "Weight (kg)". */
export const rowLabel = (row, lang) => (row.unit ? `${row[lang]} (${row.unit})` : row[lang]);
/* A spec's value as shown: a number in the language's way, a yes or a no, words in both languages, a size as written; nothing given
   by the maker is a dash. */
export function specText(v, lang) {
  const W = WORDS[lang] || WORDS.en;
  if (v === null || v === undefined || v === '') return W.none;
  if (typeof v === 'boolean') return v ? W.yes : W.no;
  if (typeof v === 'number') return numText(v, lang);
  if (typeof v === 'object') return decimals(String(v[lang] ?? v.en ?? ''), lang) || W.none;
  return decimals(String(v), lang);
}
/* A product's label in its article: its badge when it has one, else its role's. */
export const roleText = (p, lang) => (p.badge ? p.badge[lang] : (ROLES[p.role] || ROLES.alternative)[lang]);
/* The products in the order they're shown: the pick, the budget one, then the rest as the article lists them. */
export const ordered = (a) => [...a.products].sort((x, y) => ROLE_ORDER.indexOf(x.role) - ROLE_ORDER.indexOf(y.role));
/* A product's Amazon listing: the plain /dp/ page, never a search, and never tagged while the articles show prices (above). */
export const amazonUrl = (asin) => `https://www.amazon.es/dp/${asin}/`;

/* ---------- Prices: what a seller's own page asked (`price`: {eur, date, url, at, for?}, null when none was found) ---------- */
/* How near a price is shown, so it reads as the guide it is and a few euros' change on the maker's site doesn't make it wrong.
   TODO(owner): the rounding. Until then: whole euros under 100, the nearest 5 under 1,000, the nearest 10 above. */
export function roundPrice(eur) {
  const step = eur < 100 ? 1 : eur < 1000 ? 5 : 10;
  return Math.max(step, Math.round(eur / step) * step);
}
const EUR = { en: new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }), es: new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }) };
const MONTH = { en: new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }), es: new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' }) };
/* "about €90" / "unos 90 €", with what that price buys when it isn't the product the article names ("with two batteries"), or the
   words for no price. where: with the seller, "about €90 at Leroy Merlin". */
export function priceText(p, lang, where = false) {
  const W = WORDS[lang] || WORDS.en, pr = p.price;
  if (!pr) return W.noPrice;
  const amount = `${W.about} ${EUR[lang === 'es' ? 'es' : 'en'].format(roundPrice(pr.eur))}`;
  const at = where ? `${amount} ${W.at} ${pr.at}` : amount;
  return pr.for ? `${at} (${pr.for[lang] || pr.for.en})` : at;
}
/* The month it was read: "December 2026" / "diciembre de 2026". */
export const priceMonth = (p, lang) => (p.price ? MONTH[lang === 'es' ? 'es' : 'en'].format(new Date(`${p.price.date}T00:00:00Z`)) : '');
/* Where kobo.design serves a product's photo (tools/compare_photos.py makes it; the repo never holds it). */
export const PHOTO_DIR = 'img/compare';
export const photoPath = (p) => `/${PHOTO_DIR}/${p.id}.webp`;
/* Whether a person has opened its Amazon listing and seen it's this product (the gallery's check). Every product is linked
   either way (the owner, 10 December 2026); this records the check, and the build counts those still waiting. */
export const listingChecked = (p) => !!(p.listing && /^\d{4}-\d{2}-\d{2}$/.test(p.listing.date || ''));

/* ---------- The check: what an article must be before it's built or published. A list of problems, empty when it's fine. ---------- */
/* How many products an article compares: ten, the owner's number (10 December 2026), past which a buyer reads a catalogue, not a comparison. */
export const MAX_PRODUCTS = 10;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/, ASIN = /^B[0-9A-Z]{9}$/, DATE = /^\d{4}-\d{2}-\d{2}$/;
const text = (s, max = 2000) => typeof s === 'string' && s.trim().length > 0 && s.length <= max;
const both = (o, max) => !!o && typeof o === 'object' && LANGS.every(l => text(o[l], max));
/* Anything that says a price in the words: a price is only ever the product's `price`, with its date and where it was read. */
const PRICEY = /€|\beur\b|\bprecio\b|\bprice[sd]?\b/i;
function* strings(o) { if (typeof o === 'string') yield o; else if (o && typeof o === 'object') for (const v of Object.values(o)) yield* strings(v); }
export function checkArticle(a) {
  const out = [], at = (s) => out.push(`${(a && a.id) || '?'}: ${s}`);
  if (!a || typeof a !== 'object') return ['not an article'];
  if (!SLUG.test(a.id || '')) at('its id isn’t a slug');
  if (!DATE.test(a.checked || '')) at('no date it was checked');
  if (typeof a.icon !== 'string' || !SLUG.test(a.icon)) at('no icon');
  if (a.tool !== null && (typeof a.tool !== 'string' || !/^[a-z0-9]+$/.test(a.tool))) at('its tool isn’t a TOOLS key or null');
  for (const l of LANGS) {
    const t = a[l];
    if (!t || !SLUG.test(t.slug || '')) at(`${l}: no slug`);
    for (const k of ['title', 'short', 'intro', 'verdict']) if (!t || !text(t[k], k === 'title' ? 90 : k === 'short' ? 200 : 1600)) at(`${l}: no ${k}, or too long`);
  }
  if (!Array.isArray(a.matters) || a.matters.length < 3 || a.matters.length > 6) at('3 to 6 points in What matters');
  else a.matters.forEach((m, i) => { if (!both(m, 600)) at(`What matters ${i + 1}: both languages`); });
  const rows = Array.isArray(a.rows) ? a.rows : [], keys = rows.map(r => r && r.key);
  if (rows.length < 3) at('at least 3 rows in the table');
  rows.forEach((r, i) => { if (!r || !/^[a-z][a-z0-9_]*$/.test(r.key || '') || !text(r.en, 40) || !text(r.es, 40) || !(r.unit === null || text(r.unit, 8))) at(`row ${i + 1}: key, en, es, unit`); });
  if (new Set(keys).size !== keys.length) at('two rows with the same key');
  const ps = Array.isArray(a.products) ? a.products : [];
  if (ps.length < 2 || ps.length > MAX_PRODUCTS) at(`2 to ${MAX_PRODUCTS} products`);
  for (const r of ['pick', 'value']) if (ps.filter(p => p && p.role === r).length !== 1) at(`exactly one ${r}`);
  const ids = new Set(), asins = new Set();
  for (const p of ps) {
    const pat = (s) => at(`${(p && p.id) || '?'}: ${s}`);
    if (!p || typeof p !== 'object') { at('a product that isn’t one'); continue; }
    if (!SLUG.test(p.id || '') || ids.has(p.id)) pat('its id is missing or used twice'); ids.add(p.id);
    if (!text(p.name, 80) || !text(p.model, 40)) pat('no name or model');
    if (!ASIN.test(p.asin || '') || asins.has(p.asin)) pat('its ASIN is missing, malformed or used twice'); asins.add(p.asin);
    let src = null; try { src = new URL(p.source); } catch {}
    if (!src || src.protocol !== 'https:' || /amazon\./.test(src.hostname) || /[?&](q|k|search)=|\/search\b/.test(p.source)) pat('its source must be the maker’s own page, never a search or a shop');
    if (!ROLES[p.role]) pat('its role is none of pick, value, step-up, alternative');
    if (p.badge !== undefined && !both(p.badge, 40)) pat('its badge needs both languages');
    // the maker's own photo, copied to kobo.design (tools/compare_photos.py), never Amazon's (its API, not open to us yet)
    let ph = null; try { ph = new URL(p.photo && p.photo.src); } catch {}
    if (!ph || ph.protocol !== 'https:' || /amazon\.|media-amazon|ssl-images-amazon/.test(ph.hostname) || !text(p.photo.credit, 40)) pat('its photo is the maker’s own, https, with whose it is ({src, credit})');
    if (p.listing !== null && !(p.listing && DATE.test(p.listing.date || '') && text(p.listing.title, 300))) pat('its listing is null until checked, then {date, title}');
    // a price a named seller's own product page asked on a day: never Amazon's, never a search's
    const pr = p.price;
    let pu = null; try { pu = new URL(pr && pr.url); } catch {}
    if (pr !== null && !(pr && typeof pr.eur === 'number' && isFinite(pr.eur) && pr.eur > 0 && pr.eur < 100000 && DATE.test(pr.date || '')
      && pu && pu.protocol === 'https:' && !/amazon\./.test(pu.hostname) && !/[?&](q|k|query|search)=|\/search\b/.test(pr.url)
      && text(pr.at, 40) && (pr.for === undefined || both(pr.for, 80))))
      pat('its price is null when none was found, else {eur, date, url, at}: a seller’s own product page and its name (and `for`, in both languages, when it buys something else)');
    const specs = p.specs && typeof p.specs === 'object' ? p.specs : null;
    if (!specs) pat('no specs');
    else {
      for (const k of keys) if (!(k in specs)) pat(`no ${k} (null when the maker doesn’t give it)`);
      for (const k of Object.keys(specs)) {
        const v = specs[k];
        if (!keys.includes(k)) pat(`a spec ${k} with no row`);
        else if (!(v === null || typeof v === 'boolean' || (typeof v === 'number' && isFinite(v)) || text(v, 60) || both(v, 60))) pat(`${k} must be a number, words, yes or no, or null`);
      }
    }
    for (const l of LANGS) {
      const t = p[l];
      if (!t || !text(t.for, 200) || !(t.kit === null || text(t.kit, 300))) pat(`${l}: who it’s for, and what’s in the box (null until the listing is checked)`);
      for (const k of ['good', 'bad']) if (!t || !Array.isArray(t[k]) || t[k].length < 1 || t[k].length > 4 || !t[k].every(s => text(s, 220))) pat(`${l}: 1 to 4 lines of ${k}`);
    }
    if (LANGS.some(l => p[l] && (p[l].good || []).length !== (p.en.good || []).length)) pat('as many good lines in each language');
    if (LANGS.some(l => p[l] && (p[l].bad || []).length !== (p.en.bad || []).length)) pat('as many bad lines in each language');
  }
  const words = { ...a, products: ps.map(p => (p && typeof p === 'object' ? { ...p, price: undefined } : p)) };
  for (const s of strings(words)) if (PRICEY.test(s)) { at(`says a price: “${s.slice(0, 60)}”`); break; }
  return out;
}
/* The products whose Amazon listing nobody has checked yet: the build counts them (every product is linked either way). */
export const uncheckedListings = (a) => (a.products || []).filter(p => !listingChecked(p)).map(p => `${a.id}/${p.id} (${p.asin})`);
