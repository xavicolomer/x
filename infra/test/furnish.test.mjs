/* Furnish (src/furnish.js): the walkway check (reachCheck), the owner's rules' defaults (clearFor, mayFront), and rooms furnished
   with the built-in catalogues on New home's starters and the example flat, each layout checked here with plain geometry, not the
   search's own: inside the room, nothing on anything else, the doors' swings and radiators clear, a window only behind something
   lower than its sill, and a way WALKWAY wide from the door to every new piece. Also the same layout every time, the budget, locked
   pieces, made pieces, and Ask Kobo's furnish: new looks, the one open untouched, six at most. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logic } from './logic-vm.mjs';

const L = logic();
L.shops();
const [makeHome, TEMPLATES, furnishRoom, furnishLook, reachCheck, furnishCtx, furnishEntry, clearFor, mayFront, WALKWAY, allProducts, roomOpenings,
  openingRect, isWay, fp, pieceRole, designChecks, designCtx, homeFacts, askClean, ASK_RUN, PAINT_GUESS, MAX_LOOKS, addLook, lookHome, askKobo, S, pieceDesign,
  furnishReach, fromWall, ROT_WALL, furnishList, furnishPick, furnishSpendPick, FURNISH_K, FURNISH_STEP] =
  ['makeHome', 'TEMPLATES', 'furnishRoom', 'furnishLook', 'reachCheck', 'furnishCtx', 'furnishEntry', 'clearFor', 'mayFront', 'WALKWAY', 'allProducts',
    'roomOpenings', 'openingRect', 'isWay', 'fp', 'pieceRole', 'designChecks', 'designCtx', 'homeFacts', 'askClean', 'ASK_RUN', 'PAINT_GUESS', 'MAX_LOOKS',
    'addLook', 'lookHome', 'askKobo', 'S', 'pieceDesign', 'furnishReach', 'fromWall', 'ROT_WALL', 'furnishList', 'furnishPick', 'furnishSpendPick', 'FURNISH_K',
    'FURNISH_STEP'].map(L.get);
const pool = allProducts();
const E = 0.001;
const plain = (v) => JSON.parse(JSON.stringify(v));
const meet = (a, b) => a.x0 < b.x1 - E && b.x0 < a.x1 - E && a.z0 < b.z1 - E && b.z0 < a.z1 - E;
const box = (it) => { const f = fp(it); return { x0: it.x - f.w / 2, x1: it.x + f.w / 2, z0: it.z - f.d / 2, z1: it.z + f.d / 2 }; };
const solid = (it) => it.p.kind !== 'rug' && it.p.kind !== 'space';
const flat = () => makeHome('flat', 'Test', 3.6, 4.2, 2.6);
const starter = (key) => { const [w, l, h] = TEMPLATES[key].size || [3.6, 4.2, 2.6]; return makeHome(key, 'Test', w, l, h); };

// what each kind of room is asked for, as the model would ask
const ASKED = {
  bedroom: [{ role: 'bed', sleeps: 2 }, { role: 'bedside' }, { role: 'wardrobe' }, { role: 'desk' }, { role: 'desk-chair' }, { role: 'rug' }, { role: 'lamp' }],
  nursery: [{ role: 'cot' }, { role: 'changing-table' }, { role: 'wardrobe' }, { role: 'armchair' }, { role: 'bookcase', make: true }, { role: 'rug' }],
  living: [{ role: 'sofa' }, { role: 'coffee-table' }, { role: 'tv' }, { role: 'bookcase' }, { role: 'armchair' }, { role: 'rug' }, { role: 'plant' }],
  kitchen: [{ role: 'table' }, { role: 'chair', count: 2 }],
  hall: [{ role: 'shoes' }, { role: 'plant' }],
};
const kindOf = (r) => (/bed/i.test(r.name) ? 'bedroom' : /nursery/i.test(r.name) ? 'nursery' : /kitchen/i.test(r.name) ? 'kitchen' : /hall/i.test(r.name) ? 'hall' : 'living');

/* A layout as a person would check it with a tape: every new piece inside the room and on nothing else (rugs under things are
   fine), off the doors' swings, radiators and floor windows, behind a window only when lower than its sill, its room to be used
   clear of everything solid, and a way WALKWAY wide from the first door to it. */
