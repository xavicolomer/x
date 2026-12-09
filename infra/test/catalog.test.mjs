// src/catalog.js's colour charts: how a range's colours get their links (cleanRange, rangeLink, rangeProducts), checked on the
// brands' own data in src/data/. A ready-made colour links to its own listing (Bruguer's: Amazon), else to the brand's page for the
// range; never a search (the owner, 3 December 2026: "only specific items"; docs/CATALOG.md, "Built-in catalogues").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = (f) => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8');
const appData = src('app-data.js'), catalog = src('catalog.js');
const helpers = appData.slice(appData.indexOf('const HEX = '), appData.indexOf('const safeUrl')) + appData.match(/const safeUrl = .*\r?\n/)[0];
const ranges = catalog.match(/const LINK = .*\r?\n/)[0] + ['FABRIC_SURFACES', 'FILM_SURFACES'].map(k => appData.match(new RegExp(`const ${k} = .*\\r?\\n`))[0]).join('')
  + src('engine.js').match(/const hasKey = .*\r?\n/)[0] + catalog.slice(catalog.indexOf('const RANGE_ID'), catalog.indexOf('/* A product as old shops saved it'));
const { cleanRange, rangeLink, rangeProducts } = new Function(`${helpers}\n${ranges}\nreturn { cleanRange, rangeLink, rangeProducts };`)();
const vendor = (id) => JSON.parse(src(`data/${id}.json`));
const LISTING = /^https:\/\/www\.amazon\.es\/dp\/[A-Z0-9]{10}$/;

test('ranges: a colour\'s own link wins over the pattern; bad links, and links to colours the range lacks, are dropped', () => {
  const r = cleanRange({ id: 'enamel', tin: 0.75, link: 'https://brand.example/enamel', colours: [['red', 'Red', '', '#aa0000'], ['blue', 'Blue', '', '#0000aa'], ['__proto__', 'Odd', '', '#000000']],
    links: { red: 'https://www.amazon.es/dp/B000000001', blue: 'javascript:alert(1)', green: 'https://www.amazon.es/dp/B000000002', __proto__: 'https://x.example/' } });
  assert.deepEqual(JSON.parse(JSON.stringify(r.links)), { red: 'https://www.amazon.es/dp/B000000001' });
  assert.equal(rangeLink(r, r.colours[0]), 'https://www.amazon.es/dp/B000000001');
  assert.equal(rangeLink(r, r.colours[1]), 'https://brand.example/enamel');          // no listing of its own: the brand's page
  assert.equal(rangeLink(r, r.colours[2]), 'https://brand.example/enamel');
  assert.equal(rangeLink(cleanRange({ id: 'old', link: 'https://brand.example/{slug}', colours: [['1', 'Rojo Inglés', '', '#aa0000']] }), ['1', 'Rojo Inglés', '', '#aa0000']),
    'https://brand.example/rojo-ingles');                                               // a range without links keeps its pattern
  const long = cleanRange({ id: 'x', colours: [['a', 'A', '', '#000000']], links: { a: 'https://www.amazon.es/dp/' + 'B'.repeat(300) } });
  assert.deepEqual(JSON.parse(JSON.stringify(long.links)), {});
});

test('Bruguer: every ready-made colour links to its own Amazon listing or to Bruguer\'s page for its range, never a search', () => {
  const b = vendor('bruguer'), rs = b.ranges.map(cleanRange), { products, offers } = rangeProducts(rs);
  assert.equal(rs.length, b.ranges.length);
  const ready = rs.filter(r => r.id !== 'mix'), seen = new Map();
  let listed = 0;
  for (const r of ready) {
    assert.match(r.link, /^https:\/\/www\.bruguer\.es\/es\/productos\/[\w-]+$/, `${r.id}: the fallback is Bruguer's page for the range`);
    for (const c of r.colours) {
      const url = offers.find(o => o.productId === `${r.id}-${c[0]}`.slice(0, 40)).url;
      assert.ok(LISTING.test(url) || url === r.link, `${r.id}-${c[0]}: ${url}`);
      if (LISTING.test(url)) { listed++; assert.ok(!seen.has(url), `${r.id}-${c[0]} shares ${url} with ${seen.get(url)}`); seen.set(url, `${r.id}-${c[0]}`); }
    }
  }
  assert.ok(listed >= 130, `${listed} colours with their own listing`);
  assert.deepEqual(ready.filter(r => Object.keys(r.links).length === r.colours.length).map(r => r.id).sort(),
    ['acr-b', 'acr-m', 'acr-s', 'dux-m', 'elegance', 'tiles']);                         // Dux gloss and satin: some colours aren't on Amazon
  const mix = rs.find(r => r.id === 'mix');                                             // mixed in the shop: Bruguer's page for the colour
  assert.ok(mix.colours.length > 300 && Object.keys(mix.links).length === 0 && mix.link.includes('{slug}-{id}'));
  assert.equal(products.length, offers.length);
  const tiles = rs.find(r => r.id === 'tiles');                                         // Bruguer's page: gloss, 8 m² a litre, one coat
  assert.deepEqual([tiles.finish, tiles.coverage, tiles.coats], ['Gloss', 8, 1]);
});

