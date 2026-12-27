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
vm.runInContext(`${data}\n${src('engine.js').replace('/*@@FINISH@@*/', src('finish.js'))}\n${['app-data.js', 'hardware.js', 'design.js', 'catalog.js', 'plans.js', 'kits.js', 'processes.js', 'fits.js'].map(src).join('\n')}
this.__k = { productView, coverFromProduct, FABRIC_SURFACES, FILM_SURFACES, cleanCover, kitStacks, finishStack, stackState, STACK_STATS, STACK_MEMO, mergeStacks, cleanStacks, workLines, stackFor, kitWork,
  cabinetKit, BASICS, pieceDesign, hwRunner, moveAt, movePath, movePose, shopLines,
  cleanFinishLayers, finishPreset, finishPresetOf, finishColor, cleanMake, tinsFor, cleanRange, rangeProducts, TYPES, SHOP_SEEDS, finishLines,
  screwSpots, screwZ, partDrawings, cleanPartHoles, dragShelf, dragRow, designIds, cleanLayout, solveRows, rowMin, boardFrame, toPart, fromPart, holeMeets,
  kitLoads, kallaxKit, pieceKit, designChecks, designCtx, lidStays, hwLid, lidWell,
  productKit, modelKit, viewKit, cleanCatalogProduct, cleanStructures, cleanVendor, allProducts, catalogueChanged, S,
  doorLeaves, hangFits, railSpace, layCells, RAIL_DROP, cotLayout, cleanCot, cleanProduct, COT_DEPTH,
  SURFACES, SURFACE_KEYS, REFLECT_LINE, withVariant, pickVariant, styleValues, shopping, cleanHome,
  productWork, productBuys, productSlots, filmPlan, canWork, workSplits, workLook, sheetPlan, sheetCuts, keepGrain,
  stackStages, partTimeline, productTimeline, layFlat, partTakesWork, hwRailKit, uLen };`, ctx);
const { cabinetKit, BASICS, pieceDesign, hwRunner, moveAt, movePath, movePose, shopLines } = ctx.__k;
const { cleanFinishLayers, finishPreset, finishPresetOf, finishColor, cleanMake, tinsFor, cleanRange, rangeProducts, TYPES, SHOP_SEEDS, finishLines } = ctx.__k;
const { screwSpots, screwZ, partDrawings, cleanPartHoles, dragShelf, dragRow, designIds, cleanLayout, solveRows, rowMin, boardFrame, toPart, fromPart, holeMeets } = ctx.__k;
const { kitLoads, pieceKit, designChecks, designCtx, lidStays, hwLid, lidWell } = ctx.__k;
const { productKit, modelKit, viewKit, cleanCatalogProduct, cleanStructures, cleanVendor, allProducts, catalogueChanged } = ctx.__k;
const { hwRailKit, uLen } = ctx.__k;
const { doorLeaves, hangFits, railSpace, layCells, RAIL_DROP, cotLayout, cleanCot, cleanProduct, COT_DEPTH } = ctx.__k;
const { SURFACES, SURFACE_KEYS, REFLECT_LINE, withVariant, pickVariant, styleValues, shopping, cleanHome } = ctx.__k;
const { productView, coverFromProduct, FABRIC_SURFACES, FILM_SURFACES, cleanCover } = ctx.__k;
const { kitStacks, finishStack, stackState, STACK_STATS, STACK_MEMO, mergeStacks, cleanStacks, workLines, stackFor, kitWork } = ctx.__k;
const { productWork, productBuys, productSlots, filmPlan, canWork, workSplits, workLook, sheetPlan, sheetCuts, keepGrain } = ctx.__k;
const { stackStages, partTimeline, productTimeline, layFlat, partTakesWork } = ctx.__k;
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
  // the room's colour for it: the paint's; pine's own (0xdfc290, its photo's average), oiled a little darker; none without a finish
  assert.equal(finishColor(withFinish(night, preset('painted', '#123456'))), '#123456');
  assert.equal(finishColor(withFinish(night, preset('bare'))), '#dfc290');
  assert.equal(finishColor(withFinish(night, preset('oiled'))), '#c4ab7f');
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
  assert.deepEqual(plain(divs.map(pc => pc.key)), ['div:r1:0', 'div:r3:0'], 'one board down through the two rows of drawers, which have none between them');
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
  const bars = kit.pieces.filter(pc => pc.letter === 'K2');
  assert.ok(kit.pieces.filter(pc => pc.letter === 'K3').every(pc => pc.role === 'bar'));
  assert.equal(bars.length, 2);
  const lay = solveRows(pieceDesign(p), t), c = lay.rows[1].cells[0];
  assert.ok(Math.abs(bars[0].mat.t[1] - (c.y1 - RAIL_DROP)) < 1e-9 && Math.abs(bars[0].mat.t[0] - (c.x0 + c.x1) / 2) < 1e-9);
  assert.equal(hangFits(railSpace(c)), 'long');
  assert.equal(hangFits(0.5), null);
  assert.equal(hangFits(1.0), 'short');
  assert.equal(productKit(p).pieces.filter(pc => pc.role === 'bar').length, 2, 'a product shows its rails, not Kobo’s supports for them');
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

test('a hanging rail: cut to go between its two supports, each on its own screws, back to back ones apart', () => {
  const rail = { w: '1fr', fill: 'open', rail: true };
  const p = splitP({ base: { type: 'none' }, rows: [{ h: '1fr', fill: 'cells', cells: [rail, rail] }] }, { w: 1.6, d: 0.6, h: 1.8 });
  const kit = cabinetKit(p), row = (l) => kit.parts.filter(r => r.letter === l), rails = kit.pieces.filter(pc => pc.letter === 'K2');
  assert.equal(rails.length, 2); assert.equal(row('K3').reduce((n, r) => n + r.count, 0), 4);
  const s = pieceDesign(p), cells = layCells(solveRows(s, designCtx(s).t)), space = cells[0].x1 - cells[0].x0;
  assert.equal(row('K2')[0].size, uLen(space - 0.004, 'cut'), 'the rail’s length: the space less two 2 mm plates');
  const at = kit.partList.flatMap(b => b.holes.filter(h => /hanging rail/.test(h.label || '')).map(h => ({ key: b.key, u: h.u, v: h.v, dia: h.dia })));
  assert.deepEqual([...at.map(h => h.key)].sort(), ['div:r1:0', 'div:r1:0', 'div:r1:0', 'div:r1:0', 'side-l', 'side-l', 'side-r', 'side-r'], 'two pilots a support');
  for (const key of ['side-l', 'side-r']) { const [a, b] = at.filter(h => h.key === key); assert.ok(Math.abs(Math.hypot(a.u - b.u, a.v - b.v) - 0.016) < 1e-6, '16 mm apart, as Emuca’s drawing has them'); }
  const mid = at.filter(h => h.key === 'div:r1:0');
  mid.forEach((a, i) => mid.slice(i + 1).forEach(b => assert.ok(Math.hypot(a.u - b.u, a.v - b.v) > 0.008, 'the two supports’ screws on one board don’t meet')));
  assert.match(kit.steps.map(x => x.text).join('\n'), /Cut each rail K2 with a hacksaw to .*2 mm each/);
  const buy = kit.supplies.find(([x]) => /7070411|7061611|7070511/.test(JSON.stringify(x)));
  assert.match(buy[0][0], /Emuca 7061611/); assert.equal(buy[1], '1', 'one kit holds both rails and their supports');
  assert.ok(kit.tools.some(x => /hacksaw/.test(x[0])));
  assert.match(kitLoads(kit).lines.find(l => l.name === 'Hanging rail').text, /40 kg a metre: 30 kg/);
  assert.deepEqual([hwRailKit([1.1]).ref, hwRailKit([1.1]).spare, hwRailKit([0.7, 0.9, 0.9]).kits], ['7070411', 1, 2]);
  const codes = (w, spec) => { const q = splitP(spec, { w, d: 0.6, h: 1.8 }), z = pieceDesign(q); return designChecks(z, designCtx(z)).map(c => c.code); };
  assert.ok(codes(1.4, { base: { type: 'none' }, rows: [{ h: '1fr', fill: 'open', rail: true }] }).includes('rail-long')); assert.ok(!codes(1.19, { base: { type: 'none' }, rows: [{ h: '1fr', fill: 'open', rail: true }] }).includes('rail-long'));
});

