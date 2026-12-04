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
const THREE = new Proxy({ Vector3: V3, Matrix4: M4 }, { get: (t, k) => t[k] || any });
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
  cleanFinishLayers, finishPreset, finishPresetOf, finishColor, cleanMake, tinsFor, cleanRange, rangeProducts, TYPES, SHOP_SEEDS, finishLines };`, ctx);
const { cabinetKit, BASICS, pieceDesign, hwRunner, moveAt, movePath, movePose, shopLines } = ctx.__k;
const { cleanFinishLayers, finishPreset, finishPresetOf, finishColor, cleanMake, tinsFor, cleanRange, rangeProducts, TYPES, SHOP_SEEDS, finishLines } = ctx.__k;
const plain = (x) => JSON.parse(JSON.stringify(x));             // the vm's arrays and objects are another realm's
const basic = (id, extra = {}) => ({ ...BASICS.find(b => b.id === id), ...extra });
const NL = (p) => hwRunner(pieceDesign(p), 0.018, 0.003).len;          // Kobo's basic boards: 18 mm pine, 3 mm hardboard

test('kits: every piece says what it is, and the drawers\' fronts are fronts only when there are drawers', () => {
  const night = cabinetKit(basic('night')), book = cabinetKit(basic('bookcase'));
  const roles = (k) => Object.fromEntries(k.pieces.map(pc => [pc.letter[0], pc.role]));
  assert.ok(night.pieces.every(pc => typeof pc.role === 'string'));
  assert.deepEqual(plain(roles(night)), { A: 'carcass', C: 'carcass', B: 'carcass', D: 'back', L: 'leg', F: 'box', G: 'box', H: 'box', M: 'runner', E: 'front', K: 'pull' });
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
    const own = k.pieces.filter(pc => pc.act === i).map(pc => pc.letter[0]).sort().join('');
    assert.equal(own, 'EFFGGHK', `drawer ${i}: two sides, a front and a back, a bottom, its front and its knob`);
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
const lettersOf = (k, i) => k.pieces.filter(pc => pc.act === i).map(pc => pc.letter[0]).sort().join('');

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
  assert.match(k.steps[leaf.step - 1].text, /hinges’ cups.*3 mm to 7 mm from the door’s hinged edge/);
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
  assert.match(sup.find(x => /^16 mm|screws/i.test(x[0][0]) && /hinges and stays/.test(x[1]))[1], /^about 16, for the hinges and stays$/);
  const step = k.steps[flap.step - 1].text;
  assert.match(step, /^Mark the hinges’ cups on the back of the flap Q, along its bottom edge, with the template/);
  assert.match(step, /from the flap’s hinged edge, the first and last 9 cm from its ends\. .*plates to the board under it, in line with the cups/);
  assert.match(k.steps[flap.step].text, /^Clip the flap onto its plates.*Screw the stays X inside the sides.*Fit the knob K, in the middle, 4\.0 cm below the top edge\.$/);
  // it opens about its bottom edge's line, falling to level: its top front corner ends in front, at the hinge's height
  const mv = k.moves[0], h = 2 * (flap.mat.t[1] - mv.y), top = [0, mv.y + h, mv.z];
  close(posed(plain(movePose(mv, flap, 0)), top), top, 1e-9, 'shut');
  close(posed(plain(movePose(mv, flap, 1)), top), [0, mv.y, mv.z + h], 1e-9, 'level');
  assert.ok(plain(movePath(mv, 0, 1))[0][1] >= 1000 * 0.99, 'it comes down slowly');
});

test('kits: a folding door: its first leaf on the side’s hinges, which carry both, its second on folding hinges, with the knob', () => {
  const k = cabinetKit(cupboard([{ h: '1fr', fill: 'door', opens: 'fold' }]));
  assert.deepEqual(plain(k.moves.map(m => [m.kind, m.name, m.motion, m.dir, m.angle])), [['fold', 'The folding door', 'soft', -1, 88]]);
  const of = (leaf) => k.pieces.filter(pc => pc.act === 0 && pc.leaf === leaf).map(pc => pc.letter[0]).sort().join('');
  assert.equal(of(0), 'QRRVV', 'the first leaf: its hinges’ cups and the centre hinges’ cups facing the second');
  assert.equal(of(1), 'KQVV', 'the second: the centre hinges’ cups and the knob');
  assert.ok(k.pieces.filter(pc => pc.letter === 'V').every(pc => pc.role === 'hinge'));
  assert.equal(k.parts.find(r => r.letter === 'Q').count, 2);
  const sup = plain(k.supplies);
  assert.deepEqual(sup.find(x => /1011507/.test(x[0][0])).slice(1, 2), ['2 · sold in packs of 20']);
  assert.deepEqual(sup.find(x => /^Hettich 46787, Centre hinge/.test(x[0][0])).slice(1), ['2', { url: 'https://www.amazon.es/dp/B009G051AO', amazon: true, maker: 'Hettich',
    page: 'https://shop.hettich.com/es_ES/p/46787', packs: { amazon: 1, maker: 10 } }]);
  assert.deepEqual(sup.find(x => /knob/i.test(x[0][0])).slice(1, 2), ['1 · sold in packs of 10']);
  assert.match(k.steps.find(s => /centre hinges V/.test(s.text)).text, /on a folding door, the leaf by the side.*join them with the centre hinges V: drill a cup for each in both leaves with the same bit, 12 mm deep, its edge 5 mm from the edges that meet/);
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
  assert.match(k.steps[D.step - 1].text, /^Drill the 8 mm holes for the lights’ cables in the back D first, with the 8 mm bit/);
  assert.doesNotMatch(k.steps[D.step - 1].text, /hole saw/);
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
