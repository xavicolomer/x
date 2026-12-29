/* The tool comparisons (src/data/compare, src/compare/format.js, tools/compare-pages.mjs): every article passes its check, the check
   catches what it must (a price in the words, a price without its seller, a search for a source, two picks, a missing spec), the specs
   and prices read right in both languages, and kobo.design's pages come out whole: each with its other language, every product's
   Amazon link plain (never tagged while the pages show prices), each price with its seller and month, nothing unescaped, and a maker's
   photo, credited, only where it has been fetched. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, copyFileSync, existsSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { checkArticle, specText, rowLabel, amazonUrl, listingChecked, ordered, COMPARE_ORDER, MAX_PRODUCTS, WORDS, roundPrice, priceText, priceMonth } from '../../src/compare/format.js';
import { comparePages } from '../../tools/compare-pages.mjs';

const SRC = new URL('../../src/', import.meta.url), LANDING = new URL('../../landing/', import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(`data/compare/${f}`, SRC), 'utf8'));
const ARTICLES = COMPARE_ORDER.map(id => read(`${id}.json`));
const copy = (o) => JSON.parse(JSON.stringify(o));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

test('every article file is listed, and every listed one passes its check', () => {
  const files = readdirSync(new URL('data/compare/', SRC)).filter(f => f.endsWith('.json')).map(f => f.slice(0, -5)).sort();
  assert.deepEqual(files, [...COMPARE_ORDER].sort());
  for (const a of ARTICLES) assert.deepEqual(checkArticle(a), [], a.id);
});

test('slugs are unique in each language, and a tool named is one of kits.js’s TOOLS', () => {
  for (const l of ['en', 'es']) assert.equal(new Set(ARTICLES.map(a => a[l].slug)).size, ARTICLES.length, l);
  const kits = readFileSync(new URL('kits.js', SRC), 'utf8'), tools = kits.slice(kits.indexOf('const TOOLS = {'), kits.indexOf('\n};', kits.indexOf('const TOOLS = {')));
  for (const a of ARTICLES.filter(x => x.tool)) assert.match(tools, new RegExp(`\\n  ${a.tool}: \\[`), a.id);
});

test('the check catches a price in the words, a bad price, a search, two picks, a spec missing and a listing without its date', () => {
  const a = ARTICLES[0];
  const price = copy(a); price.en.verdict += ' It costs €99.';
  assert.ok(checkArticle(price).some(s => /says a price/.test(s)));
  // a price is a number with its day, its seller's own page and the seller's name; never Amazon's, never a search
  const ok = { eur: 89.9, date: '2026-12-11', url: 'https://www.leroymerlin.es/productos/x-82246351.html', at: 'Leroy Merlin' };
  const priced = (pr) => { const b = copy(a); b.products[0].price = pr; return checkArticle(b).filter(s => /price/.test(s)); };
  assert.deepEqual(priced(ok), []);
  assert.deepEqual(priced(null), []);
  assert.deepEqual(priced({ ...ok, for: { en: 'with two batteries', es: 'con dos baterías' } }), []);
  for (const bad of [undefined, { ...ok, at: '' }, { ...ok, eur: '89' }, { ...ok, eur: 0 }, { ...ok, date: 'December' }, { ...ok, url: 'https://www.amazon.es/dp/B09PLLDCG4/' },
    { ...ok, url: 'https://www.manomano.es/busqueda?q=drill' }, { ...ok, url: 'http://example.es/x' }, { ...ok, for: { en: 'with two batteries' } }])
    assert.ok(priced(bad).length > 0, JSON.stringify(bad));
  // the seller's name and the page's address may say what they like: only the article's words are read for prices
  assert.deepEqual(priced({ ...ok, url: 'https://example.es/precio/taladro-price-list' }), []);
  const search = copy(a); search.products[0].source = 'https://www.amazon.es/s?k=drill';
  assert.ok(checkArticle(search).some(s => /maker’s own page/.test(s)));
  const picks = copy(a); picks.products[1].role = 'pick';
  assert.ok(checkArticle(picks).some(s => /exactly one pick/.test(s)));
  const gap = copy(a); delete gap.products[0].specs[a.rows[0].key];
  assert.ok(checkArticle(gap).some(s => /null when the maker/.test(s)));
  const amazonPhoto = copy(a); amazonPhoto.products[0].photo = { src: 'https://m.media-amazon.com/images/I/x.jpg', credit: 'Amazon' };
  assert.ok(checkArticle(amazonPhoto).some(s => /photo is the maker’s own/.test(s)));
  const noCredit = copy(a); noCredit.products[0].photo = { src: 'https://www.bosch-diy.com/x.png' };
  assert.ok(checkArticle(noCredit).some(s => /photo/.test(s)));
  const listing = copy(a); listing.products[0].listing = { title: 'x' };
  assert.ok(checkArticle(listing).some(s => /listing/.test(s)));
  const langs = copy(a); langs.products[0].es.good.pop();
  assert.ok(checkArticle(langs).some(s => /as many good lines/.test(s)));
  // ten at most (the owner's number): one more, under an id and ASIN of its own, is refused
  const many = copy(a); while (many.products.length <= MAX_PRODUCTS) { const p = copy(a.products.at(-1)); p.id += `-${many.products.length}`; p.asin = `B0TEST${String(many.products.length).padStart(4, '0')}`; many.products.push(p); }
  assert.deepEqual(checkArticle(many), [`${a.id}: 2 to ${MAX_PRODUCTS} products`]);
});

test('specs read as each language writes them', () => {
  assert.equal(specText(1.3, 'en'), '1.3');
  assert.equal(specText(1.3, 'es'), '1,3');
  assert.equal(specText(1630, 'en'), '1,630');
  assert.equal(specText(1630, 'es'), '1630');
  assert.equal(specText(24000, 'es'), '24.000');
  assert.equal(specText(null, 'en'), '—');
  assert.equal(specText(true, 'es'), 'Sí');
  assert.equal(specText({ en: '1.0, without a battery', es: '1,0, sin batería' }, 'es'), '1,0, sin batería');
  assert.equal(specText('153.36 × 77.76 × 165', 'es'), '153,36 × 77,76 × 165');
  assert.equal(rowLabel({ en: 'Weight', es: 'Peso', unit: 'kg' }, 'es'), 'Peso (kg)');
  assert.equal(amazonUrl('B09PLLDCG4'), 'https://www.amazon.es/dp/B09PLLDCG4/');
  assert.equal(amazonUrl('B09PLLDCG4', 'kobo-21'), 'https://www.amazon.es/dp/B09PLLDCG4/', 'never tagged');
  assert.deepEqual(ordered(ARTICLES[0]).slice(0, 2).map(p => p.role), ['pick', 'value']);
  assert.equal(listingChecked({ listing: null }), false);
  assert.equal(listingChecked({ listing: { date: '2026-12-10', title: 'Bosch EasyDrill' } }), true);
});

test('prices read as a guide, in each language’s way, with their seller and month', () => {
  // the default rounding (the owner's to change): whole euros under 100, fives under 1,000, tens above; never down to nothing
  assert.deepEqual([8.8, 89.99, 99.6, 141.16, 249, 1349, 2799].map(roundPrice), [9, 90, 100, 140, 250, 1350, 2800]);
  assert.equal(roundPrice(0.4), 1);
  const p = { price: { eur: 1349, date: '2026-12-11', url: 'https://www.prusa3d.com/p/core-one-plus/', at: 'Prusa Research', for: { en: 'assembled', es: 'montada' } } };
  assert.equal(priceText(p, 'en'), 'about €1,350 (assembled)');
  assert.equal(priceText(p, 'en', true), 'about €1,350 at Prusa Research (assembled)');
  assert.equal(priceText(p, 'es', true).replace(/\u00a0/g, ' '), 'unos 1350 € en Prusa Research (montada)');
  assert.equal(priceText({ price: { ...p.price, eur: 12345.4, for: undefined } }, 'es').replace(/\u00a0/g, ' '), 'unos 12.350 €');
  assert.equal(priceText({ price: null }, 'en'), WORDS.en.noPrice);
  assert.equal(priceMonth(p, 'en'), 'December 2026');
  assert.equal(priceMonth(p, 'es'), 'diciembre de 2026');
  assert.equal(priceMonth({ price: null }, 'en'), '');
  // every product has been looked for: a price or null, never left out
  for (const a of ARTICLES) for (const x of a.products) assert.ok('price' in x, `${a.id}/${x.id}`);
});

test('kobo.design’s pages: each language, each with its pair, every product’s Amazon link plain, and its price with where and when', () => {
  const root = mkdtempSync(join(tmpdir(), 'kobo-compare-'));
  try {
    for (const f of ['sitemap.xml', 'llms.txt']) copyFileSync(new URL(f, LANDING), join(root, f));
    // one photo fetched (a stand-in file): only its card shows a photo, with whose it is
    mkdirSync(join(root, 'img', 'compare'), { recursive: true });
    writeFileSync(join(root, 'img', 'compare', `${ARTICLES[0].products[0].id}.webp`), 'x');
    const arts = copy(ARTICLES);
    comparePages(arts, root);
    const at = (p) => join(root, ...p.split('/').filter(Boolean), 'index.html');
    for (const p of ['/tools/', '/es/herramientas/']) assert.ok(existsSync(at(p)), p);
    let amazon = 0;
    for (const a of arts) for (const [l, dir] of [['en', 'tools'], ['es', 'es/herramientas']]) {
      const html = readFileSync(at(`/${dir}/${a[l].slug}/`), 'utf8');
      assert.match(html, new RegExp(`<html lang="${l}">`));
      // hreflang pairs point at pages that exist
      for (const m of html.matchAll(/hreflang="(en|es)" href="https:\/\/kobo\.design([^"]+)"/g)) assert.ok(existsSync(at(m[2])), `${a.id} ${l} → ${m[2]}`);
      assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/, 'no scripts but the structured data');
      // one plain link a product, checked or not: no tag, nothing sponsored, no Associates sentence (Amazon's agreement lets a site
      // that tags its links show prices only from its product API)
      const links = [...html.matchAll(/<a [^>]*href="https:\/\/www\.amazon\.es\/dp\/([^"]*)"[^>]*>/g)];
      assert.deepEqual(links.map(m => m[1]).sort(), a.products.map(p => `${p.asin}/`).sort(), `${a.id} ${l}`);
      for (const m of links) assert.match(m[0], /rel="noopener"/);
      assert.doesNotMatch(html, /tag=|sponsored|Amazon Associate|Afiliado de Amazon/);
      // each product's price, with its seller and month linked to the page it was read on, and the table's row of them
      for (const p of a.products) {
        assert.ok(html.includes(`<b>${esc(WORDS[l].price)}:</b> ${esc(priceText(p, l, true))}`), `${a.id}/${p.id} ${l}: its price`);
        if (p.price) assert.ok(html.includes(`<a href="${esc(p.price.url)}" target="_blank" rel="noopener"><time datetime="${p.price.date.slice(0, 7)}">${priceMonth(p, l)}</time></a>`), `${a.id}/${p.id} ${l}: its month`);
      }
      assert.ok(html.includes(`<tr><th scope="row">${WORDS[l].price}</th>`), `${a.id} ${l}: the table's price row`);
      amazon += links.length;
      JSON.parse(html.slice(html.indexOf('<script type="application/ld+json">') + 35, html.indexOf('</script>')));
    }
    assert.equal(amazon, 2 * arts.reduce((n, a) => n + a.products.length, 0), 'every product, in each language');
    const first = ARTICLES[0], drill = readFileSync(at(`/tools/${first.en.slug}/`), 'utf8'), taladro = readFileSync(at(`/es/herramientas/${first.es.slug}/`), 'utf8');
    assert.equal((drill.match(/<img /g) || []).length, 1, 'only the photo that was fetched');
    assert.ok(drill.includes(`src="/img/compare/${first.products[0].id}.webp"`) && drill.includes(`Photo: ${first.products[0].photo.credit}`));
    assert.ok(taladro.includes(`Foto: ${first.products[0].photo.credit}`));
    assert.equal((readFileSync(at(`/tools/${ARTICLES[1].en.slug}/`), 'utf8').match(/<img /g) || []).length, 0);
    const sitemap = readFileSync(join(root, 'sitemap.xml'), 'utf8');
    // the hardware guides' own entries aside (guides.test.mjs)
    assert.equal((sitemap.replace(/<!-- guides:[\s\S]*<!-- \/guides -->/, '').match(/<loc>/g) || []).length, 2 + 2 + arts.length * 2);
    comparePages(arts, root);            // again: the marked block is replaced, not added twice
    assert.equal(readFileSync(join(root, 'sitemap.xml'), 'utf8'), sitemap);
    assert.equal((readFileSync(join(root, 'llms.txt'), 'utf8').match(/## Tool comparisons/g) || []).length, 1);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