test('a keyboard tray: hung as low as its slides go, every screw where the maker’s sheet puts it, and it slides out', () => {
  const rows = [{ h: '1fr', fill: 'cells', cells: [{ w: 0.3, fill: 'open', shelves: 2 }, { w: '1fr', fill: 'open', knee: true, tray: true }] }];
  const p = splitP({ base: { type: 'none' }, rows }, { w: 1.1, d: 0.5, h: 0.75 }), kit = cabinetKit(p), near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-4, `${m}: ${a}, not ${b}`);
  const [tray] = kit.partList.filter(b => b.key.startsWith('tray:')), pc = kit.pieces.find(x => x.key === tray.key);
  near(pc.frame.s[0], 0.7, 'its width'); near(pc.frame.s[2], 0.4, 'its depth, the slides’ length');
  near(0.732 - pc.frame.c[1], 0.0953 - 0.035 / 2, 'its middle at the slides’, set as low as they go');
  const side = tray.holes.filter(h => h.kind === 'fit');
  assert.deepEqual([...side.map(h => `${h.edge} ${Math.round(h.v * 1000)}`)].sort(), ['left 163', 'left 35', 'right 163', 'right 35'], 'two screws into each side edge, 35 and 163 mm from the front');
  const top = kit.partList.find(b => b.key === 'top').holes.filter(h => /tray slide/.test(h.label || ''));
  assert.equal(top.length, 8, 'four a slide, up into the desk’s top');
  assert.deepEqual([...new Set(top.map(h => Math.round((h.v - 0.01) * 10000) / 10))].sort((a, b) => a - b), [25.4, 50.8, 241.3, 266.7]);
  assert.ok(kit.moves.some(m => m.kind === 'slide' && Math.abs(m.dist - 0.281) < 1e-6), 'out 281 mm, the 400 mm slides’ travel');
  const plain = pieceDesign(splitP({ base: { type: 'none' }, rows: [{ h: '1fr', fill: 'open', tray: true }] }, { w: 1.1, d: 0.5, h: 0.75 }));
  assert.ok(!plain.rows[0].tray, 'only where there’s room for knees');
});

test('coat hooks and towel rails: on a side or a fixed front, their screws marked, refused where they can’t go', () => {
  const spec = { base: { type: 'none' }, rows: [{ h: 0.4, fill: 'closed' }, { h: '1fr', fill: 'open' }], fixed: [{ what: 'hooks', on: 'front', v: null, n: 4 }, { what: 'towel', on: 'right', v: 0.8 }] };
  const p = splitP(spec, { w: 0.8, d: 0.35, h: 1.8 }), kit = cabinetKit(p), marks = (re) => kit.partList.flatMap(b => b.marks.filter(m => re.test(m.label)).map(m => ({ key: b.key, ...m })));
  const hooks = marks(/coat hook/); assert.equal(hooks.length, 8); assert.ok(hooks.every(m => m.key === 'front:r1'));
  assert.ok(Math.abs(Math.abs(hooks[0].u - hooks[1].u) - 0.032) < 1e-6, 'Amig’s two screws, 32 mm apart');
  assert.equal(marks(/towel rail/).length, 1, 'the 28 cm rail, on one foot: 45 cm is longer than the side'); assert.equal(marks(/towel rail/)[0].key, 'side-r');
  assert.ok(kit.supplies.some(([x, n]) => /Amig 5105/.test(x[0]) && /^4/.test(n))); assert.ok(kit.supplies.some(([x]) => /Cofan 43000072/.test(x[0])));
  assert.match(kit.steps.at(-1).text, /4 coat hooks K4.*10 kg a hook.*towel rail K5/);
  const last = Math.max(...kit.pieces.filter(pc => /^K[45]$/.test(pc.letter)).map(pc => pc.step)); assert.equal(last, kit.steps.length, 'drawn in the last step');
  const codes = (sp, o) => { const q = splitP(sp, o), z = pieceDesign(q); return [...designChecks(z, designCtx(z)).map(c => c.code)].filter(c => /^fixed/.test(c)); };
  assert.deepEqual(codes({ base: { type: 'none' }, rows: [{ h: '1fr', fill: 'open' }], fixed: [{ what: 'hooks', on: 'front', n: 3 }] }, { h: 1.8 }), ['fixed-place']);
  assert.deepEqual(codes({ ...spec, fixed: [{ what: 'hooks', on: 'front', n: 12 }] }, { w: 0.8, d: 0.35, h: 1.8 }), ['fixed-fit']);
  assert.deepEqual(codes({ ...spec, fixed: [{ what: 'towel', on: 'left' }] }, { w: 0.8, d: 0.2, h: 1.8 }), ['fixed-fit']);
  assert.equal(cleanLayout({ rows: [{ fill: 'open' }], fixed: [{ what: 'sword', on: 'left' }, null, ['hooks']] }).fixed, undefined);
});

test('a piece on the wall is lit by lights with no cable: nothing drilled, its own step after it hangs', () => {
  const spec = { base: { type: 'wall', h: 1.2 }, rows: [{ h: '1fr', fill: 'open', led: true }], under: true, ledTone: 'neutral' };
  const p = splitP(spec, { w: 0.7, d: 0.3, h: 0.4 }), kit = cabinetKit(p), U = kit.pieces.filter(pc => pc.letter === 'U'), z = pieceDesign(p);
  assert.ok(!designChecks(z, designCtx(z)).some(c => c.level === 'error'));
  assert.equal(U.length, 2); assert.ok(U.every(pc => pc.step === kit.steps.length)); assert.match(kit.steps.at(-1).text, /magnets.*4,000 K/);
  assert.deepEqual(kit.moves.filter(m => m.kind === 'light').map(m => m.name).length, 2);
  assert.ok(kit.supplies.some(([x, n]) => /Emuca 5213662/.test(x[0]) && /^2/.test(n)), 'two 60 cm ones');
  assert.ok(!kit.partList.some(b => b.key === 'back' && b.holes.some(h => /cable/.test(h.label || ''))));
  assert.equal(pieceDesign(splitP({ ...spec, base: { type: 'none' } }, { h: 0.4 })).under, undefined, 'only on the wall');
});

