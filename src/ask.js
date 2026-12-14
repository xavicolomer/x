/* =====================================================================
   Ask Kobo (ui/studio/ask.jsx): a chat in the studio that knows the open home. The person's words go to the API (POST /api/me/ask,
   infra/lambda/ask.mjs) with the home's facts (homeFacts: its rooms, walls, openings, pieces and free stretches, in the person's
   units, each named by a short id). The model answers with one action from a closed set (ASK_ACTS) or with a reply. Kobo runs the
   action here (ASK_RUN), working out every number with its own sums (plans.js, fits.js), and sends the results back for the reply,
   which may use only numbers Kobo gave or the person wrote (numbersOk). The model never does arithmetic, never names a product it
   wasn't given and never writes a coordinate. A message costs one AI credit; its later rounds carry its ask id and the same
   words, so they're free, up to ASK_ROUNDS answers in all (api.mjs counts them too).
   ===================================================================== */
/* The actions the model may choose: the same list as ASK_ACTS in infra/lambda/ask.mjs (ask.test.mjs holds them equal), and what a
   sum can add up, the same as SUM_WHATS there. */
const ASK_ACTS = ['sum', 'pass', 'find', 'design', 'decorate', 'furnish'];
const SUM_WHATS = ['floor', 'walls', 'paint', 'paper', 'flooring', 'mouldings', 'shopping', 'free'];
/* Answers one message may take, exchanges of the chat sent with it, and the most the facts and the results may weigh, in bytes of
   JSON: the API's own limits (api.mjs: ASK_ROUNDS, ASK_HISTORY, MAX_FACTS, MAX_RESULTS). */
const ASK_ROUNDS = 4, ASK_HISTORY = 4, MAX_FACTS = 24 * 1024, MAX_RESULTS = 12 * 1024, ASK_OPTIONS = 6;   // ASK_OPTIONS: a question's options, a flat's rooms

/* ---------- The facts ----------
   Lengths in the person's units (cm to the millimetre, inches to the half), areas as the screens give them (m² to a tenth, sq ft
   whole), and back: a length the model or the person gives, in metres. */
const askUnits = () => (imperial() ? 'in' : 'cm');
const askLen = (m) => (imperial() ? Math.round(m / INCH * 2) / 2 : Math.round(m * 1000) / 10);
const askArea = (m2) => (imperial() ? Math.round(m2 / SQFT) : Math.round(m2 * 10) / 10);
const askMetres = (v) => (imperial() ? v * INCH : v / 100);
const askBytes = (o) => new TextEncoder().encode(JSON.stringify(o)).length;
/* The wall a piece's back is to: unturned the back wall, each quarter turn the next of left, front and right (placeInSpace). Within
   5 cm of it, as snapWalls pulls a piece onto a wall, it stands against it: that wall and the stretch of it the piece takes. */
const ASK_BACKS = ROT_WALL;
function againstWall(r, it) {
  const wid = ASK_BACKS[it.rot % 4], f = fp(it), W = r.w / 2, L = r.l / 2, T = 0.05;
  const b = { x0: it.x - f.w / 2, x1: it.x + f.w / 2, z0: it.z - f.d / 2, z1: it.z + f.d / 2 };
  if (!(wid === 'back' ? b.z0 <= -L + T : wid === 'front' ? b.z1 >= L - T : wid === 'left' ? b.x0 <= -W + T : b.x1 >= W - T)) return null;
  const w = toWall(r, wid, b);
  return { wall: wid, u0: Math.max(0, w.u0), u1: Math.min(frameLen(r, wid), w.u1) };
}
/* A wall's finish as the model reads it: what it is, a shop's product by its name and shop, a colour by its family (PAINT_FAMILIES).
   A wallpaper someone uploaded is "your own image", never its file's name. */
function finishFacts(f) {
  const fam = (c) => (HEX.test(c || '') ? paintFamily(c) : undefined), shop = (m) => (m && m.shop ? { shop: m.shop } : {});
  if (f.type === 'image') return { is: 'wallpaper', name: f.img.ref ? f.img.name : 'your own image', ...(f.img.ref ? shop(f.img) : {}) };
  if (f.type === 'film') return { is: 'film', name: f.film.name, ...shop(f.film), colour: fam(f.film.color) };
  if (f.type === 'pattern') return { is: 'pattern', pattern: f.pattern, colours: [fam(f.color), fam(f.color2)] };
  return { is: f.type === 'panel' ? 'panelling' : 'paint', ...(f.paint ? { name: f.paint.name, ...shop(f.paint) } : {}), colour: fam((f.paint && f.paint.color) || f.color) };
}
function wallFacts(r, wid, rid) {
  const cfg = r.walls[wid], out = { id: `${rid}/${wid}`, len: askLen(frameLen(r, wid)) };
  if (cfg.layout === 'split' && cfg.split < r.h - 0.01) Object.assign(out, { split: askLen(cfg.split), below: finishFacts(cfg.lo.f), above: finishFacts(cfg.hi.f), ...(cfg.rail ? { rail: true } : {}) });
  else out.finish = finishFacts(cfg.lo.f);
  const n = r.frames.filter(f => f.wall === wid).length;
  if (n) out.mouldings = n;
  return out;
}
/* A wall's free boxes (freeRuns, which overlap: the same stretch of wall can be long and shallow, or short and deep) as people read
   them: the longest first, each box lying along a longer one's stretch listed under it ("within": a part of it that goes deeper or
   higher), so no stretch is counted twice. Boxes that only partly overlap (one lower, under a window, one shallower) stay apart. */
function freeNested(runs) {
  const out = [];
  for (const s of [...runs].sort((a, b) => (b.u1 - b.u0) - (a.u1 - a.u0) || b.dMax - a.dMax || b.hMax - a.hMax)) {
    const m = out.find(x => s.u0 >= x.run.u0 - 1e-6 && s.u1 <= x.run.u1 + 1e-6);
    if (m) m.within.push(s); else out.push({ run: s, within: [] });
  }
  const along = (a, b) => a.u0 - b.u0 || b.u1 - a.u1;
  return out.sort((a, b) => along(a.run, b.run)).map(x => ({ run: x.run, within: x.within.sort(along) }));
}
/* The smallest a piece in the catalogue comes: its narrower side and its height. A free stretch smaller than that holds nothing,
   so the facts leave it out (the sum "free" still lists it). */
function smallestPiece() {
  const ps = allProducts().filter(p => placeable(p) && p.kind !== SPACE_KIND && p.kind !== 'rug' && p.w > 0 && p.d > 0 && p.h > 0);
  return ps.length ? { side: Math.min(...ps.map(p => Math.min(p.w, p.d))), h: Math.min(...ps.map(p => p.h)) } : { side: RUN_MIN, h: 0 };
}
/* The home as the model sees it, and the short ids that name its parts. Per room: its name, size and floor area, its walls (their
   length and finish), its openings (each door and window once in the home, with the same id in every room it's in: a door between
   two rooms shows in both, with the room it leads to), its pieces (name, kind, role, size, colour family, price, and the wall they
   stand against), the spaces someone marked to fill, and its free stretches (freeRuns). Never the home's name, its owner, an
   account or a home id, or a picture. room: the room open on screen; selected: the piece selected. Past MAX_FACTS, the other rooms
   shrink to their size, then the free stretches go, then all but 40 pieces a room. Returns { facts, ids }: ids maps a short id to
   what it names ({ type: room | wall | opening | item | stretch, room, and wall, o, item or run }). */
function homeFacts(h, { room = null, selected = null } = {}) {
  const ids = new Map(), short = new Map(), count = {};
  const name = (key, prefix, what) => {
    if (!short.has(key)) { count[prefix] = (count[prefix] || 0) + 1; short.set(key, prefix + count[prefix]); ids.set(prefix + count[prefix], what); }
    return short.get(key);
  };
  const rid = new Map(h.rooms.map(r => [r.id, name('r:' + r.id, 'r', { type: 'room', room: r.id })]));
  for (const r of h.rooms) for (const wid of WALL_IDS) ids.set(`${rid.get(r.id)}/${wid}`, { type: 'wall', room: r.id, wall: wid });
  for (const r of h.rooms) for (const o of r.openings) name(`o:${r.id}:${o.id}`, 'o', { type: 'opening', room: r.id, o });
  const shared = new Map(h.rooms.map(r => [r.id, sharedOpenings(h, r)])), small = smallestPiece();
  const leadsTo = (r, o) => { const q = h.rooms.find(x => x !== r && shared.get(x.id).some(s => s.from === r.id && s.id === o.id)); return q ? rid.get(q.id) : null; };
  const rooms = h.rooms.map(r => {
    const R = rid.get(r.id);
    const openings = [...r.openings.map(o => [o, r]), ...shared.get(r.id).map(o => [o, h.rooms.find(x => x.id === o.from)])].map(([o, keeper]) => {
      const own = ids.get(short.get(`o:${keeper.id}:${o.id}`)).o, to = keeper === r ? leadsTo(r, o) : rid.get(keeper.id);
      return { id: short.get(`o:${keeper.id}:${o.id}`), kind: o.kind, wall: `${R}/${o.wall}`, at: [askLen(o.off), askLen(o.off + o.w)], w: askLen(own.w), h: askLen(own.h),
        ...(o.kind !== 'door' ? { y: askLen(o.y) } : {}), ...(o.kind === 'door' && to ? { to } : {}) };
    });
    const pieces = [], spaces = [];
    for (const it of r.items) {
      const p = it.p, on = againstWall(r, it), id = name('i:' + it.id, 'i', { type: 'item', room: r.id, item: it.id });
      const size = { w: askLen(p.w), d: askLen(p.d), h: askLen(p.h) }, wall = on ? { against: `${R}/${on.wall}`, at: [askLen(on.u0), askLen(on.u1)] } : {};
      if (p.kind === SPACE_KIND) { spaces.push({ id, ...size, ...wall }); continue; }
      const role = pieceRole(p);
      pieces.push({ id, name: p.name, kind: p.kind, ...(role && role !== p.kind ? { role } : {}), ...size, ...wall, ...(HEX.test(p.color || '') ? { colour: furnFam(p) } : {}),
        ...(typeof p.price === 'number' ? { price: p.price } : {}), ...(p.shop ? { shop: p.shop } : {}), ...(it.locked ? { locked: true } : {}) });
    }
    const holds = (s) => s.u1 - s.u0 >= small.side - 1e-6 && s.dMax >= small.side - 1e-6 && s.hMax >= small.h - 1e-6;
    // a stretch's id also names its parts, so a find there tries them too (askFind)
    const stretch = (s, parts = []) => ({ id: name(`s:${r.id}:${s.wall}:${s.u0}:${s.u1}:${s.dMax}:${s.hMax}`, 's', { type: 'stretch', room: r.id, run: s, ...(parts.length ? { parts } : {}) }),
      at: [askLen(s.u0), askLen(s.u1)], w: askLen(s.u1 - s.u0), d: askLen(s.dMax), h: askLen(s.hMax) });
    const free = WALL_IDS.flatMap(wid => freeNested(freeRuns(h, r, wid).filter(holds)).map(({ run, within }) => {
      const { id, ...size } = stretch(run, within);
      return { id, wall: `${R}/${wid}`, ...size, ...(within.length ? { within: within.map(stretch) } : {}) };
    }));
    return { id: R, name: r.name, w: askLen(r.w), l: askLen(r.l), h: askLen(r.h), floor: askArea(r.w * r.l),
      flooring: r.flooring ? { name: r.flooring.name, ...(r.flooring.shop ? { shop: r.flooring.shop } : {}) } : { name: (FLOORS[r.floor] || FLOORS.oak)[0], sold: false },
      walls: WALL_IDS.map(wid => wallFacts(r, wid, R)), openings, pieces, ...(spaces.length ? { spaces } : {}), free };
  });
  const open = room && rid.has(room) ? rid.get(room) : null, sel = selected && short.has('i:' + selected) ? short.get('i:' + selected) : null;
  // its looks (decorate makes more, up to MAX_LOOKS): how many, and with more than one their names and the one open
  const looks = h.looks ? { n: h.looks.length, max: MAX_LOOKS, names: h.looks.map(l => l.name), open: (h.looks.find(l => l.id === h.look) || h.looks[0]).name } : { n: 1, max: MAX_LOOKS };
  // what decorate can put on a wall now: wallpaper and film only while the catalogue sells some
  const D = decorLists(), finishes = DECOR_IS.filter(x => (x !== 'wallpaper' || D.paper.length) && (x !== 'film' || D.film.length));
  let facts = { units: askUnits(), area: uAreaUnit(), floor: askArea(homeArea(h)), ...(open ? { open } : {}), ...(sel ? { selected: sel } : {}), looks, finishes, rooms };
  const shrink = [
    (f) => ({ ...f, rooms: f.rooms.map(x => (x.id === (open || f.rooms[0].id) ? x : { id: x.id, name: x.name, w: x.w, l: x.l, h: x.h, floor: x.floor, more: true })) }),
    (f) => ({ ...f, rooms: f.rooms.map(({ free, ...x }) => x) }),
    (f) => ({ ...f, rooms: f.rooms.map(x => (x.pieces ? { ...x, pieces: x.pieces.slice(0, 40) } : x)) }),
  ];
  for (const s of shrink) if (askBytes(facts) > MAX_FACTS) facts = s(facts);
  return { facts, ids };
}

