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

/* What's in the way on the floor plan, as rectangles in the room's own coordinates (x across its width, z along its length, 0 in
   the middle): the furniture (not rugs, not other spaces), each door's swing (as deep as the door is wide) and each radiator. */
function spaceBlockers(r, it) {
  const W = r.w / 2, L = r.l / 2, out = [];
  for (const o of r.items) {
    if (o === it || o.p.kind === 'rug' || o.p.kind === SPACE_KIND) continue;
    const [w, d] = o.rot % 2 ? [o.p.d, o.p.w] : [o.p.w, o.p.d];
    out.push({ x0: o.x - w / 2, x1: o.x + w / 2, z0: o.z - d / 2, z1: o.z + d / 2 });
  }
  for (const o of r.openings || []) {
    if (o.kind === 'window') continue;
    const deep = o.kind === 'door' ? o.w : RADIATOR_DEPTH, [a, b] = alongWall(r, o);
    if (o.wall === 'back') out.push({ x0: a, x1: b, z0: -L, z1: -L + deep });
    else if (o.wall === 'front') out.push({ x0: a, x1: b, z0: L - deep, z1: L });
    else if (o.wall === 'left') out.push({ x0: -W, x1: -W + deep, z0: a, z1: b });
    else out.push({ x0: W - deep, x1: W, z0: a, z1: b });
  }
  return out;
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
   to whatever is in the way, then as high as the room, or a window's sill when the space stands against a wall under one. null when
   the space sits on furniture or in a door's way. Returns its middle, size (in the space's own width and depth) and whether a sill
   capped it. Plain numbers in and out: no 3D. */
function gapAround(r, it) {
  const W = r.w / 2, L = r.l / 2, E = 0.002, T = 0.01, obs = spaceBlockers(r, it);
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
  let h = r.h, sill = false;
  for (const o of r.openings || []) {
    if (o.kind !== 'window' || !(o.y > 0.05)) continue;
    const touches = o.wall === 'back' ? b.z0 <= -L + T : o.wall === 'front' ? b.z1 >= L - T : o.wall === 'left' ? b.x0 <= -W + T : b.x1 >= W - T;
    const [a, c] = alongWall(r, o), [s0, s1] = o.wall === 'back' || o.wall === 'front' ? [b.x0, b.x1] : [b.z0, b.z1];
    if (touches && c > s0 + E && a < s1 - E && o.y < h) { h = o.y; sill = true; }
  }
  const mm = (v) => Math.floor(v * 1000 + 1e-6) / 1000, w = mm(b.x1 - b.x0), d = mm(b.z1 - b.z0);
  if (w < 0.05 || d < 0.05) return null;
  return { x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, w: it.rot % 2 ? d : w, d: it.rot % 2 ? w : d, h: mm(h), sill };
}
/* Where a product goes in a space s, and which way round ({ x, z, rot, p }). The walls the space stands against, the one along its
   longer side first: its back goes to the first of them it fits against, facing into the room (unturned, a piece faces +z, its back
   to the back wall; each quarter turn swings it towards +x: left wall 1, front wall 2, right wall 3), and it's pushed into the
   corner when the space is in one. Against no wall, it stands in the middle, unturned if it fits that way. */
function placeInSpace(r, s, p) {
  const [sw, sd] = s.rot % 2 ? [s.p.d, s.p.w] : [s.p.w, s.p.d], T = 0.01;
  const box = { x0: s.x - sw / 2, x1: s.x + sw / 2, z0: s.z - sd / 2, z1: s.z + sd / 2 };
  const size = (rot) => (rot % 2 ? [p.d, p.w] : [p.w, p.d]), fits = (rot) => { const [w, d] = size(rot); return w <= sw + FIT_E && d <= sd + FIT_E; };
  const walls = [[0, box.z0 <= -r.l / 2 + T, sw], [2, box.z1 >= r.l / 2 - T, sw], [1, box.x0 <= -r.w / 2 + T, sd], [3, box.x1 >= r.w / 2 - T, sd]]
    .filter(t => t[1]).sort((a, b) => b[2] - a[2]).map(t => t[0]);
  const back = walls.find(fits), rot = back !== undefined ? back : fits(0) ? 0 : 1, [w, d] = size(rot), out = { x: s.x, z: s.z, rot, p };
  const done = new Set([back === undefined ? -1 : back % 2]);
  for (const wall of back === undefined ? [] : [back, ...walls.filter(x => x % 2 !== back % 2)]) {
    if (wall !== back && done.has(wall % 2)) continue;
    done.add(wall % 2);
    if (wall === 0) out.z = box.z0 + d / 2; else if (wall === 2) out.z = box.z1 - d / 2; else if (wall === 1) out.x = box.x0 + w / 2; else out.x = box.x1 - w / 2;
  }
  return out;
}
