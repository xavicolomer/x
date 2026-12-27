// src/design.js, the shape a described piece is kept in and the checks it goes through, loaded on its own (it shares the app's one
// scope, so it's run in a context with the few names it uses from the rest: RUNNERS, cleanMake and the units).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = (f) => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8');
// the app's own runners (app-data.js), cut out of it as the evals do
const appData = src('app-data.js'), { RUNNERS, HINGES } = new Function(`${appData.slice(appData.indexOf('const RUNNERS = {'), appData.indexOf('const runnerOf'))} return { RUNNERS, HINGES };`)();
const ctx = vm.createContext({ RUNNERS, HINGES, cleanMake: (m) => m, uLen: (m) => `${(m * 100).toFixed(1)} cm`, uMm: (m) => `${Math.round(m * 1000)} mm`, uDims: (...v) => `${v.map(m => +(m * 100).toFixed(1)).join(' × ')} cm` });
// with an empty hardware library (src/hardware.js): the generic runners, legs and knobs Kobo had before it; the library's own tests
// are in hardware.test.mjs
vm.runInContext(`const HARDWARE = { parts: [] };\n${src('hardware.js')}\n${src('design.js')}`, ctx);
// each result copied out of the context, so its objects compare with this file's (deepEqual checks prototypes)
const D = (name) => { const f = vm.runInContext(name, ctx); return (...a) => JSON.parse(JSON.stringify(f(...a))); };
const [pieceDesign, cleanDesign, solveRows, designChecks, applyDesignPatch, designToPiece, doorLeaves, cleanLayout] =
  ['pieceDesign', 'cleanDesign', 'solveRows', 'designChecks', 'applyDesignPatch', 'designToPiece', 'doorLeaves', 'cleanLayout'].map(D);
const boards = { t: 0.018, tb: 0.003, sheet: { len: 2.44, wid: 1.22 }, backSheet: { len: 2.44, wid: 1.22 }, material: 'pine' };
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
const codes = (s) => designChecks(s, boards).map(c => c.code);
// the nightstand the owner asked for, as DeepSeek drafted it on 2026-12-03
const night = cleanDesign({ size: { w: 0.8, d: 0.3, h: 0.4 }, base: { type: 'plinth', h: 0.05 }, runners: 'ball', pull: 'knob',
  rows: [{ h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'drawer' }] });

test('design: a piece with no layout keeps the one it always had', () => {
  const night0 = pieceDesign({ kind: 'dresser', w: 0.45, d: 0.4, h: 0.5 });
  assert.equal(night0.base.type, 'legs'); near(night0.base.h, 0.075);
  assert.deepEqual(night0.rows.map(r => r.fill), ['drawer', 'drawer']);
  assert.equal(night0.runners, 'soft');
  const shelves = pieceDesign({ kind: 'bookcase', w: 0.8, d: 0.3, h: 1.8, make: { runners: 'push', main: 'basic:board-ply18' } });
  assert.equal(shelves.base.type, 'none'); assert.equal(shelves.rows.length, 5); assert.equal(shelves.runners, 'push');
  assert.equal(shelves.board.main, 'basic:board-ply18');
});

test('design: rows share the body, with a board between rows unless both are drawers', () => {
  const lay = solveRows(night, 0.018);
  assert.ok(lay.ok); assert.equal(lay.dividers.length, 0);
  for (const r of lay.rows) near(r.h, (0.4 - 0.05 - 0.036) / 3);
  near(lay.rows[0].y1, 0.4 - 0.018); near(lay.rows[2].y0, 0.05 + 0.018);
  const mixed = cleanDesign({ ...night, size: { w: 0.5, d: 0.4, h: 0.8 }, rows: [{ h: 0.12, fill: 'drawer' }, { h: '2fr', fill: 'open' }, { h: '1fr', fill: 'open' }] });
  const m = solveRows(mixed, 0.018);
  assert.equal(m.dividers.length, 2);
  near(m.rows[0].h, 0.12); near(m.rows[1].h, 2 * m.rows[2].h);
  near(m.rows[2].y0, 0.05 + 0.018);                      // the bottom row sits on the bottom board
  const tooTall = cleanDesign({ ...night, rows: [{ h: 0.3, fill: 'drawer' }, { h: '1fr', fill: 'drawer' }] });
  assert.equal(solveRows(tooTall, 0.018).ok, false);
  assert.ok(codes(tooTall).includes('rows-fit'));
});

test('design: cleaning clamps what a model or a file sends', () => {
  const s = cleanDesign({ size: { w: 9, d: 'x', h: -1 }, base: { type: 'castle', h: 3 }, runners: 'magic', pull: 'rope',
    rows: Array.from({ length: 20 }, () => ({ h: '3 fr', fill: 'wardrobe' })), holes: [{ on: 'roof' }, { on: 'top', dia: 2, u: 'center', v: 0.1 }] });
  assert.deepEqual(s.size, { w: 3, d: 0.4, h: 0.15 });
  assert.deepEqual(s.base, { type: 'none', h: 0 });
  assert.equal(s.runners, 'soft'); assert.equal(s.pull, 'knob');
  assert.equal(s.rows.length, 8); assert.deepEqual(s.rows[0], { h: '3fr', fill: 'open' });
  assert.deepEqual(s.holes, [{ on: 'top', u: 'center', v: 0.1, dia: 0.12 }]);
});

test('design: a number sent as text is read as the number (deepseek-flash sent "0.1" for a 10 cm drawer)', () => {
  const start = pieceDesign({ kind: 'dresser', w: 0.9, d: 0.45, h: 0.8 });
  const { design } = applyDesignPatch(start, [{ op: 'replace', path: '/rows', value: [{ h: '0.1', fill: 'drawer' }, { h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'drawer' }] },
    { op: 'replace', path: '/size/h', value: '0.85' }, { op: 'add', path: '/holes/-', value: { on: 'top', u: 'center', v: '0.3', dia: '0.06' } }]);
  assert.deepEqual(design.rows[0], { h: 0.1, fill: 'drawer' });
  assert.equal(design.size.h, 0.85);
  assert.deepEqual(design.holes[0], { on: 'top', u: 'center', v: 0.3, dia: 0.06 });
  assert.equal(cleanDesign({ rows: [{ h: '10 cm', fill: 'drawer' }] }).rows[0].h, '1fr', 'words are still not a number');
});

test('design: a patch changes only the design’s own paths', () => {
  const { design, skipped } = applyDesignPatch(night, [
    { op: 'replace', path: '/rows/2/h', value: '2fr' }, { op: 'replace', path: '/runners', value: 'push' },
    { op: 'replace', path: '/pull', value: 'none' }, { op: 'add', path: '/holes/-', value: { on: 'top', u: 'center', v: 0.25, dia: 0.05 } },
    { op: 'replace', path: '/constructor/prototype', value: 1 }, { op: 'add', path: '/rows/9', value: {} }, { op: 'move', path: '/size/w' },
  ]);
  assert.equal(skipped, 3);
  assert.equal(design.rows[2].h, '2fr'); assert.equal(design.runners, 'push'); assert.equal(design.pull, 'none');
  assert.equal(design.holes.length, 1);
  assert.equal(night.holes.length, 0, 'the design it was given is left as it was');
  assert.equal(applyDesignPatch(night, [{ op: 'remove', path: '/rows/0' }]).design.rows.length, 2);
});

test('design: a whole size or board changes what it names, and only the holes can be removed whole', () => {
  // the evals' first run: DeepSeek sent the three sizes as one object, and the piece kept its old size while its notes said the new one
  const a = applyDesignPatch(night, [{ op: 'replace', path: '/size', value: { w: 0.45, d: 0.35, h: 0.55 } }, { op: 'replace', path: '/board', value: { main: 'basic:board-ply18' } }]);
  assert.deepEqual(a.design.size, { w: 0.45, d: 0.35, h: 0.55 });
  assert.equal(a.design.board.main, 'basic:board-ply18');
  assert.equal(a.skipped, 0);
  assert.deepEqual(applyDesignPatch(night, [{ op: 'replace', path: '/size', value: { h: 0.6 } }]).design.size, { w: 0.8, d: 0.3, h: 0.6 });
  const holed = applyDesignPatch(night, [{ op: 'add', path: '/holes/-', value: { on: 'top', u: 'center', v: 0.25, dia: 0.05 } }]).design;
  assert.equal(applyDesignPatch(holed, [{ op: 'remove', path: '/holes' }]).design.holes.length, 0);
  const r = applyDesignPatch(night, [{ op: 'remove', path: '/rows' }, { op: 'remove', path: '/size' }, { op: 'remove', path: '/base' }]);
  assert.equal(r.skipped, 3);
  assert.deepEqual(r.design, night);
});

