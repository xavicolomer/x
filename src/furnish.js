/* =====================================================================
   Furnish (Ask Kobo's furnish action, askFurnish in src/ask.js): real products from the catalogue placed in a room as a designer
   would, on plain numbers (no 3D). The model only names what a room needs (roles, sizes, how many, which wall, what goes with what);
   Kobo picks the products (findProducts), stands them against the walls in 5 cm steps, keeps them clear of the doors' swings, the
   radiators and the windows (mayFront), gives each the room that using it takes (clearFor), checks that a way WALKWAY wide leads
   from the door to each (reachCheck), and searches for the layout that places the most, then scores best. The same room and words
   give the same layout.
   ===================================================================== */

/* ---------- The owner's rules ----------
   TODO(owner): these three decide whether a layout looks designed or dumped. Until you change them they follow a published standard,
   England's Approved Document M, volume 1: dwellings (2015 edition incorporating 2016 amendments), category M4(2), and IKEA's sofa
   guide; docs/CATALOG.md, "Clearances", has the sources and the stricter wheelchair figures (M4(3)). Change a number only with its
   source.
   WALKWAY: how wide a way must be, from the door to each piece: 750 mm, AD M 2.25 a ("a clear access route at least 750 mm wide"). */
const WALKWAY = 0.75;
/* The room a piece needs to be used, in metres from its sides: front (in front of it), side (beside it, on `sides` of its two sides at
   least: a bed's) and sideFrom (where the room beside it starts, measured from its back: bedside tables may stand before it).
   - a double bed: 750 mm at its foot and to one side (AD M 2.25 c; both sides in the main bedroom, 2.25 b, which the layout prefers);
   - a single bed: 750 mm to one side (2.25 d);
   - beside either, the first 600 mm from the bedhead wall may hold bedside furniture (Diagram 2.4, zone a);
   - a sofa or an armchair: 45 cm in front (IKEA's sofa guide: about 45 cm between the sofa and the coffee table);
   - a cot, a day bed, storage, a desk or a table: the walkway in front (to reach in, or sit at it);
   - a bedside table: nothing of its own (it's used from the bed: zone a);
   - a chair, a coffee or side table, a lamp, a plant, a rug, anything else: nothing (AD M Diagram 3.9: a chair may stand in any
     access zone). */
function clearFor(role, p) {
  if (role === 'bed') return { front: furnishDouble(p) ? WALKWAY : 0, side: WALKWAY, sides: 1, sideFrom: 0.6 };
  if (['sofa', 'sofa-bed', 'armchair'].includes(role)) return { front: 0.45 };
  if (['bedside', 'chair', 'desk-chair', 'coffee-table', 'side-table', 'lamp', 'plant', 'rug', 'box'].includes(role)) return {};
  return { front: WALKWAY };
}
/* Whether piece p may stand in front of opening o (a window or a radiator; a door's swing is never stood in). Default: under a window
   only when it's no taller than the sill; never in front of a radiator or of a window down to the floor (a way through). */
function mayFront(p, o) {
  if (o.kind !== 'window' || isWay(o)) return false;
  return p.h <= o.y + FIT_E;
}

/* Whether item it, in room r, leaves window o clear: one that hangs on the wall is off it when it's all above or all below the glass;
   one on the floor as mayFront says. HEADROOM: what hangs at least this high is walked under (Approved Document K's headroom). */
const HEADROOM = 2;
function clearsWindow(it, r, o) {
  const up = itemUp(it, r);
  return up > 0 && !isWay(o) ? up >= o.y + o.h - FIT_E || up + it.p.h <= o.y + FIT_E : mayFront(it.p, o);
}

/* ---------- What goes where ----------
   ROT_WALL: the wall a piece's back is to, by its quarter turns (placeInSpace: unturned the back wall, then left, front, right).
   FURNISH_STEP: how far apart the places tried along a wall are, snapWalls' 5 cm. FURNISH_ORDER: the order pieces are placed in,
   the ones that need a long wall first, what goes with them after, rugs last. FURNISH_WITH: what a role goes with when the model
   doesn't say: beside it, in front of it or facing it, and the roles it looks for, first among the new pieces, then among those
   kept. Beds, sofas, TV benches and dining tables look best centred on their wall; wardrobes, bookcases, lamps and plants in a
   corner. FURNISH_MAKE: the roles Kobo can make one of its basics for, sized to the room. */
const ROT_WALL = ['back', 'left', 'front', 'right'];
const FURNISH_STEP = 0.05;
const FURNISH_ORDER = [['bed', 'day-bed', 'cot', 'sofa-bed'], ['sofa', 'wardrobe'],
  ['desk', 'table', 'dressing-table', 'changing-table', 'chest', 'bookcase', 'display-cabinet', 'toy-storage', 'shoes', 'tv', 'armchair', 'box'],
  ['bedside', 'coffee-table', 'side-table', 'desk-chair', 'chair'], ['lamp', 'plant'], ['rug']];
const FURNISH_WITH = { bedside: ['beside', ['bed', 'day-bed']], 'side-table': ['beside', ['sofa', 'sofa-bed', 'armchair']], 'coffee-table': ['front', ['sofa', 'sofa-bed']],
  'desk-chair': ['front', ['desk', 'dressing-table', 'table']], chair: ['front', ['desk', 'table', 'dressing-table']], tv: ['facing', ['sofa', 'sofa-bed', 'bed']] };
const FURNISH_CENTRED = new Set(['bed', 'sofa', 'sofa-bed', 'tv', 'table']);
const FURNISH_CORNER = new Set(['wardrobe', 'bookcase', 'display-cabinet', 'toy-storage', 'shoes', 'lamp', 'plant']);
const FURNISH_SEATS = new Set(['chair', 'desk-chair']);
const FURNISH_MAKE = { bedside: 'night', chest: 'dresser', bookcase: 'bookcase' };
/* What a role stands near, when it's there, without touching it: an armchair on a wall beside the sofa's, close to the room in
   front of it (where people sit facing each other). */
const FURNISH_NEAR = { armchair: ['sofa', 'sofa-bed'] };
const FURNISH_SIZES = ['small', 'medium', 'large'], FURNISH_WALLS = ['long', 'short', 'window', 'no-window', 'opposite-door'];
/* The search: products tried for a piece, layouts kept at each step, places taken from each layout, and the budget's swaps. */
const FURNISH_K = 4, FURNISH_BEAM = 6, FURNISH_KIDS = 4, FURNISH_SWAPS = 8;
/* Spending a budget: how many times the price counts as much as the footprint (Kobo's own weight, tried on the test flat on
   14 December 2026: weighed 1, a bed and a desk took 63% of €900; weighed 2, and 3 and 4 picked the same, 90 to 96% in its
   bedroom and 81 to 87% across the flat at €2,500 and €4,000, every piece placed). */
const FURNISH_SPEND_W = 2;
/* A double bed: its mattress at least 135 cm wide (AD M Appendix D: a double bed other than the main one is 1350 mm), else the bed
   itself that wide. */
function furnishDouble(p) { const m = mattressOf(p); return m ? m.w >= 135 : p.w >= 1.35; }

/* ---------- The products a piece may be ----------
   The footprints of each role's products (Kobo's basics aside), as thirds: what small, medium and large mean for it (t1, t2), the
   middle of each third (q), its narrowest, widest and lowest (what a piece Kobo makes for it may be) and its middle price. Kept
   until the catalogue changes. */
let furnishSizeMemo = null;
function furnishSizes(pool) {
  if (furnishSizeMemo && furnishSizeMemo.pool === pool) return furnishSizeMemo.by;
  const ps = {}, by = {};
  for (const p of pool) {
    if (!placeable(p) || p.kind === SPACE_KIND || p.shop === 'Kobo basics' || !(p.w > 0 && p.d > 0 && p.h > 0)) continue;
    const role = pieceRole(p);
    if (role) (ps[role] = ps[role] || []).push(p);
  }
  for (const [role, list] of Object.entries(ps)) {
    const a = list.map(p => p.w * p.d).sort((x, y) => x - y), at = (f) => a[Math.min(a.length - 1, Math.floor(f * a.length))];
    const prices = list.map(p => p.price).filter(v => typeof v === 'number' && v > 0).sort((x, y) => x - y);
    by[role] = { t1: at(1 / 3), t2: at(2 / 3), q: [at(1 / 6), at(1 / 2), at(5 / 6)], wMin: Math.min(...list.map(p => p.w)), wMax: Math.max(...list.map(p => p.w)),
      hMin: Math.min(...list.map(p => p.h)), price: prices.length ? prices[Math.floor(prices.length / 2)] : null };
  }
  furnishSizeMemo = { pool, by };
  return by;
}
/* Whether a takes less room than b, as someone swapping one for the other means it: narrower, or no wider and shallower or lower, by a
   step at least. */
const furnishLess = (a, b) => a.w <= b.w - FURNISH_STEP + 1e-9 || (a.w <= b.w + FIT_E && (a.d <= b.d - FURNISH_STEP + 1e-9 || a.h <= b.h - FURNISH_STEP + 1e-9));
const furnishClass = (sz, p) => (!sz ? 'medium' : p.w * p.d <= sz.t1 + 1e-9 ? 'small' : p.w * p.d <= sz.t2 + 1e-9 ? 'medium' : 'large');
/* What hangs instead of standing (IKEA's hanging plant): everything Kobo places stands on the floor, so it never chooses one for a room
   itself; asked for by its name, or added by hand, it still goes in. */
const furnishHung = (p) => /colgante|hanging/.test(searchText(p.name));
/* Every product a piece may be, best first: its role, colour and price (findProducts), its size when asked, a double or a single
   bed for "sleeps", no taller than the room, nothing that hangs. Best first: the most typical, its footprint nearest the middle of its size (medium when
   none is asked) and its price nearest the price aimed at, each as a share of what it's measured against. The price aimed at is the
   middle price of what it may be, or, with a budget to spend, the piece's share of it (share, €), counting FURNISH_SPEND_W times:
   a bigger budget buys dearer pieces, never one picked for its price alone. A share more than any of it costs aims at the dearest
   (the owner's yes, 14 December 2026): against a share far above them all, €80 and €99 are nearly as far off, and the cheaper of
   two desks that fit won on its size. */
function furnishList(pool, pc, r, share = null) {
  const sz = furnishSizes(pool)[pc.role];
  const all = findProducts(pool, { role: pc.role, colour: pc.colour, maxPrice: pc.maxPrice, all: true }).items.map(x => x.p)
    .filter(p => p.h <= r.h + FIT_E && !furnishHung(p) && (!pc.size || furnishClass(sz, p) === pc.size) && (!pc.sleeps || pc.role !== 'bed' || furnishDouble(p) === pc.sleeps > 1));
  const target = sz ? sz.q[FURNISH_SIZES.indexOf(pc.size || 'medium')] : 0, spend = share !== null && share !== undefined;
  const dearest = all.reduce((m, p) => (typeof p.price === 'number' && p.price > m ? p.price : m), 0);
  const aim = spend ? (dearest ? Math.min(share, dearest) : share) : sz && sz.price, w = spend ? FURNISH_SPEND_W : 1;
  const key = (p) => (target ? Math.abs(p.w * p.d - target) / target : 0) + w * (aim ? (typeof p.price === 'number' ? Math.abs(p.price - aim) / aim : 1) : 0);
  return all.map((p, i) => ({ p, i, k: key(p) })).sort((a, b) => a.k - b.k || a.i - b.i).map(x => x.p);
}
/* The few a search tries: the first, then each the first a step narrower or shallower than every one before it (when the best
   doesn't fit, a smaller one might: a bigger or a dearer one rarely does), and the smallest (the one most likely to fit); cap:
   the most it may cost (the budget's swaps). Spending puts the dearest first, and the next tried is a smaller one, not the
   smallest straight away (14 December 2026: a €900 share for a desk tried three big desks and then the €19.99 one). */
