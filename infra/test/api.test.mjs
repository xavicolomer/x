import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeHandler } from '../lambda/api.mjs';
import { FakeDb } from '../dev/fake-db.mjs';

const setup = () => {          // h.clock.t moves time on (every call to now() also adds a millisecond)
  const clock = { t: 1000 };
  const h = makeHandler({ db: new FakeDb(), table: 't', now: () => ++clock.t, presign: async ({ key, type }) => ({ url: 'https://upload', fields: { key, 'Content-Type': type } }) });
  h.clock = clock;
  return h;
};
const as = (sub, name = sub, groups = '') => ({ authorizer: { jwt: { claims: { sub, name, 'cognito:groups': groups } } } });
const call = async (h, routeKey, { params = {}, body, user } = {}) => {
  const r = await h({ routeKey, pathParameters: params, body: body && JSON.stringify(body), requestContext: user || {} });
  return { status: r.statusCode, body: JSON.parse(r.body || '{}') };
};
const home = { name: 'Piso', rooms: [{ id: 'room-1', name: 'Salón', w: 4, l: 5, h: 2.6, items: [] }] };
const summary = { name: 'Piso', rooms: 1, area: 20 };

test('publishing: anyone reads, only signed-in people publish, newest first', async () => {
  const h = setup();
  assert.equal((await call(h, 'PUT /api/homes/{id}', { params: { id: 'r-1' }, body: { home, summary } })).status, 401);
  assert.equal((await call(h, 'PUT /api/homes/{id}', { params: { id: 'r-1' }, body: { home, summary }, user: as('ana', 'Ana') })).status, 200);
  assert.equal((await call(h, 'PUT /api/homes/{id}', { params: { id: 'r-2' }, body: { home: { ...home, name: 'Casa' }, summary }, user: as('bea', 'Bea') })).status, 200);
  const list = await call(h, 'GET /api/homes');
  assert.deepEqual(list.body.homes.map(x => [x.owner, x.id, x.ownerName]), [['bea', 'r-2', 'Bea'], ['ana', 'r-1', 'Ana']]);
  const one = await call(h, 'GET /api/homes/{owner}/{id}', { params: { owner: 'ana', id: 'r-1' } });
  assert.equal(JSON.parse(one.body.doc).name, 'Piso');
});

test('unpublishing: the owner or an admin, nobody else', async () => {
  const h = setup();
  await call(h, 'PUT /api/homes/{id}', { params: { id: 'r-1' }, body: { home, summary }, user: as('ana') });
  assert.equal((await call(h, 'DELETE /api/homes/{owner}/{id}', { params: { owner: 'ana', id: 'r-1' }, user: as('bea') })).status, 403);
  assert.equal((await call(h, 'DELETE /api/homes/{owner}/{id}', { params: { owner: 'ana', id: 'r-1' }, user: as('mod', 'Mod', '[admins]') })).status, 200);
  assert.equal((await call(h, 'GET /api/homes')).body.homes.length, 0);
});

test('drafts are private to each person', async () => {
  const h = setup();
  await call(h, 'PUT /api/me/drafts/{id}', { params: { id: 'r-1' }, body: { doc: home }, user: as('ana') });
  assert.equal((await call(h, 'GET /api/me/drafts', { user: as('ana') })).body.drafts.length, 1);
  assert.equal((await call(h, 'GET /api/me/drafts', { user: as('bea') })).body.drafts.length, 0);
  assert.equal((await call(h, 'GET /api/me/drafts')).status, 401);
  await call(h, 'DELETE /api/me/drafts/{id}', { params: { id: 'r-1' }, user: as('ana') });
  assert.equal((await call(h, 'GET /api/me/drafts', { user: as('ana') })).body.drafts.length, 0);
});

