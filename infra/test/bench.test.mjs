/* The bench (tests/bench): that a design is scored as it should be, that a run is kept or put back for the right reasons, that every
   piece's exploded view is one that can be built, with a hole for every screw, pin, bolt and cam, and that the numbers on its guides are
   the piece's own. No model is asked: a stand-in answers. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { add, answers, cases, fakeLlm, leftOpen, page, run, scored, takeId, verdicts, wording } from '../../tests/bench/bench.mjs';
import { GRID_SAID, readPng, view, withGrid, writePng } from '../../tests/bench/draw.mjs';
import { fittings, fixingFaults, flatPack, joints } from '../../tests/bench/fixings.mjs';
import { get, partFaults, pieceOf, rightAnswer, takeApart } from '../../tests/bench/kobo.mjs';
import { cutThrough, section } from '../../tests/bench/section.mjs';
import { frontOf, judge, score } from '../../tests/bench/score.mjs';
import { TRIES, saying } from '../../tests/bench/tries.mjs';

const lib = Object.fromEntries(['solveRows', 'layCells', 'doorCells', 'doorLeaves'].map(k => [k, get(k)])), all = cases(), said = (list) => list.map(f => f.what), quiet = () => {};
TRIES.twice = saying('MEASURE TWICE.');                                                              // a correction to try the bench with
const folder = (t) => { const d = mkdtempSync(join(tmpdir(), 'bench-')); t.after(() => rmSync(d, { recursive: true, force: true })); return d; };

test('a design is right when what you see from the front is', () => {
  const want = rightAnswer({ kind: 'dresser', size: { w: 1, d: 0.45, h: 0.9 }, base: { type: 'legs', h: 0.12 }, rows: [{ h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'drawer' }], pull: 'knob' });
  const like = (o) => score(JSON.parse(JSON.stringify(get('cleanDesign')({ ...want, ...o }))), want, lib);
  assert.deepEqual([like({}).front, like({}).right, like({}).diffs], [1, true, []]);
  assert.equal(like({ base: { type: 'legs', h: 0.1 } }).right, true, 'legs 2 cm shorter still pass');
  for (const [o, diff] of [[{ rows: want.rows.slice(1) }, '2 drawers, should be 3'], [{ base: { type: 'none', h: 0 } }, 'Stands straight on the floor, should stand on legs'], [{ pull: 'handle' }, 'Handles, should have knobs'],
    [{ size: { ...want.size, w: 1.04 } }, 'Width 104 cm, should be 100 cm'], [{ rows: [want.rows[0], want.rows[1], { h: '1fr', fill: 'door' }] }, '1 drawer, should be 3']]) {
    const s = like(o); assert.equal(s.right, false, diff); if (!/1 drawer/.test(diff)) assert.ok(s.diffs.includes(diff), `${diff}: ${s.diffs.join('; ')}`); else assert.ok(s.diffs.includes('2 drawers, should be 3') && s.diffs.some(d => /^\d doors?, should be none$/.test(d)), s.diffs.join('; '));
  }
});

test('a right answer Kobo would change is refused, not quietly used', () => {
  const rows = ['149fr', '150fr', '256fr'].map(h => ({ h, fill: 'open' }));                          // a share over 10fr is cut to 10fr
  assert.throws(() => rightAnswer({ kind: 'bookcase', size: { w: 0.7, d: 0.3, h: 1.1 }, base: { type: 'none', h: 0 }, rows }, 'shelves'), /shelves: Kobo changes this right answer's rows/);
  assert.equal(all.length, 77);
});

test('nobody is marked down for what was never said', () => {
  assert.deepEqual(leftOpen({ said: 'A chest with three drawers' }), ['base', 'pull', 'runners']);
  assert.deepEqual(leftOpen({ said: 'A chest on wheels with knobs and soft-close drawers' }), []);
  assert.deepEqual(leftOpen({ said: 'Una cómoda con patas y tiradores' }), ['runners']);
  assert.deepEqual(leftOpen({ said: 'Make this', picture: 'a.png' }), ['runners'], 'a picture shows the base and the pulls');
  assert.deepEqual(leftOpen({ said: 'A chest with handles like these', picture: 'a.png', shows: 'example' }), ['base', 'runners'], 'one of something else doesn’t');
});

test('a check counts against an answer only if the right answer passes it', () => {
  const c = all.find(c => c.id === 'chest'), t = { design: c.want, errors: [] };
  assert.equal(scored(c, t).right, true);
  const s = scored(c, { ...t, errors: ['made-up'] }); assert.deepEqual([s.right, s.wrong], [false, ['checks']]);
});

/* A new piece whose size nobody gave has to be asked about before it's drawn; one that has its sizes doesn't, and a change to a piece can
   go either way. The question is answered with the piece's own size, so what's drawn after it is scored like any other. */