function furnishPick(list, cap) {
  const ok = cap === undefined ? list : list.filter(p => typeof p.price === 'number' && p.price <= cap), out = [];
  const dims = (p) => [Math.min(p.w, p.d), Math.max(p.w, p.d)];
  for (const p of ok) {
    if (out.length >= FURNISH_K - 1) break;
    const [a, b] = dims(p);
    if (out.every(q => { const [c, d] = dims(q); return a <= c - FURNISH_STEP + 1e-9 || b <= d - FURNISH_STEP + 1e-9; })) out.push(p);
  }
  const small = ok.reduce((m, p) => (!m || p.w * p.d < m.w * m.d ? p : m), null);
  if (small && !out.includes(small)) out.push(small);
  return out;
}
/* What a search tries when spending: the few it tries for the share (list, best first for it) and the few it would try with no
   budget (plain), together in the share's order: spending tries everything no budget would, and of two that place and score
   alike, the one nearer the share wins (furnishBest keeps the earlier). */
const furnishId = (p) => `${p.ref || p.id}|${p.variant || ''}`;            // a product, as the variant it is
function furnishSpendPick(list, plain, cap) {
  const id = furnishId, at = new Map(list.map((p, i) => [id(p), i])), seen = new Set();
  const order = (p) => (at.has(id(p)) ? at.get(id(p)) : Infinity);
  return [...furnishPick(list, cap), ...furnishPick(plain, cap)].filter(p => !seen.has(id(p)) && seen.add(id(p))).sort((a, b) => order(a) - order(b));
}
/* One of Kobo's basics made at a size (pieceDesign at that size, designToPiece), kept only when Describe it's checks find nothing
   wrong with it but that it's tall enough to fix to the wall (`tip`: its guide has that step): no error, and no shelf that bends, no
   drawer too wide or too full for its runners. Kept per size. */
const FURNISH_MADE_OK = new Set(['tip']);
const furnishMadeMemo = new Map();
function furnishMade(id, w, d, h) {
  const key = [id, w, d, h].map(v => (typeof v === 'number' ? v.toFixed(3) : v)).join('|');
  if (furnishMadeMemo.has(key)) return furnishMadeMemo.get(key);
  const basic = BASICS.find(b => b.id === id), p = { ...basic, w, d, h }, s = pieceDesign(p);
  const bad = designChecks(s, designCtx(s)).some(c => c.level === 'error' || !FURNISH_MADE_OK.has(c.code));
  const out = bad ? null : designToPiece(p, s);
  furnishMadeMemo.set(key, out);
  return out;
}
/* The sizes Kobo tries making a piece in: widths every 10 cm from the widest to the narrowest the catalogue sells for its role, its
   basic's depth, and its basic's height, or a window's sill when one is lower and still as high as the lowest the catalogue sells
   (a low bookcase under the window). Of those that pass its checks, at each height the widest three and the narrowest: a piece made
   for the room fills its stretch. */
function furnishMadeList(pool, role, r, wins) {
  const id = FURNISH_MAKE[role], basic = BASICS.find(b => b.id === id), sz = furnishSizes(pool)[role];
  const lo = sz ? sz.wMin : basic.w, hi = sz ? Math.max(sz.wMax, lo) : basic.w, hMin = sz ? sz.hMin : basic.h, ws = [];
  for (let w = Math.floor(hi * 10) / 10; w >= lo - FIT_E; w = Math.round((w - 0.1) * 10) / 10) ws.push(w);
  const hs = [...new Set([Math.min(basic.h, r.h), ...wins.map(w => Math.floor(w.o.y * 100) / 100).filter(y => y < basic.h && y >= hMin)])];
  return hs.flatMap(h => {
    const ok = ws.map(w => furnishMade(id, w, basic.d, h)).filter(Boolean);
    return ok.length > FURNISH_K ? [...ok.slice(0, FURNISH_K - 1), ok[ok.length - 1]] : ok;
  });
}

/* ---------- A layout ----------
   A piece in a layout is an entry: its item, its role, its footprint on the room's plan (box), its frame (fr: the wall its back is
   to, u along that wall from its left end, t out from it), whether it's in the way (solid: not a rug or a space), whether it's a
   seat, and the room it needs (zones: rects every one of which must stay clear, and sides, `need` of which must). */
// (y0, y1: from how high to how high, when a rectangle has them; one without is the floor's, up to HEADROOM)
const furnishMeet = (a, b) => (a.y0 ?? 0) < (b.y1 ?? HEADROOM) - FIT_E && (b.y0 ?? 0) < (a.y1 ?? HEADROOM) - FIT_E && a.x0 < b.x1 - FIT_E && b.x0 < a.x1 - FIT_E && a.z0 < b.z1 - FIT_E && b.z0 < a.z1 - FIT_E;
const furnishInside = (r, b) => b.x0 >= -r.w / 2 - FIT_E && b.x1 <= r.w / 2 + FIT_E && b.z0 >= -r.l / 2 - FIT_E && b.z1 <= r.l / 2 + FIT_E;
const furnishBox = (it) => { const f = fp(it); return { x0: it.x - f.w / 2, x1: it.x + f.w / 2, z0: it.z - f.d / 2, z1: it.z + f.d / 2 }; };
function furnishEntry(r, it, role, extra = {}) {
  const up = itemUp(it, r), box = { ...furnishBox(it), y0: up, y1: up + it.p.h }, wall = ROT_WALL[it.rot % 4], fr = { wall, ...toWall(r, wall, box) };
  const solid = it.p.kind !== 'rug' && it.p.kind !== SPACE_KIND;
  return { it, role, box, fr, solid, seat: FURNISH_SEATS.has(role), zones: solid && !up ? furnishZones(r, role, it.p, fr) : null, ...extra };
}
function furnishZones(r, role, p, fr) {
  const c = clearFor(role, p) || {}, z = { all: [], sides: [], need: 0 };
  if (c.front > 0) z.all.push(fromWall(r, fr.wall, fr.u0, fr.u1, fr.t1, fr.t1 + c.front));
  if (c.side > 0) {
    const t0 = Math.min(fr.t1, fr.t0 + (c.sideFrom || 0));
    if (fr.t1 - t0 > FIT_E) {
      z.sides = [fromWall(r, fr.wall, fr.u0 - c.side, fr.u0, t0, fr.t1), fromWall(r, fr.wall, fr.u1, fr.u1 + c.side, t0, fr.t1)];
      z.need = Math.min(2, Math.max(1, c.sides || 1));
    }
  }
  return z.all.length || z.sides.length ? z : null;
}
/* A piece's room is clear when it's inside the room, off every footprint but seats' and the piece's own (a chair may stand in it),
   and off the radiators. A door's swing may cross it: both are ways to walk. */
function furnishClear(ctx, ents, self, rect) {
  if (!furnishInside(ctx.r, rect)) return false;
  for (const e of ents) if (e !== self && e.solid && !e.seat && furnishMeet(rect, e.box)) return false;
  for (const b of ctx.heat) if (furnishMeet(rect, b)) return false;
  return true;
}
function furnishZonesOk(ctx, ents, e) {
  const z = e.zones;
  return !z || (z.all.every(b => furnishClear(ctx, ents, e, b)) && z.sides.filter(b => furnishClear(ctx, ents, e, b)).length >= z.need);
}
const furnishTouches = (b, z) => z.all.some(x => furnishMeet(b, x)) || z.sides.some(x => furnishMeet(b, x));
/* Whether a new entry c can join a layout: inside the room and no taller than it; off the other footprints (rugs aside), the doors'
   swings, the radiators and the floor windows; in front of a window only as mayFront allows; its own room clear; and the room of
   every piece that had it still clear (a chair may stand in it). */
function furnishOk(ctx, ents, c) {
  const b = c.box;
  if (!furnishInside(ctx.r, b) || c.it.p.h > ctx.r.h + FIT_E) return false;
  if (c.solid) {
    for (const f of ctx.fixed) if (furnishMeet(b, f)) return false;
    for (const e of ents) if (e.solid && furnishMeet(b, e.box)) return false;
    for (const w of ctx.wins) if (furnishMeet({ ...b, y0: 0 }, w.strip) && !clearsWindow(c.it, ctx.r, w.o)) return false;
  }
  else if (c.it.p.kind === 'rug') { for (const f of ctx.fixed) if (furnishMeet(b, f)) return false; }      // a door would catch on it
  if (!c.zones && !c.solid) return true;
  const all = [...ents, c];
  if (!furnishZonesOk(ctx, all, c)) return false;
  if (c.solid && !c.seat) for (const e of ents) if (e.guard && e.zones && furnishTouches(b, e.zones) && !furnishZonesOk(ctx, all, e)) return false;
  return true;
}

/* ---------- A way to everything ----------
   Whether a way WALKWAY wide leads from the first way in to each target. The floor as a walker that wide sees it: every solid box
   grown by half the walkway and the walls brought in by as much (less a millimetre, so a gap of exactly the walkway passes), cut
   into the cells their edges make, each cell wholly free or wholly blocked, then filled from the cells next to the first way in.
   starts: the ways in ({ key, rect }: a door's swing); targets: { key, rects }, reached when the walker can come right up to one of
   them, its edge touching it (an armchair behind a coffee table is got into from the end of the gap in front of it, as a sofa is).
   Exact for boxes square to the walls. Returns the keys not reached: the other ways in among them. Plain numbers in and out. */
function reachCheck(r, solids, starts, targets) {
  if (!starts.length) return [];
  const g = WALKWAY / 2 - 0.001, gt = WALKWAY / 2 + 0.001, W = r.w / 2 - g, L = r.l / 2 - g, rest = [...starts.slice(1).map(s => ({ key: s.key, rects: [s.rect] })), ...targets];
  if (W <= 0 || L <= 0) return rest.map(t => t.key);
  const grow = (b, d = g) => ({ x0: b.x0 - d, x1: b.x1 + d, z0: b.z0 - d, z1: b.z1 + d }), grown = solids.map(b => grow(b));
  const cuts = (lo, hi, vs) => [lo, hi, ...vs.filter(v => v > lo && v < hi)].sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 1e-9);
  const xs = cuts(-W, W, grown.flatMap(b => [b.x0, b.x1])), zs = cuts(-L, L, grown.flatMap(b => [b.z0, b.z1])), nx = xs.length - 1, nz = zs.length - 1;
  const free = new Uint8Array(nx * nz), seen = new Uint8Array(nx * nz);
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
    free[i * nz + j] = grown.some(b => cx > b.x0 && cx < b.x1 && cz > b.z0 && cz < b.z1) ? 0 : 1;
  }
  const cells = (b) => {
    const out = [];
    for (let i = 0; i < nx; i++) {
      if (!(xs[i] < b.x1 - 1e-9 && b.x0 < xs[i + 1] - 1e-9)) continue;
      for (let j = 0; j < nz; j++) if (free[i * nz + j] && zs[j] < b.z1 - 1e-9 && b.z0 < zs[j + 1] - 1e-9) out.push(i * nz + j);
    }
    return out;
  };
  const queue = cells(grow(starts[0].rect));
  for (const c of queue) seen[c] = 1;
  while (queue.length) {
    const c = queue.pop(), i = Math.floor(c / nz), j = c % nz;
    for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) {
      const k = a * nz + b;
      if (a >= 0 && b >= 0 && a < nx && b < nz && free[k] && !seen[k]) { seen[k] = 1; queue.push(k); }
    }
  }
  return rest.filter(t => !t.rects.some(b => cells(grow(b, gt)).some(c => seen[c]))).map(t => t.key);
}
/* A layout's ways: each piece that had its room must be reached, and every door, from the first; in a bedroom the window too (AD M
   2.25 a), which counts against a layout but doesn't rule it out: a desk under a window is the person's call. What couldn't be
   reached before anything new went in (ctx.skip) isn't the layout's doing. */
