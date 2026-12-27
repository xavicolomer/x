import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeHandler, DESIGN_DAY, FREE_MONTH, DESIGN_ROUNDS } from '../lambda/api.mjs';
import { designPrompt, readDesign, readSpace, chatLlm, sized } from '../lambda/design.mjs';
import { FakeDb } from '../dev/fake-db.mjs';

/* Describe it's route (POST /api/me/design) with a pretend model: llm(messages) answers with what the test gives it, and keeps the
   messages it was sent in h.sent. */
const setup = (answer = () => ({ text: '{"patch":[]}', model: 'fake' }), opts = {}) => {
  const clock = { t: Date.UTC(2026, 11, 3, 10) }, sent = [];
  const llm = 'llm' in opts ? opts.llm : async (messages, o) => { if (o && o.naming) return { text: '{}' }; sent.push(messages); return answer(messages); };        // the look at a picture first: shown.test.mjs
  const db = new FakeDb(), h = makeHandler({ db, table: 't', now: () => ++clock.t, llm, presign: async () => ({}) });
  return Object.assign(h, { clock, sent, db });
};
const wallet = async (h, user = as('ana')) => JSON.parse((await h({ routeKey: 'GET /api/me/wallet', pathParameters: {}, requestContext: user })).body);
// a wallet as it would be after some use this month (the clock starts in December 2026)
const seed = (h, sub, w) => h.db.items.set(`USER#${sub}|WALLET`, { PK: `USER#${sub}`, SK: 'WALLET', month: '2026-12', rev: 7, bought: 0, ...w });
const as = (sub, groups = '') => ({ authorizer: { jwt: { claims: { sub, name: sub, 'cognito:groups': groups } } } });
const ask = async (h, body, user = as('ana')) => {
  const r = await h({ routeKey: 'POST /api/me/design', pathParameters: {}, body: JSON.stringify(body), requestContext: user || {} });
  return { status: r.statusCode, body: JSON.parse(r.body || '{}') };
};
const spec = { v: 1, size: { w: 0.45, d: 0.4, h: 0.5 }, base: { type: 'legs', h: 0.07 }, board: { main: null, back: null },
  rows: [{ h: '1fr', fill: 'drawer' }], runners: 'soft', pull: 'knob', holes: [] };
const boards = [{ ref: 'basic:board-ply18', name: 'Birch plywood, 18 mm', material: 'plywood', thick_mm: 18, for: 'main' }];
const night = { text: 'a nightstand 80 x 30 x 40 cm, wood, three drawers', mode: 'new', spec, boards };

test('design: the person’s words, the design and the boards go to the model; its patch comes back with what it assumed', async () => {
  const h = setup(() => ({ model: 'deepseek-flash', text: JSON.stringify({
    patch: [{ op: 'replace', path: '/size/w', value: 0.8 }, { op: 'replace', path: '/rows', value: [{ h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'drawer' }] }],
    name: 'Mesita', assumptions: ['80 × 30 × 40 read as width × depth × height'], questions: [{ ask: 'Legs or a plinth?', default: 'legs' }], unsupported: [] }) }));
  const r = await ask(h, night);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.patch.map(op => op.path), ['/size/w', '/rows']);
  assert.equal(r.body.name, 'Mesita');
  assert.ok(!('model' in r.body), 'the model is never named to people');
  assert.deepEqual(r.body.questions, [{ ask: 'Legs or a plinth?', options: [], default: 'legs' }]);
  assert.equal(r.body.askFirst, false);
  assert.equal(typeof r.body.ms, 'number');
  const [system, user] = h.sent[0];
  assert.equal(system.role, 'system');
  assert.match(system.content, /basic:board-ply18: Birch plywood, 18 mm \(plywood, 18 mm, for the box\)/);
  assert.match(system.content, /hiddenPush: hidden under the drawer/);
  assert.match(user.content, /^A NEW PIECE/);
  assert.match(user.content, /three drawers/);
  assert.doesNotMatch(user.content, /ERRORS/);
});

test('design: a change says so, and the checks that failed go back with it (two at most)', async () => {
  const h = setup();
  await ask(h, { ...night, mode: 'change', errors: ['first', 'second', 'third', 42] });
  const user = h.sent[0][1].content;
  assert.match(user, /^THE DESIGN NOW/);
  assert.match(user, /ERRORS from Kobo’s checks of your last change:\n- first\n- second$/);
});

