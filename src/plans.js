/* =====================================================================
   Plans: what a home needs bought and how much, worked out from the home alone (no screen): the shopping list (shopping),
   paint tins, wallpaper rolls, moulding strips and flooring packs, and copying a moulding along its wall. The data layer uses
   shopping for a home's summary; the screens show the results.
   ===================================================================== */
/* A copy of moulding f, linked to it or on its own, at the same height in the free stretch of its wall nearest to it: 10 cm clear of
   the other mouldings and the windows and doors at that height. With no room left on the wall it sits 10 cm off the original, to be
   dragged where it goes (fits: false). */
function copyFrame(r, f, linked) {
  const len = frameLen(r, f.wall), gap = 0.1, c = JSON.parse(JSON.stringify(f));
  c.id = newId('f'); if (!linked) c.link = newId('k');
  const at = (v0, v1) => v0 < f.v + f.h && v1 > f.v;
  const busy = [...r.frames.filter(g => g.wall === f.wall && at(g.v, g.v + g.h)).map(g => [g.u, g.u + g.w]),
    ...r.openings.filter(o => o.wall === f.wall && at(opV(o), opV(o) + o.h)).map(o => [o.off, o.off + o.w])];
  // the nearest free place starts at a wall's end or just clear of something on it (a millimetre's slack: the place of one just
  // removed, exactly its width and two gaps, still fits)
  let best = null;
  for (const u of [0, len - f.w, ...busy.flatMap(([a, b]) => [b + gap, a - gap - f.w])]) {
    if (u < -0.001 || u > len - f.w + 0.001 || !busy.every(([a, b]) => u + f.w + gap <= a + 0.001 || u >= b + gap - 0.001)) continue;
    if (best === null || Math.abs(u - f.u) < Math.abs(best - f.u)) best = clamp(u, 0, len - f.w);
  }
  const fits = best !== null;
  c.u = fits ? best : clamp(f.u + gap, 0, Math.max(0, len - f.w));
  r.frames.push(c);
  return { c, fits };
}
/* Every finish in a room: its walls' and the insides of its mouldings. */
const roomFinishes = (r) => [...WALL_IDS.flatMap(wid => [r.walls[wid].lo.f, r.walls[wid].hi.f]), ...r.frames.map(f => f.inner).filter(Boolean)];

/* Shopping list: furniture grouped by product, flooring packs from the rooms, wallpaper rolls, paint tins and moulding strips from the walls.
   all: the home's rooms, when home holds only some of them (Ask Kobo's sums for one room), so the walls still see the neighbours' doors. */
