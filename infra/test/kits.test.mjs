/* How it's made's kits (src/kits.js, cabinetKit) as the guide's looks and moving parts read them: what each piece is (role), which
   move it goes with (a drawer sliding out), how far, and how its hardware moves it (moveAt). The app's logic files run in a vm, inlined as build.mjs inlines them, with a stand-in for THREE
   that only records where pieces go (no WebGL in node). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = (f) => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const loose = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : typeof k === 'string' ? function () { return this; } : undefined) });
class V3 { constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); return loose(this); } clone() { return new V3(this.x, this.y, this.z); } }
class M4 { constructor() { return loose(this); } makeTranslation(x, y, z) { this.t = [x, y, z]; return this; } }
// anything else: every property, call and new gives itself back, and it reads as 0 (the page's canvas, renderer and the like)
const any = new Proxy(function () {}, { construct: () => any, apply: () => any, get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'prototype' ? {} : k === Symbol.iterator ? function* () {} : any), set: () => true });
const THREE = new Proxy({ Vector3: V3, Matrix4: M4, DoubleSide: 2 }, { get: (t, k) => t[k] || any });
const ctx = vm.createContext({ THREE, S: { shops: new Map(), units: 'metric' }, localStorage: { getItem: () => null, setItem() {} }, navigator: { language: 'en-GB' },
  window: any, document: any, requestAnimationFrame() {}, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), devicePixelRatio: 1,
  innerWidth: 1280, innerHeight: 800, ResizeObserver: any, MutationObserver: any, IntersectionObserver: any, Image: any, fetch: any, location: any, history: any,
  URL, URLSearchParams, Blob: any, crypto: any, performance: { now: () => 0 }, getComputedStyle: any, RoomEnvironment: any, OrbitControls: any,
  RoundedBoxGeometry: any, GLTFLoader: any, render() {}, toast() {}, console, setTimeout, clearTimeout });
const data = ['SHOP_SEEDS', 'HARDWARE', 'RAL'].map(n => n === 'SHOP_SEEDS'
  ? `const SHOP_SEEDS = { ${['ikea-es', 'servei-estacio', 'kobo-paint', 'bruguer', 'titanlux', 'proa'].map(id => `'${id}': ${src(`data/${id}.json`)}`).join(', ')} };`
  : `const ${n} = ${src(`data/${n === 'HARDWARE' ? 'hardware' : 'ral'}.json`)};`).join('\n');
vm.runInContext(`${data}\n${src('engine.js').replace('/*@@FINISH@@*/', src('finish.js'))}\n${['app-data.js', 'hardware.js', 'design.js', 'catalog.js', 'kits.js'].map(src).join('\n')}
this.__k = { cabinetKit, BASICS, pieceDesign, hwRunner, moveAt, movePath, movePose, shopLines,
  cleanFinishLayers, finishPreset, finishPresetOf, finishColor, cleanMake, tinsFor, cleanRange, rangeProducts, TYPES, SHOP_SEEDS, finishLines,
  screwSpots, screwZ, partDrawings, cleanPartHoles, dragShelf, dragRow, designIds, cleanLayout, solveRows, rowMin, boardFrame, toPart, fromPart, holeMeets,
  kitLoads, kallaxKit, pieceKit, designChecks, designCtx, lidStays, hwLid, lidWell,
  productKit, modelKit, viewKit, cleanCatalogProduct, cleanStructures, cleanVendor, allProducts, catalogueChanged, S,
  doorLeaves, hangFits, railSpace, layCells, RAIL_DROP, cotLayout, cleanCot, cleanProduct, COT_DEPTH };`, ctx);
const { cabinetKit, BASICS, pieceDesign, hwRunner, moveAt, movePath, movePose, shopLines } = ctx.__k;
const { cleanFinishLayers, finishPreset, finishPresetOf, finishColor, cleanMake, tinsFor, cleanRange, rangeProducts, TYPES, SHOP_SEEDS, finishLines } = ctx.__k;
const { screwSpots, screwZ, partDrawings, cleanPartHoles, dragShelf, dragRow, designIds, cleanLayout, solveRows, rowMin, boardFrame, toPart, fromPart, holeMeets } = ctx.__k;
const { kitLoads, pieceKit, designChecks, designCtx, lidStays, hwLid, lidWell } = ctx.__k;
const { productKit, modelKit, viewKit, cleanCatalogProduct, cleanStructures, cleanVendor, allProducts, catalogueChanged } = ctx.__k;
const { doorLeaves, hangFits, railSpace, layCells, RAIL_DROP, cotLayout, cleanCot, cleanProduct, COT_DEPTH } = ctx.__k;
const plain = (x) => JSON.parse(JSON.stringify(x));             // the vm's arrays and objects are another realm's
const basic = (id, extra = {}) => ({ ...BASICS.find(b => b.id === id), ...extra });
const NL = (p) => hwRunner(pieceDesign(p), 0.018, 0.003).len;          // Kobo's basic boards: 18 mm pine, 3 mm hardboard

test('kits: every piece says what it is, and the drawers\' fronts are fronts only when there are drawers', () => {
  const night = cabinetKit(basic('night')), book = cabinetKit(basic('bookcase'));
  const roles = (k) => Object.fromEntries(k.pieces.map(pc => [pc.letter[0], pc.role]));
  assert.ok(night.pieces.every(pc => typeof pc.role === 'string'));
  assert.deepEqual(plain(roles(night)), { A: 'carcass', C: 'carcass', B: 'carcass', D: 'back', L: 'leg', F: 'box', G: 'box', H: 'box', M: 'runner', E: 'front', K: 'pull', W: 'screw', Z: 'screw' });
  assert.equal(roles(book).E, 'carcass');                               // a bookcase's E are its shelves
  assert.deepEqual(plain(book.moves), []);
  assert.equal(night.finish, basic('night').color);
});

test('kits: each drawer\'s box, front and knob share its move; its runners stay, marked as its rails', () => {
  const k = cabinetKit(basic('dresser')), n = k.moves.length;
  assert.ok(n >= 3, 'the chest of drawers has drawers');
  assert.equal(k.moves[0].name, 'Top drawer');
  assert.equal(k.moves[n - 1].name, 'Bottom drawer');
  for (let i = 0; i < n; i++) {
    assert.equal(k.moves[i].kind, 'slide');
    const own = k.pieces.filter(pc => pc.act === i && pc.role !== 'screw').map(pc => pc.letter[0]).sort().join('');
    assert.equal(own, 'EFFGGHK', `drawer ${i}: two sides, a front and a back, a bottom, its front and its knob`);
    assert.match(k.pieces.filter(pc => pc.act === i && pc.role === 'screw').map(pc => pc.letter).join(''), /^(WWWW)+(Z2)+(Z1){4}$/, `drawer ${i}: its box’s screws, its runners’ drawer parts’ and its front’s`);
    assert.deepEqual(plain(k.pieces.filter(pc => pc.rail === i).map(pc => pc.letter)), ['M', 'M']);
  }
  assert.ok(k.pieces.filter(pc => /^[ABCDL]/.test(pc.letter)).every(pc => pc.act === undefined && pc.rail === undefined));
});

test('kits: drawers pull out the runner\'s length on full-extension runners, three quarters of it on the rollers', () => {
  const soft = basic('night'), rollers = basic('night', { make: { runners: 'rollers' } }), hidden = basic('night', { make: { runners: 'hidden' } });
  for (const x of cabinetKit(soft).moves) assert.deepEqual(plain(x), { kind: 'slide', name: x.name, motion: 'soft', dist: NL(soft), partial: false, under: false });
  assert.deepEqual(plain(cabinetKit(soft).moves.map(m => m.name)), ['Top drawer', 'Bottom drawer']);
  for (const x of cabinetKit(rollers).moves) { assert.equal(x.partial, true); assert.ok(Math.abs(x.dist - 0.75 * NL(rollers)) < 1e-9); }
  for (const x of cabinetKit(hidden).moves) assert.equal(x.under, true);
});

test('kits: each drawer moves the way its runners do: soft-close, push to open, or plainly', () => {
  const motion = (runners) => [...new Set(cabinetKit(basic('night', { make: { runners } })).moves.map(m => m.motion))].join();
  assert.deepEqual(['ball', 'soft', 'push', 'hidden', 'hiddenPush', 'rollers'].map(motion), ['plain', 'soft', 'push', 'soft', 'push', 'plain']);
});

test('moves: every way of moving ends exactly where it was sent, and says so', () => {
  const kinds = [{ kind: 'slide', motion: 'plain', dist: 0.4 }, { kind: 'slide', motion: 'soft', dist: 0.4 }, { kind: 'slide', motion: 'push', dist: 0.4 },
    { kind: 'swing', motion: 'push', angle: 105 }, { kind: 'light' }];
  for (const mv of kinds) for (const [from, to] of [[0, 1], [1, 0], [0.4, 1], [0.4, 0], [0.1, 0]]) {
    const end = moveAt(mv, from, to, 10000);
    assert.deepEqual(plain(end), { at: to, done: true }, `${mv.kind} ${mv.motion} ${from}→${to}`);
    assert.equal(moveAt(mv, from, to, 0).at, from, 'it starts where it was');
    let last = from;
    for (let ms = 0; ms <= 3000; ms += 5) { const { at } = moveAt(mv, from, to, ms); assert.ok(at >= -0.2 && at <= 1, `stays near its track: ${at}`); last = at; }
    assert.equal(last, to);
  }
});

test('moves: push to open dips in before it springs out, and goes past shut to click its catch', () => {
  const push = { kind: 'slide', motion: 'push', dist: 0.4 };
  assert.ok(moveAt(push, 0, 1, 119.9).at < 0, 'pressed in first');
  assert.ok(Math.abs(moveAt(push, 0, 1, 120).at + 0.01) < 1e-9, '4 mm of 40 cm');
  assert.ok(moveAt(push, 0, 1, 300).at >= 0.15 - 1e-9, 'then out to 15 %');
  assert.ok(movePath(push, 1, 0).some(([to]) => to < 0), 'shutting goes past shut');
  assert.ok(!movePath(push, 0.5, 1).some(([to]) => to < 0), 'one sent back halfway moves plainly');
  const plainMv = { kind: 'slide', motion: 'plain', dist: 0.4 };
  for (let ms = 0; ms < 600; ms += 10) assert.ok(moveAt(plainMv, 0, 1, ms).at >= 0, 'a plain one never dips');
});

test('moves: soft-close glides through its last 15 %, slower than a plain drawer', () => {
  const soft = { kind: 'slide', motion: 'soft', dist: 0.4 }, plainMv = { kind: 'slide', motion: 'plain', dist: 0.4 };
  const timeTo = (mv, x) => { for (let ms = 0; ms < 5000; ms += 5) if (moveAt(mv, 1, 0, ms).at <= x) return ms; return Infinity; };
  const softEnd = timeTo(soft, 0.001) - timeTo(soft, 0.15), plainEnd = timeTo(plainMv, 0.001) - timeTo(plainMv, 0.15);
  assert.ok(softEnd >= 400, `the damper's glide takes its time: ${softEnd} ms`);
  assert.ok(softEnd > 2 * plainEnd, `${softEnd} vs ${plainEnd} ms`);
  assert.deepEqual(plain(movePath(soft, 0, 1)), plain(movePath(plainMv, 0, 1)), 'opening is plain');
});

test('moves: a reader who asked for less motion sees it there at once', () => {
  for (const mv of [{ kind: 'slide', motion: 'push', dist: 0.4 }, { kind: 'light' }]) assert.deepEqual(plain(moveAt(mv, 0, 1, 0, true)), { at: 1, done: true });
});

test('kits: parts cut from the back board are marked thin (the back, and the drawers\' bottoms unless the runners are hidden)', () => {
  const thin = (p) => [...new Set(cabinetKit(p).pieces.filter(pc => pc.thin).map(pc => pc.letter[0]))].sort().join('');
  assert.equal(thin(basic('night')), 'DH');
  assert.equal(thin(basic('night', { make: { runners: 'hidden' } })), 'D');   // on hidden runners the bottom is cut from the box's board
});

/* A cupboard of Kobo's basic boards (18 mm pine), 80 × 40 × 90 cm on a plinth: rows from the top down, its make (hinges, pull). */
const cupboard = (rows, make = {}, size = { w: 0.8, d: 0.4, h: 0.9 }, base = { type: 'plinth', h: 0.07 }) =>
  basic('bookcase', { ...size, make: { ...make, spec: { base, rows, pull: make.pull || 'knob' } } });
const lettersOf = (k, i) => k.pieces.filter(pc => pc.act === i && pc.role !== 'screw').map(pc => pc.letter[0]).sort().join('');

test('kits: a pair of doors, each swinging out on its own hinges about its outer edge, with its cups and knob; the plates stay', () => {
  const k = cabinetKit(cupboard([{ h: 0.25, fill: 'open' }, { h: '1fr', fill: 'door' }]));
  // 76.4 cm inside: a pair, each 37.9 cm wide and 52.2 cm high, 1.8 kg: two hinges each by the chart
  assert.deepEqual(plain(k.moves.map(m => [m.kind, m.name, m.motion, m.dir, m.angle])), [['swing', 'Left door', 'soft', -1, 105], ['swing', 'Right door', 'soft', 1, 105]]);
  assert.ok(Math.abs(k.moves[0].x - (-0.382 + 0.002)) < 1e-9 && Math.abs(k.moves[1].x - (0.382 - 0.002)) < 1e-9 && k.moves[0].z === 0.2, 'about the leaf’s outer front edge');
  for (const i of [0, 1]) assert.equal(lettersOf(k, i), 'KQRR', `door ${i}: the leaf, its two cups and its knob`);
  const R = k.pieces.filter(pc => pc.letter === 'R');
  assert.equal(R.length, 8); assert.equal(R.filter(pc => pc.act === undefined).length, 4, 'the plates stay on the sides');
  assert.ok(R.every(pc => pc.role === 'hinge'));
  assert.equal(k.parts.find(r => r.letter === 'R').count, 4, 'four hinges, each counted once');
  assert.equal(k.pieces.find(pc => pc.letter === 'Q').role, 'door');
  assert.equal(k.hinges, 'soft'); assert.equal(k.runners, null);
  assert.equal(k.boards.labels.main, 'Box, shelves and doors');
  assert.ok(k.tools.some(t => /^35 mm Forstner bit/.test(t[0])));
  assert.ok(!cabinetKit(basic('dresser')).tools.some(t => /^35 mm/.test(t[0])), 'no 35 mm bit without doors');
  // Shopping: the hinges by their reference, the knobs counted for the doors
  const sup = plain(k.supplies);
  assert.deepEqual(sup.find(x => /1011507/.test(x[0][0])).slice(1, 2), ['4 · sold in packs of 20']);
  assert.deepEqual(sup.find(x => /knob/i.test(x[0][0])).slice(1, 2), ['2 · sold in packs of 10']);
  assert.ok(!sup.some(x => /latch/i.test(x[0][0])));
  // the door's steps: its cups drilled, then hung
  const leaf = k.pieces.find(pc => pc.letter === 'Q');
  assert.match(k.steps[1].text, /^Drill the parts.*hinges’ cups.*3 mm to 7 mm from the door’s hinged edge/);
  assert.match(k.steps[leaf.step - 1].text, /^Press a hinge R into each cup/);
  assert.match(k.steps[leaf.step].text, /^Clip each door onto its plates.*Fit the knobs K/);
});

test('kits: push-to-open doors have no knobs, a latch each that stays, and the plates their maker sells apart', () => {
  const k = cabinetKit(cupboard([{ h: '1fr', fill: 'door' }], { hinges: 'push', pull: 'none' }));
  assert.ok(k.moves.every(m => m.motion === 'push'));
  for (const i of [0, 1]) assert.equal(lettersOf(k, i), 'QRR');
  const T = k.pieces.filter(pc => pc.letter === 'T');
  assert.equal(T.length, 2); assert.ok(T.every(pc => pc.act === undefined && pc.role === 'latch'));
  const names = plain(k.supplies).map(x => x[0][0]);
  assert.ok(names.some(n => /^Emuca 1044207/.test(n)) && names.some(n => /^Emuca 1041507, plates/.test(n)) && names.some(n => /^Emuca 1900521/.test(n)));
  assert.ok(!names.some(n => /knob/i.test(n)));
  assert.match(k.steps.find(s => /^Clip/.test(s.text)).text, /push latch T/);
});

