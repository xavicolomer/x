/* =====================================================================
   What fits, and what to filter by: the pure half of the old spaces.js that the Catalogue (and the studio's Add furniture) use.
   No screens here: the groups products are sorted into, a paint's colour family, "Fits in" a size, and the colour, price and shop
   filters. A space's own drawing and "Put it here" belong to the studio.
   ===================================================================== */
const FIT_E = 0.001, PRICE_STEPS = [50, 100, 200, 500, 1000];
/* Whether a product fits in a space { w, d, h }, standing up, turned either way. Rugs go under things: never asked for here. */
const fitsIn = (p, s) => p.kind !== 'rug' && p.h <= s.h + FIT_E && ((p.w <= s.w + FIT_E && p.d <= s.d + FIT_E) || (p.d <= s.w + FIT_E && p.w <= s.d + FIT_E));

/* ---------- Groups: what the Catalogue and Add furniture sort products into ----------
   Each group holds kinds of KINDS (things put in rooms) or of MATERIALS (what goes on walls and floors, or is cut to make things:
   boards and mouldings are bought and cut like wood, so they're with the tools). A kind no group names (the box shape, or a new
   one) counts as furniture. The last item: the group's Lucide icon name (the screens map it to the icon). */
const GROUPS = [
  ['furniture', 'Furniture', ['sofa', 'bed', 'cot', 'wardrobe', 'dresser', 'bookcase', 'table', 'chair'], 'sofa'],
  ['lights', 'Lights', ['lamp'], 'lamp-floor'],
  ['decor', 'Decoration', ['plant', 'rug'], 'flower-2'],
  ['paint', 'Paint', ['paint'], 'paint-roller'],
  ['wallpaper', 'Wallpaper', ['wallpaper'], 'wallpaper'],
  ['flooring', 'Flooring', ['flooring'], 'grid-2x2'],
  ['covers', 'Fabrics and films', ['fabric', 'film'], 'scissors'],
  ['wood', 'Wood and tools', ['board', 'moulding', 'tool', 'fixing'], 'hammer'],
];
const KIND_LABEL = { plant: 'Plants and planters', moulding: 'Mouldings', board: 'Boards', tool: 'Tools', fixing: 'Fixings and supplies', fabric: 'Fabrics', film: 'Adhesive films' };
/* Not put in rooms: materials go on walls and floors; tools, fixings and supplies are only bought (each one product on Amazon, with an icon). */
const BOUGHT = new Set(['tool', 'fixing']);
const placeable = (p) => !MATERIALS[p.kind] && !BOUGHT.has(p.kind);
const kindName = (k) => KIND_LABEL[k] || KINDS[k] || MATERIALS[k] || k;
const groupOf = (kind) => (GROUPS.find(([, , ks]) => ks.includes(kind)) || GROUPS[0])[0];
/* sel: { group, kind }, each 'all' or an id. */
const inGroup = (p, sel) => (sel.group === 'all' || groupOf(p.kind) === sel.group) && (sel.kind === 'all' || p.kind === sel.kind);
/* Products the 3D can draw get pictures made by it (productPreview, engine.js). */
const canPreview = (p) => !!(KINDS[p.kind] || (p.kind === 'moulding' && p.moulding));

/* ---------- A colour's family ----------
   A paint's colour family, worked out from its colour alone, so every brand's chart sorts the same way: near-greys by how light
   they are, warm muted colours as beiges and browns, the rest by hue (light reds are pinks). A paint mixed to any code in the shop
   is 'any'. */
const PAINT_FAMILIES = [['white', 'Whites'], ['grey', 'Greys and blacks'], ['neutral', 'Beiges and browns'], ['yellow', 'Yellows'], ['orange', 'Oranges'],
  ['red', 'Reds'], ['pink', 'Pinks'], ['purple', 'Purples'], ['blue', 'Blues'], ['green', 'Greens']];
const FAMILY_DOTS = { white: '#f3f0e8', grey: '#8e9193', neutral: '#c4a684', yellow: '#efcd55', orange: '#e48a3e', red: '#c0392f', pink: '#e7a2b4', purple: '#8566a6', blue: '#4b7db3', green: '#5c9a5a' };
const FAMILY_NAME = Object.fromEntries(PAINT_FAMILIES);
function paintFamily(hex) {
  const n = parseInt(String(hex).slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), c = max - min, l = (max + min) / 2, s = c === 0 ? 0 : c / (1 - Math.abs(2 * l - 1));
  const h = c === 0 ? 0 : 60 * (max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4);
  if (c < 0.06 || s < 0.08) return l > 0.85 ? 'white' : 'grey';
  if (l > 0.87 && c < 0.13) return 'white';                                  // off-whites with a hint of colour
  if (h >= 14 && h < 52 && (s < 0.4 || l < 0.4 || (l > 0.78 && s < 0.75))) return 'neutral';
  if (h < 12 || h >= 342) return l > 0.7 ? 'pink' : 'red';
  if (h < 40) return 'orange';
  if (h < 68) return 'yellow';
  if (h < 168) return 'green';
  if (h < 248) return 'blue';                                                // lavender-blues stay blue; violets and lilacs are purple
  if (h < 315) return 'purple';
  return l > 0.55 ? 'pink' : 'red';
}
const famCache = new Map();
const paintFam = (p) => (p.paint && p.paint.mix ? 'any' : famCache.get(p.color) || (famCache.set(p.color, paintFamily(p.color)), famCache.get(p.color)));

/* ---------- Filters: colour, price and shop, beside the category chips ----------
   Colour is the family of the product's colour, as paints sort (paintFam), so every shop's sorts the same way; except that a muted
   orange or yellow on furniture is wood, so it's with the beiges and browns. Only the colours and shops that the list has are
   offered. Price keeps only products with a price at or under it. A filter set: { colour: 'all' | family, price: 0 | euros, shop: '' | name }. */
