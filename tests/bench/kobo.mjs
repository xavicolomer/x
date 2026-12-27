/* Kobo's own builder in Node, with three's real shapes: what the bench takes a design apart with, so a result can be scored and drawn
   with no browser. infra/test/logic-vm.mjs loads the app's logic with a stand-in for THREE; here three's real maths and geometry take
   its place, and the rest (renderers, lights) stays the stand-in. */
import * as three from 'three';
import { logic } from '../../infra/test/logic-vm.mjs';

const REAL = /Geometry$|Attribute$|Curve(Path|3)?$|^(Vector[234]|Matrix[34]|Quaternion|Euler|Box[23]|Shape|Path|Color|MathUtils|ShapeUtils)$/;
const app = logic(), stand = app.ctx.THREE;
app.ctx.THREE = new Proxy({}, { get: (t, k) => (typeof k === 'string' && REAL.test(k) && three[k] ? three[k] : stand[k]) });
app.shops();
export const get = app.get, S = app.S;
const byRef = new Map(get('allProducts')().map(p => [p.ref, p]));
export const product = (ref) => byRef.get(ref);

const mm = (v) => Math.round(v * 10000) / 10 + 0;             // metres to millimetres, to a tenth (+ 0: never -0)
/* A shape that's a plain box, square to the piece: its size and its middle; null for anything else. */
function asBox(P) {
  if (P.count !== 24) return null;
  const at = (i) => [P.getX(i), P.getY(i), P.getZ(i)], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < 24; i++) at(i).forEach((v, k) => { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); });
  for (let i = 0; i < 24; i++) if (at(i).some((v, k) => v - lo[k] > 1e-6 && hi[k] - v > 1e-6)) return null;
  return { size: hi.map((v, k) => v - lo[k]), mid: hi.map((v, k) => (v + lo[k]) / 2) };
}
/* A piece taken apart, as plain numbers in millimetres: every part but the screws and the wall's brackets, where it is and where it goes
   when the piece comes apart. Each part: c its middle, and b its size (a box) or s its shape (a number in shapes: p its corners, i its
   triangles) with q how it's turned (when it is); m its move, all the way apart; n, l and r its name, letter and role; cut, for a
   board, its length, width and thickness. The floor's middle is 0; x runs across, y up, z to the front. With it: rows, where each row
   starts and ends, from the floor; moves, how what opens opens (movesOf); hold, what holds it together (holdOf). columns: false for the
   moves apart as the app has them (spreadColumns). A metal frame (src/frame-kit.js) comes apart the same way, its tubes and connectors in
   the metal's colour (k); its joints and holes are checked in infra/test/frame.test.mjs, so hold and moves are empty. */
