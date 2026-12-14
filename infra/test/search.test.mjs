/* Searching by meaning (infra/lambda/search.mjs): the words as they're searched for, the text each product is embedded by, the
   index run (only new texts embedded, versions kept and dropped), the search (where the words' numbers come from, the best hits at
   or above the floor, what CloudFront may keep, logs without the words), the requests each model is sent, and the route, the dev
   server and the shop saves that start a run. The model here is fakeEmbed, which knows shared words, not meaning. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { searchNorm, searchDoc, fakeEmbed, bedrockEmbed, memoryStore, makeSearch, makeIndexer, readIndex, SEARCH_HITS, SEARCH_DIMS, CACHE_CONTROL, QVEC_DAYS,
  QUERY_MAX, DOC_MAX } from '../lambda/search.mjs';
import { BUILTIN_SHOPS, catalogueItems } from '../lambda/catalogue.mjs';
import { makeHandler, ROUTES } from '../lambda/api.mjs';
import { FakeDb } from '../dev/fake-db.mjs';
import { devApp } from '../dev/server.mjs';

const DIMS = 64;
const counting = (dims = DIMS) => { const base = fakeEmbed({ dims }), f = async (texts, kind) => { f.calls.push({ texts, kind }); return base(texts, kind); }; f.calls = []; return f; };
const clock = () => { const c = () => c.t; c.t = Date.UTC(2026, 11, 15, 9); c.tick = (ms) => { c.t += ms; }; return c; };
const item = (ref, name, kind = 'sofa', more = {}) => ({ ref, id: ref.split(':')[2], shopId: 's', shop: 'S', kind, name, line: '', material: '', about: '', color: '#ffffff', code: '', variants: null, ...more });
const silent = () => {};
const indexed = async (list, more = {}) => {
  const store = memoryStore(), embed = counting(), c = clock();
  await makeIndexer({ store, embed, model: 'fake', dims: DIMS, now: c, log: silent, items: async () => list })();
  return { store, embed, c, ...more };
};
const ask = (search, q) => search({ queryStringParameters: { q } });
const words = (logs) => JSON.stringify(logs).toLowerCase();

test('the words searched for: lower case, composed, spaces collapsed, accents kept', () => {
  assert.equal(searchNorm('  Cómoda   BLANCA \n'), 'cómoda blanca');
  assert.equal(searchNorm('cómoda'), 'cómoda');                     // typed with a combining accent: the same words
  assert.equal(searchNorm('Año'), 'año');                                 // folding it would make another word
  assert.equal(searchNorm(undefined), '');
});

test('a product\'s text: its name, line, what it is for or is in English, its material and what else it comes in', () => {
  const kivik = item('shop:ikea-es:a1', 'KIVIK sofá de 3 plazas, Tibbleby beis/gris', 'sofa', { variants: [
    { id: 'a1', pick: ['Tibbleby beis/gris'], design: null }, { id: 'a2', pick: ['Kelinge gris turquesa'], design: null }, { id: 'a3', pick: ['Tresund antracita'], design: 'Tresund antracita' }] });
  assert.equal(searchDoc(kivik), 'KIVIK sofá de 3 plazas, Tibbleby beis/gris. Sofa or armchair. Kelinge gris turquesa, Tresund antracita');
  assert.equal(searchDoc(item('shop:b:x-1', 'Verde Salvia', 'paint', { line: 'Bruguer Colores' })), 'Verde Salvia. Bruguer Colores. Paint');
  assert.equal(searchDoc(item('shop:v:b', 'Crate', 'box', { material: 'Pine' })), 'Crate. Pine');     // "Other (box shape)" says nothing
  // a role of its own says what the piece is for; a kind's catch-all role leaves the kind's name
  assert.equal(searchDoc(item('shop:i:z', 'BRIMNES zapatero de 2 compartimentos, blanco', 'dresser')), 'BRIMNES zapatero de 2 compartimentos, blanco. Shoe cabinet');
  assert.equal(searchDoc(item('shop:i:c', 'MALM cómoda de 3 cajones, blanco', 'dresser')), 'MALM cómoda de 3 cajones, blanco. Chest of drawers');
  const all = catalogueItems(BUILTIN_SHOPS).map(searchDoc);
  assert.ok(all.every(t => t.length > 0 && t.length <= DOC_MAX));
});

test('the index run embeds each new text once, writes a version, and with nothing changed embeds and writes nothing', async () => {
  const store = memoryStore(), embed = counting(), c = clock();
  let list = [item('shop:s:a', 'Green velvet sofa'), item('shop:s:b', 'Oak bookcase', 'bookcase'), item('shop:s:c', 'Green velvet sofa')];
  const run = makeIndexer({ store, embed, model: 'fake', dims: DIMS, now: c, log: silent, items: async () => list });
  let r = await run();
  assert.deepEqual([r.changed, r.items, r.embedded], [true, 3, 2]);       // two products share a text
  assert.deepEqual(embed.calls.map(x => x.kind), ['document']);
  const first = await readIndex(store, 'fake', DIMS);
  assert.deepEqual(first.refs, ['shop:s:a', 'shop:s:b', 'shop:s:c']);
  const keys = [...store.m.keys()].sort();
  c.tick(1000);
  r = await run();
  assert.deepEqual([r.changed, r.embedded, embed.calls.length], [false, 0, 1]);
  assert.deepEqual([...store.m.keys()].sort(), keys);
  // a name changed and a product added: only their texts; the rest keep their numbers
  list = [list[0], item('shop:s:b', 'Oak bookcase with doors', 'bookcase'), list[2], item('shop:s:d', 'Rattan chair', 'chair')];
  c.tick(1000);
  r = await run();
  assert.equal(r.embedded, 2);
  assert.deepEqual(embed.calls[1].texts, [searchDoc(list[1]), searchDoc(list[3])]);
  const next = await readIndex(store, 'fake', DIMS);
  assert.deepEqual([...next.vecs.subarray(0, DIMS)], [...first.vecs.subarray(0, DIMS)]);
  // another model or size: every text again
  const other = makeIndexer({ store, embed: counting(32), model: 'fake', dims: 32, now: c, log: silent, items: async () => list });
  c.tick(1000);
  assert.equal((await other()).embedded, 3);
  // a model that answers in another size fails the run, and the index in use stays
  const wrong = makeIndexer({ store, embed: counting(16), model: 'fake', dims: 32, now: c, log: silent, items: async () => [...list, item('shop:s:e', 'Cane stool', 'chair')] });
  const before = JSON.parse(store.m.get('search/current.json')).v;
  c.tick(1000);
  await assert.rejects(wrong(), /aren't 32 numbers/);
  assert.equal(JSON.parse(store.m.get('search/current.json')).v, before);
});

test('the index keeps the last three versions, current.json naming the newest', async () => {
  const store = memoryStore(), c = clock(), logs = [];
  let list = [item('shop:s:a', 'A sofa')];
  const run = makeIndexer({ store, embed: fakeEmbed({ dims: DIMS }), model: 'fake', dims: DIMS, now: c, log: (o) => logs.push(o), items: async () => list });
  const made = [];
  for (const n of ['b', 'c', 'd', 'e', 'f']) { list = [...list, item(`shop:s:${n}`, `Thing ${n}`, 'box')]; c.tick(1000); made.push((await run()).v); }
  const versions = [...new Set([...store.m.keys()].map(k => (/^search\/(v\w{10})\./.exec(k) || [])[1]).filter(Boolean))].sort();
  assert.deepEqual(versions, made.slice(-3));
  assert.equal(JSON.parse(store.m.get('search/current.json')).v, made.at(-1));
  assert.deepEqual(logs.map(l => l.index.dropped), [0, 0, 0, 1, 1]);
});

test('a search: the nearest products at or above the floor, nearest first, kept 10 minutes by CloudFront', async () => {
  const list = [item('shop:s:a', 'Green velvet sofa'), item('shop:s:b', 'Oak bookcase', 'bookcase'), item('shop:s:c', 'Green rug', 'rug'), item('shop:s:d', 'Rattan chair', 'chair')];
  const { store, embed, c } = await indexed(list);
  const at = (floor) => makeSearch({ store, embed, model: 'fake', dims: DIMS, now: c, log: silent, floor });
  const r = await ask(at(0.1), 'Green Sofa');
  assert.equal(r.statusCode, 200);
  assert.equal(r.headers['cache-control'], CACHE_CONTROL);
  const { v, hits } = JSON.parse(r.body);
  assert.equal(v, (await readIndex(store, 'fake', DIMS)).v);
  assert.equal(hits[0][0], 'shop:s:a');
  // the floor keeps exactly the products scoring at or above it, in the same order as with none
  const all = JSON.parse((await ask(at(-1), 'green sofa')).body).hits;
  assert.equal(all.length, list.length);
  assert.ok(all.every(([, s], i) => i === 0 || s <= all[i - 1][1]));
  assert.deepEqual(hits, all.filter(([, s]) => s >= 0.1));
  const mid = (all[0][1] + all.at(-1)[1]) / 2, cut = JSON.parse((await ask(at(mid), 'green sofa')).body).hits;   // a floor the scores straddle
  assert.deepEqual(cut, all.filter(([, s]) => s >= mid));
  assert.ok(cut.length > 0 && cut.length < all.length);
});

test('the words\' numbers come from memory, else the table (30 days), else the model; no word is logged or stored', async () => {
  const { store, embed, c } = await indexed([item('shop:s:a', 'Green velvet sofa')]);
  const db = new FakeDb(), logs = [], made = embed.calls.length;
  const opts = { store, db, table: 't', embed, model: 'fake', dims: DIMS, now: c, log: (o) => logs.push(o) };
  const search = makeSearch(opts);
  await ask(search, 'green sofa');
  await ask(search, '  GREEN   sofa ');                                   // the same words
  await ask(makeSearch(opts), 'green sofa');                              // another instance, as after a cold start
  assert.deepEqual(logs.map(l => l.search.from), ['model', 'mem', 'db']);
  assert.deepEqual(embed.calls.slice(made).map(x => x.kind), ['query']);
  const kept = [...db.items.values()].filter(i => i.PK.startsWith('QVEC#'));
  assert.equal(kept.length, 1);
  assert.equal(kept[0].expiresAt, Math.floor(c() / 1000) + QVEC_DAYS * 86400);
  assert.ok(!words([kept, logs]).includes('green') && !words([kept, logs]).includes('sofa'));
});

test('too few or too many characters is a 400, before there\'s an index a 503, a model that fails a 502: none kept, none with the words', async () => {
  const empty = makeSearch({ store: memoryStore(), embed: fakeEmbed({ dims: DIMS }), model: 'fake', dims: DIMS, log: silent });
  for (const q of ['', ' a ', 'x'.repeat(QUERY_MAX + 1)]) {
    const r = await ask(empty, q);
    assert.deepEqual([r.statusCode, r.headers['cache-control']], [400, 'no-store']);
  }
  const r = await ask(empty, 'ab');
  assert.deepEqual([r.statusCode, r.headers['cache-control']], [503, 'no-store']);
  const { store, c } = await indexed([item('shop:s:a', 'Green velvet sofa')]), logs = [];
  const fails = async () => { throw Object.assign(new Error('could echo green sofa'), { name: 'ThrottlingException' }); };
  const broken = makeSearch({ store, embed: fails, model: 'fake', dims: DIMS, now: c, log: (o) => logs.push(o) });
  const bad = await ask(broken, 'green sofa');
  assert.deepEqual([bad.statusCode, bad.headers['cache-control']], [502, 'no-store']);
  assert.equal(logs[0].search.error, 'ThrottlingException');
  assert.ok(!words(logs).includes('green'));
});

test('a warm search answers from the index it holds, reading current.json again in the background once a minute', async () => {
  let list = [item('shop:s:a', 'Green velvet sofa')];
  const store = memoryStore(), c = clock(), embed = fakeEmbed({ dims: DIMS }), reads = [];
  const run = makeIndexer({ store, embed, model: 'fake', dims: DIMS, now: c, log: silent, items: async () => list });
  const v1 = (await run()).v, watched = { ...store, get: (k) => { reads.push(k); return store.get(k); } };
  const search = makeSearch({ store: watched, embed, model: 'fake', dims: DIMS, now: c, log: silent });
  const vOf = async () => JSON.parse((await ask(search, 'green sofa')).body).v;
  const settle = () => new Promise(r => setImmediate(r));
  assert.equal(await vOf(), v1);
  list = [...list, item('shop:s:b', 'Blue sofa')];
  c.tick(1000);
  const v2 = (await run()).v, before = reads.length;
  assert.equal(await vOf(), v1);
  assert.equal(reads.length, before, 'nothing read within the minute');
  c.tick(60e3);
  assert.equal(await vOf(), v1, 'the search that starts the read doesn\'t wait for it');
  await settle();
  assert.equal(await vOf(), v2);
  // with no index yet, every search tries again rather than waiting a minute
  const empty = memoryStore(), none = makeSearch({ store: empty, embed, model: 'fake', dims: DIMS, now: c, log: silent });
  assert.equal((await ask(none, 'green sofa')).statusCode, 503);
  await makeIndexer({ store: empty, embed, model: 'fake', dims: DIMS, now: c, log: silent, items: async () => list })();
  assert.equal((await ask(none, 'green sofa')).statusCode, 200);
});

test('at most the best hundred; equal scores keep the catalogue\'s order', async () => {
  const list = Array.from({ length: 150 }, (_, i) => item(`shop:s:p${i}`, 'Green velvet sofa'));
  const { store, c } = await indexed(list);
  const hits = JSON.parse((await ask(makeSearch({ store, embed: fakeEmbed({ dims: DIMS }), model: 'fake', dims: DIMS, now: c, log: silent }), 'green velvet sofa')).body).hits;
  assert.equal(hits.length, SEARCH_HITS);
  assert.deepEqual(hits.map(h => h[0]), list.slice(0, SEARCH_HITS).map(p => p.ref));
});

test('what each model is sent: Titan one text a call, a few at a time; Cohere up to 96, a query its own way; a wrong size fails', async () => {
  const sent = [], reply = (o) => ({ body: new TextEncoder().encode(JSON.stringify(o)) });
  let open = 0, most = 0;
  const titan = { send: async (cmd) => {
    open++; most = Math.max(most, open); sent.push(cmd.input);
    await new Promise(r => setTimeout(r, 2)); open--;
    return reply({ embedding: Array(SEARCH_DIMS).fill(1) });
  } };
  const out = await bedrockEmbed({ client: titan, atOnce: 3 })(['a', 'b', 'c', 'd', 'e'], 'document');
  assert.equal(sent.length, 5);
  assert.equal(most, 3);
  assert.deepEqual(JSON.parse(sent[0].body), { inputText: 'a', dimensions: SEARCH_DIMS, normalize: true });
  assert.equal(sent[0].modelId, 'amazon.titan-embed-text-v2:0');
  assert.ok(Math.abs(out[4].reduce((s, x) => s + x * x, 0) - 1) < 1e-5, 'a unit vector');
  const cohereSent = [];
  const cohere = { send: async (cmd) => { const b = JSON.parse(cmd.input.body); cohereSent.push(b); return reply({ embeddings: { float: b.texts.map(() => Array(1024).fill(0.5)) } }); } };
  const embed = bedrockEmbed({ client: cohere, model: 'cohere.embed-multilingual-v3', dims: 1024 });
  assert.equal((await embed(Array.from({ length: 100 }, (_, i) => `t${i}`), 'document')).length, 100);
  await embed(['green sofa'], 'query');
  assert.deepEqual(cohereSent.map(b => [b.texts.length, b.input_type]), [[96, 'search_document'], [4, 'search_document'], [1, 'search_query']]);
  const short = { send: async () => reply({ embedding: Array(256).fill(1) }) };
  await assert.rejects(bedrockEmbed({ client: short })(['a']), new RegExp(`256 numbers, not ${SEARCH_DIMS}`));
});

// The stand-in knows shared words, not meaning ("cómoda blanca" finds the paint Roca blanca first): what the real model finds is
// for the evals (tests/search-evals.mjs). This checks the pipe from the real catalogues to the hits.
test('the built-in catalogues end to end: every product indexed, and a name finds its products', async () => {
  const list = catalogueItems(BUILTIN_SHOPS), store = memoryStore(), embed = fakeEmbed({ dims: 512 });
  const r = await makeIndexer({ store, embed, model: 'fake', dims: 512, log: silent, items: async () => list })();
  assert.equal(r.items, list.length);
  const search = makeSearch({ store, embed, model: 'fake', dims: 512, log: silent });
  const hits = JSON.parse((await ask(search, 'kallax')).body).hits, refs = new Set(list.map(p => p.ref));
  assert.ok(hits.length > 0 && hits.every(([ref]) => refs.has(ref)));
  assert.match(list.find(p => p.ref === hits[0][0]).name, /^KALLAX/);
});

test('the route is public and answered by the search function; a saved shop starts the index\'s run, which never fails the save', async () => {
  assert.ok(ROUTES.some(([m, p, auth, other]) => m === 'GET' && p === '/api/search' && !auth && other === 'search'));
  const asked = [];
  const h = makeHandler({ db: new FakeDb(), table: 't', presign: async () => ({}), reindex: async () => { asked.push(1); } });
  const vendor = { authorizer: { jwt: { claims: { sub: 'ana', name: 'Ana', 'cognito:groups': '[vendors]' } } } };
  const save = (hh) => hh({ routeKey: 'PUT /api/shops/me', pathParameters: {}, body: JSON.stringify({ doc: { name: 'Casa Lino', products: [] } }), requestContext: vendor });
  assert.equal((await save(h)).statusCode, 200);
  assert.equal(asked.length, 1);
  const broken = makeHandler({ db: new FakeDb(), table: 't', presign: async () => ({}), reindex: () => { throw Object.assign(new Error('x'), { name: 'ResourceNotFoundException' }); } });
  assert.equal((await save(broken)).statusCode, 200);
});

test('the dev server: search only when asked, the route\'s own headers kept', async () => {
  const serve = async (opts) => {
    const server = createServer(devApp({ dataFile: null, ...opts }));
    await new Promise(r => server.listen(0, r));
    const base = `http://localhost:${server.address().port}`;
    return { get: (p) => fetch(base + p), close: () => new Promise(r => server.close(r)) };
  };
  const off = await serve({});
  assert.equal((await (await off.get('/config.json')).json()).search, undefined);
  assert.equal((await off.get('/api/search?q=kallax')).status, 404);
  await off.close();
  const on = await serve({ search: 'fake' });
  assert.equal((await (await on.get('/config.json')).json()).search, true);
  let r;
  for (let i = 0; i < 100; i++) { r = await on.get('/api/search?q=kallax&utm_source=x'); if (r.status !== 503) break; await new Promise(res => setTimeout(res, 50)); }
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), CACHE_CONTROL);
  assert.ok((await r.json()).hits.length > 0);
  await on.close();
});

test('the browser sends the words as the server takes them (meaningText in src/fits.js and searchNorm), so CloudFront keys them alike', async () => {
  const { logic } = await import('./logic-vm.mjs');
  const meaningText = logic().get('meaningText');
  for (const q of ['  Cómoda   BLANCA \n', 'cómoda', 'AÑO', 'sofá\tgris', 'ＫＡＬＬＡＸ', 'ß', 'İstanbul', '', null, undefined, 42, 'x'.repeat(120)]) {
    assert.equal(meaningText(q), searchNorm(q), JSON.stringify(q));
  }
});