const woodCache = new Map();
function furnFam(p) {
  const k = paintFam(p);
  if (k !== 'orange' && k !== 'yellow') return k;
  if (!woodCache.has(p.color)) {
    const n = parseInt(String(p.color).slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => v / 255);
    const max = Math.max(...c), min = Math.min(...c), l = (max + min) / 2, s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
    woodCache.set(p.color, s < 0.6 ? 'neutral' : k);
  }
  return woodCache.get(p.color);
}
/* What a list of products offers to filter by: its colour families (in order) and its shops (by name). */
function furnOptions(pool) {
  return {
    families: PAINT_FAMILIES.filter(([k]) => pool.some(p => furnFam(p) === k)),
    shops: [...new Set(pool.map(p => p.shop).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
  };
}
const furnMatch = (p, f) => (f.colour === 'all' || furnFam(p) === f.colour) && (!f.price || (p.price !== null && p.price <= f.price)) && (!f.shop || p.shop === f.shop);

/* ---------- The Catalogue's filters: How it's made, Fits in (any of width, depth, height) and the three above ----------
   Shown for what goes in rooms (Everything, Furniture, Lights, Decoration); set, they keep only that.
   `make` keeps what How it's made takes apart (`canTakeApart` in kits.js). */
const newFurnFilter = () => ({ make: false, colour: 'all', price: 0, shop: '', fit: { w: 0, d: 0, h: 0 } });
const furnFilterOn = (group) => ['all', 'furniture', 'lights', 'decor'].includes(group);
const furnFilterSet = (f) => !!f.make || f.colour !== 'all' || !!f.price || !!f.shop || !!(f.fit.w || f.fit.d || f.fit.h);
function furnFilterOk(p, group, f) {
  if (!furnFilterOn(group) || !furnFilterSet(f)) return true;
  const fit = f.fit;
  return placeable(p) && (!f.make || canTakeApart(p)) && furnMatch(p, f) && (!(fit.w || fit.d || fit.h) || fitsIn(p, { w: fit.w || 99, d: fit.d || 99, h: fit.h || 99 }));
}

/* ---------- Spaces to fill: the plain-number half (the studio's spaces.jsx draws the panel and the dialogs) ----------
   A space is an item whose p.kind is SPACE_KIND (engine.js): a see-through box dragged into a gap. Nothing here touches the 3D. */
const RADIATOR_DEPTH = 0.12;
/* How much of the space it takes, 0 to 1: the list shows the ones that fill it most first. */
const spaceUse = (p, s) => (p.w * p.d * p.h) / (s.w * s.d * s.h);

/* ---------- Openings through a shared wall ----------
   A door between two rooms is kept by one of them (doorBetween puts it in the new room's wall), and the 3D cuts it through both
   (passOps in engine.js). sharedOpenings is that test on plain numbers, for the room that doesn't keep it: every other room's door
   or window in a wall facing one of this room's within 26 cm and overlapping it by 10 cm or more, as an opening of this room's own
   wall (`off` and `w` the stretch of this wall it covers), marked `shared` with `from`, the room that keeps it. Radiators stay in
   their room. h: the home (none: no neighbours). */
const WALL_DIRS = { back: [[-1, -1], [1, 0], [0, 1]], front: [[1, 1], [-1, 0], [0, -1]], left: [[-1, 1], [0, -1], [1, 0]], right: [[1, -1], [0, 1], [-1, 0]] };
function wallFrame(r, wid) {                // engine.js's frameOf on the home's plan: where the wall starts, which way it runs, which way is in
  const [[ox, oz], [ux, uz], [nx, nz]] = WALL_DIRS[wid];
  return { x: r.x + ox * r.w / 2, z: r.z + oz * r.l / 2, ux, uz, nx, nz, len: frameLen(r, wid) };
}
function sharedOpenings(h, r) {
  const out = [];
  if (!h || !Array.isArray(h.rooms) || h.rooms.length < 2) return out;
  for (const wid of WALL_IDS) {
    const f = wallFrame(r, wid);
    for (const q of h.rooms) {
      if (q === r || q.id === r.id) continue;
      for (const o of q.openings || []) {
        if (o.kind === 'radiator') continue;
        const g = wallFrame(q, o.wall);
        if (Math.abs(g.nx * f.nx + g.nz * f.nz) < 0.99) continue;
        const ax = g.x + g.ux * o.off, az = g.z + g.uz * o.off, bx = ax + g.ux * o.w, bz = az + g.uz * o.w;
        if (Math.abs((ax - f.x) * f.nx + (az - f.z) * f.nz) > 0.26) continue;
        const ua = (ax - f.x) * f.ux + (az - f.z) * f.uz, ub = (bx - f.x) * f.ux + (bz - f.z) * f.uz;
        const u0 = Math.max(0, Math.min(ua, ub)), u1 = Math.min(f.len, Math.max(ua, ub));
        if (u1 - u0 < 0.1) continue;
        out.push({ ...o, wall: wid, off: u0, w: u1 - u0, shared: true, from: q.id });
      }
    }
  }
  return out;
}
const roomOpenings = (h, r) => [...(r.openings || []), ...sharedOpenings(h, r)];
/* A way through: a door, or a window down to the floor (a balcony's), which needs the same room in front of it. */
const isWay = (o) => o.kind === 'door' || (o.kind === 'window' && !(o.y > 0.05));

/* What's in the way on the floor plan, as rectangles in the room's own coordinates (x across its width, z along its length, 0 in
   the middle): the furniture (not rugs, not other spaces), each way through's swing (as deep as it is wide), its own and the
   neighbours' through its walls, and each radiator, each from how high (y0, y1): a piece that hangs on the wall leaves the floor
   under it free. it: an item to leave out (the one being placed); h: the home. */
function spaceBlockers(r, it, h) { return blockersOf(h, r, r.items, it); }
function blockersOf(h, r, items, skip) {
  const out = [];
  for (const o of items || r.items) {
    if (o === skip || o.p.kind === 'rug' || o.p.kind === SPACE_KIND) continue;
    const f = fp(o);
    const up = itemUp(o, r);
    out.push({ x0: o.x - f.w / 2, x1: o.x + f.w / 2, z0: o.z - f.d / 2, z1: o.z + f.d / 2, y0: up, y1: up + o.p.h });
  }
  for (const o of roomOpenings(h, r)) if (o.kind !== 'window' || isWay(o)) out.push(openingRect(r, o));
  return out;
}
/* A door's swing, or a radiator, as a rectangle on the room's plan, from the floor to its top. */
function openingRect(r, o) {
  const W = r.w / 2, L = r.l / 2, deep = isWay(o) ? o.w : RADIATOR_DEPTH, [a, b] = alongWall(r, o), y = { y0: 0, y1: (o.y || 0) + o.h };
  if (o.wall === 'back') return { x0: a, x1: b, z0: -L, z1: -L + deep, ...y };
  if (o.wall === 'front') return { x0: a, x1: b, z0: L - deep, z1: L, ...y };
  if (o.wall === 'left') return { x0: -W, x1: -W + deep, z0: a, z1: b, ...y };
  return { x0: W - deep, x1: W, z0: a, z1: b, ...y };
}
/* Where an opening is along its wall, low end first: in x for the back and front walls, in z for the left and right ones. Its off is
   measured from the left as you face the wall from inside the room. */
function alongWall(r, o) {
  const W = r.w / 2, L = r.l / 2;
  if (o.wall === 'back') return [-W + o.off, -W + o.off + o.w];
  if (o.wall === 'front') return [W - o.off - o.w, W - o.off];
  if (o.wall === 'left') return [L - o.off - o.w, L - o.off];
  return [-L + o.off, -L + o.off + o.w];
}
/* The empty box around a space, on the plan: first across the narrower way (the gap between the bed and the wall), then along it, up
   to whatever is in the way, then as high as the room, what hangs over it, or a window's sill when the space stands against a wall under one. null when
   the space sits on furniture or in a door's way. Returns its middle, size (in the space's own width and depth) and whether a sill
   capped it. Plain numbers in and out: no 3D. h: the home, for the neighbours' doors through its walls. */
function gapAround(r, it, h) {
  const W = r.w / 2, L = r.l / 2, E = 0.002, T = 0.01, all = spaceBlockers(r, it, h), obs = all.filter(o => !(o.y0 > 0));
  const [fw, fd] = it.rot % 2 ? [it.p.d, it.p.w] : [it.p.w, it.p.d];
  const b = { x0: it.x - fw / 2, x1: it.x + fw / 2, z0: it.z - fd / 2, z1: it.z + fd / 2 };
  const reach = (ax) => {                // the free stretch along ax, for the box's band across it
    const [lim, a0, a1, c0, c1] = ax === 'x' ? [W, b.x0, b.x1, b.z0, b.z1] : [L, b.z0, b.z1, b.x0, b.x1];
    let lo = -lim, hi = lim;
    for (const o of obs) {
      const [o0, o1, p0, p1] = ax === 'x' ? [o.x0, o.x1, o.z0, o.z1] : [o.z0, o.z1, o.x0, o.x1];
      if (p1 <= c0 + E || p0 >= c1 - E) continue;                   // beside the band: not in the way
      if (o1 <= a0 + E) lo = Math.max(lo, o1); else if (o0 >= a1 - E) hi = Math.min(hi, o0); else return null;
    }
    return [lo, hi];
  };
  const rx = reach('x'), rz = reach('z');
  if (!rx || !rz) return null;
  const first = rx[1] - rx[0] <= rz[1] - rz[0] ? 'x' : 'z', set = (ax, [lo, hi]) => { if (ax === 'x') { b.x0 = lo; b.x1 = hi; } else { b.z0 = lo; b.z1 = hi; } };
  set(first, first === 'x' ? rx : rz);
  const other = first === 'x' ? 'z' : 'x', ro = reach(other);
  if (!ro) return null;
  set(other, ro);
  let top = r.h, sill = false;
  for (const o of all) if (o.y0 > 0 && o.x0 < b.x1 - E && o.x1 > b.x0 + E && o.z0 < b.z1 - E && o.z1 > b.z0 + E) top = Math.min(top, o.y0);
  for (const o of roomOpenings(h, r)) {
    if (o.kind !== 'window' || !(o.y > 0.05)) continue;
    const touches = o.wall === 'back' ? b.z0 <= -L + T : o.wall === 'front' ? b.z1 >= L - T : o.wall === 'left' ? b.x0 <= -W + T : b.x1 >= W - T;
    const [a, c] = alongWall(r, o), [s0, s1] = o.wall === 'back' || o.wall === 'front' ? [b.x0, b.x1] : [b.z0, b.z1];
    if (touches && c > s0 + E && a < s1 - E && o.y < top) { top = o.y; sill = true; }
  }
  const w = mmDown(b.x1 - b.x0), d = mmDown(b.z1 - b.z0);
  if (w < 0.05 || d < 0.05) return null;
  return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, w: it.rot % 2 ? d : w, d: it.rot % 2 ? w : d, h: mmDown(top), sill };
}
/* Where a product goes in a space s, and which way round ({ x, z, rot, p }). The walls the space stands against, the one along its
   longer side first: its back goes to the first of them it fits against, facing into the room (unturned, a piece faces +z, its back
   to the back wall; each quarter turn swings it towards +x: left wall 1, front wall 2, right wall 3), and it's pushed into the
   corner when the space is in one. Against no wall, it stands in the middle, unturned if it fits that way. */
/* A space's sides on the plan (sw along x, sd along z, its box) and the room's walls it touches (0 back, 1 left, 2 front, 3 right),
   the one along its longest side first: the walls placeInSpace tries a piece's back against, in order. */
function spaceSides(r, s) {
  const [sw, sd] = s.rot % 2 ? [s.p.d, s.p.w] : [s.p.w, s.p.d], T = 0.01;
  const box = { x0: s.x - sw / 2, x1: s.x + sw / 2, z0: s.z - sd / 2, z1: s.z + sd / 2 };
  const walls = [[0, box.z0 <= -r.l / 2 + T, sw], [2, box.z1 >= r.l / 2 - T, sw], [1, box.x0 <= -r.w / 2 + T, sd], [3, box.x1 >= r.w / 2 - T, sd]]
    .filter(t => t[1]).sort((a, b) => b[2] - a[2]).map(t => t[0]);
  return { sw, sd, box, walls };
}
/* The most a piece made for space s may be, { w, d, h }: across the side placeInSpace puts its back to (the longest one on a wall,
   else the longer side), as deep as the other side and as high as the space. Made to it, a piece stands just there. */
function spaceLimit(r, s) {
  const { sw, sd, walls } = spaceSides(r, s), alongX = walls.length ? walls[0] % 2 === 0 : sw >= sd;
  return alongX ? { w: sw, d: sd, h: s.p.h } : { w: sd, d: sw, h: s.p.h };
}
function placeInSpace(r, s, p) {
  const { sw, sd, box, walls } = spaceSides(r, s);
  const size = (rot) => (rot % 2 ? [p.d, p.w] : [p.w, p.d]), fits = (rot) => { const [w, d] = size(rot); return w <= sw + FIT_E && d <= sd + FIT_E; };
  const back = walls.find(fits), rot = back !== undefined ? back : fits(0) ? 0 : 1, [w, d] = size(rot), out = { x: s.x, z: s.z, rot, p };
  const done = new Set([back === undefined ? -1 : back % 2]);
  for (const wall of back === undefined ? [] : [back, ...walls.filter(x => x % 2 !== back % 2)]) {
    if (wall !== back && done.has(wall % 2)) continue;
    done.add(wall % 2);
    if (wall === 0) out.z = box.z0 + d / 2; else if (wall === 2) out.z = box.z1 - d / 2; else if (wall === 1) out.x = box.x0 + w / 2; else out.x = box.x1 - w / 2;
  }
  return out;
}
const mmDown = (v) => Math.floor(v * 1000 + 1e-6) / 1000, mmRound = (v) => Math.round(v * 1000) / 1000;

/* ---------- A wall's free stretches ----------
   On a wall's own plan: u along it from its left end (facing it from inside, as an opening's `off`), t in from it. toWall turns a
   rectangle on the room's plan into one on the wall's; fromWall turns it back. */
function toWall(r, wid, b) {
  const W = r.w / 2, L = r.l / 2;
  if (wid === 'back') return { u0: b.x0 + W, u1: b.x1 + W, t0: b.z0 + L, t1: b.z1 + L };
  if (wid === 'front') return { u0: W - b.x1, u1: W - b.x0, t0: L - b.z1, t1: L - b.z0 };
  if (wid === 'left') return { u0: L - b.z1, u1: L - b.z0, t0: b.x0 + W, t1: b.x1 + W };
  return { u0: b.z0 + L, u1: b.z1 + L, t0: W - b.x1, t1: W - b.x0 };
}
function fromWall(r, wid, u0, u1, t0, t1) {
  const W = r.w / 2, L = r.l / 2;
  if (wid === 'back') return { x0: u0 - W, x1: u1 - W, z0: t0 - L, z1: t1 - L };
  if (wid === 'front') return { x0: W - u1, x1: W - u0, z0: L - t1, z1: L - t0 };
  if (wid === 'left') return { x0: t0 - W, x1: t1 - W, z0: L - u1, z1: L - u0 };
  return { x0: W - t1, x1: W - t0, z0: u0 - L, z1: u1 - L };
}
/* The free boxes against a wall: the largest ones that stand on the floor with their back to it, clear of the furniture, the
   swings of the ways through (the room's own and the neighbours'), the radiators and the floor windows, as high as the ceiling or a
   window's sill. Each is { wall, u0, u1, dMax, hMax }: from u0 to u1 along the wall, dMax deep into the room (up to the first thing
   in front of it, or the opposite wall), hMax high. A box is listed only if it can't grow left or right without getting shallower
   or lower, so a wall with a window has one box under the sill and one each side of it to the ceiling, and one with a door near
   the corner a shallow box there beside a deep one. Narrower than 5 cm (snapWalls' distance) isn't free. opts.items: the pieces to
   count (default the room's); opts.skip: one to leave out. Plain numbers in and out.
   opts.from: how high up it starts, for a piece that hangs on the wall: what ends below that isn't in the way, and hMax is what's
   free above it. What hangs over a box is its top, as a sill is, when it starts within RUN_OVER of the wall; further out it's
   counted as in front of it. */
const RUN_MIN = 0.05, RUN_OVER = 0.6;
function freeRuns(h, r, wid, opts = {}) {
  const len = frameLen(r, wid), deep = wid === 'back' || wid === 'front' ? r.l : r.w, E = 0.001, from = opts.from || 0;
  const obs = blockersOf(h, r, opts.items || r.items, opts.skip).filter(b => b.y1 > from + E).map(b => ({ ...toWall(r, wid, b), y0: b.y0 })).filter(b => b.u1 > E && b.u0 < len - E && b.t1 > E && b.t0 < deep);
  const sills = roomOpenings(h, r).filter(o => o.wall === wid && o.kind === 'window' && o.y > 0.05 && o.y + o.h > from + E);
  const cuts = [0, len, ...obs.flatMap(b => [b.u0, b.u1]), ...sills.flatMap(o => [o.off, o.off + o.w])]
    .map(v => Math.min(len, Math.max(0, v))).sort((a, b) => a - b).filter((v, i, a) => i === 0 || v - a[i - 1] > E);
  const cells = [];
  for (let i = 0; i + 1 < cuts.length; i++) {
    const a = cuts[i], b = cuts[i + 1], m = (a + b) / 2;
    let d = deep, top = r.h;
    for (const o of obs) if (o.u0 < m && m < o.u1) { if (o.y0 > from + E && o.t0 < RUN_OVER) top = Math.min(top, o.y0); else d = Math.min(d, Math.max(0, o.t0)); }
    for (const o of sills) if (o.off < m && m < o.off + o.w) { if (o.y > from + E) top = Math.min(top, o.y); else d = 0; }
    cells.push({ a, b, d: d < RUN_MIN || top - from < RUN_MIN ? 0 : d, h: top - from });
  }
  const out = [];
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i].d) continue;
    let d = Infinity, top = Infinity;
    for (let j = i; j < cells.length && cells[j].d; j++) {
      d = Math.min(d, cells[j].d); top = Math.min(top, cells[j].h);
      const next = cells[j + 1], prev = cells[i - 1];
      if (next && next.d >= d && next.h >= top) continue;          // it grows right as it is
      if (prev && prev.d >= d && prev.h >= top) continue;          // it grows left as it is: found from an earlier start
      if (cells[j].b - cells[i].a >= RUN_MIN) out.push({ wall: wid, u0: mmRound(cells[i].a), u1: mmRound(cells[j].b), dMax: mmDown(d), hMax: mmDown(top) });
    }
  }
  return out;
}
/* Where a piece that hangs on the wall can go in room r, at the height it hangs: the place nearest the one asked for, as an item's
   { x, z, rot, wall, u0 }, or null when no wall has room for it at that height. to: { wall, u } (along it, the piece's middle there),
   either left out: any wall, its middle. skip: an item to leave out (the piece itself, moved). */