function shopping(home, all = home.rooms) {
  const groups = new Map(), rooms = home.rooms;
  for (const it of rooms.flatMap(x => x.items)) {
    if (it.p.kind === SPACE_KIND) continue;                    // a space to fill isn't bought
    // a piece made to its own design (design.js) is grouped with others only when they're the same in every way, and a product in
    // one of its variants (a cover, a colour: catalog.js, withVariant) with that variant's others; its own variant is the product
    const v = it.p.variant && !String(it.p.ref || '').endsWith(':' + it.p.variant) ? '|v:' + it.p.variant : '';
    const k = (it.p.ref || it.p.name) + v + (it.p.make && (it.p.make.spec || it.p.make.stacks) ? '|' + JSON.stringify([it.p.w, it.p.d, it.p.h, it.p.make]) : '');
    const g = groups.get(k) || { p: it.p, n: 0 }; g.n++; groups.set(k, g);
  }
  const papers = new Map();
  for (const r of rooms) for (const f of roomFinishes(r)) if (f.type === 'image' && f.img && f.img.ref) papers.set(f.img.ref, f.img);
  const paperRows = [...papers.values()].map(img => ({ img, plan: paperPlan(rooms, img, undefined, all) })).filter(x => x.plan.uses.length);
  const films = new Map();
  for (const r of rooms) for (const f of roomFinishes(r)) if (f.type === 'film' && f.film) films.set(f.film.ref, f.film);
  const filmRows = [...films.values()].map(film => ({ film, plan: filmPlan(rooms, film, all) })).filter(x => x.plan.uses.length);
  // the work on bought furniture (processes.js productBuys): its paint, films and fabrics; a Kobo cabinet's are in its own guide
  const workRows = [...groups.values()].filter(g => g.p.make && g.p.make.stacks && canWork(g.p)).flatMap(g => productBuys(g.p, g.n));
  const paints = new Map(), addPaint = (m) => { if (m && !paints.has(paintKey(m))) paints.set(paintKey(m), m); };     // the first wall names the line
  for (const r of rooms) {
    for (const f of roomFinishes(r)) { addPaint(f.paint); if (f.type === 'image') addPaint(f.base); }
    for (const f of r.frames) addPaint(f.paint);                 // mouldings and painted panels
    for (const wid of WALL_IDS) addPaint(r.walls[wid].trimPaint);  // rails
  }
  const paintRows = [...paints.values()].map(paint => ({ paint, plan: paintPlan(rooms, paint, all) })).filter(x => x.plan.tins);
  const moulds = new Map();
  for (const r of rooms) { for (const wid of WALL_IDS) if (r.walls[wid].railM) moulds.set(r.walls[wid].railM.ref, r.walls[wid].railM); for (const f of r.frames) { const fm = frameMould(f); if (fm) moulds.set(fm.ref, fm); } }
  const mouldRows = [...moulds.values()].map(m => ({ m, plan: mouldingPlan(rooms, m, all) })).filter(x => x.plan.strips);
  const floors = new Map();
  for (const r of rooms) if (r.flooring && !floors.has(r.flooring.ref)) floors.set(r.flooring.ref, r.flooring);     // the first room names the line
  const floorRows = [...floors.values()].map(fl => ({ fl, plan: floorPlan(rooms, fl) }));
  let total = 0, missing = 0;
  let onSite = 0;
  for (const g of groups.values()) { if (g.p.price !== null) total += g.p.price * g.n; else if (priceOnSite(g.p.ref, g.p.url)) onSite++; else if (!g.p.ref.startsWith('basic:')) missing++; }
  for (const x of paperRows) if (x.plan.cost !== null) total += x.plan.cost;
  for (const x of filmRows) if (x.plan.cost !== null) total += x.plan.cost;
  for (const x of workRows) if (x.cost !== null) total += x.cost;
  for (const x of paintRows) if (x.plan.cost !== null) total += x.plan.cost;
  for (const x of mouldRows) if (x.plan.cost !== null) total += x.plan.cost;
  for (const x of floorRows) if (x.plan.cost !== null) total += x.plan.cost;
  return { groups: [...groups.values()], floorRows, paperRows, filmRows, workRows, paintRows, mouldRows, total, missing, onSite };
}

/* An adhesive film on the walls (a zone's or a moulding's inside finish, type film): counted like a wallpaper (paperPlan), in strips
   from its rolls, matched to its pattern's repeat when its photo has one (a plain film has none). */
function filmPlan(rooms, film, all = rooms) {
  const img = { rollW: film.rollW * 100, rollL: film.rollL * 100, width: film.src ? film.repeat * 100 : 0, aspect: film.aspect || 1, price: film.price, ref: film.ref };
  return paperPlan(rooms, img, (f) => !!f && f.type === 'film' && !!f.film && f.film.ref === film.ref, all);
}

/* A wall's area between two heights: its length × the height, minus the windows and doors in it (radiators are painted behind),
   the neighbours' through it too when the home's rooms are given (sharedOpenings, fits.js: a hall's walls have the rooms' doors). */
