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
this.__k = { cabinetKit, BASICS, pieceDesign, hwRunner, moveAt, movePath };`, ctx);
const { cabinetKit, BASICS, pieceDesign, hwRunner, moveAt, movePath } = ctx.__k;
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