const BUILTIN = ['ikea-es', 'servei-estacio', 'kobo-paint', 'bruguer', 'titanlux', 'proa', 'dc-fix', 'venilia'];
test('shops: the built-in catalogues (IKEA, Servei Estació, Kobo Paint, Bruguer, Titanlux, PROA, d-c-fix, Vénilia) plus each person\'s own shop', async () => {
  const h = setup();
  let shops = (await call(h, 'GET /api/shops')).body.shops;
  assert.deepEqual(shops.map(s => s.id), BUILTIN);
  assert.ok(JSON.parse(shops[0].doc).products.length > 50);
  const se = JSON.parse(shops[1].doc).products;           // the shop's own by the 2.4 m length, the online ones (with a link) by 2 m
  assert.ok(se.every(p => p.kind === 'moulding' && p.moulding.len === (p.url ? 2 : 2.4)));
  const paint = JSON.parse(shops[2].doc);                  // provisional: every colour links to Amazon, prices stay there
  assert.ok(paint.priceOnSite && paint.products.every(p => p.type === 'paint'));
  assert.ok(paint.offers.length === paint.products.length && paint.offers.every(o => o.url.startsWith('https://www.amazon.es/')));
  for (const s of shops.slice(3)) {                        // the brands' colour charts and PROA's RAL enamels: compact ranges, small enough to send every time
    const v = JSON.parse(s.doc), n = v.ranges.reduce((k, r) => k + r.colours.length, 0);
    const film = v.ranges.every(r => r.type === 'film');    // the adhesive films: a few dozen rolls, each its own listing
    assert.ok(n > (film ? 5 : s.id === 'proa' ? 40 : 500) && s.doc.length < 60 * 1024 && v.ranges.every(r => r.link.startsWith('https://') && r.colours.every(c => /^#[0-9a-f]{6}$/.test(c[3]))));
    if (film) assert.ok(v.priceOnSite && v.ranges.every(r => r.colours.every(c => /^https:\/\/www\.amazon\.es\/dp\/[A-Z0-9]{10}$/.test(r.links[c[0]]))), s.id);
  }
  assert.equal((await call(h, 'PUT /api/shops/me', { body: { doc: { name: 'Casa Lino', products: [] } }, user: as('ana') })).status, 403);   // not a vendor yet
  await call(h, 'PUT /api/shops/me', { body: { doc: { name: 'Casa Lino', products: [] } }, user: as('ana', 'Ana', '[vendors]') });
  shops = (await call(h, 'GET /api/shops')).body.shops;
  assert.deepEqual(shops.map(s => s.id), [...BUILTIN, 'ana']);
});

test('shops: only admins write a vendor other than their own, and theirs replaces a built-in one', async () => {
  const h = setup();
  const put = (id, user) => call(h, 'PUT /api/shops/{id}', { params: { id }, body: { doc: { name: 'Servei Estació', products: [], offers: [] } }, user });
  assert.equal((await put('servei-estacio', as('ana'))).status, 403);
  assert.equal((await put('ana', as('ana'))).status, 403);                 // your own id, but not a vendor
  assert.equal((await put('ana', as('ana', 'Ana', '[vendors]'))).status, 200);
  assert.equal((await put('servei-estacio', as('kobo-admin', 'Admin', '[admins]'))).status, 200);
  const shops = (await call(h, 'GET /api/shops')).body.shops;
  assert.deepEqual(shops.map(s => s.id).sort(), ['ana', ...BUILTIN].sort());
  assert.deepEqual(JSON.parse(shops.find(s => s.id === 'servei-estacio').doc).offers, []);
});

test('settings: everyone reads them, only admins write them, only the known ones exist', async () => {
  const h = setup(), doc = { programmes: [{ name: 'Amazon', hosts: ['amazon.es'], mode: 'param', param: 'tag', value: 'kobo-21' }] };
  const get = () => call(h, 'GET /api/settings/{id}', { params: { id: 'affiliates' } });
  const put = (user, id = 'affiliates') => call(h, 'PUT /api/settings/{id}', { params: { id }, body: { doc }, user });
  assert.deepEqual((await get()).body, { doc: null });
  assert.equal((await put(as('ana'))).status, 403);
  assert.equal((await put(as('kobo-admin', 'Admin', '[admins]'), 'theme')).status, 404);
  assert.equal((await put(as('kobo-admin', 'Admin', '[admins]'))).status, 200);
  assert.deepEqual(JSON.parse((await get()).body.doc), doc);
  assert.equal((await call(h, 'GET /api/settings/{id}', { params: { id: 'theme' } })).status, 404);
});

test('limits: bad ids, oversized homes, unsupported or oversized uploads', async () => {
  const h = setup();
  assert.equal((await call(h, 'PUT /api/me/drafts/{id}', { params: { id: '../x' }, body: { doc: home }, user: as('ana') })).status, 400);
  const big = { name: 'x'.repeat(400 * 1024) };
  assert.equal((await call(h, 'PUT /api/me/drafts/{id}', { params: { id: 'r-1' }, body: { doc: big }, user: as('ana') })).status, 400);
  assert.equal((await call(h, 'POST /api/uploads', { body: { type: 'text/html', size: 10 }, user: as('ana') })).status, 400);
  assert.equal((await call(h, 'POST /api/uploads', { body: { type: 'image/jpeg', size: 11 * 1024 * 1024 }, user: as('ana') })).status, 413);
  const ok = await call(h, 'POST /api/uploads', { body: { type: 'image/jpeg', size: 1000 }, user: as('ana') });
  assert.equal(ok.status, 200);
  assert.match(ok.body.id, /^[0-9a-f]{32}$/);
  assert.equal(ok.body.fields.key, `_blob/${ok.body.id}`);
});

test('pieces: anyone reads and publishes one, only vendors sell, only the owner or an admin takes it out', async () => {
  const h = setup();
  const piece = { v: 1, kind: 'piece', name: 'Bookcase', p: { ref: 'basic:bookcase', kind: 'bookcase', w: 0.8, d: 0.3, h: 1.8 }, offers: [] };
  const sum = { name: 'Bookcase', w: 0.8, d: 0.3, h: 1.8, offers: [] };
  const pub = (id, body, user) => call(h, 'PUT /api/pieces/{id}', { params: { id }, body, user });
  assert.equal((await pub('pc-1', { piece, summary: sum })).status, 401);
  assert.equal((await pub('pc-1', { piece, summary: sum }, as('ana', 'Ana'))).status, 200);
  const selling = { ...piece, offers: [{ type: 'made', url: 'https://example.com/b', price: 300 }] };
  assert.equal((await pub('pc-2', { piece: selling, summary: sum }, as('ana', 'Ana'))).status, 403);
  assert.equal((await pub('pc-2', { piece, summary: { ...sum, offers: [{ type: 'kit', price: 90 }] } }, as('ana', 'Ana'))).status, 403);
  assert.equal((await pub('pc-2', { piece: selling, summary: sum }, as('bea', 'Bea', '[vendors]'))).status, 200);
  assert.equal((await pub('pc-3', { piece: 'nope', summary: sum }, as('bea', 'Bea', '[vendors]'))).status, 400);
  const list = (await call(h, 'GET /api/pieces')).body.pieces;
  assert.deepEqual(list.map(x => [x.owner, x.id, x.ownerName, x.summary.id]), [['bea', 'pc-2', 'Bea', 'pc-2'], ['ana', 'pc-1', 'Ana', 'pc-1']]);
  const one = await call(h, 'GET /api/pieces/{owner}/{id}', { params: { owner: 'bea', id: 'pc-2' } });
  assert.equal(JSON.parse(one.body.doc).offers[0].type, 'made');
  assert.equal((await call(h, 'GET /api/pieces/{owner}/{id}', { params: { owner: 'bea', id: 'pc-9' } })).status, 404);
  assert.equal((await call(h, 'DELETE /api/pieces/{owner}/{id}', { params: { owner: 'bea', id: 'pc-2' }, user: as('ana') })).status, 403);
  assert.equal((await call(h, 'DELETE /api/pieces/{owner}/{id}', { params: { owner: 'bea', id: 'pc-2' }, user: as('mod', 'Mod', '[admins]') })).status, 200);
  assert.equal((await call(h, 'DELETE /api/pieces/{owner}/{id}', { params: { owner: 'ana', id: 'pc-1' }, user: as('ana') })).status, 200);
  assert.equal((await call(h, 'GET /api/pieces')).body.pieces.length, 0);
});

test('homes as Kobo: only admins publish one, listed by Kobo and marked house, still theirs to take out', async () => {
  const h = setup();
  const home = { v: 2, name: 'Bedroom', rooms: [] }, sum = { name: 'Bedroom', w: 3, l: 3.5, h: 2.5, items: 4, rooms: 1 };
  const pub = (id, body, user) => call(h, 'PUT /api/homes/{id}', { params: { id }, body, user });
  assert.equal((await pub('r-1', { home, summary: sum, asKobo: true }, as('ana', 'Ana'))).status, 403);
  assert.equal((await pub('r-1', { home, summary: sum, asKobo: true }, as('mod', 'Mod', '[admins]'))).status, 200);
  assert.equal((await pub('r-2', { home, summary: { ...sum, house: true }, asKobo: 'yes' }, as('mod', 'Mod', '[admins]'))).status, 200);   // only true counts
  const list = (await call(h, 'GET /api/homes')).body.homes;
  assert.deepEqual(list.map(x => [x.owner, x.id, x.ownerName, x.house]).sort(), [['mod', 'r-1', 'Kobo', true], ['mod', 'r-2', 'Mod', false]]);
  assert.deepEqual((await call(h, 'GET /api/homes/{owner}/{id}', { params: { owner: 'mod', id: 'r-1' } })).body.house, true);
  // publishing it again without asKobo puts the admin's own name back; others can't take it out, the owner can
  await pub('r-1', { home, summary: sum }, as('mod', 'Mod', '[admins]'));
  assert.deepEqual((await call(h, 'GET /api/homes/{owner}/{id}', { params: { owner: 'mod', id: 'r-1' } })).body.house, false);
  assert.equal((await call(h, 'DELETE /api/homes/{owner}/{id}', { params: { owner: 'mod', id: 'r-1' }, user: as('ana') })).status, 403);
  assert.equal((await call(h, 'DELETE /api/homes/{owner}/{id}', { params: { owner: 'mod', id: 'r-1' }, user: as('mod', 'Mod', '[admins]') })).status, 200);
});

test('pieces as Kobo: only admins publish one, shown by Kobo and marked house, still theirs; nobody else is shown as Kobo', async () => {
  const h = setup();
  const piece = { v: 1, kind: 'piece', name: 'KALLAX', p: { ref: 'shop:ikea-es:ikea-s89442641', kind: 'bookcase', w: 0.765, d: 0.39, h: 0.94 }, offers: [] };
  const sum = { name: 'KALLAX', w: 0.765, d: 0.39, h: 0.94, offers: [] };
  const pub = (id, body, user) => call(h, 'PUT /api/pieces/{id}', { params: { id }, body, user });
  assert.equal((await pub('pc-1', { piece, summary: sum, asKobo: true }, as('ana', 'Ana'))).status, 403);
  assert.equal((await pub('pc-1', { piece, summary: sum, asKobo: true }, as('bea', 'Bea', '[vendors]'))).status, 403);
  assert.equal((await pub('pc-1', { piece, summary: sum, asKobo: true }, as('mod', 'Mod', '[admins]'))).status, 200);
  assert.equal((await pub('pc-2', { piece, summary: sum, asKobo: 'yes' }, as('mod', 'Mod', '[admins]'))).status, 200);     // only true counts
  for (const fake of ['Kobo', ' kobo ', 'KOBO!', '«Kobo»']) assert.equal((await pub('pc-3', { piece, summary: sum }, as('eve', fake))).status, 200);
  const list = (await call(h, 'GET /api/pieces')).body.pieces;
  assert.deepEqual(list.map(x => [x.owner, x.id, x.ownerName, x.house]), [['eve', 'pc-3', 'Someone', false], ['mod', 'pc-2', 'Mod', false], ['mod', 'pc-1', 'Kobo', true]]);
  const one = (await call(h, 'GET /api/pieces/{owner}/{id}', { params: { owner: 'mod', id: 'pc-1' } })).body;
  assert.deepEqual([one.ownerName, one.house], ['Kobo', true]);
  // publishing it again without the tick puts the admin's own name back
  await pub('pc-1', { piece, summary: sum }, as('mod', 'Mod', '[admins]'));
  assert.deepEqual((await call(h, 'GET /api/pieces/{owner}/{id}', { params: { owner: 'mod', id: 'pc-1' } })).body.house, false);
  // still the admin's: others can't take it out, the owner can
  assert.equal((await call(h, 'DELETE /api/pieces/{owner}/{id}', { params: { owner: 'mod', id: 'pc-1' }, user: as('ana') })).status, 403);
  assert.equal((await call(h, 'DELETE /api/pieces/{owner}/{id}', { params: { owner: 'mod', id: 'pc-1' }, user: as('mod', 'Mod', '[admins]') })).status, 200);
});

test('feedback: anyone sends it, signed in with their account; only admins read it and mark it done', async () => {
  const h = setup();
  const send = (body, user) => call(h, user ? 'POST /api/me/feedback' : 'POST /api/feedback', { body, user });
  assert.equal((await send({ text: '   ' })).status, 400);
  assert.equal((await send({ text: 'x'.repeat(2001) })).status, 400);
  assert.equal((await send({ kind: 'idea', text: ' Search for what people made from a KALLAX ', where: '/explore · Furniture' })).status, 200);
  const mine = await send({ kind: 'nope', text: 'The hammer showed through the cubes', where: '/piece/pc-1\u0007' }, as('ana', 'Ana'));
  assert.equal(mine.status, 200); assert.match(mine.body.id, /^fb-[\w-]+$/);
  assert.equal((await call(h, 'GET /api/feedback', { user: as('ana', 'Ana') })).status, 403);
  const all = (await call(h, 'GET /api/feedback', { user: as('mod', 'Mod', '[admins]') })).body.feedback;
  assert.deepEqual(all.map(f => [f.kind, f.text, f.where, f.ownerName, f.signedIn, f.done]), [
    ['other', 'The hammer showed through the cubes', '/piece/pc-1', 'Ana', true, false],
    ['idea', 'Search for what people made from a KALLAX', '/explore · Furniture', '', false, false]]);
  assert.equal((await call(h, 'PUT /api/feedback/{id}', { params: { id: all[0].id }, body: { done: true }, user: as('ana', 'Ana') })).status, 403);
  assert.equal((await call(h, 'PUT /api/feedback/{id}', { params: { id: 'fb-nope' }, body: { done: true }, user: as('mod', 'Mod', '[admins]') })).status, 404);
  assert.equal((await call(h, 'PUT /api/feedback/{id}', { params: { id: all[0].id }, body: { done: true }, user: as('mod', 'Mod', '[admins]') })).status, 200);
  assert.equal((await call(h, 'GET /api/feedback', { user: as('mod', 'Mod', '[admins]') })).body.feedback[0].done, true);
});

test('ratings: 1 to 5 stars, one each, changed or taken back, never your own; the lists carry the totals', async () => {
  const h = setup();
  await call(h, 'PUT /api/homes/{id}', { params: { id: 'r-1' }, body: { home, summary: { ...summary, rating: { sum: 999, count: 1 } } }, user: as('ana', 'Ana') });
  const rate = (who, stars, params = { kind: 'home', owner: 'ana', id: 'r-1' }) => call(h, 'PUT /api/me/ratings/{kind}/{owner}/{id}', { params, body: { stars }, user: who && as(who) });
  assert.equal((await rate(null, 4)).status, 401);
  assert.equal((await rate('ana', 4)).status, 403);                       // your own
  for (const bad of [6, -1, 2.5, '3', null]) assert.equal((await rate('bea', bad)).status, 400, `stars ${bad}`);
  assert.equal((await rate('bea', 4, { kind: 'shop', owner: 'ana', id: 'r-1' })).status, 400);
  assert.equal((await rate('bea', 4, { kind: '__proto__', owner: 'ana', id: 'r-1' })).status, 400);
  assert.equal((await rate('bea', 4, { kind: 'home', owner: 'ana', id: 'r-9' })).status, 404);   // not published
  assert.deepEqual((await rate('bea', 4)).body, { sum: 4, count: 1, stars: 4 });
  assert.deepEqual((await rate('cat', 2)).body, { sum: 6, count: 2, stars: 2 });
  assert.deepEqual((await rate('bea', 5)).body, { sum: 7, count: 2, stars: 5 });   // changed: still two people
  assert.deepEqual((await rate('bea', 0)).body, { sum: 2, count: 1, stars: 0 });   // taken back
  assert.deepEqual((await rate('bea', 0)).body, { sum: 2, count: 1, stars: 0 });   // twice: nothing changes
  const homes = (await call(h, 'GET /api/homes')).body.homes;
  assert.deepEqual(homes[0].rating, { sum: 2, count: 1 });               // the server's total, not the one in the owner's summary
  assert.deepEqual((await call(h, 'GET /api/me/ratings', { user: as('cat') })).body.ratings, [{ kind: 'home', owner: 'ana', id: 'r-1', stars: 2 }]);
  assert.deepEqual((await call(h, 'GET /api/me/ratings', { user: as('bea') })).body.ratings, []);
  // pieces too, and a total outlives unpublishing
  const piece = { v: 1, kind: 'piece', name: 'Bookcase', p: { ref: 'basic:bookcase', w: 0.8, d: 0.3, h: 1.8 }, offers: [] };
  await call(h, 'PUT /api/pieces/{id}', { params: { id: 'pc-1' }, body: { piece, summary: { name: 'Bookcase', offers: [] } }, user: as('bea') });
  assert.deepEqual((await rate('ana', 3, { kind: 'piece', owner: 'bea', id: 'pc-1' })).body, { sum: 3, count: 1, stars: 3 });
  const pieces = (await call(h, 'GET /api/pieces')).body.pieces;
  assert.deepEqual(pieces[0].rating, { sum: 3, count: 1 });
  assert.ok(pieces[0].updatedAt > 0);
  await call(h, 'DELETE /api/homes/{owner}/{id}', { params: { owner: 'ana', id: 'r-1' }, user: as('ana') });
  await call(h, 'PUT /api/homes/{id}', { params: { id: 'r-1' }, body: { home, summary }, user: as('ana') });
  assert.deepEqual((await call(h, 'GET /api/homes')).body.homes[0].rating, { sum: 2, count: 1 });
});

test('ratings: a rating that lands in between is read again, not lost', async () => {
  const db = new FakeDb(), clock = { t: 1000 };
  let sneak = true;
  const racy = { send: async (cmd) => {                       // just before the first transaction, someone else rates
    if (sneak && cmd.constructor.name === 'TransactWriteCommand') { sneak = false; await h2({ routeKey: 'PUT /api/me/ratings/{kind}/{owner}/{id}', pathParameters: { kind: 'home', owner: 'ana', id: 'r-1' }, body: JSON.stringify({ stars: 1 }), requestContext: as('dan') }); }
    return db.send(cmd);
  } };
  const opts = { table: 't', now: () => ++clock.t, presign: async () => ({}) };
  const h1 = makeHandler({ ...opts, db: racy }), h2 = makeHandler({ ...opts, db });
  await h2({ routeKey: 'PUT /api/homes/{id}', pathParameters: { id: 'r-1' }, body: JSON.stringify({ home, summary }), requestContext: as('ana') });
  const r = await h1({ routeKey: 'PUT /api/me/ratings/{kind}/{owner}/{id}', pathParameters: { kind: 'home', owner: 'ana', id: 'r-1' }, body: JSON.stringify({ stars: 5 }), requestContext: as('bea') });
  assert.deepEqual(JSON.parse(r.body), { sum: 6, count: 2, stars: 5 });
});

test('settings: structures (how copied-in catalogues’ products open) is one of them, admins only', async () => {
  const h = setup(), doc = { products: { 'shop:ikea-es:ikea-1': { spec: { rows: [{ h: '1fr', fill: 'drawer' }] } } } };
  assert.equal((await call(h, 'PUT /api/settings/{id}', { params: { id: 'structures' }, body: { doc }, user: as('ana') })).status, 403);
  assert.equal((await call(h, 'PUT /api/settings/{id}', { params: { id: 'structures' }, body: { doc }, user: as('kobo-admin', 'Admin', '[admins]') })).status, 200);
  assert.deepEqual(JSON.parse((await call(h, 'GET /api/settings/{id}', { params: { id: 'structures' } })).body.doc), doc);
});

test('settings: explore (the hero and the ads) is one of them', async () => {
  const h = setup(), doc = { seasons: [], ads: [] };
  assert.equal((await call(h, 'PUT /api/settings/{id}', { params: { id: 'explore' }, body: { doc }, user: as('ana') })).status, 403);
  assert.equal((await call(h, 'PUT /api/settings/{id}', { params: { id: 'explore' }, body: { doc }, user: as('kobo-admin', 'Admin', '[admins]') })).status, 200);
  assert.deepEqual(JSON.parse((await call(h, 'GET /api/settings/{id}', { params: { id: 'explore' } })).body.doc), doc);
});

test('lists: private to each person until shared with a link, which opens it read-only and dies when sharing is off', async () => {
  const h = setup(), ana = as('ana', 'Ana'), bea = as('bea', 'Bea');
  const doc = { v: 1, name: 'Bedroom ideas', note: '', items: [{ kind: 'home', owner: 'bea', id: 'r-1', at: 5 }] };
  const save = (id, d, user = ana) => call(h, 'PUT /api/me/lists/{id}', { params: { id }, body: { doc: d }, user });
  const mine = async (user = ana) => (await call(h, 'GET /api/me/lists', { user })).body.lists;
  const open = (token) => call(h, 'GET /api/lists/{token}', { params: { token } });
  assert.equal((await call(h, 'GET /api/me/lists')).status, 401);
  for (const bad of [null, [], 'x', { name: 'x'.repeat(70 * 1024) }]) assert.equal((await save('l-1', bad)).status, 400);
  assert.deepEqual(await save('l-1', doc).then(r => r.body), { ok: true, token: null });
  assert.equal((await mine()).length, 1);
  assert.equal((await mine(bea)).length, 0);                                  // nobody else's
  assert.equal((await call(h, 'POST /api/me/lists/{id}/link', { params: { id: 'l-1' }, user: bea })).status, 404);
  const t1 = (await call(h, 'POST /api/me/lists/{id}/link', { params: { id: 'l-1' }, user: ana })).body.token;
  assert.match(t1, /^[\w-]{20,100}$/);
  assert.equal((await call(h, 'POST /api/me/lists/{id}/link', { params: { id: 'l-1' }, user: ana })).body.token, t1);   // the same link
  let shared = await open(t1);                                                 // signed out, by the link
  assert.equal(shared.status, 200);
  assert.deepEqual([shared.body.owner, shared.body.id, shared.body.ownerName, JSON.parse(shared.body.doc).name], ['ana', 'l-1', 'Ana', 'Bedroom ideas']);
  assert.deepEqual((await save('l-1', { ...doc, name: 'Bedroom' })).body, { ok: true, token: t1 });   // a change keeps the link
  assert.equal(JSON.parse((await open(t1)).body.doc).name, 'Bedroom');
  assert.equal((await mine())[0].token, t1);
  await call(h, 'DELETE /api/me/lists/{id}/link', { params: { id: 'l-1' }, user: ana });
  assert.equal((await open(t1)).status, 404);                                  // off: the link opens nothing
  assert.equal((await mine())[0].token, null);
  assert.equal(JSON.parse((await mine())[0].doc).name, 'Bedroom');               // the list itself stays
  const t2 = (await call(h, 'POST /api/me/lists/{id}/link', { params: { id: 'l-1' }, user: ana })).body.token;
  assert.notEqual(t2, t1);
  assert.equal((await open(t1)).status, 404);
  assert.equal((await open(t2)).status, 200);
  assert.equal((await open('short')).status, 400);
  assert.equal((await open('x'.repeat(30))).status, 404);
  await call(h, 'DELETE /api/me/lists/{id}', { params: { id: 'l-1' }, user: ana });
  assert.equal((await open(t2)).status, 404);                                  // deleted with its list
  assert.equal((await mine()).length, 0);
});

test('lists: at most 100 each', async () => {
  const h = setup(), ana = as('ana');
  for (let i = 0; i < 100; i++) assert.equal((await call(h, 'PUT /api/me/lists/{id}', { params: { id: `l-${i}` }, body: { doc: { name: 'x' } }, user: ana })).status, 200);
  assert.equal((await call(h, 'PUT /api/me/lists/{id}', { params: { id: 'l-100' }, body: { doc: { name: 'x' } }, user: ana })).status, 409);
  assert.equal((await call(h, 'PUT /api/me/lists/{id}', { params: { id: 'l-5' }, body: { doc: { name: 'y' } }, user: ana })).status, 200);   // changing one still works
});