test('it has to ask for a size nobody gave, and only then', async () => {
  const q = (ask) => ({ questions: [{ ask, options: [], default: '' }] }), of = (id, t) => { const c = all.find(c => c.id === id), s = scored(c, { design: c.want, errors: [], ...t }); return [s.right, s.wrong, s.diffs[0]]; };
  for (const id of ['chest-front', 'gap-plain', 'to-match-plain', 'ikea-80242627-size', 'ikea-90392046-size']) {
    assert.deepEqual(of(id, { questions: [] }), [false, ['asking'], 'Never asked for the size nobody had given'], id);
    assert.deepEqual(of(id, q('What colour should it be?')).slice(0, 2), [false, ['asking']], `${id}: something else isn’t the size`);
    for (const ask of ['What size should it be?', 'How deep should it be?', '¿Qué medidas debe tener?', '¿De qué tamaño lo quieres?']) assert.equal(of(id, q(ask))[0], true, `${id}: ${ask}`);
    assert.deepEqual(of(id, { ...q('How wide?'), again: true })[2], 'Asked again after its questions were answered');
  }
  for (const id of ['sketch', 'gap-written', 'for-a-gap', 'ikea-80242627', 'ikea-90392046-but']) { assert.equal(of(id, { questions: [] })[0], true, id); assert.deepEqual(of(id, q('How wide?')), [false, ['asking'], 'Asked with nothing missing: “How wide?”'], id); }
  for (const id of ['nightstand', 'nightstand-doors']) assert.deepEqual([of(id, q('How wide?'))[0], of(id, {})[0]], [true, true], `${id}: either way`);
  assert.deepEqual(all.filter(c => c.asks && c.asks !== 'may').map(c => c.asks === ['w', 'd', 'h'].map(k => Math.round(c.want.size[k] * 1000) / 10).join(' × ') + ' cm'), Array(11).fill(true), 'what the person answers is the right answer’s size');
  assert.equal(all.filter(c => c.held && c.asks).length, 4);
});

test('a change is kept only when more are right than chance, and nothing breaks', () => {
  const r = (id, right, held = false) => ({ id, right, held, n: 3 }), ids = 'abcdefgh'.split(''), was = ids.map((id, i) => r(id, i < 2 ? 3 : 0, i > 5));
  const now = (f) => judge(was, was.map((x, i) => ({ ...x, right: f(x, i) }))).verdict;
  assert.equal(now((x, i) => (i > 1 && i < 6 ? 3 : x.right)), 'keep');
  assert.equal(now((x, i) => (i === 2 ? 1 : x.right)), 'unsure', 'one more answer right is chance');
  assert.equal(now((x, i) => (i ? 3 : 0)), 'back', 'all the others right, but one that always worked broke');
  assert.deepEqual(judge(ids.map(id => r(id, 3, id > 'd')), ids.map(id => r(id, 'ae'.includes(id) ? 0 : 3, id > 'd'))).lost, ['a', '1 held out'], 'a held-out one is counted, never named');
  assert.equal(now((x) => x.right), 'unsure');
  const held = judge(ids.map(id => r(id, 2, id > 'd')), ids.map(id => r(id, id > 'd' ? 1 : 3, id > 'd'))); assert.deepEqual([held.verdict, held.why], ['back', 'the held-out cases got worse']);
  const q = (list, n) => list.map(x => ({ ...x, q: n(x) }));                                     // a question whose picture or right answer has changed isn't compared
  assert.equal(judge(q(was, () => 1), q(was.map(x => ({ ...x, right: 0 })), (x) => (x.id < 'c' ? 2 : 1))).verdict, 'unsure', 'the two that always worked are other questions now');
  assert.match(judge(q(was, () => 1), q(was.map(x => ({ ...x, right: 0 })), () => 2)).why, /^the first run of these questions/);
});

/* The model can only be marked on what its picture shows: every drawer, door and closed front, a knob or a handle on a piece whose right
   answer has them and none on one without, and the legs. Until 25 December 2026 every handle was drawn with no size: 10 pieces of the 50
   showed none, a drawer looked like a door, and the first real run marked DeepSeek down for it. */
