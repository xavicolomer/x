/* =====================================================================
   Spaces to fill: "I have room between the wall and the bed: what fits there?"
   - In the studio, "Find what fits a space" adds a space (an item whose p.kind is SPACE_KIND, engine.js): a see-through box you drag
     into the gap. "Fill the gap" stretches it to the walls and furniture around it (gapAround), keeping clear of a door's swing
     and a radiator, and stops under a window's sill. "Find what fits" lists what fits in it, turned either way, and "Put it here"
     puts the piece in its place, its back to the wall it stands against.
   - The same filters (category, colour, price, shop) in Add furniture and the Catalogue, which also has "Fits in" sizes.
   A space isn't bought, published or counted: the shopping list, publish() and roomSummary() leave it out.
   ===================================================================== */
const FIT_E = 0.001, RADIATOR_DEPTH = 0.12, PRICE_STEPS = [50, 100, 200, 500, 1000];
/* Whether a product fits in a space { w, d, h }, standing up, turned either way. Rugs go under things: never asked for here. */
const fitsIn = (p, s) => p.kind !== 'rug' && p.h <= s.h + FIT_E && ((p.w <= s.w + FIT_E && p.d <= s.d + FIT_E) || (p.d <= s.w + FIT_E && p.w <= s.d + FIT_E));
/* How much of the space it takes, 0 to 1: the list shows the ones that fill it most first. */
const spaceUse = (p, s) => (p.w * p.d * p.h) / (s.w * s.d * s.h);
/* A room's furniture, as the counts say it ("2 pieces"): its spaces aren't pieces. */
const pieceCount = (r) => r.items.filter(i => i.p.kind !== SPACE_KIND).length;