function hangSpot(h, r, p, to = {}, skip = null) {
  let best = null;
  for (const wall of to.wall ? [to.wall] : WALL_IDS) {
    const from = itemUp({ p }, r), len = frameLen(r, wall), want = to.u === undefined ? len / 2 : to.u;
    for (const s of freeRuns(h, r, wall, { from, skip })) {
      if (s.u1 - s.u0 < p.w - FIT_E || s.dMax < p.d - FIT_E || s.hMax < p.h - FIT_E) continue;
      const u = Math.min(s.u1 - p.w / 2, Math.max(s.u0 + p.w / 2, want)), off = Math.abs(u - want);
      if (!best || off < best.off - 1e-6) best = { wall, u0: u - p.w / 2, off };
    }
  }
  if (!best) return null;
  const b = fromWall(r, best.wall, best.u0, best.u0 + p.w, 0, p.d);
  return { x: mmRound((b.x0 + b.x1) / 2), z: mmRound((b.z0 + b.z1) / 2), rot: ROT_WALL.indexOf(best.wall), wall: best.wall, u0: best.u0 };
}
/* How high a piece h high hangs over what stands there, `over` high (0: nothing): Kobo's usual height (WALL_UP, lower for a tall one, as designBase), or WALL_OVER above it
   when it's taller, and never through the ceiling. */