test('design: columns that don\'t fit and a rail too low are said; Kobo cuts columns and rails', () => {
  const ctx2 = (p) => { const s = pieceDesign(p); return designChecks(s, designCtx(s)).map(c => c.code); };
  const codes = ctx2(splitP());
  const railed = (d, fill) => ctx2(splitP({ base: { type: 'none' }, rows: [{ h: '1fr', fill, rail: true }] }, { h: 1.8, d }));
  assert.ok(!railed(0.55, 'door').includes('rail-deep'));
  assert.ok(railed(0.44, 'door').includes('rail-deep') && !railed(0.44, 'open').includes('rail-deep'), 'a hanger is 43 cm across, the doors 18 mm');
  assert.ok(ctx2(splitP({ base: { type: 'none' }, rows: [{ ...SPLIT.rows[2], h: '1fr', led: true }] })).includes('cells-led'));
  assert.ok(ctx2(splitP({ ...SPLIT, holes: [{ on: 'back', u: 0.327, v: 0.2, dia: 0.06 }] })).includes('hole-column'), 'a hole where a board between columns stands');
  assert.ok(!codes.includes('cells-fit'));
  assert.ok(ctx2(splitP({ base: { type: 'none' }, rows: [{ h: '1fr', fill: 'cells', cells: [{ w: 0.9, fill: 'open' }, { w: '1fr', fill: 'open' }] }] })).includes('cells-fit'));
  assert.ok(ctx2(splitP({ base: { type: 'none' }, rows: [{ h: '1fr', fill: 'open', rail: true }, { h: '1fr', fill: 'open' }] })).includes('rail-short'));
  assert.deepEqual([...ctx2(basic('dresser'))].filter(c => /rail|cells/.test(c)), [], 'Kobo’s own pieces, as they were');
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

// ---------- Variants: one product in other covers or colours (catalog.js), and the surfaces they draw in (finish.js) ----------
const sofaShop = (variants, extra = {}) => cleanVendor({ variantUrl: 'https://shop.example/p/-{code}/', products: [{ id: 'ikea-s1', kind: 'sofa',
  name: 'KIVIK sofá, Tibbleby beis', w: 2.28, d: 0.95, h: 0.83, color: '#d8cbb5', price: 429, url: 'https://shop.example/p/kivik-s1/', styles: ['cover'], variants, ...extra }] }, 'test').products[0];
const kivik = [{ id: 'ikea-s1', pick: ['Tibbleby beis'], price: 429, color: '#d8cbb5', surface: 'weave' },
  { id: 'ikea-s2', pick: ['Tallmyra verde'], price: 579, color: '#8a9a7a', surface: 'velvet', trim: { color: '#3a3a3a', surface: 'metal' } }];

test('surfaces: finish.js draws every surface the cleaners keep, and only those', () => {
  assert.deepEqual([...Object.keys(SURFACES)].sort(), [...SURFACE_KEYS].sort());
});

test('surfaces: the line a gloss raises (reflective) is still in the three.js the app is built with', () => {
  // a three.js that words it otherwise would leave the gloss matt with no error: this says so instead
  const chunk = readFileSync(new URL('../../node_modules/three/src/renderers/shaders/ShaderChunk/envmap_physical_pars_fragment.glsl.js', import.meta.url), 'utf8');
  assert.equal(chunk.split(REFLECT_LINE).length - 1, 1);
});

test('variants: a product keeps its covers, each a real article with its own price and link; what isn\'t one is dropped', () => {
  const p = sofaShop([...kivik, { id: 'bad id!', pick: ['X'], price: 1, color: '#000000' }, { id: 'ikea-s4', pick: [], price: 1, color: '#000000' },
    { id: 'ikea-s5', pick: ['Odd'], price: 'x', color: 'red', surface: 'plush', trim: { color: '#123456', surface: 'nope' } }, { ...kivik[1] }],
    { styles: ['cover', 'cover', 'seats'] });
  assert.deepEqual(plain(p.styles), ['cover']);
  assert.deepEqual(plain(p.variants.map(v => v.id)), ['ikea-s1', 'ikea-s2', 'ikea-s5']);          // bad id, no pick and a repeat dropped
  assert.equal(p.variants[1].url, 'https://shop.example/p/-s2/');                                 // its link from the shop's pattern, by its code
  assert.deepEqual(plain(p.variants[2]), { id: 'ikea-s5', pick: ['Odd'], price: null, url: 'https://shop.example/p/-s5/', color: '#d4dad5', trim: { color: '#123456' } });
  assert.equal(p.surface, undefined);
  assert.equal(sofaShop([kivik[0]]).variants, undefined);                                       // one way only is no choice
  assert.equal(sofaShop(Array.from({ length: 70 }, (_, i) => ({ id: 'ikea-s' + i, pick: ['C' + i], price: 1, color: '#000000' }))).variants.length, 60);
  const paint = cleanCatalogProduct({ type: 'paint', styles: ['colour'], variants: kivik, surface: 'gloss' });
  assert.equal(paint.variants, undefined); assert.equal(paint.surface, undefined);              // furniture only
});

test('variants: choosing one gives its name, price, link, colour, surface and trim, and choosing back gives the product again', () => {
  const p = sofaShop(kivik), v = withVariant(p, 'ikea-s2');
  assert.equal(v.name, 'KIVIK sofá, Tallmyra verde');
  assert.deepEqual(plain([v.price, v.url, v.color, v.surface, v.trim, v.variant]), [579, 'https://shop.example/p/-s2/', '#8a9a7a', 'velvet', { color: '#3a3a3a', surface: 'metal' }, 'ikea-s2']);
  const back = withVariant(v, 'ikea-s1');
  assert.deepEqual(plain([back.name, back.price, back.surface, back.trim, back.variant]), ['KIVIK sofá, Tibbleby beis', 429, 'weave', null, 'ikea-s1']);
  assert.equal(withVariant(p, 'ikea-s9'), null);
  // a piece placed as a variant keeps which one it is, its surface and its trim, and nothing that isn't one
  assert.deepEqual(plain(cleanProduct({ ...v, ref: 'shop:ikea-es:ikea-s1' })).variant, 'ikea-s2');
  const odd = plain(cleanProduct({ kind: 'sofa', variant: '<x>', surface: 'plush', trim: { color: 'red' } }));
  assert.deepEqual([odd.variant, odd.surface, odd.trim], [undefined, undefined, undefined]);
});

test('variants: with two choices, changing one keeps the other where IKEA sells it so', () => {
  const v = (id, cover, frame) => ({ id, pick: [cover, frame], price: 1, color: '#000000', trim: { color: frame === 'Abedul' ? '#dcc29b' : '#6e4a33' } });
  const p = { styles: ['cover', 'frame'], variants: [v('a', 'Knisa', 'Abedul'), v('b', 'Vissle', 'Abedul'), v('c', 'Knisa', 'Nogal'), v('d', 'Vissle', 'Nogal'), v('e', 'Kelinge', 'Abedul')] };
  assert.equal(pickVariant(p, 0, 'Knisa', 'd').id, 'c');                       // Vissle on walnut -> Knisa, still walnut
  assert.equal(pickVariant(p, 0, 'Kelinge', 'd').id, 'e');                     // only sold on birch: the first there is
  assert.equal(pickVariant(p, 1, 'Abedul', 'd').id, 'b');
  assert.deepEqual(plain(styleValues(p, 1, 'd')), [{ value: 'Abedul', color: '#dcc29b', id: 'b' }, { value: 'Nogal', color: '#6e4a33', id: 'd' }]);
});

test('Shopping: two covers of one sofa are two articles; two of the same cover, and the product itself, one', () => {
  const p = sofaShop(kivik), ref = 'shop:ikea-es:ikea-s1', place = (q) => ({ x: 0, z: 0, rot: 0, p: { ...q, ref } });
  const home = cleanHome({ rooms: [{ id: 'r1', w: 4, l: 4, h: 2.5, items: [place(p), place(withVariant(p, 'ikea-s1')), place(withVariant(p, 'ikea-s2')), place(withVariant(p, 'ikea-s2'))] }] });
  const lines = shopping(home).groups.map(g => [g.p.name, g.n, g.p.price]);
  assert.deepEqual(plain(lines), [['KIVIK sofá, Tibbleby beis', 2, 429], ['KIVIK sofá, Tallmyra verde', 2, 579]]);
});

/* ---------- Work stacks (src/processes.js): what's done to a piece, step by step, on the parts its owner chooses ---------- */
const OAK = { ref: 'dcfix-oak', name: 'Oak film', shop: 'd-c-fix', url: 'https://www.amazon.es/dp/B000TEST01', price: 12, color: '#b08850', surface: 'print', rollW: 0.45, rollL: 2 };
const KIT = { kit: true, soft: false, material: 'pine' };
const kinds = (steps) => steps.map(s => s.kind + (s.grit ? s.grit : ''));

test('stacks: the fold gives where a stack ends: its look, what is on it, and whether it is cut, drilled and put together', () => {
  const steps = [{ kind: 'cut' }, { kind: 'drill' }, { kind: 'assemble' }, { kind: 'sand', grit: 120 }, { kind: 'oil', coats: 2 }];
  const oiled = plain(stackState(KIT, steps));
  assert.deepEqual([oiled.cut, oiled.drilled, oiled.built, oiled.look.kind], [true, true, true, 'oil']);
  assert.deepEqual(kinds(oiled.under), ['sand120', 'oil']);
  assert.equal(plain(stackState(KIT, [...steps, { kind: 'varnish', coats: 2 }])).look.kind, 'varnish', 'a varnish over the oil');
  const painted = plain(stackState(KIT, [...steps.slice(0, 4), { kind: 'primer', coats: 1 }, { kind: 'paint', coats: 2, color: '#123456', paint: null }]));
  assert.deepEqual(painted.look, { kind: 'paint', color: '#123456' });
  const filmed = plain(stackState(KIT, [{ kind: 'cut' }, { kind: 'drill' }, { kind: 'film', film: OAK }, { kind: 'assemble' }]));
  assert.deepEqual(filmed.look, { kind: 'film', color: '#b08850', surface: 'print' });
  assert.deepEqual(plain(stackState(KIT, [])), { cut: false, drilled: false, built: false, look: null, under: [], checks: [] }, 'nothing done: parts on a sheet');
  assert.deepEqual(plain(stackState({ kit: false, soft: true }, [])).built, true, 'a product comes made');
});

test('stacks: each prefix is folded once; a step changed, added, taken out or moved folds again only from there', () => {
  STACK_MEMO.clear();
  const base = { kit: true, soft: false, material: 'mdf' };
  const a = [{ kind: 'cut' }, { kind: 'drill' }, { kind: 'assemble' }, { kind: 'sand', grit: 180 }, { kind: 'primer', coats: 1 }];
  const f0 = STACK_STATS.folded;
  stackState(base, a);
  assert.equal(STACK_STATS.folded - f0, 5, 'five steps folded');
  const f1 = STACK_STATS.folded, r1 = STACK_STATS.reused;
  stackState(base, a);
  assert.deepEqual([STACK_STATS.folded - f1, STACK_STATS.reused - r1], [0, 1], 'the same stack: found folded');
  const f2 = STACK_STATS.folded, added = [...a, { kind: 'paint', coats: 2, color: '#ffffff', paint: null }];
  const got = plain(stackState(base, added));
  assert.equal(STACK_STATS.folded - f2, 1, 'a step added: only it is folded');
  const f3 = STACK_STATS.folded, moved = [a[0], a[1], a[3], a[2], a[4]];
  stackState(base, moved);
  assert.equal(STACK_STATS.folded - f3, 3, 'the sanding moved above the assembly: folded again from there');
  const f4 = STACK_STATS.folded;
  stackState(base, a.slice(0, 4));
  assert.equal(STACK_STATS.folded - f4, 0, 'a step taken out: the shorter stack was folded on the way');
  STACK_MEMO.clear();
  assert.deepEqual(plain(stackState(base, added)), got, 'the same as a fold from scratch');
  for (let i = 0; i < 600; i++) stackState(base, [{ kind: 'sand', grit: 120 }, { kind: 'paint', coats: 1, color: `#${String(i).padStart(6, '0')}`, paint: null }]);
  assert.ok(STACK_MEMO.size <= 500, 'the cache keeps at most 500');
});

test('stacks: the checks say what is wrong with an order; stops for what cannot work at all', () => {
  const codes = (base, steps) => plain(stackState(base, steps).checks).map(c => `${c.level}:${c.code}@${c.at}`);
  assert.deepEqual(codes(KIT, [{ kind: 'cut' }, { kind: 'drill' }, { kind: 'assemble' }, { kind: 'cut' }]), ['stop:cut-built@3']);
  assert.deepEqual(codes(KIT, [{ kind: 'assemble' }]), ['stop:assemble-uncut@0']);
  assert.deepEqual(codes(KIT, [{ kind: 'cut' }, { kind: 'assemble' }, { kind: 'drill' }]), ['warn:drill-built@2']);
  assert.deepEqual(codes(KIT, [{ kind: 'cut' }, { kind: 'paint', coats: 2, color: '#fff000', paint: null }, { kind: 'drill' }]), ['warn:drill-over@2']);
  assert.deepEqual(codes(KIT, [{ kind: 'film', film: OAK }, { kind: 'cut' }]), ['warn:film-sheet@0']);
  assert.deepEqual(codes(KIT, [{ kind: 'fabric', fabric: { ...OAK, surface: 'velvet', width: 1.4 } }]), ['stop:soft@0'], 'fabric on wood');
  assert.deepEqual(codes({ kit: false, soft: true }, [{ kind: 'paint', coats: 2, color: '#fff000', paint: null }]), ['stop:hard@0'], 'paint on a sofa’s cover');
  assert.deepEqual(codes({ kit: false, soft: false }, [{ kind: 'cut' }]), ['stop:bought@0'], 'a bought piece isn’t cut');
  // what goes over what (overOk, the owner's to write): today's advice, and a film's plainest
  assert.deepEqual(codes(KIT, [{ kind: 'oil', coats: 1 }, { kind: 'paint', coats: 2, color: '#fff000', paint: null }]), ['warn:over@1']);
  assert.deepEqual(codes(KIT, [{ kind: 'cut' }, { kind: 'film', film: OAK }, { kind: 'sand', grit: 120 }]), ['warn:over@2']);
});

test('stacks: one guide from several: the shared steps once, each stack’s own where its order puts them; a cycle stops', () => {
  const carcass = { id: 's1', on: ['carcass'], steps: [{ kind: 'cut' }, { kind: 'drill' }, { kind: 'assemble' }, { kind: 'sand', grit: 120 }, { kind: 'paint', coats: 2, color: '#ffffff', paint: null }] };
  const fronts = { id: 's2', on: ['front'], steps: [{ kind: 'cut' }, { kind: 'drill' }, { kind: 'film', film: OAK }, { kind: 'assemble' }] };
  const m = plain(mergeStacks([carcass, fronts]));
  assert.equal(m.stop, null);
  assert.deepEqual(m.order.map(e => e.kind || `${e.stack}:${e.at}:${kinds(e.steps).join('+')}`), ['cut', 'drill', '1:flat:film', 'assemble', '0:built:sand120+paint']);
  const sheet = plain(mergeStacks([{ id: 's1', on: ['all'], steps: [{ kind: 'film', film: OAK }, { kind: 'cut' }, { kind: 'drill' }, { kind: 'assemble' }] }]));
  assert.deepEqual(sheet.order.map(e => e.kind || e.at), ['sheet', 'cut', 'drill', 'assemble'], 'film on the boards before they’re cut');
  const cyc = plain(mergeStacks([{ id: 's1', on: ['all'], steps: [{ kind: 'cut' }, { kind: 'drill' }, { kind: 'assemble' }] },
    { id: 's2', on: ['door'], steps: [{ kind: 'drill' }, { kind: 'cut' }, { kind: 'assemble' }] }]));
  assert.ok(cyc.stop, 'drilled before cut in one, after in another');
  assert.deepEqual(cyc.order.map(e => e.kind), ['cut', 'drill', 'assemble']);
  // a part goes to the stack that names it, else its role's, else the one on all of it
  const st = [{ id: 's1', on: ['all'], steps: [] }, { id: 's2', on: ['door'], steps: [] }, { id: 's3', on: ['door:r2:0'], steps: [] }];
  assert.deepEqual([stackFor(st, { key: 'door:r2:0', role: 'door' }), stackFor(st, { key: 'door:r2:1', role: 'door' }), stackFor(st, { key: 'side-l', role: 'carcass' })], [2, 1, 0]);
  assert.equal(stackFor(st.slice(1), { key: 'side-l', role: 'carcass' }), -1, 'in none: left as it comes');
});

test('stacks: kept clean: kinds, coats, grits, who does it, a film’s roll; at most 8 of 20; the finish read only when there are none', () => {
  const got = plain(cleanStacks([
    { id: 's1', on: ['carcass', 'BAD TARGET!', 'carcass'], steps: [{ kind: 'cut', by: { who: 'shop' } }, { kind: 'cut' }, { kind: 'sand', grit: 100 }, { kind: 'sand', grit: 180 },
      { kind: 'paint', coats: 9, color: '#abcdef' }, { kind: 'oil', by: { who: 'maker', maker: 'mk-1' } }, { kind: 'varnish', by: { who: 'shop' } }, { kind: 'film', film: { ...OAK, rollW: 99 } }, { kind: 'nonsense' }] },
    { id: 's1', on: ['all'], steps: [] }, { id: 'x', on: ['all'], steps: [] }, { id: 's3', on: [], steps: [] }, { id: 's4', on: ['all'], steps: [{ kind: 'fabric', fabric: { ref: 'v1', width: 1.4 }, metres: 3.14 }] }]));
  assert.equal(got.length, 2, 'a repeated id, a bad id and a stack on nothing dropped');
  assert.deepEqual(kinds(got[0].steps), ['cut', 'sand180', 'paint', 'oil', 'varnish', 'film'], 'one cut; a grit Kobo doesn’t sell and an unknown kind dropped');
  assert.deepEqual(got[0].on, ['carcass']);
  assert.deepEqual(got[0].steps[0].by, { who: 'shop' }, 'the shop cuts');
  assert.equal(got[0].steps[2].coats, 4, 'paint’s coats kept in range (1 to 4)'); assert.equal(got[0].steps[2].color, '#abcdef');
  assert.deepEqual(got[0].steps[3].by, { who: 'maker', maker: 'mk-1' });
  assert.ok(!('by' in got[0].steps[4]), 'only the cutting is the shop’s');
  assert.equal(got[0].steps[5].film.rollW, 0.45, 'a roll width out of range falls back');
  assert.deepEqual([got[1].steps[0].metres, got[1].steps[0].fabric.surface, got[1].steps[0].fabric.width], [3.1, 'weave', 1.4]);
  assert.equal(cleanStacks(Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, on: ['all'], steps: [] }))).length, 8);
  const layers = preset('oiled');
  assert.ok(plain(cleanMake({ finish: { layers } })).finish, 'no stacks: the finish kept as it was');
  const both = plain(cleanMake({ finish: { layers }, stacks: [{ id: 's1', on: ['all'], steps: [{ kind: 'oil' }] }] }));
  assert.ok(!both.finish && both.stacks.length === 1, 'stacks: the finish set aside');
});

