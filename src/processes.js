/* =====================================================================
   Work stacks: what's done to a piece, step by step (the kinds and the cleaners: WORK_KINDS, cleanStacks in app-data.js).
   A stack is a list of steps on some of a piece's parts, in the order they're done. Folding its steps over what the parts start as
   (stackState) gives where it ends: how it looks, whether the parts are cut, drilled and put together, what's on them in order, and
   what's wrong with the order (checks). Each prefix of a stack is folded once and kept (STACK_MEMO), so a step changed, added, taken
   out or moved only folds again from that step down. A kit's stacks then make one guide (mergeStacks): the steps every kit shares
   (cut, drill, put together) are one step each, and each stack's own steps go where its order puts them.
   ===================================================================== */

/* ---------- One stack: the fold, and its cache ---------- */
/* base: what its parts start as: kit (made from parts Kobo cuts, else bought made), soft (a fabric cover, else wood or a hard
   surface), and the material (a board's: pine, mdf…) its checks may read. */
const STACK_MEMO = new Map(), STACK_MEMO_MAX = 500;
const STACK_STATS = { folded: 0, reused: 0 };          // steps folded and prefixes found folded, for the tests
const startState = (base) => Object.freeze({ cut: !base.kit, drilled: !base.kit, built: !base.kit, look: null, under: [], checks: [] });
function memoSet(key, state) {
  STACK_MEMO.delete(key);
  STACK_MEMO.set(key, state);
  if (STACK_MEMO.size > STACK_MEMO_MAX) STACK_MEMO.delete(STACK_MEMO.keys().next().value);      // the oldest goes first
}
function stackState(base, steps) {
  const bk = JSON.stringify(base) + '|';
  let state = startState(base), from = 0;
  for (let i = steps.length; i > 0; i--) {
    const key = bk + JSON.stringify(steps.slice(0, i)), hit = STACK_MEMO.get(key);
    if (hit) { state = hit; from = i; memoSet(key, hit); STACK_STATS.reused++; break; }
  }
  for (let i = from; i < steps.length; i++) {
    state = workStep(state, steps[i], i, base);
    STACK_STATS.folded++;
    memoSet(bk + JSON.stringify(steps.slice(0, i + 1)), state);
  }
  return state;
}
/* One step over the state before it: a new state, never the old one changed (each is kept in STACK_MEMO). at: the step's place in its
   stack, so a check can point at it. */
function workStep(state, s, at, base) {
  const K = WORK_KINDS[s.kind], st = { ...state, checks: state.checks.slice() };
  const say = (level, code, text) => st.checks.push({ level, code, at, text });
  // a step that can't go on these parts at all says so, and changes nothing else
  if (K.on === 'kit' && !base.kit) { say('stop', 'bought', `${K.name} is for pieces made from parts: this one comes made.`); return Object.freeze(st); }
  if (K.on === 'soft' && !base.soft) { say('stop', 'soft', 'Fabric goes on a cover or cushions, not on wood or a hard surface.'); return Object.freeze(st); }
  if (K.on === 'hard' && base.soft) { say('stop', 'hard', `${K.name} goes on wood or a hard surface, not on a fabric cover.`); return Object.freeze(st); }
  if (s.kind === 'cut') {
    if (st.built) say('stop', 'cut-built', 'Cut the parts before putting it together.');
    st.cut = true;
  } else if (s.kind === 'drill') {
    if (!st.cut) say('warn', 'drill-sheet', 'The holes are measured from the parts’ edges: cut the parts first, then drill them.');
    else if (st.built) say('warn', 'drill-built', 'Drill the parts before putting it together: some holes can’t be reached once it is.');
    else if (st.under.some(u => u.kind !== 'sand')) say('warn', 'drill-over', 'A drill can chip a finish or tear a film round its hole: drill first, then finish.');
    st.drilled = true;
  } else if (s.kind === 'assemble') {
    if (!st.cut) say('stop', 'assemble-uncut', 'Cut the parts before putting it together.');
    st.built = true;
  } else {
    if (s.kind === 'film' && !st.cut) say('warn', 'film-sheet', 'Film put on before cutting covers whole boards: it takes more film, and the saw goes through it.');
    const o = overOk(st.under, s, base);
    if (o) say(o.level === 'stop' ? 'stop' : 'warn', 'over', o.text);
    st.under = [...st.under, s];
    st.look = lookAfter(st.look, s);
  }
  return Object.freeze(st);
}
/* How the parts look after a step: what covers them last (a paint, a film or a fabric) in its colour; without one, the wood with the
   clearest coat on it (varnish over oil, as a varnish hides an oil's sheen) or bare once it's sanded; null with nothing done. */
const COVERS = ['paint', 'film', 'fabric'];
function lookAfter(look, s) {
  if (s.kind === 'paint') return { kind: 'paint', color: s.color };
  if (s.kind === 'film' || s.kind === 'fabric') {
    const c = s[s.kind];
    return { kind: s.kind, color: c.color, surface: c.surface, ...(c.src ? { tile: { src: c.src, aspect: c.aspect, repeat: c.repeat } } : {}) };
  }
  if (look && COVERS.includes(look.kind)) return look;
  if (s.kind === 'varnish') return { kind: 'varnish', color: null };
  if (s.kind === 'oil') return look && look.kind === 'varnish' ? look : { kind: 'oil', color: null };
  return look || { kind: 'bare', color: null };
}
/* What goes over what: whether a step can go on what's already on the parts (under: the steps before it, oldest first, the cutting
   and drilling left out), as null when it can, else { level: 'warn' or 'stop', text } said under the stack.
   TODO(owner): which steps go over which, and what to say. These are the rules Kobo gave as advice before there were stacks
   (finishNotes, kits.js) and the plainest about a film; each should come from a maker's own instructions, as the screws' holes do
   (docs/CATALOG.md): how long a paint cures before a film goes on it, whether a varnish over a film ever holds, what a primer
   needs under it. A stop keeps the stack from being saved, so keep those for what can't work at all. */