const WALL_OVER = 0.3;
const hangOver = (r, over, h) => Math.max(0, Math.min(Math.max(over ? over + WALL_OVER : 0, Math.min(WALL_UP, WALL_TOP - h)), r.h - h));
/* A free box as a rectangle on the room's plan, as deep as d (no more than it has). */
const runRect = (r, run, d) => fromWall(r, run.wall, run.u0, run.u1, 0, Math.min(d ?? run.dMax, run.dMax));

/* ---------- Does it go through the door? ----------
   A box goes through an opening if two of its sizes, turned either way, fit the opening's width and height: it goes through along
   the third. That's exact for a box carried straight through; a door's leaf and stops take some of its width, and a turn in a hall
   isn't counted (Ask Kobo says both). dims: { w, d, h }; o: an opening's { w, h }. Gives the way round that leaves most to spare
   (across, up, along, spareW, spareH), or, when none fits, the one that misses by least, with ok false. */
function passesOpening(dims, o) {
  const s = [dims.w, dims.d, dims.h], E = 0.0005;
  let best = null;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    if (i === j) continue;
    const across = s[i], up = s[j], along = s[3 - i - j], spareW = o.w - across, spareH = o.h - up;
    const ok = spareW >= -E && spareH >= -E, score = ok ? Math.min(spareW, spareH) : -(Math.max(0, -spareW) + Math.max(0, -spareH));
    if (!best || (ok && !best.ok) || (ok === best.ok && score > best.score)) best = { ok, across, up, along, spareW, spareH, score };
  }
  const { score, ...out } = best;
  return out;
}