test('design: the nightstand passes; what doesn’t fit is said', () => {
  assert.deepEqual(designChecks(night, boards).filter(c => c.level === 'error'), []);
  const lay = solveRows(night, 0.018);
  assert.ok(lay.rows.every(r => r.h > 0.09 && r.h < 0.11));                   // three drawers about 10 cm high
  const four = cleanDesign({ ...night, rows: Array.from({ length: 5 }, () => ({ h: '1fr', fill: 'drawer' })) });
  assert.ok(codes(four).includes('drawer-opening'));                          // five drawers in 30 cm: 6 cm each
  // a tall drawer (45 cm) isn't refused: there's no rule against one, only what its runners carry (drawer-load, hardware.test.mjs)
  const tall = designChecks(cleanDesign({ ...night, size: { ...night.size, h: 0.6 }, rows: [{ h: '1fr', fill: 'drawer' }] }), boards);
  assert.deepEqual(tall.filter(c => c.level === 'error'), []);
  assert.ok(!tall.some(c => c.code === 'drawer-tall'));
  assert.ok(codes(cleanDesign({ ...night, size: { ...night.size, d: 0.2 } })).includes('drawer-depth'));
  assert.ok(codes(cleanDesign({ ...night, pull: 'none' })).includes('no-pull'));
  assert.ok(!codes(cleanDesign({ ...night, pull: 'none', runners: 'push' })).includes('no-pull'));
  assert.ok(codes(cleanDesign({ ...night, size: { w: 2.6, d: 0.4, h: 0.4 } })).includes('sheet'));
  assert.ok(codes(cleanDesign({ ...night, size: { w: 0.4, d: 0.3, h: 1.4 }, rows: [{ h: '1fr', fill: 'open' }] })).includes('tip'));
});

test('what it can carry: a shelf’s sag by hand, more months on, and the longest shelf that isn’t over', () => {
  const [shelfSag, carryVerdict, shelfSags, sagVerdict] = ['shelfSag', 'carryVerdict', 'shelfSags', 'sagVerdict'].map(D);
  // 80 cm of 18 mm pine, 30 cm deep, 30 kg a metre of books: EI = 8000 MPa × 0.3 × 0.018³ / 12 = 1166.4 N m², its own weight
  // 500 × 0.3 × 0.018 = 2.7 kg a metre, so w = 32.7 × 9.81 N/m and 5wL⁴/384EI = 1.4668 mm; C16's k_def 0.6 makes it 1.6 times that
  const g = shelfSag(0.8, 0.3, 0.018, 'pine', 30);
  near(g.now, 0.0014668, 1e-6); near(g.later, g.now * 1.6); near(g.span, 0.8);
  assert.ok(shelfSag(0.8, 0.3, 0.018, 'mdf', 30).later > g.later * 2, 'MDF bends more and creeps more');
  // twice as thick: an eighth of the bend, under a little more weight (its own, 5.4 kg a metre)
  near(shelfSag(0.8, 0.3, 0.036, 'pine', 30).now, g.now / 8 * 35.4 / 32.7, 1e-9);
  assert.equal(sagVerdict(0, 0, 0.8), 'ok'); assert.equal(sagVerdict(0.05, 0.08, 0.8), 'over');
  assert.equal(carryVerdict(10, 25), 'ok'); assert.equal(carryVerdict(22, 25), 'watch'); assert.equal(carryVerdict(26, 25), 'over');
  assert.equal(carryVerdict(26, null), null, 'nobody gives a load: no verdict');
  // the longest shelf the check lets through isn't over, and a centimetre more is
  const L = shelfSags(1.164, 0.018, 'pine', 0.287);
  assert.ok(L > 0.5 && L < 1.164);
  const over = (x) => { const s = shelfSag(x, 0.287, 0.018, 'pine', 30); return sagVerdict(s.now, s.later, x) === 'over'; };
  assert.ok(!over(L)); assert.ok(over(L + 0.01));
  assert.equal(shelfSags(0.5, 0.018, 'pine', 0.287), null, 'a short shelf passes');
  const wide = (w) => codes(cleanDesign({ size: { w, d: 0.3, h: 1.8 }, base: { type: 'none', h: 0 }, rows: [{ h: '1fr', fill: 'open' }, { h: '1fr', fill: 'open' }] }));
  assert.ok(wide(1.2).includes('sag')); assert.ok(!wide(0.6).includes('sag'));
});

test('design: holes stay inside their board and away from the drawers', () => {
  const hole = (o) => codes(cleanDesign({ ...night, holes: [{ dia: 0.05, ...o }] }));
  assert.ok(hole({ on: 'back', u: 'center', v: 'center' }).includes('hole-behind-drawer'));      // DeepSeek's "top middle" on 2026-12-03
  assert.ok(hole({ on: 'left', u: 'center', v: 'center' }).includes('hole-beside-drawer'));
  assert.ok(hole({ on: 'top', u: 0.01, v: 'center' }).includes('hole-edge'));
  assert.ok(hole({ on: 'top', u: 'center', v: 'center' }).includes('hole-over-drawer'));
  assert.deepEqual(hole({ on: 'top', u: 'center', v: 0.28 }), ['hole-edge']);               // 2 cm from the back: into the back board
  const open = cleanDesign({ ...night, rows: [{ h: '1fr', fill: 'open' }, { h: '1fr', fill: 'drawer' }] });
  const lay = solveRows(open, 0.018), mid = (lay.rows[0].y0 + lay.rows[0].y1) / 2;
  assert.deepEqual(codes(cleanDesign({ ...open, holes: [{ on: 'back', u: 'center', v: mid, dia: 0.04 }] })), []);   // behind the open row: fine
  assert.ok(codes(cleanDesign({ ...open, holes: [{ on: 'back', u: 'center', v: lay.dividers[0].y0, dia: 0.04 }] })).includes('hole-divider'));
});

/* A cupboard: an open shelf over a row behind doors, on a plinth. */
const cupboard = (rows, more = {}) => cleanDesign({ size: { w: 0.8, d: 0.4, h: 0.9 }, base: { type: 'plinth', h: 0.07 }, pull: 'knob', ...more,
  rows: rows || [{ h: 0.25, fill: 'open' }, { h: '1fr', fill: 'door' }] });

test('design: a door row keeps its doors, hinge side and shelves, and only a door row does; rows from before stay {h, fill}', () => {
  const s = cleanDesign({ rows: [{ h: '1fr', fill: 'door', doors: 2, hinge: 'right', shelves: 7, led: true }, { h: '1fr', fill: 'open', doors: 2, hinge: 'left', led: 'yes' },
    { h: '1fr', fill: 'drawer', led: true }, { h: '1fr', fill: 'door', doors: 3, hinge: 'up', shelves: 0 }], hinges: 'push', ledTone: 'cool' });
  assert.deepEqual(s.rows, [{ h: '1fr', fill: 'door', doors: 2, hinge: 'right', shelves: 3, led: true }, { h: '1fr', fill: 'open' }, { h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'door' }]);
  assert.equal(s.hinges, 'push'); assert.equal(s.ledTone, 'cool');
  assert.equal(night.hinges, 'soft'); assert.equal(night.ledTone, 'warm');
  assert.equal(cleanDesign({ hinges: 'piano' }).hinges, 'soft');
  // the layout a piece keeps: the usual warm light isn't written, and a piece from before reads back as it was
  assert.equal(cleanLayout({ rows: [{ h: '1fr', fill: 'open' }], ledTone: 'warm' }).ledTone, undefined);
  assert.equal(cleanLayout({ rows: [{ h: '1fr', fill: 'open' }], ledTone: 'neutral' }).ledTone, 'neutral');
  const p = designToPiece({ ref: 'basic:shelf', kind: 'bookcase', name: 'Cupboard', w: 0.8, d: 0.4, h: 0.9 }, cupboard(null, { hinges: 'plain' }));
  assert.equal(p.kind, 'bookcase'); assert.equal(p.make.hinges, 'plain');
  assert.deepEqual(p.make.spec.rows, [{ h: 0.25, fill: 'open' }, { h: '1fr', fill: 'door' }]);
  assert.equal(pieceDesign(p).hinges, 'plain');
  // a patch may set them
  const { design, skipped } = applyDesignPatch(cupboard(), [{ op: 'add', path: '/rows/1/doors', value: 2 }, { op: 'replace', path: '/hinges', value: 'push' },
    { op: 'add', path: '/rows/0/led', value: true }, { op: 'replace', path: '/ledTone', value: 'neutral' }, { op: 'add', path: '/rows/1/shelves', value: 1 }]);
  assert.equal(skipped, 0);
  assert.deepEqual(design.rows, [{ h: 0.25, fill: 'open', led: true }, { h: '1fr', fill: 'door', doors: 2, shelves: 1 }]);
  assert.equal(design.hinges, 'push'); assert.equal(design.ledTone, 'neutral');
  assert.deepEqual(applyDesignPatch(design, [{ op: 'remove', path: '/rows/1/doors' }]).design.rows[1], { h: '1fr', fill: 'door', shelves: 1 });
});

test('design: doors, one up to 60 cm across inside and a pair over, with the hinges’ gap round each', () => {
  const lay = solveRows(cupboard(), 0.018), row = lay.rows[1];
  const two = doorLeaves(cupboard(), row, 0.018);                             // 76.4 cm inside: a pair
  assert.equal(two.length, 2); assert.deepEqual(two.map(l => l.side), ['left', 'right']);
  near(two[0].w, (0.764 - 3 * 0.002) / 2); near(two[0].x0, -0.382 + 0.002); near(two[1].x1, 0.382 - 0.002);
  near(two[0].y0, row.y0 + 0.002); near(two[0].h, row.h - 0.004);
  const narrow = cleanDesign({ ...cupboard(), size: { w: 0.5, d: 0.4, h: 0.9 } }), one = doorLeaves(narrow, solveRows(narrow, 0.018).rows[1], 0.018);
  assert.equal(one.length, 1); assert.equal(one[0].side, 'left'); near(one[0].w, 0.464 - 0.004);
  assert.equal(doorLeaves(narrow, { ...solveRows(narrow, 0.018).rows[1], hinge: 'right' }, 0.018)[0].side, 'right');
  assert.equal(doorLeaves(cupboard(), { ...row, doors: 1 }, 0.018).length, 1);
  // a board between the open row and the doors, as between any two rows that aren't both drawers
  assert.equal(lay.dividers.length, 1);
});