export function takeApart(p, { columns = true } = {}) {
  const frame = !!(p.make && p.make.spec && p.make.spec.frame), kit = get(frame ? 'pieceKit' : 'cabinetKit')(p), rows = new Map(kit.parts.map(r => [r.letter, r])), shapes = [], known = new Map(), parts = [], from = [];
  for (const pc of kit.pieces) {
    if (pc.role === 'screw' || pc.role === 'bracket') continue;
    const at = new three.Vector3(), q = new three.Quaternion(), g = pc.geo(), P = g.attributes.position;
    pc.mat.decompose(at, q, new three.Vector3());
    const box = asBox(P), turned = Math.abs(Math.abs(q.w) - 1) > 1e-6, part = {};
    if (box && !turned) { part.c = [at.x + box.mid[0], at.y + box.mid[1], at.z + box.mid[2]].map(mm); part.b = box.size.map(mm); }
    else {
      const pts = Array.from({ length: P.count }, (_, i) => [mm(P.getX(i)), mm(P.getY(i)), mm(P.getZ(i))]).flat();
      const tri = g.index ? Array.from(g.index.array) : Array.from({ length: P.count }, (_, i) => i), key = pts.join() + '|' + tri.length;
      // a shape with no size is one made with something of three's that REAL leaves out: every handle was one, unseen, until 25 December 2026
      if (Math.max(...[0, 1, 2].map(k => { const v = pts.filter((_, i) => i % 3 === k); return Math.max(...v) - Math.min(...v); })) < 0.5) throw new Error(`${pc.name || pc.letter} (${pc.role}) has no size: is what it's made with in REAL?`);
      if (!known.has(key)) { known.set(key, shapes.length); shapes.push({ p: pts, i: tri }); }
      part.c = [at.x, at.y, at.z].map(mm); part.s = known.get(key);
      if (turned) part.q = [q.x, q.y, q.z, q.w].map(v => Math.round(v * 1e4) / 1e4);
    }
    const f = pc.tube ? null : pc.frame, row = rows.get(pc.letter);
    parts.push({ ...part, ...(frame && pc.tint ? { k: pc.tint } : {}), m: [pc.move.x, pc.move.y, pc.move.z].map(mm), n: pc.name || (row && row.name) || '', l: pc.letter, r: pc.role,
      ...(f ? { cut: [Math.max(f.len, f.wid), Math.min(f.len, f.wid), f.t].map(mm) } : {}) });
    from.push(pc);
  }
  const hold = frame ? { kinds: {}, fix: [], holes: [], gaps: [] } : holdOf(kit, parts, from, rows), moves = frame ? [] : movesOf(kit, parts, from), lay = !frame && p.make && p.make.spec ? get('solveRows')(get('pieceDesign')(p), 0.018) : null;
  if (columns && lay) spreadColumns(parts, get('layCells')(lay));
  return { size: [p.w, p.d, p.h].map(mm), color: p.color || '#d9c7a4', trim: (p.trim && p.trim.color) || null, shapes, parts, hold, moves, rows: lay ? lay.rows.map(r => [mm(r.y0), mm(r.y1)]) : [] };
}
/* How each drawer, door, flap, folding door and lid opens, as lines to draw: a the axis it turns about, or slides along; c a point on its
   hinge line; r how far its edge is from it (or how far a drawer slides) and angle how far it turns; path, the way its far edge goes; lo
   and hi, the space it fills shut; on, its boards. From the same numbers as the guide's own moves (movePose, kits.js). */
function movesOf(kit, parts, from) {
  const pose = get('movePose'), turned = (at, q) => { const v = q.map((x, i) => x - at.from[i]), c = Math.cos(at.angle), s = Math.sin(at.angle), [x, y, z] = v; return (at.axis === 'y' ? [c * x + s * z, y, c * z - s * x] : [x, c * y - s * z, s * y + c * z]).map((x, i) => x + at.to[i]); };
  return (kit.moves || []).map((mv, i) => {
    const mine = parts.map((p, n) => n).filter(n => from[n] && from[n].act === i && parts[n].cut), on = mine.filter(n => parts[n].r !== 'box' && parts[n].r !== 'back'); if (mv.kind === 'light' || !on.length) return null;
    const slide = mv.kind === 'slide' || mv.kind === 'glide', a = mv.kind === 'glide' ? 0 : slide ? 2 : mv.kind === 'flap' || mv.kind === 'lid' ? 0 : 1, lo = [0, 1, 2].map(k => Math.min(...on.map(n => parts[n].c[k] - parts[n].b[k] / 2))), hi = [0, 1, 2].map(k => Math.max(...on.map(n => parts[n].c[k] + parts[n].b[k] / 2)));
    const way = (n, q) => Array.from({ length: slide ? 2 : 19 }, (_, j) => turned(pose(mv, from[n], slide ? j : j / 18), q.map(v => v / 1000)).map(mm)), far = (w) => Math.hypot(...w[w.length - 1].map((v, k) => v - w[0][k]));
    const path = slide ? way(on[0], [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, hi[2]]) : on.flatMap(n => [0, 1, 2, 3].map(j => way(n, parts[n].c.map((v, k) => (k === a ? v : v + parts[n].b[k] / 2 * ((k === (a + 1) % 3 ? j & 1 : j & 2) ? 1 : -1)))))).sort((x, y) => far(y) - far(x))[0];
    const c = path[0].slice(); if (a === 1) { c[0] = mm(mv.x); c[2] = mm(mv.z); } else if (a === 0) { c[1] = mm(mv.y); c[2] = mm(mv.z); }
    return { n: mv.name, kind: mv.kind, a, c, r: slide ? mm(Math.abs(mv.dist)) : mm(Math.hypot(...path[0].map((v, k) => v - c[k])) / 1000), angle: slide ? 0 : mv.angle, path, lo, hi, on };
  }).filter(Boolean);
}
/* What Kobo holds it with (fixings.mjs has the shape): the screws it places and every hole its boards' drawings give. from: the kit's
   piece each part was made from. A knob's machine screw is drawn only as far as its hole goes, as no maker's page gives its length. A
   castor's screws come with it and Emuca doesn't give their size: they're worked out from the holes in its plate, the widest wood screw
   that goes through them (Fabory's table) and as long as an 18 mm board takes. Kobo draws a castor without its plate, so it's added here at
   Emuca's size, 2 mm thick, as far as Kobo keeps a fitting's screws off the board. gaps: what's only marked, in words. */
