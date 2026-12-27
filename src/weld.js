/* =====================================================================
   Welded frames (the owner, 27 December 2026: "will this feature understand that it can use metal profiles round and square and the
   processes to cut and weld", "yes, in different degrees"). A frame (frame.js) with join 'weld' is steel tube cut to length and welded,
   square, rectangular or round, so its bars can meet at any angle: legs that lean, legs that cross, diagonals across the back. A person
   or the model says the shape and, when they have one, the angle; Kobo works out every bar's length and the cut at each end.
   Every bar's two cuts lie in one plane, so a bar is: two points on its middle line, that plane, and how much each end slopes across it.
   The same numbers draw it, give the saw's angle and its length (docs/CATALOG.md, "Welded frames"). The guide: frame-kit.js.
   ===================================================================== */
/* The shapes a frame's legs take: straight up; both leaning in as they rise; only the front ones; crossed. The words the guide uses. */
const FRAME_LEGS = { straight: 'Straight', splay: 'Both lean', lean: 'Front ones lean', x: 'Crossed' };
/* How far a leg leans when nobody says, and at most, in degrees from upright. The most is Eurocode 3's: a fillet weld is one where the
   two faces meet at between 60° and 120° (EN 1993-1-8, 4.3.2.1), so 30° either side of square. The usual one is Kobo's own. */
const LEG_LEAN = 10, LEG_LEAN_MAX = 30;
/* The room between two bars on a post, to get a torch in and a bead round each: Kobo's own. */
const WELD_ROOM = 0.03;
/* The stress a fillet weld may work at, in MPa: Eurocode 3's simplified method for S235 (its strength 360, over √3 × 0.8 × 1.25), over
   1.5 for the load, as what's on a shelf is the real load and the method's is a factored one. */
const WELD_MOST = 360 / (Math.sqrt(3) * 0.8 * 1.25) / 1.5;
const weldTubes = (tube) => hwParts('profile').filter(p => p.type === 'weld' && p.shape === tube);
/* What a welded frame is made of at a size (its tall side, in mm): one tube for every bar. src: the library's tube; it has no part, as no
   shop's listing goes with it. */
function weldStuff(f, size) {
  const src = weldTubes(f.tube).find(p => Math.round(p.size[1] * 1000) === size);
  if (!src) return null;
  const bar = { a: src.size[0], b: src.size[1], wall: src.wall, material: 'steel', kgPerM: src.kgPerM, I: src.inertia[1], weak: src.inertia[0], area: src.area, most: src.yield / 1.67, part: null, src };
  return { link: null, tone: f.tone, size, post: bar, rail: bar };
}
const v3 = { sub: (a, b) => a.map((x, i) => x - b[i]), add: (a, b, k = 1) => a.map((x, i) => x + b[i] * k), dot: (a, b) => a.reduce((t, x, i) => t + x * b[i], 0), len: (a) => Math.hypot(...a),
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] };
/* A bar from P to Q on its middle line; side: the way across it that no cut slopes (a unit axis); p0, p1: what each end lies flat against
   (a plane's normal), or null for the end of a round tube hollowed to sit round another, which runs to that one's middle. Gives what
   frame.js's bars have, plus: u, n, v (its axes: along, up its cut plane, across), k (each end's slope: how far the end moves along the
   bar for each metre up n), cuts ([{ deg, how }] at each end: 'square', 'slant', 'mitre' or 'cope') and len, along its longest side,
   which is what's marked on the tube. */