function wallPartArea(r, wid, z0, z1, rooms) {
  const len = wid === 'back' || wid === 'front' ? r.w : r.l;
  let area = len * (z1 - z0);
  for (const o of wallOpenings(r, rooms)) if (o.wall === wid && o.kind !== 'radiator') {
    const v0 = o.kind === 'door' ? 0 : o.y;
    area -= Math.max(0, Math.min(o.off + o.w, len) - Math.max(o.off, 0)) * Math.max(0, Math.min(v0 + o.h, z1) - Math.max(v0, z0));
  }
  return area;
}
/* A room's windows, doors and radiators, and with the home's rooms the neighbours' doors and windows through its walls. */
const wallOpenings = (r, rooms) => (rooms ? roomOpenings({ rooms }, r) : r.openings);
/* A moulding's shop moulding: frames and arches are made from one; painted and padded panels aren't. */
function frameMould(f) { return (f.style === 'mould' || f.style === 'arch') && f.moulding ? f.moulding : null; }
/* The rise of an arch's round top, and half an ellipse's perimeter (Ramanujan's approximation), as the 3D draws it (archShape, finish.js). */
const archRise = (f) => Math.min(f.w / 2, f.h * 0.45);
const halfEllipse = (a, b) => Math.PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))) / 2;
/* One moulding's pieces of shop moulding m, each along its outer (long) side, the way the 3D draws them. A frame: four sides, mitred
   at the corners. An arch: its bottom and two sides, mitred where they meet, and its round top as one piece bent to the curve. */
function framePieces(f, m) {
  if (f.style !== 'arch') return [f.w + m.face, f.w + m.face, f.h + m.face, f.h + m.face];
  const ry = archRise(f), e = m.face / 2;
  return [f.w + m.face, f.h - ry + e, f.h - ry + e, halfEllipse(f.w / 2 + e, ry + e)];
}
/* What a moulding and its linked copies (n in all) cost in strips of their shop's moulding, cut as How it's made cuts them (stripPlan,
   kits.js); null with no moulding from a shop, or one with no price. */
function frameStripCost(f, n = 1) {
  const m = frameMould(f);
  if (!m || m.price === null) return null;
  const cuts = [];
  for (let i = 0; i < n; i++) for (const len of framePieces(f, m)) cuts.push({ letter: '', len });
  return stripPlan(cuts, m.len).length * m.price;
}
/* Every piece of one moulding the home needs, in metres: the frames' and arches' pieces (framePieces) and the rail between the
   windows and doors it meets, the way the 3D draws them. */
function mouldingPieces(rooms, m, all = rooms) {
  const pieces = [];
  for (const r of rooms) for (const wid of WALL_IDS) {
    const cfg = r.walls[wid];
    for (const f of r.frames) { const fm = frameMould(f); if (f.wall === wid && fm && fm.ref === m.ref) pieces.push(...framePieces(f, m)); }
    if (cfg.railStyle === 'straight' && cfg.railM && cfg.railM.ref === m.ref) pieces.push(...railRuns(r, wid, all));
  }
  return pieces;
}
/* A rail's lengths, in metres: along its wall between the windows and doors it meets, 4.5 cm clear of each, the way the 3D draws it.
   None when the wall isn't split, has no rail, or the rail would sit at the ceiling. */
function railRuns(r, wid, rooms) {
  const cfg = r.walls[wid], len = frameLen(r, wid), runs = [];
  if (cfg.layout !== 'split' || !cfg.rail || cfg.split >= r.h - 0.03) return runs;
  const y = cfg.split, blocks = wallOpenings(r, rooms).filter(o => o.wall === wid).map(o => ({ u0: o.off, u1: o.off + o.w, v0: o.kind === 'door' ? 0 : o.y, v1: (o.kind === 'door' ? 0 : o.y) + o.h }));
  let cur = 0;
  for (const o of blocks.filter(o => o.v0 < y + 0.03 && o.v1 > y - 0.03).sort((a, b) => a.u0 - b.u0)) { if (o.u0 - 0.045 - cur > 0.01) runs.push(o.u0 - 0.045 - cur); cur = o.u1 + 0.045; }
  if (len - cur > 0.01) runs.push(len - cur);
  return runs;
}
/* What a paint covers on a moulding, in m²: the front and both edges of its strips (the back is on the wall), at the size the 3D
   draws it (a shop's moulding at its own; any other 35 × 16 mm); on a painted panel, its face. Padded panels are fabric. */
