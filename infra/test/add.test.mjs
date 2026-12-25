/* Ask Kobo's add and room: one piece put where someone says ("a bookcase like this one here"), and a room drawn as someone says it is
   ("my room is 3.2 by 4.1, with a window on the left wall"). Where a piece stands is checked here with plain geometry on the room's plan
   (x to the right, z to the front), not with the search's own: inside the room, on nothing, off the doors' swings and the radiators,
   and where the words say. Also what "like this one" gives, what a picked spot tells the model, and the chat's rounds, with the
   model's answers written here. No model is asked. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logic } from './logic-vm.mjs';

const L = logic();
L.shops();
const [makeHome, furnishAdd, allProducts, placeable, pieceRole, roomOpenings, openingRect, isWay, fp, fromWall, ROT_WALL, WALL_IDS, SPOT_THERE, SPOT_FAR, WALKWAY, SPACE_KIND, furnishList, furnishHung,
  furnishId, clearFor, productsLike, LIKE_ENOUGH, roomStarter, roomOps, placeCopy, roomsApart, sharedOpenings, askSpot, homeFacts, askClean, askKobo, addSwap, MAX_ROOMS, S, furnishOwn, addOwn, addTightText, wallFrame, FIND_ROLES, furnishWhat, ROOM_START, roomUnsized] =
  ['makeHome', 'furnishAdd', 'allProducts', 'placeable', 'pieceRole', 'roomOpenings', 'openingRect', 'isWay', 'fp', 'fromWall', 'ROT_WALL', 'WALL_IDS', 'SPOT_THERE', 'SPOT_FAR', 'WALKWAY',
    'SPACE_KIND', 'furnishList', 'furnishHung', 'furnishId', 'clearFor', 'productsLike', 'LIKE_ENOUGH', 'roomStarter', 'roomOps', 'placeCopy', 'roomsApart', 'sharedOpenings', 'askSpot',
    'homeFacts', 'askClean', 'askKobo', 'addSwap', 'MAX_ROOMS', 'S', 'furnishOwn', 'addOwn', 'addTightText', 'wallFrame', 'FIND_ROLES', 'furnishWhat', 'ROOM_START', 'roomUnsized'].map(L.get);
const E = 0.0015, plain = (v) => JSON.parse(JSON.stringify(v)), near = (a, b, e = 0.006) => Math.abs(a - b) <= e;
const meet = (a, b) => a.x0 < b.x1 - E && b.x0 < a.x1 - E && a.z0 < b.z1 - E && b.z0 < a.z1 - E;
const box = (it) => { const f = fp(it); return { x0: it.x - f.w / 2, x1: it.x + f.w / 2, z0: it.z - f.d / 2, z1: it.z + f.d / 2 }; };
const solid = (it) => it.p.kind !== 'rug' && it.p.kind !== SPACE_KIND;
const offBy = (b, x, z) => Math.hypot(Math.max(0, b.x0 - x, x - b.x1), Math.max(0, b.z0 - z, z - b.z1));
const gap = (a, b) => Math.hypot(Math.max(0, a.x0 - b.x1, b.x0 - a.x1), Math.max(0, a.z0 - b.z1, b.z0 - a.z1));
// which way a piece faces in the plan, by the wall its back is turned to
const FACE = { back: [0, 1], front: [0, -1], left: [1, 0], right: [-1, 0] }, faces = (it, to) => { const f = FACE[ROT_WALL[it.rot]]; return f[0] * (to.x - it.x) + f[1] * (to.z - it.z) > 0; };
const shop = allProducts().filter(p => placeable(p) && p.shop && p.shop !== 'Kobo basics'), of = (role, ok = () => true) => shop.filter(p => pieceRole(p) === role && !furnishHung(p) && ok(p));
const flat = () => makeHome('flat', 'Test', 3.6, 4.2, 2.6), roomOf = (h, name) => h.rooms.find(r => r.name === name);
// a home as New home makes one: the size it opens at, unless it was given one
const newHome = (name = 'My room', w = ROOM_START.w, l = ROOM_START.l, h = ROOM_START.h) => makeHome('empty', name, w, l, h);
let ids = 0;
const place = (r, p, x, z, rot = 0) => { const it = { id: `t-${++ids}`, x, z, rot, p }; r.items = [...r.items, it]; return it; };
// a bare room, its door in the middle of the front wall and its window in the middle of the back one
function bare(w = 3.6, l = 4.2, h = 2.6) {
  const home = makeHome('empty', 'Test', w, l, h), r = home.rooms[0];
  r.openings = [{ id: 'door', kind: 'door', wall: 'front', off: (w - 0.82) / 2, w: 0.82, h: 2.03, y: 0 }, { id: 'window', kind: 'window', wall: 'back', off: (w - 1.2) / 2, w: 1.2, h: 1.3, y: 0.9 }];
  return { h: home, r };
}
/* What a person would check with a tape measure. */
function stands(h, r, it, label) {
  const b = box(it), ops = roomOpenings(h, r);
  assert.ok(b.x0 >= -r.w / 2 - E && b.x1 <= r.w / 2 + E && b.z0 >= -r.l / 2 - E && b.z1 <= r.l / 2 + E, `${label}: inside the room`);
  assert.ok(it.p.h <= r.h + E, `${label}: under the ceiling`);
  for (const o of ops) if (o.kind !== 'window' || isWay(o)) assert.ok(!meet(b, openingRect(r, o)), `${label}: off the ${o.kind}`);
  if (!solid(it)) return;
  for (const o of r.items) if (o.id !== it.id && solid(o)) assert.ok(!meet(b, box(o)), `${label}: not on ${o.p.name}`);
  for (const o of ops) if (o.kind === 'window' && !isWay(o) && it.p.h > o.y + E) assert.ok(!meet(b, fromWall(r, o.wall, o.off, o.off + o.w, 0, 0.05)), `${label}: not before a window`);
}
/* A message, its rounds answered in order with what's written here (each may be made from what was sent). Unless a test gives its
   words, they name every room, a side and each number in the answers, as Kobo turns down a size or another room nobody mentioned. */
