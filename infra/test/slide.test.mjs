/* Doors that slide (docs/CATALOG.md, "Sliding doors"): the kit Kobo picks and the sizes its maker's sheet gives, the checks, and how
   they're made. No door may run into anything on its way, and only one of a row's is ever open. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { logic } from './logic-vm.mjs';
import { SLIDE_SAID, designPrompt } from '../lambda/design.mjs';

const L = logic({ shapes: THREE });
L.shops();
const G = L.get, plain = (v) => JSON.parse(JSON.stringify(v));
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const design = (w, d, h, rows, more = {}) => G('cleanDesign')({ size: { w, d, h }, base: { type: 'legs', h: 0.12 }, rows, ...more });
const piece = (s, make = {}) => G('designToPiece')({ id: 'x', ref: 'basic:dresser', kind: 'dresser', name: 'Sideboard', w: 1, d: 0.3, h: 0.3, color: '#ffffff', make }, s);
const codes = (s, level = 'error') => plain(G('designChecks')(s, G('designCtx')(s)).filter(c => c.level === level).map(c => c.code));
const slide = (more = {}) => ({ h: '1fr', fill: 'door', opens: 'slide', shelves: 1, ...more });
const sideboard = (w = 1.4, more = {}, extra = {}) => design(w, 0.42, 0.75, [slide(more)], extra);
// a taller one than this wide needs a back wider than a sheet
const wardrobe = (w = 1.2, more = {}, extra = {}) => design(w, 0.6, 2.1, [{ h: '1fr', fill: 'cells', opens: 'slide', cells: [{ w: '1fr', fill: 'open', rail: true }, { w: 0.4, fill: 'open', shelves: 3 }], ...more }], { base: { type: 'plinth', h: 0.08 }, ...extra });
const split = () => design(1.8, 0.45, 0.8, [{ h: '1fr', fill: 'cells', opens: 'slide', cells: [{ w: '1fr', fill: 'open', shelves: 1 }, { w: '1fr', fill: 'open', shelves: 2 }] }]);
const three = () => design(2.3, 0.5, 1.1, [{ h: '1fr', fill: 'cells', opens: 'slide', doors: 3, cells: [{ w: '1fr', fill: 'open', shelves: 1 }, { w: '1fr', fill: 'open', rail: true }, { w: '1fr', fill: 'open' }] }]);
const mixed = () => design(1.6, 0.45, 1.1, [{ h: 0.18, fill: 'drawer' }, slide(), { h: 0.3, fill: 'open' }]);
const all = () => [['sideboard', sideboard()], ['wardrobe', wardrobe()], ['three doors', three()], ['columns', split()], ['with a drawer over and a shelf under', mixed()],
  ['on the wall', design(1.2, 0.35, 0.6, [slide()], { base: { type: 'wall', h: 1.3 } })]];

/* A piece's boxes where its move leaves it (o: how open), each [lo, hi] by axis: one, or each of those it's merged from (mergedBoxes). */
const boxesOf = (kit, pc, o) => {
  const g = pc.geo(), at = g.attributes.position, m = pc.mat.elements, n = g.index ? at.count : 36, to = pc.act === undefined ? [0, 0, 0] : G('movePose')(kit.moves[pc.act], pc, o).to, out = [];
  for (let from = 0; from < at.count; from += n) {
    const lo = [9, 9, 9], hi = [-9, -9, -9];
    for (let i = from; i < from + n; i++) { const x = at.getX(i), y = at.getY(i), z = at.getZ(i);
      for (let a = 0; a < 3; a++) { const v = m[a] * x + m[4 + a] * y + m[8 + a] * z + m[12 + a] + to[a]; lo[a] = Math.min(lo[a], v); hi[a] = Math.max(hi[a], v); } }
    out.push([lo, hi]);
  }
  return out;
};
const boxOf = (kit, pc, o) => boxesOf(kit, pc, o).reduce((a, b) => [a[0].map((v, i) => Math.min(v, b[0][i])), a[1].map((v, i) => Math.max(v, b[1][i]))]);
const meet = (a, b, e = 0.0004) => [0, 1, 2].every(i => a[0][i] < b[1][i] - e && b[0][i] < a[1][i] - e), any = (a, b) => a.some(x => b.some(y => meet(x, y)));