function framePaintArea(f) {
  if (f.style === 'soft') return 0;
  const ry = archRise(f), rx = f.w / 2;        // the round top of an arch or a painted panel, as the 3D draws it
  if (f.style === 'tops') return f.inner ? 0 : f.w * (f.h - ry) + Math.PI * rx * ry / 2;
  const m = frameMould(f), face = m ? m.face : 0.035, depth = m ? m.depth : 0.016, girth = face + 2 * depth;
  if (f.style === 'arch') return (2 * (f.h - ry) + f.w + halfEllipse(rx, ry)) * girth;
  return 2 * (f.w + f.h + 2 * face) * girth;
}
/* What a paint covers on a rail, in m²: its lengths × its front and edges (a shop's moulding at its own size, a plain one 45 × 22 mm;
   scallops and waves about 8 cm round). */
function railPaintArea(r, wid, rooms) {
  const cfg = r.walls[wid], m = cfg.railM, girth = cfg.railStyle !== 'straight' ? 0.08 : m ? m.face + 2 * m.depth : 0.045 + 2 * 0.022;
  return railRuns(r, wid, rooms).reduce((a, b) => a + b, 0) * girth;
}
/* Strips to buy: longest piece first, each cut from the first strip with room left (5 mm lost a cut).
   A piece longer than a strip takes whole strips joined end to end, then the rest like any other piece. */
function mouldingPlan(rooms, m, all = rooms) {
  const pieces = mouldingPieces(rooms, m, all).sort((a, b) => b - a), kerf = 0.005, left = [];
  let strips = 0, metres = 0;
  for (let p of pieces) {
    metres += p;
    while (p > m.len + 1e-6) { strips++; p -= m.len; }
    const need = Math.min(p + kerf, m.len), i = left.findIndex(l => l >= need - 1e-6);
    if (i >= 0) left[i] -= need; else { strips++; left.push(m.len - need); }
  }
  const fmt = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 1 });
  return { pieces: pieces.length, metres, strips, cost: m.price !== null ? strips * m.price : null,
    text: `${strips} strip${strips === 1 ? '' : 's'} of ${uRun(m.len, 2)} · ${pieces.length} piece${pieces.length === 1 ? '' : 's'}, ${uRun(metres)} in all` };
}
/* The area one wall of a room takes of a shop's paint: its parts painted with it (minus windows and doors, the neighbours' too when
   the home's rooms are given), its rail, and its mouldings: their insides and themselves, or painted panels. */
function wallPaintArea(r, wid, paint, rooms) {
  const key = paintKey(paint), same = (m) => !!m && paintKey(m) === key;
  const uses = (f) => !!f && same(f.type === 'image' ? f.base : (f.type === 'paint' || f.type === 'panel') && f.paint);
  const cfg = r.walls[wid];
  const parts = cfg.layout === 'split' ? [['lo', 0, Math.min(cfg.split, r.h)], ['hi', Math.min(cfg.split, r.h), r.h]] : [['lo', 0, r.h]];
  let area = 0;
  for (const [k, z0, z1] of parts) if (uses(cfg[k].f)) area += wallPartArea(r, wid, z0, z1, rooms);
  if (same(cfg.trimPaint)) area += railPaintArea(r, wid, rooms);
  for (const f of r.frames) {
    if (f.wall !== wid) continue;
    if (f.style !== 'soft' && uses(f.inner)) area += f.w * f.h;      // the inside of a moulding
    if (same(f.paint)) area += framePaintArea(f);                    // the moulding itself, or a painted panel
  }
  return area;
}
/* What the Paint tool guesses until a shop's paint is chosen, and Ask Kobo with it: 2 coats, 10 m² a litre, in 4 L tins. */
const PAINT_GUESS = { coats: 2, coverage: 10, tinL: 4 };
/* Litres of a shop's paint across rooms: the area it covers (wallPaintArea, every wall) × coats ÷ coverage, in whole tins. all: the
   home's rooms, when rooms is only some of them. */