function checkLayout(h, r, res, label) {
  const ops = roomOpenings(h, r), fixed = ops.filter(o => o.kind !== 'window' || isWay(o)).map(o => openingRect(r, o));
  const kept = new Set(res.items.slice(0, res.kept).map(it => it.id)), news = res.items.filter(it => !kept.has(it.id));
  assert.equal(news.length, res.placed.length, `${label}: one new item a placed piece`);
  for (const it of news) {
    const b = box(it), name = `${label}: ${it.p.name}`;
    assert.ok(b.x0 >= -r.w / 2 - E && b.x1 <= r.w / 2 + E && b.z0 >= -r.l / 2 - E && b.z1 <= r.l / 2 + E, `${name} is inside the room`);
    assert.ok(it.p.h <= r.h + E, `${name} is under the ceiling`);
    for (const f of fixed) assert.ok(!meet(b, f), `${name} keeps off a door's swing, a radiator and a floor window`);
    if (!solid(it)) continue;
    for (const o of res.items) if (o !== it && solid(o)) assert.ok(!meet(b, box(o)), `${name} stands on nothing else (${o.p.name})`);
    for (const o of ops.filter(x => x.kind === 'window' && !isWay(x))) {
      const strip = openingRect(r, { ...o, kind: 'door', w: o.w });               // the window's width, out from its wall
      const front = { ...strip, ...(o.wall === 'back' ? { z1: strip.z0 + 0.05 } : o.wall === 'front' ? { z0: strip.z1 - 0.05 } : o.wall === 'left' ? { x1: strip.x0 + 0.05 } : { x0: strip.x1 - 0.05 }) };
      if (meet(b, front)) assert.ok(it.p.h <= o.y + E, `${name} stands in front of a window only when lower than its sill`);
    }
  }
  // each new piece's room to be used: clear of solid pieces (a chair may stand in it), and reachable from the door
  const ctx = furnishCtx(h, r), ents = res.items.map(it => furnishEntry(r, it, pieceRole(it.p) || it.p.kind));
  const solids = ents.filter(e => e.solid && !e.seat).map(e => e.box), targets = [];
  ents.forEach((e, i) => {
    const it = res.items[i];
    if (kept.has(it.id) || !e.zones) return;
    const clear = (z) => z.x0 >= -r.w / 2 - E && z.x1 <= r.w / 2 + E && z.z0 >= -r.l / 2 - E && z.z1 <= r.l / 2 + E && !ents.some(o => o !== e && o.solid && !o.seat && meet(z, o.box));
    assert.ok(e.zones.all.every(clear), `${label}: ${it.p.name} has the room in front it needs`);
    assert.ok(e.zones.sides.filter(clear).length >= e.zones.need, `${label}: ${it.p.name} has the room beside it it needs`);
    targets.push({ key: it.p.name, rects: [...e.zones.all, ...e.zones.sides] });
  });
  assert.deepEqual(plain(reachCheck(r, [...solids, ...ctx.heat], ctx.starts, targets)), [], `${label}: a way ${WALKWAY} m wide leads to every new piece and door`);
}

test('reachCheck: a gap of exactly the walkway passes and one a centimetre narrower doesn’t; a closed room is reached by nothing', () => {
  const r = { w: 3, l: 4 }, door = { key: 'door', rect: { x0: -0.4, x1: 0.4, z0: 1.2, z1: 2 } }, far = { key: 'far', rects: [{ x0: -0.2, x1: 0.2, z0: -1.8, z1: -1.4 }] };
  const wall = (gap) => [{ x0: -1.5, x1: -gap / 2, z0: -0.1, z1: 0.1 }, { x0: gap / 2, x1: 1.5, z0: -0.1, z1: 0.1 }];
  assert.deepEqual(plain(reachCheck(r, wall(WALKWAY), [door], [far])), []);
  assert.deepEqual(plain(reachCheck(r, wall(WALKWAY - 0.01), [door], [far])), ['far']);
  // the gap at the side, against the wall
  assert.deepEqual(plain(reachCheck(r, [{ x0: -1.5 + WALKWAY, x1: 1.5, z0: -0.1, z1: 0.1 }], [door], [far])), []);
  // a second door behind the wall is a target too
  const back = { key: 'back', rect: { x0: -0.4, x1: 0.4, z0: -2, z1: -1.2 } };
  assert.deepEqual(plain(reachCheck(r, wall(0.2), [door, back], [])), ['back']);
  assert.deepEqual(plain(reachCheck(r, wall(0.2), [], [far])), [], 'no door: nothing to check from');
  // a room narrower than the walkway reaches nothing
  assert.deepEqual(plain(reachCheck({ w: 0.7, l: 4 }, [], [{ key: 'd', rect: { x0: -0.35, x1: 0.35, z0: 1.5, z1: 2 } }], [far])), ['far']);
});

