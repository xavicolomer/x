/* Ask Kobo's side in the browser (src/ask.js): the home as the model sees it (homeFacts), the check on the reply's numbers
   (numbersOk), what an action may carry (askClean), what each action works out (ASK_RUN), and the loop with the API (askKobo, on a
   stand-in for the API), on the example flat and the built-in catalogues. Also the walls' sums seeing the neighbours' doors
   (plans.js), which Ask Kobo's sums use. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logic } from './logic-vm.mjs';

const L = logic();
L.shops();
const [makeHome, homeFacts, numbersOk, askSources, askNumbers, askClean, ASK_RUN, askKobo, PAINT_GUESS, wallPartArea, tinsFor, MAX_FACTS, cleanHome,
  findProducts, allProducts, ASK_UNCHECKED, ASK_ROUNDS, paintPlan] = ['makeHome', 'homeFacts', 'numbersOk', 'askSources', 'askNumbers', 'askClean', 'ASK_RUN',
  'askKobo', 'PAINT_GUESS', 'wallPartArea', 'tinsFor', 'MAX_FACTS', 'cleanHome', 'findProducts', 'allProducts', 'ASK_UNCHECKED', 'ASK_ROUNDS', 'paintPlan'].map(L.get);
const flat = () => makeHome('flat', 'Our flat on Calle Mayor', 3.6, 4.2, 2.6);
const room = (h, name) => h.rooms.find(r => r.name === name);
const plain = (v) => JSON.parse(JSON.stringify(v));
const bytes = (o) => Buffer.byteLength(JSON.stringify(o));
const setup = (h, opts = {}) => { const { facts, ids } = homeFacts(h, opts); return { facts, ids, ctx: { h, ids, found: [], paintTool: PAINT_GUESS } }; };
const run = (ctx, raw) => { const c = askClean(raw, ctx); assert.ok(c.act, `${JSON.stringify(raw)}: ${c.error}`); return ASK_RUN[c.act.do](ctx, c.act); };

test('homeFacts: the flat in cm, every door once with the room it leads to, and nothing of the home’s name or its ids', () => {
  const h = flat(), { facts, ids } = homeFacts(h, { room: room(h, 'Bedroom').id }), text = JSON.stringify(facts);
  assert.equal(facts.units, 'cm');
  assert.equal(facts.open, facts.rooms.find(r => r.name === 'Bedroom').id);
  assert.ok(bytes(facts) < MAX_FACTS, `${bytes(facts)} bytes`);
  assert.ok(!text.includes('Calle Mayor'), 'no home name');
  for (const r of h.rooms) {
    assert.ok(!text.includes(r.id), 'no room id');
    for (const o of r.openings) assert.ok(!text.includes(o.id), 'no opening id');
    for (const it of r.items) assert.ok(!text.includes(it.id), 'no item id');
  }
  const hall = facts.rooms.find(r => r.name === 'Hall'), doors = hall.openings.filter(o => o.kind === 'door');
  assert.equal(doors.length, 5);                                        // its own front door and the four rooms'
  for (const name of ['Living room', 'Kitchen', 'Bedroom', 'Nursery']) {
    const r = facts.rooms.find(x => x.name === name), d = r.openings.find(o => o.kind === 'door');
    assert.equal(d.to, hall.id, `${name}’s door leads to the hall`);
    const same = doors.find(o => o.id === d.id);
    assert.ok(same && same.to === r.id, `the hall lists ${name}’s door with the same id, leading back`);
    assert.equal(ids.get(d.id).type, 'opening');
  }
  const bed = facts.rooms.find(r => r.name === 'Bedroom');
  assert.deepEqual(plain(bed.walls.map(w => w.id)), ['back', 'front', 'left', 'right'].map(w => `${bed.id}/${w}`));
  assert.ok(bed.pieces.some(p => p.kind === 'bed' && p.against), 'the bed stands against a wall');
  assert.ok(bed.free.every(s => s.at[1] > s.at[0] && s.d > 0 && s.h > 0));
  // the same stretch of wall once: each part lies along its stretch and goes deeper or higher, and no two stretches hold each other
  for (const s of bed.free) {
    for (const t of s.within || []) assert.ok(t.at[0] >= s.at[0] && t.at[1] <= s.at[1] && (t.d > s.d || t.h > s.h), `${t.id} is a part of ${s.id}`);
    for (const t of bed.free) if (t !== s && t.wall === s.wall) assert.ok(!(t.at[0] >= s.at[0] && t.at[1] <= s.at[1]), `${t.id} lies along ${s.id}`);
  }
  const front = bed.free.filter(s => s.wall === `${bed.id}/front`);
  assert.equal(front.length, 1, 'beside the wardrobe is one stretch');
});

test('homeFacts: imperial in inches to the half and sq ft; past MAX_FACTS the other rooms shrink to their size and the open one stays whole', () => {
  const I = logic({ units: 'imperial' });
  I.shops();
  const h = I.get('makeHome')('flat', 'Test', 3.6, 4.2, 2.6), { facts } = I.get('homeFacts')(h);
  assert.equal(facts.units, 'in');
  assert.equal(facts.area, 'sq ft');
  const hall = facts.rooms.find(r => r.name === 'Hall');
  assert.equal(hall.w, Math.round(1.2 / 0.0254 * 2) / 2);
  // a home far over the limit: twelve copies of the flat's rooms, each full of pieces
  const big = flat(), many = cleanHome({ name: 'Big', rooms: Array.from({ length: 12 }, (_, i) => ({ ...JSON.parse(JSON.stringify(big.rooms[1])), id: `room-${i}`, x: i * 6,
    items: Array.from({ length: 60 }, (_, j) => ({ ...JSON.parse(JSON.stringify(big.rooms[1].items[0])), id: `it-${i}-${j}` })) })) });
  const open = many.rooms[3].id, out = homeFacts(many, { room: open }).facts;
  assert.ok(bytes(out) <= MAX_FACTS, `${bytes(out)} bytes`);
  const o = out.rooms.find(r => r.id === out.open);
  assert.ok(o.walls && o.openings, 'the open room keeps its walls and openings');
  assert.ok(out.rooms.filter(r => r.id !== out.open).every(r => r.more && !r.walls), 'the others shrink to their size');
});

test('numbersOk: Kobo’s figures and the person’s pass, in either unit of the system; an invented one, a length passed off as an area, doesn’t', () => {
  const h = flat(), { facts, ctx } = setup(h), bed = facts.rooms.find(r => r.name === 'Bedroom'), out = run(ctx, { act: 'sum', what: 'walls', room: bed.id });
  const src = askSources(facts, [out.results], ['Will a 2.2 m sofa go through?']);
  const wall = bed.walls[0].len;                                         // 360
  assert.ok(numbersOk(`The back wall is ${wall} cm long, ${wall / 100} m, or ${String(wall / 100).replace('.', ',')} m.`, src).ok);
  assert.ok(numbersOk('A 2.2 m sofa, 220 cm long.', src).ok, 'the person’s 2.2 m, and the same in cm');
  const net = out.results.rows.at(-1).split(': ')[1].split(' ')[0];        // the walls in all, as Kobo wrote it
  assert.ok(numbersOk(`The walls come to ${net} m² without the windows and doors.`, src).ok);
  const r1 = numbersOk('Both rooms together are 47.3 m².', src);
  assert.equal(r1.ok, false);
  assert.deepEqual(plain(r1.bad), ['47.3']);
  assert.equal(numbersOk(`The walls are ${wall} m².`, src).ok, false, 'a length isn’t an area');
  assert.ok(numbersOk('See it in 3D, in r2/back and i7.', src).ok, 'numbers inside words aren’t numbers');
  assert.deepEqual(plain(askNumbers('1.250,5 € and 9½″ and 2,5 m²').map(n => [n.kind, n.vals.map(v => v[0])])),
    [['money', [12505, 1250.5]], ['length', [9.5]], ['area', [25, 2.5]]]);
});

test('numbersOk: in inches, a length written in feet and inches passes', () => {
  const I = logic({ units: 'imperial' });
  I.shops();
  const h = I.get('makeHome')('flat', 'Test', 3.6, 4.2, 2.6), { facts } = I.get('homeFacts')(h), src = I.get('askSources')(facts, [], []);
  const len = facts.rooms.find(r => r.name === 'Hall').l, ft = Math.floor(len / 12), inch = len - ft * 12;
  assert.ok(I.get('numbersOk')(`The hall is ${ft}′ ${inch}″ long (${len}″).`, src).ok);
});

test('askClean: unknown rooms, kinds, colours and products are dropped and counted; an action without what it needs says why', () => {
  const h = flat(), { ctx, facts } = setup(h), bed = facts.rooms.find(r => r.name === 'Bedroom');
  assert.equal(askClean({ act: 'paint' }, ctx).act, null);
  assert.equal(askClean({ act: 'sum', what: 'ceiling' }, ctx).act, null);
  let c = askClean({ act: 'sum', what: 'walls', room: 'r99', wall: `${bed.id}/back` }, ctx);
  assert.deepEqual(plain(c.act), { do: 'sum', what: 'walls', room: room(h, 'Bedroom').id, wall: 'back' });
  assert.equal(c.dropped, 1);
  c = askClean({ act: 'find', role: 'sofa', kind: 'table', colour: 'tartan', maxPrice: -4, space: { stretch: 's9999' } }, ctx);
  assert.deepEqual(plain(c.act), { do: 'find', role: 'sofa' }, 'a role names its kinds; the rest doesn’t pass');
  assert.equal(c.dropped, 3);
  c = askClean({ act: 'find', kind: 'sofa', space: { w: 220, d: 100 } }, ctx);
  assert.deepEqual(plain(c.act.space), { dims: { w: 2.2, d: 1 } }, 'sizes in the person’s cm, kept in metres');
  assert.equal(askClean({ act: 'pass', opening: 'o1', piece: { product: 1 } }, ctx).act, null, 'no product found yet');
  assert.equal(askClean({ act: 'pass', piece: { w: 200, d: 90, h: 80 } }, ctx).act, null, 'which door');
  assert.equal(askClean({ act: 'pass', opening: 'o1', piece: { w: 200, d: 90 } }, ctx).act, null, 'all three sizes');
  assert.equal(askClean({ act: 'pass', opening: bed.id, piece: { w: 200, d: 90, h: 80 } }, ctx).act, null, 'a room isn’t a door');
  assert.equal(askClean({ act: 'find' }, ctx).act, null);
});

test('askClean: a design says what to make or changes the chat’s draft; its space is a stretch, a marked space or sizes', () => {
  const h = flat(), { ctx, facts } = setup(h), bed = facts.rooms.find(r => r.name === 'Bedroom'), stretch = bed.free[0];
  let c = askClean({ act: 'design', what: ' a bookcase as wide as the alcove ', space: { stretch: stretch.id } }, ctx);
  assert.equal(c.act.brief, 'a bookcase as wide as the alcove');
  assert.equal(c.act.space.id, stretch.id);
  assert.equal(c.dropped, 0);
  c = askClean({ act: 'design', space: { w: 40 } }, ctx);
  assert.equal(c.act, null);
  assert.match(c.error, /what to make/);
  c = askClean({ act: 'design', what: 'a chest', change: true }, ctx);
  assert.equal(c.act.change, undefined, 'no draft to change yet');
  assert.equal(c.dropped, 1);
  assert.equal(askClean({ act: 'design', change: true }, { ...ctx, draft: { design: {} } }).act.change, true);
  c = askClean({ act: 'design', what: 'a chest', space: { item: bed.pieces[0].id } }, ctx);
  assert.equal(c.act.space, undefined, 'a piece isn’t a space to fill');
  assert.equal(c.dropped, 1);
  assert.deepEqual(plain(askClean({ act: 'design', what: 'a chest', space: { w: 40, h: 90 } }, ctx).act.space), { dims: { w: 0.4, h: 0.9 } });
});

test('ASK_RUN: walls and paint are Kobo’s own sums, the hall’s walls less the rooms’ doors through them; the sofa through the door', () => {
  const h = flat(), { ctx, facts } = setup(h), bed = room(h, 'Bedroom'), hall = room(h, 'Hall'), F = (n) => facts.rooms.find(r => r.name === n);
  const walls = run(ctx, { act: 'sum', what: 'walls', room: F('Bedroom').id });
  const net = ['back', 'front', 'left', 'right'].reduce((t, wid) => t + wallPartArea(bed, wid, 0, bed.h, h.rooms), 0);
  assert.equal(walls.card.rows.at(-1)[1].split(' ')[0], (Math.round(net * 10) / 10).toLocaleString(undefined, { maximumFractionDigits: 1 }));
  // the hall keeps one door; the rooms' four doors through its walls come off its paint too
  const alone = wallPartArea(hall, 'left', 0, hall.h), seen = wallPartArea(hall, 'left', 0, hall.h, h.rooms);
  assert.ok(Math.abs(alone - seen - 2 * 0.82 * 2.03) < 1e-9, `${alone} - ${seen}`);
  const paint = run(ctx, { act: 'sum', what: 'paint', room: F('Bedroom').id }), { tins } = tinsFor(net, 2, 10, 4);
  assert.match(paint.card.rows[0][1], new RegExp(`^${tins} tins of 4 L`));
  assert.match(paint.card.note, /Paint tool’s guess/);
  const door = F('Living room').openings.find(o => o.kind === 'door').id;
  assert.equal(run(ctx, { act: 'pass', opening: door, piece: { w: 220, d: 90, h: 80 } }).card.ok, true);
  const no = run(ctx, { act: 'pass', opening: door, piece: { w: 220, d: 100, h: 85 } });
  assert.equal(no.card.ok, false);
  assert.match(no.said, /3 cm too wide/);
});

test('ASK_RUN: a shop’s paint on the room’s walls is counted as the Shopping tab counts it, for that room alone', () => {
  const h = flat(), bed = room(h, 'Bedroom'), p = allProducts().find(x => x.kind === 'paint' && x.paint && !x.paint.mix), paint = L.get('shopPaint')(p);
  // whole walls (the starter's back wall is split, panelled below) in the shop's paint
  for (const wid of ['back', 'left']) Object.assign(bed.walls[wid], { layout: 'whole', lo: { f: { ...bed.walls[wid].lo.f, type: 'paint', paint, color: p.color } } });
  const { ctx, facts } = setup(h), out = run(ctx, { act: 'sum', what: 'paint', room: facts.rooms.find(r => r.name === 'Bedroom').id });
  const plan = paintPlan([bed], paint, h.rooms);
  assert.equal(out.card.rows.length, 1);
  assert.equal(out.card.rows[0][0], paint.name);
  assert.match(out.card.rows[0][1], new RegExp(`^${plan.tins} tins?`));
  assert.ok(Math.abs(plan.area - (wallPartArea(bed, 'back', 0, bed.h, h.rooms) + wallPartArea(bed, 'left', 0, bed.h, h.rooms))) < 1e-9);
});

test('ASK_RUN: find gives what findProducts gives, numbered across one message, and pass takes a product by its number', async () => {
  const h = flat(), { ctx, facts } = setup(h), living = facts.rooms.find(r => r.name === 'Living room');
  const s = living.free.flatMap(x => [x, ...(x.within || [])]).filter(x => !x.within).sort((a, b) => (b.at[1] - b.at[0]) * b.d - (a.at[1] - a.at[0]) * a.d)[0];
  const out = await run(ctx, { act: 'find', role: 'sofa', colour: 'grey', maxPrice: 600, space: { stretch: s.id } });
  const run0 = ctx.ids.get(s.id).run, want = findProducts(allProducts(), { role: 'sofa', colour: 'grey', maxPrice: 600, space: { w: run0.u1 - run0.u0, d: run0.dMax, h: run0.hMax, wall: true }, sort: 'fills', n: 6 });
  assert.deepEqual(plain(out.results.items.map(x => x.name)), plain(want.items.map(x => x.p.name)));
  assert.deepEqual(plain(out.results.items.map(x => x.n)), plain(want.items.map((_, i) => i + 1)));
  const more = await run(ctx, { act: 'find', role: 'bedside', n: 2 });
  assert.deepEqual(plain(more.results.items.map(x => x.n)), [want.items.length + 1, want.items.length + 2]);
  const p = run(ctx, { act: 'pass', opening: living.openings.find(o => o.kind === 'door').id, piece: { product: 1 } });
  assert.equal(p.results.piece, want.items[0].p.name);
  // Kobo's own lines stand in for a reply that didn't come, over cards that show the rest: a count, no product named, no door's note
  assert.match(more.said, /below\.$/);
  assert.ok(!more.results.items.some(x => more.said.includes(x.name)), more.said);
  assert.ok(!p.said.includes(p.card.note) && p.said.includes(want.items[0].p.name), p.said);
  // a stretch with parts: the front wall's longest stretch is too shallow for a sofa, so the sofas come from its deeper parts, each
  // card item with the part it was measured in (Place it puts it there)
  const front = living.free.find(x => x.wall === `${living.id}/front` && x.within), main = ctx.ids.get(front.id);
  assert.ok(main.parts.length === front.within.length);
  const sofas = await run(ctx, { act: 'find', role: 'sofa', space: { stretch: front.id } });
  assert.ok(sofas.card.items.length > 0, 'sofas in the deeper parts');
  for (const x of sofas.card.items) {
    assert.ok(x.run.dMax >= x.p.d - 1e-9 && x.run.u1 - x.run.u0 >= x.p.w - 1e-9, `${x.p.name} fits its part`);
    assert.ok(main.parts.includes(x.run) || x.run === main.run);
  }
  assert.ok(sofas.results.items.every(x => /from the wall’s left end$/.test(x.along)));
  const none = await run(ctx, { act: 'find', role: 'wardrobe', space: { w: 40, d: 30, h: 100 } });
  assert.equal(none.results.items.length, 0);
  assert.equal(none.results.near.length, 3);
});

test('ASK_RUN: words no product has are looked for by meaning (the site\'s search, asked once), through the same filters', async () => {
  const h = flat(), { ctx } = setup(h), S = L.S, sent = [];
  const roble = allProducts().filter(p => p.kind === 'wardrobe' && /roble/i.test(p.name)), cheapest = Math.min(...roble.map(p => p.price));
  assert.ok(roble.length >= 2, 'IKEA has oak wardrobes');
  // the nearest by meaning, as the site answers: a film and a paint first (no wardrobes), then the wardrobes, dearest first
  const film = allProducts().find(p => p.kind === 'film' && /oak/i.test(p.name)), byPrice = [...roble].sort((a, b) => b.price - a.price);
  S.cloud = { search: async (q) => { sent.push(q); return { v: 'v1', hits: [[film.ref, 0.6], ...byPrice.map((p, i) => [p.ref, 0.5 - i / 100])] }; } };
  try {
    const out = await run(ctx, { act: 'find', role: 'wardrobe', words: 'oak' });
    assert.deepEqual(sent, ['oak wardrobe'], 'the words with what is looked for, as the search takes them');
    assert.deepEqual(plain(out.results.items.map(x => x.name)), plain(byPrice.slice(0, 6).map(p => p.name)), 'the wardrobes only, in the search\'s order');
    assert.match(out.results.note, /No product has those words/);
    assert.ok(out.card.meaning && /by what they mean/.test(out.said), out.said);
    // the same filters: only the cheapest pass a price no dearer; asked again, from the session's answer
    const cheap = await run(ctx, { act: 'find', role: 'wardrobe', words: 'oak', maxPrice: cheapest });
    assert.ok(cheap.results.items.length >= 1 && cheap.results.items.every(x => roble.find(p => p.name === x.name).price <= cheapest));
    assert.equal(sent.length, 1, 'asked once');
    // words a product has: no search
    const white = await run(ctx, { act: 'find', role: 'wardrobe', words: 'blanco' });
    assert.ok(white.results.items.length > 0 && !white.results.note && sent.length === 1);
  } finally { delete S.cloud; }
  // with search off: nothing found is nothing found
  const off = await run(ctx, { act: 'find', role: 'wardrobe', words: 'oak' });
  assert.equal(off.results.items.length, 0);
  assert.ok(!off.results.note && /^Nothing in the catalogue/.test(off.said), off.said);
});

/* askKobo against a stand-in for the API: each answer in turn (an error is thrown; a function is given the body), and every body
   it was sent. */
