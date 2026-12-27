/* Pieces that hang on the wall (docs/CATALOG.md, "Hung on the wall"): their design's checks, how they're made and fixed, where they go
   in a room, what they leave free under them, and how Ask Kobo hangs one. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logic } from './logic-vm.mjs';
import { readAsk } from '../lambda/ask.mjs';
import { hardwareText, designPrompt } from '../lambda/design.mjs';

const L = logic();
L.shops();
const G = L.get, plain = (v) => JSON.parse(JSON.stringify(v));
const design = (size, rows, h, more = {}) => G('cleanDesign')({ size, base: { type: 'wall', h }, rows, ...more });
const piece = (s) => G('designToPiece')({ id: 'x', kind: 'bookcase', name: 'Shelf', w: 1, d: 0.3, h: 0.3, color: '#ffffff', make: {} }, s);
const shelf = (w = 0.8, d = 0.25, h = 0.07, up = 1.4) => design({ w, d, h }, [{ h: '1fr', fill: 'closed' }], up);
const cupboard = (up = 1.4) => design({ w: 0.8, d: 0.3, h: 0.7 }, [{ h: '1fr', fill: 'door', shelves: 1 }], up);
const checks = (s, limit) => G('designChecks')(s, G('designCtx')(s, limit)), codes = (s, level = 'error') => plain(checks(s).filter(c => c.level === level).map(c => c.code));
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
/* A bare room, its door on the front wall, with pieces put in it: [product, x, z, rot]. */
const bare = (items = [], openings = []) => {
  const h = G('makeHome')('bedroom', 'Test', 4, 4, 2.5), r = h.rooms[0];
  r.openings = openings; r.items = items.map(([p, x, z, rot = 0], i) => ({ id: `i${i}`, x, z, rot, p }));
  return { h, r };
};
const block = (kind, w, d, h) => G('cleanProduct')({ ...plain(G('allProducts')().find(p => p.kind === kind)), w, d, h });

test('a hung design keeps its height above the floor, inside Kobo’s limits; a standing one has none', () => {
  assert.deepEqual(plain(shelf().base), { type: 'wall', h: 1.4 });
  assert.ok(design({ w: 0.8, d: 0.25, h: 0.07 }, [{ h: '1fr', fill: 'closed' }], 9).base.h <= G('WALL_MOST'));
  near(G('hangsAt')(piece(shelf())), 1.4);
  assert.equal(G('hangsAt')(piece(G('cleanDesign')({ size: { w: 0.8, d: 0.4, h: 0.8 }, base: { type: 'none', h: 0 }, rows: [{ h: '1fr', fill: 'open' }] }))), 0);
  // put on the wall or taken off it with no height said: the other base's height isn't kept
  const up = G('applyDesignPatch')(G('cleanDesign')({ size: { w: 0.8, d: 0.4, h: 0.8 }, base: { type: 'legs', h: 0.1 }, rows: [{ h: '1fr', fill: 'open' }] }), [{ op: 'replace', path: '/base/type', value: 'wall' }]).design;
  near(up.base.h, G('WALL_TOP') - 0.8);                                  // its top no higher than people reach
  near(G('hangOver')({ h: 2.5 }, 0, 0.8), 1.3); near(G('hangOver')({ h: 2.5 }, 1.2, 0.3), 1.5); near(G('hangOver')({ h: 1.6 }, 0, 0.3), 1.3);
  const down = G('applyDesignPatch')(shelf(), [{ op: 'replace', path: '/base/type', value: 'none' }]).design;
  assert.equal(G('hangsAt')(piece(down)), 0);
});

test('checks: no lid on the wall, a light with no cable that fits, a top row a screwdriver reaches, room for the batten, and what the wall holds', () => {
  assert.deepEqual(codes(shelf()), []);
  assert.deepEqual(codes(shelf(0.8, 0.25, 0.05)), ['shelf-low']);
  const two = (top, more = {}) => design({ w: 0.8, d: 0.3, h: 0.6 }, [{ h: '1fr', fill: top, ...more }, { h: '1fr', fill: 'open' }], 1.2);
  assert.ok(codes(two('closed')).includes('wall-reach'));
  assert.deepEqual(codes(two('open', { led: true })), [], 'lit by a light with no cable');
  assert.ok(codes(design({ w: 0.26, d: 0.3, h: 0.6 }, [{ h: '1fr', fill: 'open', led: true }], 1.2)).includes('wall-led'), 'the shortest is 24 cm');
  assert.deepEqual(codes(two('open')), []);
  // a shelf of books pulls more than hollow brick holds: said, and never stopped
  assert.ok(codes(shelf(), 'warn').includes('wall-load'));
});