function weldBar({ key, name, part, level = null, P, Q, side, sec, p0, p1, mitre = false, lean = 0 }) {
  const d = v3.sub(Q, P), L = v3.len(d), u = d.map(x => x / L), n = v3.cross(side, u), slope = (p) => (p ? -v3.dot(n, p) / v3.dot(u, p) : 0), k = [slope(p0), slope(p1)];
  const cut = (i) => { const p = i ? p1 : p0, deg = Math.round((p ? Math.atan(Math.abs(k[i])) * 180 / Math.PI : lean) * 10) / 10; return { deg, how: !p ? 'cope' : deg < 0.05 ? 'square' : mitre ? 'mitre' : 'slant' }; };
  const len = L + Math.abs(k[1] - k[0]) * sec.b / 2, c = v3.add(P, d, 0.5), a = [0, 1, 2].reduce((m, i) => (Math.abs(u[i]) > Math.abs(u[m]) ? i : m), 0);
  // how far it reaches along x, y and z, for what asks how big it is
  const s = [0, 1, 2].map(i => Math.abs(u[i]) * L + Math.abs(n[i]) * sec.b + Math.abs(v3.dot([0, 1, 2].map(j => (i === j ? 1 : 0)), side)) * sec.a);
  return { key, name, part, level, from: P, to: Q, axis: 'xyz'[a], len, mid: L, c, s, sec, turn: sec.b > sec.a && part !== 'post' ? 'tall' : null, u, n, v: side, k, cuts: [cut(0), cut(1)], weld: true };
}
/* Where every bar and board of a welded frame goes: what frameLayout gives, with no connectors. Posts and shelves: the posts run
   through and the rails stop at them. Legs that lean stand on a bar along the floor on each side, which keeps their feet from sliding
   apart. A table's end frames: the top and floor bars run through and the legs stand between them; upright, all four corners are mitred. */