test('each picture shows what its right answer says', () => {
  for (const c of all.filter(c => c.draw && !c.but && !c.asks)) {
    const t = takeApart(c.draw), seen = view(t, 512, 512).part, px = new Uint32Array(t.parts.length); for (const p of seen) if (p >= 0) px[p]++;
    const can = (r) => t.parts.filter((p, i) => p.r === r && px[i] > 20).length, front = frontOf(c.want, lib), n = (k) => front.filter(r => r.kind === k).length;
    assert.equal(can('front') + can('door'), n('drawer') + n('closed') + n('door'), `${c.id}: its fronts and doors`);
    assert.equal(can('pull') > 0, c.want.pull !== 'none', `${c.id}: ${c.want.pull}`); if (c.want.pull !== 'none') assert.equal(can('pull'), t.parts.filter(p => p.r === 'pull').length, `${c.id}: each one`);
    assert.equal(can('leg') > 1, c.want.base.type === 'legs', `${c.id}: its legs`);
  }
});

/* Two 18 mm boards and the screw between them: a side (its face across) and a shelf that ends on it, 4 × 40 mm through the one into the
   other's end. Every other test of the check is this with one thing wrong. */
const side = { c: [0, 200, 0], b: [18, 400, 300], m: [0, 0, 0], n: 'Side', l: 'A', r: 'carcass', cut: [400, 300, 18] }, shelf = { c: [209, 200, 0], b: [400, 18, 300], m: [0, 0, 0], n: 'Shelf', l: 'C', r: 'carcass', cut: [400, 300, 18] };
const two = ({ fix = {}, near = {}, far = {}, parts = [side, shelf], more = [] } = {}) => ({ size: [418, 300, 400], shapes: [], parts, moves: [], rows: [], hold: { gaps: [], kinds: { W: { n: 'Wood screw, 4 × 40 mm', bits: [[0, 3.6, 8, 0, 4], [3.6, 18, 4, 0], [18, 40, 4, 1]] } },
  fix: fix ? [{ k: 'W', c: [-9, 200, 100], a: 0, s: 1, on: 0, pull: -48, ...fix }] : [], holes: [near && { p: 0, c: [-9, 200, 100], a: 0, s: 1, d: 4.5, deep: 18, k: 'W', sink: 8, ...near }, far && { p: 1, c: [9, 200, 100], a: 0, s: 1, d: 2.5, deep: 22, k: 'W', ...far }, ...more].filter(Boolean) } });
const wrong = (o) => { const t = two(o); return said(fixingFaults(t, t.hold)); };

test('every screw needs its holes, in the right place and the right size', () => {
  assert.deepEqual(wrong(), []);
  assert.deepEqual(wrong({ far: null }), ['Wood screw, 4 × 40 mm: no hole for its thread in shelf']);
  assert.deepEqual(wrong({ near: null }), ['Wood screw, 4 × 40 mm: no hole, or too narrow a one, in side']);
  assert.deepEqual(wrong({ far: { c: [9, 200, 101] } }), ['Wood screw, 4 × 40 mm: no hole for its thread in shelf'], 'a millimetre out');
  assert.deepEqual(wrong({ near: { c: [-9, 201, 100] } }), ['Wood screw, 4 × 40 mm: no hole, or too narrow a one, in side'], 'a millimetre out');
  assert.deepEqual(wrong({ far: { deep: 15 } }), ['Wood screw, 4 × 40 mm: no hole for its thread in shelf'], 'not deep enough');
  assert.deepEqual(wrong({ near: { sink: 0 } }), ['Wood screw, 4 × 40 mm: no hole, or too narrow a one, in side'], 'no room for its head');
  assert.deepEqual(wrong({ far: { d: 4.5 } }), ['Wood screw, 4 × 40 mm: no hole for its thread in shelf'], 'too wide for a thread to grip');
});