test('a floating shelf: hollow, on a batten the wall screws go through, each hole from the screw or the plug that goes in it', () => {
  const kit = G('cabinetKit')(piece(shelf())), part = (k) => kit.partList.find(b => b.key === k), plug = G('hwParts')('plug')[0], screw = G('hwScrew')('screws70');
  assert.ok(!part('back'), 'open at the back, where the batten goes in');
  const b = part('batten'), wall = b.holes.filter(o => o.kind === 'wall');
  assert.ok(b.frame.len < 0.8 - 2 * 0.018, 'it slides between the sides');
  const hole = plain(G('hwWoodHole')(screw.d));
  assert.ok(wall.length >= 2 && wall.every(o => o.dia === hole.clear));
  assert.ok(wall.every((o, i) => !i || o.u - wall[i - 1].u >= plug.spacing - 1e-9), 'as far apart as the plug’s maker asks');
  // its own screws keep clear of the wall's, and meet the top's holes
  const top = part('top').holes.filter(o => Math.abs(o.v - 0.25) < 0.02), into = b.holes.filter(o => o.kind === 'joint');
  assert.equal(into.length, top.length);
  for (const o of into) assert.ok(wall.every(w => Math.abs(w.u - o.u) > 0.012), 'no screw in another’s way');
  const row = (n) => kit.parts.find(p => p.name === n).count;
  assert.equal(row('Wall screws 6 × 70 mm'.replace(/ 6.*/, '')) || row('Wall screws'), wall.length);
  assert.equal(row('Wall plugs'), wall.length);
  // the last two steps: the wall drilled for the plug, at a height that leaves the underside where the design says, then hung
  const [drill, hang] = kit.steps.slice(-2).map(s => s.text);
  assert.match(drill, /143\.6 cm above the floor/); assert.match(drill, /8 mm masonry bit, 55 mm deep/);
  assert.match(hang, /Slide the shelf over the batten/);
});

test('a hung cupboard: a rail inside at the top, its back on, no anti-tip kit, and it carries its bottom', () => {
  const kit = G('cabinetKit')(piece(cupboard())), keys = plain(kit.partList.map(b => b.key));
  assert.ok(keys.includes('back') && keys.includes('rail-wall') && !keys.includes('batten'));
  assert.ok(kit.partList.find(b => b.key === 'rail-wall').holes.some(o => o.kind === 'wall'));
  assert.ok(!kit.supplies.some(x => /tip/i.test(x[0][0])), 'the wall screws hold it: nothing to tip');
  const loads = G('kitLoads')(kit, 'books');
  assert.ok(loads.lines.some(l => /bottom/i.test(l.name)), 'its bottom carries');
});

test('what each wall holds: the plug’s own loads, never more in a weaker wall, and less for a deeper piece', () => {
  const walls = (s) => plain(G('kitLoads')(G('cabinetKit')(piece(s)), 'books').walls), w = walls(shelf());
  assert.deepEqual(w.map(x => x.kind), ['concrete', 'brick', 'hollow', 'plasterboard', 'aerated']);
  assert.ok(w.every((x, i) => !i || x.kg <= w[i - 1].kg));
  assert.equal(w[0].verdict, 'ok'); assert.equal(w[2].verdict, 'over');
  assert.ok(walls(shelf(0.8, 0.35))[0].kg < w[0].kg);
  const stands = G('cleanDesign')({ size: { w: 0.8, d: 0.3, h: 0.7 }, base: { type: 'none', h: 0 }, rows: [{ h: '1fr', fill: 'open' }] });
  assert.equal(G('kitLoads')(G('cabinetKit')(piece(stands)), 'books').walls, undefined);
});