function weldLayout(f, size, t, st) {
  const { w, d, h } = size, sec = st.post, { a, b } = sec, half = b / 2, rd = f.tube === 'round', board = f.top === 'board', ends = f.type === 'ends', cross = f.legs === 'x', mitre = ends && f.legs === 'straight';
  const floor = ends || f.legs !== 'straight', topY = h - (board ? t : 0), cx = w / 2 - a / 2, X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], bars = [], sin = (deg) => Math.sin(deg * Math.PI / 180), cos = (deg) => Math.cos(deg * Math.PI / 180);
  // the heights the legs stand between: on the floor bar, else on the floor; under the top bars of a table, else under the board
  const y0 = mitre ? half : floor ? (rd ? half : b) : 0, y1 = mitre || (ends && rd) ? topY - half : ends ? topY - b : topY, rise = y1 - y0;
  // how far they lean: what's asked for, else the usual, less when a tall one would leave no depth at the top
  const both = f.legs === 'splay' ? 2 : 1, keep = Math.min(d * 0.45, 0.2), fits = Math.atan(Math.max(0, d - keep) / both / rise) * 180 / Math.PI;
  const deg = f.legs === 'straight' || cross ? 0 : f.angle || Math.max(3, Math.min(LEG_LEAN, Math.floor(fits))), tf = Math.tan(deg * Math.PI / 180), tb = f.legs === 'splay' ? tf : 0;
  const hw = half / cos(deg), outF = (y) => d / 2 - (y - y0) * tf, outB = (y) => -d / 2 + (y - y0) * tb, zF = (y) => outF(y) - hw, zB = (y) => outB(y) + (tb ? hw : half);
  // the boards' heights, as frameLayout has them
  const under = f.boards - (board ? 1 : 0), low = floor ? Math.max(0.12, Math.ceil((2 * b + WELD_ROOM + t) * 100 - 1e-6) / 100) : 0.12;
  const hs = f.heights ? frameFill(f.heights, under, h, low) : Array.from({ length: under }, (_, i) => (board && !f.rail ? h - (h - low) * (i + 1) / under : low + 0.25 * (under - 1 - i)));
  const levels = [{ id: 't', y: topY - half, board: board ? h : null, long: true, sides: true }, ...hs.map((y, i) => ({ id: `s${i + 1}`, y: y - t - half, board: y, long: true, sides: true }))];
  let railY = null;
  if (f.rail) { railY = board ? levels[0].y - Math.max(b + WELD_ROOM, RAIL_DROP + half) : levels[0].y; if (board) levels.push({ id: 'r', y: railY, board: null, long: false, sides: true }); }
  const rings = levels.filter(l => l.long).length, brace = f.brace !== 'none' && (rings === 1 || (f.brace === 'cross' && floor));
  if (floor) levels.push({ id: 'f', y: half, board: null, long: false, sides: true, back: brace });
  else if (brace) levels.push({ id: 'b', y: Math.max(0.12, half + WELD_ROOM), board: null, long: false, sides: false, back: true });
  levels.sort((p, q) => q.y - p.y);
  // ---------- the legs
  let run = 0, xdeg = 0;
  for (const [q, sx] of [['l', -1], ['r', 1]]) {
    const x = sx * cx, sideOf = sx < 0 ? 'left' : 'right';
    if (cross) {
      // from the back of the floor bar to the front of the top bar, and the other way: as wide as the piece is deep, unless they gave the
      // angle or it would pass 45°, the furthest a mitre saw turns
      const wide = (g) => b / cos(g), most = Math.min(f.angle || 45, 45), z = rd ? half : 0;
      xdeg = most; for (let i = 0; i < 40; i++) xdeg = Math.min(most, Math.atan(Math.max(0.01, d - 2 * z - (rd ? 0 : wide(xdeg))) / rise) * 180 / Math.PI);
      run = rise * Math.tan(xdeg * Math.PI / 180) / 2;
      const flat = rd ? null : Y, u = [0, cos(xdeg), sin(xdeg)], m = [x, (y0 + y1) / 2, 0], other = [0, cos(xdeg), -sin(xdeg)], face = [0, sin(xdeg), cos(xdeg)];
      bars.push(weldBar({ key: `post:${q}:0`, name: `${sideOf} crossed leg`, part: 'post', P: [x, y0, -run], Q: [x, y1, run], side: X, sec, p0: flat, p1: flat, lean: xdeg }));
      // the other one is cut in two at the crossing, each half against the first
      const off = rd ? 0 : half / Math.abs(v3.dot(other, [0, -sin(xdeg), cos(xdeg)])), at = (e) => v3.add(m, other, e * off), cf = rd ? null : [0, -sin(xdeg), cos(xdeg)];
      bars.push(weldBar({ key: `post:${q}:1`, name: `${sideOf} crossed leg, lower half`, part: 'post', P: [x, y0, run], Q: at(-1), side: X, sec, p0: flat, p1: cf, lean: xdeg }));
      bars.push(weldBar({ key: `post:${q}:2`, name: `${sideOf} crossed leg, upper half`, part: 'post', P: at(1), Q: [x, y1, -run], side: X, sec, p0: cf, p1: flat, lean: xdeg }));
      continue;
    }
    for (const [pz, sz] of [['b', -1], ['f', 1]]) {
      const zz = sz < 0 ? zB : zF, p = (end) => (mitre ? [0, end ? -sz : sz, 1] : rd && (end ? ends : floor) ? null : Y), slant = sz > 0 ? deg : tb ? deg : 0;
      bars.push(weldBar({ key: `post:${pz}${q}:0`, name: `${sz < 0 ? 'back' : 'front'} ${sideOf} ${ends || floor ? 'leg' : 'post'}`, part: 'post', P: [x, y0, zz(y0)], Q: [x, y1, zz(y1)], side: X, sec, p0: p(0), p1: p(1), mitre, lean: slant }));
    }
  }
  // ---------- the bars from front to back
  const topZ = cross ? d / 2 : outF(y1), topB = cross ? -d / 2 : outB(y1), faceF = [0, sin(deg), cos(deg)], faceB = tb ? [0, -sin(deg), cos(deg)] : Z;
  for (const l of levels) if (l.sides) for (const [k, sx] of [['left', -1], ['right', 1]]) {
    const x = sx * cx, name = l.id === 'f' ? `${k} floor bar` : `${k} side bar`, thru = l.id === 'f' || (ends && l.id === 't'), z1 = l.id === 'f' ? d / 2 : topZ, z0 = l.id === 'f' ? -d / 2 : topB, up = l.id === 'f' ? 1 : -1;
    if (mitre && thru) bars.push(weldBar({ key: `${k}:${l.id}`, name, part: 'side', level: l.id, P: [x, l.y, -d / 2 + half], Q: [x, l.y, d / 2 - half], side: X, sec, p0: [0, -up, 1], p1: [0, up, 1], mitre: true }));
    else if (thru) bars.push(weldBar({ key: `${k}:${l.id}`, name, part: 'side', level: l.id, P: [x, l.y, z0], Q: [x, l.y, z1], side: X, sec, p0: Z, p1: Z }));
    else bars.push(weldBar({ key: `${k}:${l.id}`, name, part: 'side', level: l.id, P: [x, l.y, rd ? zB(l.y) : zB(l.y) + (tb ? hw : half)], Q: [x, l.y, rd ? zF(l.y) : zF(l.y) - hw], side: X, sec, p0: rd ? null : faceB, p1: rd ? null : faceF, lean: deg }));
    if (l.board !== null || l.long) l.z = [thru ? z0 : outB(l.y + half), thru ? z1 : outF(l.y + half)];
  }
  // ---------- the bars from side to side: flush with the outside of the posts or of the ends of the bars they join
  const inX = w / 2 - a, across = (key, name, part, y, z, level) => bars.push(weldBar({ key, name, part, level, P: [rd ? -cx : -inX, y, z], Q: [rd ? cx : inX, y, z], side: Z, sec, p0: rd ? null : X, p1: rd ? null : X }));
  let backZ = -d / 2 + a / 2;
  for (const l of levels) {
    const onPost = !(ends && l.id === 't') && l.id !== 'f', zf = l.z && (rd && onPost ? zF(l.y) : l.z[1] - a / 2), zb = l.z ? (rd && onPost ? zB(l.y) : l.z[0] + a / 2) : backZ;
    if (l.long) { l.rails = [zb, zf]; across(`front:${l.id}`, 'front rail', 'long', l.y, zf, l.id); }
    if (l.long || l.back) across(`back:${l.id}`, l.long ? 'back rail' : 'low back bar', 'long', l.y, zb, l.id);
  }
  if (railY !== null) { const l = levels.find(x => x.id === (board ? 'r' : 't')); across('rail', 'hanging rail', 'rail', railY, (zB(l.y) + zF(l.y)) / 2, null); }
  // ---------- a diagonal across each bay of the back, one way and then the other
  if (f.brace === 'cross') {
    const bk = levels.filter(l => l.long || l.back), W = rd ? 2 * cx : 2 * inX;
    for (let i = 0; i < bk.length - 1; i++) {
      const hi = bk[i].y - half, lo = bk[i + 1].y + half, H = hi - lo, way = i % 2 ? -1 : 1;
      if (H < 0.12) continue;
      const onPosts = H <= W; let g = Math.atan(onPosts ? H / W : W / H);              // from the way it's cut square to: at most 45°
      for (let q = 0; q < 30; q++) g = Math.atan(Math.max(0.001, onPosts ? (H - b / Math.cos(g)) / W : (W - b / Math.cos(g)) / H));
      const off = b / Math.cos(g) / 2, gd = g * 180 / Math.PI, P = onPosts ? [-way * W / 2, lo + off, backZ] : [-way * (W / 2 - off), lo - (rd ? half : 0), backZ], Q = onPosts ? [way * W / 2, hi - off, backZ] : [way * (W / 2 - off), hi + (rd ? half : 0), backZ];
      bars.push(weldBar({ key: `cross:${i}`, name: 'diagonal', part: 'cross', level: null, P, Q, side: Z, sec, p0: rd ? null : onPosts ? X : Y, p1: rd ? null : onPosts ? X : Y, lean: gd }));
    }
  }
  const boards = levels.filter(l => l.board !== null).map((l, i) => {
    if (l.id === 't') return { key: 'top', name: 'Top', x0: -w / 2, x1: w / 2, z0: -d / 2, z1: ends ? d / 2 : outF(topY), y: l.board, held: 'rails', level: l.id, ...(ends || !tb ? {} : { z0: outB(topY) }) };
    return { key: `board:${i}`, name: 'Shelf', x0: -(w / 2 - a - 0.002), x1: w / 2 - a - 0.002, z0: l.rails[0] - a / 2, z1: l.rails[1] + a / 2, y: l.board, held: 'rails', level: l.id };
  }).map(x => { const l = levels.find(q => q.id === x.level); return { ...x, across: l.rails[1] - l.rails[0] }; });
  return { bars, nodes: [], boards, levels, flat: false, ex: a / 2, cx, cz: d / 2 - half, railY, brace, stop: a / 2, st, weld: true, floor, mitre, deg: cross ? Math.round(xdeg) : deg, room: topZ - topB, inner: outF(y1) - outB(y1) - 2 * hw, tight: weldTight(bars, cross ? 2 * xdeg : 90) };
}
/* Whether any two bars meet at less than 60°, where the bead on the sharp side can't be sized as an ordinary fillet weld. */
const weldTight = (bars, xing) => Math.min(xing, 180 - xing) < 60 - 1e-6 || bars.some(b => b.cuts.some(c => c.how !== 'mitre' && c.deg > 30.05));
/* A bar's shape in the round, about its middle: its two ends sloped as they're cut (a hollowed end is drawn inside the tube it meets). */
function weldGeo(b, round, sides = 28) {
  const g = (round ? new THREE.CylinderGeometry(b.sec.a / 2, b.sec.a / 2, b.mid, sides).rotateZ(-Math.PI / 2) : new THREE.BoxGeometry(b.mid, b.sec.b, b.sec.a).toNonIndexed()), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setX(i, x + b.k[x > 0 ? 1 : 0] * p.getY(i)); }
  if (!round) g.computeVertexNormals();
  return g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(...b.u), new THREE.Vector3(...b.n), new THREE.Vector3(...b.v)));
}
const degSaid = (v) => `${Math.round(v * 2) / 2}°`;
/* How a bar's ends are cut, in words: the angles are off a square cut, as a mitre saw's scale has them. '' for two square ends. */
function cutSaid(b) {
  const [x, y] = b.cuts.slice().sort((p, q) => (p.how === 'square') - (q.how === 'square') || q.deg - p.deg), alike = Math.abs(x.deg - y.deg) < 0.05 && x.how === y.how, one = (c) => (c.how === 'square' ? 'square' : c.how === 'cope' ? (c.deg < 0.05 ? 'hollowed to sit round the other tube' : `hollowed to sit round the other tube, ${degSaid(c.deg)} off square`) : `${degSaid(c.deg)} off square`);
  if (x.how === 'square' && y.how === 'square') return '';
  if (x.how === 'cope' && alike) return `Both ends ${one(x)}`;
  const slopes = x.how !== 'cope' && y.how !== 'cope' && x.how !== 'square' && y.how !== 'square', same = b.k[0] * b.k[1] > 0;
  return `${alike ? `Both ends ${one(x)}` : `One end ${one(x)}, the other ${one(y)}`}${slopes ? (same ? ', sloping the same way' : ', sloping opposite ways') : ''}`;
}
/* What the legs carry with perM kg on each metre of each board, each leg a quarter of every board above it. Down a leaning or a crossed
   leg the load goes along it, more than its weight. When only the front ones lean, the push sideways is held by the corners, which bend
   the legs between two bars: half the push on each leg, over half the gap. Also whether the longest free length would buckle (Euler).
   { kg (along the hardest worked leg), stress, verdict }. */