function paintPlan(rooms, paint, all = rooms) {
  let area = 0;
  for (const r of rooms) for (const wid of WALL_IDS) area += wallPaintArea(r, wid, paint, all);
  const { litres, tins } = tinsFor(area, paint.coats, paint.coverage, paint.tinL);
  const fmt = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 1 });       // a tin's size as the shop labels it: 0.75 L, not 0.8
  return { area, litres, tins, cost: paint.price !== null ? tins * paint.price : null,
    text: `${tins} tin${tins === 1 ? '' : 's'} of ${uVol(paint.tinL)} · ${uVol(litres, 1)} for ${uArea(area)}, ${paint.coats} coat${paint.coats === 1 ? '' : 's'}` };
}

/* Paint on the wall before the paper goes up. Any paint unless a shop's is picked: one coat, 10 m² a litre, 4 L tins.
   Walls papered over the same base paint add up, like any other paint. */
const anyBase = (coats = 1) => cleanPaint({ ref: 'base:any', name: 'Paint under the wallpaper', tinL: 4, coverage: 10, coats });
/* The library's ready-made paints (not mixed to a code in the shop), and one of them as a moulding or a rail keeps it. */
const readyPaints = () => allProducts().filter(p => p.kind === 'paint' && p.paint && !p.paint.mix);
const shopPaint = (p) => cleanPaint({ ref: p.ref, name: p.name, shop: shopName(p), url: p.url, price: p.price, color: p.color, ...p.paint });
/* A paint for a piece's work (stacks.jsx, restyle.js): the line goes in the paint's name ("Dux enamel, gloss, Rojo Inglés", as the steps say
   it), so the shop is the maker's name alone. */
const furniturePaint = (p) => (p ? { ...shopPaint(p), shop: p.shop || '', name: [p.line, p.name].filter(Boolean).join(', ').slice(0, 80) } : null);

/* A shop's flooring as a room keeps it (cleanFlooring), keeping the room's extra for cuts when it swaps one floor for another. */
function shopFlooring(p, prev) {
  const f = p.flooring;
  return cleanFlooring({ ref: p.ref, name: p.name, shop: p.shop, url: p.url, price: p.price, color: p.color, src: f.tile ? '/_blob/' + f.tile : null,
    aspect: f.aspect, width: f.width, pack: f.pack, surface: f.surface, extra: prev ? prev.extra : 10 });
}
/* Every room laid with this flooring: its floor area plus that room's extra for cuts, in whole packs, or in m² to a tenth when it has no pack. */
function floorPlan(rooms, fl) {
  let area = 0, need = 0;
  const extras = new Set();
  for (const r of rooms) if (r.flooring && r.flooring.ref === fl.ref) { const a = r.w * r.l; area += a; need += a * (1 + r.flooring.extra / 100); extras.add(r.flooring.extra); }
  const fmt = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 2 }), ex = [...extras];
  const tail = ex.length > 1 ? ' + extra for cuts' : ex[0] ? ` + ${ex[0]}% for cuts` : '';
  if (fl.pack) {
    const packs = area > 0.01 ? Math.ceil(need / fl.pack - 1e-6) : 0;
    return { area, packs, cost: fl.price !== null ? packs * fl.price : null, text: `${packs} pack${packs === 1 ? '' : 's'} of ${uArea(fl.pack, 2)} · ${uArea(area, 2)} of floor${tail}` };
  }
  const m2 = Math.ceil(need * 10 - 1e-6) / 10;
  return { area, m2, cost: fl.price !== null ? m2 * fl.price : null, text: `${uOrder(m2, 2)} · ${uArea(area, 2)} of floor${tail}` };
}

/* Strips of roll width; shorter where a window or door takes the whole strip (the neighbours' too, from all: the home's rooms when
   rooms is only some of them); 10 cm to trim; rounded up to the repeat. */