test('the hanging step opens what is in front of the rail, and nothing else', () => {
  const kit = (rows) => plain(G('cabinetKit')(piece(G('cleanDesign')({ size: { w: 0.8, d: 0.3, h: 0.6 }, base: { type: 'wall', h: 1.4 }, rows }))));
  const two = kit([{ h: '1fr', fill: 'door', doors: 2 }]), low = kit([{ h: '1fr', fill: 'open' }, { h: '1fr', fill: 'door', doors: 2 }]);
  assert.deepEqual(two.steps.at(-1).opens, [0, 1]);
  assert.deepEqual(low.steps.at(-1).opens, []);
});

test('in the room: its back to the wall its turn names, wherever it’s dragged, and never through the ceiling', () => {
  const p = piece(shelf()), { r } = bare(), clampItem = G('clampItem');
  for (const [rot, k, v] of [[0, 'z', -2 + 0.125], [1, 'x', -2 + 0.125], [2, 'z', 2 - 0.125], [3, 'x', 2 - 0.125]]) near(clampItem(r, { p, x: 0.3, z: 0.4, rot })[k], v);
  near(clampItem(r, { p, x: 9, z: 0, rot: 0 }).x, 2 - 0.4);
  near(G('itemUp')({ p }, { h: 1.42 }), 1.35);
  // dragged towards another wall, it goes round the corner only once that wall is clearly nearer
  const turn = (x, z) => G('hungTurn')({ p, rot: 0 }, r, x, z);
  assert.equal(turn(-1.7, -1.75), 0); assert.equal(turn(-1.9, 0), 1); assert.equal(turn(1.9, 0), 3); assert.equal(turn(0, 1.9), 2);
  // put on a wall by how far along it: its back to that wall, its middle there, and never past the wall's end
  const on = (wid, u) => plain(G('hungOn')({ p, rot: 0, x: 0, z: 0 }, r, wid, u)), d = 2 - 0.125;
  for (const [wid, rot, x, z] of [['back', 0, -1, -d], ['front', 2, 1, d], ['left', 1, -d, 1], ['right', 3, d, -1]]) {
    const at = on(wid, 1); assert.equal(at.rot, rot, wid); near(at.x, x); near(at.z, z);
  }
  near(on('back', 9).x, 2 - 0.4);
});

test('freeRuns from a height: a desk isn’t in the way, a wardrobe is; from the floor, a shelf over it is only how high it goes', () => {
  const desk = block('table', 1.2, 0.6, 0.75), tall = block('wardrobe', 1, 0.6, 2.2), s = piece(shelf());
  const { h, r } = bare([[desk, 0, -1.7], [tall, 1.5, -1.7]]), runs = (from) => plain(G('freeRuns')(h, r, 'back', { from }));
  assert.ok(!runs(0).some(x => x.u0 < 2 && x.u1 > 2 && x.dMax > 0.3), 'on the floor the desk is there');
  const over = runs(1.2).find(x => x.u0 <= 2 && x.u1 >= 2);
  near(over.u1, 3); near(over.u0, 0); near(over.hMax, 1.3);
  const { h: h2, r: r2 } = bare([[s, 0, -2 + 0.125]]), under = plain(G('freeRuns')(h2, r2, 'back')).find(x => x.u0 <= 1.7 && x.u1 >= 2.3);
  near(under.hMax, 1.4); assert.ok(under.dMax > 1, 'the floor under it is free');
  // a window: under its sill, over its head, never across the glass
  const win = { id: 'w', kind: 'window', wall: 'back', off: 1, w: 1.2, h: 1.2, y: 0.9 }, b = bare([], [win]);
  assert.ok(!plain(G('freeRuns')(b.h, b.r, 'back', { from: 1.4 })).some(x => x.u0 < 1.6 && x.u1 > 1.6));
  assert.ok(plain(G('freeRuns')(b.h, b.r, 'back', { from: 2.15 })).some(x => x.u0 < 1.6 && x.u1 > 1.6));
});

test('hangSpot: over the desk when there’s wall there, slid along to the nearest when there isn’t, null when nothing has room', () => {
  const desk = block('table', 1.2, 0.6, 0.75), s = piece(shelf()), { h, r } = bare([[desk, 0.5, -1.7]]);
  let at = G('hangSpot')(h, r, s, { wall: 'back', u: 2.5 });
  near(at.x, 0.5); near(at.z, -2 + 0.125); assert.equal(at.rot, 0);
  r.items.push({ id: 'a', x: at.x, z: at.z, rot: 0, p: s });
  at = G('hangSpot')(h, r, s, { wall: 'back', u: 2.5 });
  assert.ok(Math.abs(at.x - 0.5) >= 0.8 - 1e-6, 'beside the first one');
  assert.equal(G('hangSpot')(h, r, piece(shelf(4.2)), { wall: 'back' }), null);
});

