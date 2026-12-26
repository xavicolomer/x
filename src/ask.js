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
const ASK_ACTS = ['sum', 'pass', 'find', 'design', 'decorate', 'restyle', 'furnish', 'add', 'room'];
const SUM_WHATS = ['floor', 'walls', 'paint', 'paper', 'flooring', 'mouldings', 'shopping', 'free'];
/* Answers one message may take, exchanges of the chat sent with it, and the most the facts and the results may weigh, in bytes of
   JSON: the API's own limits (api.mjs: ASK_ROUNDS, ASK_HISTORY, MAX_FACTS, MAX_RESULTS). */
const ASK_ROUNDS = 4, ASK_HISTORY = 4, MAX_FACTS = 24 * 1024, MAX_RESULTS = 12 * 1024, ASK_OPTIONS = 6;   // ASK_OPTIONS: a question's options, a flat's rooms
const ASK_ANSWER = 120;                                                    // an answer's length, in characters (api.mjs)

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
/* A product the chat showed, as the model reads it: its number on the card, and what the card says of it. */
function shownFacts(p, i) {
  const role = pieceRole(p);
  return { n: i + 1, name: p.name, ...(role ? { role } : {}), w: askLen(p.w), d: askLen(p.d), h: askLen(p.h), ...(HEX.test(p.color || '') ? { colour: furnFam(p) } : {}),
    ...(typeof p.price === 'number' ? { price: p.price } : {}), ...(p.shop ? { shop: p.shop } : {}) };
}
/* A spot picked in the room (the pin beside the chat's message box): { room, x, z } on the room's plan, with the wall when it's on one
   and the piece when one was tapped (item), as the home is now: null once its room is gone, kept inside a room made smaller. item: the
   piece there, the one tapped or whatever stands there since; space: the space marked there. */
function askSpot(h, spot) {
  const r = spot && h.rooms.find(x => x.id === spot.room);
  if (!r || !isFinite(spot.x) || !isFinite(spot.z)) return null;
  const x = clamp(spot.x, -r.w / 2, r.w / 2), z = clamp(spot.z, -r.l / 2, r.l / 2), wall = WALL_IDS.includes(spot.wall) ? spot.wall : null;
  const there = wall ? [] : r.items.filter(it => it.p.kind !== 'rug' && (it.id === spot.item || furnishOff(furnishBox(it), x, z) < 0.001)), on = there.filter(it => it.p.kind !== SPACE_KIND);
  const it = on.find(i => i.id === spot.item) || on[0], space = there.find(i => i.p.kind === SPACE_KIND);
  return { r, x, z, wall, item: it ? it.id : null, space: space ? space.id : null, ...(wall && isFinite(spot.y) ? { up: clamp(spot.y, 0, r.h) } : {}) };
}
/* The one name of a shop's series in their words ("KALLAX", "billy") that no piece in the home has; null when there's none, or several. */
function askSeries(ctx) {
  const words = new Set(searchText(ctx.text).split(/[^a-z0-9]+/)), first = (n) => (/^[A-ZÀ-Þ]{4,}\b/.test(n) ? searchText(n).split(/[^a-z0-9]+/)[0] : null);
  const hit = [...new Set(allProducts().filter(p => KINDS[p.kind] && p.shop).map(p => first(p.name)).filter(x => x && words.has(x)))];
  return hit.length === 1 && !ctx.h.rooms.some(r => r.items.some(i => first(i.p.name) === hit[0])) ? hit[0] : null;
}
/* ---------- What's being talked about ----------
   The chat's own memory of what each message was about, so "it", "darker" and "the other one too" are read from what happened and not
   guessed from the words. Each action leaves a touch: { type: item, wall, room, shown (products listed) or draft (a cabinet drawn),
   room, item, wall, name, did: what was done to it, in words, hex: its colour then, put: it was put in from the catalogue }, newest
   first (askTouch), kept with its message (ask.jsx) for as long as the history is. A piece the reply only named counts too.
   askFocus gives what "it" is now: what the person has selected or picked since the last message (pointed), else what the last action
   touched, else what is selected or picked; null when nothing is, and { gone } when the last thing touched has been taken out since
   (Undo): the one before it is never taken for it. before: the others still in the home, newest first, each once. */
const ASK_BEFORE = 4;
const touchKey = (t) => (t.type === 'item' ? 'i' + t.item : t.type === 'wall' ? `w${t.room}/${t.wall}` : t.type === 'room' ? 'r' + t.room : t.type);
/* A touch as it is now: null once what it's about isn't in the home; one put in by a card's Swap it in is the piece that's there. */
function touchNow(h, t) {
  if (t.type === 'shown' || t.type === 'draft') return t;
  const item = t.card ? t.card.item : t.item, r = t.type === 'item' ? h.rooms.find(x => x.items.some(i => i.id === item)) : askRoom(h, t.room);
  if (!r) return null;
  if (t.type !== 'item') return t;
  const it = r.items.find(i => i.id === item), same = !t.hex || pieceColour(it.p, t.part) === t.hex;
  return { ...t, item, room: r.id, name: it.p.name, ...(same ? {} : { did: 'its colour was changed, and changed again or undone since' }) };
}
function askFocus(h, { recent = [], selected = null, spot = null, pointed = null } = {}) {
  const at = askSpot(h, spot), item = (id, from) => { const r = id && h.rooms.find(x => x.items.some(i => i.id === id)); return r ? { type: 'item', item: id, room: r.id, name: r.items.find(i => i.id === id).p.name, from } : null; };
  const sel = item(selected, 'selected'), pick = item(at && (at.item || at.space), 'picked'), live = recent.map(t => touchNow(h, t)), last = recent.length ? (live[0] ? { ...live[0], from: 'chat' } : { gone: recent[0].name || 'what you worked on last' }) : null;
  let it = (pointed === 'spot' && (at ? pick || { none: true } : null)) || (pointed === 'selected' && sel) || last || pick || sel || null;
  if (it && it.none) it = null;                                          // a bare place picked: "here", and no "it" yet
  // what was done to the piece they point at, when the chat did something to it
  if (it && it.from !== 'chat' && it.type) { const t = live.find(x => x && touchKey(x) === touchKey(it)); if (t) it = { ...t, from: it.from }; }
  const seen = new Set(it && it.type ? [touchKey(it)] : []), before = [];
  for (const t of live) if (t && !seen.has(touchKey(t)) && t.type !== 'shown' && t.type !== 'draft' && before.length < ASK_BEFORE) { seen.add(touchKey(t)); before.push(t); }
  return { it, before };
}
/* The home as the model sees it, and the short ids that name its parts. Per room: its name, size and floor area, its walls (their
   length and finish), its openings (each door and window once in the home, with the same id in every room it's in: a door between
   two rooms shows in both, with the room it leads to), its pieces (name, kind, role, size, colour family, price, and the wall they
   stand against), the spaces someone marked to fill, and its free stretches (freeRuns). Never the home's name, its owner, an
   account or a home id, or a picture. room: the room open on screen; selected: the piece selected; shown: the products the chat's last
   search listed, numbered as its card numbers them ("the second one"); spot: the spot picked in the room (askSpot), as the wall it's on
   or nearest, how far along it and out from it, the piece there, the space marked there and the free stretch it's in; a room nothing
   of which is theirs yet is blank (roomBlank: its size, window and door are only where a home starts). Past MAX_FACTS, the other rooms
   shrink to their size, then the free stretches go, then all but 40 pieces a room. Returns { facts, ids }: ids maps a short id to
   what it names ({ type: room | wall | opening | item | stretch, room, and wall, o, item or run }). */
// drawn: the ids of the rooms the chat has drawn: theirs, even at the size a home starts with
const roomBlank = (r, drawn = []) => roomUnsized(r) && !drawn.includes(r.id);
function homeFacts(h, { room = null, selected = null, shown = [], spot = null, drawn = [], recent = [], pointed = null } = {}) {
  const ids = new Map(), short = new Map(), count = {};
  // an opening's says what it is (door1, window2, numbered together): with o1 and o2 the model took the window for the door
  const name = (key, prefix, what, of = prefix) => {
    if (!short.has(key)) { count[of] = (count[of] || 0) + 1; short.set(key, prefix + count[of]); ids.set(prefix + count[of], what); }
    return short.get(key);
  };
  const rid = new Map(h.rooms.map(r => [r.id, name('r:' + r.id, 'r', { type: 'room', room: r.id })]));
  for (const r of h.rooms) for (const wid of WALL_IDS) ids.set(`${rid.get(r.id)}/${wid}`, { type: 'wall', room: r.id, wall: wid });
  for (const r of h.rooms) for (const o of r.openings) name(`o:${r.id}:${o.id}`, o.kind, { type: 'opening', room: r.id, o }, 'o');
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
      pieces.push({ id, name: p.name, kind: p.kind, ...(role && role !== p.kind ? { role } : {}), ...size, ...wall, ...hungFacts(h, r, it, on), ...pieceFacts(p),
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
    return { id: R, name: r.name, ...(r.id === room ? { open: true } : {}), ...(roomBlank(r, drawn) ? { blank: true } : {}), w: askLen(r.w), l: askLen(r.l), h: askLen(r.h), floor: askArea(r.w * r.l),
      flooring: r.flooring ? { name: r.flooring.name, ...(r.flooring.shop ? { shop: r.flooring.shop } : {}) } : { name: (FLOORS[r.floor] || FLOORS.oak)[0], sold: false },
      walls: WALL_IDS.map(wid => wallFacts(r, wid, R)), openings, pieces, ...(spaces.length ? { spaces } : {}), free };
  });
  const open = room && rid.has(room) ? rid.get(room) : null, sel = selected && short.has('i:' + selected) ? short.get('i:' + selected) : null;
  // the spot picked: the longest free stretch it's in, for a find or a design there
  const at = askSpot(h, spot);
  let here = null;
  if (at) {
    const R = rid.get(at.r.id), near = (at.wall ? [at.wall] : WALL_IDS).map(wall => ({ wall, v: toWall(at.r, wall, { x0: at.x, x1: at.x, z0: at.z, z1: at.z }) })).sort((a, b) => a.v.t0 - b.v.t0)[0];
    const u = askLen(near.v.u0), out = at.wall ? 0 : askLen(near.v.t0), free = (rooms.find(x => x.id === R).free || []).filter(s => s.wall === `${R}/${near.wall}` && s.at[0] <= u && u <= s.at[1] && out <= s.d).sort((a, b) => b.w - a.w)[0];
    here = { room: R, on: at.wall ? 'wall' : 'floor', wall: `${R}/${near.wall}`, at: u, out, ...(at.up !== undefined ? { up: askLen(at.up) } : {}), ...(at.item ? { piece: short.get('i:' + at.item) } : {}), ...(at.space ? { space: short.get('i:' + at.space) } : {}), ...(free ? { stretch: free.id } : {}) };
  }
  // its looks (decorate makes more, up to MAX_LOOKS): how many, and with more than one their names and the one open
  const looks = h.looks ? { n: h.looks.length, max: MAX_LOOKS, names: h.looks.map(l => l.name), open: (h.looks.find(l => l.id === h.look) || h.looks[0]).name } : { n: 1, max: MAX_LOOKS };
  // what decorate can put on a wall now: wallpaper and film only while the catalogue sells some
  const D = decorLists(), finishes = DECOR_IS.filter(x => (x !== 'wallpaper' || D.paper.length) && (x !== 'film' || D.film.length));
  // what "it" is, and what the chat was about before that
  const F = askFocus(h, { recent, selected, spot, pointed }), named = (t) => (t.type === 'item' ? short.get('i:' + t.item) : t.type === 'wall' ? `${rid.get(t.room)}/${t.wall}` : rid.get(t.room));
  const about = (t) => (t.type === 'shown' ? { shown: true, ...(t.tried ? { name: t.tried } : {}), did: t.did } : t.type === 'draft' ? { draft: t.name, did: t.did } : { id: named(t), ...(t.name ? { name: t.name } : {}), ...(t.did ? { did: t.did } : {}), ...(t.hex ? { hex: t.hex } : {}) });
  const it = F.it && F.it.gone ? { gone: F.it.gone } : F.it ? { ...about(F.it), from: F.it.from, ...(F.it.type === 'item' ? itemFacts(h, F.it) : {}) } : null;
  let facts = { units: askUnits(), area: uAreaUnit(), floor: askArea(homeArea(h)), ...(open ? { open } : {}), ...(sel ? { selected: sel } : {}), ...(it ? { it } : {}), ...(F.before.length ? { before: F.before.map(about) } : {}), ...(here ? { spot: here } : {}), ...(shown.length ? { shown: shown.map(shownFacts) } : {}), looks, finishes, rooms };
  const shrink = [
    (f) => ({ ...f, rooms: f.rooms.map(x => (x.id === (open || f.rooms[0].id) ? x : { id: x.id, name: x.name, w: x.w, l: x.l, h: x.h, floor: x.floor, more: true })) }),
    (f) => ({ ...f, rooms: f.rooms.map(({ free, ...x }) => x) }),
    (f) => ({ ...f, rooms: f.rooms.map(x => (x.pieces ? { ...x, pieces: x.pieces.slice(0, 40) } : x)) }),
  ];
  for (const s of shrink) if (askBytes(facts) > MAX_FACTS) facts = s(facts);
  return { facts, ids };
}

/* Where a piece is on the wall: how high its underside hangs (up), or, for one standing against a wall, the free wall over it where a
   piece could hang (above: how long that stretch is and how high, from hangOver's height). */
function hungFacts(h, r, it, on) {
  if (hangsAt(it.p)) return { up: askLen(itemUp(it, r)) };
  if (!on || it.p.kind === 'rug' || it.p.h > 1.6) return {};
  const s = hangRun(h, r, on.wall, (on.u0 + on.u1) / 2, hangOver(r, it.p.h, 0));
  return s ? { above: { w: askLen(s.u1 - s.u0), h: askLen(s.hMax) } } : {};
}
/* The least free wall worth drawing a piece to hang on it for: less, and it goes on another. */
const HANG_LEAST = 0.3;
/* The free stretch of a wall from a height up (freeRuns) that a point along it, u, is in: the longest; null when it's taken there. */
const hangRun = (h, r, wall, u, from) => freeRuns(h, r, wall, { from }).filter(s => s.u0 <= u + 1e-6 && u <= s.u1 + 1e-6).sort((a, b) => (b.u1 - b.u0) - (a.u1 - a.u0) || b.hMax - a.hMax)[0] || null;
/* A piece's colour, by its family, as the room shows it (its work's, when it has some), and what's been done to it. */
function pieceFacts(p) {
  const hex = pieceColour(p), work = pieceWork(p);
  return { ...(hex ? { colour: restyleFam(hex) } : {}), ...(work ? { work } : {}) };
}
/* More about the piece they mean: its name, its legs' colour, and the colours or covers its shop sells it in (at most 16). */
function itemFacts(h, t) {
  const it = askRoom(h, t.room).items.find(i => i.id === t.item); if (!it || it.p.kind === SPACE_KIND) return {};
  const sold = soldIn(it.p), buys = pieceWork(it.p) ? restyleBuys(it.p) : [], trim = it.p.trim && pieceColour(it.p, 'trim');
  return { name: it.p.name, ...(trim ? { legs: restyleFam(trim) } : {}), ...(sold.length ? { sold_in: sold.slice(0, 16), ...(sold.length > 16 ? { and_more: sold.length - 16 } : {}) } : {}),
    ...(buys.length ? { its_work_needs: buys.map(b => `${b.name}: ${b.sub}`) } : {}) };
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
  const t = String(s ?? '').replace(/(\d)[xX*](?=\d)/g, '$1×'), out = [];                 // "4x3" is two numbers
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
    out.push({ text: m[0].trim(), kind, after, vals: vals.filter(([v]) => isFinite(v)) });
  }
  return out;
}
/* The numbers Kobo and the person gave, by kind: from the facts by their keys, from the results and the person's words by their
   units, each length also in the other units of its system. */
function askSources(facts, results, words) {
  const src = { length: [], area: [], money: [], volume: [], percent: [], any: [] };
  const add = (kind, v) => { if (typeof v === 'number' && isFinite(v)) { if (src[kind] && kind !== 'any') src[kind].push(v); src.any.push(v); } };
  const KEYS = { w: 'length', l: 'length', h: 'length', d: 'length', len: 'length', y: 'length', split: 'length', at: 'length', out: 'length', floor: 'area', price: 'money', mouldings: 'any' };
  const walk = (o, kind) => {
    if (typeof o === 'number') add(kind, o);
    else if (Array.isArray(o)) { if (kind) for (const x of o) walk(x, kind); else for (const x of o) walk(x, null); add('any', o.length); }
    else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) walk(v, KEYS[k] || (typeof v === 'number' ? 'any' : null));
  };
  walk(facts, null);
  // the amounts a piece's work needs are words in the facts, as they are in a result
  const needs = [facts, facts && facts.was, facts && facts.now].flatMap(f => (f && f.it && f.it.its_work_needs) || []);
  for (const s of [...(results || []).map(r => JSON.stringify(r)), ...needs, ...(words || [])]) for (const n of askNumbers(s)) for (const [v] of n.vals) add(n.kind || 'any', v);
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