const GAPS = [[/leg/, 'the legs’ own screws (Kobo hasn’t picked a leg, so only the middle of each plate is known)'], [/latch/, 'the push latches’ screws, which come with them'], [/anti-tip/, 'the bracket that fixes it to the wall']];
function holdOf(kit, parts, from, rows) {
  const kinds = {}, fix = [], holes = [], marks = new Set(), plates = new Map(), close = (p, c) => Math.hypot(...p.c.map((v, k) => v - c[k]));
  const boardOf = (c, a) => parts.findIndex(p => p.cut && [0, 1, 2].every(k => (k === a ? Math.abs(Math.abs(c[k] - p.c[k]) - p.b[k] / 2) < 0.3 : Math.abs(c[k] - p.c[k]) < p.b[k] / 2)));
  const nearest = (c, ok) => parts.reduce((m, p, i) => (ok(p) && (m < 0 || close(p, c) < close(parts[m], c)) ? i : m), -1);
  for (const pc of kit.pieces) {
    if (!pc.screw) continue;
    if (pc.peg) {                                                // a dowel, or a shelf's pin: from its end that isn't in the board it goes into
      const { axis: a, way: s, dia, len } = pc.peg, m = pc.mat.elements, c = [m[12], m[13], m[14]].map(mm), r = rows.get(pc.letter); c[a] = mm(c[a] / 1000 - s * len / 2);
      kinds[pc.letter] = kinds[pc.letter] || { n: `${r.name.replace(/s$/, '').replace(/s, /, ', ')}, ${r.size}`, bits: [[0, mm(len), mm(dia), 0]], ...(a ? {} : { fits: 1 }) };
      fix.push({ k: pc.letter, c, a, s, on: nearest(c, p => p.cut), pull: -(mm(len) + 8) }); continue;
    }
    const e = pc.mat.elements, c = [e[12], e[13], e[14]].map(mm), dir = [e[4], e[5], e[6]].map(Math.round), a = dir.findIndex(v => v), s = dir[a], g = pc.geo().parameters.points, [head, shaft, len] = [2 * g[1].x, 2 * g[3].x, g[g.length - 1].y].map(mm), thru = boardOf(c, a);
    // through a board into the next, or through a fitting (whose move it has) into one
    const first = thru >= 0 ? parts[thru].b[a] : 0, all = [pc.all.x, pc.all.y, pc.all.z].map(mm), fit = thru < 0 ? nearest(c, p => !p.cut && p.m.every((v, k) => Math.abs(v - all[k]) < 0.2)) : -1, r = rows.get(pc.letter);
    kinds[pc.letter] = kinds[pc.letter] || { n: `${r ? r.name.replace(/s$/, '') : 'Screw'}, ${r ? r.size : ''}`, bits: thru >= 0 ? [[0, mm(0.45 * head / 1000), head, 0, shaft], [mm(0.45 * head / 1000), first, shaft, 0], [first, len, shaft, 1]] : [[0, len, shaft, 1]], ...(thru < 0 ? { fits: 1 } : {}) };
    fix.push({ k: pc.letter, c, a, s, on: thru >= 0 ? thru : fit, pull: -(len + 8) });
  }
  from.forEach((pc, p) => {
    const f = pc.frame; if (!f) return;
    for (const h of pc.holes || []) {
      const q = get('fromPart')(f, h.u, h.v, h.face), side = f.faces.indexOf(h.face), a = side < 0 ? h.normal.findIndex(v => v) : 'xyz'.indexOf(f.thin), s = side < 0 ? -h.normal[a] : side ? -1 : 1, k = h.screw || h.kind;
      holes.push({ p, c: [q.x, q.y, q.z].map(mm), a, s, d: mm(h.dia), deep: h.depth === null ? parts[p].b[a] : mm(h.depth), k, ...(h.sink ? { sink: mm(h.sink) } : {}) });
      if (k !== 'pull') continue;
      kinds.pull = { n: 'M4 screw, from inside into the knob or handle', bits: [[0, parts[p].b[a], 4, 0]], fits: 1, proud: 1 };
      const c = parts[p].c.map((v, i) => (i === a ? v + s * parts[p].b[a] / 2 : holes[holes.length - 1].c[i])); fix.push({ k: 'pull', c, a, s: -s, on: p, pull: -(parts[p].b[a] + 8) });
    }
    for (const m of pc.marks || []) {
      const q = get('fromPart')(f, m.u, m.v, m.face), c = [q.x, q.y, q.z].map(mm), side = f.faces.indexOf(m.face), a = 'xyz'.indexOf(f.thin), s = side ? -1 : 1, plate = /castor.*?([\d.]+) mm hole/.exec(m.label);
      if (!plate) { marks.add(m.label); continue; }
      const d = Math.max(...get('HW_WOOD').filter(r => mm(r.clear) <= Number(plate[1])).map(r => r.d)), screw = { d, len: 0.016, pilot: null, core: null }, hole = get('fitPilot')(screw, f.t, 'pine'), wheel = nearest(c, x => x.r === 'castor');
      kinds.castor = { n: `Wheel’s screw, ${mm(d)} × 16 mm (worked out from its plate’s ${plate[1]} mm holes)`, bits: [[0, 16, mm(d), 1]], fits: 1 };
      holes.push({ p, c, a, s, d: mm(hole.dia), deep: mm(hole.depth), k: 'castor' }); fix.push({ k: 'castor', c: c.map((v, i) => (i === a ? v - 2 * s : v)), a, s, on: wheel, pull: -24 }); plates.set(wheel, [...(plates.get(wheel) || []), c]);
    }
  });
  for (const [wheel, cs] of plates) {
    const { m, n, l, r } = parts[wheel], cas = Object.values(get('hwCastorAt')(cs[0][1] / 1000) || {}).find(x => x && x.plate), size = cas ? parseFloat(cas.plate) : 0;
    if (size) parts.push({ c: [0, 1, 2].map(k => mm(cs.reduce((a, q) => a + q[k], 0) / cs.length / 1000 - (k === 1 ? 0.001 : 0))), b: [size, 2, size], m, n, l, r });
  }
  return { kinds, fix, holes, gaps: GAPS.filter(([re]) => [...marks].some(m => re.test(m))).map(([, say]) => say) };
}
/* Columns side by side come apart sideways too. Kobo moves every drawer's sides and every door by a share of the whole piece's size, so
   on a wide chest with four narrow columns they went straight through the next column's (27 pairs of boards in 8 of the 55 pieces, 25
   December 2026). Here what's in a column moves sideways by at most a fifth of its column, and the columns, with the boards between
   them, move away from the middle by the least that keeps them clear of each other. */