/* ---------- Finding something that fits ----------
   searchText: lower case with no accents, so "comoda" finds "cómoda" and "salon" finds "Salón". */
const searchText = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
/* What a piece is for, finer than its kind: a chest of drawers and a bedside table are both dressers. Each role: its id, its name,
   the kinds it's found in and a pattern on the name as searchText leaves it (IKEA España's Spanish names, and the English words a
   vendor might use). A product takes the first role that matches, so the order matters, and each kind's last role takes the rest. */
const FIND_ROLES = [
  ['changing-table', 'Changing table', ['dresser', 'table'], /cambiador|changing/],
  ['bedside', 'Bedside table', ['dresser', 'table'], /mesita de noche|bedside|nightstand/],
  ['shoes', 'Shoe cabinet', ['dresser', 'bookcase', 'wardrobe'], /zapatero|shoe/],
  ['tv', 'TV bench', ['dresser', 'bookcase', 'table'], /mueble tv|\btv\b/],
  ['chest', 'Chest of drawers or other cabinet', ['dresser'], /./],
  ['desk', 'Desk', ['table'], /escritorio|desk/],
  ['coffee-table', 'Coffee table', ['table'], /mesa de centro|coffee/],
  ['side-table', 'Side table', ['table'], /mesa auxiliar|side table/],
  ['dressing-table', 'Dressing table', ['table'], /tocador|dressing/],
  ['table', 'Dining or other table', ['table'], /./],
  ['sofa-bed', 'Sofa bed', ['sofa'], /sofa cama|sofa bed/],
  ['armchair', 'Armchair', ['sofa'], /sillon|armchair/],
  ['sofa', 'Sofa', ['sofa'], /./],
  ['desk-chair', 'Desk chair', ['chair'], /silla (de trabajo|giratoria|gaming)|office|desk chair|swivel/],
  ['chair', 'Chair', ['chair'], /./],
  ['day-bed', 'Day bed', ['bed'], /divan|day ?bed/],
  ['bed', 'Bed', ['bed'], /./],
  ['cot', 'Cot', ['cot'], /./],
  ['wardrobe', 'Wardrobe', ['wardrobe'], /./],
  ['toy-storage', 'Toy storage', ['bookcase'], /almacenaje con cajas|toy/],
  ['display-cabinet', 'Display cabinet', ['bookcase'], /vitrina|display/],
  ['bookcase', 'Bookcase or shelves', ['bookcase'], /./],
  ['lamp', 'Floor lamp', ['lamp'], /./],
  ['rug', 'Rug', ['rug'], /./],
  ['plant', 'Plant', ['plant'], /./],
  ['box', 'Other piece', ['box'], /./],
].map(([id, name, kinds, re]) => ({ id, name, kinds, re }));
function pieceRole(p) {
  const n = searchText(p.name), r = FIND_ROLES.find(x => x.kinds.includes(p.kind) && x.re.test(n));
  return r ? r.id : null;
}

