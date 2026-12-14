/* What Ask Kobo measures a home with (src/fits.js): the neighbours' doors through a room's walls (sharedOpenings), the free boxes
   along a wall (freeRuns), whether a piece goes through a door (passesOpening), what a piece is for (FIND_ROLES) and the search over
   the catalogue (findProducts), on New home's starters and the built-in catalogues. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logic } from './logic-vm.mjs';

const L = logic();
L.shops();
const [makeHome, TEMPLATES, sharedOpenings, freeRuns, runRect, blockersOf, passesOpening, FIND_ROLES, pieceRole, findProducts, searchText,
  mattressOf, furnFam, allProducts, cleanHome, wallFrame, alongWall, placeable, WALL_IDS] = ['makeHome', 'TEMPLATES', 'sharedOpenings', 'freeRuns',
  'runRect', 'blockersOf', 'passesOpening', 'FIND_ROLES', 'pieceRole', 'findProducts', 'searchText', 'mattressOf', 'furnFam', 'allProducts',
  'cleanHome', 'wallFrame', 'alongWall', 'placeable', 'WALL_IDS'].map(L.get);
const pool = allProducts();
const flat = () => makeHome('flat', 'Test', 3.6, 4.2, 2.6);
const starters = () => Object.keys(TEMPLATES).map(key => { const [w, l, h] = TEMPLATES[key].size || [3.6, 4.2, 2.6]; return [key, makeHome(key, 'Test', w, l, h)]; });
// an opening's middle on the home's plan
const mid = (r, o) => { const f = wallFrame(r, o.wall), u = o.off + o.w / 2; return [f.x + f.ux * u, f.z + f.uz * u]; };
const E = 0.001;
const plain = (v) => JSON.parse(JSON.stringify(v));          // the vm's arrays and objects, as this side's (deepEqual checks prototypes)
const meet = (a, b) => a.x0 < b.x1 - E && b.x0 < a.x1 - E && a.z0 < b.z1 - E && b.z0 < a.z1 - E;

test('sharedOpenings: the hall sees the four doors the flat’s rooms keep, each where the room has it; no room sees a door twice', () => {
  const h = flat(), hall = h.rooms.find(r => r.name === 'Hall'), seen = sharedOpenings(h, hall);
  assert.equal(seen.filter(o => o.kind === 'door').length, 4);
  for (const name of ['Living room', 'Kitchen', 'Bedroom', 'Nursery']) {
    const r = h.rooms.find(x => x.name === name), d = r.openings.find(o => o.kind === 'door'), [x, z] = mid(r, d);
    const o = seen.find(s => s.from === r.id);
    assert.ok(o, `the hall sees ${name}’s door`);
    const [x2, z2] = mid(hall, o);
    assert.ok(Math.hypot(x - x2, z - z2) < 0.11, `${name}’s door is in the same place from the hall (${x.toFixed(2)}, ${z.toFixed(2)} and ${x2.toFixed(2)}, ${z2.toFixed(2)}; walls 10 cm apart)`);
    assert.ok(Math.abs(o.w - d.w) < 0.001, 'the whole door');
    assert.deepEqual(plain(sharedOpenings(h, r).filter(s => s.kind === 'door')), [], `${name} keeps its own door, so sees none through its walls`);
  }
});

test('sharedOpenings: a home of one room has no neighbours, and radiators never go through', () => {
  const h = makeHome('nursery', 'Test', 3, 3.8, 2.65);
  assert.deepEqual(plain(sharedOpenings(h, h.rooms[0])), []);
  const two = cleanHome({ rooms: [{ id: 'a', w: 3, l: 3, h: 2.5, x: 0, z: 0, openings: [{ kind: 'radiator', wall: 'right', off: 1, w: 0.8, h: 0.6, y: 0.1 }] }, { id: 'b', w: 3, l: 3, h: 2.5, x: 3.1, z: 0 }] });
  assert.deepEqual(plain(sharedOpenings(two, two.rooms[1])), []);
});

test('blockersOf: a piece in the hall in front of the bedroom’s door meets that door’s way (Fill the gap and placing see it)', () => {
  const h = flat(), hall = h.rooms.find(r => r.name === 'Hall'), o = sharedOpenings(h, hall).find(s => s.from === h.rooms.find(r => r.name === 'Bedroom').id);
  const [a, b] = alongWall(hall, o), sq = blockersOf(h, hall, []).find(x => Math.abs(x.z0 - a) < 0.001 && Math.abs(x.z1 - b) < 0.001);
  assert.ok(sq, 'its way is a blocker in the hall');
  assert.ok(Math.abs((sq.x1 - sq.x0) - o.w) < 0.001, 'as deep as the door is wide');
  assert.equal(blockersOf(undefined, hall, []).filter(x => Math.abs(x.z0 - a) < 0.001).length, 0, 'without the home, the hall can’t know');
});

test('freeRuns: every free box on every wall of every starter keeps clear of furniture, doors’ ways and radiators, and stays under any sill it overlaps', () => {
  const bad = [];
  for (const [key, h] of starters()) for (const r of h.rooms) {
    const obs = blockersOf(h, r, r.items);
    for (const wid of WALL_IDS) for (const run of freeRuns(h, r, wid)) {
      const box = runRect(r, run);
      for (const b of obs) if (meet(box, b)) bad.push(`${key} / ${r.name} / ${wid} ${run.u0}–${run.u1} × ${run.dMax} meets ${[b.x0, b.x1, b.z0, b.z1].map(v => v.toFixed(2)).join(' ')}`);
      for (const o of r.openings) if (o.wall === wid && o.kind === 'window' && o.y > 0.05 && o.off < run.u1 - E && o.off + o.w > run.u0 + E && run.hMax > o.y + E) bad.push(`${key} / ${r.name} / ${wid}: ${run.hMax} over a sill at ${o.y}`);
      if (run.u1 - run.u0 < 0.05 - E || run.dMax < 0.05 - E) bad.push(`${key} / ${r.name} / ${wid}: a sliver ${run.u1 - run.u0} × ${run.dMax}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('freeRuns: a door near a corner leaves a shallow box by it and a deep one beside; a window a box under its sill and one each side to the ceiling', () => {
  const h = cleanHome({ rooms: [{ w: 4, l: 3, h: 2.5, x: 0, z: 0, openings: [{ kind: 'door', wall: 'left', off: 3 - 0.82 - 0.3, w: 0.82, h: 2.03 }] }] }), r = h.rooms[0];
  const back = plain(freeRuns(h, r, 'back').map(b => [b.u0, b.u1, b.dMax, b.hMax]));
  assert.deepEqual(back, [[0, 4, 0.3, 2.5], [0.82, 4, 3, 2.5]]);
  const w = cleanHome({ rooms: [{ w: 4, l: 3, h: 2.5, x: 0, z: 0, openings: [{ kind: 'window', wall: 'back', off: 1.4, w: 1.2, h: 1.2, y: 0.9 }] }] });
  assert.deepEqual(plain(freeRuns(w, w.rooms[0], 'back').map(b => [b.u0, b.u1, b.dMax, b.hMax])), [[0, 1.4, 3, 2.5], [0, 4, 3, 0.9], [2.6, 4, 3, 2.5]]);
});

test('freeRuns: a door takes its stretch of its own wall, and a piece against a wall takes its width there', () => {
  const h = makeHome('bedroom', 'Test', 3.6, 4.2, 2.6), r = h.rooms[0], d = r.openings.find(o => o.kind === 'door');
  for (const run of freeRuns(h, r, d.wall)) assert.ok(run.u1 <= d.off + E || run.u0 >= d.off + d.w - E, `${run.u0}–${run.u1} is clear of the door at ${d.off}–${d.off + d.w}`);
  const bed = r.items.find(i => i.p.kind === 'bed');
  for (const run of freeRuns(h, r, 'back')) assert.ok(run.u1 <= bed.x - bed.p.w / 2 + r.w / 2 + E || run.u0 >= bed.x + bed.p.w / 2 + r.w / 2 - E, 'nothing behind the bed’s head');
});

test('passesOpening: a 220 × 90 × 80 cm sofa goes through an 82 × 203 cm door on its back; a 220 × 100 × 85 cm one doesn’t, by 3 cm', () => {
  const door = { w: 0.82, h: 2.03 };
  const a = passesOpening({ w: 2.2, d: 0.9, h: 0.8 }, door);
  assert.equal(a.ok, true);
  assert.deepEqual([a.across, a.up, a.along], [0.8, 0.9, 2.2]);
  const b = passesOpening({ w: 2.2, d: 1.0, h: 0.85 }, door);
  assert.equal(b.ok, false);
  assert.equal(b.across, 0.85);
  assert.ok(Math.abs(b.spareW + 0.03) < 1e-9);
});

test('FIND_ROLES: every role has a product in the catalogue, and every piece of furniture takes one', () => {
  const placed = pool.filter(p => placeable(p) && p.kind !== 'space');
  for (const role of FIND_ROLES) assert.ok(placed.some(p => pieceRole(p) === role.id), `${role.id} has a product`);
  assert.deepEqual(plain(placed.filter(p => !pieceRole(p)).map(p => p.name)), []);
  const of = (name) => pieceRole(pool.find(p => p.name === name));
  assert.equal(of('KNARREVIK mesita de noche, negro'), 'bedside');
  assert.equal(of('SUNDVIK cómoda con cambiador, blanco'), 'changing-table');
  assert.equal(of('MALM tocador, blanco'), 'dressing-table');
  assert.equal(of('POÄNG sillón, chapa abedul/Knisa beige claro'), 'armchair');
  assert.equal(of('BRIMNES mueble TV, blanco'), 'tv');
  assert.equal(of('FJÄLLBO mueble TV, negro'), 'tv');
  assert.equal(of('MARKUS silla de trabajo, Vissle gris oscuro'), 'desk-chair');
  assert.equal(of('HEMNES estructura diván con 3 cajones, blanco'), 'day-bed');
  assert.equal(of('Bedside table'), 'bedside');
});

test('searchText: accents and case don’t matter, so “comoda” finds a cómoda', () => {
  assert.equal(searchText('Cómoda ÄLSKVÄRD Salón'), 'comoda alskvard salon');
  const r = findProducts(pool, { words: 'comoda', n: 6 });
  assert.ok(r.total > 5 && r.items.every(i => searchText(i.p.name).includes('comoda')));
});

test('findProducts: words match as the search boxes match them, so an English colour finds IKEA España\'s Spanish names, best first; among looks through what it\'s given, in its order', () => {
  // no chest is named white, but the white ones answer "white": their own colour first, then those that come in white
  assert.ok(!pool.some(p => pieceRole(p) === 'chest' && searchText(p.name).includes('white')));
  const white = findProducts(pool, { role: 'chest', words: 'white', n: 6 });
  assert.ok(white.total >= 6 && white.items.every(i => furnFam(i.p) === 'white'), plain(white.items.map(i => i.p.name)).join(', '));
  // among: only those, in their order, through the same filters
  const sofas = pool.filter(p => pieceRole(p) === 'sofa' && p.shop !== 'Kobo basics').slice(0, 5).reverse();      // basics come only when asked
  assert.deepEqual(plain(findProducts(pool, { role: 'sofa', among: sofas }).items.map(i => i.p.ref)), plain(sofas.map(p => p.ref)));
  assert.equal(findProducts(pool, { role: 'bed', among: sofas }).matched, 0);
});

test('findProducts: what it gives is that role, colour and price, fits the space back to the wall, fullest first, and never the same article twice', () => {
  const space = { w: 2.2, d: 1.0, h: 2.6, wall: true };
  const r = findProducts(pool, { role: 'sofa', colour: 'grey', maxPrice: 600, space });
  assert.ok(r.items.length > 2);
  for (const { p, turned, spare } of r.items) {
    assert.equal(pieceRole(p), 'sofa'); assert.equal(furnFam(p), 'grey'); assert.ok(p.price <= 600);
    assert.equal(turned, false); assert.ok(p.w <= space.w + E && p.d <= space.d + E && spare.w >= -E);
  }
  const fills = plain(r.items.map(i => i.p.w * i.p.d * i.p.h));
  assert.deepEqual(fills, [...fills].sort((a, b) => b - a));
  const keys = r.items.map(i => i.p.variant || i.p.id);
  assert.equal(new Set(keys).size, keys.length);
  const cheap = plain(findProducts(pool, { role: 'bedside', sort: 'price' }).items.map(i => i.p.price));
  assert.deepEqual(cheap, [...cheap].sort((a, b) => a - b));
});

test('findProducts: Kobo’s basics only when asked, a mattress width as its shop gives it, and a space nothing fits gives the three nearest with by how much', () => {
  assert.ok(findProducts(pool, { kind: 'dresser', n: 6 }).items.every(i => i.p.shop !== 'Kobo basics'));
  assert.ok(findProducts(pool, { role: 'chest', basics: true, words: 'chest of drawers' }).items.some(i => i.p.shop === 'Kobo basics'));
  const beds = findProducts(pool, { role: 'bed', mattress: 160, n: 6 });
  assert.ok(beds.items.length && beds.items.every(i => mattressOf(i.p).w === 160));
  const none = findProducts(pool, { role: 'wardrobe', space: { w: 0.5, d: 0.3, h: 1.2, wall: true } });
  assert.equal(none.items.length, 0);
  assert.equal(none.near.length, 3);
  for (const n of none.near) assert.ok(n.over.w > 0 || n.over.d > 0 || n.over.h > 0);
  const misses = plain(none.near.map(n => n.over.w + n.over.d + n.over.h));
  assert.deepEqual(misses, [...misses].sort((a, b) => a - b));
});

test('findProducts: with several spaces (a stretch of wall and its parts) each piece is measured in the one it fills fullest, and says which', () => {
  const long = { w: 4.4, d: 0.3, h: 2.6, wall: true }, deep = { w: 4.09, d: 1.65, h: 2.6, wall: true }, deeper = { w: 3.425, d: 1.69, h: 2.6, wall: true };
  assert.equal(findProducts(pool, { role: 'sofa', space: long }).items.length, 0, 'no sofa is 30 cm deep');
  const both = findProducts(pool, { role: 'sofa', spaces: [long, deep, deeper], n: 6 }), alone = findProducts(pool, { role: 'sofa', space: deeper, n: 6 });
  assert.ok(both.items.length > 0);
  assert.ok(both.total >= alone.total, 'the parts together hold at least what one of them does');
  for (const x of both.items) {
    const box = [long, deep, deeper][x.box];
    assert.ok(x.p.w <= box.w + E && x.p.d <= box.d + E && x.p.h <= box.h + E, `${x.p.name} fits the box it names`);
    // the fullest of the boxes it fits: a box it fits that it fills more would have been chosen
    for (const b of [long, deep, deeper]) if (x.p.w <= b.w + E && x.p.d <= b.d + E) assert.ok(b.w * b.d >= box.w * box.d - E, `${x.p.name}: the tightest box`);
  }
  assert.ok(findProducts(pool, { role: 'sofa', space: deep }).items.every(x => x.box === 0), 'one space is box 0');
});

/* The search boxes' keywords (keywordSearch): each word on its own, with what Kobo knows a product is in English. Until 14 December
   2026 the boxes matched the whole query as one piece of text, so "white chest of drawers" found none of IKEA España's (Spanish
   names) and "sofa gris" no "sofá …, beis/gris". */
