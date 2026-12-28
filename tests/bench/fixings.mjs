/* How a piece is held together: every fixing, the holes it needs, and the check that each one sits in them. Plain numbers in millimetres,
   with nothing to import: Node and the page both use it. A piece is kobo.mjs's takeApart, whose boards (the parts with a cut) are boxes
   square to it. What holds it is { kinds, fix, holes }:
   - kinds { <key>: { n, bits, fits, proud } }: what a fixing is. bits: [from, to, across, grips, narrow] along its own length, from the end
     you see (grips: a thread, which cuts into a narrower hole; narrow: how wide a countersunk head is where it meets its shaft); fits: it
     holds a fitting (a runner, a wheel) on a board, not two boards; proud: its head stands on the board, not in it;
   - fix [{ k, c, a, s, on, pull }]: one of them. c its start, a the axis it lies on (0 across, 1 up, 2 to the front), s which way it goes
     in; on the part it moves with, and pull how far along its axis it comes out of its hole when the piece is apart;
   - holes [{ p, c, a, s, d, deep, k, sink }]: a hole in part p. c the middle of its mouth, the way it goes in, how wide and how deep, what
     it's for (a kind, or cup, pull, cable) and how wide its countersink is. */

/* The makers' numbers. Titus's System 5 catalogue (static.richelieu.com/documents/documentsCommandeSpeciale/124/273/9/1242739/
   pdf_1000322_An.pdf, read 25 December 2026): the Cam5000 cam lock (page 1.35), 15 mm across, by board thickness: how deep its hole is and
   how high it is, its bolt in the middle of the board; its bolts (page 1.31, items 09424 and, for boards under 15 mm, 09456): in, from the
   face they're screwed into to the cam's middle; and the double-ended bolt (page 1.32, item 05753) that joins two boards through a third. */
const CAMS = [[12, 13, 10.5, 9.9], [15, 16, 12.5, 11.9], [18, 19, 14, 13.2]], CAM_ACROSS = 15;
const BOLT = { in: 34, hole: 5, deep: 12, thread: 11, head: 5.8, edge: 8 }, BOLT_THIN = { ...BOLT, deep: 9, thread: 8.5 };
const DOUBLE = { len: 86.4, between: 80, across: 7, hole: 8, slack: 7 };       // between: from head to head; slack: 2 × 34 + 19 - 80, by its own table
/* A wooden pin, 8 × 30 mm, in 8 mm holes 2 mm deeper in all than it is long (Häfele's catalogue, "dowel length plus 2 mm"; Furnica's guide
   says the same, to leave room for the glue). How that's shared is Kobo's own: 12 mm in the face, as deep as the cam bolt's hole beside
   it, so one stop on the drill does both (Furnica: at most 15 mm in an 18 mm board), and the rest in the end. */
const PIN = { across: 8, len: 30, spare: 2, face: 12 };
/* Where along a joint: 37 mm from its front and the next one 32 mm on (Häfele's Variantool jig: 37 and 69 mm), the back the same way round
   (Kobo's own), and pins no more than 150 mm apart (Furnica's guide: 100 to 150). */
const FIRST = 37, PITCH = 32, APART = 150;
const WALL = 2;                                                  // the least wood left beside a hole, as Kobo's builder has it (holeMeets, kits.js)
const THICK = 10;                                                // thinner boards (backs, drawer bottoms) are glued and nailed: no holes

const AX = [0, 1, 2], lo = (p, k) => p.c[k] - p.b[k] / 2, hi = (p, k) => p.c[k] + p.b[k] / 2, thinOf = (p) => p.b.indexOf(Math.min(...p.b));
const r1 = (v) => Math.round(v * 10) / 10 + 0, at = (c, ...set) => { const v = c.slice(); for (const [k, x] of set) v[k] = r1(x); return v; };
const within = (p, q) => p.cut && AX.every(k => q[k] > lo(p, k) + 0.05 && q[k] < hi(p, k) - 0.05);

/* Where one board's edge meets another's face: e the board that ends there, f the one it ends on, a the axis across the joint, s the way
   from e to f, te e's thin axis, r the way the joint runs, from u0 to u1, at its place along a. */