function fakeApi(answers, designs = []) {
  const sent = [], drew = [];
  const answer = (list, body, out) => {
    out.push(JSON.parse(JSON.stringify(body)));
    const a = list.shift();
    if (a instanceof Error) throw a;
    return { model: 'm', credits: { free: 49 }, ask: 'a'.repeat(16), ...(typeof a === 'function' ? a(body) : a) };
  };
  // chat: Ask Kobo's rounds; ask: Describe it's (designs, each recorded in sent.drew), which a design action runs
  L.S.cloud = { design: { chat: async (body) => answer(answers, body, sent), ask: async (body) => answer(designs, body, drew) } };
  return Object.assign(sent, { drew });
}

test('askKobo: an action, then a reply with Kobo’s figures: two rounds, one ask id, the card and the refs', async () => {
  const h = flat(), { facts } = setup(h), bed = facts.rooms.find(r => r.name === 'Bedroom');
  // the reply copies the walls in all from the first round's results, as the model is told to
  const sent = fakeApi([{ do: { act: 'sum', what: 'walls', room: bed.id } },
    (body) => ({ say: `The bedroom’s walls are ${body.results[0].rows.at(-1).split(': ')[1].split(' (')[0]} without the windows and doors.`, refs: [bed.id, 'r99'] })]);
  const out = await askKobo({ home: h, room: room(h, 'Bedroom').id, text: 'How much wall is there in the bedroom?' });
  assert.equal(out.rounds, 2);
  assert.deepEqual(plain(out.acts), ['sum']);
  assert.match(out.say, /^The bedroom’s walls are \d/);
  assert.deepEqual(plain(out.refs.map(r => [r.id, r.label])), [[bed.id, 'Bedroom']]);
  assert.equal(out.cards[0].kind, 'sum');
  assert.ok(!('ask' in sent[0]), 'the first round has no ask id');
  assert.equal(sent[1].ask, 'a'.repeat(16));
  assert.equal(sent[1].text, sent[0].text);
  assert.ok(!JSON.stringify(sent).includes('Calle Mayor'), 'the home’s name never goes');
});