const [keywordSearch] = ['keywordSearch'].map(L.get);
const names = (q) => keywordSearch(pool, q).map(p => p.ref + '|' + (p.variant || ''));
const hasFam = (p, fam) => furnFam(p) === fam || (p.variants || []).some(v => /^#[0-9a-f]{6}$/i.test(v.color || '') && furnFam({ color: v.color }) === fam);

test('keywordSearch: “white chest of drawers” finds dressers white or coming in white: chests of drawers before any other dresser, white ones first', () => {
  const hits = keywordSearch(pool, 'white chest of drawers'), chest = (p) => pieceRole(p) === 'chest';
  assert.ok(hits.filter(p => p.shop === 'IKEA España').length >= 10, `IKEA’s, by their Spanish names (${hits.length})`);
  assert.ok(hits.every(p => p.kind === 'dresser' && hasFam(p, 'white')));
  const other = hits.findIndex(p => !chest(p)), white = hits.filter(p => chest(p) && furnFam(p) === 'white').length;
  assert.ok(other >= 10 && hits.slice(other).every(p => !chest(p)), 'a bedside table or a TV bench, also a dresser (called Chest of drawers), after every chest');
  assert.ok(white > 0 && hits.slice(0, white).every(p => chest(p) && furnFam(p) === 'white'), 'white ones before those that only come in white');
});

test('keywordSearch: “sofa gris” finds KIVIK in its beige and grey cover; “green sofa” only sofas that are green or come in green, a green one first', () => {
  const gris = keywordSearch(pool, 'sofa gris');
  assert.ok(gris.some(p => p.name === 'KIVIK sofá de 3 plazas, Tibbleby beis/gris'));
  assert.ok(gris.every(p => p.kind === 'sofa'));
  const green = keywordSearch(pool, 'green sofa');
  assert.ok(green.length >= 3 && green.every(p => p.kind === 'sofa' && hasFam(p, 'green')));
  assert.equal(furnFam(green[0]), 'green');
});

test('keywordSearch: a name comes first (“kallax”), and a word inside a name still finds it (“lax”), as the boxes always matched', () => {
  const kallax = keywordSearch(pool, 'kallax');
  assert.ok(kallax.length >= 5 && kallax.every(p => /^KALLAX\b/.test(p.name)));
  const lax = new Set(names('lax'));
  assert.ok(kallax.every(p => lax.has(p.ref + '|' + (p.variant || ''))));
  const blanco = keywordSearch(pool, 'blanco').map(p => searchText(p.name).includes('blanco'));
  assert.ok(blanco.indexOf(false) > blanco.lastIndexOf(true), 'every product named blanco before one that only comes in Blanco');
});

test('keywordSearch: accents, plurals, little words and letters beside numbers don’t matter', () => {
  assert.deepEqual(names('cómodas'), names('comoda'));
  assert.deepEqual(names('drawers'), names('drawer'));
  assert.deepEqual(names('mesita de noche'), names('MESITA NOCHE'));
  assert.deepEqual(names('ral7016'), names('RAL 7016'));
  assert.deepEqual(names('140x200'), names('140 x 200'));
  const sillon = pool.filter(p => searchText(p.name).includes('sillon')).map(p => p.ref), sillones = new Set(keywordSearch(pool, 'sillones').map(p => p.ref));
  assert.ok(sillon.length > 2 && sillon.every(r => sillones.has(r)), 'sillones finds every sillón');
  const beds = keywordSearch(pool, '140x200');
  assert.ok(beds.length >= 5 && beds.every(p => p.kind === 'bed' && /140\s*[x×]\s*200/.test(`${p.name} ${p.about}`)), 'a size as the shop gives it');
  assert.ok(keywordSearch(pool, 'de').length > 0, 'a little word alone is still searched');
});

test('keywordSearch: every product the boxes found by a word of its name, it finds too (each word of three letters or more in the catalogue)', () => {
  const words = new Set();
  for (const p of pool) for (const w of searchText(p.name).split(/[^\p{L}\p{N}]+/u)) if (w.length >= 3) words.add(w);
  const missed = [];
  for (const w of words) {
    const found = new Set(keywordSearch(pool, w));
    for (const p of pool) if (searchText(p.name).includes(w) && !found.has(p)) missed.push(`${w}: ${p.name}`);
  }
  assert.ok(words.size > 1000);
  assert.deepEqual(missed, []);
});

test('keywordSearch: with no words, a copy of the list in its own order', () => {
  const some = pool.slice(0, 50), out = keywordSearch(some, '  ');
  assert.notEqual(out, some);
  assert.deepEqual(out.map(p => p.ref), some.map(p => p.ref));
});

/* Search by meaning joins the keywords (meaningHits, searchBlend; the hook is useSearch in ui/parts.jsx). */
const [meaningHits, searchBlend] = ['meaningHits', 'searchBlend'].map(L.get);
test('meaningHits: an answer\'s refs as the pool\'s own products, nearest first; what the pool hasn\'t got and anything misshapen left out', () => {
  const some = pool.slice(0, 5), [a, b, c] = some;
  const got = meaningHits(some, [[b.ref, 0.61], ['shop:nowhere:x', 0.6], [a.ref, 0.52], [c.ref, 'high'], [c.ref], 'shop:x:y', null, [a.ref, Infinity]]);
  assert.deepEqual(got.map(([p, s]) => [p.ref, s]), [[b.ref, 0.61], [a.ref, 0.52]]);
  assert.equal(got[0][0], b, 'the pool\'s own object, its variant and all');
  for (const bad of [undefined, null, {}, 'x', []]) assert.deepEqual([...meaningHits(some, bad)], []);
});
test('searchBlend (what ships until the owner writes theirs): the keyword hits as they were, then what only the meaning found, each once', () => {
  const [a, b, c, d, e] = pool, refs = (xs) => [...xs].map(p => p.ref);   // the vm's arrays, copied
  const out = searchBlend([c, a, b], [[d, 0.7], [a, 0.65], [e, 0.4], [d, 0.3]]);
  assert.deepEqual(refs(out), [c, a, b, d, e].map(p => p.ref));
  assert.deepEqual(refs(searchBlend([], [[e, 0.5], [d, 0.4]])), [e, d].map(p => p.ref), 'nothing by keywords: the meaning alone');
  assert.deepEqual(refs(searchBlend([b, a], [])), [b, a].map(p => p.ref));
});