test('two doors: the small kit’s sizes from its sheet, and the big one’s when the doors are heavy or wide', () => {
  const s = sideboard(), t = G('designCtx')(s).t, lay = G('solveRows')(s, t), r = G('doorCells')(lay)[0], S = G('slideOf')(s, r, t);
  assert.equal(S.part.id, 'mantion-slidup-100'); assert.equal(S.part.refs[S.at], 'SU5101');
  const ls = G('doorLeaves')(s, r, t), iw = 1.4 - 2 * t;
  assert.equal(ls.length, 2);
  for (const lf of ls) { near(lf.w, (iw + 0.04) / 2); near(lf.h, r.h - 0.02); }
  near(ls[0].x0, -iw / 2); near(ls[1].x1, iw / 2); near(ls[0].x1 - ls[1].x0, 0.04);
  assert.ok(ls[0].front && !ls[1].front); near(ls[1].z - ls[0].z, 0.025);
  const w = wardrobe(), wr = G('doorCells')(G('solveRows')(w, t))[0], W = G('slideOf')(w, wr, t);
  assert.equal(W.part.id, 'mantion-slidup-130'); near(W.h, wr.h - 0.008); near(W.rail, 1.2 - 2 * t - 0.001);
  near(W.depth, t <= 0.018 ? 0.048 + t : 0.03 + 2 * t);                    // the sheet's own depth
  const s3 = three(), T = G('slideOf')(s3, G('doorCells')(G('solveRows')(s3, t))[0], t);
  assert.equal(T.n, 3); near(T.w, (2.3 - 2 * t + 0.08) / 3);
});

test('checks: the pieces here pass; too shallow, too narrow, too wide and too low don’t', () => {
  for (const [name, s] of all()) assert.deepEqual(codes(s), [], name);
  assert.deepEqual(codes(design(1.2, 0.15, 0.7, [slide()])), ['slide-depth']);
  assert.ok(codes(sideboard(0.45)).includes('slide-narrow'));
  assert.ok(codes(design(1.2, 0.42, 0.9, [{ h: 0.2, fill: 'door', opens: 'slide' }, { h: '1fr', fill: 'open' }])).includes('slide-short'));
  // no pull is asked for: they have their own, sunk in
  assert.deepEqual(codes(sideboard(1.4, {}, { pull: 'none' })), []);
});

test('no door runs into the cabinet, another door or what is inside it, wherever it is on its way', () => {
  for (const [name, s] of all()) {
    const kit = G('pieceKit')(piece(s)), doors = kit.moves.map((m, i) => [m, i]).filter(([m]) => m.kind === 'glide');
    assert.ok(doors.length >= 2, name);
    // what doors ride on, and what's made to touch them
    const soft = (pc) => pc.screw || /^T/.test(pc.letter);
    const solid = kit.pieces.filter(pc => !soft(pc));
    const still = solid.map(pc => boxesOf(kit, pc, 0));
    for (const [, i] of doors) for (let o = 0; o <= 1.0001; o += 0.05)
      solid.forEach((pc, a) => { if (pc.act !== i) return; const b = boxesOf(kit, pc, o); solid.forEach((q, c) => { if (q.act === i) return; assert.ok(!any(b, still[c]), `${name}: ${pc.key || pc.letter} meets ${q.key || q.letter} at ${o.toFixed(2)}`); }); });
    // the hardware behind each door clears the doors and the shelves too (not what it rides on)
    for (const [, i] of doors) for (const o of [0, 0.25, 0.5, 0.75, 1])
      kit.pieces.forEach(pc => { if (pc.act !== i || !/^T/.test(pc.letter)) return; const b = boxesOf(kit, pc, o); solid.forEach((q, c) => { if (q.act === i) return; assert.ok(!any(b, still[c]), `${name}: ${pc.letter} meets ${q.key || q.letter} at ${o}`); }); });
  }
});