function addSpace() {
  if (!studio || studio.mode !== 'edit') return;
  if (!studio.room) { toast('Pick a room first, then measure a space in it.'); return; }
  const r = studio.room, it = { id: newId('i'), x: 0, z: 0, rot: 0,
    p: cleanProduct({ kind: SPACE_KIND, name: 'Space to fill', w: 0.4, d: 0.4, h: Math.min(0.75, r.h), color: '#2c6b58', ref: 'space:', editable: true }) };
  ctx(r);
  const c = freeSpot(r, it); it.x = c.x; it.z = c.z;
  r.items.push(it);
  syncItems(); selectItem(it.id); changed(false);
  if (studio.tab === 'room') renderPane();
  toast('Drag the green box into the gap, then Fill the gap.');
}
/* A space's panel (drawProps hands it over): its size, Fill the gap, Find what fits. */
function spaceProps(it, edit) {
  const p = it.p;
  return `<div class="pr-head"><div class="pr-top"><h3 id="pr-name"></h3><button type="button" class="btn small" data-pr="close" aria-label="Close">×</button></div></div>
    <p class="note">${edit ? 'Drag it into a gap, like the one between the bed and the wall. Fill the gap stretches it to the walls and furniture around it; lower it if something hangs above.' : 'A space measured to fill.'}</p>
    <dl class="kv"><dt>Size</dt><dd class="num">${uDims(p.w, p.d, p.h)}</dd></dl>
    ${edit ? `<div class="fields">${lenField('Width', 'pw', p.w, 'data-k="w" min="5" max="800"', '', 'in')}${lenField('Depth', 'pw', p.d, 'data-k="d" min="5" max="800"', '', 'in')}${lenField('Height', 'pw', p.h, 'data-k="h" min="1" max="400"', '', 'in')}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn small" data-pr="fill">Fill the gap</button><button type="button" class="btn small primary" data-pr="fits">Find what fits</button><button type="button" class="btn small danger" data-pr="del">Remove</button></div>` : ''}
    <p class="note">It isn’t furniture: the shopping list and what you publish leave it out.</p>`;
}
function fillSpace(r, it) {
  const g = gapAround(r, it);
  if (!g) { toast('It’s on furniture or in a door’s way. Drag it into the empty gap first.'); return; }
  Object.assign(it, { x: g.x, z: g.z }); Object.assign(it.p, { w: g.w, d: g.d, h: g.h });
  ctx(r); buildItem(it); showSelection(); changed(false); renderProps();
  if (studio.tab === 'room') renderPane();          // the furniture list shows its new size
  toast(`Filled: ${uDims(g.w, g.d, g.h)}${g.sill ? ', up to the window sill' : ''}. Lower it if something hangs above.`);
}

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
/* The piece picked in "Find what fits" takes the space's place (placeInSpace), then the space goes. */
function putInSpace(ref, spaceId) {
  const f = findItem(spaceId), p = allProducts().find(x => x.ref === ref);
  if (!f || !p || !studio || studio.mode !== 'edit') return;
  const r = f.r, s = f.it, it = { id: newId('i'), ...placeInSpace(r, s, cleanProduct(p)) };
  track('add_to_room', { item_id: gaRef(p.ref), item_category: p.kind });
  r.items = r.items.filter(i => i !== s); r.items.push(it);
  ctx(r); syncItems(); selectItem(it.id); changed(false);
  if (studio.tab === 'room') renderPane();
  toast('It’s in. Undo brings the space back.');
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

/* ---------- Filters: colour, price and shop, beside the category chips ----------
   Colour is the family of the product's colour, as paints sort (paintFam), so every shop's sorts the same way; except that a muted
   orange or yellow on furniture is wood, so it's with the beiges and browns. Only the colours and shops that the list has are
   offered. Price keeps only products with a price at or under it. */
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
function furnFilters(pool, f) {
  const fams = PAINT_FAMILIES.filter(([k]) => pool.some(p => furnFam(p) === k));
  const shops = [...new Set(pool.map(p => p.shop).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const sel = (label, k, opts) => `<label class="field"><span>${label}</span><span class="in"><select data-ff="${k}">${opts}</select></span></label>`;
  return sel('Colour', 'colour', `<option value="all">Any colour</option>${fams.map(([k, n]) => `<option value="${k}"${f.colour === k ? ' selected' : ''}>${n}</option>`).join('')}`)
    + sel('Price', 'price', `<option value="0">Any price</option>${PRICE_STEPS.map(v => `<option value="${v}"${f.price === v ? ' selected' : ''}>Up to ${v.toLocaleString(undefined, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })}</option>`).join('')}`)
    + (shops.length > 1 ? sel('Shop', 'shop', `<option value="">Any shop</option>${shops.map(s => `<option value="${esc(s)}"${f.shop === s ? ' selected' : ''}>${esc(s)}</option>`).join('')}`) : '');
}
const furnMatch = (p, f) => (f.colour === 'all' || furnFam(p) === f.colour) && (!f.price || (p.price !== null && p.price <= f.price)) && (!f.shop || p.shop === f.shop);
/* A filter's select changed: its value into f; false when it wasn't one. */
function readFurnFilter(el, f) {
  const k = el && el.dataset && el.dataset.ff;
  if (!k) return false;
  f[k] = k === 'price' ? +el.value || 0 : el.value;
  return true;
}

/* ---------- The Catalogue's filters: Fits in (any of width, depth, height) and the three above ----------
   Shown for what goes in rooms (Everything, Furniture, Lights, Decoration); set, they keep only that. */
const catFilt = { colour: 'all', price: 0, shop: '', fit: { w: 0, d: 0, h: 0 } };
let catFiltKey = '';
const catFiltOn = () => ['all', 'furniture', 'lights', 'decor'].includes(catGroup);
const catFiltSet = () => catFilt.colour !== 'all' || !!catFilt.price || !!catFilt.shop || !!(catFilt.fit.w || catFilt.fit.d || catFilt.fit.h);
function catFiltOk(p) {
  if (!catFiltOn() || !catFiltSet()) return true;
  const fit = catFilt.fit;
  return placeable(p) && furnMatch(p, catFilt) && (!(fit.w || fit.d || fit.h) || fitsIn(p, { w: fit.w || 99, d: fit.d || 99, h: fit.h || 99 }));
}
/* Drawn again only when the category or the units change, so a field being typed in keeps its place. */
function drawCatFilters() {
  const el = $('cat-filters'); if (!el) return;
  const key = `${catGroup}|${catKind}|${unitSys()}`;
  el.hidden = !catFiltOn();
  if (el.hidden || key === catFiltKey) return;
  catFiltKey = key;
  const pool = allProducts().filter(p => placeable(p) && inGroup(p, { group: catGroup, kind: catKind })), v = catFilt.fit;
  const fin = (k, label) => `<label class="field"><span>${label}</span><span class="in">${imperial()
    ? `<input type="text" data-cf="${k}" size="7" autocomplete="off" value="${v[k] ? esc(uLen(v[k], 'in')) : ''}" placeholder="Any" title="${LEN_HINT}">`
    : `<input type="number" inputmode="decimal" data-cf="${k}" min="1" max="800" style="width:5.5em" value="${v[k] ? cm(v[k]) : ''}" placeholder="Any"><span class="u">cm</span>`}</span></label>`;
  el.innerHTML = `<span class="sec-h" style="align-self:center">Fits in</span>${fin('w', 'Width')}${fin('d', 'Depth')}${fin('h', 'Height')}${furnFilters(pool, catFilt)}`;
}
$('cat-filters').addEventListener('change', (e) => {
  const k = e.target.dataset.cf;
  if (k) { const s = e.target.value.trim(), m = s ? readLen(s) : 0; catFilt.fit[k] = m > 0 && m <= 8 ? m : 0; if (s && !catFilt.fit[k]) e.target.value = ''; }
  else if (!readFurnFilter(e.target, catFilt)) return;
  catLimit = 0; renderCatalogue();
});