test('Furnish: a shelf over a desk isn’t on it, a cupboard hung low is in the way, and one hung high isn’t walked into', () => {
  const desk = block('table', 1.2, 0.6, 0.75), entry = (r, p, x, z) => G('furnishEntry')(r, { id: 'q', x, z, rot: 0, p }, 'x');
  const { r } = bare(), meet = (a, b) => G('furnishMeet')(a.box, b.box), d = entry(r, desk, 0, -1.7);
  assert.ok(!meet(d, entry(r, piece(shelf()), 0, -1.875)));
  assert.ok(meet(d, entry(r, piece(cupboard(0.3)), 0, -1.85)));
  assert.ok(G('furnishStops')(entry(r, piece(cupboard()), 0, -1.85)));
  assert.ok(!G('furnishStops')(entry(r, piece(shelf(0.8, 0.25, 0.07, 2.1)), 0, -1.875)));
});

test('Ask Kobo: a shelf over the desk hangs on that wall, over it, 30 cm clear or at the usual height, and says how high', async () => {
  const desk = block('table', 1.2, 0.6, 0.75), { h, r } = bare([[desk, 0.5, -1.7]]), { facts } = G('homeFacts')(h, { room: r.id });
  const id = facts.rooms[0].pieces[0].id, wall = facts.rooms[0].walls.find(w => /back/.test(w.id)).id;
  assert.ok(facts.rooms[0].pieces[0].above.w > 100, 'the free wall over it is in the facts');
  const patch = [{ op: 'replace', path: '/size', value: { w: 0.8, d: 0.2, h: 0.07 } }, { op: 'replace', path: '/rows', value: [{ h: '1fr', fill: 'closed' }] }], drew = [];
  const ask = async (space, text, res = { patch, name: 'Floating shelf' }) => {
    const a = [{ do: { act: 'design', what: text, space } }];
    L.S.cloud = { design: { chat: async () => ({ model: 'm', ask: 'a'.repeat(16), ...a.shift() }), ask: async (b) => { drew.push(plain(b)); return { model: 'm', ask: 'a'.repeat(16), ...res }; } } };
    return G('askKobo')({ home: h, room: r.id, text });
  };
  let out = await ask({ over: id }, 'Make a floating shelf over the desk');
  const card = out.cards[0];
  assert.deepEqual(plain(drew[0].spec.base), { type: 'wall', h: G('WALL_UP') }, 'it starts on the wall');
  assert.deepEqual([card.space.hang, card.space.wall, card.space.over], [true, 'back', 'i0']); near(card.space.u, 2.5);
  near(G('hangsAt')(card.piece), G('WALL_UP'));
  assert.match(out.say, /It hangs 140 cm above the floor/);
  assert.ok(!card.checks.some(c => c.level === 'error'));
  // the height they say, and never one nobody said
  out = await ask({ wall, up: 170 }, 'A floating shelf on the back wall at 170 cm');
  near(G('hangsAt')(out.cards[0].piece), 1.7);
  out = await ask({ wall, up: 170 }, 'A floating shelf on the back wall');
  near(G('hangsAt')(out.cards[0].piece), G('WALL_UP'));
  // a wall nobody named is no limit: any with room for it will do; one for a piece that stands isn't hung
  out = await ask({ wall, at: 20 }, 'A floating shelf 80 cm wide');
  assert.deepEqual([out.cards[0].space.wall, out.cards[0].limit ?? null], [undefined, null]); near(out.cards[0].piece.w, 0.8);
  const stand = [{ op: 'replace', path: '/size', value: { w: 0.6, d: 0.3, h: 1.8 } }, { op: 'replace', path: '/base', value: { type: 'none', h: 0 } }];
  out = await ask({ wall }, 'A bookcase to stand against the back wall', { patch: stand, name: 'Bookcase' });
  assert.equal(G('hangsAt')(out.cards[0].piece), 0); assert.ok(drew.at(-1).spec.base.type !== 'wall');
  // no free wall there: said, and nothing is drawn
  r.items.push({ id: 'i9', x: 0.5, z: -1.7, rot: 0, p: block('wardrobe', 3, 0.6, 2.4) });
  const n = drew.length;
  out = await ask({ over: id }, 'Make a floating shelf over the desk');
  assert.equal(drew.length, n); assert.equal(out.cards.length, 0); assert.match(out.say, /no free wall there/);
});