test('askKobo: a reply with a number Kobo never gave goes back once; wrong again, Kobo’s own line stands in, and with no action its notice', async () => {
  const h = flat(), { facts } = setup(h), bed = facts.rooms.find(r => r.name === 'Bedroom');
  let sent = fakeApi([{ do: { act: 'sum', what: 'floor', room: bed.id } }, { say: 'It’s 15.2 m².' }, { say: 'Sorry, 15.3 m².' }]);
  let out = await askKobo({ home: h, text: 'How big is the bedroom?' });
  assert.equal(out.rounds, 3);
  assert.match(sent[2].results.at(-1).check, /15\.2/);
  assert.match(out.say, /^Bedroom: 14 m² of floor\.$/);
  sent = fakeApi([{ say: 'The bedroom is 512 cm long.' }, { say: 'Sorry: 515 cm.' }]);
  out = await askKobo({ home: h, text: 'How long is the bedroom?' });
  assert.equal(out.say, ASK_UNCHECKED);
  sent = fakeApi([{ say: 'The bedroom is 390 cm long.' }]);
  out = await askKobo({ home: h, text: 'How long is the bedroom?' });
  assert.equal(out.say, 'The bedroom is 390 cm long.');
  assert.equal(out.rounds, 1);
});

test('askKobo: asking first returns at once; a later round that fails keeps what came before; the first that fails throws; rounds stop at ASK_ROUNDS', async () => {
  const h = flat(), { facts } = setup(h), bed = facts.rooms.find(r => r.name === 'Bedroom');
  fakeApi([{ askFirst: true, questions: [{ ask: 'Which room?', options: ['Bedroom', 'Hall'], default: 'Bedroom' }] }]);
  let out = await askKobo({ home: h, text: 'How much paint?' });
  assert.equal(out.askFirst, true);
  assert.equal(out.questions[0].ask, 'Which room?');
  fakeApi([{ do: { act: 'sum', what: 'floor', room: bed.id } }, new Error('timeout')]);
  out = await askKobo({ home: h, text: 'How big is the bedroom?' });
  assert.equal(out.failed, true);
  assert.match(out.say, /^Bedroom: 14 m²/);
  fakeApi([new Error('402')]);
  await assert.rejects(askKobo({ home: h, text: 'How big is the bedroom?' }), /402/);
  const sent = fakeApi(Array.from({ length: 9 }, () => ({ do: { act: 'sum', what: 'floor' } })));
  out = await askKobo({ home: h, text: 'Add it up', used: 1 });
  assert.equal(sent.length, ASK_ROUNDS - 1, 'a message’s rounds stop where the API stops them');
  assert.equal(out.say, out.cards.map(() => 'Every room: 61.8 m² of floor in all.').join(' '));
});

