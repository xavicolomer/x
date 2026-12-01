import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeHandler } from '../lambda/api.mjs';
import { FakeDb } from '../dev/fake-db.mjs';

const setup = () => { const clock = { t: 1000 }; return makeHandler({ db: new FakeDb(), table: 't', now: () => ++clock.t, presign: async () => ({}) }); };
const as = (sub) => ({ authorizer: { jwt: { claims: { sub, name: sub } } } });
const call = async (h, routeKey, { params = {}, body, user } = {}) => {
  const r = await h({ routeKey, pathParameters: params, body: body && JSON.stringify(body), requestContext: user || {} });
  return { status: r.statusCode, body: JSON.parse(r.body || '{}') };
};
const home = { name: 'Piso', rooms: [{ id: 'room-1', name: 'Salón', w: 4, l: 5, h: 2.6, items: [] }] };
const piece = { name: 'Bookcase' };
const list = (items, name = 'Ideas') => ({ doc: { v: 1, name, note: '', items: items.map(([kind, owner, id]) => ({ kind, owner, id, at: 1 })) } });
const savesOf = async (h, route, key, owner, id) => ((await call(h, route)).body[key].find(x => x.owner === owner && x.id === id) || {}).saves;

test('saves: one per person however many of their lists hold it, never your own, gone when no list holds it', async () => {
  const h = setup();
  await call(h, 'PUT /api/homes/{id}', { params: { id: 'r-1' }, body: { home, summary: { name: 'Piso' } }, user: as('ana') });
  await call(h, 'PUT /api/pieces/{id}', { params: { id: 'p-1' }, body: { piece, summary: { name: 'Bookcase' } }, user: as('ana') });
  assert.equal(await savesOf(h, 'GET /api/homes', 'homes', 'ana', 'r-1'), 0);
  // Bea saves the home in two lists and the piece in one; Cai saves the home; Ana saves her own
  await call(h, 'PUT /api/me/lists/{id}', { params: { id: 'l-1' }, body: list([['home', 'ana', 'r-1'], ['piece', 'ana', 'p-1']]), user: as('bea') });
  await call(h, 'PUT /api/me/lists/{id}', { params: { id: 'l-2' }, body: list([['home', 'ana', 'r-1']], 'More'), user: as('bea') });
  await call(h, 'PUT /api/me/lists/{id}', { params: { id: 'l-1' }, body: list([['home', 'ana', 'r-1']]), user: as('cai') });
  await call(h, 'PUT /api/me/lists/{id}', { params: { id: 'l-1' }, body: list([['home', 'ana', 'r-1']]), user: as('ana') });
  assert.equal(await savesOf(h, 'GET /api/homes', 'homes', 'ana', 'r-1'), 2);
  assert.equal(await savesOf(h, 'GET /api/pieces', 'pieces', 'ana', 'p-1'), 1);
  // Bea takes the home out of one list: still saved in the other
  await call(h, 'PUT /api/me/lists/{id}', { params: { id: 'l-1' }, body: list([['piece', 'ana', 'p-1']]), user: as('bea') });
  assert.equal(await savesOf(h, 'GET /api/homes', 'homes', 'ana', 'r-1'), 2);
  // then deletes that other list: she no longer counts
  await call(h, 'DELETE /api/me/lists/{id}', { params: { id: 'l-2' }, user: as('bea') });
  assert.equal(await savesOf(h, 'GET /api/homes', 'homes', 'ana', 'r-1'), 1);
  // a list saved twice the same doesn't count twice
  await call(h, 'PUT /api/me/lists/{id}', { params: { id: 'l-1' }, body: list([['home', 'ana', 'r-1']]), user: as('cai') });
  assert.equal(await savesOf(h, 'GET /api/homes', 'homes', 'ana', 'r-1'), 1);
});

test('saves: lists from before saves were counted are counted the first time their owner reads them', async () => {
  const db = new FakeDb(), h = makeHandler({ db, table: 't', presign: async () => ({}) });
  await call(h, 'PUT /api/homes/{id}', { params: { id: 'r-1' }, body: { home, summary: { name: 'Piso' } }, user: as('ana') });
  // a list written straight to the table, as lists were before this version
  await db.send({ constructor: { name: 'PutCommand' }, input: { TableName: 't', Item: { PK: 'USER#bea', SK: 'LIST#l-old', id: 'l-old', doc: JSON.stringify(list([['home', 'ana', 'r-1']]).doc), updatedAt: 1 } } });
  assert.equal(await savesOf(h, 'GET /api/homes', 'homes', 'ana', 'r-1'), 0);
  await call(h, 'GET /api/me/lists', { user: as('bea') });
  assert.equal(await savesOf(h, 'GET /api/homes', 'homes', 'ana', 'r-1'), 1);
  await call(h, 'GET /api/me/lists', { user: as('bea') });                 // once
  assert.equal(await savesOf(h, 'GET /api/homes', 'homes', 'ana', 'r-1'), 1);
});