function weldLegs(f, L, ctx, perM) {
  const s = L.st.post, kgM3 = BOARD_KG_M3[ctx.material] || 650, g = L.deg * Math.PI / 180, on = (b) => { const long = b.x1 - b.x0; return long * perM + long * (b.z1 - b.z0) * ctx.t * kgM3; };
  const ys = L.levels.filter(l => l.sides || l.back).map(l => l.y).sort((p, q) => p - q); if (!L.floor) ys.unshift(0);
  let kg = 0, stress = 0, verdict = 'ok';
  for (let i = 0; i < ys.length - 1; i++) {
    const down = L.boards.filter(b => b.y > ys[i + 1] - 1e-6).reduce((t, b) => t + on(b), 0) / 4 * 9.81, N = down / Math.cos(g), bay = (ys[i + 1] - ys[i]) / Math.cos(g), M = f.legs === 'lean' ? down * 2 * Math.tan(g) / 2 * bay / 2 / 2 : 0;
    const x = (N / s.area + M * (s.b / 2) / s.I) / 1e6, crush = Math.PI ** 2 * METALS.steel.E * 1e6 * s.weak / (bay * bay) / 1.67;
    kg = Math.max(kg, N / 9.81); stress = Math.max(stress, x); verdict = worseOf(verdict, carryVerdict(x, s.most), carryVerdict(N, crush));
  }
  return { kg, stress, verdict };
}
/* The weld at a rail's end, all round it and as thick as the tube's wall: held stiff, the end takes wL²/12 of bending and half the load.
   Against WELD_MOST. */