export function joints(t) {
  const out = [], boards = t.parts.map((p, i) => [p, i]).filter(([p]) => p.cut && Math.min(...p.b) >= THICK);
  for (const [e, i] of boards) for (const [f, j] of boards) {
    const a = thinOf(f), te = thinOf(e), r = 3 - a - te;
    if (i === j || a === te) continue;
    for (const s of [-1, 1]) {
      const gap = s > 0 ? lo(f, a) - hi(e, a) : lo(e, a) - hi(f, a), u0 = Math.max(lo(e, r), lo(f, r)), u1 = Math.min(hi(e, r), hi(f, r));
      if (Math.abs(gap) < 0.3 && u1 - u0 >= 20 && Math.min(hi(e, te), hi(f, te)) - Math.max(lo(e, te), lo(f, te)) > e.b[te] - 0.5) out.push({ e: i, f: j, a, s, te, r, at: s > 0 ? hi(e, a) : lo(e, a), u0, u1 });
    }
  }
  return out;
}

/* Whether two holes in a board leave less than wall of wood between them: exact for round holes square to each other. */
const gapOf = (x, y, k) => Math.max(0, Math.min(...ends(x, k)) - Math.max(...ends(y, k)), Math.min(...ends(y, k)) - Math.max(...ends(x, k)));
const ends = (h, k) => (k === h.a ? [h.c[k], h.c[k] + h.s * h.deep] : [h.c[k], h.c[k]]);
export function meet(x, y, wall = WALL) {
  if (x.a === y.a) { const [i, j] = AX.filter(k => k !== x.a); return Math.hypot(x.c[i] - y.c[i], x.c[j] - y.c[j]) < x.d / 2 + y.d / 2 + wall && gapOf(x, y, x.a) < wall; }
  const o = 3 - x.a - y.a, dx = gapOf(x, y, x.a), dy = gapOf(x, y, y.a), R = x.d / 2 + wall, Q = y.d / 2;
  return dy < R && dx < Q && Math.abs(x.c[o] - y.c[o]) < Math.sqrt(R * R - dy * dy) + Math.sqrt(Q * Q - dx * dx);
}
/* Whether a hole stays in its board: wood all round it, and at its end unless it goes right through. */
const stays = (t, h, wall = WALL) => { const p = t.parts[h.p]; return AX.every(k => (k === h.a ? h.deep <= p.b[k] - wall || Math.abs(h.deep - p.b[k]) < 0.1 : h.c[k] - h.d / 2 >= lo(p, k) + wall && h.c[k] + h.d / 2 <= hi(p, k) - wall)); };
/* The board that lies over a fixing's near end, so no screwdriver gets to it: the ones as wide as across there are looked at all round. A
   drawer's front doesn't count, as it goes on last, over the cams of the box behind it. */
const coverOf = (t, f, across, fronts = false) => { const [i, j] = AX.filter(k => k !== f.a), r = across / 2 * 0.9; return t.parts.findIndex(p => (fronts || p.r !== 'front') && [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([x, y]) => within(p, at(f.c, [f.a, f.c[f.a] - f.s], [i, f.c[i] + x], [j, f.c[j] + y])))); };
/* A cam's own bolt runs into it on purpose. */
const mates = (x, y) => [x.k, y.k].sort().join() in { 'bolt,cam': 1, 'cam,double': 1 } && x.a !== y.a && Math.abs(x.c[3 - x.a - y.a] - y.c[3 - x.a - y.a]) < 0.1;

/* A piece held as flat-pack furniture is: at every joint between two boards a cam lock near each end, tightened on a steel bolt screwed
   into the other board, and wooden pins between them. The fittings (runners, hinges, wheels, the drawers' fronts) keep the screws Kobo
   gives them; only the box's screws and dowels (W, W2) go. Two boards ending on the two sides of a third, at the same place, share a double-ended bolt
   through it. Whatever would run into another hole moves along its joint, 8 mm at a time; left: how many found no room. */
