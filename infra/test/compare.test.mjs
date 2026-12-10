/* The tool comparisons (src/data/compare, src/compare/format.js, tools/compare-pages.mjs): every article passes its check, the check
   catches what it must (a price, a search for a source, two picks, a missing spec), the specs read right in both languages, and
   kobo.design's pages come out whole: each with its other language, every product's Amazon link tagged and said, nothing unescaped, and
   a maker's photo, credited, only where it has been fetched. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, mkdtempSync, copyFileSync, existsSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { checkArticle, specText, rowLabel, amazonUrl, listingChecked, ordered, COMPARE_ORDER, MAX_PRODUCTS, AMAZON_TAG, tagsHere, WORDS } from '../../src/compare/format.js';
import { comparePages } from '../../tools/compare-pages.mjs';

const SRC = new URL('../../src/', import.meta.url), LANDING = new URL('../../landing/', import.meta.url);
const read = (f) => JSON.parse(readFileSync(new URL(`data/compare/${f}`, SRC), 'utf8'));
const ARTICLES = COMPARE_ORDER.map(id => read(`${id}.json`));
const copy = (o) => JSON.parse(JSON.stringify(o));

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

test('the check catches a price, a search, two picks, a spec missing and a listing without its date', () => {
  const a = ARTICLES[0];
  const price = copy(a); price.en.verdict += ' It costs €99.';
  assert.ok(checkArticle(price).some(s => /price/.test(s)));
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
  assert.equal(amazonUrl('B09PLLDCG4', 'kobo-21'), 'https://www.amazon.es/dp/B09PLLDCG4/?tag=kobo-21');
  assert.deepEqual(ordered(ARTICLES[0]).slice(0, 2).map(p => p.role), ['pick', 'value']);
  assert.equal(listingChecked({ listing: null }), false);
  assert.equal(listingChecked({ listing: { date: '2026-12-10', title: 'Bosch EasyDrill' } }), true);
  // the tag is an Associates id, used only on the sites the account lists
  assert.match(AMAZON_TAG, /^[a-z0-9-]+-2[01]$/);
  for (const h of ['kobo.design', 'app.kobo.design']) assert.equal(tagsHere(h), true, h);
  for (const h of ['localhost', '127.0.0.1', 'claude.ai', 'notkobo.design', 'kobo.design.example.com', '']) assert.equal(tagsHere(h), false, h);
});

test('kobo.design’s pages: each language, each with its pair, and every product’s Amazon link tagged and said', () => {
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
      assert.doesNotMatch(html, /€/);
      assert.doesNotMatch(html, /<script(?! type="application\/ld\+json")/, 'no scripts but the structured data');
      // one link a product, checked or not, with Kobo's tag, marked sponsored, and Amazon's sentence before the first
      const links = [...html.matchAll(/<a [^>]*href="https:\/\/www\.amazon\.es\/dp\/([^"]*)"[^>]*>/g)];
      assert.deepEqual(links.map(m => m[1]).sort(), a.products.map(p => `${p.asin}/?tag=${AMAZON_TAG}`).sort(), `${a.id} ${l}`);
      for (const m of links) assert.match(m[0], /rel="sponsored noopener"/);
      const said = html.indexOf(WORDS[l].disclosure);
      assert.ok(said > 0 && said < links[0].index, `${a.id} ${l}: the disclosure comes before the links`);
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
    assert.equal((sitemap.match(/<loc>/g) || []).length, 2 + 2 + arts.length * 2);
    comparePages(arts, root);            // again: the marked block is replaced, not added twice
    assert.equal(readFileSync(join(root, 'sitemap.xml'), 'utf8'), sitemap);
    assert.equal((readFileSync(join(root, 'llms.txt'), 'utf8').match(/## Tool comparisons/g) || []).length, 1);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