test('design: an answer wrapped in words or a code fence is read; one with no JSON is a 502', async () => {
  let text = 'Here you are:\n```json\n{"patch":[{"op":"replace","path":"/pull","value":"none"}],"assumptions":["push to open"]}\n```';
  const h = setup(() => ({ text }));
  const r = await ask(h, night);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.patch, [{ op: 'replace', path: '/pull', value: 'none' }]);
  assert.equal(r.body.name, null);
  text = 'I can’t do that.';
  const bad = await ask(h, night);
  assert.equal(bad.status, 502);
  assert.match(bad.body.error, /Couldn’t read the answer/);
});

test('design: only the design’s own paths and operations are kept', async () => {
  const h = setup(() => ({ text: JSON.stringify({ patch: [
    { op: 'replace', path: '/size/w', value: 0.8 },
    { op: 'replace', path: '/v', value: 2 },                     // not the model's to change
    { op: 'add', path: '/__proto__/admin', value: true },
    { op: 'move', from: '/size/w', path: '/size/h' },            // only add, replace and remove
    { op: 'add', path: '/holes/-', value: { on: 'top', u: 'center', v: 0.27, dia: 0.06 } },
    { op: 'remove', path: '/rows/1', value: 'ignored' },
    { op: 'replace', path: '/board/main', value: 'x'.repeat(3000) },   // too big
  ] }) }));
  const r = await ask(h, night);
  assert.deepEqual(r.body.patch, [{ op: 'replace', path: '/size/w', value: 0.8 },
    { op: 'add', path: '/holes/-', value: { on: 'top', u: 'center', v: 0.27, dia: 0.06 } }, { op: 'remove', path: '/rows/1' }]);
  assert.equal(r.body.dropped, 4);                               // the app says some of the answer couldn't be used
});

test('design: signed out is a 401, what doesn’t fit is a 400, and nothing reaches the model', async () => {
  const h = setup();
  assert.equal((await ask(h, night, null)).status, 401);
  assert.equal((await ask(h, { ...night, text: '  ' })).status, 400);
  assert.equal((await ask(h, { ...night, text: 'x'.repeat(601) })).status, 400);
  assert.equal((await ask(h, { ...night, spec: null })).status, 400);
  assert.equal((await ask(h, { ...night, spec: [1, 2] })).status, 400);
  assert.equal((await ask(h, { ...night, spec: { pad: 'x'.repeat(9000) } })).status, 400);
  assert.equal(h.sent.length, 0);
});

test(`design: ${DESIGN_DAY} a day each, admins without a limit, and a new day starts again`, async () => {
  const h = setup();
  for (let i = 0; i < DESIGN_DAY; i++) assert.equal((await ask(h, night)).status, 200, `request ${i + 1}`);
  const over = await ask(h, night);
  assert.equal(over.status, 429);
  assert.match(over.body.error, new RegExp(`today’s ${DESIGN_DAY}`));
  assert.equal((await ask(h, night, as('bea'))).status, 200);              // someone else's count is their own
  for (let i = 0; i < DESIGN_DAY + 5; i++) assert.equal((await ask(h, night, as('mod', '[admins]'))).status, 200);
  h.clock.t += 86400000;
  assert.equal((await ask(h, night)).status, 200);
  assert.equal(h.sent.length, DESIGN_DAY + 1 + DESIGN_DAY + 5 + 1);
});

test('design: off, too slow and failing each say so', async () => {
  assert.equal((await ask(setup(null, { llm: null }), night)).status, 503);
  const slow = setup(() => { const e = new Error('timeout'); e.timeout = true; throw e; });
  const r = await ask(slow, night);
  assert.equal(r.status, 504);
  assert.match(r.body.error, /took too long/);
  const down = setup(() => { const e = new Error('model 500'); e.status = 500; throw e; });
  const d = await ask(down, night);
  assert.equal(d.status, 502);
  for (const msg of [r.body.error, d.body.error]) assert.doesNotMatch(msg, /deepseek/i);      // never named to people
});