test('design: doors hang on hinges that fit them; the checks say what doesn’t', () => {
  assert.deepEqual(designChecks(cupboard(), boards).filter(c => c.level === 'error'), []);
  assert.ok(codes(cupboard([{ h: 0.25, fill: 'open' }, { h: '1fr', fill: 'door', doors: 1 }])).includes('door-wide'));
  assert.ok(codes(cleanDesign({ ...cupboard(), size: { w: 0.3, d: 0.4, h: 0.9 }, rows: [{ h: '1fr', fill: 'door', doors: 2 }] })).includes('door-narrow'));
  assert.ok(codes(cupboard([{ h: '1fr', fill: 'open' }, { h: 0.15, fill: 'door' }])).includes('door-short'));
  assert.ok(designChecks(cupboard(), { ...boards, t: 0.012 }).some(c => c.code === 'hinge-thick' && c.path === 'board/main'));
  assert.ok(codes(cleanDesign({ ...cupboard(), size: { w: 0.5, d: 0.5, h: 2.6 }, base: { type: 'none' }, rows: [{ h: '1fr', fill: 'door' }] })).includes('hinge-count'));
  assert.ok(codes(cupboard([{ h: 0.25, fill: 'open' }, { h: 0.3, fill: 'door', shelves: 3 }, { h: '1fr', fill: 'open' }])).includes('door-shelves'));
  // no knobs: the doors need push-to-open hinges; a piece with no drawers and no doors has nothing to open
  assert.ok(codes(cupboard(null, { pull: 'none' })).includes('no-pull'));
  assert.ok(!codes(cupboard(null, { pull: 'none', hinges: 'push' })).includes('no-pull'));
  assert.ok(!codes(cupboard([{ h: '1fr', fill: 'open' }], { pull: 'none' })).includes('no-pull'));
  const both = designChecks(cupboard([{ h: 0.15, fill: 'drawer' }, { h: '1fr', fill: 'door' }], { pull: 'none', runners: 'push' }), boards).find(c => c.code === 'no-pull');
  assert.match(both.msg, /^With no knobs the doors need push-to-open hinges/);
  // a hole in the side where a hinge's plate is screwed, and one well behind it
  const lay = solveRows(cupboard(), 0.018), y = lay.rows[1].y1 - 0.002 - 0.09;
  assert.ok(codes(cupboard(null, { holes: [{ on: 'left', u: 0.05, v: y, dia: 0.03 }] })).includes('hole-hinge'));
  assert.deepEqual(codes(cupboard(null, { holes: [{ on: 'left', u: 0.25, v: y, dia: 0.03 }] })), []);
});

test('design: a door row may open as a flap or folding doors; only a door row says so, never side, and a flap has no doors or hinge side', () => {
  const s = cleanDesign({ rows: [{ h: '1fr', fill: 'door', opens: 'down', doors: 2, hinge: 'right', shelves: 1 }, { h: '1fr', fill: 'door', opens: 'fold', doors: 2, hinge: 'right' },
    { h: '1fr', fill: 'open', opens: 'down' }, { h: '1fr', fill: 'door', opens: 'up' }, { h: '1fr', fill: 'door', opens: 'side', doors: 1 }] });
  assert.deepEqual(s.rows, [{ h: '1fr', fill: 'door', opens: 'down', shelves: 1 }, { h: '1fr', fill: 'door', opens: 'fold', doors: 2, hinge: 'right' },
    { h: '1fr', fill: 'open' }, { h: '1fr', fill: 'door' }, { h: '1fr', fill: 'door', doors: 1 }]);
  const { design, skipped } = applyDesignPatch(cupboard(), [{ op: 'add', path: '/rows/1/opens', value: 'down' }]);
  assert.equal(skipped, 0); assert.deepEqual(design.rows[1], { h: '1fr', fill: 'door', opens: 'down' });
  assert.deepEqual(applyDesignPatch(design, [{ op: 'remove', path: '/rows/1/opens' }]).design.rows[1], { h: '1fr', fill: 'door' });
});

test('design: a flap is one leaf across its row, hinged at its foot; a folding door two equal leaves, the first by its side', () => {
  const row = solveRows(cupboard(), 0.018).rows[1];
  const [flap, ...more] = doorLeaves(cupboard(), { ...row, opens: 'down' }, 0.018);
  assert.equal(more.length, 0); assert.equal(flap.side, 'bottom'); assert.equal(flap.pull, true);
  near(flap.w, 0.764 - 0.004); near(flap.x0, -0.382 + 0.002); near(flap.h, row.h - 0.004);
  const fold = doorLeaves(cupboard(), { ...row, opens: 'fold' }, 0.018);        // 76.4 cm inside: one folding door, hung on the left
  assert.deepEqual(fold.map(l => [l.side, l.fold, l.pull]), [['left', 0, false], ['left', 1, true]]);
  near(fold[0].w, (0.764 - 3 * 0.002) / 2); near(fold[1].x0 - fold[0].x1, 0.002); near(fold[1].x1, 0.382 - 0.002);
  assert.deepEqual(doorLeaves(cupboard(), { ...row, opens: 'fold', hinge: 'right' }, 0.018).map(l => l.fold), [1, 0]);
  // over 1.2 m inside: a pair, each folding to its own side
  const wide = cleanDesign({ ...cupboard(), size: { w: 1.4, d: 0.4, h: 0.9 } });
  assert.deepEqual(doorLeaves(wide, { ...solveRows(wide, 0.018).rows[1], opens: 'fold' }, 0.018).map(l => `${l.side} ${l.fold}`), ['left 0', 'left 1', 'right 1', 'right 0']);
});

test('design: a flap hangs on the row’s hinges and its stays hold it by its weight; folding leaves need room and hinges for both', () => {
  const desk = cupboard([{ h: 0.25, fill: 'open' }, { h: '1fr', fill: 'door', opens: 'down' }]);
  assert.deepEqual(designChecks(desk, boards).filter(c => c.level !== 'info'), []);
  // 82 cm high, ~5.6 kg of pine: more than a pair of stays holds; under their 30 cm, too short; a 36 × 30 cm flap, too light
  assert.ok(codes(cleanDesign({ ...desk, size: { w: 0.8, d: 0.4, h: 1.2 } })).includes('flap-heavy'));
  assert.ok(codes(cupboard([{ h: '1fr', fill: 'open' }, { h: 0.25, fill: 'door', opens: 'down' }])).includes('door-short'));
  assert.ok(codes(cleanDesign({ ...cupboard(), size: { w: 0.4, d: 0.4, h: 0.9 }, rows: [{ h: '1fr', fill: 'open' }, { h: 0.305, fill: 'door', opens: 'down' }] })).includes('flap-light'));
  assert.match(designChecks(desk, { ...boards, t: 0.012 }).find(c => c.code === 'hinge-thick').msg, /^These hinges take doors/);
  assert.ok(codes(cupboard([{ h: '1fr', fill: 'door', opens: 'down' }], { pull: 'none' })).includes('no-pull'), 'a flap with no knob needs a push latch');
  // folding doors: none of the side door's warnings at 76 cm; leaves too narrow, or too wide for one folding door
  assert.deepEqual(codes(cupboard([{ h: '1fr', fill: 'door', opens: 'fold' }])), []);
  assert.match(designChecks(cupboard([{ h: '1fr', fill: 'door', doors: 1 }]), boards).find(c => c.code === 'door-wide').msg, /or a folding door \(opens: fold\)/);
  assert.ok(codes(cleanDesign({ ...cupboard(), size: { w: 0.5, d: 0.4, h: 0.9 }, rows: [{ h: '1fr', fill: 'door', opens: 'fold', doors: 2 }] })).includes('door-narrow'));
  assert.ok(codes(cleanDesign({ ...cupboard(), size: { w: 1.4, d: 0.4, h: 0.9 }, rows: [{ h: '1fr', fill: 'door', opens: 'fold', doors: 1 }] })).includes('door-wide'));
  // 1.2 m wide, 1.96 m high, MDF: side-hung leaves of that size are on the chart; a folding door's first leaf carries two, and isn't
  const tall = (opens) => cleanDesign({ size: { w: 1.2, d: 0.4, h: 2 }, base: { type: 'none' }, pull: 'knob', rows: [{ h: '1fr', fill: 'door', doors: opens ? 1 : 2, ...(opens ? { opens } : {}) }] });
  assert.ok(!designChecks(tall(null), { ...boards, material: 'mdf' }).some(c => c.code === 'hinge-count'));
  assert.ok(designChecks(tall('fold'), { ...boards, material: 'mdf' }).some(c => c.code === 'hinge-count'));
});

test('design: a closed row keeps only its height: no doors, hinge side, shelves, opening or light behind a fixed front', () => {
  const s = cleanDesign({ rows: [{ h: 0.25, fill: 'closed', doors: 2, hinge: 'left', shelves: 2, opens: 'down', led: true }, { h: '1fr', fill: 'open' }] });
  assert.deepEqual(s.rows, [{ h: 0.25, fill: 'closed' }, { h: '1fr', fill: 'open' }]);
  assert.deepEqual(applyDesignPatch(s, [{ op: 'replace', path: '/rows/1/fill', value: 'closed' }]).design.rows[1], { h: '1fr', fill: 'closed' });
  // nothing to pull: a piece shut all round by fixed fronts needs no knob, and has nothing in it to bend under books
  const blind = cleanDesign({ size: { w: 1.2, d: 0.4, h: 0.9 }, base: { type: 'plinth', h: 0.07 }, pull: 'none', rows: [{ h: '1fr', fill: 'closed' }, { h: '1fr', fill: 'closed' }] });
  assert.deepEqual(designChecks(blind, boards).filter(c => c.level === 'error'), []);
  assert.ok(!codes(blind).includes('sag'), 'nobody reaches a shelf behind a fixed front');
  assert.ok(codes(cleanDesign({ ...blind, rows: [{ h: '1fr', fill: 'closed' }, { h: '1fr', fill: 'open' }] })).includes('sag'), 'an open row’s shelf does');
});

