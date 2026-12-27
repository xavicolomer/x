/* How close a design is to the right one, by what you see from the front: no browser and no model, plain numbers the tests check.
   A design is Kobo's (src/design.js): size, base, rows, pull. lib: that file's solveRows, layCells and doorLeaves. */
const KINDS = { drawer: ['drawer', 'drawers'], door: ['door', 'doors'], open: ['open space', 'open spaces'], closed: ['closed front', 'closed fronts'] };
const BASES = { legs: 'on legs', plinth: 'on a plinth', castors: 'on castors', none: 'straight on the floor', wall: 'on the wall' };
const PULLS = { knob: 'knobs', handle: 'handles', none: 'no knobs or handles' };

/* The front as rectangles, from 0 to 1 across and up: every drawer, every door's leaf, every open space and closed front, and the base.
   body: without the base, when nobody said what it stands on. A metal frame's is the open space over each of its boards, from side to side
   (lib.frame gives its boards' heights and its legs' lean). */
export function frontOf(design, lib, { body = false, t = 0.018 } = {}) {
  if (design.frame) {
    const { boards, top } = lib.frame(design), h = design.size.h, at = [...boards].sort((a, b) => a - b);
    return at.map((y, i) => ({ kind: 'open', x0: 0, x1: 1, y0: y / h, y1: (i < at.length - 1 ? at[i + 1] - t : top) / h })).concat(at.length && at[0] > t ? [{ kind: 'open', x0: 0, x1: 1, y0: 0, y1: (at[0] - t) / h }] : at.length ? [] : [{ kind: 'open', x0: 0, x1: 1, y0: 0, y1: 1 }]).filter(r => r.y1 - r.y0 > 0.001);
  }
  const lay = lib.solveRows(design, t), { w, h } = design.size, y0 = body ? lay.baseH : 0, out = [];
  const add = (kind, r) => out.push({ kind, x0: r.x0 / w + 0.5, x1: r.x1 / w + 0.5, y0: (r.y0 - y0) / (h - y0), y1: (r.y1 - y0) / (h - y0) });
  if (!body && lay.baseH > 0) add('base', { x0: -w / 2, x1: w / 2, y0: 0, y1: lay.baseH });
  for (const c of lib.doorCells(lay).filter(c => c.over)) for (const leaf of lib.doorLeaves(design, c, t)) add('door', leaf);       // doors that slide over columns
  for (const c of lib.layCells(lay)) {
    if (c.slid) continue;
    if (c.fill === 'door') for (const leaf of lib.doorLeaves(design, c, t)) add('door', leaf);
    else add(c.fill, c);
  }
  return out;
}
const area = (r) => Math.max(0, r.x1 - r.x0) * Math.max(0, r.y1 - r.y0);
const shared = (a, b) => area({ x0: Math.max(a.x0, b.x0), x1: Math.min(a.x1, b.x1), y0: Math.max(a.y0, b.y0), y1: Math.min(a.y1, b.y1) });
/* The share of the right front that's there: each of its rectangles paired with one of the same kind, the best overlaps first, and
   counted by how much the two overlap (what they share over what they cover together). Two drawers drawn as one, a door where a drawer
   should be or rows of the wrong height all bring it down. */
export function frontMatch(got, want) {
  const pairs = want.flatMap((a, i) => got.map((b, j) => ({ i, j, v: a.kind === b.kind ? shared(a, b) / (area(a) + area(b) - shared(a, b)) : 0 })))
    .filter(x => x.v > 0).sort((x, y) => y.v - x.v), usedA = new Set(), usedB = new Set(), pair = [];
  for (const x of pairs) if (!usedA.has(x.i) && !usedB.has(x.j)) { usedA.add(x.i); usedB.add(x.j); pair.push(x); }
  const all = want.reduce((n, a) => n + area(a), 0);
  return { share: all ? pair.reduce((n, x) => n + x.v * area(want[x.i]), 0) / all : 0, pair };
}
/* A design against the right one. skip: what the right one doesn't say ('base', 'pull', 'runners'), so it isn't scored. Gives front (0 to
   1), facts (each { what, ok }), diffs (what's different, in words a person can act on) and right (rightEnough). whole: the facts the older pieces were never scored on too (pieces.mjs): a metal frame's (skip its 'tube' or its
   'type' when nobody could tell), a rail, a knee space, and how high it hangs (skip 'up'). */