test('reachCheck: an armchair facing a sofa across a coffee table is got into from the end of the gap in front of it', () => {
  // the flat's living room as it was: the table's corner meets the armchair's leg room, open only at its end, where a walker comes up to it
  const r = { w: 3, l: 4 }, door = { key: 'door', rect: { x0: -0.4, x1: 0.4, z0: 1.2, z1: 2 } };
  const chair = { x0: 0.2, x1: 1, z0: -1.8, z1: -1 }, table = { x0: -0.8, x1: -0.25, z0: -1.1, z1: -0.2 };
  const legRoom = { key: 'chair', rects: [{ x0: -0.25, x1: 0.2, z0: -1.8, z1: -1 }] };
  assert.deepEqual(plain(reachCheck(r, [chair, table], [door], [legRoom])), []);
  // the end closed too (the table as long as the chair is deep, and past it): nobody gets in
  assert.deepEqual(plain(reachCheck(r, [chair, { ...table, z0: -1.9, z1: -0.2 }, { x0: -0.25, x1: 1, z0: -1.05, z1: -0.9 }], [door], [legRoom])), ['chair']);
});

test('furnishReach: a window is reached over anything lower than its sill standing in front of it, never through a piece taller', () => {
  const h = starter('bedroom'), r = h.rooms[0], ctx = furnishCtx(h, r);
  const w = ctx.wins[0], o = w.o, bed = r.items.find(it => it.p.kind === 'bed');
  assert.ok(w && bed, 'the starter bedroom has a window and a bed');
  r.items = [bed];
  const chest = (ht) => {
    const p = { id: 'c', kind: 'dresser', name: 'Chest', w: Math.min(o.w + 0.4, 1.6), d: 0.45, h: ht }, u0 = Math.max(0, o.off - 0.2);
    const b = fromWall(r, o.wall, u0, u0 + p.w, 0, p.d);
    return furnishEntry(r, { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, rot: ROT_WALL.indexOf(o.wall), p }, 'chest', { key: 'c', guard: true });
  };
  const ents = [furnishEntry(r, bed, 'bed', { key: 'bed' })];
  const low = chest(o.y - 0.05), solids = [...ents, low].filter(e => e.solid).map(e => e.box);
  assert.deepEqual(plain(reachCheck(r, solids, ctx.starts, ctx.winTargets)), ['win:0'], 'the strip at the window itself is behind the chest');
  assert.deepEqual(plain(furnishReach(ctx, [...ents, low]).win), [], 'reached from the chest’s front');
  assert.deepEqual(plain(furnishReach(ctx, [...ents, chest(o.y + 0.3)]).win), ['win:0'], 'a piece over the sill isn’t reached over');
});

test('furnishRoom: a piece asked for again stays when nothing new of its role went in', () => {
  const h = flat(), r = h.rooms.find(x => x.name === 'Nursery'), ward = r.items.find(it => pieceRole(it.p) === 'wardrobe');
  const res = furnishRoom(h, r, [{ role: 'wardrobe', maxPrice: 1 }, { role: 'rug' }], pool, { keep: 'all' });
  assert.ok(res.missed.some(m => m.role === 'wardrobe'), 'no wardrobe for €1');
  assert.ok(res.items.slice(0, res.kept).some(it => it.id === ward.id), 'the old wardrobe stays');
  assert.ok(!res.removed.some(it => it.id === ward.id));
  // keep none clears the room: what wasn't replaced goes all the same
  assert.ok(!furnishRoom(h, r, [{ role: 'wardrobe', maxPrice: 1 }], pool, { keep: 'none' }).items.some(it => it.id === ward.id));
});

