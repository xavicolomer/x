/* A back that doesn't come out of one sheet (docs/CATALOG.md, "A back in pieces"): where its pieces meet, that a board is behind every
   joint, and how it's made. A back that does is cut, listed and pinned on as it always was. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { logic } from './logic-vm.mjs';

const L = logic({ shapes: THREE });
L.shops();
const G = L.get, plain = (v) => JSON.parse(JSON.stringify(v));
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
const design = (w, d, h, rows, more = {}) => G('cleanDesign')({ size: { w, d, h }, base: { type: 'plinth', h: 0.08 }, rows, ...more });
const piece = (s, make = {}) => G('designToPiece')({ id: 'x', ref: 'basic:wardrobe', kind: 'wardrobe', name: 'Wardrobe', w: 1, d: 0.3, h: 0.3, color: '#ffffff', make }, s);
const codes = (s) => plain(G('designChecks')(s, G('designCtx')(s)).filter(c => c.level === 'error').map(c => c.code));
const panels = (s) => { const c = G('designCtx')(s); return G('backPanels')(s, G('solveRows')(s, c.t), c.t, c.backSheet); };
const open = (n = 0, w = '1fr') => ({ w, fill: 'open', ...(n ? { shelves: n } : { rail: true }) }), row = (h, ...cells) => ({ h, fill: 'cells', cells });
const slid = () => design(2, 0.6, 2.1, [{ ...row('1fr', open(), open(3)), opens: 'slide' }]);
const over = () => design(1.6, 0.6, 2.2, [row('1fr', open(), open(3)), { h: 0.25, fill: 'drawer' }]);
const shelves = () => design(2.2, 0.35, 2, Array.from({ length: 5 }, () => ({ h: '1fr', fill: 'open' })));
const three = () => design(2.4, 0.6, 2.2, [row(0.35, open(1), open(1), open(1)), row('1fr', open(), open(3), open())]);
const uneven = () => design(1.7, 0.6, 2.2, [row('1fr', open(0, 0.5), open(3)), row('1fr', open(2), open(2, 0.5))]);
const lit = () => design(1.8, 0.4, 2, [{ h: '1fr', fill: 'open', led: true }, row('1fr', open(1), open(1))], { holes: [{ on: 'back', u: 0.3, v: 0.4, dia: 0.06 }, { on: 'back', u: 1.5, v: 1.7, dia: 0.06 }] });
const all = () => [['sliding', slid(), 2], ['a drawer across the foot', over(), 3], ['shelves across', shelves(), 2], ['three columns', three(), 3], ['columns that don’t line up', uneven(), 2], ['a light and holes', lit(), 2]];

test('one piece whenever a sheet is big enough, and then nothing changes', () => {
  for (const s of [design(1.2, 0.6, 2.1, [row('1fr', open(), open(3))]), design(2.4, 0.4, 1.2, [row('1fr', open(1), open(1))])]) {
    assert.equal(panels(s).length, 1);
    const kit = G('cabinetKit')(piece(s)), b = kit.partList.filter(x => x.letter[0] === 'D'), col = kit.partList.find(x => /^div:/.test(x.key));
    assert.deepEqual(plain(b.map(x => [x.key, x.letter])), [['back', 'D']]); assert.equal(b[0].at, undefined);
    near(col.frame.len, s.size.d - 0.003 - 0.01); assert.ok(kit.steps.some(x => /then pin the back D on, a pin every/.test(x.text)));
  }
});

test('in pieces: they cover the back exactly, each comes out of a sheet, and a board is behind every joint', () => {
  for (const [name, s, n] of all()) {
    assert.deepEqual(codes(s), [], name);
    const c = G('designCtx')(s), lay = G('solveRows')(s, c.t), q = panels(s), { w, d, h } = s.size, kit = G('cabinetKit')(piece(s));
    assert.equal(q.length, n, name);
    near(q.reduce((a, p) => a + (p.x1 - p.x0) * (p.y1 - p.y0), 0), w * (h - c.t - lay.baseH), 1e-6);
    for (const p of q) { const [a, b] = [p.x1 - p.x0, p.y1 - p.y0].sort((x, y) => y - x); assert.ok(a <= 2.44 + 1e-9 && b <= 1.22 + 1e-9, `${name}: ${a} × ${b}`); }
    // every edge inside the back, sampled along: a board lies 6 mm or more under each side of it and reaches the back (but where a
    // shelf crosses a joint that runs down, that shelf does)
    const boxes = kit.pieces.filter(p => p.key && /^(shelf|div):/.test(p.key)).map(p => ({ c: p.frame.c, s: p.frame.s })), zb = -d / 2 + c.tb;
    const held = (x, y) => boxes.some(b => Math.abs(x - b.c[0]) <= b.s[0] / 2 + 1e-9 && Math.abs(y - b.c[1]) <= b.s[1] / 2 + 1e-9 && Math.abs(b.c[2] - b.s[2] / 2 - zb) < 1e-6);
    const ends = c.t + 1e-6;
    for (const p of q) {
      if (p.x0 > -w / 2 + 1e-6) for (let y = p.y0 + ends; y < p.y1 - 1e-6; y += 0.01) for (const e of [-0.006, 0.006]) assert.ok(held(p.x0 + e, y), `${name}: nothing behind ${p.x0}, ${y}`);
      if (p.y0 > lay.baseH + 1e-6) for (let x = Math.max(p.x0, -w / 2 + ends); x < Math.min(p.x1, w / 2 - ends); x += 0.01) for (const e of [-0.006, 0.006]) assert.ok(held(x, p.y0 + e), `${name}: nothing behind ${x}, ${p.y0}`);
    }
  }
});

test('how it’s made: its pieces are cut from the sheets, drawn, lettered by size and pinned along their joints', () => {
  for (const [name, s] of all()) {
    const kit = G('cabinetKit')(piece(s)), q = panels(s), mine = kit.partList.filter(p => /^back/.test(p.key));
    assert.deepEqual(plain(mine.map(p => p.key)), plain(q.map((_, i) => (i ? `back:${i}` : 'back'))), name);
    const size = (p) => `${p.frame.len.toFixed(4)}|${p.frame.wid.toFixed(4)}`, by = new Map(mine.map(p => [p.letter, size(p)]));
    for (const p of mine) { assert.equal(by.get(p.letter), size(p), `${name}: a letter is one size`); near(p.frame.len * 1000, Math.round(p.frame.len * 1000), 0.01); assert.ok(p.at, name); }
    assert.equal(new Set(mine.map(p => p.at)).size, mine.length, `${name}: each says where it goes`);
    assert.equal(new Set(by.values()).size, by.size, `${name}: and a size one letter`);
    const cuts = kit.stock.thin.flatMap(x => x.cuts).filter(x => /^D/.test(x.letter)); assert.equal(cuts.length, q.length);
    for (const x of kit.stock.thin) for (const u of x.cuts) assert.ok(u.x + u.w <= 2.44 + 1e-6 && u.y + u.h <= 1.22 + 1e-6);
    const step = kit.steps.find(x => /pieces of the back meet/.test(x.text)); assert.ok(step, name);
    for (const p of mine) assert.match(step.text, new RegExp(`\\b${p.letter}\\b`));
    for (const m of step.text.match(/meet on \((.*?)\)/)[1].split(' and ')) assert.ok(kit.partList.some(p => p.letter === m), `${name}: ${m}`);
    const draws = G('partDrawings')(kit).filter(p => /^back/.test(p.key)); assert.equal(draws.reduce((a, p) => a + p.count, 0), q.length);
    for (const p of draws) assert.equal(/, (?:top|bottom|left|right|middle)/.test(p.label), p.count === 1, p.label);
  }
  const lights = G('cabinetKit')(piece(lit())).partList.filter(p => /^back/.test(p.key));
  assert.deepEqual(plain(lights.map(p => p.holes.map(o => o.kind).sort())), [['cable', 'hole'], ['hole']], 'each hole in the piece it falls in');
  for (const p of lights) for (const o of p.holes) assert.ok(o.u - o.dia / 2 > 0 && o.u + o.dia / 2 < p.frame.len && o.v - o.dia / 2 > 0 && o.v + o.dia / 2 < p.frame.wid);
});

test('what can’t be joined says what to add, and a piece that hangs never joins behind its rail', () => {
  const bare = design(2, 0.6, 2.1, [{ h: '1fr', fill: 'open', rail: true }]);
  assert.ok(codes(bare).includes('sheet-back')); assert.equal(panels(bare), null);
  assert.match(G('designChecks')(bare, G('designCtx')(bare)).find(c => c.code === 'sheet-back').msg, /Keep the size, and split the rows into the same columns/);
  const wall = design(1.5, 0.3, 1.4, [row('1fr', open(1), open(1))], { base: { type: 'wall', h: 0.6 } });
  assert.equal(panels(wall), null);
  const two = design(1.5, 0.3, 1.4, [row('1fr', open(1), open(1)), row('1fr', open(1), open(1))], { base: { type: 'wall', h: 0.6 } }), q = panels(two); assert.equal(q.length, 2); near(q[0].x1 - q[0].x0, 1.5);
  const kit = G('cabinetKit')(piece(two)); assert.ok(kit.partList.find(p => p.key === 'back').holes.some(o => o.kind === 'wall')); assert.ok(!kit.partList.find(p => p.key === 'back:1').holes.some(o => o.kind === 'wall'));
});

test('Describe it says why there’s a board they didn’t ask for', () => {
  const said = G('backSaid');
  assert.equal(said(design(1.2, 0.6, 2.1, [row('1fr', open(), open(3))])), null);
  assert.match(said(slid()), /^The back is cut in 2 pieces, .* meet on the board between the columns, so it can’t do without it\.$/);
  assert.match(said(shelves()), /meet on a shelf right across, so/); assert.match(said(over()), /cut in 3 pieces, .* columns and a shelf right across, so it can’t do without them/);
});

test('a chest stretched past one sheet: its drawers go in two columns, and what no sheet can give is said', () => {
  const at = (id, w, h) => G('cabinetKit')({ ...plain(G('BASICS').find(b => b.id === id)), w, h }), backs = (k) => k.partList.filter(x => x.letter[0] === 'D').length;
  for (const id of ['dresser', 'night']) {
    for (const [w, h] of [[0.8, 0.8], [1.2, 2], [2, 1.2]]) { const k = at(id, w, h); assert.equal(k.design.rows[0].fill, 'drawer'); assert.equal(backs(k), 1); assert.equal(k.cannot.length, 0); }
    for (const [w, h] of [[1.3, 1.5], [1.5, 2], [2.4, 2.4]]) {
      const k = at(id, w, h); assert.deepEqual(plain(k.design.rows[0].cells.map(c => c.fill)), ['drawer', 'drawer']);
      assert.equal(backs(k), 2, `${id} ${w} × ${h}`); assert.equal(k.cannot.length, 0); assert.deepEqual(codes(k.design), []);
    }
  }
  // wider than a sheet is long: no top comes out of one
  assert.match(at('dresser', 3, 2).cannot.join(), /bigger than a .* sheet/);
  // a design of someone's own, stretched, keeps its rows and says what's wrong
  const own = piece(design(1.2, 0.5, 2, [{ h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'drawer' }])), k = G('cabinetKit')({ ...own, w: 1.5 });
  assert.equal(k.cannot.length, 1); assert.match(k.cannot[0], /no board is in the right place/);
});