test('stacks: an old finish is one stack on all of it, and a kit from that stack is the kit from the finish, word for word', () => {
  for (const when of ['after', 'before']) {
    const layers = preset('painted', '#123456'), fin = { layers, ...(when === 'before' ? { when } : {}) };
    const st = plain(finishStack(cleanFinishLayers(fin)));
    assert.deepEqual(kinds(st.steps), when === 'before' ? ['cut', 'drill', 'sand120', 'sand180', 'primer', 'paint', 'assemble'] : ['cut', 'drill', 'assemble', 'sand120', 'sand180', 'primer', 'paint'].filter(k => kinds(layers).includes(k) || ['cut', 'drill', 'assemble'].includes(k)));
    for (const id of ['night', 'bookcase']) {
      const old = cabinetKit(basic(id, { make: { finish: fin } })), now = cabinetKit(basic(id, { make: { stacks: [st] } }));
      assert.deepEqual(plain(now.steps), plain(old.steps), `${id}, ${when}: the same steps`);
      assert.deepEqual(plain(now.supplies), plain(old.supplies), `${id}, ${when}: the same Shopping`);
      assert.deepEqual(plain(now.pieces.map(p => p.step)), plain(old.pieces.map(p => p.step)), `${id}, ${when}: each piece on the same step`);
    }
  }
  // none chosen: the steps every kit takes and the one step it always had
  const W = plain(kitWork({}));
  assert.deepEqual([W.legacy, W.generic, W.pre, W.post], [true, true, 2, 1]);
});