const furnishStops = (e) => e.solid && !e.seat && e.box.y0 < HEADROOM - FIT_E;
function furnishReach(ctx, ents) {
  const bed = ents.some(e => ['bed', 'cot', 'day-bed'].includes(e.role));
  const targets = [...ents.filter(e => e.guard && e.zones).map(e => ({ key: e.key, rects: [...e.zones.all, ...e.zones.sides] })), ...(bed ? furnishWinTargets(ctx, ents) : [])];
  const miss = reachCheck(ctx.r, [...ents.filter(furnishStops).map(e => e.box), ...ctx.heat], ctx.starts, targets).filter(k => !ctx.skip.has(k));
  return { ok: !miss.some(k => !k.startsWith('win:')), win: miss.filter(k => k.startsWith('win:')), miss };
}
/* Where a window is reached from: the strip in front of it, or the front of anything lower than its sill standing there (mayFront
   let it): you reach over a chest to open the window above it. */
function furnishWinTargets(ctx, ents) {
  return ctx.wins.map((w, i) => ({ key: `win:${i}`, rects: [w.strip, ...ents.filter(e => e.solid && !e.box.y0 && furnishMeet(e.box, w.strip) && mayFront(e.it.p, w.o)).map(e => {
    const v = toWall(ctx.r, w.o.wall, e.box);
    return fromWall(ctx.r, w.o.wall, v.u0, v.u1, v.t1, v.t1 + FURNISH_STEP);
  })] }));
}

/* ---------- Where a piece can go ---------- */
/* The room's fixed parts: what nothing may stand on (the ways' swings, the radiators, the floor windows: blockersOf's), the radiators
   (a piece's room can't be over one either), the windows with the strip in front of each (mayFront decides what stands there), the
   ways in, and the walls with a door. avoid: the walls earlier ideas put each role on, for this one to differ. */
function furnishCtx(h, r, opts = {}) {
  const ops = roomOpenings(h, r), ways = ops.filter(isWay);
  const wins = ops.filter(o => o.kind === 'window' && !isWay(o)).map(o => ({ o, strip: fromWall(r, o.wall, o.off, o.off + o.w, 0, FURNISH_STEP) }));
  return { h, r, fixed: ops.filter(o => o.kind !== 'window' || isWay(o)).map(o => openingRect(r, o)), heat: ops.filter(o => o.kind === 'radiator').map(o => openingRect(r, o)),
    wins, winTargets: wins.map((w, i) => ({ key: `win:${i}`, rects: [w.strip] })), starts: ways.map((o, i) => ({ key: `way:${i}`, rect: openingRect(r, o) })),
    doorWalls: new Set(ways.map(o => o.wall)), avoid: opts.avoid || [], skip: new Set() };
}
/* The walls a wall class names: the long or short pair, those with a window, those without, those opposite a door. */
function furnishWallClass(ctx, cls) {
  const r = ctx.r, long = r.w >= r.l ? ['back', 'front'] : ['left', 'right'], opp = { back: 'front', front: 'back', left: 'right', right: 'left' };
  const win = new Set(ctx.wins.map(w => w.o.wall));
  if (cls === 'long') return new Set(long);
  if (cls === 'short') return new Set(WALL_IDS.filter(w => !long.includes(w)));
  if (cls === 'window') return win;
  if (cls === 'no-window') return new Set(WALL_IDS.filter(w => !win.has(w)));
  if (cls === 'opposite-door') return new Set([...ctx.doorWalls].map(w => opp[w]));
  return new Set();
}
/* A piece at a place: with its back to `wall` u0 along it and t0 out from it, turned rot, as an entry. */
function furnishAt(ctx, sl, p, wall, u0, t0, rot) {
  const b = fromWall(ctx.r, wall, u0, u0 + p.w, t0, t0 + p.d), mm = (v) => Math.round(v * 1000) / 1000;
  return furnishEntry(ctx.r, { x: mm((b.x0 + b.x1) / 2), z: mm((b.z0 + b.z1) / 2), rot, p }, sl.role, { key: `s:${sl.s}`, slot: sl.s, pi: sl.pi, guard: true, made: sl.made });
}
/* Where along a wall a piece w wide and d deep is tried: from one end to the other in 5 cm steps, at both ends and the middle, flush
   with what stands along it within its depth, beside each window and centred under it. */
function furnishSteps(ctx, ents, wall, w, d) {
  const len = frameLen(ctx.r, wall), top = len - w;
  if (top < -FIT_E) return [];
  const us = [0, top, top / 2];
  for (let u = FURNISH_STEP; u < top; u += FURNISH_STEP) us.push(u);
  for (const b of [...ents.filter(e => e.solid).map(e => e.box), ...ctx.fixed]) {
    const v = toWall(ctx.r, wall, b);
    if (v.t0 < d - FIT_E && v.t1 > FIT_E) us.push(v.u1, v.u0 - w);
  }
  for (const x of ctx.wins) if (x.o.wall === wall) us.push(x.o.off - w, x.o.off + x.o.w, x.o.off + (x.o.w - w) / 2);
  return [...new Set(us.map(u => Math.round(Math.min(Math.max(0, top), Math.max(0, u)) * 1000) / 1000))].sort((a, b) => a - b);
}
/* How good a place is, for the search to rank layouts that place as many: on a wall the piece is asked for (+2), centred on its wall
   (beds, sofas, TV benches, tables: down to −2 at an end), in a corner (wardrobes, bookcases, lamps, plants: +1), flush with what's
   beside it (+0.3), a double bed with both sides free (+1.5, AD M's main bedroom) on a wall with no door (+0.5), a piece Kobo makes
   as wide as it can be (+0.5 a metre), near what it stands near (FURNISH_NEAR: +1 on a wall beside its wall, −0.5 a metre from
   the middle of the room in front of it), on a wall with less already against it (down to −1 on one that's full), and a role on
   the wall an earlier idea put it on (−2). Kobo's own weights. */
function furnishScore(ctx, ents, sl, c) {
  const fr = c.fr, len = frameLen(ctx.r, fr.wall), mid = (fr.u0 + fr.u1) / 2;
  let s = 0;
  if (sl.prefer && sl.prefer.has(fr.wall)) s += 2;
  if (!sl.rel && FURNISH_CENTRED.has(sl.role)) s -= 4 * Math.abs(mid - len / 2) / len;
  if (!sl.rel && FURNISH_CORNER.has(sl.role) && (fr.u0 < 0.01 || fr.u1 > len - 0.01)) s += 1;
  if (!sl.rel && !FURNISH_CENTRED.has(sl.role) && ents.some(e => e.solid && e.fr.wall === fr.wall && e.fr.t0 < 0.01 && (Math.abs(e.fr.u1 - fr.u0) < 0.002 || Math.abs(e.fr.u0 - fr.u1) < 0.002))) s += 0.3;
  if (sl.role === 'bed' && c.zones && furnishDouble(c.it.p) && c.zones.sides.filter(b => furnishClear(ctx, [...ents, c], c, b)).length === 2) s += 1.5;
  if (sl.role === 'bed' && !ctx.doorWalls.has(fr.wall)) s += 0.5;
  if (sl.made) s += 0.5 * c.it.p.w;
  const near = FURNISH_NEAR[sl.role] && ents.find(e => FURNISH_NEAR[sl.role].includes(e.role));
  if (near) {
    const opp = { back: 'front', front: 'back', left: 'right', right: 'left' }, z = near.zones && near.zones.all[0] ? near.zones.all[0] : near.box;
    if (fr.wall !== near.fr.wall && fr.wall !== opp[near.fr.wall]) s += 1;
    s -= 0.5 * Math.hypot((c.box.x0 + c.box.x1) / 2 - (z.x0 + z.x1) / 2, (c.box.z0 + c.box.z1) / 2 - (z.z0 + z.z1) / 2);
  }
  if (!sl.rel && c.solid) s -= ents.filter(e => e.solid && e.fr.wall === fr.wall && e.fr.t0 < 0.01).reduce((t, e) => t + (e.fr.u1 - e.fr.u0), 0) / len;
  if (ctx.avoid.some(a => a.role === sl.role && a.wall === fr.wall)) s -= 2;
  return s;
}
/* A piece in front of another (anc): a seat up against it, turned to it (sl.spread: where among the seats there), anything else centred
   on it, as far out as it needs clear in front. */
function furnishFront(ctx, sl, p, anc) {
  const fa = anc.fr, rot = ROT_WALL.indexOf(fa.wall);
  if (!FURNISH_SEATS.has(sl.role)) return furnishAt(ctx, sl, p, fa.wall, (fa.u0 + fa.u1 - p.w) / 2, fa.t1 + ((clearFor(anc.role, anc.it.p) || {}).front || 0), rot);
  const [k, n] = sl.spread || [0, 1], c = fa.u0 + (fa.u1 - fa.u0) * (k + 0.5) / n;
  return furnishAt(ctx, sl, p, fa.wall, c - p.w / 2, fa.t1, (rot + 2) % 4);
}
/* The entry a piece goes with in a layout: a new piece's (its first, by its slot) or one kept (by its item's id). */
function furnishAnchor(ents, sl) {
  if (!sl.rel) return null;
  return ents.find(e => (sl.rel.slot !== undefined ? e.slot === sl.rel.slot : e.it.id === sl.rel.item)) || null;
}
/* Where a piece stood that another takes the place of: the wall its back was to, how far out from it, and what of it the new one
   keeps: the end that was in a corner or against another piece, else its middle (a bed, a sofa, a table or a TV bench keeps its middle
   unless it was in a corner: what goes with it is centred on it). e: its entry; others: the entries it stood among. */
function furnishStood(ctx, e, others) {
  const { wall, u0, u1, t0, t1 } = e.fr, len = frameLen(ctx.r, wall), near = (a, b) => Math.abs(a - b) < 0.015;
  const beside = FURNISH_CENTRED.has(e.role) ? [] : others.filter(o => o.solid && o !== e).map(o => toWall(ctx.r, wall, o.box)).filter(v => v.t0 < t1 && v.t1 > t0);
  const end = near(u0, 0) ? 'left' : near(u1, len) ? 'right' : beside.some(v => near(v.u1, u0)) ? 'left' : beside.some(v => near(v.u0, u1)) ? 'right' : 'middle';
  return { wall, end, u0, u1, t0: t0 < 0.05 ? 0 : t0, rot: e.it.rot % 4, x: e.it.x, z: e.it.z, wide: e.it.p.w >= e.it.p.d };
}
/* A piece where the old one stood (furnishStood), or slid along from there in 5 cm steps, the nearest first, up to FURNISH_NEARBY: the
   first three that can join the layout, each with how far it is (off). A rug keeps the old one's middle and the way it lay. */