test('furnishRoom, inPlace: what takes another’s place stands where it stood, is never the same product again, and “small” is smaller than it, “large” bigger', () => {
  const h = flat(), id = (p) => `${p.ref || p.id}|${p.variant || ''}`, roles = (r) => r.items.map(it => pieceRole(it.p));
  let swaps = 0, there = 0;
  for (const r of h.rooms) {
    r.items = furnishRoom(h, r, ASKED[kindOf(r)], pool, { keep: 'none' }).items;
    for (const old of r.items.slice()) for (const how of [{}, { size: 'small' }, { size: 'large' }]) {
      const role = pieceRole(old.p), name = `${r.name}: ${old.p.name} for another ${JSON.stringify(how)}`;
      if (roles(r).filter(x => x === role).length !== 1) continue;                       // one of two bedside tables: which one isn't said
      const res = furnishRoom(h, r, [{ role, ...how }], pool, { keep: 'all', inPlace: true }), y = res.placed[0];
      checkLayout(h, r, res, name);
      assert.deepEqual(plain(res.items.filter(it => it.id !== old.id && (!y || it.id !== y.item.id)).map(it => [it.id, it.x, it.z, it.rot])), plain(r.items.filter(it => it !== old).map(it => [it.id, it.x, it.z, it.rot])), `${name}: the rest stays`);
      if (!y) { assert.ok(res.items.some(it => it.id === old.id), `${name}: nothing else, so the old one stays`); continue; }
      swaps++;
      assert.notEqual(id(y.p), id(old.p), `${name}: another product`);
      if (how.size === 'small') assert.ok(y.p.w < old.p.w - 0.04 || (y.p.w <= old.p.w + E && (y.p.d < old.p.d - 0.04 || y.p.h < old.p.h - 0.04)), `${name}: ${y.p.name} is smaller`);
      if (how.size === 'large') assert.ok(old.p.w < y.p.w - 0.04 || (old.p.w <= y.p.w + E && (old.p.d < y.p.d - 0.04 || old.p.h < y.p.h - 0.04)), `${name}: ${y.p.name} is bigger`);
      if (y.how.kind !== 'was') {
        assert.equal(y.how.moved, true, `${name}: it went somewhere else, and that’s said`);
        const stays = (p) => { const [o] = furnishRoom(h, r, [{ role, ...how }], [p], { keep: 'all', inPlace: true }).placed; return !!o && o.how.kind === 'was'; };
        assert.deepEqual(plain(furnishList(pool, { role, ...how }, r).filter(p => id(p) !== id(old.p) && stays(p)).map(p => p.name)), [], `${name}: only because none of them could stand there`);
        continue;
      }
      there++;
      if (role !== 'rug') assert.equal(y.item.rot, old.rot, `${name}: facing the same way`);
      assert.ok(Math.hypot(y.item.x - old.x, y.item.z - old.z) <= 0.6 + (Math.abs(y.p.w - old.p.w) + Math.abs(y.p.d - old.p.d)) / 2 + E, `${name}: where the old one stood`);
    }
  }
  assert.ok(there >= 40, `${there} of ${swaps} where the old one stood`);
  // the smallest there is stays, with the reason; several ideas each find their own layout, so nothing is held to a place
  const r = h.rooms.find(x => x.name === 'Living room'), tiny = furnishList(pool, { role: 'sofa' }, r).reduce((m, p) => (p.w * p.d < m.w * m.d ? p : m));
  r.items = furnishRoom(h, r, [{ role: 'sofa' }], [tiny], { keep: 'none' }).items;
  const less = furnishRoom(h, r, [{ role: 'sofa', size: 'small' }], pool, { keep: 'all', inPlace: true });
  assert.deepEqual([less.placed.length, less.missed[0].why, less.items[0].id], [0, 'other', r.items[0].id]);
  assert.equal(furnishRoom(h, r, [{ role: 'sofa' }], pool, { keep: 'all' }).placed[0].how.kind, 'wall');
});

test('clearFor and mayFront: AD M’s 750 mm for a double bed’s foot and one side, 600 mm of bedside zone; IKEA’s 45 cm before a sofa; nothing in front of a radiator', () => {
  const double = { kind: 'bed', name: 'Cama 160x200', w: 1.68, d: 2.1, h: 0.9 }, single = { kind: 'bed', name: 'Cama 90x200', w: 0.98, d: 2, h: 0.9 };
  assert.deepEqual(plain(clearFor('bed', double)), { front: 0.75, side: 0.75, sides: 1, sideFrom: 0.6 });
  assert.deepEqual(plain(clearFor('bed', single)), { front: 0, side: 0.75, sides: 1, sideFrom: 0.6 });
  assert.deepEqual(plain(clearFor('sofa', {})), { front: 0.45 });
  assert.deepEqual(plain(clearFor('wardrobe', {})), { front: WALKWAY });
  assert.deepEqual(plain(clearFor('chair', {})), {});
  assert.deepEqual(plain(clearFor('bedside', {})), {});
  const win = { kind: 'window', y: 0.9, h: 1.2 }, low = { h: 0.85 }, tall = { h: 1.8 };
  assert.equal(mayFront(low, win), true);
  assert.equal(mayFront(tall, win), false);
  assert.equal(mayFront(low, { kind: 'radiator', y: 0.12 }), false);
  assert.equal(mayFront(low, { kind: 'window', y: 0, h: 2.1 }), false, 'a window to the floor is a way through');
});