test('the brands\' charts link no Amazon search', () => {
  for (const id of ['bruguer', 'titanlux', 'proa', 'dc-fix', 'venilia']) {
    const text = src(`data/${id}.json`);
    assert.ok(!/amazon\.[a-z.]+\/s\?|[?&]k=|\{q\}/.test(text), `${id} has a search link`);
  }
});

test('films: d-c-fix\'s and Vénilia\'s rolls, each colour its own Amazon listing, kept whole by cleanRange', () => {
  let n = 0;
  for (const id of ['dc-fix', 'venilia']) {
    const v = vendor(id), rs = v.ranges.map(cleanRange);
    assert.ok(v.priceOnSite && rs.every(Boolean), id);
    for (const [i, r] of rs.entries()) {
      assert.equal(r.type, 'film');
      assert.equal(r.colours.length, v.ranges[i].colours.length, `${id} ${r.id} keeps every colour`);
      assert.ok(r.colours.every(c => LISTING.test(r.links[c[0]])), `${id} ${r.id}: a colour without its own listing`);
      assert.ok(r.link.startsWith('https://') && !/amazon/.test(r.link), `${id} ${r.id}: the fallback is the brand's page`);
      assert.deepEqual([r.rollW, r.rollL, r.surface], [v.ranges[i].rollW, v.ranges[i].rollL, v.ranges[i].surface]);
      n += r.colours.length;
    }
    const { products, offers } = rangeProducts(rs);
    assert.ok(products.every(p => p.type === 'film' && p.unit === 'roll') && offers.every(o => LISTING.test(o.url)));
  }
  assert.equal(n, 35);
  const all = ['dc-fix', 'venilia'].flatMap(id => vendor(id).ranges.flatMap(r => Object.values(r.links)));
  assert.equal(new Set(all).size, all.length, 'two colours share a listing');
});

// RAL (catalog.js, "RAL"): every paint's nearest RAL, and for a paint Amazon doesn't sell, the nearest RAL colour Amazon does.
const ralSrc = catalog.match(/const hostOf = .*\r?\n/)[0] + catalog.slice(catalog.indexOf('const RAL_CODE'), catalog.indexOf('/* ---------- What the rest of the app reads'));
const RAL = JSON.parse(src('data/ral.json'));
const ral = new Function('RAL', `${helpers}
const shopName = (p) => (p.line ? p.shop + ' ' + p.line : p.shop);
${ralSrc}
return { hexLab, deltaE00, ralMark, ralNearest, ralTable, RAL_NEAR, RAL_STAND_IN };`)(RAL);
/* The catalogue's paints as allProducts shows them, enough for ralMark: ref, kind, colour, code, link, shop and line. */
const views = (id) => {
  const v = vendor(id), rs = v.ranges.map(cleanRange), { products, offers } = rangeProducts(rs);
  return products.map(p => ({ ref: `shop:${id}:${p.id}`, kind: 'paint', color: p.color, paint: { code: p.specs.find(x => x.key === 'code').value, mix: false },
    url: offers.find(o => o.productId === p.id).url, shop: v.name, line: p.line }));
};

test('RAL: CIEDE2000 matches Sharma, Wu and Dalal\'s published pairs', () => {
  for (const [a, b, d] of [[[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425], [[50, 0, 0], [50, -1, 2], 2.3669], [[50, 2.5, 0], [73, 25, -18], 27.1492],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644]]) assert.ok(Math.abs(ral.deltaE00(a, b) - d) < 1e-4, `${a} / ${b}: ${ral.deltaE00(a, b)}`);
  assert.deepEqual(ral.hexLab('#ffffff').map(x => Math.round(x * 100) / 100 + 0), [100, 0, 0]);
});