function overOk(under, s, base) {
  const last = under.filter(u => u.kind !== 'sand').slice(-1)[0] || null, has = (k) => under.some(u => u.kind === k);
  if ((s.kind === 'paint' || s.kind === 'primer') && has('oil')) return { level: 'warn', text: 'Paint doesn’t stick to oiled wood: keep one of them.' };
  if (s.kind === 'varnish' && last && last.kind === 'oil') return { level: 'warn', text: 'Most varnishes don’t grip oiled wood: check the varnish’s tin says it goes over oil, and let the oil cure a week first.' };
  if (s.kind === 'film' && last && (last.kind === 'oil' || last.kind === 'varnish')) return { level: 'warn', text: 'A film needs a smooth, sealed, dry face to stick to: not an oil, and a varnish only once it has cured.' };
  if (last && last.kind === 'film' && s.kind !== 'film') return { level: 'warn', text: s.kind === 'sand' ? 'Sanding goes through the film.' : 'Paint, oil and varnish don’t grip a vinyl film.' };
  return null;
}

/* ---------- A kit's stacks ---------- */
/* The stack a finish chosen before there were stacks makes (make.finish, cleanFinishLayers): on all of it, its layers before it's put
   together when it went on flat (when: 'before'), else after. */
function finishStack(fin) {
  const layers = fin ? fin.layers.map(l => ({ ...l })) : [], flat = !!fin && fin.when === 'before';
  return { id: 's1', on: ['all'], steps: [{ kind: 'cut' }, { kind: 'drill' }, ...(flat ? layers : []), { kind: 'assemble' }, ...(flat ? [] : layers)] };
}
/* A kit's stacks: its own (make.stacks), each with the steps every kit takes (one missing goes where it always went: the cutting first,
   the drilling after it, putting it together last); else its finish as one stack (legacy, with fin: the finish as it was kept); else
   the steps every kit takes, on all of it (legacy, no finish). */
function kitStacks(make) {
  const own = make && cleanStacks(make.stacks);
  if (!own) { const fin = cleanFinishLayers(make && make.finish); return { stacks: [finishStack(fin)], legacy: true, fin }; }
  return { stacks: own.map(st => {
    const steps = st.steps.slice();
    if (!steps.some(s => s.kind === 'cut')) steps.unshift({ kind: 'cut' });
    if (!steps.some(s => s.kind === 'drill')) steps.splice(steps.findIndex(s => s.kind === 'cut') + 1, 0, { kind: 'drill' });
    if (!steps.some(s => s.kind === 'assemble')) steps.push({ kind: 'assemble' });
    return { ...st, steps };
  }), legacy: false, fin: null };
}
/* Which stack a part is in: the one that names it (its key), else the one that names its role, else the one on all of it; -1 for none
   (its parts stay as they come). part: { key, role }. */
function stackFor(stacks, part) {
  const by = (t) => stacks.findIndex(st => st.on.includes(t));
  const k = part.key ? by(part.key) : -1;
  if (k >= 0) return k;
  const r = part.role ? by(part.role) : -1;
  return r >= 0 ? r : by('all');
}
/* A stack with its own steps replaced by a preset's: the coats after it's put together, a film before (flat; on a piece that comes
   made, its only step), a fabric by an upholsterer. cover: the film or the fabric. */
function workWithPreset(st, key, color, cover) {
  const shared = st.steps.filter(s => WORK_SHARED.includes(s.kind));
  if (key === 'film') {
    const at = shared.findIndex(s => s.kind === 'assemble');
    return { ...st, steps: at < 0 ? [...shared, { kind: 'film', film: cover }] : [...shared.slice(0, at), { kind: 'film', film: cover }, ...shared.slice(at)] };
  }
  if (key === 'fabric') return { ...st, steps: [...shared, { kind: 'fabric', fabric: cover, by: { who: 'maker', maker: null } }] };
  const layers = FINISH_PRESETS[key].layers.map(l => (l.kind === 'paint' ? { ...l, paint: null, color } : { ...l }));
  return { ...st, steps: [...shared, ...layers] };
}
/* The steps of a stack that aren't shared, as a finish (the coats, the sanding and the films; finishSteps, finishLines read it). */
const stackCoats = (steps) => steps.filter(s => !WORK_SHARED.includes(s.kind));

/* ---------- Several stacks: one guide ---------- */
/* The order of a kit's guide from its stacks: the shared steps (cut, drill, assemble) once each, and each stack's own steps between
   them as runs (the steps of one stack between two shared ones, with where they're done: on the boards before they're cut (sheet), on
   the parts laid flat (flat) or on the piece (built)). Each stack's order is a chain; the guide is an order that keeps every chain
   (a topological sort; when two runs could go next, the first stack's first). Stacks that disagree on the shared steps' order (one
   drills before it cuts, another after) can't make one guide: stop says so, and the order falls back to the shared steps in their
   usual order with each run after the shared step it follows in its own stack. */
