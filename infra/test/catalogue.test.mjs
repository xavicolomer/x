/* The server's copy of the catalogue (infra/lambda/catalogue.mjs) held equal to the app's own (src/catalog.js: cleanVendor,
   rangeProducts, productView, allProducts): every built-in catalogue, and vendors' shops in both formats, give the same products,
   by the same refs, in the same order, with the same words to be found by. The search index (search.mjs) is made from it. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listShops, catalogueItems, KIND_NAMES, MATERIAL_NAMES, ROLES, roleOf } from '../lambda/catalogue.mjs';
import { BUILTIN_SHOPS } from '../lambda/api.mjs';
import { logic } from './logic-vm.mjs';

const L = logic();
L.shops();
const [allProducts, toolProducts, fixingProducts, cleanShop, catalogueChanged] = ['allProducts', 'toolProducts', 'fixingProducts', 'cleanShop', 'catalogueChanged'].map(L.get);
// the tools and fixings How it's made links to carry Kobo Paint's refs but are made in code, in no shop
const extra = new Set([...toolProducts(), ...fixingProducts()].map(p => p.ref));
const appSide = () => allProducts().filter(p => typeof p.ref === 'string' && p.ref.startsWith('shop:') && !extra.has(p.ref)).map(p => ({
  ref: p.ref, shopId: p.shopId, shop: p.shop, kind: p.kind, name: p.name, line: p.line, material: p.material, about: p.about, color: p.color,
  code: (p.paint || p.fabric || p.film || {}).code || '', variants: p.variants ? p.variants.map(v => ({ id: v.id, pick: v.pick, design: v.design || null, color: v.color })) : null }));
const serverSide = (shops) => catalogueItems(shops).map(({ ref, shopId, shop, kind, name, line, material, about, color, code, variants }) => ({
  ref, shopId, shop, kind, name, line, material, about, color, code, variants: variants ? variants.map(v => ({ id: v.id, pick: v.pick, design: v.design, color: v.color })) : null }));
const same = (a, b) => {
  assert.equal(a.length, b.length, 'as many products');
  a.forEach((x, i) => assert.deepEqual(b[i], x, `product ${i}, ${x.ref}`));
};

test('every built-in catalogue gives the products the app lists, by the same refs, in its order', () => {
  const app = appSide(), server = serverSide(BUILTIN_SHOPS);
  assert.ok(server.length > 1700, `${server.length} products`);
  assert.equal(server.filter(p => p.shopId === 'ikea-es').length, 229);
  assert.ok(server.some(p => p.variants && p.variants.length > 1), 'IKEA\'s variants come too');
  same(app, server);
});

test('vendors\' shops in both formats give what the app lists, odd entries included', () => {
  const now = {
    name: 'A workshop', products: [
      { id: 'p1', type: 'dresser', name: 'Oak chest', about: 'Three drawers', material: 'Oak', color: '#aa8855',
        styles: ['colour'], variants: [{ id: 'p1', pick: ['Oak'], color: '#aa8855' }, { id: 'p1-w', pick: ['White'], color: '#ffffff', design: 'Painted white' }, { id: 'p1-x', pick: [''] }] },
      { id: 'p2', type: 'paint', name: 'Chalk white', specs: [{ key: 'code', value: 'CW-01' }, { key: 'code', value: 'a second code row' }] },
      { id: 'p3', type: 'fabric', name: 'Linen', material: 'Linen', specs: [{ key: 'Bad key', value: 'no' }, { key: 'code', value: 1234.5 }] },
      { id: 'p4', type: 'board', name: 'Pine board', specs: [{ key: 'code', value: 'a board shows no code' }] },
      { id: 'bad id!', type: 'table', name: 'Given a random id, so never offered' },
      { id: 'p6', type: 'sofa', name: 'Twice', color: 'red' },
      { id: 'p6', type: 'sofa', name: 'Twice, the second, which wins' },
      { id: 'ch-white', type: 'chair', name: 'A chair whose id a chart colour takes' },
      { id: 'p7', type: 'nonsense', name: 'Read as a box' },
      'not a product',
    ],
    offers: [{ productId: 'p1' }, { productId: 'p2' }, { productId: 'p3' }, { productId: 'p4' }, { productId: 'missing' }, { productId: 'p6' }, { productId: 'p6' },
      { productId: 'ch-white' }, { productId: 'bad id!' }, { productId: 'p7' }, null],
    ranges: [
      { id: 'ch', line: 'Chalk', about: 'A matt paint', colours: [['white', 'White', 'W1', '#FFFFFF'], ['bad', 'Bad', 'B', 'not a colour'], ['white', 'Again', 'D', '#000000'], ['grey', '', 'G2', '#888888'], [7, '', '', '#123456']] },
      { id: 'fab', type: 'fabric', line: 'Velvet', composition: 'Cotton', colours: [['moss', 'Moss', 'M1', '#3a5a40']] },
      { id: 'flm', type: 'film', line: 'Wood film', colours: [['oak', 'Oak', 'F-1', '#c8a165', 'wood']] },
      { id: 'ch', line: 'A second range with that id, dropped', colours: [['x', 'X', 'X', '#123456']] },
      { id: 'Bad-Range', colours: [['y', 'Y', 'Y', '#123456']] },
    ],
  };
  const old = { name: 'An old shop', products: [
    { id: 'o1', kind: 'paint', name: 'Old paint', material: 'an old shop keeps no material', paint: { code: 7016 } },
    { id: 'o2', kind: 'bed', name: 'Old bed', w: 1.6, d: 2, h: 0.4, styles: ['cover'], variants: [{ id: 'o2', pick: ['Grey'] }, { id: 'o2-b', pick: ['Blue'], color: '#0000ff' }] },
    { id: 'o 3', kind: 'rug', name: 'Given a random id' },
    { id: 'o4', kind: 'nonsense', name: 'Read as a box' },
    { id: 'o5', kind: 'fabric', name: 'Old fabric', specs: [{ key: 'code', value: 'an old shop never read its specs' }] },
  ] };
  const S = L.S;
  S.shops.clear();
  S.shops.set('v-now', cleanShop(JSON.parse(JSON.stringify(now)), 'v-now'));
  S.shops.set('v-old', cleanShop(JSON.parse(JSON.stringify(old)), 'v-old'));
  catalogueChanged();
  const app = appSide();
  // the app gives a product whose id isn't a plain one a new random id each time it loads, which no index could keep
  const random = app.filter(p => p.shopId === 'v-old' && /^shop:v-old:p-/.test(p.ref));
  assert.deepEqual([...random.map(p => p.name)], ['Given a random id']);      // copied out of the vm's own Array
  const server = serverSide([{ id: 'v-now', doc: JSON.stringify(now) }, { id: 'v-old', doc: JSON.stringify(old) }]);
  same(app.filter(p => !random.includes(p)), server);
  const by = Object.fromEntries(server.map(p => [p.ref, p]));
  assert.equal(by['shop:v-now:p6'].name, 'Twice, the second, which wins');
  assert.equal(by['shop:v-now:ch-white'].kind, 'paint', 'a chart colour takes a product\'s id');
  assert.equal(by['shop:v-now:p2'].code, 'CW-01');
  assert.equal(by['shop:v-now:p4'].code, '', 'a board shows no code');
  assert.equal(by['shop:v-old:o1'].code, '7016');
  assert.equal(by['shop:v-old:o1'].material, '');
  assert.ok(!('shop:v-now:bad id!' in by) && !('shop:v-now:missing' in by));
  // the built-in catalogues back, for the tests after this one
  S.shops.clear();
  L.shops();
});

test('the kinds and materials are the app\'s, by the same English names', () => {
  assert.deepEqual(KIND_NAMES, { ...L.get('KINDS') });
  assert.deepEqual(MATERIAL_NAMES, { ...L.get('MATERIALS') });
});

test('the roles are the app\'s (FIND_ROLES), and every built-in product takes the role the app gives it (pieceRole)', () => {
  const app = [...L.get('FIND_ROLES')].map(r => [r.id, r.name, [...r.kinds], r.re.source, r.re.flags]);
  assert.deepEqual(ROLES.map(r => [r.id, r.name, r.kinds, r.re.source, r.re.flags]), app);
  const pieceRole = L.get('pieceRole'), items = catalogueItems(BUILTIN_SHOPS), byRef = new Map([...L.get('allProducts')()].map(p => [p.ref, p]));
  const differ = items.filter(it => (roleOf(it) ? roleOf(it).id : null) !== pieceRole(byRef.get(it.ref)));
  assert.deepEqual(differ.map(it => it.name), []);
  assert.ok(items.filter(it => roleOf(it)).length > 200, 'the furniture has roles');
});

test('a shop that won\'t read is left out, the others kept', () => {
  const items = catalogueItems([{ id: 'broken', doc: '{not json' }, { id: 'empty', doc: 'null' }, { id: 'v', doc: JSON.stringify({ name: 'V', products: [{ id: 'a', kind: 'chair', name: 'A chair' }] }) }]);
  assert.deepEqual(items.map(p => p.ref), ['shop:v:a']);
});

test('the shops listed are the built-in ones a stored shop doesn\'t replace, then every stored one', async () => {
  const asked = [];
  const query = async (input) => { asked.push(input); return [{ id: 'kobo-paint', doc: '{"name":"Kobo Paint, edited"}' }, { id: 'v1', doc: '{"name":"V1"}' }]; };
  const shops = await listShops(query, [{ id: 'ikea-es', doc: '{}' }, { id: 'kobo-paint', doc: '{}' }]);
  assert.deepEqual(shops.map(s => s.id), ['ikea-es', 'kobo-paint', 'v1']);
  assert.equal(shops[1].doc, '{"name":"Kobo Paint, edited"}');
  assert.equal(asked[0].IndexName, 'GSI1');
  assert.deepEqual(asked[0].ExpressionAttributeValues, { ':p': 'SHOPS' });
});

/* What a vendor's document can hold that the cleaners must not throw on: names Object.prototype has ("toString", "constructor",
   "hasOwnProperty", "__proto__") as a type, kind, currency, unit, surface or material, and one-item arrays where a string goes (a
   pattern on its own passes String(['#aa8855'])). The first made cleanShop throw, which kept every visitor's shops from loading. */