test('the API lets a place on the wall through: over a piece, or a wall with how far along and how high', () => {
  const read = (space) => readAsk(JSON.stringify({ do: { act: 'design', what: 'a floating shelf', space } }));
  for (const space of [{ over: 'i1' }, { wall: 'r2/left', at: 120, up: 160 }]) assert.deepEqual([read(space).do.space, read(space).dropped], [space, 0]);
});

test('the rules for the wall go only with words or a design that may be about it', () => {
  const says = (o) => /ON THE WALL/.test(designPrompt({ spec: { base: { type: 'legs' } }, mode: 'new', ...o })[0].content);
  for (const text of ['a floating shelf', 'una balda en la pared', 'un armari penjat', 'a cupboard above the sink', 'una mesita colgada']) assert.ok(says({ text }), text);
  assert.ok(!says({ text: 'like this', images: ['data:image/jpeg;base64,AA'] }));
  assert.ok(says({ text: 'make it wider', spec: { base: { type: 'wall' } } }));
  assert.ok(says({ text: 'a shelf', brief: 'a shelf on the wall' }));
  for (const text of ['a chest of drawers', 'una cómoda con tres cajones', 'a bookcase 80 cm wide']) assert.ok(!says({ text }), text);
});

test('a floating shelf nobody said was low isn’t hung low; one said to be, or by a bed, stays where the model put it', () => {
  const low = { ...plain(shelf()), base: { type: 'wall', h: 0.25 } }, tooLow = G('shelfTooLow');
  for (const t of ['somewhere on the wall for books, a metre long and 20 deep', 'una balda de 90 x 20']) assert.ok(tooLow(low, t), t);
  for (const t of ['a floating shelf 25 cm above the floor', 'a shelf at 250 mm', 'a low floating shelf', 'una balda junto a la cama']) assert.ok(!tooLow(low, t), t);
  assert.ok(!tooLow({ ...low, base: { type: 'wall', h: 1.4 } }, 'a shelf')); assert.ok(!tooLow({ ...low, rows: [{ h: '1fr', fill: 'drawer' }] }, 'a hanging drawer'));
});

test('a bedside table on the wall hangs at a bedside table’s height unless they say how high', () => {
  const s = { ...plain(shelf()), base: { type: 'wall', h: 1.4 }, size: { w: 0.4, d: 0.3, h: 0.2 }, rows: [{ h: '1fr', fill: 'drawer' }] }, high = G('bedsideHigh');
  for (const t of ['una mesita colgada de la pared, 40 x 30 x 20', 'a floating nightstand', 'a wall-hung bedside table']) assert.equal(high(s, t), 0.3, t);
  for (const t of ['a bedside table 140 cm up', 'a cupboard on the wall', 'a small cupboard over the bedside table']) assert.equal(high(s, t), null, t);
  assert.equal(high({ ...s, base: { type: 'wall', h: 0.35 } }, 'a floating nightstand'), null);
});

test('taking off the runners or hinges of a piece that has none is no change missed; of one that has some, it is', () => {
  const off = [{ op: 'remove', path: '/runners' }, { op: 'remove', path: '/hinges' }], apply = G('applyDesignPatch'), s = plain(shelf());
  assert.equal(apply(s, off).skipped, 0);
  assert.equal(apply({ ...s, base: { type: 'none', h: 0 }, size: { w: 0.8, d: 0.45, h: 0.6 }, rows: [{ h: '1fr', fill: 'drawer' }] }, off).skipped, 1);
});

test('the prompt knows the wall: its base, the plugs’ loads from the library, and that no legs, lid or light go with it', () => {
  const text = JSON.stringify([designPrompt({ text: "a floating shelf", mode: "new", spec: plain(shelf()) }), hardwareText(plain(G("HARDWARE").parts))]);
  assert.match(text, /\\"wall\\"/); assert.match(text, /110 kg in concrete/); assert.match(text, /floating shelf/i);
});