test('kits: a tall single door hangs on its chosen side, on as many hinges as the chart says', () => {
  const k = cabinetKit(cupboard([{ h: '1fr', fill: 'door', doors: 1, hinge: 'right' }], {}, { w: 0.5, d: 0.4, h: 1.8 }, { type: 'none', h: 0 }));
  assert.deepEqual(plain(k.moves.map(m => [m.name, m.dir])), [['The door', 1]]);
  assert.equal(k.pieces.filter(pc => pc.letter === 'R' && pc.act === 0).length, 4, '1.76 m high: four hinges');
  assert.match(k.steps.find(s => /hinges’ cups/.test(s.text)).text, /the others evenly between/);
});

test('kits: doors of two sizes are numbered, rows of pairs named from the top, shelves behind doors set back', () => {
  const k = cabinetKit(cupboard([{ h: 0.3, fill: 'door', shelves: 1 }, { h: '1fr', fill: 'door' }]));
  assert.deepEqual(plain(k.moves.map(m => m.name)), ['Top left door', 'Top right door', 'Bottom left door', 'Bottom right door']);
  assert.deepEqual([...new Set(k.pieces.filter(pc => pc.role === 'door').map(pc => pc.letter))].sort(), ['Q1', 'Q2']);
  const S = k.pieces.filter(pc => pc.letter === 'S');
  assert.equal(S.length, 1); assert.equal(S[0].role, 'carcass');
  assert.ok(S[0].mat.t[2] < k.pieces.find(pc => pc.letter === 'E').mat.t[2], 'set back behind the doors');
  assert.match(k.steps.find(s => /shelves/.test(s.text)).text, /S \(behind the doors, 23 mm back/);
});

/* Where a point of a piece goes in a pose (movePose): turned about x or y as THREE turns it (the guide's asmDraw), from the pose's
   from to its to. */
const posed = (P, [x, y, z]) => {
  const c = Math.cos(P.angle), s = Math.sin(P.angle), a = x - P.from[0], b = y - P.from[1], e = z - P.from[2];
  return P.axis === 'x' ? [P.to[0] + a, P.to[1] + c * b - s * e, P.to[2] + s * b + c * e] : [P.to[0] + c * a + s * e, P.to[1] + b, P.to[2] - s * a + c * e];
};
const close = (a, b, e, what) => assert.ok(a.every((v, i) => Math.abs(v - b[i]) < e), `${what}: [${a.map(v => v.toFixed(4))}] ≠ [${b.map(v => v.toFixed(4))}]`);

test('kits: a closed row is shut by a fixed front between the sides, screwed through them into its edges, with nothing that moves', () => {
  const k = cabinetKit(cupboard([{ h: 0.25, fill: 'closed' }, { h: '1fr', fill: 'open' }]));
  const Q = plain(k.partList).filter(b => /^front:/.test(b.key));
  assert.deepEqual(Q.map(b => [b.key, b.letter, b.name, b.frame.len, b.frame.wid]), [['front:r1', 'Q', 'Closed fronts', 0.764, 0.25]]);
  const front = k.pieces.find(pc => pc.key === 'front:r1');
  assert.equal(front.act, undefined, 'it never moves'); assert.equal(front.role, 'door');
  assert.ok(Math.abs(front.frame.c[2] - (0.2 - 0.009)) < 1e-9, 'flush with the sides’ front edges');
  // its two screws a side (25 cm: 5 cm from each end), each leaving a hole drilled at assembly in its edge
  assert.deepEqual(Q[0].holes.map(o => [o.kind, o.face, o.v]), [['joint', 'left edge', 0.05], ['joint', 'right edge', 0.05], ['joint', 'left edge', 0.2], ['joint', 'right edge', 0.2]]);
  assert.equal(k.pieces.filter(pc => pc.letter === 'W' && pc.group === 'front:r1').length, 4);
  assert.deepEqual(plain(k.moves), []); assert.ok(!k.pieces.some(pc => pc.role === 'pull'), 'no knob on a fixed front');
  assert.match(k.steps[front.step - 1].text, /glue the shelves E and the closed front Q \(flush with the sides’ front edges, standing on the board under it\) in .*2 screws W a side into Q/);
  // nothing goes behind it: only the top carries; with a door row the fixed fronts take Q2, the doors keep Q
  assert.deepEqual(Object.keys(plain(kitLoads(k, 'books').of)), ['top']);
  const both = cabinetKit(cupboard([{ h: 0.25, fill: 'closed' }, { h: '1fr', fill: 'door' }]));
  assert.deepEqual(plain(both.partList).filter(b => /^(front|door):/.test(b.key)).map(b => [b.key, b.letter]).sort(), [['door:r2:0', 'Q'], ['door:r2:1', 'Q'], ['front:r1', 'Q2']]);
});

test('kits: a tall piece that opens from its end is fixed to the wall along its side, the brackets 5 cm in from its front and back', () => {
  const k = cabinetKit(cupboard([{ h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'drawer' }], { runners: 'ball' }, { w: 0.22, d: 0.8, h: 0.95 }));
  const Y = k.pieces.filter(pc => pc.letter === 'Y');
  assert.deepEqual(plain(Y.map(pc => pc.mat.t.map(v => Math.round(v * 1000)))), [[-110, 950, -350], [-110, 950, 350]]);
  assert.match(k.steps.find(st => /anti-tip/.test(st.text)).text, /onto the top B along its left side \(it opens from its end, so it tips sideways: stand that side against the wall\), 5 cm in from its front and back/);
  // the usual piece keeps them at the back
  const tall = cabinetKit(cupboard([{ h: '1fr', fill: 'open' }], {}, { w: 0.8, d: 0.3, h: 1.8 }, { type: 'none' }));
  assert.ok(tall.pieces.filter(pc => pc.letter === 'Y').every(pc => Math.abs(pc.mat.t[2] + 0.15) < 1e-9));
});

test('kits: a drop-down flap across its row, on the row’s hinges along its bottom edge and the stays its weight needs, its knob at its top', () => {
  const k = cabinetKit(cupboard([{ h: 0.25, fill: 'open' }, { h: '1fr', fill: 'door', opens: 'down' }]));
  assert.deepEqual(plain(k.moves.map(m => [m.kind, m.name, m.motion, m.angle])), [['flap', 'The flap', 'soft', 90]]);
  assert.equal(lettersOf(k, 0), 'KQRR', 'the flap, its two hinges’ cups and its knob');
  const flap = k.pieces.find(pc => pc.letter === 'Q'), knob = k.pieces.find(pc => pc.letter === 'K');
  assert.equal(flap.role, 'door'); assert.equal(knob.mat.t[0], 0, 'the knob in the middle'); assert.ok(knob.mat.t[1] > flap.mat.t[1], 'by its top edge');
  // the cups along its bottom edge, 9 cm from its ends; the plates on the board below, staying
  const R = k.pieces.filter(pc => pc.letter === 'R'), cups = R.filter(pc => pc.act === 0), plates = R.filter(pc => pc.act === undefined);
  assert.deepEqual(plain(cups.map(pc => Math.round(pc.mat.t[0] * 1000))), [-290, 290]);
  assert.ok(cups.every(pc => pc.mat.t[1] < flap.mat.t[1]), 'cups low on the flap');
  assert.ok(plates.every(pc => Math.abs(pc.mat.t[1] - 0.006 - (k.moves[0].y - 0.002)) < 1e-9), 'plates lying on the board under it, 2 mm below the flap');
  // 52 cm high and 3.6 kg of pine, 93 kg·cm on its stays: a pair (Emuca’s sheet), one each side, staying
  const X = k.pieces.filter(pc => pc.letter === 'X');
  assert.equal(X.length, 2); assert.ok(X.every(pc => pc.role === 'stay' && pc.act === undefined));
  assert.deepEqual(plain(X.map(pc => Math.sign(pc.mat.t[0])).sort()), [-1, 1]);
  assert.deepEqual(plain(k.parts.filter(r => /[RX]/.test(r.letter)).map(r => [r.letter, r.count])), [['R', 2], ['X', 2]]);
  // Shopping: the hinges by their reference, the pair of stays on their own listing
  const sup = plain(k.supplies);
  assert.deepEqual(sup.find(x => /1011507/.test(x[0][0])).slice(1, 2), ['2 · sold in packs of 20']);
  const stays = sup.find(x => /^Emuca 1275707/.test(x[0][0]));
  assert.deepEqual(stays.slice(1), ['2', { url: 'https://www.amazon.es/dp/B0772JWJJG', amazon: true, maker: 'Emuca',
    page: 'https://www.emuca.com/es/bisagras/retenidas/retenidas-y-enganches/juego-de-compases-para-puertas-abatibles-nsdx-12757', packs: { amazon: 2, maker: 2 } }]);
  assert.equal(sup.find(x => x[0][0] === 'Wood screws, 3.5 × 16 mm')[1], '8, for the hinges and their plates', 'two a hinge and two a plate; the stays come with theirs');
  const drill = k.steps[1].text, step = k.steps[flap.step - 1].text;
  assert.match(drill, /Mark the hinges’ cups on the back of the flap Q, along its bottom edge, with the template/);
  assert.match(drill, /from the flap’s hinged edge, the first and last 9 cm from its ends\./);
  assert.match(step, /plates to the board under it, in line with the cups/);
  assert.match(k.steps[flap.step].text, /^Clip the flap onto its plates.*Screw the stays X inside the sides.*Fit the knob K, in the middle, 4\.0 cm below the top edge\.$/);
  // it opens about its bottom edge's line, falling to level: its top front corner ends in front, at the hinge's height
  const mv = k.moves[0], h = 2 * (flap.mat.t[1] - mv.y), top = [0, mv.y + h, mv.z];
  close(posed(plain(movePose(mv, flap, 0)), top), top, 1e-9, 'shut');
  close(posed(plain(movePose(mv, flap, 1)), top), [0, mv.y, mv.z + h], 1e-9, 'level');
  assert.ok(plain(movePath(mv, 0, 1))[0][1] >= 1000 * 0.99, 'it comes down slowly');
});

// the sofa console's middle module: a lid over a closed top row, 80 cm wide and 23 cm deep (the least its stay fits in)
const lidded = (rows, size = { w: 0.8, d: 0.23, h: 0.7 }, extra = {}) =>
  basic('bookcase', { ...size, make: { spec: { base: { type: 'plinth', h: 0.07 }, rows, pull: 'knob', lid: true, ...extra } } });
const console3 = () => lidded([{ h: 0.3, fill: 'closed' }, { h: '1fr', fill: 'open' }]);

test('kits: a lid on a piano hinge behind a fixed strip, held up by the stays its weight needs, its knob on top', () => {
  const k = cabinetKit(console3()), P = plain(k.partList);
  // the top splits: the strip keeps the top's key and letter and stays put; the lid moves, lifting about the joint between them
  assert.deepEqual(P.filter(b => ['top', 'lid'].includes(b.key)).map(b => [b.key, b.letter, b.name, b.frame.len, b.frame.wid]),
    [['top', 'B', 'Top strip', 0.8, 0.05], ['lid', 'B2', 'Lid', 0.8, 0.18]]);
  assert.deepEqual(plain(k.moves), [{ kind: 'lid', name: 'The lid', motion: 'plain', angle: 90, y: 0.7, z: -0.065 }]);
  assert.equal(lettersOf(k, 0), 'BKRX', 'the lid, its knob, the hinge’s lid leaf and the stay’s lid bracket move');
  assert.equal(k.pieces.find(pc => pc.key === 'top').act, undefined);
  // the piano hinge cut to 80 cm, its 13 holes a leaf 60 mm apart and 4 cm from each end, 9 mm from the joint on both boards
  const pilots = (key) => keyed(k, key).holes.filter(o => o.kind === 'fit').map(o => [r4(o.u), r4(o.v), o.screw]);
  const along = Array.from({ length: 13 }, (_, i) => r4(0.04 + 0.06 * i));
  assert.deepEqual(pilots('top'), along.map(u => [u, 0.009, 'Z']));
  assert.deepEqual(pilots('lid'), along.map(u => [u, 0.171, 'Z']));
  assert.equal(k.pieces.filter(pc => pc.letter === 'Z' && pc.act === 0).length, 13, 'the lid leaf’s screws go with it');
  // their 2.5 mm thread: Fabory's table starts at 3 mm, whose softwood pilot (2 mm) they take in any board; its hardwood one, 2.5, holds nothing
  const mdfLid = cabinetKit({ ...console3(), make: { ...console3().make, main: 'basic:board-mdf18' } });
  for (const kk of [k, mdfLid]) assert.deepEqual([...new Set(keyed(kk, 'lid').holes.filter(o => o.kind === 'fit').map(o => o.dia))], [0.002]);
  // one Elbow stay (1.2 kg of pine 18 cm deep: Emuca's chart says one), on the right side and under the lid, from its drawing:
  // 117 and 149 mm from the hinge line and 59 mm under the lid on the side, 119 and 151 mm and 12 mm in on the lid
  const X = k.pieces.filter(pc => pc.letter === 'X');
  assert.deepEqual(plain(X.map(pc => [pc.role, pc.act])), [['stay', null], ['stay', 0]], 'its side bracket stays, its lid bracket lifts');
  assert.deepEqual(keyed(k, 'side-l').marks, []);
  assert.deepEqual(keyed(k, 'side-r').marks.map(m => [m.face, r4(m.u), r4(m.v)]), [['inside', 0.031, 0.553], ['inside', 0.063, 0.553]]);
  assert.deepEqual(keyed(k, 'lid').marks.map(m => [m.face, r4(m.u), r4(m.v)]), [['underside', 0.77, 0.029], ['underside', 0.77, 0.061]]);
  // the knob on top, 4 cm from the lid's front edge, through its own hole
  assert.deepEqual(keyed(k, 'lid').holes.filter(o => o.kind === 'pull').map(o => [r4(o.u), r4(o.v)]), [[0.4, 0.04]]);
  close(plain(k.pieces.find(pc => pc.letter === 'K').mat.t).slice(0, 3).filter((_, i) => i !== 1), [0, 0.075], 1e-9, 'the knob');
  // the steps: the strip with the box, the lid once it's together, then its stay
  const st = (re) => k.steps.find(x => re.test(x.text)).text;
  assert.match(st(/^Glue the top strip B/), /2 screws W a side, a quarter of the way in from each end\. The lid goes on once the box is together\.$/);
  assert.match(st(/^Hang the lid B2/), /Cut the hinge to 80\.0 cm with metal shears, cutting between two holes so it ends 4\.0 cm past the last hole at each end \(13 holes along each leaf\), then screw it on: 26 screws Z \(2\.5 × 16 mm\)/);
  assert.match(st(/^Screw the stay X in/), /inside the right side: its side bracket on the marks the side’s drawing gives, 59 mm below its top.*until the lid stays where you leave it\.$/);
  assert.ok(k.steps.findIndex(x => /^Hang the lid/.test(x.text)) > k.steps.findIndex(x => /pin the back D on/.test(x.text)), 'after the box is together');
  // Shopping: the hinge by its Amazon listing, cut to size; its screws and the stay from their makers, by their packs
  const sup = plain(k.supplies), line = (re) => sup.find(x => re.test(x[0][0]));
  assert.deepEqual(line(/^AMIG 18419/).slice(1), ['1', { url: 'https://www.amazon.es/dp/B01N2ZZDPU', amazon: true, maker: 'AMIG',
    page: 'https://amig.es/es/piano-hinge-mod-2-18419.html', packs: { amazon: 1, maker: 1 } }]);
  assert.match(line(/^AMIG 18419/)[0][0], /, cut to 80\.0 cm$/);
  // Hettich's piano-hinge screws: no page of Hettich's opens 9169523 (hardware.json, about), so the line has no link, like a supply with none
  assert.deepEqual(line(/^Hettich 9169523/).slice(1), ['26, for the piano hinge']);
  assert.deepEqual([line(/^Emuca 1259707/)[1], line(/^Emuca 1259707/)[2].amazon, line(/^Emuca 1259707/)[2].maker], ['1 · sold in packs of 20', false, 'Emuca']);
  assert.ok(!sup.some(x => /^Wood screws, 3\.5/.test(x[0][0])), 'no fittings’ screws but the hinge’s');
  // it lifts up and back about the joint: the front edge's top, shut, ends upright above the hinge line
  const mv = k.moves[0], lid = k.pieces.find(pc => pc.key === 'lid'), edge = [0, mv.y, mv.z + 0.18];
  close(posed(plain(movePose(mv, lid, 0)), edge), edge, 1e-9, 'shut');
  close(posed(plain(movePose(mv, lid, 1)), edge), [0, mv.y + 0.18, mv.z], 1e-9, 'upright');
  close(posed(plain(movePose(mv, lid, 0.5)), edge).slice(1), [mv.y + 0.18 * Math.SQRT1_2, mv.z + 0.18 * Math.SQRT1_2], 1e-9, 'half way, up and still forward');
});

test('kits: under a lid the compartment holds things; the same cabinet with a fixed top builds as it always did', () => {
  // the shelf under the lid's closed row is a floor someone fills; with a fixed top that row is shut, and carries nothing
  assert.ok('shelf:r1' in plain(kitLoads(cabinetKit(console3()), 'books').of));
  const fixed = basic('bookcase', { w: 0.8, d: 0.23, h: 0.7, make: { spec: { base: { type: 'plinth', h: 0.07 }, rows: [{ h: 0.3, fill: 'closed' }, { h: '1fr', fill: 'open' }], pull: 'knob' } } });
  const f = cabinetKit(fixed);
  assert.ok(!('shelf:r1' in plain(kitLoads(f, 'books').of)));
  assert.deepEqual(plain(f.partList).filter(b => /^(top|lid)$/.test(b.key)).map(b => [b.key, b.letter, b.name, b.frame.wid]), [['top', 'B', 'Top', 0.23]]);
  assert.deepEqual(plain(f.moves), []);
  assert.ok(!plain(f.supplies).some(x => /AMIG|Hettich 9169523|1259707/.test(x[0][0])));
  assert.match(f.steps.find(x => /^Glue the top B/.test(x.text)).text, /2 screws W a side, 5 cm from each end\.$/);
});

test('design: a lid goes over a closed or open top row tall and deep enough for its stay, with a knob, and stays enough for its weight', () => {
  const s0 = pieceDesign(console3()), lidCodes = (s) => plain(designChecks(s, designCtx(s))).filter(c => c.level === 'error').map(c => [c.code, c.path]);
  assert.deepEqual(lidCodes(s0), []);
  assert.deepEqual(lidCodes({ ...s0, rows: [{ h: 0.3, fill: 'open' }, { h: '1fr', fill: 'open' }] }), [], 'an open box under it');
  for (const r0 of [{ h: 0.3, fill: 'door' }, { h: 0.3, fill: 'drawer' }, { h: 0.3, fill: 'open', led: true }])
    assert.deepEqual(lidCodes({ ...s0, rows: [r0, { h: '1fr', fill: 'open' }] }).filter(c => c[0] === 'lid-row'), [['lid-row', 'rows/0']], JSON.stringify(r0));
  // the stay's brackets reach 16.1 cm forward of the hinge line, 5 cm from the back: over a fixed front 23 cm deep is the least
  const deep = (d, fill = 'closed') => lidCodes({ ...s0, size: { ...s0.size, d }, rows: [{ h: 0.3, fill }, { h: '1fr', fill: 'open' }] });
  assert.deepEqual(deep(0.228), [['lid-fit', 'size/d']]); assert.deepEqual(deep(0.229), []);
  assert.match(plain(designChecks({ ...s0, size: { ...s0.size, d: 0.2 } }, designCtx(s0))).find(c => c.code === 'lid-fit').msg, /make it at least 23\.0 cm deep\.$/);
  assert.deepEqual(deep(0.211, 'open'), [], 'with no fixed front its board’s thickness is free');
  // the side bracket's screws go 59 mm down, on a plate 10 mm round them
  assert.deepEqual(lidCodes({ ...s0, rows: [{ h: 0.068, fill: 'closed' }, { h: '1fr', fill: 'open' }] }), [['lid-short', 'rows/0']]);
  assert.deepEqual(lidCodes({ ...s0, pull: 'none' }), [['no-pull', 'pull']]);
  assert.deepEqual(lidCodes({ ...s0, size: { ...s0.size, w: 1.03 } }).filter(c => c[0] === 'lid-hinge'), [['lid-hinge', 'size/w']], 'the hinge comes 102 cm long');
  assert.deepEqual(lidCodes({ ...s0, size: { ...s0.size, d: 0.9 } }), [['lid-stays', 'size']], '6 kg of pine 85 cm deep: more than two hold');
  // the stays, by Emuca's 90° chart: one up to its line, two up to theirs, none past them or past 10 kg
  const lh = hwLid(), n = (hcm, kg) => lidStays(lh, hcm, kg);
  assert.deepEqual([n(18, 1.2), n(110, 1), n(111, 1), n(150, 1), n(151, 1), n(40, 3), n(41, 3), n(23, 10), n(10, 10.5), n(100, 0.5)], [1, 1, 2, 2, null, 1, 2, 2, null, 1]);
});

test('design: a closed compartment under a lid deeper than lidWell is out of reach, a warning; a blanket box or an open row is not', () => {
  const deep = (s) => plain(designChecks(s, designCtx(s))).filter(c => c.code === 'lid-deep'), at = (s) => deep(s).map(c => [c.level, c.path]);
  // a 75 cm console 25 cm deep, one compartment the whole height: 64.4 cm down through 18.2 cm (25 less the strip and the front)
  const well = pieceDesign(lidded([{ h: '1fr', fill: 'closed' }], { w: 0.8, d: 0.25, h: 0.75 }));
  assert.deepEqual(at(well), [['warn', 'rows/0']]);
  assert.match(deep(well)[0].msg, /goes 64\.4 cm down through an opening 18\.2 cm across: its bottom is out of reach\. Make row 1 at most 36\.3 cm high, with a closed or open row under it\.$/);
  assert.deepEqual(at(pieceDesign(console3())), [], 'a 30 cm compartment over an open shelf');
  assert.deepEqual(at({ ...well, rows: [{ h: '1fr', fill: 'open' }] }), [], 'an open row is reached from its front');
  assert.deepEqual(at(pieceDesign(lidded([{ h: '1fr', fill: 'closed' }], { w: 1, d: 0.45, h: 0.5 }, { base: { type: 'none', h: 0 } }))), [], 'a blanket box 45 cm deep');
  assert.deepEqual([lidWell(0.182), lidWell(0.4)].map(v => Math.round(v * 1000) / 1000), [0.364, 0.6]);
});

test('kits: a folding door: its first leaf on the side’s hinges, which carry both, its second on folding hinges, with the knob', () => {
  const k = cabinetKit(cupboard([{ h: '1fr', fill: 'door', opens: 'fold' }]));
  assert.deepEqual(plain(k.moves.map(m => [m.kind, m.name, m.motion, m.dir, m.angle])), [['fold', 'The folding door', 'soft', -1, 88]]);
  const of = (leaf) => k.pieces.filter(pc => pc.act === 0 && pc.leaf === leaf && pc.role !== 'screw').map(pc => pc.letter[0]).sort().join('');
  assert.equal(of(0), 'QRRVV', 'the first leaf: its hinges’ cups and the centre hinges’ cups facing the second');
  assert.equal(of(1), 'KQVV', 'the second: the centre hinges’ cups and the knob');
  assert.ok(k.pieces.filter(pc => pc.letter === 'V').every(pc => pc.role === 'hinge'));
  assert.equal(k.parts.find(r => r.letter === 'Q').count, 2);
  const sup = plain(k.supplies);
  assert.deepEqual(sup.find(x => /1011507/.test(x[0][0])).slice(1, 2), ['2 · sold in packs of 20']);
  assert.deepEqual(sup.find(x => /^Hettich 46787, Centre hinge/.test(x[0][0])).slice(1), ['2', { url: 'https://www.amazon.es/dp/B009G051AO', amazon: true, maker: 'Hettich',
    page: 'https://shop.hettich.com/es_ES/p/46787', packs: { amazon: 1, maker: 10 } }]);
  assert.deepEqual(sup.find(x => /knob/i.test(x[0][0])).slice(1, 2), ['1 · sold in packs of 10']);
  assert.match(k.steps[1].text, /on a folding door, the leaf by the side.*Drill the centre hinges’ cups V in both leaves of each folding door with the same bit, 12 mm deep, each cup’s edge 5 mm from the edges that meet/);
  assert.match(k.steps.find(s => /join them with the centre hinges V/.test(s.text)).text, /centre hinges V, pressed into their cups and screwed on/);
  // folding: the first leaf turns about the side's hinge line; the second turns back as far about the joint at the leaves' backs,
  // which goes round with the first. Its free edge runs along the front, the leaves meet at the joint, and never pass through each
  // other: every point round the second leaf, taken back into the first leaf's own place, stays outside it
  const mv = k.moves[0], [q0, q1] = k.pieces.filter(pc => pc.letter === 'Q').sort((a, b) => a.mat.t[0] - b.mat.t[0]);
  assert.equal(q0.leaf, 0); assert.equal(q1.leaf, 1);
  const lw = 2 * (q0.mat.t[0] - mv.x), z1 = mv.z, z0 = mv.jz, a1 = mv.x + lw, b0 = q1.mat.t[0] - lw / 2, b1 = b0 + lw, e = 1e-6;
  const unposed = (P, q) => { const c = Math.cos(P.angle), s = Math.sin(P.angle), a = q[0] - P.to[0], b = q[2] - P.to[2];
    return [P.from[0] + c * a - s * b, q[1], P.from[2] + s * a + c * b]; };
  const round1 = Array.from({ length: 41 }, (_, i) => b0 + (b1 - b0) * i / 40).flatMap(x => [[x, 0.3, z0], [x, 0.3, z1]]);
  for (let o = 0; o <= 1 + 1e-9; o += 0.05) {
    const P0 = plain(movePose(mv, q0, o)), P1 = plain(movePose(mv, q1, o));
    assert.ok(Math.abs(posed(P1, [b1, 0.3, z1])[2] - mv.z) < 1e-9, `the free edge on the front at ${o.toFixed(2)}`);
    const [a, b] = [posed(P0, [a1, 0.3, z0]), posed(P1, [b0, 0.3, z0])];
    assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) <= b0 - a1 + 1e-9, `the leaves meet at ${o.toFixed(2)}`);
    for (const p of round1) {
      const [x, , z] = unposed(P0, posed(P1, p));
      assert.ok(!(x > mv.x + e && x < a1 - e && z > z0 + e && z < z1 - e), `the leaves pass through each other at ${o.toFixed(2)}`);
    }
  }
  // the same test catches a joint at the leaves' fronts: their back corners meet a few degrees in
  const inside = (o, m) => round1.some(p => { const [x, , z] = unposed(plain(movePose(mv, q0, o)), posed(plain(movePose(m, q1, o)), p));
    return x > mv.x + e && x < a1 - e && z > z0 + e && z < z1 - e; });
  assert.ok([0.1, 0.3, 0.5].every(o => inside(o, { ...plain(mv), jz: mv.z })));
  // folded, back to back: the second leaf has come back in front of the opening, by the side it hangs on
  const f = posed(plain(movePose(mv, q1, 1)), [b1, 0.3, z1])[0] - mv.x;
  assert.ok(f > 0 && f < 0.07, `${f}`);
});