export function flatPack(t, own = t.hold) {
  const P = t.parts, wood = (x) => x.k === 'W' || x.k === 'W2', fix = own.fix.filter(f => !wood(f)), holes = own.holes.filter(h => !wood(h)), { W, W2, ...kinds } = own.kinds, js = joints(t); let left = 0;
  // two fittings back to back on one board (the runners of two columns): their 16 mm screws would meet inside it, so there each is the
  // longest that leaves WALL between them. Worked out: Kobo's library has no screw that short yet
  const opposite = holes.filter(h => own.kinds[h.k] && own.kinds[h.k].fits && holes.some(q => q !== h && q.p === h.p && q.a === h.a && q.s === -h.s && meet(q, h)));
  for (const h of opposite) {
    const f = fix.find(f => f.k === h.k && f.a === h.a && f.s === h.s && AX.every(k => Math.abs(f.c[k] - h.c[k]) < (k === h.a ? 30 : 0.2))), [[, len, d]] = own.kinds[h.k].bits, deep = Math.floor(P[h.p].b[h.a] - WALL) / 2, short = len - h.deep + deep, k = h.k + 'short';
    kinds[k] = { n: `${own.kinds[h.k].n.split(',')[0]}, ${d} × ${short} mm (worked out: two share a board)`, bits: [[0, short, d, 1]], fits: 1 };
    fix[fix.indexOf(f)] = { ...f, k }; holes[holes.indexOf(h)] = { ...h, k, deep };
  }
  // a drawer's front lies flat on its box's own front, so a knob's screw goes through both: its head is inside the drawer, not between them
  fix.forEach((f, i) => {
    const g = f.k === 'pull' ? P.findIndex(p => within(p, at(f.c, [f.a, f.c[f.a] - f.s]))) : -1; if (g < 0) return;
    const b = P[g].b[f.a], long = r1(own.kinds.pull.bits[0][1] + b), c = at(f.c, [f.a, f.c[f.a] - f.s * b]);
    // Kobo reaches a shorter screw's head through a wide hole in the box: here the screw goes through both, so that hole isn't made
    for (let q = holes.length - 1; q >= 0; q--) if (holes[q].k === 'reach' && holes[q].p === g) holes.splice(q, 1);
    const n = holes.findIndex(h => h.k === 'pull' && h.p === f.on && AX.every(k => k === h.a || Math.abs(h.c[k] - f.c[k]) < 0.1));
    kinds.pull2 = { n: 'M4 screw, through the drawer’s box and its front into the knob or handle', bits: [[0, long, 4, 0]], fits: 1, proud: 1 };
    fix[i] = { ...f, k: 'pull2', c, on: g, pull: -(long + 8) }; holes[n] = { ...holes[n], k: 'pull2' }; holes.push({ p: g, c, a: f.a, s: f.s, d: holes[n].d, deep: b, k: 'pull2' });
  });
  const camOf = (p) => { const b = Math.min(...p.b), c = CAMS.find(([a, z]) => b >= a - 0.3 && b <= z + 0.3); return c && { deep: c[2], high: c[3] }; };
  const put = (u, j, make) => {                                  // at u or as near as there's room, towards the middle of the joint first
    const way = u <= (j.u0 + j.u1) / 2 ? 1 : -1;
    for (const d of [0, 8, -8, 16, -16, 24, -24, 32, -32, 40, -40, 48, -48, 64, -64]) {
      const x = make(r1(u + way * d));
      if (!x.holes.every(h => stays(t, h) && !holes.some(q => q.p === h.p && meet(q, h))) || x.fix.some(f => /^cam/.test(f.k) && coverOf(t, f, CAM_ACROSS) >= 0)) continue;
      holes.push(...x.holes); fix.push(...x.fix); return;
    }
    left++;
  };
  const spots = ({ u0, u1 }) => {
    const mid = (u0 + u1) / 2, a = u0 + FIRST + PITCH, z = u1 - FIRST - PITCH, n = z - a < PITCH ? 1 : Math.max(2, Math.ceil((z - a) / APART) + 1);
    if (u1 - u0 < 2 * FIRST + PITCH) return { cams: [mid], pins: u1 - u0 >= 50 ? [mid - PITCH / 2, mid + PITCH / 2] : [] };
    return { cams: [u0 + FIRST, u1 - FIRST], pins: n === 1 ? [mid] : Array.from({ length: n }, (_, i) => a + (z - a) * i / (n - 1)) };
  };
  // the face of e its cams go in, as the way out of it: where they're seen least. Under a flat board, outside a drawer's box, else towards the middle
  const faceOf = (j) => { const w = Math.sign(Math.round(P[j.e].c[j.te] - P[j.f].c[j.te])) || 1; return j.te === 1 ? -1 : P[j.e].r === 'box' ? w : -w; };
  const cam = (j, u, inn) => {                                   // the cam and its two holes in e, its middle inn from the joint
    const e = P[j.e], { deep, high } = camOf(e), o = faceOf(j), face = at(e.c, [j.te, o > 0 ? hi(e, j.te) : lo(e, j.te)], [j.a, j.at - j.s * inn], [j.r, u]), k = 'cam' + Math.round(Math.min(...e.b));
    kinds[k] = kinds[k] || { n: `Cam lock, ${CAM_ACROSS} mm`, bits: [[0, high, CAM_ACROSS, 0]], fits: 1 };
    return { fix: [{ k, c: face, a: j.te, s: -o, on: j.e, pull: -(high + 16) }], holes: [{ p: j.e, c: face, a: j.te, s: -o, d: CAM_ACROSS, deep, k: 'cam' },
      // to the cam's hole, and as far in as that hole's round side needs
      { p: j.e, c: at(e.c, [j.a, j.at], [j.r, u]), a: j.a, s: -j.s, d: BOLT.edge, deep: Math.ceil(inn - Math.sqrt((CAM_ACROSS / 2) ** 2 - (BOLT.edge / 2) ** 2)), k: 'bolt' }] };
  };
  const same = (x, y) => Math.abs(x - y) < 1, done = new Set();
  for (const j of js) {                                          // two boards ending on one between them first: those can't move apart
    const o = js.find(q => q !== j && q.f === j.f && q.s === -j.s && q.te === j.te && q.a === j.a && same(P[q.e].c[q.te], P[j.e].c[j.te]) && Math.min(q.u1, j.u1) - Math.max(q.u0, j.u0) >= 50);
    if (!o || done.has(j) || !camOf(P[j.e]) || !camOf(P[o.e])) continue;
    const f = P[j.f], b = f.b[j.a], inn = (DOUBLE.between + DOUBLE.slack - b) / 2, run = { u0: Math.max(j.u0, o.u0), u1: Math.min(j.u1, o.u1) };
    kinds.double = { n: `Double-ended cam bolt, ${DOUBLE.len} mm`, bits: [[0, DOUBLE.len, DOUBLE.across, 0]] };
    for (const u of spots(run).cams) put(u, run, (v) => { const x = cam(j, v, inn), y = cam(o, v, inn); return { fix: [...x.fix, ...y.fix, { k: 'double', c: at(f.c, [j.te, P[j.e].c[j.te]], [j.a, f.c[j.a] - j.s * DOUBLE.len / 2], [j.r, v]), a: j.a, s: j.s, on: j.f, pull: 0 }],
      holes: [...x.holes, ...y.holes, { p: j.f, c: at(f.c, [j.te, P[j.e].c[j.te]], [j.a, j.at], [j.r, v]), a: j.a, s: j.s, d: DOUBLE.hole, deep: b, k: 'double' }] }; });
    done.add(j).add(o);
  }
  for (const j of js) {
    if (done.has(j) || !camOf(P[j.e])) continue;
    const B = P[j.f].b[j.a] < 14.7 ? BOLT_THIN : BOLT, k = B === BOLT ? 'bolt' : 'boltThin';
    kinds[k] = { n: `Cam bolt, ${B.in + B.thread} mm`, bits: [[0, 3, B.head, 0], [3, B.in, B.hole, 0], [B.in, B.in + B.thread, B.hole, 1]] };
    for (const u of spots(j).cams) put(u, j, (v) => { const x = cam(j, v, B.in), here = at(P[j.e].c, [j.a, j.at], [j.r, v]); return { fix: [...x.fix, { k, c: at(here, [j.a, j.at - j.s * B.in]), a: j.a, s: j.s, on: j.f, pull: -(B.thread + 12) }],
      holes: [...x.holes, { p: j.f, c: here, a: j.a, s: j.s, d: B.hole, deep: B.deep, k: 'bolt' }] }; });
  }
  const end = PIN.len + PIN.spare - PIN.face;                    // how deep in the end
  kinds.pin = { n: `Wooden pin, ${PIN.across} × ${PIN.len} mm`, bits: [[0, PIN.len, PIN.across, 0]] };
  for (const j of js) for (const u of spots(j).pins) put(u, j, (v) => { const here = at(P[j.e].c, [j.a, j.at], [j.r, v]), h = { d: PIN.across, a: j.a, k: 'pin', c: here };
    return { fix: [{ k: 'pin', c: at(here, [j.a, j.at - j.s * (end - PIN.spare / 2)]), a: j.a, s: j.s, on: j.e, pull: end + 12 }], holes: [{ ...h, p: j.f, s: j.s, deep: PIN.face }, { ...h, p: j.e, s: -j.s, deep: end }] }; });
  for (const k of Object.keys(kinds)) if (!fix.some(f => f.k === k)) delete kinds[k];
  return { kinds, fix, holes, gaps: own.gaps, left };
}

