/* What people ask Kobo's AI and what came of it (lambda/chats.mjs): what the rows hold and leave out, for both routes; that only the link,
   which runs out, says whose; that failing to keep one never stops the answer; that someone who asked isn't kept; who reads them, a page at
   a time; and the reader (tools/chats.mjs). The words here are made up. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeHandler } from '../lambda/api.mjs';
import { LINK_DAYS, chatRow, chatLink, noChats, chatMessages, chatCost, personCode } from '../lambda/chats.mjs';
import { chatSaid } from '../../tools/chats.mjs';
import { FakeDb } from '../dev/fake-db.mjs';

const T = Date.UTC(2026, 11, 28, 12);
const setup = (answer, clock = { t: T }) => { const db = new FakeDb(); const h = makeHandler({ db, table: 't', now: () => clock.t, presign: async () => ({}), llm: async () => answer() }); return { db, h, clock }; };
const post = async (h, route, body, claims = {}, more = {}) => {
  const err = console.error, log = console.log; console.error = console.log = () => {};
  try { const r = await h({ routeKey: route, pathParameters: {}, body: JSON.stringify(body), ...more, requestContext: { authorizer: { jwt: { claims: { sub: 'ana', name: 'Ana Secret', email: 'ana@example.com', ...claims } } } } }); return { status: r.statusCode, body: JSON.parse(r.body) }; }
  finally { console.error = err; console.log = log; }
};
const kept = (db) => [...db.items.values()].filter(x => String(x.PK).startsWith('CHAT#'));
const facts = { units: 'cm', rooms: [{ id: 'r1', name: 'Bedroom' }] }, tokens = { in: 1000, cached: 400, out: 50 };
const ok = (o) => () => ({ model: 'fake', tokens, text: JSON.stringify(o) });

const links = (db) => [...db.items.values()].filter(x => String(x.GSI1PK).startsWith('CHATWHO#'));
const admin = { sub: 'boss', 'cognito:groups': '[admins]' };
const chatsOf = async (h, before) => post(h, 'GET /api/chats', null, admin, { queryStringParameters: before ? { before } : undefined });

test('chats: a round is kept whole, and nothing in it says whose or at what time: only the link does, for 90 days', async () => {
  const { db, h } = setup(ok({ do: null, say: 'It is 14 m².' }));
  const r = await post(h, 'POST /api/me/ask', { text: ' How big is it? ', facts, results: [{ act: 'sum', what: 'floor' }] });
  assert.equal(r.status, 200);
  const [row, ...more] = kept(db), [link] = links(db);
  assert.equal(more.length, 0);
  assert.equal(row.PK, 'CHAT#2026-12'); assert.equal(row.SK, `28#${r.body.chat}#000000000`);
  assert.deepEqual([row.what, row.text, row.round, row.model], ['ask', 'How big is it?', 1, 'fake']);
  assert.deepEqual(JSON.parse(row.sent), { facts, results: [{ act: 'sum', what: 'floor' }] });
  assert.equal(JSON.parse(row.got).say, 'It is 14 m².');
  assert.deepEqual(row.tokens, tokens);
  assert.ok(!('error' in row) && !('expiresAt' in row), 'the chat stays');
  const all = JSON.stringify(row);
  assert.doesNotMatch(all, /ana|Secret|example\.com/);
  assert.ok(!all.includes(String(T)) && !/12:00|T12/.test(all), 'the day, never the time');
  assert.ok(r.body.ask && !all.includes(r.body.ask), 'the credits’ history keeps the ask id with the account');
  assert.deepEqual([link.PK, link.sub, link.chat, link.at, link.expiresAt], ['USER#ana', 'ana', r.body.chat, T, Math.floor(T / 1000) + LINK_DAYS * 86400]);
  assert.ok(!('tokens' in r.body), 'the app isn’t told what it took');
});

test('chats: a message’s rounds share its id, an admin’s too; someone else’s id, or one that ran out, starts another', async () => {
  const { db, h, clock } = setup(ok({ do: null, say: 'Hello.' }));
  const a = await post(h, 'POST /api/me/ask', { text: 'hello', facts }, admin);
  clock.t += 5000;
  const b = await post(h, 'POST /api/me/design', { text: 'hello', spec: { size: { w: 1 } }, chat: a.body.chat }, admin);
  assert.deepEqual([b.status, b.body.chat], [200, a.body.chat]);
  assert.deepEqual(kept(db).map(x => x.SK), [`28#${a.body.chat}#000000000`, `28#${a.body.chat}#000005000`]);
  assert.ok(!('chat' in JSON.parse(kept(db)[1].sent)));
  assert.notEqual((await post(h, 'POST /api/me/ask', { text: 'hello', facts, chat: a.body.chat })).body.chat, a.body.chat);
  clock.t += (LINK_DAYS + 1) * 864e5;
  assert.notEqual((await post(h, 'POST /api/me/ask', { text: 'hello', facts, chat: a.body.chat }, admin)).body.chat, a.body.chat);
});

test('chats: what a message came to is kept with it once, by whoever sent it, and only as the app sends it', async () => {
  const { db, h } = setup(ok({ do: null, say: 'Hello.' }));
  const { body: { chat } } = await post(h, 'POST /api/me/ask', { text: 'a shelf', facts }), route = 'POST /api/me/chats/{id}', at = { pathParameters: { id: chat } };
  const picture = 'data:image/jpeg;base64,QUJD', made = { say: 'Here it is.', name: 'Shelf', design: { size: { w: 1 } }, checks: ['Too deep'], picture, more: 'x' };
  assert.equal((await post(h, route, made, { sub: 'ben' }, at)).status, 404);
  assert.equal((await post(h, route, made, {}, { pathParameters: { id: 'x' } })).status, 404);
  for (const bad of [{ picture: 'data:image/svg+xml;base64,QUJD' }, { picture: 'https://example.com/a.jpg' }, { picture: 'data:image/jpeg;base64,' + 'A'.repeat(200 * 1024) }, { design: [1] }, { design: { x: 'y'.repeat(30 * 1024) } }])
    assert.equal((await post(h, route, bad, {}, at)).status, 400);
  assert.equal((await post(h, route, made, {}, at)).status, 200);
  assert.equal((await post(h, route, { say: 'Another' }, {}, at)).status, 200);
  const row = kept(db).find(x => x.SK.endsWith('#made'));
  assert.deepEqual(row, { PK: 'CHAT#2026-12', SK: `28#${chat}#made`, say: 'Here it is.', name: 'Shelf', design: { size: { w: 1 } }, checks: ['Too deep'], picture });
});

test('chats: Kobo’s admins read them, with what was made, and once the link runs out nobody can tell whose', async () => {
  const { db, h, clock } = setup(ok({ do: null, say: 'Hello.', unsupported: [] }));
  const { body: { chat } } = await post(h, 'POST /api/me/ask', { text: 'a shelf', facts });
  await post(h, 'POST /api/me/chats/{id}', { say: 'Hello.' }, {}, { pathParameters: { id: chat } });
  assert.equal((await post(h, 'GET /api/chats', null)).status, 403);
  let r = await chatsOf(h);
  assert.equal(r.status, 200); assert.equal(r.body.next, null);
  const [m] = r.body.chats;
  assert.deepEqual([m.chat, m.day, m.at, m.who, m.text, m.rounds.length, m.made.say, m.wrong], [chat, '2026-12-28', T, personCode('ana'), 'a shelf', 1, 'Hello.', false]);
  assert.ok(!JSON.stringify(r.body).includes('"ana"') && !('facts' in m.rounds[0]));
  clock.t += LINK_DAYS * 864e5;                       // DynamoDB hasn't deleted it yet: it's already gone here
  r = await chatsOf(h);
  assert.equal(r.body.chats.length, 1);
  assert.ok(!('at' in r.body.chats[0]) && !('who' in r.body.chats[0]));
});

test('chats: pages go back whole days at a time, over the months, with every message once', async () => {
  const { db, h, clock } = setup(ok({}));
  clock.t = Date.UTC(2027, 1, 20, 12);
  const want = [];
  for (const [t, n] of [[Date.UTC(2027, 1, 20), 8], [Date.UTC(2027, 1, 19), 15], [Date.UTC(2027, 1, 18), 3], [Date.UTC(2026, 11, 30), 70]])
    for (let i = 0; i < n; i++) {
      const chat = (i * 7919 + t / 864e5).toString(16).padStart(16, '0'), at = t + i * 1000; want.push(chat);
      for (const k of [0, 500]) { const x = chatRow({ chat, at, now: at + k, what: 'ask', ms: 1, body: { text: 'hi' }, out: { text: '{}' } }); db.items.set(`${x.PK}|${x.SK}`, x); }
      const l = chatLink('ana', chat, at); db.items.set(`${l.PK}|${l.SK}`, l);
    }
  const pages = []; let before = '';
  do { const { body } = await chatsOf(h, before); pages.push(body.chats); before = body.next; } while (before && pages.length < 9);
  assert.deepEqual(pages.map(p => p.length), [23, 60, 13]);
  assert.deepEqual(pages.flat().map(m => m.chat).sort(), want.sort());
  assert.ok(pages.flat().every(m => m.rounds.length === 2));
  assert.ok(pages[0].every((m, i, a) => !i || a[i - 1].at > m.at), 'the newest first');
  assert.equal((await chatsOf(h, 'nonsense')).body.chats.length, 23);
});

test('chats: Describe it keeps how many pictures went, never the pictures', async () => {
  const { db, h } = setup(ok({ patch: [], name: 'Shelf', seen: 1, unsupported: ['It can’t hang on a wall'] }));
  const picture = 'data:image/jpeg;base64,' + 'QUJD'.repeat(40);
  assert.equal((await post(h, 'POST /api/me/design', { text: 'like this', spec: { size: { w: 1 } }, boards: [{ ref: 'x' }], images: [picture] })).status, 200);
  const [row] = kept(db);
  assert.deepEqual([row.what, row.pictures], ['design', 1]);
  assert.deepEqual(Object.keys(JSON.parse(row.sent)), ['spec']);
  assert.doesNotMatch(JSON.stringify(row), /QUJDQUJD/);
});

test('chats: an answer that never comes, or can’t be read, is kept with why', async () => {
  for (const [route, body] of [['POST /api/me/ask', { text: 'hello', facts }], ['POST /api/me/design', { text: 'a shelf', spec: { size: { w: 1 } } }]]) {
    for (const [answer, status, error] of [[() => { throw Object.assign(new Error('t'), { timeout: true }); }, 504, 'timeout'], [() => { throw new Error('x'); }, 502, 'failed'], [() => ({ text: 'no', model: 'fake' }), 502, 'unreadable']]) {
      const { db, h } = setup(answer);
      assert.equal((await post(h, route, body)).status, status);
      assert.deepEqual(kept(db).map(x => x.error), [error], `${route} ${error}`);
    }
  }
});

test('chats: someone who asked isn’t kept, a message refused isn’t either, and failing to keep one never stops the answer', async () => {
  const a = setup(ok({ do: null, say: 'Hello.' }));
  a.db.items.set('USER#ana|NOCHATS', noChats('ana'));
  assert.equal((await post(a.h, 'POST /api/me/ask', { text: 'hello', facts })).status, 200);
  assert.equal(kept(a.db).length, 0);
  assert.equal((await post(a.h, 'POST /api/me/ask', { text: '', facts }, { sub: 'ben' })).status, 400);
  assert.equal(kept(a.db).length, 0);
  const b = setup(ok({ do: null, say: 'Hello.' })), send = b.db.send.bind(b.db);
  b.db.send = async (c) => { if (c.input && c.input.Item && String(c.input.Item.PK).startsWith('CHAT#')) throw new Error('full'); return send(c); };
  const r = await post(b.h, 'POST /api/me/ask', { text: 'hello', facts });
  assert.deepEqual([r.status, r.body.say], [200, 'Hello.']);
});

test('chats: the reader says what went wrong, what was made and what it took', () => {
  const row = (chat, ms, o) => ({ PK: 'CHAT#2026-12', SK: `28#${chat}#${String(ms).padStart(9, '0')}`, text: 'a floating shelf', ms: 1000, tokens, sent: '{}', got: '{}', what: 'ask', ...o });
  const ms = chatMessages([row('b'.repeat(16), 2, { what: 'design', got: JSON.stringify({ name: 'Shelf', patch: [], unsupported: ['hang on a wall'] }) }), row('b'.repeat(16), 0, { got: JSON.stringify({ do: { act: 'design' } }) }),
    { PK: 'CHAT#2026-12', SK: `28#${'b'.repeat(16)}#made`, say: 'Here’s a draft.', name: 'Shelf', design: { size: { w: 1 } }, checks: [], picture: 'data:image/jpeg;base64,QUJD' },
    row('c'.repeat(16), 0, { text: 'hi', got: '', sent: '{"cut', error: 'timeout' })], new Map([['b'.repeat(16), { chat: 'b'.repeat(16), sub: 'ana', at: T }]]));
  assert.deepEqual(ms.map(m => [m.text, m.rounds.length, m.wrong, m.who]), [['a floating shelf', 2, true, personCode('ana')], ['hi', 1, true, undefined]]);
  const said = chatSaid(ms[0]);
  assert.match(said, /> a floating shelf\n  ask: \{"act":"design"\}\n  design: Shelf \[\]\n  can't: hang on a wall\n  shown: Here’s a draft\.\n  made: Shelf \{"size":\{"w":1\}\}\n  \(a picture of it\)$/);
  assert.ok(!said.includes('ana') && !said.includes('QUJD'));
  assert.match(chatSaid(ms[1]), /^2026-12-28  \(no link\).*\n.*\n.*ERROR timeout/);
  assert.equal(chatCost({ in: 1e6, cached: 0, out: 0 }), 0.15);
  const busy = Date.UTC(2026, 11, 28, 7), at = (now) => chatRow({ chat: 'b'.repeat(16), at: now, now, what: 'ask', ms: 1, body: { text: 'x' } });
  assert.deepEqual([at(busy).peak, at(T).peak], [true, undefined]);
  assert.equal(chatCost({ in: 1e6, cached: 1e6, out: 1e6 }, true), 2 * 0.603, 'twice at DeepSeek’s busy hours');
});

test('chats: the privacy page and the notes under both boxes say how long they’re linked to an account', () => {
  const src = (f) => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8');
  for (const f of ['privacy.html', 'ui/studio/ask.jsx', 'ui/studio/design.jsx']) assert.match(src(f), new RegExp(`after ${LINK_DAYS} days`, 'i'), f);
  assert.doesNotMatch(src('privacy.html'), /doesn't keep or log what you wrote|the chat is gone/);
});