function mergeStacks(stacks) {
  const nodes = new Map(), next = new Map(), into = new Map(), rank = new Map();
  const node = (key, v, r) => { if (!nodes.has(key)) { nodes.set(key, v); next.set(key, new Set()); into.set(key, 0); rank.set(key, r); } return key; };
  const link = (a, b) => { if (a !== null && a !== b && !next.get(a).has(b)) { next.get(a).add(b); into.set(b, into.get(b) + 1); } };
  const runsOf = stacks.map((st, si) => {
    const runs = [];
    let prev = null, run = null, cut = false, built = false, after = null;
    st.steps.forEach((s) => {
      if (WORK_SHARED.includes(s.kind)) {
        const k = node(s.kind, { kind: s.kind }, [WORK_SHARED.indexOf(s.kind), 0, 0]);
        link(prev, k); prev = k; run = null; after = s.kind;
        if (s.kind === 'cut') cut = true;
        if (s.kind === 'assemble') built = true;
        return;
      }
      if (!run) {
        run = { stack: si, steps: [], at: built ? 'built' : cut ? 'flat' : 'sheet', after };
        const k = node(`r${si}.${runs.length}`, run, [-1, si, runs.length]);
        runs.push(k); link(prev, k); prev = k;
      }
      run.steps.push(s);
    });
    return runs;
  });
  const ready = [...nodes.keys()].filter(k => into.get(k) === 0), order = [];
  const before = (a, b) => { const x = rank.get(a), y = rank.get(b); return x[1] - y[1] || x[2] - y[2] || x[0] - y[0]; };
  while (ready.length) {
    ready.sort(before);
    const k = ready.shift();
    order.push(nodes.get(k));
    for (const n of next.get(k)) { into.set(n, into.get(n) - 1); if (!into.get(n)) ready.push(n); }
  }
  if (order.length === nodes.size) return { order, stop: null };
  // a cycle: the shared steps in their usual order, each run after the shared step it follows in its own stack
  const fall = [];
  for (const anchor of [null, ...WORK_SHARED]) {
    if (anchor) fall.push({ kind: anchor });
    runsOf.forEach(runs => runs.forEach(k => { if (nodes.get(k).after === anchor) fall.push(nodes.get(k)); }));
  }
  return { order: fall, stop: 'Every part is cut, drilled and put together at the same time: keep cutting, drilling and putting it together in the same order in each stack.' };
}
/* Who does a shared step: the first stack's say (a maker, or the shop for the cutting), else you. */
const sharedBy = (stacks, kind) => { for (const st of stacks) { const s = st.steps.find(x => x.kind === kind && x.by); if (s) return s.by; } return null; };

/* ---------- A run's steps in the guide ---------- */
/* How much a film is cut bigger than the face it covers, all round, to wrap its edges and be trimmed.
   TODO(owner): from the film maker's own instructions; 2 cm until then. */
const FILM_WRAP = 0.02;
/* A run's steps as the guide says them (finishSteps for its coats, a film's own step, a maker's in place of theirs). o: finishSteps'
   options, it: what the stack is on, said ("the doors and drawer fronts"; left out when it's on all of it). Steps on the boards or
   the parts laid flat show every board in the 3D (all, boards), as the cutting does. */
function runSteps(run, o) {
  const flat = run.at !== 'built', out = [], steps = run.steps;
  const its = o.it || (run.at === 'sheet' ? 'the boards' : flat ? 'the parts' : 'it');
  // runs of steps by who does them: yours in turn, a maker's as one step each
  const segs = [];
  for (const s of steps) {
    const who = s.by && s.by.who === 'maker' ? 'maker' : 'you', last = segs[segs.length - 1];
    if (last && last.who === who) last.steps.push(s); else segs.push({ who, steps: [s] });
  }
  segs.forEach((seg, j) => {
    const lead = j === 0, end = j === segs.length - 1;
    if (seg.who === 'maker') { out.push({ text: makerStep(seg.steps, its, o, run.at === 'built') }); return; }
    // yours: the coats in turn (finishSteps: the sanding said first, so a sanding after a coat starts its own), a film on its own
    let cur = [], said = false;
    const flush = (closing) => {
      if (!cur.length) return;
      out.push(...finishSteps({ layers: cur }, { ...o, flat, it: o.it || (run.at === 'sheet' ? 'the boards' : undefined), lead: lead && !said, end: end && closing }));
      said = true; cur = [];
    };
    seg.steps.forEach((s, i) => {
      const closing = i === seg.steps.length - 1;
      if (s.kind === 'film' || s.kind === 'fabric') { flush(false); out.push({ text: coverStep(s, its) }); said = true; return; }
      if (s.kind === 'sand' && cur.some(x => x.kind !== 'sand')) flush(false);
      cur.push(s);
      if (closing) flush(true);
    });
  });
  return flat ? out.map(x => ({ ...x, all: true, boards: true })) : out;
}
/* A film's or a fabric's step, said plainly: the film cut bigger and smoothed on from the middle out, wrapped round the edges and
   trimmed; a fabric is an upholsterer's work, so it says what to take them. */
function coverStep(s, its) {
  const c = s[s.kind], name = [c.shop, c.name].filter(Boolean).join(' ');
  if (s.kind === 'fabric') return `Have ${its} covered in ${name}${s.metres ? ` (${uLen(s.metres)})` : ''}: take the fabric to an upholsterer with the piece, or have them order it.`;
  return `Cover ${its} with ${name}: wipe ${its === 'it' ? 'it' : 'them'} clean and dry, cut each piece of film ${uLen(FILM_WRAP, 'cut')} bigger all round than the face it covers, peel the backing off a hand’s width at a time and smooth the film on from the middle out with a felt squeegee, pricking any bubble with a pin. Fold it round the edges and trim it with a sharp knife.`;
}
/* A maker's step: what they do, and where to find one (Makers, by the service). built: on the piece put together, which goes to them
   whole; else the boards or the parts. */
function makerStep(steps, its, o, built) {
  const did = steps.map(s => s.kind === 'sand' ? `sanded at ${s.grit} grit` : s.kind === 'primer' ? 'primed' : s.kind === 'paint' ? `painted${s.paint ? ` in ${s.paint.name}` : ''}`
    : s.kind === 'oil' ? 'oiled' : s.kind === 'varnish' ? 'varnished' : s.kind === 'film' ? `covered in ${s.film.name}` : s.kind === 'fabric' ? `upholstered in ${s.fabric.name}` : WORK_KINDS[s.kind].name.toLowerCase());
  const names = [...new Set(steps.map(s => s.by && s.by.maker && o.makers && o.makers[s.by.maker]).filter(Boolean))];
  const them = built ? 'it' : 'them';
  return `Have ${its} ${andList([...new Set(did)])} by ${names.length ? andList(names) : 'a maker'}: take ${them} with this list and what Shopping says to buy for ${them}. Makers lists who does this near you.`;
}