const ASSET_ID = '0123456789abcdef0123456789abcdef';
const ODD = {
  name: 'A shop with odd values', variantUrl: 'https://shop.example/p/{code}', logo: [ASSET_ID], affiliate: { mode: 'param', param: ['tag'], value: 'x' },
  products: [
    { id: 'b1', type: 'toString', name: 'Typed toString' },
    { id: 'b2', type: 'constructor', name: 'Typed constructor', currency: 'constructor', color: ['#aa8855'], image: [ASSET_ID] },
    { id: ['b3'], type: 'chair', name: 'An id in an array' },
    { id: 'b4', type: 'dresser', name: 'Oak chest', color: '#aa8855', styles: ['colour'],
      variants: [{ id: ['b4'], pick: ['Oak'] }, { id: 'b4-w', pick: ['White'], color: ['#ffffff'] }, { id: 'b4-g', pick: ['Grey'], color: '#888888' }],
      make: { spec: { rows: [{ fill: 'toString', h: ['1fr'], id: ['r1'] }, { fill: 'drawer', h: '1fr' }], base: 'constructor', pull: ['knob'] }, runners: 'toString', hinges: 'constructor' } },
    { id: 'b5', type: 'paint', name: 'Odd paint', specs: [{ key: ['code'], value: 'hidden' }, { key: 'code', value: 'B5' }] },
    { id: 'b6', type: 'flooring', name: 'Odd floor', specs: [{ key: 'surface', value: 'constructor' }] },
    { id: 'b7', type: 'board', name: 'Odd board', specs: [{ key: 'material', value: 'toString' }] },
    { id: 'b8', type: 'fabric', name: 'Odd fabric', specs: [{ key: 'surface', value: 'hasOwnProperty' }] },
    { id: 'b9', type: 'film', name: 'Odd film', specs: [{ key: 'surface', value: '__proto__' }] },
  ],
  offers: ['b1', 'b2', ['b3'], 'b4', 'b5', 'b6', 'b7', 'b8', 'b9'].map(productId => ({ productId }))
    .concat([{ productId: 'b2', id: ['o'], currency: 'toString', unit: 'constructor' }]),
  ranges: [
    { id: 'ch', line: 'Chart', colours: [['ok', 'Fine', 'F1', '#112233'], ['arr', 'In an array', 'A1', ['#445566']], [['x'], 'Id in an array', 'X1', '#778899']],
      images: { ok: { src: [ASSET_ID] } } },
    { id: ['r2'], colours: [['z', 'Z', 'Z', '#000000']] },
  ],
};
const ODD_OLD = { name: 'An old shop with odd values', products: [
  { id: 'q1', kind: 'constructor', name: 'Kind constructor' },
  { id: 'q2', kind: 'toString', name: 'Kind toString', color: ['#123456'], photo: [ASSET_ID] },
] };