const FURNISH_NEARBY = 0.6;
function furnishThere(ctx, ents, sl, p, was) {
  const out = [], mark = (c, off) => { if (out.length < 3 && furnishOk(ctx, ents, c)) out.push(Object.assign(c, { was: true, off })); };
  if (sl.role === 'rug') {
    const it = { x: was.x, z: was.z, rot: (p.w >= p.d) === was.wide ? was.rot : (was.rot + 1) % 4, p }, at = clampItem(ctx.r, it);
    mark(furnishEntry(ctx.r, { ...it, ...at }, sl.role, { key: `s:${sl.s}`, slot: sl.s, pi: sl.pi, guard: true, under: null }), Math.hypot(at.x - was.x, at.z - was.z));
    return out;
  }
  const top = frameLen(ctx.r, was.wall) - p.w, u = was.end === 'left' ? was.u0 : was.end === 'right' ? was.u1 - p.w : (was.u0 + was.u1 - p.w) / 2;
  if (top < -FIT_E) return out;
  for (let i = 0; i <= 2 * FURNISH_NEARBY / FURNISH_STEP && out.length < 3; i++) {
    const at = Math.min(Math.max(0, top), Math.max(0, u + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * FURNISH_STEP)), off = Math.abs(at - u);
    if (off <= FURNISH_NEARBY && !out.some(c => Math.abs(c.off - off) < 1e-9 && Math.abs(c.fr.u0 - at) < 1e-6)) mark(furnishAt(ctx, sl, p, was.wall, at, was.t0, was.rot), off);
  }
  return out;
}
/* The places a piece can go in a layout, best first, each its entry with its score. Where the piece it takes the place of stood (was:
   +10, less how far it is, more than every other weight together, so it goes elsewhere only when it can't stand there or something
   else would be left out); beside, in front of or facing what it goes with; a rug in the middle of what it goes under (the coffee
   table, else the sofa's front, else the bed, else the room); anything else against a wall (the one asked for, else any), at most
   three places a product and wall, 25 cm apart at least. */