const saying = (h, answers) => ['left, right', ...h.rooms.map(r => r.name), ...answers.map(a => (typeof a === 'function' ? String(a) : JSON.stringify(a)).match(/(?<![\w'"/.])\d+(\.\d+)?/g) || []).flat()].join(', ').slice(0, 600);
async function chat(h, answers, o = {}) {
  const sent = [], applied = [];
  S.cloud = { ...(S.cloud && S.cloud.search ? { search: S.cloud.search } : {}), design: { chat: async (body) => { sent.push(plain(body)); const a = answers.shift(); assert.ok(a, 'no answer left'); return { model: 'm', ask: 'a'.repeat(16), ...(typeof a === 'function' ? a(body) : a) }; } } };
  const res = await askKobo({ home: h, text: saying(h, answers), apply: (...x) => applied.push(x), ...o });
  assert.equal(answers.length, 0, 'answers left over');
  return { res, sent, applied, last: sent.at(-1).results || [] };
}
const DUNNO = [{ ask: 'How big is it?', answer: 'I don’t know' }];
const act = (name, o) => ({ do: { act: name, ...o } }), done = { say: 'Done.', refs: [] };

test('furnishAdd: at a spot anywhere in a home, a piece stands there or up to 60 cm away and on nothing, or Kobo says why; the room isn’t touched', () => {
  const h = flat(), some = ['bookcase', 'chest', 'armchair', 'lamp', 'desk', 'rug'].map(k => of(k)[0]), count = { there: 0, near: 0, not: 0 };
  for (const r of h.rooms) {
    const before = JSON.stringify(r);
    for (const p of some) for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
      const x = i * r.w * 0.35, z = j * r.l * 0.35, label = `${p.name} in the ${r.name} at ${x.toFixed(2)}, ${z.toFixed(2)}`, { put, no } = furnishAdd(h, r, [[p]], { at: 'spot', x, z });
      if (!put) { count.not++; assert.ok(no && (no.taller || no.free || no.on), `${label}: says why`); continue; }
      stands(h, r, { ...put, p }, label);
      assert.ok(near(offBy(box({ ...put, p }), x, z), put.off, 0.02), `${label}: as far from there as it says`);
      assert.ok(put.off <= SPOT_FAR + E, `${label}: ${put.off} m away`);
      count[put.off > SPOT_THERE ? 'near' : 'there']++;
    }
    assert.equal(JSON.stringify(r), before, 'the room is as it was');
  }
  assert.ok(count.there > 100 && count.not > 10, JSON.stringify(count));
  const r = roomOf(h, 'Living room'), to = { at: 'spot', x: 1.2, z: 1.4 }, list = of('bookcase').slice(0, 5);
  assert.deepEqual(plain(furnishAdd(h, r, [list], to)), plain(furnishAdd(h, r, [list], to)), 'the same place every time');
});

test('furnishAdd: at the end of a wall that was said, the left one as you face the wall from inside; beside or under a window, beside a door', () => {
  const { h, r } = bare(), p = of('bookcase', x => x.w <= 0.5 && x.h > 1)[0], [X, Z] = [r.w / 2, r.l / 2];
  // each wall's left and right ends in the plan: facing the back wall, the left is x at its least
  const ends = { back: [[-X, -Z], [X, -Z]], right: [[X, -Z], [X, Z]], front: [[X, Z], [-X, Z]], left: [[-X, Z], [-X, -Z]] };
  for (const wall of WALL_IDS) {
    ['left', 'right'].forEach((side, i) => {
      const { put } = furnishAdd(h, r, [[p]], { at: 'wall', wall, side }), label = `the ${side} end of the ${wall} wall`;
      assert.ok(put, label); stands(h, r, { ...put, p }, label);
      assert.equal(put.wall, wall, label); assert.equal(ROT_WALL[put.rot], wall, `${label}: its back to it`);
      assert.ok(offBy(box({ ...put, p }), ...ends[wall][i]) <= SPOT_THERE + E, `${label}: in that corner`);
    });
  }
  for (const wall of ['left', 'right']) { const { put } = furnishAdd(h, r, [[p]], { at: 'wall', wall, side: 'middle' }); assert.ok(put.wall === wall && Math.abs(put.z) <= SPOT_THERE + E, `the middle of the ${wall} wall`); }
  // the window is 120 cm wide in the middle of the back wall, its sill at 90 cm
  const win = r.openings[1], door = r.openings[0], at = (o, side, q = p) => { const { put } = furnishAdd(h, r, [[q]], { at: 'opening', o, ...(side ? { side } : {}) }); stands(h, r, { ...put, p: q }, `${q.name} ${side || 'at'} the ${o.kind}`); return { ...put, ...box({ ...put, p: q }) }; };
  assert.ok(near(at(win, 'left').x1, -0.6, SPOT_THERE) && at(win, 'left').x1 <= -0.6 + E, 'left of the window');
  assert.ok(near(at(win, 'right').x0, 0.6, SPOT_THERE) && at(win, 'right').x0 >= 0.6 - E, 'right of the window');
  const tall = at(win); assert.ok(tall.x1 <= -0.6 + E || tall.x0 >= 0.6 - E, 'too tall to stand under it: beside it');
  const low = at(win, null, of('chest', x => x.h < 0.9 && x.w > 0.6)[0]); assert.ok(low.wall === 'back' && Math.abs(low.x) <= SPOT_THERE + E, 'lower than its sill: under it');
  assert.ok(at(door, 'left').x0 >= 0.41 - E && at(door, 'right').x1 <= -0.41 + E, 'beside the door, its left as you face it from inside');
});

test('furnishAdd: a chair sits at a table turned to it, a coffee table goes before the sofa, a TV across from it, the rest beside it, at the end that was tapped', () => {
  const { h, r } = bare(5, 5), table = place(r, of('table', p => p.w >= 1.1 && p.d >= 0.7 && p.w < 1.6)[0], 0.2, 0.1), chair = of('chair')[0];
  for (let i = 0; i < 4; i++) {
    const { put } = furnishAdd(h, r, [[chair]], { at: 'piece', item: table.id }), label = `chair ${i + 1}`;
    assert.ok(put, label); stands(h, r, { ...put, p: chair }, label);
    assert.ok(put.how === 'at' && faces(put, table) && gap(box({ ...put, p: chair }), box(table)) < 0.02, `${label}: at the table, turned to it`);
    place(r, chair, put.x, put.z, put.rot);
  }
  r.items = [table];
  // as you face it: its back is to the back wall
  for (const [side, ok] of [['left', (c) => c.x < table.x - 0.5], ['right', (c) => c.x > table.x + 0.5], ['front', (c) => c.z > table.z + 0.4]]) { const { put } = furnishAdd(h, r, [[chair]], { at: 'piece', item: table.id, side }); assert.ok(put && ok(put) && faces(put, table), `a chair ${side}`); }

  const q = bare(4.4, 5), sofa = place(q.r, of('sofa', p => p.w > 1.7 && p.w < 2.3)[0], 0, 0, 1);
  sofa.x = -q.r.w / 2 + sofa.p.d / 2;                                             // its back to the left wall, looking to the right
  const by = (p, to) => { const { put } = furnishAdd(q.h, q.r, [[p]], { at: 'piece', item: sofa.id, ...to }); assert.ok(put, p.name); stands(q.h, q.r, { ...put, p }, p.name); return { ...put, ...box({ ...put, p }) }; }, S0 = box(sofa);
  const coffee = by(of('coffee-table')[0], {}); assert.ok(coffee.how === 'front' && coffee.x0 >= S0.x1 + 0.2 && coffee.x0 <= S0.x1 + 0.6 && Math.abs(coffee.z) < 0.3, 'a coffee table before it, with room for the knees');
  const tv = by(of('tv')[0], { side: 'front' }); assert.ok(tv.how === 'facing' && tv.wall === 'right' && faces(tv, sofa) && Math.abs(tv.z) < 0.6, 'a TV bench across the room');
  const slim = of('bookcase', p => p.w <= 0.5)[0], beside = by(slim, {}); assert.ok(beside.how === 'beside' && beside.wall === 'left' && gap(beside, S0) <= SPOT_THERE + E, 'a bookcase beside it');
  assert.ok(by(slim, { x: sofa.x, z: 0.8 }).z > 0.8 && by(slim, { x: sofa.x, z: -0.8 }).z < -0.8, 'at the end that was tapped');
  assert.ok(by(slim, { side: 'left' }).z > 0 && by(slim, { side: 'right' }).z < 0, 'its left as you face it');
});

test('furnishAdd: a marked space, the place of the one that goes, what’s tight, and why not, in numbers', () => {
  const { h, r } = bare(), space = place(r, { kind: SPACE_KIND, name: 'Space', w: 0.9, d: 0.45, h: 2 }, -r.w / 2 + 0.225, 0, 1), fits = of('bookcase', p => p.w <= 0.9 && p.d <= 0.45 && p.h <= 2)[0];
  const inside = furnishAdd(h, r, [[fits]], { at: 'space', item: space.id }).put, b = box({ ...inside, p: fits }), s = box(space);
  assert.ok(b.x0 >= s.x0 - E && b.x1 <= s.x1 + E && b.z0 >= s.z0 - E && b.z1 <= s.z1 + E, 'inside the space');
  const wide = of('bookcase', p => p.w > 1)[0], no = furnishAdd(h, r, [[wide]], { at: 'space', item: space.id });
  assert.equal(no.put, null); assert.ok(near(no.no.over.w, wide.w - 0.9), `too wide by ${no.no.over.w}`);
  // the one going makes way, and its place is the new one's
  const q = bare(4.4, 5), [small, big] = [of('sofa', p => p.w > 1.7 && p.w < 1.95)[0], of('sofa', p => p.w > 2.2)[0]], old = place(q.r, big, 0, 0.3, 1);
  old.x = -q.r.w / 2 + big.d / 2;
  const { put } = furnishAdd(q.h, q.r, [[small]], { at: 'stood' }, old.id);
  assert.ok(put.wall === 'left' && Math.abs(put.z - old.z) < 0.1 && put.rot === old.rot, 'where the old one stood');
  assert.ok(meet(box({ ...put, p: small }), box(old)), 'which is out of the way');
  // a passage 20 cm too narrow for a wardrobe's doors, which is said with what's clear, measured
  const wardrobe = of('wardrobe', p => p.w < 1.3 && p.d > 0.5 && p.h < 2.5)[0], wide20 = wardrobe.d + clearFor('wardrobe', wardrobe).front - 0.2, way = bare(wide20, 5), tight = furnishAdd(way.h, way.r, [[wardrobe]], { at: 'wall', wall: 'left', side: 'middle' }).put;
  assert.ok(tight, 'it can stand there'); stands(way.h, way.r, { ...tight, p: wardrobe }, 'the wardrobe in the passage');
  const front = tight.tight.find(t => t.code === 'front');
  assert.ok(front && near(front.gap, wide20 - wardrobe.d, 0.011) && near(front.need, clearFor('wardrobe', wardrobe).front) && front.gap < front.need, JSON.stringify(plain(tight.tight)));
  const tiny = bare(2, 2), refused = furnishAdd(tiny.h, tiny.r, [[big]], { at: 'wall', wall: 'left' });
  assert.equal(refused.put, null); assert.ok(near(refused.no.over.w, big.w - refused.no.free.w) && refused.no.free.w <= 2 + E, 'too wide for the wall, by how much');
  assert.ok(furnishAdd(h, r, [[{ ...fits, h: 2.7 }]], { at: 'room' }).no.taller > 0.09, 'taller than the room');
});

test('furnishAdd: the first that can be there goes in, with up to three more that could, never the one going nor the same twice', () => {
  const { h, r } = bare(), old = place(r, of('bookcase', p => p.w >= 0.76 && p.w <= 0.8 && p.h > 1)[0], 0, 0, 1);
  old.x = -r.w / 2 + old.p.d / 2;
  const list = of('bookcase'), { put, others } = furnishAdd(h, r, [list], { at: 'stood' }, old.id), all = [put.p, ...others.map(o => o.p)].map(furnishId);
  assert.equal(new Set(all).size, all.length); assert.equal(others.length, 3);
  assert.ok(!others.some(o => furnishId(o.p) === furnishId(old.p)), 'the one going isn’t offered');
  for (const o of others) { const was = r.items; r.items = was.filter(i => i !== old); stands(h, r, { ...o, id: 'new' }, o.p.name); r.items = was; }
});

/* What's clear in front of a piece, measured on the plan: to the first thing across its width (a chair doesn't count: it's moved), or the wall. */
function clear(r, it) {
  const [fx, fz] = FACE[ROT_WALL[it.rot]], b = box(it), across = (o) => (fx ? o.z0 < b.z1 - E && o.z1 > b.z0 + E : o.x0 < b.x1 - E && o.x1 > b.x0 + E), to = (o) => (fx > 0 ? o.x0 - b.x1 : fx < 0 ? b.x0 - o.x1 : fz > 0 ? o.z0 - b.z1 : b.z0 - o.z1);
  const room = { x0: -r.w / 2, x1: r.w / 2, z0: -r.l / 2, z1: r.l / 2 }, wall = fx > 0 ? room.x1 - b.x1 : fx < 0 ? b.x0 - room.x0 : fz > 0 ? room.z1 - b.z1 : b.z0 - room.z0;
  return Math.min(wall, ...r.items.filter(o => o !== it && solid(o) && !/chair/.test(pieceRole(o.p))).map(box).filter(o => across(o) && to(o) > -E).map(to));
}
test('furnishOwn: what someone owns goes in together, a bed never on the wardrobe’s only wall; what stands tight is said, measured here', () => {
  const own = (role, w, d, h) => ({ p: addOwn(allProducts(), role, { w, d, h }).p, to: { at: 'room' } }), bed = own('bed', 1.5, 2), wardrobe = own('wardrobe', 1.8, 0.6, 2.3), desk = own('desk', 1.2, 0.6), night = () => own('bedside');
  const put = (h, r, list, label) => {
    const was = JSON.stringify(r), res = furnishOwn(h, r, list); assert.equal(JSON.stringify(r), was, 'the room isn’t touched'); assert.equal(res.length, list.length);
    const its = res.map((x, i) => x.put && place(r, list[i].p, x.put.x, x.put.z, x.put.rot)), said = new Set(res.flatMap((x, i) => (x.put ? x.put.tight.map(t => (t.code === 'other' ? t.e.it.p : list[i].p)) : [])));
    for (const it of its) if (it) stands(h, r, it, `${it.p.name}, ${label}`);
    for (const it of its) { const need = it && (clearFor(pieceRole(it.p), it.p) || {}).front; if (need && clear(r, it) < need - 0.011) assert.ok(said.has(it.p), `${it.p.name}, ${label}: ${clear(r, it).toFixed(2)} of ${need} clear, unsaid`); }
    return { res, its };
  };
  let tight = 0;
  for (const [w, l] of [[3, 3.5], [2.8, 3.2], [3.5, 3], [3.2, 3.8], [4, 4]]) for (const list of [[bed, wardrobe], [wardrobe, bed], [bed, night(), night(), wardrobe]]) {
    const { h, r } = bare(w, l, 2.5), label = `${w} × ${l}, ${list.length}`, { res, its } = put(h, r, list, label);
    assert.ok(res.every(x => x.put), `${label}: all of it`); tight += res.filter(x => x.put.tight.length).length;
    for (const [i, x] of res.entries()) if (x.put.with) assert.ok(gap(box(its[i]), box(its[list.indexOf(bed)])) <= SPOT_THERE + E, `${label}: the bedside table is by the bed`);
  }
  assert.ok(tight <= 15, `${tight} tight`);
  // 280 × 320: 70 cm before the wardrobe is possible, so never the 25 there would be with the bed the other way
  const q = bare(2.8, 3.2, 2.5); q.r.openings = [{ ...q.r.openings[0], wall: 'back', off: 0.4 }]; const small = put(q.h, q.r, [bed, wardrobe], 'the small one'); assert.ok(clear(q.r, small.its[1]) >= 0.69, `${clear(q.r, small.its[1])} m before the wardrobe`);
  // a table's chairs: turned to it, spread along the side they share
  const t = bare(3.2, 3.2), table = own('table', 1.4, 0.8), seats = put(t.h, t.r, [table, ...[1, 2, 3, 4].map(() => own('chair'))], 'the table').its, [top, ...chairs] = seats;
  for (const c of chairs) assert.ok(faces(c, top) && gap(box(c), box(top)) < 0.02, 'at the table'); const T = box(top), sides = Object.values(Object.groupBy(chairs, c => c.rot)); assert.ok(sides.length >= 2, 'not all on one side');
  for (const s of sides.filter(x => x.length > 1)) { const k = s[0].rot % 2 ? 'z' : 'x', at = s.map(c => c[k]).sort((a, b) => a - b); assert.ok(near(at[0] - T[`${k}0`], T[`${k}1`] - at.at(-1), 0.011), 'as far from one end as from the other'); }
  // where it was said, and with too much for the room: those named first
  const p = bare(3.4, 4), there = put(p.h, p.r, [bed, { ...wardrobe, to: { at: 'wall', wall: 'left', side: 'right' } }], 'where it was said').res[1].put; assert.ok(there.wall === 'left' && near(there.u1, 4), 'at the right end of the left wall');
  const no = bare(2.4, 2.6, 2.5); no.r.openings = [{ ...no.r.openings[0], wall: 'left', off: 0.9 }]; const some = put(no.h, no.r, [bed, wardrobe, own('sofa', 2.2, 0.9), desk], 'too much').res; assert.ok(some[0].put, 'the bed is in'); assert.ok(some.some(x => !x.put)); for (const x of some) if (!x.put) assert.ok(x.no.need && (x.no.longest === null || x.no.longest > 0), 'why not');
});

test('furnishOwn: a piece in the way to another of theirs says which one, never “it”', () => {
  const { h, r } = bare(2.4, 2.8, 2.5); r.openings = [{ ...r.openings[0], off: 0.2 }];
  const own = (role, w, d, tall) => ({ p: addOwn(allProducts(), role, { w, d, h: tall }).p, to: { at: 'room' } }), list = [own('bed', 1.5, 2, 0.5), own('chest', 0.8, 0.45, 0.9), own('bookcase', 0.8, 0.3, 2), own('desk', 1.2, 0.6, 0.75)];
  const ways = furnishOwn(h, r, list).flatMap((x, i) => (x.put ? x.put.tight.filter(t => t.code === 'way').map(t => [list[i].p.name, addTightText(t)]) : []));
  assert.ok(ways.length >= 1, 'this room has one'); for (const [name, said] of ways) { assert.match(said, /^no way 75 cm wide leads from the door to (it|the [a-z ]+)$/); assert.ok(!said.endsWith(`the ${name.toLowerCase()}`), `${name}: “${said}”`); }
  assert.ok(ways.some(([, said]) => said.endsWith('to the chest of drawers')), JSON.stringify(ways));
});

test('what hangs is never stood on the floor by its kind alone, and is found by its name', () => {
  const hangs = shop.filter(furnishHung);
  assert.ok(hangs.length >= 1, 'the catalogue has a hanging plant'); assert.ok(hangs.every(p => p.kind === 'plant'), hangs.map(p => p.name).join(' | '));
  assert.ok(!furnishList(allProducts(), { role: 'plant' }, { h: 2.6 }).some(furnishHung));
});

test('productsLike: itself first, then the most alike in size, colour and price; a series counts for a little', () => {
  for (const role of ['bookcase', 'sofa', 'desk', 'lamp', 'bed', 'rug']) for (const p of of(role).slice(0, 4)) {
    const all = productsLike(allProducts(), p);
    assert.equal(furnishId(all[0].p), furnishId(p), `${p.name} is the most like itself`); assert.ok(all.every((x, i) => !i || x.k >= all[i - 1].k), 'in order');
    assert.ok(all.every(x => pieceRole(x.p) === role), 'all of its role');
  }
  const kallax = of('bookcase', p => /^KALLAX/.test(p.name))[0], [, next] = productsLike(allProducts(), kallax);
  assert.ok(/^KALLAX/.test(next.p.name) && next.k <= LIKE_ENOUGH, next.p.name);
  assert.ok(productsLike(allProducts(), kallax, { maxPrice: 50 }).every(x => x.p.price <= 50), 'within what it may cost');
});

test('roomUnsized: a room is as big as New home starts one until someone gives its size, in feet and inches too', () => {
  assert.equal(roomUnsized(newHome().rooms[0]), true);
  for (const [w, l, h] of [[3.2, 4, 2.5], [3.5, 4.1, 2.5], [3.5, 4, 2.4]]) assert.equal(roomUnsized(newHome('Test', w, l, h).rooms[0]), false, `${w} × ${l} × ${h}`);
  const painted = newHome().rooms[0]; painted.walls.left.lo.f.color = '#336699'; assert.equal(roomUnsized(painted), false, 'someone’s, whatever its size');
  // New home's fields, left as they open, as it reads them back
  const inches = logic({ units: 'imperial' }), [shown, read] = ['lenValue', 'readLen'].map(inches.get), [w, l, h] = ['w', 'l', 'h'].map(k => read(String(shown(ROOM_START[k]))));
  assert.notEqual(w, ROOM_START.w, 'rounded to a fraction of an inch'); assert.equal(roomUnsized(newHome('Test', w, l, h).rooms[0]), true);
});

test('roomStarter: a room nobody has touched, whatever its size; one with its openings moved, painted or furnished isn’t', () => {
  const fresh = () => makeHome('empty', 'Test', 3.6, 4.2, 2.6), r = fresh().rooms[0];
  assert.equal(roomStarter(r), true);
  for (const [what, change] of [['its window moved', (x) => { x.openings[0].off += 0.05; }], ['its door gone', (x) => { x.openings.pop(); }], ['painted', (x) => { x.walls.left.lo.f.color = '#336699'; }],
    ['with a piece', (x) => { place(x, of('lamp')[0], 0, 0); }], ['locked', (x) => { x.lockMeasures = true; }]]) { const x = fresh().rooms[0]; change(x); assert.equal(roomStarter(x), false, what); }
  assert.ok(flat().rooms.every(x => !roomStarter(x)), 'the example flat is furnished');
});

test('roomOps: openings where they’re said, the rest their usual size and place, each guess named; what can’t be says why', () => {
  const r = makeHome('empty', 'Test', 3.6, 4.2, 2.6).rooms[0], ops = (list, gone, room = r) => roomOps(room, list, gone), one = (list, kind = 'window', room = r) => { const x = ops(list, [], room), o = x.openings.find(v => v.kind === kind); return { ...o, guess: [...x.guess.get(o.id)].sort() }; };
  const before = JSON.stringify(r), left = one([{ kind: 'window', wall: 'left' }]);
  assert.deepEqual([left.wall, left.off, left.w, left.h, left.y], ['left', 1.5, 1.2, 1.3, 0.9], 'in the middle of the wall, 120 × 130 cm, 90 cm up'); assert.deepEqual(left.guess, ['h', 'place', 'w', 'y']);
  assert.equal(ops([{ kind: 'window', wall: 'left' }]).openings.filter(o => o.kind === 'window').length, 1, 'the starter’s own window goes');
  assert.deepEqual(one([{ kind: 'window', wall: 'left' }], 'door').guess, ['h', 'place', 'w', 'wall'].concat('y').sort(), 'the door is still a guess');
  const right = one([{ kind: 'window', wall: 'back', side: 'right', from: 0.4, w: 1, h: 1.1, y: 1 }]); assert.ok(near(right.off, 3.6 - 0.4 - 1), '40 cm from the right end'); assert.deepEqual(right.guess, []);
  assert.deepEqual([one([{ kind: 'door', wall: 'left', side: 'left' }], 'door').off, one([{ kind: 'door', wall: 'left', side: 'middle' }], 'door').off], [0.1, 1.69], 'at an end: 10 cm from it'); assert.deepEqual(one([{ kind: 'door', wall: 'left', side: 'left' }], 'door').guess, ['from', 'h', 'w']);
  const tall = one([{ kind: 'window', wall: 'left', h: 2.1, y: 0 }]); assert.deepEqual([tall.y, tall.h], [0, 2.1], 'a window to the floor');
  const heat = ops([{ kind: 'window', wall: 'left', from: 0.5 }, { kind: 'radiator' }]).openings, [win, rad] = ['window', 'radiator'].map(k => heat.find(o => o.kind === k)); assert.ok(rad.wall === 'left' && near(rad.off + rad.w / 2, win.off + win.w / 2), 'a radiator under its window');
  const two = ops([{ kind: 'window', wall: 'left' }, { kind: 'window', wall: 'left' }]).openings.filter(o => o.kind === 'window').sort((a, b) => a.off - b.off); assert.ok(two.length === 2 && two[0].off + two[0].w <= two[1].off + E, 'a second one stands beside the first');
  const err = (list, room) => ops(list, [], room).error.code;
  assert.deepEqual([err([{ kind: 'window', wall: 'back', w: 3.8 }]), err([{ kind: 'window', wall: 'back', h: 2, y: 1 }]), err([{ kind: 'window', wall: 'back', from: 3, w: 1.2 }]), err([{ kind: 'window', wall: 'left', from: 1 }, { kind: 'door', wall: 'left', from: 1.5 }]),
    err([{ kind: 'window', wall: 'back', w: 3 }, { kind: 'window', wall: 'back' }])], ['wide', 'tall', 'past', 'over', 'full']);
  const door = r.openings.find(o => o.kind === 'door'), wider = ops([{ id: door.id, w: 0.9 }]).openings.find(o => o.id === door.id); assert.ok(near(wider.w, 0.9) && near(wider.off, door.off) && wider.wall === 'front', 'changed by its id: only what was said');
  assert.ok(!ops([], [door.id]).openings.some(o => o.kind === 'door'), 'taken out'); assert.equal(JSON.stringify(r), before, 'the room itself isn’t touched');
});

test('placeCopy: a room goes on the side that was said, else the first with room for it', () => {
  const { h, r } = bare(), room = (name) => ({ ...plain(bare(3, 3).r), id: name, name });
  for (const side of ['left', 'back', 'front', 'right']) { const x = room(side); assert.equal(placeCopy(h, r, x, side), side); assert.ok(roomsApart(r, x), side); assert.ok({ left: x.x < r.x, right: x.x > r.x, back: x.z < r.z, front: x.z > r.z }[side], side); }
  const a = room('a'); placeCopy(h, r, a, 'left'); h.rooms.push(a);
  const b = room('b'); assert.notEqual(placeCopy(h, r, b, 'left'), 'left', 'that side is taken'); assert.ok(h.rooms.every(x => roomsApart(x, b)));
});

test('askSpot and the facts: where the spot is by its nearest wall, the piece or the marked space there, and the free stretch', () => {
  const h = flat(), r = roomOf(h, 'Living room'), sofa = r.items.find(i => pieceRole(i.p) === 'sofa'), at = (x, z, o = {}) => ({ room: r.id, x, z, ...o }), spot = (s) => plain(homeFacts(h, { room: r.id, spot: s }).facts.spot);
  assert.equal(askSpot(h, null), null); assert.equal(askSpot(h, { room: 'gone', x: 0, z: 0 }), null); assert.equal(askSpot(h, at(NaN, 0)), null);
  assert.deepEqual([askSpot(h, at(9, -9)).x, askSpot(h, at(9, -9)).z], [r.w / 2, -r.l / 2], 'kept inside a room made smaller');
  const facts = homeFacts(h, { room: r.id }).facts.rooms.find(x => x.name === 'Living room'), piece = facts.pieces.find(p => p.name === sofa.p.name).id;
  assert.equal(spot(at(sofa.x, sofa.z)).piece, piece, 'whatever stands there'); assert.equal(spot(at(0, 2, { item: sofa.id })).piece, piece, 'or the one tapped');
  // 50 cm in from the right wall, 30 cm from the front one: the front is nearer
  const f = spot(at(r.w / 2 - 0.5, r.l / 2 - 0.3)); assert.deepEqual([f.room, f.on, f.wall, f.at, f.out], [facts.id, 'floor', `${facts.id}/front`, 50, 30]);
  assert.ok(f.stretch && facts.free.find(s => s.id === f.stretch).wall === f.wall, 'the free stretch it’s in');
  const w = spot(at(r.w / 2, 1.5, { wall: 'right' })); assert.deepEqual([w.on, w.wall, w.out], ['wall', `${facts.id}/right`, 0]);
  const space = place(r, { kind: SPACE_KIND, name: 'Space', w: 0.6, d: 0.4, h: 1 }, 1, 1.5); assert.ok(spot(at(1, 1.5)).space, 'a space marked to fill'); assert.equal(spot(at(1, 1.5)).piece, undefined); assert.equal(askSpot(h, at(1, 1.5)).space, space.id);
  assert.equal(homeFacts(h, { room: r.id }).facts.spot, undefined, 'nothing picked, nothing said');
});

test('askClean → add: what it is and where it goes, by the ids in the facts, by the spot picked, or where the old one stood', () => {
  const h = flat(), r = roomOf(h, 'Living room'), item = (name) => r.items.find(i => pieceRole(i.p) === name), sofa = item('sofa'), chair = item('armchair');
  const setup = (spot = null, o = {}) => { const { facts, ids: map } = homeFacts(h, { room: r.id, spot }); return { facts, ctx: { h, ids: map, found: [], open: r.id, spot: askSpot(h, spot), ...o } }; };
  const { facts, ctx } = setup(), me = facts.rooms.find(x => x.name === 'Living room'), id = (role) => me.pieces.find(p => (p.role || p.kind) === role).id, add = (o, c = ctx) => askClean({ act: 'add', ...o }, c), to = (o, c) => { const x = add(o, c); assert.ok(x.act, x.error); return plain(x.act.at.to); };
  assert.deepEqual(plain(add({ like: id('armchair'), but: 'cheaper', instead: id('armchair') }).act), { do: 'add', but: 'cheaper', instead: { id: id('armchair'), room: r.id, item: chair.id }, like: { id: id('armchair'), room: r.id, item: chair.id }, at: { room: r.id, to: { at: 'stood' } } });
  assert.deepEqual(to({ role: 'lamp' }), { at: 'room' }, 'in the room open, when nobody says where');
  assert.deepEqual(to({ role: 'rug', at: me.id, side: 'middle' }), { at: 'spot', x: 0, z: 0, middle: true });
  assert.deepEqual(to({ role: 'lamp', at: `${me.id}/left`, side: 'right' }), { at: 'wall', wall: 'left', side: 'right' });
  assert.deepEqual(to({ role: 'coffee-table', at: id('sofa'), side: 'front' }), { at: 'piece', item: sofa.id, side: 'front' });
  assert.deepEqual(plain(add({ role: 'bookcase', w: 80, h: 200 }).act.want), { w: 0.8, h: 2 }, 'sizes in the person’s units');
  assert.deepEqual(plain(add({ like: 'KALLAX' }).act.like), { words: 'KALLAX' });
  // a door between two rooms: this room's side of it
  const door = me.openings.find(o => o.to); assert.equal(add({ role: 'lamp', at: door.id }).act.at.room, r.id);
  // a product by its number, only among those shown
  const found = of('desk').slice(0, 2); assert.equal(add({ product: 2 }, { ...ctx, found }).act.product.name, found[1].name); assert.match(add({ product: 3 }, { ...ctx, found }).error, /^"product" is the number of one found: 1 to 2$/);
  for (const [o, error] of [[{}, /what to add/], [{ role: 'lamp', at: 'r99' }, /by an id from FACTS/], [{ role: 'lamp', at: 'spot' }, /No spot is picked/], [{ move: id('sofa') }, /Say where it goes/], [{ like: 'i99' }, /^"like" isn’t a piece/]]) assert.match(add(o).error, error);
  assert.equal(add({ mine: true, words: 'chair' }).dropped, 1, 'a piece they own needs its role');
  // one named that isn't there is never another in its place, nor one more beside it
  for (const [k, v] of [['instead', 'i99'], ['instead', 'the sofa'], ['move', 'i99'], ['like', 'i99']]) assert.match(add({ role: 'sofa', [k]: v }).error, new RegExp(`^"${k}" isn’t a piece of furniture in FACTS`), `${k}: ${v}`);
  assert.match(add({ role: 'sofa', product: 9 }, { ...ctx, found: [] }).error, /none has been/);
  // the spot: a point of the plan; a piece there: beside it, at the end nearest the tap, or its place when it goes
  const near1 = setup({ room: r.id, x: 1.4, z: 1.7 }).ctx, on = setup({ room: r.id, x: sofa.x, z: sofa.z + 0.4, item: sofa.id }).ctx;
  assert.deepEqual(to({ role: 'lamp', at: 'spot' }, near1), { at: 'spot', x: 1.4, z: 1.7 }); assert.equal(add({ role: 'lamp', at: 'spot' }, near1).act.here, true); assert.deepEqual(to({ role: 'lamp' }, near1), { at: 'spot', x: 1.4, z: 1.7 }, 'the spot counts when it isn’t named');
  assert.deepEqual(to({ role: 'lamp', at: 'spot' }, on), { at: 'piece', item: sofa.id, x: sofa.x, z: sofa.z + 0.4 }); assert.deepEqual(to({ role: 'sofa', at: 'spot', instead: id('sofa') }, on), { at: 'stood' });
  assert.match(add({ move: id('sofa'), at: 'spot' }, on).error, /that piece itself/);
  const homeWide = homeFacts(h, {}); assert.match(askClean({ act: 'add', role: 'lamp' }, { h, ids: homeWide.ids, found: [], open: null, spot: null }).error, /which room/);
});

test('askKobo → add: it goes in the home as it is, the next round reads it there, and one it could have been takes its place from the card', async () => {
  const h = flat(), r = roomOf(h, 'Living room'), before = r.items.length, spot = { room: r.id, x: 1.9, z: 1.7 };
  const { res, sent, applied, last } = await chat(h, [act('add', { role: 'lamp', at: 'spot' }), done], { room: r.id, spot }), card = res.cards[0], it = r.items.at(-1);
  assert.equal(r.items.length, before + 1); assert.equal(card.item, it.id); assert.deepEqual(applied, [['this']]); assert.equal(card.here, true);
  assert.match(last[0].where, /at the spot picked$/); assert.match(last[0].put, new RegExp(`^${it.p.name.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}.* cm, €`));
  const room = (b) => b.facts.rooms.find(x => x.name === 'Living room'); assert.equal(room(sent[0]).pieces.length + 1, room(sent[1]).pieces.length, 'the round after knows it'); assert.ok(room(sent[1]).pieces.some(p => p.name === it.p.name && p.price === it.p.price));
  stands(h, r, it, it.p.name); assert.ok(offBy(box(it), 1.9, 1.7) <= SPOT_FAR);
  // the card's others: each may take its place, there and then
  const next = addSwap(h, card, card.others[0]); assert.equal(r.items.length, before + 1); assert.notEqual(next.item, it.id); assert.ok(!r.items.includes(it));
  assert.equal(r.items.at(-1).p.name, card.others[0].name); assert.ok(next.others.some(p => furnishId(p) === furnishId(it.p)), 'the first can come back'); assert.match(next.where, /at the spot picked$/);
  assert.equal(addSwap(h, card, card.others[1]), null, 'not from a card whose piece has gone');
  // two in one message: the second by the new one's id
  const two = await chat(h, [act('add', { role: 'chest' }), (b) => act('add', { like: room(b).pieces.at(-1).id, but: 'other', instead: room(b).pieces.at(-1).id }), done], { room: r.id });
  assert.equal(two.res.cards.length, 2); assert.equal(r.items.length, before + 2, 'one more, not two'); assert.equal(two.last[1].taken_out, two.res.cards[0].p.name);
});

test('askKobo → add: what isn’t there, can’t go there or is locked leaves the room as it was, and says so', async () => {
  const h = flat(), r = roomOf(h, 'Living room'), was = JSON.stringify(h.rooms), run = async (o, more = {}) => { const x = await chat(h, [act('add', o), done], { room: r.id, ...more }); assert.equal(JSON.stringify(h.rooms), was, JSON.stringify(o)); return x; };
  const facts = homeFacts(h, { room: r.id }).facts.rooms.find(x => x.name === 'Living room'), win = facts.openings.find(o => o.kind === 'window').id;
  const no = await run({ role: 'wardrobe', at: win }); assert.match(no.last[0].error, /^Nothing went in/); assert.match(no.last[0].why, /in front of a window/); assert.equal(no.res.cards[0].item, null); assert.deepEqual(no.applied, []);
  const tight = await run({ role: 'bookcase', colour: 'white', at: win, side: 'left' }); assert.match(tight.last[0].why, /^it’s \d+ cm too wide( and \d+ cm too deep)? for what’s free there: \d+ cm wide, \d+ cm deep and \d+ cm high$/);
  assert.match((await run({ words: 'piano' })).last[0].error, /no “piano”/); assert.match((await run({ like: 'STEINWAY' })).last[0].error, /nothing called “STEINWAY”/); assert.match((await run({ role: 'sofa', maxPrice: 5 })).last[0].error, /no sofa up to €5/);
  const table = homeFacts(h, {}).facts.rooms.find(x => x.name === 'Kitchen').pieces.find(p => p.kind === 'table').id; assert.equal((await run({ role: 'chair', at: table, side: 'front' })).last[0].why, 'it would stand on the chair and another like it');
  const sofa = r.items.find(i => pieceRole(i.p) === 'sofa'); sofa.locked = true;
  const x = await chat(h, [act('add', { role: 'sofa', but: 'smaller', instead: facts.pieces.find(p => p.kind === 'sofa').id }), done], { room: r.id }); assert.match(x.last[0].error, /locked in place/); assert.ok(r.items.includes(sofa));
});

test('askKobo → add: smaller, bigger and cheaper than the one there are; a piece of their own is drawn plain at its size; what hangs only by its words', async () => {
  const h = flat(), r = roomOf(h, 'Bedroom'), id = (role) => homeFacts(h, { room: r.id }).facts.rooms.find(x => x.name === 'Bedroom').pieces.find(p => (p.role || p.kind) === role).id, item = (role) => r.items.find(i => pieceRole(i.p) === role), add = async (o) => (await chat(h, [act('add', o), done], { room: r.id })).res.cards[0];
  const swap = async (role, but) => { const was = item(role).p; await add({ like: id(role), but, instead: id(role) }); return [was, item(role).p]; };
  const [w0, w1] = await swap('wardrobe', 'other'), [, w2] = await swap('wardrobe', 'cheaper'); assert.notEqual(w1.name, w0.name); assert.ok(w2.price < w1.price, `${w2.price} < ${w1.price}`);
  const [b0, b1] = await swap('bed', 'smaller'); assert.ok(b1.w < b0.w + E && b1.d < b0.d + E && b1.w * b1.d < b0.w * b0.d, `${b1.w} × ${b1.d} is smaller than ${b0.w} × ${b0.d}`);
  const [, b2] = await swap('bed', 'bigger'); assert.ok(b2.w * b2.d > b1.w * b1.d);
  const q = roomOf(h, 'Living room'), own = (await chat(h, [act('add', { role: 'wardrobe', mine: true, w: 120, h: 210, at: `${homeFacts(h, {}).facts.rooms.find(x => x.name === 'Living room').id}/front` }), done], { room: q.id })), p = q.items.at(-1).p;
  assert.deepEqual([p.name, p.w, p.h, p.price ?? null], ['Wardrobe', 1.2, 2.1, null]); assert.match(own.last[0].assumed, /cm deep: the person didn’t say$/);
  const plant = (await chat(h, [act('add', { words: 'colgante' }), done], { room: q.id })).res.cards[0]; assert.ok(furnishHung(plant.p), plant.p.name);
});

test('askClean → room: a new one or one here, its sizes in the person’s units, walls by name or id, openings and pieces; what isn’t so is dropped', () => {
  const h = flat(), { facts, ids: map } = homeFacts(h, {}), ctx = { h, ids: map, found: [], open: null, spot: null }, room = (o) => askClean({ act: 'room', ...o }, ctx), bed = facts.rooms.find(x => x.name === 'Bedroom'), door = bed.openings.find(o => o.kind === 'door');
  const c = room({ name: 'Study', w: 320, l: 410, h: 250, beside: bed.id, side: 'left', openings: [{ kind: 'window', wall: 'left', side: 'right', from: 40, w: 150, h: 120, sill: 90 }, { kind: 'hatch' }], pieces: [{ role: 'desk', w: 140, d: 70, wall: 'r1/back' }, { kind: 'bed' }, { role: 'spaceship' }] });
  assert.deepEqual(plain(c.act), { do: 'room', name: 'Study', beside: roomOf(h, 'Bedroom').id, side: 'left', w: 3.2, l: 4.1, h: 2.5, openings: [{ kind: 'window', wall: 'left', side: 'right', from: 0.4, w: 1.5, h: 1.2, y: 0.9 }], remove: [], pieces: [{ role: 'desk', want: { w: 1.4, d: 0.7 }, wall: 'back' }, { role: 'bed' }] });
  assert.ok(c.dropped >= 2, 'the hatch and the spaceship');
  const keeper = h.rooms.find(x => x.openings.some(o => o.id === map.get(door.id).o.id)).id; assert.deepEqual(plain(room({ room: bed.id, openings: [{ id: door.id, w: 90 }], remove: [bed.openings.find(o => o.kind === 'window').id] }).act.openings), [{ id: map.get(door.id).o.id, room: keeper, w: 0.9 }], 'a door by its id, with the room that keeps it');
  assert.match(room({ room: 'r99', w: 300 }).error, /by its id/); assert.match(room({}).error, /what the room is/); assert.match(room({ room: bed.id }).error, /what the room is/);
});

test('askKobo → room: the room they describe is drawn, what they didn’t say is named as a guess, and it can be furnished in the same message', async () => {
  const h = newHome(), r = h.rooms[0]; h.name = r.name;
  const { res, sent, applied, last } = await chat(h, [act('room', { room: 'r1', name: 'Study', w: 320, l: 410, openings: [{ kind: 'window', wall: 'left' }, { kind: 'door', wall: 'front', side: 'right' }], pieces: [{ role: 'desk', w: 140, d: 70, h: 75, wall: 'back' }] }),
    act('furnish', { looks: [{ name: 'New', rooms: [{ room: 'r1', keep: 'all', pieces: [{ role: 'desk-chair' }] }] }] }), done], { room: r.id });
  assert.equal(sent[0].facts.rooms[0].blank, true); assert.equal(sent[1].facts.rooms[0].blank, undefined, 'it’s theirs now');
  assert.deepEqual([r.name, h.name, r.w, r.l, r.h], ['Study', 'Study', 3.2, 4.1, 2.5], 'a home named after its one room goes on being so'); assert.deepEqual(plain(applied[0]), ['room', r.id]);
  assert.deepEqual([last[0].drawn, last[0].size], ['Study', '320 cm × 410 cm, 250 cm high']); assert.equal(last[0].guessed.length, 3);
  for (const [i, re] of [/^the ceiling, 250 cm high$/, /^the door on the front wall: 82 cm wide, 203 cm high, 10 cm from the wall’s right end$/, /^the window on the left wall: 120 cm wide, 130 cm high, 90 cm from the floor, in the middle of the wall$/].entries()) assert.match(last[0].guessed[i], re);
  assert.match(last[0].put[0], /^Desk, 140 × 70 × 75 cm: against the back wall$/); assert.equal(res.cards[0].made, true); assert.equal(res.cards[0].plan.openings.length, 2);
  const chair = r.items.find(i => pieceRole(i.p) === 'desk-chair'), desk = r.items.find(i => i.p.name === 'Desk'); assert.ok(chair && faces(chair, desk), 'the chair is at their desk'); for (const it of r.items) stands(h, r, it, it.p.name);
  const beds = act('room', { room: 'r1', pieces: [{ role: 'bed', w: 150, d: 200, h: 90 }, { role: 'bedside' }, { role: 'bedside' }] }), k = newHome(), two = await chat(k, [beds, done], { room: k.rooms[0].id, answers: DUNNO });
  assert.equal(two.last[0].put.length, 3); assert.equal(two.last[0].guessed.filter(g => /bedside/.test(g)).length, 1, 'a guess for two alike is said once');
  assert.deepEqual(plain(two.last[0].guessed.slice(0, 2)), ['its size, 350 cm × 400 cm', 'the ceiling, 250 cm high'], 'the size a home starts with is a guess too');
  assert.equal(two.res.cards[0].guessed[0], two.last[0].guessed[0]);
  // one they gave its size in New home: only its window and its door are guesses
  const m = newHome('My room', 3.6, 4.2, 2.6), sized = (await chat(m, [beds, done], { room: m.rooms[0].id })).last[0].guessed; assert.ok(sized.length >= 2 && !sized.some(g => /size|ceiling|length|its width/.test(g)), sized.join(' | '));
});

test('askKobo → room: with no id, it’s the home’s only room while nobody has given its size, or when it’s as big as they say; else it’s another', async () => {
  const run = async (h, o, more = {}) => {
    const x = await chat(h, [act('room', o), done], { room: h.rooms[0].id, ...more }), blank = x.sent.map(b => b.facts.rooms[0].blank === true);
    return { h, said: x.last[0], blank, names: plain(h.rooms.map(r => r.name)), first: [h.rooms[0].w, h.rooms[0].l] };
  };
  const bath = { name: 'Bathroom', w: 200, l: 180 }, both = ['My room', 'Bathroom'], window = { openings: [{ kind: 'window', wall: 'left' }] };
  const one = await run(newHome(), { w: 300, l: 350 }); assert.deepEqual([one.names, one.first, one.said.drawn, one.blank], [['My room'], [3, 3.5], 'My room', [true, false]]);
  const next = await run(one.h, bath); assert.deepEqual([next.names, next.first, next.blank], [both, [3, 3.5], [false, false]], 'it’s theirs now: the next is another');
  // given its size in New home: described at that size it’s that one, its window in place of the one it came with; at another, it’s another
  const mine = await run(newHome('My room', 3.2, 4.1), { w: 320, l: 410, ...window }), ops = mine.h.rooms[0].openings.filter(o => o.kind === 'window').map(o => o.wall);
  assert.deepEqual([mine.names, plain(ops), mine.blank], [['My room'], ['left'], [false, false]]);
  assert.deepEqual((await run(newHome('My room', 3.2, 4.1), bath)).names, both); assert.deepEqual((await run(newHome('My room', 2, 1.8), { ...bath, beside: 'r1' })).names, both, 'the same size, beside it');
  for (const o of [{ beside: 'r1' }, { side: 'left' }]) assert.deepEqual((await run(newHome(), { ...bath, ...o })).names, both, JSON.stringify(o));
  const painted = newHome(); painted.rooms[0].walls.back.lo.f.color = '#aa8855'; assert.deepEqual((await run(painted, bath)).names, both, 'painted: it’s someone’s');
  // a room of theirs as big as a home starts: once the chat has drawn it (it says which it has), it’s theirs too
  const same = await run(newHome(), { w: 350, l: 400 }), drawn = [same.h.rooms[0].id]; assert.deepEqual([same.names, same.blank], [['My room'], [true, false]]);
  const lower = await run(same.h, { room: 'r1', h: 240 }, { drawn }); assert.deepEqual([lower.said.changed, lower.said.drawn, lower.h.rooms[0].h], ['My room', undefined, 2.4]); assert.ok(!lower.said.guessed.some(g => /size|ceiling/.test(g)));
  const again = await run(newHome(), { w: 350, l: 400 }), told = await run(again.h, bath, { drawn: [again.h.rooms[0].id] }); assert.deepEqual([told.names, told.blank], [both, [false, false]]);
  const at = newHome(), x = await chat(at, [act('room', { name: 'Bedroom', w: 350, l: 400 }), act('room', bath), done], { room: at.rooms[0].id }); assert.deepEqual(plain(at.rooms.map(r => r.name)), ['Bedroom', 'Bathroom'], 'two in one message'); assert.equal(x.res.cards.length, 2);
  // one side only: the other is where it started, and said to be; no size at all in a home with a room of theirs: which room, or how big
  for (const [o, re] of [[{ w: 300 }, /^its length, 400 cm$/], [{ l: 300 }, /^its width, 350 cm$/]]) { assert.match((await run(newHome(), o, { answers: DUNNO })).said.guessed[0], re); assert.match((await run(newHome(), o)).said.error, /ask first/, 'asked before it’s guessed'); }
  assert.match((await run(newHome('My room', 3.2, 4.1), window)).said.error, /ask the person for them, or give as "room" the id/);
});

test('askKobo → room: a piece they own with no size given is the catalogue’s middle one, each size of it a guess; one that fits nowhere says by how much', async () => {
  const pool = allProducts();
  for (const { id } of FIND_ROLES) {
    const all = pool.filter(p => pieceRole(p) === id && !furnishHung(p)), { p, assumed } = addOwn(pool, id);
    assert.equal(p.name.toLowerCase(), furnishWhat(id).toLowerCase()); assert.deepEqual(plain(assumed), id === 'rug' ? ['w', 'd'] : ['w', 'd', 'h'], id);
    for (const k of ['w', 'd', 'h']) if (all.length) assert.ok(all.filter(x => x[k] <= p[k] + 1e-9).length * 2 >= all.length && all.filter(x => x[k] >= p[k] - 1e-9).length * 2 >= all.length, `${id} ${k}: as many under as over`);
  }
  const single = addOwn(pool, 'bed', { w: 0.9 }).p, double = addOwn(pool, 'bed', { w: 1.5 }).p; assert.ok(single.w === 0.9 && double.w === 1.5 && single.h < double.h, 'a single’s sizes from the singles');
  const h = newHome(), x = await chat(h, [act('room', { w: 200, l: 180, h: 240, pieces: [{ role: 'wardrobe', w: 250, d: 60, h: 220 }, { role: 'chair', w: 45, d: 50, h: 80 }] }), done], { room: h.rooms[0].id });
  assert.equal(x.last[0].put.length, 1); assert.equal(x.last[0].couldnt_put.length, 1); assert.deepEqual(plain(h.rooms[0].items.map(i => i.p.name)), ['Chair']);
  assert.match(x.last[0].couldnt_put[0], /^Wardrobe, 250 × 60 × 220 cm: the longest stretch of free wall with room enough in front of it is \d+ cm long; the wardrobe is 250 cm wide and 60 cm deep/);
});

test('askKobo → room: another beside it, with a door between; that door changed from this side; a name already there; the most a home can have', async () => {
  const h = makeHome('empty', 'Test', 3.2, 4.1, 2.5), r = h.rooms[0]; r.name = 'Study';
  const one = await chat(h, [act('room', { name: 'Bedroom', w: 300, l: 350, beside: 'r1', side: 'left', pieces: [{ role: 'bed', w: 150, d: 200 }, { role: 'wardrobe', w: 180, d: 60, h: 230 }] }), done], { room: r.id }), q = h.rooms[1];
  assert.deepEqual([q.name, q.w, q.l, q.h], ['Bedroom', 3, 3.5, 2.5], 'the ceiling of the room beside it'); assert.ok(q.x < r.x && roomsApart(q, r), 'on its left'); assert.equal(one.last[0].beside, 'Study, on its left side');
  const door = q.openings.find(o => o.kind === 'door'); assert.ok(door && door.wall === 'right', 'a door in the wall they share'); assert.equal(sharedOpenings(h, r).filter(o => o.from === q.id).length, 1, 'which the other room has too'); assert.ok(one.last[0].guessed.some(g => /^a door on the right wall/.test(g)));
  assert.equal(one.last[0].put.length, 2); for (const it of q.items) stands(h, q, it, it.p.name); assert.match(one.last[0].guessed.at(-1), /^the bed, \d+ cm high$/, 'the bed’s height wasn’t said');
  // from the study: the door is in its left wall; its left end, as you face it, is the front one
  const far = await chat(h, [(b) => act('room', { room: 'r1', openings: [{ id: b.facts.rooms[0].openings.find(o => o.to).id, w: 90, side: 'left' }] }), done], { room: r.id }), seen = sharedOpenings(h, r).find(o => o.id === door.id);
  assert.ok(near(q.openings.find(o => o.id === door.id).w, 0.9) && near(seen.w, 0.9), 'wider, in both'); assert.ok(seen.off + seen.w / 2 < r.l / 2, 'towards the front'); assert.ok(far.last[0].guessed.some(g => /^the door on the left wall: \d+ cm from the wall’s left end$/.test(g)), 'how far from the end nobody said');
  await chat(h, [act('room', { name: 'Bedroom', w: 300, l: 300 }), done], { room: r.id }); assert.equal(h.rooms[2].name, 'Bedroom 2'); for (const a of h.rooms) for (const b of h.rooms) if (a !== b) assert.ok(roomsApart(a, b), `${a.name} and ${b.name} are apart`);
  while (h.rooms.length < MAX_ROOMS) h.rooms.push({ ...plain(r), id: `r-${h.rooms.length}`, x: 40 + h.rooms.length, z: 40 });
  assert.match((await chat(h, [act('room', { name: 'One more', w: 300, l: 300 }), done], { room: r.id })).last[0].error, /at most 24 rooms/); assert.equal(h.rooms.length, MAX_ROOMS);
});

/* A new room beside another, looked at from outside the code that places it: which room is on the other side of each of its openings
   (20 cm past the wall), and which windows of the others it stands in front of. */
const past = (h, r, o) => { const f = wallFrame(r, o.wall), u = o.off + o.w / 2, x = f.x + f.ux * u - f.nx * 0.2, z = f.z + f.uz * u - f.nz * 0.2; return h.rooms.find(q => q !== r && Math.abs(x - q.x) < q.w / 2 && Math.abs(z - q.z) < q.l / 2) || null; };
const blinded = (h) => plain(h.rooms.flatMap(r => r.openings.filter(o => o.kind === 'window' && !isWay(o) && past(h, r, o)).map(o => `${r.name}, ${o.wall}`)));
const added = async (h, o) => { const n = h.rooms.length, x = await chat(h, [act('room', { name: 'Extra', w: 200, l: 180, ...o }), done]); assert.equal(h.rooms.length, n + 1, JSON.stringify(x.last)); const q = h.rooms.at(-1); for (const y of h.rooms) if (y !== q) assert.ok(roomsApart(y, q), `clear of ${y.name}`); return { ...x, q, ways: [...q.openings, ...sharedOpenings(h, q)].filter(isWay), said: x.last[0], card: x.res.cards[0] }; };
test('askKobo → room: one beside another goes where it hides no window and a door fits between the two; when it can’t, that’s said', async () => {
  const beside = (id, o = {}) => ({ beside: id, ...o });
  // the kitchen’s front wall is free: a door in it
  const k = await added(flat(), beside('r3')), door = k.q.openings.find(o => o.kind === 'door'); assert.equal(k.said.beside, 'Kitchen, on its front side'); assert.equal(k.said.note, undefined);
  // the nursery: windows on its right, pieces along its front wall. In front of it then, no window hidden, and no door drawn through a wardrobe
  const h = flat(), n = await added(h, beside('r5')); assert.equal(n.said.beside, 'Nursery, on its front side'); assert.deepEqual([n.ways.length, blinded(h)], [0, []]);
  assert.deepEqual(n.said.note, ['it has no door yet: there’s no free wall for one between it and Nursery']); assert.deepEqual(plain(n.card.notes), n.said.note);
  // on the side they said, whatever it hides; a side that’s taken isn’t used, and both are said
  const g = flat(), right = await added(g, beside('r5', { side: 'right' })); assert.equal(right.said.beside, 'Nursery, on its right side'); assert.deepEqual(blinded(g), ['Nursery, right']); assert.ok(right.said.note.includes('the window on Nursery’s right wall looks into it'));
  const taken = await added(flat(), beside('r3', { side: 'right' })); assert.notEqual(taken.said.beside, 'Kitchen, on its right side'); assert.equal(taken.said.note[0], 'there’s no room for it on Kitchen’s right side');
  // never in front of the home’s only way out
  const f = flat(), hall = await added(f, beside('r1')); assert.ok(f.rooms.some(r => r.openings.some(o => o.kind === 'door' && !past(f, r, o))), 'the front door still leads out'); assert.equal(hall.said.beside, 'Hall, on its back side');
  // the doors above are where they open: on no piece, and into the other room
  for (const x of [k, hall]) { const home = x === k ? null : f; if (home) for (const o of x.q.openings.filter(isWay)) assert.ok(past(home, x.q, o), 'it leads into the hall'); } assert.ok(door);
});
test('askKobo → room: what they didn’t say of a new room’s openings goes by where it is: its door between the two, its window on a wall with nothing behind', async () => {
  const one = () => { const { h, r } = bare(3.2, 4.1); r.name = 'Study'; return h; }, win = { kind: 'window' };
  for (const side of ['left', 'right', 'back', 'front']) {
    const h = one(), { q } = await added(h, { beside: 'r1', side, openings: [win, { kind: 'door' }] }), w = q.openings.find(o => o.kind === 'window'), d = q.openings.find(o => o.kind === 'door');
    assert.equal(past(h, q, w), null, `${side}: the window looks out`); assert.equal((past(h, q, d) || {}).name, 'Study', `${side}: the door leads into the study`);
  }
  // a window they put on a wall: the room goes on a side that leaves it looking out
  for (const wall of WALL_IDS) { const h = one(), { q } = await added(h, { beside: 'r1', openings: [{ ...win, wall }] }), w = q.openings.find(o => o.kind === 'window'); assert.equal(w.wall, wall); assert.equal(past(h, q, w), null, `${wall}: it looks out`); assert.deepEqual(blinded(h), []); }
  // unless they say the side too: then it’s drawn so, and said
  const h = one(), odd = await added(h, { beside: 'r1', side: 'right', openings: [{ ...win, wall: 'left' }] }); assert.ok(odd.said.note.includes('the window on its left wall looks into Study'));
  // a door of theirs already there, or its own window put where another room is
  const g = flat(), x = await chat(g, [(b) => act('room', { room: 'r4', openings: [{ kind: 'window', wall: 'front' }] }), done]); assert.deepEqual(x.last[0].note, ['the window on its front wall looks into Nursery']);
  const same = await chat(g, [act('room', { room: 'r4', h: 250 }), done]); assert.equal(same.last[0].note, undefined, 'said once, not at every change after it');
});

test('askKobo → room: a door or a window in a wall of another room’s alone is never changed or taken out from this one', async () => {
  const run = async (o) => { const h = flat(), was = JSON.stringify(h), x = await chat(h, [act('room', o), done]); return { h, same: JSON.stringify(h) === was, last: x.last[0], applied: x.applied }; };
  for (const o of [{ room: 'r3', remove: ['door1'] }, { room: 'r3', openings: [{ id: 'door1', w: 90 }] }, { name: 'Porch', w: 300, l: 300, beside: 'r3', remove: ['door1'] }, { name: 'Porch', w: 300, l: 300, beside: 'r3', openings: [{ id: 'door1', kind: 'door', wall: 'front', w: 80 }] }]) {
    const x = await run(o); assert.equal(x.last.error, 'that door or window isn’t in this room’s walls', JSON.stringify(o)); assert.ok(x.same, 'the home is as it was'); assert.deepEqual(x.applied, []);
  }
  // the hall's own, the kitchen's door in the hall's wall, and that one while the kitchen moves off it, may go
  const door = (h) => h.rooms.flatMap(r => r.openings.map(o => `${r.name} ${o.kind} ${o.wall}`));
  for (const [o, gone] of [[{ room: 'r1', remove: ['door1'] }, 'Hall door front'], [{ room: 'r1', remove: ['door7'] }, 'Kitchen door right'], [{ room: 'r1', w: 100, remove: ['door7'] }, 'Kitchen door right']]) {
    const x = await run(o); assert.equal(x.last.error, undefined, JSON.stringify(o)); assert.deepEqual(plain(door(flat()).filter(d => !door(x.h).includes(d))), [gone]);
  }
});

test('askKobo → room: a room made bigger or smaller keeps its pieces at the walls they stood against, and what can’t be changes nothing', async () => {
  const h = flat(), r = roomOf(h, 'Living room'), me = homeFacts(h, {}).facts.rooms.find(x => x.name === 'Living room').id, walls = () => r.items.map(it => { const b = box(it), d = { left: b.x0 + r.w / 2, right: r.w / 2 - b.x1, back: b.z0 + r.l / 2, front: r.l / 2 - b.z1 }; return Object.fromEntries(Object.entries(d).filter(([, v]) => v < 0.05).map(([k, v]) => [k, Math.round(v * 100)])); });
  const was = walls(); assert.ok(was.some(x => 'left' in x));
  await chat(h, [act('room', { room: me, w: 480, l: 460 }), done], { room: r.id }); assert.deepEqual([r.w, r.l], [4.8, 4.6]); assert.deepEqual(walls(), was, 'as near the same walls as before');
  for (const it of r.items) { const b = box(it); assert.ok(b.x0 >= -2.4 - E && b.x1 <= 2.4 + E && b.z0 >= -2.3 - E && b.z1 <= 2.3 + E, it.p.name); }
  const now = JSON.stringify(h.rooms), refused = async (o, re) => { const x = await chat(h, [act('room', { room: me, ...o }), done], { room: r.id }); assert.match(x.last[0].error, re); assert.equal(JSON.stringify(h.rooms), now, 'nothing changed'); assert.deepEqual(x.applied, []); };
  await refused({ w: 80 }, /100 cm to 1500 cm long/); await refused({ w: 4.8 }, /given in cm/); await refused({ h: 600 }, /200 cm to 500 cm high/); await refused({ openings: [{ kind: 'window', wall: 'left', w: 500 }] }, /wider than the left wall, which is 460 cm long/); await refused({ w: 500, openings: [{ kind: 'window', wall: 'left', from: 400, w: 120 }] }, /past the end of the left wall/);
  r.lockMeasures = true; const locked = await chat(h, [act('room', { room: me, w: 500 }), done], { room: r.id }); assert.match(locked.last[0].error, /measurements are locked/); assert.equal(r.w, 4.8);
  const no = await chat(flat(), [act('room', { name: 'Hall', w: 120 }), done]); assert.match(no.last[0].error, /ask the person for them/);
});

/* What the real model got wrong, 25 December 2026: each here with the words it had. */
const says = (h, r, text, answers, o = {}) => chat(h, [...answers, done], { room: r && r.id, text, ...o }), factsOf = (h, r, name) => homeFacts(h, { room: r && r.id }).facts.rooms.find(x => x.name === name);
test('askHeard: the lengths someone wrote, by their unit or as any without one; written in words, it can’t say', () => {
  const heard = L.get('askHeard'), has = (t, ...v) => v.map(x => heard([t])(x));
  assert.deepEqual([has('a 220 cm sofa', 2.2, 0.95), has('its 4x3 m', 4, 3), has('3,20 m by 410', 3.2, 4.1), has('3 m 20 de ancho', 3.2, 2.5), has('80×45×90', 0.8, 0.45, 0.9)], [[true, false], [true, true], [true, true], [true, false], [true, true, true]]);
  assert.deepEqual(has('10 ft by 5′ 6″', 3.048, 1.6764, 0.1), [true, true, false]); assert.deepEqual(has('12 m2 for €90', 0.12, 12, 0.9), [false, false, false], 'an area and a price aren’t lengths');
  assert.deepEqual(has('bed 90x190 in the corner', 0.9, 1.9), [true, true], '"in" is a word here'); assert.deepEqual(has('35 in wide', 0.889), [true]);
  for (const t of ['three metres by four', 'tres metros por cuatro', 'fa quatre metres', 'half a metre']) assert.equal(heard([t]), null, t);
});
test('askKobo → pass: a size nobody gave is asked for; with some given, Kobo guesses the rest from the catalogue and says so', async () => {
  const h = flat(), r = roomOf(h, 'Living room'), door = factsOf(h, r, 'Hall').openings.find(o => o.kind === 'door' && !o.to).id, pass = (piece) => act('pass', { opening: door, piece });
  assert.match((await says(h, r, 'Will my new sofa go through the front door?', [pass({ role: 'sofa', w: 210, d: 95, h: 85 })])).last[0].error, /ask first/);
  const x = await says(h, r, 'Will a 220 cm sofa go through the front door?', [pass({ role: 'sofa', w: 220, d: 95, h: 85 })]), c = x.res.cards[0], own = addOwn(allProducts(), 'sofa', { w: 2.2 }).p;
  assert.deepEqual(plain([c.piece.w, c.piece.d, c.piece.h]), plain([2.2, own.d, own.h]), 'never the model’s 95 × 85'); assert.match(x.last[0].guessed, /deep, .* high: they didn’t say/); assert.match(c.note, /^I guessed it’s /); assert.match(c.piece.name, /sofa/i);
  assert.ok((await says(h, r, 'Will my sofa go through?', [pass({ role: 'sofa' })], { answers: DUNNO })).last[0].guessed, 'asked, and they don’t know');
  assert.equal((await says(h, r, 'A sofa 220 × 95 × 85, through the front door?', [pass({ w: 220, d: 95, h: 85 })])).last[0].guessed, undefined);
});
test('askKobo → add and room: a size nobody said is dropped and guessed, or asked for; a change by so much, or as another room is, is theirs', async () => {
  const h = flat(), r = roomOf(h, 'Bedroom'), me = factsOf(h, r, 'Bedroom').id;
  const own = await says(h, r, 'Put my chest, 80 cm wide, on the front wall', [act('add', { mine: true, role: 'chest', w: 80, d: 45, h: 90, at: `${me}/front` })]); assert.match(own.last[0].assumed, /deep, .* high/, 'its depth and height are guesses');
  const longer = await says(h, r, 'Make it 50 cm longer', [act('room', { room: me, l: 440 })]); assert.equal(r.l, 4.4); assert.match(longer.last[0].you_just_changed[0], /^its length, from 390 cm to 440 cm$/);
  assert.match((await says(h, r, 'Make it a bit wider', [act('room', { room: me, w: 380 })])).last[0].error, /how wide it is: ask first/); assert.equal(r.w, 3.6);
  await says(h, r, 'It’s as wide as the living room', [act('room', { room: me, w: 440 })]); assert.equal(r.w, 4.4);
  const k = newHome(), b = k.rooms[0], win = (o) => act('room', { room: 'r1', w: 300, l: 400, openings: [{ kind: 'window', wall: 'back', ...o }] });
  const y = await says(k, b, 'My room is 3x4 m with a window at the back', [win({ w: 120, h: 130, sill: 90 })]); assert.ok(y.last[0].guessed.some(g => /window.*120 cm wide.*130 cm high.*90 cm from the floor/.test(g)), 'as likely as they are, they’re guesses');
  assert.match((await says(newHome(), null, 'This is my room, with a window at the back', [act('room', { openings: [{ kind: 'window', wall: 'back' }] })])).last[0].error, /ask first/);
});
test('askKobo → add: which end of a piece is left to Kobo unless they said; a wall’s end can be named by the wall it meets', async () => {
  const h = flat(), r = roomOf(h, 'Living room'), sofa = factsOf(h, r, 'Living room').pieces.find(p => p.kind === 'sofa').id, plant = act('add', { role: 'plant', at: sofa, side: 'right' });
  assert.ok((await says(h, r, 'Pon una planta al lado del sofá', [plant])).last[0].put, 'at the end with room'); const g = flat(), q = roomOf(g, 'Living room');
  assert.ok((await says(g, q, 'Pon una planta a la derecha del sofá', [plant])).last[0].error, 'on the right, as they said: no room');
  for (const [wall, end, at] of [['right', 'back', 'left'], ['right', 'front', 'right'], ['left', 'back', 'right'], ['left', 'front', 'left']]) {
    const k = newHome(), b = k.rooms[0], { ids } = homeFacts(k, { room: b.id }), id = [...ids].find(([, e]) => e.type === 'opening' && e.o.kind === 'door')[0];
    assert.equal(askClean({ act: 'room', room: 'r1', openings: [{ id, wall, side: end }] }, { h: k, ids, found: [], open: b.id, spot: null }).act.openings[0].side, at, `${end} end of the ${wall} wall`);
  }
});
test('askKobo: an action in a room that isn’t on screen and nobody named is looked at again, once', async () => {
  const h = flat(), r = roomOf(h, 'Bedroom'), other = factsOf(h, r, 'Living room').id, there = act('add', { role: 'plant', at: other });
  const x = await says(h, r, 'Put a plant in here', [there, there]); assert.equal(x.sent.length, 3); assert.match(x.sent[1].results[0].error, /that’s in Living room, and the room on screen is Bedroom/); assert.ok(x.last[1].put, 'sent again, it’s meant');
  assert.equal((await says(flat(), null, 'Put a plant in the living room', [act('add', { role: 'plant', at: other })])).sent.length, 2, 'named');
});
test('askKobo → design: the piece’s own sizes aren’t a space to fill, nor is a stretch when they named no place', () => {
  const h = flat(), r = roomOf(h, 'Bedroom'), { ids } = homeFacts(h, { room: r.id }), stretch = [...ids].find(([, e]) => e.type === 'stretch' && e.room === r.id)[0];
  const space = (text, sp) => askClean({ act: 'design', what: 'a bookcase', space: sp }, { h, ids, found: [], open: r.id, spot: null, said: L.get('searchText')(text), heard: L.get('askHeard')([text]) }).act.space;
  assert.equal(space('Hazme una estantería de 60 cm de ancho y 30 de fondo', { w: 60, d: 30 }), undefined); assert.equal(space('Hazme una estantería de 60 cm de ancho', { stretch }), undefined);
  assert.ok(space('Una estantería para un hueco de 60 cm', { w: 60 })); assert.ok(space('A bookcase for this wall', { stretch }));
});
test('askKobo: an answer that couldn’t be read is asked for once more; the last round says it’s the last', async () => {
  const h = flat(), lost = (o) => () => { throw Object.assign(new Error('lost'), o); }, bad = { code: 'unavailable', status: 502 };
  assert.equal((await says(h, null, 'Hello', [lost(bad)])).res.say, 'Done.'); await assert.rejects(says(h, null, 'Hello', [lost(bad), lost(bad)]).catch(e => { throw e.code ? new Error(e.code) : e; }), /unavailable/);
  const sum = act('sum', { what: 'floor' }), x = await says(h, null, 'Hello', [sum, sum, sum]); assert.equal(x.sent.length, 4); assert.match(x.last.at(-1).note, /your last answer/); assert.ok(!x.sent[2].results.some(y => y.note && /last answer/.test(y.note)));
});
test('askKobo: their own piece under a window is guessed no higher than its sill; a window of theirs where a guessed one is says how to take it out', async () => {
  const h = flat(), r = roomOf(h, 'Bedroom'), win = factsOf(h, r, 'Bedroom').openings.find(o => o.kind === 'window'), sill = r.openings.find(o => o.kind === 'window').y;
  const x = await says(h, r, 'Put my chest, 110 wide and 30 deep, under the window', [act('add', { mine: true, role: 'chest', w: 110, d: 30, at: win.id })]); assert.ok(x.res.cards[0].p.h <= sill + E, `${x.res.cards[0].p.h} under ${sill}`); assert.match(x.last[0].assumed, /high/);
  const k = newHome(), b = k.rooms[0], drawn = await says(k, b, '3.5 x 4.2, the door on the left', [act('room', { room: 'r1', w: 350, l: 420, openings: [{ kind: 'door', wall: 'left' }] })]); assert.ok(drawn.last[0].drawn);
  const add = (gone) => act('room', { room: 'r1', openings: [{ kind: 'window', wall: 'back', side: 'right', w: 160, sill: 0 }], ...(gone ? { remove: [gone] } : {}) }), y = await says(k, b, 'and a balcony door 160 wide at the back', [add(), (q) => add(q.facts.rooms[0].openings.find(o => o.kind === 'window').id)], { drawn: [b.id] });
  assert.match(y.last[0].error, /with its id in "remove"/); assert.deepEqual(plain(b.openings.filter(o => o.kind === 'window').map(o => [o.w, o.y])), [[1.6, 0]]); assert.equal(y.res.say, 'Done.');
});
test('askClean: panelling over a rail with paint under it is turned round; an opening both changed and taken out is asked for again', async () => {
  const h = flat(), r = roomOf(h, 'Bedroom'), { ids } = homeFacts(h, { room: r.id }), id = [...ids].find(([, e]) => e.type === 'opening' && e.room === r.id)[0], me = factsOf(h, r, 'Bedroom').id, c = { h, ids, found: [], open: r.id, spot: null };
  const top = (f) => { const l = askClean({ act: 'decorate', rooms: [me], looks: [{ name: 'x', walls: { all: f } }] }, c).act.looks[0].all; return [l.is, l.colour, l.below.is, l.below.colour]; }, right = ['paint', '#9caf88', 'panelling', '#ffffff'];
  assert.deepEqual(top({ is: 'panelling', colour: '#9caf88', at: 90, below: { is: 'paint', colour: '#ffffff' } }), right); assert.deepEqual(top({ is: 'paint', colour: '#9caf88', at: 90, below: { is: 'panelling', colour: '#ffffff' } }), right);
  assert.match(askClean({ act: 'room', room: me, openings: [{ id, wall: 'back' }], remove: [id] }, c).error, /both changed and taken out/);
  const q = roomOf(h, 'Living room'), wall = `${factsOf(h, q, 'Living room').id}/right`, x = await says(h, q, 'Put an armchair on the right wall', [act('add', { role: 'armchair', at: wall })]); assert.equal(x.last[0].faces, 'the left wall', JSON.stringify(x.last[0]));
});
test('homeFacts: an opening’s id says what it is, and they’re numbered together', () => {
  for (const h of [flat(), newHome()]) for (const r of homeFacts(h, {}).facts.rooms) for (const o of r.openings) assert.match(o.id, new RegExp(`^${o.kind}\\d+$`));
  const all = homeFacts(flat(), {}).facts.rooms.flatMap(r => r.openings.map(o => o.id.replace(/\D/g, ''))); assert.ok(new Set(all).size >= flat().rooms.flatMap(r => r.openings).length);
});
test('askKobo → add: whether it would fit is worked out and changes nothing; facing a window is against the wall across from it', async () => {
  const h = flat(), r = roomOf(h, 'Living room'), was = JSON.stringify(h.rooms), me = factsOf(h, r, 'Living room').id, tryIt = (o) => act('add', { mine: true, role: 'chest', try: true, at: `${me}/right`, ...o });
  const yes = await says(h, r, 'Would my chest go on the right wall? 60 × 40 × 90', [tryIt({ w: 60, d: 40, h: 90 })]); assert.match(yes.last[0].would_fit, /60 × 40 × 90/); assert.match(yes.last[0].where, /right wall/); assert.deepEqual([yes.res.cards.length, yes.applied.length], [0, 0]);
  const no = await says(h, r, 'And one 60 × 40 × 290?', [tryIt({ w: 60, d: 40, h: 290 })]); assert.match(no.last[0].error, /^It wouldn’t fit/); assert.equal(JSON.stringify(h.rooms), was, 'nothing changed');
  const q = roomOf(h, 'Bedroom'), win = factsOf(h, q, 'Bedroom').openings.find(o => o.kind === 'window'), { ids } = homeFacts(h, { room: q.id }); assert.match(win.wall, /right$/);
  assert.deepEqual(plain(askClean({ act: 'add', role: 'armchair', at: win.id, side: 'facing' }, { h, ids, found: [], open: q.id, spot: null }).act.at.to), { at: 'wall', wall: 'left' });
});
test('askKobo → room: a window they spoke of in passing, or said isn’t there, is asked about once before a guess stands in for it', async () => {
  const draw = (o = {}) => act('room', { room: 'r1', w: 300, l: 350, ...o }), at = (b) => b.facts.rooms[0].openings.find(o => o.kind === 'window').id;
  const k = newHome(), x = await says(k, k.rooms[0], 'Fa 3 per 3,5 m, amb un radiador sota la finestra de la paret dreta', [draw({ openings: [{ kind: 'radiator', wall: 'right' }] }), (b) => draw({ openings: [{ kind: 'radiator', wall: 'right' }, { id: at(b), wall: 'right' }] })]);
  assert.match(x.sent[1].results[0].error, /spoke of a window/); assert.deepEqual(plain(k.rooms[0].openings.filter(o => o.kind === 'window').map(o => o.wall)), ['right']);
  const n = newHome(); await says(n, n.rooms[0], '3 x 3.5, no windows', [draw()]); assert.equal(n.rooms[0].openings.filter(o => o.kind === 'window').length, 0, 'said there is none: Kobo takes it out itself');
  const g = newHome(); assert.equal((await says(g, g.rooms[0], '3 x 3.5', [draw()])).sent.length, 2, 'nothing said of one: Kobo guesses');
});
test('roomOps: the window a room came with is kept when it’s one of the two they say it has', async () => {
  const h = newHome(), at = (b) => b.facts.rooms[0].openings.find(o => o.kind === 'window').id;
  await says(h, h.rooms[0], '5 x 4.8 with two windows on the left wall', [(b) => act('room', { room: 'r1', w: 500, l: 480, openings: [{ id: at(b), wall: 'left' }, { kind: 'window', wall: 'left' }] })]);
  assert.deepEqual(plain(h.rooms[0].openings.filter(o => o.kind === 'window').map(o => o.wall)), ['left', 'left']); assert.equal(h.rooms[0].openings.filter(o => o.kind === 'door').length, 1);
});
test('askKobo → add: “would a 2 m one fit?” is answered for 2 m, never for a narrower one that’s sold', async () => {
  const h = flat(), r = roomOf(h, 'Bedroom'), me = factsOf(h, r, 'Bedroom').id, ask = (w) => says(h, r, `Will a ${w} cm wardrobe go on the front wall?`, [act('add', { role: 'wardrobe', w, try: true, at: `${me}/front` })]);
  const wide = (await ask(300)).last[0]; assert.match(wide.error, /^It wouldn’t fit/); assert.match(wide.piece, /300/); assert.ok(wide.nearest_sold);
  const ok = (await ask(100)).last[0]; assert.match(ok.would_fit, /100/); assert.ok(ok.nearest_sold);
});
test('askKobo → add: wider is wider, and a window is taken out only when they say it isn’t there', async () => {
  const h = flat(), r = roomOf(h, 'Living room'), old = r.items.find(i => i.p.kind === 'bookcase'), was = old.p.w, id = factsOf(h, r, 'Living room').pieces.find(p => /bookcase|estanter|librer/i.test(`${p.kind} ${p.name}`)).id;
  const x = await says(h, r, 'wider', [act('add', { like: id, instead: id, but: 'wider', at: `${factsOf(h, r, 'Living room').id}/front` })]);
  const now = r.items.find(i => i.p.kind === 'bookcase'); if (!x.last[0].error) assert.ok(now.p.w >= was + 0.049, `${now.p.w} against ${was}`); else assert.equal(now.p.w, was);
  const k = newHome(), of = (b, kind) => b.facts.rooms[0].openings.find(o => o.kind === kind).id;
  const y = await says(k, k.rooms[0], '4x5m. no door on the front, its on the right. window on the left', [(b) => act('room', { room: 'r1', w: 400, l: 500, openings: [{ id: of(b, 'door'), wall: 'right' }], remove: [of(b, 'window')] }), (b) => act('room', { room: 'r1', w: 400, l: 500, openings: [{ id: of(b, 'door'), wall: 'right' }, { id: of(b, 'window'), wall: 'left' }] })]);
  assert.match(y.sent[1].results[0].error, /spoke of a window/); assert.deepEqual(plain(k.rooms[0].openings.map(o => `${o.kind} ${o.wall}`).sort()), ['door right', 'window left']);
});
test('askKobo → add: “facing the window” never puts its back to it, whichever wall the model names', async () => {
  for (const [text, wall] of [['my sofa here, 160 x 80, facing the window', 'front'], ['el meu sofà, 160 x 80, de cara a la finestra', 'front'], ['my sofa under the window, 160 x 80', 'back']]) {
    const h = newHome(), r = h.rooms[0]; assert.deepEqual(plain(r.openings.filter(o => o.kind === 'window').map(o => o.wall)), ['back']); r.openings = r.openings.filter(o => o.kind === 'window');
    const x = await says(h, r, text, [act('add', { mine: true, role: 'sofa', w: 160, d: 80, at: 'r1/back' })]); assert.match(JSON.stringify(x.last[0]), new RegExp(`${wall} wall`), text);
  }
});
test('askKobo → room: “no windows” takes the window out itself, whatever the model does with it, and keeps the door it moves', async () => {
  const of = (b, kind) => b.facts.rooms[0].openings.find(o => o.kind === kind).id, left = (b) => ({ id: of(b, 'door'), wall: 'left' });
  for (const o of [(b) => ({ openings: [{ id: of(b, 'window') }, left(b)] }), (b) => ({ openings: [left(b)] }), (b) => ({ openings: [left(b)], remove: [of(b, 'window')] }), (b) => ({ openings: [left(b)], remove: [of(b, 'window'), of(b, 'door')] })]) {
    const k = newHome(); await says(k, k.rooms[0], 'I have this room, 3 by 3.5 m, no windows, door on the left wall', [(b) => act('room', { room: 'r1', w: 300, l: 350, ...o(b) })]);
    assert.deepEqual(plain(k.rooms[0].openings.map(x => [x.kind, x.wall])), [['door', 'left']]);
  }
});
test('askNone: “no windows” is none at all, not none on one side, nor a word that ends in nt', () => {
  const none = L.get('askNone'), fold = L.get('searchText'), of = (list) => list.map(t => none(fold(t), 'window'));
  assert.ok(of(['3 x 3.5, no windows', 'no windows and a door on the left', 'there isn’t a window', 'it doesn’t have any windows', 'sin ventanas, puerta a la izquierda', 'no hi ha cap finestra', 'no real windows']).every(Boolean));
  assert.ok(of(['front window is 120 wide', 'no window on the left, one on the right', 'no door on the front, window on the left', 'no, window on the left', 'no front window', 'el llit mirant cap a la finestra', 'no hay ventana al fondo', 'not sure where the window is']).every(x => !x));
});
test('askKobo → add: like something the catalogue hasn’t got is the nearest to it, and says so', async () => {
  const h = flat(), r = roomOf(h, 'Living room'), chest = allProducts().find(p => /LILLBERGET/.test(p.name)), was = S.cloud;
  S.cloud = { search: async () => ({ v: 'v1', hits: [[chest.ref, 0.6]] }) };
  try {
    const me = factsOf(h, r, 'Living room').id, run = async (words) => (await says(h, r, `a thing like the ${words} on the right wall`, [act('add', { like: words, at: `${me}/right` })])).last[0];
    assert.match((await run('MALM chest of drawers')).note, /has no “MALM chest of drawers”/); assert.equal((await run('LILLBERGET')).note, undefined);
  } finally { S.cloud = was; }
});
test('askKobo → add: “under the window” is at the window even when the model says facing; “facing the window” is across from it, and only in this message', async () => {
  const win = (b) => b.facts.rooms[0].openings.find(o => o.kind === 'window').id, put = async (text, at, o = {}) => {
    const h = newHome(); await chat(h, [(b) => act('add', { role: 'desk', size: 'small', ...at(b) }), done], { room: h.rooms[0].id, text, ...o }); return ROT_WALL[h.rooms[0].items[0].rot]; };
  const facing = (b) => ({ at: win(b), side: 'facing' }), old = { history: [{ q: 'a sofa facing the window', a: 'Done.' }] };
  for (const t of ['put a small desk under the window', 'una mesa pequeña debajo de la ventana', 'una taula petita sota la finestra', 'a small desk in front of the window']) assert.equal(await put(t, facing), 'back', t);
  assert.equal(await put('a small desk facing the window', facing), 'front'); assert.equal(await put('a small desk against the back wall', () => ({ at: 'r1/back' }), old), 'back', 'an older message says nothing of this one');
});
test('askKobo → add: the model is told a piece is the first of its kind, or how many there were', async () => {
  const h = newHome(), go = async () => (await chat(h, [act('add', { like: 'KALLAX', at: 'r1/back' }), done], { room: h.rooms[0].id, text: 'one like a KALLAX on the back wall' })).last[0].of_these_before;
  assert.match(await go(), /^none/); assert.match(await go(), /^1 in the room already/);
});