test('and a board to go into, a way to reach its head, and wood round its holes', () => {
  assert.deepEqual(wrong({ parts: [side] , far: null }), ['Wood screw, 4 × 40 mm: goes through side into nothing']);
  assert.deepEqual(wrong({ parts: [side, shelf, { ...side, c: [-18, 200, 0], n: 'Second side' }], more: [] }).filter(w => /cover/.test(w)), ['Wood screw, 4 × 40 mm: second side cover it, so nobody could tighten it']);
  assert.deepEqual(wrong({ more: [{ p: 1, c: [20, 209, 100], a: 1, s: -1, d: 5, deep: 12, k: 'x' }] }), ['Two holes meet in shelf: 2.5 mm (wood screw, 4 × 40 mm) and 5 mm (a hole of the maker’s own)']);
  assert.deepEqual(wrong({ more: [{ p: 1, c: [408, 209, 0], a: 1, s: -1, d: 5, deep: 12, k: 'x' }] }), ['The 5 mm hole for a hole of the maker’s own comes out of shelf']);
  assert.deepEqual(wrong({ fix: null, near: null, far: null }), ['Nothing holds shelf to side']);
});

test('a flat-pack joint: cam locks on their bolts and wooden pins, each in its holes', () => {
  const t = two(), f = flatPack(t), of = (k) => f.holes.filter(h => h.k === k), n = Object.fromEntries(fittings(t, f).map(x => [x.k, x.count]));
  assert.deepEqual([joints(t).length, n, f.left, fixingFaults(t, f)], [1, { cam18: 2, bolt: 2, pin: 3 }, 0, []]);
  assert.deepEqual([...new Set(of('cam').map(h => [h.d, h.deep, h.c[0] - 9].join()))], ['15,14,34'], 'Titus: 15 mm across, 14 deep in an 18 mm board, 34 from the joint');
  assert.deepEqual([...new Set(of('bolt').filter(h => h.p === 0).map(h => [h.d, h.deep].join()))], ['5,12'], 'its bolt, 5 mm, 12 deep in the face');
  assert.deepEqual([...new Set(of('pin').map(h => [h.d, h.deep, h.p].join()))].sort(), ['8,12,0', '8,20,1'], 'a 30 mm pin in 32 mm of hole');
  assert.deepEqual(of('pin').filter(h => h.p === 0).map(h => h.c[2]), [-81, 0, 81], 'no more than 150 mm apart');
  for (const h of f.holes) assert.ok(fixingFaults(t, { ...f, holes: f.holes.filter(x => x !== h) }).length, `the check misses a ${h.k} hole that isn’t there`);
});

test('the guides in a cut give the piece’s own numbers', () => {
  const t = two(), f = t.hold.fix[0], texts = (o) => section(t, t.hold, o).els.filter(e => e[0] === 'text').map(e => e[2]), w = texts({ ...cutThrough(t, t.hold, f), wide: 90, focus: f });
  for (const x of ['Ø4.5', 'Ø2.5', '18', '22', '9']) assert.ok(w.includes(x), `${x} isn’t in ${w.join(' ')}`);
  assert.match(section(t, t.hold, { ...cutThrough(t, t.hold, f), wide: 90, focus: f }).say, /sizes in mm, each square 1 cm$/);
  // a drawer slides as far as its runner lets it, and a door swings on its hinge: its width from it, to its hinges' angle
  const doors = takeApart(pieceOf(all.find(c => c.id === 'nightstand-doors').want)), [m] = doors.moves, whole = section(doors, doors.hold, { k: 1, at: m.c[1] }).els.filter(e => e[0] === 'text').map(e => e[2]);
  const leaf = doors.parts[m.on[0]]; assert.equal(m.kind, 'swing'); assert.ok(Math.abs(m.r - leaf.cut[1]) < 20 && m.angle > 90, `${m.r} and ${leaf.cut}`);
  assert.ok(whole.includes(`${m.angle}°`) && whole.includes(`R ${Math.round(m.r) / 10} cm`), whole.join(' '));
});