test('furnishRoom: every starter room furnished as asked passes the tape: inside, on nothing, doors and radiators clear, a way to everything', () => {
  for (const key of Object.keys(TEMPLATES)) {
    const h = starter(key);
    for (const r of h.rooms) {
      const asked = ASKED[kindOf(r)];
      for (const keep of ['none', 'all']) {
        const res = furnishRoom(h, r, asked, pool, { keep });
        checkLayout(h, r, res, `${key} / ${r.name} (keep ${keep})`);
        if (keep === 'none') assert.ok(res.placed.length >= Math.min(2, asked.length), `${key} / ${r.name}: places something (${res.missed.map(m => `${m.role} ${m.why}`).join(', ')})`);
      }
    }
  }
});

test('furnishRoom: a bedroom for two: the double bed centred on a wall with no door, both sides free, a bedside table touching each side', () => {
  const h = starter('bedroom'), r = h.rooms[0], res = furnishRoom(h, r, ASKED.bedroom, pool, { keep: 'none' });
  assert.deepEqual(plain(res.missed), [], 'everything asked fits');
  const bed = res.placed.find(x => x.role === 'bed'), sides = res.placed.filter(x => x.role === 'bedside');
  assert.ok(bed && sides.length === 2, 'a bed and two bedside tables');
  const b = box(bed.item), doors = roomOpenings(h, r).filter(isWay).map(o => o.wall);
  assert.ok(!doors.includes(bed.wall), 'the bed’s head on a wall with no door');
  for (const s of sides) {
    const t = box(s.item);
    assert.equal(s.wall, bed.wall, 'against the bed’s wall');
    const touches = ['back', 'front'].includes(bed.wall) ? Math.min(Math.abs(t.x1 - b.x0), Math.abs(t.x0 - b.x1)) : Math.min(Math.abs(t.z1 - b.z0), Math.abs(t.z0 - b.z1));
    assert.ok(touches < 0.002, `${s.p.name} touches the bed’s side`);
  }
  assert.deepEqual(plain(res.checks), [], 'nothing to warn about');
});

test('furnishRoom: the same room and words give the same layout', () => {
  const lay = () => { const h = flat(), r = h.rooms.find(x => x.name === 'Living room'); return furnishRoom(h, r, ASKED.living, pool, { keep: 'none' }).items.map(it => [it.p.ref || it.p.name, it.x, it.z, it.rot]); };
  assert.deepEqual(plain(lay()), plain(lay()));
});

test('furnishRoom: what’s kept stays; a role asked for replaces the piece of it unless it’s locked, which counts as one of it', () => {
  const h = starter('bedroom'), r = h.rooms[0], before = r.items.map(it => it.id);
  const ward = r.items.find(it => pieceRole(it.p) === 'wardrobe'), bed = r.items.find(it => it.p.kind === 'bed');
  ward.locked = true;
  let res = furnishRoom(h, r, [{ role: 'bed', sleeps: 2 }, { role: 'wardrobe' }], pool, { keep: 'all' });
  assert.ok(res.items.some(it => it.id === ward.id), 'the locked wardrobe stays');
  assert.ok(!res.items.some(it => it.id === bed.id), 'the old bed goes');
  assert.deepEqual(plain(res.removed.map(it => it.id)), [bed.id]);
  assert.equal(res.placed.filter(x => x.role === 'wardrobe').length, 0, 'the locked wardrobe is the wardrobe asked for');
  assert.equal(res.items.length - res.placed.length, before.length - 1, 'everything else stays');
  res = furnishRoom(h, r, [{ role: 'desk' }], pool, { keep: 'none' });
  assert.deepEqual(plain(res.items.slice(0, res.kept).map(it => it.id)), [ward.id], 'keep none: only what’s locked');
  assert.deepEqual(plain(r.items.map(it => it.id)), plain(before), 'the room itself isn’t changed');
});

test('furnishRoom: a piece Kobo makes passes its checks, fills what it can, and comes from Kobo’s plans', () => {
  const h = flat(), r = h.rooms.find(x => x.name === 'Bedroom');
  const res = furnishRoom(h, r, [{ role: 'bed', sleeps: 2 }, { role: 'chest', make: true }, { role: 'bookcase', make: true }], pool, { keep: 'none' });
  for (const x of res.placed.filter(y => y.made)) {
    assert.ok(x.p.make && x.p.make.spec, `${x.p.name} carries its design`);
    const sd = pieceDesign(x.p), bad = designChecks(sd, designCtx(sd)).filter(c => c.code !== 'tip');
    assert.deepEqual(plain(bad), [], `${x.p.name} (${x.p.w} m wide) passes Kobo’s checks`);
  }
  assert.equal(res.placed.filter(y => y.made).length, 2, 'both made');
});