/* ---------- A kit's work, for cabinetKit ---------- */
/* A kit's stacks (kitStacks), the guide's order (mergeStacks), and how many of the guide's steps come before it's put together (pre:
   the cutting, the drilling and what's done to the boards or the parts laid flat) and after it (post: the touch-up when anything went
   on flat, then what's done to the piece; or, with no work chosen at all, the one step it always had). touch: the runs on the boards
   or the parts laid flat that sand or coat them, which make the touch-up step; generic: none chosen (the one step and three lines). */
const COATED = ['sand', 'primer', 'paint', 'oil', 'varnish'];
function kitWork(make) {
  const { stacks, legacy, fin } = kitStacks(make), m = mergeStacks(stacks);
  const ai = m.order.findIndex(e => e.kind === 'assemble'), count = (e) => (e.kind ? 1 : runSteps(e, { mat: 'pine' }).length);
  const touch = m.order.slice(0, Math.max(0, ai)).filter(e => !e.kind && e.steps.some(s => COATED.includes(s.kind)));
  const generic = legacy && !fin;
  return { stacks, legacy, fin, order: m.order, stop: m.stop, touch, generic,
    pre: m.order.slice(0, Math.max(0, ai)).reduce((n, e) => n + count(e), 0),
    post: m.order.slice(ai + 1).reduce((n, e) => n + count(e), 0) + (touch.length ? 1 : 0) + (generic ? 1 : 0) };
}
/* What a stack covers: the roles and parts it names, and when it's on all of it, the roles no other stack names; null when that's
   every role the piece has (it's on all of it). roles: the piece's. */
function stackCovers(stacks, i, roles) {
  const st = stacks[i];
  if (!st.on.includes('all')) return st.on;
  const others = new Set(stacks.flatMap((x, j) => (j === i ? [] : x.on)));
  if (roles.every(r => !others.has(r))) return null;
  return [...new Set([...st.on.filter(t => t !== 'all'), ...roles.filter(r => !others.has(r))])];
}
/* What a stack is on, said in a step ("the doors and the drawer fronts"); nothing when it's on all of it, so the steps say "it". */
const ROLE_SAID = { carcass: 'the box and its shelves', front: 'the drawer fronts', door: 'the doors', back: 'the back', box: 'the drawers’ boxes' };
function stackSaid(stacks, i, roles, byKey) {
  const on = stacks[i] ? stackCovers(stacks, i, roles) : null;
  if (!on) return undefined;
  const names = [...new Set(on.map(t => ROLE_SAID[t] || (byKey && byKey.get(t) ? `the ${byKey.get(t).name.toLowerCase()}` : null)).filter(Boolean))];
  return names.length ? andList(names) : undefined;
}
/* A board's faces a film covers, as pieces to cut from a roll: the faces a coat covers (finishFaces: both faces of a front, a door or
   the box's boards, the back's front face), each FILM_WRAP bigger all round so it wraps the edges. */
function filmFaces(b) {
  const n = b.role === 'door' || b.role === 'front' || b.role === 'carcass' ? 2 : b.role === 'back' ? 1 : 0;
  return Array.from({ length: n }, () => ({ letter: b.letter, a: Math.max(b.a, b.b) + 2 * FILM_WRAP, b: Math.min(b.a, b.b) + 2 * FILM_WRAP }));
}
/* A piece too wide or too long for a roll, as strips that are (joined edge to edge on the face); a roll's own pieces as they are. */
function filmStrips(parts, rollW, rollL) {
  return parts.flatMap(p => {
    const across = Math.ceil(p.b / rollW - 1e-9), along = Math.ceil(p.a / rollL - 1e-9);
    return Array.from({ length: Math.max(1, across) * Math.max(1, along) }, () => ({ letter: p.letter, a: p.a / Math.max(1, along), b: p.b / Math.max(1, across) }));
  });
}
/* What a kit's films need in Shopping: for each film, its rolls, from its pieces laid on them (sheetPlan, no kerf: a knife cuts it),
   and the area they cover; a film put on before the boards are cut covers the whole sheets the stack's parts are cut from (the kit
   plans them apart, cabinetKit), each on as many faces as its parts need. Each by its own link, like a library paint. list: each
   stack's steps, its parts' film pieces and its own sheets ({len, wid, faces}). */
function filmLines(list) {
  const by = new Map();
  for (const x of list) x.steps.forEach((s, i) => {
    if (s.kind !== 'film') return;
    const sheet = x.steps.findIndex(y => y.kind === 'cut') > i;
    const g = by.get(s.film.ref) || { film: s.film, parts: [] };
    if (sheet) { for (const sh of x.sheets) for (let k = 0; k < sh.faces; k++) g.parts.push({ letter: 'sheet', a: sh.len, b: sh.wid }); }
    else g.parts.push(...x.parts);
    by.set(s.film.ref, g);
  });
  return [...by.values()].filter(g => g.parts.length).map(g => {
    const f = g.film, strips = filmStrips(g.parts, f.rollW, f.rollL), rolls = sheetPlan(strips, f.rollW, f.rollL, 0).length;
    const area = g.parts.reduce((a, p) => a + p.a * p.b, 0);
    return [[`Adhesive film: ${[f.shop, f.name].filter(Boolean).join(' ')}`, null, 'sticky-note'], `${plural(rolls, 'roll')} of ${uLen(f.rollW)} × ${uRun(f.rollL)} · ${uArea(area)} with the edges`,
      ...(f.url ? [{ url: f.url, amazon: onAmazon(f.url), maker: f.shop || 'its shop', ref: f.ref, item: [f.shop, f.name].filter(Boolean).join(' '), swatch: f.color }] : [])];
  });
}
/* A film's tools, when you put it on yourself. No listing of its own yet (docs/CATALOG.md: every tool is one amazon.es product). */
const FILM_TOOLS = ['A felt squeegee and a sharp craft knife', null, 'slice'];