const SIDE = 0.2, CLEAR = 30;                                    // that fifth, and the gap left between them, in mm
function spreadColumns(parts, cells) {
  const cols = cells.filter(c => c.n > 1).map(c => ({ x0: c.x0 * 1000, x1: c.x1 * 1000, y0: c.y0 * 1000, y1: c.y1 * 1000 }));
  if (!cols.length) return;
  const by = Math.max(...cols.map(c => (SIDE * (c.x1 - c.x0) + CLEAR) / ((c.x1 - c.x0) / 2))), half = (p, k) => (p.b ? p.b[k] / 2 : 0);
  for (const p of parts) {
    const c = cols.find(c => p.c[0] - half(p, 0) >= c.x0 - 1 && p.c[0] + half(p, 0) <= c.x1 + 1 && p.c[1] >= c.y0 - 1 && p.c[1] <= c.y1 + 1);
    const between = !c && p.b && p.b[0] < 60 && cols.some(q => Math.abs(p.c[0] - q.x1) < 60 && p.c[1] > q.y0 && p.c[1] < q.y1) && cols.some(q => Math.abs(p.c[0] - q.x0) < 60 && p.c[1] > q.y0 && p.c[1] < q.y1);
    if (c) { const most = SIDE * (c.x1 - c.x0); p.m[0] = mm((Math.max(-most, Math.min(most, p.m[0])) + by * (c.x0 + c.x1) / 2) / 1000); }
    else if (between) p.m[0] = mm((p.m[0] + by * p.c[0]) / 1000);
  }
}
/* What's wrong with a piece taken apart, whatever made it: a board outside the piece's own size, or two boards through each other by
   more than half a millimetre. A builder's mistakes, not the model's: every piece the bench draws goes through it. apart (0 to 1): the
   same as it comes apart, where two boards through each other make a picture nobody can read. */
