/* How close a design is to the right one, by what you see from the front: no browser and no model, plain numbers the tests check.
   A design is Kobo's (src/design.js): size, base, rows, pull. lib: that file's solveRows, layCells and doorLeaves. */
const KINDS = { drawer: ['drawer', 'drawers'], door: ['door', 'doors'], open: ['open space', 'open spaces'], closed: ['closed front', 'closed fronts'] };
const BASES = { legs: 'on legs', plinth: 'on a plinth', castors: 'on castors', none: 'straight on the floor', wall: 'on the wall' };
const PULLS = { knob: 'knobs', handle: 'handles', none: 'no knobs or handles' };

/* The front as rectangles, from 0 to 1 across and up: every drawer, every door's leaf, every open space and closed front, and the base.
   body: without the base, when nobody said what it stands on. */
export function frontOf(design, lib, { body = false, t = 0.018 } = {}) {
  const lay = lib.solveRows(design, t), { w, h } = design.size, y0 = body ? lay.baseH : 0, out = [];
  const add = (kind, r) => out.push({ kind, x0: r.x0 / w + 0.5, x1: r.x1 / w + 0.5, y0: (r.y0 - y0) / (h - y0), y1: (r.y1 - y0) / (h - y0) });
  if (!body && lay.baseH > 0) add('base', { x0: -w / 2, x1: w / 2, y0: 0, y1: lay.baseH });
  for (const c of lib.layCells(lay)) {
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
   1), facts (each { what, ok }), diffs (what's different, in words a person can act on) and right (rightEnough). */
export function score(got, want, lib, { skip = ['runners'] } = {}) {
  const body = skip.includes('base'), A = frontOf(want, lib, { body }), B = frontOf(got, lib, { body }), { share, pair } = frontMatch(B, A);
  const facts = [], diffs = [], fact = (what, ok, say) => { facts.push({ what, ok }); if (!ok) diffs.push(say); };
  for (const k of ['w', 'd', 'h']) { const off = Math.abs(got.size[k] - want.size[k]); fact('size', off <= 0.006, `${{ w: 'Width', d: 'Depth', h: 'Height' }[k]} ${cm(got.size[k])}, should be ${cm(want.size[k])}`); }
  const count = (f, kind) => f.filter(r => r.kind === kind).length, many = (n, kind) => (n ? `${n} ${KINDS[kind][n === 1 ? 0 : 1]}` : `no ${KINDS[kind][1]}`);
  for (const kind of Object.keys(KINDS)) { const g = count(B, kind), w = count(A, kind); fact(kind, g === w, `${capital(many(g, kind))}, should be ${w ? w : 'none'}`); }
  if (!body) fact('base', got.base.type === want.base.type, `Stands ${BASES[got.base.type]}, should stand ${BASES[want.base.type]}`);
  if (!skip.includes('pull')) fact('pull', got.pull === want.pull, `${capital(PULLS[got.pull])}, should have ${PULLS[want.pull]}`);
  if (!skip.includes('runners')) fact('runners', got.runners === want.runners, `Runners ${got.runners}, should be ${want.runners}`);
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
