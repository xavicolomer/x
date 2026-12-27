/* =====================================================================
   Metal frames: four posts with shelves, and a top on two closed leg frames (the owner, 27 December 2026: "Should we describe the
   orientation of the different combinations?", "we should be able to manage different profiles"). A person, or the model, says what the
   frame is (type), its tube, what it holds and what stops it swaying; Kobo works out every bar: where it starts and ends, which way a
   tube that isn't square is turned (its tall side up, where it bends least), which bar runs through at a corner and which stops at it
   (from the connector, as that changes the lengths to cut), and the connector at each corner.
   A design has it as `frame`, kept in make.spec with one open row nothing reads. The tubes and connectors are the hardware library's
   (kinds profile and connector; docs/CATALOG.md, "Metal frames"). kits: frame-kit.js; the room's drawing: buildFrame in engine.js.
   ===================================================================== */
/* The three kinds of tube, as the guide's Tube chips name them:
   - square: square tube and connectors pushed into its ends (Elesa+Ganter STC). Every corner is a cube the size of the tube, so posts
     and rails all stop at it;
   - round: round steel tube and fittings that slide on it and clamp (Kee Klamp). The posts run through, the rails stop at them;
   - slotted: aluminium profile with a slot in each face and brackets bolted into it (RS PRO, slot 5). The posts run through. */
const TUBES = {
  square: { chip: 'Square', name: 'square tube', about: 'Square tube with connectors pushed into its ends with a mallet: no screws, no welding. Once they’re in, they don’t come out again.' },
  round: { chip: 'Round', name: 'round tube', about: 'Galvanised steel tube, as in handrails, in fittings that clamp it with a hex key. The strongest of the three and the heaviest, and it comes apart again.' },
  rect: { chip: 'Rectangular', name: 'rectangular tube', about: '' },
  slotted: { chip: 'Slotted', name: 'slotted aluminium profile', about: 'Aluminium profile with a slot along each face: brackets bolt into the slot anywhere along it, so a shelf can be moved later.' },
};
/* How a frame is joined: with bought connectors, or welded (weld.js), the only way for rectangular tube, as no connector was found for it,
   and for bars that meet at an angle. JOIN_SAID: each kind of tube's own connectors, as the guide's chips name them. */
const JOIN_SAID = { square: 'Pushed together', round: 'Clamped', slotted: 'Bolted' };
const frameAbout = (f) => (f.join === 'weld' ? 'Steel tube cut to length and welded at every corner. It’s the stiffest, and its bars can meet at any angle. It needs someone who welds, and it doesn’t come apart again.' : TUBES[f.tube].about);
const FRAME_TYPES = ['posts', 'ends'], FRAME_TONES = { bare: 'bare metal', black: 'black', white: 'white', grey: 'grey' }, FRAME_BOARDS = 7;
/* The colour each tone is drawn in; bare is the metal's own. */
const FRAME_HEX = { black: '#1f2021', white: '#f1f0ea', grey: '#7d8287', bare: '#b9bab7' };
/* A frame as it's kept: type; tube, a kind of TUBES; join, 'kit' or 'weld'; legs, a shape of FRAME_LEGS, and angle, how far they lean in
   degrees from upright or null for Kobo to choose (a frame with either is welded); size, the tube's in mm or null for Kobo to pick the lightest that holds; tone;
   boards, how many (the top is one, when the top is a board); heights, how high the boards under the top have their upper sides, from
   the top down, or null to space them evenly (the ones not given go in the widest gaps, frameFill); top,
   a board or left open (bars only, a clothes rack's); rail, a hanging rail across the middle; brace, a low bar along the back, 'cross' for diagonals across it (welded), or none. */