const LEGS = { straight: 'straight legs', splay: 'legs that lean in', lean: 'front legs that lean back', x: 'crossed legs' }, TYPES = { posts: 'four posts', ends: 'a closed frame at each end' };
function frameFacts(got, want, skip, lib, fact) {
  const g = got.frame, w = want.frame;
  fact('frame', !!g === !!w, g ? 'Drawn as a metal frame, should be a cabinet' : 'Drawn as a cabinet, should be on a metal frame');
  if (!g || !w) return;
  fact('legs', g.legs === w.legs, `${capital(LEGS[g.legs])}, should have ${LEGS[w.legs]}`);
  if (!skip.includes('type')) fact('type', g.type === w.type, `Stands on ${TYPES[g.type]}, should be ${TYPES[w.type]}`);
  if (!skip.includes('tube')) fact('tube', g.tube === w.tube && (!w.size || g.size === w.size), `${capital(g.tube)} tube${g.size ? ` of ${g.size} mm` : ''}, should be ${w.tube}${w.size ? ` of ${w.size} mm` : ''}`);
  fact('boards', g.boards === w.boards, `${g.boards} ${g.boards === 1 ? 'board' : 'boards'}, should be ${w.boards}`);
  fact('top', g.top === w.top, g.top === 'open' ? 'Open on top, should have a board' : 'A board on top, should be open');
  fact('rail', g.rail === w.rail, g.rail ? 'A hanging rail nobody asked for' : 'No hanging rail');
  fact('brace', (g.brace === 'cross') === (w.brace === 'cross'), g.brace === 'cross' ? 'Diagonals nobody asked for' : 'No diagonals at the back');
  if (w.angle && g.legs === w.legs) { const a = lib.frame(got).lean, b = lib.frame(want).lean; fact('angle', Math.abs(a - b) <= 2, `Legs at ${a}°, should be ${b}°`); }
}
export function score(got, want, lib, { skip = ['runners'], whole = false } = {}) {
  const body = skip.includes('base'), A = frontOf(want, lib, { body }), B = frontOf(got, lib, { body }), { share, pair } = frontMatch(B, A);
  const facts = [], diffs = [], fact = (what, ok, say) => { facts.push({ what, ok }); if (!ok) diffs.push(say); };
  for (const k of ['w', 'd', 'h']) { const off = Math.abs(got.size[k] - want.size[k]); fact('size', off <= 0.006, `${{ w: 'Width', d: 'Depth', h: 'Height' }[k]} ${cm(got.size[k])}, should be ${cm(want.size[k])}`); }
  const count = (f, kind) => f.filter(r => r.kind === kind).length, many = (n, kind) => (n ? `${n} ${KINDS[kind][n === 1 ? 0 : 1]}` : `no ${KINDS[kind][1]}`);
  const framed = got.frame || want.frame;
  if (whole || framed) frameFacts(got, want, skip, lib, fact);
  if (whole && !framed) {
    const has = (d, k) => d.rows.flatMap(r => r.cells || [r]).filter(c => c[k]).length;
    for (const [k, say] of [['rail', 'hanging rail'], ['knee', 'knee space']]) fact(k, has(got, k) === has(want, k), has(got, k) > has(want, k) ? `A ${say} nobody asked for` : `No ${say}`);
    if (want.base.type === 'wall' && got.base.type === 'wall' && !skip.includes('up')) fact('up', Math.abs(got.base.h - want.base.h) <= 0.02, `Hangs ${cm(got.base.h)} up, should be ${cm(want.base.h)}`);
  }
  // (a frame's spaces are its boards, counted above)
  for (const kind of framed && !(got.frame && want.frame) ? [] : Object.keys(KINDS).filter(k => !framed || k !== 'open')) { const g = count(B, kind), w = count(A, kind); fact(kind, g === w, `${capital(many(g, kind))}, should be ${w ? w : 'none'}`); }
  if (!body && !framed) fact('base', got.base.type === want.base.type, `Stands ${BASES[got.base.type]}, should stand ${BASES[want.base.type]}`);
  if (!skip.includes('pull') && !framed) fact('pull', got.pull === want.pull, `${capital(PULLS[got.pull])}, should have ${PULLS[want.pull]}`);
  if (!skip.includes('runners') && !framed) fact('runners', got.runners === want.runners, `Runners ${got.runners}, should be ${want.runners}`);
  // heights that are out, once the counts are right: against the height of what's scored, one line for each kind and height
  if (facts.every(f => f.ok || !KINDS[f.what])) {
    // without a base to compare, both are measured on the body that was drawn: legs nobody asked about don't make a drawer too short
    const H = body ? got.size.h - (['none', 'wall'].includes(got.base.type) ? 0 : got.base.h) : want.size.h, said = new Set();
    for (const { i, j } of pair) {
      const a = A[i], b = B[j], g = (b.y1 - b.y0) * H, w = (a.y1 - a.y0) * H, line = `${capital(KINDS[a.kind] ? KINDS[a.kind][0] : 'base')} ${cm(g)} high, should be ${cm(w)}`;
      if (Math.abs(g - w) > Math.max(0.03, 0.15 * w) && !said.has(line)) { said.add(line); diffs.push(line); }
    }
  }
  const s = { front: Math.round(share * 1000) / 1000, facts, diffs };
  return { ...s, right: rightEnough(s) };
}
const cm = (m) => `${Math.round(m * 100)} cm`, capital = (s) => s[0].toUpperCase() + s.slice(1);