test('every piece’s exploded view can be built, and has a hole for everything that holds it', (t) => {
  const dir = folder(t), { judged, right, faults } = page({ dir, say: quiet });
  assert.deepEqual([judged.length, right.length, faults], [5, 59, []], 'no board through another, together or apart');
  // the five answers DeepSeek gave on 19 December: four right, and what's wrong with the sketch's
  assert.deepEqual(judged.filter(j => !j.score.right).map(j => [j.id, j.score.diffs]), [['sketch', ['Stands on legs, should stand straight on the floor', 'Door 21 cm high, should be 36 cm']]]);
  // each piece made by hand says why it's there, and shows the picture it's asked with
  const hand = right.filter(p => !p.url); assert.equal(hand.length, 9); assert.equal(new Set(hand.map(p => p.why)).size, 9); assert.ok(hand.every(p => /^(No IKEA piece|The picture is|The sketch has|The same words)\b.+\.$/.test(p.why)));
  assert.deepEqual(hand.filter(p => p.picture).map(p => p.picture).sort(), ['chest-front.png', 'gap-plain.png', 'gap.png', 'gap.png', 'handles.png', 'wardrobe.png', 'wardrobe.png', 'window.png']);
  for (const p of [...judged, ...right]) if (p.picture) assert.ok(readdirSync(join(dir, 'site', 'pictures')).includes(p.picture), p.picture);
  let fixings = 0; const cams = new Set();
  for (const f of readdirSync(join(dir, 'site', 'data'))) {
    if (f === 'index.json') continue;
    const p = JSON.parse(readFileSync(join(dir, 'site', 'data', f), 'utf8')), hold = flatPack(p); fixings += hold.fix.length;
    assert.deepEqual(said(fixingFaults(p, hold)), [], f);
    for (const c of hold.holes) if (c.k === 'cam') { const b = hold.holes.filter(h => h.p === c.p && h.k === 'bolt' && h.a !== c.a && Math.abs(h.c[3 - c.a - h.a] - c.c[3 - c.a - h.a]) < 0.1).map(h => Math.abs(h.c[h.a] - c.c[h.a])); cams.add(Math.round(Math.min(...b))); }
  }
  assert.ok(fixings > 10000, `${fixings} fixings`); assert.deepEqual([...cams].sort(), [34, 35], 'the cam’s middle, from its joint: 34 mm, or 34.5 on a bolt with two ends');
});

/* Kobo's own drilling, as How it's made gives it: until 28 December 2026 a knob's screw had the box's own front flat behind it, and in a
   low drawer the front's screws ran into the box's. */
test('How it’s made drills every Kobo cabinet so it can be put together', () => {
  const ones = [...get('BASICS').filter(p => get('canTakeApart')(p)), ...all.filter(c => !c.columns && !c.draw).map(c => pieceOf(c.want))], bad = ones.filter(p => { const t = takeApart(p); return fixingFaults(t, t.hold).length; });
  assert.equal(bad.length, 0, `${bad.length} of ${ones.length} pieces`);
});

/* Drawers of every height and width, on every runner, with knobs and with handles: each screw can be put in, and no two holes meet. On
   hidden runners the locking devices' screws go 4 mm past their pilots (fitPilot, the owner's rule), which isn't what this looks at. */
test('a drawer of any height: its knob or handle can be screwed on, and its front’s screws miss the box’s', () => {
  let n = 0;
  for (const w of [0.25, 0.3, 0.6, 1.2]) for (const h of [0.09, 0.1, 0.13, 0.17, 0.18, 0.3]) for (const pull of ['knob', 'handle']) for (const runners of ['soft', 'rollers', 'hidden']) for (const two of [false, true]) {
    if (two && w < 0.6) continue;
    const rows = [two ? { h, fill: 'cells', cells: [{ w: '1fr', fill: 'drawer' }, { w: '1fr', fill: 'drawer' }] } : { h, fill: 'drawer' }, { h: '1fr', fill: 'open' }], p = pieceOf({ kind: 'dresser', size: { w, d: 0.45, h: 0.7 }, base: { type: 'none' }, rows, pull, runners }), s = get('pieceDesign')(p);
    if (get('designChecks')(s, get('designCtx')(s)).some(c => c.level === 'error')) continue;
    const t = takeApart(p, { columns: false }), name = `${w} m wide, ${h} m high, ${pull}, ${runners}${two ? ', two across' : ''}`; n++;
    assert.deepEqual(said(fixingFaults(t, t.hold)).filter(x => !/drawer bottoms/.test(x)), [], name);
    assert.equal(t.hold.holes.filter(x => x.k === 'reach').length, (two ? 2 : 1) * (pull === 'knob' ? 1 : 2), name);
  }
  assert.ok(n > 100, `${n} drawers`);
});

/* Columns: the boards between them held at both ends, and everything screwed or pinned to one of them from both sides, in pieces of every
   kind Kobo makes. A screw a later board or the plinth covers was put in before it (the steps' order, cabinetKit). Known and apart from
   columns: a wall screw's flat head. */