/* The boards a fixing goes through, in the order it meets them. */
const lenOf = (hold, f) => Math.max(...hold.kinds[f.k].bits.map(b => b[1]));
export const boardsOf = (t, hold, f) => [...new Set([0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95].map(x => t.parts.findIndex(p => within(p, at(f.c, [f.a, f.c[f.a] + f.s * lenOf(hold, f) * x])))))].filter(i => i >= 0);
/* The stretch of each board a fixing goes through, in the order it meets them: [{ i, from, to }], i the board's number and from, to places along
   the fixing's axis. What a centre line joins when the piece is apart. */
export const wayOf = (t, hold, f) => boardsOf(t, hold, f).map(i => { const p = t.parts[i], [l, h] = [lo(p, f.a), hi(p, f.a)], z = f.c[f.a] + f.s * lenOf(hold, f); return f.s > 0 ? { i, from: Math.max(l, f.c[f.a]), to: Math.min(h, z) } : { i, from: Math.min(h, f.c[f.a]), to: Math.max(l, z) }; });
/* What's wrong with how a piece is held, whoever worked it out: [{ what, n, fix or cut }], n how many times, and one of them to cut open:
   the fixing's place in hold.fix, or { k, at, mid } for section.mjs. It goes along every fixing a millimetre at a time: inside a board it
   must be in a hole, wide enough for what slides, and narrower than a thread that grips, with its middle on the screw's to 0.2 mm; it must
   join two boards (or a fitting and one);
   its head must have room and be in reach; no hole may come out of its board or run into another; and every joint must have something
   across it. */