test('furnishLook: a budget is a ceiling, spent only when asked; within it when the catalogue allows; over it, by how much', () => {
  const h = flat(), r = h.rooms.find(x => x.name === 'Bedroom'), spec = [{ room: r.id, keep: 'none', pieces: [{ role: 'bed', sleeps: 2 }, { role: 'bedside' }, { role: 'wardrobe' }] }];
  const free = furnishLook(h, spec, pool), tight = furnishLook(h, spec, pool, { budget: 450 });
  assert.equal(tight.rooms[0].placed.length, free.rooms[0].placed.length, 'as much placed');
  assert.ok(tight.total <= 450 + 0.005, `€${tight.total} within €450`);
  assert.equal(tight.over, 0);
  // a ceiling: with room to spare, what no budget would pick; spent, dearer pieces, as many, still within it
  const names = (x) => x.rooms[0].placed.map(y => y.p.name);
  const roomy = furnishLook(h, spec, pool, { budget: 1500 }), spent = furnishLook(h, spec, pool, { budget: 1500, spend: true });
  assert.deepEqual(names(roomy), names(free), 'a ceiling picks what no budget would');
  assert.equal(spent.rooms[0].placed.length, free.rooms[0].placed.length, 'spent: as much placed');
  assert.ok(spent.total > roomy.total && spent.total <= 1500 + 0.005, `spent €${spent.total} of €1,500, more than the ceiling's €${roomy.total}`);
  const none = furnishLook(h, spec, pool, { budget: 50 });
  assert.ok(none.over > 0 && Math.abs(none.over - (none.total - 50)) < 0.01, 'over by the difference');
});

test('furnishPick: the few tried step down in size to the smallest; a share above every price aims at the dearest; spending also tries what no budget would', () => {
  const r = flat().rooms.find(x => x.name === 'Bedroom'), desk = { role: 'desk' }, id = (p) => p.ref || p.id, ids = (l) => l.map(id);
  const list = furnishList(pool, desk, r), tried = furnishPick(list), dims = (p) => [Math.min(p.w, p.d), Math.max(p.w, p.d)];
  const small = list.reduce((m, p) => (!m || p.w * p.d < m.w * m.d ? p : m), null);
  assert.ok(tried.length <= FURNISH_K && tried.includes(small), 'at most FURNISH_K, the smallest among them');
  const ladder = tried.filter(p => p !== small);
  ladder.forEach((p, i) => ladder.slice(0, i).forEach(q => {
    const [a, b] = dims(p), [c, d] = dims(q);
    assert.ok(a <= c - FURNISH_STEP + 1e-9 || b <= d - FURNISH_STEP + 1e-9, `${p.name} is a step narrower or shallower than ${q.name}`);
  }));
  const dearest = Math.max(...list.map(p => p.price).filter(v => typeof v === 'number')), rich = furnishList(pool, desk, r, 100000);
  assert.deepEqual(ids(rich), ids(furnishList(pool, desk, r, dearest)), 'a share above every price ranks as the dearest');
  assert.notDeepEqual(ids(rich), ids(list), 'and not as with no budget');
  const both = furnishSpendPick(rich, list);
  for (const p of tried) assert.ok(ids(both).includes(id(p)), `spending tries ${p.name} too`);
  assert.deepEqual(ids(both), ids(rich.filter(p => ids(both).includes(id(p)))), 'in the share’s order');
});

test('furnishLook: in a furnished flat, spending never places fewer or cheaper pieces than no budget (spending €900 on a desk chose €79.99 over €99, 14 December 2026)', () => {
  const h = flat();
  for (const r of h.rooms) r.items = furnishRoom(h, r, ASKED[kindOf(r)], pool, { keep: 'none' }).items;
  let pairs = 0, dearer = 0;
  for (const r of h.rooms) for (const role of ['desk', 'bedside', 'chest', 'bookcase', 'wardrobe', 'sofa', 'armchair', 'coffee-table', 'tv', 'table', 'chair', 'shoes', 'rug', 'lamp']) {
    const spec = [{ room: r.id, keep: 'all', pieces: [{ role }] }];
    const none = furnishLook(h, spec, pool).rooms[0].placed, spent = furnishLook(h, spec, pool, { budget: 5000, spend: true }).rooms[0].placed;
    assert.equal(spent.length, none.length, `${r.name} / ${role}: as much placed`);
    const [a, b] = [none[0], spent[0]];
    if (!a || typeof a.p.price !== 'number' || typeof b.p.price !== 'number') continue;
    pairs++;
    assert.ok(b.p.price >= a.p.price - 0.005, `${r.name} / ${role}: spending bought ${b.p.name} at €${b.p.price}, no budget ${a.p.name} at €${a.p.price}`);
    if (b.p.price > a.p.price + 0.005) dearer++;
  }
  assert.ok(pairs >= 40 && dearer >= pairs / 3, `${dearer} of ${pairs} dearer`);
});