function cleanTubeFrame(f) {
  if (!f || typeof f !== 'object' || Array.isArray(f) || !FRAME_TYPES.includes(f.type)) return null;
  const shape = hasKey(FRAME_LEGS, f.legs) && (f.legs !== 'x' || f.type === 'ends') ? f.legs : 'straight', cross = f.brace === 'cross' && ['straight', 'lean'].includes(shape);
  // a size only the welded tubes come in, with nothing said of how it's joined, is one to weld
  const kind = hasKey(TUBES, f.tube) ? f.tube : 'square', fit = (join) => frameSizes({ tube: kind, join }).includes(f.size), bigger = f.join === undefined && ['square', 'round'].includes(kind) && !fit('kit') && fit('weld');
  const join = f.join === 'weld' || bigger || shape !== 'straight' || cross || f.tube === 'rect' ? 'weld' : 'kit', tube = join === 'weld' && kind === 'slotted' ? 'square' : kind;
  if (shape === 'x') f = { ...f, boards: 1, heights: null, top: 'board', rail: false };        // nothing fits between crossed legs
  const deg = Number(f.angle), angle = shape !== 'straight' && typeof f.angle === 'number' && isFinite(deg) && deg > 0 ? Math.round(Math.min(shape === 'x' ? 45 : LEG_LEAN_MAX, Math.max(shape === 'x' ? 15 : 3, deg)) * 2) / 2 : null;
  const top = f.top === 'open' ? 'open' : 'board', own = top === 'board' ? 1 : 0;
  const hs = Array.isArray(f.heights) ? [...new Set(f.heights.filter(v => typeof v === 'number' && isFinite(v) && v >= 0.02 && v <= 2.6).map(v => Math.round(v * 1000) / 1000))].sort((a, b) => b - a).slice(0, FRAME_BOARDS - own) : [];
  const n = Math.round(Number(f.boards)), boards = hs.length ? Math.min(FRAME_BOARDS, Math.max(hs.length + own, isFinite(n) ? n : 0)) : isFinite(n) ? Math.min(FRAME_BOARDS, Math.max(own, n)) : own || 1;
  return { type: f.type, tube, join, legs: shape, angle, size: frameSizes({ tube, join }).includes(f.size) ? f.size : null, tone: hasKey(FRAME_TONES, f.tone) ? f.tone : 'black', boards,
    heights: hs.length ? hs : null, top, rail: f.rail === true, brace: cross ? 'cross' : f.brace === 'none' ? 'none' : 'bar' };
}
/* The connectors of a kind of tube, the smallest first, and the sizes they come in, as people say them (mm). */
const frameLinks = (tube) => hwParts('connector').filter(p => p.type === { square: 'push', round: 'clamp', slotted: 'bracket' }[tube]);
const frameSizes = ({ tube, join }) => (join === 'weld' ? weldTubes(tube).map(p => Math.round(p.size[1] * 1000)) : tube === 'slotted' ? [20] : frameLinks(tube).map(p => Math.round(p.tube[0] * 1000)));
/* The tone it really comes in: the slotted profile is silver or black, nothing else. */
const frameTone = (f) => (f.tube === 'slotted' && f.tone !== 'black' ? 'bare' : f.tone);
/* What steel and aluminium are, for the sums: their stiffness (MPa), their weight (kg/m³), and the stress a bar may work at. Steel's is
   195 MPa, the least EN 10255's tube (S195T) yields at, over 1.67, the margin Kee Klamp's own tables use; no page gives the aluminium
   tubes' alloy, so theirs isn't checked and only how far they bend counts. */
const METALS = { steel: { E: 210000, kgM3: 7850, most: 195 / 1.67 }, aluminium: { E: 70000, kgM3: 2700, most: null } };
/* A tube as a bar: its section across (a) and up (b), its material, its weight a metre, and its stiffness about the level axis (I, m⁴)
   when it's laid as a rail: a slotted 20 × 40 has its tall side up. */
function tubeBar(tube, a, wall, material, part = null, rail = false) {
  if (tube === 'slotted') return { a: part.size[0], b: rail ? part.size[1] : part.size[0], wall: null, material: 'aluminium', kgPerM: part.kgPerM, I: part.inertia[1], part };
  const i = a - 2 * wall, round = tube === 'round', area = round ? Math.PI / 4 * (a * a - i * i) : a * a - i * i;
  return { a, b: a, wall, material, kgPerM: area * METALS[material].kgM3, I: round ? Math.PI / 64 * (a ** 4 - i ** 4) : (a ** 4 - i ** 4) / 12, part };
}
/* The stuff a frame is made of at a size: its connector (link), its posts' tube and its rails'. Bare square tube is the library's
   aluminium; in a colour it's steel tube, painted. Null when the library hasn't it. */
function frameStuff(f, size) {
  if (f.join === 'weld') return weldStuff(f, size);
  const link = f.tube === 'slotted' ? frameLinks('slotted')[0] : frameLinks(f.tube).find(p => Math.round(p.tube[0] * 1000) === size), tone = frameTone(f);
  if (!link) return null;
  if (f.tube === 'slotted') {
    const of = (b) => hwParts('profile').find(p => p.type === 'slotted' && p.tone === tone && p.size[1] === b), lo = of(0.02), hi = of(0.04);
    return lo && hi ? { link, tone, size, post: tubeBar('slotted', 0, 0, null, lo), rail: tubeBar('slotted', 0, 0, null, hi, true) } : null;
  }
  const [a, wall] = link.tube, alu = f.tube === 'square' && tone === 'bare' ? hwParts('profile').find(p => p.type === 'square' && p.size[0] === a) : null;
  const bar = tubeBar(f.tube, a, wall, alu ? 'aluminium' : 'steel', alu || null);
  return { link, tone, size, post: bar, rail: bar };
}
/* The room between two bars that meet the same post, middle to middle: the plugs of two push-in connectors must both go into the tube
   between them; two clamps, or a bracket under a rail, must clear each other. */