function weldHolds(bar, span, board, kgPerM) {
  const w = ((kgPerM + board) / 2 + bar.kgPerM) * 9.81, bend = w * span * span / 12 * (bar.b / 2) / bar.I / 1e6, shear = w * span / 2 / (2 * bar.b * bar.wall) / 1e6, stress = Math.hypot(bend, shear);
  return { stress, verdict: carryVerdict(stress, WELD_MOST) };
}
/* What's wrong with a welded frame, and what to do. */
/* How far legs may lean, in whole degrees, before the front and the back ones meet under the top. */
const legsMost = (f, { d, h }, b) => Math.floor(Math.atan(Math.max(0, d - 2 * b - 0.07) / (f.legs === 'splay' ? 2 : 1) / h) * 180 / Math.PI);
function weldChecks(s, ctx, add, F) {
  const { L, st } = F, f = s.frame, { w, d, h } = s.size, L1 = (v) => uLen(v, 'in'), b = st.rail.b, what = LOAD_USES[ctx.use || 'books'].name.toLowerCase(), perM = LOAD_USES[ctx.use || 'books'].perM, thicker = f.size && frameSizes(f).some(v => v > f.size) ? 'use a thicker tube, or ' : '';
  for (let i = 0; i < L.levels.length - 1; i++) {
    const p = L.levels[i], q = L.levels[i + 1], shelf = q.board !== null && p.board !== null, need = shelf ? Math.max(b + WELD_ROOM, 0.1 + ctx.t + b) : b + WELD_ROOM;
    if (p.y - q.y < need - 1e-6) { add('error', 'frame-close', 'frame/heights', `${shelf ? 'Two boards are' : `A board and the ${q.id === 'f' || q.id === 'b' ? 'low bar' : 'hanging rail'} are`} too close together to weld between: leave at least ${L1(need)}, with fewer boards or a taller piece.`); break; }
  }
  if (L.levels[L.levels.length - 1].y < b / 2 - 1e-6) add('error', 'frame-low', 'frame/heights', `The lowest board is too near the floor for its rails: put its upper side at least ${L1(b + ctx.t)} up.`);
  if (L.boards.some(x => x.key !== 'top' && x.y > h - ctx.t)) add('error', 'frame-over', 'frame/heights', `A shelf is higher than the piece, which is ${L1(h)} high.`);
  if (w < 2 * st.post.a + 0.1 || d < 2 * b + 0.06) add('error', 'frame-small', 'size', `It’s too ${w < 2 * st.post.a + 0.1 ? 'narrow' : 'shallow'} for this tube: make it at least ${L1(w < 2 * st.post.a + 0.1 ? 2 * st.post.a + 0.1 : 2 * b + 0.06)}.`);
  else if (L.deg && f.legs !== 'x' && L.inner < 0.06) {
    const most = legsMost(f, s.size, b);
    add('error', 'frame-lean', 'frame/angle', `Leaning ${L.deg}°, its legs meet before the top: ${most >= 3 ? `lean them ${most}° at most, or ` : ''}make it deeper or lower.`);
  }
  const long = Math.max(...L.bars.map(x => x.len));
  if (long > 3 + 1e-6) add('error', 'frame-long', 'size', `A bar would be ${L1(long)} long, more than Kobo plans for in one length (${L1(3)}): make it smaller.`);
  const sheet = ctx.sheet, fits = (x) => { const q = [x.x1 - x.x0, x.z1 - x.z0].sort((m, n) => n - m); return q[0] <= sheet.len + 1e-6 && q[1] <= sheet.wid + 1e-6; };
  if (!L.boards.every(fits)) add('error', 'sheet', 'size', `A board is bigger than a ${uLen(sheet.len)} × ${uLen(sheet.wid)} sheet: make it smaller.`);
  const hold = frameHolds(f, L, ctx, perM), weak = hold.find(x => worseOf(x.rail.verdict, x.arm || 'ok') === 'over'), soft = hold.find(x => x.flatVerdict === 'over'), hang = frameHang(f, L);
  if (weak) add('error', 'frame-bend', 'frame/size', `Its rails are ${L1(weak.long)} long, too long for ${frameSaid(F)} with ${what} on it: ${thicker}make it narrower.`);
  if (weldLegs(f, L, ctx, perM).verdict === 'over') add('error', 'frame-legs', 'frame/size', `Its legs, leaning ${L.deg}°, are too thin with ${what} on every board: ${thicker}lean them less.`);
  if (hang && hang.verdict === 'over') add('error', 'frame-hang', 'frame/size', `Its hanging rail is ${L1(hang.long)} long, too long for ${frameSaid(F)} full of clothes: ${thicker}make it narrower.`);
  if (soft) add('warn', 'sag', 'board/main', `The ${soft.board.name.toLowerCase()} bends about ${uSag(soft.flat.later)} with ${what} on it: use a thicker or a stiffer board.`);
  if (f.brace === 'none' && L.levels.filter(l => l.long).length === 1) add('warn', 'frame-sway', 'frame/brace', 'With rails only at the top it can sway sideways: a low bar or a diagonal along the back stops it.');
  if (f.rail) {
    const low = L.boards.filter(x => x.y < L.railY)[0], room = L.railY - (low ? low.y : 0);
    if (!hangFits(room)) add('warn', 'rail-short', 'frame/rail', `There are only ${L1(room)} under the hanging rail: shirts need about ${L1(HANG_SHORT)}.`);
  }
  if (tipsOver(w, d, h)) add('warn', 'tip', 'size', `It’s tall for its ${w < d ? 'width' : 'depth'}: fix it to the wall so it can’t tip over.`);
}
/* The shape of a welded frame's legs and bracing in a line, for the notes and the panel. */
function weldShape(F) {
  const { f, L } = F, back = f.brace === 'cross' ? 'a diagonal across each gap at the back' : L.brace ? 'a low bar along the back' : '';
  const legs = f.legs === 'x' ? `legs crossed ${L.deg}° from upright` : f.legs === 'splay' ? `legs that lean in ${L.deg}°, front and back` : f.legs === 'lean' ? `front legs that lean back ${L.deg}°` : '';
  return [legs, back].filter(Boolean).join(' and ');
}