test('askKobo → design: drawn on the message’s words and ask id, inside its space, in the rounds it has left; the draft ends the message', async () => {
  const h = flat(), bedId = room(h, 'Bedroom').id, what = 'a bookcase as wide as the space', text = 'Make a bookcase for a 40 cm alcove, 30 cm deep and 2 m high';
  const open4 = Array.from({ length: 4 }, () => ({ h: '1fr', fill: 'open' }));
  const draw = (w) => ({ patch: [{ op: 'replace', path: '/size/w', value: w }, { op: 'replace', path: '/rows', value: open4 }], name: 'Alcove bookcase' });
  const act = { do: { act: 'design', what, space: { w: 40, d: 30, h: 200 } } };
  // a model that never gets it narrow enough: every round the message has left, then the draft with what it fails
  let sent = fakeApi([act], Array.from({ length: 9 }, () => draw(0.5)));
  let out = await askKobo({ home: h, room: bedId, text });
  assert.equal(sent.length, 1, 'no reply round after a design');
  assert.equal(sent.drew.length, ASK_ROUNDS - 1);
  for (const b of sent.drew) {
    assert.equal(b.text, text, 'the same words…');
    assert.equal(b.ask, 'a'.repeat(16), '…and the message’s ask id: free');
    assert.deepEqual(b.space, { w: 0.4, d: 0.3, h: 2 });
    assert.equal(b.brief, what);
  }
  assert.equal(sent.drew[0].mode, 'new');
  assert.ok(sent.drew[0].spec.size.w <= 0.4 && sent.drew[0].spec.size.d <= 0.3, 'it starts inside its space');
  assert.deepEqual(plain(out.acts), ['design']);
  assert.equal(out.cards[0].kind, 'design');
  assert.ok(out.cards[0].checks.some(c => c.code === 'space-fit' && c.level === 'error'));
  assert.match(out.say, /^Here’s a draft of Alcove bookcase, 50 × 30 × \d+ cm, but it doesn’t pass my checks yet: It’s 10 cm too wide for its space/);
  // a message that used a round already (its answers) has one less; a model that gets it right
  sent = fakeApi([act], [draw(0.5), draw(0.4)]);
  out = await askKobo({ home: h, room: bedId, text, used: 1 });
  assert.equal(sent.drew.length, 2);
  assert.match(out.say, /^Here’s a draft: Alcove bookcase, 40 × 30 × \d+ cm, for a space 40 cm wide, 30 cm deep, 200 cm high\.$/);
  assert.equal(out.cards[0].piece.w, 0.4);
  assert.ok(!out.cards[0].checks.some(c => c.level === 'error'));
  // the next message changes that draft: from it and in its space, never cut down again
  const { design, name, limit, space, short } = out.cards[0];
  sent = fakeApi([{ do: { act: 'design', what: 'one more shelf', change: true } }], [{ patch: [{ op: 'replace', path: '/rows', value: [...open4, { h: '1fr', fill: 'open' }] }] }]);
  out = await askKobo({ home: h, room: bedId, text: 'Add one more shelf', draft: { design, name, limit, space, short } });
  assert.equal(sent.drew[0].mode, 'change');
  assert.deepEqual(sent.drew[0].space, { w: 0.4, d: 0.3, h: 2 });
  assert.equal(sent.drew[0].spec.rows.length, 4);
  assert.equal(out.cards[0].design.rows.length, 5);
  assert.equal(out.cards[0].name, 'Alcove bookcase', 'a change keeps its name');
  // no round left for it, or a first answer that never comes: Kobo's own line says so, and there's no card
  fakeApi([{ do: { act: 'design', what } }]);
  out = await askKobo({ home: h, text, used: ASK_ROUNDS - 1 });
  assert.match(out.say, /needs a message of its own/);
  fakeApi([{ do: { act: 'design', what } }], [new Error('timeout')]);
  out = await askKobo({ home: h, text });
  assert.equal(out.failed, true);
  assert.equal(out.cards.length, 0);
  assert.match(out.say, /couldn’t draw it/);
});

