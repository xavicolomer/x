/* Metal frames (src/frame.js, src/frame-kit.js): how a frame is kept, where its bars go and how they're turned, what it holds, its
   guide, and what Describe it does with one. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { logic } from './logic-vm.mjs';
import { designPrompt, readDesign } from '../lambda/design.mjs';

const { get, shops } = logic();
if (typeof shops === 'function') shops();
const clean = get('cleanDesign'), ctxOf = get('designCtx'), work = get('frameWork'), checks = get('designChecks'), fill = get('frameFill');
const base = get('BASICS').find(b => b.kind === 'bookcase'), plain = (v) => JSON.parse(JSON.stringify(v));
const make = (w, d, h, frame) => { const s = clean({ size: { w, d, h }, frame, board: {} }), c = ctxOf(s); return { s, c, F: work(s, c), says: checks(s, c), piece: get('designToPiece')({ ...base, name: 'Frame' }, s) }; };
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const shelves = { type: 'posts', tube: 'square', boards: 5 }, desk = { type: 'ends', tube: 'square', boards: 1 };

test('a frame is kept by its own few words, whatever came in', () => {
  const f = get('cleanTubeFrame');
  assert.equal(f(null), null); assert.equal(f({ type: 'hairpin' }), null); assert.equal(f(['posts']), null);
  assert.deepEqual(plain(f({ type: 'posts', tube: 'toString', size: 99, tone: 'constructor', boards: 40, heights: ['1', NaN, 0.3, 0.3, 9], rail: 'yes', brace: 7, junk: 1 })),
    { type: 'posts', tube: 'square', join: 'kit', legs: 'straight', angle: null, size: null, tone: 'black', boards: 7, heights: [0.3], top: 'board', rail: false, brace: 'bar' });
  const s = make(0.8, 0.35, 1.8, shelves).s;
  assert.equal(s.base.type, 'none'); assert.equal(s.pull, 'none'); assert.deepEqual(plain(clean(plain(s))), plain(s), 'cleaned twice, the same');
  assert.deepEqual(plain(get('pieceDesign')(get('cleanProduct')(plain(make(0.8, 0.35, 1.8, shelves).piece))).frame), plain(s.frame), 'it goes through a product and back');
  assert.equal(get('productMake')({ spec: { rows: [], frame: desk } }), null, 'never how a shop’s product opens');
});

test('heights: the ones given stay, and the others share the widest gaps', () => {
  assert.deepEqual(plain(fill([0.1], 5, 2, 0.12)).map(v => Math.round(v * 1000) / 1000), [1.62, 1.24, 0.86, 0.48, 0.1]);
  assert.deepEqual(plain(fill([1.2, 0.6], 2, 1.8, 0.12)), [1.2, 0.6]);
  const five = plain(fill([1.5], 4, 1.8, 0.12)); assert.equal(five.length, 4); assert.equal(five[0], 1.5); near(five[3], 0.12);
  assert.deepEqual(make(1, 0.3, 2, { type: 'posts', boards: 6, heights: [0.1] }).F.L.boards.length, 6);
});

test('bars: posts upright, a slotted rail on its narrow side, each cut to what its corners leave, and nothing past the size', () => {
  for (const tube of ['square', 'round', 'slotted']) for (const [w, d, h, f] of [[0.8, 0.35, 1.8, shelves], [1.2, 0.6, 0.74, desk], [1, 0.45, 1.6, { type: 'posts', boards: 1, top: 'open', rail: true }]]) {
    const { F } = make(w, d, h, { ...f, tube }), L = F.L, what = `${tube} ${f.type}`;
    assert.ok(L.bars.filter(b => b.part === 'post').every(b => b.axis === 'y'), what); assert.equal(new Set(L.bars.map(b => b.key)).size, L.bars.length, what);
    for (const b of L.bars) {
      assert.ok(b.len > 0.02, `${what} ${b.key} ${b.len}`); near(b.s['xyz'.indexOf(b.axis)], b.len);
      [w / 2, null, d / 2].forEach((half, i) => (half === null ? assert.ok(b.c[1] - b.s[1] / 2 > -1e-6 && b.c[1] + b.s[1] / 2 < h + 1e-6, `${what} ${b.key}`) : assert.ok(Math.abs(b.c[i]) + b.s[i] / 2 < half + 1e-6, `${what} ${b.key}`)));
      if (tube === 'slotted' && b.axis !== 'y' && b.part !== 'rail') { assert.equal(b.turn, 'tall', b.key); near(b.s[1], 0.04); }
    }
    for (const b of L.boards) assert.ok(b.y <= h + 1e-6 && b.x1 - b.x0 <= w + 1e-6 && b.z1 - b.z0 <= d + 1e-6, what);
  }
  // a square tube's corners are cubes: a rail between two is the frame's width less both
  const { F } = make(0.8, 0.35, 1.8, { ...shelves, size: 25 }), long = F.L.bars.find(b => b.axis === 'x');
  near(long.len, 0.8 - 2 * 0.025);
});

test('every corner has a connector its maker sells', () => {
  for (const tube of ['square', 'round', 'slotted']) for (const f of [shelves, desk, { ...desk, boards: 2 }, { type: 'posts', boards: 1, top: 'open', rail: true }, { type: 'ends', boards: 2, rail: true }]) for (const n of make(1, 0.45, 1.5, { ...f, tube }).F.L.nodes) assert.ok(n.ref, `${tube} ${f.type} ${n.how} at ${n.at}`);
});

test('Kobo picks the lightest tube that holds, a size asked for stays, and one too weak is an error that says what to do', () => {
  assert.equal(make(0.6, 0.35, 1.5, shelves).F.mm, 20); assert.ok(make(1.4, 0.7, 0.74, desk).F.mm > 20); assert.equal(make(0.6, 0.35, 1.5, { ...shelves, size: 30 }).F.mm, 30);
  const weak = make(2.4, 0.5, 0.75, { ...desk, size: 20 }).says.find(c => c.code === 'frame-bend'); assert.equal(weak.level, 'error'); assert.match(weak.msg, /thicker tube|narrower/);
  assert.ok(make(0.8, 0.35, 0.5, { type: 'posts', boards: 7 }).says.some(c => c.code === 'frame-close' && c.level === 'error'));
  assert.ok(make(1.4, 0.7, 0.74, { ...desk, brace: 'none' }).says.some(c => c.code === 'frame-sway' && c.level === 'warn'));
});

test('a hanging rail is held to a bought one’s rating, and the tube goes up until it holds', () => {
  const rack = { type: 'posts', boards: 1, top: 'open', rail: true }, hang = (w, f) => get('frameHang')(f, make(w, 0.45, 1.6, f).F.L);
  assert.equal(hang(1, clean({ frame: shelves }).frame), null);
  const a = make(1.2, 0.45, 1.6, rack); assert.ok(a.F.mm > 20); assert.notEqual(get('frameHang')(a.s.frame, a.F.L).verdict, 'over'); assert.ok(!a.says.some(c => c.level === 'error'));
  assert.ok(make(1.2, 0.45, 1.6, { ...rack, tube: 'slotted' }).says.some(c => c.code === 'frame-hang' && c.level === 'error'));
  assert.ok(get('kitLoads')(get('pieceKit')(a.piece), 'clothes').lines.some(l => /kg of clothes along it/.test(l.text)));
});
test('a rail’s sag is a beam’s on its two ends', () => {
  const b = get('tubeBar')('square', 0.02, 0.0015, 'steel'), I = (0.02 ** 4 - 0.017 ** 4) / 12, h = get('railHolds')(b, 1, 0, 40), q = (20 + b.kgPerM) * 9.81;
  near(b.I, I, 1e-15); near(h.sag, 5 * q / (384 * 210e9 * I), 1e-7); near(h.end, (20 + b.kgPerM) / 2, 1e-9);
});

test('the guide: every bar and board in Parts once, each with a step, holes that fit their screws, and a list to buy', () => {
  for (const tube of ['square', 'round', 'slotted']) for (const tone of ['black', 'white', 'bare']) for (const [w, d, h, f] of [[0.8, 0.35, 1.6, shelves], [1.2, 0.6, 0.74, desk], [1, 0.45, 1.6, { type: 'posts', boards: 1, top: 'open', rail: true }]]) {
    const { piece, F } = make(w, d, h, { ...f, tube, tone }), k = get('pieceKit')(piece), what = `${tube} ${tone} ${f.type}`, words = JSON.stringify([k.steps.map(s => s.text), k.parts, get('shopLines')(k), k.stock.text]);
    assert.doesNotMatch(words, /undefined|NaN|\[object|Infinity|—/, what);
    assert.equal(k.pieces.filter(p => p.role === 'tube').length, F.L.bars.length, what); assert.equal(new Set(k.partList.map(p => p.key)).size, k.partList.length, what);
    assert.equal(k.partList.length, F.L.bars.length + F.L.boards.length, what);
    for (const p of k.pieces) assert.ok(p.step >= 0 && p.step <= k.steps.length, `${what} ${p.letter}`);
    for (const p of k.partList) for (const o of p.holes) assert.ok(o.dia > 0 && o.u > 0 && o.u < p.frame.len && o.v > 0 && o.v < p.frame.wid && (o.depth === null || o.depth > 0), `${what} ${p.key}`);
    assert.ok(get('kitLoads')(k, 'books').lines.length, what);
    assert.equal(get('partTimeline')(k, k.partList.find(p => p.key.startsWith('tube')).key), null, 'a tube has no board to come from');
  }
});

const ask = (answers, text) => { let n = 0; const seen = []; get('S').cloud = { design: { ask: async (b) => { seen.push([...b.errors]); return readDesign(JSON.stringify(answers[Math.min(n++, answers.length - 1)])); } } };
  return get('designAsk')(text, clean(get('pieceDesign')(get('BASICS').find(b => b.kind === 'dresser'))), { mode: 'new', trial: false }).then(r => ({ r, seen })); };
const size = (w, d, h) => ({ op: 'replace', path: '/size', value: { w, d, h } }), frame = (value) => ({ op: 'add', path: '/frame', value });

test('described: a frame comes with Kobo’s own lines, in the colour they gave the metal', async () => {
  const { r, seen } = await ask([{ patch: [size(1.6, 0.8, 0.75), frame({ type: 'ends' })], assumptions: ['Metal legs in black.', 'The three sizes are width × depth × height.'], unsupported: ['Metal isn’t possible'] }], 'mesa de 160x80x75 con patas metalicas blancas y tablero de pino');
  assert.equal(seen.length, 1); assert.equal(r.design.frame.tone, 'white'); assert.deepEqual(plain(r.unsupported), []);
  assert.match(r.assumptions[0], /^The frame is \d+ mm square steel tube, white/); assert.ok(!r.assumptions.some(x => /Metal legs/.test(x)));
});
test('described: drawers in a metal frame, or a bench drawn as a chest, go back once with what to do', async () => {
  const a = await ask([{ patch: [size(0.45, 0.4, 0.55), frame({ type: 'posts', boards: 3 })] }, { patch: [{ op: 'remove', path: '/frame' }, { op: 'replace', path: '/rows', value: [{ h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'drawer' }] }] }], 'A bedside table 45 x 40 x 55 cm with a black metal frame and two drawers');
  assert.match(a.seen[1][0], /They want drawers or doors/); assert.ok(!a.r.design.frame); assert.equal(a.r.design.rows.length, 2); assert.deepEqual(plain(a.r.unsupported).filter(x => !/^The catalogue has/.test(x)), ['A metal frame on this one: Kobo makes them for shelves and tables, with no drawers or doors.']);
  const b = await ask([{ patch: [size(1.2, 0.35, 0.45), { op: 'replace', path: '/rows', value: [{ h: '1fr', fill: 'open' }] }] }, { patch: [frame({ type: 'ends' })] }], 'A bench 120 x 35 x 45 cm on metal hairpin legs');
  assert.match(b.seen[1][0], /They want it on metal/); assert.equal(b.r.design.frame.type, 'ends');
  const c = await ask([{ patch: [size(0.6, 0.4, 0.85), frame({ type: 'posts', boards: 3 })] }], 'Metal trolley 60 x 40 x 85 on wheels, three shelves'); assert.match(c.r.unsupported.join(' '), /^Wheels on a metal frame/);
  const shelf = [{ patch: [size(0.6, 0.35, 1.8), frame({ type: 'posts', boards: 4, top: 'open' })] }], d = await ask(shelf, 'Metal ladder shelf 60 x 35 x 180 with a cross brace, 4 shelves');
  assert.match(d.r.unsupported.join(' '), /^A frame that only leans on the wall/); assert.equal(d.r.design.frame.top, 'board');
  assert.deepEqual([d.r.design.frame.legs, d.r.design.frame.brace, d.r.design.frame.join], ['lean', 'cross', 'weld']);
  assert.equal((await ask(shelf, 'Metal shelf 60 x 35 x 180, 4 shelves, no top')).r.design.frame.top, 'open');
});
test('the prompt speaks of frames only when the words, or the piece, do', () => {
  const sys = (text, spec = {}) => designPrompt({ text, spec, mode: 'new' })[0].content.includes('A METAL FRAME');
  for (const t of ['a desk with a black steel frame', 'mesa con patas metalicas', 'estantería de hierro', 'an industrial pipe shelf', 'burro para ropa']) assert.ok(sys(t), t);
  for (const t of ['a pine bookcase 80 x 30 x 180', 'una cómoda blanca con tres cajones', 'a chest of drawers with brass knobs']) assert.ok(!sys(t), t);
  assert.ok(sys('make it wider', { frame: { type: 'ends' } }));
});

/* ---------- Cut and welded (src/weld.js) ---------- */
const dot = (a, b) => a.reduce((t, x, i) => t + x * b[i], 0), go = (p, u, k) => p.map((x, i) => x + u[i] * k), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const corners = (b) => [0, 1].flatMap(e => [-1, 1].flatMap(y => [-1, 1].map(z => go(go(go(e ? b.to : b.from, b.u, b.k[e] * y * b.sec.b / 2), b.n, y * b.sec.b / 2), b.v, z * b.sec.a / 2))));
/* How far two bars, each a box with sloped ends, run into each other: 0 or less when they only touch (separating axes). */
function into(A, B) {
  const ca = corners(A), cb = corners(B), face = (b) => [b.n, b.v, ...b.k.map(k => go(b.u, b.n, -k))], edge = (b) => [go(b.u, b.n, 0), b.n, b.v, ...b.k.map(k => go(b.n, b.u, k))], axes = [...face(A), ...face(B), ...edge(A).flatMap(p => edge(B).map(q => cross(p, q)))];
  return Math.min(...axes.filter(x => Math.hypot(...x) > 1e-6).map(x => { const l = Math.hypot(...x), p = ca.map(c => dot(c, x) / l), q = cb.map(c => dot(c, x) / l); return Math.min(Math.max(...p) - Math.min(...q), Math.max(...q) - Math.min(...p)); }));
}
const WELDED = [['shelves', 0.8, 0.35, 1.8, { type: 'posts', boards: 5, join: 'weld' }], ['a brace', 0.8, 0.35, 1.8, { type: 'posts', boards: 4, brace: 'cross' }], ['a wide brace', 1.6, 0.4, 1.2, { type: 'posts', boards: 3, brace: 'cross' }], ['a ladder', 0.7, 0.45, 1.8, { type: 'posts', boards: 4, legs: 'lean', brace: 'cross' }],
  ['splayed shelves', 0.7, 0.5, 1.6, { type: 'posts', boards: 4, legs: 'splay' }], ['a desk', 1.4, 0.7, 0.74, { type: 'ends', boards: 1, join: 'weld' }], ['a splayed desk', 1.4, 0.7, 0.74, { type: 'ends', boards: 1, legs: 'splay', angle: 15 }], ['X legs', 1.6, 0.8, 0.74, { type: 'ends', legs: 'x' }], ['X legs at 30', 1.6, 0.8, 0.74, { type: 'ends', legs: 'x', angle: 30 }],
  ['a rack', 1, 0.45, 1.6, { type: 'posts', boards: 1, top: 'open', rail: true, join: 'weld' }]];