test('stacks: fronts wrapped in film, the box painted: the film on the parts before it goes together, the paint after; rolls and tins', () => {
  const night = basic('night');
  const stacks = [{ id: 's1', on: ['carcass'], steps: [{ kind: 'cut' }, { kind: 'drill' }, { kind: 'assemble' }, { kind: 'sand', grit: 120 }, { kind: 'primer', coats: 1 }, { kind: 'paint', coats: 2, color: '#e8e4da' }] },
    { id: 's2', on: ['front'], steps: [{ kind: 'cut' }, { kind: 'drill' }, { kind: 'film', film: OAK }, { kind: 'assemble' }] }];
  const k = cabinetKit({ ...night, make: { stacks } }), texts = plain(k.steps).map(s => s.text);
  const film = texts.findIndex(t => /^Cover the drawer fronts with d-c-fix Oak film/.test(t)), glue = texts.findIndex(t => /^Glue the bottom C/.test(t));
  const paint = texts.findIndex(t => /^Paint the box and its shelves/.test(t));
  assert.ok(film === 2 && glue === 3 && paint > glue, `film ${film}, glue ${glue}, paint ${paint}`);
  assert.ok(plain(k.steps[film]).boards, 'the film goes on the parts, apart');
  assert.ok(!texts.some(t => /^Fill the screws’ heads/.test(t)), 'no touch-up: nothing coated before it went together');
  const maxStep = Math.max(...plain(k.pieces).map(p => p.step));
  assert.ok(maxStep <= k.steps.length, `every piece on a step there is (${maxStep} of ${k.steps.length})`);
  const sup = plain(k.supplies).map(l => `${l[0][0]} · ${l[1]}`);
  assert.ok(sup.some(l => /^Adhesive film: d-c-fix Oak film · \d+ rolls? of 45 cm × 2 m · /.test(l)), sup.join('\n'));
  assert.ok(sup.some(l => /^Furniture paint \(an enamel\), in your colour · /.test(l)));
  assert.ok(plain(k.tools).some(t => /squeegee/.test(t[0])), 'the film’s tools');
  assert.deepEqual(plain(k.work.ends).map(e => e.look.kind), ['paint', 'film']);
  // a maker wraps the fronts: their step in place of yours, and no squeegee to buy
  const made = cabinetKit({ ...night, make: { stacks: [stacks[0], { ...stacks[1], steps: stacks[1].steps.map(s => s.kind === 'film' ? { ...s, by: { who: 'maker', maker: null } } : s) }] } });
  assert.ok(plain(made.steps).some(s => /^Have the drawer fronts covered in Oak film by a maker/.test(s.text)));
  assert.ok(!plain(made.tools).some(t => /squeegee/.test(t[0])));
  assert.ok(plain(made.supplies).some(l => /^Adhesive film/.test(l[0][0])), 'the film is still bought: the maker puts it on');
});

test('stacks: two stacks in the same paint are one purchase for both areas; one stack is finishLines’ own', () => {
  const paint = { kind: 'paint', coats: 2, color: '#e8e4da', paint: null }, one = plain(workLines([{ layers: [paint], area: 1 }]));
  assert.deepEqual(one, plain(finishLines({ layers: [paint] }, 1)));
  const two = plain(workLines([{ layers: [paint], area: 1 }, { layers: [{ kind: 'sand', grit: 120 }, paint], area: 2 }]));
  assert.equal(two.filter(l => /paint/i.test(l[0][0])).length, 1);
  assert.match(two.find(l => /paint/i.test(l[0][0]))[1], /for 3 m², 2 coats/);
  assert.match(two.find(l => /^Sandpaper/.test(l[0][0]))[0][0], /120 and 240 grit/);
  assert.deepEqual(plain(workLines([{ layers: [], area: 2 }])), []);
});

test('fabric and film: charts by type, each colour a product with its roll or width, its surface and its own link', () => {
  const fabric = { type: 'fabric', id: 'velours', line: 'Velours', width: 140, surface: 'velvet', price: 24.5, composition: '100% polyester', rubs: 50000,
    link: 'https://example.com/velours/{code}', colours: [['moss', 'Moss', 'V-12', '#4a5a3a'], ['rust', 'Rust', 'V-14', '#9a4a2a']],
    images: { moss: { src: 'a'.repeat(32), aspect: 0.8 }, rust: { src: '/_blob/x', aspect: 1 } }, imageW: 30 };
  const film = { type: 'film', id: 'woods', line: 'Wood effects', rollW: 45, rollL: 2, surface: 'print', price: 11.9,
    links: { oak: 'https://www.amazon.es/dp/B000TEST01' }, colours: [['oak', 'Golden oak', '200-1', '#b08850'], ['black', 'Black gloss', '200-9', '#111111', 'gloss'], ['bad', 'x', 'y', '#zzzzzz']] };
  const f = plain(cleanRange(fabric)), m = plain(cleanRange(film));
  assert.deepEqual([f.type, f.width, f.surface, f.price, f.rubs, Object.keys(f.images)], ['fabric', 140, 'velvet', 24.5, 50000, ['moss']], 'only an uploaded photo');
  assert.deepEqual([m.type, m.rollW, m.rollL, m.surface, m.colours.length, m.colours[1][4]], ['film', 45, 2, 'print', 2, 'gloss']);
  assert.ok(!('type' in plain(cleanRange(SHOP_SEEDS.bruguer.ranges[0]))), 'a paint chart reads as it always did');
  const v = plain(cleanVendor({ name: 'Telas', offers: [], products: [], ranges: [fabric, film] }, 'telas'));
  const views = v.products.map(p => plain(productView(v, p, v.offers.find(o => o.productId === p.id))));
  const moss = views.find(x => x.id === 'velours-moss'), oak = views.find(x => x.id === 'woods-oak'), black = views.find(x => x.id === 'woods-black');
  assert.deepEqual([moss.kind, moss.price, moss.fabric.width, moss.fabric.surface, moss.fabric.repeat, moss.fabric.tile, moss.url], ['fabric', 24.5, 1.4, 'velvet', 0.3, 'a'.repeat(32), 'https://example.com/velours/V-12']);
  assert.equal(moss.photo, null, 'a material: its photo is its tile');
  assert.deepEqual([oak.kind, oak.price, oak.film.rollW, oak.film.rollL, oak.film.surface, oak.url], ['film', 11.9, 0.45, 2, 'print', 'https://www.amazon.es/dp/B000TEST01']);
  assert.equal(black.film.surface, 'gloss', 'a colour’s own surface wins over its line’s');
  // picked for a work stack: what the step keeps
  const step = plain(coverFromProduct(moss, 'fabric'));
  assert.deepEqual([step.src, step.aspect, step.repeat, step.width, step.surface], ['/_blob/' + 'a'.repeat(32), 0.8, 0.3, 1.4, 'velvet']);
  assert.deepEqual(plain(coverFromProduct(oak, 'film')).rollW, 0.45);
  assert.equal(plain(cleanCover({ ref: 'x', surface: 'velvet' }, 'film')).surface, 'foil', 'a film is never velvet');
  // every surface a fabric or a film can have, the 3D can draw
  for (const s of [...Object.keys(FABRIC_SURFACES), ...Object.keys(FILM_SURFACES)]) assert.ok(SURFACE_KEYS.includes(s), s);
});

test('stacks: a stack on all of it says what falls to it once another takes some parts; the screw holes are filled once', () => {
  const steps = (layers) => [{ kind: 'cut' }, { kind: 'drill' }, { kind: 'assemble' }, ...layers];
  const k = cabinetKit(basic('bookcase', { make: { stacks: [{ id: 's1', on: ['all'], steps: steps(preset('painted', '#123456')) }, { id: 's2', on: ['carcass'], steps: steps(preset('oiled')) }] } }));
  const texts = plain(k.steps).map(s => s.text);
  assert.ok(texts.some(t => /^Prime the back:/.test(t)), 'the rest is the back');
  assert.ok(texts.some(t => /^Oil the box and its shelves:/.test(t)));
  assert.equal(texts.filter(t => /Fill the screw holes/.test(t)).length, 1, 'filled once');
  assert.match(texts.find(t => /Fill the screw holes/.test(t)), /Sand the box and its shelves/, 'by the box’s stack, where the screws’ heads are');
  assert.ok(!texts.some(t => /^ /.test(t)), 'no step starts with a space');
  assert.deepEqual(plain(k.work.roles).sort(), ['back', 'carcass']);
});

/* ---------- Bought furniture's work, and film on the walls ---------- */
const VELVET = { ref: 'velvet-green', name: 'Velvet, bottle green', shop: 'A fabric shop', url: 'https://example.com/velvet', price: 20, color: '#2f5d46', surface: 'velvet', width: 1.4 };
const bought = (kind, extra = {}) => ({ ref: 'shop:x:' + kind, name: kind === 'sofa' ? 'Sofa' : 'Piece', kind, w: 0.8, d: 0.4, h: 0.8, color: '#cccccc', price: 100, ...extra });

