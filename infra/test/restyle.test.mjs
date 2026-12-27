/* A piece in the room in another colour or material (src/restyle.js), and what "it" is in Ask Kobo's chat (askFocus in src/ask.js). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logic } from './logic-vm.mjs';
import { ASK_ACTS, askPrompt, readAsk } from '../lambda/ask.mjs';

const L = logic(); L.shops();
const g = L.get, clean = g('cleanProduct'), all = g('allProducts')(), restyle = (p, w) => { const o = g('restylePiece')(clean(p), w); return o.no ? o : { ...o, p: clean(o.p) }; };
const shop = (re) => all.find(p => re.test(p.name) && g('KINDS')[p.kind]), basic = (kind) => g('BASICS').find(b => b.kind === kind), tint = (p, part) => g('restyleFam')(g('pieceColour')(p, part));
const plain = (x) => JSON.parse(JSON.stringify(x));

test('a shop’s piece is another colour its shop sells when there’s one near enough, else painted; one that says paint is painted', () => {
  const billy = shop(/^BILLY librería, blanco/), black = restyle(billy, { hex: '#000000' });
  assert.deepEqual([black.is, black.p.name === billy.name, black.p.ref, black.p.w], ['option', false, billy.ref, clean(billy).w], 'the same product, in its shop’s black');
  assert.ok(black.p.variant && black.p.url !== billy.url && !black.p.make);
  const green = restyle(billy, { hex: '#2f7d4f' }); assert.deepEqual([green.is, tint(green.p), g('pieceWork')(green.p).startsWith('painted in ')], ['paint', 'green', true]);
  assert.ok(g('productBuys')(green.p).some(x => /green/i.test(x.name)), 'and Shopping has its paint');
  const said = restyle(billy, { hex: '#000000', with: 'paint' }); assert.equal(said.is, 'paint'); assert.match(said.ready, /Negro/, 'and says it’s sold ready made');
  // back to one it’s sold in: the paint goes
  const back = restyle(green.p, { hex: '#f3f2ed' }); assert.deepEqual([back.is, back.p.make || null], ['option', null]);
  assert.match(restyle(billy, { hex: '#f3f2ed' }).no, /that colour already/);
});
test('a cover is changed for one its shop sells, never painted, and a colour it doesn’t come in is said with those it does', () => {
  const kivik = shop(/^KIVIK sofá de 3/), green = restyle(kivik, { hex: '#4d5e4a' }); assert.deepEqual([green.is, tint(green.p), green.p.surface !== undefined], ['option', 'green', true]);
  const red = restyle(kivik, { hex: '#c0202a' }); assert.match(red.no, /doesn’t sell it in that/); assert.ok(red.sold.length > 5);
  assert.match(restyle(kivik, { with: 'film', named: 'oak' }).no, /not on a fabric cover/);
  assert.match(restyle(kivik, { with: 'fabric', named: 'velvet' }).no, /no fabrics in the catalogue yet/);
  const legs = restyle(kivik, { part: 'legs', hex: '#000000' }); assert.deepEqual([legs.is, legs.p.color, g('hexLab')(g('pieceColour')(legs.p, 'trim'))[0] < 25], ['paint', clean(kivik).color, true]);
});
test('a shop’s bed is a frame to paint unless its shop says it’s upholstered', () => {
  const soft = (re) => g('productSlots')(shop(re))[0].soft;
  assert.deepEqual([soft(/^TARVA/), soft(/^SLATTUM/), soft(/^IDANÄS/), g('productSlots')(basic('bed'))[0].soft], [false, true, true, true]);
  assert.equal(restyle(shop(/^TARVA/), { hex: '#2f7d4f' }).is, 'paint');
  assert.match(restyle(shop(/^TARVA/), { part: 'legs', hex: '#000000' }).no, /no legs/, 'the room draws none');
});
test('Kobo’s own: a generic piece takes any colour, a cabinet paint, film, oil, a board, or only its fronts', () => {
  const sofa = restyle(basic('sofa'), { hex: '#c0202a' }); assert.deepEqual([sofa.is, sofa.p.color], ['colour', '#c0202a']);
  const chest = basic('dresser'), fronts = restyle(chest, { part: 'fronts', hex: '#1f3a8a' }); assert.deepEqual([tint(fronts.p, 'front'), tint(fronts.p)], ['blue', tint(chest)]);
  const both = restyle(fronts.p, { hex: '#2f7d4f' }); assert.deepEqual([tint(both.p, 'front'), tint(both.p)], ['green', 'green'], 'all of it is all of it');
  assert.deepEqual([restyle(chest, { with: 'oil' }).is, restyle(chest, { with: 'film', named: 'oak' }).is, restyle(chest, { with: 'board', named: 'pine' }).is], ['oil', 'film', 'board']);
  assert.match(restyle(chest, { with: 'board', named: 'marble' }).no, /the boards I can cut it from are/);
  assert.match(restyle(basic('bookcase'), { part: 'fronts', hex: '#000000' }).no, /no drawers or doors/);
  // no work that How it’s made would refuse to save
  for (const w of [{ hex: '#2f7d4f' }, { with: 'film', named: 'oak' }, { with: 'oil' }, { with: 'varnish' }, { with: 'none' }, { part: 'fronts', hex: '#1f3a8a' }]) assert.ok(!g('pieceKit')(restyle(chest, w).p).work?.checks?.some(c => c.level === 'stop'), JSON.stringify(w));
});
test('a name alone is the shop’s own colour, else a paint, a film of that wood or a board; a RAL code is that colour', () => {
  const billy = shop(/^BILLY librería, blanco/), is = (p, w) => { const o = restyle(p, w); return [o.is, o.name]; };
  assert.deepEqual([is(billy, { named: 'walnut' }), is(billy, { named: 'oak' }), is(billy, { named: 'nogal' })], [['option', 'Marrón efecto nogal'], ['option', 'Efecto roble'], ['option', 'Marrón efecto nogal']]);
  assert.deepEqual([is(basic('wardrobe'), { named: 'roble', hex: '#c9a26b' }), is(basic('dresser'), { named: 'pine' })[0], is(basic('dresser'), { named: 'Leaf green' })], [['film', 'Ribbeck oak'], 'board', ['paint', 'Leaf green']]);
  assert.deepEqual([g('ralSaid')('el armario en RAL 5010').code, g('ralSaid')('RAL 9999'), g('ralSaid')('5010')], ['RAL 5010', null, null]);
});
test('a film is found by its own name before its range’s', () => {
  const o = restyle(basic('bookcase'), { with: 'film', named: 'marble' }); assert.match(o.name, /marble/i); assert.doesNotMatch(o.name, /Concrete/);
  assert.match(restyle(basic('bookcase'), { with: 'film', named: 'concrete' }).name, /Concrete/);
});
test('a cabinet’s finish says what it needs bought, with how much', () => {
  const buys = g('restyleBuys')(restyle(basic('dresser'), { with: 'oil' }).p); assert.ok(buys.some(x => /^Oil/.test(x.name) && /\d tins? of 0\.75 L/.test(x.sub)), JSON.stringify(plain(buys)));
  assert.deepEqual(plain(g('restyleBuys')(clean(basic('dresser')))), []);
});
test('darker and lighter are worked out from the colour it has, until there’s no more', () => {
  const wardrobe = basic('wardrobe'), light = (p) => g('hexLab')(g('pieceColour')(p))[0];
  let p = restyle(wardrobe, { hex: '#a9c4a4' }).p; const first = light(p);
  p = restyle(p, { shade: 'darker' }).p; assert.ok(light(p) < first - 4 && tint(p) === 'green');
  assert.ok(light(restyle(p, { shade: 'lighter' }).p) > light(p) + 4);
  assert.match(restyle(restyle(wardrobe, { hex: '#000000' }).p, { shade: 'darker' }).no, /as dark as it gets/);
});
test('one piece to match another takes its paint, its film or its colour', () => {
  const chest = restyle(basic('dresser'), { hex: '#2f7d4f' }).p, as = restyle(shop(/^BILLY librería, blanco/), { cover: g('pieceCover')(chest) });
  assert.deepEqual([as.is, g('pieceColour')(as.p), as.name], ['paint', g('pieceColour')(chest), 'Proalux enamel, satin, Emerald green']);
});

/* A home with what each message touched, as the studio keeps it. */
const flat = () => g('makeHome')('flat', 'Test', 3.6, 4.2, 2.6), item = (h, name) => { for (const r of h.rooms) for (const i of r.items) if (i.p.name === name) return { type: 'item', item: i.id, room: r.id, name }; return null; };
const focus = (h, o) => plain(g('askFocus')(h, o));
test('"it" is what they’ve pointed at since the last message, else what the chat last worked on, else what’s selected', () => {
  const h = flat(), sofa = item(h, 'Three-seat sofa'), chair = item(h, 'Armchair'), wall = { type: 'wall', room: h.rooms[1].id, wall: 'left', name: 'Left wall', did: 'decorated' };
  assert.equal(focus(h, {}).it, null);
  assert.deepEqual([focus(h, { selected: sofa.item }).it.item, focus(h, { selected: sofa.item }).it.from], [sofa.item, 'selected']);
  const old = focus(h, { selected: sofa.item, recent: [wall, { ...chair, did: 'put in' }] }); assert.deepEqual([old.it.type, old.it.from, old.before.map(t => t.item)], ['wall', 'chat', [chair.item]], 'still selected from before: the wall is newer');
  assert.deepEqual([focus(h, { selected: sofa.item, pointed: 'selected', recent: [wall] }).it.item], [sofa.item]);
  const known = focus(h, { selected: chair.item, pointed: 'selected', recent: [wall, { ...chair, did: 'put in' }] }); assert.deepEqual([known.it.did, known.it.from], ['put in', 'selected'], 'with what was done to it');
});
test('what was undone is said to be gone, never taken for the one before; a colour changed since is said to be', () => {
  const h = flat(), chair = item(h, 'Armchair'), lost = { type: 'item', item: 'gone1', room: h.rooms[1].id, name: 'Floor lamp', did: 'put in' };
  const f = focus(h, { recent: [lost, { ...chair, did: 'put in' }] }); assert.deepEqual([f.it, f.before.map(t => t.item)], [{ gone: 'Floor lamp' }, [chair.item]]);
  assert.match(focus(h, { recent: [{ ...chair, did: 'changed to red', hex: '#c0202a' }] }).it.did, /undone since/);
});
test('the facts say what it is, what was done to it and what its shop sells it in; the action takes it when no piece is named', () => {
  const h = flat(), chair = item(h, 'Armchair'), { facts, ids } = g('homeFacts')(h, { room: h.rooms[1].id, recent: [{ ...chair, did: 'put in' }] });
  assert.deepEqual(plain(facts.it), { id: 'i2', name: 'Armchair', did: 'put in', from: 'chat' });
  const ctx = { h, ids, found: [], answers: [], text: 'in blue', recent: [{ ...chair, did: 'put in' }], open: h.rooms[1].id }; ctx.focus = () => g('askFocus')(h, ctx);
  const a = g('askClean')({ act: 'restyle', colour: '#1f3a8a' }, ctx).act; assert.deepEqual([plain(a.pieces), a.meant], [[{ room: chair.room, item: chair.item }], true]);
  ctx.recent = []; assert.match(g('askClean')({ act: 'restyle', colour: '#1f3a8a' }, ctx).error, /which piece/);
});
test('the server reads a restyle, and drops what it may not carry', () => {
  assert.ok(ASK_ACTS.includes('restyle'));
  assert.deepEqual(readAsk('{"do":{"act":"restyle","pieces":"i4","colour":"#1F3A8A","with":"paint","part":"legs","w":3}}').do, { act: 'restyle', pieces: ['i4'], colour: '#1f3a8a', with: 'paint', part: 'legs' });
  assert.match(askPrompt({ text: 'x', facts: {} })[0].content, /FACTS\.it, when it's there/);
});

test('one part in a colour of its own: a top, one drawer, one door of a pair', () => {
  const p = clean({ ...basic('dresser'), make: { spec: { base: { type: 'legs', h: 0.14 }, rows: [{ h: 0.2, fill: 'drawer' }, { h: '1fr', fill: 'cells', cells: [{ w: '1fr', fill: 'door', doors: 2 }, { w: '1fr', fill: 'open' }] }] } } });
  const dress = (...f) => { const o = g('designFinish')(clean(p), f); return { ...plain({ said: o.said, not: o.not }), p: clean(o.p) }; };
  const white = { on: 'all', is: 'paint', hex: '#ffffff', name: 'white' }, look = (q, key, role) => g('workLook')(q, { key, role }) || {};
  const a = dress({ on: 'top', is: 'wood', hex: '#c09060', name: 'oak' }, white);
  assert.match(a.said, /^Painted in .*; its top wrapped in .*oak/i); assert.equal(look(a.p, 'top', 'carcass').kind, 'film'); assert.equal(look(a.p, 'side-l', 'carcass').kind, 'paint'); assert.ok(g('workSplits')(a.p));
  const b = dress(white, { on: 'top', is: 'none' }); assert.match(b.said, /its top left as the board/); assert.deepEqual([look(b.p, 'top', 'carcass').kind, look(b.p, 'side-l', 'carcass').kind], ['bare', 'paint'], 'the bare board, not the piece’s colour, which is its paint’s');
  const bw = g('pieceKit')(b.p).work; assert.equal(bw.ends[g('stackFor')(bw.stacks, { key: 'top', role: 'carcass' })].look.kind, 'bare', 'and the guide the same');
  const c = dress(white, { on: 'rows/1/cells/0/left', is: 'paint', hex: '#2f6fb0', name: 'blue' }, { on: 'rows/0', is: 'paint', hex: '#2f7d4f', name: 'green' });
  const hue = (key, role) => g('restyleFam')(look(c.p, key, role).color); assert.deepEqual([hue('door:r2c0:0', 'door'), hue('door:r2c0:1', 'door') === hue('side-l', 'carcass'), hue('drawer:r1:face', 'front')], ['blue', true, 'green']);
  assert.match(c.said, /left door in row 2, column 1 painted/);
  assert.match(dress(white, { on: 'rows/1/cells/1', is: 'paint', hex: '#2f6fb0', name: 'blue' }).not[0], /^Blue: only the top, the drawers and the doors/);
  const kit = g('pieceKit')(c.p), steps = kit.steps.map(s => s.text).join('\n'); assert.match(steps, /drawer front/i); assert.ok(kit.steps.length > 5);
});

test('a drafted piece takes the colour it was asked for by how it looks, its fronts apart, and a wood by its kind', () => {
  const dress = (...f) => { const o = g('designFinish')(clean(basic('dresser')), f); return { ...plain({ said: o.said, not: o.not }), p: clean(o.p) }; };
  const white = dress({ on: 'all', is: 'paint', hex: '#ffffff', name: 'blanco' }); assert.match(white.said, /^Painted in Blanco \(/); assert.ok(g('hexLab')(g('pieceColour')(white.p))[0] > 95, 'white, not a cream called white');
  const two = dress({ on: 'all', is: 'paint', hex: '#ffffff', name: 'blanco' }, { on: 'fronts', is: 'paint', hex: '#2f6fb0', name: 'azul' }); assert.match(two.said, /; its fronts painted in Azul/); assert.equal(two.p.make.stacks.length > 1, true);
  assert.match(dress({ on: 'all', is: 'wood', hex: '#d8b98a', name: 'light oak' }).said, /oak film/i); assert.match(dress({ on: 'all', is: 'wood', hex: '#5a4030', name: 'dark rustic wood' }).said, /^Wrapped in .* film/);
  assert.match(dress({ on: 'all', is: 'paint', hex: '#114488', name: 'RAL 5010' }).said, /Gentian blue/); assert.deepEqual([dress().said, dress().not], ['', []]);
});