/* ---------- Ask Kobo's furnish ---------- */
const setup = (h, open = null) => {
  const { facts, ids } = homeFacts(h), applied = [];
  return { facts, applied, ctx: { h, ids, found: [], paintTool: PAINT_GUESS, open, apply: (k) => applied.push(k) } };
};

test('askClean → furnish: rooms by id, roles or kinds, walls by id or class, what goes with what by number or id; the rest dropped and counted', () => {
  const h = flat(), { facts, ctx } = setup(h), bed = facts.rooms.find(r => r.name === 'Bedroom'), liv = facts.rooms.find(r => r.name === 'Living room');
  const sofa = liv.pieces.find(p => p.kind === 'sofa');
  const c = askClean({ act: 'furnish', budget: 900, looks: [{ name: 'For two', rooms: [
    { room: bed.id, keep: 'none', pieces: [{ role: 'bed', sleeps: 2, wall: `${bed.id}/back` }, { role: 'bedside', beside: 1 }, { kind: 'dresser', make: true }, { role: 'spaceship' },
      { role: 'desk', wall: 'window', colour: 'white', maxPrice: 200 }, { role: 'desk-chair', front: 5 }, { role: 'rug', make: true }, { role: 'lamp', wall: `${liv.id}/back` }] },
    { room: liv.id, pieces: [{ role: 'side-table', beside: sofa.id }, { role: 'tv', facing: sofa.id }] },
    { room: 'r99', pieces: [{ role: 'bed' }] },
  ] }] }, ctx);
  assert.ok(c.act, c.error);
  const [b, l] = c.act.looks[0].rooms;
  assert.equal(c.act.budget, 900);
  assert.equal(b.keep, 'none');
  assert.equal(l.keep, 'all', 'keep all unless said');
  assert.deepEqual(plain(b.pieces), [
    { role: 'bed', sleeps: 2, wall: 'back' }, { role: 'bedside', rel: { kind: 'beside', piece: 0 } }, { role: 'chest', make: true },
    { role: 'desk', colour: 'white', maxPrice: 200, wall: 'window' }, { role: 'desk-chair', rel: { kind: 'front', piece: 3 } }, { role: 'rug' }, { role: 'lamp' },
  ], 'the spaceship and the made rug go; the desk chair goes with the desk, fourth of what was kept');
  const sofaId = h.rooms.find(r => r.name === 'Living room').items.find(it => it.p.kind === 'sofa').id;
  assert.deepEqual(plain(l.pieces), [{ role: 'side-table', rel: { kind: 'beside', item: sofaId } }, { role: 'tv', rel: { kind: 'facing', item: sofaId } }]);
  assert.equal(c.act.looks[0].rooms.length, 2, 'the unknown room goes');
  assert.equal(c.dropped, 4, 'the spaceship, the made rug, the other room’s wall and the unknown room');
  // a look of pieces with no rooms is for the room open; with none open, it says what's missing
  const open = askClean({ act: 'furnish', looks: [{ pieces: [{ role: 'sofa' }] }] }, { ...ctx, open: h.rooms.find(r => r.name === 'Living room').id });
  assert.equal(open.act.looks[0].rooms[0].room, h.rooms.find(r => r.name === 'Living room').id);
  assert.match(askClean({ act: 'furnish', looks: [{ pieces: [{ role: 'sofa' }] }] }, ctx).error, /Say what goes where/);
  // a budget the model put in a look is that look's, and the act's when every look gives the same; the act's goes to a look with none
  const two = (looks, budget) => askClean({ act: 'furnish', ...(budget ? { budget } : {}), looks: looks.map(b => ({ ...(b ? { budget: b } : {}), rooms: [{ room: bed.id, pieces: [{ role: 'desk' }] }] })) }, ctx).act;
  const inLook = two([2500]);
  assert.equal(inLook.budget, 2500);
  assert.equal(inLook.looks[0].budget, 2500);
  const mixed = two([500, 900]);
  assert.equal(mixed.budget, undefined, 'two looks, two budgets: none is the act’s');
  assert.deepEqual(mixed.looks.map(x => x.budget), [500, 900]);
  assert.deepEqual(two([null, 700], 900).looks.map(x => x.budget), [900, 700]);
  // spent only when the words say so, on the act or in a look; nothing to spend with no budget; not a boolean, dropped
  const sp = (raw, look = {}) => askClean({ act: 'furnish', budget: 900, ...raw, looks: [{ ...look, rooms: [{ room: bed.id, pieces: [{ role: 'desk' }] }] }] }, ctx);
  assert.equal(sp({ spend: true }).act.spend, true);
  assert.equal(sp({}, { spend: true }).act.spend, true, 'said in a look');
  assert.equal(sp({}).act.spend, undefined, 'a ceiling unless said');
  assert.equal(sp({ budget: undefined, spend: true }).act.spend, undefined, 'nothing to spend');
  const yes = sp({ spend: 'yes' });
  assert.equal(yes.act.spend, undefined);
  assert.equal(yes.dropped, 1);
});