function paperPlan(rooms, img, same = (f) => f && f.type === 'image' && f.img && (img.ref ? f.img.ref === img.ref : f.img.src === img.src), all = rooms) {
  const rw = img.rollW / 100, rl = img.rollL / 100, rep = img.mural ? 0 : img.width * img.aspect / 100, trim = 0.1;
  const cutLen = (h) => (rep > 0.01 ? Math.ceil((h + trim) / rep - 1e-6) * rep : h + trim);
  const uses = [], pieces = [], slivers = [];
  let area = 0, order = 0;
  for (const r of rooms) for (const wid of WALL_IDS) {
    const cfg = r.walls[wid], len = wid === 'back' || wid === 'front' ? r.w : r.l;
    const box2 = (o) => ({ u0: o.off, u1: o.off + o.w, v0: o.kind === 'door' ? 0 : o.y, v1: (o.kind === 'door' ? 0 : o.y) + o.h });
    const ops = wallOpenings(r, all), holes = ops.filter(o => o.wall === wid && o.kind !== 'radiator').map(box2), blocks = ops.filter(o => o.wall === wid).map(box2);
    const parts = cfg.layout === 'split' ? [['lo', 0, Math.min(cfg.split, r.h)], ['hi', Math.min(cfg.split, r.h), r.h]] : [['lo', 0, r.h]];
    for (const [key, z0, z1] of parts) {
      const z = cfg[key];
      if (same(z.f) && z1 - z0 > 0.01) {
        uses.push(wid); order += (len + 0.1) * (z1 - z0 + 0.1);
        for (let u = 0; u < len - 0.005; u += rw) {
          const a = u, b = Math.min(u + rw, len);
          let spans = [[z0, z1]];
          for (const o of holes) if (o.u0 <= a + 0.005 && o.u1 >= b - 0.005) spans = spans.flatMap(([s0, s1]) => [[s0, Math.min(s1, o.v0)], [Math.max(s0, o.v1), s1]]).filter(([s0, s1]) => s1 - s0 > 0.01);
          for (const [s0, s1] of spans) { area += (b - a) * (s1 - s0); pieces.push(cutLen(s1 - s0)); }
        }
      }
    }
    const inside = r.frames.filter(f => f.wall === wid && f.style !== 'soft' && same(f.inner));       // papered inside a moulding
    if (inside.length) uses.push(wid);
    for (const f of inside) {
      const full = Math.floor(f.w / rw + 1e-3), rest = f.w - full * rw;
      area += f.w * f.h; order += (f.w + 0.1) * (f.h + 0.1);
      for (let k = 0; k < full; k++) pieces.push(cutLen(f.h));
      if (rest > 0.01) slivers.push({ w: rest, len: cutLen(f.h) });
    }
  }
  slivers.sort((a, b) => b.w - a.w);
  const shared = [];
  for (const sl of slivers) { const st = shared.find(t => t.free >= sl.w - 1e-6); if (st) { st.free -= sl.w; st.len = Math.max(st.len, sl.len); } else shared.push({ free: rw - sl.w, len: sl.len }); }
  for (const st of shared) pieces.push(st.len);
  pieces.sort((a, b) => b - a);
  const rolls = [];
  // a strip longer than a roll (a film's 2 m on a taller wall) takes whole rolls, joined end to end, and the rest from another
  for (let pc of pieces) {
    while (pc > rl + 1e-6) { rolls.push(0); pc -= rl; }
    const i = rolls.findIndex(left => left >= pc - 1e-6); if (i >= 0) rolls[i] -= pc; else rolls.push(rl - pc);
  }
  const fmt = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 1 });
  if (img.mural || img.unit === 'm2') {
    return { uses, area, cost: img.price !== null ? order * img.price : null, text: `Order ${uOrder(order)} (made to measure, ${uLen(0.05, 'in')} extra on every side)` };
  }
  return { uses, area, rolls: rolls.length, cost: img.price !== null ? rolls.length * img.price : null,
    text: `${rolls.length} roll${rolls.length === 1 ? '' : 's'} · ${pieces.length} strip${pieces.length === 1 ? '' : 's'} up to ${uLen(pieces[0] || 0)} · covers ${uArea(area)}` };
}