test('a piece with columns: every screw, dowel and shelf pin in its hole, and none of them meet', () => {
  const F = '1fr', d = (o) => ({ w: F, fill: 'drawer', ...o }), o = (x) => ({ w: F, fill: 'open', ...x }), q = (x) => ({ w: F, fill: 'door', doors: 1, ...x }), c = () => ({ w: F, fill: 'closed' }), row = (h, ...cells) => ({ h, fill: 'cells', cells });
  const P = {
    drawers: [[1.2, 0.45, 0.8], { type: 'legs', h: 0.12 }, [row(F, d(), d()), row(F, d(), d()), row(F, d(), d())]],
    'a drawer beside a door': [[1.2, 0.45, 0.8], { type: 'plinth', h: 0.08 }, [row(F, d(), q({ hinge: 'right', shelves: 1 }))]],
    'two doors on one board': [[1.2, 0.4, 0.9], { type: 'none' }, [row(F, q({ hinge: 'right', shelves: 2 }), q({ hinge: 'left', shelves: 2 }))]],
    'nine open spaces': [[1.5, 0.35, 1.2], { type: 'none' }, [row(F, o(), o(), o()), row(F, o(), o(), o()), row(F, o(), o(), o())]],
    'a TV unit': [[1.8, 0.4, 0.5], { type: 'legs', h: 0.12 }, [row(F, q({ hinge: 'left', shelves: 1 }), o(), q({ hinge: 'right', shelves: 1 }))]],
    'a sideboard': [[1.6, 0.45, 0.8], { type: 'legs', h: 0.15 }, [row(0.2, d(), d(), d()), row(F, q({ shelves: 1 }), q({ shelves: 1 }), q({ shelves: 1 }))]],
    'columns that don’t line up': [[1.2, 0.4, 1.6], { type: 'plinth', h: 0.08 }, [row(F, o({ w: 0.3 }), o()), row(F, o(), o({ w: 0.3 })), row(F, d(), d())]],
    'a closed column': [[1, 0.4, 0.8], { type: 'none' }, [row(F, c(), o()), row(F, o(), c())]],
    'on the wall': [[1.2, 0.3, 0.4], { type: 'wall', h: 1.4 }, [row(F, o(), q({ shelves: 1 }))]],
    'four across': [[1.6, 0.4, 0.6], { type: 'castors' }, [row(F, d(), d(), d(), d()), row(F, d(), d(), d(), d())]],
    'a pair of doors in a column': [[1.6, 0.45, 0.9], { type: 'legs', h: 0.12 }, [row(F, q({ doors: 2, shelves: 2 }), q({ hinge: 'left', shelves: 2 }))]],
    '15 mm plywood': [[1.2, 0.4, 0.8], { type: 'none' }, [row(F, o(), o()), row(F, q({ shelves: 1 }), d())], { board: { main: 'basic:board-birch-15' } }],
  };
  for (const [name, [[w, dd, h], base, rows, more]] of Object.entries(P)) {
    const t = takeApart(pieceOf({ kind: 'dresser', size: { w, d: dd, h }, base, rows, pull: 'knob', ...more }), { columns: false });
    assert.deepEqual(partFaults(t), [], name);
    assert.deepEqual(said(fixingFaults(t, t.hold)).filter(x => !/^Wall screw|^Wood screw, 4 × 40 mm: (boards between columns|plinth, front and back) cover it/.test(x)), [], name);
  }
});

test('a picture’s grid covers nothing but dots, and its numbers are outside it', () => {
  const w = 300, h = 200, px = Buffer.alloc(w * h * 3, 240), file = writePng(px, w, h), back = readPng(file); assert.ok(back.px.equals(px) && back.w === w && back.h === h);
  const g = readPng(withGrid(file)), left = g.w - w, at = (x, y) => [...g.px.subarray(3 * (y * g.w + x), 3 * (y * g.w + x) + 3)], red = '214,38,30'; assert.ok(left > 0 && g.h > h);
  let dots = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = at(left + x, y).join(); if (c === red) dots++; else assert.equal(c, '240,240,240'); }
  assert.equal(dots, 9 * 14 * 16); assert.equal(at(left + 20, h - 20).join(), red, 'a tenth of its height across and up');
});