test('kits: a folding door’s first leaf takes hinges for both leaves’ weight, and a pair folds each to its own side', () => {
  // 1.2 m wide, 1.46 m high inside, pine: one folding door of two leaves 58 cm wide, ~7.6 kg each. Three hinges for one leaf
  // by the chart, four for the two
  const tall = basic('bookcase', { w: 1.2, d: 0.4, h: 1.5, make: { spec: { base: { type: 'none', h: 0 }, rows: [{ h: '1fr', fill: 'door', opens: 'fold' }], pull: 'knob' } } });
  const k = cabinetKit(tall);
  const R = k.pieces.filter(pc => pc.letter === 'R' && pc.act === 0).length, V = k.pieces.filter(pc => pc.letter === 'V' && pc.leaf === 1).length;
  assert.deepEqual([R, V], [4, 3], 'the side’s hinges carry both leaves, the folding hinges only the second');
  const pair = cabinetKit(cupboard([{ h: '1fr', fill: 'door', opens: 'fold' }], {}, { w: 1.4, d: 0.4, h: 0.9 }));
  assert.deepEqual(plain(pair.moves.map(m => [m.name, m.dir])), [['Left folding door', -1], ['Right folding door', 1]]);
});

/* A lit cupboard: an open shelf and a pair of doors, each row with an LED strip under the board above it, in a tone. */
const litCupboard = (ledTone) => basic('bookcase', { w: 0.8, d: 0.4, h: 0.9, make: { spec: { base: { type: 'plinth', h: 0.07 }, pull: 'knob', ...(ledTone ? { ledTone } : {}),
  rows: [{ h: 0.25, fill: 'open', led: true }, { h: '1fr', fill: 'door', led: true }] } } });

test('kits: each lit row has its own light, a strip in its profile under the board above, that switches on alone', () => {
  const k = cabinetKit(litCupboard());
  // 76.4 cm inside less 2 cm, cut down to the strip's 5 cm marks: 70 cm
  assert.deepEqual(plain(k.moves.filter(m => m.kind === 'light').map(m => [m.name, m.motion, m.tone, m.len])), [['Top light', 'plain', 'warm', 0.7], ['Bottom light', 'plain', 'warm', 0.7]]);
  const U = k.pieces.filter(pc => pc.letter === 'U'), lights = k.moves.map((m, i) => (m.kind === 'light' ? i : -1)).filter(i => i >= 0);
  assert.equal(U.length, 2); assert.ok(U.every(pc => pc.role === 'light'));
  assert.deepEqual(plain(U.map(pc => pc.act)), plain(lights), 'each strip is its own light');
  for (const i of lights) assert.equal(lettersOf(k, i), 'U');
  assert.ok(U[1].mat.t[2] < U[0].mat.t[2], 'behind the doors on the door row');
  assert.equal(k.ledTone, 'warm');
  // fitted last, once it's finished; the back has a hole for each cable, drilled with the 8 mm bit in the back's own step
  assert.equal(U[0].step, k.steps.length);
  assert.match(k.steps[k.steps.length - 1].text, /^Fit the lights: cut each strip to 70\.0 cm at its cut marks.*\(behind the doors there\).*hole in the back D/);
  const D = k.pieces.find(pc => pc.letter === 'D');
  assert.match(k.steps[1].text, /the 8 mm holes for the lights’ cables in the back D, with the 8 mm bit/);
  assert.doesNotMatch(k.steps[1].text, /hole saw/);
  assert.match(k.steps[D.step - 1].text, /Run a thin line of glue along the back edges of the sides and the bottom, then pin the back D on/);
  assert.equal(k.parts.find(r => r.letter === 'D').note, '3 mm back board, with 2 holes');
  assert.ok(k.tools.some(t => /^8 mm wood drill bit/.test(t[0])));
  assert.ok(!k.tools.some(t => /^Hole saw/.test(t[0])), 'the hole saw is for the design’s own holes');
  assert.ok(!cabinetKit(basic('dresser')).tools.some(t => /^8 mm/.test(t[0])), 'no 8 mm bit without lights');
  // Shopping: the strip by the reel in its tone, the profile's bar and its end caps, the driver for 13.4 W with a fifth to spare, the switch
  const sup = plain(k.supplies), line = (re) => sup.find(x => re.test(x[0][0]));
  assert.match(line(/^Emuca 5205420/)[0][0], /warm white, 2700 K$/); assert.match(line(/^Emuca 5205420/)[1], /^1\.4 m · sold in reels of 10 m$/);
  assert.equal(line(/^Emuca 5148762/)[1], '1 bar of 2.35 m · sold in packs of 8');
  assert.equal(line(/^Emuca 5143421, end caps/)[1], '4');
  assert.match(line(/^Emuca 5152520/)[0][0], /30 W$/); assert.equal(line(/^Emuca 5152520/)[1], '1 · sold in packs of 4');
  assert.equal(line(/^Emuca 5153125/)[1], '1 · sold in packs of 4');
});

test('kits: the lights in another tone are the maker’s strip in that tone, or any maker’s when it has none', () => {
  const neutral = plain(cabinetKit(litCupboard('neutral')).supplies).map(x => x[0][0]);
  assert.ok(neutral.some(n => /^Emuca 5205320, .*neutral white, 4000 K$/.test(n)));
  const cool = plain(cabinetKit(litCupboard('cool')).supplies).find(x => /strip/i.test(x[0][0]));
  assert.equal(cool[0][0], 'LED strip, 24 V, about 9.6 W a metre, cool white, 6500 K'); assert.equal(cool[0][1], null);
});

test('kits: pieces without lights keep their back and their steps', () => {
  const k = cabinetKit(cupboard([{ h: 0.25, fill: 'open' }, { h: '1fr', fill: 'door' }]));
  assert.ok(!k.moves.some(m => m.kind === 'light')); assert.equal(k.ledTone, null);
  assert.equal(k.parts.find(r => r.letter === 'D').note, '3 mm back board');
  assert.equal(k.steps[k.steps.length - 1].text, 'Fill the screw holes, sand, and paint or oil it.');
});