test('values of the wrong type are cleaned, never thrown on, and the app and the server list the same', () => {
  const S = L.S;
  S.shops.clear();
  S.shops.set('v-odd', cleanShop(JSON.parse(JSON.stringify(ODD)), 'v-odd'));
  S.shops.set('v-odd-old', cleanShop(JSON.parse(JSON.stringify(ODD_OLD)), 'v-odd-old'));
  catalogueChanged();
  const server = serverSide([{ id: 'v-odd', doc: JSON.stringify(ODD) }, { id: 'v-odd-old', doc: JSON.stringify(ODD_OLD) }]);
  same(appSide(), server);
  const by = Object.fromEntries(server.map(p => [p.ref, p]));
  assert.deepEqual(Object.keys(by), ['b1', 'b2', 'b4', 'b5', 'b6', 'b7', 'b8', 'b9', 'ch-ok'].map(id => `shop:v-odd:${id}`).concat(['shop:v-odd-old:q1', 'shop:v-odd-old:q2']),
    'b3 (its id in an array) has no offer, and the chart keeps only its plain colour');
  assert.deepEqual(['b1', 'b2'].map(id => by[`shop:v-odd:${id}`].kind), ['box', 'box']);
  assert.equal(by['shop:v-odd:b2'].color, '#d4dad5');
  assert.deepEqual(by['shop:v-odd:b4'].variants, [{ id: 'b4-w', pick: ['White'], design: null, color: '#d4dad5' }, { id: 'b4-g', pick: ['Grey'], design: null, color: '#888888' }]);
  assert.equal(by['shop:v-odd:b5'].code, 'B5');
  assert.deepEqual([by['shop:v-odd-old:q1'].kind, by['shop:v-odd-old:q2'].kind, by['shop:v-odd-old:q2'].color], ['box', 'box', '#d4dad5']);
  // what only the app keeps
  const shop = S.shops.get('v-odd'), own = (id) => shop.products.find(x => x.id === id), listed = (id) => [...allProducts()].find(x => x.ref === `shop:v-odd:${id}`);
  assert.deepEqual([shop.logo, shop.affiliate, own('b2').image, own('b2').currency], [null, null, null, 'EUR']);
  const odd = shop.offers.find(o => o.productId === 'b2' && o.unit === null && o.currency === null && /^o-/.test(o.id));
  assert.ok(odd, 'the odd offer keeps its product, with a new id and no currency or unit');
  assert.deepEqual([listed('b6').flooring.surface, listed('b7').board.material, listed('b8').fabric.surface, listed('b9').film.surface], ['wood', 'pine', 'weave', 'foil']);
  const make = own('b4').make;
  assert.ok(make && !('runners' in make) && !('hinges' in make), 'no runners or hinges named "toString" or "constructor"');
  assert.ok(make.spec.rows.every(r => !('id' in r) || typeof r.id === 'string'), 'a row\'s id in an array isn\'t kept');
  assert.equal(shop.ranges[0].images, undefined, 'a colour\'s photo whose id is in an array isn\'t kept');
  S.shops.clear();
  L.shops();
});