test('work in the room: a bought piece has two parts, the main one soft when it is a fabric; only some kinds can be worked', () => {
  assert.deepEqual(plain(productSlots(bought('sofa')).map(s => [s.id, s.name, s.soft])), [['main', 'The cover', true], ['trim', 'The legs', false]]);
  assert.equal(productSlots(bought('wardrobe')).find(s => s.id === 'main').soft, false);
  assert.equal(productSlots(bought('chair', { surface: 'velvet' })).find(s => s.id === 'main').soft, true, 'a chair whose seat is velvet');
  assert.equal(productSlots(bought('bed', { surface: 'wood' })).find(s => s.id === 'main').soft, false, 'a wooden bed');
  assert.ok(canWork(bought('table')) && !canWork(bought('cot')) && !canWork(bought('rug')) && !canWork(basic('night')));
  // fabric on a hard part, paint on a cover: each stops
  const sofa = bought('sofa', { make: { stacks: [{ id: 's1', on: ['main'], steps: [{ kind: 'paint', coats: 2, color: '#123456' }] }] } });
  assert.equal(plain(productWork(sofa).ends[0].checks)[0].code, 'hard');
  const desk = bought('table', { make: { stacks: [{ id: 's1', on: ['main'], steps: [{ kind: 'fabric', fabric: VELVET }] }] } });
  assert.equal(plain(productWork(desk).ends[0].checks)[0].code, 'soft');
});

test('work in the room: a sofa re-covered in velvet looks velvet, and Shopping buys the metres typed at the price a metre', () => {
  const steps = [{ kind: 'fabric', fabric: VELVET, metres: 6, by: { who: 'maker', maker: null } }];
  const p = cleanProduct(bought('sofa', { make: { stacks: [{ id: 's1', on: ['main'], steps }] } }));
  assert.deepEqual(plain(workLook(p, { role: 'main' })), { kind: 'fabric', color: '#2f5d46', surface: 'velvet' });
  assert.equal(workLook(p, { role: 'trim' }), null, 'the legs are as they come');
  const rows = plain(productBuys(p, 2));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].cost, 240);
  assert.match(rows[0].sub, /^For 2 × Sofa: the cover · 12 m$/);
  const none = plain(productBuys(cleanProduct(bought('sofa', { make: { stacks: [{ id: 's1', on: ['main'], steps: [{ kind: 'fabric', fabric: VELVET }] }] } }))));
  assert.match(none[0].sub, /ask your upholsterer/);
  assert.equal(none[0].cost, null);
  // in the room's Shopping, with the sofa's own price
  const home = cleanHome({ rooms: [{ id: 'r1', w: 4, l: 4, h: 2.5, items: [{ x: 0, z: 0, rot: 0, p }] }] });
  const s = shopping(home);
  assert.equal(s.workRows.length, 1);
  assert.equal(s.total, 100 + 120);
});

test('work in the room: a film on a chest of drawers is rolls for its front, sides and top; a part its size cannot give says to ask', () => {
  const OAK2 = { ref: 'dcfix-oak', name: 'Oak film', shop: 'd-c-fix', url: 'https://www.amazon.es/dp/B000TEST01', price: 12, color: '#b08850', surface: 'print', rollW: 0.45, rollL: 2 };
  const chest = cleanProduct(bought('dresser', { make: { stacks: [{ id: 's1', on: ['main'], steps: [{ kind: 'film', film: OAK2 }] }] } }));
  const W = productWork(chest);
  assert.ok(Math.abs(W.areas[0] - (0.8 * 0.8 + 2 * 0.4 * 0.8 + 0.8 * 0.4)) < 1e-9, 'front, two sides and the top');
  const [row] = plain(productBuys(chest));
  assert.match(row.sub, /roll/);
  assert.equal(row.cost % 12, 0);
  assert.ok(row.cost >= 12 * 2);
  const chair = cleanProduct(bought('chair', { make: { stacks: [{ id: 's1', on: ['trim'], steps: [{ kind: 'sand', grit: 120 }, { kind: 'paint', coats: 2, color: '#123456' }] }] } }));
  const ask = plain(productBuys(chair));
  assert.equal(ask.length, 1);
  assert.match(ask[0].sub, /^For Piece: the frame and legs · Kobo can’t measure this part/);
  assert.equal(ask[0].color, '#123456');
  // a table's top, oiled: the oil's tins for its area
  const table = cleanProduct(bought('table', { w: 1.6, d: 0.8, make: { stacks: [{ id: 's1', on: ['main'], steps: [{ kind: 'sand', grit: 120 }, { kind: 'oil', coats: 2 }] }] } }));
  const oil = plain(productBuys(table));
  assert.ok(oil.some(r => /Oil/.test(r.sub) && /1\.3 m²|1,3 m²|1\.28/.test(r.sub)), 'the top’s 1.28 m²');
  assert.ok(!oil.some(r => /filler/i.test(r.sub + r.name)), 'no screws’ holes to fill on a bought table');
});

test('work in the room: a Kobo cabinet is drawn board by board only when its fronts or doors are worked unlike its box', () => {
  const steps = [{ kind: 'cut' }, { kind: 'drill' }, { kind: 'assemble' }, { kind: 'paint', coats: 2, color: '#123456' }];
  assert.equal(workSplits(basic('night', { make: { stacks: [{ id: 's1', on: ['all'], steps }] } })), false);
  assert.equal(workSplits(basic('night', { make: { stacks: [{ id: 's1', on: ['all'], steps }, { id: 's2', on: ['front'], steps }] } })), true);
  assert.equal(workSplits(bought('dresser')), false);
});

test('walls: an adhesive film is a wall finish, counted in rolls like a paper, a strip longer than a roll joined from two', () => {
  const OAK2 = { ref: 'dcfix-oak', name: 'Oak film', shop: 'd-c-fix', url: 'https://www.amazon.es/dp/B000TEST01', price: 12, color: '#b08850', surface: 'print', rollW: 0.45, rollL: 2 };
  const room = { id: 'r1', w: 4, l: 4, h: 2.5, items: [], walls: { back: { layout: 'whole', lo: { f: { type: 'film', film: OAK2 } }, hi: { f: { type: 'paint' } } } } };
  const home = cleanHome({ rooms: [room] });
  const f = home.rooms[0].walls.back.lo.f;
  assert.equal(f.type, 'film');
  assert.equal(f.film.rollL, 2);
  assert.equal(cleanHome({ rooms: [{ ...room, walls: { back: { layout: 'whole', lo: { f: { type: 'film' } }, hi: { f: {} } } } }] }).rooms[0].walls.back.lo.f.type, 'paint', 'no film: paint');
  // 4 m of wall in 45 cm strips: 9 strips of 2.6 m (2.5 m and 10 cm to trim); each a whole 2 m roll and 60 cm, three of those to a roll
  const plan = plain(filmPlan(home.rooms, f.film));
  assert.deepEqual(plan.uses, ['back']);
  assert.equal(plan.rolls, 12);
  assert.equal(plan.cost, 144);
  const s = shopping(home);
  assert.equal(s.filmRows.length, 1);
  assert.equal(s.total, 144);
});

/* ---------- The cut plan (kits.js, sheetPlan, sheetCuts): which cut is which part, and the order a panel saw cuts them ---------- */
const sheetsOf = (k) => [...k.stock.list.map(s => [s, k.stock.main]), ...k.stock.thin.map(s => [s, k.stock.back])];

test('cut plan: each board is one cut, found by its key, at its size; Kobo\'s basics take the sheets they always took', () => {
  for (const [id, n] of [['dresser', 2], ['night', 1], ['bookcase', 1]]) {
    const k = cabinetKit(basic(id)), cuts = plain(sheetsOf(k).flatMap(([s]) => s.cuts));
    assert.equal(k.stock.list.length, n, `${id}: ${n} sheets`);
    assert.equal(k.stock.thin.length, 1, `${id}: one sheet of back board`);
    for (const pc of k.pieces.filter(p => p.frame)) {
      const mine = cuts.filter(c => c.key === pc.key);
      assert.equal(mine.length, 1, `${id} ${pc.key}: one cut`);
      const size = [...pc.frame.s].sort((x, y) => y - x).slice(0, 2), got = [mine[0].w, mine[0].h].sort((x, y) => y - x);
      assert.ok(size.every((v, i) => Math.abs(v - got[i]) < 1e-6), `${id} ${pc.key}: ${size} cut as ${got}`);
    }
    assert.equal(cuts.length, k.pieces.filter(p => p.frame).length, `${id}: no cut without its board`);
  }
});

/* A panel saw on the sheet: each cut must run right across one piece that is left (edge to edge), and split it in two, the kerf lost
   between them; at the end, every part is a piece of its own, at its place and size. */