test('the rails and the floor guide keep out of the doors’ way, and the stop stops the other door', () => {
  for (const [name, s] of all()) {
    const kit = G('pieceKit')(piece(s)), boards = kit.pieces.filter(pc => /^door:/.test(pc.key || '')), fixed = kit.pieces.filter(pc => /^T/.test(pc.letter) && pc.act === undefined);
    assert.ok(fixed.length >= 3, name);
    for (const pc of boards) for (const o of [0, 0.5, 1]) for (const q of fixed) {
      assert.ok(!any(boxesOf(kit, pc, o), boxesOf(kit, q, 0)), `${name}: ${pc.key} meets ${q.letter}`);
    }
    const stop = kit.pieces.find(pc => pc.letter === 'T4' && pc.act !== undefined);
    if (stop) {                                                                                  // open: it has just reached the rear door's edge
      const rear = boards.find(pc => pc.act !== stop.act), a = boxOf(kit, stop, 1), b = boxOf(kit, rear, 0);
      near(a[1][0], b[0][0], 1e-3); assert.ok(a[0][2] < b[1][2]);
    }
  }
});

test('how it’s made: the steps match what the 3D shows, the holes and the buys', () => {
  for (const [name, s] of all()) {
    const kit = G('pieceKit')(piece(s)), last = Math.max(...kit.pieces.map(pc => pc.step));
    assert.ok(last <= kit.steps.length, `${name}: ${last} of ${kit.steps.length}`);
    // each part's step speaks of it
    for (const pc of kit.pieces.filter(x => /^(T\d|K6)$/.test(x.letter))) assert.ok(kit.steps[pc.step - 1].text.includes(pc.letter), `${name}: ${pc.letter} isn't in step ${pc.step}: ${kit.steps[pc.step - 1].text.slice(0, 80)}`);
    const text = kit.steps.map(x => x.text).join('\n');
    assert.ok(!/undefined|NaN|null|\[object/.test(text), `${name}: ${(text.match(/.{30}(undefined|NaN|null).{20}/) || [''])[0]}`);
    const sunk = kit.partList.flatMap(b => b.holes.filter(o => o.kind === 'sunk')), n = kit.moves.filter(m => m.kind === 'glide').length;
    assert.equal(sunk.length, n, name); for (const o of sunk) { near(o.dia, 0.035); near(o.depth, 0.01); }
    const buys = kit.supplies.map(x => x[0][0]).join('\n');
    assert.match(buys, /SLID’UP 1[03]0/); assert.match(buys, /SU5172/);
    assert.ok(!/hinge/i.test(buys), `${name}: ${buys}`);
    // every mark is on its board
    for (const b of kit.partList) for (const m of b.marks) assert.ok(m.u >= -1e-6 && m.u <= b.frame.len + 1e-6 && m.v >= -1e-6 && m.v <= b.frame.wid + 1e-6, `${name}: ${b.key} ${m.label}`);
  }
});

test('hinged doors and sliding ones in one piece each keep their own steps and hardware', () => {
  const s = design(1.4, 0.45, 1.5, [{ h: 0.5, fill: 'door', shelves: 1 }, slide(), slide({ doors: 3, shelves: 0 })]);
  const kit = G('pieceKit')(piece(s)), kinds = plain(kit.moves.map(m => m.kind));
  assert.equal(kinds.filter(x => x === 'swing').length, 2); assert.equal(kinds.filter(x => x === 'glide').length, 5);
  for (const pc of kit.pieces.filter(x => /^(T\d|K6)$/.test(x.letter))) assert.ok(kit.steps[pc.step - 1].text.includes(pc.letter), `${pc.letter} in step ${pc.step}`);
  assert.equal(new Set(kit.moves.filter(m => m.kind === 'glide').map(m => m.row)).size, 2);
});

test('a sliding row is kept by the cleaners, and what it can’t have is dropped', () => {
  const s = split();
  assert.equal(s.rows[0].opens, 'slide'); assert.deepEqual(plain(G('cleanDesign')(plain(s))), plain(s));
  const p = G('cleanProduct')(plain(piece(s)));
  assert.equal(p.make.spec.rows[0].opens, 'slide');
  // drawers behind them aren't built yet: they turn into open shelves
  const d = design(1.8, 0.45, 0.8, [{ h: '1fr', fill: 'cells', opens: 'slide', cells: [{ w: '1fr', fill: 'drawer' }, { w: '1fr', fill: 'open' }] }]);
  assert.deepEqual(plain(d.rows[0].cells.map(c => c.fill)), ['open', 'open']);
});

test('the sliding doors’ rules go to the model only when the words, or the piece, speak of them', () => {
  const ask = (text, spec = {}) => designPrompt({ text, spec, mode: 'new' })[0].content.includes('SLIDING DOORS\n');
  for (const t of ['A sideboard with sliding doors', 'a cupboard whose doors slide', 'aparador con puertas correderas', 'un moble amb portes corredisses', 'puerta corrediza']) assert.ok(ask(t), t);
  for (const t of ['A desk with a tray that slides out', 'a chest of drawers with soft-close slides', 'a sliding tray for the keyboard', 'a cupboard with two doors']) assert.ok(!ask(t), t);
  assert.ok(ask('make it wider', plain(sideboard())));
});

test('of a row’s sliding doors, only one is open at a time', () => {
  const kit = G('pieceKit')(piece(design(1.4, 0.45, 1.2, [slide(), slide(), { h: 0.2, fill: 'drawer' }]))), T = G('movesTogether'), n = kit.moves.length;
  // the drawer's move comes first, then each row's two doors
  const all = plain(T(kit.moves, kit.moves.map((m, i) => i)));
  assert.equal(n, 5); assert.deepEqual(all, { go: [0, 1, 3], shut: [2, 4] });
  assert.deepEqual(plain(T(kit.moves, [2])), { go: [2], shut: [1] });
});

test('what the notes say of sliding doors: no handles that aren’t there, no soft close, and a size that was cut down', () => {
  const s = sideboard(), notes = G('designNotes'), cant = G('notSliding'), cut = G('sheetCut');
  assert.deepEqual(plain(notes(['The handles are Kobo’s standard handles, not brass.', 'The doors open with a round pull.'], s, '', true)), ['The doors open with a round pull.']);
  const said = plain(cant('soft close sliding doors and brass handles', ['Brass handles: not a brass finish.'], s));
  assert.equal(said.length, 2); assert.match(said[0], /^Soft close on the sliding doors/); assert.match(said[1], /^Knobs or handles on the sliding doors/);
  assert.deepEqual(plain(cant('soft close and brass handles', [], G('cleanDesign')({ ...plain(s), rows: [{ h: '1fr', fill: 'door' }] }))), []);
  const less = plain(cut('200 x 60 x 180', { w: 2, d: 0.6, h: 1.8 }, G('cleanDesign')({ ...plain(s), size: { w: 1.2, d: 0.6, h: 1.8 } })));
  assert.equal(less.length, 1); assert.match(less[0], /^200(?:\.0)? cm wide: it’s 120/);
  assert.deepEqual(plain(cut('a big one', { w: 2, d: 0.6, h: 1.8 }, s)), []);
});

test('three sliding doors when their words say three', () => {
  const three = (words) => G('slideThree')(sideboard(), words).s.rows[0].doors || null;
  assert.equal(three('armario con tres puertas correderas'), 3); assert.equal(three('3 sliding doors'), 3);
  assert.equal(three('sliding doors and three drawers'), null);
});

test('sliding doors asked for and not drawn are said, and both sides read the words alike', () => {
  assert.equal(String(G('SLIDE_SAID')), String(SLIDE_SAID));
  const hung = G('cleanDesign')({ ...plain(sideboard()), rows: [{ h: '1fr', fill: 'cells', cells: [{ w: '1fr', fill: 'drawer', drawers: 2 }, { w: '1fr', fill: 'door' }] }] });
  assert.match(plain(G('notSliding')('drawers on the left, sliding doors on the right', [], hung, true))[0], /^Sliding doors there/);
  assert.deepEqual(plain(G('notSliding')('make it wider', [], hung, true)), []);
});