/* What a kit's coats need in Shopping, from all its stacks: one stack's are finishLines' own (its filler, sandpaper, tins and cloths);
   several stacks' share the filler, the sandpaper (each grit any of them sands with, sheets for the area they sand) and the cloths,
   and a coat that's the same purchase on two stacks (its kind, its coats, the same paint or colour) is counted once for both areas.
   list: each stack's coats (layers, the films and fabrics left out) and the area they cover. */
function workLines(list) {
  const on = list.filter(x => x.layers.length && x.area > 0);
  if (!on.length) return [];
  if (on.length === 1) return finishLines({ layers: on[0].layers }, on[0].area);
  const out = [[SUPPLIES.filler, 'a small tub']];
  const grits = [...new Set(on.flatMap(x => finishGrits({ layers: x.layers })))].sort((a, b) => a - b);
  const sanded = on.filter(x => finishGrits({ layers: x.layers }).length).reduce((a, x) => a + x.area, 0);
  const sheets = Math.max(1, Math.ceil(sanded / 1.5)), packs = Math.ceil(sheets / SAND_EACH);
  if (grits.length) out.push([[`Sandpaper, ${andList(grits.map(String))} grit`, ...SUPPLIES.sand.slice(1)], `${plural(sheets, 'sheet')} of each${packs > 1 ? `: ${packs} packs` : ''}`]);
  // each coat once, by what's bought: in the order coats go on (FINISH_ORDER), the first stack's first
  const groups = new Map();
  for (const x of on) for (const l of x.layers) {
    if (l.kind === 'sand') continue;
    const key = [l.kind, l.coats, l.kind === 'paint' ? (l.paint ? paintKey(l.paint) : l.color) : ''].join('|');
    const g = groups.get(key) || { l, area: 0 };
    g.area += x.area;
    groups.set(key, g);
  }
  const order = [...groups.values()].sort((a, b) => FINISH_ORDER.indexOf(a.l.kind) - FINISH_ORDER.indexOf(b.l.kind));
  for (const { l, area } of order) {
    out.push(l.kind === 'paint' ? paintLine(l, finishAmount(l, area)) : [SUPPLIES[l.kind], finishAmount(l, area)]);
  }
  if (order.some(g => g.l.kind === 'oil')) out.push([SUPPLIES.cloth, 'a pack']);
  return out;
}

/* ---------- Where a piece's work leaves it, for the room ---------- */
/* How a part of a piece looks once its work is done (its stack's end, stackState): a Kobo cabinet's by the part's role or key (its
   finish kept before there were stacks reads as one stack, kitStacks), a product's by its slot (main or trim; soft: it's a fabric
   cover). Null when no stack covers it or nothing on it changes how it looks: the piece is drawn as it always was. */
/* How a Kobo cabinet's stack i leaves its parts. One with nothing on it, in a piece whose other parts are painted or covered, is the
   bare board (a black trolley's wooden top): the piece's own colour is by then its paint's. */
function kitLook(stacks, i, material) {
  const end = (st) => stackState({ kit: true, soft: false, material }, st.steps).look, look = end(stacks[i]);
  return look || (stacks.some((st, j) => j !== i && COVERS.includes((end(st) || {}).kind)) ? { kind: 'bare', color: null } : null);
}
function workLook(p, part) {
  const make = p && p.make;
  if (!make) return null;
  if (isCabinet(p)) {
    const { stacks } = kitStacks(make), i = stackFor(stacks, part), b = boardOf('main', make.main);
    return i < 0 ? null : kitLook(stacks, i, b ? b.board.material : 'pine');
  }
  const stacks = cleanStacks(make.stacks), i = stacks ? stackFor(stacks, part) : -1, slot = productSlots(p).find(s => s.id === part.role);
  return i < 0 ? null : stackState({ kit: false, soft: slot ? slot.soft : !!part.soft }, stacks[i].steps).look;
}
/* Whether some of a Kobo cabinet's boards (its fronts, or any named by its key: a top, one door) are in another stack than its box, so the room draws its boards one by one
   (buildCabinet) to show them. */
function workSplits(p) {
  const stacks = p && p.make && isCabinet(p) ? cleanStacks(p.make.stacks) : null;
  if (!stacks) return false;
  const box = stackFor(stacks, { role: 'carcass' });
  return ['front', 'door'].some(role => stackFor(stacks, { role }) !== box) || stacks.some((st, i) => i !== box && st.on.some(t => t === 'top' || t === 'lid' || /^side-|:/.test(t)));
}

/* ---------- Bought furniture's work, in the room ---------- */
/* The bought furniture that can be worked on (painted, oiled, wrapped in a film, re-covered in a fabric): not a cot (only paints made
   for toys go on what a child chews), a lamp, a rug or a plant. */
const WORK_PIECES = new Set(['sofa', 'bed', 'wardrobe', 'dresser', 'bookcase', 'table', 'chair', 'box']);
const canWork = (p) => !!p && WORK_PIECES.has(p.kind) && !isCabinet(p) && p.kind !== SPACE_KIND;
/* A bought piece's two parts its work goes on, named for its kind: the main one (what the product's surface is: a sofa's cover, a
   table's top) and its trim (the legs or the frame, the product's trim). The main one is soft, a fabric, when the product's surface
   is a fabric, else when its kind is one the room draws in fabric (a sofa, a bed); the trim never is. */
const SLOT_NAMES = { sofa: ['The cover', 'The legs'], bed: ['The headboard and frame', 'The legs'], wardrobe: ['The body and doors', 'The plinth'],
  dresser: ['The body and fronts', 'The legs'], bookcase: ['The shelves and sides', 'The frame'], table: ['The top', 'The legs'],
  chair: ['The seat', 'The frame and legs'], box: ['The body', 'The trim'] };