const frameGap = (f, st) => (f.tube === 'square' ? 2 * st.link.arm + st.link.body : f.tube === 'round' ? st.link.deep + 0.005 : st.rail.b + st.link.legs[0] + 0.005);
/* Where every bar, corner and board of a frame goes, for boards t thick, in a piece w × d × h standing on the floor (x across, y up, z to
   the front). st: frameStuff. Returns
   - bars: { key, name, part ('post' | 'long' | 'side' | 'rail'), from, to (middle to middle of the corners it joins), axis, s (its
     section's size along x, y and z, its length among them), c (its middle), len (what to cut), turn ('tall' when a section that isn't
     square stands on its narrow side), level };
   - nodes: each corner: at, dirs (the ways its bars leave it, '+x'…), and what joins them (ref: the connector's, how: its kind);
   - boards: { key, name, x0, x1, y (its upper side), z0, z1, held: 'rails' or 'flanges' }, from the top down;
   - levels: the rings of rails, from the top down: { id, y (the rails' middle), board, sides, long }; low: the lowest bars' middle;
   - ex: how far a post's middle is in from the outside. */
/* The heights given (from the top down) and as many more as it has boards for, each in the gap that's widest with it in: between two
   boards, or from the lowest one given down to low. */
function frameFill(hs, n, h, low) {
  const at = [h, ...hs], gaps = at.map((y, i) => ({ y, to: i < at.length - 1 ? at[i + 1] : low, last: i === at.length - 1, c: 0 }));
  for (let k = n - hs.length; k > 0; k--) gaps.reduce((a, g) => ((g.y - g.to) / (g.c + 1) > (a.y - a.to) / (a.c + 1) ? g : a)).c++;
  return gaps.flatMap(g => [...Array.from({ length: g.c }, (_, i) => g.y - (g.y - g.to) * (i + 1) / (g.last ? g.c : g.c + 1)), ...(g.last ? [] : [g.to])]);
}
function frameLayout(f, size, t, st) {
  if (f.join === 'weld') return weldLayout(f, size, t, st);
  const { w, d, h } = size, { link, post, rail } = st, sq = f.tube === 'square', rd = f.tube === 'round', board = f.top === 'board', half = rail.b / 2;
  // a lone top on round tube is screwed to flanges on the posts' ends; with shelves under it, the top one lies on its rails like the
  // rest, between the posts, which end level with it
  const flat = rd && board && f.boards === 1;
  const floorY = rd ? link.deep / 2 : half, ex = rd ? (flat ? link.flange[0] / 2 + 0.01 : link.deep / 2) : post.a / 2, cx = w / 2 - ex, cz = d / 2 - ex;
  // the boards' upper sides: the top at the piece's height, the rest where they were put, else evenly down to about 12 cm (with a
  // hanging rail they sit low, under what hangs)
  const under = f.boards - (board ? 1 : 0), low = f.type === 'ends' ? Math.max(0.12, Math.ceil((floorY + frameGap(f, st) + half + t) * 100 - 1e-6) / 100) : 0.12;
  const hs = f.heights ? frameFill(f.heights, under, h, low) : Array.from({ length: under }, (_, i) => (board && !f.rail ? h - (h - low) * (i + 1) / under : low + 0.25 * (under - 1 - i)));
  const levels = [{ id: 't', y: !board ? h - (rd ? link.deep / 2 : half) : flat ? h - t - link.flange[1] - link.deep / 2 - 0.005 : h - t - half, board: board ? h : null, long: true, sides: true, held: flat ? 'flanges' : 'rails' }];
  hs.forEach((y, i) => levels.push({ id: `s${i + 1}`, y: y - t - half, board: y, long: true, sides: true, held: 'rails' }));
  // a hanging rail runs across the middle between the side bars: the top's when the top is open, else a pair of its own, low enough for
  // a hanger's hook to go over it
  let railY = null;
  if (f.rail) { railY = board ? levels[0].y - Math.max(frameGap(f, st), RAIL_DROP + half) : levels[0].y; if (board) levels.push({ id: 'r', y: railY, board: null, long: false, sides: true }); }
  // closed leg frames have a bar along the floor; with one ring of rails only, a bar low along the back keeps it from swaying
  const rings = levels.filter(l => l.long).length, brace = rings === 1 && f.brace === 'bar';
  if (f.type === 'ends') levels.push({ id: 'f', y: floorY, board: null, long: false, sides: true, back: brace });
  else if (brace) levels.push({ id: 'b', y: Math.max(0.12, frameGap(f, st) / 2 + 0.02), board: null, long: false, sides: false, back: true });
  levels.sort((a, b) => b.y - a.y);
  const bars = [], nodes = new Map(), closed = f.type === 'ends';
  const node = (x, y, z) => { const k = [x, y, z].map(v => Math.round(v * 1e4)).join(); if (!nodes.has(k)) nodes.set(k, { at: [x, y, z], dirs: [] }); return nodes.get(k); };
  const stop = rd ? link.cut : post.a / 2;            // what a bar loses at a corner it stops at
  const bar = (key, name, part, from, to, { ends = [stop, stop], sec = rail, joins = [true, true], level = null, off = [0, 0, 0] } = {}) => {
    const a = from.findIndex((v, i) => Math.abs(v - to[i]) > 1e-6), sign = Math.sign(to[a] - from[a]), full = Math.abs(to[a] - from[a]), len = full - ends[0] - ends[1];
    const c = from.map((v, i) => (i === a ? v + sign * (ends[0] + len / 2) : v) + off[i]);
    const s = a === 1 ? [sec.a, len, sec.a] : a === 0 ? [len, sec.b, sec.a] : [sec.a, sec.b, len];
    bars.push({ key, name, part, from, to, axis: 'xyz'[a], len, c, s, sec, turn: sec.b > sec.a ? 'tall' : null, level });
    [from, to].forEach((p, i) => { if (joins[i]) node(...p).dirs.push(`${(i ? -sign : sign) > 0 ? '+' : '-'}${'xyz'[a]}`); });
  };
  // the posts: from the floor, or the floor bars' corners, to under the top (a flange's plate between, on round tube) or the top corners
  const ys = levels.filter(l => l.sides || l.back), topEnd = !board || (rd && !flat) ? h : h - t - (rd ? link.flange[3] : 0);
  for (const [px, sx] of [['l', -1], ['r', 1]]) for (const [pz, sz] of [['b', -1], ['f', 1]]) {
    const X = sx * cx, Z = sz * cz, at = ys.filter(l => l.sides || sz < 0).map(l => l.y).sort((a, b) => a - b), name = `${sz < 0 ? 'back' : 'front'} ${sx < 0 ? 'left' : 'right'} post`;
    if (sq) {
      const stops = closed ? at : [0, ...at];
      stops.slice(0, -1).forEach((y, i) => bar(`post:${pz}${px}:${i}`, name, 'post', [X, y, Z], [X, stops[i + 1], Z], { sec: post, ends: [y === 0 && !closed ? 0 : stop, stop], joins: [!(y === 0 && !closed), true] }));
    } else {
      const elbow = rd && closed, shut = rd && !board;            // clamped into a corner fitting at its foot, its top
      bar(`post:${pz}${px}:0`, name, 'post', [X, elbow ? at[0] : 0, Z], [X, shut ? at[at.length - 1] : topEnd, Z], { sec: post, ends: [elbow ? stop : 0, shut ? stop : 0], joins: [false, false] });
      if (rd) for (const y of at) { const n = node(X, y, Z); if (!(elbow && y === at[0])) n.dirs.push('-y'); if (!(shut && y === at[at.length - 1])) n.dirs.push('+y'); }
    }
  }
  for (const l of levels) {
    if (l.long) bar(`front:${l.id}`, 'front rail', 'long', [-cx, l.y, cz], [cx, l.y, cz], { level: l.id });
    if (l.long || l.back) bar(`back:${l.id}`, l.long ? 'back rail' : 'low back bar', 'long', [-cx, l.y, -cz], [cx, l.y, -cz], { level: l.id });
    if (l.sides) for (const [k, sx] of [['left', -1], ['right', 1]]) {
      const X = sx * cx, mid = railY !== null && Math.abs(l.y - railY) < 1e-6, name = l.id === 'f' ? `${k} floor bar` : `${k} side bar`;
      if (mid && sq) { bar(`${k}:${l.id}:0`, name, 'side', [X, l.y, -cz], [X, l.y, 0], { level: l.id }); bar(`${k}:${l.id}:1`, name, 'side', [X, l.y, 0], [X, l.y, cz], { level: l.id }); }
      else { bar(`${k}:${l.id}`, name, 'side', [X, l.y, -cz], [X, l.y, cz], { level: l.id }); if (mid && rd) node(X, l.y, 0).dirs.push('+z', '-z'); }
    }
  }
  if (railY !== null) bar('rail', 'hanging rail', 'rail', [-cx, railY, 0], [cx, railY, 0], { sec: post, ends: [stop, stop] });
  const boards = levels.filter(l => l.board !== null).map((l, i) => {
    if (l.id === 't' && (!rd || flat)) return { key: 'top', name: 'Top', x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2, y: l.board, held: l.held, level: l.id };
    // a shelf lies on the front and back rails: between the posts, or between the fittings that clamp them
    const X = rd ? cx - link.reach - 0.002 : w / 2 - post.a - 0.002, Z = rd ? cz + post.a / 2 : d / 2;
    return { key: l.id === 't' ? 'top' : `board:${i}`, name: l.id === 't' ? 'Top' : 'Shelf', x0: -X, x1: X, z0: -Z, z1: Z, y: l.board, held: 'rails', level: l.id };
  });
  const list = [...nodes.values()].map(n => ({ ...n, ...frameJoint(f, st, n.dirs) }));
  return { bars, nodes: list, boards, levels, flat, ex, cx, cz, railY, brace, stop, st };
}
/* What joins the bars leaving a corner (dirs): on square tube the cube with as many plugs as there are bars, by how many ways (W) along how
   many axes (A) they go, the sheet's own names; on round tube a corner fitting where the post ends and a tee where it runs through; on
   slotted profile a bracket under each rail's end. */