function furnishPlaces(ctx, ents, sl) {
  const r = ctx.r, out = [], anc = furnishAnchor(ents, sl), opp = { back: 'front', front: 'back', left: 'right', right: 'left' };
  const add = (c) => { if (furnishOk(ctx, ents, c)) { c.score = furnishScore(ctx, ents, sl, c) + (c.score || 0); out.push(c); } };
  for (const p of sl.cands) {
    if (sl.was) for (const c of furnishThere(ctx, ents, sl, p, sl.was)) { c.score = furnishScore(ctx, ents, sl, c) + 10 - c.off; out.push(c); }
    if (sl.role === 'rug') {
      // under the coffee table, else in front of the sofa, else under the bed's foot two-thirds, else in the middle of the room; its
      // long side along the wall what it's under stands against (along the room with nothing); moved up to 40 cm off a door's swing
      const on = ents.find(e => e.role === 'coffee-table') || ents.find(e => ['sofa', 'sofa-bed'].includes(e.role)) || ents.find(e => e.role === 'bed');
      const along = on ? ['back', 'front'].includes(on.fr.wall) : r.w >= r.l, rot = (p.w >= p.d) === along ? 0 : 1;
      let cx = 0, cz = 0;
      if (on) {
        const fr = on.fr, b = on.role === 'bed' ? fromWall(r, fr.wall, fr.u0, fr.u1, fr.t0 + (fr.t1 - fr.t0) * 2 / 3, fr.t0 + (fr.t1 - fr.t0) * 2 / 3)
          : on.role !== 'coffee-table' && on.zones ? on.zones.all[0] : on.box;
        cx = (b.x0 + b.x1) / 2; cz = (b.z0 + b.z1) / 2;
      }
      for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
        const it = { x: cx + i / 10, z: cz + j / 10, rot, p };
        Object.assign(it, clampItem(r, it));
        const c = furnishEntry(r, it, sl.role, { key: `s:${sl.s}`, slot: sl.s, pi: sl.pi, guard: true, under: on ? on.role : null });
        c.score = -Math.hypot(it.x - cx, it.z - cz);
        add(c);
      }
      continue;
    }
    if (anc && sl.rel.kind === 'beside') {
      const fa = anc.fr, rot = ROT_WALL.indexOf(fa.wall);
      for (const side of sl.side === undefined ? [0, 1] : [sl.side]) add(furnishAt(ctx, sl, p, fa.wall, side ? fa.u1 : fa.u0 - p.w, fa.t0, rot));
      continue;
    }
    if (anc && sl.rel.kind === 'front') { add(furnishFront(ctx, sl, p, anc)); continue; }
    if (anc && sl.rel.kind === 'facing') {
      const wall = opp[anc.fr.wall], b = anc.box, at = toWall(r, wall, { x0: (b.x0 + b.x1) / 2, x1: (b.x0 + b.x1) / 2, z0: (b.z0 + b.z1) / 2, z1: (b.z0 + b.z1) / 2 }).u0;
      for (let i = 0; i <= 20; i++) {
        const shift = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * FURNISH_STEP, c = furnishAt(ctx, sl, p, wall, at - p.w / 2 + shift, 0, ROT_WALL.indexOf(wall));
        c.score = -Math.abs(shift);
        add(c);
      }
      continue;
    }
    if (sl.rel) continue;                                           // what it goes with isn't in this layout
    const found = [];
    for (const wall of sl.walls) for (const u0 of furnishSteps(ctx, ents, wall, p.w, p.d)) {
      const c = furnishAt(ctx, sl, p, wall, u0, 0, ROT_WALL.indexOf(wall));
      if (furnishOk(ctx, ents, c)) { c.score = furnishScore(ctx, ents, sl, c); found.push(c); }
    }
    for (const wall of sl.walls) {
      const kept = [];
      for (const c of found.filter(x => x.fr.wall === wall).sort((a, b) => b.score - a.score)) {
        if (kept.length >= 3) break;
        if (kept.every(k => Math.abs(k.fr.u0 - c.fr.u0) >= 0.25)) kept.push(c);
      }
      out.push(...kept);
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

/* ---------- Furnishing a room ----------
   pieces: what the model asked for, cleaned (askClean): each { role, size?, count?, sleeps?, wall? (a wall's id, hard, or a class of
   FURNISH_WALLS, preferred), rel? ({ kind: beside | front | facing, piece: its index in pieces, or item: a kept piece's id }), make?,
   colour?, maxPrice? }. opts: keep ('all': what's there stays, but the pieces of a role asked for, which the new ones replace;
   'none': only what's locked and the spaces stay), shares (each piece's share of a budget to spend, € by its index), caps (the most a piece
   may cost, by its index: the budget's swaps), avoid (earlier ideas' walls), inPlace (a new piece goes where the one it replaces stood,
   when it can: one look asked for, not several ideas). A locked piece of a role asked for counts as one of it.
   Returns the room's items after (the ones kept, then the new), what was placed (each its piece's index, role, product, wall,
   item, made, how), what wasn't and why (`with`: what it goes with isn't there; `none`: nothing in the catalogue is it; `other`:
   nothing but the piece it would replace is; `tall`: all of it is taller than the room; `room`: it fits
   nowhere, with the longest free stretch and what the smallest needs; `way`: every place it fits closes a way; `others`: placing it
   left no room for the rest), what was taken out, and checks (a double bed with one side free; a bedroom's window that can't be
   reached). Doesn't change h or r. */
function furnishRoom(h, r, pieces, pool, opts = {}) {
  const ctx = furnishCtx(h, r, opts), keepAll = opts.keep !== 'none', asked = new Set(pieces.map(pc => pc.role));
  const kept = [], removed = [];
  for (const it of r.items) {
    const role = it.p.kind === SPACE_KIND ? null : pieceRole(it.p);
    if (it.locked || it.p.kind === SPACE_KIND || (keepAll && (!asked.has(role) || hangsAt(it.p)))) kept.push(it); else removed.push(it);
  }
  const base = furnishBase(ctx, kept);
  const olds = opts.inPlace && keepAll ? removed.map(it => furnishEntry(r, it, pieceRole(it.p) || it.p.kind)) : [];
  const slots = furnishSlots(ctx, pieces, base, pool, opts, olds.map(e => ({ role: e.role, p: e.it.p, was: furnishStood(ctx, e, [...base, ...olds]) }))), missAt = (st, s, why) => ({ ...st, miss: [...st.miss, { s, why }] });
  let beam = [{ ents: base, pts: 0, win: [], n: 0, miss: [] }];
  for (const sl of slots) {
    if (!sl.cands.length) { beam = beam.map(st => missAt(st, sl.s, sl.none || 'none')); continue; }
    const next = [];
    for (const st of beam) {
      if (sl.rel && !furnishAnchor(st.ents, sl)) { next.push(missAt(st, sl.s, 'with')); continue; }
      // the best places that leave every way open, a few from each wall, then ranked with a window closed off counting against one
      // (−1, as in furnishBest), so that places which close one don't crowd out those that don't
      const places = furnishPlaces(ctx, st.ents, sl), ok = [], per = {};
      let blocked = 0;
      for (const c of places) {
        if (ok.length >= 3 * FURNISH_KIDS || blocked > 3 * FURNISH_KIDS) break;
        if ((per[c.fr.wall] || 0) >= FURNISH_KIDS) continue;
        const ents = [...st.ents, c], reach = furnishReach(ctx, ents);
        if (!reach.ok) { blocked++; continue; }
        per[c.fr.wall] = (per[c.fr.wall] || 0) + 1;
        ok.push({ ents, c, win: reach.win });
      }
      ok.sort((x, y) => (y.c.score - y.win.length) - (x.c.score - x.win.length));
      for (const x of ok.slice(0, FURNISH_KIDS)) next.push({ ents: x.ents, pts: st.pts + x.c.score, win: x.win, n: st.n + 1, miss: st.miss });
      next.push(missAt(st, sl.s, !places.length ? 'room' : ok.length ? 'others' : 'way'));
    }
    beam = furnishBest(next);
  }
  const best = beam[0], placed = best.ents.filter(e => e.slot !== undefined);
  // a piece taken out for its role stays when nothing new of that role went in, unless it would now stand on what did, close a
  // new piece's room or the way to one (with keep 'none' the room was to be cleared, so it goes)
  const ents = [...best.ents], back = [];
  for (const it of keepAll ? removed : []) {
    const e = furnishEntry(r, it, pieceRole(it.p) || it.p.kind, { key: `i:${it.id}` });
    if (placed.some(x => x.role === e.role)) continue;
    if (e.solid && ents.some(o => o.solid && furnishMeet(e.box, o.box))) continue;
    if (e.solid && ents.some(o => o.slot !== undefined && o.zones && furnishTouches(e.box, o.zones) && !furnishZonesOk(ctx, [...ents, e], o))) continue;
    if (!furnishReach(ctx, [...ents, e]).ok) continue;
    ents.push(e); back.push(it);
  }
  const gone = removed.filter(it => !back.includes(it));
  const items = [...kept, ...back, ...placed.map(e => ({ id: newId('i'), x: e.it.x, z: e.it.z, rot: e.it.rot, p: cleanProduct(e.it.p) }))], nk = kept.length + back.length;
  return { items, removed: gone, kept: nk,
    placed: placed.map((e, i) => ({ pi: e.pi, role: e.role, p: e.it.p, wall: e.fr.wall, made: !!e.made, item: items[nk + i], how: furnishHow(slots, e) })),
    missed: best.miss.map(m => furnishWhy(ctx, items, slots.find(x => x.s === m.s), m.why)),
    checks: furnishChecks(ctx, best) };
}
/* What stays in a room, as the entries a layout starts from: each with whether it had the room it needs (guard: then it must keep it),
   and, in ctx.skip, what couldn't be reached before anything new went in (a bedroom's window counts from when there's a bed). */
function furnishBase(ctx, kept) {
  const r = ctx.r, base = kept.map(it => furnishEntry(r, it, pieceRole(it.p) || it.p.kind, { key: `i:${it.id}` }));
  for (const e of base) e.guard = furnishZonesOk(ctx, base, e);
  ctx.skip = new Set(reachCheck(r, [...base.filter(furnishStops).map(e => e.box), ...ctx.heat], ctx.starts,
    [...base.filter(e => e.guard && e.zones).map(e => ({ key: e.key, rects: [...e.zones.all, ...e.zones.sides] })), ...furnishWinTargets(ctx, base)]));
  if (!base.some(e => ['bed', 'cot', 'day-bed'].includes(e.role))) for (const t of ctx.winTargets) ctx.skip.delete(t.key);
  return base;
}
/* Where a placed piece went, for the chat to say: where the one it replaced stood ({ kind: 'was' }, with its wall when it's against
   one; moved: it had no room there, so it's somewhere else), beside, in front of or facing what it goes with ({ kind, role }), a rug under what it's under ({ kind: 'under', role }: null,
   the middle of the room), else against its wall ({ kind: 'wall', wall }). */
function furnishHow(slots, e) {
  const sl = slots.find(x => x.s === e.slot);
  if (e.was) return { kind: 'was', ...(e.role !== 'rug' && e.fr.t0 < 0.05 ? { wall: e.fr.wall } : {}) };
  const moved = sl && sl.was ? { moved: true } : {};
  if (sl && sl.rel) return { kind: sl.rel.kind, role: sl.withRole, ...moved };
  if (e.role === 'rug') return { kind: 'under', role: e.under || null, ...moved };
  return { kind: 'wall', wall: e.fr.wall, ...moved };
}
/* The layouts kept for the next piece: the most placed first, then the best scored (a window not reached in a bedroom: −1), the same
   layout once. */
function furnishBest(list) {
  const seen = new Set(), out = [];
  const key = (st) => st.ents.filter(e => e.slot !== undefined).map(e => `${e.slot}:${e.it.p.ref || e.it.p.id}:${e.it.p.w}:${e.it.x}:${e.it.z}:${e.it.rot}`).join('|');
  for (const st of list.map((st, i) => ({ st, i })).sort((a, b) => b.st.n - a.st.n || (b.st.pts - b.st.win.length) - (a.st.pts - a.st.win.length) || a.i - b.i).map(x => x.st)) {
    const k = key(st);
    if (seen.has(k)) continue;
    seen.add(k); out.push(st);
    if (out.length >= FURNISH_BEAM) break;
  }
  return out;
}
/* Each piece's slots, one for each of it, in the order they're placed (FURNISH_ORDER, then as asked; what goes with a piece straight
   after it, before the next piece can take the room it needs: the bedside tables after the bed, not after the desk): its relation (the model's, else FURNISH_WITH's), which side of what it's beside (two: one each side), where among the seats
   at a table, the walls it may stand against and those it prefers, and the products it may be (made, when Kobo makes it).
   olds: the pieces taken out ({ role, p, was: where it stood }), one each for the new ones of that role: not for one the model sends
   to another wall or beside something, nor for one that goes with another new piece (new bedside tables go beside the new bed). As
   many new ones as old, or fewer, take their place: never the same product again, and "small" is smaller than the one there, "large"
   bigger (none: the old one stays, and Kobo says why). */
function furnishSlots(ctx, pieces, base, pool, opts, olds = []) {
  const taken = new Set(), stood = (role, ok) => { const o = olds.find(x => x.role === role && !taken.has(x) && ok(x.was.wall)); if (o) taken.add(o); return o ? { was: o.was } : {}; };
  const slots = [], group = (role) => { const i = FURNISH_ORDER.findIndex(g => g.includes(role)); return i < 0 ? 2 : i; };
  pieces.forEach((pc, pi) => {
    let rel = null;
    if (pc.rel && pc.rel.piece !== undefined && pieces[pc.rel.piece] && pc.rel.piece !== pi) rel = { kind: pc.rel.kind, piece: pc.rel.piece };
    else if (pc.rel && pc.rel.item && base.some(e => e.it.id === pc.rel.item)) rel = { kind: pc.rel.kind, item: pc.rel.item };
    else if (FURNISH_WITH[pc.role]) {
      const [kind, roles] = FURNISH_WITH[pc.role], j = pieces.findIndex((q, k) => k !== pi && roles.includes(q.role)), e = base.find(x => roles.includes(x.role));
      rel = j >= 0 ? { kind, piece: j } : e ? { kind, item: e.it.id } : null;
    }
    const to = rel && rel.piece !== undefined ? pieces[rel.piece] : null, toKept = rel && rel.item ? base.find(e => e.it.id === rel.item) : null;
    const withRole = to ? to.role : toKept ? toKept.role : null;
    const double = to ? to.role === 'bed' && to.sleeps > 1 : toKept ? toKept.role === 'bed' && furnishDouble(toKept.it.p) : false;
    const locked = base.filter(e => e.it.locked && e.role === pc.role).length;
    const n = Math.max(0, (pc.count || (pc.role === 'bedside' && rel && rel.kind === 'beside' && double ? 2 : 1)) - locked);
    const made = !!pc.make && !!FURNISH_MAKE[pc.role];
    const share = opts.shares ? opts.shares[pi] : null, spends = share !== null && share !== undefined;
    const had = made ? [] : olds.filter(o => o.role === pc.role).map(o => o.p), swap = n > 0 && had.length >= n;
    const other = (ps) => (!swap ? ps : ps.filter(p => had.every(o => furnishId(o) !== furnishId(p) && (pc.size === 'small' ? furnishLess(p, o) : pc.size !== 'large' || furnishLess(o, p)))));
    const all = made ? furnishMadeList(pool, pc.role, ctx.r, ctx.wins) : furnishList(pool, pc, ctx.r, share), list = other(all);
    const none = list.length ? null : all.length ? 'other' : !made && furnishList(pool, pc, { h: Infinity }).length ? 'tall' : 'none';
    const cap = opts.caps && opts.caps[pi] !== undefined ? opts.caps[pi] : undefined;
    const cands = made ? list : spends ? furnishSpendPick(list, other(furnishList(pool, pc, ctx.r)), cap) : furnishPick(list, cap);
    const hard = WALL_IDS.includes(pc.wall), prefer = !hard && FURNISH_WALLS.includes(pc.wall) ? furnishWallClass(ctx, pc.wall) : null;
    const stays = !pc.rel && !(rel && rel.piece !== undefined);
    for (let k = 0; k < n; k++) slots.push({ pi, k, role: pc.role, rel, withRole, made, none, cands, walls: hard ? [pc.wall] : WALL_IDS, prefer, list, pc,
      ...(stays ? stood(pc.role, w => (hard ? w === pc.wall : !prefer || prefer.has(w))) : {}),
      ...(rel && rel.kind === 'beside' && n > 1 && k < 2 ? { side: k } : {}), ...(rel && rel.kind === 'front' && FURNISH_SEATS.has(pc.role) ? { spread: [k, n] } : {}) });
  });
  slots.sort((a, b) => group(a.role) - group(b.role) || a.pi - b.pi || a.k - b.k);
  const done = new Set(), ordered = [], waits = (sl) => sl.rel && sl.rel.piece !== undefined && slots.some(x => x.pi === sl.rel.piece && !done.has(x));
  const add = (sl) => {
    ordered.push(sl); done.add(sl);
    if (!slots.some(x => !done.has(x) && x.pi === sl.pi)) for (const t of slots) if (!done.has(t) && t.rel && t.rel.piece === sl.pi && !waits(t)) add(t);
  };
  for (const sl of slots) if (!done.has(sl) && !waits(sl)) add(sl);
  for (const sl of slots) if (!done.has(sl)) add(sl);                 // two pieces each going with the other: as they came
  slots.splice(0, slots.length, ...ordered);
  slots.forEach((sl, s) => { sl.s = s; });
  // a piece goes with the first of another, or with the locked piece that stands for it (none of it is placed: 'with')
  for (const sl of slots) {
    if (!sl.rel || sl.rel.piece === undefined) continue;
    const to = slots.find(x => x.pi === sl.rel.piece && x.k === 0), lock = base.find(e => e.it.locked && e.role === pieces[sl.rel.piece].role);
    sl.rel = to ? { kind: sl.rel.kind, slot: to.s } : lock ? { kind: sl.rel.kind, item: lock.it.id } : { kind: sl.rel.kind, slot: -1 };
  }
  return slots;
}
/* Why a piece wasn't placed, with Kobo's numbers when it fits nowhere: the longest stretch of wall left free deep enough for the
   smallest product it may be, with the room in front it needs (null when none is), and that product's size. */
function furnishWhy(ctx, items, sl, why) {
  const out = { pi: sl.pi, role: sl.role, why, ...(sl.rel ? { rel: sl.rel.kind, withRole: sl.withRole } : {}) };
  if (why !== 'room' && why !== 'others') return out;
  const p = sl.cands.reduce((m, q) => (!m || q.w * q.d < m.w * m.d ? q : m), null);
  if (!p) return out;
  const front = (clearFor(sl.role, p) || {}).front || 0;
  if (sl.rel || sl.role === 'rug') return { ...out, need: { w: p.w, d: p.d, h: p.h }, front };
  const runs = sl.walls.flatMap(w => freeRuns(ctx.h, ctx.r, w, { items, from: itemUp({ p }, ctx.r) })).filter(x => x.dMax >= p.d + front - FIT_E && x.hMax >= p.h - FIT_E);
  return { ...out, need: { w: p.w, d: p.d, h: p.h }, front, longest: runs.length ? Math.max(...runs.map(x => x.u1 - x.u0)) : null };
}
/* What the layout leaves the person to know: a double bed with only one side to get in by (AD M asks for both in the main bedroom),
   and a bedroom's window with no way to it. */
function furnishChecks(ctx, st) {
  const out = [];
  for (const e of st.ents) {
    if (e.slot === undefined || e.role !== 'bed' || !e.zones || !furnishDouble(e.it.p)) continue;
    if (e.zones.sides.filter(b => furnishClear(ctx, st.ents, e, b)).length < 2) out.push({ code: 'bed-side', pi: e.pi });
  }
  for (const k of st.win) out.push({ code: 'window', o: ctx.wins[Number(k.slice(4))].o });
  return out;
}

/* ---------- A look's rooms, and the budget ----------
   specs: [{ room: a room's id, keep, pieces }]. A budget is a ceiling: the pieces are the ones Kobo picks with none. Only when the
   person's words say to spend it (opts.spend: "about €900", "spend €900"; the owner, 14 December 2026: their words decide) does
   each piece aim at its share of it: the middle price of what it may be, against the others' (a piece Kobo makes has no price, and
   no share). Either way, over the budget, the dearest piece placed is swapped for a cheaper one that still places, and the room
   furnished again, at most FURNISH_SWAPS times. Returns each room's furnishRoom, the total of what has a price, and by how much
   it's over (0 when it isn't, or there's no budget). opts.inPlace: as furnishRoom's. */
function furnishLook(h, specs, pool, opts = {}) {
  const rooms = specs.map(sp => h.rooms.find(r => r.id === sp.room) || null), budget = opts.budget || null, spend = !!(budget && opts.spend);
  const shares = specs.map(() => ({}));
  if (spend) {
    const mids = specs.map((sp, si) => sp.pieces.map(pc => {
      if (pc.make && FURNISH_MAKE[pc.role]) return 0;
      const prices = furnishList(pool, pc, rooms[si] || { h: Infinity }).map(p => p.price).filter(v => typeof v === 'number').sort((a, b) => a - b);
      return prices.length ? prices[Math.floor(prices.length / 2)] * (pc.count || 1) : 0;
    }));
    const all = mids.flat().reduce((t, v) => t + v, 0);
    mids.forEach((m, si) => m.forEach((v, pi) => { if (v && all) shares[si][pi] = budget * v / all / (specs[si].pieces[pi].count || 1); }));
  }
  const caps = specs.map(() => ({}));
  const run = (si) => furnishRoom(h, rooms[si], specs[si].pieces, pool, { keep: specs[si].keep, shares: spend ? shares[si] : null, caps: caps[si], avoid: (opts.avoid || {})[specs[si].room] || [], inPlace: opts.inPlace });
  const cost = (res) => res.placed.reduce((t, x) => t + (typeof x.p.price === 'number' ? x.p.price : 0), 0);
  const res = specs.map((sp, si) => (rooms[si] ? run(si) : null));
  const total = () => res.reduce((t, x) => t + (x ? cost(x) : 0), 0), banned = new Set();
  for (let n = 0; budget && n < FURNISH_SWAPS && total() > budget + 0.005; n++) {
    let dear = null;
    res.forEach((x, si) => x && x.placed.forEach(y => {
      if (typeof y.p.price === 'number' && !banned.has(`${si}:${y.pi}`) && (!dear || y.p.price > dear.price)) dear = { si, pi: y.pi, price: y.p.price };
    }));
    if (!dear) break;
    caps[dear.si][dear.pi] = dear.price - 0.01;
    const again = run(dear.si);
    if (again.placed.length >= res[dear.si].placed.length && cost(again) < cost(res[dear.si])) res[dear.si] = again;
    else { delete caps[dear.si][dear.pi]; banned.add(`${dear.si}:${dear.pi}`); }
  }
  const sum = total();
  return { rooms: res, total: sum, priced: res.some(x => x && x.placed.some(y => typeof y.p.price === 'number')), over: budget && sum > budget + 0.005 ? sum - budget : 0 };
}

/* ---------- One piece, where someone says ----------
   Ask Kobo's add (askAdd, src/ask.js): one piece put in a room as it is, everything else staying where it stands: "a bookcase like
   this one here", with the spot picked in the room.
   TODO(owner): these two say what "here" means. SPOT_THERE: the piece is there when it stands over the spot, or comes this near it.
   SPOT_FAR: the furthest from it a piece may go; further, nothing goes in, and Kobo says what's in the way. Kobo's own figures: a
   finger on a phone misses by a hand's width, and past half a metre a room reads differently.
   FURNISH_FREE: what may stand out in the room; the rest look for a wall within SPOT_FAR of the spot, and stand free only when there
   is none (a bookcase between two parts of a room). */
const SPOT_THERE = 0.15, SPOT_FAR = 0.6;
const FURNISH_FREE = new Set(['table', 'coffee-table', 'side-table', 'chair', 'desk-chair', 'armchair', 'sofa', 'sofa-bed', 'lamp', 'plant', 'rug', 'box']);
/* What a rug lies under: a coffee or other table's middle, a sofa's or an armchair's front, a bed's foot two-thirds; and which way it
   lies: its long side along the wall that piece stands against. */
function furnishRugOn(r, on) {
  const fr = on.fr, b = ['bed', 'day-bed', 'cot'].includes(on.role) ? fromWall(r, fr.wall, fr.u0, fr.u1, fr.t0 + (fr.t1 - fr.t0) * 2 / 3, fr.t0 + (fr.t1 - fr.t0) * 2 / 3)
    : ['sofa', 'sofa-bed', 'armchair'].includes(on.role) && on.zones ? on.zones.all[0] : on.box;
  return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, along: ['back', 'front'].includes(fr.wall) };
}
/* How far a footprint is from a point of the plan: 0 over it. */
const furnishOff = (b, x, z) => Math.hypot(Math.max(0, b.x0 - x, x - b.x1), Math.max(0, b.z0 - z, z - b.z1));
/* Whether a piece along a wall is flush with a corner or with what stands beside it. */
function furnishFlush(ctx, ents, c) {
  const near = (a, b) => Math.abs(a - b) < 0.01, { wall, u0, u1, t0, t1 } = c.fr;
  return near(u0, 0) || near(u1, frameLen(ctx.r, wall)) || ents.some(e => { if (!e.solid) return false; const v = toWall(ctx.r, wall, e.box); return v.t0 < t1 && v.t1 > t0 && (near(v.u1, u0) || near(v.u0, u1)); });
}
/* How a piece goes with the one it's asked for by (e), on the side said: a chair sits at a table or a desk, a TV in front of a sofa is
   across the room from it, and with no side said the two go as they go together (FURNISH_WITH), else side by side. */
function furnishBy(role, e, side) {
  const w = FURNISH_WITH[role], goes = w && w[1].includes(e.role) ? w[0] : null;
  if (FURNISH_SEATS.has(role) && FURNISH_WITH.chair[1].includes(e.role)) return 'at';
  return side === 'front' && goes === 'facing' ? 'facing' : side || goes || 'beside';
}
/* The places a product is tried at for where someone said (to), as entries, each with how far it is from there (off, in metres) and
   its cost (off, and what looks less right: off its middle, beside a gap too narrow to be of use). Unchecked: furnishTight says which
   can be. to: { at: 'spot', x, z, wall? } (a point of the room's plan, wall when it's on one), { at: 'wall', wall, side? }, { at: 'run',
   run, side? } (a free stretch), { at: 'opening', o, side? } (under a window, else beside it), { at: 'piece', item, side, x?, z? } (left or
   right of it as you face it, front or facing: furnishBy, kept on the entry as how; x, z: where it was tapped), { at: 'space', item }, { at: 'stood', was } (furnishStood) or { at: 'room' }
   (where furnishRoom would put it). far: the furthest it may be. */
function furnishAims(ctx, ents, sl, p, to, far = SPOT_FAR) {
  const r = ctx.r, out = [], extra = { key: `s:${sl.s}`, slot: sl.s, pi: sl.pi, guard: true }, back = (wall) => ROT_WALL.indexOf(wall);
  const keep = (c, off, worse = 0) => { if (off <= far + 1e-9) out.push(Object.assign(c, { off, cost: off + worse - (furnishFlush(ctx, ents, c) ? 0.04 : 0) })); };
  // along a wall from where it should stand, a step at a time, both ways or one
  const slide = (wall, u, t0, rot, ways = [-1, 1]) => {
    const top = frameLen(r, wall) - p.w;
    if (top < -FIT_E) return;
    for (let k = 0; k * FURNISH_STEP <= Math.min(far, SPOT_FAR) + 1e-9; k++) for (const s of k ? ways : [1]) {
      const at = clamp(u + s * k * FURNISH_STEP, 0, Math.max(0, top));
      if (ways.length > 1 || Math.abs(at - u - s * k * FURNISH_STEP) < FIT_E) keep(furnishAt(ctx, sl, p, wall, at, t0, rot), Math.abs(at - u));
    }
  };
  // out in the room, its middle on a point or up to 60 cm from it, turned rot
  const free = (x, z, rot, worse = 0, span = 6) => {
    for (let i = -span; i <= span; i++) for (let j = -span; j <= span; j++) {
      const it = { x: x + i / 10, z: z + j / 10, rot, p }, c = furnishEntry(r, Object.assign(it, clampItem(r, it)), sl.role, { ...extra });
      keep(c, furnishOff(c.box, x, z), 0.5 * Math.hypot(it.x - x, it.z - z) + worse);
    }
  };
  const rug = (on, x, z) => { const along = on ? on.along : r.w >= r.l, rot = (p.w >= p.d) === along ? 0 : 1; free(x, z, rot, 0, 4); free(x, z, 1 - rot, 0.3, 4); };
  const side = (e, k) => slide(e.fr.wall, k ? e.fr.u1 : e.fr.u0 - p.w, e.fr.t0, back(e.fr.wall), k ? [1] : [-1]);
  // a chair at a table, turned to it, its middle along the table's side: its front (2), its ends as you face it (1 left, 3 right) or
  // behind it (0); near a spot, when there is one
  const sit = (e, ways, spot) => ways.forEach((k, n) => {
    const wall = ROT_WALL[(back(e.fr.wall) + k) % 4], v = toWall(r, wall, e.box), mid = (v.u0 + v.u1 - p.w) / 2;
    for (let i = 0; i * FURNISH_STEP <= (v.u1 - v.u0) / 2 + 1e-9; i++) for (const s of i ? [-1, 1] : [1]) {
      const c = furnishAt(ctx, sl, p, wall, mid + s * i * FURNISH_STEP, v.t0 - p.d, back(wall)), off = spot ? furnishOff(c.box, spot.x, spot.z) : 0;
      c.how = 'at';
      if (off <= 0.3) keep(c, off, spot ? 0.25 * Math.hypot(c.it.x - spot.x, c.it.z - spot.z) - 0.2 : 0.1 * n + 0.25 * i * FURNISH_STEP);
    }
  });
  if (to.at === 'spot') {
    const at = (e) => furnishOff(e.box, to.x, to.z);
    if (sl.role === 'rug') {
      const on = ents.filter(e => e.solid && ['coffee-table', 'table', 'sofa', 'sofa-bed', 'bed'].includes(e.role) && at(e) < 1).sort((a, b) => at(a) - at(b))[0];
      rug(on && furnishRugOn(r, on), to.x, to.z);
      return out;
    }
    const walls = ROT_WALL.map(wall => { const v = toWall(r, wall, { x0: to.x, x1: to.x, z0: to.z, z1: to.z }); return { wall, u: v.u0, t: v.t0 }; })
      .filter(f => !to.wall || f.wall === to.wall).sort((a, b) => a.t - b.t);
    const by = walls.filter(f => to.wall || f.t <= p.d + (FURNISH_FREE.has(sl.role) ? 0 : far));
    for (const f of by) for (const u0 of furnishSteps(ctx, ents, f.wall, p.w, p.d))
      keep(furnishAt(ctx, sl, p, f.wall, u0, 0, back(f.wall)), Math.hypot(Math.max(0, u0 - f.u, f.u - u0 - p.w), Math.max(0, f.t - p.d)), 0.25 * Math.abs(u0 + p.w / 2 - f.u) + 0.1 * (f.t - walls[0].t));
    if (!to.wall && (FURNISH_FREE.has(sl.role) || !by.length)) { const rot = back(walls[0].wall); free(to.x, to.z, rot, 0.1); free(to.x, to.z, (rot + 1) % 4, 0.3); }
    // a chair at the desk, a coffee table before the sofa: when that's where the spot is
    const w = FURNISH_WITH[sl.role];
    if (w && w[0] === 'front') for (const e of ents) if (w[1].includes(e.role)) { if (FURNISH_SEATS.has(sl.role)) { sit(e, [2, 1, 3, 0], to); continue; } const c = furnishFront(ctx, sl, p, e), off = furnishOff(c.box, to.x, to.z); if (off <= 0.3) keep(c, off, -0.2); }
  } else if ((to.at === 'wall' || to.at === 'run') && sl.role !== 'rug') {
    const wall = to.run ? to.run.wall : to.wall, [a, b] = to.run ? [to.run.u0, to.run.u1] : [0, frameLen(r, wall)];
    for (const u0 of new Set([...furnishSteps(ctx, ents, wall, p.w, p.d), a, b - p.w, (a + b - p.w) / 2])) {
      if (u0 < a - FIT_E || u0 > b - p.w + FIT_E) continue;
      const c = furnishAt(ctx, sl, p, wall, u0, 0, back(wall)), off = to.side === 'left' ? u0 - a : to.side === 'right' ? b - p.w - u0 : to.side === 'middle' ? Math.abs(u0 + p.w / 2 - (a + b) / 2) : 0;
      // no end said: where it looks best on it
      if (to.side) keep(c, off); else keep(c, 0, 1 - 0.1 * furnishScore(ctx, ents, sl, c));
    }
  } else if (to.at === 'opening' && sl.role !== 'rug') {
    const o = to.o, a = o.off, b = o.off + o.w;
    for (const u0 of furnishSteps(ctx, ents, o.wall, p.w, p.d)) {
      const left = u0 + p.w <= a + FIT_E, right = u0 >= b - FIT_E;
      if ((to.side === 'left' && !left) || (to.side === 'right' && !right)) continue;
      keep(furnishAt(ctx, sl, p, o.wall, u0, 0, back(o.wall)), left ? Math.max(0, a - u0 - p.w) : right ? Math.max(0, u0 - b) : 0, to.side ? 0 : 0.25 * Math.abs(u0 + p.w / 2 - (a + b) / 2));
    }
  } else if (to.at === 'piece' && ents.some(e => e.it.id === to.item)) {
    const e = ents.find(x => x.it.id === to.item), how = furnishBy(sl.role, e, to.side);
    if (sl.role === 'rug') { const on = furnishRugOn(r, e); rug(on, on.x, on.z); }
    else if (how === 'at') sit(e, { front: [2], left: [1], right: [3] }[to.side] || [2, 1, 3, 0]);
    else if (how === 'front') {
      // as far from it as it needs to be used; a seat turned to it
      const seat = FURNISH_SEATS.has(sl.role) || sl.role === 'armchair';
      slide(e.fr.wall, (e.fr.u0 + e.fr.u1 - p.w) / 2, e.fr.t1 + ((clearFor(e.role, e.it.p) || {}).front || 0), (back(e.fr.wall) + (seat ? 2 : 0)) % 4);
    } else if (how === 'facing') {
      const wall = { back: 'front', front: 'back', left: 'right', right: 'left' }[e.fr.wall], v = toWall(r, wall, e.box);
      slide(wall, (v.u0 + v.u1 - p.w) / 2, 0, back(wall));
    } else { if (how !== 'right') side(e, 0); if (how !== 'left') side(e, 1); }
    // no side said and the piece tapped: at the end nearest the tap
    for (const c of out) { c.how = how; if (to.x !== undefined) c.cost += 0.1 * Math.hypot(c.it.x - to.x, c.it.z - to.z); }
  } else if (to.at === 'space') {
    const s = r.items.find(i => i.id === to.item);
    if (s && fitIn(p, { w: s.p.w, d: s.p.d, h: s.p.h }).ok) keep(furnishEntry(r, placeInSpace(r, s, p), sl.role, { ...extra }), 0);
  } else if (to.at === 'stood') {
    const was = to.was, u = was.end === 'left' ? was.u0 : was.end === 'right' ? was.u1 - p.w : (was.u0 + was.u1 - p.w) / 2;
    if (sl.role === 'rug') rug({ along: (was.rot % 2 === 0) === was.wide }, was.x, was.z); else slide(was.wall, u, was.t0, was.rot);
  } else {
    // anywhere in the room: with what it goes with, else against a wall
    const w = FURNISH_WITH[sl.role], e = w && ents.find(x => w[1].includes(x.role)), all = e ? furnishPlaces(ctx, ents, { ...sl, cands: [p], rel: { kind: w[0], item: e.it.id } }) : [];
    for (const c of all.length ? all : furnishPlaces(ctx, ents, { ...sl, cands: [p] })) out.push(Object.assign(c, { off: 0, cost: -c.score, with: all.length ? { kind: w[0], role: e.role } : null }));
  }
  return out;
}
/* What an entry would leave tight where it stands: null when it can't stand there at all (over another piece or a wall, in a door's swing,
   before a radiator or a window it would cover, taller than the room), else a list, empty when nothing is: 'front' (gap: what's clear in
   front of it; need), 'side' (a bed with no side to get in by), 'other' (e: the piece whose own room it takes), 'way' (to: what's no
   longer reached: 'it' for itself, another piece, null for another door). A person who says exactly where may have it tight: Kobo says so. */
function furnishTight(ctx, ents, c) {
  if (!furnishOk(ctx, ents.map(e => (e.guard ? { ...e, guard: false } : e)), { ...c, zones: null })) return null;
  if (!c.solid) return [];
  const all = [...ents, c], out = [];
  if (c.zones && !c.zones.all.every(b => furnishClear(ctx, all, c, b))) out.push({ code: 'front', gap: furnishGap(ctx, ents, c), need: (clearFor(c.role, c.it.p) || {}).front });
  if (c.zones && c.zones.sides.filter(b => furnishClear(ctx, all, c, b)).length < c.zones.need) out.push({ code: 'side', need: (clearFor(c.role, c.it.p) || {}).side });
  if (!c.seat) for (const e of ents) if (e.guard && e.zones && furnishTouches(c.box, e.zones) && !furnishZonesOk(ctx, all, e)) out.push({ code: 'other', e });
  const { miss } = furnishReach(ctx, all), keys = miss.filter(k => !k.startsWith('win:') && !(k === c.key && out.some(x => x.code === 'front' || x.code === 'side')));
  if (keys.length) out.push({ code: 'way', to: keys.map(k => (k === c.key ? 'it' : (all.find(e => e.key === k) || { it: null }).it)) });
  return out;
}
/* How far it's clear in front of an entry: to the first thing across its width (a chair doesn't count: it's moved), or the wall. */
function furnishGap(ctx, ents, c) {
  const { wall, u0, u1, t1 } = c.fr, deep = wall === 'back' || wall === 'front' ? ctx.r.l : ctx.r.w;
  const ts = [...ents.filter(furnishStops).map(e => e.box), ...ctx.heat].map(b => toWall(ctx.r, wall, b)).filter(v => v.u0 < u1 - FIT_E && v.u1 > u0 + FIT_E && v.t0 >= t1 - FIT_E).map(v => v.t0);
  return Math.max(0, Math.min(deep, ...ts) - t1);
}
/* One piece put in a room: lists, the products it may be, the best first, a list after another (the ones much like what was asked for,
   then the rest); to: where (furnishAims); instead: the id of the piece it takes the place of, which goes, as does a space it fills;
   alts: products only to offer, never put (a product named by its number isn't swapped for another). A list's first product that can
   be there with nothing tight, else within SPOT_FAR of it, else there but tight, else near it but tight. Doesn't change r.
   Returns { put, no, others, near }: put, what went in: { p, x, z, rot, wall (its back is to), u0 and u1 (along it), off (how far from
   there), tight, win (a bedroom's windows it closes off), with (what it goes with, when nobody said where) }, or null; no: why it isn't the first product
   asked for (furnishNo's, or { off, tight }: how that one could have stood), null when it is; others: up to three more that can be
   there with nothing tight, each { p, x, z, rot }; near, when nothing went in at a spot: how far from it the first could stand, and by
   which wall. */
const FURNISH_OTHERS = 3, FURNISH_TRIES = 60;
function furnishAdd(h, r, lists, to, instead = null, alts = []) {
  const ctx = furnishCtx(h, r), out = instead || (to.at === 'space' ? to.item : null), gone = r.items.find(i => i.id === out) || null;
  const ents = furnishBase(ctx, r.items.filter(i => i !== gone)), first = lists.flat()[0] || null, seen = new Map();
  const aim = to.at === 'stood' ? (gone ? { at: 'stood', was: furnishStood(ctx, furnishEntry(r, gone, pieceRole(gone.p) || gone.p.kind), ents) } : { at: 'room' }) : to;
  const slot = (p) => ({ s: 0, pi: 0, role: pieceRole(p) || p.kind, rel: null, walls: WALL_IDS, prefer: null, made: false });
  // a product's best place of each sort: 0 there, 1 near it, 2 there but tight, 3 near it but tight
  const look = (p) => {
    if (seen.has(p)) return seen.get(p);
    const best = [null, null, null, null];
    let tried = 0;
    for (const c of furnishAims(ctx, ents, slot(p), p, aim).sort((a, b) => a.cost - b.cost)) {
      const far = c.off > SPOT_THERE + 1e-9 ? 1 : 0;
      if (best[0] || tried >= FURNISH_TRIES) break;
      if (best[far] && best[far + 2]) continue;
      const tight = furnishTight(ctx, ents, c);
      if (!tight) continue;
      tried++;
      const k = far + (tight.length ? 2 : 0);
      if (!best[k]) best[k] = { c, tight };
    }
    seen.set(p, best);
    return best;
  };
  let got = null, from = lists[0] || [];
  for (const list of lists) for (let k = 0; k < 4 && !got; k++) for (const p of list) { const b = look(p)[k]; if (b) { got = { p, ...b }; from = list; break; } }
  const could = first && (!got || got.p !== first) ? look(first).find(Boolean) : null;
  const no = !first || (got && got.p === first) ? null : could ? { off: could.c.off, tight: could.tight } : furnishNo(ctx, ents, slot(first), first, aim);
  const ids = new Set([...(got ? [got.p] : first ? [first] : []), ...(gone ? [gone.p] : [])].map(furnishId)), others = [];
  for (const p of [...from, ...lists.filter(l => l !== from).flat(), ...alts]) {
    if (others.length >= FURNISH_OTHERS) break;
    const b = !ids.has(furnishId(p)) && look(p)[0];
    if (b) { ids.add(furnishId(p)); others.push({ p, x: b.c.it.x, z: b.c.it.z, rot: b.c.it.rot }); }
  }
  if (!got) {
    const c = first && to.at === 'spot' ? furnishAims(ctx, ents, slot(first), first, aim, Infinity).filter(x => furnishTight(ctx, ents, x)).sort((a, b) => a.off - b.off)[0] : null;
    return { put: null, no, others, near: c ? { off: c.off, wall: furnishBacked(c) } : null };
  }
  return { put: furnishPut(got.c, got.tight, furnishReach(ctx, [...ents, got.c]).win.map(k => ctx.wins[Number(k.slice(4))].o)), no, others, near: null };
}
/* ---------- What someone owns, together ----------
   Several pieces put in a room at once (list: each { p, to }, to as furnishAims takes it), so that a bed doesn't take the only wall a
   wardrobe could have: the biggest first, what goes with a piece straight after it and rugs last, a few places of each tried on every
   wall, and the layouts kept that have in what was named first (when it can't all be, the last named is out first), then the least
   wrong (furnishStrain: how tight each stands, and what's apart from the piece it goes with), then the best places (furnishScore).
   They stand there already, so one may stand tight (furnishTight), and Kobo says so. A narrow search first, a wide one only when that
   leaves one out or something wrong; then the chairs on one side of a table are spread along it. Returns, for each of the list,
   { put, no } as furnishAdd does. Doesn't change r. */
const FURNISH_OWN = [{ beam: 5, near: 1, checks: 4 }, { beam: 20, near: 3, checks: 12 }];
/* How wrong what a place leaves tight is, to choose between layouts: the share missing of the room in front (25 cm of 75 is worse than
   70), half for a bed with no side to get in by, one and a half for what there's no way to, and FURNISH_APART for a piece that isn't by
   the one it goes with. Kobo's own weights. */
const FURNISH_APART = 0.4;
function furnishStrain(ctx, ents, c, tight) {
  const short = (gap, need) => (need ? clamp(1 - gap / need, 0.02, 1) : 0.5);
  return tight.reduce((t, x) => t + (x.code === 'front' ? short(x.gap, x.need) : x.code === 'other' ? short(furnishGap(ctx, [...ents, c], x.e), (clearFor(x.e.role, x.e.it.p) || {}).front) : x.code === 'side' ? 0.5 : 1.5), 0);
}
function furnishOwn(h, r, list) {
  const ctx = furnishCtx(h, r), base = furnishBase(ctx, r.items), area = ({ p }) => (p.kind === 'rug' ? 0 : p.w * p.d), role = (i) => pieceRole(list[i].p) || list[i].p.kind;
  const slot = (i) => ({ s: i, pi: i, role: role(i), rel: null, walls: WALL_IDS, prefer: null, made: false });
  const big = list.map((x, i) => i).sort((a, b) => area(list[b]) - area(list[a]) || a - b), goes = (j, i) => list[j].to.at === 'room' && list[j].p.kind !== 'rug' && !!FURNISH_WITH[role(j)] && FURNISH_WITH[role(j)][1].includes(role(i));
  const order = [...new Set(big.flatMap(i => [i, ...big.filter(j => goes(j, i))]))];
  // a piece's places in a layout: where it was said, else with what it goes with, else against any wall; on each, the best, others 25 cm
  // apart (near of them) and both ends, each with what it leaves tight
  const places = (ents, i, how) => {
    const { p, to } = list[i], sl = slot(i), w = FURNISH_WITH[sl.role], on = to.at === 'room' && w && ents.find(e => w[1].includes(e.role)), kept = [], checks = {};
    const all = on ? furnishAims(ctx, ents, sl, p, { at: 'piece', item: on.it.id }).filter(c => w[0] !== 'beside' || c.off <= SPOT_THERE + 1e-9).map(c => Object.assign(c, { with: { kind: w[0], role: on.role }, on: on.it.id })) : [];
    if (to.at !== 'room' || sl.role === 'rug') all.push(...furnishAims(ctx, ents, sl, p, to)); else for (const wall of WALL_IDS) all.push(...furnishAims(ctx, ents, sl, p, { at: 'wall', wall }));
    // a chair takes the side of the table with the most of it free
    const full = (c) => { const v = toWall(r, c.fr.wall, on.box); return (ents.filter(e => e.on === on.it.id && e.how === 'at' && e.fr.wall === c.fr.wall).length + 1) * p.w / (v.u1 - v.u0); };
    for (const c of all) c.pts = c.with ? 3 - c.cost - (c.how === 'at' ? full(c) : 0) : (c.score ?? furnishScore(ctx, ents, sl, c)) - 5 * c.off;
    for (const c of all.sort((a, b) => b.pts - a.pts)) {
      const g = `${c.with ? 'with ' : ''}${c.fr.wall}`, end = c.fr.u0 < 0.01 || c.fr.u1 > frameLen(r, c.fr.wall) - 0.01, mine = kept.filter(k => k.g === g);
      const close = mine.filter(k => Math.abs(k.c.fr.u0 - c.fr.u0) < (end ? FURNISH_STEP : 0.25) && Math.abs(k.c.fr.t0 - c.fr.t0) < 0.25);
      if ((checks[g] || 0) >= how.checks || close.some(k => !k.tight.length) || (!end && mine.filter(k => !k.end).length >= how.near)) continue;
      const tight = furnishTight(ctx, ents, c);
      if (!tight) continue;
      checks[g] = (checks[g] || 0) + 1;
      if (!tight.length || !close.length) kept.push({ g, end, c, tight, strain: furnishStrain(ctx, ents, c, tight) + (on && !c.with ? FURNISH_APART : 0) });
    }
    return kept;
  };
  const wrong = (st) => Math.round(st.strain * 1000), lead = (a, b) => b.named - a.named || wrong(a) - wrong(b) || b.pts - a.pts;
  const search = (how) => {
    let beam = [{ ents: base, got: [], named: 0, strain: 0, pts: 0 }];
    for (const i of order) {
      const next = beam.flatMap(st => [...places(st.ents, i, how).map(({ c, tight, strain }) => ({ ents: [...st.ents, Object.assign(c, { it: { ...c.it, id: `own-${i}` } })], got: [...st.got, { i, c, tight }],
        named: st.named + 2 ** (list.length - i), strain: st.strain + strain, pts: st.pts + c.pts })), st]);
      beam = next.sort(lead).slice(0, how.beam);
    }
    return beam[0];
  };
  let best = null;
  for (const how of FURNISH_OWN) { const x = search(how); if (!best || lead(x, best) < 0) best = x; if (best.got.length === list.length && !wrong(best)) break; }
  // two chairs or more on one side of a table: spread along it, when each can still be there with nothing tight
  for (const key of new Set(best.got.filter(x => x.c.how === 'at').map(x => `${x.c.on}|${x.c.fr.wall}`))) {
    const seats = best.got.filter(x => x.c.how === 'at' && `${x.c.on}|${x.c.fr.wall}` === key).sort((a, b) => a.c.fr.u0 - b.c.fr.u0), wall = seats[0].c.fr.wall;
    if (seats.length < 2) continue;
    const others = best.ents.filter(e => !seats.some(x => x.c === e)), v = toWall(r, wall, best.ents.find(e => e.it.id === seats[0].c.on).box), moved = [];
    for (const [k, x] of seats.entries()) {
      const { p, rot, id } = x.c.it, c = furnishAt(ctx, slot(x.i), p, wall, v.u0 + (v.u1 - v.u0) * (k + 0.5) / seats.length - p.w / 2, x.c.fr.t0, rot), tight = furnishTight(ctx, [...others, ...moved], c);
      if (!tight || tight.length) break;
      moved.push(Object.assign(c, { off: x.c.off, with: x.c.with, how: 'at', on: x.c.on, it: { ...c.it, id } }));
    }
    if (moved.length < seats.length) continue;
    seats.forEach((x, k) => { x.c = moved[k]; x.tight = []; });
    best.ents = [...others, ...moved];
  }
  // the windows each closes off, in the order they went in
  const out = list.map(() => null);
  let ents = base, shut = new Set();
  for (const { i, c, tight } of best.got) {
    ents = [...ents, c];
    const win = furnishReach(ctx, ents).win;
    out[i] = { put: furnishPut(c, tight, win.filter(k => !shut.has(k)).map(k => ctx.wins[Number(k.slice(4))].o)), no: null };
    shut = new Set(win);
  }
  return out.map((x, i) => x || { put: null, no: furnishNo(ctx, best.ents, slot(i), list[i].p, list[i].to) });
}
/* A place as furnishAdd gives it. */
const furnishPut = (c, tight, win) => ({ p: c.it.p, x: c.it.x, z: c.it.z, rot: c.it.rot, wall: furnishBacked(c), u0: c.fr.u0, u1: c.fr.u1, off: c.off, tight, win, with: c.with || null, how: c.how || null });
/* The wall an entry's back is to, or null when it stands out in the room (a rug always does). */
const furnishBacked = (c) => (c.role !== 'rug' && c.fr.t0 < 0.05 ? c.fr.wall : null);
/* Why a product can't stand where someone said: { taller } (than the room), { free, over, wall }, the free box there it misses by the
   least (free: w along the wall, d out from it, h up; over: by how much, each way), or { on }, what its nearest place would run into:
   { on: 'door' (its swing), 'radiator' or 'window' (it would cover it) } or { on: 'piece', item }; anywhere in the room, what it needs
   and the longest stretch of wall there is for it (furnishWhy's need, front and longest). */
function furnishNo(ctx, ents, sl, p, to) {
  const r = ctx.r, items = ents.map(e => e.it), spot = (wall) => { const v = toWall(r, wall, { x0: to.x, x1: to.x, z0: to.z, z1: to.z }); return { wall, u: v.u0, t: v.t0 }; };
  if (p.h > r.h + FIT_E) return { taller: p.h - r.h };
  if (to.at === 'room') { const { need, front, longest } = furnishWhy(ctx, items, { ...sl, cands: [p] }, 'room'); return { need, front, longest }; }
  if (to.at === 'space') {
    const s = r.items.find(i => i.id === to.item), f = s && fitIn(p, { w: s.p.w, d: s.p.d, h: s.p.h });
    if (f && !f.ok) return { free: { w: s.p.w, d: s.p.d, h: s.p.h }, over: f.over, wall: null };
  }
  // the walls it was tried on, and where along each (null: anywhere); not for a rug, nor for a piece out in the room
  let at = [];
  if (sl.role === 'rug') at = [];
  else if (to.at === 'spot') at = ROT_WALL.map(spot).filter(f => !to.wall || f.wall === to.wall).sort((a, b) => a.t - b.t).slice(0, 1).filter(f => to.wall || f.t <= p.d + (FURNISH_FREE.has(sl.role) ? 0 : SPOT_FAR));
  else if (to.at === 'wall') at = [{ wall: to.wall, u: null }];
  else if (to.at === 'run') at = [{ wall: to.run.wall, u: (to.run.u0 + to.run.u1) / 2 }];
  else if (to.at === 'opening') at = [{ wall: to.o.wall, u: to.side === 'left' ? to.o.off - 0.02 : to.side === 'right' ? to.o.off + to.o.w + 0.02 : to.o.kind === 'window' ? to.o.off + to.o.w / 2 : null }];
  else if (to.at === 'stood' && to.was.t0 < 0.05) at = [{ wall: to.was.wall, u: (to.was.u0 + to.was.u1) / 2 }];
  else if (to.at === 'piece') {
    const e = ents.find(x => x.it.id === to.item);
    if (e && ['beside', 'left', 'right'].includes(furnishBy(sl.role, e, to.side))) at = [['left', e.fr.u0 - 0.02], ['right', e.fr.u1 + 0.02]].filter(([k]) => !to.side || to.side === k).map(([, u]) => ({ wall: e.fr.wall, u }));
  }
  let best = null;
  for (const f of at) for (const s of freeRuns(ctx.h, r, f.wall, { items, from: itemUp({ p }, r) })) {
    if (f.u !== null && (f.u < s.u0 - FIT_E || f.u > s.u1 + FIT_E)) continue;
    const free = { w: s.u1 - s.u0, d: s.dMax, h: s.hMax }, over = { w: Math.max(0, p.w - free.w), d: Math.max(0, p.d - free.d), h: Math.max(0, p.h - free.h) }, miss = over.w + over.d + over.h;
    if (!best || miss < best.miss - 1e-9 || (Math.abs(miss - best.miss) < 1e-9 && free.w > best.free.w)) best = { free, over, miss, wall: f.wall };
  }
  if (best && best.miss > FIT_E) return { free: best.free, over: best.over, wall: best.wall };
  // nothing free there, or room enough by the numbers: what the nearest place would stand on
  const c = furnishAims(ctx, ents, sl, p, to).sort((a, b) => a.cost - b.cost)[0];
  if (!c) return null;
  const hit = (o) => (o.kind === 'window' && !isWay(o) ? c.solid && furnishMeet({ ...c.box, y0: 0 }, fromWall(r, o.wall, o.off, o.off + o.w, 0, FURNISH_STEP)) && !clearsWindow(c.it, r, o) : furnishMeet(c.box, openingRect(r, o)));
  const on = [...ents.filter(e => c.solid && e.solid && furnishMeet(c.box, e.box)).map(e => ({ on: 'piece', item: e.it })),
    ...[...new Set(roomOpenings(ctx.h, r).filter(hit).map(o => (isWay(o) ? 'door' : o.kind)))].map(k => ({ on: k }))];
  return on.length ? { on } : null;
}