test('askFurnish: each idea a new look copied from the one open, the first opened; the look that was open keeps its furniture', () => {
  const h = flat(), { facts, ctx, applied } = setup(h), bed = facts.rooms.find(r => r.name === 'Bedroom'), room = h.rooms.find(r => r.name === 'Bedroom');
  const before = room.items.map(it => it.id);
  const c = askClean({ act: 'furnish', looks: [
    { name: 'For two', rooms: [{ room: bed.id, keep: 'none', pieces: [{ role: 'bed', sleeps: 2 }, { role: 'bedside' }, { role: 'wardrobe' }] }] },
    { name: 'With a desk', rooms: [{ room: bed.id, keep: 'none', pieces: [{ role: 'bed', sleeps: 2 }, { role: 'desk' }, { role: 'desk-chair' }] }] },
  ] }, ctx);
  const out = ASK_RUN.furnish(ctx, c.act);
  assert.deepEqual(plain(h.looks.map(l => l.name)), ['Original', 'For two', 'With a desk']);
  assert.equal(h.look, h.looks[1].id, 'the first idea is open');
  assert.deepEqual(plain(lookHome(h, h.looks[0].id).rooms.find(r => r.id === room.id).items.map(it => it.id)), plain(before), 'the original keeps its furniture');
  const two = lookHome(h, h.looks[2].id).rooms.find(r => r.id === room.id).items;
  assert.ok(two.some(it => pieceRole(it.p) === 'desk') && !two.some(it => pieceRole(it.p) === 'wardrobe'), 'the second idea has what it asked for');
  assert.deepEqual(applied, ['look']);
  assert.equal(out.card.kind, 'furnish');
  assert.equal(out.card.looks.length, 2);
  assert.ok(out.results.looks[0].rooms[0].placed.every(x => typeof x === 'string'), 'each piece a line');
  assert.ok(Buffer.byteLength(JSON.stringify(out.results)) < 12 * 1024, 'the results fit what the API takes');
});

test('askFurnish: at six looks it makes none and says so; a furnish run again in a message replaces the looks the last one made', async () => {
  let h = flat(), { facts, ctx } = setup(h);
  while (!h.looks || h.looks.length < MAX_LOOKS) addLook(h, '');
  const bed = facts.rooms.find(r => r.name === 'Bedroom');
  const raw = { act: 'furnish', looks: [{ name: 'More', rooms: [{ room: bed.id, pieces: [{ role: 'desk' }] }] }] };
  const out = ASK_RUN.furnish(ctx, askClean(raw, ctx).act);
  assert.match(out.results.error, /most it can have/);
  assert.equal(out.card, null);
  assert.equal(h.looks.length, MAX_LOOKS);

  h = flat();
  const sent = [], answers = [
    { do: { act: 'furnish', looks: [{ name: 'First', rooms: [{ room: bed.id, pieces: [{ role: 'desk' }] }] }] } },
    { do: { act: 'furnish', looks: [{ name: 'Second', rooms: [{ room: bed.id, pieces: [{ role: 'desk' }, { role: 'desk-chair' }] }] }] } },
    { say: 'I put a desk and a chair in the bedroom.' },
  ];
  S.cloud = { design: { chat: async (body) => { sent.push(plain(body)); return { model: 'm', credits: { free: 49 }, ask: 'a'.repeat(16), ...answers.shift() }; } } };
  const applied = [], res = await askKobo({ home: h, text: 'A desk for the bedroom', apply: (k) => applied.push(k) });
  assert.deepEqual(plain(h.looks.map(l => l.name)), ['Original', 'Second']);
  assert.equal(res.cards.length, 1);
  assert.deepEqual(plain(res.cards[0].looks.map(l => l.name)), ['Second']);
  assert.equal(res.say, 'I put a desk and a chair in the bedroom.');
  assert.deepEqual(applied, ['look', 'look']);
  assert.equal(sent.length, 3);
});