test('spaceLimit: a piece made for a marked space is as wide as the side placeInSpace stands its back to', () => {
  const h = flat(), r = room(h, 'Bedroom'), [spaceLimit, placeInSpace] = ['spaceLimit', 'placeInSpace'].map(L.get);
  // a space 60 cm along the back wall and 1 m out into the room: the piece's back goes to the wall, so it's 60 wide and 1 m deep
  const s = { x: 0, z: -r.l / 2 + 0.5, rot: 0, p: { kind: L.get('SPACE_KIND'), w: 0.6, d: 1, h: 2 } };
  const lim = plain(spaceLimit(r, s));
  assert.deepEqual(lim, { w: 0.6, d: 1, h: 2 });
  const at = placeInSpace(r, s, { w: lim.w, d: lim.d, h: 1 });
  assert.equal(at.rot, 0, 'standing as it was made for');
  // in no wall's reach, the longer side
  assert.deepEqual(plain(spaceLimit(r, { ...s, z: 0 })), { w: 1, d: 0.6, h: 2 });
});

/* ---------- Decorate ---------- */
const [readyPaints, hexLab, deltaE00, lookHome, addLook, MAX_LOOKS, cleanFinish, setFinishPaint, decorPut, allProductsD] =
  ['readyPaints', 'hexLab', 'deltaE00', 'lookHome', 'addLook', 'MAX_LOOKS', 'cleanFinish', 'setFinishPaint', 'decorPut', 'allProducts'].map(L.get);