export function partFaults(t, apart = 0) {
  const [w, d, h] = t.size, out = [], boards = t.parts.filter(p => p.cut), lo = (p, k) => p.c[k] + p.m[k] * apart - p.b[k] / 2, hi = (p, k) => p.c[k] + p.m[k] * apart + p.b[k] / 2;
  if (!apart) for (const p of boards) {
    const over = Math.max(-w / 2 - lo(p, 0), hi(p, 0) - w / 2, -lo(p, 1), hi(p, 1) - h, -d / 2 - lo(p, 2), hi(p, 2) - d / 2);
    if (over > 0.5) out.push(`${p.l} ${p.n}: ${Math.round(over * 10) / 10} mm outside the piece`);
  }
  boards.forEach((a, i) => boards.slice(i + 1).forEach((b) => {
    const into = Math.min(...[0, 1, 2].map(k => Math.min(hi(a, k), hi(b, k)) - Math.max(lo(a, k), lo(b, k))));
    if (into > 0.5) out.push(`${a.l} ${a.n} and ${b.l} ${b.n}: ${Math.round(into * 10) / 10} mm into each other`);
  }));
  return out;
}
/* A design as a piece of Kobo's (to take apart), a piece's design, and a shop's product with the structure given it. */
export const pieceOf = (design, p = {}) => get('designToPiece')({ kind: 'dresser', name: 'Piece', color: '#d9b98a', shop: 'Kobo basics', shopId: '', ref: 'basic:dresser', editable: true, ...p }, design);
export const designOf = (p) => JSON.parse(JSON.stringify(get('pieceDesign')(p)));
export const withStructure = (ref, make) => { const p = product(ref), m = get('productMake')(make); return p && m ? { ...p, make: m } : null; };
/* A right answer as Kobo keeps it, or an error when Kobo would change it: a share over 10fr is cut to 10 without a word, so an answer
   written "149fr, 149fr, 256fr" became three rows of the same height and scored a wrong design as right (25 December 2026). A length
   may come back rounded; anything else must come back as it was given. */
export function rightAnswer(want, id = '') {
  const kept = JSON.parse(JSON.stringify(get('cleanDesign')(want)));
  const same = (a, b) => (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-6 : a && typeof a === 'object' ? !!b && Object.keys(a).every(k => same(a[k], b[k])) : a === b || (typeof a === 'string' && parseFloat(a) === parseFloat(b) && /fr$/.test(a) && /fr$/.test(String(b))));
  for (const k of ['size', 'base', 'rows', 'pull', 'runners']) if (want[k] !== undefined && !same(want[k], kept[k])) throw new Error(`${id}: Kobo changes this right answer's ${k}: ${JSON.stringify(want[k])} → ${JSON.stringify(kept[k])}`);
  return kept;
}