/* When a design counts as right: the owner's rule to write (TODO(owner)). Too strict and a good reading fails over 2 cm nobody would
   notice; too loose and the bench says all is well while the drawers are the wrong height. s: { front: 0 to 1, facts: [{ what, ok }] },
   what one of size, drawer, door, open, closed, base, pull, runners. Until then: every fact right, and 80% of the front, which lets
   heights read off a photo be a few centimetres out (the right answers were read off photos too). */
export function rightEnough(s) {
  return s.facts.every(f => f.ok) && s.front >= 0.8;
}

/* Whether a change to the prompt, the examples or the code is kept: the last run that was kept against the run after the change. A
   result: { id, held, n (how many times it was asked), right (how many of them were right), q (its words, picture and right answer, as
   one number: a question that has changed since isn't compared) }. The same words get different answers, so
   each case is asked more than once and a difference has to be bigger than chance: the cases' differences added up, against the size
   that sum has when every one of them is as likely to have gone the other way (1.64 times: 1 in 20). Gives verdict:
   - keep: more of the cases the change was made on are right, none went from always right to never, and the held-out ones, which nobody
     looks at while correcting, didn't get worse;
   - back: some got worse, or one that always worked never does now;
   - unsure: too close to call, ask each case more times. */
export function judge(before, after) {
  const was = new Map(before.map(r => [r.id, r])), both = after.filter(r => was.has(r.id) && was.get(r.id).q === r.q), rate = (r) => r.right / r.n, by = (r) => rate(r) - rate(was.get(r.id));
  const sure = (list) => { const up = list.reduce((n, r) => n + by(r), 0), luck = 1.64 * Math.sqrt(list.reduce((n, r) => n + by(r) ** 2, 0)); return Math.abs(up) > luck + 1e-9 ? Math.sign(up) : 0; };
  if (!both.length) return { verdict: 'keep', why: 'the first run of these questions, to compare the next ones with', won: [], lost: [] };
  // the held-out ones are counted here too, but never named
  const named = (list) => { const held = list.filter(r => r.held).length; return [...list.filter(r => !r.held).map(r => r.id), ...(held ? [`${held} held out`] : [])]; }, gone = both.filter(r => by(r) === -1), lost = named(gone), won = named(both.filter(r => by(r) === 1));
  const open = sure(both.filter(r => !r.held)), held = sure(both.filter(r => r.held));
  const [verdict, why] = gone.length ? ['back', `${gone.length} that always worked never ${gone.length === 1 ? 'does' : 'do'} now: ${lost.join(', ')}`] : open < 0 ? ['back', 'fewer are right'] : held < 0 ? ['back', 'the held-out cases got worse']
    : open > 0 ? ['keep', 'more are right, and nothing that always worked stopped working'] : ['unsure', 'too close to call: ask each case more times'];
  return { verdict, why, won, lost };
}