test('RAL: the table holds only RAL Classic\'s flat colours, each a code, a name and a screen colour', () => {
  assert.ok(RAL.colours.length > 180 && RAL.source.startsWith('https://en.wikipedia.org/'));
  for (const [code, name, hex] of RAL.colours) { assert.match(code, /^\d{4}$/); assert.match(hex, /^#[0-9a-f]{6}$/); assert.ok(name && !/pearl|luminous|aluminium|\[/i.test(name), name); }
  assert.equal(new Set(RAL.colours.map(c => c[0])).size, RAL.colours.length);
});

test('PROA: every colour is a RAL code, in RAL\'s screen colour, linked to its own Amazon listing', () => {
  const p = vendor('proa'), rs = p.ranges.map(cleanRange), byCode = new Map(RAL.colours.map(c => [c[0], c])), seen = new Set();
  assert.equal(rs.length, p.ranges.length);
  for (const r of rs) {
    assert.match(r.link, /^https:\/\/www\.pinturasproa\.com\/es\/p\/[\w-]+$/, `${r.id}: the fallback is PROA's page`);
    assert.equal(Object.keys(r.links).length, r.colours.length, `${r.id}: every colour has its own listing`);
    for (const c of r.colours) {
      const t = byCode.get(c[0]);
      assert.ok(t, `${r.id}: RAL ${c[0]} is in the table`);
      assert.deepEqual([c[1], c[2], c[3]], [t[1], 'RAL ' + c[0], t[2]]);
      assert.match(r.links[c[0]], LISTING); assert.ok(!seen.has(r.links[c[0]]), r.links[c[0]]); seen.add(r.links[c[0]]);
    }
  }
});

test('RAL: a paint whose code is a RAL is that RAL; others get the nearest when close; only paints Amazon doesn\'t sell get a stand-in', () => {
  const all = [...views('proa'), ...views('bruguer'), ...views('titanlux')];
  ral.ralMark(all);
  const proa = all.filter(p => p.ref.startsWith('shop:proa:')), rest = all.filter(p => !p.ref.startsWith('shop:proa:'));
  assert.ok(proa.every(p => p.ral && p.ral.exact && 'RAL ' + p.ral.code === p.paint.code && !p.standIn));
  assert.ok(rest.every(p => !p.ral || (!p.ral.exact && p.ral.d <= ral.RAL_NEAR)));
  const stood = rest.filter(p => p.standIn);
  assert.ok(stood.length > 20, `${stood.length} stand-ins`);
  for (const p of stood) {
    assert.ok(!/amazon\./.test(p.url), `${p.ref} is on Amazon already`);
    assert.ok(p.standIn.d <= ral.RAL_STAND_IN && /^https:\/\/www\.amazon\.es\/dp\//.test(p.standIn.url) && p.standIn.ref.startsWith('shop:proa:'));
    assert.ok(p.ral && p.standIn.d >= p.ral.d, `${p.ref}: the stand-in can't be nearer than the nearest RAL`);
  }
  assert.ok(!rest.some(p => /amazon\./.test(p.url) && p.standIn), 'a colour with its own Amazon listing keeps it');
  // When two lines sell a RAL, the first listed (PROA's water-based Proalux) is the stand-in.
  assert.ok(!stood.some(p => p.standIn.code === '7016' && !p.standIn.ref.startsWith('shop:proa:lux-s-')));
});

test('RAL: weighing only the 12 nearest by Lab distance finds what weighing all would, for every built-in colour close enough to show', () => {
  const table = ral.ralTable(), hexes = ['bruguer', 'titanlux', 'kobo-paint'].flatMap(id => vendor(id).ranges ? vendor(id).ranges.flatMap(r => r.colours.map(c => c[3])) : []);
  let shown = 0;
  for (const hex of hexes) {
    const lab = ral.hexLab(hex), all = ral.ralNearest(lab, table, table.length), few = ral.ralNearest(lab, table);
    if (all.d <= ral.RAL_NEAR) { shown++; assert.equal(few.r.code, all.r.code, hex); }
  }
  assert.ok(shown > 400, `${shown} colours`);
});