const decor = (h, raw, open = null) => {
  const { ctx } = setup(h), applied = [];
  Object.assign(ctx, { open, apply: (k) => applied.push(k) });
  const c = askClean(raw, ctx);
  return { c, applied, run: () => ASK_RUN.decorate(ctx, c.act) };
};
// the nearest by ΔE00 over the whole list, as the person would see it: no shortcut
const nearestOf = (list, hex) => list.reduce((b, p) => { const d = deltaE00(hexLab(hex), hexLab(p.color)); return !b || d < b.d ? { p, d } : b; }, null).p;
const wallPaints = () => readyPaints().filter(p => !p.paint.wood && !p.paint.tiles);

test('askClean → decorate: rooms and walls by their ids, colours as #rrggbb, the lists’ own words; a look with nothing in it goes; ideas are new looks', () => {
  const h = flat(), { facts } = setup(h), bed = facts.rooms.find(r => r.name === 'Bedroom'), hall = facts.rooms.find(r => r.name === 'Hall');
  const realBed = room(h, 'Bedroom').id, realHall = room(h, 'Hall').id;
  let { c } = decor(h, { act: 'decorate', rooms: [bed.id, 'r99'], into: 'this', looks: [
    { name: 'Calm', walls: { all: { is: 'paint', colour: '#A3B18A', at: 90, below: { is: 'panelling', colour: '#ffffff', below: { is: 'paint' } } },
      [`${hall.id}/back`]: { is: 'pattern', pattern: 'plaid', colour: 'sage', colour2: '#ffffff' }, 'r99/back': { colour: '#000000' } }, floor: 'parquet', rail: 'wave' },
    { name: 'Empty', walls: {} }] });
  assert.equal(c.dropped, 6, 'r99, plaid, sage, parquet, r99/back and the empty look');
  assert.deepEqual(plain(c.act.rooms), [realBed, realHall], 'a wall’s room comes too');
  assert.equal(c.act.into, 'this');
  const L0 = c.act.looks[0];
  assert.deepEqual(plain(L0.all), { is: 'paint', colour: '#a3b18a', at: 0.9, below: { is: 'panelling', colour: '#ffffff' } }, 'cm to metres; below one level down');
  assert.deepEqual(plain(L0.walls[`${realHall}:back`]), { is: 'pattern', colour2: '#ffffff' });
  assert.equal(L0.floor, undefined);
  assert.equal(L0.rail, 'wave');
  // two ideas are two new looks, whatever into says; no rooms named: the room open, else every room
  ({ c } = decor(h, { act: 'decorate', into: 'this', looks: [{ floor: 'oak' }, { floor: 'walnut' }] }, realBed));
  assert.equal(c.act.into, 'new');
  assert.deepEqual(plain(c.act.rooms), [realBed]);
  ({ c } = decor(h, { act: 'decorate', looks: [{ floor: 'oak' }] }));
  assert.equal(c.act.rooms.length, h.rooms.length);
  // a rail's height out of reach, and nothing to do
  ({ c } = decor(h, { act: 'decorate', looks: [{ walls: { all: { is: 'paint', colour: '#ffffff', at: 5 } } }] }));
  assert.equal(c.act.looks[0].all.at, undefined);
  assert.equal(c.dropped, 1);
  ({ c } = decor(h, { act: 'decorate', rooms: [bed.id], looks: [] }));
  assert.equal(c.act, null);
  assert.match(c.error, /looks/);
});