/* ---------- What they said ----------
   A size the model sends must be one the person gave: it fills in likely ones otherwise, and they'd pass for theirs. askHeard(words)
   gives has(v, d): whether the length v (metres; within d of it) is in the words, a number with no unit read as cm, mm or m (or as
   inches or feet), "3 m 20" and 5′ 10″ as one length. null when a length is written in words ("three metres"), which it can't read. */
const ASK_SPELT = /\b(one|two|three|four|five|six|seven|eight|nine|ten|half|un|una|uno|dos|dues|tres|cuatro|quatre|cinco|cinc|seis|sis|siete|set|ocho|vuit|nueve|nou|diez|deu|medio|media|mig|mitja)\b[^.,;\d]{0,14}\b(m|cm|metros?|metres?|meters?|centi\w+|feet|foot|inch\w*|pies|pulgadas?)\b/;
function askHeard(words) {
  const t = words.join('\n'), got = [];
  if (ASK_SPELT.test(searchText(t))) return null;
  const N = '(\\d+(?:[.,]\\d+)?)', num1 = (x) => Number(x.replace(',', '.'));
  for (const m of t.matchAll(new RegExp(`${N}\\s?(?:m|metros?|metres?|meters?)\\s?(?:y |i |con |and |amb )?(\\d{1,2})(?!\\d|[.,]\\d)`, 'giu'))) got.push(num1(m[1]) + Number(m[2]) / 100);
  for (const m of t.matchAll(new RegExp(`${N}\\s?(?:'|’|′|ft|feet|foot|pies)\\s?(?:and |y )?${N}`, 'giu'))) got.push((num1(m[1]) * 12 + num1(m[2])) * INCH);
  for (const n of askNumbers(t)) {
    if (n.kind && n.kind !== 'length') continue;
    const u = (n.after.match(/^\s?(cm|mm|m|in|ft)\b/i) || n.after.match(/^\s?(metros?|metres?|meters?|inch|pulgadas?|feet|foot|pies?|″|"|′|'|’)/i) || ['', ''])[1].toLowerCase();
    const by = u === 'cm' ? [0.01] : u === 'mm' ? [0.001] : /^(m|met)/.test(u) ? [1] : /^(in|pul|″|")/.test(u) ? [INCH] : /^(f|pie|′|'|’)/.test(u) ? [12 * INCH] : [0.01, 0.001, 1, ...(imperial() ? [INCH, 12 * INCH] : [])];
    if (/^\s+in\s+[a-z]/i.test(n.after)) by.push(0.01, 0.001, 1);                      // "90 × 190 in the corner"
    for (const [v] of n.vals) for (const k of by) got.push(v * k);
  }
  return (v, d = 0.006) => got.some(x => Math.abs(x - v) <= d);
}
/* Words that say which end or side; that a size is a space's, not the piece's own; folded as searchText leaves them. */
const ASK_SIDED = /\b(left|right|izquierd|derech|esquerr|dret)/, ASK_GAP = /\b(space|gap|alcove|niche|recess|nook|between|under|fits?|fitting|inside|corner|hole|most|max|than|hueco|espacio|nicho|entre|debajo|bajo|quepa|cabe|caber|rincon|esquina|mas de|maximo|como mucho|forat|espai|raco|sota|capiga|hi cap)/;

/* Words that name a place for a piece to be made (a wall, a room, beside something): with none, it's made to its own sizes. */
/* Words for a piece that hangs on the wall, and words that say which wall (or that point at one). */
const ASK_HANGS = /(\b(float|hang|hung|wall ?-?(mount|hung|shel|cup|cab|unit)|on (the|a) wall|above|over the|flotant|colg|penj|de pared|de paret|encima de|sobre (el|la|los|las)|damunt))/;
const ASK_WHICH = /\b((back|left|right|front|window|door|that|this|other|opposite|end|same)( hand)? (side )?wall|wall (with|by|opposite|behind|facing)|by the|near the|beside|next to|opposite|facing|between|here|there|(esa|esta|aquesta|aquella|otra|altra|misma) pare[dt]|pare[dt] (del?|que|izquierd[ao]|derech[ao]|esquerr[ae]|dreta?)|aqui|ahi|alli|alla|junto|al lado|al costat|cerca|enfrente|davant|entre)\b/;
const ASK_PLACE = /\b(wall|room|here|there|spot|place|window|door|beside|next|behind|front|bed|sofa|hall|kitchen|pared|habitacion|cuarto|dormitorio|salon|cocina|pasillo|aqui|ahi|alli|ventana|puerta|junto|lado|detras|delante|cama|paret|dormitori|sala|cuina|passadis|aqui|alla|finestra|costat|darrere|davant|llit)/;
/* A wall's end named by the wall it meets ("near the back"), as left or right of it as you face it from inside. */
const ASK_ENDS = { left: { front: 'left', back: 'right' }, right: { back: 'left', front: 'right' } };

/* ---------- Cleaning an action ----------
   What the model sends is checked against the home and the catalogue as they are: ids from the facts (of the kind each place
   takes), kinds from KINDS, roles from FIND_ROLES, colours from PAINT_FAMILIES, a product only by its number in what find gave,
   sizes in the person's units in range. What doesn't pass is dropped and counted, as applyDesignPatch does; an action missing what
   it needs gives null and why, for the model to ask. ctx: { h, ids, found }, and in a chat the person's words (words, folded: said),
   the lengths in them (heard: askHeard) and whether they've answered questions (answers). A size nobody said isn't kept as theirs:
   Kobo guesses it and says so, or asks, when the answer turns on it. */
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
  // only the sizes they said, of w, d and h (any, where the words can't be read)
  const theirs = (o, also = () => false) => { if (o && ctx.heard) for (const k of Object.keys(o)) if (!ctx.heard(o[k]) && !also(o[k], k)) { delete o[k]; drop(); } return o && Object.keys(o).length ? o : null; };
  // a role's sizes as they said them; of a bed's width they didn't, only whether it's a single or a double
  const owned = (o, role) => { const d = dims(o), w = d && d.w, out = theirs(d); return role === 'bed' && w && !(out && out.w) ? { ...out, sleeps: w < 1.35 ? 1 : 2 } : out; };
  const told = !!(ctx.answers && ctx.answers.length), endOf = (v, w) => (w && ASK_ENDS[w] && ASK_ENDS[w][v]) || v;
  // where a piece hangs on a wall: over a piece that stands against one, or on a wall, at a place along it, and how high when they said
  // (or picked it: the spot's own height)
  // a wall the AI picked itself is no place: any wall of the room with room for it will do (no wall); one for a piece that stands isn't
  // on the wall at all; and how far along it goes counts only when they said it, or picked the spot
  const hungOn = (sp, over, on) => {
    const words = ctx.said === undefined ? null : `${ctx.said}\n${searchText(typeof raw.what === 'string' ? raw.what : '')}`, r = askRoom(ctx.h, (over || on).room);
    if (words !== null && !over && !ASK_HANGS.test(words)) return drop();
    const it = over && r.items.find(i => i.id === over.item), w = it ? againstWall(r, it) : null;
    if (it && (!w || it.p.kind === SPACE_KIND)) return drop();
    const len = (v, hi) => { const m = numIn(v, 0, top); return m === undefined ? undefined : askMetres(m) <= hi ? askMetres(m) : drop(); }, spot = ctx.spot && ctx.spot.wall ? ctx.spot : null;
    let up = len(sp.up, WALL_MOST);
    if (up !== undefined && ctx.heard && !ctx.heard(up) && !(spot && Math.abs(spot.up - up) < 0.006)) { up = undefined; drop(); }
    const named = !!w || words === null || ASK_WHICH.test(ctx.said) || (!!spot && spot.r.id === r.id && spot.wall === on.wall);
    if (!named) return { hang: true, room: r.id, ...(up !== undefined ? { up } : {}) };
    const wall = w ? w.wall : on.wall;
    let u = w ? (w.u0 + w.u1) / 2 : len(sp.at, frameLen(r, wall));
    if (!w && u !== undefined && ctx.heard && !ctx.heard(u) && !(spot && spot.wall === wall)) { u = undefined; drop(); }
    return { hang: true, room: r.id, wall, ...(u !== undefined ? { u } : {}), ...(it ? { over: it.id } : {}), ...(up !== undefined ? { up } : {}) };
  };
  // where it goes: a free stretch (with its parts) or one of its parts, a space the person marked, or sizes they gave
  const spaceOf = (sp) => {
    if (!sp || typeof sp !== 'object') return given(sp) ? drop() : undefined;
    if (given(sp.stretch)) { const s = ref(sp.stretch, 'stretch'); return s ? { id: s.id, room: s.room, run: s.run, ...(s.parts ? { parts: s.parts } : {}) } : undefined; }
    if (given(sp.item)) {
      const s = ref(sp.item, 'item'), r = s && ctx.h.rooms.find(x => x.id === s.room), it = r && r.items.find(i => i.id === s.item);
      return it && it.p.kind === SPACE_KIND ? { id: s.id, room: s.room, item: s.item } : s ? drop() : undefined;
    }
    const over = ref(sp.over, 'item'), on = ref(sp.wall, 'wall');
    if (over || on) return hungOn(sp, over, on);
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
    else {
      const role = oneOf(pc.role, FIND_ROLES.map(x => x.id)), all = dims(pc), d = theirs(all && { ...all });
      if (d && d.w && d.d && d.h) a.piece = { dims: d, ...(role ? { role } : {}) };
      else if (ctx.heard && !d && !told) return fail('They gave no size for it, and the answer turns on it: ask first ("ask_first": true) how wide, deep and high it is, with likely sizes as options');
      else if (role && (d || told)) { const own = addOwn(allProducts(), role, d || {}).p; a.piece = { dims: { w: own.w, d: own.d, h: own.h }, role, guess: ['w', 'd', 'h'].filter(k => !d || !d[k]) }; }
      else if (ctx.heard && (d || told)) return fail('Give the piece the "role" it is, with only the sizes they said: Kobo guesses the others');
      else if (all) drop();
    }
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
  } else if (raw.act === 'restyle') {
    // the pieces (none named: the one they mean, askFocus), and what they're to be: a colour, a thing by its name, darker or lighter, or
    // as another piece is
    const list = Array.isArray(raw.pieces) ? raw.pieces : given(raw.pieces) ? [raw.pieces] : [], piece = (v) => { const e = ref(v, 'item'), r = e && askRoom(ctx.h, e.room), it = r && r.items.find(i => i.id === e.item); return it && it.p.kind !== SPACE_KIND ? { id: v, room: r.id, item: it.id } : e ? drop() : undefined; };
    a.pieces = [...new Map(list.slice(0, 12).map(piece).filter(Boolean).map(x => [x.item, x])).values()];
    const F = ctx.focus ? ctx.focus() : { it: null }, it = F.it && F.it.type === 'item' ? { room: F.it.room, item: F.it.item } : null;
    if (list.length && !a.pieces.length) return fail('"pieces" are ids of furniture in FACTS ("i4")');
    if (!a.pieces.length) { if (!it) return fail('Say which piece, by its id in FACTS: ask them if you can’t tell'); a.pieces = [it]; a.meant = true; }
    a.part = oneOf(raw.part, RESTYLE_PARTS); a.with = oneOf(raw.with, RESTYLE_WITH); a.shade = oneOf(raw.shade, ['darker', 'lighter']); a.named = text(raw.name, 80);
    a.hex = !given(raw.colour) ? undefined : typeof raw.colour === 'string' && /^#[0-9a-f]{6}$/i.test(raw.colour) ? raw.colour.toLowerCase() : drop();
    // a RAL code is its own colour, never the model's guess at it
    const ral = ralSaid(raw.name) || (a.hex && !list.slice(1).length ? ralSaid(ctx.text) : null); if (ral) { a.hex = ral.hex; a.ral = ral.code; a.named = undefined; }
    a.like = piece(raw.like);
    if (given(raw.like) && !a.like) return fail('"like" isn’t a piece of furniture in FACTS: give its id from there');
    // paint only when they spoke of it: "in white" is the white its shop sells, or white as it is, before a tin of paint
    if (a.with === 'paint' && ctx.said !== undefined && !/paint|pint|enamel|esmalt|lacquer|laca|varnish/.test(ctx.said)) a.with = undefined;
    if (a.with === 'none' && (a.hex || a.named)) a.with = undefined;    // "white again" is white, not bare
    if (a.shade) a.hex = undefined;                                    // Kobo works out how much, from the colour it has
    if (!a.hex && !a.shade && !a.named && !a.like && !['oil', 'varnish', 'none'].includes(a.with)) return fail('Say what it’s to be: a "colour", a "name", a "shade", or "like" another piece');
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
        const pieces = furnishClean(R.pieces, room.room, { given, drop, ref, numIn, oneOf, said: ctx.said });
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
  } else if (raw.act === 'add') {
    // one piece (what it is: a piece moved, a product by its number, one they own, one like another, or any of a role or with the
    // words), and where: the spot picked, a part of the home by its id, else the place of the piece it stands in for, else the room open
    const inHome = (v) => { const e = ref(v, 'item'), r = e && askRoom(ctx.h, e.room), it = r && r.items.find(i => i.id === e.item); return it && it.p.kind !== SPACE_KIND ? { id: v, room: r.id, item: it.id } : e ? drop() : undefined; };
    const byNumber = (v) => { const n = numIn(v, 1, ctx.found.length); return n === undefined ? undefined : Number.isInteger(n) ? ctx.found[n - 1] : drop(); };
    a.role = oneOf(raw.role, FIND_ROLES.map(x => x.id)) || roleOfKind(oneOf(raw.kind, Object.keys(KINDS)));
    a.words = text(raw.words, 60); a.colour = oneOf(raw.colour, PAINT_FAMILIES.map(f => f[0])); a.maxPrice = numIn(raw.maxPrice, 1, 100000); a.shop = text(raw.shop, 40);
    a.size = oneOf(raw.size, FURNISH_SIZES); a.but = oneOf(raw.but, ADD_BUT);
    const want = raw.mine === true ? owned(raw, a.role) : theirs(dims(raw)); if (want) a.want = want;
    a.move = inHome(raw.move); a.instead = a.move ? undefined : inHome(raw.instead); a.product = byNumber(raw.product);
    // a product they name that the catalogue has and the home hasn't is the one they want: the model puts in "one like" what's there and says
    // it has none ("Put a KALLAX here")
    const series = raw.mine !== true && !a.move && !a.product && ctx.text !== undefined ? askSeries(ctx) : null;
    if (series && !searchText(`${raw.like || ''} ${raw.words || ''}`).includes(series)) { raw = { ...raw, like: series }; a.words = undefined; }
    if (typeof raw.like === 'number') a.like = byNumber(raw.like);
    else if (typeof raw.like === 'string' && /^([irs]|door|window|radiator)\d{1,4}$/.test(raw.like.trim())) a.like = inHome(raw.like.trim());
    else { const w = text(raw.like, 60); if (w) a.like = { words: w }; }
    // a piece or a product named that isn't one here: asked for again, as any other would be the wrong one
    const lost = ['move', 'instead', 'like', 'product'].find(k => given(raw[k]) && !a[k] && !(k === 'instead' && a.move));
    if (lost === 'product') return fail(ctx.found.length ? `"product" is the number of one found: 1 to ${ctx.found.length}` : '"product" is the number of one found, and none has been: use a ROLE or "words"');
    if (lost) return fail(`"${lost}" isn’t a piece of furniture in FACTS: give its id from there`);
    // whether the piece they point at fits where it stands: not a search for another like it
    const mine = raw.try === true && a.like && a.like.item && !want && !a.but && !a.size && !given(raw.at) && ctx.focus && ctx.text !== undefined ? askThis(ctx) : null;
    if (mine && mine.item === a.like.item) return fail(`${mine.name} is in ${mine.room} already: its size and the room's are in FACTS, so reply from them`);
    if (raw.try === true) a.try = true; else if (given(raw.try) && raw.try !== false) drop();
    if (raw.mine === true) { if (a.role) a.mine = true; else drop(); } else if (given(raw.mine) && raw.mine !== false) drop();
    if (!a.move && !a.product && !a.like && !a.role && !a.words && !a.instead) return fail('Say what to add: a product by its number, "like" a piece or a product, a ROLE, or words from its name');
    // beside a piece or an opening, the end only when they said which: else whichever has room
    const beside = typeof raw.at === 'string' && /^(i|door|window|radiator)\d/.test(raw.at), side = beside && ['left', 'right'].includes(raw.side) && ctx.said !== undefined && !ASK_SIDED.test(ctx.said) ? drop() : oneOf(endOf(raw.side, typeof raw.at === 'string' && raw.at.includes('/') ? raw.at.split('/')[1] : null), ADD_SIDES), here = raw.at === 'spot', to = here || !given(raw.at) ? null : ref(raw.at, 'room', 'wall', 'opening', 'item', 'stretch');
    if (here && !ctx.spot) return fail('No spot is picked in the room: ask them to tap the pin beside the message box, then the place');
    if (given(raw.at) && !here && !to) return fail('Say where by an id from FACTS, or "spot" for the spot picked');
    if (here || (!to && ctx.spot && !a.instead)) {
      // on a piece: beside it at the end nearest the tap, or in its place when it goes; in a space marked to fill: there
      const s = ctx.spot, on = s.item || s.space, e = on ? addTarget(ctx, { type: 'item', room: s.r.id, item: on }, side, a.instead) : null;
      if (a.move && a.move.item === s.item) return fail('The spot picked is that piece itself: ask them to pick the place it goes to');
      a.at = !e ? { room: s.r.id, to: { at: 'spot', x: s.x, z: s.z, ...(s.wall ? { wall: s.wall } : {}) } } : e.to.at === 'piece' && !e.to.side ? { ...e, to: { ...e.to, x: s.x, z: s.z } } : e;
      a.here = true;
    }
    else if (to) a.at = addTarget(ctx, to, side, a.move || a.instead);
    else if (a.instead) a.at = { room: a.instead.room, to: { at: 'stood' } };
    else if (a.move) return fail('Say where it goes: "spot", or an id from FACTS');
    else { const r = askRoom(ctx.h, ctx.open) || (ctx.h.rooms.length === 1 ? ctx.h.rooms[0] : null); if (!r) return fail('Say which room, by its id'); a.at = { room: r.id, to: { at: 'room' } }; }
    if (!a.at) return fail('That place isn’t in the home any more');
    // "facing the window" is across from it: against its own wall a piece turns its back to it
    if (a.at.to.at === 'wall' && ctx.text !== undefined && ASK_FACES.test(askNow(ctx))) {
      const win = new Set((roomOpenings(ctx.h, askRoom(ctx.h, a.at.room)) || []).filter(o => o.kind === 'window').map(o => o.wall));
      if (win.has(a.at.to.wall) && !win.has(ACROSS[a.at.to.wall])) a.at.to.wall = ACROSS[a.at.to.wall];
    }
  } else if (raw.act === 'room') {
    // a room of theirs: a new one, or (room) one here put right; sizes in metres from here on, walls by their names
    const len = (v, lo = 0.5) => { const n = numIn(v, lo, top); return n === undefined ? undefined : askMetres(n); }, wall = (v) => oneOf(typeof v === 'string' && v.includes('/') ? v.split('/')[1] : v, WALL_IDS);
    const rows = (v, most, f) => (Array.isArray(v) ? v : given(v) ? [v] : []).slice(0, most).map(o => { const x = o && typeof o === 'object' ? f(o) : null; if (!x) return drop(); for (const k of Object.keys(x)) if (x[k] === undefined) delete x[k]; return x; }).filter(Boolean);
    const room = ref(raw.room, 'room'), next = ref(raw.beside, 'room');
    if (given(raw.room) && !room) return fail('Say which room by its id, or leave "room" out for a new one');
    a.room = room && room.room; a.name = text(raw.name, 60); a.beside = next && next.room; a.side = oneOf(raw.side, WALL_IDS);
    for (const k of ['w', 'l', 'h']) a[k] = len(raw[k]);
    // the home's only room is the one they describe while it's blank, or bare and as big as they say; not once the chat has drawn it, nor when they say theirs is beside it
    const only = ctx.h.rooms.length === 1 && !(ctx.drawn || []).includes(ctx.h.rooms[0].id) ? ctx.h.rooms[0] : null;
    if (!a.room && !given(raw.beside) && !a.side && only && (roomBlank(only) || (roomStarter(only) && ['w', 'l'].every(k => a[k] && Math.abs(a[k] - only[k]) < 0.006)))) a.room = only.id;
    // its width and its length: said, as they are, another room's, or one of these by as much as they said; else asked for, and once they've answered, Kobo's guess
    const now = a.room && askRoom(ctx.h, a.room), set = ctx.h.rooms.filter(r => !roomBlank(r, ctx.drawn));
    if (ctx.heard && now && roomBlank(now, ctx.drawn) && !(a.w && a.l) && !told) return fail('They didn’t say how wide and how long it is, and nobody has given its size yet: ask first ("ask_first": true), with likely sizes as options');
    if (ctx.heard) {
      if (a.h && !ctx.heard(a.h) && !(now && ctx.heard(Math.abs(a.h - now.h))) && !set.some(r => Math.abs(r.h - a.h) < 0.006)) { delete a.h; drop(); }
      const guess = ['w', 'l'].filter(k => a[k] && !ctx.heard(a[k]) && !(now && set.includes(now) && ctx.heard(Math.abs(a[k] - now[k]))) && !set.some(r => ['w', 'l'].some(j => Math.abs(r[j] - a[k]) < 0.006)));
      if (guess.length && !told) return fail(`They didn’t say how ${guess.map(k => (k === 'w' ? 'wide' : 'long')).join(' and how ')} it is: ask first ("ask_first": true), with likely sizes as options`);
      if (guess.length) a.guess = guess;
    }
    a.openings = rows(raw.openings, 20, o => {
      const at = ref(o.id, 'opening'), kind = oneOf(o.kind, Object.keys(OP_KINDS));
      if (given(o.id) ? !at : !kind) return null;
      const own = { from: len(o.from, 0), w: len(o.w), h: len(o.h), y: len(o.sill, 0) }, was = at && { ...at.o, from: at.o.off };
      for (const k of Object.keys(own)) if (own[k] === undefined) delete own[k];
      // as another here is, or this one by as much as they said; a sill or a start at 0, a window to the ceiling
      theirs(own, (v, k) => (['from', 'y'].includes(k) && v === 0) || (was && ctx.heard(Math.abs(v - was[k]))) || (k === 'h' && Math.abs(v - (a.h || (now && now.h) || 0)) < 0.006) || (k !== 'from' && set.some(r => r.openings.some(x => Math.abs(x[k] - v) < 0.006))));
      const on = wall(o.wall);
      return { ...(at ? { id: at.o.id, room: at.room } : { kind }), wall: on, side: oneOf(endOf(o.side, on || (at && at.o.wall)), ['left', 'middle', 'right']), ...own };
    });
    a.remove = (Array.isArray(raw.remove) ? raw.remove : given(raw.remove) ? [raw.remove] : []).map(v => ref(v, 'opening')).filter(Boolean).map(e => ({ id: e.o.id, room: e.room }));
    askGone(ctx, a);
    if (a.remove.some(x => a.openings.some(o => o.id === x.id))) return fail('An opening is both changed and taken out: look at its "kind" in FACTS, and give each id once');
    a.pieces = rows(raw.pieces, ROOM_PIECES, o => {
      const role = oneOf(o.role, FIND_ROLES.map(x => x.id)) || roleOfKind(oneOf(o.kind, Object.keys(KINDS))), want = owned(o, role);
      const on = wall(o.wall);
      return role ? { role, ...(want ? { want } : {}), wall: on, side: oneOf(endOf(o.side, on), ['left', 'middle', 'right']) } : null;
    });
    if (!a.name && !a.w && !a.l && !a.h && !a.openings.length && !a.remove.length && !a.pieces.length) return fail('Say what the room is: its sizes, its openings or what stands in it');
  } else if (raw.act === 'design') {
    a.space = spaceOf(raw.space); a.brief = text(raw.what, 160);
    // the piece's own sizes sent again as a space to fill, or a stretch when they named no place: the words are enough (they go with it)
    if (a.space && ctx.said !== undefined && !ASK_GAP.test(ctx.said) && (a.space.dims || (a.space.run && !ASK_PLACE.test(ctx.said)))) { a.space = undefined; drop(); }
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
    if (a.space && a.space.hang) { a.space = undefined; drop(); }                 // the catalogue's pieces stand on the floor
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
    if (!role && c.given(P.kind)) role = roleOfKind(c.oneOf(P.kind, Object.keys(KINDS)));
    if (!role) { if (c.given(P.role) || c.given(P.kind)) return; c.drop(); return; }
    const pc = { role, size: c.oneOf(P.size, FURNISH_SIZES), colour: c.oneOf(P.colour, PAINT_FAMILIES.map(f => f[0])), maxPrice: c.numIn(P.maxPrice, 1, 100000) };
    // "medium" is the model's own unless they said it: no class at all then, so a budget may take any size
    // (with it, "for under €400" came to €443)
    if (pc.size === 'medium' && c.said !== undefined && !/\b(medium|mid|middling|median|mitja)/.test(c.said)) { delete pc.size; c.drop(); }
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
/* A kind's catch-all role (a dresser: a chest of drawers), or undefined. */
const roleOfKind = (k) => { const r = k && FIND_ROLES.find(x => x.kinds.includes(k) && String(x.re) === '/./'); return r ? r.id : undefined; };
/* An add's place from the thing it names (e: what a fact's id stands for), as furnishAdd takes it: the room, and to. A door between two
   rooms is in both: the one on screen's side, else the side of the room that keeps it. A piece's own place when it's the one going. */
// this message and what they answered to it, folded: never an older one, nor Kobo's own words
const askNow = (ctx) => searchText([ctx.text, ...(ctx.answers || []).map(x => x.answer)].join('\n'));
const ASK_AT_WINDOW = /\b(?:under(?:neath)?|below|beneath|by|at|near|beside|next to|in front of) (?:the |a |my |that )?window|\b(?:bajo|debajo de|junto a|al lado de|cerca de|delante de|frente a|enfrente de) (?:la |una |mi )?ventana|\b(?:sota|al costat de|a prop de|davant(?: de)?) (?:de )?(?:la |una )?finestra/;
const ASK_FACES = /\bfac(?:es?|ing) (?:the|a|my) window|\b(?:mirando|mire|mirant|miri|de cara|encarad\w) (?:hacia |cap )?(?:a |al? )?(?:la )?(?:ventana|finestra)/;
const ACROSS = { back: 'front', front: 'back', left: 'right', right: 'left' };
function addTarget(ctx, e, side, going) {
  const r = askRoom(ctx.h, e.room), end = ['left', 'right', 'middle'].includes(side) ? { side } : {};
  if (!r) return null;
  if (e.type === 'room') return { room: r.id, to: side === 'middle' ? { at: 'spot', x: 0, z: 0, middle: true } : { at: 'room' } };
  if (e.type === 'wall') return { room: r.id, to: { at: 'wall', wall: e.wall, ...end } };
  if (e.type === 'stretch') return { room: r.id, to: { at: 'run', run: e.run, ...end } };
  if (e.type === 'opening') {
    // facing a window: against the wall across from it, unless their words put it at the window ("a desk under the window")
    if (side === 'facing' && !(ctx.text !== undefined && ASK_AT_WINDOW.test(askNow(ctx)))) return { room: r.id, to: { at: 'wall', wall: ACROSS[e.o.wall] } };
    for (const q of [askRoom(ctx.h, ctx.open), r]) {
      const o = q && roomOpenings(ctx.h, q).find(x => x.id === e.o.id && (q === r ? !x.from : x.from === r.id));
      if (o) return { room: q.id, to: { at: 'opening', o, ...(side === 'left' || side === 'right' ? { side } : {}) } };
    }
    return null;
  }
  const it = r.items.find(i => i.id === e.item);
  if (!it) return null;
  if (it.p.kind === SPACE_KIND) return { room: r.id, to: { at: 'space', item: it.id } };
  return { room: r.id, to: going && going.item === it.id ? { at: 'stood' } : { at: 'piece', item: it.id, ...(side && side !== 'middle' ? { side } : {}) } };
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
  return { name: pc.role ? furnishWhat(pc.role) : 'A piece', ...(pc.dims || { w: 0, d: 0, h: 0 }) };
}
function askPass(ctx, a) {
  const o = a.opening.o, r = askRoom(ctx.h, a.opening.room), pc = askPiece(ctx, a.piece), res = passesOpening(pc, o), L = (m) => uLen(m, 'in');
  const what = `${OP_KINDS[o.kind]}, ${WALL_NAMES[o.wall].toLowerCase()} of ${r ? r.name : 'the room'}`;
  const way = `${L(res.across)} across, ${L(res.up)} up and ${L(res.along)} along`;
  const room = res.ok ? `${L(res.spareW)} to spare across and ${L(res.spareH)} up` : [res.spareW < 0 ? `${L(-res.spareW)} too wide` : '', res.spareH < 0 ? `${L(-res.spareH)} too tall` : ''].filter(Boolean).join(' and ');
  // the sizes nobody said (askClean's guess), the middle of the catalogue's
  const took = (a.piece.guess || []).map(k => `${L(pc[k])} ${{ w: 'wide', d: 'deep', h: 'high' }[k]}`), guessed = took.length ? `I guessed it’s ${andList(took)}, the middle of the catalogue’s: measure yours, as the answer turns on it.` : '';
  const note = (guessed ? `${guessed} ` : '') + (o.kind === 'door' ? 'Measured on the doorway as drawn: the door’s leaf and stops take some of its width, so measure between the stops. A turn in a hall or on a landing isn’t counted.' : 'Measured on the window as drawn. Getting it up to the sill isn’t counted.');
  const results = { act: 'pass', piece: pc.name, size: uDims(pc.w, pc.d, pc.h), through: `the ${OP_KINDS[o.kind].toLowerCase()} in the ${WALL_NAMES[o.wall].toLowerCase()} of ${r ? r.name : 'the room'}`,
    opening: uDims(o.w, o.h), goes: res.ok, carried: way, room, ...(took.length ? { guessed: `${took.join(', ')}: they didn’t say, so tell them it’s your guess` } : {}), note };
  const who = `${pc.name} (${uDims(pc.w, pc.d, pc.h)})`, door = `the ${OP_KINDS[o.kind].toLowerCase()} (${uDims(o.w, o.h)})`;
  const said = res.ok ? `${who} goes through ${door} carried ${way}, with ${room}.${guessed && ` ${guessed}`}` : `${who} doesn’t go through ${door}: the best way round, ${way}, is ${room}.${guessed && ` ${guessed}`}`;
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
  } else if (sp && sp.hang) {
    // on any wall of the room: nothing to measure until it's drawn
    if (!sp.wall) return { space: null, spaceSaid: '', runs: null, short: '', limit: null, from: sp.up !== undefined ? sp.up : hangOver(askRoom(ctx.h, sp.room), 0, 0) };
    // on the wall: from the height it hangs at (theirs, else hangOver's), the free stretch there, up to the ceiling or what hangs above
    const r = askRoom(ctx.h, sp.room), it = sp.over && r.items.find(i => i.id === sp.over), wall = `${WALL_NAMES[sp.wall].toLowerCase()} in ${r.name}`;
    const from = sp.up !== undefined ? sp.up : hangOver(r, it ? it.p.h : 0, 0), at = sp.u;
    const all = freeRuns(ctx.h, r, sp.wall, { from }).sort((a, b) => (b.u1 - b.u0) - (a.u1 - a.u0)), s = at === undefined ? all[0] : hangRun(ctx.h, r, sp.wall, at, from);
    short = it ? `the wall over ${it.p.name}` : `the ${wall}`;
    if (!s) return { space: null, spaceSaid: '', runs: null, short, limit: null, taken: { short, from } };
    // hardly any wall free there, and nothing it must go over: on another wall of the room, and the reply says so
    if (!it && s.u1 - s.u0 < HANG_LEAST) return { space: null, spaceSaid: '', runs: null, short: '', limit: null, from, narrow: `Only ${L(s.u1 - s.u0)} of ${short} is free at that height, so it goes on another wall` };
    space = { w: s.u1 - s.u0, d: s.dMax, h: s.hMax, wall: true };
    spaceSaid = `${short}: ${L(space.w)} of free wall from ${L(from)} up`;
    limit = { w: space.w, d: space.d, h: space.h };
    return { space, spaceSaid, runs, short, limit: designLimit(limit), from };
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
/* What a search of the catalogue gives (findProducts, q), and whether by meaning: when no product has the words, those nearest them. */
async function askProducts(pool, q) {
  const res = findProducts(pool, q);
  if (!q.words || res.matched) return { res, byMeaning: false };
  const role = q.role && FIND_ROLES.find(x => x.id === q.role), what = role ? role.name : q.kind ? kindName(q.kind) : '';
  const among = meaningHits(pool, await meaningSearch(`${q.words} ${what}`.slice(0, SEARCH_MAX))).map(([p]) => p);
  const alt = among.length ? findProducts(pool, { ...q, words: '', among }) : null;
  return alt && alt.matched ? { res: alt, byMeaning: true } : { res, byMeaning: false };
}
/* A find (findProducts on the words as the search boxes match them). When no product has the words (another language, a word the
   shop doesn't use: "oak" for IKEA España's "roble"), the products nearest them in meaning, with what's looked for (the site's
   search, meaningSearch: no AI credit, and answered from the session's or CloudFront's copy when asked before), go through the same
   role, colour, price, shop and space; offline, or with search off, nothing found is nothing found. */
async function askFind(ctx, a) {
  if (ctx.carried) { ctx.found = []; ctx.carried = false; }                // this message's own numbers, as its card has them, from 1
  const L = (m) => uLen(m, 'in'), { space, spaceSaid, runs } = askSpace(ctx, a.space), pool = allProducts();
  const q = { role: a.role, kind: a.kind, words: a.words, colour: a.colour, maxPrice: a.maxPrice, shop: a.shop, mattress: a.mattress,
    space, spaces: runs && runs.map(x => ({ w: x.u1 - x.u0, d: x.dMax, h: x.hMax, wall: true })), sort: a.sort || (space ? 'fills' : undefined), n: a.n || 6 };
  const { res, byMeaning } = await askProducts(pool, q);
  // where along the wall a piece goes, when the stretch has parts: the part it was measured in
  const along = (x) => (runs && runs.length > 1 ? { along: `${L(runs[x.box].u0)} to ${L(runs[x.box].u1)} from the wall’s left end` } : {});
  const base = ctx.found.length;
  ctx.found.push(...res.items.map(x => x.p));
  const spare = (s) => (s ? ['w', 'd', 'h'].filter(k => isFinite(s[k])).map(k => `${L(Math.max(0, s[k]))} ${{ w: 'across', d: 'deep', h: 'up' }[k]}`).join(', ') : undefined);
  const over = (o) => ['w', 'd', 'h'].filter(k => o[k] > FIT_E).map(k => `${L(o[k])} too ${{ w: 'wide', d: 'deep', h: 'tall' }[k]}`).join(' and ');
  const price = (p) => (typeof p.price === 'number' ? euro(p.price) : 'no price');
  const results = { act: 'find', for: askFor(a), ...(byMeaning ? { note: 'No product has those words: these are the nearest by what they mean' } : {}),
    ...(space ? { space: spaceSaid } : {}), found: res.total, items: res.items.map((x, i) => ({ n: base + i + 1, name: x.p.name,
    shop: x.p.shop, size: uDims(x.p.w, x.p.d, x.p.h), price: price(x.p), ...(soldIn(x.p).length > 1 ? { also_sold_in: soldIn(x.p).slice(0, 16) } : {}), ...(x.turned ? { turned: true } : {}), ...(space ? { spare: spare(x.spare) } : {}), ...along(x) })),
    ...(res.near.length ? { near: res.near.map(x => ({ name: x.p.name, shop: x.p.shop, size: uDims(x.p.w, x.p.d, x.p.h), price: price(x.p), over: over(x.over), ...along(x) })) } : {}) };
  // Kobo's own line stands in for a reply that didn't come, over the card that lists them: how many, and the nearest miss when none fit
  const said = res.items.length
    ? `${askFor(a)}${space ? ` for ${spaceSaid}` : ''}: ${byMeaning ? 'no product has those words; by what they mean, ' : ''}${res.total} ${space ? 'fit' : 'found'}${res.total > res.items.length ? `, the first ${res.items.length} below` : ', below'}.`
    : `Nothing in the catalogue${space ? ` fits ${spaceSaid}` : ' matches'} (I looked for: ${askFor(a)}).${res.near.length ? ` The nearest, ${res.near[0].p.name}, is ${over(res.near[0].over)}.` : ''}`;
  return { results, card: { kind: 'find', base, items: res.items.map(x => ({ ...x, run: runs ? runs[x.box] : null })), near: res.near, space: a.space || null, total: res.total,
    ...(byMeaning ? { meaning: true } : {}) }, said };
}
/* Draws one of Kobo's cabinets for a space (Describe it's loop, designAsk) on this message's ask id and words, so it costs nothing
   more, in the rounds the message has left (ctx.most()); it ends the message: the draft's card says the rest. change: the draft this
   chat made last, changed (ctx.draft: { design, name, limit, space }). Its results are what the model would need for a reply. */
async function askDesign(ctx, a) {
  const draft = a.change ? ctx.draft : null, got = askSpace(ctx, a.space);
  // a change keeps the draft's space unless the words name another
  const limit = a.space ? got.limit : draft ? draft.limit : null, where = (got.narrow ? { hang: true, room: a.space.room } : a.space) || (draft && draft.space) || null, short = a.space ? got.short : draft ? draft.short : '';
  const most = ctx.most();
  if (most < 1) return { results: { act: 'design', error: 'no rounds left' }, card: null, said: 'That needs a message of its own: ask me again to draw it.' };
  if (got.taken) return { results: { act: 'design', error: `no free wall there: something is on ${got.short} from ${uLen(got.taken.from, 'in')} up` }, card: null,
    said: `There’s no free wall there: something is already on ${got.short} from ${uLen(got.taken.from, 'in')} up.` };
  const base = cleanProduct(allProducts().find(p => p.ref === DESIGN_START)), hang = a.space && a.space.hang ? (got.narrow ? { hang: true, room: a.space.room, ...(a.space.up !== undefined ? { up: a.space.up } : {}) } : a.space) : null;
  // one for the wall starts there, so the model has only its size and what's in it to choose
  const from = draft ? draft.design : pieceDesign(base), start = hang ? cleanDesign({ ...from, base: { type: 'wall', h: got.from } }) : from;
  let r;
  try {
    r = await designAsk(ctx.text, start, { mode: draft ? 'change' : 'new', ask: ctx.ask, limit, brief: a.brief || '', most,
      answers: ctx.answers, step: (w) => ctx.step(w === 'fixing' ? 'fixing' : 'drafting') });
  } catch (e) {
    return { results: { act: 'design', error: 'lost' }, card: null, said: 'I couldn’t draw it just now. Ask me again in a moment.', failed: true };
  }
  if (r.askFirst) {
    const qs = r.questions.map(q => `${q.ask}${q.default ? ` (say “${q.default}”, for instance)` : ''}`);
    // rare (the brief says to draw at once): the line asks, and the next message answers with the words
    return { results: { act: 'design', asks: qs }, card: null, credits: r.credits, said: `Before I draw it, tell me in your next message: ${qs.join(' ')}` };
  }
  // how high it hangs is Kobo's to set when it's over something, or theirs; else as the draft has it (a bedside table's hangs low)
  if (hang && (hang.over || hang.up !== undefined) && r.design.base.type === 'wall') {
    const room = askRoom(ctx.h, hang.room), it = hang.over && room.items.find(i => i.id === hang.over);
    r.design.base.h = Math.round((hang.up !== undefined ? Math.min(hang.up, Math.max(0, room.h - r.design.size.h)) : hangOver(room, it ? it.p.h : 0, r.design.size.h)) * 1000) / 1000;
  }
  const name = r.name || (draft && draft.name) || base.name, piece = designToPiece({ ...base, name }, r.design), { w, d, h } = r.design.size, up = hangsAt(piece);
  const errors = r.checks.filter(c => c.level === 'error');
  const card = { kind: 'design', design: r.design, name, piece, limit, space: where, short, checks: r.checks, assumptions: r.assumptions, unsupported: r.unsupported,
    skipped: r.skipped, fixLost: r.fixLost };
  const said = errors.length
    ? `Here’s a draft of ${name}, ${uDims(w, d, h)}, but it doesn’t pass my checks yet: ${errors[0].msg} Tell me what to change.`
    : `Here’s a draft: ${name}, ${uDims(w, d, h)}${short ? `, for ${short}` : ''}${up ? `. It hangs ${uLen(up, 'in')} above the floor` : ''}.${got.narrow ? ` ${got.narrow}.` : ''}`;
  return { results: { act: 'design', name, size: uDims(w, d, h), ...(up ? { hangs: `${uLen(up, 'in')} above the floor` } : {}), errors: errors.map(c => c.msg) }, card, said, credits: r.credits };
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
  // a patterned wallpaper while none is for sale: Kobo's own pattern, said so
  if (out.is === 'wallpaper' && out.pattern && !decorLists().paper.length) { out.is = 'pattern'; out.unsold = true; }
  if (!out.is) out.is = out.pattern ? 'pattern' : out.colour || out.paint ? 'paint' : undefined;
  if (top) {
    const at = c.numIn(f.at, imperial() ? 8 : 20, imperial() ? 118 : 300);
    if (at !== undefined) out.at = askMetres(at);
    if (f.below === 'none') out.below = 'none'; else if (f.below !== undefined) out.below = decorFinish(f.below, false, c) || undefined;
    // panelling goes under a rail and paint over it: the two the wrong way round, each colour where it was given
    if (out.is === 'panelling' && out.below && out.below.is === 'paint') { out.is = 'paint'; out.below.is = 'panelling'; if (out.frames) { out.below.frames = out.frames; delete out.frames; } }
  }
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out.is || out.below || out.at !== undefined ? out : null;
}
/* The catalogue's wall paints, films and wallpapers, and furniture's paints (wood) and fabrics, with their colours in CIELAB, for the
   nearest (kept until the catalogue changes). */
let decorCache = null;
function decorLists() {
  const all = allProducts();
  if (decorCache && decorCache.all === all) return decorCache;
  const lab = (list) => list.filter(p => HEX.test(p.color || '')).map(p => ({ p, lab: hexLab(p.color) }));
  decorCache = { all, paint: lab(readyPaints().filter(p => !p.paint.wood && !p.paint.tiles)), film: lab(all.filter(p => p.kind === 'film' && coverFromProduct(p, 'film'))),
    wood: lab(readyPaints().filter(p => p.paint.wood)), fabric: lab(all.filter(p => p.kind === 'fabric' && coverFromProduct(p, 'fabric'))),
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
/* Wallpaper asked for while none is for sale (decorFinish): said once, over what was done. */
const decorNote = (a, text) => { const s = JSON.stringify(a.looks); return s.includes('"unsold":true') || (/wallpaper|papel pintado|paper pintat|empapel|empaper/.test(searchText(text)) && s.includes('"is":"pattern"') && !decorLists().paper.length) ? { note: 'I don’t sell wallpaper yet, so this is one of my patterns in its place: tell them' } : {}; };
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
    return { results: { act: 'decorate', into: 'this', ...decorNote(a, ctx.text), changed: decorSaid(rows), ...decorCost(look) },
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
  return { results: { act: 'decorate', into: 'new', ...decorNote(a, ctx.text), open: names[0], looks: made.map(m => ({ name: m.name, changed: decorSaid(m.rows), ...decorCost(m) })), ...unchanged,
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
/* Where a placed piece went (furnishRoom's how), in words: "against the back wall", "beside the bed", "at the desk", "where the old
   one stood, against the back wall", "against the left wall: no room for it where the old one stood". */
function furnishWhere(y) {
  const w = y.how || { kind: 'wall', wall: y.wall };
  if (w.moved) return `${furnishWhere({ ...y, how: { ...w, moved: false } })}: no room for it where the old one stood`;
  if (w.kind === 'was') return `where the old one stood${w.wall ? `, against the ${WALL_NAMES[w.wall].toLowerCase()}` : ''}`;
  if (w.kind === 'wall') return `against the ${WALL_NAMES[w.wall].toLowerCase()}`;
  if (w.kind === 'under') return !w.role ? 'in the middle of the room' : ['sofa', 'sofa-bed'].includes(w.role) ? `in front of the ${furnishNoun(w.role)}` : `under the ${furnishNoun(w.role)}`;
  if (w.kind === 'front' && FURNISH_SEATS.has(y.role)) return `at the ${furnishNoun(w.role)}`;
  return `${FURNISH_HOW[w.kind]} the ${furnishNoun(w.role)}`;
}
/* Why a piece wasn't placed, with Kobo's numbers (furnishRoom's missed; name: the one piece it was, when it's not any of its role). */
function furnishWhyText(m, pc) {
  const L = (v) => uLen(v, 'in'), what = furnishNoun(m.role), n = m.need;
  if (m.why === 'with') return `the ${m.withRole ? furnishNoun(m.withRole) : 'piece'} it goes ${FURNISH_HOW[m.rel] || 'with'} wasn’t placed`;
  if (m.why === 'none') return pc && pc.make ? `I can’t make one that passes my own checks in this room` : `the catalogue has no ${furnishAsked(pc)}`;
  if (m.why === 'other') return pc.size === 'small' || pc.size === 'large' ? `the catalogue has no ${pc.size === 'small' ? 'smaller' : 'bigger'} ${furnishAsked({ ...pc, size: undefined })} than the one there` : `the catalogue has no other ${furnishAsked(pc)}`;
  if (m.why === 'tall') return `every ${furnishAsked(pc)} in the catalogue is taller than the room`;
  if (m.why === 'way') return 'every place it fits would block the way from the door to something else';
  const nowhere = m.name ? '' : 'it fits nowhere: ', size = n ? `${m.name || `the smallest ${what}`} is ${L(n.w)} wide and ${L(n.d)} deep${m.front ? `, and needs ${L(m.front)} clear in front to be used` : ''}` : '';
  if (m.why === 'others') return `left out so the rest would fit${size ? `: ${size}` : ''}`;
  if (m.rel) return `no room ${FURNISH_HOW[m.rel]} the ${m.withRole ? furnishNoun(m.withRole) : 'piece'}${size ? `: ${size}` : ''}`;
  if (m.role === 'rug') return `no room for it clear of the doors${size ? `: ${size}` : ''}`;
  if (!n) return 'it fits nowhere';
  if (m.longest !== null && m.longest !== undefined && m.longest >= n.w - FIT_E) return 'where it would fit, it would stand in front of a window, in another piece’s room or in the way to it';
  return m.longest !== null && m.longest !== undefined ? `${nowhere}the longest stretch of free wall with room enough in front of it is ${L(m.longest)} long; ${size}` : `${nowhere}no stretch of free wall has room enough in front of it; ${size}`;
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
    // one look asked for: a piece that replaces another goes where it stood; several ideas each find their own layout
    const res = furnishLook(h, L.rooms, pool, { budget: L.budget, spend: a.spend, avoid, inPlace: a.looks.length === 1 }), rooms = [];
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
  if (!made.length) {
    const why = [...new Set(none.flatMap(x => x.rooms.flatMap(q => q.x.missed.map(m => furnishWhyText(m, q.pieces[m.pi])))))];
    return { results, card: null, said: full ? fullSaid : why.length === 1 ? `I left the room as it was: ${why[0]}.` : 'Nothing I looked for could be placed in the room as it is.' };
  }
  const names = made.map(m => m.name), n = made[0].rooms.reduce((t, q) => t + q.x.placed.length, 0);
  const left = made[0].rooms.reduce((t, q) => t + q.x.missed.length, 0), where = andList(made[0].rooms.map(q => q.r.name));
  return { results,
    card: { kind: 'furnish', base, looks: made.map(m => ({ id: m.id, name: m.name, total: m.res.total, priced: m.res.priced, over: m.res.over, budget: m.budget || null,
      rooms: m.rooms.map(q => ({ id: q.r.id, name: q.r.name, placed: q.x.placed.map(y => ({ item: y.item.id, p: y.p, made: y.made, where: furnishWhere(y) })),
        missed: furnishRoomSaid(q)._missed.map(({ what, why, n: k }) => ({ what, why, n: k })) })) })) },
    said: made.length > 1 ? `I made ${made.length} looks: ${andList(names)}. You’re looking at ${names[0]}.${full ? ` ${fullSaid}` : ''}`
      : `I furnished ${where} in a new look, ${names[0]}, and opened it: ${plural(n, 'piece', 'pieces')} in${left ? `, ${left} I couldn’t place` : ''}.${full ? ` ${fullSaid}` : ''}` };
}
/* ---------- Add ----------
   One piece put in the look that's open, where the person says (furnishAdd, furnish.js), everything else staying as it is; Undo takes
   it back. What it may be: a piece already there, moved; a product by its number, never swapped for another; a piece they own (one of
   Kobo's basics, plain, at its size); one like a piece, a product or a name (productsLike), or like the one it takes the place of, with
   `but` the way it must differ; else any of a role or with the words. */
// one way only: wider is wider, never the same width and deeper
const ADD_WAYS = { wider: ['w', 1], narrower: ['w', -1], deeper: ['d', 1], shallower: ['d', -1], taller: ['h', 1], lower: ['h', -1] };
const ADD_BUT = ['cheaper', 'smaller', 'bigger', 'other', ...Object.keys(ADD_WAYS)], ADD_SIDES = ['left', 'right', 'middle', 'front', 'facing'];
/* The basic a piece they own is drawn as, by its role (the rest: the chest of drawers). */
const ADD_OWN = { sofa: 'sofa3', 'sofa-bed': 'sofa3', armchair: 'armchair', bed: 'bed160', 'day-bed': 'bed90', cot: 'cot', wardrobe: 'wardrobe', bedside: 'night', bookcase: 'bookcase',
  'toy-storage': 'bookcase', 'display-cabinet': 'bookcase', desk: 'desk', 'dressing-table': 'desk', table: 'dining', 'coffee-table': 'dining', 'side-table': 'dining', chair: 'chair',
  'desk-chair': 'chair', lamp: 'lamp', rug: 'rug', plant: 'plant', box: 'box' };
/* A piece they own: its role's basic at the sizes given; a size they didn't give is the middle one of the catalogue's products of that
   role (a double bed's or a single's, by its width or how many it sleeps; assumed: which ones, for Kobo to say). */
function addOwn(pool, role, want = {}, under = 0) {
  const two = want.w ? want.w >= 1.35 : want.sleeps ? want.sleeps === 2 : null, b = basic(role === 'bed' && two === false ? 'bed90' : ADD_OWN[role] || 'dresser');
  const all = pool.filter(p => pieceRole(p) === role && !furnishHung(p) && (role !== 'bed' || two === null || furnishDouble(p) === two));
  const middle = (k) => { const v = all.map(p => p[k]).sort((x, y) => x - y); return v.length ? v[Math.floor((v.length - 1) / 2)] : b[k]; }, size = Object.fromEntries(['w', 'd', 'h'].map(k => [k, want[k] || middle(k)]));
  if (!want.h && under >= 0.3 && size.h > under) size.h = Math.floor(under * 100 + 1e-6) / 100;
  return { p: { ...b, name: furnishWhat(role), ...size }, assumed: ['w', 'd', 'h'].filter(k => !want[k] && !(role === 'rug' && k === 'h')) };
}
/* The products an add may put (lists, furnishAdd's: those much like what's asked for, then the rest) and only offer (alts), what it was
   to be like (like), and what it asked for in words; or, with nothing to put, error. gone: the piece it takes the place of. */
async function addProducts(a, r, gone) {
  const pool = allProducts(), same = (p, q) => furnishId(p) === furnishId(q), lists = (all, near) => [all.filter(near), all.filter(x => !near(x))].map(l => l.map(x => x.p)).filter(l => l.length);
  if (a.product) return { lists: [[a.product]], alts: productsLike(pool, a.product).map(x => x.p).filter(p => !furnishHung(p)), exact: true };
  if (a.mine) { const o = a.at.to.at === 'opening' && a.at.to.o, own = addOwn(pool, a.role, a.want, o && o.kind === 'window' ? o.y : 0); return { lists: [[own.p]], assumed: own.assumed, exact: true }; }
  const q = { role: a.role, words: a.words, colour: a.colour, maxPrice: a.maxPrice, shop: a.shop }, asked = [a.colour ? askColour(a.colour) : '', a.words ? `“${a.words}”` : a.role ? furnishNoun(a.role) : 'piece', a.shop ? `from ${a.shop}` : '', a.maxPrice ? `up to ${euro(a.maxPrice)}` : ''].filter(Boolean).join(' ');
  let like = a.like && !a.like.words ? a.like : null, lost = '';
  if (a.like && a.like.words) {
    const { res, byMeaning } = await askProducts(pool, { role: a.role, words: a.like.words, all: true });
    if (!res.items.length) return { error: `the catalogue has nothing called “${a.like.words}”` };
    like = res.items[0].p; if (byMeaning) lost = `the catalogue has no “${a.like.words}”: this is the nearest to it by what it is, so say so`;
  }
  if (!like && gone && !a.words && (!a.role || a.role === (pieceRole(gone.p) || gone.p.kind))) like = gone.p;
  // the piece going is never put back, nor the one it must differ from; nothing that hangs, unless that's what they asked for
  const but = a.but && like, priced = like && typeof like.price === 'number', keep = (p) => (!gone || !same(p, gone.p)) && (!furnishHung(p) || !!a.words || (!!like && furnishHung(like))) && (!but || (!same(p, like)
    && (a.but === 'cheaper' ? typeof p.price === 'number' && (!priced || p.price < like.price - 0.005) : a.but === 'smaller' ? furnishLess(p, like) : a.but === 'bigger' ? furnishLess(like, p) : hasKey(ADD_WAYS, a.but) ? (p[ADD_WAYS[a.but][0]] - like[ADD_WAYS[a.but][0]]) * ADD_WAYS[a.but][1] >= FURNISH_STEP - 1e-9 : true)));
  const wide = a.want ? (p) => ['w', 'd', 'h'].reduce((t, k) => t + (a.want[k] ? Math.abs(p[k] - a.want[k]) / a.want[k] : 0), 0) : null;
  if (like) {
    const all = productsLike(pool, like, { ...q, role: a.role || undefined }).filter(x => keep(x.p));
    if (wide) all.sort((x, y) => wide(x.p) - wide(y.p));
    // the cheapest of those much like one that has no price to be cheaper than
    const cheap = a.but === 'cheaper' && !priced;
    if (cheap) all.sort((x, y) => (x.k > LIKE_ENOUGH) - (y.k > LIKE_ENOUGH) || x.p.price - y.p.price);
    if (!all.length) return { error: `the catalogue has no ${[a.but === 'other' ? 'other' : a.but || '', a.colour ? askColour(a.colour) : '', furnishNoun(a.role || pieceRole(like) || like.kind)].filter(Boolean).join(' ')}${a.but && a.but !== 'other' ? ` than ${like.name}` : ''}${a.maxPrice ? ` up to ${euro(a.maxPrice)}` : ''}` };
    return { lists: lists(all, x => (wide ? wide(x.p) <= 0.15 : x.k <= LIKE_ENOUGH)), like, named: true, ...(cheap ? { note: `${like.name} has no price in Kobo: this is the cheapest much like it` } : lost ? { note: lost } : {}) };
  }
  const found = a.words ? (await askProducts(pool, { ...q, all: true })).res.items.map(x => x.p)
    : furnishList(pool, { role: a.role, colour: a.colour, maxPrice: a.maxPrice, size: a.want ? undefined : a.size }, r).filter(p => !a.shop || searchText(p.shop).includes(searchText(a.shop)));
  const all = found.filter(keep).map(p => ({ p }));
  if (!all.length) return { error: `the catalogue has no ${asked}` };
  if (wide) all.sort((x, y) => wide(x.p) - wide(y.p));
  return { lists: wide ? lists(all, x => wide(x.p) <= 0.15) : [all.map(x => x.p)], named: !!(a.words || a.want) };
}
/* An add's words: a product as the model and the chat name it; what's tight where it stands; why one can't stand there (furnishNo). */
const addSaid = (p) => `${String(p.name).slice(0, 60)}${p.shop && p.shop !== 'Kobo basics' ? ` (${p.shop})` : ''}, ${uDims(p.w, p.d, p.h)}, ${typeof p.price === 'number' ? euro(p.price) : 'no price'}`;
/* A piece as a sentence names it: one of theirs by what it is ("the bed"; at its start, "The bed"), a product by its name. */
const addPiece = (p, first = false) => { const role = pieceRole(p); return role && p.name === furnishWhat(role) ? `${first ? 'The' : 'the'} ${furnishNoun(role)}` : p.name; };
function addTightText(t) {
  const L = (v) => uLen(v, 'in'), named = (x) => (x === 'it' ? x : x ? addPiece(x.p) : 'the other door');
  if (t.code === 'front') return `it has ${L(t.gap)} clear in front, and needs ${L(t.need)} to be used`;
  if (t.code === 'side') return `neither side of it has the ${L(t.need)} it takes to get in`;
  if (t.code === 'other') return `it takes room that ${addPiece(t.e.it.p)} needs in front of it or beside it`;
  return `no way ${L(WALKWAY)} wide leads from the door to ${andList([...new Set(t.to.map(named))])}`;
}
function addNoText(no, p) {
  const L = (v) => uLen(v, 'in');
  if (!no) return 'there’s no room for it there';
  if (no.need) return furnishWhyText({ ...no, role: pieceRole(p) || p.kind, why: 'room', name: addPiece(p) });
  if (no.taller) return `it’s ${L(no.taller)} taller than the room`;
  if (no.free) return `it’s ${['w', 'd', 'h'].filter(k => no.over[k] > FIT_E).map(k => `${L(no.over[k])} too ${{ w: 'wide', d: 'deep', h: 'tall' }[k]}`).join(' and ')} for what’s free there: ${L(no.free.w)} wide, ${L(no.free.d)} deep and ${L(no.free.h)} high`;
  if (no.on) {
    const hides = no.on.filter(x => x.on === 'window' || x.on === 'radiator').map(x => `a ${x.on}`), on = no.on.filter(x => x.on === 'piece').map(x => addPiece(x.item.p));
    const alike = (s) => { const n = on.filter(x => x === s).length - 1; return n ? ` and ${n === 1 ? 'another' : `${n} others`} like it` : ''; };
    return `it would stand ${andList([...[...new Set(on)].map(s => `on ${s}${alike(s)}`), ...(no.on.some(x => x.on === 'door') ? ['in a door’s swing'] : []), ...(hides.length ? [`in front of ${andList(hides)}`] : [])])}`;
  }
  return [no.off > SPOT_THERE ? `the nearest it can stand is ${L(no.off)} from there` : '', ...no.tight.map(addTightText)].filter(Boolean).join(', and ') || 'another fits there better';
}
/* Where it went, in words: the wall its back is to, and how that sits with what was said. */
function addWhere(r, to, x, old) {
  const L = (v) => uLen(v, 'in'), wall = x.wall ? `against the ${WALL_NAMES[x.wall].toLowerCase()}` : x.p.kind === 'rug' ? 'on the floor' : 'out in the room', far = x.off > SPOT_THERE;
  if (to.at === 'spot') return to.middle ? `${wall}, ${far ? `${L(x.off)} from` : 'in'} the middle of the room` : `${wall}, ${far ? `${L(x.off)} from` : 'at'} the spot picked`;
  if (to.at === 'wall') return `${wall}${to.side ? (to.side === 'middle' ? `, ${far ? `${L(x.off)} from` : 'in'} its middle` : `, ${far ? `${L(x.off)} from` : 'at'} its ${to.side} end`) : ''}`;
  if (to.at === 'run') return `${wall}, in the free stretch there`;
  if (to.at === 'space') return 'in the space marked';
  if (to.at === 'stood') return `${wall}, ${far ? `${L(x.off)} from where` : 'where'} ${old ? addPiece(old.p) : 'the old one'} stood`;
  if (to.at === 'opening') {
    const o = to.o, what = OP_KINDS[o.kind].toLowerCase(), left = x.u1 <= o.off + FIT_E, right = x.u0 >= o.off + o.w - FIT_E;
    return `${wall}, ${left ? 'left of' : right ? 'right of' : 'under'} the ${what}${far ? `, ${L(x.off)} from it` : ''}`;
  }
  if (to.at === 'piece') {
    const it = r.items.find(i => i.id === to.item), n = it ? addPiece(it.p) : 'it';
    return x.p.kind === 'rug' ? `on the floor at ${n}` : `${{ at: 'at', front: 'in front of', facing: 'facing', beside: 'beside' }[x.how] || `${x.how} of`} ${n}${far ? `, ${L(x.off)} from there` : ''}${x.wall ? `, ${wall}` : ''}`;
  }
  return x.with ? `${x.with.kind === 'front' && FURNISH_SEATS.has(pieceRole(x.p)) ? 'at' : FURNISH_HOW[x.with.kind]} the ${furnishNoun(x.with.role)}` : wall;
}
/* What's tight where it stands, and the windows it's in the way of, in words. */
const addTight = (x) => [...x.tight.map(addTightText), ...x.win.map(o => furnishCheckText({ code: 'window', o }))];
/* Another of the products a card says would fit there (its others), put in the place of the one that went in, or where it was asked for
   when none did: the card as it is then, or null when it can't be any more (Undo, another look, something moved in the way). */
function addSwap(h, c, p) {
  const r = askRoom(h, c.room), id = c.item || c.instead, was = (id && r && r.items.find(i => i.id === id)) || null;
  if (!r || (id && !was) || (was && was.locked)) return null;
  const { put: x } = furnishAdd(h, r, [[p]], c.to, was ? was.id : null);
  if (!x) return null;
  const gone = c.gone || (was && !c.item ? was.p.name : null), where = addWhere(r, c.to, x, gone && { p: { name: gone } }), it = { id: newId('i'), x: x.x, z: x.z, rot: x.rot, p: cleanProduct(p) };
  r.items = [...r.items.filter(i => i !== was && !(c.to.at === 'space' && i.id === c.to.item)), it];
  return { ...c, p, item: it.id, instead: null, others: [...c.others.filter(q => furnishId(q) !== furnishId(p)), ...(c.item ? [c.p] : [])], where, why: '', near: '', tight: addTight(x), assumed: [], gone, other: null };
}
async function askAdd(ctx, a) {
  const h = ctx.h, r = askRoom(h, a.at.room), L = (v) => uLen(v, 'in'), old = a.move || a.instead, from = old && askRoom(h, old.room), was = from && from.items.find(i => i.id === old.item);
  const stop = (error, said) => ({ results: { act: 'add', error }, card: null, said: said || `I left the room as it was: ${error}.` });
  if (!r || (old && !was)) return stop('that isn’t in the home any more');
  if (was && was.locked) return stop(`${addPiece(was.p, true)} is locked in place: the person must untick Lock in place in its panel first`, `${addPiece(was.p, true)} is locked in place. Untick Lock in place in its panel, then ask me again.`);
  if (a.like && a.like.item) { const it = (askRoom(h, a.like.room) || { items: [] }).items.find(i => i.id === a.like.item); if (!it) return stop('the piece it’s to be like isn’t in the home any more'); a = { ...a, like: it.p }; }
  const to = a.at.to; let what = a.move ? { lists: [[was.p]], exact: true } : await addProducts(a, r, was), sold = null;
  // "would a 2 m one fit?" is about 2 m: that size is tried, not the nearest one sold, which may be narrower
  if (a.try && a.want && !a.move && !a.mine && !a.product) {
    const near = what.error ? null : what.lists[0][0], role = a.role || (near && pieceRole(near));
    if (role) { const own = addOwn(allProducts(), role, a.want); sold = near; what = { lists: [[own.p]], assumed: own.assumed, exact: true }; }
  }
  if (what.error) return stop(what.error);
  const res = furnishAdd(h, r, what.lists, to, was && from === r ? was.id : null, what.alts), first = what.lists[0][0], x = res.put;
  const others = res.others.map(o => o.p), no = res.no || !x ? addNoText(res.no, first) : '';
  const card = { kind: 'add', room: r.id, roomName: r.name, to, here: !!a.here && to.at !== 'stood', others, moved: !!a.move, tight: [], assumed: [], gone: null, other: null };
  if (!x) {
    const near = res.near && res.near.off > SPOT_THERE ? `${L(res.near.off)} from there${res.near.wall ? `, against the ${WALL_NAMES[res.near.wall].toLowerCase()}` : ''}` : '';
    return { results: { act: 'add', error: `${a.try ? 'It wouldn’t fit' : 'Nothing went in'}: ${to.at === 'room' ? 'it fits nowhere in the room' : 'it can’t stand there'}`, piece: addSaid(first), why: no, ...(sold ? { nearest_sold: addSaid(sold) } : {}), ...(near ? { nearest_it_could: near } : {}), ...(others.length ? { would_fit_there: others.map(addSaid) } : {}) },
      card: { ...card, p: first, item: null, instead: was ? was.id : null, why: no, near }, said: `${addPiece(first, true)} ${to.at === 'room' ? 'doesn’t fit' : 'can’t go there'}: ${no}.${near ? ` The nearest it could stand is ${near}.` : ''}${others.length ? ` ${others[0].name} would fit there.` : ''}` };
  }
  // asked only whether it would fit: worked out, and nothing changed
  if (a.try) {
    const place = addWhere(r, to, x, was), tight = addTight(x), assumed = (what.assumed || []).map(k => `${L(x.p[k])} ${{ w: 'wide', d: 'deep', h: 'high' }[k]}`);
    return { results: { act: 'add', would_fit: addSaid(x.p), where: place, ...(tight.length ? { tight } : {}), ...(assumed.length ? { assumed: `${assumed.join(', ')}: the person didn’t say` } : {}), ...(sold ? { nearest_sold: addSaid(sold) } : {}), changed: 'nothing: you can offer to put it in' }, card: null, said: `${addPiece(x.p, true)} would fit: ${place}.${tight.length ? ` Worth knowing: ${tight.join('; ')}.` : ''}` };
  }
  // the look open changes: what it takes the place of goes (a space it fills too), a piece moved keeps itself
  const where = addWhere(r, to, x, a.move ? null : was), it = a.move ? was : { id: newId('i'), x: 0, z: 0, rot: 0, p: cleanProduct(x.p) };
  if (was) from.items = from.items.filter(i => i !== was);
  if (to.at === 'space') r.items = r.items.filter(i => i.id !== to.item);
  // the facts sent back have it in already, so the model has to be told it wasn't there before ("beside the one already there")
  const like = r.items.filter(i => i !== it && i.p.name === it.p.name).length;
  r.items = [...r.items, Object.assign(it, { x: x.x, z: x.z, rot: x.rot })];
  ctx.apply('this');
  const tight = addTight(x);
  const assumed = (what.assumed || []).map(k => `${L(x.p[k])} ${{ w: 'wide', d: 'deep', h: 'high' }[k]}`), other = x.p !== first && what.named ? `${addSaid(first)}: ${no || 'another fits there better'}` : '';
  return { results: { act: 'add', [a.move ? 'moved' : 'put']: addSaid(x.p), room: r.name, where, ...(a.move ? {} : { of_these_before: like ? `${like} in the room already, and this one more` : 'none: the one in FACTS now is the one just put in, so never “another” or “beside the one there”' }), ...(x.wall && x.p.kind !== 'rug' ? { faces: `the ${WALL_NAMES[ACROSS[x.wall]].toLowerCase()}` } : {}), ...(was && !a.move ? { taken_out: was.p.name } : {}), ...(tight.length ? { tight } : {}), ...(assumed.length ? { assumed: `${assumed.join(', ')}: the person didn’t say` } : {}),
      ...(what.note ? { note: what.note } : {}), ...(other ? { the_closest_couldn_t: other } : {}), ...(others.length ? { would_fit_there_too: others.map(addSaid) } : {}) },
    card: { ...card, p: x.p, item: it.id, instead: null, where, tight, assumed, gone: was && !a.move ? was.p.name : null, other: other ? { p: first, why: no } : null },
    said: `${addPiece(x.p, true)} is ${a.move ? 'there now' : 'in'}${was && !a.move ? `, in place of ${addPiece(was.p)}` : ''}: ${where}.${tight.length ? ` Worth knowing: ${tight.join('; ')}.` : ''} Undo takes it back.` };
}
/* ---------- Restyle ----------
   Pieces already in the room in another colour or material, where they stand (restyle.js works out what that means for each). One
   change, that Undo takes back. A piece the chat has just put in from the catalogue isn't painted unless they say paint: "in black" of
   a table that comes in no black means another table, and the model is told so. */
function restyleWords(x) {
  const n = x.name || '';
  return x.is === 'colour' ? (x.shade ? `a shade ${x.shade}` : 'the colour you asked for') : x.is === 'option' ? `${n}, as ${x.shop} sells it` : x.is === 'paint' ? (n ? `painted in ${n}${x.shop ? ` (${x.shop})` : ''}` : 'painted in a furniture paint mixed to that colour')
    : x.is === 'film' ? `wrapped in ${n} film${x.shop ? ` (${x.shop})` : ''}` : x.is === 'fabric' ? `re-covered in ${n}` : x.is === 'board' ? `cut from ${n}` : x.is === 'none' ? 'as it came, with nothing on it' : x.is === 'oil' ? 'oiled' : 'varnished';
}
const RESTYLE_ON = { fronts: 'its fronts', legs: 'its legs', body: 'its body' };
function askRestyle(ctx, a) {
  const h = ctx.h, rows = [], not = [], find = (x) => { const r = askRoom(h, x.room), it = r && r.items.find(i => i.id === x.item); return it ? { r, it } : null; };
  const like = a.like && find(a.like), cover = like ? pieceCover(like.it.p, a.part === 'legs' ? 'trim' : 'main') : null, put = new Set((ctx.recent || []).filter(t => t.put).map(t => (t.card ? t.card.item : t.item)));
  let swap = false;
  for (const x of a.pieces) {
    const f = find(x); if (!f || (like && f.it === like.it)) continue;
    const { r, it } = f, name = it.p.name, p = it.p;
    if (it.locked) { not.push({ name, p, why: 'it’s locked in place: untick Lock in place in its panel first' }); continue; }
    const out = restylePiece(it.p, { part: a.part, with: a.with, hex: a.hex, named: a.named, shade: a.shade, ...(cover ? { cover } : {}) });
    if (!out.no && !a.with && !a.like && put.has(it.id) && it.p.shop && !it.p.editable && (out.is === 'paint' || out.is === 'film')) { swap = true; not.push({ name, p, why: 'its shop doesn’t sell it in that colour', sold: out.sold }); continue; }
    if (out.no) { not.push({ name, p, why: out.no, sold: out.sold }); continue; }
    const part = a.part === 'legs' ? 'trim' : a.part === 'fronts' ? 'front' : 'main', was = pieceColour(it.p, part), price = typeof it.p.price === 'number' ? it.p.price : null, done = pieceWork(it.p);
    it.p = cleanProduct(out.p);
    rows.push({ room: r.id, roomName: r.name, item: it.id, p: it.p, name: it.p.name, was, wasWork: done, got: pieceColour(it.p, part) || out.got, asked: out.asked, close: out.close, is: out.is, what: out.name || null, shop: out.shop || null, on: part, part: a.part || null, words: restyleWords({ ...out, shade: a.shade }),
      note: out.note || '', ready: out.ready || null, buys: ['paint', 'film', 'fabric', 'oil', 'varnish'].includes(out.is) ? restyleBuys(it.p) : [], price: it.p.price, wasPrice: price });
  }
  const no = not.map(x => ({ piece: x.name, why: x.why, ...(x.sold && x.sold.length ? { its_shop_sells_it_in: x.sold.slice(0, 16) } : {}) }));
  const left = not.map(x => `I left ${addPiece(x.p)} as it was: ${x.why}.${x.sold && x.sold.length ? ` It comes in ${andList(x.sold.slice(0, 6))}${x.sold.length > 6 ? ' and more' : ''}.` : ''}`).join(' ');
  if (!rows.length) return { results: { act: 'restyle', error: 'Nothing changed', left_as_it_was: no, ...(swap ? { instead: 'to give them one that comes in that colour, run "add" with "like" and "instead" its id, and the "colour"; paint it ("with": "paint") only if they said paint' } : {}) }, card: swap ? null : { kind: 'restyle', rows: [], not }, said: left || 'I left the room as it was.' };
  ctx.apply('this');
  const money = (x) => (typeof x.price === 'number' && x.wasPrice !== null && Math.abs(x.price - x.wasPrice) > 0.005 ? { price: euro(x.price), it_was: euro(x.wasPrice) } : {});
  return { results: { act: 'restyle', done: 'just now, by you, for this message: it wasn’t so before', changed: rows.map(x => ({ piece: x.name, room: x.roomName, now: x.words, ...(x.part && RESTYLE_ON[x.part] ? { on: RESTYLE_ON[x.part] } : {}), colour: x.got ? restyleFam(x.got) : undefined, ...(x.was ? { colour_before: restyleFam(x.was) } : {}), it_was_before: x.wasWork || 'as it came, with nothing done to it', ...(x.is === 'colour' && !a.shade ? { match: 'exactly the colour asked for' } : {}), ...(x.close === false ? { match: 'the nearest for sale, not close: say so' } : {}), ...money(x),
      ...(x.note ? { note: x.note } : {}), ...(x.ready ? { also_sold_ready_made: x.ready } : {}), ...(x.buys.length ? { to_buy: x.buys.map(b => `${b.name}: ${b.sub}`) } : {}) })), ...(no.length ? { left_as_it_was: no } : {}) },
    card: { kind: 'restyle', rows, not },
    said: `${rows.length === 1 || rows.every(x => x.words === rows[0].words) ? `${rows.length === 1 ? addPiece(rows[0].p, true) : `${plural(rows.length, 'piece')}`} ${rows.length === 1 ? 'is' : 'are'} changed: ${rows[0].words}` : rows.map(x => `${addPiece(x.p, true)}: ${x.words}`).join('; ')}.${left ? ` ${left}` : ''} Undo takes it back.` };
}
/* What an action was about, for the messages after it (askFocus): newest first. */
function askTouch(ctx, a, out) {
  const h = ctx.h, c = out.card, name = (id) => (askRoom(h, id) || {}).name;
  if (a.do === 'add') return c && c.item ? [{ type: 'item', card: c, room: c.room, name: c.p.name, did: c.moved ? `moved: ${c.where}` : `put in${c.gone ? `, in place of ${c.gone}` : ''}${/^none/.test(out.results.of_these_before || '') ? ': the only one of its kind here, so not “another”, and none was there before it' : ''}`, put: !c.moved && !a.mine }]
    // one that couldn't go in: it's still what they're talking about ("in oak", "a smaller one")
    : c && c.p ? [{ type: 'shown', name: c.p.name, tried: c.p.name, did: a.try ? 'tried in the room to see whether it fits: it isn’t in' : 'it couldn’t stand there: nothing went in' }] : [];
  if (a.do === 'restyle') return c ? c.rows.map(x => ({ type: 'item', item: x.item, room: x.room, name: x.name, did: `${x.part && RESTYLE_ON[x.part] ? `${RESTYLE_ON[x.part]} ` : ''}changed${x.was ? ` from ${restyleFam(x.was)}` : ''}: ${x.words}`, hex: x.got, part: x.on })) : [];
  if (a.do === 'decorate') {
    if (!c) return [];
    const L = a.looks[0], keys = Object.keys(L.walls), one = !L.all && keys.length === 1 ? keys[0].split(':') : null, spec = one ? L.walls[keys[0]] : L.all, row = c.looks[0].rows.find(x => x.got), hex = row ? row.got : undefined, did = `decorated${row && row.name ? `: ${row.name}` : ''}`;
    return one ? [{ type: 'wall', room: one[0], wall: one[1], name: `${WALL_NAMES[one[1]]}, ${name(one[0])}`, did, hex }] : a.rooms.slice(0, 4).map(id => ({ type: 'room', room: id, name: name(id), did: spec || keys.length ? `its walls ${did}` : 'its floor or rail changed', ...(spec || keys.length ? { hex } : {}) }));
  }
  if (a.do === 'furnish') return c ? c.looks[0].rooms.slice(0, 4).map(r => ({ type: 'room', room: r.id, name: r.name, did: 'furnished' })) : [];
  if (a.do === 'room') return c ? [{ type: 'room', room: c.room, name: c.name, did: c.made ? 'drawn' : 'its measures changed' }] : [];
  if (a.do === 'find') return c && c.items.length ? [{ type: 'shown', name: 'the products listed', did: 'products listed for them to choose from, nothing put in' }] : [];
  if (a.do === 'design') return c && c.design ? [{ type: 'draft', name: c.name, did: 'a cabinet drawn, not in the room yet' }] : [];
  if (a.do === 'pass') return a.piece.item ? [{ type: 'item', item: a.piece.item.item, room: a.piece.item.room, name: a.piece.item.name, did: 'checked against a door or a window' }] : [];
  if (a.do === 'sum') return a.room ? [a.wall ? { type: 'wall', room: a.room, wall: a.wall, name: `${WALL_NAMES[a.wall]}, ${name(a.room)}`, did: 'measured' } : { type: 'room', room: a.room, name: name(a.room), did: 'measured' }] : [];
  return [];
}
/* What a reply that ran nothing was about: the one piece it names, else the one wall or room (refs, askRefs). */
function askNamed(refs) {
  for (const type of ['item', 'wall', 'room']) { const x = refs.filter(r => r.type === type); if (x.length) return x.length === 1 ? [{ type, room: x[0].room, ...(x[0].item ? { item: x[0].item } : {}), ...(x[0].wall ? { wall: x[0].wall } : {}), name: x[0].label, did: 'talked about' }] : []; }
  return [];
}
/* ---------- Room ----------
   A room of theirs drawn as they say it is, or one here put right: its size, its windows, doors and radiators (roomOps, app-data.js),
   where it sits beside another, and what they own there, drawn plain at its size (addOwn). What they didn't say is Kobo's guess, and
   the results, the card and Kobo's own line name each. Undo takes it back. */
const ROOM_PIECES = 8;
const roomSizeText = (r) => `${uLen(r.w, 'in')} × ${uLen(r.l, 'in')}, ${uLen(r.h, 'in')} high`;
/* What a room put right was and is now, in words: FACTS have only what it is, and the model took that for how it always was. */
function roomChanges(was, r, L) {
  const ends = { left: ['front', 'back'], right: ['back', 'front'], back: ['left', 'right'], front: ['right', 'left'] }, long = (o) => (['left', 'right'].includes(o.wall) ? r.l : r.w);
  const at = (o) => `${L(o.w)} wide, ${L(o.h)} high, on the ${WALL_NAMES[o.wall].toLowerCase()}, ${L(o.off)} from the ${ends[o.wall][0]} wall and ${L(Math.max(0, long(o) - o.off - o.w))} from the ${ends[o.wall][1]} wall${o.kind === 'door' ? '' : `, ${L(o.y)} from the floor`}`, what = (o) => OP_KINDS[o.kind].toLowerCase();
  return [...(was.name !== r.name ? [`its name, from ${was.name} to ${r.name}`] : []), ...[['w', 'width'], ['l', 'length'], ['h', 'ceiling']].filter(([k]) => Math.abs(was[k] - r[k]) > 0.001).map(([k, n]) => `its ${n}, from ${L(was[k])} to ${L(r[k])}`),
    ...r.openings.map(o => { const b = was.openings.find(x => x.id === o.id); return !b ? `a ${what(o)} added: ${at(o)}` : at(b) !== at(o) ? `the ${what(o)} that was there: from ${at(b)}, to ${at(o)}` : ''; }).filter(Boolean),
    ...was.openings.filter(b => !r.openings.some(o => o.id === b.id)).map(b => `a ${what(b)} taken out of the ${WALL_NAMES[b.wall].toLowerCase()}`)];
}
/* What's guessed of an opening, in words; every part of it, when nobody said there was one. */
function roomGuessText(r, o, g) {
  const L = (v) => uLen(v, 'in'), end = frameLen(r, o.wall) - o.off - o.w, what = OP_KINDS[o.kind].toLowerCase(), wall = WALL_NAMES[o.wall].toLowerCase();
  const parts = [g.has('w') ? `${L(o.w)} wide` : '', g.has('h') ? `${L(o.h)} high` : '', g.has('y') && o.y > 0 ? `${L(o.y)} from the floor` : '',
    g.has('place') || g.has('from') ? (Math.abs(end - o.off) < 0.01 ? 'in the middle of the wall' : end < o.off ? `${L(end)} from the wall’s right end` : `${L(o.off)} from the wall’s left end`) : ''].filter(Boolean);
  return g.has('wall') ? [`a ${what} on the ${wall}`, ...parts].join(', ') : parts.length ? `the ${what} on the ${wall}: ${parts.join(', ')}` : '';
}
/* Why the openings can't be as said (roomOps' error), in words. */
function roomOpsText(r, e, far = false) {
  const L = (v) => uLen(v, 'in'), what = OP_KINDS[e.kind].toLowerCase(), wall = `the ${WALL_NAMES[e.wall].toLowerCase()}${far ? ` of ${r.name}` : ''}`, long = L(frameLen(r, e.wall));
  return e.code === 'wide' ? `the ${what} is wider than ${wall}, which is ${long} long` : e.code === 'tall' ? `the ${what} doesn’t fit under the ceiling, ${L(r.h)} high`
    : e.code === 'past' ? `the ${what} would end past the end of ${wall}: it’s ${long} long` : e.code === 'over' ? `the ${what} would be on the ${OP_KINDS[e.on.kind].toLowerCase()} on ${wall}` : `${wall} has no room left for the ${what}`;
}
/* A door or window another room keeps, changed from this one's side: its place there from its place here, seen from the other face. */
function roomFarOp(h, r, keeper, x) {
  const o = keeper.openings.find(v => v.id === x.id), s = o && sharedOpenings(h, r).find(v => v.id === x.id && v.from === keeper.id);
  if (!s) return null;
  // the two faces run opposite ways: a point u along this one is c - u along the keeper's; lo to hi is what the rooms share
  const w = x.w ?? o.w, len = frameLen(r, s.wall), c = o.off + s.off + s.w, lo = Math.max(0, c - frameLen(keeper, o.wall)), hi = Math.min(len, c) - w;
  const off = x.from !== undefined ? (x.side === 'right' ? len - x.from - w : x.from) : x.side ? { left: Math.min(lo + OP_END, hi), middle: (lo + hi) / 2, right: Math.max(hi - OP_END, lo) }[x.side] : s.off;
  return { id: x.id, w: x.w, h: x.h, y: x.y, ...(x.w || x.side || x.from !== undefined ? { from: Math.round((c - off - w) * 1000) / 1000 } : {}) };
}
/* Where a piece stands once its room has another size (was: the size it had, { w, l }): as near a wall as before where it stood against
   one, else where it was, from the middle of the room; inside the room either way. */
function roomPieceAt(was, r, it) {
  const turned = it.rot % 2, at = (v, half, from, to) => { const a = v - half + from / 2 < 0.05, b = from / 2 - v - half < 0.05; return a === b ? v : v + (a ? from - to : to - from) / 2; };
  return clampItem(r, { ...it, x: at(it.x, (turned ? it.p.d : it.p.w) / 2, was.w, r.w), z: at(it.z, (turned ? it.p.w : it.p.d) / 2, was.l, r.l) });
}
/* The room behind a point of a wall of r's (u along it), or null. */
function roomBehind(h, r, wall, u) {
  const f = wallFrame(r, wall), x = f.x + f.ux * u - f.nx * 0.2, z = f.z + f.uz * u - f.nz * 0.2;
  return h.rooms.find(q => q.id !== r.id && Math.abs(x - q.x) <= q.w / 2 && Math.abs(z - q.z) <= q.l / 2) || null;
}
/* The windows that look into another room, r's own and its neighbours' into it (a floor window is a way through, so not one):
   { key (the window and its wall), wall, of (the room it's in), into }. */
function roomLooks(h, r) {
  const sees = (o) => o.kind === 'window' && !isWay(o), look = (o, of, into) => ({ key: `${o.id} ${o.wall}`, wall: o.wall, of, into });
  return [...r.openings.filter(sees).map(o => look(o, r, roomBehind(h, r, o.wall, o.off + o.w / 2))).filter(x => x.into),
    ...sharedOpenings(h, r).filter(sees).map(s => { const of = h.rooms.find(q => q.id === s.from); return look(of.openings.find(o => o.id === s.id), of, r); })];
}
/* Where a door w wide suits between two rooms side by side: how far along r's wall that faces o's (side), as near the middle of what
   they share as it can be, where o has room for it to open (freeRuns) and r has no opening of its own (ops); null with nowhere for it. */
function roomDoorAt(h, o, r, side, w, ops) {
  const wall = FACING[side], f = wallFrame(r, wall), g = wallFrame(o, side), along = (u) => (g.x + g.ux * u - f.x) * f.ux + (g.z + g.uz * u - f.z) * f.uz;
  const span = (a, b) => [Math.max(0, Math.min(along(a), along(b))), Math.min(f.len, Math.max(along(a), along(b)))], [s0, s1] = span(0, g.len), mid = (s0 + s1 - w) / 2, at = [];
  for (const s of freeRuns(h, o, side)) {
    if (s.hMax < Math.min(ROOM_OP_SIZES.door.h, o.h - 0.02) - FIT_E || s.dMax < w - FIT_E) continue;
    let free = [span(s.u0, s.u1)];
    for (const x of ops) if (x.wall === wall) free = free.flatMap(([a, b]) => [[a, Math.min(b, x.off - OP_END)], [Math.max(a, x.off + x.w + OP_END), b]]);
    for (const [a, b] of free) if (b - a >= w - FIT_E) at.push(clamp(mid, a, b - w));
  }
  return at.length ? at.reduce((m, u) => (Math.abs(u - mid) < Math.abs(m - mid) ? u : m)) : null;
}
/* A new room (r, not in h yet) beside another (o), its openings as they said (list): on the side they said when there's room for it
   there, else on the first of the best ones, where no window ends up looking into a room, the home's only way out isn't closed off
   and a door leads from one to the other. What they didn't say goes by the side: a door goes between the two (one nobody gave,
   unless o has one there), a window in a wall with no room behind. Moves r there. { side (null: past the home's edge), ops (roomOps'), shut (it has no door: no room for one) }. */
function roomBeside(h, o, r, side, list) {
  const outside = (home) => home.rooms.some(q => q.openings.some(x => x.kind === 'door' && !roomBehind(home, q, x.wall, x.off + x.w / 2))), out = outside(h);
  const tries = [], look = (s) => {
    const around = { ...h, rooms: [...h.rooms, r] }, others = sharedOpenings(around, r), open = WALL_IDS.find(w => !roomBehind(around, r, w, frameLen(r, w) / 2));
    const said = roomOps(r, list.filter(x => x.wall), [], others), loose = (x) => x.kind === 'door' && !x.wall && !x.side && x.from === undefined;
    if (said.error) return { side: s, x: r.x, z: r.z, ops: said, rank: 9 };
    const between = (x) => { const u = s ? roomDoorAt(h, o, r, s, x.w || ROOM_OP_SIZES.door.w, said.openings) : Math.max(0, r.w - 1.2); return u === null ? null : { ...x, wish: s ? FACING[s] : 'front', near: u }; };
    const all = (more) => roomOps(r, [...list.map(x => (x.kind === 'window' && !x.wall && open ? { ...x, wish: open } : (loose(x) && between(x)) || x)), ...more], [], others), ways = (y) => [...y.openings, ...others].filter(isWay);
    let ops = all([]);
    if (!ops.error && !ways(ops).length) { const door = between({ kind: 'door' }), more = door && all([door]); if (more && !more.error) ops = more; }
    if (ops.error) return { side: s, x: r.x, z: r.z, ops, rank: 9 };
    const q = { ...r, openings: ops.openings }, home = { ...h, rooms: [...h.rooms, q] }, leads = others.some(isWay) || q.openings.some(x => isWay(x) && roomBehind(home, q, x.wall, x.off + x.w / 2));
    return { side: s, x: r.x, z: r.z, ops, shut: !ways(ops).length, rank: (roomLooks(home, q).length || (out && !outside(home)) ? 2 : 0) + (leads ? 0 : 1) };
  };
  for (const s of side ? [side, ...COPY_SIDES.filter(x => x !== side)] : COPY_SIDES) {
    placeBeside(o, r, s);
    if (!h.rooms.every(x => roomsApart(x, r))) continue;
    tries.push(look(s));
    if (s === side) break;
  }
  if (!tries.length) { placeCopy(h, o, r); tries.push(look(null)); }
  const best = tries.reduce((m, t) => (t.rank < m.rank ? t : m));
  r.x = best.x; r.z = best.z;
  return best;
}
function askSetRoom(ctx, a) {
  const h = ctx.h, L = (v) => uLen(v, 'in'), was = a.room ? askRoom(h, a.room) : null, sized = a.w || a.l || a.h;
  const stop = (error, said) => ({ results: { act: 'room', error }, card: null, said: said || `I left your home as it was: ${error}.` });
  if (a.room && !was) return stop('that room isn’t in the home any more');
  if (!was && h.rooms.length >= MAX_ROOMS) return stop(`a home can have at most ${MAX_ROOMS} rooms`);
  const shut = [was && (sized || a.openings.length || a.remove.length) ? was : null, ...[...a.openings, ...a.remove].map(x => x.room && askRoom(h, x.room))].find(r => r && r.lockMeasures);
  if (shut) return stop(`${shut.name}’s measurements are locked: the person must untick Lock the measurements in its panel first`, `${shut.name}’s measurements are locked. Untick Lock the measurements in its panel, then tell me again.`);
  if (!was && !(a.w && a.l)) return stop('its width and its length weren’t both given: ask the person for them, or give as "room" the id of the one here that it changes', 'Tell me how wide and how long the room is, and I’ll draw it.');
  const next = was ? null : askRoom(h, a.beside) || askRoom(h, ctx.open) || h.rooms[h.rooms.length - 1], size = { w: a.w || was.w, l: a.l || was.l, h: a.h || (was || next).h };
  const off = [['wide', size.w, 1, 15], ['long', size.l, 1, 15], ['high', size.h, 2, 5]].filter(([, v, lo, hi]) => !(v >= lo && v <= hi)).map(([k, v, lo, hi]) => (v < lo ? `${L(v)} ${k} is less than the ${L(lo)} a room must be` : `${L(v)} ${k} is more than the ${L(hi)} a room can be`));
  if (off.length) return stop(`${off.join(', and ')}: walls are ${L(1)} to ${L(15)} long and ceilings ${L(2)} to ${L(5)} high here, given in ${askUnits()}`);
  // drawn on a copy: nothing changes until all of it can be
  const blank = !!was && roomStarter(was), unsized = blank && roomBlank(was, ctx.drawn), old = was && was.name, met = was ? h.rooms.filter(x => x !== was && !roomsApart(x, was)) : [], taken = h.rooms.filter(x => x !== was).map(x => x.name);
  let name = a.name || (was ? was.name : 'Room');
  if (a.name || !was) for (let n = 2; taken.includes(name); n++) name = `${(a.name || 'Room').slice(0, 56)} ${n}`;
  const q = cleanRoom(was ? { ...JSON.parse(JSON.stringify(was)), ...(blank && sized ? { openings: TEMPLATES.empty.make(size.w, size.l, size.h).openings.map((o, i) => ({ ...o, id: was.openings[i].id })) } : {}), ...size, name } : { name, ...size, floor: next.floor, flooring: next.flooring });
  const own = (x) => !x.room || x.room === (was && was.id), at = was ? null : roomBeside(h, next, q, a.side || null, a.openings.filter(own)), side = at && at.side;
  const around = { ...h, rooms: was ? h.rooms.map(x => (x === was ? q : x)) : [...h.rooms, q] }, looked = new Set(was ? roomLooks(h, was).map(x => x.key) : []);
  const ops = at ? at.ops : roomOps(q, a.openings.filter(own), a.remove.filter(own).map(x => x.id), sharedOpenings(around, q));
  if (ops.error) {
    const no = roomOpsText(q, ops.error), out = stop(no);
    if (was && ['over', 'full'].includes(ops.error.code)) out.results.error = `${no}. If what’s there is one you guessed and they never spoke of, theirs takes its place: send the same again with its id in "remove"`;
    return out;
  }
  q.openings = ops.openings;
  // the doors and windows a room beside it keeps: only those in a wall the two share, as they are or as they'll be
  const far = [], near = new Set([...sharedOpenings(around, q), ...(was ? sharedOpenings(h, was) : [])].map(x => x.id));
  for (const id of new Set([...a.openings, ...a.remove].filter(x => !own(x)).map(x => x.room))) {
    const k = askRoom(h, id), list = a.openings.filter(x => x.room === id).map(x => roomFarOp(around, q, k, x)), out = a.remove.filter(x => x.room === id).map(x => x.id);
    if (list.includes(null) || !out.every(x => near.has(x))) return stop('that door or window isn’t in this room’s walls');
    const got = roomOps(k, list, out, sharedOpenings(around, k));
    if (got.error) return stop(roomOpsText(k, got.error, true));
    for (const x of a.openings) if (x.room === id && x.from === undefined && ['left', 'right'].includes(x.side)) ops.guess.set(x.id, new Set(['from']));
    far.push([k, got.openings]);
  }
  const r = was || q, before = was && { w: was.w, l: was.l, h: was.h, name: was.name, openings: was.openings.map(o => ({ ...o })) }, fresh = !was || (blank && !ctx.drawn.includes(was.id));
  if (was) { Object.assign(was, q, { items: was.items }); for (const it of was.items) { const c = roomPieceAt(before, was, it); it.x = c.x; it.z = c.z; } if (h.rooms.length === 1 && h.name === old) h.name = was.name; }
  else h.rooms.push(q);
  for (const [k, openings] of far) k.openings = openings;
  // what they own, where they said or where it suits
  const put = [], out = [], pool = allProducts();
  const theirs = a.pieces.map(x => ({ ...addOwn(pool, x.role, x.want), to: x.wall ? { at: 'wall', wall: x.wall, ...(x.side ? { side: x.side } : {}) } : { at: 'room' } })), laid = theirs.length ? furnishOwn(h, r, theirs) : [];
  for (const [i, { p, assumed, to }] of theirs.entries()) {
    const y = laid[i].put;
    if (!y) { out.push({ p, why: addNoText(laid[i].no, p) }); continue; }
    const it = { id: newId('i'), x: y.x, z: y.z, rot: y.rot, p: cleanProduct(p) };
    r.items = [...r.items, it];
    put.push({ p, item: it.id, where: addWhere(r, to, y), assumed: assumed.map(k => `${L(p[k])} ${{ w: 'wide', d: 'deep', h: 'high' }[k]}`), tight: y.tight.map(addTightText) });
  }
  ctx.open = r.id; ctx.drawn.push(r.id); ctx.apply('room', r.id);
  const guessed = [...(a.guess ? a.guess.map(k => `its ${k === 'w' ? 'width' : 'length'}, ${L(r[k])}`) : []), ...(unsized && !(a.w && a.l) ? [a.w ? `its length, ${L(r.l)}` : a.l ? `its width, ${L(r.w)}` : `its size, ${L(r.w)} × ${L(r.l)}`] : []), ...(!a.h && (!was || unsized) ? [`the ceiling, ${L(r.h)} high`] : []), ...[...r.openings, ...sharedOpenings(h, r)].map(o => (ops.guess.has(o.id) ? roomGuessText(r, o, ops.guess.get(o.id)) : '')).filter(Boolean),
    ...new Set(put.filter(x => x.assumed.length).map(x => `${addPiece(x.p)}, ${x.assumed.join(', ')}`))];                 // two bedside tables, said once
  const over = h.rooms.filter(x => x !== r && !met.includes(x) && !roomsApart(x, r)).map(x => x.name), beside = !was && side ? `${next.name}, on its ${side} side` : '';
  // what they should know of where it is: not on the side they said, no way in, a window with a room behind it
  const notes = [...(a.side && !was && side !== a.side ? [`there’s no room for it on ${next.name}’s ${a.side} side`] : []), ...(at && at.shut ? [`it has no door yet: there’s no free wall for one between it and ${next.name}`] : []),
    ...roomLooks(h, r).filter(x => !looked.has(x.key)).map(x => `the window on ${x.of === r ? 'its' : `${x.of.name}’s`} ${WALL_NAMES[x.wall].toLowerCase()} looks into ${x.into === r ? 'it' : x.into.name}`)], first = (s) => s[0].toUpperCase() + s.slice(1);
  const lines = put.map(x => `${x.p.name}, ${uDims(x.p.w, x.p.d, x.p.h)}: ${x.where}${x.tight.length ? ` (${x.tight.join('; ')})` : ''}`);
  const changes = fresh ? [] : roomChanges(before, r, L);
  return { results: { act: 'room', [fresh ? 'drawn' : 'changed']: r.name, size: roomSizeText(r), ...(changes.length ? { you_just_changed: changes } : {}), ...(beside ? { beside } : {}), ...(guessed.length ? { guessed } : {}), ...(notes.length ? { note: notes } : {}), ...(lines.length ? { put: lines } : {}),
      ...(out.length ? { couldnt_put: out.map(x => `${x.p.name}, ${uDims(x.p.w, x.p.d, x.p.h)}: ${x.why}`) } : {}), ...(over.length ? { overlaps_in_the_plan: over } : {}) },
    card: { kind: 'room', room: r.id, name: r.name, made: fresh, size: roomSizeText(r), beside, guessed, notes, put, out, over,
      plan: { id: r.id, x: 0, z: 0, w: r.w, l: r.l, openings: roomOpenings(h, r).map(({ kind, wall, off, w }) => ({ kind, wall, off, w })), items: r.items.map(i => ({ x: i.x, z: i.z, rot: i.rot, p: { kind: i.p.kind, w: i.p.w, d: i.p.d } })) } },
    said: `${!was ? `${r.name} is in your home` : `${r.name} is ${fresh ? 'drawn' : 'changed'}`}: ${roomSizeText(r)}.${guessed.length ? ` I guessed ${guessed.join('; ')}. Check them in its panel.` : ''}${notes.map(s => ` ${first(s)}.`).join('')}${out.length ? ` ${addPiece(out[0].p, true)} isn’t in it: ${out[0].why}.` : ''}${over.length ? ` It overlaps ${andList(over)} in the plan now.` : ''} Undo takes it back.` };
}
const ASK_RUN = { sum: askSum, pass: askPass, find: askFind, design: askDesign, decorate: askDecorate, restyle: askRestyle, furnish: askFurnish, add: askAdd, room: askSetRoom };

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
/* Whether an action goes in a room that isn't the one on screen, with nothing in the words to say so: that room's name, for the model to
   look again (once a message: the room may be named in another language). A place picked says which room it is. */
function askElsewhere(ctx, a) {
  // a piece that's in another room, while the one on screen has one of its kind; not the one they mean by "it"
  const other = a.do === 'restyle' && !a.meant && a.pieces.length && ctx.open && a.pieces.every(x => x.room !== ctx.open) ? askRoom(ctx.h, a.pieces[0].room).items.find(i => i.id === a.pieces[0].item) : null, F = other && ctx.focus();
  const alike = other && !(F.it && F.it.item === other.id) && !F.before.some(t => t.item === other.id) && askRoom(ctx.h, ctx.open).items.some(i => i.p.kind === other.p.kind);
  const id = a.do === 'restyle' ? (alike ? a.pieces[0].room : null) : a.here ? null : a.at ? a.at.room : a.do === 'room' ? a.room : a.space && a.space.room, r = id && ctx.open && id !== ctx.open ? askRoom(ctx.h, id) : null;
  return r && !searchText(r.name).split(/\s+/).some(w => w.length > 2 && ctx.said.includes(w)) ? r.name : null;
}
/* Whether the walls are about to be decorated when "this" or "it" is a piece of furniture they've pointed at or just changed, and they
   said nothing of a wall, a room or a floor: "paint this navy blue" with the bookcase selected painted the whole room. */
const ASK_POINTS = /\b(this|it|that|these|those|one|est[eao]s?|es[eao]s?|aquel\w*|aquest\w*|aix[oò]|pinta(lo|la|los|las|l)|hazlo|ponlo|ponla|fes)\b/;
const ASK_SURFACES = /\b(walls?|rooms?|floors?|flat|home|house|everywhere|place|paneling|panelling|wallpaper|rail|mouldings?|pared(es)?|parets?|habitacion\w*|habitaci\w*|cuarto|sala|salon|suelo|terra|piso|pis|casa|dormitori\w*|cocina|cuina|bedroom|kitchen|hall|nursery|look|ideas?)\b/;
function askPointed(ctx, a) {
  if (a.do !== 'decorate' || ctx.said === undefined) return null;
  const F = ctx.focus(); if (!F.it || F.it.type !== 'item') return null;
  const words = searchText(ctx.text), named = ctx.h.rooms.some(r => searchText(r.name).split(/\s+/).some(w => w.length > 2 && words.includes(w)));
  return ASK_POINTS.test(words) && !ASK_SURFACES.test(words) && !named ? F.it : null;
}
/* The piece "this" or "it" is, when they point at one and Kobo knows which: null when it doesn't. */
function askThis(ctx) {
  const F = ctx.focus(), it = F.it && F.it.type === 'item' ? F.it : null, r = it && askRoom(ctx.h, it.room), x = r && r.items.find(i => i.id === it.item);
  return x && ASK_POINTS.test(searchText(ctx.text)) ? { item: it.item, name: x.p.name, room: r.name } : null;
}
/* Why a change of colour isn't run though it could be; null when it is. "Does it come in green?" asks what's sold, and changing the piece
   isn't an answer; a part that can't be done on its own ("white doors") isn't the whole piece instead, which would undo what they had. */
const ASK_SOLD = /\b((does|do|did) (it|this|that|they|these|those|the \w+)( \w+){0,3} (come|exist)|(is|are) (it|this|that|they|these|those|there|the \w+)( \w+){0,3} (sold|available|made|one|ones|any)\b|do they (sell|make|have)|(viene|vienen|existe|existen|hay|venden|lo tienen|la tienen) .*\ben|ve en|venen en|n.?hi ha .*\ben|existeix)\b/;
const ASK_OPINION = /^(so |and |y |i )?(which|what) (of|one|ones|piece|pieces|colou?rs?)\b.*\b(would|should|could|do you|goes|go|suits?|looks?|works?)\b|^\W*(y )?(cual|cuales|que colou?r|que color|quin|quina|quins|quines) .*(quedaria\w*|iria\w*|pega\w*|combina\w*|quedaria|aniria\w*|recomiendas|recomanes)/;
function askNotRestyle(ctx, a, done, wrong) {
  if (a.do !== 'restyle') return null;
  if (ctx.text !== undefined && ASK_SOLD.test(searchText(ctx.text)) && !/\b(change|make|paint|put|cambia\w*|pinta\w*|pon\w*|canvia\w*|posa\w*)\b/.test(searchText(ctx.text))) return 'Not run: they asked whether it comes so, not for the change. Answer from FACTS (its "sold_in"), and offer it';
  if (ctx.text !== undefined && ASK_OPINION.test(searchText(ctx.text))) return 'Not run: they asked what you think, not for the change. Answer in a sentence or two, naming the piece or the colour you would pick, and offer to do it';
  const ids = (x) => JSON.stringify(x.pieces.map(q => q.item).sort());
  if (!a.part && done.some((x, n) => x.do === 'restyle' && x.part && wrong[n] && ids(x) === ids(a))) return 'Not run: they asked for that part only, and the whole piece would lose what it has now. Reply that the part can’t be done on its own, and offer the whole of it';
  return null;
}
/* Whether a draft is to be changed only in colour ("make it green"): it has none until it's in the room, so drawing it again changes
   nothing. What's left of their words once the little ones and the colours are out says what else they want. */
const ASK_TINT = new Set(`make made paint painted it this that in a an the to be please can could you i want would like with dark light pale bright colour color instead and
  hazlo hazla pintalo pintala ponlo ponla en de color un una por favor claro oscuro mas pinta fes el la black off cream navy sage mint olive`.split(/\s+/));
const askTintOnly = (t) => { const ws = searchText(t || '').split(/[^a-z0-9]+/).filter(Boolean), tint = new Set(Object.values(FAMILY_WORDS).join(' ').split(' ').concat(['navy', 'sage', 'mint', 'olive', 'cream'])); return ws.some(w => tint.has(w)) && ws.every(w => tint.has(w) || ASK_TINT.has(w)); };
/* Whether a room nobody has given yet is drawn with no word of a window, a door or a radiator they spoke of: the model takes one said in
   passing ("a desk by the window on the right wall") or said not to be there ("no windows") for nothing, and Kobo's guess stays. */
const ASK_MEANT = { window: /\b(windows?|ventanas?|ventanales?|finestr\w*)\b/, door: /\b(doors?|puertas?|porta|portes)\b/, radiator: /\bradia\w+/ };
const ASK_NONE = '\\b(?:no|not|without|zero|sin|sense|cap|ni|remove|delete|out|quita|elimina|treu|(?:is|are|does|do|has|have)n.?t)';
// strict, as it decides: "no windows", "without any window", "doesn't have a window", "sin ventanas", "no hi ha cap finestra"
const ASK_NIL = '\\b(?:no|without|without any|zero|sin|sin ninguna?|sense|sense cap|cap|ni|no hay|no tiene|no te|no hi ha|(?:is|are|does|do|has|have)n.?t(?: have| got)?(?: any| a))';
const ASK_SIDES = 'front|back|left|right|side|fondo|frente|delante|delantera|izquierda|derecha|fons|davant|esquerra|dreta';
const askBare = (x) => Object.keys(x).every(k => x[k] === undefined || k === 'id' || k === 'room');
// "no windows": none at all, not "no window on the left" (up to the next comma or "and")
const askNone = (said, k) => new RegExp(`${ASK_NIL} (?!(?:${ASK_SIDES}) )(?:\\w+ )?(?:${ASK_MEANT[k].source})(?!(?:(?! and | y | i | but | with |[,.;]).){0,24}\\b(?:${ASK_SIDES})\\b)`).test(said);
/* What becomes of the window and the door a room came with, by their own words: with none of a kind, those it has go, whether the
   model takes them out, names them with nothing changed or forgets them. In a room nobody has given yet, one both changed and taken
   out is changed. */
function askGone(ctx, a) {
  const r = a.room && askRoom(ctx.h, a.room);
  if (!r || ctx.text === undefined) return;
  const said = askNow(ctx), blank = roomBlank(r, ctx.drawn), kind = (x) => x.kind || (r.openings.find(o => o.id === x.id) || {}).kind;
  for (const k of Object.keys(ASK_MEANT)) {
    if (!askNone(said, k)) continue;
    const named = a.openings.filter(x => kind(x) === k && askBare(x)).map(x => x.id);
    a.openings = a.openings.filter(x => !named.includes(x.id));
    const go = blank ? r.openings.filter(o => o.kind === k && !a.openings.some(x => x.id === o.id)).map(o => o.id) : named;
    for (const id of go) if (!a.remove.some(x => x.id === id)) a.remove.push({ id, room: r.id });
  }
  if (blank) a.remove = a.remove.filter(x => !a.openings.some(o => o.id === x.id && !askBare(o)));
}
function askMissed(ctx, a) {
  const r = a.do === 'room' && a.room && askRoom(ctx.h, a.room);
  if (!r || !roomBlank(r, ctx.drawn)) return null;
  const said = searchText(ctx.text), kinds = (list) => list.map(x => x.kind || (r.openings.find(o => o.id === x.id) || {}).kind), sill0 = a.openings.some(o => o.y === 0);
  // taken out only when they say it isn't there ("no door on the front, window on the left" has its window), and one named with nothing
  // changed, when they say it isn't there, was meant to go
  const none = (k) => hasKey(ASK_MEANT, k) && new RegExp(`(${ASK_NONE})\\W+(\\w+\\W+){0,3}?(${ASK_MEANT[k].source})`).test(said), bare = askBare;
  const all = [...kinds(a.openings.filter(x => !bare(x))), ...kinds(a.openings.filter(bare)).filter(k => !none(k)), ...kinds(a.remove).filter(none)];
  return Object.keys(ASK_MEANT).find(k => ASK_MEANT[k].test(said) && !all.includes(k) && !(k === 'door' && sill0)) || null;
}
/* The results sent back, oldest dropped first while they weigh more than MAX_RESULTS. */
function askFit(results) {
  let out = results.slice();
  while (out.length > 1 && askBytes(out) > MAX_RESULTS) out = out.slice(1);
  return out;
}
/* One message: the person's words (text, 1 to 600 characters), with the chat's last exchanges (history: { q, a }) and the answers to
   the questions the model asked first (answers: { ask, answer }, sent with that message's ask id: free). home: the home open;
   room: the room open on screen; selected: the piece selected; paintTool: the Paint tool's coats, coverage and tins (PAINT_GUESS
   until changed); used: rounds this message's ask id has had already (its questions'); found: the products the chat's last search
   listed, in its card's order, theirs to name by number until this message searches; spot: the spot picked in the room (askSpot); step(where): 'asking' or 'working'. Each
   round the model either asks first (returned at once), picks an action (run here, its results sent in the next round) or replies
   (checked by numbersOk: a reply that fails goes back once with the numbers that failed, and failing again, Kobo's own lines stand
   in). A round that fails after the first keeps what the earlier ones made. Returns the reply (say), the ids it names (refs), the
   cards, the actions run (acts, their kinds; done, as Kobo ran them), the questions when it asks first, the ask id, the credits
   after it (null for admins), the model, how many rounds, how many of the action's values were dropped, whether a later round
   failed, whether the reply's numbers held (numbers: 'ok', 'fixed' on the second try, or 'replaced' by Kobo's own lines), and how
   long it took. apply(how, id): the word to the studio that the home changed ('look': another look open; 'this': a change to undo; 'room': that too, and the
   room to show). After an add or a room, the next round's facts are the home as it is then. */
async function askKobo({ home, room = null, selected = null, text, history = [], answers = [], ask: askIn = null, paintTool = null, used = 0, draft = null, found = [], spot = null, drawn: before = [], recent: past = [], pointed = null, step = () => {}, apply = () => {} }) {
  const drawn = before.slice(), t0 = Date.now(), first = homeFacts(home, { room, selected, shown: found, spot, drawn, recent: past, pointed });
  let { facts, ids } = first;
  // what a design needs: the words and ask id it goes on, the rounds left after the ones asked so far (i: this one's), the draft to change
  let i = 0;
  const ctx = { h: home, ids, found: found.slice(), carried: found.length > 0, paintTool: paintTool || PAINT_GUESS, text, answers, draft, step, ask: askIn, most: () => ASK_ROUNDS - used - (i + 1), open: room, spot: askSpot(home, spot), recent: past.slice(), pointed, drawn, apply };
  ctx.focus = () => askFocus(home, { recent: ctx.recent, selected, spot, pointed: ctx.pointed });
  const touched = [];
  const touch = (list) => { if (!list.length) return; touched.unshift(...list); ctx.recent.unshift(...list); ctx.pointed = null; };
  const hist = history.slice(-ASK_HISTORY).map(x => ({ q: String(x.q || '').slice(0, 600), a: String(x.a || '').slice(0, 600) }));
  const words = [text, ...hist.flatMap(x => [x.q, x.a]), ...answers.map(x => `${x.ask} ${x.answer}`)];
  Object.assign(ctx, { words, said: searchText(words.join('\n')), heard: askHeard(words) });
  const results = [], cards = [], said = [], acts = [], done = [], wrong = [];
  let ask = askIn, credits, model = null, rounds = 0, dropped = 0, checked = false, say = '', refs = [], failed = false, numbers = 'ok', got = false, again = false, looked = false, missed = false, told = false;
  for (; used + i < ASK_ROUNDS; i++) {
    rounds = i + 1;                      // the API counts a round once it's asked, whatever comes back
    step(i ? 'working' : 'asking');
    let res;
    try {
      res = await S.cloud.design.chat({ text, facts, history: hist, results: askFit(results.length && used + i + 1 === ASK_ROUNDS ? [...results, { note: 'This is your last answer to this message: reply now, with "do": null' }] : results), ...(answers.length ? { answers } : {}), ...(ask ? { ask } : {}) });
    } catch (e) {
      // an answer that couldn't be read is asked for once more; not one that took too long, nor with the switch off
      if (e && e.code === 'unavailable' && e.status !== 503 && !again && used + i + 1 < ASK_ROUNDS) { again = true; continue; }
      if (!got) throw e;                 // nothing came back: the screen says why (the API gave the credit back)
      failed = true; break;
    }
    got = true; ask = res.ask || ask; model = res.model || model; ctx.ask = ask;
    if (res.credits !== undefined) credits = res.credits;
    // asked which piece, when they pointed at one: told once which, and asked to go on (another question is asked again)
    const it = res.askFirst && !told && !answers.length && used + i + 1 < ASK_ROUNDS ? askThis(ctx) : null;
    if (it) { told = true; results.push({ note: `Not asked: "this" or "it" is ${it.name} in ${it.room}, as FACTS.it says. Whether it's too big, or fits, is its size against that room's, both in FACTS: reply with them. Ask only for something else you can't tell` }); continue; }
    if (res.askFirst) return { say: '', refs: [], cards, acts, done, questions: res.questions || [], askFirst: true, ask, credits, model, rounds, dropped, failed, numbers, ms: Date.now() - t0 };
    if (res.do) {
      const c = askClean(res.do, ctx);
      dropped += c.dropped;
      if (!c.act) { results.push({ act: String(res.do.act || '').slice(0, 20), error: c.error }); continue; }
      const other = looked ? null : askElsewhere(ctx, c.act);
      if (other) { looked = true; results.push({ act: c.act.do, error: `Not run: that’s in ${other}, and the room on screen is ${askRoom(home, ctx.open).name}. If they meant the one on screen, use its ids; if they did say ${other}, send the same again` }); continue; }
      const meant = looked ? null : askPointed(ctx, c.act);
      if (meant) { looked = true; results.push({ act: 'decorate', error: `Not run: that’s the walls, and what they mean by "this" or "it" is a piece, ${meant.name}. Run "restyle" for it (with no "pieces"); if they did mean the walls, send the same again` }); continue; }
      // the same change made again would make it darker still, or say it was made twice
      // (one part of it after all of it, or some of them after them all, is another change; so is one after taking its work off)
      const again = c.act.do === 'restyle' && done.findIndex(x => x.do === 'restyle' && x.with !== 'none' && x.part === c.act.part && JSON.stringify(x.pieces.map(q => q.item).sort()) === JSON.stringify(c.act.pieces.map(q => q.item).sort()));
      if (again !== false && again >= 0 && (!wrong[again] || JSON.stringify(done[again]) === JSON.stringify(c.act))) { results.push({ act: 'restyle', error: wrong[again] ? 'You sent just that already and it couldn’t be done: reply with why, or ask' : 'You changed that a moment ago, for this message, and it worked: tell them it’s done and what it is now, never that it was so already' }); continue; }
      const not = askNotRestyle(ctx, c.act, done, wrong);
      if (not) { results.push({ act: 'restyle', error: not }); continue; }
      if (c.act.do === 'design' && c.act.change && askTintOnly(ctx.text)) { results.push({ act: 'design', error: 'Not run: the draft has no colour of its own yet. Tell them to press "Put it here" under it, and that you’ll paint it once it’s in the room' }); continue; }
      const left = missed ? null : askMissed(ctx, c.act);
      if (left) { missed = true; results.push({ act: 'room', error: `Not run: they spoke of a ${left} and nothing here says what becomes of it. Send it all again with the ${left} in "openings" on the wall they said, or in "remove" if they said there is none; if that wasn’t about this room, send the same again` }); continue; }
      // looks are made once a message: a second decorate would build on the first's (each idea goes in the one action)
      if (c.act.do === 'decorate' && acts.includes('decorate')) { results.push({ act: 'decorate', error: 'Kobo decorates once a message: reply with what it made' }); continue; }
      if (c.act.do === 'furnish' && acts.filter(x => x === 'furnish').length >= FURNISH_RUNS) { results.push({ act: 'furnish', error: 'Kobo furnishes at most three times a message: reply with what it made' }); continue; }
      const out = await ASK_RUN[c.act.do](ctx, c.act);
      // a furnish run again replaced the looks the last one made: its card and line go too
      if (c.act.do === 'furnish') { const k = cards.findIndex(x => x.kind === 'furnish'); if (k >= 0) cards.splice(k, 1); acts.forEach((x, n) => { if (x === 'furnish') said[n] = ''; }); }
      acts.push(c.act.do); done.push(c.act); results.push(out.results); wrong.push(!!out.results.error); if (out.card) cards.push(out.card); said.push(out.said);
      if (out.credits !== undefined) credits = out.credits;
      touch(askTouch(ctx, c.act, out));
      // a room drawn, a piece put in or restyled is in the home the next round reads, with ids of its own, and it's what "it" is now
      if (['add', 'room', 'restyle'].includes(c.act.do)) { ({ facts, ids } = homeFacts(home, { room: ctx.open, selected, shown: ctx.carried ? ctx.found : [], spot, drawn, recent: ctx.recent, pointed: ctx.pointed })); ctx.ids = ids; ctx.spot = askSpot(home, spot); }
      // a design ends the message: its card shows the draft, and its own line says what it is (its rounds were the message's)
      if (c.act.do === 'design') { failed = !!out.failed; break; }
      continue;
    }
    if (!res.say) { failed = true; break; }                // neither an action nor a reply: the API sends none, but just in case
    const check = numbersOk(res.say, askSources(facts === first.facts ? facts : { was: first.facts, now: facts }, results, words));
    if (!check.ok && !checked) {
      checked = true; numbers = 'fixed';
      results.push({ check: `These numbers in your reply aren’t Kobo’s: ${check.bad.join(', ')}. Reply again with only numbers from FACTS, RESULTS or the person’s words, copied as written. For a sum Kobo hasn’t done, run the action that does it.` });
      continue;
    }
    if (check.ok) { say = String(res.say || ''); refs = askRefs(res.refs, ids, home); } else numbers = 'replaced';
    break;
  }
  // what failed isn't said once the same thing, or a design in its place, came right after it; nor anything twice
  if (!say) say = [...new Set(said.filter((s, n) => s && !(wrong[n] && acts.some((x, m) => m > n && (x === 'design' || (x === acts[n] && !wrong[m]))))))].join(' ') || (failed ? ASK_LOST : ASK_UNCHECKED);
  if (!touched.length) touched.push(...askNamed(refs));
  return { say, refs, cards, acts, done, touched, questions: [], askFirst: false, ask, credits, model, rounds, dropped, failed, numbers, ms: Date.now() - t0 };
}