function frameJoint(f, st, dirs) {
  const W = dirs.length, A = new Set(dirs.map(x => x[1])).size;
  if (f.tube === 'square') { const how = `${A}A-${W}W`, r = st.link.refs[how]; return { how, ref: r ? r[st.tone === 'grey' ? 'grey' : 'black'] : null }; }
  if (f.tube === 'slotted') return { how: 'bracket', ref: st.link.ref };
  const thru = ['x', 'y', 'z'].find(a => dirs.includes(`+${a}`) && dirs.includes(`-${a}`)), how = thru ? (W === 3 ? 'tee' : 'through') : W === 2 ? 'elbow' : 'corner';
  return { how, ref: st.link.refs[how] };
}
/* ---------- What it can carry ----------
   A board lies on the front and back rails, so each holds half of what's on it. A rail is worked out as a beam resting on its two ends
   (5wL⁴/384EI and wL²/8), as Kee Klamp's catalogue says to for a single span (page 63) and as nothing published says a push-in corner
   does better. kgPerM: kg along the board. */
function railHolds(bar, span, board, kgPerM) {
  const M = METALS[bar.material], load = (kgPerM + board) / 2 + bar.kgPerM, w = load * 9.81;
  const sag = 5 * w * span ** 4 / (384 * M.E * 1e6 * bar.I), stress = w * span * span / 8 * (bar.b / 2) / bar.I / 1e6;
  const bend = sagVerdict(sag, sag, span), most = bar.most || M.most, full = most === null ? 'ok' : carryVerdict(stress, most);
  return { sag, stress, end: load * span / 2, verdict: worseOf(bend, full) };
}
const worseOf = (...v) => ['over', 'watch', 'unknown', 'ok'].find(x => v.includes(x)) || 'ok';
/* A push-in connector's arm, held to a quarter of the load that breaks it (Kobo's margin: the sheet gives where it breaks, not what
   it's safe with). kg at the end of a rail; null for the other two kinds. */