export function fixingFaults(t, hold) {
  const P = t.parts, said = new Map(), of = P.map(() => []), over = new Set();
  const say = (what, where) => { if (!said.has(what)) said.set(what, { what, n: 0, ...where() }); said.get(what).n++; };
  hold.holes.forEach(h => of[h.p].push(h));
  const inHole = (h, q, r) => { const [i, j] = AX.filter(k => k !== h.a), x = (q[h.a] - h.c[h.a]) * h.s; return x > -0.1 && x < h.deep + 0.1 && Math.hypot(q[i] - h.c[i], q[j] - h.c[j]) + r <= h.d / 2 + 0.06; };
  hold.fix.forEach((f, fix) => {
    const { n, bits, fits, proud } = hold.kinds[f.k], [i, j] = AX.filter(k => k !== f.a), met = new Set(), cut = () => ({ fix }); let bad = null;
    for (const [x0, x1, d, grips] of bits) for (let x = x0 + 0.5; x < x1; x++) {
      const q = at(f.c); q[f.a] = f.c[f.a] + f.s * x;
      P.forEach((p, m) => {
        if (!within(p, q)) return;
        met.add(m);
        const round = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => { const v = q.slice(); v[i] += a * d / 2 * 0.99; v[j] += b * d / 2 * 0.99; return v; });
        const ok = grips ? of[m].some(h => h.a === f.a && h.d <= d + 0.01 && inHole(h, q, h.d / 2 - 0.15)) : of[m].some(h => h.sink >= d - 0.01 && h.a === f.a && inHole(h, q, 0) && x < 0.46 * d + 0.5) || round.every(v => of[m].some(h => inHole(h, v, 0)));
        if (!ok) bad = bad || `${n}: ${grips ? 'no hole for its thread' : 'no hole, or too narrow a one,'} in ${low(p.n)}`;
      });
    }
    if (bad) say(bad, cut);
    if (met.size < (fits ? 1 : 2)) say(`${n}: ${met.size ? `goes through ${low(P[[...met][0]].n)} into nothing` : 'goes into nothing'}`, cut);
    // its near end in the open, or covered? a pin or a bolt starts inside a hole, and is covered on purpose
    const behind = at(f.c); behind[f.a] -= f.s; const m = P.some((p, m) => within(p, behind) && of[m].some(h => inHole(h, behind, 0))) ? -1 : coverOf(t, f, proud ? 0 : bits[0][2], proud);
    if (m >= 0) say(proud ? `${n}: no room for its head, as ${low(P[m].n)} lie flat behind it` : `${n}: ${low(P[m].n)} cover it, so nobody could tighten it`, cut);
    for (const a of met) for (const b of met) if (a !== b) over.add(`${a} ${b}`);
  });
  const flat = (x, y) => (y && x.a !== y.a ? 3 - x.a - y.a : AX.find(k => k !== x.a && (!y || Math.abs(x.c[k] - y.c[k]) < 0.1)) ?? (x.a + 1) % 3), hole = (h, y) => () => { const k = flat(h, y); return { cut: { k, at: h.c[k], mid: at(h.c, [h.a, h.c[h.a] + h.s * Math.min(h.deep, 20)]) } }; };
  for (const h of hold.holes) if (!stays(t, h, 1)) say(`The ${h.d} mm hole for ${forWhat(hold, h.k)} comes out of ${low(P[h.p].n)}`, hole(h));
  of.forEach((hs, p) => hs.forEach((x, i) => hs.slice(i + 1).forEach(y => { if (meet(x, y, 0.5) && !mates(x, y)) say(`Two holes meet in ${low(P[p].n)}: ${x.d} mm (${forWhat(hold, x.k)}) and ${y.d} mm (${forWhat(hold, y.k)})`, hole(x, y)); })));
  // held to each other, or both to a third (a drawer's front is screwed to its box's own front, not to its sides)
  const held = (a, b) => over.has(`${a} ${b}`) || P.some((p, m) => over.has(`${a} ${m}`) && over.has(`${m} ${b}`));
  for (const j of joints(t)) if (!held(j.e, j.f)) say(`Nothing holds ${low(P[j.e].n)} to ${low(P[j.f].n)}`, () => ({ cut: { k: j.r, at: r1((j.u0 + j.u1) / 2), mid: at(P[j.e].c, [j.a, j.at], [j.r, (j.u0 + j.u1) / 2]) } }));
  return [...said.values()];
}
const low = (s) => (s ? s[0].toLowerCase() + s.slice(1) : 'a part'), FOR = { cup: 'a hinge', pull: 'the knob or handle', pull2: 'the knob or handle', reach: 'the head of a knob’s or handle’s screw', cable: 'the light’s cable', cam: 'a cam lock', bolt: 'a cam bolt' };
const forWhat = (hold, k) => FOR[k] || (hold.kinds[k] ? low(hold.kinds[k].n.replace(/ \(.*/, '')) : 'a hole of the maker’s own');

/* What a piece is held with, as a list to read: [{ k, n, count, holes }], its holes in words, from the holes themselves. */
export const isFor = (h, k) => h.k === k || (h.k === 'cam' && /^cam\d/.test(k)) || (h.k === 'bolt' && k === 'boltThin');
export function fittings(t, hold) {
  const n = (v) => String(Math.round(v * 10) / 10), count = {}; for (const f of hold.fix) count[f.k] = (count[f.k] || 0) + 1;
  return Object.entries(hold.kinds).filter(([k]) => count[k]).map(([k, x]) => {
    const said = new Set(hold.holes.filter(h => isFor(h, k)).map(h => { const p = t.parts[h.p]; return `${n(h.d)} mm wide, ${Math.abs(h.deep - p.b[h.a]) < 0.1 ? 'right through' : `${n(h.deep)} mm deep into`} a board${h.a !== thinOf(p) ? '’s end' : ''}${h.sink ? `, opened to ${n(h.sink)} mm for the head` : ''}`; }));
    return { k, n: x.n, count: count[k], holes: [...said] };
  });
}