const SOFT_KINDS = new Set(['sofa', 'bed']);
/* A shop's bed is a frame to paint unless the shop says it's upholstered: its surface, else its name (22 of IKEA España's 25 beds are
   wood, boards or metal; the other three are "tapizado"). Kobo's own bed is drawn upholstered. */
const softPart = (p) => (p.surface ? hasKey(FABRIC_SURFACES, p.surface) : p.kind === 'bed' && !p.editable ? /tapizad|upholster|entapissat/i.test(p.name || '') : SOFT_KINDS.has(p.kind));
function productSlots(p) {
  const n = SLOT_NAMES[p.kind] || SLOT_NAMES.box, soft = softPart(p);
  return [{ id: 'main', name: n[0], soft }, { id: 'trim', name: n[1], soft: false }];
}
/* The faces of a bought piece's part that its size gives (the shop's width, depth and height, nothing more): a cupboard's front, sides
   and top; open shelves' sides and top; a table's top. Null for what its size can't give (a chair's seat, a cover, the legs): its
   coats and films aren't counted, and Shopping says to ask. Each face { letter, a, b } in metres, its long side a. */
function productFaces(p, slot) {
  if (slot !== 'main') return null;
  const { w, d, h } = p, f = (x, y) => ({ letter: '', a: Math.max(x, y), b: Math.min(x, y) });
  if (p.kind === 'wardrobe' || p.kind === 'dresser' || p.kind === 'box') return [f(w, h), f(d, h), f(d, h), f(w, d)];
  if (p.kind === 'bookcase') return [f(d, h), f(d, h), f(w, d)];
  if (p.kind === 'table') return [f(w, d)];
  return null;
}
/* A bought piece's work: its stacks (each on one of its parts), where each ends (stackState: its look and its checks) and the faces
   and area its coats cover (productFaces; area 0 when its size can't give them). */
function productWork(p) {
  const slots = productSlots(p), stacks = (p.make && cleanStacks(p.make.stacks)) || [];
  const slotOf = (st) => slots.find(s => st.on.includes(s.id)) || slots[0], faces = stacks.map(st => productFaces(p, slotOf(st).id));
  return { slots, stacks, slotOf, faces, ends: stacks.map(st => stackState({ kit: false, soft: slotOf(st).soft }, st.steps)),
    areas: faces.map(fs => (fs ? fs.reduce((a, x) => a + x.a * x.b, 0) : 0)) };
}
/* What a bought piece's work needs bought, for n of it, as rows of the room's Shopping ({ key, name, sub, cost, url, ref, color }):
   each stack's coats (workLines over the area its size gives), films (rolls for its faces, each edge FILM_WRAP longer) and fabrics
   (the metres typed, at the shop's price a metre). A part its size can't measure says to ask. Bought whoever does the work. */
function productBuys(p, n = 1) {
  const W = productWork(p), out = [];
  W.stacks.forEach((st, i) => {
    const slot = W.slotOf(st), fs = W.faces[i], area = W.areas[i] * n, key = `${p.ref || p.name}|${st.id}|`;
    const sub = (t) => `For ${n > 1 ? `${n} × ` : ''}${p.name}: ${slot.name.toLowerCase()} · ${t}`;
    const layers = st.steps.filter(s => COATED.includes(s.kind));
    if (layers.length && area > 0) {
      for (const [s, amount, buy] of workLines([{ layers, area }])) {
        if (s === SUPPLIES.filler) continue;           // a bought piece has no screws' holes to fill
        const it = s[1] || null, name = buy && buy.item ? buy.item : it ? it[1] : s[0];
        out.push({ key: key + s[0], name, sub: sub(name === s[0] ? amount : `${s[0]}: ${amount}`), cost: null,
          url: buy ? buy.url : it ? it[0] : null, ref: buy ? buy.ref || null : null, color: buy ? buy.swatch || null : null });
      }
    } else if (layers.some(s => s.kind !== 'sand')) {
      const coats = layers.filter(s => s.kind !== 'sand');
      out.push({ key: key + 'coats', name: andList(coats.map(s => (s.kind === 'paint' ? (s.paint ? s.paint.name : 'Furniture paint in your colour') : WORK_KINDS[s.kind].name))).replace(/^./, c => c.toUpperCase()),
        sub: sub('Kobo can’t measure this part from its size: ask the shop how much it takes'), cost: null, url: null, ref: null, color: (coats.find(s => s.kind === 'paint') || {}).color || null });
    }
    for (const s of st.steps) {
      if (s.kind === 'film') {
        const f = s.film;
        if (!fs) { out.push({ key: key + 'film' + f.ref, name: [f.shop, f.name].filter(Boolean).join(' '), sub: sub('Kobo can’t measure this part from its size: ask the shop how many rolls'), cost: null, url: f.url, ref: f.ref, color: f.color }); continue; }
        const parts = Array.from({ length: n }, () => fs.map(x => ({ ...x, a: x.a + 2 * FILM_WRAP, b: x.b + 2 * FILM_WRAP }))).flat();
        const rolls = sheetPlan(filmStrips(parts, f.rollW, f.rollL), f.rollW, f.rollL, 0).length;
        out.push({ key: key + 'film' + f.ref, name: [f.shop, f.name].filter(Boolean).join(' '), sub: sub(`${plural(rolls, 'roll')} of ${uLen(f.rollW)} × ${uRun(f.rollL)}`),
          cost: f.price !== null ? rolls * f.price : null, url: f.url, ref: f.ref, color: f.color });
      }
      if (s.kind === 'fabric') {
        const f = s.fabric, m = s.metres ? Math.round(s.metres * n * 10) / 10 : null;
        out.push({ key: key + 'fabric' + f.ref, name: [f.shop, f.name].filter(Boolean).join(' '), sub: sub(m ? `${m} m` : 'ask your upholsterer how many metres'),
          cost: m && f.price !== null ? m * f.price : null, url: f.url, ref: f.ref, color: f.color });
      }
    }
  });
  return out;
}