const ARM_MARGIN = 4;
const armCap = (st) => (st.link && st.link.breaks ? st.link.breaks / ARM_MARGIN / 9.81 : null);
/* Each board's sums with kgPerM on it: its own sag (front to back between the rails; along its length on a round frame's flanges), its
   rails', and what's on each corner. ctx: designCtx's boards. */
function frameHolds(f, L, ctx, kgPerM) {
  const kgM3 = BOARD_KG_M3[ctx.material] || 650;
  return L.boards.map(b => {
    const len = b.x1 - b.x0, dep = b.z1 - b.z0, own = len * dep * ctx.t * kgM3, long = 2 * L.cx, across = b.across || 2 * L.cz;
    const flat = b.held === 'flanges' ? shelfSag(long, dep, ctx.t, ctx.material, kgPerM) : shelfSag(across, len, ctx.t, ctx.material, kgPerM * len / across);
    const board = sagVerdict(flat.now, flat.later, flat.span), rail = b.held === 'flanges' ? null : railHolds(L.st.rail, long, own / len, kgPerM);
    const cap = armCap(L.st), arm = rail && cap ? carryVerdict(rail.end, cap) : rail && L.weld ? weldHolds(L.st.rail, long, own / len, kgPerM).verdict : null;
    return { board: b, flat, flatVerdict: board, rail, long, arm, cap, verdict: worseOf(board, rail ? rail.verdict : 'ok', arm || 'ok') };
  });
}
/* A frame's hanging rail, held to what Emuca rates its own wardrobe rail for (loadPerM, kg on each metre: more than most clothes weigh),
   as it hangs in the middle of its two side bars. Null for a frame with none. */