test('kits: Shopping: each line has its picture and every place to buy it, Amazon first and then its maker', () => {
  const lines = plain(shopLines(cabinetKit(cupboard([{ h: '1fr', fill: 'door', opens: 'fold' }]))));
  const of = (re) => lines.find(l => re.test(l.title));
  // a board drawn to its proportions, linked to nothing (Kobo's basic boards have no shop)
  const board = lines.find(l => l.id === 'board:main');
  assert.deepEqual(Object.keys(board.pic), ['board']); assert.ok(board.pic.board.len > 2 && board.pic.board.material);
  assert.deepEqual(board.links, []);
  // a part from the hardware library: its Amazon listing, tagged, then its maker's page, each saying how it's sold there
  const fold = of(/^Hettich 46787/);
  assert.deepEqual(fold.links.map(l => [l.url, l.ref !== null, l.note]), [
    ['https://www.amazon.es/dp/B009G051AO', true, ''], ['https://shop.hettich.com/es_ES/p/46787', false, 'in packs of 10']]);
  assert.equal(fold.url, fold.links[0].url, 'the PDF keeps the first');
  // a supply and a tool: their one Amazon listing, and their Lucide icon as the picture
  const glue = of(/^Wood glue$/), bit = of(/^35 mm Forstner/);
  for (const l of [glue, bit]) { assert.equal(l.links.length, 1); assert.match(l.links[0].url, /^https:\/\/www\.amazon\.es\/dp\//); }
  assert.deepEqual(glue.pic, { icon: 'droplet' }); assert.deepEqual(bit.pic, { icon: 'drill' });
  // every line has a picture
  assert.ok(lines.every(l => l.pic && (l.pic.icon || l.pic.board || l.pic.profile || l.pic.photo)));
});

/* ---------- Finish layers (make.finish) ---------- */
const withFinish = (p, layers) => ({ ...p, make: { ...(p.make || {}), finish: layers === null ? null : { layers } } });
const preset = (key, color = '#2f4f4f') => plain(finishPreset(key, null, color).layers);
// a Bruguer Dux colour sold on Amazon, as the guide's picker keeps it (shopPaint, the line's name before the colour's)
const dux = (() => {
  const r = SHOP_SEEDS.bruguer.ranges.find(x => x.id === 'dux-s'), c = r.colours.find(x => r.links[x[0]]);
  return { ref: `shop:bruguer:dux-s-${c[0]}`, name: `${r.line}, ${c[1]}`, shop: 'Bruguer', url: r.links[c[0]], color: c[3], tinL: r.tin, coverage: r.coverage, coats: r.coats, wood: true, solvent: r.solvent === true };
})();

test('finish: the cleaner keeps known layers, one of each coat, in the only order that works', () => {
  assert.equal(cleanFinishLayers(null), null); assert.equal(cleanFinishLayers({ layers: 'x' }), null);
  assert.equal(cleanFinishLayers({ layers: [{ kind: 'glitter' }, { kind: 'sand', grit: 60 }, null] }), null, 'nothing known is left: no finish');
  const f = plain(cleanFinishLayers({ layers: [{ kind: 'varnish', coats: 9 }, { kind: 'sand', grit: 180 }, { kind: 'paint', coats: 0, color: '#123456' },
    { kind: 'sand', grit: 120 }, { kind: 'sand', grit: 180 }, { kind: 'primer', coats: 'two' }, { kind: 'paint', coats: 3 }, { kind: 'oil', coats: 2.4 }] }));
  assert.deepEqual(f.layers.map(l => l.kind + (l.grit || '')), ['sand120', 'sand180', 'primer', 'paint', 'oil', 'varnish']);
  assert.deepEqual(f.layers.map(l => l.coats || 0), [0, 0, 1, 1, 2, 4], 'coats rounded and kept within each kind’s range; junk gets its default');
  assert.deepEqual([f.layers[3].paint, f.layers[3].color], [null, '#123456'], 'the first paint wins: any furniture paint in its colour');
  // a library paint is kept as a wall's is, and its colour is the paint's
  const lib = plain(cleanFinishLayers({ layers: [{ kind: 'paint', paint: { ...dux, onclick: 'x' }, color: '#000000' }] })).layers[0];
  assert.equal(lib.paint.ref, dux.ref); assert.equal(lib.paint.wood, true); assert.equal(lib.paint.onclick, undefined); assert.equal(lib.color, dux.color);
  // kept with the piece (cleanMake), and a piece without one is as it was
  assert.deepEqual(plain(cleanMake({ runners: 'soft', finish: { layers: [{ kind: 'oil' }] } })), { runners: 'soft', main: null, back: null, finish: { layers: [{ kind: 'oil', coats: 2 }] } });
  assert.deepEqual(plain(cleanMake({ runners: 'soft' })), { runners: 'soft', main: null, back: null });
  assert.deepEqual(plain(cleanMake({ finish: { layers: [{ kind: 'sand', grit: 120 }] } })), { runners: null, main: null, back: null, finish: { layers: [{ kind: 'sand', grit: 120 }] } });
});

test('finish: the presets fill in the layers, the paint keeps its paint, and each finish says which preset it is', () => {
  assert.deepEqual(preset('painted').map(l => l.kind + (l.grit || '') + (l.coats ? '×' + l.coats : '')), ['sand120', 'sand180', 'primer×1', 'paint×2']);
  assert.equal(preset('painted')[3].color, '#2f4f4f', 'any furniture paint in the piece’s colour');
  assert.deepEqual(preset('oiled').map(l => l.kind + (l.grit || '')), ['sand120', 'sand180', 'sand240', 'oil']);
  assert.deepEqual(preset('varnished').map(l => l.kind + (l.grit || '')), ['sand120', 'sand180', 'varnish']);
  assert.deepEqual(preset('bare').map(l => l.kind + (l.grit || '')), ['sand120', 'sand180']);
  const was = cleanFinishLayers({ layers: [{ kind: 'paint', paint: dux }] });
  assert.equal(plain(finishPreset('painted', was, '#ffffff')).layers[3].paint.ref, dux.ref, 'back to Painted keeps the paint chosen');
  for (const k of ['painted', 'oiled', 'varnished', 'bare']) assert.equal(finishPresetOf(finishPreset(k, null, '#fff')), k);
  assert.equal(finishPresetOf(cleanFinishLayers({ layers: [{ kind: 'paint' }] })), 'painted', 'painted with no primer is still painted');
  assert.equal(finishPresetOf(cleanFinishLayers({ layers: [{ kind: 'paint' }, { kind: 'varnish' }] })), null);
  assert.equal(finishPresetOf(null), null);
});

test('finish: tins are the area times the coats over how far a litre goes, in whole tins', () => {
  assert.deepEqual(plain(tinsFor(3.6, 2, 12, 0.75)), { litres: 0.6, tins: 1 });
  const big = tinsFor(10, 2, 12, 0.75); assert.equal(big.tins, 3); assert.ok(Math.abs(big.litres - 5 / 3) < 1e-9);       // 1.67 L: 2.2 tins
  assert.equal(tinsFor(9, 1, 12, 0.75).tins, 1, '0.75 L in a 0.75 L tin is one tin, not two');
  assert.equal(tinsFor(0, 2, 12, 0.75).tins, 0);
  // the kit's lines say the same as the formula, for the area its parts give
  const k = cabinetKit(withFinish(basic('night'), [{ kind: 'paint', paint: dux, coats: 2 }]));
  const a = k.finishing.area, t = tinsFor(a, 2, dux.coverage, dux.tinL), line = plain(k.supplies).find(x => x[0][0] === 'Furniture paint');
  assert.ok(a > 0.5 && a < 3, `a bedside table's finish covers ${a} m²`);
  assert.match(line[1], new RegExp(`^${t.tins} tins? of 0\\.75 L · `));
});

test('finish: none chosen keeps the one step, the three lines and the tools it always had', () => {
  for (const p of [basic('night'), basic('bookcase'), cupboard([{ h: 0.25, fill: 'open' }, { h: '1fr', fill: 'door' }])]) {
    const k = cabinetKit(p), k0 = cabinetKit(withFinish(p, null));
    assert.deepEqual(plain(k0.supplies), plain(k.supplies)); assert.deepEqual(plain(k0.steps), plain(k.steps));
    assert.equal(k.steps.filter(s => s.text === 'Fill the screw holes, sand, and paint or oil it.').length, 1);
    assert.deepEqual(plain(k.supplies.slice(-3).map(x => [x[0][0], x[1]])).map(x => x[0]), ['Wood filler', 'Sandpaper, 120 and 180 grit', 'Paint for furniture, or a wood oil']);
    assert.ok(!k.tools.some(t => /roller/i.test(t[0])));
    assert.equal(k.finishing.layers, null); assert.equal(k.finishing.look, null); assert.equal(k.finishing.preset, null);
  }
});

test('finish: each layer is a step after the piece is made, the drawers out first and back at the end; the lights still come last', () => {
  const night = basic('night'), k0 = cabinetKit(night);
  const k = cabinetKit(withFinish(night, preset('painted')));
  assert.equal(k.steps.length, k0.steps.length - 1 + 3, 'sanding, primer, paint');
  const [sand, prime, paint] = k.steps.slice(-3).map(s => s.text);
  assert.match(sand, /^Take the drawers out and unscrew the knobs, so each is finished laid flat\. Fill the screw holes/);
  assert.match(sand, /along the grain: 120 grit first, then 180,/);
  assert.match(prime, /^Prime it: one coat of the primer, with the roller.*Let it dry 5 hours \(a week if the paint is a synthetic enamel\), then sand/);
  // the paint's own wait: a synthetic enamel a week over the water-based primer, a water-based one its own hours between coats
  const proalux = (() => { const r = SHOP_SEEDS.proa.ranges.find(x => x.id === 'lux-s'), c = r.colours[0];
    return { ref: `shop:proa:lux-s-${c[0]}`, name: `${r.line}, ${c[1]}`, shop: 'PROA', url: r.links[c[0]], color: c[3], tinL: r.tin, coverage: r.coverage, coats: r.coats, wood: true, recoat: r.recoat }; })();
  const coatsOf = (p) => cabinetKit(withFinish(night, [...preset('painted').slice(0, 3), { kind: 'paint', paint: p, coats: 2 }])).steps.slice(-2).map(s => s.text);
  assert.match(coatsOf(dux)[0], /Let it dry a week, then sand/);
  assert.match(coatsOf(dux)[1], /two thin coats of Dux enamel, satin, .*, as far apart as its tin says,/);
  assert.match(coatsOf(proalux)[0], /Let it dry 5 hours, then sand/);
  assert.match(coatsOf(proalux)[1], /two thin coats of Proalux enamel, satin, [^,]+, with the roller .*, 4 hours apart,/);
  assert.match(cabinetKit(withFinish(night, preset('varnished'))).steps.slice(-1)[0].text, /three thin coats of the varnish with the brush, along the grain, an hour apart,/);
  assert.match(paint, /^Paint it: two thin coats of the paint.*sanding lightly with 240 grit between coats.* When it’s dry, put the drawers back and screw the knobs back on\.$/);
  const oiled = cabinetKit(withFinish(night, preset('oiled'))).steps.slice(-2).map(s => s.text);
  assert.match(oiled[0], /120 grit first, then 180 and 240/);
  assert.match(oiled[1], /^Oil it: wipe the oil on, along the grain, with a lint-free cloth, leave it as long as its tin says to soak in.*Two coats, a day apart\..*can catch fire on their own\./);
  // MDF: no grain to sand along, and its edges primed twice
  const mdf = cabinetKit(withFinish({ ...night, make: { main: 'basic:board-mdf18' } }, preset('painted'))).steps.map(s => s.text);
  assert.ok(mdf.some(t => /^Prime it: .*and a second on the cut edges/.test(t)));
  assert.ok(!mdf.some(t => /along the grain/.test(t)));
  // a finish with no sanding: the first coat's step starts by taking it apart and filling
  const quick = cabinetKit(withFinish(night, [{ kind: 'varnish', coats: 1 }])).steps.slice(-1)[0].text;
  assert.match(quick, /^Take the drawers out.*Fill the screw holes.*Varnish it: one thin coat of the varnish with the brush, along the grain\. When it’s dry/);
  // doors unclip from their plates; the lights are fitted after the last coat
  const lit = cabinetKit(withFinish(litCupboard(), preset('varnished'))), U = lit.pieces.find(pc => pc.letter === 'U');
  assert.equal(U.step, lit.steps.length);
  assert.match(lit.steps[lit.steps.length - 1].text, /^Fit the lights/);
  assert.match(lit.steps[lit.steps.length - 3].text, /^Unclip the doors from their plates and unscrew the knobs/);
  assert.match(lit.steps[lit.steps.length - 2].text, /When it’s dry, clip the doors back on and screw the knobs back on\.$/);
});

test('finish: Shopping has the grits, each coat’s tins, the paint chosen by its own link, cloths for oil, and the roller', () => {
  const night = basic('night'), sup = (layers) => plain(cabinetKit(withFinish(night, layers)).supplies), names = (s) => s.map(x => x[0][0]);
  const painted = sup([...preset('painted').slice(0, 3), { kind: 'paint', paint: dux, coats: 2 }]);
  assert.deepEqual(names(painted).slice(-4), ['Wood filler', 'Sandpaper, 120, 180 and 240 grit', 'Water-based primer for wood', 'Furniture paint']);
  assert.match(painted.find(x => /^Sandpaper/.test(x[0][0]))[1], /^\d+ sheets? of each$/);
  // the pack has 3 sheets of each grit: a big piece needs more than one
  assert.match(plain(finishLines(plain(finishPreset('bare', null, '#ffffff')), 9)).find(x => /^Sandpaper/.test(x[0][0]))[1], /^6 sheets of each: 2 packs$/);
  const paint = painted.find(x => x[0][0] === 'Furniture paint');
  assert.deepEqual([paint[2].url, paint[2].amazon, paint[2].ref, paint[2].swatch], [dux.url, true, dux.ref, dux.color]);
  assert.equal(paint[2].item, `Bruguer ${dux.name}`);
  // in Shopping: the paint's own listing, with its shop's ref so its tag applies, and its colour as the picture
  const lines = plain(shopLines(cabinetKit(withFinish(night, [{ kind: 'paint', paint: dux }]))));
  const pl = lines.find(l => l.title === 'Furniture paint');
  assert.deepEqual(pl.links, [{ url: dux.url, ref: dux.ref, note: '' }]); assert.deepEqual(pl.pic, { swatch: dux.color });
  assert.match(pl.small, new RegExp(`· Bruguer ${dux.name}$`));
  // any furniture paint: a line in its colour with nowhere to buy it
  const any = plain(shopLines(cabinetKit(withFinish(night, preset('painted'))))).find(l => /^Furniture paint \(an enamel\)/.test(l.title));
  assert.deepEqual([any.links, any.url, any.pic], [[], null, { swatch: '#2f4f4f' }]);
  assert.ok(!cabinetKit(withFinish(night, preset('painted'))).unpriced.some(u => /null/.test(u)));
  // oil: the cloths, and no roller; varnish: the roller, no cloths; bare: only the sandpaper and the filler
  const oiled = cabinetKit(withFinish(night, preset('oiled')));
  assert.deepEqual(names(plain(oiled.supplies)).slice(-4), ['Wood filler', 'Sandpaper, 120, 180 and 240 grit', 'Oil for wooden furniture', 'Lint-free cotton cloths']);
  assert.ok(!oiled.tools.some(t => /roller/i.test(t[0])));
  assert.ok(cabinetKit(withFinish(night, preset('varnished'))).tools.some(t => /roller/i.test(t[0])));
  assert.deepEqual(names(sup(preset('bare'))).slice(-2), ['Wood filler', 'Sandpaper, 120 and 180 grit']);
  assert.ok(!names(sup(preset('bare'))).some(n => /^Paint for furniture/.test(n)), 'the generic paint-or-oil line goes');
});

test('finish: advice for what won’t work on the board it goes on', () => {
  const notes = (layers, main) => plain(cabinetKit(withFinish({ ...basic('night'), make: main ? { main } : {} }, layers)).finishing.notes);
  assert.deepEqual(notes(preset('painted')), []);
  assert.match(notes(preset('oiled'), 'basic:board-mdf18')[0], /^MDF has no grain/);
  assert.match(notes([{ kind: 'sand', grit: 120 }, { kind: 'paint' }], 'basic:board-mdf18')[0], /^Prime MDF/);
  assert.deepEqual(notes(preset('painted'), 'basic:board-mdf18'), []);
  assert.ok(notes([{ kind: 'sand', grit: 120 }, { kind: 'paint' }, { kind: 'oil' }]).some(n => /^Paint doesn’t stick to oiled wood/.test(n)));
  assert.ok(notes([{ kind: 'sand', grit: 120 }, { kind: 'oil' }, { kind: 'varnish' }]).some(n => /^Most varnishes don’t grip oiled wood/.test(n)));
  assert.ok(notes([{ kind: 'varnish' }]).some(n => /^Sand it before the first coat/.test(n)));
  // a synthetic enamel over the water-based primer waits a week; a water-based one, or any paint, gets no note
  const synth = [...preset('painted').slice(0, 3), { kind: 'paint', paint: dux }];
  assert.ok(notes(synth).some(n => /^This paint is a synthetic enamel: it goes on a week after the water-based primer.* 5 hours after it\.$/.test(n)));
  assert.ok(!notes(synth.filter(l => l.kind !== 'primer')).some(n => /synthetic enamel/.test(n)), 'no primer, no wait');
});

test('finish: how it looks: its paint’s colour, else the board’s own, a little darker oiled', () => {
  const night = basic('night');
  const look = (layers) => plain(cabinetKit(withFinish(night, layers)).finishing.look);
  assert.deepEqual(look(preset('painted', '#123456')), { kind: 'paint', color: '#123456' });
  assert.deepEqual(look(preset('oiled')), { kind: 'oil', color: null });
  assert.deepEqual(look(preset('varnished')), { kind: 'varnish', color: null });
  assert.deepEqual(look(preset('bare')), { kind: 'bare', color: null });
  // the room's colour for it: the paint's; pine's own (0xe7c895), oiled a little darker; none without a finish
  assert.equal(finishColor(withFinish(night, preset('painted', '#123456'))), '#123456');
  assert.equal(finishColor(withFinish(night, preset('bare'))), '#e7c895');
  assert.equal(finishColor(withFinish(night, preset('oiled'))), '#cbb083');
  assert.equal(finishColor(night), null);
});

test('paints for wood: a chart line its maker sells for wood says so, through to the paint the guide keeps', () => {
  assert.equal(cleanRange({ id: 'x', colours: [], wood: true }).wood, true);
  assert.equal(cleanRange({ id: 'x', colours: [], wood: 'yes' }).wood, undefined);
  assert.equal('wood' in cleanRange({ id: 'x', colours: [] }), false, 'a wall paint’s range is as it was');
  const lines = SHOP_SEEDS.bruguer.ranges.map(cleanRange), wood = lines.filter(r => r.wood).map(r => r.id);
  assert.deepEqual(plain(wood), ['dux-b', 'dux-s', 'dux-m', 'acr-b', 'acr-s', 'acr-m']);
  const { products } = rangeProducts(lines);
  const view = (p) => plain(TYPES.paint.view({ ...p, specs: p.specs }, () => null)).paint;
  assert.equal(view(products.find(p => p.range === 'dux-s')).wood, true);
  assert.equal(view(products.find(p => p.range === 'elegance')).wood, false);
  assert.ok(!products.find(p => p.range === 'mix').specs.some(s => s.key === 'surfaces'), 'no new row on a wall paint');
  assert.deepEqual(plain(SHOP_SEEDS.proa.ranges.filter(r => r.wood).map(r => r.id)), ['lux-s', 'lux-b', 'lux-m', 'synth', 'rapid']);
  // the hours before the next coat and a synthetic enamel, from the makers' pages, through to the paint the guide keeps
  assert.deepEqual(plain(cleanRange({ id: 'x', colours: [], recoat: 4, solvent: true })), { id: 'x', line: '', about: '', finish: '', tin: 4, coverage: 10, coats: 2, link: null, links: {}, colours: [], recoat: 4, solvent: true });
  assert.deepEqual(['recoat', 'solvent'].map(k => k in cleanRange({ id: 'x', colours: [], recoat: 'soon', solvent: 'yes' })), [false, false]);
  const proa = rangeProducts(SHOP_SEEDS.proa.ranges.map(cleanRange)).products;
  assert.deepEqual(['lux-s', 'synth', 'rapid'].map(id => { const v = view(proa.find(p => p.range === id)); return [v.recoat, v.solvent]; }), [[4, false], [24, true], [24, true]]);
  assert.deepEqual([view(products.find(p => p.range === 'dux-s')).solvent, view(products.find(p => p.range === 'dux-s')).recoat], [true, null], 'Bruguer gives no recoat on its pages');
  assert.deepEqual([view(products.find(p => p.range === 'acr-s')).solvent, view(products.find(p => p.range === 'elegance')).solvent], [false, false]);
});

/* ---------- Screws, holes and the parts' own drawings ---------- */
const keyed = (k, key) => plain(k.partList).find(b => b.key === key);
const tallCupboard = (extra = {}) => basic('bookcase', { w: 0.8, d: 0.35, h: 1.9, ...extra, make: { spec: { base: { type: 'none', h: 0 }, pull: 'knob',
  rows: [{ h: '1fr', fill: 'open' }, { h: '1fr', fill: 'open' }, { h: '1fr', fill: 'door', shelves: 2 }], ...(extra.spec || {}) } } });

test('screws: 5 cm in from each end of a joint, at most 15 cm apart, at least two (a quarter in on a short one)', () => {
  assert.deepEqual(plain(screwSpots(0.35)), [0.05, 0.175, 0.3]);
  assert.deepEqual(plain(screwSpots(0.07)), [0.0175, 0.0525]);
  assert.deepEqual(plain(screwSpots(0.8, 0.25)), [0.05, 0.2833, 0.5167, 0.75]);
  // the drawers' fronts: long enough to bite well into the front without coming through it
  assert.deepEqual([0.018, 0.015, 0.012].map(t => screwZ(t).key), ['screws30', 'screws25', 'screws16']);
});

test('kits: each part has its own frame, its holes measured from two of its edges, each the size its screw takes (the bedside table)', () => {
  const k = cabinetKit(basic('night'));
  // 45 × 40 × 50 cm on legs 7.5 cm high: the sides 39.7 cm deep (behind the 3 mm back) and 40.7 cm high, three screws into the bottom
  const side = keyed(k, 'side-l');
  assert.deepEqual(side.frame, { len: 0.397, wid: 0.407, t: 0.018, faces: ['outside', 'inside'], edges: ['front', 'bottom'] });
  // the box's screws W (fischer Power-Fast II 4 × 40, hardware.json): through the side in Fabory's clearance hole for a 4 mm screw,
  // 4.5 mm, countersunk to the head's 8 mm
  assert.deepEqual(side.holes.filter(o => o.kind === 'clear').map(o => [o.u, o.v, o.dia, o.sink, o.face]), [[0.05, 0.009, 0.0045, 0.008, 'outside'], [0.1985, 0.009, 0.0045, 0.008, 'outside'], [0.347, 0.009, 0.0045, 0.008, 'outside']]);
  // the runners' box parts (KA 4532 Silent, 35 cm): Hettich's 37, 165 and 229 mm from the front edge for a front laid on, 18 mm
  // further back for Kobo's inset fronts, the wood screw 9 mm in front of each; on the rail's centre line, inside, blind pilots: the
  // 3.5 × 16 screws' line has no maker's pilot Kobo links, so Fabory's in softwood for pine, 2.5 mm
  const fits = side.holes.filter(o => o.kind === 'fit');
  assert.deepEqual(fits.map(o => [o.u, o.dia, o.depth, o.face]).slice(0, 3), [[0.046, 0.0025, 0.014, 'inside'], [0.174, 0.0025, 0.014, 'inside'], [0.238, 0.0025, 0.014, 'inside']]);
  assert.equal(fits.length, 6, 'three a runner, two drawers');
  // the drawers' sides: the runners' drawer parts, 37 and 257 mm from the box's front, on the same line, outside
  assert.deepEqual(keyed(k, 'drawer:r1:side-l').holes.filter(o => o.kind === 'fit').map(o => [o.u, o.face]), [[0.037, 'outside'], [0.257, 'outside']]);
  // the legs: no holes of Kobo's, a mark where each plate goes
  assert.deepEqual(keyed(k, 'bottom').marks.map(m => [m.u, m.v, m.face, m.label]), [[0.032, 0.05, 'underside', 'A leg’s plate, centred here'], [0.382, 0.05, 'underside', 'A leg’s plate, centred here'],
    [0.032, 0.35, 'underside', 'A leg’s plate, centred here'], [0.382, 0.35, 'underside', 'A leg’s plate, centred here']]);
  assert.deepEqual(keyed(k, 'side-r').frame.faces, ['inside', 'outside']);
  // the top: down through it into each side, 9 mm in from its ends
  assert.deepEqual(keyed(k, 'top').holes.map(o => [o.u, o.v, o.face]), [[0.009, 0.05, 'top'], [0.441, 0.05, 'top'], [0.009, 0.1985, 'top'], [0.441, 0.1985, 'top'], [0.009, 0.347, 'top'], [0.441, 0.347, 'top']]);
  // the bottom takes the sides' screws: a hole into each of its ends where each goes in, drilled at assembly
  assert.deepEqual(keyed(k, 'bottom').holes.map(o => [o.u, o.v, o.face, o.kind, o.depth]), [[0, 0.05, 'left edge', 'joint', 0.022], [0.414, 0.05, 'right edge', 'joint', 0.022],
    [0, 0.1985, 'left edge', 'joint', 0.022], [0.414, 0.1985, 'right edge', 'joint', 0.022], [0, 0.347, 'left edge', 'joint', 0.022], [0.414, 0.347, 'right edge', 'joint', 0.022]]);
  // the drawers' fronts: the knob's hole in the middle (its M4 screw: ISO 273's medium clearance, 4.5 mm), and in the back the
  // screws Z's from inside, through the box's front 3 cm in from its corners (the box's 3 cm, on the wider front: 58.7 mm in), with
  // fischer's pilot for a 3.5 mm Power-Fast II, 2 mm
  assert.deepEqual(keyed(k, 'drawer:r1:face').holes.map(o => [o.u, o.v, o.dia, o.face, o.kind]), [[0.0587, 0.043, 0.002, 'back', 'joint'], [0.3513, 0.043, 0.002, 'back', 'joint'],
    [0.205, 0.0953, 0.0045, 'front', 'pull'], [0.0587, 0.1375, 0.002, 'back', 'joint'], [0.3513, 0.1375, 0.002, 'back', 'joint']]);
  assert.deepEqual(keyed(k, 'drawer:r1:front').holes.filter(o => o.kind === 'clear').map(o => [o.u, o.v, o.dia, o.face]).slice(0, 2), [[0.03, 0.03, 0.004, 'back'], [0.3226, 0.03, 0.004, 'back']]);
  // parts alike share a drawing; a left and a right are mirror images, so each has its own
  const dr = plain(partDrawings(k));
  assert.deepEqual(dr.filter(d => d.letter === 'A').map(d => [d.label, d.count]), [['A · Sides, left', 1], ['A · Sides, right', 1]]);
  assert.deepEqual(dr.filter(d => d.letter === 'E').map(d => [d.count, d.keys]), [[2, ['drawer:r1:face', 'drawer:r2:face']]]);
  // a plinth's front and back are each screwed from their own face, so each has its own drawing, named for which it is: four holes
  // through it, four holes in its top edge for the bottom's screws; its sides take the front's and the back's screws in their ends
  const pl = plain(partDrawings(cabinetKit(tallCupboard({ spec: { base: { type: 'plinth', h: 0.07 } } })))).filter(d => d.letter === 'P');
  assert.deepEqual(pl.map(d => [d.label, d.count, d.holes.length]), [['P · Plinth, front and back: the front one', 1, 8], ['P · Plinth, front and back: the back one', 1, 8],
    ['P · Plinth, sides, left', 1, 4], ['P · Plinth, sides, right', 1, 4]]);
  assert.deepEqual([...new Set(pl[2].holes.map(o => o.face))], ['front edge', 'back edge']);
  // a part with nothing to drill still has a drawing (its size), with no holes: the back, pinned on
  assert.deepEqual(dr.filter(d => d.letter === 'D').map(d => [d.holes.length, d.marks.length]), [[0, 0]]);
  // a point of a part and back again
  const f = boardFrame(0.018, 0.4, 0.3, -0.2, 0.5, 0.01), p = toPart(f, -0.209, 0.4, 0.1);
  assert.deepEqual(plain(p), { u: 0.06, v: 0.1, face: 'outside' });
  const back = plain(fromPart(f, p.u, p.v, p.face));
  assert.deepEqual([back.x, back.y, back.z].map(v => Math.round(v * 1e4) / 1e4), [-0.209, 0.4, 0.1]);
  // on one of its edges: in the middle of its thickness
  const top = plain(fromPart(f, 0.06, 0.4, 'top edge'));
  assert.deepEqual([top.x, top.y, top.z].map(v => Math.round(v * 1e4) / 1e4), [-0.2, 0.7, 0.1]);
});

test('kits: each screw W and Z has its hole in the part it goes into, in that part’s edge or face, drilled at assembly', () => {
  // the tall cupboard: 36 screws W, 36 holes for them, in the sides' top edges, the bottom's ends, and each shelf's (those behind the
  // door too, measured from their own front edge, set back)
  const k = cabinetKit(tallCupboard()), W = k.pieces.filter(pc => pc.letter === 'W'), J = plain(k.partList).flatMap(b => b.holes.filter(o => o.kind === 'joint').map(o => ({ key: b.key, ...o })));
  assert.equal(J.length, W.length);
  assert.deepEqual([...new Set(J.map(o => o.key))], ['side-l', 'side-r', 'bottom', 'shelf:r2', 'shelf:r1', 'inner:r3:0', 'inner:r3:1']);
  assert.ok(J.every(o => o.edge && o.face === `${o.edge} edge` && o.screw === 'W' && o.dia === 0.0025 && o.depth === 0.022), '40 mm screws through 18 mm: 22 mm in, with fischer’s 2.5 mm pilot');
  assert.deepEqual(J.filter(o => o.key === 'inner:r3:0').map(o => [o.u, o.v, o.face]).slice(0, 2), [[0, 0.05, 'left edge'], [0.764, 0.05, 'right edge']]);
  assert.deepEqual([...new Set(J.filter(o => o.key === 'side-l').map(o => [o.v, o.face].join()))], ['1.882,top edge'], 'the sides stop under the top');
  assert.match(J[0].label, /^For a screw W, drilled at assembly through its clearance hole in B$/);
  // the steps: not drilled with the parts, drilled through the clearance hole as each goes together, as deep as the screw goes in
  assert.match(k.steps[1].text, /Leave the holes the drawings say are drilled at assembly: each is drilled through the clearance hole in the part screwed to it/);
  assert.match(k.steps.find(s => /^Glue the bottom C/.test(s.text)).text, /drill through its clearance hole with the 2\.5 mm bit, 22 mm into that edge first \(the hole that part’s drawing gives\)/);
  // the bedside table's: the drawers' boxes into their fronts' and backs' ends, and the fronts Z into the fronts' backs, 30 mm
  // screws through the box's 18 mm front, 12 mm in
  // (Z1: the fronts'; Z2, the runners' own, go into the boards through their fittings, in blind pilots of their own)
  const n = cabinetKit(basic('night')), NJ = plain(n.partList).flatMap(b => b.holes.filter(o => o.kind === 'joint'));
  assert.equal(NJ.length, n.pieces.filter(pc => pc.letter === 'W' || pc.letter === 'Z1').length);
  assert.deepEqual([...new Set(NJ.filter(o => !o.edge).map(o => [o.face, o.depth, o.screw].join()))], ['back,0.012,Z1']);
  assert.match(n.steps.find(s => /^Fix the fronts E/.test(s.text)).text, /Before each screw, with the front clamped in place, drill on through its hole with the 2 mm bit, 12 mm into the front’s back/);
  // a maker's hole that runs into one of them, along it (not only where it starts), is said
  const into = { u: 0, v: 0.05, dia: 0.003, depth: 0.022, edge: 'left' }, f = { len: 0.414, t: 0.018 };
  assert.equal(holeMeets(into, { u: 0.015, v: 0.05, dia: 0.008, depth: null }, f), true);
  assert.equal(holeMeets(into, { u: 0.015, v: 0.05, dia: 0.008, depth: 0.005 }, f), false, 'a shallow hole doesn’t reach it');
  assert.equal(holeMeets(into, { u: 0.04, v: 0.05, dia: 0.008, depth: null }, f), false, 'past its end');
});

test('kits: every screw is drilled for and bought, the shelves behind the doors’ too; the back is glued as well as pinned', () => {
  const k = cabinetKit(tallCupboard()), W = k.pieces.filter(pc => pc.letter === 'W');
  // 3 a side into the bottom, 3 a side down through the top, 3 a side into each of the two shelves between rows and the two behind the doors
  assert.equal(W.length, 6 + 6 + 2 * 6 + 2 * 6);
  assert.ok(W.every(pc => pc.role === 'screw'));
  assert.equal(W.filter(pc => /^inner:/.test(pc.group)).length, 12, 'the shelves behind the doors are screwed too');
  const clears = plain(k.partList).flatMap(b => b.holes).filter(o => o.kind === 'clear');
  assert.equal(clears.length, W.length, 'a clearance hole for each screw');
  assert.equal(plain(k.supplies).find(x => x[0][0] === 'Wood screws, 4 × 40 mm')[1], '36, for the box');
  assert.match(k.steps[1].text, /the 36 clearance holes for the screws \(W\), so their thread pulls the next part tight: 4\.5 mm, countersunk to 8 mm as each drawing gives, right through/);
  // the bits: the sizes the holes take, in one line (no one listing has them all); a hole saw and the listed bits as before
  assert.ok(k.tools.some(t => t[0] === 'Wood drill bits of 2.5 and 4.5 mm, and a countersink' && t[1] === null));
  assert.match(k.steps.find(s => /^Glue the bottom C/.test(s.text)).text, /3 screws W a side, 5 cm from each end and evenly between/);
  assert.match(k.steps.find(s => /back D on/.test(s.text)).text, /Run a thin line of glue along the back edges of the sides and the bottom, then pin the back D on/);
  // the drawers' fronts on 18 mm boards: 3.5 × 30, four a front
  const dresser = cabinetKit(basic('dresser')), n = dresser.moves.length;
  assert.equal(plain(dresser.supplies).find(x => x[0][0] === 'Wood screws, 3.5 × 30 mm')[1], `${4 * n}, for the fronts`);
  assert.match(dresser.steps.find(s => /^Fix the fronts E/.test(s.text)).text, /4 screws Z1 \(3\.5 × 30 mm\) each/);
});

/* ---------- The fittings' own screws, where their makers' sheets put them ---------- */
const fitsOf = (k, key) => keyed(k, key).holes.filter(o => o.kind === 'fit');
const r4 = (v) => Math.round(v * 1e4) / 1e4;

test('fittings: each hinge screwed beside its cup and each plate on its side’s holes, by Emuca’s sheet; the 3.5 × 16 screws counted from them', () => {
  const k = cabinetKit(cupboard([{ h: 0.25, fill: 'open' }, { h: '1fr', fill: 'door' }]));
  // Emuca 1011507: the hinge's two screws 48 mm apart, 6 mm from the cup's centre away from the hinged edge, blind 2.5 mm pilots in the
  // back (Fabory's in softwood for a 3.5 mm screw: the pine door)
  for (const key of ['door:r2:0', 'door:r2:1']) {
    const leaf = keyed(k, key), cups = leaf.holes.filter(o => o.kind === 'cup'), fits = fitsOf(k, key);
    assert.equal(cups.length, 2); assert.equal(fits.length, 4, `${key}: two screws a hinge`);
    for (const c of cups) {
      const near = fits.filter(f => Math.abs(f.v - c.v) < 0.03);
      assert.deepEqual(near.map(f => r4(Math.abs(f.u - c.u))), [0.006, 0.006], `${key}: 6 mm from the cup`);
      assert.equal(r4(Math.abs(near[0].v - near[1].v)), 0.048, `${key}: 48 mm apart`);
      assert.ok(near.every(f => f.face === c.face && f.dia === 0.0025 && f.depth === 0.014 && f.screw === 'Z'));
    }
  }
  // its plate: two holes 32 mm apart, 37 mm back from the side's front edge, on the inside; one door on each side
  for (const key of ['side-l', 'side-r']) {
    const fits = fitsOf(k, key);
    assert.equal(fits.length, 4, `${key}: two plates, two screws each`);
    assert.ok(fits.every(f => r4(f.u) === 0.037 && f.face === 'inside'), `${key}: 37 mm back`);
    const vs = fits.map(f => f.v).sort((a, b) => a - b);
    assert.deepEqual([r4(vs[1] - vs[0]), r4(vs[3] - vs[2])], [0.032, 0.032]);
  }
  // one size of screw besides the box's, so it's Z alone; each drawn is bought, its bit in the bits' line and the hinges' 35 mm bit listed
  const Z = k.pieces.filter(pc => pc.letter === 'Z');
  assert.equal(Z.length, 16); assert.ok(Z.every(pc => pc.role === 'screw'));
  assert.equal(plain(k.supplies).find(x => x[0][0] === 'Wood screws, 3.5 × 16 mm')[1], '16, for the hinges and their plates');
  assert.ok(k.tools.some(t => t[0] === 'Wood drill bits of 2.5 and 4.5 mm, and a countersink') && k.tools.some(t => /^35 mm Forstner bit/.test(t[0])));
  assert.match(k.steps[1].text, /the 16 pilot holes for the fittings’ screws \(Z\): 2\.5 mm, 14 mm deep/);
  assert.match(k.steps.find(s => /^Press a hinge R into each cup/.test(s.text)).text, /two screws Z in the holes beside its cup/);
  // the plates' screws stay on the side when the door swings
  assert.ok(Z.filter(pc => pc.group === 'door:r2:plate').every(pc => pc.act === undefined));
  // nothing fitted, nothing to screw it with: an open bookcase has no Z, no 3.5 × 16 and no 35 mm bit
  const open = cabinetKit(cupboard([{ h: 0.3, fill: 'open' }, { h: '1fr', fill: 'open' }]));
  assert.ok(!open.pieces.some(pc => /^Z/.test(pc.letter)) && !plain(open.supplies).some(x => /3\.5 × 16/.test(x[0][0])) && !open.tools.some(t => /^35 mm/.test(t[0])));
});

test('fittings: a push latch’s holes from Emuca’s sheet under the board above; castors and legs marked where their plates go', () => {
  // Emuca 1900521: its holes 12, 37, 44 and 64 mm back from the carcass's front edge, which is the shut door's back plus its 2 mm gap
  const k = cabinetKit(cupboard([{ h: '1fr', fill: 'door' }], { hinges: 'push', pull: 'none' }));
  const marks = keyed(k, 'top').marks.filter(m => /push latch/.test(m.label));
  assert.equal(marks.length, 8, 'four a latch, a latch a door');
  assert.deepEqual([...new Set(marks.map(m => r4(m.v)))].sort(), [0.032, 0.057, 0.064, 0.084]);
  assert.ok(marks.every(m => m.face === 'underside'));
  assert.match(k.steps.find(s => /push latch T/.test(s.text)).text, /with the screws that come with it, on the marks the board’s drawing gives/);
  // castors: their four screws on the corners of their plate's square, through its holes; their screws come with them
  // (Emuca 2036221, 64 mm high: a 32 mm square of 4.5 mm holes; 2036321, 96 mm high: 45 mm, 6.5 mm holes)
  for (const [h, side, hole] of [[0.064, 0.032, '4.5'], [0.096, 0.045, '6.5']]) {
    const c = cabinetKit(tallCupboard({ spec: { base: { type: 'castors', h } } })), cm = keyed(c, 'bottom').marks;
    assert.equal(cm.length, 16, 'four castors, four screws each');
    assert.ok(cm.every(m => m.label === `A castor’s screw (they come with it), through its plate’s ${hole} mm hole`), cm[0].label);
    const us = [...new Set(cm.map(m => r4(m.u)))].sort((a, b) => a - b), vs = [...new Set(cm.map(m => r4(m.v)))].sort((a, b) => a - b);
    assert.deepEqual([r4(us[1] - us[0]), r4(vs[1] - vs[0])], [side, side]);
    assert.equal(fitsOf(c, 'bottom').length, 0, 'no pilots of Kobo’s: their screws come with them');
  }
  // castors no kit in the library is as tall as: one mark where the plate's centre goes, as before
  assert.deepEqual(plain(keyed(cabinetKit(tallCupboard({ spec: { base: { type: 'castors', h: 0.1 } } })), 'bottom').marks.map(m => m.label))[0], 'A castor’s plate, centred here');
});

test('fittings: the lights’ profiles screwed under the board above, as many screws as the strip’s spots, through 5 mm holes', () => {
  const k = cabinetKit(litCupboard());
  // 70 cm strips: 5 cm in from each end and no more than 15 cm apart, five screws a profile; with the doors' 16, 26 of 3.5 × 16
  const fits = plain(k.partList).flatMap(b => b.holes.filter(o => o.kind === 'fit' && /profile/.test(o.label)).map(o => ({ ...o, key: b.key })));
  assert.equal(fits.length, 10);
  assert.ok(fits.every(f => f.face === 'underside'));
  const last = k.steps[k.steps.length - 1].text;
  assert.match(last, /drill 5 holes of 5 mm through each profile’s base, 5 cm from each end and evenly between, and screw it under the board above its row.*5 screws Z a profile/);
  assert.ok(last.indexOf('screw it under') < last.indexOf('Press the strip'), 'the profile up first, then the strip in it');
  assert.equal(plain(k.supplies).find(x => x[0][0] === 'Wood screws, 3.5 × 16 mm')[1], '26, for the hinges, their plates and lights’ profiles');
});

test('fittings: drawer runners on Hettich’s holes; the hidden ones’ pins, locking devices and their 3.5 × 20 screws', () => {
  // KA 4532 Silent, 35 cm: three screws on each box side, two on each drawer side; the fronts' own screws a size of their own
  const k = cabinetKit(basic('night'));
  assert.deepEqual([...new Set(k.pieces.filter(pc => pc.role === 'screw').map(pc => pc.letter))].sort(), ['W', 'Z1', 'Z2']);
  assert.equal(k.pieces.filter(pc => pc.letter === 'Z2').length, 2 * (6 + 4));
  assert.equal(plain(k.supplies).find(x => x[0][0] === 'Wood screws, 3.5 × 16 mm')[1], '20, for the runners');
  // the box parts stay when the drawer opens; the drawer parts go with it
  const Z2 = k.pieces.filter(pc => pc.letter === 'Z2');
  assert.equal(Z2.filter(pc => pc.act === undefined).length, 12); assert.equal(Z2.filter(pc => pc.act !== undefined).length, 8);
  // hidden runners (Quadro): screws on the box sides only, a pin hole in the bottom's back edge for each, a locking device under each
  // front corner with two 3.5 × 20 screws, the pair sold in fives
  const h = cabinetKit(basic('night', { make: { runners: 'hidden' } }));
  assert.deepEqual([...new Set(h.pieces.filter(pc => pc.role === 'screw').map(pc => pc.letter))].sort(), ['W', 'Z1', 'Z2', 'Z3']);
  assert.equal(h.pieces.filter(pc => pc.letter === 'Z3').length, 2 * 4, 'two devices a drawer, two screws each');
  assert.equal(fitsOf(h, 'drawer:r1:bottom').length, 4);
  assert.ok(fitsOf(h, 'drawer:r1:bottom').every(f => f.screw === 'Z3' && f.face === 'underside'));
  const sup = plain(h.supplies);
  assert.equal(sup.find(x => x[0][0] === 'Wood screws, 3.5 × 20 mm')[1], '8, for the runners’ locking devices');
  assert.match(sup.find(x => /^Hettich 9144597/.test(x[0][0]))[1], /^2 pairs · sold in packs of 5/);
  const drawerStep = h.steps.find(s => /6 mm hole 10 mm deep/.test(s.text));
  assert.ok(drawerStep, 'the pin holes'); assert.match(drawerStep.text, /7 mm in from each side’s inside face and 11 mm up from the bottom’s underside/);
  assert.match(h.steps.find(s => /locking device/.test(s.text)).text, /\(Hettich 9144597: a left and a right\), 2 screws Z3 each.*until the locking devices click/);
  // rollers: their box parts dimensioned, their drawer parts not, so those are counted as about as many
  const r = cabinetKit(basic('night', { make: { runners: 'rollers' } }));
  assert.match(plain(r.supplies).find(x => x[0][0] === 'Wood screws, 3.5 × 16 mm')[1], /^about \d+, for the runners$/);
});

test('kits: the shelves’ step only when there are shelves to fit (a one-row TV bench has none)', () => {
  const shelves = (k) => k.steps.filter(s => /^Mark the shelves’ heights/.test(s.text)).length;
  const bench = cabinetKit(cupboard([{ h: '1fr', fill: 'open' }], {}, { w: 1.4, d: 0.4, h: 0.5 }, { type: 'legs', h: 0.1 }));
  assert.equal(shelves(bench), 0);
  assert.equal(shelves(cabinetKit(cupboard([{ h: 0.2, fill: 'open' }, { h: '1fr', fill: 'drawer' }], {}, { w: 1.4, d: 0.4, h: 0.5 }, { type: 'legs', h: 0.1 }))), 1);
  assert.equal(shelves(cabinetKit(cupboard([{ h: '1fr', fill: 'door', shelves: 1 }]))), 1, 'a shelf behind the doors is one');
});

test('kits: a piece tall for its depth is fixed to the wall, its own step before the lights, unless it stands on castors', () => {
  const k = cabinetKit(tallCupboard()), wall = k.steps.findIndex(s => /^Fix it to the wall/.test(s.text));
  assert.equal(wall, k.steps.length - 1, 'last, with no lights');
  assert.match(k.steps[wall - 1].text, /^Fill the screw holes/, 'after the finish');
  assert.match(k.steps[wall].text, /two anti-tip brackets Y onto the top B at the back, 5 cm in from each side.*8 mm masonry bit, 7\.0 cm deep.*On plasterboard/);
  const Y = k.pieces.filter(pc => pc.letter === 'Y');
  assert.equal(Y.length, 2); assert.ok(Y.every(pc => pc.step === wall + 1 && pc.role === 'bracket'));
  assert.equal(plain(k.supplies).find(x => x[0][0] === 'Anti-tip kit, two brackets')[1], '1 kit, 2 brackets');
  assert.ok(k.tools.some(t => t[0] === '8 mm masonry drill bit'));
  assert.equal(keyed(k, 'top').marks.length, 4, 'its brackets’ screws marked on the top');
  const wide = cabinetKit(tallCupboard({ w: 1.4 }));
  assert.equal(wide.pieces.filter(pc => pc.letter === 'Y').length, 4);
  assert.equal(plain(wide.supplies).find(x => x[0][0] === 'Anti-tip kit, two brackets')[1], '2 kits, 4 brackets');
  const lit = cabinetKit(tallCupboard({ spec: { rows: [{ h: '1fr', fill: 'open', led: true }, { h: '1fr', fill: 'open' }] } }));
  assert.match(lit.steps[lit.steps.length - 2].text, /^Fix it to the wall/, 'before the lights');
  for (const p of [basic('night'), tallCupboard({ spec: { base: { type: 'castors', h: 0.1 } } })]) {
    const x = cabinetKit(p);
    assert.ok(!x.steps.some(s => /^Fix it to the wall/.test(s.text)) && !x.pieces.some(pc => pc.letter === 'Y') && !x.tools.some(t => /masonry/.test(t[0])));
  }
});

test('kits: the parts are named after their rows, so a row moved keeps its parts’ names', () => {
  const spec = { base: { type: 'plinth', h: 0.07 }, pull: 'knob', rows: [{ id: 'r1', h: 0.3, fill: 'open' }, { id: 'r2', h: '1fr', fill: 'door' }, { id: 'r3', h: 0.2, fill: 'drawer' }] };
  const p = basic('bookcase', { w: 0.8, d: 0.4, h: 1.2, make: { spec } }), keys = (x) => plain(cabinetKit(x).partList).map(b => b.key);
  const before = keys(p);
  for (const key of ['shelf:r1', 'shelf:r2', 'door:r2:0', 'door:r2:1', 'drawer:r3:face', 'drawer:r3:side-l']) assert.ok(before.includes(key), key);
  const moved = dragRow(spec, 'r3', 0);
  assert.deepEqual(plain(moved.rows.map(r => r.id)), ['r3', 'r1', 'r2']);
  const after = keys({ ...p, make: { spec: cleanLayout(moved) } });
  for (const key of ['shelf:r3', 'shelf:r1', 'door:r2:0', 'drawer:r3:face']) assert.ok(after.includes(key), key);
  assert.ok(!after.includes('shelf:r2'), 'the door row is at the bottom now: no shelf under it');
  assert.equal(dragRow(spec, 'r1', 0), null, 'already there');
  assert.deepEqual(plain(designIds([{}, { id: 'r5' }, {}])), ['r6', 'r5', 'r7']);
  assert.deepEqual(plain(designIds([{}, {}])), ['r1', 'r2']);
});

test('design: a shelf dragged snaps its top to the centimetre and leaves each row at least its least; one behind doors keeps its place', () => {
  const p = basic('bookcase', { w: 0.8, d: 0.4, h: 0.9, make: { spec: { base: { type: 'plinth', h: 0.07 }, pull: 'knob', rows: [{ id: 'r1', h: '1fr', fill: 'open' }, { id: 'r2', h: '1fr', fill: 'open' }] } } });
  const s = pieceDesign(p), t = 0.018;
  // the body: 0.9 − 0.07 plinth − two 18 mm boards and a shelf, 77.6 cm, its top 88.2 cm up
  const r = dragShelf(s, 'shelf:r1', 0.5004, t);
  assert.ok(Math.abs(r.y - (0.51 - t / 2)) < 1e-9);
  assert.deepEqual(plain(r.spaces), [0.372, 0.404]);
  assert.deepEqual(plain(r.design.rows.map(x => x.h)), [0.372, 0.404]);
  // dragged as far as it goes: one row at its least (rowMin, the owner's rule), the other the rest of the 77.6 cm
  const least = rowMin({ fill: 'open' }, t), rest = Math.round((0.776 - least) * 10000) / 10000;
  assert.deepEqual(plain(dragShelf(s, 'shelf:r1', 2, t).spaces), [least, rest]);
  assert.deepEqual(plain(dragShelf(s, 'shelf:r1', -1, t).spaces), [rest, least]);
  assert.equal(dragShelf(s, 'shelf:r2', 0.5, t), null, 'no shelf under the bottom row');
  // the kit puts the shelf where the drag left it
  const k = cabinetKit({ ...p, make: { spec: cleanLayout(r.design) } });
  assert.ok(Math.abs(k.pieces.find(pc => pc.key === 'shelf:r1').mat.t[1] - r.y) < 1e-9);
  // two drawers stack on their runners: nothing between them to drag
  const drawers = pieceDesign(basic('dresser', { make: { spec: { base: { type: 'legs', h: 0.1 }, pull: 'knob', rows: [{ id: 'r1', h: '1fr', fill: 'drawer' }, { id: 'r2', h: '1fr', fill: 'drawer' }] } } }));
  assert.equal(dragShelf(drawers, 'shelf:r1', 0.4, t), null);
  // a shelf behind the doors: kept in its row's shelfAt, its underside from the row's bottom, 10 cm clear of the next
  const q = basic('bookcase', { w: 0.8, d: 0.4, h: 0.9, make: { spec: { base: { type: 'plinth', h: 0.07 }, pull: 'knob', rows: [{ id: 'r1', h: '1fr', fill: 'door', shelves: 2 }] } } });
  const qs = pieceDesign(q), row = solveRows(qs, t).rows[0], m = dragShelf(qs, 'inner:r1:0', row.y0 + 0.3 + t / 2, t);
  assert.equal(m.design.rows[0].shelfAt[0], 0.3);
  const S = cabinetKit({ ...q, make: { spec: cleanLayout(m.design) } }).pieces.filter(pc => pc.letter === 'S').map(pc => pc.mat.t[1]).sort((a, b) => a - b);
  assert.ok(Math.abs(S[0] - (row.y0 + 0.3 + t / 2)) < 1e-9);
  const up = dragShelf(qs, 'inner:r1:0', 5, t), b1 = up.design.rows[0].shelfAt[1];
  assert.ok(Math.abs(up.design.rows[0].shelfAt[0] - (b1 - t - 0.1)) < 1e-4, 'stops 10 cm under the next');
});

test('cleanPartHoles: only holes it can read, on parts Kobo names, within their limits', () => {
  assert.equal(cleanPartHoles(null), null); assert.equal(cleanPartHoles({}), null); assert.equal(cleanPartHoles([1]), null);
  const out = plain(cleanPartHoles({
    'side-l': { holes: [{ id: 'h1', u: 0.1, v: 0.2, dia: 0.5, depth: 1, face: 'outside' }, { id: 'h1', u: 0.1, v: 0.1 }, { id: 'x', u: 0, v: 0 }, { id: 'h2', u: 'a', v: 0 },
      { id: 'h3', u: 0.05, v: 0.05, face: 'sideways' }, { id: 'h4', u: 9, v: 0 }] },
    bogus: { holes: [{ id: 'h1', u: 0, v: 0 }] }, 'shelf:r2': 'nope', 'door:r1:4': { holes: [{ id: 'h1', u: 0, v: 0 }] },
  }));
  assert.deepEqual(out, { 'side-l': { holes: [{ id: 'h1', face: 'outside', u: 0.1, v: 0.2, dia: 0.12, depth: 0.05 }, { id: 'h3', u: 0.05, v: 0.05, dia: 0.008, depth: null }] } });
  const many = (n) => ({ holes: Array.from({ length: n }, (_, i) => ({ id: `h${i + 1}`, u: 0.1, v: 0.01 * i })) });
  assert.equal(plain(cleanPartHoles({ top: many(13) })).top.holes.length, 12);
  const six = plain(cleanPartHoles(Object.fromEntries(['side-l', 'side-r', 'top', 'bottom', 'back', 'plinth-f'].map(k => [k, many(12)]))));
  assert.equal(Object.values(six).reduce((a, x) => a + x.holes.length, 0), 60);
  assert.ok(plain(cleanMake({ parts: { top: many(1) } })).parts.top, 'a piece keeps them');
});

test('kits: a maker’s hole stays where it is on its part when the part moves; one that can’t be made is said', () => {
  const hole = { id: 'h1', face: 'top', u: 0.2, v: 0.1, dia: 0.035, depth: null };
  const spec = { base: { type: 'plinth', h: 0.07 }, pull: 'knob', rows: [{ id: 'r1', h: '1fr', fill: 'open' }, { id: 'r2', h: '1fr', fill: 'open' }] };
  const p = basic('bookcase', { w: 0.8, d: 0.4, h: 0.9, make: { spec, parts: { 'shelf:r1': { holes: [hole] } } } });
  const k = cabinetKit(p), mine = keyed(k, 'shelf:r1').holes.find(o => o.kind === 'mine');
  assert.deepEqual([mine.u, mine.v, mine.dia, mine.depth, mine.face, mine.id], [0.2, 0.1, 0.035, null, 'top', 'h1']);
  assert.equal(k.pieces.find(pc => pc.key === 'shelf:r1').cut.filter(x => x.mine).length, 1, 'cut right through in the 3D');
  assert.deepEqual(plain(k.partChecks), []);
  const moved = dragShelf(pieceDesign(p), 'shelf:r1', 0.4, 0.018), k2 = cabinetKit({ ...p, make: { ...p.make, spec: cleanLayout(moved.design) } });
  const mine2 = keyed(k2, 'shelf:r1').holes.find(o => o.kind === 'mine');
  assert.deepEqual([mine2.u, mine2.v], [0.2, 0.1]);
  // on a part taken out, too near an edge, on one of Kobo's own holes
  const gone = cabinetKit({ ...p, make: { ...p.make, spec: { ...spec, rows: [spec.rows[1]] } } });
  assert.deepEqual(plain(gone.partChecks.map(c => c.code)), ['part-hole-gone']);
  assert.ok(!keyed(gone, 'shelf:r1'));
  const edge = cabinetKit({ ...p, make: { ...p.make, parts: { 'shelf:r1': { holes: [{ ...hole, u: 0.01, dia: 0.008 }] } } } });
  assert.deepEqual(plain(edge.partChecks.map(c => [c.code, c.key, c.id])), [['part-hole-edge', 'shelf:r1', 'h1']]);
  const night = basic('night'), clash = cabinetKit({ ...night, make: { parts: { 'drawer:r1:front': { holes: [{ id: 'h1', face: 'back', u: 0.03, v: 0.03, dia: 0.008, depth: null }] } } } });
  assert.deepEqual(plain(clash.partChecks.map(c => c.code)), ['part-hole-clash']);
});

test('kits: a finish on the parts, flat, before it’s put together: after the drilling, with a touch-up at the end', () => {
  const night = basic('night'), layers = preset('painted', '#123456');
  const k = cabinetKit({ ...night, make: { finish: { layers, when: 'before' } } }), after = cabinetKit({ ...night, make: { finish: { layers } } });
  assert.equal(k.finishing.when, 'before'); assert.equal(after.finishing.when, 'after');
  const n = k.steps.findIndex(s => /^Glue the bottom C/.test(s.text)) - 2;          // the finish's own steps, after the cutting and the drilling
  assert.equal(n, 3, 'the sanding, the primer and the paint');
  assert.equal(k.steps.length, after.steps.length + 1, 'the same steps, and the touch-up');
  assert.match(k.steps[2].text, /^Lay the parts flat on battens.*Sand everything.*masking tape.*glue doesn’t hold on paint/, 'taped after the sanding');
  assert.match(k.steps[3].text, /^Prime the parts.*Do one face at a time/); assert.ok(!/one face at a time/.test(k.steps[4].text), 'said once, with the first coat');
  assert.ok(k.steps.slice(2, 2 + n).every(s => s.boards && !/drawer|unclip|unscrew/i.test(s.text)), 'the parts, apart: nothing to take off');
  assert.match(k.steps[2 + n].text, /^Glue the bottom C/);
  assert.match(k.steps[k.steps.length - 1].text, /^Fill the screws’ heads with wood filler.*touch it up with a little of the paint/);
  assert.match(after.steps[2].text, /^Glue the bottom C/);
  assert.ok(plain(cleanFinishLayers({ layers, when: 'before' })).when === 'before' && !('when' in plain(cleanFinishLayers({ layers, when: 'later' }))));
});

test('kits: what it can carry, part by part: the bookcase’s shelves, the chest’s drawers, the KALLAX by IKEA’s own numbers', () => {
  const book = cabinetKit(basic('bookcase')), full = plain(kitLoads(book, 'books')), light = plain(kitLoads(book, 'light'));
  assert.equal(full.use, 'books'); assert.equal(plain(kitLoads(book, 'nonsense')).use, 'books');
  // on the floor: its top and the four boards between its rows; its bottom stands on the floor all along
  assert.deepEqual(Object.keys(full.of).sort(), ['shelf:r1', 'shelf:r2', 'shelf:r3', 'shelf:r4', 'top']);
  assert.ok(Object.values(full.of).every(v => ['ok', 'watch', 'over'].includes(v)));
  assert.equal(full.worst, full.lines[0].verdict);
  for (const k of Object.keys(full.of)) assert.ok(full.bend[k] > light.bend[k] * 2, `${k}: books bend it more than light things`);
  assert.ok(Object.values(light.of).every(v => v === 'ok')); assert.match(light.lines[0].text, /hardly at all/);
  assert.equal(full.lines.reduce((n, l) => n + l.count, 0), 5, 'each board once, alike ones together');
  // the bedside table on legs: each drawer full of clothes against its runners' load; under its drawers the bottom carries nothing
  const night = plain(kitLoads(cabinetKit(basic('night')), 'clothes'));
  assert.deepEqual(Object.keys(night.of).filter(k => !k.startsWith('drawer:')), ['top']);
  // with an open row at the bottom, the bottom carries it (on legs, held at its corners); the board under the drawer still doesn't
  const open = plain(kitLoads(cabinetKit({ ...basic('night'), make: { spec: { base: { type: 'legs', h: 0.1 }, rows: [{ h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'open' }] } } }), 'books'));
  assert.ok('bottom' in open.of); assert.ok(!('shelf:r1' in open.of));
  const drawers = night.lines.filter(l => /drawer/i.test(l.name));
  assert.equal(drawers.length, 2);
  for (const d of drawers) { assert.ok(d.keys.length >= 5 && d.keys.every(k => k.startsWith('drawer:'))); assert.match(d.text, /kg full .* litres/); }
  // IKEA's KALLAX 2 × 2: 13 kg a cube's shelf, 25 kg on top; a cube 33.9 cm across holds 10.2 kg of books, the top 23.1 kg
  const kx = pieceKit({ ref: 'shop:ikea-es:ikea-20275814', name: 'KALLAX', w: 0.77, d: 0.39, h: 0.77, price: 30 });
  const kl = plain(kitLoads(kx, 'books'));
  assert.deepEqual(kl.of, { 'kx:cube': 'ok', 'kx:top': 'watch' });
  assert.equal(kx.pieces.filter(pc => pc.carry === 'kx:cube').length, 2); assert.equal(kx.pieces.filter(pc => pc.carry === 'kx:top').length, 1);
  assert.equal(kl.lines[0].name, 'The top'); assert.match(kl.lines[0].text, /IKEA says the top carries 25 kg/);
  assert.equal(kitLoads(null, 'books'), null);
});

/* ---------- Every piece of furniture in the same 3D view, from one structure (catalog.js productMake, kits.js productKit) ---------- */
const STRUCT = { base: { type: 'legs', h: 0.1 }, rows: [{ h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'door', doors: 2 }] };
const dims = [{ key: 'width', label: 'Width', value: 80, unit: 'cm' }, { key: 'depth', label: 'Depth', value: 45, unit: 'cm' }, { key: 'height', label: 'Height', value: 90, unit: 'cm' }];

test('one structure on any product: furniture that is a box keeps it, cleaned, with only how it opens', () => {
  const chest = cleanCatalogProduct({ id: 'b', type: 'dresser', specs: dims,
    make: { spec: STRUCT, runners: 'push', hinges: 'nope', main: 'basic:board-pine18', finish: { layers: [{ kind: 'oil', coats: 2 }] }, parts: { top: { holes: [{ id: 'h1', u: 0.1, v: 0.1 }] } } } });
  assert.deepEqual(Object.keys(chest.make).sort(), ['runners', 'spec']);               // no boards, finish or maker's holes: Kobo doesn't cut it
  assert.deepEqual(plain(chest.make.spec.rows.map(r => r.fill)), ['drawer', 'drawer', 'door']);
  assert.equal(cleanCatalogProduct({ id: 'a', type: 'sofa', make: { spec: STRUCT } }).make, undefined);         // a sofa has no structure
  assert.equal(cleanCatalogProduct({ id: 'c', type: 'paint', make: { spec: STRUCT } }).make, undefined);
  assert.equal(cleanCatalogProduct({ id: 'd', type: 'wardrobe', make: { spec: { rows: [] } } }).make, undefined);  // no rows: none
  assert.equal(cleanCatalogProduct({ id: 'e', type: 'wardrobe', make: { spec: { rows: [{ fill: 'drawer' }] } } }).make.spec.rows[0].h, '1fr');
});

test('structures an admin sets: by a shop product\'s ref, cleaned, at most 500', () => {
  const st = cleanStructures({ products: { 'shop:ikea-es:ikea-1': { spec: STRUCT, hinges: 'push' }, 'basic:dresser': { spec: STRUCT }, 'shop:ikea-es:ikea-2': { spec: 'no' },
    'shop:bad id:x': { spec: STRUCT }, ['__proto__']: { spec: STRUCT } } });
  assert.deepEqual(Object.keys(st.products), ['shop:ikea-es:ikea-1']);
  assert.equal(st.products['shop:ikea-es:ikea-1'].hinges, 'push');
  assert.deepEqual(plain(cleanStructures(null)), { products: {} });
  assert.deepEqual(plain(cleanStructures({ products: [] })), { products: {} });
  const many = Object.fromEntries(Array.from({ length: 600 }, (_, i) => [`shop:v:p${i}`, { spec: STRUCT }]));
  assert.equal(Object.keys(cleanStructures({ products: many }).products).length, 500);
});

test('the catalogue: a structure set for a product reaches it, a product that can\'t have one ignores it, and a vendor\'s own wins', () => {
  const S = ctx.__k.S, own = { rows: [{ h: '1fr', fill: 'open' }] };
  S.shops.set('ikea-es', cleanVendor({ name: 'IKEA', curated: true, products: [{ id: 'ikea-1', kind: 'dresser', name: 'Chest', w: 0.8, d: 0.48, h: 1, url: 'https://www.ikea.com/es/es/p/x' },
    { id: 'ikea-2', kind: 'sofa', name: 'Sofa', w: 2, d: 0.9, h: 0.8 }] }, 'ikea-es'));
  S.shops.set('v1', cleanVendor({ name: 'Maker', products: [{ id: 'own', type: 'dresser', name: 'Own', specs: dims, make: { spec: own } }], offers: [{ productId: 'own', url: 'https://maker.example/own' }] }, 'v1'));
  S.structures = cleanStructures({ products: { 'shop:ikea-es:ikea-1': { spec: STRUCT }, 'shop:ikea-es:ikea-2': { spec: STRUCT }, 'shop:v1:own': { spec: STRUCT } } });
  catalogueChanged();
  try {
    const all = allProducts(), get = (r) => all.find(p => p.ref === r);
    assert.equal(get('shop:ikea-es:ikea-1').make.spec.rows.length, 3);
    assert.equal(get('shop:ikea-es:ikea-2').make, undefined);
    assert.deepEqual(plain(get('shop:v1:own').make.spec.rows.map(r => r.fill)), ['open']);
    assert.equal(viewKit(get('shop:ikea-es:ikea-1')).moves.length, 4);                // two drawers and two doors, as for a Kobo cabinet
  } finally { S.shops.clear(); S.structures = { products: {} }; catalogueChanged(); }
});

test('a product you buy opens from its structure: its moves, with none of Kobo\'s screws, holes, steps, Shopping or loads', () => {
  const p = { ref: 'shop:v:chest', kind: 'dresser', name: 'Chest', w: 0.8, d: 0.45, h: 0.9, color: '#ffffff', price: 199, make: { spec: STRUCT } };
  const kit = productKit(p), full = cabinetKit(p);
  assert.ok(kit.lookOnly);
  assert.equal(kit.moves.length, full.moves.length);
  assert.deepEqual(plain(kit.moves.map(m => m.kind)), ['slide', 'slide', 'swing', 'swing']);
  for (let i = 0; i < kit.moves.length; i++) assert.ok(kit.pieces.some(pc => pc.act === i), `move ${i} has its pieces`);
  assert.ok(full.pieces.some(pc => pc.role === 'screw'));
  assert.ok(!kit.pieces.some(pc => pc.role === 'screw' || pc.role === 'bracket'));
  assert.ok(kit.pieces.every(pc => !pc.holes.length && !pc.marks.length));
  assert.deepEqual([kit.steps.length, kit.parts.length, kit.supplies.length, kit.partList], [0, 0, 0, null]);
  assert.equal(kitLoads(kit, 'books'), null);
  assert.equal(kit.finish, '#ffffff');
  // the 3D view of anything: How it's made for a Kobo cabinet, this for a product with a structure
  assert.ok(viewKit(basic('dresser')).steps.length > 0);
  assert.ok(viewKit(p).lookOnly);
});

test('a piece with no structure is shown in 3D only: as the room draws it, one piece per colour, nothing moving', async () => {
  const P = { count: 3, getX: () => 0, getY: () => 0, getZ: () => 0 };
  const geo = () => { const g = { index: null, attributes: { position: P, normal: P }, clone: () => g, applyMatrix4: () => g, dispose() {} }; return g; };
  const mesh = (hex, side = 0) => ({ isMesh: true, geometry: geo(), material: { color: { getHexString: () => hex }, side }, matrixWorld: { clone: () => ({}) } });
  // a surface the room draws from both sides (THREE.DoubleSide, 2: a cot's curved end) is a piece of its own that keeps it
  const meshes = [mesh('aaaaaa'), { isMesh: false }, mesh('aaaaaa'), mesh('bbbbbb'), mesh('aaaaaa', 2)], was = ctx.previewObject;
  ctx.previewObject = async () => ({ updateMatrixWorld() {}, traverse: (f) => meshes.forEach(f) });
  try {
    const kit = await modelKit({ kind: 'sofa', name: 'Sofa', w: 2, d: 0.9, h: 0.8, color: '#aaaaaa' });
    assert.ok(kit.lookOnly && kit.model);
    assert.deepEqual(plain(kit.pieces.map(pc => [pc.role, pc.tint, pc.double])), [['model', '#aaaaaa', false], ['model', '#bbbbbb', false], ['model', '#aaaaaa', true]]);
    assert.deepEqual([kit.moves.length, kit.steps.length], [0, 0]);
    const sofa = await viewKit({ kind: 'sofa', name: 'Sofa', w: 2, d: 0.9, h: 0.8, make: { spec: STRUCT } });      // a sofa's structure is ignored
    assert.ok(sofa.model);
  } finally { ctx.previewObject = was; }
});

/* Container and content: a row split side by side into columns, and hanging rails. Only a product's structure has them; a row with
   neither is one column across the inside, and builds as it always did (every test above). */
const SPLIT = { base: { type: 'none' }, rows: [
  { h: '1fr', fill: 'cells', cells: [{ w: '1fr', fill: 'drawer' }, { w: '1fr', fill: 'drawer' }] },
  { h: '1fr', fill: 'cells', cells: [{ w: '1fr', fill: 'drawer' }, { w: '1fr', fill: 'drawer' }] },
  { h: '2fr', fill: 'cells', cells: [{ w: 0.3, fill: 'open' }, { w: '1fr', fill: 'door', doors: 1, hinge: 'right' }] }] };
const splitP = (spec = SPLIT, extra = {}) => ({ ref: 'shop:v:split', kind: 'dresser', name: 'Split', w: 1.0, d: 0.5, h: 1.0, color: '#ffffff', price: 1, make: { spec }, ...extra });

test('a split row: its columns cleaned, one column is a plain row again, and a rail takes the place of shelves', () => {
  const lay = plain(cleanLayout({ rows: [{ h: 0.4, fill: 'cells', led: true, cells: [{ w: '2fr', fill: 'door', shelves: 2, rail: true, doors: 3 }, { w: 'x', fill: 'bin' }, {}, {}, { fill: 'drawer' }] }] }));
  assert.deepEqual(lay.rows[0], { h: 0.4, fill: 'cells', cells: [{ w: '2fr', fill: 'door', rail: true }, { w: '1fr', fill: 'open' }, { w: '1fr', fill: 'open' }, { w: '1fr', fill: 'open' }], led: true });
  assert.deepEqual(plain(cleanLayout({ rows: [{ h: '1fr', fill: 'cells', cells: [{ w: 0.5, fill: 'door', shelves: 2 }] }] })).rows[0], { h: '1fr', fill: 'door', shelves: 2 });
  assert.deepEqual(plain(cleanLayout({ rows: [{ h: '1fr', fill: 'door', shelves: 2, rail: true }] })).rows[0], { h: '1fr', fill: 'door', rail: true });
  assert.deepEqual(plain(cleanLayout({ rows: [{ h: '1fr', fill: 'drawer', rail: true }] })).rows[0], { h: '1fr', fill: 'drawer' }, 'a drawer has no rail');
});

test('solveRows: a row not split is one column across the inside; a split one shares what its boards leave, set widths first', () => {
  const s = pieceDesign(splitP()), t = 0.018, lay = plain(solveRows(s, t)), iw = 1.0 - 2 * t;
  const one = plain(solveRows(pieceDesign(basic('dresser')), t));
  const iw1 = basic('dresser').w - 2 * t;
  for (const r of one.rows) { assert.equal(r.cells.length, 1); assert.ok(Math.abs(r.cells[0].x0 + iw1 / 2) < 1e-9 && Math.abs(r.cells[0].x1 - iw1 / 2) < 1e-9); assert.deepEqual(r.vdivs, []); }
  const [a, b] = lay.rows[0].cells;
  assert.ok(Math.abs((a.x1 - a.x0) - (iw - t) / 2) < 1e-9 && Math.abs(b.x0 - (a.x1 + t)) < 1e-9 && Math.abs(b.x1 - iw / 2) < 1e-9);
  const [o, dr] = lay.rows[2].cells;
  assert.ok(Math.abs((o.x1 - o.x0) - 0.3) < 1e-9 && Math.abs((dr.x1 - dr.x0) - (iw - t - 0.3)) < 1e-9, 'the set width first, the share takes the rest');
  // two rows of drawers split alike stack on their runners; under them, an open-and-door row has a board between
  assert.deepEqual(lay.dividers.map(v => v.after), [1]);
  const odd = plain(solveRows(pieceDesign(splitP({ ...SPLIT, rows: [SPLIT.rows[0], { h: '1fr', fill: 'cells', cells: [{ w: 0.3, fill: 'drawer' }, { w: '1fr', fill: 'drawer' }] }, SPLIT.rows[2]] })), t));
  assert.deepEqual(odd.dividers.map(v => v.after), [0, 1], 'columns that don\'t match need the board between');
  const plainDrawer = plain(solveRows(pieceDesign(splitP({ ...SPLIT, rows: [{ h: '1fr', fill: 'drawer' }, SPLIT.rows[1], SPLIT.rows[2]] })), t));
  assert.deepEqual(plainDrawer.dividers.map(v => v.after), [0, 1], 'a plain row of drawers is one column');
  // a door in a column is the column's width
  const leaves = plain(doorLeaves(s, solveRows(s, t).rows[2].cells[1], t));
  assert.equal(leaves.length, 1);
  assert.ok(leaves[0].x0 > dr.x0 && leaves[0].x1 < dr.x1 && leaves[0].side === 'right');
});

test('kits: a split row has a board between each two columns, drawers sized to their column, and a move for each drawer and door', () => {
  const kit = cabinetKit(splitP()), t = 0.018, gap = hwRunner(pieceDesign(splitP()), t, 0.003).gap;
  const divs = kit.pieces.filter(pc => /^div:/.test(pc.key || ''));
  assert.deepEqual(plain(divs.map(pc => pc.key)), ['div:r1:0', 'div:r2:0', 'div:r3:0']);
  assert.deepEqual(plain(kit.moves.map(m => [m.kind, m.name])), [['slide', 'Left drawer, top row'], ['slide', 'Right drawer, top row'],
    ['slide', 'Left drawer, row 2'], ['slide', 'Right drawer, row 2'], ['swing', 'Right door, bottom row']]);
  const iw = 1.0 - 2 * t, cw = (iw - t) / 2;
  for (const id of ['r1c0', 'r1c1', 'r2c0', 'r2c1']) {
    const side = kit.pieces.find(pc => pc.key === `drawer:${id}:side-l`), face = kit.pieces.find(pc => pc.key === `drawer:${id}:face`);
    assert.ok(side && face, id);
    assert.ok(Math.abs(face.frame.s[0] - (cw - 0.004)) < 1e-6, `${id}: its front is its column’s width`);
  }
  // the right drawers' runners are screwed to the board between, not to the side
  const right = kit.pieces.filter(pc => pc.role === 'screw' && pc.group === 'drawer:r1c0:runner');
  assert.ok(right.length > 0);
  const div = kit.pieces.find(pc => pc.key === 'div:r1:0');
  assert.ok(div.holes.some(o => o.kind === 'fit'), 'the board between takes the runners’ screws');
  // a product: the same, to look at
  const look = productKit(splitP());
  assert.equal(look.moves.length, 5);
  assert.ok(look.pieces.some(pc => pc.key === 'div:r3:0'));
});

test('kits: a hanging rail is a bar across its column, under the board above; what hangs there is hangFits’', () => {
  const spec = { base: { type: 'none' }, rows: [{ h: 0.3, fill: 'open' }, { h: '1fr', fill: 'cells', cells: [{ w: '1fr', fill: 'door', rail: true }, { w: '1fr', fill: 'open', rail: true }] }] };
  const p = splitP(spec, { kind: 'wardrobe', h: 2.0 }), kit = cabinetKit(p), t = 0.018;
  const bars = kit.pieces.filter(pc => pc.role === 'bar');
  assert.equal(bars.length, 2);
  const lay = solveRows(pieceDesign(p), t), c = lay.rows[1].cells[0];
  assert.ok(Math.abs(bars[0].mat.t[1] - (c.y1 - RAIL_DROP)) < 1e-9 && Math.abs(bars[0].mat.t[0] - (c.x0 + c.x1) / 2) < 1e-9);
  assert.equal(hangFits(railSpace(c)), 'long');
  assert.equal(hangFits(0.5), null);
  assert.equal(hangFits(1.0), 'short');
  assert.equal(productKit(p).pieces.filter(pc => pc.role === 'bar').length, 2, 'a product shows its rails');
});

test('kits: doors hung on the same board between two columns open only square, so they never pass through each other', () => {
  // IKEA's PAX / FORSAND 170: a pair of doors over a rail, one door hung on the board beside the pair's right door, an end unit
  const pax = splitP({ base: { type: 'none' }, rows: [{ h: '1fr', fill: 'cells', cells: [{ w: '10fr', fill: 'door', doors: 2, rail: true },
    { w: '5fr', fill: 'door', doors: 1, hinge: 'left', shelves: 3 }, { w: '2fr', fill: 'closed' }] }] }, { kind: 'wardrobe', w: 1.7, d: 0.6, h: 2.364 });
  const [outer, pairRight, single] = productKit(pax).moves.filter(m => m.kind === 'swing');
  assert.ok(outer.angle > 90, 'a door hung on the piece’s side opens as far as its hinges go');
  assert.equal(pairRight.angle, 90);
  assert.equal(single.angle, 90);
  assert.ok(pairRight.dir === 1 && single.dir === -1 && single.x - pairRight.x > 0.018 && single.x - pairRight.x < 0.03, 'either side of one board');
  // beside a column where nothing comes out, a door opens all the way; beside drawers it stops square, as beside a door
  const beside = (fill) => productKit(splitP({ base: { type: 'none' }, rows: [{ h: '1fr', fill: 'cells',
    cells: [{ w: '1fr', fill: 'door', doors: 1, hinge: 'right' }, { w: '1fr', fill }] }] })).moves.find(m => m.kind === 'swing').angle;
  assert.equal(beside('open'), outer.angle);
  assert.equal(beside('closed'), outer.angle);
  assert.equal(beside('drawer'), 90);
  assert.equal(beside('door'), 90);
});

test('design: columns that don\'t fit and a rail too low are said; Kobo won\'t cut either yet', () => {
  const ctx2 = (p) => { const s = pieceDesign(p); return designChecks(s, designCtx(s)).map(c => c.code); };
  const codes = ctx2(splitP());
  assert.ok(codes.includes('split-cut'));
  assert.ok(!codes.includes('cells-fit'));
  assert.ok(ctx2(splitP({ base: { type: 'none' }, rows: [{ h: '1fr', fill: 'cells', cells: [{ w: 0.9, fill: 'open' }, { w: '1fr', fill: 'open' }] }] })).includes('cells-fit'));
  assert.ok(ctx2(splitP({ base: { type: 'none' }, rows: [{ h: '1fr', fill: 'open', rail: true }, { h: '1fr', fill: 'open' }] })).includes('rail-short'));
  assert.ok(!ctx2(basic('dresser')).includes('split-cut'), 'Kobo’s own pieces, as they were');
});

/* Cots, drawn from their official measures only (engine.js, cotLayout): IKEA's pages give each one's size, the bed it takes, the clear
   height under it, the mattress IKEA pairs it with, and for some the gap between the bars and a drawer's inside; EN 716-1:2017 gives
   the least depth from the mattress's top to the top of the sides. */
const r6 = (x) => Math.round(x * 1e6) / 1e6;
const ikeaCot = (id) => {
  const v = cleanVendor(SHOP_SEEDS['ikea-es'], 'ikea-es'), p = v.products.find(q => q.id === id);
  return cleanProduct({ kind: 'cot', name: p.name, ...TYPES.cot.view(p, () => null) });       // through the catalogue, then placed in a room
};
test("IKEA's cots keep their official measures through the catalogue and into a room", () => {
  const sniglar = ikeaCot('ikea-30248537'), myllra = ikeaCot('ikea-90483584'), smagora = ikeaCot('ikea-50461230');
  assert.deepEqual(plain([sniglar.w, sniglar.d, sniglar.h, sniglar.cot]), [1.24, 0.66, 0.8, { bed: [0.6, 1.2], under: 0.14, gap: null, mattress: 0.05, drawer: null }]);
  assert.deepEqual(plain(myllra.cot), { bed: [0.6, 1.2], under: 0.07, gap: 0.052, mattress: 0.08, drawer: [0.95, 0.51] });
  assert.equal(smagora.cot.gap, 0.055);
  assert.equal(cleanCot({ bed: [0.6], under: -1, gap: 2, mattress: 'thick' }), null);            // nothing it can trust
  assert.equal(cleanProduct({ kind: 'bed', cot: { under: 0.1 } }).cot, undefined);              // only a cot has one
});
test('a cot is drawn from those measures: its frame from its size less its bed, its mattress 500 mm under the top', () => {
  const L = cotLayout(ikeaCot('ikea-30248537'));                                                // SNIGLAR, 124 × 66 × 80, its bed 60 × 120
  assert.deepEqual([L.fx, L.fz, L.inL, L.inW].map(r6), [0.02, 0.03, 1.2, 0.6]);
  assert.deepEqual([L.mattress.top, L.mattress.t, L.baseTop, L.rail0].map(r6), [0.3, 0.05, 0.25, 0.14]);
  assert.ok(0.8 - L.mattress.top >= COT_DEPTH - 1e-9);
  for (const row of [L.long, L.short]) assert.ok(row.gap <= 0.065 && row.gap > 0.045, `gap ${row.gap}`);
  assert.ok(cotLayout(ikeaCot('ikea-50461230')).long.gap <= 0.055);                            // SMÅGÖRA's own gap
  const M = cotLayout(ikeaCot('ikea-90483584'));                                                // MYLLRA: a drawer under the base
  assert.deepEqual([M.rail0, M.drawer.y0, M.drawer.y1].map(r6), [0.32, 0.07, 0.32]);
  const k = cotLayout(basic('cot'));                                                            // Kobo's own: the bed in its name, no mattress known
  assert.deepEqual([k.inL, k.inW, k.mattress, r6(k.baseTop)], [1.2, 0.6, null, 0.3]);
});