/* ---------- A part's timeline: from the board as bought to where it ends ----------
   The owner, 9 December 2026: "a user buys a piece of wood, cuts it to shape, sands it, adds holes for screws, and finally paints it.
   The final piece is what is shown in the furniture assembly. Double click to see a scrollable transformation timeline", and "from
   the same piece of wood many parts could be cut". Each stage is a state the stack's fold already kept (STACK_MEMO), shown in the
   guide's 3D (assembly.jsx, asmTimeline). */
/* Every state a stack goes through: as its parts start, then after each step (n + 1 of them), the last the stack's end. Folding it
   once keeps every prefix, so each stage is read from the cache, not folded again. */
function stackStages(base, steps) {
  stackState(base, steps);
  return [startState(base), ...steps.map((_, i) => stackState(base, steps.slice(0, i + 1)))];
}
/* Whether a part shows its stack's coats, films and fabrics: a drawer's box and the back only when its stack names it (its role or its
   key) or the finish's own rule counts their faces (finishFaces); every other board always. The guide's looks (asmLookMats) and a
   part's timeline both read it. */
function partTakesWork(stacks, si, role, key) {
  if (role !== 'box' && role !== 'back') return true;
  const st = si >= 0 ? stacks[si] : null;
  return (!!st && (st.on.includes(role) || (!!key && st.on.includes(key)))) || finishFaces({ role, a: 1, b: 1, t: 0.018 }) > 0;
}
/* What a step is called, in the Work section's rows and a part's timeline. */
function workTitle(s) {
  if (s.kind === 'sand') return `Sanding, ${s.grit} grit`;
  if (s.kind === 'paint') return `Paint: ${s.paint ? s.paint.name : 'any furniture paint'}`;
  if (s.kind === 'film') return `Film: ${s.film.name}`;
  if (s.kind === 'fabric') return `Fabric: ${s.fabric.name}`;
  if (s.kind === 'cut' && s.by && s.by.who === 'shop') return 'Cut by the shop';
  return WORK_KINDS[s.kind].name;
}
/* A primer, which the room doesn't draw (lookAfter leaves it out: the paint over it is what shows), shown white in a timeline until
   the next coat that does show. */
const PRIMER_LOOK = Object.freeze({ kind: 'primer', color: '#f1efe9' });
const SHOWS = ['paint', 'film', 'fabric', 'oil', 'varnish'];
/* A part of a Kobo cabinet from the sheet it's cut from to its place in the piece: its sheet (every part cut from it, this one marked,
   and the saw's order, sheetCuts) and its stages, the first the board as bought, then each step of the part's own stack (stackFor)
   that changes it. Each stage: its kind, title, what it says, who does it (you, a maker, the shop), where the part is once it's done
   (pose: on the sheet, flat on its own, or in its place, built), its state (the cache's), how it looks then (look: null for the
   board as it comes), the guide's step it's done in (step, from 1; null for the board as bought) and the stack's step (work). A drill stage only when the
   part has holes drilled with the rest, cut through it or not (not only the ones drilled as it goes together); coats only on a part that takes them
   (partTakesWork); a part nothing covers ends "in the piece's colour", which is how the guide and the room draw it (not a drawer's
   box or the back, drawn as their board comes). Null for a part
   that isn't cut from a sheet (legs, hardware, a KALLAX's panels). */