/* ---------- Searching by keywords ----------
   What the search boxes (the Catalogue, Add furniture, the pickers) match, with no AI (the owner, 14 December 2026: "search should
   not require ai"): each word on its own, as searchText leaves it, and every word somewhere in what the product is. A word matches a
   whole word or the start of one ("comod" finds "cómoda"), with a final s, or es after a consonant, also tried off ("drawers",
   "sillones"); inside a word of the name too ("lax" finds KALLAX), as the boxes always matched. Letters and numbers side by side are
   words apart ("RAL7016", "140x200"). Little words (SEARCH_STOP) are left out unless they're all there is. Beyond its own words, a
   product is what it's for in English (its role's name, FIND_ROLES, else its kind's, kindName), its colour family in English and
   Spanish (FAMILY_WORDS, from its colour: furnFam, paintFam), its RAL, the numbers of its description (IKEA's is its size,
   "140x200 cm": its words would make a colour chart's whole range match "matt"); more broadly its kind (a bedside table is a dresser,
   whose kind is called Chest of drawers) and group; and what else it comes in (its other variants' names and colours). A word scores
   in each of those it's found in, the name most, then what it's for, its kind, what it comes in (SEARCH_SCORE: "table" is a dining
   table's role and kind, a bedside table's role only); ties keep the list's order. */
const SEARCH_STOP = new Set(['a', 'an', 'the', 'of', 'for', 'to', 'in', 'on', 'and', 'or', 'with', 'x', 'de', 'del', 'el', 'la', 'los', 'las', 'un', 'una', 'y', 'o', 'en', 'con', 'para']);
const FAMILY_WORDS = { white: 'white blanco blanca', grey: 'grey gray black gris negro negra', neutral: 'beige beis brown marron', yellow: 'yellow amarillo amarilla',
  orange: 'orange naranja', red: 'red rojo roja', pink: 'pink rosa', purple: 'purple violet lilac morado morada lila violeta', blue: 'blue azul', green: 'green verde' };
/* A word's score in each part: a whole word, or the start of one, in the name, in what it's for and its own facts, in its kind, in
   what else it comes in; and inside a word of the name. A name's whole word outscores the rest together (a word is never in a kind
   and what a product comes in both), so what the cards say comes first. */
const SEARCH_SCORE = [['name', 12, 8], ['own', 6, 5], ['kind', 4, 3], ['comes', 3, 2]], SEARCH_INSIDE = 2;
const searchTokens = (s) => searchText(s).replace(/(\p{L})(?=\p{N})/gu, '$1 ').replace(/(\p{N})(?=\p{L})/gu, '$1 ').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/* A product's words, each part as one string with a space either side (so " word " is a whole word, " wo" the start of one). Kept
   per product: the shops' products stay the same objects until a shop changes (allProducts), and the boxes search on every key. */
const searchHays = new WeakMap();
function searchHay(p) {
  if (searchHays.has(p)) return searchHays.get(p);
  const k = p.kind, placed = placeable(p), hex = HEX.test(p.color || '');
  const role = placed ? FIND_ROLES.find(r => r.id === pieceRole(p)) : null;
  const fam = !hex ? null : placed ? furnFam(p) : ['paint', 'fabric', 'film'].includes(k) ? paintFam(p) : null;
  const words = (xs) => ` ${xs.filter(Boolean).flatMap(searchTokens).join(' ')} `;
  const h = {
    name: words([p.name]),
    own: words([role ? role.name : kindName(k), p.shop, p.line, p.material, ...['paint', 'film', 'fabric'].map(t => p[t] && p[t].code),
      p.ral && `RAL ${p.ral.code} ${p.ral.name}`, FAMILY_WORDS[fam], ...(String(p.about || '').match(/\d+/g) || [])]),
    kind: words([k, role && kindName(k), GROUPS.find(([id]) => id === groupOf(k))[1]]),
    comes: words(Array.isArray(p.variants) && p.variants.length ? p.variants.filter(v => v !== variantNow(p))
      .flatMap(v => [...(v.pick || []), v.design, placed && HEX.test(v.color || '') ? FAMILY_WORDS[furnFam({ color: v.color })] : '']) : []),
  };
  h.all = h.name + h.own + h.kind + h.comes;
  searchHays.set(p, h);
  return h;
}
/* A search's words, each with the forms it may take (as typed, and without a plural's s or es). */
function searchQuery(q) {
  const all = searchTokens(q), kept = all.filter(w => !SEARCH_STOP.has(w));
  return (kept.length ? kept : all).map(w => [w, ...(w.length >= 4 && w.endsWith('s') ? [w.slice(0, -1)] : []), ...(w.length >= 5 && /[^aeiou]es$/.test(w) ? [w.slice(0, -2)] : [])]);
}
/* How well one word (its forms) matches a product's words: what it scores in each part it's in, for its best form; 0 when nowhere. */
function searchScore(h, forms) {
  let best = 0;
  for (const w of forms) {
    if (!h.all.includes(w)) continue;
    let s = 0;
    for (const [part, whole, start] of SEARCH_SCORE) s += h[part].includes(` ${w} `) ? whole : h[part].includes(` ${w}`) ? start : 0;
    if (!h.name.includes(` ${w}`) && w.length >= 3 && h.name.includes(w)) s += SEARCH_INSIDE;
    best = Math.max(best, s);
  }
  return best;
}
/* How well a product answers a search's words (searchQuery): every word must match somewhere, or 0. */
function keywordScore(p, words) {
  const h = searchHay(p);
  let score = 0;
  for (const forms of words) { const s = searchScore(h, forms); if (!s) return 0; score += s; }
  return score;
}
/* The products of pool that answer q, best first: always a new list, the pool's own order when q has no words. */
function keywordSearch(pool, q) {
  const words = searchQuery(q);
  if (!words.length) return pool.slice();
  const hits = [];
  pool.forEach((p, i) => { const s = keywordScore(p, words); if (s) hits.push([s, i, p]); });
  return hits.sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(x => x[2]);
}
/* ---------- Search by meaning, with the keywords (the site's GET /api/search, infra/lambda/search.mjs; useSearch in ui/parts.jsx) ----------
   meaningText: the words as that search takes them, and CloudFront keys its answers on (searchNorm in search.mjs, held equal by a
   test): lower case, composed, spaces collapsed, accents kept (folding them would make other Spanish words: año, ano). It's asked
   for SEARCH_MIN to SEARCH_MAX characters. */