test('welded: only what the connectors can’t make is welded unasked, and an old frame stays as it was', () => {
  const f = (x) => { const c = get('cleanTubeFrame')({ type: 'ends', boards: 1, ...x }); return [c.tube, c.join, c.legs, c.angle, c.size, c.brace]; };
  assert.deepEqual(f({ tube: 'square' }), ['square', 'kit', 'straight', null, null, 'bar']); assert.deepEqual(f({ tube: 'rect', size: 40 }), ['rect', 'weld', 'straight', null, 40, 'bar']);
  assert.deepEqual(f({ tube: 'slotted', legs: 'x' }), ['square', 'weld', 'x', null, null, 'bar']); assert.deepEqual(f({ legs: 'splay', angle: 50, brace: 'cross' }), ['square', 'weld', 'splay', 30, null, 'bar']);
  assert.deepEqual(f({ angle: 12 }), ['square', 'kit', 'straight', null, null, 'bar']); assert.equal(f({ size: 40 })[1], 'weld'); assert.equal(f({ size: 30 })[1], 'kit'); assert.equal(f({ legs: 'toString', angle: ['9'] })[2], 'straight');
  assert.equal(get('cleanTubeFrame')({ type: 'posts', legs: 'x' }).legs, 'straight');
});
test('welded: no bar runs into another or out of the piece, and every cut lies flat on what it meets', () => {
  for (const tube of ['square', 'rect', 'round']) for (const [name, w, d, h, f] of WELDED) {
    const { F } = make(w, d, h, { ...f, tube }), L = F.L, what = `${tube} ${name}`, r = tube === 'round' ? 0.006 : 1e-6;
    for (const b of L.bars) { assert.ok(b.len > 0.03, `${what} ${b.key}`); for (const p of corners(b)) assert.ok(Math.abs(p[0]) < w / 2 + r && Math.abs(p[2]) < d / 2 + r && p[1] > -r && p[1] < h + r, `${what} ${b.key} at ${p}`); }
    if (tube === 'round') continue;
    L.bars.forEach((a, i) => L.bars.slice(i + 1).forEach(b => assert.ok(into(a, b) < 2e-5, `${what}: ${a.key} into ${b.key}`)));
    // each end but the open ones lies on another bar all over its cut, or on the two that make a corner
    for (const b of L.bars) for (const e of [0, 1]) {
      const P = e ? b.to : b.from, open = /^(left|right):[ft]$/.test(b.key) || (b.part === 'post' && (e ? !/desk|X/.test(name) : !L.floor));
      if (!open) assert.ok([-0.45, 0.45].every(q => L.bars.some(o => o !== b && (() => { const m = go(go(go(P, b.u, b.k[e] * q * b.sec.b), b.n, q * b.sec.b), b.u, e ? 1e-4 : -1e-4).map((x, i) => x - o.from[i]), y = dot(m, o.n); return Math.abs(y) < o.sec.b / 2 + 1e-5 && Math.abs(dot(m, o.v)) < o.sec.a / 2 + 1e-5 && dot(m, o.u) > o.k[0] * y - 1e-3 && dot(m, o.u) < o.mid + o.k[1] * y + 1e-3; })())), `${what}: ${b.key}, end ${e}`);
    }
  }
});
test('welded: the angles the drawings give are the ones the legs lean, and the lengths are the longest side', () => {
  const desk1 = make(1.4, 0.7, 0.74, { type: 'ends', legs: 'splay', angle: 15, size: 30 }), leg = desk1.F.L.bars.find(b => b.part === 'post'), tall = 0.74 - desk1.c.t - 0.06;
  assert.deepEqual(plain(leg.cuts), [{ deg: 15, how: 'slant' }, { deg: 15, how: 'slant' }]); near(leg.len, tall / Math.cos(Math.PI / 12), 1e-6);
  const m = make(1.2, 0.35, 0.45, { type: 'ends', join: 'weld', size: 25 }).F.L.bars.find(b => b.part === 'post'); assert.deepEqual(plain(m.cuts[0]), { deg: 45, how: 'mitre' }); near(m.len, 0.45 - 0.018);
  assert.equal(get('cutSaid')(m), 'Both ends 45° off square, sloping opposite ways'); assert.equal(get('cutSaid')(leg), 'Both ends 15° off square, sloping the same way');
  const x = make(1.6, 0.8, 0.74, { type: 'ends', legs: 'x', angle: 30 }).F.L; assert.equal(x.deg, 30); assert.ok(!x.tight); assert.ok(make(1.6, 0.8, 0.74, { type: 'ends', legs: 'x', angle: 20 }).F.L.tight, 'crossing at 40°');
});
test('welded: a leaning leg carries its load over the cosine, a thin one is an error, and legs that would meet are one that says how far they can lean', () => {
  const at = (angle) => { const q = make(1.4, 0.7, 0.74, { type: 'ends', legs: 'splay', angle, size: 30 }); return get('weldLegs')(q.s.frame, q.F.L, q.c, 40).kg; };
  near(at(30) / at(10), Math.cos(Math.PI / 18) / Math.cos(Math.PI / 6), 1e-3);
  const L = make(1.4, 0.7, 0.74, { type: 'ends', join: 'weld', size: 30 }), h = get('weldHolds')(L.F.st.rail, 1.37, 0, 40), w = (20 + 1.68) * 9.81; near(h.stress, Math.hypot(w * 1.37 ** 2 / 12 * 0.015 / 2.72e-8 / 1e6, w * 1.37 / 2 / (2 * 0.03 * 0.002) / 1e6), 1e-6);
  near(get('WELD_MOST'), 207.8 / 1.5, 0.1);
  const meet = make(0.7, 0.35, 1.8, { type: 'posts', boards: 4, legs: 'splay', angle: 20 }).says.find(c => c.code === 'frame-lean'); assert.equal(meet.level, 'error'); assert.match(meet.msg, /lean them \d° at most|deeper or lower/);
  assert.ok(make(2.6, 0.7, 0.74, { type: 'ends', join: 'weld', size: 20 }).says.some(c => c.code === 'frame-bend' && c.level === 'error'));
});
test('welded: the guide has every cut, no connector to buy, the safety gear, and lets a maker take the welding', () => {
  for (const tube of ['square', 'rect', 'round']) for (const tone of ['black', 'bare']) for (const [name, w, d, h, f] of WELDED) {
    const { piece, F } = make(w, d, h, { ...f, tube, tone }), k = get('pieceKit')(piece), what = `${tube} ${tone} ${name}`, words = JSON.stringify([k.steps.map(s => s.text), k.parts, get('shopLines')(k), k.stock.text, k.unpriced]);
    assert.doesNotMatch(words, /undefined|NaN|\[object|Infinity|—|connector|mallet|hex key|bracket N/, what); assert.match(words, /FFP3/); assert.ok(k.steps.findIndex(s => /FFP3/.test(s.text)) < k.steps.findIndex(s => /tack every joint/.test(s.text)), `${what}: the mask before the first spot of weld`); assert.match(words, /not galvanised/); assert.equal(/clear varnish for metal/i.test(words), tone === 'bare', what);
    assert.equal(k.pieces.filter(p => p.role === 'tube').length, F.L.bars.length, what); assert.equal(k.pieces.filter(p => p.role === 'joint').length, 0, what);
    for (const p of k.partList) { for (const o of p.holes) assert.ok(o.u > 0 && o.u < p.frame.len && o.v > 0 && o.v < p.frame.wid, `${what} ${p.key}`); if (p.frame.ends) { const o = get('tubeOutline')(p.frame, 280, 62); assert.ok(o.parts.flat(2).every(Number.isFinite) && o.w <= 280.01 && o.h <= 62.01, what); } }
    // parts with a letter in common are the same part, on one drawing (a rail's may differ by its holes)
    const legs = get('partDrawings')(k).filter(q => /^A/.test(q.letter)); assert.equal(new Set(legs.map(q => q.letter)).size, legs.length, what);
  }
});
test('described: what their words settle about the welding is held in code, whatever the model wrote', async () => {
  const at = async (words, value, s = size(1.4, 0.7, 0.75)) => (await ask([{ patch: [s, frame(value)], unsupported: ['X-shaped legs can’t be made', 'The legs can’t be angled'] }], words)).r, f = (r) => [r.design.frame.join, r.design.frame.legs, r.design.frame.angle, r.design.frame.brace];
  const x = await at('mesa de 140 x 70 x 75 con patas de metal en X', { type: 'ends' }); assert.deepEqual(f(x), ['weld', 'x', null, 'bar']); assert.deepEqual(plain(x.unsupported), []); assert.match(x.assumptions.join(' '), /cut and welded, with legs crossed \d+(?:\.5)?° from upright.*has to be welded/);
  assert.deepEqual(f(await at('a desk 140 x 70 x 75 on welded steel legs', { type: 'ends' })), ['weld', 'straight', null, 'bar']); assert.deepEqual(f(await at('a desk 140 x 70 x 75 on steel legs, no welding', { type: 'ends', join: 'weld' })), ['kit', 'straight', null, 'bar']);
  assert.equal((await at('a steel desk 140 x 70 x 75, legs splayed at 80 degrees to the floor', { type: 'ends', legs: 'splay' })).design.frame.angle, 10);
  assert.equal((await at('mesa 140 x 70 x 75 de tubo soldado, sin soldar no me vale, color blanco', { type: 'ends' })).design.frame.join, 'weld');
  const mid = await at('a steel desk 140 x 70 x 75 with X legs and a shelf under it', { type: 'ends' }); assert.match(mid.unsupported.join(' '), /^A shelf between crossed legs[^.]*\.[^.]*\.$/); assert.equal(mid.design.frame.legs, 'x');
  const met = await at('a steel desk 140 x 70 x 75, legs splayed at 40°', { type: 'ends', legs: 'splay' }); assert.ok(met.design.frame.angle > 15 && met.design.frame.angle < 30); assert.match(met.unsupported.join(' '), /^Legs at 40°: at this depth and height they’d meet before the top, so they’re at \d+°\.$/); assert.ok(!met.checks.some(c => c.level === 'error'));
  const far = await at('a steel bench 140 x 70 x 40, legs splayed at 40°', { type: 'ends', legs: 'splay' }, size(1.4, 0.7, 0.4)); assert.equal(far.design.frame.angle, 30); assert.match(far.unsupported.join(' '), /^Legs at 40°: past 30° the welds/);
});
