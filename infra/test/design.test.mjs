// src/design.js, the shape a described piece is kept in and the checks it goes through, loaded on its own (it shares the app's one
// scope, so it's run in a context with the few names it uses from the rest: RUNNERS, cleanMake and the units).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = (f) => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8');
// the app's own runners (app-data.js), cut out of it as the evals do
const appData = src('app-data.js'), { RUNNERS, HINGES } = new Function(`${appData.slice(appData.indexOf('const RUNNERS = {'), appData.indexOf('const runnerOf'))} return { RUNNERS, HINGES };`)();
const ctx = vm.createContext({ RUNNERS, HINGES, cleanMake: (m) => m, uLen: (m) => `${(m * 100).toFixed(1)} cm`, uMm: (m) => `${Math.round(m * 1000)} mm` });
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
  const seen = [];
  const h = makeHandler({ db: new FakeDb(), table: 't', presign: async () => ({}),
    llm: async (messages) => {
      seen.push(messages[1].content);
      const a = answers[Math.min(seen.length, answers.length) - 1];
      if (a instanceof Error) throw a;                // an answer that never comes (the route answers 502 and gives the credit back)
      return { text: JSON.stringify(a), model: 'scripted' };
    } });
  ctx.boardOf = () => null; ctx.boardList = () => [];
  ctx.S = { cloud: { design: { ask: async (body) => {
    const r = await h({ routeKey: 'POST /api/me/design', pathParameters: {}, body: JSON.stringify(body), requestContext: { authorizer: { jwt: { claims: { sub: 'ana', name: 'Ana' } } } } });
    if (r.statusCode !== 200) throw { status: r.statusCode, body: JSON.parse(r.body) };
    return JSON.parse(r.body);
  } } } };
  return { seen, ask: (text, design, mode = 'new', opts = {}) => vm.runInContext('designAsk', ctx)(text, design, { mode, ...opts }).then(r => JSON.parse(JSON.stringify(r))) };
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
  const b = await loopWith([{ patch: [...size, { op: 'replace', path: '/base/h', value: 0.12 }], assumptions: ['Legs 12 cm tall, as asked.'] }]).ask('on 12 cm legs', start);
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
  const { seen: deep, ask: ask2 } = loopWith([{ patch: [] }]);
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