function frameHang(f, L) {
  const b = L.bars.find(x => x.part === 'rail'), own = hwParts('rail')[0], perM = (own && own.loadPerM) || 40;
  if (!b) return null;
  const long = Math.abs(b.to[0] - b.from[0]), x = railHolds(b.sec, long, 0, 2 * perM), cap = armCap(L.st), arm = cap ? carryVerdict(x.end, cap) : L.weld ? weldHolds(b.sec, long, 0, 2 * perM).verdict : null;
  return { ...x, long, perM, arm, cap, verdict: worseOf(x.verdict, arm || 'ok') };
}
/* A frame worked out: the tube at the size asked for, else the lightest whose rails and corners hold a shelf of books (LOAD_USES)
   and whose hanging rail holds its clothes, else
   the one nearest to it; its layout. Null when the library hasn't its parts. */
function frameWork(s, ctx) {
  const f = s.frame, tries = [];
  for (const mm1 of f.size ? [f.size] : frameSizes(f)) {
    const st = frameStuff(f, mm1);
    if (!st) continue;
    const L = frameLayout(f, s.size, ctx.t, st), hold = frameHolds(f, L, ctx, LOAD_USES.books.perM), hang = frameHang(f, L), v = worseOf(hang ? hang.verdict : 'ok', L.weld ? weldLegs(f, L, ctx, LOAD_USES.books.perM).verdict : 'ok', ...hold.map(x => worseOf(x.rail ? x.rail.verdict : 'ok', x.arm || 'ok')));
    tries.push({ f, st, L, mm: mm1, verdict: v });
  }
  return tries.find(x => x.verdict === 'ok') || tries.find(x => x.verdict === 'watch') || tries[tries.length - 1] || null;
}
/* A frame's size in words: "25 mm square tube". */
const frameSaid = (F) => (F.f.tube === 'rect' ? `${uMm(F.st.post.b)} × ${uMm(F.st.post.a)} rectangular steel tube` : F.f.tube === 'slotted' ? '20 mm slotted aluminium profile' : `${String(Math.round(F.st.post.a * 10000) / 10)} mm ${F.st.post.material === 'aluminium' ? 'square aluminium' : F.f.tube === 'round' ? 'round steel' : 'square steel'} tube`);
/* What's wrong with a frame (designChecks sends one here): too close, too low, too long, too weak, and what to do. */
function frameChecks(s, ctx, add) {
  const F = frameWork(s, ctx), f = s.frame, { w, d, h } = s.size, L1 = (v) => uLen(v, 'in');
  if (!F) { add('error', 'frame-tube', 'frame/tube', 'Kobo has no such tube: choose square, round or slotted.'); return; }
  if (F.L.weld) { weldChecks(s, ctx, add, F); return; }
  const { L, st } = F, gap = frameGap(f, st), levels = L.levels;
  // two rings of bars too near for their connectors, or a board with less than 10 cm over it
  for (let i = 0; i < levels.length - 1; i++) {
    const a = levels[i], b = levels[i + 1], shelf = b.board !== null && a.board !== null, need = shelf ? Math.max(gap, 0.1 + ctx.t + st.rail.b) : gap;
    if (a.y - b.y < need - 1e-6) { add('error', 'frame-close', 'frame/heights', `${shelf ? 'Two boards are' : `A board and the ${b.id === 'f' || b.id === 'b' ? 'low bar' : 'hanging rail'} are`} too close together for ${TUBES[f.tube].name}: leave at least ${L1(need)}, with fewer boards or a taller piece.`); break; }
  }
  const last = levels[levels.length - 1], foot = f.type === 'ends' ? 0 : f.tube === 'square' ? st.link.arm + st.link.body / 2 : f.tube === 'round' ? st.link.deep / 2 : st.rail.b / 2 + st.link.legs[0];
  if (last.id !== 'f' && last.y < foot - 1e-6) add('error', 'frame-low', 'frame/heights', `The lowest board is too near the floor for its rails: put its upper side at least ${L1(foot + st.rail.b / 2 + ctx.t)} up.`);
  if (L.boards.some(b => b.key !== 'top' && b.y > h - ctx.t)) add('error', 'frame-over', 'frame/heights', `A shelf is higher than the piece, which is ${L1(h)} high.`);
  const least = 2 * L.ex + (f.tube === 'round' ? 2 * st.link.reach + 0.02 : gap);
  if (Math.min(w, d * (f.rail && f.tube === 'square' ? 0.5 : 1)) < least * (f.rail && f.tube === 'square' ? 0.75 : 1) - 1e-6) add('error', 'frame-small', 'size', `It’s too ${w < d ? 'narrow' : 'shallow'} for this tube’s corners: make it at least ${L1(f.rail && f.tube === 'square' ? least * 1.5 : least)}.`);
  const long = Math.max(...L.bars.map(b => b.len)), sold = st.post.part ? st.post.part.len : 3;
  if (long > sold + 1e-6) add('error', 'frame-long', 'size', `A bar would be ${L1(long)} long and this tube is sold in lengths of ${L1(sold)}: make it smaller${sold < 3 ? ', or use steel tube (square in a colour, or round)' : ''}.`);
  const sheet = ctx.sheet, fits = (b) => { const a = [b.x1 - b.x0, b.z1 - b.z0].sort((x, y) => y - x); return a[0] <= sheet.len + 1e-6 && a[1] <= sheet.wid + 1e-6; };
  if (!L.boards.every(fits)) add('error', 'sheet', 'size', `A board is bigger than a ${uLen(sheet.len)} × ${uLen(sheet.wid)} sheet: make it smaller.`);
  const hold = frameHolds(f, L, ctx, LOAD_USES[ctx.use || 'books'].perM), what = LOAD_USES[ctx.use || 'books'].name.toLowerCase();
  const weak = hold.filter(x => x.rail && worseOf(x.rail.verdict, x.arm || 'ok') === 'over');
  if (weak.length) add('error', 'frame-bend', 'frame/size', `Its rails are ${L1(weak[0].long)} long, too long for ${frameSaid(F)} with ${what} on it: ${f.size && frameSizes(f).some(v => v > f.size) ? 'use a thicker tube, or ' : ''}make it narrower${f.tube === 'round' ? '' : ', or use round steel tube'}.`);
  const hang = frameHang(f, L);
  if (hang && hang.verdict === 'over') add('error', 'frame-hang', 'frame/size', `Its hanging rail is ${L1(hang.long)} long, too long for ${frameSaid(F)} full of clothes: ${f.size && frameSizes(f).some(v => v > f.size) ? 'use a thicker tube, or ' : ''}make it narrower${f.tube === 'round' ? '' : ', or use round steel tube'}.`);
  const soft = hold.find(x => x.flatVerdict === 'over');
  if (soft) add('warn', 'sag', 'board/main', `The ${soft.board.name.toLowerCase()} bends about ${uSag(soft.flat.later)} with ${what} on it: use a thicker or a stiffer board${soft.board.held === 'flanges' ? ', or square tube, whose rails hold it all along' : ''}.`);
  if (f.brace === 'none' && levels.filter(l => l.long).length === 1) add('warn', 'frame-sway', 'frame/brace', 'With rails only at the top it can sway sideways: a low bar along the back stops it.');
  if (f.rail) {
    const low = L.boards.filter(b => b.y < L.railY)[0], room = L.railY - (low ? low.y : 0);
    if (!hangFits(room)) add('warn', 'rail-short', 'frame/rail', `There are only ${L1(room)} under the hanging rail: shirts need about ${L1(HANG_SHORT)}.`);
  }
  if (tipsOver(w, d, h)) add('warn', 'tip', 'size', `It’s tall for its ${w < d ? 'width' : 'depth'}: fix it to the wall so it can’t tip over.`);
}
/* What Kobo says it chose or couldn't do, for the notes of a piece described in words. */
function frameNotes(s, ctx) {
  const F = frameWork(s, ctx), f = s.frame, out = [];
  if (!F) return out;
  if (F.L.weld) {
    const shape = weldShape(F);
    out.push(`The frame is ${frameSaid(F)}${F.st.tone === 'bare' ? '' : `, ${FRAME_TONES[F.st.tone]}`}, cut and welded${shape ? `, with ${shape}` : ''}.`);
    out.push(f.legs !== 'straight' || f.brace === 'cross' ? 'Its bars meet at an angle, so it has to be welded: the connectors Kobo knows only make square corners.' : 'It needs someone who welds. The same frame in square tube can be pushed together instead: choose it in How it’s made.');
    return out;
  }
  out.push(`The frame is ${frameSaid(F)}${F.st.tone === 'bare' ? '' : `, ${FRAME_TONES[F.st.tone]}`}, ${{ square: 'with connectors pushed into its ends', round: 'in fittings that clamp it', slotted: 'with brackets bolted into its slots' }[f.tube]}: nothing to weld.`);
  if (F.L.brace) out.push('A low bar along the back keeps it from swaying.');
  return out;
}
/* What a frame can't be, said when they asked for it: the slotted profile's colours, wheels, a frame that only leans on the wall, legs bent
   from rod, a lean past what an ordinary weld takes. */
