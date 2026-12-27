/* What a picture shows, named before a new piece is drawn from it (nameShown and namePrompt, infra/lambda/design.mjs), so that the rules
   for that kind go with the request; and the bench's sketches and closeness, which showed it was needed (tests/bench/README.md). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { designPrompt, namePrompt, nameShown, readNamed, NAME_MS } from '../lambda/design.mjs';
import { makeHandler } from '../lambda/api.mjs';
import { FakeDb } from '../dev/fake-db.mjs';
import { scored, sketches } from '../../tests/bench/bench.mjs';
import { closeness } from '../../tests/bench/close.mjs';
import { drawNapkin } from '../../tests/bench/napkin.mjs';
import { get, takeApart } from '../../tests/bench/kobo.mjs';

const clean = (d) => JSON.parse(JSON.stringify(get('cleanDesign')(d))), PNG = 'data:image/png;base64,iVBORw0KGgo=', said = (o) => JSON.stringify({ shows: 'piece', ...o });
const asked = (named, more = {}) => designPrompt({ text: 'Make this', spec: {}, mode: 'new', images: [PNG], named, ...more });
const all = (m) => m[0].content + (typeof m[1].content === 'string' ? m[1].content : m[1].content[0].text);

test('only the words Kobo knows are read from what it named', () => {
  assert.deepEqual(readNamed(said({ frame: 'ends', legs: 'x', boards: 1, diagonals: true, note: 'nice' })), { frame: 'ends', legs: 'x', boards: 1, diagonals: true });
  assert.deepEqual(readNamed(said({ frame: 'posts', legs: ['x'], boards: 400, open_top: 'yes' })), { frame: 'posts', legs: 'straight' });
  assert.deepEqual(readNamed(said({ frame: 'none', hangs: true, legs: 'x' })), { hangs: true });
  for (const plain of [said({ frame: 'none' }), '{"shows":"place","frame":"posts"}', '{"shows":"example","hangs":true}', 'a chest', '', null, '[]', said({ frame: ['posts'] })]) assert.equal(readNamed(plain), null, String(plain));
});
test('a metal frame has no drawers or doors, so a piece with them is never named as one', () => assert.equal(readNamed(said({ fronts: true, frame: 'posts', boards: 5 })), null));

test('a plain cabinet is asked for word for word as it was, and a named one gets its kind’s rules', () => {
  assert.deepEqual(asked(null), asked(undefined));
  for (const [named, rule] of [[{ frame: 'posts', legs: 'straight', boards: 3 }, 'A METAL FRAME\n'], [{ hangs: true }, 'ON THE WALL'], [{ knees: true }, 'DESKS\n']]) {
    assert.ok(!all(asked(null)).includes(rule), rule); assert.ok(all(asked(named)).includes(rule), rule); assert.ok(all(asked(named)).includes('THE PICTURE SHOWS '));
  }
  const frame = all(asked({ frame: 'ends', legs: 'x', boards: 1 }));
  assert.ok(frame.includes('crossed legs, 1 board in all') && frame.includes('"sizes": {"w"') && !frame.includes('"stands_on":'), 'a frame is measured by its boards, and still asked its size');
});

test('it’s asked once, only for a new piece with a picture, and an answer that never comes names nothing', async () => {
  const calls = [], llm = async (m, o) => { calls.push(o); return { text: said({ hangs: true }), tokens: { in: 5 } }; };
  assert.deepEqual(await nameShown(llm, { text: 'x', images: [PNG], mode: 'new' }), { named: { hangs: true }, tokens: { in: 5 } });
  assert.equal(calls[0].timeoutMs, NAME_MS);
  for (const b of [{ images: [PNG], mode: 'change' }, { images: [], mode: 'new' }, { images: [PNG], mode: 'new', named: null }]) assert.equal((await nameShown(llm, { text: 'x', ...b })).named, null);
  assert.deepEqual((await nameShown(llm, { text: 'x', mode: 'new', named: { hangs: true, frame: 'gold', evil: 1 } })).named, { hangs: true });
  assert.equal(calls.length, 1);
  assert.equal((await nameShown(async () => { throw new Error('timeout'); }, { text: 'x', images: [PNG], mode: 'new' })).named, null);
  assert.ok(namePrompt({ text: 'x', images: [PNG] })[1].content[1].image_url.url === PNG);
});

test('the route names the picture, draws from it and says what it was named, for one credit', async () => {
  const sent = [], db = new FakeDb(), h = makeHandler({ db, table: 't', now: () => 1.8e12, presign: async () => ({}), llm: async (m) => { sent.push(m); return { text: sent.length === 1 ? said({ knees: true }) : '{"patch":[],"seen":1}', model: 'm', tokens: { in: 1, cached: 0, out: 1 } }; } });
  const post = async (body) => { const r = await h({ routeKey: 'POST /api/me/design', rawPath: '/api/me/design', requestContext: { http: { method: 'POST', path: '/api/me/design' }, authorizer: { jwt: { claims: { sub: 'u1', name: 'A' } } } }, headers: {}, body: JSON.stringify(body) }); return { status: r.statusCode, ...JSON.parse(r.body) }; };
  const body = { text: 'Make this', mode: 'new', spec: {}, images: [PNG] }, a = await post(body);
  assert.equal(a.status, 200); assert.deepEqual(a.named, { knees: true }); assert.equal(sent.length, 2); assert.ok(all(sent[1]).includes('DESKS\n'));
  const { images, ...again } = body, b = await post({ ...again, ask: a.ask, named: a.named, errors: ['e'] });
  assert.equal(b.status, 200); assert.equal(sent.length, 3, 'a fix round isn’t looked at again'); assert.ok(all(sent[2]).includes('DESKS\n')); assert.deepEqual(b.credits, a.credits);
});

test('the bench’s right answers are right, and exactly where they should be', () => {
  for (const c of sketches()) { const t = scored(c, { design: clean(c.want), errors: [], questions: [] }); assert.ok(t.right, `${c.id}: ${t.diffs}`); assert.ok(t.close.lines === 1 && t.close.off < 0.05, c.id); }
});
test('closeness says how far off a piece is, in cm', () => {
  const c = sketches().find(x => x.id === 'steel-desk-words'), off = closeness(clean({ ...c.want, size: { ...c.want.size, w: c.want.size.w + 0.1 } }), clean(c.want));
  assert.ok(Math.abs(off.size.w - 10) < 0.01 && off.lines < 1 && off.off > 0, JSON.stringify(off));
});
test('a sketch is the same every time it’s drawn', () => {
  const c = sketches().find(x => x.napkin), draw = () => drawNapkin(takeApart(c.draw), { id: c.id, ...c.napkin });
  assert.ok(draw().equals(draw()));
});