test('design: a piece that opens from its end is narrow and long: the least width for drawers passes, and it tips across its width', () => {
  const end = (w) => cleanDesign({ size: { w, d: 0.8, h: 0.95 }, base: { type: 'plinth', h: 0.07 }, runners: 'ball', pull: 'knob',
    rows: [{ h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'drawer' }] });
  const narrow = designChecks(end(0.2), boards).find(c => c.code === 'drawer-width');
  assert.match(narrow.msg, /their boxes would be [\d.]+ cm wide, and they need 15\.0 cm; make it at least ([\d.]+) cm wide\.$/);
  const least = Number(/at least ([\d.]+) cm wide\.$/.exec(narrow.msg)[1]) / 100;
  assert.ok(!codes(end(least)).includes('drawer-width'), `the width it names, ${least}, passes`);
  assert.ok(codes(end(least - 0.002)).includes('drawer-width'), 'and 2 mm less doesn’t (it names the least rounded up, at most 1.3 mm over)');
  // 95 cm high and 22 cm wide: it tips sideways, across its width, though it's 80 cm deep
  assert.match(designChecks(end(0.22), boards).find(c => c.code === 'tip').msg, /tall for its width/);
  assert.match(designChecks(cleanDesign({ ...end(0.8), size: { w: 0.8, d: 0.22, h: 0.95 } }), boards).find(c => c.code === 'tip').msg, /tall for its depth/);
  assert.ok(!codes(end(0.32)).includes('tip'), 'three times its width is under its height');
});

test('design: a lid is kept only as true, patched on and off, and goes back onto the piece; it needs parts Kobo has', () => {
  const chest = cleanDesign({ size: { w: 0.8, d: 0.23, h: 0.7 }, base: { type: 'plinth', h: 0.07 }, pull: 'knob', lid: true,
    rows: [{ h: 0.3, fill: 'closed' }, { h: '1fr', fill: 'open' }] });
  assert.equal(chest.lid, true);
  for (const lid of ['yes', 1, false, null]) assert.ok(!('lid' in cleanDesign({ ...chest, lid })), `${lid} is no lid`);
  assert.ok(!('lid' in night), 'a piece without one doesn’t say so');
  const on = applyDesignPatch(night, [{ op: 'add', path: '/lid', value: true }]);
  assert.equal(on.design.lid, true); assert.equal(on.skipped, 0);
  assert.ok(!('lid' in applyDesignPatch(chest, [{ op: 'remove', path: '/lid' }]).design), 'taken off: a fixed top again');
  const p = designToPiece({ ref: 'basic:night', kind: 'dresser', name: 'Bedside table', w: 0.45, d: 0.4, h: 0.5 }, chest);
  assert.equal(p.make.spec.lid, true); assert.equal(pieceDesign(p).lid, true);
  // this file's library is empty: no stay or piano hinge to hang it on, so the lid is the only thing said about it
  assert.deepEqual(designChecks(chest, boards).filter(c => /^lid/.test(c.code)).map(c => [c.level, c.code, c.path]), [['error', 'lid-parts', 'lid']]);
});

test('design: back onto a piece, its layout in make.spec and its kind from its rows', () => {
  const p = designToPiece({ ref: 'basic:night', kind: 'dresser', name: 'Bedside table', w: 0.45, d: 0.4, h: 0.5 }, { ...night, rows: [{ h: '1fr', fill: 'open' }] });
  assert.equal(p.kind, 'bookcase'); assert.equal(p.w, 0.8); assert.equal(p.ref, 'basic:night');
  assert.equal(p.make.runners, 'ball'); assert.deepEqual(p.make.spec.rows, [{ h: '1fr', fill: 'open' }]);
  assert.deepEqual(pieceDesign(p).rows, [{ h: '1fr', fill: 'open' }], 'read back as it was put');
});

/* The browser's loop (designAsk) through the real route (api.mjs) with a scripted model: a first answer that breaks a check, the
   check's words sent back, a second answer that fixes it. */
import { makeHandler } from '../lambda/api.mjs';
import { FakeDb } from '../dev/fake-db.mjs';
const loopWith = (answers) => {
  const seen = [], bodies = [];
  const h = makeHandler({ db: new FakeDb(), table: 't', presign: async () => ({}),
    llm: async (messages) => {
      seen.push(messages[1].content);
      const a = answers[Math.min(seen.length, answers.length) - 1];
      if (a instanceof Error) throw a;                // an answer that never comes (the route answers 502 and gives the credit back)
      return { text: JSON.stringify(a), model: 'scripted' };
    } });
  ctx.boardOf = () => null; ctx.boardList = () => [];
  ctx.S = { cloud: { design: { ask: async (body) => {
    bodies.push(JSON.parse(JSON.stringify(body)));
    const r = await h({ routeKey: 'POST /api/me/design', pathParameters: {}, body: JSON.stringify(body), requestContext: { authorizer: { jwt: { claims: { sub: 'ana', name: 'Ana' } } } } });
    if (r.statusCode !== 200) throw { status: r.statusCode, body: JSON.parse(r.body) };
    return JSON.parse(r.body);
  } } } };
  return { seen, bodies, ask: (text, design, mode = 'new', opts = {}) => vm.runInContext('designAsk', ctx)(text, design, { mode, ...opts }).then(r => JSON.parse(JSON.stringify(r))) };
};
const sixDrawers = Array.from({ length: 6 }, () => ({ h: '1fr', fill: 'drawer' }));
const threeDrawers = Array.from({ length: 3 }, () => ({ h: '1fr', fill: 'drawer' }));

test('designAsk: a check that fails goes back to the model, its fix is kept, and its assumptions replace the last round’s', async () => {
  const { seen, ask } = loopWith([
    { patch: [{ op: 'replace', path: '/size', value: { w: 0.8, d: 0.3, h: 0.4 } }, { op: 'replace', path: '/size/w', value: 0.8 },
      { op: 'replace', path: '/size/d', value: 0.3 }, { op: 'replace', path: '/size/h', value: 0.4 }, { op: 'replace', path: '/rows', value: sixDrawers }],
      name: 'Mesita', assumptions: ['80 × 30 × 40 as width × depth × height', 'Six drawers of about 5 cm'] },
    // the fix restates the whole request as the piece now is (design.mjs): "six drawers" is no longer true and mustn't be shown
    { patch: [{ op: 'replace', path: '/rows', value: threeDrawers }], assumptions: ['80 × 30 × 40 as width × depth × height', 'Three drawers fit; six didn’t'] },
  ]);
  const r = await ask('a nightstand 80 x 30 x 40 with six drawers', pieceDesign({ kind: 'dresser', w: 0.96, d: 0.5, h: 0.9 }));
  assert.equal(r.rounds, 2);
  assert.equal(seen.length, 2);
  assert.doesNotMatch(seen[0], /ERRORS/);
  assert.match(seen[1], /ERRORS from Kobo’s checks/);
  assert.match(seen[1], /"rows":\[(\{"h":"1fr","fill":"drawer"\},?){6}\]/);        // the fix starts from the design as it now is
  assert.deepEqual(r.design.size, { w: 0.8, d: 0.3, h: 0.4 });
  assert.equal(r.design.rows.length, 3);
  assert.equal(r.name, 'Mesita');
  assert.deepEqual(r.assumptions, ['Legs 6.0 cm tall: on Kobo’s cabinets they’re 15% of the height, at most 14.0 cm.',
    '80 × 30 × 40 as width × depth × height', 'Three drawers fit; six didn’t']);     // Kobo set the legs, and says so first
  assert.equal(r.askFirst, false);
  assert.equal(r.skipped, 0);                     // '/size' as a whole is merged into the size (DeepSeek's usual way, 2026-12-03 evals)
  assert.ok(!r.checks.some(c => c.level === 'error'));
  assert.equal(r.model, null);                    // the API keeps the model's name to its log
  assert.equal(r.credits.free, 49, 'the fix round carried the Send’s ask id, so the two rounds took one credit');
});

test('designAsk: a model that asks first draws nothing; the answers go back with the Send’s id, free, and then it draws', async () => {
  const start = pieceDesign({ kind: 'dresser', w: 0.96, d: 0.5, h: 0.9 });
  const { seen, ask } = loopWith([
    { ask_first: true, patch: [{ op: 'replace', path: '/size/w', value: 2 }],
      questions: [{ ask: 'How deep and how tall?', options: ['30 cm deep, 40 cm tall', '35 cm deep, 50 cm tall'], default: '35 cm deep, 50 cm tall' }] },
    { patch: [{ op: 'replace', path: '/size', value: { w: 0.8, d: 0.3, h: 0.4 } }, { op: 'replace', path: '/rows', value: threeDrawers }],
      assumptions: ['30 cm deep and 40 cm tall, as answered'] },
  ]);
  const asked = await ask('a nightstand 80 cm wide with three drawers', start);
  assert.equal(asked.askFirst, true);
  assert.deepEqual(asked.design, JSON.parse(JSON.stringify(start)), 'nothing applied');
  assert.deepEqual(asked.checks, []);
  assert.equal(asked.questions[0].ask, 'How deep and how tall?');
  assert.match(asked.ask, /^[0-9a-f]{16}$/);
  assert.equal(asked.credits.free, 49);
  const answers = [{ ask: 'How deep and how tall?', answer: '30 cm deep, 40 cm tall' }];
  const drawn = await ask('a nightstand 80 cm wide with three drawers', start, 'new', { answers, ask: asked.ask });
  assert.equal(drawn.askFirst, false);
  assert.match(seen[1], /ANSWERS to the questions you asked first/);
  assert.deepEqual(drawn.design.size, { w: 0.8, d: 0.3, h: 0.4 });
  assert.equal(drawn.design.base.h, 0.06, 'a new piece’s legs still follow its height on the round that draws it');
  assert.equal(drawn.credits.free, 49, 'answering cost nothing');
});