const meaningText = (q) => String(q ?? '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();
const SEARCH_MIN = 3, SEARCH_MAX = 100;
/* An answer's hits ([[ref, score]], nearest first) as the products of pool they name, each [p, score]: what the pool doesn't have
   (filtered out, or not sold here) and anything misshapen left out. */
function meaningHits(pool, hits) {
  if (!Array.isArray(hits) || !hits.length) return [];
  const byRef = new Map(pool.map(p => [p.ref, p]));
  return hits.filter(h => Array.isArray(h) && typeof h[0] === 'string' && typeof h[1] === 'number' && isFinite(h[1]) && byRef.has(h[0]))
    .map(([ref, s]) => [byRef.get(ref), s]);
}
/* TODO(owner): how the two lists become one, which decides how search feels. words: the keyword hits, best first (keywordSearch);
   meaning: [p, score] for the products nearest the words' meaning, nearest first (meaningHits; the score a cosine, from the
   server's floor up to 1). Gives one list of products, each once.
   - What ships: the keyword hits first, in their order, then what only the meaning found, nearest first. What's on screen never
     moves when the meaning arrives, a third of a second after the keywords; it only grows underneath.
   - The alternative: reciprocal rank fusion (Cormack, Clarke and Büttcher, SIGIR 2009, k = 60): each product scores the sum of
     1 / (60 + its rank) over the lists it's in. One ranking, better when the keywords are weak (another language, a typo), but the
     cards reorder as the meaning arrives. */
function searchBlend(words, meaning) {
  const seen = new Set(words);
  return [...words, ...meaning.map(([p]) => p).filter(p => !seen.has(p) && seen.add(p))];
}
/* The meaning search's answers this session, by the words as it takes them (meaningText): the last SEARCH_KEEP asked, the oldest
   out first, so typing back and forth in a box, or Ask Kobo looking for what a box looked for, asks nothing. One that fails isn't
   kept, so the next try asks again. */
const SEARCH_KEEP = 100, searchAnswers = new Map();
/* Whether words, as meaningText leaves them, may be searched by meaning: the site has search on (config.json's `search`,
   S.cloud.search) and they're SEARCH_MIN to SEARCH_MAX characters. */
const meaningCan = (key) => !!(S.cloud && S.cloud.search) && key.length >= SEARCH_MIN && key.length <= SEARCH_MAX;
/* The meaning search's hits for the words ([[ref, score]], nearest first), when they can be searched so (meaningCan): the session's
   answer, else the site's when the device is online; [] when they can't be, or the asking fails. */
async function meaningSearch(q) {
  const key = meaningText(q);
  if (!meaningCan(key)) return [];
  if (searchAnswers.has(key)) return searchAnswers.get(key);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return [];
  try {
    const r = await S.cloud.search(key), hits = r && Array.isArray(r.hits) ? r.hits : [];
    searchAnswers.set(key, hits);
    if (searchAnswers.size > SEARCH_KEEP) searchAnswers.delete(searchAnswers.keys().next().value);
    return hits;
  } catch (e) {
    return [];
  }
}
/* A bed's or a cot's mattress, as its shop names it ("140x200 cm", "Double bed 160 × 200"): { w, l } in cm, or null. */
function mattressOf(p) {
  const m = /(\d{2,3})\s*[x×]\s*(\d{2,3})/.exec(`${p.about || ''} ${p.name || ''}`);
  return m && ['bed', 'cot'].includes(p.kind) ? { w: +m[1], l: +m[2] } : null;
}
/* The product in a colour family, as itself or as one of its variants (a grey sofa: KIVIK in its grey cover); null when it comes
   in none. */
function inFamily(p, fam) {
  if (!fam || fam === 'all' || furnFam(p) === fam) return p;
  const v = Array.isArray(p.variants) && p.variants.find(x => x && x.id !== p.id && HEX.test(x.color || '') && furnFam({ color: x.color }) === fam);
  return v ? withVariant(p, v.id) : null;
}
/* How a product stands in a space { w, d, h, wall }: the way round that fits (not turned when it fits both ways; never turned when
   `wall`, a stretch it backs onto), with what's left each way; else the way that misses by least, with by how much. A rug only
   needs the floor. */
function fitIn(p, s) {
  const ways = s.wall ? [false] : [false, true];
  let best = null;
  for (const turned of ways) {
    const [a, b] = turned ? [p.d, p.w] : [p.w, p.d], spare = { w: s.w - a, d: s.d - b, h: p.kind === 'rug' ? 0 : s.h - p.h };
    const over = { w: Math.max(0, -spare.w), d: Math.max(0, -spare.d), h: Math.max(0, -spare.h) }, miss = over.w + over.d + over.h;
    const ok = over.w <= FIT_E && over.d <= FIT_E && over.h <= FIT_E, fill = (a * b) / (s.w * s.d) * (p.kind === 'rug' ? 1 : p.h / s.h);
    if (!best || (ok && !best.ok) || (!ok && !best.ok && miss < best.miss)) best = { ok, turned, spare, over, miss, fill };
  }
  return best;
}
/* Products that answer "a grey sofa under €500 for that wall". q: role (FIND_ROLES) or kind; words (matched as the search boxes
   match them, keywordSearch: each somewhere in what the product is, its name and line, what it's for in English, its colour's
   family; the best matches first), or among (products to look through instead, in their order: the nearest by meaning, askFind);
   colour (a family of PAINT_FAMILIES: a product with a variant in it comes as that variant); maxPrice (€; a product with no price
   doesn't pass); shop (part of its shop's name); mattress (a bed's mattress width in cm, as its shop gives it); space ({ w, d, h,
   wall }, wall true for a stretch it backs onto), or spaces (several such boxes, a stretch of wall and its parts: each product is
   measured in the one it fills fullest, else the one it misses least, fitBest); sort: 'fills' (fills its space most; with no
   space, the order of the words' matches, else the catalogue's own) or 'price'; n (1 to 6); basics: Kobo's basics too (they're to
   make, not to buy); all: every match, not n (furnish.js picks among them). Gives `items` (each { p, turned, spare, box }: box,
   the index of its space in spaces, 0 with one), `total` (how many fit), `matched` (how many pass the rest, space aside) and, when
   none fits, `near`: the three that miss by least, each with `over`, how much too big it is each way, and its box. */
function fitBest(p, boxes) {
  let best = null;
  boxes.forEach((s, box) => {
    const f = fitIn(p, s);
    if (!best || (f.ok && (!best.ok || f.fill > best.fill)) || (!f.ok && !best.ok && f.miss < best.miss)) best = { ...f, box };
  });
  return best;
}
function findProducts(pool, q) {
  const role = q.role ? FIND_ROLES.find(r => r.id === q.role) : null, kinds = role ? role.kinds : q.kind ? [q.kind] : null;
  const boxes = q.spaces && q.spaces.length ? q.spaces : q.space ? [q.space] : null;
  const shop = searchText(q.shop).trim(), n = q.all ? Infinity : Math.max(1, Math.min(6, q.n || 6));
  const all = [], own = new Set(pool.map(p => `${p.shopId}|${p.id}`));     // a variant that's also a product of its own comes as that product
  // what to look through, in its order: what the words match (best first), what a search by meaning gave, or the whole pool
  const list = q.among || (q.words ? keywordSearch(pool, q.words) : pool);
  list.forEach((p0, order) => {
    if (!placeable(p0) || p0.kind === SPACE_KIND || (!q.basics && p0.shop === 'Kobo basics') || (kinds && !kinds.includes(p0.kind)) || (role && pieceRole(p0) !== role.id)) return;
    if (shop && !searchText(p0.shop).includes(shop)) return;
    if (q.mattress) { const m = mattressOf(p0); if (!m || Math.abs(m.w - q.mattress) > 1) return; }
    const p = inFamily(p0, q.colour);
    if (!p || (p !== p0 && own.has(`${p0.shopId}|${p.variant}`)) || (q.maxPrice && !(p.price !== null && p.price !== undefined && p.price <= q.maxPrice))) return;
    all.push({ p, order, fit: boxes ? fitBest(p, boxes) : null });
  });
  const ok = all.filter(c => !c.fit || c.fit.ok);
  const price = (c) => (typeof c.p.price === 'number' ? c.p.price : Infinity);
  ok.sort(q.sort === 'price' ? (a, b) => price(a) - price(b) || a.order - b.order : boxes ? (a, b) => b.fit.fill - a.fit.fill || a.order - b.order : (a, b) => a.order - b.order);
  const near = ok.length || !boxes ? [] : all.slice().sort((a, b) => a.fit.miss - b.fit.miss || a.order - b.order).slice(0, 3)
    .map(c => ({ p: c.p, turned: c.fit.turned, over: c.fit.over, box: c.fit.box }));
  return { items: ok.slice(0, n).map(c => ({ p: c.p, turned: !!(c.fit && c.fit.turned), spare: c.fit ? c.fit.spare : null, box: c.fit ? c.fit.box : 0 })), total: ok.length, matched: all.length, near };
}

/* ---------- Products like another ----------
   How unlike two products are: 0, the same. TODO(owner): this is what "one like this" means in Kobo. The default: size first (each
   side's difference as a share of the longer of the two, a rug's thickness aside), then colour (CIEDE2000: 40 apart, white against oak,
   counts as much as twice as wide), then price (half), and a little for another series (IKEA's names: another KALLAX, HEMNES or MALM
   looks the part). Kobo knows no shapes or styles, so it can't weigh them. LIKE_ENOUGH: up to this, a product stands in for the one
   asked for; past it, only when none this alike can. */
const LIKE_ENOUGH = 0.8;
const productSeries = (p) => (String(p.name || '').match(/^\p{Lu}[\p{Lu}\d]{2,}(?![\p{L}\d])/u) || [''])[0];
function productUnlike(p, q) {
  const part = (a, b) => (a > 0 && b > 0 ? Math.abs(a - b) / Math.max(a, b) : 0);
  const size = part(p.w, q.w) + part(p.d, q.d) + (p.kind === 'rug' ? 0 : part(p.h, q.h));
  const colour = HEX.test(p.color || '') && HEX.test(q.color || '') ? Math.min(1, deltaE00(hexLab(p.color), hexLab(q.color)) / 40) : 0.5;
  return size + colour + part(p.price, q.price) / 2 + (productSeries(p) && productSeries(p) === productSeries(q) ? 0 : 0.2);
}
/* The products a find gives (opts: findProducts'), the most like q first, each as its variant nearest q unless a colour is asked for:
   { p, k: how unlike }. q itself comes first when it's among them; a piece of Kobo's basics gives real products like it. */
function productsLike(pool, q, opts = {}) {
  const own = new Set(pool.map(p => `${p.shopId}|${p.id}`)), role = opts.role || (opts.kind ? null : pieceRole(q));
  return findProducts(pool, { ...opts, role, kind: role ? undefined : opts.kind || q.kind, all: true }).items.map(({ p }, i) => {
    const as = opts.colour || !Array.isArray(p.variants) ? [] : p.variants.filter(v => v.id !== p.id && !own.has(`${p.shopId}|${v.id}`)).map(v => withVariant(p, v.id))
      .filter(v => v && (!opts.maxPrice || (typeof v.price === 'number' && v.price <= opts.maxPrice)));
    return [p, ...as].map(v => ({ p: v, i, k: productUnlike(v, q) + (furnishId(v) === furnishId(q) ? 0 : 0.01) })).reduce((a, b) => (b.k < a.k ? b : a));
  }).sort((a, b) => a.k - b.k || a.i - b.i).map(({ p, k }) => ({ p, k }));
}