test('a run asks each case, scores it and is set against the last one kept', async (t) => {
  const dir = folder(t), ledger = join(dir, 'ledger.jsonl'), cs = all.filter(c => ['sketch', 'chest', 'nightstand', 'ikea-10234942'].includes(c.id)), go = (rate, o = {}) => run({ llm: fakeLlm(cs, rate, dir, o.grid), cs, times: 2, dir, ledger, say: quiet, ...o });
  const good = await go(0); assert.deepEqual([good.right, good.asked, good.verdict.verdict], [8, 8, 'keep']);
  const bad = await go(1, { tries: ['twice'] }); assert.deepEqual([bad.right, bad.asked, bad.fresh, bad.verdict.verdict], [4, 8, 4, 'back'], 'the two with no picture are asked the same, so they keep their answers');
  const seen = [], one = fakeLlm(cs, 0, dir, true), grid = await go(0, { grid: true, llm: (m, o) => { if (o.naming) return one(m, o); seen.push(o.body); return one(m, { body: { ...o.body, text: o.body.text.replace(`. ${GRID_SAID}`, '') } }); } });
  assert.deepEqual([grid.right, grid.verdict.verdict], [8, 'unsure'], 'no better than the last one kept, the first'); assert.ok(seen.filter(b => !b.errors.length).every(b => b.text.endsWith(GRID_SAID) === !!(b.images || []).length), 'only a picture gets the grid, and the line about it');
  // the same thing asked again is more of its answers, not a change: with the ones it had, it's what the next is set against
  assert.equal((await go(0)).fresh, 0, 'it has its answers'); const again = await go(0, { again: true }); assert.deepEqual([again.right, again.asked, again.fresh, again.verdict.verdict], [16, 16, 8, 'again']);
  const lines = readFileSync(ledger, 'utf8').trim().split('\n').map(l => JSON.parse(l)); assert.deepEqual(lines.map(l => l.verdict), ['keep', 'back', 'unsure', 'again']); assert.equal(lines[0].code, lines[3].code);
  const built = page({ dir, ledger, out: join(dir, 'site'), say: quiet }), runs = JSON.parse(readFileSync(join(dir, 'site', 'data', 'index.json'), 'utf8')).runs;
  assert.ok(!built.judged.some(p => p.times), 'the page shows what the kept prompt gets wrong, which is nothing, not what a worse one did'); assert.equal(runs.length, 4);
});
test('a question is asked only in words it hasn’t been asked in, and its answers count wherever those are used', async (t) => {
  const dir = folder(t), ledger = join(dir, 'ledger.jsonl'), old = all.filter(c => ['sketch', 'chest'].includes(c.id)), cs = [...old, ...all.filter(c => ['chest-front', 'gap-plain', 'gap-written', 'ikea-80242627-size'].includes(c.id))], said = [], lines = () => readFileSync(ledger, 'utf8').trim().split('\n').map(l => JSON.parse(l));
  const good = fakeLlm([...cs, all.find(c => c.id === 'nightstand')], 0, dir), never = (m, o) => good(m, { body: { ...o.body, answers: [{}] } }), nobody = () => assert.fail('asked again'), go = (o) => run({ cs, times: 2, dir, ledger, say: (s) => said.push(s), ...o });      // never: draws at once, as DeepSeek does with a picture
  assert.equal((await go({ llm: never, cs: old })).verdict.verdict, 'keep');
  // new questions: they alone are asked, and count with the answers the kept prompt has
  const more = await go({ llm: never }); assert.deepEqual([more.right, more.asked, more.fresh, more.why, more.verdict.verdict], [6, 12, 8, { asking: 6 }, 'again']);
  assert.ok(said.includes('  asked for the size nobody had given: 0 of 6; asked with nothing missing: 0 of 6'), said.join('\n'));
  assert.equal((await go({ llm: nobody })).fresh, 0, 'they’ve all been asked now'); assert.equal(lines().length, 2, 'and nothing is written for that');
  // a correction: what it changes (here, all with a picture), set against what the kept prompt gave
  const now = await go({ llm: good, tries: ['twice'] }); assert.deepEqual([now.right, now.asked, now.fresh, now.verdict.verdict, now.verdict.won], [12, 12, 10, 'keep', ['chest-front', 'gap-plain', 'ikea-80242627-size']]);
  assert.ok(now.results.find(r => r.id === 'chest-front').takes.every(t => t.questions.length === 1 && t.design.size.d === 0.45), 'drawn at the size the question was answered with');
  assert.ok(said.includes('  asked for the size nobody had given: 6 of 6; asked with nothing missing: 0 of 6'), said.join('\n'));
  // the same said to fewer of them: each has been asked in those words already, by one prompt or the other
  const c = cs.find(c => c.id === 'chest-front'), one = { twice: TRIES.twice, once: (m, b) => (b.text === c.said ? m : TRIES.twice(m, b)) }; TRIES.once = one.once; t.after(() => { delete TRIES.once; });
  assert.deepEqual([wording(c, ['once']) === wording(c), wording(c, ['twice']) === wording(c), wording(cs[0], ['once']) === wording(cs[0], ['twice'])], [true, false, true]);
  const part = await go({ llm: nobody, tries: ['once'] }); assert.deepEqual([part.right, part.asked, part.fresh, part.verdict.verdict, part.verdict.lost], [10, 12, 0, 'back', ['chest-front']]);
  assert.equal(lines().length, 4); await go({ llm: nobody, tries: ['once'] }); assert.equal(lines().length, 4, 'once is enough');
  // another model's answers never count with these: all of them, or none
  const other = (m, o) => good(m, o).then(r => ({ ...r, model: 'another' })), few = await go({ llm: other, cs: [...cs, all.find(c => c.id === 'nightstand')], tries: ['twice'] });
  assert.deepEqual([few.verdict.verdict, (await go({ llm: other, tries: ['twice'], again: true })).asked], ['void', 12]);
});
test('a correction is tried on the pictures only, away from the live prompt, and said in the record', async (t) => {
  const { designPrompt } = await import('../lambda/design.mjs'), dir = folder(t), ledger = join(dir, 'ledger.jsonl'), cs = all.filter(c => ['sketch', 'chest'].includes(c.id)), stand = fakeLlm(cs, 0, dir);
  for (const [k, change] of Object.entries(TRIES)) {
    const live = (images) => designPrompt({ text: 'a chest', spec: {}, mode: 'new', images }), seen = live(['data:,']), now = change(live(['data:,']), { mode: 'new', images: ['data:,'] });
    assert.deepEqual(change(live([]), { mode: 'new', images: [] }), live([]), `${k}: words alone are asked as they always were`);
    const words = (m) => m[1].content[0].text.split('LOOK FIRST');
    assert.deepEqual([now[0], now[1].content[1], words(now)[0]], [seen[0], seen[1].content[1], words(seen)[0]], `${k}: the rules, the picture and the words as they are`); assert.ok(words(now)[1].length > words(seen)[1].length, `${k}: more said after them`);
  }
  const asked = [], llm = (m, o) => { asked.push([o.body.text, JSON.stringify(m)]); return stand(m, o); }, r = await run({ llm, cs, times: 1, dir, ledger, tries: ['twice'], say: quiet });
  assert.deepEqual(asked.map(([, m]) => m.includes('MEASURE TWICE')).sort(), [false, true]); assert.deepEqual(JSON.parse(readFileSync(ledger, 'utf8')).tries, ['twice']);
  for (const c of all) assert.equal(wording(c, ['twice']) === wording(c), !(c.draw || c.picture), c.id); assert.equal(r.right, 2); await assert.rejects(run({ llm, cs, tries: ['nope'], dir, ledger, say: quiet }), /No correction called nope in tries\.mjs \((\w+, )*twice\)/);
});