const FRAME_WHEELS = /\b(?:wheels?|castors?|casters?|rolling|trolley|ruedas?|rodes?|carrito)\b/i, FRAME_BENT = /\b(?:hairpins?|horquillas?)\b/i;
const FRAME_SHELF = /\b(?:shelf|shelves|baldas?|estantes?|repisas?|prestatges?)\b/i;
const FRAME_LEANS = /\b(?:ladder|escalera|escala)\b|\b(?:lean(?:s|ing)?|apoyad[ao]s?|rest(?:s|ing)?)\s+(?:up\s+)?(?:on|against|en|a|contra)\s+(?:the\s+|a\s+|la\s+)?(?:wall|pared|paret)\b/i;
/* The angle they gave, in degrees from upright: "80° to the floor" is 10. Null for none. */
function angleSaid(words) {
  const m = words.match(/(\d{1,2}(?:[.,]\d)?)\s*(?:°|º|deg(?:rees?)?\b|grados?\b|graus?\b)/i), v = m ? Number(m[1].replace(',', '.')) : null;
  return v === null || !(v > 0 && v < 90) ? null : v >= 55 ? 90 - v : v;
}
/* A frame held to what their words settle, whatever the model wrote: welded or not, legs that cross or lean, the angle they gave. */
const WELD_NOT = /(?<![\p{L}])(?:no|not|without|never|sin|sense|(?:do|ca|wo)n.t|cannot|nothing\s+to)\s+(?:\p{L}+\s+)?(?:weld\w*|sold\w*)/giu, WELD_WORD = /(?<![\p{L}])(?:weld|soldad|soldar|soldat)/iu;
const FRAME_X = /\bX[- ]?(?:shaped\s+)?(?:legs?|frames?|base)\b|\b(?:legs?|base|frames?)\s+(?:in|shaped\s+like)\s+an?\s+X\b|\b(?:patas?|pies|base|potes)\s+(?:de\s+metal\s+|met[aá]lic[ao]s\s+)?(?:en|cruzad[ao]s\s+en)\s+(?:forma\s+de\s+)?X\b|\bcross(?:ed)?\s+legs?\b|\bpatas?\s+cruzadas?\b/i;
const FRAME_X_BACK = /\b(?:cross|x)[- ]?brac(?:e|es|ing)\b|\bdiagonal\s+(?:brac|bar|tube)\w*|\bcruz\s+de\s+san\s+andr[eé]s\b|\b(?:refuerzos?|tirantes?|barras?)\s+(?:en\s+)?(?:diagonal(?:es)?|cruzad[ao]s?|X)\b/i;
function frameSettled(f, words) {
  const n = { ...f }, deg = angleSaid(words);
  if (FRAME_X.test(words) && n.type === 'ends') n.legs = 'x';
  if (FRAME_LEANS.test(words) && n.legs === 'straight') n.legs = 'lean';
  if (FRAME_X_BACK.test(words) && ['straight', 'lean'].includes(n.legs)) n.brace = 'cross';
  // "no welding" said once, and nothing else about welding ("soldado; sin soldar no me vale" wants it welded)
  if (words.search(WELD_NOT) >= 0 && !WELD_WORD.test(words.replace(WELD_NOT, ''))) { if (n.legs === 'straight' && n.brace !== 'cross' && n.tube !== 'rect') n.join = 'kit'; } else if (WELD_WORD.test(words)) n.join = 'weld';
  if (deg && n.legs !== 'straight') n.angle = deg;
  return n;
}
/* What a frame's own lines already say, so the model's about it go: every shape of leg and brace but those Kobo can't draw. */
const FRAME_TOLD = /\b(?:legs?|patas?|weld\w*|sold\w*|brac\w*|diagonal\w*|angle[sd]?|[aá]ngulos?|lean\w*|slant\w*|splay\w*|cross\w*|hairpins?|horquillas?|ladder|escalera|inclinad\w*|cruzad\w*)\b/i, FRAME_UNTOLD = /\b(?:trestles?|caballetes?|pedestals?|columns?|columnas?|curv\w*|tapered)\b/i;
const frameCant = (f, words = '') => [...(f.tube === 'slotted' && !['black', 'bare'].includes(f.tone) ? [`A ${FRAME_TONES[f.tone]} frame: slotted profile comes in silver or black, so it’s silver.`] : []),
  ...(FRAME_WHEELS.test(words) ? ['Wheels on a metal frame: Kobo has none for its tubes yet, so it stands on its feet.'] : []),
  ...(FRAME_BENT.test(words) ? ['Hairpin legs: they’re bent from rod, and Kobo works with straight tube, cut and joined.'] : []),
  ...(f.legs !== 'straight' && f.angle && angleSaid(words) > f.angle + 0.25 ? [`Legs at ${degSaid(angleSaid(words))}: ${f.legs === 'x' ? 'a mitre saw cuts no steeper than 45°' : f.angle < LEG_LEAN_MAX ? 'at this depth and height they’d meet before the top' : `past ${LEG_LEAN_MAX}° the welds can’t be made the ordinary way`}, so they’re at ${degSaid(f.angle)}.`] : []),
  ...(f.legs === 'x' && FRAME_SHELF.test(words) ? ['A shelf between crossed legs: the legs cross where it would go. On straight or leaning ones there’s room for it.'] : []),
  ...(FRAME_LEANS.test(words) ? ['A frame that only leans on the wall: Kobo’s stands on its own feet, with its back upright and its front leaning.'] : [])];