test('the app reads each shop on its own: one it can\'t read is left out, and the rest still load', () => {
  const S = L.S, readShops = L.get('readShops'), warned = [], warn = console.warn;
  S.ready.shops = false;
  console.warn = (...a) => warned.push(a[1]);
  try {
    readShops([
      { id: 'v-good', data: () => ({ name: 'Good', products: [{ id: 'g1', type: 'chair', name: 'A chair' }], offers: [{ productId: 'g1' }] }) },
      { id: 'v-broken', data: () => { throw new Error('unreadable'); } },
      { id: 'v-odd', data: () => JSON.parse(JSON.stringify(ODD)) },
    ]);
  } finally { console.warn = warn; }
  assert.equal(S.ready.shops, true, 'the shops count as loaded');
  assert.deepEqual([...S.shops.keys()], ['v-good', 'v-odd']);
  assert.deepEqual(warned, ['v-broken']);
  assert.ok([...allProducts()].some(p => p.ref === 'shop:v-good:g1'), 'the good shop\'s products are listed');
  S.shops.clear();
  L.shops();
});

test('the index leaves out a shop it can\'t read, as the app does, and keeps the rest', () => {
  const broken = { get products() { throw new Error('unreadable'); } };
  const items = catalogueItems([{ id: 'v-broken', doc: broken }, { id: 'v-odd', doc: JSON.stringify(ODD) }]);
  assert.ok(items.length === 9 && items.every(p => p.shopId === 'v-odd'), `${items.length} items`);
});