test('designAsk: a model that never fixes it stops after three rounds, with the failing checks', async () => {
  const { seen, ask } = loopWith([{ patch: [{ op: 'replace', path: '/rows', value: sixDrawers }, { op: 'replace', path: '/size/h', value: 0.4 }] }]);
  const r = await ask('six drawers', pieceDesign({ kind: 'dresser', w: 0.8, d: 0.3, h: 0.4 }), 'change');
  assert.equal(seen.length, 3);
  assert.equal(r.rounds, 3);
  assert.match(seen[0], /^THE DESIGN NOW/);
  assert.ok(r.checks.some(c => c.level === 'error'));
  assert.equal(r.credits.free, 49, 'three rounds, one credit');
});

test('designAsk: a new piece’s legs follow its height unless the model chose the base', async () => {
  const start = pieceDesign({ kind: 'dresser', w: 0.96, d: 0.5, h: 0.9 });          // Kobo's chest, on 13.5 cm legs
  const size = [{ op: 'replace', path: '/size', value: { w: 0.8, d: 0.3, h: 0.4 } }, { op: 'replace', path: '/rows', value: threeDrawers }];
  const said = ['Kept the existing 13.5 cm legs.', 'Three drawers with knobs.'];   // the model saw only the placeholder's legs
  const a = await loopWith([{ patch: size, assumptions: said }]).ask('a nightstand 80 x 30 x 40 with three drawers', start);
  near(a.design.base.h, 0.06);                                                     // 15% of 40 cm
  assert.ok(solveRows(a.design, 0.018).rows.every(r => r.h > 0.1), 'drawers about 10 cm, not the 7.6 cm the chest’s legs left');
  assert.deepEqual(a.assumptions, ['Legs 6.0 cm tall: on Kobo’s cabinets they’re 15% of the height, at most 14.0 cm.', 'Three drawers with knobs.'],
    'Kobo says what it did to the legs, and the model’s note about legs it never chose goes');
  const b = await loopWith([{ patch: [...size, { op: 'replace', path: '/size/h', value: 0.6 }, { op: 'replace', path: '/base/h', value: 0.12 }], assumptions: ['Legs 12 cm tall, as asked.'] }]).ask('on 12 cm legs', start);
  near(b.design.base.h, 0.12);
  assert.deepEqual(b.assumptions, ['Legs 12 cm tall, as asked.'], 'legs the model chose keep its words');
  const c = await loopWith([{ patch: size, assumptions: said }]).ask('lower it', start, 'change');      // a change keeps the legs it has
  near(c.design.base.h, start.base.h);
  assert.deepEqual(c.assumptions, said);
});

/* The space a piece is made for (Ask Kobo's stretch or space, Spaces' Make one to fit): designChecks' space-fit, and designAsk
   starting inside it, sending it, staying in the rounds it's given and keeping its draft when a fix doesn't come. */
const open4 = Array.from({ length: 4 }, () => ({ h: '1fr', fill: 'open' }));
const chest = () => pieceDesign({ kind: 'dresser', w: 0.96, d: 0.5, h: 0.9 });

test('designChecks: a piece bigger than its space is an error saying by how much each way, and what to make it', () => {
  const fit = (size, limit) => designChecks(cleanDesign({ ...night, size }), { ...boards, limit }).filter(c => c.code === 'space-fit');
  assert.deepEqual(fit({ w: 0.8, d: 0.3, h: 0.4 }, { w: 0.8, d: 0.3, h: 0.4 }), [], 'as big as its space fits');
  assert.deepEqual(fit({ w: 0.8, d: 0.3, h: 0.4 }, { w: 0.7996 }), [], 'under half a millimetre over is the same size');
  const [c, more] = fit({ w: 0.8, d: 0.3, h: 0.4 }, { w: 0.7, h: 0.35 });
  assert.equal(more, undefined, 'one error, every way it’s over');
  assert.equal(c.level, 'error'); assert.equal(c.path, 'size');
  assert.equal(c.msg, 'It’s 10.0 cm too wide and 5.0 cm too tall for its space: make it at most 70.0 cm wide and 35.0 cm high.');
  assert.deepEqual(fit({ w: 0.8, d: 0.3, h: 0.4 }, { d: 0.5 }), [], 'only the sizes the space has');
  assert.ok(!codes(night).includes('space-fit'), 'no space, no check');
});