function partTimeline(kit, key) {
  const st = kit && kit.stock, W = kit && kit.work, pc = kit && kit.pieces.find(p => p.key === key && p.frame);
  if (!pc || !st || st.kind !== 'sheets' || !W) return null;
  const list = pc.thin ? st.thin : st.list, B = pc.thin ? st.back : st.main, at = list.findIndex(sh => sh.cuts.some(c => c.key === key));
  if (at < 0) return null;
  const sheet = list[at], cut = sheet.cuts.find(c => c.key === key), board = kit.boards && kit.boards[pc.thin ? 'back' : 'main'];
  const role = pc.role || 'carcass', si = stackFor(W.stacks, { key, role }), steps = si >= 0 ? W.stacks[si].steps : [];
  const base = { kit: true, soft: false, material: W.material }, states = stackStages(base, steps), takes = partTakesWork(W.stacks, si, role, key);
  const drilled = pc.holes.filter(h => h.kind !== 'joint').length, joints = pc.holes.filter(h => h.kind === 'joint').length;
  const guideStep = (s) => {
    const k = W.order.findIndex(e => (e.kind ? e.kind === s.kind : e.steps.includes(s)));
    return k >= 0 && W.orderAt ? W.orderAt[k] : null;
  };
  const saw = sheetCuts(sheet, B.len, B.wid);
  const stages = [{ kind: 'bought', title: board ? board.name : pc.thin ? 'Back board' : 'Board', by: board ? board.shop || null : null, pose: 'sheet', state: states[0], look: null, step: null,
    say: `Sheet ${at + 1} of ${list.length}, ${uLen(B.len, 'cut')} × ${uLen(B.wid, 'cut')}: ${plural(sheet.cuts.length, 'part')} come from it, ${pc.name.toLowerCase()} ${pc.letter} among them` }];
  let primed = false, built = false, cutDone = false;
  steps.forEach((s, i) => {
    const state = states[i + 1], by = s.by ? s.by.who : 'you';
    if (s.kind === 'primer') primed = true; else if (SHOWS.includes(s.kind)) primed = false;
    if (s.kind === 'assemble') built = true;
    if (s.kind === 'cut') cutDone = true;
    const look = !takes ? null : primed && (!state.look || state.look.kind === 'bare') ? PRIMER_LOOK : state.look;
    const pose = built ? 'built' : cutDone ? 'flat' : 'sheet', common = { kind: s.kind, title: workTitle(s), by, pose, state, look, step: guideStep(s), work: s };
    if (s.kind === 'cut') stages.push({ ...common, say: `To ${uLen(cut.w, 'cut')} × ${uLen(cut.h, 'cut')}: ${plural(saw.length, 'saw cut')} free the ${plural(sheet.cuts.length, 'part')} on its sheet, the strips first` });
    else if (s.kind === 'drill') { if (drilled) stages.push({ ...common, say: `${plural(drilled, 'hole')} drilled flat${joints ? `, ${joints} more as it goes together` : ''}` }); }
    else if (s.kind === 'assemble') stages.push({ ...common, say: `Into its place in the piece${joints ? `, ${plural(joints, 'hole')} drilled as it’s clamped` : ''}` });
    else if (takes) stages.push({ ...common, say: s.kind === 'sand' ? `${s.grit} grit${pose === 'sheet' ? ', the whole board' : ''}` : WORK_KINDS[s.kind].coats ? plural(s.coats, 'coat')
      : s.kind === 'film' ? [s.film.shop, s.film.code].filter(Boolean).join(' · ') || 'Its shop’s film' : '' });
  });
  const last = stages[stages.length - 1];
  // drawn in the piece's colour with nothing on it, as asmLookMats draws it: every board but a drawer's box and the back (bare)
  if (takes && role !== 'box' && role !== 'back' && !states[states.length - 1].look && !(kit.work && kit.work.ends.some(e => e.look && COVERS.includes(e.look.kind)))) stages.push({ kind: 'colour', title: 'In the piece’s colour', by: null, pose: 'built', state: last.state, look: { kind: 'room', color: kit.finish || null },
    step: null, say: 'No finish chosen yet: Kobo draws it in the colour chosen for the piece.' });
  return { part: { key, letter: pc.letter, name: pc.name, thin: !!pc.thin, cut: { x: cut.x, y: cut.y, w: cut.w, h: cut.h } },
    sheet: { board: board ? board.name : null, len: B.len, wid: B.wid, t: pc.frame.t, index: at, of: list.length, dir: sheet.dir, saw,
      cuts: sheet.cuts.map(c => ({ key: c.key, letter: c.letter, x: c.x, y: c.y, w: c.w, h: c.h, me: c.key === key })) }, stages };
}
/* How a board lies flat on the sheet it's cut from, as a rotation from where it is in the piece (pure numbers, like movePose): its
   thickness up, its side as long as the cut's w along the sheet's length (x), the cut's h across it (z), and its face with more holes
   drilled into it up (holes: the part's, kits.js). m: the rotation's 3 × 3 matrix, row by row (a column for each of the board's own
   axes, x, y, z); up: that face. */
function layFlat(frame, cut, holes = []) {
  const ax = ['x', 'y', 'z'], a = ax.indexOf(frame.thin), rest = [0, 1, 2].filter(i => i !== a);
  const b = rest.reduce((best, i) => (Math.abs(frame.s[i] - cut.w) < Math.abs(frame.s[best] - cut.w) ? i : best), rest[0]), c = rest.find(i => i !== b);
  const on = (face) => holes.filter(h => h.face === face && h.kind !== 'joint' && !h.edge).length;
  const sy = on(frame.faces[0]) > on(frame.faces[1]) ? -1 : 1, sz = 1;
  // the sign of the permutation taking the board's axes (b, a, c) to the world's (x, y, z), so the rotation's determinant is +1
  const perm = [b, a, c], inv = perm.reduce((n, p, i) => n + perm.slice(i + 1).filter(q => q < p).length, 0), sx = (inv % 2 ? -1 : 1) * sy * sz;
  const m = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  m[0 * 3 + b] = sx; m[1 * 3 + a] = sy; m[2 * 3 + c] = sz;
  return { m, up: frame.faces[sy > 0 ? 1 : 0] };
}
/* A bought piece's part (its slot, main or trim: productSlots) from how it's bought to where its work leaves it: the first stage as the
   shop sells it (its colour and surface, or its trim's; look null for a part the room draws in its own way, legs with no trim given),
   then each step of its stack that can go on it, each with the look the cache keeps. Null for a slot the piece hasn't got. */
function productTimeline(p, slot) {
  const S0 = productSlots(p).find(s => s.id === slot);
  if (!S0) return null;
  const stacks = (p.make && cleanStacks(p.make.stacks)) || [], si = stackFor(stacks, { role: slot }), steps = si >= 0 ? stacks[si].steps : [];
  const base = { kit: false, soft: S0.soft }, states = stackStages(base, steps);
  const was = slot === 'main' ? { color: p.color, surface: p.surface || null } : p.trim ? { color: p.trim.color, surface: p.trim.surface || null } : null;
  const stages = [{ kind: 'bought', title: 'As bought', by: null, pose: 'built', state: states[0], step: null, look: was ? { kind: 'bought', ...was } : null,
    say: `${S0.name}, as ${p.shop || 'its shop'} sells it` }];
  steps.forEach((s, i) => {
    const state = states[i + 1];
    if (state.checks.some(c => c.at === i && c.level === 'stop')) return;      // a step that can't go on this part changes nothing
    stages.push({ kind: s.kind, title: workTitle(s), by: s.by ? s.by.who : 'you', pose: 'built', state, step: null, look: state.look, work: s,
      say: s.kind === 'sand' ? `${s.grit} grit` : WORK_KINDS[s.kind].coats ? plural(s.coats, 'coat')
        : s.kind === 'film' ? [s.film.shop, s.film.code].filter(Boolean).join(' · ') || 'Its shop’s film'
        : s.kind === 'fabric' ? `${[s.fabric.shop, s.fabric.code].filter(Boolean).join(' · ') || 'Its shop’s fabric'}${s.metres ? ` · ${s.metres} m` : ''}` : '' });
  });
  return { part: { slot, name: S0.name, soft: S0.soft }, stages };
}