function sawSheet(sheet, SW, SH, kerf = 0.004) {
  const e = 1e-6;
  let pieces = [{ x0: 0, y0: 0, x1: SW, y1: SH }];
  for (const c of sheetCuts(sheet, SW, SH, kerf)) {
    const vertical = Math.abs(c.x1 - c.x0) < e, at = vertical ? c.x0 : c.y0;
    const lo = vertical ? Math.min(c.y0, c.y1) : Math.min(c.x0, c.x1), hi = vertical ? Math.max(c.y0, c.y1) : Math.max(c.x0, c.x1);
    const i = pieces.findIndex(p => (vertical ? p.x0 < at - e && at + e < p.x1 && Math.abs(p.y0 - lo) < e && Math.abs(p.y1 - hi) < e
      : p.y0 < at - e && at + e < p.y1 && Math.abs(p.x0 - lo) < e && Math.abs(p.x1 - hi) < e));
    assert.ok(i >= 0, `${c.stage} at ${at.toFixed(4)} from ${lo.toFixed(3)} to ${hi.toFixed(3)} runs across no piece left`);
    const p = pieces[i], half = kerf / 2;
    const parts = vertical ? [{ ...p, x1: at - half }, { ...p, x0: Math.min(p.x1, at + half) }] : [{ ...p, y1: at - half }, { ...p, y0: Math.min(p.y1, at + half) }];
    pieces.splice(i, 1, ...parts.filter(q => q.x1 - q.x0 > e && q.y1 - q.y0 > e));
  }
  for (const c of sheet.cuts) assert.ok(pieces.some(p => Math.abs(p.x0 - c.x) < 1e-6 && Math.abs(p.y0 - c.y) < 1e-6 && Math.abs(p.x1 - (c.x + c.w)) < 1e-6
    && Math.abs(p.y1 - (c.y + c.h)) < 1e-6), `${c.key || c.letter} isn't a piece of its own at the end`);
  return sheetCuts(sheet, SW, SH, kerf);
}

test('cut plan: the saw\'s order cuts the strips first, then each strip\'s parts and trims, leaving every part on its own', () => {
  for (const id of ['dresser', 'night', 'bookcase']) {
    const k = cabinetKit(basic(id));
    for (const [s, B] of sheetsOf(k)) {
      const saw = plain(sawSheet(s, B.len, B.wid));
      const firstCross = saw.findIndex(c => c.stage !== 'rip');
      assert.ok(firstCross < 0 || saw.slice(firstCross).every(c => c.stage !== 'rip'), `${id}: every strip is cut off before its parts`);
      assert.ok(saw.every(c => c.way === (s.dir === 'along' ? (c.stage === 'cross' ? 'across' : 'along') : (c.stage === 'cross' ? 'along' : 'across'))), `${id}: ${s.dir}`);
    }
  }
  // a plan across the sheet (a back and three drawer bottoms fit one sheet across it, not along it): its strips run across
  const rects = [{ a: 1.18, b: 0.9, key: 'back' }, ...[1, 2, 3].map(i => ({ a: 1.0, b: 0.4, key: 'bottom' + i }))];
  const across = sheetPlan(rects, 2.44, 1.22);
  assert.equal(across.length, 1);
  assert.equal(across[0].dir, 'across');
  const saw = plain(sawSheet(across[0], 2.44, 1.22));
  assert.equal(saw[0].stage, 'rip');
  assert.equal(saw[0].way, 'across');
});

test('cut plan: keeping the grain gives only plans along the sheet; not keeping it, the plans Kobo always made', () => {
  const rects = [{ a: 1.18, b: 0.9, key: 'back' }, ...[1, 2, 3].map(i => ({ a: 1.0, b: 0.4, key: 'bottom' + i }))];
  const free = plain(sheetPlan(rects, 2.44, 1.22)), kept = plain(sheetPlan(rects, 2.44, 1.22, 0.004, true));
  assert.equal(free[0].dir, 'across');
  assert.ok(kept.every(s => s.dir === 'along') && kept.length >= free.length);
  assert.ok(kept.flatMap(s => s.cuts).every(c => c.w >= c.h - 1e-9), 'every part laid with its length along the sheet');
  assert.equal(keepGrain({ material: 'mdf', len: 2.44, wid: 1.22 }), false, 'the default: never, as before');
});

test('cut plan: a stack filmed before the cut gets sheets of its own, and the film counts them, both faces where its parts need both', () => {
  const night = basic('night');
  const fronts = { id: 's2', on: ['front'], steps: [{ kind: 'film', film: OAK }, { kind: 'cut' }, { kind: 'drill' }, { kind: 'assemble' }] };
  const box = { id: 's1', on: ['all'], steps: [{ kind: 'cut' }, { kind: 'drill' }, { kind: 'assemble' }] };
  const plainK = cabinetKit(night), k = cabinetKit({ ...night, make: { stacks: [box, fronts] } });
  const own = plain(k.stock.list.filter(s => s.stack === 1)), rest = plain(k.stock.list.filter(s => s.stack === undefined));
  assert.ok(own.length >= 1, 'the fronts have a sheet of their own');
  const roles = Object.fromEntries(k.pieces.filter(p => p.key).map(p => [p.key, p.role]));
  assert.ok(own.every(s => s.cuts.every(c => roles[c.key] === 'front')), 'only the fronts on it');
  assert.ok(rest.every(s => s.cuts.every(c => roles[c.key] !== 'front')), 'no front on the others');
  assert.equal(k.stock.list.length, plainK.stock.list.length + own.length - (plainK.stock.list.length - rest.length));
  const film = plain(k.supplies).find(l => /^Adhesive film/.test(l[0][0]));
  // a front is covered on both faces (filmFaces): two sheet-sized pieces of film for each of its sheets, 2.44 × 1.22 m each
  const area = own.length * 2 * 2.44 * 1.22;
  assert.match(film[1], new RegExp(`· ${String(Math.round(area * 10) / 10).replace('.', '\\.')}`), film[1]);
  // filmed after the cut: the same plan as with no stacks, and the rolls from the parts' faces as before
  const after = cabinetKit({ ...night, make: { stacks: [box, { ...fronts, steps: [{ kind: 'cut' }, { kind: 'drill' }, { kind: 'film', film: OAK }, { kind: 'assemble' }] }] } });
  assert.deepEqual(plain(after.stock.list), plain(plainK.stock.list));
});

/* ---------- A part's timeline (processes.js): from the board as bought to where its stack leaves it ---------- */
const stageKinds = (t) => plain(t.stages).map(x => `${x.kind}@${x.pose}`);

test('timeline: a stack\'s stages are n + 1 states read from the cache, the last the stack\'s own end', () => {
  const steps = [{ kind: 'cut' }, { kind: 'drill' }, { kind: 'assemble' }, { kind: 'sand', grit: 120 }, { kind: 'paint', coats: 2, color: '#123456' }];
  const end = stackState(KIT, steps), folded = STACK_STATS.folded, all = stackStages(KIT, steps);
  assert.equal(all.length, steps.length + 1);
  assert.equal(all[all.length - 1], end, 'the same object the fold kept');
  assert.equal(STACK_STATS.folded, folded, 'nothing folded again');
  assert.deepEqual(plain(all.map(x => [x.cut, x.built, x.look && x.look.kind])), [[false, false, null], [true, false, null], [true, false, null], [true, true, null], [true, true, 'bare'], [true, true, 'paint']]);
});

test('timeline: the bedside table\'s side with no work chosen: bought, cut, drilled, put together, in the piece\'s colour', () => {
  const k = cabinetKit(basic('night')), t = partTimeline(k, 'side-l');
  assert.deepEqual(stageKinds(t), ['bought@sheet', 'cut@flat', 'drill@flat', 'assemble@built', 'colour@built']);
  assert.equal(t.sheet.cuts.filter(c => c.me).length, 1);
  assert.equal(t.sheet.cuts.length, k.stock.list[t.sheet.index].cuts.length, 'every part on its sheet');
  assert.ok(t.sheet.saw.length >= t.sheet.cuts.length);
  assert.deepEqual(plain(t.stages.map(x => x.step)), [null, 1, 2, 3, null]);
  const r = partTimeline(k, 'side-r');
  assert.notDeepEqual(plain(r.part.cut), plain(t.part.cut), 'the two sides are two cuts');
  // the back: from the thin sheet, nothing drilled flat, the board as it comes (it takes no coat unless its stack names it)
  const back = partTimeline(k, 'back');
  assert.ok(back.part.thin && back.sheet.board === k.boards.back.name);
  assert.deepEqual(stageKinds(back), ['bought@sheet', 'cut@flat', 'assemble@built']);
  assert.equal(partTimeline(k, 'nothing'), null);
  const kx = pieceKit({ ref: 'shop:ikea-es:ikea-20275814', name: 'KALLAX', w: 0.77, d: 0.39, h: 0.77, price: 30 });
  assert.ok(kx && kx.pieces.length > 4);
  assert.ok(kx.pieces.every(pc => partTimeline(kx, pc.key) === null), "a KALLAX's panels aren't cut from a sheet");
});