test('designAsk with a space: a new piece starts inside it, the model is told it and the chat’s brief, and one that sticks out goes back', async () => {
  const { seen, ask } = loopWith([
    { patch: [{ op: 'replace', path: '/size/w', value: 0.45 }, { op: 'replace', path: '/size/h', value: 1.8 }, { op: 'replace', path: '/rows', value: open4 }], name: 'Alcove bookcase' },
    { patch: [{ op: 'replace', path: '/size/w', value: 0.4 }] },
  ]);
  const r = await ask('a bookcase for the alcove', chest(), 'new', { limit: { w: 0.4, d: 0.3, h: 2 }, brief: 'a bookcase as wide as the alcove' });
  assert.match(seen[0], /THE SPACE it goes in: at most 40 cm wide \(size\.w\), at most 30 cm deep \(size\.d\), at most 200 cm high \(size\.h\)\./);
  assert.match(seen[0], /"size":\{"w":0\.4,"d":0\.3,"h":0\.9\}/, 'the chest it starts from, cut down to the space');
  assert.match(seen[0], /FROM KOBO'S CHAT, what to make: a bookcase as wide as the alcove\. The chat has asked what it needed: draw it now/);
  assert.match(seen[1], /It’s 5\.0 cm too wide for its space: make it at most 40\.0 cm wide\./);
  assert.equal(r.rounds, 2);
  assert.deepEqual(r.design.size, { w: 0.4, d: 0.3, h: 1.8 });
  assert.deepEqual(r.checks.filter(c => c.level === 'error'), []);
  assert.equal(r.fixLost, false);
  assert.equal(r.credits.free, 49, 'its rounds took one credit');
  // changing a piece never cuts it down first: the model is told the space and the checks hold it there
  const { seen: seen2, ask: ask2 } = loopWith([{ patch: [] }]);
  const big = await ask2('one more shelf', chest(), 'change', { limit: { w: 0.4 } });
  assert.match(seen2[0], /"size":\{"w":0\.96,/);
  assert.ok(big.checks.some(c => c.code === 'space-fit'));
});

test('drawersNeed: the least depth any of Kobo’s runners take drawers at, as drawer-depth reckons it; a shallower space is sent with it', async () => {
  const need = vm.runInContext('drawersNeed', ctx)(night, boards);
  const at = (d, runners) => codes(cleanDesign({ ...night, size: { ...night.size, d }, runners }));
  assert.ok(Object.keys(RUNNERS).some(k => !at(need, k).includes('drawer-depth')), 'that deep, some runners take drawers');
  for (const k of Object.keys(RUNNERS)) assert.ok(at(need - 0.001, k).includes('drawer-depth'), `a millimetre less, not even ${k}`);
  const { seen, ask } = loopWith([{ ask_first: true, questions: [{ ask: 'Doors or open shelves instead?', options: ['Doors', 'Open shelves'], default: 'Doors' }] }]);
  const r = await ask('a chest of drawers for the hall', chest(), 'new', { limit: { w: 0.8, d: 0.2, h: 1.1 } });
  assert.equal(r.askFirst, true);
  assert.match(seen[0], new RegExp(`at most 20 cm deep \\(size\\.d\\), at most 110 cm high \\(size\\.h\\)\\. Too shallow for drawers: Kobo's shortest runners need a piece at least ${Math.round(need * 1000) / 10} cm deep\\.`));
  const { seen: deep, ask: ask2 } = loopWith([{ patch: [{ op: 'replace', path: '/rows', value: threeDrawers }] }]);
  await ask2('a chest of drawers', chest(), 'new', { limit: { d: 0.5 } });
  assert.doesNotMatch(deep[0], /Too shallow/, 'deep enough: nothing said');
});

test('designAsk: a space it never fits stops at the rounds it’s given; a fix that doesn’t come keeps the draft; a first answer that doesn’t, throws', async () => {
  const wide = { patch: [{ op: 'replace', path: '/size/w', value: 0.5 }, { op: 'replace', path: '/rows', value: open4 }] };
  let { seen, ask } = loopWith([wide, wide, wide]);
  let r = await ask('a bookcase', chest(), 'new', { limit: { w: 0.4 }, most: 2 });
  assert.equal(seen.length, 2, 'Ask Kobo gives it only what its message has left');
  assert.equal(r.rounds, 2);
  assert.ok(r.checks.some(c => c.code === 'space-fit' && c.level === 'error'));
  ({ seen, ask } = loopWith([wide, new Error('timeout')]));
  r = await ask('a bookcase', chest(), 'new', { limit: { w: 0.4 } });
  assert.equal(seen.length, 2);
  assert.equal(r.fixLost, true);
  assert.equal(r.design.size.w, 0.5, 'the draft that came is kept');
  assert.ok(r.checks.some(c => c.code === 'space-fit'), 'with what it fails');
  ({ ask } = loopWith([new Error('timeout')]));
  await assert.rejects(ask('a bookcase', chest(), 'new', { limit: { w: 0.4 } }), (e) => e.status === 502);
});

/* Held to what was asked, in Kobo's code (the owner, 26 December 2026, after fourteen real pieces were put to it). */
const put = (path, value) => ({ op: 'replace', path, value }), sized = (w, d, h, rows) => [put('/size', { w, d, h }), put('/rows', rows)];
const [sameLine, saidLengthsOk, sizeIn, designNotes, designGrown] = ['sameLine', '((words, v) => saidLengths(words)(v))', 'sizeIn', 'designNotes', 'designGrown'].map(D);

test('designAsk: the chest a new piece starts from is never the answer: it goes back, and one never drawn is thrown', async () => {
  const { seen, ask } = loopWith([{ patch: [put('/pull', 'none')], unsupported: ['It can’t lean'] }, { patch: sized(0.5, 0.3, 1.4, open4) }]);
  const r = await ask('a ladder shelf 50 x 30 x 140', chest());
  assert.match(seen[1], /still Kobo’s placeholder/); assert.equal(r.rounds, 2); assert.equal(r.design.rows.length, 4); assert.equal(r.design.size.w, 0.5);
  await assert.rejects(loopWith([{ patch: [] }]).ask('a ladder shelf 50 x 30 x 140', chest()), (e) => e.code === 'undrawn' && /couldn’t draw that one/.test(e.body.error));
  assert.equal((await loopWith([{ patch: [], assumptions: ['x'] }]).ask('leave it', chest(), 'change')).rounds, 1, 'a change may change nothing');
  // one that is the chest, asked for: written out, it stands
  assert.deepEqual((await loopWith([{ patch: sized(0.96, 0.5, 0.9, threeDrawers) }]).ask('a chest 96 x 50 x 90 with three drawers', chest())).design.size, { w: 0.96, d: 0.5, h: 0.9 });
  const half = loopWith([{ patch: [put('/size/w', 0.8), put('/rows', open4)] }, { patch: [put('/size/d', 0.3), put('/size/h', 1.2)] }]);
  assert.deepEqual((await half.ask('a bookcase 80 cm wide', chest())).design.size, { w: 0.8, d: 0.3, h: 1.2 }); assert.match(half.seen[1], /\/size\/d and \/size\/h/);
});

test('designAsk: heights that don’t fit are shared out, keeping the ones they gave; what only a higher piece takes is asked', async () => {
  const rows = [{ h: 0.4, fill: 'open' }, { h: 0.6, fill: 'door' }, { h: 0.5, fill: 'drawer' }];
  const r = await loopWith([{ patch: sized(0.8, 0.4, 1.2, rows) }]).ask('80 x 40 x 120 with an open space 40 cm high, a door and a drawer', chest());
  assert.equal(r.rounds, 1); near(solveRows(r.design, 0.018).rows[0].h, 0.4, 1e-6); assert.ok(designChecks(r.design, boards).every(c => c.level !== 'error'));
  const doors = Array.from({ length: 4 }, () => ({ h: '1fr', fill: 'door' })), tall = loopWith([{ patch: sized(0.8, 0.4, 0.7, doors) }]);
  const more = await tall.ask('80 x 40 x 70 with four cupboards one over the other', chest());
  assert.equal(more.askFirst, true); assert.match(more.questions[0].ask, /needs a piece .* high, not 70\.0 cm\. Make it higher\?/); assert.match(more.questions[0].options[1], /Keep the height/);
  const n = tall.seen.length, big = await tall.ask('80 x 40 x 70 with four cupboards one over the other', chest(), 'new', { answers: more.tried.answers, tried: more.tried, ask: more.ask });
  assert.equal(tall.seen.length, n, 'the piece it offered is the one drawn, with no more asked'); assert.ok(big.design.size.h > 0.7); assert.ok(big.checks.every(c => c.level !== 'error'));
});

test('designAsk: what it suggests is drawn before it’s offered: a size too small grows, and the first answer costs no more', async () => {
  const doors = Array.from({ length: 3 }, () => ({ h: '1fr', fill: 'door' })), q = { ask: 'What size (width × depth × height)?', options: ['80 × 40 × 50 cm', '90 × 40 × 45 cm', '80 × 40 × 160 cm'], default: '80 × 40 × 50 cm' };
  const { seen, ask } = loopWith([{ ask_first: true, patch: [], questions: [q] }, { patch: sized(0.8, 0.4, 0.5, doors) }]);
  const r = await ask('a toy cupboard with three doors, one over the other', chest());
  assert.equal(r.askFirst, true); const [size, ...others] = r.questions[0].options, h = sizeIn(size).h;
  assert.equal(r.questions[0].default, size); assert.ok(h > 0.6, size); assert.deepEqual(others, ['80 × 40 × 160 cm'], 'the one it can’t be is gone');
  const n = seen.length, d = await ask('a toy cupboard with three doors, one over the other', chest(), 'new', { answers: [{ ask: q.ask, answer: size }], tried: r.tried, ask: r.ask });
  assert.equal(seen.length, n); near(d.design.size.h, h); assert.ok(d.checks.every(c => c.level !== 'error'));
  // a trial that fails never stops the question
  const lost = await loopWith([{ ask_first: true, patch: [], questions: [q] }, new Error('gone')]).ask('a toy cupboard', chest()); assert.deepEqual([lost.askFirst, lost.questions[0].options.length, lost.tried || null], [true, 3, null]);
  // Ask Kobo tries nothing: its message has its own rounds
  const plain = loopWith([{ ask_first: true, patch: [], questions: [q] }]); await plain.ask('a toy cupboard', chest(), 'new', { trial: false }); assert.equal(plain.seen.length, 1);
});

test('designAsk: the colour comes back apart from the design; one the answer forgets goes back once, then it’s said', async () => {
  const size = sized(0.8, 0.4, 0.9, threeDrawers), white = [{ on: 'all', is: 'paint', colour: '#ffffff', name: 'white' }];
  const r = await loopWith([{ patch: size, finish: white, unsupported: ['Kobo can’t paint it white', 'An oak top on a white piece'] }]).ask('a white chest 80 x 40 x 90 with an oak top', chest());
  assert.deepEqual(r.finish, [{ on: 'all', is: 'paint', hex: '#ffffff', name: 'white' }]); assert.deepEqual(r.unsupported, ['An oak top on a white piece'], 'what the finish does isn’t called impossible; the top is');
  const late = loopWith([{ patch: size }, { patch: [], finish: white }]), b = await late.ask('a white chest 80 x 40 x 90', chest());
  assert.match(late.seen[1], /named a colour or a wood/); assert.equal(b.finish.length, 1); assert.equal(b.design.size.w, 0.8);
  const never = await loopWith([{ patch: size }, { patch: [] }]).ask('a white chest 80 x 40 x 90', chest()); assert.equal(never.rounds, 2); assert.match(never.unsupported[0], /The colour isn’t on it/);
  assert.equal((await loopWith([{ patch: size }]).ask('a chest 80 x 40 x 90', chest())).rounds, 1, 'no colour, no second round');
});

test('designNotes: a note the drawing contradicts goes, and Kobo says how the rows run', () => {
  const s = cleanDesign({ size: { w: 1.2, d: 0.4, h: 0.8 }, base: { type: 'legs', h: 0.12 }, rows: [{ h: '2fr', fill: 'open' }, { h: '1fr', fill: 'drawer' }], pull: 'knob' }), notes = (list, words = '') => designNotes(list, s, words, true);
  assert.deepEqual(notes(['The three drawers sit side by side in one row.']), ['Every row goes from side to side, so it has one drawer.']);
  for (const x of ['It has three drawers.', 'A hanging rail is fitted inside.', 'The LED strip is warm white.', 'The storage is reached from above.', 'Knobs are kept from the starting design.', 'The body is painted white.', 'Birch plywood, 18 mm.', 'The handles are steel.', 'The rows share the height equally.', 'The drawer is 45 cm tall.'])
    assert.deepEqual(notes([x]), [], x);
  for (const x of ['It has one drawer.', 'Knobs are used on the drawer.', 'The boards are pine, 18 mm.', '120 × 40 × 80 cm, as width × depth × height.', 'The legs are 12 cm high.', 'No handles.']) assert.deepEqual(notes([x]), [x], x);
  assert.deepEqual(notes(['The TV is 90 cm wide.'], 'for a TV 90 cm wide'), ['The TV is 90 cm wide.'], 'a length they gave');
});

test('the small helpers: a size in a suggestion, a length they said, the same thing said twice, the least height that fits', () => {
  assert.deepEqual(sizeIn('100 × 50 × 45 cm'), { w: 1, d: 0.5, h: 0.45 }); assert.equal(sizeIn('50 × 98 cm'), null); assert.equal(sizeIn('You choose'), null);
  assert.equal(saidLengthsOk('un hueco de 44 cm', 0.44), true); assert.equal(saidLengthsOk('un hueco de 44 cm', 0.45), false);
  assert.equal(sameLine('A black steel frame can’t be expressed; the box is made from boards.', 'A black steel frame cannot be expressed; the piece is a plain board box.'), true);
  assert.equal(sameLine('Hooks for the coats', 'A second colour on the top'), false);
  const low = cleanDesign({ ...chest(), size: { w: 0.8, d: 0.4, h: 0.4 }, rows: [{ h: '1fr', fill: 'door' }, { h: '1fr', fill: 'door' }] });
  assert.equal(designGrown(low, { h: 0.45 }), null, 'never past its space'); assert.ok(designGrown(low).size.h < 0.75);
});

test('designAsk: columns are told of when the words, the piece or the model’s own answer call for them, and said by Kobo', async () => {
  const cols = { patch: sized(1.2, 0.45, 0.75, [{ h: '1fr', fill: 'cells', cells: [{ w: '1fr', fill: 'drawer', drawers: 3 }, { w: '2fr', fill: 'open', shelves: 1 }] }]), assumptions: ['Every row goes from side to side.', 'The drawers are in the left column.'] };
  const said = loopWith([cols]), a = await said.ask('a sideboard 120 x 45 x 75, three drawers on the left and open on the right', chest());
  assert.equal(said.bodies[0].columns, true); assert.equal(a.rounds, 1); assert.deepEqual(a.checks.filter(c => c.level === 'error'), []);
  assert.deepEqual(a.assumptions.filter(x => /^From left to right|side to side|left column/.test(x)).slice(0, 1), ['From left to right: three drawers one above the other, then an open space with a shelf.']);
  // it wasn't told, saw it couldn't, and is asked again from the start, once
  const flat = { patch: sized(1.2, 0.45, 0.75, threeDrawers), unsupported: ['Two columns side by side can’t be made'] };
  const twice = loopWith([flat, cols]), b = await twice.ask('a sideboard 120 x 45 x 75', chest());
  assert.deepEqual(twice.bodies.map(x => !!x.columns), [false, true]); assert.equal(b.design.rows[0].cells.length, 2); assert.deepEqual(b.unsupported, []);
  const plain = loopWith([{ patch: sized(1.2, 0.45, 0.75, threeDrawers) }]); await plain.ask('a chest 120 x 45 x 75 with three drawers', chest()); assert.equal('columns' in plain.bodies[0], false);
});

test('a seat: held up, at a height, never a sealed box; and what goes on the shelves is what they said', async () => {
  const g = (n) => (typeof vm.runInContext(n, ctx) === 'function' ? D(n) : vm.runInContext(n, ctx)), plain = (x) => x;
  const hall = (over) => g('cleanDesign')({ size: { w: 0.9, d: 0.4, h: 1.8 }, base: { type: 'legs', h: 0.1 }, rows: [{ h: 0.3, fill: 'closed' }, { h: '1fr', fill: 'open', seat: true }, { h: 0.33, fill: 'open' }], fixed: [{ what: 'hooks', on: 'front', v: null, n: 4 }], ...over });
  const codes = (s, ...c) => plain(g('designChecks')(s, g('designCtx')(s, null, ...c)).map(x => x.code)), msg = (s, code, ...c) => (g('designChecks')(s, g('designCtx')(s, null, ...c)).find(x => x.code === code) || {}).msg;
  const s = hall(); assert.equal(s.rows[1].seat, true); assert.match(msg(s, 'seat-bend'), /Split the row under it into columns/); assert.ok(!codes(s).includes('sealed'), 'its hooks are on the closed front');
  const two = hall({ rows: [{ h: 0.3, fill: 'closed' }, { h: '1fr', fill: 'open', seat: true }, { h: 0.33, fill: 'cells', cells: [{ w: '1fr', fill: 'open' }, { w: '1fr', fill: 'open' }] }] }); assert.deepEqual(codes(two).filter(c => /seat|sealed/.test(c)), []);
  assert.ok(codes(hall({ rows: [{ h: '1fr', fill: 'open', seat: true }, { h: 0.8, fill: 'open' }] })).includes('seat-height'));
  const box = hall({ fixed: [], rows: [{ h: '1fr', fill: 'open' }, { h: 0.4, fill: 'closed' }] }); assert.match(msg(box, 'sealed'), /^Row 2 is shut for good/); assert.ok(!codes(hall({ fixed: [], lid: true, size: { w: 0.8, d: 0.45, h: 0.5 }, rows: [{ h: '1fr', fill: 'closed' }] })).includes('sealed'));
  const wide = hall({ fixed: [], size: { w: 1.2, d: 0.35, h: 0.9 }, rows: [{ h: '1fr', fill: 'open' }, { h: '1fr', fill: 'open' }] });
  assert.match(msg(wide, 'sag'), /bend under books or anything as heavy/); assert.deepEqual(['zapatero', 'a kitchen island', 'a bookcase for the kitchen', 'something'].map(w => g('useSaid')(w)), ['clothes', 'dishes', 'books', 'books']);
  assert.ok(!codes(hall({ fixed: [], size: { w: 0.8, d: 0.35, h: 0.9 }, rows: [{ h: '1fr', fill: 'open' }, { h: '1fr', fill: 'open' }] }), 'clothes').includes('sag'));
  assert.deepEqual([['a storage bench', true], ['a TV bench', false], ['un banco zapatero', true]].map(([w, is]) => g('SIT_SAID').test(w) === is), [true, true, true]);
  assert.deepEqual([g('cantOnce')('El espejo no se puede hacer', ['No mirror']), g('cantOnce')('No metal frame', ['No mirror'])], [false, true]);
  // the seat goes where they said, whatever the model's sums came to
  const high = hall({ rows: [{ h: 0.3, fill: 'closed' }, { h: '1fr', fill: 'open', seat: true }, { h: 0.35, fill: 'open' }, { h: 0.35, fill: 'open' }] }), seatAt = (d) => solveRows(d, 0.018).rows.find(r => r.seat).y0;
  assert.ok(seatAt(high) > 0.7); assert.deepEqual(g('seatRows')(s, 'a bench').rows[2].fill, 'cells', 'a board under its middle'); near(seatAt(g('seatRows')(high, 'un banco a 45 cm, 180 cm de alto')), 0.45, 0.002); near(seatAt(g('seatRows')(high, 'with a bench 48 cm high')), 0.48, 0.002);
  assert.equal(g('seatRows')(high, 'a bench').rows.length, 4, 'two shelves of shoes stay two'); assert.equal(g('seatRows')(hall({ rows: [...high.rows, { h: 0.35, fill: 'open' }] }), 'a bench').rows.length, 4, 'alike ones too low for shoes become fewer'); assert.deepEqual(g('seatRows')(two, 'a bench'), two);
  // a sealed box goes back once, unless they want it shut
  const size = [{ op: 'replace', path: '/size', value: { w: 0.8, d: 0.4, h: 0.9 } }, { op: 'replace', path: '/rows', value: [{ h: '1fr', fill: 'open' }, { h: '1fr', fill: 'closed' }] }];
  const a = loopWith([{ patch: size }, { patch: [{ op: 'replace', path: '/rows/1', value: { h: '1fr', fill: 'door' } }] }]), r = await a.ask('80 x 40 x 90 with hidden storage', chest()); assert.deepEqual([r.rounds, r.design.rows[1].fill], [2, 'door']);
  const E = D('designChecks'); const big = g('cleanDesign')({ size: { w: 1, d: 0.6, h: 0.45 }, base: { type: 'legs', h: 0.1 }, rows: [{ h: '1fr', fill: 'closed' }, { h: '1fr', fill: 'open' }], lid: true });
  if (E(big, boards).some(c => c.code === 'lid-stays')) { const l = await loopWith([{ patch: [{ op: 'replace', path: '/size', value: big.size }, { op: 'replace', path: '/rows', value: big.rows }, { op: 'add', path: '/lid', value: true }], assumptions: ['The lid lifts.'] }]).ask('a coffee table 100 x 60 x 45 with hidden storage', chest()); assert.equal(l.design.lid || false, false); assert.equal(l.design.rows[0].fill, 'drawer'); assert.match(l.unsupported[0], /opens with a drawer instead/); }
  const b = await loopWith([{ patch: size }]).ask('80 x 40 x 90, the bottom has a fixed front', chest()); assert.equal(b.rounds, 1);
});
test('designAsk: a colour called impossible goes back; one only on a part Kobo can’t colour alone doesn’t', async () => {
  const size = sized(0.8, 0.4, 0.9, threeDrawers), white = [{ on: 'all', is: 'paint', colour: '#ffffff', name: 'blanco' }];
  const a = await loopWith([{ patch: size, unsupported: ['El color blanco no se puede aplicar', 'La tapa de roble'] }, { patch: [], finish: white }]).ask('una cómoda blanca de 80 x 40 x 90 con la tapa de roble', chest());
  assert.deepEqual([a.finish.length, a.unsupported, a.rounds], [1, ['La tapa de roble'], 2]);
  const b = await loopWith([{ patch: size, unsupported: ['A black steel frame'] }]).ask('80 x 40 x 90 with three drawers on a black steel frame', chest()); assert.deepEqual([b.rounds, b.finish.length, b.unsupported.length], [1, 0, 1]); assert.match(b.unsupported[0], /^A metal frame on this one/);
  const named = [{ ...white[0], name: 'white' }], two = await loopWith([{ patch: size, finish: named }, { patch: [] }]).ask('a white chest 80 x 40 x 90 with a walnut trim', chest()); assert.match(two.unsupported.join(' '), /You also said “walnut”/, 'one colour of two on nothing is said');
  const top = await loopWith([{ patch: size, finish: [...named, { on: 'top', is: 'wood', colour: '#c09060', name: 'oak' }], unsupported: ['An oak top isn’t possible'] }]).ask('a white chest 80 x 40 x 90 with an oak top', chest()); assert.deepEqual(top.unsupported, []);
  const c = await loopWith([{ patch: size, finish: white, assumptions: ['The rest has no finish.'], unsupported: ['Solid oak isn’t available'] }]).ask('a white chest 80 x 40 x 90', chest()); assert.deepEqual([c.assumptions.some(x => /finish/.test(x)), c.unsupported], [false, []]);
});

test('designAsk: a “tapa de madera” is the top board, a “tapa que se levanta” a lid', async () => {
  const lidded = { patch: [...sized(0.9, 0.5, 0.6, [{ h: 0.12, fill: 'closed' }, { h: '1fr', fill: 'drawer' }]), { op: 'add', path: '/lid', value: true }] };
  const top = loopWith([lidded, { patch: [] }]), a = await top.ask('un mueble de 90 x 50 x 60 con la tapa de madera', chest()); assert.equal(!!a.design.lid, false); assert.match(top.seen[1], /top board/);
  const b = await loopWith([lidded, { patch: [] }]).ask('un mueble de 90 x 50 x 60 con una tapa de madera que se levanta', chest()); assert.equal(b.design.lid, true);
});

test('designAsk: what it couldn’t make doesn’t say it drew things beside each other, and a raised piece’s notes drop the old height', async () => {
  const r = await loopWith([{ patch: sized(1.2, 0.4, 0.75, threeDrawers), unsupported: ['Six drawers can’t be expressed; the design makes three rows of two drawers side by side.', 'A towel rail can’t be added; hooks neither.'] }]).ask('six drawers, 120 x 40 x 75', chest());
  assert.deepEqual(r.unsupported, ['Six drawers can’t be expressed.', 'A towel rail can’t be added; hooks neither.']);
  const tight = { patch: sized(0.8, 0.4, 0.4, [...threeDrawers, { h: '1fr', fill: 'drawer' }]), assumptions: ['The piece is 40 cm high as stated.', 'The fronts are flat.'] };
  const up = await loopWith([tight, { patch: [] }, { patch: [] }]).ask('four drawers, 80 wide, 45 deep and 40 high', chest());
  assert.equal(up.askFirst, true); assert.deepEqual(up.tried.result.assumptions.filter(x => /40 cm|flat/.test(x)), ['The fronts are flat.']);
});

test('a desk: room for knees goes down to the floor, and what is beside it stands on the floor too', () => {
  const at = (rows, size = { w: 1.2, d: 0.55, h: 0.75 }) => D('cleanDesign')({ size, base: { type: 'legs', h: 0.1 }, rows });
  const knee = { w: '1fr', fill: 'open', knee: true }, box = { w: 0.35, fill: 'drawer', drawers: 3 }, floors = (s) => D('bottomBoards')(s, D('solveRows')(s, 0.018), 0.018);
  const right = at([{ h: '1fr', fill: 'cells', cells: [knee, box] }]), both = at([{ h: '1fr', fill: 'cells', cells: [box, knee, { ...box, fill: 'door' }] }], { w: 1.5, d: 0.6, h: 0.75 });
  assert.equal(right.base.type, 'none');
  assert.deepEqual((floors(right)).map(b => [b.key, b.left, b.right]), [['bottom', 'div:r1:0', 'side-r']]);
  assert.deepEqual((floors(both)).map(b => [b.key, b.left, b.right]), [['bottom', 'side-l', 'div:r1:0'], ['bottom:1', 'div:r1:1', 'side-r']]);
  assert.equal((floors(at([{ h: '1fr', fill: 'open', knee: true }]))).length, 0);
  for (const b of D('columnBoards')(both, D('solveRows')(both, 0.018))) assert.equal(b.y0, 0);
  // only the last row has it, and never with a shelf in it
  const over = at([{ h: '1fr', fill: 'open', knee: true }, { h: '1fr', fill: 'open', knee: true, led: true }]);
  assert.deepEqual((over.rows).map(r => !!r.knee), [false, true]);
  assert.ok(!over.rows[1].led);
  const low = at([{ h: 0.2, fill: 'drawer' }, { h: '1fr', fill: 'cells', cells: [knee, box] }]);
  assert.ok(D('designChecks')(low, boards).some(c => c.code === 'knee' && c.level === 'warn'));
  assert.ok(!D('designChecks')(right, boards).some(c => c.code === 'knee'));
});

test('what Kobo does not make is said once, with nothing made up when no catalogue is there', () => {
  const s = D('cleanDesign')({ size: { w: 0.7, d: 0.35, h: 1.5 }, rows: [{ h: '1fr', fill: 'open' }] }), f = (w, u = []) => [...D('notKobo')(w, u, s)].filter(x => !/^The catalogue has/.test(x));
  assert.equal(f('Estantería de metal y madera').length, 1);
  assert.deepEqual(f('A steel shelf', ['Metal can\u2019t be used.']), ['Metal can\u2019t be used.']);
  for (const w of ['A pine shelf with metal handles', 'A wardrobe with a metal hanging rail', 'handles in black metal', 'A bookcase, no metal']) assert.equal(f(w).length, 0, w);
  assert.equal(f('Zapatero con tres compartimentos abatibles').length, 1);
  assert.equal(f('Zapatero con tres puertas').length, 0);
});

test('Kobo puts right itself: rows written from the floor up, more hooks than fit, a board across the space for your knees', () => {
  const up = D('seatUpright'), hooks = D('hooksFit'), knee = D('kneeDown'), clean = D('cleanDesign'), open = { fill: 'open' };
  const hall = clean({ size: { w: 0.85, d: 0.3, h: 1.8 }, base: { type: 'legs', h: 0.1 }, rows: [{ h: 0.35, fill: 'open' }, { h: '1fr', fill: 'open', seat: true }, { h: 0.3, fill: 'closed' }], fixed: [{ what: 'hooks', on: 'front', v: null, n: 9 }] });
  const stood = up(hall);
  assert.equal(stood.rows.map(r => r.fill).join(), 'closed,open,open'); assert.equal(stood.rows[1].seat, true); assert.deepEqual(up(stood), stood, 'right as it is, it stays');
  const h = hooks(stood); assert.equal(h.s.fixed[0].n, 8); assert.match(h.said, /^9 coat hooks in a line: 8 fit there/); assert.equal(hooks(h.s).said, undefined);
  const desk = clean({ size: { w: 1.2, d: 0.55, h: 0.75 }, base: { type: 'none' }, rows: [{ h: '1fr', fill: 'cells', cells: [{ w: 0.35, ...open }, { w: '2fr', ...open }, { w: 0.25, ...open }] }, { h: '1fr', fill: 'cells', cells: [{ w: 0.35, fill: 'drawer', drawers: 2 }, { w: '2fr', ...open, knee: true }, { w: 0.25, ...open }] }] });
  const k = knee(desk, 'a desk with a keyboard tray');
  assert.equal(k.s.rows.length, 1); assert.equal(k.s.rows[0].cells[1].knee, true); assert.equal(k.s.rows[0].cells[1].tray, true); assert.match(k.said, /drawers fill it/);
  assert.deepEqual(knee(k.s, '').s, k.s); assert.ok(!knee(desk, 'a desk').s.rows[0].cells[1].tray);
  const pulls = D('pullsRight'), bare = clean({ size: { w: 0.8, d: 0.45, h: 0.8 }, base: { type: 'legs', h: 0.1 }, pull: 'none', rows: [{ h: '1fr', fill: 'drawer' }] });
  assert.equal(pulls(bare, 'a white chest').s.pull, 'knob'); assert.equal(pulls(bare, 'una cómoda sin tiradores').s.runners, 'push'); assert.equal(pulls(bare, 'flat fronts with no handles').s.pull, 'none');
  assert.equal(up(clean({ ...hall, rows: [{ h: 0.3, fill: 'closed' }, { h: '1fr', fill: 'open', seat: true }, { h: 0.15, fill: 'open' }, { h: 0.1, fill: 'closed' }] })).rows.length, 3, 'a sealed strip at the bottom goes');
  const notes = D('designNotes'), wall = clean({ size: { w: 0.4, d: 0.35, h: 0.18 }, base: { type: 'wall', h: 0.32 }, rows: [{ h: '1fr', fill: 'drawer' }] });
  assert.deepEqual(notes(['It hangs with its underside 0.5 m above the floor.', 'Its underside is 32 cm above the floor.'], wall, '', true), ['Its underside is 32 cm above the floor.']);
  assert.deepEqual(notes(['The open space above the two drawers is one compartment.'], k.s, '', true).filter(x => /one compartment/.test(x)), []);
  const other = D('askedElse'), two = (a, b) => clean({ size: { w: 1.2, d: 0.6, h: 2 }, base: { type: 'none' }, rows: [{ h: '1fr', fill: 'cells', cells: [{ w: '1fr', ...a }, { w: '1fr', ...b }] }] });
  assert.match(other(two({ fill: 'door' }, open), 'a unit with a flap on one side')[0], /^A flap beside something else/);
  assert.match(other(two({ fill: 'door' }, { fill: 'door', shelves: 3 }), 'four shelves behind another door')[0], /^4 shelves in one place/);
  assert.deepEqual([other(two({ fill: 'door' }, { fill: 'door', shelves: 3 }), 'three shelves behind a door'), other(clean({ rows: [{ h: '1fr', fill: 'door', opens: 'down' }] }), 'a flap')], [[], []]);
});