/* ---------- Checking the reply's numbers ----------
   Every number in the model's reply must be one Kobo gave (in the facts or an action's results) or one the person wrote, read with
   its unit: a length matches only lengths, an area only areas, a price only prices, and a bare number any of them. A length may be
   written in the other unit of its system (cm as metres, inches as feet and inches) and to fewer decimals than Kobo gave. A number
   inside a word (r1, 3D, 2nd) isn't one. The check can't read numbers written as words. */
const ASK_FRACS = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅛': 0.125, '⅜': 0.375, '⅝': 0.625, '⅞': 0.875 };
const ASK_UNIT_RES = [['area', /^\s?(m²|m2\b|m\^2|sq\.? ?ft|ft²|square|metros? cuadrados)/i], ['money', /^\s?(€|eur\b|euros?\b)/i],
  ['length', /^\s?(cm\b|mm\b|m\b|metros?\b|metres?\b|meters?\b|in\b|inch|pulgadas?|″|"|′|'|ft\b|feet\b|foot\b|pies?\b)/i],
  ['volume', /^\s?(l\b|litros?\b|litres?\b|liters?\b|gal\b|gallons?\b|galones\b)/i], ['percent', /^\s?%/]];
/* The numbers in a text: each as the values it may be read as, with the decimals it's written to ("1,5" is 1.5 or 15, "1.250,5" is
   1250.5, "9½" 9.5), and its kind from the unit after it (or a € before it). */
function askNumbers(s) {
  const t = String(s ?? ''), out = [];
  for (const m of t.matchAll(/(?<![\p{L}\p{N}_#])(\d+(?:[.,]\d+)*)(?!\d|[.,]\d)(?![Dd]\b|st\b|nd\b|rd\b|th\b|[ºª°])(?:\s?([½¼¾⅛⅜⅝⅞]))?|(?<![\p{L}\p{N}])([½¼¾⅛⅜⅝⅞])/gu)) {
    const n = m[1], frac = ASK_FRACS[m[2] || m[3]] || 0, vals = [];
    if (n === undefined) vals.push([frac, 3]);
    else {
      const seps = (n.match(/[.,]/g) || []).length, i = Math.max(n.lastIndexOf('.'), n.lastIndexOf(','));
      if (!seps) vals.push([Number(n) + frac, frac ? 3 : 0]);
      else {
        vals.push([Number(n.replace(/[.,]/g, '')) + frac, frac ? 3 : 0]);                       // separators of thousands
        vals.push([Number(n.slice(0, i).replace(/[.,]/g, '') + '.' + n.slice(i + 1)) + frac, n.length - i - 1]);   // the last one a decimal point
      }
    }
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 24), before = t.slice(Math.max(0, m.index - 2), m.index);
    const kind = /€\s?$/.test(before) ? 'money' : (ASK_UNIT_RES.find(([, re]) => re.test(after)) || [''])[0];
    out.push({ text: m[0].trim(), kind, vals: vals.filter(([v]) => isFinite(v)) });
  }
  return out;
}
/* The numbers Kobo and the person gave, by kind: from the facts by their keys, from the results and the person's words by their
   units, each length also in the other units of its system. */
function askSources(facts, results, words) {
  const src = { length: [], area: [], money: [], volume: [], percent: [], any: [] };
  const add = (kind, v) => { if (typeof v === 'number' && isFinite(v)) { if (src[kind] && kind !== 'any') src[kind].push(v); src.any.push(v); } };
  const KEYS = { w: 'length', l: 'length', h: 'length', d: 'length', len: 'length', y: 'length', split: 'length', at: 'length', floor: 'area', price: 'money', mouldings: 'any' };
  const walk = (o, kind) => {
    if (typeof o === 'number') add(kind, o);
    else if (Array.isArray(o)) { if (kind) for (const x of o) walk(x, kind); else for (const x of o) walk(x, null); add('any', o.length); }
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, KEYS[k] || (typeof v === 'number' ? 'any' : null));
  };
  walk(facts, null);
  for (const s of [...(results || []).map(r => JSON.stringify(r)), ...(words || [])]) for (const n of askNumbers(s)) for (const [v] of n.vals) add(n.kind || 'any', v);
  const ft = [];
  for (const v of src.length) {
    if (askUnits() === 'cm') ft.push(v / 100, v * 10, v * 100, v / 10);                    // cm as metres and millimetres, and back
    else { const f = Math.floor(v / 12 + 1e-9); ft.push(v / 12, f, v - f * 12, v * 12); }     // inches as feet, or feet and inches
  }
  src.length.push(...ft);
  return src;
}
/* Whether every number in say is one of the sources (askSources), to the decimals it's written to. { ok, bad: the ones that aren't }. */
function numbersOk(say, src) {
  const near = (list, v, k) => list.some(y => Math.abs(y - v) <= 0.5 * 10 ** -k + 1e-9);
  const bad = askNumbers(say).filter(n => !n.vals.some(([v, k]) => near(n.kind ? src[n.kind] : src.any, v, k))).map(n => n.text);
  return { ok: !bad.length, bad: [...new Set(bad)] };
}

/* ---------- Cleaning an action ----------
   What the model sends is checked against the home and the catalogue as they are: ids from the facts (of the kind each place
   takes), kinds from KINDS, roles from FIND_ROLES, colours from PAINT_FAMILIES, a product only by its number in what find gave,
   sizes in the person's units in range. What doesn't pass is dropped and counted, as applyDesignPatch does; an action missing what
   it needs gives null and why, for the model to ask. ctx: { h, ids, found }. */
function askClean(raw, ctx) {
  let dropped = 0;
  const fail = (error) => ({ act: null, dropped, error });
  if (!raw || typeof raw !== 'object' || !ASK_ACTS.includes(raw.act)) return { act: null, dropped: 1, error: 'Kobo has no such action' };
  const given = (v) => v !== undefined && v !== null;
  const drop = () => { dropped++; return undefined; };
  const ref = (v, ...types) => { if (!given(v)) return undefined; const e = typeof v === 'string' && ctx.ids.get(v); return e && types.includes(e.type) ? { id: v, ...e } : drop(); };
  const numIn = (v, lo, hi) => (!given(v) ? undefined : typeof v === 'number' && isFinite(v) && v >= lo && v <= hi ? v : drop());
  const oneOf = (v, list) => (!given(v) ? undefined : list.includes(v) ? v : drop());
  const text = (v, n) => (!given(v) ? undefined : typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : drop());
  // sizes the person typed, in their units: up to 20 m each
  const top = imperial() ? 800 : 2000, dims = (o) => {
    const out = {};
    for (const k of ['w', 'd', 'h']) { const v = numIn(o[k], 0.5, top); if (v !== undefined) out[k] = askMetres(v); }
    return Object.keys(out).length ? out : null;
  };
  // where it goes: a free stretch (with its parts) or one of its parts, a space the person marked, or sizes they gave
  const spaceOf = (sp) => {
    if (!sp || typeof sp !== 'object') return given(sp) ? drop() : undefined;
    if (given(sp.stretch)) { const s = ref(sp.stretch, 'stretch'); return s ? { id: s.id, room: s.room, run: s.run, ...(s.parts ? { parts: s.parts } : {}) } : undefined; }
    if (given(sp.item)) {
      const s = ref(sp.item, 'item'), r = s && ctx.h.rooms.find(x => x.id === s.room), it = r && r.items.find(i => i.id === s.item);
      return it && it.p.kind === SPACE_KIND ? { id: s.id, room: s.room, item: s.item } : s ? drop() : undefined;
    }
    const d = dims(sp);
    return d ? { dims: d } : drop();
  };
  const a = { do: raw.act };
  if (raw.act === 'sum') {
    a.what = oneOf(raw.what, SUM_WHATS);
    if (!a.what) return fail(`Say what to add up: one of ${SUM_WHATS.join(', ')}`);
    const wall = ref(raw.wall, 'wall'), room = ref(raw.room, 'room');
    if (wall) { a.room = wall.room; a.wall = wall.wall; } else if (room) a.room = room.room;
    a.paint = text(raw.paint, 80);
  } else if (raw.act === 'pass') {
    a.opening = ref(raw.opening, 'opening');
    if (!a.opening) return fail('Say which door or window, by its id');
    const pc = raw.piece && typeof raw.piece === 'object' ? raw.piece : {};
    if (given(pc.item)) { const it = ref(pc.item, 'item'); if (it) a.piece = { item: it }; }
    else if (given(pc.product)) { const n = numIn(pc.product, 1, ctx.found.length); if (n !== undefined && Number.isInteger(n)) a.piece = { product: ctx.found[n - 1] }; else if (n !== undefined) drop(); }
    else { const d = dims(pc); if (d && d.w && d.d && d.h) a.piece = { dims: d }; else if (d) drop(); }
    if (!a.piece) return fail('Say what goes through: a piece by its id, a product by its number, or all three of its sizes');
  } else if (raw.act === 'decorate') {
    // the rooms it decorates: those named, those a wall named is in, else the room open, else every room
    const rooms = new Set((Array.isArray(raw.rooms) ? raw.rooms : given(raw.rooms) ? [raw.rooms] : []).map(id => ref(id, 'room')).filter(Boolean).map(x => x.room));
    const looks = (Array.isArray(raw.looks) ? raw.looks : given(raw.looks) ? [raw.looks] : []).slice(0, 3).map(L => {
      if (!L || typeof L !== 'object') return drop();
      const out = { name: text(L.name, 40), walls: {}, all: null, floor: oneOf(L.floor, Object.keys(FLOORS)), rail: oneOf(L.rail, [...RAIL_STYLES.map(x => x[0]), 'none']) };
      for (const [k, f] of Object.entries(L.walls && typeof L.walls === 'object' ? L.walls : {})) {
        const spec = decorFinish(f, true, { drop, oneOf, text, numIn });
        if (!spec) continue;
        if (k === 'all') { out.all = spec; continue; }
        const w = ref(k, 'wall');
        if (w) { out.walls[`${w.room}:${w.wall}`] = spec; rooms.add(w.room); }
      }
      return out.all || Object.keys(out.walls).length || out.floor || out.rail ? out : drop();
    }).filter(Boolean);
    if (!looks.length) return fail('Say what to change: a FINISH for walls, a FLOOR or a RAIL, in "looks"');
    a.rooms = rooms.size ? [...rooms] : ctx.open && askRoom(ctx.h, ctx.open) ? [ctx.open] : ctx.h.rooms.map(r => r.id);
    a.looks = looks;
    // ideas are new looks; one change can go on the look open
    a.into = looks.length === 1 && raw.into === 'this' ? 'this' : 'new';
    if (given(raw.into) && !['new', 'this'].includes(raw.into)) drop();
  } else if (raw.act === 'furnish') {
    // the looks it makes (one an idea), each its rooms and what goes in them (a look with pieces and no rooms: the room open);
    // a budget for each look, only from the person's words, and whether they said to spend it (else it's a ceiling)
    a.budget = numIn(raw.budget, 1, 1000000);
    let spends = raw.spend === true;
    if (given(raw.spend) && typeof raw.spend !== 'boolean') drop();
    const looks = (Array.isArray(raw.looks) ? raw.looks : given(raw.looks) ? [raw.looks] : []).slice(0, 3).map(L => {
      if (!L || typeof L !== 'object') return drop();
      const list = Array.isArray(L.rooms) ? L.rooms : given(L.rooms) ? [L.rooms] : L.pieces && ctx.open ? [{ room: askRoomId(ctx, ctx.open), keep: L.keep, pieces: L.pieces }] : [];
      const rooms = [];
      for (const R of list.slice(0, 12)) {
        const room = R && typeof R === 'object' ? ref(R.room, 'room') : drop();
        if (!room) continue;
        if (rooms.some(x => x.room === room.room)) { drop(); continue; }
        const pieces = furnishClean(R.pieces, room.room, { given, drop, ref, numIn, oneOf });
        if (!pieces.length) { drop(); continue; }
        rooms.push({ room: room.room, keep: oneOf(R.keep, ['all', 'none']) || 'all', pieces });
      }
      const budget = numIn(L.budget, 1, 1000000);
      if (given(L.budget) && budget === undefined) drop();
      if (L.spend === true) spends = true; else if (given(L.spend) && L.spend !== false) drop();
      return rooms.length ? { name: text(L.name, 40), ...(budget ? { budget } : {}), rooms } : drop();
    }).filter(Boolean);
    if (!looks.length) return fail('Say what goes where: "looks", each with "rooms", each a room id with its "pieces", each with a ROLE');
    // a look's own budget, else the act's; one every look gives is the act's
    if (!a.budget && looks.every(L => L.budget && L.budget === looks[0].budget)) a.budget = looks[0].budget;
    for (const L of looks) if (!L.budget && a.budget) L.budget = a.budget;
    // spent when the words say so, wherever the model put it: the message's words, every look's budget
    if (spends && looks.some(L => L.budget)) a.spend = true;
    a.looks = looks;
  } else if (raw.act === 'design') {
    a.space = spaceOf(raw.space); a.brief = text(raw.what, 160);
    // change the draft this chat made last, when there is one
    if (raw.change === true) { if (ctx.draft) a.change = true; else drop(); } else if (given(raw.change) && raw.change !== false) drop();
    if (!a.brief && !a.change) return fail('Say what to make, in a few words, or change the draft');
  } else {
    a.role = oneOf(raw.role, FIND_ROLES.map(x => x.id));
    a.kind = a.role ? undefined : oneOf(raw.kind, Object.keys(KINDS));            // a role names its kinds
    a.words = text(raw.words, 60); a.colour = oneOf(raw.colour, PAINT_FAMILIES.map(f => f[0])); a.maxPrice = numIn(raw.maxPrice, 1, 100000);
    a.shop = text(raw.shop, 40); a.mattress = numIn(raw.mattress, 40, 250); a.sort = oneOf(raw.sort, ['fills', 'price']);
    const n = numIn(raw.n, 1, 6); a.n = n !== undefined ? Math.round(n) : undefined;
    a.space = spaceOf(raw.space);
    if (!a.role && !a.kind && !a.words && !a.space) return fail('Say what to look for: a role, a kind, words or a space');
  }
  for (const k of Object.keys(a)) if (a[k] === undefined) delete a[k];
  return { act: a, dropped };
}

/* A furnish's pieces for one room, kept as far as they fit (askClean's helpers: c): a role (or a kind, as its catch-all role), its size
   class, how many, how many a bed sleeps, the wall (one of the room's, or a class of FURNISH_WALLS), what it goes with (beside, in
   front of or facing a piece in this list by its number from 1, or a piece kept in the room by its id), whether Kobo makes it (only
   where FURNISH_MAKE can), a colour family and the most it may cost. At most 12. */
function furnishClean(list, room, c) {
  const kept = [], at = new Map();
  (Array.isArray(list) ? list : []).slice(0, 12).forEach((P, i) => {
    if (!P || typeof P !== 'object') { c.drop(); return; }
    let role = c.oneOf(P.role, FIND_ROLES.map(x => x.id));
    if (!role && c.given(P.kind)) { const k = c.oneOf(P.kind, Object.keys(KINDS)), r = k && FIND_ROLES.find(x => x.kinds.includes(k) && String(x.re) === '/./'); role = r ? r.id : undefined; }
    if (!role) { if (c.given(P.role) || c.given(P.kind)) return; c.drop(); return; }
    const pc = { role, size: c.oneOf(P.size, FURNISH_SIZES), colour: c.oneOf(P.colour, PAINT_FAMILIES.map(f => f[0])), maxPrice: c.numIn(P.maxPrice, 1, 100000) };
    const n = c.numIn(P.count, 1, 6); if (n !== undefined) pc.count = Math.round(n);
    if (c.given(P.sleeps)) { if (role === 'bed') { const v = c.numIn(P.sleeps, 1, 2); if (v !== undefined) pc.sleeps = Math.round(v); } else c.drop(); }
    if (typeof P.wall === 'string' && P.wall.includes('/')) { const w = c.ref(P.wall, 'wall'); if (w && w.room === room) pc.wall = w.wall; else if (w) c.drop(); }
    else pc.wall = c.oneOf(P.wall, [...WALL_IDS, ...FURNISH_WALLS]);
    for (const kind of ['beside', 'front', 'facing']) {
      const v = P[kind];
      if (!c.given(v) || pc.rel) continue;
      if (typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= 12 && v !== i + 1) pc.rel = { kind, n: v - 1 };
      else { const it = typeof v === 'string' ? c.ref(v, 'item') : c.drop(); if (it && it.room === room) pc.rel = { kind, item: it.item }; else if (it) c.drop(); }
    }
    if (P.make === true) { if (FURNISH_MAKE[role]) pc.make = true; else c.drop(); } else if (c.given(P.make) && P.make !== false) c.drop();
    for (const k of Object.keys(pc)) if (pc[k] === undefined) delete pc[k];
    at.set(i, kept.length); kept.push(pc);
  });
  // what goes with a piece by its number: that piece's place in what was kept (a dropped one: nothing)
  for (const pc of kept) if (pc.rel && pc.rel.n !== undefined) { const j = at.get(pc.rel.n); if (j === undefined || kept[j] === pc) delete pc.rel; else pc.rel = { kind: pc.rel.kind, piece: j }; }
  return kept;
}
/* The fact id of a room, by its own id. */
function askRoomId(ctx, id) { for (const [k, e] of ctx.ids) if (e.type === 'room' && e.room === id) return k; return null; }

/* ---------- Running an action ----------
   Each gives { results, card, said }: results for the model, with Kobo's numbers written as the screens write them (the units
   helpers, euro); a card for the chat, drawn from Kobo's own data (ui/studio/ask.jsx); and Kobo's own line, in English, which the
   chat shows when the model's reply doesn't pass numbersOk twice. */
const askRoom = (h, id) => h.rooms.find(r => r.id === id) || null;
const askWhere = (r, wid) => (r ? (wid ? `${WALL_NAMES[wid]}, ${r.name}` : r.name) : 'Every room');
/* A colour family as a find says it: its id, but beige or brown for neutral (PAINT_FAMILIES). */
const askColour = (k) => (k === 'neutral' ? 'beige or brown' : k);
/* The shop paints on a wall: its parts', its rail's and its mouldings'. */
function wallPaints(r, wid) {
  const cfg = r.walls[wid], out = [];
  const of = (f) => (f ? (f.type === 'image' ? f.base : (f.type === 'paint' || f.type === 'panel') ? f.paint : null) : null);
  for (const k of cfg.layout === 'split' ? ['lo', 'hi'] : ['lo']) out.push(of(cfg[k].f));
  out.push(cfg.trimPaint);
  for (const f of r.frames) if (f.wall === wid) out.push(f.paint, f.style !== 'soft' ? of(f.inner) : null);
  return out.filter(Boolean);
}
/* A ready-made paint from the library whose name, shop or line has all the words (the one asked about by name), as a wall keeps it. */
function askPaintNamed(words) {
  const p = paintNamed(words);
  return p ? shopPaint(p) : null;
}
function paintNamed(words) {
  const ws = searchText(words).split(/\s+/).filter(Boolean);
  return (ws.length && readyPaints().find(x => ws.every(w => searchText(`${x.name} ${x.shop || ''} ${x.line || ''}`).includes(w)))) || null;
}
function askSum(ctx, a) {
  const h = ctx.h, r = a.room ? askRoom(h, a.room) : null, rooms = r ? [r] : h.rooms, walls = a.wall ? [a.wall] : WALL_IDS, where = askWhere(r, a.wall);
  const targets = rooms.flatMap(x => walls.map(wid => [x, wid])), rows = [];
  let note = '', said = '';
  const wallArea = (x, wid) => wallPartArea(x, wid, 0, x.h, h.rooms), money = (v) => (v === null || v === undefined ? null : euro(v));
  if (a.what === 'floor') {
    for (const x of rooms) rows.push([x.name, uArea(x.w * x.l)]);
    const all = rooms.reduce((t, x) => t + x.w * x.l, 0);
    if (rooms.length > 1) rows.push(['In all', uArea(all)]);
    said = r ? `${r.name}: ${uArea(all)} of floor.` : `Every room: ${uArea(all)} of floor in all.`;
  } else if (a.what === 'walls') {
    const by = r ? targets.map(([x, wid]) => [WALL_NAMES[wid], wallArea(x, wid), frameLen(x, wid) * x.h])
      : rooms.map(x => [x.name, WALL_IDS.reduce((t, wid) => t + wallArea(x, wid), 0), WALL_IDS.reduce((t, wid) => t + frameLen(x, wid) * x.h, 0)]);
    for (const [label, net, whole] of by) rows.push([label, `${uArea(net)} (${uArea(whole)} with the windows and doors)`]);
    const net = by.reduce((t, x) => t + x[1], 0), whole = by.reduce((t, x) => t + x[2], 0);
    if (by.length > 1) rows.push(['In all', `${uArea(net)} (${uArea(whole)} with the windows and doors)`]);
    note = 'Without the windows and doors, a neighbour’s door through the wall included. Each side of a wall between two rooms counts for its own room.';
    said = `${where}: ${uArea(net)} of wall without the windows and doors, ${uArea(whole)} with them.`;
  } else if (a.what === 'paint') {
    const whole = targets.reduce((t, [x, wid]) => t + wallArea(x, wid), 0), named = a.paint ? askPaintNamed(a.paint) : null;
    let lines;
    if (named) lines = [{ paint: named, area: whole }];
    else {
      const used = new Map();
      for (const [x, wid] of targets) for (const m of wallPaints(x, wid)) if (!used.has(paintKey(m))) used.set(paintKey(m), m);
      lines = [...used.values()].map(m => ({ paint: m, area: targets.reduce((t, [x, wid]) => t + wallPaintArea(x, wid, m, h.rooms), 0) })).filter(l => l.area > 0.01);
      if (!lines.length) lines = [{ paint: { name: 'Any wall paint', price: null, ...ctx.paintTool }, area: whole, guess: true }];
    }
    const said1 = [];
    for (const l of lines) {
      const { litres, tins } = tinsFor(l.area, l.paint.coats, l.paint.coverage, l.paint.tinL), cost = l.paint.price !== null && l.paint.price !== undefined ? tins * l.paint.price : null;
      rows.push([l.paint.name, `${plural(tins, 'tin')} of ${uVol(l.paint.tinL)}: ${uVol(litres, 1)} for ${uArea(l.area)}, ${plural(l.paint.coats, 'coat')}${cost !== null ? `, ${euro(cost)}` : ''}`]);
      said1.push(`${plural(tins, 'tin')} of ${uVol(l.paint.tinL)} of ${l.paint.name} (${uVol(litres, 1)} for ${uArea(l.area)}, ${plural(l.paint.coats, 'coat')} at ${uCover(l.paint.coverage)})`);
    }
    if (a.paint && !named) note = `I have no ready-made paint called “${a.paint}”. `;
    if (lines[0].guess) note += `No shop’s paint is chosen there, so this is the Paint tool’s guess: ${plural(ctx.paintTool.coats, 'coat')}, ${uCover(ctx.paintTool.coverage)}, ${uVol(ctx.paintTool.tinL)} tins. `;
    note += 'Windows and doors aren’t painted; a radiator’s wall is.';
    said = `${where}: ${said1.join('; ')}.`;
  } else if (a.what === 'paper' || a.what === 'flooring' || a.what === 'mouldings' || a.what === 'shopping') {
    const s = shopping({ ...h, rooms }, h.rooms);
    if (a.what === 'paper') {
      for (const x of [...s.paperRows.map(y => [y.img.ref ? y.img.name : 'Your own image', y.plan]), ...s.filmRows.map(y => [y.film.name, y.plan])])
        rows.push([x[0], `${x[1].text}${x[1].cost !== null ? `, ${euro(x[1].cost)}` : ''}`]);
      if (!rows.length) note = 'No wallpaper or film is chosen there.';
      else if (a.wall) note = 'Counted for the whole room: rolls are shared between its walls.';
    } else if (a.what === 'flooring') {
      for (const x of s.floorRows) rows.push([x.fl.name, `${x.plan.text}${x.plan.cost !== null ? `, ${euro(x.plan.cost)}` : ''}`]);
      if (!rows.length) {
        for (const x of rooms) rows.push([x.name, uArea(x.w * x.l)]);
        note = 'No shop’s flooring is chosen there: Kobo’s own floors are only a look. These are the floor areas.';
      }
    } else if (a.what === 'mouldings') {
      for (const x of s.mouldRows) rows.push([x.m.name, `${x.plan.text}${x.plan.cost !== null ? `, ${euro(x.plan.cost)}` : ''}`]);
      if (!rows.length) note = 'No shop’s moulding is chosen there.';
    } else {
      for (const g of s.groups.slice(0, 12)) rows.push([g.n > 1 ? `${g.p.name} × ${g.n}` : g.p.name, typeof g.p.price === 'number' ? euro(g.p.price * g.n) : 'no price']);
      if (s.groups.length > 12) rows.push([`${plural(s.groups.length - 12, 'more piece')}`, '']);
      for (const x of s.paintRows) rows.push([x.paint.name, `${x.plan.text}${x.plan.cost !== null ? `, ${euro(x.plan.cost)}` : ''}`]);
      for (const x of [...s.paperRows, ...s.filmRows, ...s.mouldRows, ...s.floorRows]) {
        const label = x.img ? (x.img.ref ? x.img.name : 'Your own image') : x.film ? x.film.name : x.m ? x.m.name : x.fl.name;
        rows.push([label, `${x.plan.text}${x.plan.cost !== null ? `, ${euro(x.plan.cost)}` : ''}`]);
      }
      for (const x of s.workRows) rows.push([x.name || 'Work', x.cost !== null && x.cost !== undefined ? euro(x.cost) : '']);
      rows.push(['In all', euro(s.total)]);
      const basics = s.groups.filter(g => String(g.p.ref || '').startsWith('basic:')).reduce((t, g) => t + g.n, 0);
      const gaps = [basics ? `${plural(basics, 'piece')} of Kobo’s basics, which stand for any piece of their kind and have no price` : '',
        s.missing ? `${plural(s.missing, 'piece')} with no price` : '', s.onSite ? `${s.onSite} priced on its shop’s site` : ''].filter(Boolean);
      if (gaps.length) note = `Not in the total: ${gaps.join('; ')}.`;
    }
    said = rows.length ? `${where}: ${rows.map(([k, v]) => (v ? `${k}, ${v}` : k)).join('; ')}.` : `${where}: ${note}`;
    if (a.what === 'shopping') said = `${where}: ${euro(s.total)} in all${note ? ` (${note.replace(/\.$/, '')})` : ''}.`;
  } else {
    const line = (s) => `${uLen(s.u0)} to ${uLen(s.u1)} from its left end: ${uLen(s.u1 - s.u0)} wide, ${uLen(s.dMax)} deep, ${uLen(s.hMax)} high`;
    let n = 0;
    for (const [x, wid] of targets) for (const { run, within } of freeNested(freeRuns(h, x, wid))) {
      n++; rows.push([`${WALL_NAMES[wid]}${r ? '' : `, ${x.name}`}`, line(run)]);
      for (const s of within) rows.push(['Part of it', line(s)]);
    }
    note = 'Measured along each wall from its left end as you face it, clear of the furniture, the doors’ swing and the radiators. A part of a stretch goes deeper or higher than the whole of it.';
    said = n ? `${where}: ${plural(n, 'free stretch', 'free stretches')} against the walls.` : `${where}: nothing against the walls is free.`;
  }
  const out = { act: 'sum', what: a.what, for: where, rows: rows.map(([k, v]) => (v ? `${k}: ${v}` : k)), ...(note ? { note } : {}) };
  return { results: out, card: { kind: 'sum', what: a.what, title: where, rows, note }, said };
}
/* The three sizes of what goes through: a piece in the home, a product find gave, or sizes typed. */
function askPiece(ctx, pc) {
  if (pc.product) return { name: pc.product.name, w: pc.product.w, d: pc.product.d, h: pc.product.h };
  if (pc.item) {
    const r = askRoom(ctx.h, pc.item.room), it = r && r.items.find(i => i.id === pc.item.item);
    if (it) return { name: it.p.kind === SPACE_KIND ? 'The space' : it.p.name, w: it.p.w, d: it.p.d, h: it.p.h };
  }
  return { name: 'A piece', ...(pc.dims || { w: 0, d: 0, h: 0 }) };
}
function askPass(ctx, a) {
  const o = a.opening.o, r = askRoom(ctx.h, a.opening.room), pc = askPiece(ctx, a.piece), res = passesOpening(pc, o), L = (m) => uLen(m, 'in');
  const what = `${OP_KINDS[o.kind]}, ${WALL_NAMES[o.wall].toLowerCase()} of ${r ? r.name : 'the room'}`;
  const way = `${L(res.across)} across, ${L(res.up)} up and ${L(res.along)} along`;
  const room = res.ok ? `${L(res.spareW)} to spare across and ${L(res.spareH)} up` : [res.spareW < 0 ? `${L(-res.spareW)} too wide` : '', res.spareH < 0 ? `${L(-res.spareH)} too tall` : ''].filter(Boolean).join(' and ');
  const note = o.kind === 'door' ? 'Measured on the doorway as drawn: the door’s leaf and stops take some of its width, so measure between the stops. A turn in a hall or on a landing isn’t counted.' : 'Measured on the window as drawn. Getting it up to the sill isn’t counted.';
  const results = { act: 'pass', piece: pc.name, size: uDims(pc.w, pc.d, pc.h), through: `the ${OP_KINDS[o.kind].toLowerCase()} in the ${WALL_NAMES[o.wall].toLowerCase()} of ${r ? r.name : 'the room'}`,
    opening: uDims(o.w, o.h), goes: res.ok, carried: way, room, note };
  const who = `${pc.name} (${uDims(pc.w, pc.d, pc.h)})`, door = `the ${OP_KINDS[o.kind].toLowerCase()} (${uDims(o.w, o.h)})`;
  const said = res.ok ? `${who} goes through ${door} carried ${way}, with ${room}.` : `${who} doesn’t go through ${door}: the best way round, ${way}, is ${room}.`;
  return { results, card: { kind: 'pass', ok: res.ok, piece: pc, opening: { ...o, room: r && r.id, label: what }, way, room, note }, said };   // the note is on the card
}
/* What a find looked for, in words: its role or kind, colour, price and words. */
function askFor(a) {
  const role = a.role && FIND_ROLES.find(x => x.id === a.role);
  return [role ? role.name : a.kind ? kindName(a.kind) : 'Anything', a.words ? `“${a.words}”` : '', a.colour ? askColour(a.colour) : '',
    a.mattress ? `for a ${a.mattress} cm mattress` : '', a.shop ? `from ${a.shop}` : '', a.maxPrice ? `up to ${euro(a.maxPrice)}` : ''].filter(Boolean).join(', ');
}
/* A cleaned space as sizes: space { w, d, h, wall } (a stretch's whole length, as deep and high as all of it stays clear), the
   stretch and its parts (runs), the space in words for the model (said) and for a line of Kobo's own (short), and the most a piece
   made for it may be (limit: along the wall for a stretch, as placeInSpace would stand it for a marked space, as given for sizes). */
function askSpace(ctx, sp) {
  const L = (m) => uLen(m, 'in');
  let space = null, spaceSaid = '', runs = null, short = '', limit = null;
  if (sp && sp.run) {
    // the stretch and its parts, each piece measured in the one it fills fullest (findProducts, spaces)
    const s = sp.run, r = askRoom(ctx.h, sp.room);
    runs = [s, ...(sp.parts || [])];
    space = { w: s.u1 - s.u0, d: s.dMax, h: s.hMax, wall: true };
    // with parts, how far out it stays clear changes along it: say from the least to the most, never the stretch's own depth alone
    const dLo = Math.min(...runs.map(x => x.dMax)), dHi = Math.max(...runs.map(x => x.dMax)), hHi = Math.max(...runs.map(x => x.hMax));
    spaceSaid = runs.length > 1 ? `${WALL_NAMES[s.wall]}, ${r.name}: ${L(space.w)} of free wall, clear from ${L(dLo)} to ${L(dHi)} out from it along its length, and up to ${L(hHi)} high`
      : `${WALL_NAMES[s.wall]}, ${r.name}: ${L(space.w)} of free wall, clear ${L(space.d)} out from it and ${L(space.h)} up`;
    short = `the free stretch of the ${WALL_NAMES[s.wall].toLowerCase()} in ${r.name}`;
    limit = { w: space.w, d: space.d, h: space.h };
  } else if (sp && sp.item) {
    const r = askRoom(ctx.h, sp.room), it = r.items.find(i => i.id === sp.item);
    space = { w: it.p.w, d: it.p.d, h: it.p.h, wall: false };
    spaceSaid = `the space marked in ${r.name}, ${uDims(space.w, space.d, space.h)}`;
    short = `the space you marked in ${r.name}`;
    limit = spaceLimit(r, it);
  } else if (sp && sp.dims) {
    const d = sp.dims;
    space = { w: d.w ?? Infinity, d: d.d ?? Infinity, h: d.h ?? Infinity, wall: false };
    spaceSaid = short = `a space ${[d.w !== undefined ? `${L(d.w)} wide` : '', d.d !== undefined ? `${L(d.d)} deep` : '', d.h !== undefined ? `${L(d.h)} high` : ''].filter(Boolean).join(', ')}`;
    limit = { ...d };
  }
  return { space, spaceSaid, runs, short, limit: designLimit(limit) };
}
/* A find (findProducts on the words as the search boxes match them). When no product has the words (another language, a word the
   shop doesn't use: "oak" for IKEA España's "roble"), the products nearest them in meaning, with what's looked for (the site's
   search, meaningSearch: no AI credit, and answered from the session's or CloudFront's copy when asked before), go through the same
   role, colour, price, shop and space; offline, or with search off, nothing found is nothing found. */
async function askFind(ctx, a) {
  const L = (m) => uLen(m, 'in'), { space, spaceSaid, runs } = askSpace(ctx, a.space), pool = allProducts();
  const q = { role: a.role, kind: a.kind, words: a.words, colour: a.colour, maxPrice: a.maxPrice, shop: a.shop, mattress: a.mattress,
    space, spaces: runs && runs.map(x => ({ w: x.u1 - x.u0, d: x.dMax, h: x.hMax, wall: true })), sort: a.sort || (space ? 'fills' : undefined), n: a.n || 6 };
  let res = findProducts(pool, q), byMeaning = false;
  if (a.words && !res.matched) {
    const role = a.role && FIND_ROLES.find(x => x.id === a.role), what = role ? role.name : a.kind ? kindName(a.kind) : '';
    const among = meaningHits(pool, await meaningSearch(`${a.words} ${what}`.slice(0, SEARCH_MAX))).map(([p]) => p);
    const alt = among.length ? findProducts(pool, { ...q, words: '', among }) : null;
    if (alt && alt.matched) { res = alt; byMeaning = true; }
  }
  // where along the wall a piece goes, when the stretch has parts: the part it was measured in
  const along = (x) => (runs && runs.length > 1 ? { along: `${L(runs[x.box].u0)} to ${L(runs[x.box].u1)} from the wall’s left end` } : {});
  const base = ctx.found.length;
  ctx.found.push(...res.items.map(x => x.p));
  const spare = (s) => (s ? ['w', 'd', 'h'].filter(k => isFinite(s[k])).map(k => `${L(Math.max(0, s[k]))} ${{ w: 'across', d: 'deep', h: 'up' }[k]}`).join(', ') : undefined);
  const over = (o) => ['w', 'd', 'h'].filter(k => o[k] > FIT_E).map(k => `${L(o[k])} too ${{ w: 'wide', d: 'deep', h: 'tall' }[k]}`).join(' and ');
  const price = (p) => (typeof p.price === 'number' ? euro(p.price) : 'no price');
  const results = { act: 'find', for: askFor(a), ...(byMeaning ? { note: 'No product has those words: these are the nearest by what they mean' } : {}),
    ...(space ? { space: spaceSaid } : {}), found: res.total, items: res.items.map((x, i) => ({ n: base + i + 1, name: x.p.name,
    shop: x.p.shop, size: uDims(x.p.w, x.p.d, x.p.h), price: price(x.p), ...(x.turned ? { turned: true } : {}), ...(space ? { spare: spare(x.spare) } : {}), ...along(x) })),
    ...(res.near.length ? { near: res.near.map(x => ({ name: x.p.name, shop: x.p.shop, size: uDims(x.p.w, x.p.d, x.p.h), price: price(x.p), over: over(x.over), ...along(x) })) } : {}) };
  // Kobo's own line stands in for a reply that didn't come, over the card that lists them: how many, and the nearest miss when none fit
  const said = res.items.length
    ? `${askFor(a)}${space ? ` for ${spaceSaid}` : ''}: ${byMeaning ? 'no product has those words; by what they mean, ' : ''}${res.total} ${space ? 'fit' : 'found'}${res.total > res.items.length ? `, the first ${res.items.length} below` : ', below'}.`
    : `Nothing in the catalogue that’s ${askFor(a).toLowerCase()}${space ? ` fits ${spaceSaid}` : ' was found'}.${res.near.length ? ` The nearest, ${res.near[0].p.name}, is ${over(res.near[0].over)}.` : ''}`;
  return { results, card: { kind: 'find', base, items: res.items.map(x => ({ ...x, run: runs ? runs[x.box] : null })), near: res.near, space: a.space || null, total: res.total,
    ...(byMeaning ? { meaning: true } : {}) }, said };
}
/* Draws one of Kobo's cabinets for a space (Describe it's loop, designAsk) on this message's ask id and words, so it costs nothing
   more, in the rounds the message has left (ctx.most()); it ends the message: the draft's card says the rest. change: the draft this
   chat made last, changed (ctx.draft: { design, name, limit, space }). Its results are what the model would need for a reply. */
async function askDesign(ctx, a) {
  const draft = a.change ? ctx.draft : null, got = askSpace(ctx, a.space);
  // a change keeps the draft's space unless the words name another
  const limit = a.space ? got.limit : draft ? draft.limit : null, where = a.space || (draft && draft.space) || null, short = a.space ? got.short : draft ? draft.short : '';
  const most = ctx.most();
  if (most < 1) return { results: { act: 'design', error: 'no rounds left' }, card: null, said: 'That needs a message of its own: ask me again to draw it.' };
  const base = cleanProduct(allProducts().find(p => p.ref === DESIGN_START));
  let r;
  try {
    r = await designAsk(ctx.text, draft ? draft.design : pieceDesign(base), { mode: draft ? 'change' : 'new', ask: ctx.ask, limit, brief: a.brief || '', most,
      answers: ctx.answers, step: (w) => ctx.step(w === 'fixing' ? 'fixing' : 'drafting') });
  } catch (e) {
    return { results: { act: 'design', error: 'lost' }, card: null, said: 'I couldn’t draw it just now. Ask me again in a moment.', failed: true };
  }
  if (r.askFirst) {
    const qs = r.questions.map(q => `${q.ask}${q.default ? ` (say “${q.default}”, for instance)` : ''}`);
    // rare (the brief says to draw at once): the line asks, and the next message answers with the words
    return { results: { act: 'design', asks: qs }, card: null, credits: r.credits, said: `Before I draw it, tell me in your next message: ${qs.join(' ')}` };
  }
  const name = r.name || (draft && draft.name) || base.name, piece = designToPiece({ ...base, name }, r.design), { w, d, h } = r.design.size;
  const errors = r.checks.filter(c => c.level === 'error');
  const card = { kind: 'design', design: r.design, name, piece, limit, space: where, short, checks: r.checks, assumptions: r.assumptions, unsupported: r.unsupported,
    skipped: r.skipped, fixLost: r.fixLost };
  const said = errors.length
    ? `Here’s a draft of ${name}, ${uDims(w, d, h)}, but it doesn’t pass my checks yet: ${errors[0].msg} Tell me what to change.`
    : `Here’s a draft: ${name}, ${uDims(w, d, h)}${short ? `, for ${short}` : ''}.`;
  return { results: { act: 'design', name, size: uDims(w, d, h), errors: errors.map(c => c.msg) }, card, said, credits: r.credits };
}
/* ---------- Decorate ----------
   A look the model describes, made from Kobo's own catalogue: each colour becomes the nearest wall paint (never a line sold for
   wood), film or wallpaper by ΔE00 (ralNearest), a named paint that paint, each floor one of Kobo's, the rail and the mouldings
   the walls' own settings, all written through the pickers' helpers (catalog.js: setFinishPaint, setFinishFilm, setFinishPaper,
   setRoomFloor) and fillFrames, as a person's own picks would be. Never a line sold for tiles either: an enamel for a kitchen's tiles
   isn't a bedroom's paint. */
const DECOR_IS = ['paint', 'panelling', 'pattern', 'wallpaper', 'film'];
/* A finish as the model sent it, kept as far as it fits (askClean's helpers: c): what it is (a paint when only a colour or a paint is
   given), its colours, a named paint, a pattern, mouldings, and on a wall's top finish what goes below a rail and the rail's height
   (in the person's units: 20 cm to 3 m). null: nothing usable. */
function decorFinish(f, top, c) {
  if (!f || typeof f !== 'object' || Array.isArray(f)) { if (f !== undefined && f !== null) c.drop(); return null; }
  const hex = (v) => (v === undefined || v === null ? undefined : typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : c.drop());
  const out = { is: c.oneOf(f.is, DECOR_IS), colour: hex(f.colour), colour2: hex(f.colour2), paint: c.text(f.paint, 80),
    pattern: c.oneOf(f.pattern, Object.keys(PATTERNS)), frames: c.oneOf(f.frames, FRAME_STYLES.map(x => x[0])) };
  if (!out.is) out.is = out.pattern ? 'pattern' : out.colour || out.paint ? 'paint' : undefined;
  if (top) {
    const at = c.numIn(f.at, imperial() ? 8 : 20, imperial() ? 118 : 300);
    if (at !== undefined) out.at = askMetres(at);
    if (f.below === 'none') out.below = 'none'; else if (f.below !== undefined) out.below = decorFinish(f.below, false, c) || undefined;
  }
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out.is || out.below || out.at !== undefined ? out : null;
}
/* The catalogue's wall paints, films and wallpapers with their colours in CIELAB, for the nearest (kept until the catalogue changes). */
let decorCache = null;
function decorLists() {
  const all = allProducts();
  if (decorCache && decorCache.all === all) return decorCache;
  const lab = (list) => list.filter(p => HEX.test(p.color || '')).map(p => ({ p, lab: hexLab(p.color) }));
  decorCache = { all, paint: lab(readyPaints().filter(p => !p.paint.wood && !p.paint.tiles)), film: lab(all.filter(p => p.kind === 'film' && coverFromProduct(p, 'film'))),
    paper: lab(all.filter(p => p.kind === 'wallpaper' && p.wallpaper && p.wallpaper.tile)) };
  return decorCache;
}
const decorNearest = (list, hex) => { const b = list.length && HEX.test(hex || '') ? ralNearest(hexLab(hex), list) : null; return b ? { p: b.r.p, d: b.d } : null; };
/* One finish put on f (a wall part's): what it became, for the results and the card (asked: the colour the model meant; got: the
   colour it is now; close: within RAL_NEAR of it, else the nearest Kobo sells; missing: nothing of that kind in the catalogue). */
function decorPut(f, spec) {
  const L = decorLists(), want = spec.colour || null, row = (is, p, n) => ({ is, name: p.name, shop: shopName(p), asked: want, got: p.color, close: !want || n.d <= RAL_NEAR });
  if (spec.is === 'pattern') {
    f.type = 'pattern'; if (spec.pattern) f.pattern = spec.pattern; if (want) f.color = want; if (spec.colour2) f.color2 = spec.colour2;
    return { is: 'pattern', name: PATTERNS[f.pattern], asked: want, got: f.color, got2: f.color2, close: true };
  }
  if (spec.is === 'film' || spec.is === 'wallpaper') {
    const n = decorNearest(spec.is === 'film' ? L.film : L.paper, want || f.color);
    if (!n) return { is: spec.is, missing: true };
    if (spec.is === 'film') setFinishFilm(f, n.p); else { setFinishPaper(f, n.p); f.type = 'image'; }
    return row(spec.is, n.p, n);
  }
  if (!spec.is) return null;
  f.type = spec.is === 'panelling' ? 'panel' : 'paint';
  const named = spec.paint && paintNamed(spec.paint), n = named ? { p: named, d: 0 } : want ? decorNearest(L.paint, want) : null;
  if (n) { setFinishPaint(f, n.p); return row(spec.is, n.p, n); }
  if (want) { f.color = want; f.paint = null; }
  return { is: spec.is, asked: want, got: f.color, close: true, ...(spec.paint ? { unknown: spec.paint } : {}) };
}
/* A wall decorated: a lower part below a rail when the finish has one ("none": one finish top to bottom; a split wall given none
   keeps its lower part), the rail's height when given, each part's finish and mouldings (those on that part replaced by new ones,
   linked, as Add mouldings does). rail: the look's rail style, or 'none'. Returns its rows, top part first. */
function decorWall(r, wid, spec, rail) {
  const cfg = r.walls[wid], rows = [];
  if (spec.below === 'none') cfg.layout = 'whole';
  else if (spec.below) { cfg.layout = 'split'; if (rail !== 'none') cfg.rail = true; }
  if (spec.at !== undefined && cfg.layout === 'split') cfg.split = clamp(spec.at, 0.2, Math.max(0.2, r.h - 0.2));
  const split = cfg.layout === 'split' && cfg.split < r.h - 0.01;
  const part = (key, s) => {
    const got = decorPut(cfg[key].f, s);
    if (got) rows.push({ ...got, part: split ? key : null });
    if (s.frames) {
      const on = (fr) => fr.wall === wid && (!split || (fr.v + fr.h / 2 > Math.min(cfg.split, r.h) ? 'hi' : 'lo') === key);
      r.frames = r.frames.filter(fr => !on(fr));
      const added = fillFrames(r, wid, key, { style: s.frames });
      r.frames.push(...added);
      rows.push({ is: 'frames', name: FRAME_NAMES[s.frames], n: added.length, part: split ? key : null });
    }
  };
  part(split ? 'hi' : 'lo', spec);
  if (split && spec.below && spec.below !== 'none') part('lo', spec.below);
  return rows;
}
/* One look's walls, floor and rail on the rooms it decorates. Returns what each became, for the results and the card. */
function decorRooms(h, rooms, L) {
  const out = [];
  for (const r of h.rooms.filter(x => rooms.includes(x.id))) {
    for (const wid of WALL_IDS) {
      const spec = L.walls[`${r.id}:${wid}`] || L.all;
      if (spec) for (const x of decorWall(r, wid, spec, L.rail)) out.push({ room: r.name, wall: WALL_NAMES[wid], ...x });
      const cfg = r.walls[wid];
      if (L.rail && cfg.layout === 'split') { cfg.rail = L.rail !== 'none'; if (L.rail !== 'none') cfg.railStyle = L.rail; }
    }
    if (L.floor) { setRoomFloor(r, { kobo: L.floor }); out.push({ room: r.name, is: 'floor', name: FLOORS[L.floor][0] }); }
  }
  return out;
}
/* The total of a look's shopping list (shopping, plans.js), the furniture included. */
const decorTotal = (h, id) => shopping(id ? lookHome(h, id) : h).total;
/* The walls of a room that got the same (finish, product and part) as one row, with where it went ("Back wall, Left wall, Bedroom";
   every wall: "Every wall, Bedroom"; "Floor, Bedroom") and the mouldings counted together: for the model and the look's card. */
function decorGroups(rows) {
  const groups = new Map();
  for (const x of rows) {
    const k = [x.room, x.is, x.name || '', x.part || '', x.missing ? 1 : 0, x.close === false ? 1 : 0, x.unknown || ''].join('|');
    const g = groups.get(k) || { ...x, walls: [], n: x.n === undefined ? undefined : 0 };
    if (x.wall) g.walls.push(x.wall);
    if (x.n !== undefined) g.n += x.n;
    groups.set(k, g);
  }
  return [...groups.values()].map(g => ({ ...g,
    where: `${g.walls.length === 4 ? 'Every wall' : g.walls.join(', ') || 'Floor'}${g.part ? (g.part === 'lo' ? ', below the rail' : ', above the rail') : ''}, ${g.room}` }));
}
/* A word's plural, for the moulding styles' names (FRAME_NAMES: frames, arches, padded panels). */
const nounMany = (w) => w + (/(s|x|z|ch|sh)$/i.test(w) ? 'es' : 's');
/* The rows as the model reads them: by their names, never colours' codes, at most 24, so a flat's looks stay within MAX_RESULTS. */
const decorSaid = (rows) => decorGroups(rows).slice(0, 24).map(g => ({ where: g.where, is: g.is,
  ...(g.name ? { name: g.name } : {}), ...(g.shop ? { shop: g.shop } : {}), ...(g.n !== undefined ? { mouldings: g.n } : {}),
  ...(g.missing ? { missing: `no ${g.is === 'film' ? 'adhesive film' : 'wallpaper'} for sale yet: left as it was` } : {}), ...(g.close === false ? { match: 'the nearest for sale, not close' } : {}),
  ...(g.unknown ? { unknown: `no paint named “${g.unknown}” for sale: the colour asked for, with no paint` } : {}) }));
/* New looks, one for each idea, each a copy of the look that was open (addLook), then the first opened; or the look open changed
   (Undo takes it back). ctx.apply(how) tells the studio: 'look' (another look open: drawn again, saved) or 'this' (one change to undo). */
function askDecorate(ctx, a) {
  const h = ctx.h, from = h.looks ? h.look : null, made = [];
  if (a.into === 'this') {
    const was = decorSnap(h, a.rooms), before = decorTotal(h, null), rows = decorRooms(h, a.rooms, a.looks[0]);
    if (decorSnap(h, a.rooms) === was) return { results: { act: 'decorate', into: 'this', error: 'Nothing changed', changed: decorSaid(rows) }, card: null, said: `Nothing changed${decorWhy(rows)}.` };
    const total = decorTotal(h, null);
    ctx.apply('this');
    const look = { id: h.look || null, name: a.looks[0].name || '', rows, total, change: total - before, priced: total > 0 || before > 0 };
    return { results: { act: 'decorate', into: 'this', changed: decorSaid(rows), ...decorCost(look) },
      card: { kind: 'look', into: 'this', looks: [look] }, said: `Done.${rows.some(x => x.name) ? ` ${decorLine(rows)}.` : ''} Undo takes it back.` };
  }
  let base = from, full = false;
  const same = [];                                                  // ideas that changed nothing (wallpaper Kobo doesn't sell): not kept
  for (const L of a.looks) {
    if (h.looks && base && h.look !== base) switchLook(h, base);    // each idea starts from the look that was open, not the last idea
    const l = addLook(h, L.name || '');
    if (!l) { full = true; break; }
    if (!base) base = h.looks[0].id;                                // the home's own decoration, now the look "Original"
    const was = decorSnap(h, a.rooms), rows = decorRooms(h, a.rooms, L);
    if (decorSnap(h, a.rooms) !== was) { made.push({ id: l.id, name: l.name, rows }); continue; }
    dropLook(h, l.id);                                              // back on the first look; one left, and the home has none again
    if (!h.looks) base = null; else if (h.look !== base) switchLook(h, base);
    same.push({ name: l.name, rows });
  }
  if (made.length && h.look !== made[0].id) switchLook(h, made[0].id);   // the first idea open, even when the home filled up after it
  // the rooms were swapped round: another look open, or (every idea dropped) drawn again as they were, with no step to undo
  if (made.length) ctx.apply('look'); else if (same.length) ctx.apply('this');
  const before = decorTotal(h, base);
  for (const m of made) { m.total = decorTotal(h, m.id); m.change = m.total - before; m.priced = m.total > 0 || before > 0; }
  const fullSaid = `The home has ${MAX_LOOKS} looks, the most it can have: delete one to make another.`;
  const unchanged = same.length ? { unchanged: same.map(s => ({ name: s.name, changed: decorSaid(s.rows), why: 'nothing in it could change, so it wasn’t kept' })) } : {};
  if (!made.length && full) return { results: { act: 'decorate', error: `The home already has ${MAX_LOOKS} looks, the most it can have: the person must delete one first`, ...unchanged }, card: null, said: fullSaid };
  if (!made.length) return { results: { act: 'decorate', error: 'Nothing changed', ...unchanged }, card: null, said: `Nothing changed${decorWhy(same.flatMap(s => s.rows))}.` };
  const names = made.map(m => m.name);
  return { results: { act: 'decorate', into: 'new', open: names[0], looks: made.map(m => ({ name: m.name, changed: decorSaid(m.rows), ...decorCost(m) })), ...unchanged,
    ...(full ? { error: `Only ${made.length} made: the home has ${MAX_LOOKS} looks now, the most it can have` } : {}) },
    card: { kind: 'look', into: 'new', base, looks: made },
    said: `${made.length > 1 ? `I made ${made.length} looks: ${andList(names)}. You’re looking at ${names[0]}.` : `I made a new look, ${names[0]}, and opened it.`}${full ? ` ${fullSaid}` : ''}` };
}
/* The rooms' decoration (LOOK_KEYS) as text, to tell whether an action changed anything. */
const decorSnap = (h, rooms) => JSON.stringify(h.rooms.filter(r => rooms.includes(r.id)).map(r => LOOK_KEYS.map(k => r[k])));
/* Why nothing changed, when it's a finish Kobo doesn't sell. */
function decorWhy(rows) {
  const m = rows.find(x => x.missing);
  return m ? `: I don’t sell ${m.is === 'film' ? 'adhesive film' : 'wallpaper'} yet` : '';
}
const decorChange = (v) => (Math.abs(v) < 0.005 ? euro(0) : `${v > 0 ? '+' : '−'}${euro(Math.abs(v))}`);
/* A look's shopping total and what it changed, only when something in it has a price (a home of Kobo's basics and paints mixed in
   the shop has none: "€0.00" would say it's free). */
const decorCost = (m) => (m.priced ? { total: euro(m.total), change: decorChange(m.change) } : { total: null, prices: 'I have none for these yet' });
/* Kobo's own short line for what changed: the first few walls and floors, by their names. */
function decorLine(rows) {
  const named = decorGroups(rows).filter(x => x.name), lc = (s) => s.toLowerCase();
  const what = (x) => (x.is === 'frames' ? plural(x.n, lc(x.name), nounMany(lc(x.name))) : x.is === 'panelling' ? `panelling in ${x.name}` : x.is === 'film' ? `adhesive film, ${x.name}`
    : x.is === 'pattern' ? `${lc(x.name)} pattern` : x.name);
  const said = named.slice(0, 3).map(x => `${x.where}: ${what(x)}`);
  return said.join('; ') + (named.length > 3 ? '; and more' : '');
}
/* ---------- Furnish ----------
   Real products placed in new looks, one for each idea, each a copy of the look that was open (furnish.js: furnishLook picks and
   places them, room by room). The look open never changes, and an idea that places nothing isn't kept. A furnish run again in the
   same message (the model fixing what didn't fit) replaces the looks the last one made. */
const FURNISH_NOUN = { tv: 'TV bench', chest: 'chest of drawers', table: 'table', bookcase: 'bookcase', box: 'piece' };
const FURNISH_HOW = { beside: 'beside', front: 'in front of', facing: 'facing' };
const FURNISH_RUNS = 3;                                                  // a furnish and two fixes a message
const furnishNoun = (role) => FURNISH_NOUN[role] || (FIND_ROLES.find(x => x.id === role) || { name: String(role) }).name.toLowerCase();
const furnishWhat = (role) => { const n = furnishNoun(role); return n[0].toUpperCase() + n.slice(1); };
/* What was asked for a piece, in words ("small grey bed for two up to €300"). */
function furnishAsked(pc) {
  return [pc.size || '', pc.colour ? askColour(pc.colour) : '', furnishNoun(pc.role), pc.sleeps === 2 ? 'for two' : pc.sleeps === 1 ? 'for one' : '',
    pc.maxPrice ? `up to ${euro(pc.maxPrice)}` : ''].filter(Boolean).join(' ');
}
/* Where a placed piece went (furnishRoom's how), in words: "against the back wall", "beside the bed", "at the desk". */
function furnishWhere(y) {
  const w = y.how || { kind: 'wall', wall: y.wall };
  if (w.kind === 'wall') return `against the ${WALL_NAMES[w.wall].toLowerCase()}`;
  if (w.kind === 'under') return !w.role ? 'in the middle of the room' : ['sofa', 'sofa-bed'].includes(w.role) ? `in front of the ${furnishNoun(w.role)}` : `under the ${furnishNoun(w.role)}`;
  if (w.kind === 'front' && FURNISH_SEATS.has(y.role)) return `at the ${furnishNoun(w.role)}`;
  return `${FURNISH_HOW[w.kind]} the ${furnishNoun(w.role)}`;
}
/* Why a piece wasn't placed, with Kobo's numbers (furnishRoom's missed). */
function furnishWhyText(m, pc) {
  const L = (v) => uLen(v, 'in'), what = furnishNoun(m.role), n = m.need;
  if (m.why === 'with') return `the ${m.withRole ? furnishNoun(m.withRole) : 'piece'} it goes ${FURNISH_HOW[m.rel] || 'with'} wasn’t placed`;
  if (m.why === 'none') return pc && pc.make ? `I can’t make one that passes my own checks in this room` : `the catalogue has no ${furnishAsked(pc)}`;
  if (m.why === 'tall') return `every ${furnishAsked(pc)} in the catalogue is taller than the room`;
  if (m.why === 'way') return 'every place it fits would block the way from the door to something else';
  const size = n ? `the smallest ${what} is ${L(n.w)} wide and ${L(n.d)} deep${m.front ? `, and needs ${L(m.front)} clear in front to be used` : ''}` : '';
  if (m.why === 'others') return `left out so the rest would fit${size ? `: ${size}` : ''}`;
  if (m.rel) return `no room ${FURNISH_HOW[m.rel]} the ${m.withRole ? furnishNoun(m.withRole) : 'piece'}${size ? `: ${size}` : ''}`;
  if (m.role === 'rug') return `no room for it clear of the doors${size ? `: ${size}` : ''}`;
  if (!n) return 'it fits nowhere';
  if (m.longest !== null && m.longest !== undefined && m.longest >= n.w - FIT_E) return 'where it would fit, it would stand in front of a window, in another piece’s room or in the way to it';
  return m.longest !== null && m.longest !== undefined ? `it fits nowhere: the longest stretch of free wall with room enough in front of it is ${L(m.longest)} long; ${size}` : `it fits nowhere: no stretch of free wall has room enough in front of it; ${size}`;
}
const furnishCheckText = (c) => (c.code === 'bed-side' ? 'the double bed has one side to get in by, not two'
  : `no way ${uLen(WALKWAY, 'in')} wide leads to the window in the ${WALL_NAMES[c.o.wall].toLowerCase()}`);
const furnishPrice = (y) => (typeof y.p.price === 'number' ? euro(y.p.price) : y.made ? 'none: made from my plans' : 'none yet');
/* A room's results for the model and its card: what went in, what didn't and why (alike together), how many pieces stayed as they
   were, what was taken out. Brief: each piece without its product's name and size, for a reply that would be too long. */
function furnishRoomSaid(q, brief = false) {
  const missed = [];
  for (const m of q.x.missed) {
    const why = furnishWhyText(m, q.pieces[m.pi]), g = missed.find(x => x.role === m.role && x.why === why);
    if (g) g.n++; else missed.push({ role: m.role, what: furnishWhat(m.role), why, n: 1 });
  }
  const one = (y) => (brief ? `${furnishWhat(y.role)}, ${furnishPrice(y)}, ${furnishWhere(y)}`
    : `${furnishWhat(y.role)}: ${String(y.p.name).slice(0, 50)}${y.p.shop ? ` (${y.p.shop})` : ''}, ${uDims(y.p.w, y.p.d, y.p.h)}, ${furnishPrice(y)}, ${furnishWhere(y)}`);
  const stay = q.x.items.slice(0, q.x.kept).filter(it => it.p.kind !== SPACE_KIND).length;
  return { room: q.r.name, placed: q.x.placed.map(one), ...(missed.length ? { not_placed: missed.map(x => `${x.n > 1 ? `${x.n} × ` : ''}${x.what}: ${x.why}`) } : {}),
    ...(stay ? { kept: `${plural(stay, 'piece')} already there, as they were` } : {}),
    ...(q.x.removed.length ? { taken_out: q.x.removed.map(it => String(it.p.name).slice(0, 50)) } : {}), ...(q.x.checks.length ? { worth_knowing: q.x.checks.map(furnishCheckText) } : {}),
    _missed: missed };
}
function askFurnish(ctx, a) {
  const h = ctx.h, pool = allProducts();
  let base = h.looks ? h.look : null;
  if (ctx.furnished) {                                                   // a fix: the looks the last furnish made go first
    base = ctx.furnished.base;
    for (const id of ctx.furnished.ids) dropLook(h, id);
    if (!h.looks) base = null; else if (base && h.look !== base) switchLook(h, base);
  }
  const made = [], none = [], avoid = {}, changedBefore = !!(ctx.furnished && ctx.furnished.ids.length);
  let full = false;
  for (const L of a.looks) {
    if (h.looks && base && h.look !== base) switchLook(h, base);       // each idea starts from the look that was open
    const l = addLook(h, L.name || '');
    if (!l) { full = true; break; }
    if (!base) base = h.looks[0].id;
    const res = furnishLook(h, L.rooms, pool, { budget: L.budget, spend: a.spend, avoid }), rooms = [];
    res.rooms.forEach((x, i) => {
      const r = x && askRoom(h, L.rooms[i].room);
      if (!r) return;
      r.items = x.items;
      for (const y of x.placed) (avoid[r.id] = avoid[r.id] || []).push({ role: y.role, wall: y.wall });     // the next idea differs
      rooms.push({ r, x, pieces: L.rooms[i].pieces });
    });
    if (rooms.some(q => q.x.placed.length)) { made.push({ id: l.id, name: l.name, budget: L.budget, rooms, res }); continue; }
    dropLook(h, l.id);
    if (!h.looks) base = null; else if (h.look !== base) switchLook(h, base);
    none.push({ name: l.name, rooms });
  }
  if (made.length && h.look !== made[0].id) switchLook(h, made[0].id);
  ctx.furnished = { base, ids: made.map(m => m.id) };
  if (made.length || none.length || changedBefore) ctx.apply('look');
  const cost = (m) => ({ ...(m.res.priced ? { total: euro(m.res.total) } : { total: null, prices: 'I have none for these yet' }),
    ...(m.budget ? { budget: euro(m.budget), ...(m.res.over ? { over_by: euro(m.res.over) } : m.res.priced ? { left: euro(m.budget - m.res.total) } : {}) } : {}) });
  const said = (q, brief) => { const { _missed, ...x } = furnishRoomSaid(q, brief); return x; };
  const fullSaid = `The home has ${MAX_LOOKS} looks, the most it can have: delete one to make another.`;
  const build = (brief) => ({ act: 'furnish', ...(made.length ? { open: made[0].name } : {}),
    ...(made.length ? { looks: made.map(m => ({ name: m.name, rooms: m.rooms.map(q => said(q, brief)), ...cost(m) })) } : {}),
    ...(none.length ? { not_kept: none.map(x => ({ name: x.name, rooms: x.rooms.map(q => said(q, true)), why: 'nothing could be placed, so it wasn’t kept' })) } : {}),
    ...(full ? { error: made.length ? `Only ${made.length} made: the home has ${MAX_LOOKS} looks now, the most it can have` : `The home already has ${MAX_LOOKS} looks, the most it can have: the person must delete one first` }
      : !made.length ? { error: 'Nothing could be placed' } : {}) });
  let results = build(false);
  if (askBytes([results]) > MAX_RESULTS - 1024) results = build(true);
  if (!made.length) return { results, card: null, said: full ? fullSaid : 'Nothing I looked for could be placed in the room as it is.' };
  const names = made.map(m => m.name), n = made[0].rooms.reduce((t, q) => t + q.x.placed.length, 0);
  const left = made[0].rooms.reduce((t, q) => t + q.x.missed.length, 0), where = andList(made[0].rooms.map(q => q.r.name));
  return { results,
    card: { kind: 'furnish', base, looks: made.map(m => ({ id: m.id, name: m.name, total: m.res.total, priced: m.res.priced, over: m.res.over, budget: m.budget || null,
      rooms: m.rooms.map(q => ({ id: q.r.id, name: q.r.name, placed: q.x.placed.map(y => ({ item: y.item.id, p: y.p, made: y.made, where: furnishWhere(y) })),
        missed: furnishRoomSaid(q)._missed.map(({ what, why, n: k }) => ({ what, why, n: k })) })) })) },
    said: made.length > 1 ? `I made ${made.length} looks: ${andList(names)}. You’re looking at ${names[0]}.${full ? ` ${fullSaid}` : ''}`
      : `I furnished ${where} in a new look, ${names[0]}, and opened it: ${plural(n, 'piece', 'pieces')} in${left ? `, ${left} I couldn’t place` : ''}.${full ? ` ${fullSaid}` : ''}` };
}
const ASK_RUN = { sum: askSum, pass: askPass, find: askFind, design: askDesign, decorate: askDecorate, furnish: askFurnish };

/* ---------- Asking ----------
   The ids the reply names, as chips: each with what it is and a label from the home as it is now. */
function askRefs(list, ids, h) {
  return [...new Set(Array.isArray(list) ? list.filter(x => typeof x === 'string') : [])].slice(0, 6).map(id => {
    const e = ids.get(id), r = e && askRoom(h, e.room);
    if (!r) return null;
    const it = e.type === 'item' && r.items.find(i => i.id === e.item);
    const label = e.type === 'room' ? r.name : e.type === 'wall' ? `${WALL_NAMES[e.wall]}, ${r.name}` : e.type === 'opening' ? `${OP_KINDS[e.o.kind]}, ${r.name}`
      : e.type === 'stretch' ? `Free on the ${WALL_NAMES[e.run.wall].toLowerCase()}, ${r.name}` : it ? (it.p.kind === SPACE_KIND ? `Space to fill, ${r.name}` : it.p.name) : null;
    return label ? { id, ...e, label } : null;
  }).filter(Boolean);
}
/* What the chat shows when the model's numbers fail the check twice and Kobo has no figures of its own for it. */
const ASK_UNCHECKED = 'Kobo couldn’t back every figure in that answer with your home’s measurements, so it isn’t shown. Try asking about one room, wall or piece.';
/* What it shows when a later round didn't come back and nothing was worked out before it. */
const ASK_LOST = 'Kobo’s answer didn’t come back. Send it again.';
/* The results sent back, oldest dropped first while they weigh more than MAX_RESULTS. */
function askFit(results) {
  let out = results.slice();
  while (out.length > 1 && askBytes(out) > MAX_RESULTS) out = out.slice(1);
  return out;
}
/* One message: the person's words (text, 1 to 600 characters), with the chat's last exchanges (history: { q, a }) and the answers to
   the questions the model asked first (answers: { ask, answer }, sent with that message's ask id: free). home: the home open;
   room: the room open on screen; selected: the piece selected; paintTool: the Paint tool's coats, coverage and tins (PAINT_GUESS
   until changed); used: rounds this message's ask id has had already (its questions'); step(where): 'asking' or 'working'. Each
   round the model either asks first (returned at once), picks an action (run here, its results sent in the next round) or replies
   (checked by numbersOk: a reply that fails goes back once with the numbers that failed, and failing again, Kobo's own lines stand
   in). A round that fails after the first keeps what the earlier ones made. Returns the reply (say), the ids it names (refs), the
   cards, the actions run (acts, their kinds; done, as Kobo ran them), the questions when it asks first, the ask id, the credits
   after it (null for admins), the model, how many rounds, how many of the action's values were dropped, whether a later round
   failed, whether the reply's numbers held (numbers: 'ok', 'fixed' on the second try, or 'replaced' by Kobo's own lines), and how
   long it took. apply(how): decorate's word to the studio that the home changed ('look': another look open; 'this': a change to undo). */
async function askKobo({ home, room = null, selected = null, text, history = [], answers = [], ask: askIn = null, paintTool = null, used = 0, draft = null, step = () => {}, apply = () => {} }) {
  const t0 = Date.now(), { facts, ids } = homeFacts(home, { room, selected });
  // what a design needs: the words and ask id it goes on, the rounds left after the ones asked so far (i: this one's), the draft to change
  let i = 0;
  const ctx = { h: home, ids, found: [], paintTool: paintTool || PAINT_GUESS, text, answers, draft, step, ask: askIn, most: () => ASK_ROUNDS - used - (i + 1), open: room, apply };
  const hist = history.slice(-ASK_HISTORY).map(x => ({ q: String(x.q || '').slice(0, 600), a: String(x.a || '').slice(0, 600) }));
  const words = [text, ...hist.flatMap(x => [x.q, x.a]), ...answers.map(x => `${x.ask} ${x.answer}`)];
  const results = [], cards = [], said = [], acts = [], done = [];
  let ask = askIn, credits, model = null, rounds = 0, dropped = 0, checked = false, say = '', refs = [], failed = false, numbers = 'ok';
  for (; used + i < ASK_ROUNDS; i++) {
    rounds = i + 1;                      // the API counts a round once it's asked, whatever comes back
    step(i ? 'working' : 'asking');
    let res;
    try {
      res = await S.cloud.design.chat({ text, facts, history: hist, results: askFit(results), ...(answers.length ? { answers } : {}), ...(ask ? { ask } : {}) });
    } catch (e) {
      if (!i) throw e;                   // nothing came back: the screen says why (the API gave the credit back)
      failed = true; break;
    }
    ask = res.ask || ask; model = res.model || model; ctx.ask = ask;
    if (res.credits !== undefined) credits = res.credits;
    if (res.askFirst) return { say: '', refs: [], cards, acts, done, questions: res.questions || [], askFirst: true, ask, credits, model, rounds, dropped, failed, numbers, ms: Date.now() - t0 };
    if (res.do) {
      const c = askClean(res.do, ctx);
      dropped += c.dropped;
      if (!c.act) { results.push({ act: String(res.do.act || '').slice(0, 20), error: c.error }); continue; }
      // looks are made once a message: a second decorate would build on the first's (each idea goes in the one action)
      if (c.act.do === 'decorate' && acts.includes('decorate')) { results.push({ act: 'decorate', error: 'Kobo decorates once a message: reply with what it made' }); continue; }
      if (c.act.do === 'furnish' && acts.filter(x => x === 'furnish').length >= FURNISH_RUNS) { results.push({ act: 'furnish', error: 'Kobo furnishes at most three times a message: reply with what it made' }); continue; }
      const out = await ASK_RUN[c.act.do](ctx, c.act);
      // a furnish run again replaced the looks the last one made: its card and line go too
      if (c.act.do === 'furnish') { const k = cards.findIndex(x => x.kind === 'furnish'); if (k >= 0) cards.splice(k, 1); acts.forEach((x, n) => { if (x === 'furnish') said[n] = ''; }); }
      acts.push(c.act.do); done.push(c.act); results.push(out.results); if (out.card) cards.push(out.card); said.push(out.said);
      if (out.credits !== undefined) credits = out.credits;
      // a design ends the message: its card shows the draft, and its own line says what it is (its rounds were the message's)
      if (c.act.do === 'design') { failed = !!out.failed; break; }
      continue;
    }
    if (!res.say) { failed = true; break; }                // neither an action nor a reply: the API sends none, but just in case
    const check = numbersOk(res.say, askSources(facts, results, words));
    if (!check.ok && !checked) {
      checked = true; numbers = 'fixed';
      results.push({ check: `These numbers in your reply aren’t Kobo’s: ${check.bad.join(', ')}. Reply again with only numbers from FACTS, RESULTS or the person’s words, copied as written. For a sum Kobo hasn’t done, run the action that does it.` });
      continue;
    }
    if (check.ok) { say = String(res.say || ''); refs = askRefs(res.refs, ids, home); } else numbers = 'replaced';
    break;
  }
  if (!say) say = said.filter(Boolean).join(' ') || (failed ? ASK_LOST : ASK_UNCHECKED);
  return { say, refs, cards, acts, done, questions: [], askFirst: false, ask, credits, model, rounds, dropped, failed, numbers, ms: Date.now() - t0 };
}