test('timeline: painted, the coats after it\'s put together, a primer white; a film before the assembly on the parts, before the cut on the sheet', () => {
  const night = basic('night');
  const paint = { id: 's1', on: ['carcass'], steps: [{ kind: 'cut' }, { kind: 'drill' }, { kind: 'assemble' }, { kind: 'sand', grit: 120 }, { kind: 'primer', coats: 1 }, { kind: 'paint', coats: 2, color: '#e8e4da' }] };
  const film = { id: 's2', on: ['front'], steps: [{ kind: 'cut' }, { kind: 'drill' }, { kind: 'film', film: OAK }, { kind: 'assemble' }] };
  const k = cabinetKit({ ...night, make: { stacks: [paint, film] } });
  const side = partTimeline(k, 'side-l');
  assert.deepEqual(stageKinds(side), ['bought@sheet', 'cut@flat', 'drill@flat', 'assemble@built', 'sand@built', 'primer@built', 'paint@built']);
  assert.deepEqual(plain(side.stages.map(x => x.look && x.look.kind)), [null, null, null, null, 'bare', 'primer', 'paint']);
  const si = 0;
  assert.deepEqual(plain(side.stages[side.stages.length - 1].look), plain(k.work.ends[si].look), 'it ends as the guide draws it');
  const steps = plain(k.steps);
  assert.match(steps[side.stages[3].step - 1].text, /^Glue the bottom C/, 'its step in the guide');
  const face = partTimeline(k, 'drawer:r1:face');
  assert.deepEqual(stageKinds(face), ['bought@sheet', 'cut@flat', 'drill@flat', 'film@flat', 'assemble@built']);
  assert.match(steps[face.stages[3].step - 1].text, /^Cover the drawer fronts/);
  // the drawers' boxes: their stack (all of it) has no coat on them, so no coats; a part only drilled as it goes together, no drill stage
  const bottom = partTimeline(k, 'drawer:r1:bottom');
  assert.ok(!stageKinds(bottom).some(x => /^(drill|sand|primer|paint)@/.test(x)), stageKinds(bottom).join());
  // the film before the cut: on the sheet, and the fronts' sheet is their own
  const first = cabinetKit({ ...night, make: { stacks: [paint, { ...film, steps: [{ kind: 'film', film: OAK }, { kind: 'cut' }, { kind: 'drill' }, { kind: 'assemble' }] }] } });
  const ff = partTimeline(first, 'drawer:r1:face');
  assert.deepEqual(stageKinds(ff).slice(0, 3), ['bought@sheet', 'film@sheet', 'cut@flat']);
  assert.ok(ff.sheet.cuts.every(c => /:face$/.test(c.key)), 'only fronts on its sheet');
});

test('timeline: a board laid flat turns about its own axes only, its thickness up and its cut\'s w along the sheet', () => {
  for (const id of ['night', 'dresser', 'bookcase']) {
    const k = cabinetKit(basic(id));
    for (const pc of k.pieces.filter(p => p.frame)) {
      const t = partTimeline(k, pc.key), { m } = plain(layFlat(pc.frame, t.part.cut, pc.holes));
      const det = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]);
      assert.equal(det, 1, `${id} ${pc.key}`);
      const s = pc.frame.s, size = [0, 1, 2].map(r => Math.abs(m[r * 3] * s[0] + m[r * 3 + 1] * s[1] + m[r * 3 + 2] * s[2]));
      assert.ok(Math.abs(size[0] - t.part.cut.w) < 1e-6 && Math.abs(size[1] - pc.frame.t) < 1e-6 && Math.abs(size[2] - t.part.cut.h) < 1e-6,
        `${id} ${pc.key}: ${size} for ${t.part.cut.w} × ${pc.frame.t} × ${t.part.cut.h}`);
    }
  }
});

test('timeline: a bought sofa re-covered in velvet: as bought, then the fabric; its legs as bought only', () => {
  const VELVET = { ref: 'v1', name: 'Velvet moss', shop: 'Telas', code: 'V-12', url: 'https://example.com/v', price: 22, color: '#4a5a3a', surface: 'velvet', width: 1.4 };
  const sofa = { kind: 'sofa', name: 'Sofa', shop: 'IKEA', w: 2.2, d: 0.9, h: 0.8, color: '#c8c2b4', surface: 'weave', trim: { color: '#222222' },
    make: { stacks: [{ id: 's1', on: ['main'], steps: [{ kind: 'fabric', fabric: VELVET, metres: 6.5, by: { who: 'maker', maker: null } }] }] } };
  const t = productTimeline(sofa, 'main');
  assert.deepEqual(stageKinds(t), ['bought@built', 'fabric@built']);
  assert.deepEqual(plain(t.stages[0].look), { kind: 'bought', color: '#c8c2b4', surface: 'weave' });
  assert.deepEqual(plain(t.stages[1].look), { kind: 'fabric', color: '#4a5a3a', surface: 'velvet' });
  assert.equal(t.stages[1].by, 'maker');
  assert.match(t.stages[1].say, /6\.5 m/);
  assert.deepEqual(stageKinds(productTimeline(sofa, 'trim')), ['bought@built']);
  assert.deepEqual(plain(productTimeline(sofa, 'trim').stages[0].look), { kind: 'bought', color: '#222222', surface: null });
  assert.equal(productTimeline(sofa, 'nothing'), null);
});

test('a bought piece\'s parts in its 3D view: the legs and plinth its trim, the hardware neither, the rest its body, each as its work leaves it', () => {
  const p = { ref: 'shop:v:chest', kind: 'dresser', name: 'Chest', w: 0.8, d: 0.45, h: 0.9, color: '#ffffff', trim: { color: '#333333' }, make: { spec: STRUCT } };
  const kit = productKit(p), slotOf = (role) => [...new Set(kit.pieces.filter(pc => pc.role === role).map(pc => pc.slot))];
  assert.deepEqual(slotOf('leg'), ['trim']);
  assert.deepEqual(slotOf('runner'), [null]);
  assert.deepEqual(slotOf('hinge'), [null]);
  for (const role of ['carcass', 'front', 'door']) assert.deepEqual(slotOf(role), ['main'], role);
  const plinth = productKit({ ...p, make: { spec: { ...STRUCT, base: { type: 'plinth', h: 0.08 } } } });
  const plinths = plinth.pieces.filter(pc => /^plinth-/.test(pc.key || ''));
  assert.ok(plinths.length >= 2 && plinths.every(pc => pc.slot === 'trim'));
  // as the shop sells it: the trim in its own colour, else the body's
  assert.deepEqual(plain(kit.slots), { main: { look: null, color: '#ffffff', surface: null }, trim: { look: null, color: '#333333', surface: null } });
  assert.equal(productKit({ ...p, trim: undefined }).slots.trim.color, '#ffffff');
  // painted: the body's look is its paint; an oil changes nothing it draws, so the legs stay as bought
  const PAINT = { ref: 'pt', name: 'Sage', shop: 'Kobo Paint', color: '#8a9a7b', litres: 0.75, cover: 10 };
  const worked = productKit({ ...p, make: { spec: STRUCT, stacks: [
    { id: 's1', on: ['main'], steps: [{ kind: 'sand', grit: 120 }, { kind: 'paint', paint: PAINT, coats: 2 }] },
    { id: 's2', on: ['trim'], steps: [{ kind: 'oil', coats: 1 }] }] } });
  assert.equal(worked.slots.main.look.kind, 'paint');
  assert.equal(worked.slots.main.look.color, '#8a9a7b');
  assert.equal(worked.slots.trim.look, null);
});

test('a piece with no structure keeps its parts apart in 3D: one piece per colour and part, the part from the room\'s materials', async () => {
  const P = { count: 3, getX: () => 0, getY: () => 0, getZ: () => 0 };
  const geo = () => { const g = { index: null, attributes: { position: P, normal: P }, clone: () => g, applyMatrix4: () => g, dispose() {} }; return g; };
  const mesh = (hex, slot) => ({ isMesh: true, geometry: geo(), material: { color: { getHexString: () => hex }, side: 0, userData: slot ? { slot } : {} }, matrixWorld: { clone: () => ({}) } });
  // the same colour on the cover and the legs stays two pieces; a shop's model (no part) is one
  const meshes = [mesh('aaaaaa', 'main'), mesh('aaaaaa', 'main'), mesh('aaaaaa', 'trim'), mesh('bbbbbb')], was = ctx.previewObject;
  ctx.previewObject = async () => ({ updateMatrixWorld() {}, traverse: (f) => meshes.forEach(f) });
  try {
    const p = { kind: 'table', name: 'Table', w: 1.2, d: 0.8, h: 0.75, color: '#aaaaaa' }, kit = await modelKit(p);
    assert.deepEqual(plain(kit.pieces.map(pc => [pc.tint, pc.slot || null])), [['#aaaaaa', 'main'], ['#aaaaaa', 'trim'], ['#bbbbbb', null]]);
    assert.equal(kit.product, p);
  } finally { ctx.previewObject = was; }
});