test('askDecorate → new: each idea a copy of the look that was open, the first opened; the nearest wall paint, written as the paint picker writes it', () => {
  const h = flat(), { facts } = setup(h), bed = facts.rooms.find(r => r.name === 'Bedroom'), before = plain(room(h, 'Bedroom'));
  const d = decor(h, { act: 'decorate', rooms: [bed.id], looks: [
    { name: 'Calm sage', walls: { all: { is: 'paint', colour: '#a3b18a' } }, floor: 'walnut' },
    { name: 'Warm clay', walls: { [`${bed.id}/left`]: { is: 'paint', colour: '#c8705d' } } }] });
  const out = d.run();
  assert.deepEqual(plain(h.looks.map(l => l.name)), ['Original', 'Calm sage', 'Warm clay']);
  assert.equal(h.looks.find(l => l.id === h.look).name, 'Calm sage', 'the first idea is open');
  assert.deepEqual(d.applied, ['look'], 'the studio is told once');
  const sage = nearestOf(wallPaints(), '#a3b18a'), clay = nearestOf(wallPaints(), '#c8705d'), r = room(h, 'Bedroom');
  for (const wid of ['front', 'left', 'right']) assert.equal(r.walls[wid].lo.f.paint.ref, sage.ref, `${wid}: the nearest wall paint`);
  assert.equal(r.walls.back.layout, 'split');
  assert.equal(r.walls.back.hi.f.paint.ref, sage.ref, 'a split wall’s top part');
  assert.deepEqual(plain(r.walls.back.lo), before.walls.back.lo, 'given no below, it keeps its lower part');
  const f = cleanFinish(before.walls.front.lo.f); f.type = 'paint'; setFinishPaint(f, sage);
  assert.deepEqual(plain(r.walls.front.lo.f), plain(f), 'what the paint picker writes');
  assert.equal(r.floor, 'walnut');
  // the original untouched, and the second idea made from it, not from the first
  const orig = lookHome(h, h.looks[0].id).rooms.find(x => x.name === 'Bedroom'), warm = lookHome(h, h.looks[2].id).rooms.find(x => x.name === 'Bedroom');
  assert.deepEqual(plain(orig.walls), before.walls);
  assert.equal(orig.floor, before.floor);
  assert.equal(warm.walls.left.lo.f.paint.ref, clay.ref);
  assert.deepEqual(plain(warm.walls.front), before.walls.front);
  assert.equal(warm.floor, before.floor);
  // what goes back: names, walls alike together, no colour codes; the card: asked beside got
  const text = JSON.stringify(out.results);
  assert.doesNotMatch(text, /#[0-9a-f]{6}/i);
  const calm = out.results.looks[0].changed;
  assert.ok(calm.some(x => x.where === 'Front wall, Left wall, Right wall, Bedroom' && x.name === sage.name), JSON.stringify(calm));
  assert.ok(calm.some(x => x.where === 'Floor, Bedroom' && x.name === 'Walnut'));
  assert.deepEqual([out.results.looks[0].total, out.results.looks[0].prices], [null, 'I have none for these yet'], 'nothing in it has a price: never “€0.00”');
  assert.equal(out.card.kind, 'look');
  const row = out.card.looks[0].rows.find(x => x.wall === 'Front wall');
  assert.equal(row.asked, '#a3b18a');
  assert.equal(row.got, sage.color);
  assert.match(out.said, /^I made 2 looks: Calm sage and Warm clay\. You’re looking at Calm sage\.$/);
});

test('decorPut: a colour is never matched to a paint sold for wood or for tiles, even its own', () => {
  const bad = readyPaints().filter(p => p.paint.wood || p.paint.tiles), refs = new Set(bad.map(p => p.ref));
  assert.ok(bad.length > 100);
  for (const p of bad) {
    const f = cleanFinish({}), got = decorPut(f, { is: 'paint', colour: p.color });
    assert.ok(f.paint && !refs.has(f.paint.ref), `${p.name} (${p.color}) → ${f.paint && f.paint.name}`);
    assert.equal(got.got, f.color);
  }
});

test('askDecorate → this: the look open changed in place for Undo; a rail and its lower part with mouldings, replaced on a second go, not added', () => {
  const h = flat(), { facts } = setup(h), bed = facts.rooms.find(r => r.name === 'Bedroom');
  const raw = { act: 'decorate', into: 'this', looks: [{ walls: { [`${bed.id}/left`]: { is: 'paint', colour: '#a3b18a', at: 90, below: { is: 'panelling', colour: '#ffffff', frames: 'mould' } } }, rail: 'scallop' }] };
  let d = decor(h, raw), out = d.run();
  const r = room(h, 'Bedroom'), w = r.walls.left;
  assert.equal(h.looks, undefined, 'no new look');
  assert.deepEqual(d.applied, ['this']);
  assert.equal(w.layout, 'split');
  assert.equal(w.split, 0.9);
  assert.equal(w.rail, true);
  assert.equal(w.railStyle, 'scallop');
  assert.equal(w.lo.f.type, 'panel');
  assert.equal(w.lo.f.paint.ref, nearestOf(wallPaints(), '#ffffff').ref);
  assert.equal(w.hi.f.paint.ref, nearestOf(wallPaints(), '#a3b18a').ref);
  const on = () => r.frames.filter(f => f.wall === 'left');
  const n = on().length;
  assert.ok(n > 0 && on().every(f => f.v + f.h / 2 <= 0.9 && f.style === 'mould'), 'mouldings on the lower part');
  assert.match(out.said, /Undo takes it back\.$/);
  d = decor(h, raw); d.run();
  assert.equal(on().length, n, 'a second go replaces them');
  // one finish top to bottom
  d = decor(h, { act: 'decorate', into: 'this', looks: [{ walls: { [`${bed.id}/left`]: { is: 'paint', colour: '#ffffff', below: 'none' } } }] });
  d.run();
  assert.equal(r.walls.left.layout, 'whole');
});

test('askDecorate: wallpaper Kobo doesn’t sell leaves the wall; a film far from any is the nearest, said so; at six looks it makes what fits, then none', () => {
  let h = flat();
  const { facts } = setup(h), bed = facts.rooms.find(r => r.name === 'Bedroom'), before = plain(room(h, 'Bedroom'));
  let d = decor(h, { act: 'decorate', into: 'this', looks: [{ walls: { [`${bed.id}/front`]: { is: 'wallpaper', colour: '#ffffff' }, [`${bed.id}/right`]: { is: 'film', colour: '#ff00ff' } } }] });
  let out = d.run();
  const r = room(h, 'Bedroom'), films = allProductsD().filter(p => p.kind === 'film');
  assert.deepEqual(plain(r.walls.front), before.walls.front);
  assert.ok(out.results.changed.some(x => /Front wall/.test(x.where) && x.missing === 'no wallpaper for sale yet: left as it was'));
  assert.equal(r.walls.right.lo.f.type, 'film');
  assert.equal(r.walls.right.lo.f.film.ref, nearestOf(films, '#ff00ff').ref);
  assert.ok(out.results.changed.some(x => /Right wall/.test(x.where) && x.match === 'the nearest for sale, not close'));
  // five looks: three ideas make one, the first opened; six: none
  h = flat();
  while ((h.looks ? h.looks.length : 1) < MAX_LOOKS - 1) addLook(h, '');
  const three = { act: 'decorate', looks: [{ name: 'A', floor: 'oak' }, { name: 'B', floor: 'walnut' }, { name: 'C', floor: 'tile' }] };
  d = decor(h, three); out = d.run();
  assert.equal(h.looks.length, MAX_LOOKS);
  assert.deepEqual(plain(out.card.looks.map(l => l.name)), ['A']);
  assert.equal(h.looks.find(l => l.id === h.look).name, 'A');
  assert.match(out.results.error, /Only 1 made/);
  d = decor(h, three); out = d.run();
  assert.equal(out.card, null);
  assert.match(out.results.error, /already has 6 looks/);
  assert.deepEqual(d.applied, []);
  assert.match(out.said, /delete one/);
});

test('askDecorate: an idea that changes nothing isn’t kept, and says why; the facts list only the finishes Kobo sells', () => {
  const h = flat(), { facts } = setup(h), bed = facts.rooms.find(r => r.name === 'Bedroom'), before = JSON.stringify(h.rooms);
  assert.deepEqual(plain(facts.finishes), ['paint', 'panelling', 'pattern', 'film'], 'no wallpaper in the built-in catalogue');
  let d = decor(h, { act: 'decorate', rooms: [bed.id], looks: [{ name: 'Paper', walls: { all: { is: 'wallpaper', colour: '#ffffff' } } }] });
  let out = d.run();
  assert.equal(h.looks, undefined, 'the home has one look again');
  assert.equal(JSON.stringify(h.rooms), before);
  assert.equal(out.card, null);
  assert.equal(out.results.error, 'Nothing changed');
  assert.equal(out.results.unchanged[0].name, 'Paper');
  assert.equal(out.said, 'Nothing changed: I don’t sell wallpaper yet.');
  assert.deepEqual(d.applied, ['this'], 'drawn again, no step to undo');
  // beside an idea that does change: only that one kept, and what happened to the other said
  d = decor(h, { act: 'decorate', rooms: [bed.id], looks: [{ name: 'Paper', walls: { all: { is: 'wallpaper', colour: '#ffffff' } } }, { name: 'Walnut', floor: 'walnut' }] });
  out = d.run();
  assert.deepEqual(plain(h.looks.map(l => l.name)), ['Original', 'Walnut']);
  assert.equal(h.looks.find(l => l.id === h.look).name, 'Walnut');
  assert.equal(out.results.unchanged[0].name, 'Paper');
  assert.deepEqual(d.applied, ['look']);
  // the look open, unchanged: nothing to undo
  d = decor(h, { act: 'decorate', into: 'this', rooms: [bed.id], looks: [{ floor: 'walnut' }] });
  out = d.run();
  assert.equal(out.results.error, 'Nothing changed');
  assert.deepEqual(d.applied, []);
});

test('askKobo → decorate: once a message; the facts say how many looks there are', async () => {
  const h = flat(), { facts } = setup(h), bed = facts.rooms.find(r => r.name === 'Bedroom'), applied = [];
  assert.deepEqual(plain(facts.looks), { n: 1, max: MAX_LOOKS });
  const look = (name) => ({ do: { act: 'decorate', rooms: [bed.id], looks: [{ name, floor: 'walnut' }] } });
  const sent = fakeApi([look('One'), look('Two'), { say: 'I made a look with a walnut floor.' }]);
  const out = await askKobo({ home: h, text: 'Ideas for the bedroom', apply: (k) => applied.push(k) });
  assert.deepEqual(plain(h.looks.map(l => l.name)), ['Original', 'One']);
  assert.match(sent[2].results.at(-1).error, /once a message/);
  assert.deepEqual(applied, ['look']);
  assert.equal(out.cards.length, 1);
  assert.equal(out.say, 'I made a look with a walnut floor.');
  assert.deepEqual(plain(homeFacts(h).facts.looks), { n: 2, max: MAX_LOOKS, names: ['Original', 'One'], open: 'One' });
});