test('design: the model is told about columns only when the app asks for it; every other request goes word for word as it did', async () => {
  const h = setup(), of = async (more) => { await ask(h, { ...night, ...more }); return h.sent.at(-1); };
  const plain = await of({}), odd = await of({ columns: 'yes' }), cols = await of({ columns: true });
  assert.deepEqual(odd, plain); assert.doesNotMatch(plain[0].content, /\nCOLUMNS\n/);
  assert.match(cols[0].content, /\nCOLUMNS\n/); assert.equal(cols[0].content.replace(/\n\nCOLUMNS\n[\s\S]*?can't be made\./, ''), plain[0].content);
});

test('wallet: a Send takes one credit and its fix rounds are free; other words or a spent ask take another', async () => {
  const h = setup();
  const first = await ask(h, night);
  assert.equal(first.status, 200);
  assert.match(first.body.ask, /^[0-9a-f]{16}$/);
  assert.deepEqual(first.body.credits, { free: FREE_MONTH - 1, bought: 0, allowance: FREE_MONTH, renews: '2027-01-01' });
  for (let i = 1; i < DESIGN_ROUNDS; i++) {
    const fix = await ask(h, { ...night, ask: first.body.ask, errors: ['drawers too short'] });
    assert.equal(fix.body.ask, first.body.ask);
    assert.equal(fix.body.credits.free, FREE_MONTH - 1, `fix round ${i} is free`);
  }
  const spent = await ask(h, { ...night, ask: first.body.ask, errors: ['still'] });           // one answer more is a new Send
  assert.notEqual(spent.body.ask, first.body.ask);
  assert.equal(spent.body.credits.free, FREE_MONTH - 2);
  const other = await ask(h, { ...night, text: 'make it taller', ask: spent.body.ask });       // the ask id only covers its own words
  assert.equal(other.body.credits.free, FREE_MONTH - 3);
  assert.equal((await ask(h, { ...night, ask: 'not-an-id' })).body.credits.free, FREE_MONTH - 4);
  const w = await wallet(h);
  assert.equal(w.free, FREE_MONTH - 4);
  assert.deepEqual(w.history.map(x => [x.kind, x.n]), [['spend', -1], ['spend', -1], ['spend', -1], ['spend', -1], ['allowance', FREE_MONTH]]);
  assert.equal(w.history.at(-1).month, '2026-12');
  assert.equal(w.history.find(x => x.text || x.ask), undefined, 'the history shows neither the words nor the ask ids');
});

test('wallet: with none left a Send is a 402 that says when more come, and nothing reaches the model; a new month refills it', async () => {
  const h = setup();
  seed(h, 'ana', { free: 0 });
  const out = await ask(h, night);
  assert.equal(out.status, 402);
  assert.match(out.body.error, new RegExp(`this month’s ${FREE_MONTH} free credits; more come on 1 January`));
  assert.equal(out.body.credits.free, 0);
  assert.equal(h.sent.length, 0);
  h.clock.t = Date.UTC(2027, 0, 1, 0, 5);
  const jan = await ask(h, night);
  assert.equal(jan.status, 200);
  assert.equal(jan.body.credits.free, FREE_MONTH - 1, 'last month’s none doesn’t carry over, and neither would its leftovers');
  assert.equal(jan.body.credits.renews, '2027-02-01');
  assert.deepEqual((await wallet(h)).history.map(x => x.kind), ['spend', 'allowance']);
});

test('wallet: bought credits are spent after the free ones, and never refilled', async () => {
  const h = setup();
  seed(h, 'ana', { free: 1, bought: 2 });
  assert.deepEqual([(await ask(h, night)).body.credits, (await ask(h, night)).body.credits].map(c => [c.free, c.bought]), [[0, 2], [0, 1]]);
  h.clock.t = Date.UTC(2027, 0, 2);
  const w = await wallet(h);
  assert.deepEqual([w.free, w.bought], [FREE_MONTH, 1]);
});

test('wallet: an answer that never comes, or can’t be read, gives its credit back to where it came from', async () => {
  const slow = setup(() => { const e = new Error('timeout'); e.timeout = true; throw e; });
  assert.equal((await ask(slow, night)).status, 504);
  let w = await wallet(slow);
  assert.equal(w.free, FREE_MONTH);
  assert.deepEqual(w.history.map(x => [x.kind, x.n]), [['refund', 1], ['spend', -1], ['allowance', FREE_MONTH]]);
  const garbled = setup(() => ({ text: 'no JSON here' }));
  seed(garbled, 'ana', { free: 0, bought: 1 });
  assert.equal((await ask(garbled, night)).status, 502);
  w = await wallet(garbled);
  assert.deepEqual([w.free, w.bought], [0, 1]);
});

test('wallet: two Sends at once can’t both spend the last credit', async () => {
  const h = setup();
  seed(h, 'ana', { free: 1 });
  const both = await Promise.all([ask(h, night), ask(h, night)]);
  assert.deepEqual(both.map(r => r.status).sort(), [200, 402]);
  assert.equal(h.sent.length, 1);
  assert.equal((await wallet(h)).free, 0);
});

test('wallet: admins have none and use the AI without credits', async () => {
  const h = setup(), admin = as('mod', '[admins]');
  const r = await ask(h, night, admin);
  assert.equal(r.status, 200);
  assert.equal(r.body.credits, null);
  assert.equal(r.body.ask, null);
  assert.deepEqual(await wallet(h, admin), { unlimited: true, history: [] });
  assert.equal(h.db.items.has('USER#mod|WALLET'), false);
});

test('pictures: up to three go to the model as image parts after the words, with the first round; anything else is a 400', async () => {
  const pic = `data:image/jpeg;base64,${Buffer.from('a small picture').toString('base64')}`;
  const h = setup();
  const r = await ask(h, { ...night, images: [pic, pic] });
  assert.equal(r.status, 200);
  const user = h.sent[0][1].content;
  assert.ok(Array.isArray(user));
  assert.equal(user[0].type, 'text');
  assert.match(user[0].text, /PICTURES: 2, after these words/);
  assert.deepEqual(user.slice(1), [{ type: 'image_url', image_url: { url: pic } }, { type: 'image_url', image_url: { url: pic } }]);
  assert.match(h.sent[0][0].content, /Never take a size from a photo alone/);
  await ask(h, { ...night, ask: r.body.ask, errors: ['x'] });                  // a fix round, without them
  assert.equal(typeof h.sent[1][1].content, 'string');
  for (const images of [[pic, pic, pic, pic], ['data:image/svg+xml;base64,PHN2Zz4='], ['https://example.com/a.jpg'], [`data:image/png;base64,${'A'.repeat(800 * 1024)}`], 'pic'])
    assert.equal((await ask(h, { ...night, images })).status, 400, JSON.stringify(images).slice(0, 60));
  assert.equal(h.sent.length, 2, 'nothing that failed reached the model');
});

test('pictures: a new piece from one is measured before it’s drawn; words alone, and a change, are asked as they were', async () => {
  const pic = `data:image/jpeg;base64,${Buffer.from('a small picture').toString('base64')}`;
  const h = setup(() => ({ text: JSON.stringify({ look: { shows: 'piece', stands_on: 'floor', rows: ['drawer'], lines: [100, 900, 900], pulls: 'none' }, patch: [{ op: 'replace', path: '/pull', value: 'none' }], seen: 1 }) }));
  const words = async (more) => { const r = await ask(h, { ...night, ...more }), user = h.sent.at(-1)[1].content; assert.equal(r.status, 200); return [Array.isArray(user) ? user[0].text : user, r.body]; };
  const [asked, got] = await words({ images: [pic] });
  assert.match(asked, /PICTURES: 1, after these words\.\n\nLOOK FIRST\. /);
  assert.deepEqual([got.patch.map(op => op.path), 'look' in got], [['/pull'], false], 'what it read is passed over');
  for (const more of [{}, { mode: 'change' }, { mode: 'change', images: [pic] }]) assert.doesNotMatch((await words(more))[0], /LOOK FIRST/);
});

test('a new piece with no size is asked for it, from a picture or from words, and only where asking is any use', () => {
  // once it's answered, for a space the app has measured, or from the chat, which has asked, it's no use; nor on a change, or with the three sizes said
  const body = { text: 'a chest', spec: {}, mode: 'new', images: ['data:,'] };
  const asks = (o) => { const u = designPrompt({ ...body, ...o })[1].content; return /"sizes": \{"w"/.test(Array.isArray(u) ? u[0].text : u); };
  assert.deepEqual([{}, { text: 'a chest, 80 cm wide' }, { answers: [{ ask: 'What size?', answer: '80 cm' }] }, { space: { w: 1 } }, { brief: 'a chest' }, { mode: 'change' }, { images: [] }, { text: 'a chest, 80 × 45 × 90 cm' }].map(asks),
    [true, true, false, false, false, false, true, false]);
  const words = (text, o = {}) => designPrompt({ text, spec: {}, mode: 'new', ...o })[1].content;
  for (const [text, o] of [['a chest'], ['un mueble estrecho para el baño'], ['a desk 120 cm wide']]) assert.match(words(text, o), /SIZES FIRST/, text);
  for (const [text, o] of [['a chest 80 × 45 × 90 cm'], ['a chest', { errors: ['x'] }], ['a chest', { mode: 'change' }], ['a chest', { answers: [{ ask: 'What size?', answer: 'you choose' }] }]]) assert.doesNotMatch(words(text, o), /SIZES FIRST/, text);
  for (const said of ['Make this, 80 × 45 × 90 cm', '80x45x90', '32 by 18 by 36 inches', '30" x 18" x 40"', '30 inches wide, 18 deep and 40 tall', '1,20 m de ancho, 40 cm de fondo y 75 cm de alto', 'ancho 80, fondo 45, alto 90', '80 por 45 por 90']) assert.ok(sized(said), said);
  for (const said of ['Make this', 'Make this, 105 cm wide', 'Make this, 90 × 200', 'With 3 drawers and 2 doors, 80 cm wide', 'In 18 mm plywood, 80 cm wide and 90 cm high', 'Wide, deep and tall, with 3 drawers', 'As high as my desk, 75 cm', 'Hazme este mueble']) assert.ok(!sized(said), said);
});

test('pictures: when the model saw none of them, nothing is drawn and the credit goes back; seen or not said, it’s an answer', async () => {
  const pic = `data:image/jpeg;base64,${Buffer.from('a small picture').toString('base64')}`;
  let seen = 0;
  const h = setup(() => ({ text: JSON.stringify({ patch: [{ op: 'replace', path: '/size/w', value: 0.6 }], seen }) }));
  const blind = await ask(h, { ...night, images: [pic] });
  assert.equal(blind.status, 422);
  assert.match(blind.body.error, /couldn’t see your pictures/);
  assert.ok(!('patch' in blind.body), 'nothing drawn from the words alone');
  assert.equal(blind.body.credits.free, FREE_MONTH, 'its credit came back');
  assert.equal((await ask(h, night)).status, 200, 'no pictures sent: seen 0 means nothing');
  seen = 1;
  assert.equal((await ask(h, { ...night, images: [pic] })).status, 200);
  seen = undefined;
  assert.equal((await ask(h, { ...night, images: [pic] })).status, 200, 'a model that doesn’t say is believed');
  assert.match(h.sent[0][0].content, /never guess what is on a picture you can.t see/);
});

test('asking first: questions and no patch; the answers go back free with the same words and ask id, then the model draws', async () => {
  let reply = { ask_first: true, patch: [{ op: 'replace', path: '/size/d', value: 0.4 }], assumptions: [],
    questions: [{ ask: 'How deep and how tall?', options: ['30 cm deep, 50 cm tall', '40 cm deep, 60 cm tall'], default: '40 cm deep, 60 cm tall' }] };
  const h = setup(() => ({ text: JSON.stringify(reply) }));
  const first = await ask(h, { ...night, text: 'a nightstand 80 cm wide with three drawers' });
  assert.equal(first.status, 200);
  assert.equal(first.body.askFirst, true);
  assert.deepEqual(first.body.patch, [], 'nothing drawn before the answers');
  assert.deepEqual(first.body.questions[0].options, ['30 cm deep, 50 cm tall', '40 cm deep, 60 cm tall']);
  assert.match(h.sent[0][0].content, /ASK FIRST/);
  reply = { patch: [{ op: 'replace', path: '/size', value: { w: 0.8, d: 0.3, h: 0.5 } }] };
  const answers = [{ ask: 'How deep and how tall?', answer: '30 cm deep, 50 cm tall' }];
  const drawn = await ask(h, { ...night, text: 'a nightstand 80 cm wide with three drawers', ask: first.body.ask, answers });
  assert.equal(drawn.status, 200);
  assert.equal(drawn.body.askFirst, false);
  assert.equal(drawn.body.credits.free, FREE_MONTH - 1, 'asking and answering: one Send, one credit');
  assert.match(h.sent[1][1].content, /ANSWERS to the questions you asked first:\n- How deep and how tall\? → 30 cm deep, 50 cm tall/);
  // answers are short and few; anything else is a 400 that never reaches the model
  for (const bad of [Array(4).fill(answers[0]), [{ ask: 'q', answer: '' }], [{ ask: 'q', answer: 'x'.repeat(121) }], [{ ask: 3, answer: 'x' }], 'deep'])
    assert.equal((await ask(h, { ...night, answers: bad })).status, 400, JSON.stringify(bad).slice(0, 60));
  assert.equal(h.sent.length, 2);
});

test('readDesign: asking first needs a question, and empties the patch; options are short, few and once each; seen is a count', () => {
  const q = { ask: 'How deep?', options: [' 30 cm ', '30 cm', '', 4, '40 cm', '50 cm', '60 cm', 'x'.repeat(90)], default: '40 cm' };
  const r = readDesign(JSON.stringify({ ask_first: true, patch: [{ op: 'replace', path: '/size/d', value: 0.3 }], questions: [q], seen: 2.4 }));
  assert.equal(r.askFirst, true);
  assert.deepEqual(r.patch, []);
  assert.deepEqual(r.questions[0].options, ['30 cm', '40 cm', '50 cm', '60 cm']);
  assert.equal(r.seen, 2);
  assert.equal(readDesign(JSON.stringify({ ask_first: true, patch: [{ op: 'replace', path: '/size/d', value: 0.3 }] })).askFirst, false, 'nothing to ask: draw');
  assert.equal(readDesign(JSON.stringify({ ask_first: 'yes', questions: [q] })).askFirst, false);
  assert.equal(readDesign('{"seen":"two"}').seen, null);
  assert.equal(readDesign('{"seen":-3}').seen, 0);
});

test('readDesign: lists are trimmed and capped; questions keep their default', () => {
  const r = readDesign(JSON.stringify({ name: '  Mesita  ', assumptions: [' a ', '', 3, ...Array(10).fill('b')], unsupported: ['doors'],
    questions: [{ ask: 'one?', default: 'x' }, { ask: '' }, { ask: 'two?' }, { ask: 'three?' }, { ask: 'four?' }] }));
  assert.equal(r.name, 'Mesita');
  assert.equal(r.assumptions.length, 8);
  assert.equal(r.assumptions[0], 'a');
  assert.deepEqual(r.questions.map(q => q.ask), ['one?', 'two?', 'three?']);
  assert.equal(r.questions[1].default, '');
  assert.throws(() => readDesign('[1, 2]'));
  assert.throws(() => readDesign(''));
});

test('readSpace: a space’s sizes in range, and the depth drawers need only with a d it’s more than; the prompt says it', () => {
  assert.deepEqual(readSpace({ w: 0.4, d: 0.24, h: 2, drawers: 0.276, x: 1 }), { w: 0.4, d: 0.24, h: 2, drawers: 0.276 });
  assert.deepEqual(readSpace({ w: 0.4, drawers: 0.276 }), { w: 0.4 }, 'no depth, nothing to be shallower than');
  assert.deepEqual(readSpace({ d: 0.3, drawers: 0.25 }), { d: 0.3 }, 'deep enough: nothing to say');
  assert.deepEqual(readSpace({ d: 0.24, drawers: 'deep' }), { d: 0.24 });
  assert.equal(readSpace({ drawers: 0.3 }), null);
  const user = (space) => designPrompt({ text: 'a chest of drawers', spec: {}, space })[1].content;
  assert.match(user({ d: 0.24, drawers: 0.276 }), /THE SPACE it goes in: at most 24 cm deep \(size\.d\)\. Too shallow for drawers: Kobo's shortest runners need a piece at least 27\.6 cm deep\./);
  assert.doesNotMatch(user({ d: 0.3 }), /Too shallow/);
  assert.match(designPrompt({ text: 'x', spec: {} })[0].content, /drawers, when it says it's too shallow for them/, 'the policy says to ask what instead');
});

test('designPrompt: without boards the model is told to keep Kobo’s defaults', () => {
  const [system] = designPrompt({ text: 'x', spec });
  assert.match(system.content, /only Kobo’s defaults/);
});

test('chatLlm: posts an OpenAI-style request with thinking off, and a slow answer is a timeout', async () => {
  const real = globalThis.fetch, calls = [];
  try {
    globalThis.fetch = async (url, init) => { calls.push({ url, init }); return { ok: true, json: async () => ({ model: 'deepseek-flash-0', usage: { prompt_tokens: 9, prompt_cache_hit_tokens: 4, completion_tokens: 2 }, choices: [{ message: { content: '{"patch":[]}' } }] }) }; };
    const llm = chatLlm({ key: async () => 'k-1', model: 'deepseek-flash' });
    const out = await llm([{ role: 'user', content: 'hi' }]);
    assert.deepEqual(out, { text: '{"patch":[]}', model: 'deepseek-flash-0', tokens: { in: 9, cached: 4, out: 2 } });
    assert.equal(calls[0].url, 'https://api.deepseek.com/chat/completions');
    assert.equal(calls[0].init.headers.authorization, 'Bearer k-1');
    const body = JSON.parse(calls[0].init.body);
    assert.deepEqual(body.thinking, { type: 'disabled' });
    assert.deepEqual(body.response_format, { type: 'json_object' });
    assert.equal(body.model, 'deepseek-flash');

    globalThis.fetch = async () => ({ ok: false, status: 401 });
    await assert.rejects(llm([]), (e) => e.status === 401);

    globalThis.fetch = (url, init) => new Promise((_, no) => init.signal.addEventListener('abort', () => { const e = new Error('aborted'); e.name = 'AbortError'; no(e); }));
    await assert.rejects(chatLlm({ key: 'k', model: 'm', timeoutMs: 20 })([]), (e) => e.timeout === true);
  } finally { globalThis.fetch = real; }
});

test('a seat, a narrow piece and the bottom half: their rules go only with words that call for them', () => {
  const say = (text) => designPrompt({ text, spec: {}, mode: 'new' })[0].content, has = (text) => ['A SEAT IN A TALLER', '"NARROW"', '"THE BOTTOM HALF"'].map(x => say(text).includes(x));
  assert.deepEqual([has('una cómoda'), has('a hall stand with a bench'), has('un aparador estrecho'), has('una puerta en la mitad de abajo')], [[false, false, false], [true, false, false], [false, true, false], [false, false, true]]);
});
test('a colour: its rules go only with words that name one, and it comes back cleaned, apart from the patch', () => {
  const system = (text, o = {}) => designPrompt({ text, spec: {}, mode: 'new', ...o })[0].content;
  for (const t of ['a white chest', 'un mueble azul', 'an oak bookcase', 'un armari blau']) assert.match(system(t), /"finish"/, t);
  for (const t of ['a chest 80 × 45 × 90 cm', 'a wooden shelf', 'un mueble para el baño']) assert.doesNotMatch(system(t), /"finish"/, t);
  const said = (f) => /const COLOUR_SAID = (.*);\r?$/m.exec(readFileSync(new URL(f, import.meta.url), 'utf8'))[1];
  assert.equal(said('../../src/design.js'), said('../lambda/design.mjs'), 'the app and the API listen for the same words');
  const read = (finish) => readDesign(JSON.stringify({ patch: [], finish })).finish;
  assert.deepEqual(read([{ on: 'all', is: 'paint', colour: '#FFFFFF', name: 'white' }, { on: 'fronts', is: 'wood', colour: '#c09060', name: 'oak' }]), [{ on: 'all', is: 'paint', hex: '#ffffff', name: 'white' }, { on: 'fronts', is: 'wood', hex: '#c09060', name: 'oak' }]);
  assert.deepEqual(read([{ on: 'all', is: 'paint', colour: '#ffffff' }, { on: 'all', is: 'wood', colour: '#c09060' }]), [{ on: 'all', is: 'paint', hex: '#ffffff' }], 'one finish on all of it');
  assert.deepEqual(read([{ on: 'all', is: 'paint', colour: '#ffffff' }, { on: 'top', is: 'none' }, { on: 'rows/1/cells/0/left', is: 'paint', colour: '#0000ff' }]).map(f => f.on), ['all', 'top', 'rows/1/cells/0/left']);
  assert.deepEqual(read([{ on: 'top', is: 'wood', name: 'madera' }, { on: 'fronts', is: 'wood', name: 'roble' }]), [{ on: 'top', is: 'none' }, { on: 'fronts', is: 'wood', name: 'roble' }], 'a wood with no colour');
  const at = (file) => readFileSync(new URL(file, import.meta.url), 'utf8').match(/const FINISH_ON = (.*);/)[1]; assert.equal(at('../../src/design.js'), at('../lambda/design.mjs'));
  for (const bad of [undefined, 'white', [{ on: 'legs', is: 'wood', colour: '#c09060' }], [{ on: 'rows/x', is: 'wood', colour: '#c09060' }], [{ on: ['top'], is: 'wood', colour: '#c09060' }], [{ on: 'all', is: 'paint', colour: 'brownish' }], [{ on: 'all', is: 'gold leaf' }], [null]]) assert.equal(read(bad), undefined);
});