test('a verdict makes a right answer, or a new take', async (t) => {
  const dir = folder(t), key = (id) => { const a = answers(dir).find(a => a.id === id); return `${id}-${takeId(a)}`; }, rows = [{ id: key('chest'), data: { verdict: 'good' } }, { id: key('sketch'), data: { verdict: 'wrong', comment: 'It stands on the floor' } },
    { id: key('nightstand'), data: { verdict: 'wrong', comment: ' ' } }, { id: 'nightstand-doors-00000000', data: { verdict: 'good' } }, { id: 'ikea-10234942-aaaaaaaa', data: { verdict: 'wrong', comment: 'The door is too low' } }], was = key('sketch');
  const done = await verdicts({ llm: fakeLlm(all.filter(c => !c.draw), 0, dir), rows, dir, say: quiet }), by = Object.fromEntries(answers(dir).map(a => [a.id, a]));
  assert.deepEqual([done.good, done.fixed, done.left.length, done.look], [['chest'], ['sketch'], 2, ['ikea-10234942-aaaaaaaa: not right, "The door is too low"']]);
  assert.deepEqual(by.chest.want, by.chest.design); assert.deepEqual([by.sketch.asked, by.sketch.design.base.type], [['It stands on the floor'], 'none']); assert.notEqual(key('sketch'), was);
  await assert.rejects(add({ llm: null, id: 'chest', said: 'Another', dir }), /there already/); await assert.rejects(add({ llm: null, id: '../x', said: 'Another', dir }), /needs --id/);
});
