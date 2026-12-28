/* =====================================================================
   Describe it: a Kobo cabinet as a design, the small shape a person's words are turned into (by DeepSeek, through the API's
   /me/design route, infra/lambda/design.mjs) and that Kobo's own code builds: cabinetKit (kits.js) its parts, holes, cut plan, steps
   and cost, buildCabinet (engine.js) its 3D in the room. The model only ever edits the design, as a patch; it never works out a
   part, a cut or where a hole goes. Every patch is cleaned (cleanDesign) and checked (designChecks) here, and the checks that fail
   go back to the model to fix (designAsk).
   A design, lengths in metres, rows from the top down:
     { v: 1, size: {w, d, h}, base: {type: legs|plinth|castors|none|wall, h}, board: {main: <board ref>|null, back: <board ref>|null},
       rows: [{h: "1fr"|metres, fill: drawer|open|door|closed, opens?: down|fold, doors?: 1|2, hinge?: left|right, shelves?: 1-3, led?: true}],
       runners: <RUNNERS key>, hinges: <HINGES key>, drawerLen: null|metres, pull: knob|handle|none, ledTone: warm|neutral|cool,
       lid?: true, holes: [{on: top|bottom|back|left|right, u, v, dia}] }
   A door row is closed by inset doors (doorLeaves), opening the way its opens says (left out: to the side):
   - to the side, on concealed hinges: one door, or two when it says so or is over 60 cm across inside; a single door hangs on its
     hinge side (the left when it doesn't say);
   - down: one flap across the row, hinged at its bottom edge, that comes down level on its stays (a desk, a bar);
   - fold: folding doors, each two leaves hinged together, the first on concealed hinges on the side, the second folding back
     against it as it opens: one, or two when it says so or is over 1.2 m across inside; a single one hangs on its hinge side.
   shelves are the loose shelves behind the doors. led: an LED strip under the board above an open or door row, near its front, in
   the design's ledTone. A closed row is shut by a fixed front that never opens.
   base wall: it hangs on the wall, nothing under it, and h is how high: its underside above the floor (hangsAt; the piece's own size
   and rows count from its underside). It's screwed to the wall through a rail across its back, under the top; one closed row on the
   wall is a floating shelf, a hollow board that slides over a batten (wallRail, isShelfBox).
   lid: the top lifts up and back (a chest, a toy box, a console behind a sofa): a strip LID_STRIP deep stays fixed at the back of the
   top, and the rest is the lid, hinged to it by a piano hinge on top and held open by a stay or two (hwLid). Only over a closed or an
   open top row; its knob or handle is on its top, by its front edge.
   drawerLen: how long the drawers are, front to back (their runners' length); null is as long as fits. Shorter drawers leave room
   behind them, for a cable through a hole in the top. The parts (the runners at their length, the legs, the castors, the handles
   or knobs) are Kobo's to pick from its hardware library (hardware.js); a castors base's h is the castors' own (settleCastors).
   Where a hole is: on the top and the bottom, u from the left side and v from the front edge; on the back, u from the left side (as
   you face the piece) and v up from the floor; on the left and right sides, u from the front edge and v up from the floor. "center"
   is the middle of that board. The piece keeps its size in p.w, d, h, its boards and runners in p.make.main, .back and .runners
   (where How it's made's pickers put them), and the rest, its layout, in p.make.spec (cleanLayout); a piece with no layout is built
   as it always was (pieceDesign), so homes from before keep their pieces.
   ===================================================================== */
const DESIGN_FILLS = ['drawer', 'open', 'door', 'closed'], DESIGN_OPENS = ['down', 'fold', 'slide'], DESIGN_LED_TONES = ['warm', 'neutral', 'cool'], DESIGN_BASES = ['legs', 'plinth', 'castors', 'none', 'wall'], DESIGN_FACES = ['top', 'bottom', 'back', 'left', 'right'];
const DESIGN_PULLS = ['knob', 'handle', 'none'], DESIGN_ROWS = 8, DESIGN_HOLES = 6;
const DESIGN_START = 'basic:dresser';           // a new piece starts as Kobo's chest of drawers, and the model changes it from there (Describe it, Ask Kobo)
/* The kinds of furniture a structure fits: a box with fronts. Kobo's own cabinets are chests of drawers and bookcases; a product you
   buy can be any of these (catalog.js, productMake), and the room and its 3D view open it from its structure. */
const SPEC_KINDS = new Set(['dresser', 'bookcase', 'wardrobe', 'box']);
/* A number, or one written as text: the model sometimes sends "0.1" for 0.1 (deepseek-flash, 2026-12-03 evals), which read as no
   number turned a 10 cm drawer back into a share of the rest without a word. */
const dNum = (v) => (typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(v) ? parseFloat(v) : NaN);
const dClamp = (v, lo, hi, d) => { const n = dNum(v); return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const dRef = (v) => (typeof v === 'string' && v ? v.slice(0, 140) : null);
/* A length that's a share of what's left ("2fr" is twice a "1fr") or metres, from lo to hi. */
function designShare(v, lo, hi, d) {
  if (isFinite(dNum(v))) return dClamp(v, lo, hi, d);
  const m = /^\s*(\d+(?:\.\d+)?)\s*fr\s*$/.exec(String(v || ''));
  return m ? `${dClamp(parseFloat(m[1]), 0.1, 10, 1)}fr` : '1fr';
}
// a row's height
const designRowH = (h) => designShare(h, 0.03, 2.5, 0.2);
const designFr = (h) => (typeof h === 'string' ? parseFloat(h) : 0);
function designHole(o) {
  if (!o || typeof o !== 'object' || !DESIGN_FACES.includes(o.on)) return null;
  const at = (v) => (v === 'center' ? 'center' : dClamp(v, 0, 3, 'center'));
  return { on: o.on, u: at(o.u), v: at(o.v), dia: dClamp(o.dia, 0.005, 0.12, 0.05) };
}
/* (size: the piece's, for how high one hangs on the wall when nobody said: WALL_UP, or lower so its top is no higher than WALL_TOP,
   about as high as people reach. Kobo's own numbers, for the person to change in the room.) */
const WALL_UP = 1.4, WALL_TOP = 2.1, WALL_MOST = 2.4;
function designBase(b, size = null) {
  const type = b && DESIGN_BASES.includes(b.type) ? b.type : 'none';
  return { type, h: type === 'legs' ? dClamp(b.h, 0.03, 0.4, 0.1) : type === 'plinth' ? dClamp(b.h, 0.04, 0.2, 0.07)
    : type === 'castors' ? dClamp(b.h, 0.03, 0.2, hwCastorLow())
    : type === 'wall' ? Math.round(dClamp(b.h, 0, WALL_MOST, Math.max(0.3, Math.min(WALL_UP, WALL_TOP - dClamp(size && size.h, 0, WALL_MOST, 0)))) * 1000) / 1000 : 0 };
}
/* How much of a design's height is what it stands on: nothing under one on the floor or on the wall. */
const baseUnder = (s) => (s.base.type === 'none' || s.base.type === 'wall' ? 0 : s.base.h);
/* How high a piece hangs: its underside above the floor, for one made to hang on the wall; 0 for everything that stands. */
const hangsAt = (p) => { const b = p && p.make && p.make.spec && p.make.spec.base; return b && b.type === 'wall' && isFinite(b.h) ? b.h : 0; };
/* A floating shelf: one closed row on the wall. It's a hollow board (top, bottom, sides and front, no back) over a batten. */
/* A floating shelf drawn low on the wall by nobody's word: the model gives one a bedside table's height now and then (a metre of
   books 25 cm off the floor). Low is fine when the words say how high, or that it's low, by a bed or under something. */
const SHELF_LOW = /\b(low|lower|floor|under|below|beneath|bed|bedside|night|bajo|baja|abajo|debajo|suelo|cama|mesita|mesilla|noche|baix|baixa|sota|terra|llit|tauleta|nit)/i;
function shelfTooLow(s, words) {
  if (!isShelfBox(s) || s.base.h >= 0.9 || SHELF_LOW.test(words)) return false;
  return !lengthSaid(words, s.base.h);
}
const lengthSaid = (words, v) => (words.match(/\d+(?:[.,]\d+)?/g) || []).some(n => [0.01, 0.001, 1, INCH, 12 * INCH].some(k => Math.abs(Number(n.replace(',', '.')) * k - v) < 0.006));
/* And the other way round: a bedside table on the wall up where a shelf goes, when nobody said how high. How high it hangs instead, its
   top BEDSIDE_TOP up (Kobo's own, as the model is told); null when it's right as it is. "Over the bedside table" is another piece. */
const BEDSIDE_TOP = 0.5, BEDSIDE = /\b(bedside (table|cabinet|unit)|night ?stand|night table|mesita|mesilla|tauleta de nit)/i, BEDSIDE_OVER = /\b(over|above|encima|sobre|damunt)\b/i;
function bedsideHigh(s, words) {
  if (s.base.type !== 'wall' || s.base.h + s.size.h <= BEDSIDE_TOP + 0.15 || !BEDSIDE.test(words) || BEDSIDE_OVER.test(words)) return null;
  return lengthSaid(words, s.base.h) || lengthSaid(words, s.base.h + s.size.h) ? null : Math.max(0.05, Math.round((BEDSIDE_TOP - s.size.h) * 1000) / 1000);
}
const isShelfBox = (s) => s.base.type === 'wall' && s.rows.length === 1 && s.rows[0].fill === 'closed';
/* What a wall-hung design is screwed to the wall through, for boards t thick, cut from the main board: across the inside, right under
   the top, against the back: WALL_RAIL high (as high as the top row when that's lower) and fixed in the piece; or a floating shelf's
   batten (loose: screwed to the wall on its own, the shelf slid over it), as high and as long as the hollow less a little to slide.
   y0, y1: from the piece's underside; up: how high its screws are. null for one that stands. Kobo's own sizes. */
const WALL_RAIL = 0.08, WALL_SLIDE = 0.002;
function wallRail(s, t) {
  if (s.base.type !== 'wall') return null;
  const loose = isShelfBox(s), row = Math.max(0.01, solveRows(s, t).rows[0].h), y1 = s.size.h - t, h = loose ? row - WALL_SLIDE : Math.min(WALL_RAIL, row);
  return { loose, len: s.size.w - 2 * t - (loose ? 2 * WALL_SLIDE : 0), h, y0: y1 - h, y1, up: y1 - h / 2 };
}
/* How long the drawers are: null (as long as fits), or 15 cm to 1.2 m. */
const designDrawerLen = (v) => (isFinite(dNum(v)) ? dClamp(v, 0.15, 1.2, null) : null);
/* A row: its height and fill, and only what its fill uses, so a row from before stays {h, fill}: on a door row how it opens (down
   or fold; to the side is left out), its doors (1 or 2; none, by its width) and the side a single one hangs on (not on a flap,
   which is one across the row and hangs on its bottom edge), and its loose shelves (1 to 3); led on a row you can see into. A closed
   row is shut by a fixed front that never opens (behind a sofa, a blind panel): only its height. */
function designRow(r) {
  r = r && typeof r === 'object' ? r : {};
  // a row split into columns (designCell): two or more, else the one column is the row
  if (r.fill === 'cells') {
    // (sliding doors run in front of all its columns, which are open behind them: opens and doors are the row's)
    const slid = r.opens === 'slide', cells = (Array.isArray(r.cells) ? r.cells : []).slice(0, DESIGN_CELLS).map(c => designCell(slid && c && typeof c === 'object' ? { ...c, fill: 'open', knee: false } : c));
    if (cells.length >= 2) {
      const out = { h: designRowH(r.h), fill: 'cells', cells };
      if (slid) { out.opens = 'slide'; const n = dNum(r.doors); if (n === 2 || n === 3) out.doors = n; }
      if (r.led === true) out.led = true;
      if (r.seat === true) out.seat = true;
      if (typeof r.id === 'string' && DESIGN_ROW_ID.test(r.id)) out.id = r.id;
      return out;
    }
    r = { ...(cells[0] || {}), h: r.h, led: r.led, id: r.id, ...(slid ? { fill: 'door', opens: 'slide', doors: r.doors } : {}) };
  }
  const fill = DESIGN_FILLS.includes(r.fill) ? r.fill : 'open', out = { h: designRowH(r.h), fill };
  const rail = r.rail === true && (fill === 'open' || fill === 'door');
  if (fill === 'door') {
    const n = dNum(r.doors), sh = dNum(r.shelves);
    if (DESIGN_OPENS.includes(r.opens)) out.opens = r.opens;
    if (out.opens === 'slide') { if (n === 2 || n === 3) out.doors = n; }
    else if (out.opens !== 'down') {
      if (n === 1 || n === 2) out.doors = n;
      if (r.hinge === 'left' || r.hinge === 'right') out.hinge = r.hinge;
    }
    // shelves behind the doors, or a rail: not both (a rail's space is the row's height)
    if (!rail && isFinite(sh) && sh >= 1) out.shelves = Math.min(3, Math.round(sh));
    // where its shelves were dragged to: each shelf's underside, up from the row's bottom (innerShelves checks they fit)
    if (out.shelves && Array.isArray(r.shelfAt) && r.shelfAt.length === out.shelves && r.shelfAt.every(v => isFinite(dNum(v))))
      out.shelfAt = r.shelfAt.map(v => Math.round(dClamp(v, 0, 2.5, 0) * 10000) / 10000);
  }
  if (rail) out.rail = true;
  if (r.led === true && fill !== 'drawer' && fill !== 'closed') out.led = true;
  if (r.knee === true && fill === 'open') { out.knee = true; if (r.tray === true) out.tray = true; delete out.rail; delete out.led; }
  if (r.seat === true && fill === 'open' && !out.knee) out.seat = true;          // the board under it is sat on
  // its id, once something hangs on it (a maker's holes on its parts, a drag that moved it): designIds
  if (typeof r.id === 'string' && DESIGN_ROW_ID.test(r.id)) out.id = r.id;
  return out;
}
/* A column of a split row (fill 'cells', 2 to DESIGN_CELLS of them side by side, a board between each two): its width, a share of
   what's left ("1fr") or metres, and its fill with only what that fill uses, as a row's: a door column's doors (1 or 2, else by its
   width) and the side a single one hangs on, its shelves; an open column's shelves (0 to 3, loose on pins); a drawer column's drawers
   (2 to DESIGN_STACK of the same height, one above the other with nothing between, beside a tall door or a knee space; left out: one);
   an open or door column's hanging rail (rail: true), with no shelves. Its
   doors open to the side: flaps and folding doors take a whole row. A row with no cells is one column across the inside (solveRows),
   so rows from before are as they were. */
const DESIGN_CELLS = 4, DESIGN_STACK = 5;
function designCell(c) {
  c = c && typeof c === 'object' ? c : {};
  const fill = DESIGN_FILLS.includes(c.fill) ? c.fill : 'open', out = { w: designShare(c.w, 0.1, 3, 0.3), fill };
  const rail = c.rail === true && (fill === 'open' || fill === 'door');
  if (fill === 'door') {
    const n = dNum(c.doors), sh = dNum(c.shelves);
    if (n === 1 || n === 2) out.doors = n;
    if (c.hinge === 'left' || c.hinge === 'right') out.hinge = c.hinge;
    if (!rail && isFinite(sh) && sh >= 1) out.shelves = Math.min(3, Math.round(sh));
  }
  if (fill === 'open' && !rail && isFinite(dNum(c.shelves)) && dNum(c.shelves) >= 1) out.shelves = Math.min(3, Math.round(dNum(c.shelves)));
  if (out.shelves && Array.isArray(c.shelfAt) && c.shelfAt.length === out.shelves && c.shelfAt.every(v => isFinite(dNum(v)))) out.shelfAt = c.shelfAt.map(v => Math.round(dClamp(v, 0, 2.5, 0) * 10000) / 10000);
  if (fill === 'drawer' && isFinite(dNum(c.drawers)) && dNum(c.drawers) >= 2) out.drawers = Math.min(DESIGN_STACK, Math.round(dNum(c.drawers)));
  if (rail) out.rail = true;
  if (c.knee === true && fill === 'open') { out.knee = true; if (c.tray === true) out.tray = true; delete out.rail; delete out.shelves; delete out.shelfAt; }          // room for knees, down to the floor (kneeSpace)
  return out;
}
/* A hanging rail (rail: true on an open or a door row or column): a bar across it under the board above, in the middle of its
   depth: the hardware library's rail and its supports (hwRail; docs/CATALOG.md, "Hanging rails"). Its centre is RAIL_DROP below that
   board, Kobo's own number. A hanger is HANGER_W across, so the inside has to be at least that deep. */
const RAIL_DROP = 0.05, HANGER_W = 0.43;
// a rail as the room and the guide draw it: an oval bar along x (its section from the library, taller than it's wide)
const railGeo = (len) => { const R = hwRail(len), [a, b] = R ? R.part.section : [0.025, 0.025]; return new THREE.CylinderGeometry(0.5, 0.5, len, 20).rotateZ(Math.PI / 2).scale(1, a, b); };
// the space under a rail, from its centre to the floor of its row or column (c: as solveRows places it)
const railSpace = (c) => c.y1 - RAIL_DROP - c.y0;
/* What hangs on a rail with `space` metres under it (railSpace): 'long' (coats, short dresses), 'short' (blouses, shirts, jackets)
   or null (too low to hang clothes). It sets the line under a rail in the editor and designChecks' rail-short. From IKEA's PAX &
   KOMPLEMENT buying guide ("Es bueno saber las medidas", p. 3; docs/CATALOG.md, "Hanging rails"), each measured from the rail
   down: about 80 cm for blouses, 100 cm for coats, 120 cm for short dresses, up to 190 cm for very long clothes, 60 to 70 cm for
   trousers on a hanger. So short from 80 cm, and long from 1.2 m, where coats and short dresses both hang. Trousers on a hanger
   and floor-length clothes aren't told apart: the line says what most of a wardrobe holds. */
const HANG_SHORT = 0.8, HANG_LONG = 1.2;
function hangFits(space) {
  if (space < HANG_SHORT) return null;
  return space < HANG_LONG ? 'short' : 'long';
}
/* What's screwed to a cabinet's outside (`fixed`, at most DESIGN_FIXED): coat hooks (n of them in a line) or a towel rail, on its left or
   right side or on its front, where that is a closed row's or column's fixed board; v how high (up from the floor, or from the piece's own
   underside on the wall, as a hole's), null for the usual (FIXED_UP on a side, near the top of a front). */
const DESIGN_FIXED = 4, FIXED_UP = { hooks: 1.6, towel: 0.8 }, HOOK_GAP = 0.1;
function designFixed(o) {
  if (!o || typeof o !== 'object' || !['hooks', 'towel'].includes(o.what) || !['left', 'right', 'front'].includes(o.on)) return null;
  const v = typeof o.v === 'number' && isFinite(o.v) && o.v >= 0 && o.v <= 2.6 ? Math.round(o.v * 1000) / 1000 : null;
  return { what: o.what, on: o.on, v, ...(o.what === 'hooks' ? { n: Math.min(12, Math.max(1, Math.round(Number(o.n)) || 1)) } : {}) };
}
/* Where each goes on a design laid out (solveRows): its part, the middle of each one on the board's face, the way it looks out (dir),
   and wrong when it can't go there ('place': no fixed front, 'fit': no room, with the most hooks that fit). HOOK_GAP between two
   hooks is Kobo's own. */
function fixedSpots(s, lay, t) {
  const { w, d, h } = s.size, floor = s.base.type === 'wall' ? 0 : lay.baseH || 0;
  return (s.fixed || []).map((o, i) => {
    const hook = o.what === 'hooks', half = hook ? 0.02 : 0.03, side = o.on !== 'front';
    let x0 = -d / 2, x1 = d / 2, y0 = floor, y1 = h, cell = null;
    if (!side) {
      cell = layCells(lay).filter(c => c.fill === 'closed' && (o.v === null || (o.v - half >= c.y0 && o.v + half <= c.y1))).sort((a, b) => (b.x1 - b.x0) - (a.x1 - a.x0))[0] || null;
      if (!cell) return { o, i, part: null, at: [], dir: [0, 0, 1], wrong: 'place' };
      ({ x0, x1, y0, y1 } = cell);
    }
    const span = x1 - x0, y = o.v ?? (side ? Math.min(FIXED_UP[o.what], y1 - 0.08) : y1 - Math.min(0.08, (y1 - y0) / 2)), part = hook ? hwHook() : hwTowel(span);
    const dir = side ? [o.on === 'left' ? -1 : 1, 0, 0] : [0, 0, 1], most = hook ? Math.floor(span / HOOK_GAP + 1e-6) : part ? 1 : 0, n = hook ? o.n : 1;
    const wrong = !part || n > most || y - half < y0 || y + half > y1 ? 'fit' : null;
    const at = wrong ? [] : Array.from({ length: n }, (_, j) => { const q = x0 + (j + 0.5) * span / n; return side ? [dir[0] * w / 2, y, q] : [q, y, d / 2]; });
    return { o, i, part, at, dir, y, most, wrong };
  });
}
/* A row's id: r1, r2… Rows have none until something needs them to stay put (designIds); a row with none is known by where it is. */
const DESIGN_ROW_ID = /^r[1-9]\d{0,2}$/;
/* Each row's id, from the top: the ids they keep, and for the others the next numbers not taken; with none kept, r1, r2… from the top.
   The parts of a row are named after it (kits.js: shelf:r2, door:r3:0…), so a maker's holes and a dragged shelf stay with their row
   when another row moves or goes. */
function designIds(rows) {
  const kept = rows.map(r => (r.id && DESIGN_ROW_ID.test(r.id) ? r.id : null));
  if (!kept.some(Boolean)) return rows.map((_, i) => `r${i + 1}`);
  let n = Math.max(...kept.filter(Boolean).map(id => Number(id.slice(1))));
  return kept.map(id => id || `r${++n}`);
}
/* What a column's parts are named after (c: as layCells gives it): its row's id, and its column's place when the row is split. */
const cellKey = (ids, c) => (c.n > 1 ? `${ids[c.ri]}c${c.i}${c.of ? `d${c.k}` : ''}` : ids[c.ri]);
/* The boards a finish on one part goes on (`on`: "top", or a row's or a column's front, "rows/1", "rows/1/cells/0", and "/left" or
   "/right" for one of a pair of doors), by their keys in the kit. [] when there's no such front. */
const FINISH_ON = /^(?:all|fronts|top|rows\/\d{1,2}(?:\/cells\/\d)?(?:\/(?:left|right))?)$/;
function finishKeys(p, on) {
  const s = pieceDesign(p);
  if (s.frame) return on === 'top' && s.frame.top === 'board' ? ['top'] : [];
  const t = designCtx(s).t, ids = designIds(s.rows), m = /^rows\/(\d+)(?:\/cells\/(\d))?(?:\/(left|right))?$/.exec(on);
  if (on === 'top') return s.lid ? ['top', 'lid'] : ['top'];
  if (!m) return [];
  const lay = solveRows(s, t);
  return [...layCells(lay), ...(m[2] === undefined ? doorCells(lay).filter(c => c.over) : [])].filter(c => c.ri === Number(m[1]) && (m[2] === undefined || c.i === Number(m[2]))).flatMap(c => {
    const id = cellKey(ids, c);
    if (c.fill === 'drawer') return [`drawer:${id}:face`];
    if (c.fill === 'closed') return [`front:${id}`];
    if (c.fill !== 'door') return [];
    const ls = doorLeaves(s, c, t), mid = (c.x0 + c.x1) / 2;
    return ls.map((lf, i) => [lf, i]).filter(([lf]) => !m[3] || ls.length < 2 || (lf.opens === 'slide' && ls.length > 2 ? lf === ls[m[3] === 'left' ? 0 : ls.length - 1] : ((lf.x0 + lf.x1) / 2 < mid) === (m[3] === 'left'))).map(([, i]) => `door:${id}:${i}`);
  });
}
/* The same rows with their ids written in, so they keep them from now on (a drag, a maker's holes). */
const designWithIds = (s) => { const ids = designIds(s.rows); return { ...s, rows: s.rows.map((r, i) => ({ ...r, id: ids[i] })) }; };
/* What p.make.spec keeps: the layout, cleaned like anything read from storage. Null when there's none. The lights' tone is kept only
   when it isn't the usual warm one. */
function cleanLayout(m) {
  // a metal frame (frame.js) has no rows of its own: one open one stands in for them, which nothing reads
  const frame = m && typeof m === 'object' && m.frame ? cleanTubeFrame(m.frame) : null;
  if (frame) return { base: designBase({ type: 'none' }), rows: [{ h: '1fr', fill: 'open' }], pull: 'none', drawerLen: null, holes: [], frame };
  if (!m || typeof m !== 'object' || !Array.isArray(m.rows) || !m.rows.length) return null;
  const rows = m.rows.slice(0, DESIGN_ROWS).map(designRow), seen = new Set();
  for (const r of rows) { if (r.id && seen.has(r.id)) delete r.id; else if (r.id) seen.add(r.id); }
  const out = { base: designBase(m.base, m.size), rows, pull: DESIGN_PULLS.includes(m.pull) ? m.pull : 'knob', drawerLen: designDrawerLen(m.drawerLen),
    holes: (Array.isArray(m.holes) ? m.holes : []).map(designHole).filter(Boolean).slice(0, DESIGN_HOLES) };
  if (DESIGN_LED_TONES.includes(m.ledTone) && m.ledTone !== 'warm') out.ledTone = m.ledTone;
  // room for knees is in the last row only, and goes down to the floor: the piece stands on its boards
  rows.slice(0, -1).forEach(r => { delete r.knee; (r.cells || []).forEach(c => { delete c.knee; delete c.tray; }); delete r.tray; });
  const low = rows[rows.length - 1];
  if (low.knee || (low.cells || []).some(c => c.knee)) out.base = designBase({ type: 'none' });
  if (m.lid === true) out.lid = true;
  if (m.under === true && out.base.type === 'wall') out.under = true;
  const fixed = (Array.isArray(m.fixed) ? m.fixed : []).map(designFixed).filter(Boolean).slice(0, DESIGN_FIXED);
  if (fixed.length) out.fixed = fixed;
  return out;
}
const designHinges = (k) => (Object.prototype.hasOwnProperty.call(HINGES, k) ? k : 'soft');
/* A whole design: the layout plus the size, boards, runners and hinges. */
function cleanDesign(s) {
  s = s && typeof s === 'object' ? s : {};
  const size = s.size || {}, board = s.board || {};
  const lay = cleanLayout(s) || { base: designBase(null), rows: [{ h: '1fr', fill: 'open' }], pull: 'knob', drawerLen: null, holes: [] };
  return { v: 1, size: { w: dClamp(size.w, 0.15, 3, 0.45), d: dClamp(size.d, 0.15, 1.2, 0.4), h: dClamp(size.h, lay.base.type === 'wall' ? 0.05 : 0.15, 2.6, 0.5) },
    base: lay.base, board: { main: dRef(board.main), back: dRef(board.back) }, rows: lay.rows,
    runners: Object.prototype.hasOwnProperty.call(RUNNERS, s.runners) ? s.runners : 'soft', hinges: designHinges(s.hinges), drawerLen: lay.drawerLen,
    pull: lay.pull, ledTone: lay.ledTone || 'warm', holes: lay.holes, ...(lay.lid ? { lid: true } : {}), ...(lay.under ? { under: true } : {}), ...(lay.fixed ? { fixed: lay.fixed } : {}), ...(lay.frame ? { frame: lay.frame } : {}) };
}
/* The design of a Kobo cabinet as it stands. With no layout, the one it has always had: a chest of drawers or a bedside table on
   legs (15% of its height, at most 14 cm) with a drawer about every 25 cm, at most 5, in two
   columns when its back is too big for one sheet, so its two pieces meet on the board between them; a bookcase on the floor with a shelf about
   every 36 cm. */
function pieceDesign(p) {
  const make = (p && p.make) || {}, { w, d, h } = p;
  let lay = cleanLayout(make.spec);
  if (!lay) {
    if (p.kind === 'dresser') {
      const legH = Math.min(0.14, h * 0.15), n = Math.max(1, Math.min(5, Math.round((h - legH) / 0.25)));
      const c = typeof boardOf === 'function' ? designCtx({ size: { w, d, h }, base: { type: 'legs', h: legH }, rows: [], board: { main: make.main || null, back: make.back || null } }) : null, a = c ? h - c.t - legH : 0;
      const row = c && (Math.max(w, a) > c.backSheet.len + 1e-9 || Math.min(w, a) > c.backSheet.wid + 1e-9) ? { h: '1fr', fill: 'cells', cells: [{ w: '1fr', fill: 'drawer' }, { w: '1fr', fill: 'drawer' }] } : { h: '1fr', fill: 'drawer' };
      lay = { base: { type: 'legs', h: legH }, rows: Array.from({ length: n }, () => JSON.parse(JSON.stringify(row))), pull: 'knob', drawerLen: null, holes: [] };
    } else {
      const n = Math.max(1, Math.round(h / 0.36));
      lay = { base: { type: 'none', h: 0 }, rows: Array.from({ length: n }, () => ({ h: '1fr', fill: 'open' })), pull: 'knob', drawerLen: null, holes: [] };
    }
  }
  return { v: 1, size: { w, d, h }, base: lay.base, board: { main: make.main || null, back: make.back || null }, rows: lay.rows,
    runners: Object.prototype.hasOwnProperty.call(RUNNERS, make.runners) ? make.runners : 'soft', hinges: designHinges(make.hinges), drawerLen: lay.drawerLen,
    pull: lay.pull, ledTone: lay.ledTone || 'warm', holes: lay.holes, ...(lay.lid ? { lid: true } : {}), ...(lay.under ? { under: true } : {}), ...(lay.fixed ? { fixed: lay.fixed } : {}), ...(lay.frame ? { frame: lay.frame } : {}) };
}
/* A design back onto a piece: its size, boards, runners and hinges where the rest of Kobo reads them, its layout in make.spec. A piece with
   drawers is a chest of drawers, one without a bookcase (what the room draws and the filters show). */
function designToPiece(p, s) {
  s = cleanDesign(s);
  const make = cleanMake({ ...(p.make || {}), main: s.board.main, back: s.board.back, runners: s.runners, hinges: s.hinges, spec: cleanLayout(s) });
  const out = { ...p, kind: s.rows.some(r => r.fill === 'drawer') ? 'dresser' : 'bookcase', w: s.size.w, d: s.size.d, h: s.size.h };
  if (make) out.make = make; else delete out.make;
  return out;
}
/* Where the rows go, for boards t thick: the body between the bottom board's top and the top board's underside, a divider board
   between two rows unless both are drawers (drawers stack on their runners), fixed heights first and the rest shared by the fr rows.
   With no fr row the bottom row takes what's left. Each row: its opening from y0 to y1 (from the floor), its columns (rowCells:
   cells, each with its own x0, x1 and the row's y0, y1, h; ri its row, n how many in it), the boards between them (vdivs) and
   whether they fit (cellsOk). ok is false when the rows don't fit. Two rows of drawers stack with no board between them when their
   columns match (a plain row of drawers is one column). */
function solveRows(s, t) {
  const baseH = baseUnder(s), H = s.size.h, rows = s.rows, n = rows.length, iw = s.size.w - 2 * t;
  const stack = (r) => (r.fill === 'drawer' ? '1' : r.fill === 'cells' && r.cells.every(c => c.fill === 'drawer') ? r.cells.map(c => String(c.w)).join('|') : null);
  const divAfter = rows.map((r, i) => i < n - 1 && !!(stack(r) === null || stack(r) !== stack(rows[i + 1])));
  const inner = H - baseH - 2 * t - divAfter.filter(Boolean).length * t;
  const fixed = rows.reduce((a, r) => a + (typeof r.h === 'number' ? r.h : 0), 0), fr = rows.reduce((a, r) => a + designFr(r.h), 0);
  const hs = fr > 0 ? rows.map(r => (typeof r.h === 'number' ? r.h : designFr(r.h) * (inner - fixed) / fr))
    : rows.map((r, i) => (i === n - 1 ? inner - (fixed - r.h) : r.h));
  const out = [], dividers = [];
  let y = H - t;
  rows.forEach((r, i) => {
    const row = { ...r, y0: y - hs[i], y1: y, h: hs[i] }, at = rowCells(r, iw, t);
    // a column of several drawers is as many cells, from the top (k), of the same height
    row.cells = at.cells.flatMap(c => { const cell = { ...c, y0: row.y0, y1: row.y1, h: row.h, ri: i, n: at.cells.length }, of = r.fill === 'cells' && c.fill === 'drawer' ? c.drawers || 1 : 1, h = row.h / of;
      return of === 1 ? [cell] : Array.from({ length: of }, (_, k) => ({ ...cell, y1: row.y1 - k * h, y0: row.y1 - (k + 1) * h, h, k, of })); });
    row.vdivs = at.vdivs; row.cellsOk = at.ok;
    if (r.fill === 'cells' && r.opens === 'slide') row.cells.forEach(c => { c.slid = { doors: r.doors || null, iw, h: row.h }; });
    out.push(row);
    y -= hs[i];
    if (divAfter[i]) { dividers.push({ y0: y - t, y1: y, after: i }); y -= t; }
  });
  return { baseH, t, rows: out, dividers, ok: hs.every(v => v >= 0.03) };
}
/* A row's columns across the inside, iw wide, for boards t thick: a row with no cells is one column, with its own fill and what goes
   with it; a split row's cells share what the boards between them leave, set widths first (as rows share a height). Each cell: x0,
   x1 from the piece's centre line and i from the left; vdivs: the boards between, x0 to x1. ok is false when one is under 10 cm. */
function rowCells(r, iw, t) {
  const { cells: list, ...own } = r;
  if (r.fill !== 'cells') return { cells: [{ ...own, x0: -iw / 2, x1: iw / 2, i: 0 }], vdivs: [], ok: true };
  const n = list.length, room = iw - (n - 1) * t;
  const fixed = list.reduce((a, c) => a + (typeof c.w === 'number' ? c.w : 0), 0), fr = list.reduce((a, c) => a + designFr(c.w), 0);
  const ws = fr > 0 ? list.map(c => (typeof c.w === 'number' ? c.w : designFr(c.w) * (room - fixed) / fr)) : list.map((c, i) => (i === n - 1 ? room - (fixed - c.w) : c.w));
  const cells = [], vdivs = [];
  let x = -iw / 2;
  list.forEach((c, i) => {
    cells.push({ ...c, x0: x, x1: x + ws[i], i });
    x += ws[i];
    if (i < n - 1) { vdivs.push({ x0: x, x1: x + t, after: i }); x += t; }
  });
  return { cells, vdivs, ok: ws.every(v => v >= 0.1 - 1e-9) };
}
/* The boards between columns as they're cut: one for each two columns side by side, and a single one down through rows that have no
   board between them (drawers split alike stack on their runners, so what they're screwed to can't stop between two). Each: its key
   (div:<the first row's id>:<j>, j its place from the left), x0 to x1, y0 to y1, and the first and last rows it runs through. */
function columnBoards(s, lay) {
  const ids = designIds(s.rows), cut = new Set(lay.dividers.map(v => v.after)), out = [];
  lay.rows.forEach((r, i) => r.vdivs.forEach((v, j) => {
    const over = i > 0 && !cut.has(i - 1) ? out.find(b => b.last === i - 1 && b.j === j) : null;
    if (over) { over.last = i; over.y0 = r.y0; } else out.push({ key: `div:${ids[i]}:${j}`, j, x0: v.x0, x1: v.x1, y0: r.y0, y1: r.y1, first: i, last: i });
  }));
  // beside a knee space it stands on the floor, not on the bottom
  const n = lay.rows.length - 1, low = lay.rows[n], knee = (j) => low.cells.some(c => c.knee && (c.i === j || c.i === j + 1));
  for (const b of out) if (b.last === n && knee(b.j)) { b.y0 = lay.baseH; b.floor = true; }
  return out;
}
/* The back as it's cut (docs/CATALOG.md, "A back in pieces"): one panel when it comes out of a sheet (sheet: its len and wid), else as
   few as it takes, each two meeting along the middle of a board that stands or lies behind the joint: the boards between columns, in
   every row the joint runs down, or a shelf across. Each panel: x0 to x1, y0 to y1, from the top and from the left. Null when no
   joint has a board behind it all along. In a piece that hangs, nothing meets behind the top row, where the hanging rail is. */
const BACK_LAP = 0.006;                 // the least of a board's edge each of the two panels lies on
function backPanels(s, lay, t, sheet) {
  const { w, h } = s.size, hung = s.base.type === 'wall', seen = new Map(), mm3 = (v) => Math.round(v * 1000) / 1000;
  const fits = (a, b) => Math.max(a, b) <= sheet.len + 1e-9 && Math.min(a, b) <= sheet.wid + 1e-9, most = (list) => Math.max(...list.map(q => (q.x1 - q.x0) * (q.y1 - q.y0)));
  const cut = (i, j, x0, x1, y0, y1) => {                      // the rows i to j, from the top
    if (fits(x1 - x0, y1 - y0)) return [{ x0, x1, y0, y1 }];
    const key = [i, j, x0, x1].join('|');
    if (seen.has(key)) return seen.get(key);
    let best = null;
    const take = (a, b) => { const q = a && b && [...a, ...b]; if (q && (!best || q.length < best.length || (q.length === best.length && most(q) < most(best) - 1e-6))) best = q; };
    // the panels' widths and heights come out in whole millimetres
    if (!(hung && i === 0)) for (const v of lay.rows[i].vdivs) {
      const x = mm3((v.x0 + v.x1) / 2 + w / 2) - w / 2;
      if (x > x0 + 1e-6 && x < x1 - 1e-6 && lay.rows.slice(i, j + 1).every(r => r.vdivs.some(q => x >= q.x0 + BACK_LAP - 1e-9 && x <= q.x1 - BACK_LAP + 1e-9))) take(cut(i, j, x0, x, y0, y1), cut(i, j, x, x1, y0, y1));
    }
    for (const dv of lay.dividers) if (dv.after >= i && dv.after < j) {
      const y = mm3(dv.y0 + t / 2 - lay.baseH) + lay.baseH;
      take(cut(i, dv.after, x0, x1, y, y1), cut(dv.after + 1, j, x0, x1, y0, y));
    }
    seen.set(key, best);
    return best;
  };
  const out = cut(0, lay.rows.length - 1, -w / 2, w / 2, lay.baseH, h - t);
  return out && out.sort((a, b) => b.y1 - a.y1 || a.x0 - b.x0);
}
/* The keyboard trays (tray: true, in a knee space c): a board that slides out under the one above it, as low as its slides' brackets let
   it hang, so there's room for hands over the keys. Up to TRAY_W wide and TRAY_D deep, Kobo's own numbers. x its centre, w and len its
   size, y its centre up, z0 its front; null when none fits. */
const TRAY_W = 0.7, TRAY_D = 0.4, TRAY_LEAST = 0.4;
function trayAt(s, c, t) {
  const H = hwTray(Math.min(TRAY_D, s.size.d - 0.03)), p = H && H.part;
  if (!p) return null;
  const side = p.gap + p.play + p.bracket.deep, w = Math.floor(Math.min(TRAY_W, c.x1 - c.x0 - 2 * side) * 1000) / 1000, y = c.y1 - p.drop[1] + p.railH / 2;
  return w < TRAY_LEAST ? null : { H, w, len: H.len, x: (c.x0 + c.x1) / 2, y, z0: s.size.d / 2 - 0.01, under: y - t / 2 };
}
/* The bottom board, in as many pieces as the knee spaces leave (knee: true, an open column of the last row, or that whole row, with no
   board under it: a desk). Each: its key (bottom, then bottom:1…), x0 to x1, and the upright at each end (its key: a side, or the board
   beside the knee space, which goes down to the floor). One piece with no knee space; none under a table that's all knee space. */
function bottomBoards(s, lay, t) {
  const last = lay.rows[lay.rows.length - 1], cs = last ? last.cells.filter(c => !c.k) : [], cols = columnBoards(s, lay), at = (j) => cols.find(b => b.j === j && b.last === lay.rows.length - 1).key, out = [];
  if (!cs.some(c => c.knee)) return [{ key: 'bottom', x0: -s.size.w / 2 + t, x1: s.size.w / 2 - t, left: 'side-l', right: 'side-r' }];
  cs.forEach((c, i) => {
    if (c.knee) return;
    const on = i && !cs[i - 1].knee ? out[out.length - 1] : null, right = i === cs.length - 1 ? 'side-r' : at(i);
    if (on) { on.x1 = c.x1; on.right = right; } else out.push({ key: out.length ? `bottom:${out.length}` : 'bottom', x0: c.x0, x1: c.x1, left: i ? at(i - 1) : 'side-l', right });
  });
  return out;
}
/* How far apart what holds up a board across the piece is, at the widest: the shelf under row i (-1: the top). Its sides hold it, and
   so does a board between columns under it when it stands on the bottom, or on others in line with it down to the bottom (one that
   stands on the middle of another shelf only passes the weight on). t: how thick the boards are; lay: solveRows'. */
function heldSpan(s, lay, i, t) {
  const cols = columnBoards(s, lay), n = lay.rows.length, iw = s.size.w - 2 * t;
  const down = (b) => b.last === n - 1 || cols.some(c => c.first === b.last + 1 && Math.abs(c.x0 - b.x0) < t / 2 && down(c));
  const at = cols.filter(b => b.first === i + 1 && down(b)).sort((a, b) => a.x0 - b.x0);
  return Math.max(...[...at.map(b => b.x0), iw / 2].map((x, k) => x - (k ? at[k - 1].x1 : -iw / 2)));
}
/* How far a board between columns (b: columnBoards') stops from the front: nothing, but clear of the doors that slide in front of it. */
const columnIn = (s, lay, b, t) => Math.max(0, ...lay.rows.slice(b.first, b.last + 1).flatMap(r => r.cells).filter(c => c.slid).map(c => behindDoors(s, c, t)));
// every column of every row, from the top, each row's left to right (lay: solveRows')
const layCells = (lay) => lay.rows.flatMap(r => r.cells);
/* Every opening with doors: a door row, a door column, and a split row whose sliding doors run in front of all its columns (over: true;
   its columns are open, and still among layCells). */
const doorCells = (lay) => lay.rows.flatMap((r, i) => (r.fill === 'cells' && r.opens === 'slide' && r.cells.length > 1
  ? [{ fill: 'door', opens: 'slide', doors: r.doors, x0: r.cells[0].x0, x1: r.cells[r.cells.length - 1].x1, y0: r.y0, y1: r.y1, h: r.h, i: 0, n: 1, ri: i, over: true }] : r.cells.filter(c => c.fill === 'door')));
/* The kit of the sliding doors in front of a row or a column (hwSlide), null when what's in front of it doesn't slide. */
function slideOf(s, c, t) {
  if (c.slid) return hwSlide(c.slid.iw, c.slid.h, t, designCtx(s).material, c.slid.doors);
  return c.opens === 'slide' && c.fill === 'door' ? hwSlide(c.x1 !== undefined ? c.x1 - c.x0 : s.size.w - 2 * t, c.h, t, designCtx(s).material, c.doors) : null;
}
/* Where the pull sunk into a sliding door goes (lf: a leaf of doorLeaves): SLIDE_PULL in from its outer edge, which the other door
   leaves clear, halfway up a low door and at most SLIDE_REACH from the floor on a tall one. Kobo's own numbers. How far the door
   slides then (S: its kit): behind or in front of the next one, stopping at the kit's stop, else with the pull still in reach. */
const SLIDE_PULL = 0.045, SLIDE_REACH = 1.05;
const slidePull = (lf) => ({ x: lf.side === 'left' ? lf.x0 + SLIDE_PULL : lf.x1 - SLIDE_PULL, y: Math.min((lf.y0 + lf.y1) / 2, Math.max(SLIDE_REACH, lf.y0 + 0.1)) });
const slideRun = (S) => S.w - S.part.overlap - (S.part.stop ? S.part.stop.takes : SLIDE_PULL + (hwRecess() ? hwRecess().dia / 2 : 0.02));
/* How much of the cabinet's depth the doors in front of a row or a column take: a hung door its thickness, sliding ones two doors and
   their kit; and how far a shelf or a board behind them stops from the front, 5 mm further back. */
const doorDeep = (s, c, t) => { const S = slideOf(s, c, t); return S ? S.depth : c.fill === 'door' ? t : 0; };
const behindDoors = (s, c, t) => { const v = doorDeep(s, c, t); return v ? v + 0.005 : 0; };
/* A door row's leaves (r: a row as solveRows places it), for boards t thick, set in the opening with the hinges' gap round each. Each
   leaf: [x0, x1] across and [y0, y1] up from the floor, its width and height, how it opens (opens: side, down or fold), the side its
   hinges are on, and whether the knob, handle or push latch is on it (pull):
   - to the side: its doors, else one up to DOOR_ONE across inside and two over, a pair each on its outer side, one on its row's
     hinge, else the left; each has its pull;
   - down: one flap across the row, hinged at the bottom (side 'bottom'), its pull at the top;
   - fold: its folding doors, else one up to twice DOOR_ONE inside and two over, each two leaves of the same width from its hinged
     side (fold 0 on the side, fold 1 folding back against it, a pair each folding to its outer side, one to its row's hinge, else
     the left); the second leaf has the pull, by its free edge;
   - slide: two or three doors (hwSlide), one in front of the next: front, and z, how far its face is behind the cabinet's front. */
const DOOR_ONE = 0.6;
function doorLeaves(s, r, t) {
  // r: a row, across the whole inside, or one of a split row's columns (rowCells), across its own width
  const g = (HINGES[s.hinges] || HINGES.soft).gap, inside = s.size.w - 2 * t, x0 = r.x0 !== undefined ? r.x0 : -inside / 2;
  const iw = r.x1 !== undefined ? r.x1 - r.x0 : inside, opens = DESIGN_OPENS.includes(r.opens) ? r.opens : 'side';
  const leaf = (lx, lw, side, more) => ({ x0: lx, x1: lx + lw, y0: r.y0 + g, y1: r.y1 - g, w: lw, h: r.h - 2 * g, opens, side, pull: true, ...more });
  if (opens === 'down') return [leaf(x0 + g, iw - 2 * g, 'bottom')];
  // sliding: two or three across the whole opening, each over the next by the kit's overlap. The kit's maker puts the left of two in
  // front, and the middle of three; z is how far a door's face is behind the cabinet's front
  if (opens === 'slide') {
    const S = slideOf(s, { ...r, fill: 'door' }, t);
    if (S) return Array.from({ length: S.n }, (_, i) => { const front = S.n === 2 ? i === 0 : i === 1;
      return { x0: x0 + i * (S.w - S.part.overlap), x1: x0 + i * (S.w - S.part.overlap) + S.w, y0: r.y0 + S.part.below, y1: r.y1 - S.part.above, w: S.w, h: S.h, opens, side: i === S.n - 1 ? 'right' : 'left', pull: true, front, z: S.part.front + (front ? 0 : S.pitch) }; });
  }
  const most = opens === 'fold' ? 2 * DOOR_ONE : DOOR_ONE, one = r.hinge === 'right' ? 'right' : 'left';
  const n = r.doors === 1 || r.doors === 2 ? r.doors : iw > most + 1e-9 ? 2 : 1;
  if (opens === 'side') {
    const lw = (iw - (n + 1) * g) / n;
    return Array.from({ length: n }, (_, i) => leaf(x0 + g + i * (lw + g), lw, n === 2 ? (i ? 'right' : 'left') : one));
  }
  // folding: 2n leaves with a gap between each, numbered from each door's hinged side
  const lw = (iw - (2 * n + 1) * g) / (2 * n), out = [];
  for (let i = 0; i < 2 * n; i++) {
    const side = n === 2 ? (i < 2 ? 'left' : 'right') : one, k = side === 'left' ? i % 2 : 1 - (i % 2);
    out.push(leaf(x0 + g + i * (lw + g), lw, side, { fold: k, pull: k === 1 }));
  }
  return out;
}
/* Where a leaf's hinges go, from the floor: the first and last 9 cm in from its top and bottom edges, as Emuca's chart draws them (a
   quarter of a short door's height), the rest evenly between. */
const HINGE_IN = 0.09;
const hingeYs = (leaf, count) => {
  const e = Math.min(HINGE_IN, leaf.h / 4), a = leaf.y0 + e, b = leaf.y1 - e;
  return Array.from({ length: count }, (_, i) => (count === 1 ? (a + b) / 2 : a + (b - a) * i / (count - 1)));
};
/* Where a hole is on its board, and the part of the board it must stay inside: [x or z across, y or z along] in the piece's
   coordinates (x across, y up, z to the front, the floor's centre at 0), the hole's centre, and the box it must keep within. */
function holeAt(s, o, t, tb) {
  // m: from the hole's centre to the nearest edge or joint it may come, its radius and 15 mm of wood round it
  const { w, d, h } = s.size, baseH = baseUnder(s), sideH = h - baseH - t, r = o.dia / 2, m = r + 0.015;
  const pick = (v, mid) => (v === 'center' ? mid : v);
  if (o.on === 'top' || o.on === 'bottom') {
    const x = -w / 2 + pick(o.u, w / 2), z = d / 2 - pick(o.v, d / 2);
    return { x, z, y: o.on === 'top' ? h : baseH, r, fits: Math.abs(x) <= w / 2 - t - m + 1e-9 && z <= d / 2 - m + 1e-9 && z >= -d / 2 + tb + m - 1e-9 };
  }
  if (o.on === 'back') {
    const x = -w / 2 + pick(o.u, w / 2), y = pick(o.v, baseH + sideH / 2);
    return { x, y, z: -d / 2, r, fits: Math.abs(x) <= w / 2 - t - m + 1e-9 && y >= baseH + t + m - 1e-9 && y <= h - t - m + 1e-9 };
  }
  const z = d / 2 - pick(o.u, (d - tb) / 2), y = pick(o.v, baseH + sideH / 2);
  return { x: (o.on === 'left' ? -1 : 1) * w / 2, y, z, r, fits: z <= d / 2 - m + 1e-9 && z >= -d / 2 + tb + m - 1e-9 && y >= baseH + t + m - 1e-9 && y <= h - t - m + 1e-9 };
}
/* Whether a shelf (an open row's divider, a shelf behind doors, or the top over them) of this span sags too much under books, for a
   board of this thickness, material (BOARD_KG_M3's names) and depth: the sum is shelfSag's, the line between fine and too much the
   owner's sagVerdict (hardware.js). Returns the longest span, to the centimetre, that isn't too much when this one is, else null. */
function shelfSags(span, thick, material, depth, use = 'books') {
  const over = (L) => { const g = shelfSag(L, depth, thick, material, LOAD_USES[use].perM); return sagVerdict(g.now, g.later, L) === 'over'; };
  if (!over(span)) return null;
  let L = Math.floor(span * 100) / 100;
  while (L > 0.1 && over(L)) L = Math.round((L - 0.01) * 100) / 100;
  return L;
}
/* The same for a board someone sits on: SEAT_KG along it, the day they sit (nobody sits for months). SEAT_KG is who EN 12520, the
   standard for seats at home, is for: people up to 110 kg. Kobo tests no seat. */
const SEAT_KG = 110, KNEE_W = 0.5, KNEE_H = 0.6;
function seatSags(span, thick, material, depth) {
  const over = (L) => { const g = shelfSag(L, depth, thick, material, SEAT_KG / L); return sagVerdict(g.now, g.now, L) === 'over'; };
  if (!over(span)) return null;
  let L = Math.floor(span * 100) / 100;
  while (L > 0.1 && over(L)) L = Math.round((L - 0.01) * 100) / 100;
  return L;
}
/* What goes on its shelves, by the words (LOAD_USES): books unless they say something lighter goes there. */
const USE_SAID = [['books', /\bbooks?|bookcase|bookshel|librer|\blibros?\b|\bllibre|vinyl|\bvinilos?\b/i], ['dishes', /kitchen|cocina|cuina|\bplates?\b|dishes|crockery|vajilla|\bplatos?\b|\bpans?\b|\bpots?\b|\bollas?\b|pantry|despensa|rebost/i],
  ['clothes', /\bshoes?\b|zapat|sabat|cloth(?:es|ing)|wardrobe|armario|\bropa\b|\broba\b|\btoys?\b|juguet|joguin|towel|toall|bathroom|baño|\bbany\b/i]];
/* Whether people sit on it, by the words: a low bench's top is its seat. */
const SIT_SAID = /(?<!\b(?:tv|work|media) ?)\bbench\b|\bto sit\b|\bsitting on\b|\bbanco (?:para|de|con|zapatero)|sentarse|\bbanqueta\b|\bseure\b/i;
const useSaid = (words) => (USE_SAID.find(([, re]) => re.test(words)) || ['books'])[0];
/* Kinds of runner in words, for a check's message: "Ball-bearing, hidden soft-close and roller" (RUNNERS' names, without "drawer
   runners"). */
const runnerWords = (keys) => {
  const w = keys.map(k => RUNNERS[k].name.replace(/ drawer runners$/i, '').toLowerCase());
  const s = w.length > 1 ? `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}` : w[0] || '';
  return s.charAt(0).toUpperCase() + s.slice(1);
};
/* What's wrong with a design, for boards t and tb thick and sheets of the given sizes: [{ code, level, path, msg }]. Errors go back
   to the model to fix; warnings are only shown. ctx: { t, tb, sheet: {len, wid}, backSheet: {len, wid}, material, limit? }, limit
   the space it must fit ({ w, d, h } in metres, any of them; designLimit). */
function designChecks(s, ctx) {
  const t = ctx.t, tb = ctx.tb, { w, d, h } = s.size, out = [];
  const add = (level, code, path, msg) => out.push({ level, code, path, msg });
  // the space it's made for (Ask Kobo's free stretch or space, Spaces' Make one to fit): each size that's over, by how much
  const lim = ctx.limit, over = lim ? ['w', 'd', 'h'].filter(k => isFinite(lim[k]) && s.size[k] > lim[k] + 0.0005) : [];
  if (over.length) {
    const said = { w: ['wide', 'wide'], d: ['deep', 'deep'], h: ['tall', 'high'] };
    add('error', 'space-fit', 'size', `It’s ${over.map(k => `${uLen(s.size[k] - lim[k], 'in')} too ${said[k][0]}`).join(' and ')} for its space: make it at most ${over.map(k => `${uLen(lim[k], 'in')} ${said[k][1]}`).join(' and ')}.`);
  }
  if (s.frame) { frameChecks(s, ctx, add); return out; }
  const lay = solveRows(s, t), cells = layCells(lay), drawers = cells.filter(c => c.fill === 'drawer'), baseH = lay.baseH, sideH = h - baseH - t;
  const cw = (c) => c.x1 - c.x0, split = (i) => lay.rows[i].fill === 'cells';
  // a drawer in words: by its row from the top, or, in a split row, as one of that row's
  const drawerIn = (i) => (split(i) ? `A drawer in row ${i + 1}` : `Drawer ${i + 1} from the top`);
  // the lowest drawer opening in a row (Infinity with none): a column of several shares the row's height
  const drawerH = (r) => Math.min(Infinity, ...r.cells.filter(c => c.fill === 'drawer').map(c => c.h));
  if (!lay.ok && !isShelfBox(s)) add('error', 'rows-fit', 'rows', `The rows don’t fit in the body: it’s ${uLen(h - baseH - 2 * t)} inside, less ${uMm(t)} for each board between rows.`);
  lay.rows.forEach((r, i) => {
    if (!r.cellsOk) add('error', 'cells-fit', `rows/${i}/cells`, `The columns in row ${i + 1} don’t fit: it’s ${uLen(w - 2 * t)} inside, less ${uMm(t)} for each board between columns, and each needs at least ${uLen(0.1, 'in')}.`);
    // the drawer's box is 4 cm lower than its opening (kits.js), so 9 cm is a box 5 cm tall inside: less isn't a drawer anyone uses
    if (lay.ok && drawerH(r) < 0.09)
      add('error', 'drawer-opening', `rows/${i}`, `${split(i) ? `The drawers in row ${i + 1}` : `Drawer ${i + 1} from the top`} would open ${uLen(drawerH(r), 'cut')} high; drawers need at least ${uLen(0.09, 'in')}, so the drawer inside is at least ${uLen(0.05, 'in')} tall.`);
    // what hangs on its rails (hangFits)
    for (const c of r.cells) if (c.rail && lay.ok && hangFits(railSpace(c)) === null)
      add('warn', 'rail-short', `rows/${i}`, `The rail in row ${i + 1} has ${uLen(railSpace(c), 'in')} under it: too low to hang clothes. Make the row taller, or take the rail out.`);
  });
  // a hanger across the rail, in the middle of what's inside: less deep than one, and it meets the back and the doors
  const railRow = lay.rows.findIndex(r => r.cells.some(c => c.rail));
  if (railRow >= 0) {
    const deep = d - tb - Math.max(0, ...cells.filter(c => c.rail).map(c => doorDeep(s, c, t))), need = Math.ceil((d - deep + HANGER_W) * 100 - 1e-6) / 100;
    if (deep < HANGER_W - 1e-9) add('error', 'rail-deep', 'size/d', `The hanging rail in row ${railRow + 1} needs the piece at least ${uLen(need, 'in')} deep (size d ${need}): a clothes hanger is ${uLen(HANGER_W, 'in')} across, and it’s ${uLen(deep, 'in')} deep inside.`);
  }
  // a rail longer than its maker sells: a board between columns holds it up on the way
  layCells(lay).filter(c => c.rail).forEach(c => { const R = hwRail(c.x1 - c.x0); if (R && !R.ok) add('error', 'rail-long', `rows/${c.ri}`, `The longest hanging rail Kobo buys spans ${uLen(R.most, 'in')}, and row ${c.ri + 1} is ${uLen(c.x1 - c.x0, 'in')} across inside: split it into columns, each with a rail.`); });
  // hooks and towel rails: on a board that's there, with room for them
  if (lay.ok) for (const f of fixedSpots(s, lay, t)) {
    if (!f.wrong) continue;
    const path = `fixed/${f.i}`, name = f.o.what === 'hooks' ? 'coat hooks' : 'towel rail';
    if (f.wrong === 'place') add('error', 'fixed-place', path, `The ${name} on the front need${f.o.what === 'hooks' ? '' : 's'} a closed row to be screwed to${f.o.v === null ? '' : ' at that height'}: add a row with "fill": "closed" there, or put ${f.o.what === 'hooks' ? 'them' : 'it'} on the left or right side.`);
    else add('error', 'fixed-fit', path, f.o.what === 'hooks' && f.o.n > f.most ? `${f.o.n} coat hooks don’t fit in a line there, ${uLen(HOOK_GAP, 'in')} apart: ${f.most} at most.` : `The ${name} do${f.o.what === 'hooks' ? '' : 'es'}n’t fit there: ${f.o.what === 'towel' && !f.part ? `the shortest is ${uLen(Math.min(...hwParts('towel').map(p => p.len), 0.28), 'in')} long` : 'keep it clear of the board’s top and bottom edges'}.`);
  }
  // no light for each column yet
  lay.rows.forEach((r, i) => { if (r.led && r.cells.length > 1) add('error', 'cells-led', `rows/${i}`, `Kobo can’t light a row split into columns yet: light a row that’s one across, or leave the light out of row ${i + 1}.`); });
  const run = drawers.length ? hwRunner(s, t, tb) : null;
  if (run) {
    // the runners Kobo has for this kind (hardware.js): what the shortest needs, and the length the design asks for
    const room = d - tb - run.rail - t;
    if (run.shortestNeed > room + 1e-9) {
      // other kinds of runner may be shorter (Hettich's soft-close start at 30 cm, its ball-bearing ones at 25): said, so the model
      // can change the runners, a default, rather than the depth the person gave
      const fit = Object.keys(RUNNERS).filter(k => k !== run.key && hwRunner({ ...s, runners: k, drawerLen: null }, t, tb).shortestNeed <= room + 1e-9);
      add('error', 'drawer-depth', 'size/d', `It’s too shallow for ${RUNNERS[run.key].name.toLowerCase()}: the shortest are ${uLen(run.shortest, 'in')}, so it needs to be at least ${uLen(run.shortestNeed + tb + run.rail + t)} deep.${fit.length
        ? ` ${runnerWords(fit)} runners fit at this depth.` : ''}`);
    }
    else if (!run.ok) add('error', 'drawer-len', 'drawerLen', `Drawers ${uLen(s.drawerLen, 'in')} long are shorter than the shortest ${RUNNERS[run.key].name.toLowerCase()}, ${uLen(run.shortest, 'in')}: make drawerLen at least that.`);
    // the box's width outside (its sides stand inside it): the least width it needs is said rounded up, so the width it names passes;
    // in a split row, its column's
    const thin = drawers.reduce((a, c) => (cw(c) < cw(a) ? c : a)), wide = drawers.reduce((a, c) => (cw(c) > cw(a) ? c : a));
    const bw = cw(thin) - 2 * run.gap, bwMost = cw(wide) - 2 * run.gap;
    if (bw < 0.15) add('error', 'drawer-width', thin.n > 1 ? `rows/${thin.ri}/cells` : 'size/w', thin.n > 1
      ? `${drawerIn(thin.ri)} would have a box ${uLen(bw, 'cut')} wide, and drawers need ${uLen(0.15, 'cut')}: make its column at least ${lenUp(0.15 + 2 * run.gap)} wide.`
      : `It’s too narrow for drawers: their boxes would be ${uLen(bw, 'cut')} wide, and they need ${uLen(0.15, 'cut')}; make it at least ${lenUp(0.15 + 2 * t + 2 * run.gap)} wide.`);
    else if (bwMost > 1.2) add('warn', 'drawer-wide', 'size/w', `Drawers ${uLen(bwMost)} wide sag and rack; split them into columns, or keep them under ${uLen(1.2)}.`);
    // the drawer sides the runners take, by their maker's sheet; the sides are cut from the main board
    const [lo, hi] = run.sides || [null, null];
    if ((lo !== null && t < lo - 1e-6) || (hi !== null && t > hi + 1e-6))
      add('error', 'runner-sides', 'runners', `These runners take drawer sides ${lo !== null && hi !== null ? `${uMm(lo)} to ${uMm(hi)}` : lo !== null ? `at least ${uMm(lo)}` : `at most ${uMm(hi)}`} thick, and the drawers’ sides would be ${uMm(t)}: choose a board that fits, or other runners.`);
    // a tall drawer isn't wrong (pans, toys, blankets): a heavy one is. Full of clothes (LOAD_USES), against what its runners carry
    // (hardware.js, drawerHolds); with no rating in the library, nothing is said
    const carries = run.part ? hwNum(run.part.load) : null;
    // (drawerHolds takes the piece's width; a column's drawer, its column's and the two sides it stands between)
    if (carries) lay.rows.forEach((r, i) => {
      const most = r.cells.filter(c => c.fill === 'drawer').reduce((a, c) => (!a || cw(c) * c.h > cw(a) * a.h ? c : a), null);
      if (!most || !lay.ok) return;
      const full = drawerHolds(most.h, cw(most) + 2 * t, t, tb, run, ctx.material, LOAD_USES.clothes.perL);
      if (carryVerdict(full.kg, carries) === 'over')
        add('warn', 'drawer-load', `rows/${i}`, `${drawerIn(i)} holds about ${Math.round(full.litres)} litres: full of clothes it would weigh about ${Math.round(full.kg)} kg, and its runners carry ${carries} kg. Make it lower, or choose runners that carry more.`);
    });
    // a drawer's box is 4 cm lower than its opening (kits.js): the runners' rail has to fit on its side
    if (run.railH && !RUNNERS[run.key].under) lay.rows.forEach((r, i) => {
      const dh = drawerH(r);
      if (lay.ok && dh >= 0.09 && dh - 0.04 < run.railH - 1e-9)
        add('error', 'runner-rail', `rows/${i}`, `${drawerIn(i)} is too low for its runners: their rail is ${uMm(run.railH)} high and the drawer’s side would be ${uMm(dh - 0.04)}.`);
    });
  }
  // doors: hung on the hinges Kobo has for their kind (hardware.js), each big enough for its hinges and light enough for them. A
  // folding door's first leaf carries the second; a flap hangs on the same hinges along its bottom edge and comes down on its stays
  for (const c of cells) if (c.fill === 'open' && c.shelves && lay.ok && innerGap(c, t) < 0.1 - 1e-9)
    add('error', 'door-shelves', `rows/${c.ri}`, `${c.shelves} shelves in an open column of row ${c.ri + 1} would leave ${uLen(innerGap(c, t), 'cut')} between them: leave at least ${uLen(0.1, 'in')}, with fewer shelves or a taller row.`);
  // each door row, or door column of a split row, with its row's index
  const allDoors = doorCells(lay).map(c => [c, c.ri]), opensOf = (r) => (DESIGN_OPENS.includes(r.opens) ? r.opens : 'side');
  // (sliding ones have no hinges, and checks of their own: slideChecks)
  const doorRows = allDoors.filter(([r]) => opensOf(r) !== 'slide');
  if (lay.ok) for (const [r, i] of allDoors) if (opensOf(r) === 'slide') out.push(...slideChecks(s, r, i, lay, ctx));
  const hg = doorRows.length ? hwHinge(s) : null, fh = doorRows.some(([r]) => opensOf(r) === 'down') ? hwFlap() : null;
  const fo = doorRows.some(([r]) => opensOf(r) === 'fold') ? hwFold() : null;
  const thick = (range, what, why, noun = 'doors') => {
    const [lo, hi] = range;
    if ((lo !== null && t < lo - 1e-6) || (hi !== null && t > hi + 1e-6))
      add('error', 'hinge-thick', 'board/main', `${what} take ${noun} ${lo !== null && hi !== null ? `${uMm(lo)} to ${uMm(hi)}` : lo !== null ? `at least ${uMm(lo)}` : `at most ${uMm(hi)}`} thick (${why}), and the ${noun} would be ${uMm(t)}, cut from the main board: choose a board that fits.`);
  };
  if (hg) thick(hg.door, 'These hinges', 'their cup is sunk into the door');
  if (fo) thick(fo.door, 'The hinges between a folding door’s leaves', 'their cups are sunk into both leaves');
  if (fh && fh.door) thick(fh.door, 'The flap’s stays', 'their brackets screw into it', 'flaps');
  if (lay.ok) for (const [r, i] of doorRows) {
    if (!lay.rows[i].cellsOk) continue;
    const leaves = doorLeaves(s, r, t), lf = leaves[0], path = `rows/${i}`, kg = doorKg(lf, t, ctx.material), o = lf.opens, many = leaves.length > 1;
    const what = o === 'down' ? 'flap' : o === 'fold' ? `folding door${leaves.length > 2 ? 's' : ''}` : `door${many ? 's' : ''}`;
    const least = o === 'down' ? fh.minH : 0.2;
    if (lf.h < least - 1e-9) add('error', 'door-short', path, `The ${what} in row ${i + 1} would be ${uLen(lf.h, 'cut')} high: ${o === 'down'
      ? `its stays hold flaps at least ${uLen(least, 'in')} high` : `a door needs ${uLen(0.2, 'in')} for its two hinges`}. Make the row taller, or make it a drawer.`);
    // a flap's hinges run along its width, as a door's run up its height
    else if (!hingeCount(o === 'down' ? lf.w : lf.h, o === 'fold' ? 2 * kg : kg))
      add('error', 'hinge-count', path, o === 'down' ? `A flap ${uLen(lf.w, 'cut')} wide and about ${Math.round(kg)} kg is more than hinges like these carry along its edge: make the piece narrower.`
        : `${o === 'fold' ? 'Folding doors' : 'Doors'} ${uLen(lf.h, 'cut')} high and about ${Math.round(o === 'fold' ? 2 * kg : kg)} kg are more than hinges like these carry: make the row lower, or split it into two rows.`);
    // a flap pulls on its stays by its height and weight (flapLoad): a pair holds so much, and the stays are made for flaps heavy enough
    // to come down on their own
    if (o === 'down' && lf.h >= least - 1e-9) {
      const load = flapLoad(lf.h, kg);
      if (!flapStays(fh, load, lf.w)) add('error', 'flap-heavy', path, `The flap in row ${i + 1}, ${uLen(lf.h, 'cut')} high and about ${Math.round(kg)} kg, is heavier than a pair of stays holds: make the row lower, or cut it from a lighter board.`);
      else if (load < fh.one[0] - 1e-9) add('warn', 'flap-light', path, `The flap in row ${i + 1} is lighter than its stays are made for, so it may come down too slowly: make the row taller, or let its door open to the side.`);
    }
    if (o === 'fold') {
      if (lf.w < 0.15 - 1e-9) add('error', 'door-narrow', path, `The ${what} in row ${i + 1} would have leaves ${uLen(lf.w, 'cut')} wide: ${leaves.length > 2 ? 'make it one folding door (doors: 1)' : 'let it open to the side instead'}.`);
      else if (leaves.length === 2 && lf.w > DOOR_ONE + 1e-9) add('warn', 'door-wide', path, `Folding leaves ${uLen(lf.w, 'cut')} wide are heavy on their hinges: make it two folding doors (doors: 2).`);
    } else if (o === 'side') {
      if (lf.w < 0.15 - 1e-9) add('error', 'door-narrow', path, many ? `The two doors in row ${i + 1} would each be ${uLen(lf.w, 'cut')} wide: make it one door (doors: 1).`
        : `A door ${uLen(lf.w, 'cut')} wide is too narrow to hang: make it wider, or leave the row open.`);
      else if (!many && lf.w > DOOR_ONE + 1e-9) add('warn', 'door-wide', path, `One door ${uLen(lf.w, 'cut')} wide is heavy on its hinges and swings far into the room: make it a pair (doors: 2), or a folding door (opens: fold).`);
    }
    if (r.shelves && innerGap(r, t) < 0.1 - 1e-9)
      add('error', 'door-shelves', path, `${r.shelves} shelves behind the ${what} in row ${i + 1} would leave ${uLen(innerGap(r, t), 'cut')} between them: leave at least ${uLen(0.1, 'in')}, with fewer shelves or a taller row.`);
    // a handle runs up a door by its free edge, and across a flap by its top
    if (s.pull === 'handle' && !HINGES[s.hinges].push && !hwPull('handle', o === 'down' ? lf.w : lf.h).ok)
      add('error', 'door-handle-fit', path, o === 'down' ? `The shortest handle doesn’t fit across a flap ${uLen(lf.w, 'in')} wide, with ${uLen(0.02, 'in')} of flap beside it each side: use knobs, or make it wider.`
        : `The shortest handle doesn’t fit up a door ${uLen(lf.h, 'in')} high, with ${uLen(0.02, 'in')} of door above and below it: use knobs, or make the row taller.`);
  }
  // a lid (hwLid): over a closed or an open top row, hung on its piano hinge and held up by its stays, as their makers draw them
  if (s.lid) {
    const lh = hwLid(), r0 = lay.rows[0], lid = lidOf(s, t, ctx.material);
    if (!lh.stay || !lh.piano || !lh.lid || !lh.side || lh.sideDown === null || !lh.pitch || !lh.pianoLen) add('error', 'lid-parts', 'lid', 'Kobo has no stay and piano hinge to hang a lid on yet: leave the lid out.');
    else {
      if (r0 && (!['closed', 'open'].includes(r0.fill) || r0.led || r0.rail)) add('error', 'lid-row', 'rows/0', `Under the lid the top row is closed or open, with no light: ${r0.fill === 'drawer' ? 'a drawer' : r0.fill === 'door' ? 'a door' : r0.fill === 'cells' ? 'columns' : r0.rail ? 'a rail' : 'a light'} there would be in the lid’s way. Make row 1 closed or open.`);
      if (lh.door) thick(lh.door, 'The lid’s stay', 'its bracket screws into the lid', 'lids');
      if (w > lh.pianoLen + 1e-9) add('error', 'lid-hinge', 'size/w', `The lid’s piano hinge comes ${uLen(lh.pianoLen, 'in')} long and is cut to the lid’s width: make it at most ${uLen(lh.pianoLen, 'in')} wide.`);
      // the stay's brackets reach forward from the hinge line (its drawing): they must clear a fixed front under the lid's front edge,
      // and the side's must fit in the top row, under the lid
      const reach = Math.max(lh.lid[1], lh.side[1]) + lh.plate, front = r0 && r0.fill === 'closed' ? t : 0;
      if (reach + front > lid.depth + 1e-9) add('error', 'lid-fit', 'size/d', `The lid’s stay reaches ${uLen(reach, 'cut')} forward from the lid’s hinge, which is ${uLen(LID_STRIP, 'cut')} from the back${front ? ', and has to clear the fixed front' : ''}: make it at least ${lenUp(LID_STRIP + reach + front)} deep.`);
      // a closed compartment under the lid is reached only from above, through the lid: past lidWell its bottom is out of reach
      const across = Math.min(lid.depth - front, w - 2 * t), well = lidWell(across);
      if (lay.ok && r0 && r0.fill === 'closed' && r0.h > well + 1e-9) add('warn', 'lid-deep', 'rows/0', `Under the lid the closed compartment goes ${uLen(r0.h, 'cut')} down through an opening ${uLen(across, 'cut')} across: its bottom is out of reach. Make row 1 at most ${lenDown(well)} high, with a closed or open row under it.`);
      if (lay.ok && r0 && r0.h < lh.sideDown + lh.plate - 1e-9) add('error', 'lid-short', 'rows/0', `The lid’s stay is screwed to the sides down to ${uLen(lh.sideDown + lh.plate, 'cut')} below their top: make row 1 at least that high.`);
      if (!lidStays(lh, lid.depth * 100, lid.kg)) add('error', 'lid-stays', 'size', `A lid ${uLen(lid.depth, 'cut')} deep and about ${lid.kg} kg is more than two stays hold up: make it shallower or narrower, or take the lid out and make the top row a drawer or a door.`);
    }
  }
  // the lights: all on one plug-in driver (hwLed), so their watts can't pass the biggest Kobo has
  if (s.base.type !== 'wall' && lay.rows.some(r => r.led)) {
    const led = hwLed(s, t);
    if (led.driver && !led.driverRef) add('error', 'led-watts', 'rows', `Its LED strips would draw about ${Math.round(led.watts)} W, and Kobo’s biggest driver gives ${led.biggest} W with a fifth to spare for ${Math.floor(led.biggest / LED_SPARE)} W: light fewer rows.`);
  }
  // with no knobs, only what springs open on a push can be opened
  const stuckD = drawers.length > 0 && !RUNNERS[s.runners].push, stuckE = doorRows.length > 0 && !HINGES[s.hinges].push;
  if (s.pull === 'none' && (stuckD || stuckE)) add('error', 'no-pull', 'pull', `With no knobs ${stuckD && stuckE ? 'the drawers need push-to-open runners and the doors push-to-open hinges'
    : stuckD ? 'the drawers need push-to-open runners' : 'the doors need push-to-open hinges'}, or they can’t be opened.`);
  if (s.pull === 'none' && s.lid) add('error', 'no-pull', 'pull', 'With no knob or handle the lid has nothing to lift it by: give it a knob or a handle.');
  if (drawers.length && s.pull === 'handle' && !RUNNERS[s.runners].push) {
    const fw = Math.min(...drawers.map(cw)) - 0.004, pull = hwPull('handle', fw);
    if (!pull.ok) add('error', 'handle-fit', 'pull', `The shortest handle is ${uLen(pull.len, 'in')} long, and a drawer front ${uLen(fw, 'in')} wide needs ${uLen(0.02, 'in')} of front beside it each side: use knobs, or make it wider.`);
  }
  // what it stands on: legs Kobo can buy near its height; castors that carry it, and a piece that won't tip over on them
  if (s.base.type === 'legs') {
    const leg = hwLeg(s.base.h);
    if (leg.part && leg.off > 0.01) add('warn', 'leg-height', 'base/h', `No leg Kobo knows is ${uLen(s.base.h, 'in')} tall; the nearest is ${uLen(leg.h, 'in')}. Kobo’s legs come ${hwLegHeights()} tall.`);
  }
  if (s.base.type === 'castors') {
    const kg = pieceKg(s, ctx), c = hwCastor(kg, s);
    if (!c.ok) add('error', 'castor-load', 'base', `It would weigh about ${Math.round(kg)} kg, and with what goes in it each castor would carry ${Math.round(c.need)} kg: Kobo’s biggest castors carry ${Math.round(c.load)} kg each. Make it smaller, or stand it on legs.`);
    if (h > 2 * Math.min(w, d)) add('warn', 'castor-tip', 'size', `It’s tall for its footprint to stand on castors: it tips when pushed. Keep it under ${uLen(2 * Math.min(w, d))} tall, or stand it on legs.`);
  }
  // hung on the wall: a screw that reaches far enough into it, nothing on the piece Kobo can't hang yet, and the plugs' own loads
  // against what pulls on them (wallPull): an error when not even concrete holds it full, a warning when hollow brick doesn't
  const rail = wallRail(s, t);
  if (rail) {
    const hw = hwWall(t + tb);
    if (split(0) && lay.rows[0].cells.some(c => c.fill === 'closed')) add('error', 'wall-reach', 'rows/0', 'Its wall screws go in from inside the top row, and a closed column can’t be reached: make every column of the top row open, a door or a drawer.');
    if (s.lid) add('error', 'wall-lid', 'lid', 'A piece with a lid stands on the floor: leave the lid out, or give it a base.');
    // its lights have no cable (hwStick), so nothing comes out between the back and the wall
    if ((s.under && !hwStick(w - 0.02)) || (s.rows.some(r => r.led) && !hwStick(w - 2 * t - 0.02))) add('error', 'wall-led', s.under ? 'under' : 'rows', `The shortest light with no cable is ${uLen(Math.min(...hwParts('stick').flatMap(p => p.lengths), 0.24), 'in')} long: make the piece wider, or leave the light out.`);
    if (lay.rows.length > 1 && lay.rows[0].fill === 'closed') add('error', 'wall-reach', 'rows/0', 'Its wall screws go in from inside the top row, and a closed row can’t be reached: make the top row open, a door or a drawer.');
    if (rail.loose && !lay.ok) add('error', 'shelf-low', 'size/h', `A floating shelf is hollow, so its batten and the screws fit inside: make it at least ${lenUp(2 * t + 0.03)} high in this board.`);
    if (!hw) add('error', 'wall-parts', 'base', 'Kobo has no wall plug and screw to hang a piece with yet: stand it on the floor.');
    else {
      if (t + tb > hw.most + 1e-9) add('error', 'wall-screw', 'board/main', `The wall screws go through ${uMm(t + tb)} of board here, and reach far enough into the wall through ${uMm(hw.most)} at most: choose a thinner board.`);
      const pull = wallPull(s, ctx, rail), full = Math.round(pull.own + pull.goods), holds = (k) => carryVerdict(pull.each, pull.loads[k]) !== 'over';
      const most = (k) => `${WALL_KINDS[k]} about ${Math.floor(pull.takes(k))} kg`;
      if (lay.ok && !holds('concrete')) add('error', 'wall-load', 'size', `Full it would weigh about ${full} kg and pull about ${Math.round(pull.each)} kg on each of its ${pull.n} wall plugs, and in concrete they hold ${pull.loads.concrete} kg: make it shallower, ${rail.loose ? 'or taller' : 'or smaller'}.`);
      else if (lay.ok && !holds('hollow')) add('warn', 'wall-load', 'size', `Full it would weigh about ${full} kg${rail.loose ? ' (a metre of books is 30 kg)' : ''} and pull about ${Math.round(pull.each)} kg on each of its ${pull.n} wall plugs. ${holds('brick') ? 'Concrete and solid brick hold' : 'Concrete holds'} that. In a weaker wall put less on it: ${[...(holds('brick') ? [] : ['brick']), 'hollow', 'plasterboard'].map(most).join(', ')}. Find out what your wall is before you drill.`);
      if (s.rows.some(r => r.fill === 'door' && r.opens === 'down')) add('warn', 'wall-flap', 'rows', 'Leaning on an open flap pulls on the wall plugs more than what’s inside does, and Kobo’s sum doesn’t count it.');
    }
  }
  // the biggest parts against their sheets, either way round
  const fits = (a, b, sh) => Math.max(a, b) <= sh.len + 1e-9 && Math.min(a, b) <= sh.wid + 1e-9;
  if (!fits(w, d, ctx.sheet) || !fits(sideH, d - tb, ctx.sheet)) add('error', 'sheet', 'size', `A part is bigger than a ${uLen(ctx.sheet.len)} × ${uLen(ctx.sheet.wid)} sheet: make it smaller.`);
  else if (tb > 0 && lay.ok && !backPanels(s, lay, t, ctx.backSheet)) add('error', 'sheet-back', 'size', `The back is bigger than a ${uLen(ctx.backSheet.len)} × ${uLen(ctx.backSheet.wid)} sheet, so it has to be cut in pieces that meet on a board, and no board is in the right place. ${rail ? 'Put a shelf across it' : 'Keep the size, and split the rows into the same columns, so a board stands between them from top to bottom, or put a shelf across'}: each piece of the back has to fit a sheet.`);
  // holes: inside their board, clear of the boards that meet it, and not where a drawer runs
  s.holes.forEach((o, i) => {
    const at = holeAt(s, o, t, tb), path = `holes/${i}`, dia = uMm(o.dia);
    if (!at.fits) { add('error', 'hole-edge', path, `The ${dia} hole on the ${o.on} is too near an edge or a joint: keep its edge at least ${uMm(0.015)} from the board’s edges and from the boards that meet it.`); return; }
    if (o.on === 'back' && !(tb > 0)) { add('error', 'hole-back', path, 'A floating shelf has no back to cut a hole in: leave it out.'); return; }
    const across = (a) => at.y + at.r > a.y0 && at.y - at.r < a.y1;
    // the rail (or the batten) it hangs by, across the back under the top
    if (rail && (o.on === 'top' ? at.z - at.r < -d / 2 + tb + t : o.on !== 'bottom' && across(rail) && (o.on === 'back' || at.z - at.r < -d / 2 + tb + t))) {
      add('error', 'hole-rail', path, `The ${dia} hole on the ${o.on} is where the piece is screwed to the wall: move it ${o.on === 'top' ? 'forward' : 'down'}.`); return;
    }
    // a board between two columns: under a hole in the top, over one in the bottom, across one in the back
    if (o.on !== 'left' && o.on !== 'right' && columnBoards(s, lay).some(b => at.x + at.r > b.x0 && at.x - at.r < b.x1 && (o.on === 'top' ? b.first === 0 : o.on === 'bottom' ? b.last === lay.rows.length - 1 : across(b)))) {
      add('error', 'hole-column', path, `The ${dia} hole on the ${o.on} is where a board between two columns stands: move it left or right.`); return;
    }
    if (o.on === 'back' || o.on === 'left' || o.on === 'right') {
      if (lay.dividers.some(across)) add('error', 'hole-divider', path, `The ${dia} hole on the ${o.on} crosses a shelf between two rows: move it up or down.`);
      else if (o.on !== 'back' && hingePlates(s, lay, o.on, t, ctx.material).some(p => at.y + at.r > p.y0 && at.y - at.r < p.y1 && at.z - at.r < p.z1 && at.z + at.r > p.z0))
        add('error', 'hole-hinge', path, `The ${dia} hole on the ${o.on} is where a door’s hinge is screwed to the side: move it back, or up or down.`);
      else if (drawers.some(across)) add('error', o.on === 'back' ? 'hole-behind-drawer' : 'hole-beside-drawer', path, o.on === 'back'
        ? `The ${dia} hole in the back is behind a drawer, which would catch the cable: put it beside an open row, or in the top, behind the drawers.`
        : `The ${dia} hole on the ${o.on} is where a drawer’s runner goes: put it beside an open row.`);
    }
    if (o.on === 'top' && lay.rows[0].cells.some(c => c.fill === 'drawer') && run) {
      // the drawers reach run.reach back from the front: a cable through the top behind them needs the hole's edge 1 cm further back.
      // Shorter drawers clear it: the longest runners that end 1 cm before the hole's front edge
      const front = d / 2 - (at.z + at.r), clear = front - t - 0.01;
      if (front < run.reach + 0.01 - 1e-9) {
        // the longest drawers of a kind of runner that stop before it: this kind's, else the first other kind that has them
        const stops = (k) => { const r = hwRunner({ ...s, runners: k, drawerLen: clear }, t, tb); return r.ok && clear >= 0.15 ? r.len : null; };
        const own = stops(run.key), other = own ? null : Object.keys(RUNNERS).find(k => k !== run.key && stops(k));
        // moving it back is only offered while there's room to: its edge can come to 1.5 cm from the back board
        const back = d - tb - at.r - 0.015 - (d / 2 - at.z) > 0.01 ? ', or move the hole back' : '';
        add('error', 'hole-over-drawer', path, `The ${dia} hole in the top is over the top drawer, which reaches ${uLen(run.reach, 'in')} back: a cable through it would drop in. ${own
          ? `Set drawerLen to ${uLen(own, 'in')} so the drawers stop before it${back}.`
          : other ? `${runnerWords([run.key])} runners are at least ${uLen(run.shortest, 'in')} long; with ${runnerWords([other]).toLowerCase()} runners, set drawerLen to ${uLen(stops(other), 'in')}${back}.`
          : `Make the top row open${back}.`}`);
      }
    }
  });
  if (tipsOver(w, d, h) && !rail) add('warn', 'tip', 'size', `It’s tall for its ${w < d ? 'width' : 'depth'}: fix it to the wall so it can’t tip over.`);
  // the shelves under books, the shallowest there is (behind doors, they're set back by a door's thickness)
  // (a board across the piece spans between its sides and the boards between columns that hold it up from below, heldSpan; a shelf
  // behind a column's doors, its column)
  const holds = cells.filter(c => rowHolds(s, c.ri, c.fill));
  const span = Math.max(0, ...holds.map(c => c.ri).filter(i => lay.rows.length > 1 && i < lay.rows.length - 1).map(i => heldSpan(s, lay, i, t)), ...holds.filter(c => c.shelves).map(cw), holds.some(c => c.ri === 0) ? heldSpan(s, lay, -1, t) : 0, holds.length && lay.rows.every(r => r.cells.length === 1) ? w - 2 * t : 0);
  const depth = d - tb - 0.01 - Math.max(0, ...cells.filter(c => c.shelves).map(c => behindDoors(s, c, t)));
  const sag = holds.length ? shelfSags(span, t, ctx.material, depth, ctx.use) : null;
  if (sag) add('warn', 'sag', 'rows', `Shelves ${uLen(span)} wide bend under ${!ctx.use || ctx.use === 'books' ? 'books or anything as heavy' : LOAD_USES[ctx.use].name.toLowerCase()} in this board, more as the months go by; keep them under ${uLen(sag)}, or use a thicker or stiffer board.`);
  // room for knees: Kobo's own measures (docs/CATALOG.md, "Desks")
  layCells(lay).filter(c => c.knee).forEach(c => {
    const tr = c.tray ? trayAt(s, c, t) : null, high = (tr ? tr.under : c.y1) - lay.baseH, wide = c.x1 - c.x0;
    if (c.tray && !tr) add('error', 'tray-fit', `rows/${c.ri}`, `A keyboard tray needs the space for your knees at least ${uLen(TRAY_LEAST + 0.04)} wide and the desk at least ${uLen(0.33)} deep: make room for it, or leave "tray" out.`);
    if (lay.ok && (high < KNEE_H - 1e-9 || wide < KNEE_W - 1e-9)) add('warn', 'knee', `rows/${c.ri}`, `The space for your knees is ${uLen(wide)} wide and ${uLen(high)} high. ${uLen(KNEE_W)} by ${uLen(KNEE_H)} is about the least to sit at.`);
  });
  // a seat: held up well enough for someone to sit on, and with room over it
  if (lay.ok) lay.rows.forEach((r, i) => {
    if (!s.rows[i].seat) return;
    const wide = heldSpan(s, lay, i, t), most = seatSags(wide, t, ctx.material, d - tb - 0.01);
    if (most) add('error', 'seat-bend', `rows/${i}`, `The seat spans ${uLen(wide)} with nothing under it, and this board bends too much there under someone of ${SEAT_KG} kg. ${i < lay.rows.length - 1 ? 'Split the row under it into columns, so the board between them holds it up' : 'Give it a row under it, split into columns'}, each at most ${uLen(most)} wide.`);
    if (r.y0 < 0.38 || r.y0 > 0.52) add('warn', 'seat-height', `rows/${i}`, `The seat is ${uLen(r.y0)} off the floor. Most chairs are about ${uLen(0.45)}.`);
    if (r.h < 0.9) add('warn', 'seat-room', `rows/${i}`, `There’s ${uLen(r.h)} over the seat: too low for a grown-up to sit up straight.`);
  });
  if (ctx.sit && h <= 0.6 && h >= 0.3 && s.base.type !== 'wall') {
    const wide = heldSpan(s, lay, -1, t), most = seatSags(wide, t, ctx.material, d - tb - 0.01);
    if (most) add('warn', 'seat-bend', 'size/w', `Its top spans ${uLen(wide)}: this board bends too much there under someone of ${SEAT_KG} kg sitting in the middle. A thicker board, or a board under it at most ${uLen(most)} from the next, holds better.`);
  }
  // a compartment nothing can get into: shut by a fixed front, with no lid over it and nothing screwed to it
  if (lay.ok && !isShelfBox(s)) lay.rows.forEach((r, i) => {
    if ((i === 0 && s.lid) || r.h < 0.1 || (s.fixed || []).some(f => f.on === 'front')) return;
    if (r.cells.some(c => c.fill === 'closed')) add('warn', 'sealed', `rows/${i}`, `${lay.rows.length > 1 ? `Row ${i + 1}` : 'It'} ${r.cells.length > 1 ? 'has a column that’s' : 'is'} shut for good: nothing can be kept in it.`);
  });
  return out;
}
/* Whether the sliding doors of a row (r: doorCells'; i its place) can be made: what their kit's maker allows (hwSlide), and Kobo's own
   least sizes: a door SLIDE_LEAST wide and high, and SLIDE_ROOM left behind them. The board over them must stay flat: the maker of the
   big kit allows 4 mm between the highest and the lowest of the opening, taken for the small one too, whose sheet gives none, with
   the doors it carries hanging from it. */
const SLIDE_LEAST = 0.25, SLIDE_ROOM = 0.1, SLIDE_LEVEL = 0.004;
function slideChecks(s, r, i, lay, ctx) {
  const t = ctx.t, S = slideOf(s, r, t), out = [], path = `rows/${i}`, d = s.size.d, add = (level, code, at, text) => out.push({ level, code, path: at, text });
  if (!S) { add('error', 'slide-parts', path, 'Kobo has no kit for sliding doors yet: let them open to the side.'); return out; }
  const P = S.part, room = d - ctx.tb - S.depth - 0.005;
  if (S.wrong === 'thin') add('error', 'slide-thick', 'board/main', `Sliding doors need a board at least ${uMm(P.door[0])} thick, and these would be ${uMm(t)}: choose a thicker board.`);
  else if (S.wrong === 'heavy') add('error', 'slide-heavy', path, `Each sliding door in row ${i + 1} would weigh about ${Math.round(S.kg)} kg, and the strongest kit Kobo has carries ${P.load} kg a door: make it narrower or lower, or use three doors.`);
  else if (S.wrong) add('error', 'slide-long', path, `The longest rails for ${S.n} sliding doors are ${uLen(P.lengths[P.lengths.length - 1], 'in')}: make the piece narrower.`);
  if (S.w < SLIDE_LEAST - 1e-9) add('error', 'slide-narrow', path, `The ${S.n === 2 ? 'two' : 'three'} sliding doors in row ${i + 1} would each be ${uLen(S.w, 'cut')} wide: ${S.n === 3 ? 'use two (doors: 2), or ' : ''}make it wider, or let its doors open to the side.`);
  if (S.h < SLIDE_LEAST - 1e-9) add('error', 'slide-short', path, `The sliding doors in row ${i + 1} would be ${uLen(S.h, 'cut')} high, too low for what they run on: make the row at least ${lenUp(SLIDE_LEAST + P.less)} high, or make it a drawer.`);
  if (room < SLIDE_ROOM - 1e-9) add('error', 'slide-depth', 'size/d', `Two sliding doors, one in front of the other, take ${uLen(S.depth, 'cut')} of the depth, and ${uLen(Math.max(0, room), 'cut')} would be left behind them: make it at least ${lenUp(SLIDE_ROOM + ctx.tb + S.depth + 0.005)} deep, or let its doors open to the side.`);
  if (r.shelves && innerGap(r, t) < 0.1 - 1e-9)
    add('error', 'door-shelves', path, `${r.shelves} shelves behind the sliding doors in row ${i + 1} would leave ${uLen(innerGap(r, t), 'cut')} between them: leave at least ${uLen(0.1, 'in')}, with fewer shelves or a taller row.`);
  const span = heldSpan(s, lay, i - 1, t), bend = shelfSag(span, d - ctx.tb, t, ctx.material, P.type === 'hung' ? S.n * S.kg / (r.x1 - r.x0) : 0).later;
  if (bend > SLIDE_LEVEL) add('warn', 'slide-sag', path, `The board over the sliding doors in row ${i + 1} spans ${uLen(span)} and would sag about ${uSag(bend)} in time${P.type === 'hung' ? ', carrying them' : ' even with nothing on it'}. Past ${uMm(SLIDE_LEVEL)} they stop running freely. Split the row into columns, so a board holds it up in the middle, or use a thicker board.`);
  return out;
}
/* Whether things are put in row i (fill: its fill): an open or a door row, not a drawer (its things go in the box, on its runners)
   nor a closed row (behind a fixed front nothing can reach), unless it's the top row under a lid, which opens over it. */
function rowHolds(s, i, fill) { return fill === 'open' || fill === 'door' || (fill === 'closed' && !!s.lid && i === 0); }
/* Tall for its footprint: more than three times as tall as its narrow side, and over 90 cm. The narrow side is usually its depth; a
   piece turned to open from its end (w less than d) tips across its width. The check warns ('tip'), and How it's made fixes such a
   piece to the wall (cabinetKit), unless it stands on castors. */
function tipsOver(w, d, h) { return h > 3 * Math.min(w, d) && h > 0.9; }
/* A lid's fixed strip: how deep the board at the back of the top is that stays put, the lid hinged to its front edge. Kobo's own
   proportion (docs/CATALOG.md, "The lid"): room for two screws a side down into the sides (screwSpots) and for the hinge's leaf,
   and it keeps the lid, standing open, off the wall behind. */
const LID_STRIP = 0.05;
/* A lid as it's built (s: a design with lid), for boards t thick of a material (BOARD_KG_M3's keys): where its hinge line is (z0, from
   the piece's centre, where the strip meets the lid), how deep it is from there to its front edge, and what it weighs (kg). */
function lidOf(s, t, material) {
  const { w, d } = s.size, depth = d - LID_STRIP;
  return { z0: -d / 2 + LID_STRIP, depth, kg: Math.round(w * depth * t * (BOARD_KG_M3[material] || 600) * 10) / 10 };
}
/* How deep a closed compartment under a lid may go and its bottom still be reached through the lid, for an opening `across` metres
   at its narrowest (front to back, from the strip to the fixed front, or the inside width when that's less), in metres:
   designChecks' lid-deep warns past it. TODO(owner): Kobo's rule. As it stands, Kobo's stand-in, from no source: twice the
   opening's narrow side, at most 60 cm (about a grown-up's arm). A 45 cm blanket box passes; a 75 cm console 23 cm deep, one
   compartment the whole height, doesn't. Does a wide chest you lean into go deeper than a slot only an arm fits in? Who reaches in
   (a child, at a toy chest)? Does it stand where you can lean over it, or behind a sofa? */
function lidWell(across) {
  return Math.min(0.6, 2 * across);
}
/* A least length said so the length it names passes: lengths show to the millimetre or the sixteenth of an inch, rounded to the
   nearest, so 0.8 mm more (just over half a sixteenth) is never shown as less than it is. */
const lenUp = (m) => uLen(m + 0.0008, 'cut');
// and a most length said so the length it names passes: 0.8 mm less, so it's never shown as more than it is
const lenDown = (m) => uLen(m - 0.0008, 'cut');
/* Where the shelves behind a door row's doors are (r: a row as solveRows places it), for boards t thick: each shelf's underside, up
   from the row's bottom. Where they were dragged to (shelfAt) while they still fit in the row in order, else evenly spaced. */
function innerShelves(r, t) {
  const n = r.shelves || 0, at = r.shelfAt, even = Array.from({ length: n }, (_, i) => ((r.h - n * t) / (n + 1)) * (i + 1) + t * i);
  if (!Array.isArray(at) || at.length !== n) return even;
  const ok = at.every((v, i) => v >= 0 && v <= r.h - t + 1e-9 && (i === 0 || v >= at[i - 1] + t - 1e-9));
  return ok ? at.slice() : even;
}
/* The smallest space a door row's shelves leave: under the first, between two, over the last. */
function innerGap(r, t) {
  const b = innerShelves(r, t);
  return Math.min(...b.map((v, i) => v - (i ? b[i - 1] + t : 0)), r.h - (b.length ? b[b.length - 1] + t : 0));
}
/* The least a row can be dragged down to (a shelf dragged up or down squeezes the rows each side of it), for boards t thick: the
   smallest opening its fill still works in. TODO(owner): a maker's rule. As it stands, the checks' own limits: an open row 10 cm (a
   paperback), a drawer 9 cm (designChecks' least, a box 5 cm deep inside), a door row 21 cm (a door needs 20 cm for its two hinges,
   with its gaps) or more for the shelves behind it, 10 cm round each. Should an open row keep room for something taller? Should a
   drawer keep the room its runners' rail needs (hwRunner's railH)? */
function rowMin(row, t) {
  if (row.fill === 'cells') return Math.max(row.opens === 'slide' ? SLIDE_LEAST + 0.02 : 0, ...row.cells.map(c => rowMin(c, t)));
  if (row.fill === 'drawer') return 0.09 * (row.drawers || 1);
  if (row.fill === 'door') return Math.max(row.opens === 'slide' ? SLIDE_LEAST + 0.02 : 0.21, ((row.shelves || 0) + 1) * 0.1 + (row.shelves || 0) * t);
  if (row.shelves) return (row.shelves + 1) * 0.1 + row.shelves * t;
  return 0.1;
}
/* A shelf dragged to height y (its centre, from the floor) in How it's made, for boards t thick (key: kits.js's name for it):
   - shelf:<row id>: the board under that row, between it and the next. The two rows take their new heights in metres; the rows in
     shares ("1fr") keep theirs, since what they share is the same. Its top is snapped to the whole centimetre from the floor.
   - inner:<row id>:<i>: the i-th shelf behind a door row's doors (from the bottom). Its underside is snapped to the whole centimetre
     from the row's bottom, and kept in the row's shelfAt.
   Each is kept between its neighbours, each row at least rowMin and each shelf with 10 cm round it. Returns the design, the shelf's
   centre and the two spaces each side of it, or null when it can't move (no room, or no such shelf). */
function dragShelf(s, key, y, t) {
  const lay = solveRows(s, t), ids = designIds(s.rows), r4 = (v) => Math.round(v * 10000) / 10000;
  const div = /^shelf:(r\d+)$/.exec(key || ''), inn = /^inner:(r\d+)(?:c(\d))?:(\d)$/.exec(key || '');
  if (div) {
    const i = ids.indexOf(div[1]), a = lay.rows[i], b = lay.rows[i + 1];
    if (i < 0 || !b || !lay.ok || (s.rows[i].fill === 'drawer' && s.rows[i + 1].fill === 'drawer')) return null;
    const lo = b.y0 + rowMin(s.rows[i + 1], t) + t, hi = a.y1 - rowMin(s.rows[i], t);
    if (lo > hi + 1e-9) return null;
    const top = Math.min(hi, Math.max(lo, Math.round((y + t / 2) * 100) / 100)), hA = r4(a.y1 - top), hB = r4(top - t - b.y0);
    const rows = s.rows.map((r, j) => (j === i ? { ...r, h: hA } : j === i + 1 ? { ...r, h: hB } : r));
    return { design: { ...s, rows }, y: top - t / 2, spaces: [hA, hB] };
  }
  if (inn) {
    const i = ids.indexOf(inn[1]), j = inn[2] === undefined ? -1 : Number(inn[2]), k = Number(inn[3]), r = j < 0 ? lay.rows[i] : i < 0 ? null : lay.rows[i].cells.find(c => c.i === j);
    if (i < 0 || !lay.ok || !r || !(r.fill === 'door' || (j >= 0 && r.fill === 'open')) || !(k < (r.shelves || 0))) return null;
    const b = innerShelves(r, t), lo = (k ? b[k - 1] + t : 0) + 0.1, hi = (k < b.length - 1 ? b[k + 1] : r.h) - t - 0.1;
    if (lo > hi + 1e-9) return null;
    b[k] = r4(Math.min(hi, Math.max(lo, Math.round((y - t / 2 - r.y0) * 100) / 100)));
    const rows = s.rows.map((x, n) => (n !== i ? x : j < 0 ? { ...x, shelfAt: b } : { ...x, cells: x.cells.map((c, m) => (m === j ? { ...c, shelfAt: b } : c)) }));
    return { design: { ...s, rows }, y: r.y0 + b[k] + t / 2, spaces: [r4((k < b.length - 1 ? b[k + 1] : r.h) - b[k] - t), r4(b[k] - (k ? b[k - 1] + t : 0))] };
  }
  return null;
}
/* A row dragged to another place in the column (to: its index from the top), its doors or drawers with it: the rows keep their ids
   (written in from now on), so their parts keep their names and a maker's holes on them. Null when it doesn't move. */
function dragRow(s, id, to) {
  const w = designWithIds(s), i = w.rows.findIndex(r => r.id === id), j = Math.max(0, Math.min(w.rows.length - 1, Math.round(to)));
  if (i < 0 || i === j) return null;
  const rows = w.rows.slice(), [r] = rows.splice(i, 1);
  rows.splice(j, 0, r);
  return { ...w, rows };
}
/* Where the hinges' plates are screwed to a side (left or right) of a design laid out as lay, for boards t thick of a material: the
   box each takes on that side, [y0, y1] up and [z0, z1] front to back, behind the door's thickness at each hinge on that side. Only
   the leaves hung on the side have them: a folding door's first leaf (its hinges carry both leaves), not its second. A flap's stays
   are screwed to the sides too; where depends on the stay's sheet, so they aren't checked yet. */
function hingePlates(s, lay, side, t, material) {
  const out = [], z1 = s.size.d / 2 - t;
  // (in a split row, only the end columns' doors hang on a side; the others hang on the boards between columns)
  for (const c of layCells(lay)) if (c.fill === 'door' && c.opens !== 'slide' && c.i === (side === 'left' ? 0 : c.n - 1)) for (const lf of doorLeaves(s, c, t)) {
    if (lf.side !== side || lf.opens === 'down' || lf.fold === 1) continue;
    const kg = doorKg(lf, t, material) * (lf.opens === 'fold' ? 2 : 1);
    for (const y of hingeYs(lf, hingeCount(lf.h, kg) || 2)) out.push({ y0: y - 0.03, y1: y + 0.03, z0: z1 - 0.07, z1 });
  }
  return out;
}
/* The paths of a design a patch may change (RFC 6902, add, replace and remove only). The API's design.mjs keeps the same list. */
const DESIGN_PATHS = [/^\/size(\/(w|d|h))?$/, /^\/base(\/(type|h))?$/, /^\/board(\/(main|back))?$/, /^\/rows(\/(\d+|-)(\/(h|fill|opens|doors|hinge|shelves|rail|led|seat|knee|tray|cells(\/(\d+|-)(\/(w|fill|doors|hinge|shelves|drawers|rail|knee|tray))?)?))?)?$/,
  /^\/(runners|hinges|pull|drawerLen|ledTone|lid|under)$/, /^\/fixed(\/(\d+|-)(\/(what|on|v|n))?)?$/, /^\/frame(\/(type|tube|join|legs|angle|size|tone|boards|heights|top|rail|brace))?$/, /^\/holes(\/(\d+|-)(\/(on|u|v|dia))?)?$/];
/* A whole /size or /board changes what it names and keeps the rest: DeepSeek often sends the three sizes as one object, and once
   only some of them. */
const DESIGN_MERGED = ['size', 'board', 'frame'];
/* Settings a piece may not use, and the rows that do: taking one off changes nothing, and is only a change missed when a row uses it. */
const DESIGN_IDLE = { '/runners': (c) => c.fill === 'drawer', '/hinges': (c) => c.fill === 'door' && c.opens !== 'slide', '/ledTone': (c) => !!c.led };
/* A patch applied to a copy of a design, an operation at a time; one that doesn't apply is skipped and counted. Cleaned after.
   Of the design's own parts only the holes (no holes), drawerLen (drawers as long as fit) and the lid (a fixed top) can be removed whole; its rows, size
   and the rest can only be changed. */
function applyDesignPatch(s, ops) {
  const doc = JSON.parse(JSON.stringify(s));
  let skipped = 0; const idle = [];
  for (const op of Array.isArray(ops) ? ops.slice(0, 30) : []) {
    try {
      if (!op || !['add', 'replace', 'remove'].includes(op.op) || typeof op.path !== 'string' || !DESIGN_PATHS.some(re => re.test(op.path))) throw 0;
      // the model tidies away the runners of a piece with no drawers, the hinges of one with no doors: nothing is lost by keeping them
      if (op.op === 'remove' && Object.hasOwn(DESIGN_IDLE, op.path)) { idle.push(op.path); continue; }
      const keys = op.path.split('/').slice(1), last = keys.pop();
      const parent = keys.reduce((x, k) => { if (!x || typeof x !== 'object' || !(k in x)) throw 0; return x[k]; }, doc);
      if (Array.isArray(parent)) {
        const i = last === '-' ? parent.length : Number(last);
        if (!Number.isInteger(i) || i < 0 || i > parent.length - (op.op === 'add' ? 0 : 1)) throw 0;
        if (op.op === 'add') parent.splice(i, 0, op.value);
        // a row replaced whole keeps its id: the model never sends one, and a maker's holes hang on it
        else if (op.op === 'replace') parent[i] = parent === doc.rows && parent[i] && parent[i].id && op.value && typeof op.value === 'object' && !op.value.id ? { ...op.value, id: parent[i].id } : op.value;
        else parent.splice(i, 1);
      } else if (op.op === 'remove') {
        if (!(last in parent) || (parent === doc && !['holes', 'drawerLen', 'lid', 'under', 'fixed', 'frame'].includes(last))) throw 0;
        delete parent[last];
      } else {
        const merge = parent === doc && DESIGN_MERGED.includes(last) && op.value && typeof op.value === 'object' && !Array.isArray(op.value);
        parent[last] = merge ? { ...parent[last], ...op.value } : op.value;
      }
    } catch (e) { skipped++; }
  }
  // another number of boards on a frame, with no heights said: they're spaced again, evenly
  const sent = (k) => (Array.isArray(ops) ? ops : []).some(op => op && (op.path === `/frame/${k}` || (op.path === '/frame' && op.value && op.value[k] !== undefined)));
  if (doc.frame && typeof doc.frame === 'object' && sent('boards') && !sent('heights')) delete doc.frame.heights;
  // put on the wall, or taken off it, with no height said: the other kind of base's height means nothing here, so its own usual one
  const b = doc.base, was = s.base.type === 'wall', saidH = (Array.isArray(ops) ? ops : []).some(op => op && (op.path === '/base/h' || (op.path === '/base' && op.value && op.value.h !== undefined)));
  if (b && typeof b === 'object' && (b.type === 'wall') !== was && !saidH) delete b.h;
  const design = cleanDesign(doc), fills = design.rows.flatMap(row => row.cells || [row]);
  return { design, skipped: skipped + idle.filter(k => fills.some(DESIGN_IDLE[k])).length };
}
/* The numbers the checks need, from the boards a design names (kits.js: boardOf, Kobo's basics when it names none), and the space
   it must fit when there is one (limit). */
function designCtx(s, limit = null, use = 'books', sit = false) {
  const main = boardOf('main', s.board.main), back = boardOf('back', s.board.back);
  const sheet = (b) => (b ? { len: b.board.len, wid: b.board.wid } : { len: 2.44, wid: 1.22 });
  // a floating shelf has no back board
  return { t: main ? main.board.thick : 0.018, tb: isShelfBox(s) ? 0 : back ? back.board.thick : 0.003, sheet: sheet(main), backSheet: sheet(back), material: main ? main.board.material : 'pine',
    backMaterial: back ? back.board.material : 'hardboard', ...(limit ? { limit } : {}), use, sit };
}
/* A space as a limit for designChecks and the API: { w, d, h } in metres, only the sizes it has (a free stretch is as deep as the room
   in front of it: cleanDesign's ranges cap a piece anyway); null for none. */
function designLimit(sp) {
  if (!sp) return null;
  const out = {};
  for (const k of ['w', 'd', 'h']) if (typeof sp[k] === 'number' && isFinite(sp[k]) && sp[k] > 0) out[k] = Math.round(sp[k] * 1000) / 1000;
  return Object.keys(out).length ? out : null;
}
/* The least depth a piece with drawers can have with its boards: the shortest runners of any kind Kobo has (hwRunner), behind the
   front board and in front of the back, as drawer-depth reckons it. A space shallower than it goes to the model with it (the API's
   space.drawers), so it knows before it draws rather than from a fix round. */
function drawersNeed(s, { t, tb }) {
  return Math.min(...Object.keys(RUNNERS).map(k => hwRunner({ ...s, runners: k, drawerLen: null }, t, tb).shortestNeed)) + tb + hwRunner(s, t, tb).rail + t;
}
/* The boards and runners the model may choose from: the catalogue's, by ref, as few words as tell them apart. */
const designBoards = () => [...boardList('main'), ...boardList('back')].slice(0, 40)
  .map(b => ({ ref: b.ref, name: b.name, material: b.board.material, thick_mm: Math.round(b.board.thick * 1000), for: b.board.thick < 0.008 ? 'back' : 'main' }));
/* ---------- Held to what was asked, in Kobo's code (the owner, 26 December 2026: "The five small fixes") ----------
   Fourteen real pieces described to Kobo came back with its starting chest as the answer, rows that didn't add up, suggestions that
   didn't fit, and notes about drawers that weren't there. The model reads the words; what follows doesn't depend on it. */
/* The lengths in someone's words, in metres: near(v) says whether v is one of them. A number with no unit may be any of them. */
function saidLengths(words) {
  const got = [], IN = 0.0254, units = { mm: [0.001], cm: [0.01], m: [1], in: [IN], ft: [12 * IN], '': [0.01, 0.001, 1, IN, 12 * IN] };
  for (const m of String(words || '').matchAll(/(\d+(?:[.,]\d+)?)(?:\s*(mm|cm|m|in|inch(?:es)?|ft|feet|["”″]|['’′])(?![\p{L}\d]))?/giu)) {
    const u = (m[2] || '').toLowerCase(), key = /^(in|["”″])/.test(u) ? 'in' : /^(f|['’′])/.test(u) ? 'ft' : u;
    for (const k of units[key]) got.push(Number(m[1].replace(',', '.')) * k);
  }
  return (v, e = 0.006) => got.some(x => Math.abs(x - v) <= e);
}
/* The least a row can be: what designChecks refuses below (a drawer's 9 cm and its runners' rail, a door's two hinges, a flap's stays,
   ten centimetres between shelves). */
function rowLeast(s, r, ctx) {
  if (r.fill === 'cells') return Math.max(r.opens === 'slide' ? SLIDE_LEAST + 0.021 : 0, ...r.cells.map(c => rowLeast(s, c, ctx)));
  if (r.fill === 'drawer' && r.drawers) return r.drawers * rowLeast(s, { fill: 'drawer' }, ctx);
  if (r.fill === 'open' && r.shelves) return rowMin(r, ctx.t) + 0.001;
  if (r.fill === 'drawer') { const run = hwRunner(s, ctx.t, ctx.tb); return Math.max(0.09, run.railH && !RUNNERS[run.key].under ? run.railH + 0.04 : 0); }
  if (r.fill === 'door') return Math.max(r.opens === 'slide' ? SLIDE_LEAST + 0.021 : (r.opens === 'down' ? hwFlap().minH : 0.2) + 0.006, r.shelves ? (r.shelves + 1) * 0.1 + r.shelves * ctx.t + 0.006 : 0);
  return r.fill === 'open' ? 0.1 : 0.03;
}
/* A new piece's rows shared out again when they don't fit, or one is too low for what it is: each keeps its share of the height as
   the model drew it, none goes under its least (rowLeast), and a height the person gave stays (words). The model adds heights up badly:
   three of the fourteen pieces couldn't be used for that alone. Left as it was when no sharing fits. */
function shareRows(s, ctx, words = '') {
  if (isShelfBox(s)) return s;
  const lay = solveRows(s, ctx.t), hs = lay.rows.map(r => r.h), least = s.rows.map(r => rowLeast(s, r, ctx));
  if (lay.ok && hs.every((h, i) => h >= least[i] - 1e-6)) return s;
  const said = saidLengths(words), keep = s.rows.map((r, i) => typeof r.h === 'number' && said(r.h) && r.h >= least[i]);
  const inner = hs.reduce((a, h) => a + h, 0), free = inner - s.rows.reduce((a, r, i) => a + (keep[i] ? r.h : 0), 0);
  const open = s.rows.map((r, i) => i).filter(i => !keep[i]);
  if (!open.length || free < open.reduce((a, i) => a + least[i] + 0.001, 0)) return s;
  const want = s.rows.map(r => (typeof r.h === 'number' ? r.h : designFr(r.h) * 0.2)), out = {};
  for (let left = open; left.length;) {
    const k = (free - open.filter(i => out[i]).reduce((a, i) => a + out[i], 0)) / left.reduce((a, i) => a + want[i], 0);
    const low = left.filter(i => want[i] * k < least[i] + 0.001);
    if (!low.length) { left.forEach(i => { out[i] = want[i] * k; }); break; }
    low.forEach(i => { out[i] = least[i] + 0.001; }); left = left.filter(i => !low.includes(i));
  }
  const unit = Math.min(...open.map(i => out[i]));
  return cleanDesign({ ...s, rows: s.rows.map((r, i) => (keep[i] ? r : { ...r, h: `${(out[i] / unit).toFixed(3)}fr` })) });
}
/* What a piece is finished in once more is asked of it: a new finish on all of it takes the place of every other, one on its fronts of
   theirs and of any one front's. */
const finishOver = (had, got) => (got.length ? [...had.filter(f => !got.some(g => g.on === 'all' || g.on === f.on || (g.on === 'fronts' && f.on.startsWith('rows')))), ...got] : had);
/* Two lines that say the same: the model words what it can't do again on every round. */
function sameLine(a, b) {
  const ws = (x) => new Set((x.toLowerCase().match(/[\p{L}\d]{4,}/gu) || []).map(w => w.slice(0, 6))), x = ws(a), y = ws(b), n = [...x].filter(w => y.has(w)).length;
  return n > 0.5 * Math.min(x.size, y.size);
}
/* What a line about something Kobo can't make is about, in the three languages people write in: a second line about the same things
   isn't said, whatever its words ("no mirror", then "El espejo no se puede hacer"). */
const CANT_ABOUT = ['mirror|espejo|mirall', 'glass|cristal|vidrio|vidre', 'metal|steel|metálic|metàl|acero|acer|frame|marco|estructura', 'rail|barra', 'hook|gancho|percha|ganxo', 'light|led|luz|luces|llum', 'wheel|castor|rueda|roda', 'basket|cesta|cistell', 'tray|bandeja|safata', 'socket|plug|usb|enchufe|endoll|charg', 'lock|cerradura|llave|key', 'cushion|upholster|cojín|tapiz|coixí', 'tilt|abatib|bascul', 'lift|elevable|sube|rise', 'curv|round|redonde|arrodon', 'solid|maciz|massís', 'leg|pata|pota', 'inside|interior', 'handle|knob|tirador|pomo', 'column|side by side|columna|al lado', 'extend|extensible|fold|pleg']
  .map(x => new RegExp(`(?<![\\p{L}])(?:${x})`, 'iu'));
const CANT_METAL = 2;      // metal and frames, in CANT_ABOUT
const cantAbout = (x) => CANT_ABOUT.map((re, i) => (re.test(x) ? i : -1)).filter(i => i >= 0);
const cantOnce = (x, had) => { const a = cantAbout(x), b = new Set(had.flatMap(cantAbout)); return !a.length || a.some(i => !b.has(i)); };
/* What they asked for that Kobo doesn't make and the shops sell: what in their words says so (all of said), the line when the model
   said nothing of it (about: how one that did is told), and which products do. The nearest in size to the piece is named, so a no comes
   with somewhere to go. */
const METAL_WORD = '(?:metal(?:lic)?|steel|iron|hierro|acero|acer|ferro|met[áàa]lic[oa]?s?)', METAL_BITS = '(?:handles?|knobs?|pulls?|rails?|hooks?|hinges?|runners?|tirador(?:es)?|pomos?|barras?|ganchos?|bisagras?|gu[ií]as?)';
/* Whether it's the piece they want of metal, not only its handles or its rail, and not "no metal". */
const METAL_NOT = new RegExp(`(?<![\\p{L}])(?:(?:no|without|sin|sense|not)\\s+(?:\\p{L}+\\s+)?${METAL_WORD}|${METAL_WORD}\\s+(?:\\p{L}+\\s+){0,2}${METAL_BITS}|${METAL_BITS}\\s+(?:\\p{L}+\\s+){0,3}${METAL_WORD})(?![\\p{L}])`, 'giu');
const metalSaid = (words) => new RegExp(`(?<![\\p{L}])${METAL_WORD}(?![\\p{L}])`, 'iu').test(words.replace(METAL_NOT, ' '));
/* The colour they give the metal, right before or after it; '' for none. */
const metalColour = (words) => (words.replace(METAL_NOT, ' ').match(new RegExp(`${COLOUR_SAID.source}(?=\\s+${METAL_WORD})|(?<=${METAL_WORD}\\s+(?:en\\s+|de\\s+color\\s+|(?:frame|legs)\\s+in\\s+)?)${COLOUR_SAID.source}`, 'giu')) || []).join(' ');
/* A frame in the colour they gave its metal, when the model left it the usual black; and with a board on top, unless it has a hanging
   rail or they said it has none (a TV table with "glass shelves" came with nothing to stand the TV on). */
const NO_TOP = /(?<![\p{L}])(?:(?:no|without|sin|sense)\s+(?:\p{L}+\s+)?(?:top|tapa|tablero|sobre|encimera)|open[ -]top(?:ped)?)(?![\p{L}])/iu;
function frameRight(s, words) {
  if (s.frame && s.frame.top === 'open' && !s.frame.rail && !NO_TOP.test(words)) s = cleanDesign({ ...s, frame: { ...s.frame, top: 'board' } });
  if (s.frame) {
    s = cleanDesign({ ...s, frame: frameSettled(s.frame, words) });
    // legs told to lean so far that they'd meet under the top lean as far as they can
    const F = s.frame.angle && s.frame.legs !== 'x' ? frameWork(s, designCtx(s)) : null, most = F && F.L.inner < 0.06 ? legsMost(s.frame, s.size, F.st.post.b) : 0;
    if (most >= 3) s = cleanDesign({ ...s, frame: { ...s.frame, angle: most } });
  }
  const said = s.frame && s.frame.tone === 'black' && metalColour(words).toLowerCase().slice(0, 4), tone = said && ['white', 'grey'].find(k => FRAME_TONE_SAID[k].split(' ').some(w => w.slice(0, 4) === said));
  return tone ? cleanDesign({ ...s, frame: { ...s.frame, tone } }) : s;
}
const NOT_KOBO = [
  { said: [{ test: (x) => metalSaid(x) }], about: /metal|met[áà]lic|steel|iron|hierro|acero/i,
    frame: true, say: 'A metal frame on this one: Kobo makes them for shelves and tables, with no drawers or doors.', ok: (p) => p.surface === 'metal' || !!(p.trim && p.trim.surface === 'metal') || /metal|acero/i.test(`${p.name} ${p.material || ''}`), kinds: ['bookcase', 'table', 'dresser', 'wardrobe'] },
  { said: [/shoe|zapat|sabat/i, /tilt|tip(?:s|ping)?[- ]?(?:out|forward)|abatib|bascul|inclin/i], about: /tilt|tip|abatib|bascul|inclin/i,
    say: 'Shoe compartments that tip forward: Kobo’s flaps fall open level.', ok: (p) => pieceRole(p) === 'shoes', kinds: ['dresser', 'bookcase', 'wardrobe'] },
];
/* What sliding doors can't have, in Kobo's own words when theirs ask for it: soft close, and a knob or a handle, which the other door
   would run into. Where nothing else on the piece takes a pull, the model's own line about handles goes: it speaks of ones that aren't
   there. */
const SLIDE_SAID = /\bsliding\b(?! (?:out|tray|shel|drawer|keyboard))|\bdoors?\b[^.;]{0,40}\bslid(?:e|es)\b|\bslid(?:e|es)\b[^.;]{0,20}\bdoors?\b|\bbypass doors?\b|corredera|corrediza|deslizante|puertas? que se desli[sz]an?|corredis+[ae]|lliscant/i;                      // the same in infra/lambda/design.mjs, held equal by a test
const SOFT_SAID = /soft[- ]?clos|cierre (?:suave|amortiguado|lento)|amortigua|tancament suau|esmorte/i, PULL_SAID = /\b(?:handles?|knobs?|tirador\w*|poms?|pomos?)\b/i;
const takesPull = (s) => !!s.lid || layCells(solveRows(s, designCtx(s).t)).some(c => c.fill === 'drawer' || (c.fill === 'door' && c.opens !== 'slide'));
function notSliding(words, unsupported, s, fresh = false) {
  if (!s.rows.some(r => r.opens === 'slide')) return SLIDE_SAID.test(words) && fresh && !s.frame && !unsupported.some(x => SLIDE_SAID.test(x)) ? [...unsupported, 'Sliding doors there: Kobo makes them across the whole width, one passing in front of the other, so these are ordinary doors.'] : unsupported;
  const out = PULL_SAID.test(words) && !takesPull(s) ? unsupported.filter(x => !PULL_SAID.test(x)) : [...unsupported];
  if (SOFT_SAID.test(words) && !out.some(x => SOFT_SAID.test(x))) out.push('Soft close on the sliding doors: their kit doesn’t come with it.');
  if (PULL_SAID.test(words) && !takesPull(s)) out.push('Knobs or handles on the sliding doors: one door passes in front of the other, so each has a round pull sunk into it.');
  return out;
}
/* Three sliding doors when their words say three; two is what Kobo draws, and the model loses the count as often as not. */
const THREE_SLIDE = /\b(?:three|3|tres)\s+(?:\p{L}+\s+){0,2}?(?:doors|puertas|portes)/iu;
const slideThree = (s, words) => ({ s: THREE_SLIDE.test(words) && s.rows.filter(r => r.opens === 'slide').length === 1 ? cleanDesign({ ...s, rows: s.rows.map(r => (r.opens === 'slide' ? { ...r, doors: 3 } : r)) }) : s });
/* What a board they didn't ask for is there for, when the back is in pieces: null when it's in one. */
function backSaid(s) {
  const c = designCtx(s), q = c.tb > 0 && !s.frame ? backPanels(s, solveRows(s, c.t), c.t, c.backSheet) : null;
  if (!q || q.length < 2) return null;
  const up = q.some(p => p.x0 > -s.size.w / 2 + 1e-6), across = q.some(p => p.y0 > baseUnder(s) + 1e-6);
  return `The back is cut in ${q.length} pieces, as one sheet isn’t big enough. They meet on ${[up && 'the board between the columns', across && 'a shelf right across'].filter(Boolean).join(' and ')}, so it can’t do without ${up && across ? 'them' : 'it'}.`;
}
/* A size they gave that came back smaller because the back didn't come out of its sheets (from: the first answer's size, when it failed sheet-back). */
function sheetCut(words, from, s) {
  const said = saidLengths(words), cut = from ? ['w', 'h'].filter(k => said(from[k]) && from[k] - s.size[k] > 0.006) : [];
  return cut.map(k => `${uLen(from[k], 'in')} ${k === 'w' ? 'wide' : 'high'}: it’s ${uLen(s.size[k], 'in')}, as its back comes from ${uLen(designCtx(s).backSheet.len)} × ${uLen(designCtx(s).backSheet.wid)} sheets, and two pieces need a board between columns, or a shelf, to meet on.`);
}
/* unsupported with those lines, for a design s. */
function notKobo(words, unsupported, s) {
  let out = [...unsupported];
  const pool = typeof allProducts === 'function' ? allProducts() : [], far = (p) => ['w', 'd', 'h'].reduce((a, k) => a + Math.abs(p[k] - s.size[k]) / Math.max(p[k], s.size[k]), 0);
  for (const r of NOT_KOBO) {
    if (r.frame && s.frame) continue;
    if (!r.said.every(re => re.test(words)) ) continue;
    // a cabinet drawn in place of a frame: Kobo's own line, as the model's says the drawers it has just drawn can't be made
    if (r.frame && wantsFronts(words)) out = out.filter(x => !r.about.test(x) && !/\bframe\b|estructura|marco/i.test(x));
    if (!out.some(x => r.about.test(x))) out.push(r.say);
    const near = pool.filter(p => placeable(p) && p.shop !== 'Kobo basics' && r.kinds.includes(p.kind) && r.ok(p)).sort((a, b) => far(a) - far(b))[0];
    if (near) out.push(`The catalogue has ${near.name} (${uDims(near.w, near.d, near.h)}${typeof near.price === 'number' ? `, €${near.price}` : ''}).`);
  }
  return out;
}
/* A front they want shut for good, so a closed row is what they asked for. */
const BLIND_SAID = /never opens?|doesn.t open|\bfixed\b|\bblank\b|\bblind\b|\b(?:false|fake|dummy) |no se abr|\bfij[oa]s?\b|\bcieg[oa]s?\b|\bfals[oa]s?\b|no s.obr|\bfix[ae]?\b|floating shel|balda flotante/i;
/* Whether they named a colour the answer leaves out: neither in its finish nor said to be on a part Kobo can't colour alone. "White can't
   be applied" is no answer: it can. */
function colourMissing(words, finish, unsupported) {
  if (finish.length) return false;
  const stem = (x) => x.toLowerCase().slice(0, 4), all = (x) => (x.match(new RegExp(COLOUR_SAID.source, 'giu')) || []).map(stem), apart = unsupported.filter(x => FINISH_ELSE.test(x.replace(SOLID, ''))).flatMap(all);      // (no solid oak still leaves its look)
  const said = all(words), named = said.filter(x => x !== 'colo');               // "color blanco" is white, not one more colour
  return (named.length ? named : said).some(x => !apart.includes(x));
}
/* The colours and woods they named that are on nothing: not in the finish, by its name or its board, nor said to be beyond it. */
const COLOUR_VAGUE = /^(?:colo|pain|pint|lacq|laca|ral|dark|ligh)/i;
const COLOUR_SAME = ['whit blan', 'blac negr', 'grey gray gris', 'blue azul blau blav navy', 'gree verd sage mint oliv', 'red roja rojo verm', 'yell amar grog must', 'pink rosa', 'oran nara taro terr', 'purp mora lila', 'brow marr', 'crea crem beig ivor', 'oak robl rour', 'waln noga nogu', 'beec haya faig', 'ash fres frei', 'mapl arce', 'cher cere', 'teak teca', 'rust'];
function coloursLeft(words, finish, unsupported, board) {
  if (!finish.length || finish.some(f => !f.name && f.is !== 'none')) return [];
  const cut = (x) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').slice(0, 4), stem = (x) => COLOUR_SAME.find(g => g.split(' ').includes(cut(x))) || cut(x), all = (x) => ((x || '').match(new RegExp(COLOUR_SAID.source, 'giu')) || []);
  const had = new Set([...finish.map(f => f.name || ''), ...unsupported, board || ''].flatMap(all).map(stem)), seen = new Set();
  return all(words).filter(x => !COLOUR_VAGUE.test(x) && !had.has(stem(x)) && !seen.has(stem(x)) && seen.add(stem(x)));
}
/* Where a second colour goes that Kobo can't put on (designFinish does all of it, its fronts, its top or one front). */
const FINISH_ELSE = /\b(solid|maciz[oa]|mass[ií]s|massissa|top|worktop|tabletop|legs?|feet|frame|inside|interior|edges?|metal|glass|knobs?|handles?|tapa|encimera|sobre|patas?|interior|marco|bordes?|vidrio|cristal|potes|vora|vidre)\b/i;
const FINISH_TOP = /\b(?:top|worktop|tabletop|tapa|encimera|sobre)\b/i;
/* "Tapa" is a cabinet's top board as well as a lid: "con la tapa de madera" asks for a top of wood, unless they say it opens. */
const topBoard = (words) => /\btapa (?:de|en) \p{L}/iu.test(words) && !/\btapa\b[^.;]{0,60}\b(?:abat|levant|elev|abr|obr|al[cz]|sub|aixec|bisagr|frontiss)|(?:por|desde|per) (?:arriba|dalt)|\bba[uú]l|\barc[oó]n|\blid\b/iu.test(words);
const SOLID = /\b(?:solid|maciz[oa]|mass[ií]s|massissa)\b/i;
const designFails = (s, limit) => designChecks(s, designCtx(s, limit)).filter(c => c.level === 'error');
/* The same piece as little higher as it takes to pass Kobo's checks, to the centimetre; null when height doesn't settle it. */
function designGrown(s, limit = null, words = '') {
  const most = Math.min(2.4, (limit && limit.h) || Infinity);
  for (let h = Math.ceil(s.size.h * 100 - 1e-6) + 1; h / 100 <= most + 1e-9; h++) {
    const x = cleanDesign({ ...s, size: { ...s.size, h: h / 100 } }), y = shareRows(x, designCtx(x, limit), words);
    if (!designFails(y, limit).length) return y;
  }
  return null;
}
/* A suggestion with all three sizes in it ("100 × 50 × 45 cm"), in metres; null for any other. */
function sizeIn(option) {
  const m = /(\d+(?:[.,]\d+)?)\s*(?:cm|mm|m|in|["”″])?\s*(?:[×x*]|by|por|per)\s*(\d+(?:[.,]\d+)?)\s*(?:cm|mm|m|in|["”″])?\s*(?:[×x*]|by|por|per)\s*(\d+(?:[.,]\d+)?)\s*(cm|mm|m\b|in\b|inch|["”″])?/i.exec(option || '');
  if (!m) return null;
  const n = [m[1], m[2], m[3]].map(x => Number(x.replace(',', '.'))), u = (m[4] || '').toLowerCase();
  const k = u === 'mm' ? 0.001 : u === 'm' ? 1 : /^(in|["”″])/.test(u) ? 0.0254 : u === 'cm' || Math.max(...n) > 5 ? 0.01 : 1;
  return { w: n[0] * k, d: n[1] * k, h: n[2] * k };
}
/* Kobo's own question, when what they asked for passes only on a higher piece than they said: how high, with the piece as it would be. Null
   when height doesn't settle it, or they've been asked. */
const KEEP_HEIGHT = 'Keep the height, with fewer rows';
function askHigher(s, limit, words) {
  if (words.includes(KEEP_HEIGHT)) return null;
  const big = designGrown(s, limit, words); if (!big) return null;
  const h = uLen(big.size.h, 'in'), yes = `Make it ${h} high`;
  return { big, q: { ask: `All of that needs a piece ${h} high, not ${uLen(s.size.h, 'in')}. Make it higher?`, options: [yes, KEEP_HEIGHT], default: yes } };
}
const answerFirst = (q) => (q.default && q.options.includes(q.default) ? q.default : q.options[0]);
/* What Kobo suggests, drawn before it's offered: the questions' first answers go to the model as if they had been picked (free: the
   Send's own id), and the piece it draws goes through the checks. When it fits, tried keeps it for whoever presses Draw it. When it
   doesn't, the size suggested grows until it does, or, when the size was theirs, Kobo asks for the height it needs. Any other size on
   offer that this piece can't be is taken out. A question only they can answer (no options) isn't tried. Never stops a question. */
async function designTrial(text, design, asked, opts) {
  if (!asked.length || asked.some(q => !q.options.length)) return { questions: asked };
  const questions = asked;
  const words = [text, ...asked.map(q => q.ask)].join(' '), answers = questions.map(q => ({ ask: q.ask, answer: String(answerFirst(q)).slice(0, 120) }));
  let r;
  try { r = await designAsk(text, design, { ...opts, answers, trial: false, most: 2 }); } catch (e) { return { questions: asked }; }
  if (r.askFirst) return { questions: asked };
  // the question the size came from: one with all three, else one whose answer is the height it was drawn at
  const three = questions.findIndex(q => sizeIn(answerFirst(q))), at = three >= 0 || saidLengths(text)(r.design.size.h) ? three : questions.findIndex(q => saidLengths(answerFirst(q))(r.design.size.h)), fails = (d) => designFails(d, opts.limit).length > 0;
  let qs = questions.map((q, i) => ({ ...q, default: answers[i].answer })), got = answers;
  if (fails(r.design)) {
    const big = designGrown(r.design, opts.limit, words);
    if (!big) return { questions: questions.length ? questions : asked };
    if (at >= 0) {
      const size = uDims(big.size.w, big.size.d, big.size.h);
      qs = qs.map((q, i) => (i === at ? { ...q, options: [size, ...q.options.filter(o => o !== answers[at].answer)].slice(0, 4), default: size } : q));
      got = answers.map((a, i) => (i === at ? { ...a, answer: size } : a));
    } else {
      const more = askHigher(r.design, opts.limit, words); if (!more) return { questions: questions.length ? questions : asked };
      qs = [...qs.slice(0, 2), more.q];
      got = qs.map(q => ({ ask: q.ask, answer: q.default }));
    }
    r = { ...r, design: big, checks: designChecks(big, designCtx(big, opts.limit)), assumptions: designNotes(r.assumptions, big, words, true) };
  }
  if (at >= 0) qs = qs.map((q, i) => (i !== at ? q : { ...q, options: q.options.filter(o => {
    const size = o !== q.default && sizeIn(o); if (!size) return true;
    const x = cleanDesign({ ...r.design, size }); return !fails(shareRows(x, designCtx(x, opts.limit), words)) || !!designGrownLegs(x, opts.limit, words);
  }) }));
  return { questions: qs, tried: { answers: got, result: r } };
}
/* The same piece on the legs its own height calls for (a suggestion lower than the one drawn), when that's what makes it fit. */
function designGrownLegs(s, limit, words) {
  if (s.base.type !== 'legs') return null;
  const x = cleanDesign({ ...s, base: { type: 'legs', h: hwLeg(Math.min(0.14, s.size.h * 0.15)).h } }), y = shareRows(x, designCtx(x, limit), words);
  return designFails(y, limit).length ? null : y;
}
/* The words for a colour or a wood's look, in English, Spanish and Catalan (the API's design.mjs keeps the same list: a test holds
   them equal). */
const COLOUR_SAID = /\b(?:colou?r(?:s|ed)?|white|black|gr[ea]y|blue|navy|green|sage|mint|olive|red|yellow|mustard|pink|orange|terracotta|purple|lilac|brown|cream|beige|ivory|paint(?:ed)?|lacquer(?:ed)?|oak|walnut|beech|ash|maple|cherry|teak|rustic|dark wood|light wood|ral|color(?:es)?|blanc[oa]s?|negr[oa]s?|gris(?:es)?|azul(?:es)?|verdes?|roj[oa]s?|amarill[oa]s?|rosa|naranja|morad[oa]s?|marr[oó]n(?:es)?|crema|pint(?:ad[oa]s?|ar|alo|ala)|lacad[oa]s?|roble|nogal|haya|fresno|arce|cerezo|teca|r[uú]stic[oa]?|blancs?|blanques?|negres?|blau|blava|verda?|vermella?|groga?|taronja|roure|noguera|faig|freixe)(?![\p{L}\d])/iu;
/* The model's notes, held to the piece as drawn: what one says about how many there are of something, where it is, a length, a
   board or the knobs has to be true of the design, or it goes ("the two drawers sit side by side" under a drawing of one). Colour is
   Kobo's to say (designFinish), and so is what stands beside what: a note or a request about it gets Kobo's own line, read off the
   design (columnsLine, or that every row goes from side to side). */
const NOTE_NEVER = /\b(?:rails?|hooks?|trays?|mirrors?|glass|metal|steel|barras?|perchas?|ganchos?|bandejas?|espejos?|cristal|vidrio|met[aá]lic[oa]s?|penjadors?|ganxos?|safata|mirall)\b|narrow(?:er|est)|\btaper|más estrech[oa]s? (?:arriba|hacia)|\bno (?:back|sides)\b|\bwithout (?:a )?(?:back|sides)\b|\bsin (?:trasera|fondo|laterales)\b/i;
/* about the placeholder the model started from, which they never saw, or about the rules it was given */
const NOTE_START = /\b(?:starting|initial|existing|original) (?:design|piece|soft-close|knobs?|runners?|legs?)\b|\bdesign already had\b|\bdiseño (?:de partida|inicial)\b|\bya tenía el diseño\b|\b(?:the )?design already (?:has|have)\b|\bya está en el diseño\b|\bdisseny (?:de partida|inicial)\b|\bpieza (?:de partida|inicial)\b|names? no kind|no (?:wood )?kind|\bkind (?:keeps|was given)\b/i;
const NOTE_BESIDE = /\bone side\b|\bthe other side\b|\bon the other\b|(?:a|en) un lado\b|\bin (?:a|one|the same|a single) row\b|next to each other|en (?:una|la misma) fila\b|side[- ]by[- ]side|\bcolumns?\b|\bknees?\b|(?:left|right)[- ]hand|\b(?:on|to) the (?:left|right)\b|\b(?:left|right) (?:side|column|part|half|section)\b|\bsplit\b|\bcolumnas?\b|\bizquierd[oa]\b|\bderech[oa]\b|\brodillas?\b|al lado|lado a lado|\bcolumnes?\b|\besquerra\b|\bdreta\b|costat/i;
const NOTE_COUNTS = { one: 1, single: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, pair: 2, un: 1, una: 1, dos: 2, dues: 2, tres: 3, cuatro: 4, quatre: 4, cinco: 5, cinc: 5, seis: 6, sis: 6, siete: 7, set: 7, ocho: 8, vuit: 8, nueve: 9, diez: 10 };
const NOTE_THINGS = [['drawer', 'drawers?|caj[oó]n(?:es)?|calaix(?:os)?'], ['door', 'doors?|puertas?|port(?:a|es)'], ['open', 'open(?:ings?| spaces?| rows?)|huecos?|forats?'], ['shelf', 'shel(?:f|ves)|baldas?|estantes?|prestatges?'], ['row', 'rows?|filas?|files']];
const ROWS_RUN = 'Every row goes from side to side';
/* Whether the words ask for things side by side, so the model is told how (design.mjs, COLUMN_TEXT): what NOTE_BESIDE has, three doors
   or more in a row, a grid, a stack of drawers under a desk. */
const COLUMN_WORDS = /\b(?:three|four|3|4|tres|cuatro|quatre) (?:\w+ )?(?:doors?|puertas?|portes)\b|\bcompartments?\b|\bcompartiment(?:os?|s)\b|\bcub(?:es?|by|bies|os?)\b|\bgrid\b|\bcuadr[ií]cula\b|\bdividers?\b|\bdivi(?:siones|dido|dida)\b|(?<![\d.,])\d ?[x×] ?\d(?![\d.,]| ?[x×]| ?(?:cm|m)\b)|\bdesk\b|\bescritorio\b|\bescriptori\b|\bboth sides\b|\beach side\b|\ba los lados\b|\blaterales\b|\bcada lado\b|\bbeside\b|\bnext to\b|\bjunto a\b/i;
const columnsSaid = (words, s = null) => NOTE_BESIDE.test(words) || COLUMN_WORDS.test(words) || !!(s && s.rows.some(r => r.fill === 'cells'));
/* What stands beside what, read off the design, from the top: "Row 2: a door, then three drawers one above the other". */
const CELL_SAID = { drawer: ['a drawer', 'drawers'], door: ['a door', 'doors'], open: ['an open space', ''], knee: ['room for your knees', ''], closed: ['a closed front', ''] };
function columnsLine(s) {
  const n = s.rows.length, num = ['', '', 'two', 'three', 'four', 'five'], cell = (c) => (c.fill === 'drawer' && c.drawers ? `${num[c.drawers]} drawers one above the other` : c.fill === 'door' && c.doors === 2 ? 'a pair of doors' : c.knee ? `${CELL_SAID.knee[0]}${c.tray ? ', with a keyboard tray over it' : ''}` : `${CELL_SAID[c.fill][0]}${c.fill === 'open' && c.shelves ? ` with ${c.shelves === 1 ? 'a shelf' : `${num[c.shelves]} shelves`}` : ''}${c.fill === 'open' && c.rail ? ' with a hanging rail' : ''}`);
  const row = (r) => { const cs = r.cells.map(cell); if (r.opens === 'slide') return `${cs.every(x => x === cs[0]) ? `${cs[0]}, in each of ${num[cs.length]} columns` : cs.join(', then ')}, all behind ${r.doors === 3 ? 'three ' : ''}sliding doors`; return cs.every(x => x === cs[0]) && !r.cells[0].drawers && CELL_SAID[r.cells[0].fill][1] && r.cells[0].doors !== 2 ? `${num[cs.length]} ${CELL_SAID[r.cells[0].fill][1]} side by side` : cs.every(x => x === cs[0]) ? `${cs[0]}, in each of ${num[cs.length]} columns` : `${cs.join(', then ')}`; };
  const got = s.rows.map((r, i) => (r.cells ? [i, row(r)] : null)).filter(Boolean);
  const said = got.filter(([i, x], k) => !k || got[k - 1][1] !== x || got[k - 1][0] !== i - 1);
  return `From left to right: ${said.map(([i, x]) => `${n > 1 ? `row${got.some(([a, y]) => a === i + 1 && y === x) ? 's' : ''} ${i + 1}${(() => { let j = i; while (got.some(([a, y]) => a === j + 1 && y === x)) j++; return j > i ? ` to ${j + 1}` : ''; })()}, ` : ''}${x}`).join('; ')}.`;
}
/* A new piece's seat where they said, or at SEAT_AT when they didn't: the model's sums for the rows under it come out wrong as often as
   right. The rows under it share the height out as the model shared it, two alike too low to use become one, and the seat's own row
   takes the rest. A piece with no seat, or one that's right, comes back as it was. */
const SEAT_AT = 0.45;
function seatHeld(s) {
  const i = s.rows.findIndex(r => r.seat), c = designCtx(s), lay = solveRows(s, c.t), deep = s.size.d - c.tb - 0.01;
  if (i < 0 || !lay.ok || !seatSags(heldSpan(s, lay, i, c.t), c.t, c.material, deep) || !s.rows[i + 1]) return s;
  const next = cleanDesign({ ...s, rows: s.rows.map((r, k) => (k > i && r.fill === 'open' && !r.rail ? { h: r.h, fill: 'cells', cells: [{ w: '1fr', fill: 'open' }, { w: '1fr', fill: 'open' }] } : r)) });
  return seatSags(heldSpan(next, solveRows(next, c.t), i, c.t), c.t, c.material, deep) ? s : next;
}
function seatRows(s0, words) {
  // a seat too wide for its board stands on one under its middle: a plain open row under it becomes two columns
  const s = seatHeld(s0);
  const i = s.rows.findIndex(r => r.seat), t = designCtx(s).t, lay = solveRows(s, t);
  if (i < 0 || !lay.ok) return s;
  const said = [...words.matchAll(/(?<![\d.,])(\d+(?:[.,]\d+)?)\s*(cm|m)\b/gi)].map(m => Number(m[1].replace(',', '.')) * (m[2].toLowerCase() === 'cm' ? 0.01 : 1)).filter(v => v >= 0.38 && v <= 0.52 && !Object.values(s.size).some(x => Math.abs(x - v) < 0.001));
  const at = said.length === 1 ? said[0] : SEAT_AT;
  if (said.length === 1 ? Math.abs(lay.rows[i].y0 - at) < 0.006 : lay.rows[i].y0 >= 0.38 && lay.rows[i].y0 <= 0.52) return s;
  let under = s.rows.slice(i + 1).map((r, k) => ({ r, h: lay.rows[i + 1 + k].h }));
  // the seat's top from the floor: the base, the bottom, each row under it and the board over it (a board between every two of them)
  const room = () => at - lay.baseH - t - under.length * t, alike = (r) => JSON.stringify({ ...r, h: 0, id: 0 });
  while (under.length > 1 && room() / under.length < 0.13 && alike(under[under.length - 1].r) === alike(under[under.length - 2].r)) under = under.slice(0, -1);
  if (!under.length || room() / under.length < 0.09) return s;
  const sum = under.reduce((a, x) => a + x.h, 0), rows = [...s.rows.slice(0, i), { ...s.rows[i], h: '1fr' }, ...under.map(x => ({ ...x.r, h: Math.round(room() * x.h / sum * 1000) / 1000 }))];
  const next = cleanDesign({ ...s, rows }), now = solveRows(next, t);
  return now.ok && Math.abs(now.rows[i].y0 - at) < 0.02 ? next : s;
}
/* What Kobo puts right on a new piece itself, without asking the model again (its second go at these turned a hall stand upside down,
   27 December 2026). Each gives the design and, when something they asked for changed, the line that says so. */
/* Rows written from the floor up: a seat with only sealed fronts under it, and what stands under a seat over it. */
function seatUpright(s0) {
  // a sealed strip at the bottom, under shelves the seat stands on, holds nothing and does nothing
  let s = s0;
  const i = s.rows.findIndex(r => r.seat);
  while (i >= 0 && s.rows.length > i + 2 && s.rows[s.rows.length - 1].fill === 'closed' && s.rows.slice(i + 1, -1).some(r => r.fill !== 'closed')) s = cleanDesign({ ...s, rows: s.rows.slice(0, -1) });
  const under = s.rows.slice(i + 1);
  return i > 0 && under.length && under.every(r => r.fill === 'closed') && s.rows.slice(0, i).every(r => r.fill !== 'closed') ? cleanDesign({ ...s, rows: s.rows.slice().reverse() }) : s;
}
const LID_SAID = /\blids?\b|\blift|\btapa\b|\btop\b|abatible|elevable|\bopens? (?:up|from above)|storage|\bbaúl\b|\btrunk\b|\bchest\b|\btoy box\b/i;
/* Hooks on the front at a height with no board there go on the board there is; more hooks than fit in a line are as many as do. */
function hooksFit(s0) {
  let s = s0;
  const lay0 = solveRows(s, designCtx(s).t), off = lay0.ok ? fixedSpots(s, lay0, designCtx(s).t).filter(f => f.o.what === 'hooks' && f.wrong === 'place' && f.o.v !== null) : [];
  if (off.length && layCells(lay0).some(c => c.fill === 'closed' && c.y0 > 1)) s = cleanDesign({ ...s, fixed: s.fixed.map((o, i) => (off.some(f => f.i === i) ? { ...o, v: null } : o)) });
  const lay = solveRows(s, designCtx(s).t), over = lay.ok ? fixedSpots(s, lay, designCtx(s).t).filter(f => f.o.what === 'hooks' && f.most > 0 && f.o.n > f.most) : [];
  if (!over.length) return { s };
  return { s: cleanDesign({ ...s, fixed: s.fixed.map((o, i) => { const f = over.find(x => x.i === i); return f ? { ...o, n: f.most } : o; }) }),
    said: `${over[0].o.n} coat hooks in a line: ${over[0].most} fit there, ${uLen(HOOK_GAP, 'in')} apart, so that’s how many it has.` };
}
/* Drawers or doors left with nothing to open them by: they push open when the words want no handles, else they get knobs. */
const NO_PULLS = /\b(?:no|without|sin|sense|senza)\s+(?:\p{L}+\s+(?:or|ni|o)\s+)?(?:\p{L}+\s+)?(?:handles?|knobs?|pulls?|tiradores?|pomos?|poms?)|handle-?less|push[- ]to[- ]open|\bpush\b/iu;
function pullsRight(s, words) {
  const has = (f) => s.rows.some(r => r.fill === f || (r.cells || []).some(c => c.fill === f)), dr = has('drawer') && s.runners !== 'push', dd = s.rows.some(r => (r.fill === 'door' && r.opens !== 'slide') || (r.cells || []).some(c => c.fill === 'door')) && s.hinges !== 'push';
  if (s.pull !== 'none' || (!dr && !dd)) return { s };
  return { s: cleanDesign(NO_PULLS.test(words) ? { ...s, ...(dr ? { runners: 'push' } : {}), ...(dd ? { hinges: 'push' } : {}) } : { ...s, pull: 'knob' }) };
}
/* What they asked for that a column or a door can't take, said: a flap beside something else, and more than three shelves in one place. */
const FLAP_SAID = /\bflaps?\b|drop[- ]?down|\bpuertas? abatibles?\b|\btrampillas?\b/i, SHELVES_SAID = /(?<![\p{L}\d])(four|five|six|seven|eight|cuatro|cinco|seis|siete|ocho|quatre|cinc|sis|[4-9])\s+(?:\p{L}+\s+)?(?:shelves|baldas|estantes|prestatges)/iu;
const SHELVES_N = { four: 4, five: 5, six: 6, seven: 7, eight: 8, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, quatre: 4, cinc: 5, sis: 6 };
function askedElse(s, words) {
  const out = [], cells = s.rows.flatMap(r => r.cells || [r]), m = SHELVES_SAID.exec(words), n = m ? SHELVES_N[m[1].toLowerCase()] || Number(m[1]) : 0;
  if (FLAP_SAID.test(words) && !s.rows.some(r => r.opens === 'down') && s.rows.some(r => (r.cells || []).some(c => c.fill === 'door'))) out.push('A flap beside something else: a flap takes the whole width, so what opens there is a door hung at its side.');
  if (n && cells.some(c => c.shelves === 3) && Math.max(s.rows.filter(r => r.fill === 'open').length, ...s.rows.map((r, i) => (r.cells || []).length)) < n) out.push(`${n} shelves in one place: three is the most behind a door or in a column, so it has three.`);
  return out;
}
/* A desk whose knee space stops at a board half way up: the same columns over it, open where the knees go. They become one row, so the
   space goes from the top to the floor; a column with two things in it, one above the other, keeps the lower one. */
const TRAY_SAID = /\bkeyboard\b|\bteclado\b|\bteclat\b/i;
function kneeDown(s, words) {
  const n = s.rows.length - 1, low = s.rows[n], up = s.rows[n - 1], j = low.cells ? low.cells.findIndex(c => c.knee) : -1;
  if (j < 0 || !up || !up.cells || up.cells.length !== low.cells.length || up.cells.some((c, i) => c.w !== low.cells[i].w) || up.cells[j].fill !== 'open') return { s };
  const t = designCtx(s).t, c = layCells(solveRows(s, t)).filter(x => x.ri === n)[j];
  if (!c || c.y1 - c.y0 >= KNEE_H) return { s };
  let lost = false;
  const cells = low.cells.map((c2, i) => {
    const a = up.cells[i];
    if (i === j) return { ...c2, shelves: undefined, ...(TRAY_SAID.test(words) ? { tray: true } : {}) };
    if (a.fill !== c2.fill) { const [keep, gone] = c2.fill === 'open' ? [a, c2] : [c2, a]; lost = `${CELL_SAID[gone.fill][0]} and ${keep.fill === 'drawer' ? 'drawers' : CELL_SAID[keep.fill][0]} one above the other there can’t be made yet, so ${keep.fill === 'drawer' ? 'drawers fill it' : `${CELL_SAID[keep.fill][0]} fills it`}`; return { ...keep, w: c2.w }; }
    return a.fill === 'drawer' ? { ...c2, drawers: Math.min(DESIGN_STACK, (a.drawers || 1) + (c2.drawers || 1)) } : c2;
  });
  const next = cleanDesign({ ...s, rows: [...s.rows.slice(0, -2), { ...low, h: up.h === low.h || n === 1 ? '1fr' : low.h, cells }] });
  return { s: next, said: lost ? `Beside the space for your knees, a column is one thing from top to bottom: ${lost}.` : null };
}
/* What a frame can't hold, and that it's metal they want it to stand on: the model drew a bedside table "with two drawers" as an open
   frame without a word about them, and a bench on hairpin legs as a chest. Each goes back once. */
const FRAME_FRONTS = /(?<![\p{L}])(?:drawers?|doors?|cupboards?|caj[oó]n(?:es)?|puertas?|calaix(?:os)?|portes?)(?![\p{L}])/iu, FRONTS_NOT = /(?<![\p{L}])(?:no|without|sin|sense)\s+(?:\p{L}+\s+){0,2}(?:drawers?|doors?|cupboards?|caj[oó]n(?:es)?|puertas?|calaix(?:os)?|portes?)/giu;
const wantsFronts = (words) => FRAME_FRONTS.test(words.replace(FRONTS_NOT, ''));
function frameWrong(s, words) {
  const fronts = wantsFronts(words);
  if (s.frame && fronts) return 'They want drawers or doors, and a metal frame has none. Remove "/frame", write /rows for the cabinet they need, and say in unsupported that a metal frame can’t have drawers or doors yet.';
  if (!s.frame && !fronts && metalSaid(words)) return 'They want it on metal, and Kobo can make that: add "/frame" as A METAL FRAME says, "ends" for a table, a desk or a bench, "posts" for shelves. Kobo has set the rest aside: leave the rows, the lid and the seat alone. A shape of leg it can’t be goes in unsupported.';
  return null;
}
/* The words for a frame's colour, for the checks that no colour they named is left out. */
const FRAME_TONE_SAID = { black: 'black negro negra negre', white: 'white blanco blanca blanc blanques', grey: 'grey gray gris', bare: 'colour' };
/* A frame's notes: Kobo's own lines first, then the model's that are about its size, or say nothing a frame hasn't got. */
function frameSay(notes, s, words) {
  const ctx = designCtx(s), F = frameWork(s, ctx), said = saidLengths(words), has = [s.size.w, s.size.d, s.size.h, ctx.t, ...(F ? F.L.boards.flatMap(b => [b.y, b.y - ctx.t]) : [])];
  const other = /\b(?:metal|steel|acero|bars?|barras?|tubes?|tubos?|frame|estructura|marco|connectors?|weld\w*|sold\w*|rows?|filas?|drawers?|cajon\w*|doors?|puertas?|legs?|patas?|knobs?|handles?|pomos?|tirador\w*|castors?|plinth|lid|brace\w*|runners?|hinges?)\b/i;
  return [...frameNotes(s, ctx), ...notes.filter(n => !other.test(n) && !(s.frame.legs === 'x' && FRAME_SHELF.test(n)) && !COLOUR_SAID.test(n) && !NOTE_START.test(n)
    && [...n.toLowerCase().matchAll(/(\d+(?:[.,]\d+)?)\s*(mm|cm|m|in|inch(?:es)?|["”″])(?![\p{L}\d])/gu)].every(m => { const v = Number(m[1].replace(',', '.')) * (m[2] === 'mm' ? 0.001 : m[2] === 'cm' ? 0.01 : m[2] === 'm' ? 1 : 0.0254); return said(v) || has.some(x => Math.abs(x - v) <= 0.0055); }))];
}
function designNotes(notes, s, words = '', fresh = false) {
  if (s.frame) return frameSay(notes, s, words);
  const ctx = designCtx(s), lay = solveRows(s, ctx.t), rows = lay.rows, said = saidLengths(words), of = (f) => layCells(lay).filter(r => r.fill === f), split = s.rows.some(r => r.fill === 'cells');
  const leaves = doorCells(lay).map(r => doorLeaves(s, r, ctx.t).length), inside = layCells(lay).map(r => r.shelves || 0), sum = (a) => a.reduce((x, y) => x + y, 0);
  const counts = { drawer: [of('drawer').length], door: [sum(leaves), ...leaves], open: [of('open').length], row: [rows.length, ...['drawer', 'open', 'door', 'closed'].map(f => rows.filter(r => r.cells.some(c => c.fill === f)).length), of('drawer').length, of('open').length, of('door').length, of('closed').length, doorCells(lay).length],
    shelf: [sum(inside), ...inside, of('open').length, of('open').length + 1, Math.max(0, of('open').length - 1), lay.dividers.length] };
  const lengths = [...rows.map(r => r.y0), s.size.w, s.size.d, s.size.h, s.base.h, s.base.h + s.size.h, s.drawerLen, ctx.t, ctx.tb, s.size.h - baseUnder(s), ...rows.map(r => r.h), ...(split ? layCells(lay).flatMap(c => [c.h, c.x1 - c.x0]) : []), ...(s.holes || []).flatMap(o => [o.u, o.v, o.dia]),
    ...(of('drawer').length ? [hwRunner(s, ctx.t, ctx.tb).len] : [])].filter(v => typeof v === 'number');
  const true_ = (n) => {
    const low = n.toLowerCase(), light = /\b(?:lights?|led|luz|luces|llums?|tira)\b/.test(low), hung = /hinge|bisagra|frontiss|hole|agujero|forat|cable/.test(low);
    if (fresh && NOTE_START.test(n)) return false;
    // how high a piece on the wall hangs is one number, its underside's; its top's height said as its underside's isn't so
    if (s.base.type === 'wall' && /\bunderside\b|\bbottom edge\b|\bparte inferior\b|\bborde inferior\b/.test(low)) {
      const v = [...low.matchAll(/(\d+(?:[.,]\d+)?)\s*(cm|m)\b/g)].map(m => Number(m[1].replace(',', '.')) * (m[2] === 'cm' ? 0.01 : 1));
      if (v.length && !v.some(x => Math.abs(x - s.base.h) < 0.006)) return false;
    }
    // an open space over drawers, in a piece where nothing open stands over any
    if (/\b(?:open|abiert\w*|hueco)\b.*\b(?:above|over|encima|sobre)\b.*\b(?:drawers?|cajon\w*)/.test(low) && !layCells(lay).some(a => a.fill === 'open' && layCells(lay).some(b => b.fill === 'drawer' && b.y1 <= a.y0 + 0.001 && b.x0 < a.x1 && b.x1 > a.x0))) return false;
    if (/\b(?:seat|sit|asiento|sentarse|seient)\b/.test(low) && s.size.h > 0.6 && !s.rows.some(r => r.seat)) return false;
    if (light && !rows.some(r => r.led) && !s.under) return false;                                             // what's left out is in "couldn't"
    if (!s.lid && /\bfrom above\b|\bthrough the top\b|\bunder the top\b|\bdesde arriba\b|\bbajo la tapa\b/.test(low)) return false;
    if (NOTE_NEVER.test(n.replace(/\bcurtain rails?\b/gi, '')) || (COLOUR_SAID.test(n) && !light) || (NOTE_BESIDE.test(n) && !hung) || /\b(?:half|third|mitad|tercio|meitat)\b/.test(low)) return false;
    if (/\bequal(?:ly)?\b|\bsame (?:height|size)\b|\biguales\b|\bmisma altura\b/.test(low) && !rows.some((r, i) => rows.some((q, j) => j > i && Math.abs(q.h - r.h) < 0.006))) return false;
    for (const [k, re] of NOTE_THINGS) for (const m of low.matchAll(new RegExp(`(?<![\\p{L}\\d])(\\d+|${Object.keys(NOTE_COUNTS).join('|')})\\s+(?:(?!of|de|with|con|and|y)\\p{L}+\\s+){0,2}?(?:${re})(?![\\p{L}])`, 'gu'))) {
      const v = NOTE_COUNTS[m[1]] || Number(m[1]);
      if (v <= 12 && !counts[k].includes(v)) return false;
    }
    for (const m of low.matchAll(/(\d+(?:[.,]\d+)?)\s*(mm|cm|m|in|inch(?:es)?|["”″])(?![\p{L}\d])/gu)) {
      const v = Number(m[1].replace(',', '.')) * (m[2] === 'mm' ? 0.001 : m[2] === 'cm' ? 0.01 : m[2] === 'm' ? 1 : 0.0254);
      if (!said(v) && !lengths.some(x => Math.abs(x - v) <= 0.0055)) return false;
    }
    const made = `${ctx.material} ${ctx.backMaterial}`;
    if ((/\bmdf\b/.test(low) && !/mdf/.test(made)) || (/\bpin[eo]\b/.test(low) && !/pine/.test(made)) || (/\b(?:birch|plywood|abedul|contrachapado)\b/.test(low) && !/plywood/.test(made))) return false;
    return !((/\b(?:knobs?|pomos?)\b/.test(low) && s.pull !== 'knob' || /\bhandles?\b/.test(low) && s.pull !== 'handle') && !/\b(?:no|not|without|sin|sense|instead)\b/.test(low));
  };
  const pulled = takesPull(s), sunk = /recess|sunk|sink|round pull|encastad|embutid|redond|rod[oó]/i;
  const kept = notes.filter(n => (pulled || !PULL_SAID.test(n) || sunk.test(n) || /\b(?:no|without|sin|sense|instead of|ni)\s+(?:\p{L}+\s+){0,2}?(?:handles?|knobs?|tirador|poms?\b|pomos?)/iu.test(n)) && !n.startsWith(ROWS_RUN) && !/^From left to right: /.test(n) && true_(n)), beside = NOTE_BESIDE.test(words) || notes.some(n => NOTE_BESIDE.test(n) && !kept.includes(n) && !/hinge|bisagra|frontiss/i.test(n));
  if (split) kept.unshift(columnsLine(s));
  else if (beside && rows.length && !isShelfBox(s)) {
    const n = of('drawer').length;
    kept.unshift(`${ROWS_RUN}${n ? `, so it has ${n === 1 ? 'one drawer' : `${n} drawers, one above the other`}` : ''}.`);
  }
  return kept;
}
/* What Kobo couldn't make, without the tail that says what it drew instead when that puts things beside each other ("…can't be
   expressed; the design makes three rows of two drawers side by side"): the rows Kobo drew are in its own lines. */
const cantSaid = (list) => list.map(x => { const i = x.search(/;\s/); return i > 0 && NOTE_BESIDE.test(x.slice(i)) && !NOTE_NEVER.test(x.slice(i)) ? `${x.slice(0, i)}.` : x; });
/* Asks for a design and checks it: the person's words and the piece's design go to the API, its patch is applied and checked here,
   and the errors go back for the model to fix, at most twice. mode: 'new' (a piece being drafted) or 'change' (one in a room).
   step(where) says what it's doing ('asking', 'fixing'). Returns the design, what the model assumed and asks, what it couldn't do,
   the checks that still fail or warn, how long it all took, and the wallet after it (credits; null for admins). The first round
   takes a credit; the fix rounds carry its ask id and the same words, so the API doesn't take another. images: the person's pictures
   as JPEG data URLs (designPicture), sent with the first round only: a fix round works on the design they already shaped. */
/* answers + ask: the answers to what the model asked first (askFirst), sent with the same words and the Send's ask id, so they cost
   nothing; with them the model draws. An answer that asks first returns at once: nothing applied, nothing checked, only questions.
   limit: the space it must fit (designLimit), sent as the API's space and checked here (space-fit); a new piece starts inside it.
   brief: what Ask Kobo's chat says to make (its own words, with the chat's ask id: the same words keep the rounds free). most: how
   many rounds it may have, 3 (Ask Kobo gives what its message has left). A fix round that fails keeps the last draft (fixLost). */
/* A new piece starts as Kobo's chest, and an answer that leaves it so isn't an answer: with neither its size nor its rows written, or a
   size left out, it goes back to the model once more, and one never drawn is thrown, not shown. trial: what it asks is tried before it's
   offered (designTrial), and tried is that, given back with the answers: the same ones cost no more waiting. finish: the colours or
   woods they asked for, for designFinish (restyle.js) to put on the piece. named: what the picture shows, as the API named it with the first
   round (nameShown in design.mjs; null for a plain cabinet), sent back with every round after it, so it's looked at once. */
async function designAsk(text, design, { mode = 'change', step = () => {}, images = [], answers = [], ask: askIn = null, limit = null, brief = '', most = 3, trial = true, tried = null, finish: had = [], named: shown } = {}) {
  let named = shown;
  const t0 = Date.now(), notes = { assumptions: [], questions: [], unsupported: [] };
  let unlid = '';
  const settled = new Set();
  let cur = design, checks = [], rounds = 0, name = null, model = null, skipped = 0, ask = askIn, credits = null, koboLegs = null, fixLost = false, finish = had, sheeted = null;
  if (tried && JSON.stringify(tried.answers) === JSON.stringify(answers)) return { ...tried.result, ask: askIn };
  const words = [text, brief, ...answers.map(a => a.answer)].join(' '), wrote = new Set();
  let columns = columnsSaid(words, design);
  // a new piece starts as the placeholder cut down to its space: an alcove's 40 cm, a sill's 90 (the model sees it, and the space)
  if (limit && mode === 'new') cur = cleanDesign({ ...cur, size: { w: Math.min(cur.size.w, limit.w ?? Infinity), d: Math.min(cur.size.d, limit.d ?? Infinity), h: Math.min(cur.size.h, limit.h ?? Infinity) } });
  // a space too shallow for any drawers says so with the depth they'd need (drawersNeed)
  const need = limit && limit.d !== undefined ? drawersNeed(cur, designCtx(cur)) : 0;
  const space = limit && need > limit.d + 1e-9 ? { ...limit, drawers: Math.round(need * 1000) / 1000 } : limit;
  // a frame's own colour is one of those they named (its tone)
  // (and on a cabinet drawn in place of a frame, the colour they gave the metal is on nothing, which the line about the frame says)
  const metalTone = metalSaid(words) && wantsFronts(words) ? metalColour(words) : '';
  const tone = () => (cur.frame ? FRAME_TONE_SAID[cur.frame.tone] : metalTone);
  const coloursApart = () => coloursLeft(words, finish, notes.unsupported, `${(boardOf('main', cur.board.main) || {}).name || ''} ${tone()}`);
  const colourLost = () => colourMissing([text, ...answers.map(a => a.answer)].join(' '), finish, tone() ? [...notes.unsupported, `frame ${tone()}`] : notes.unsupported) && ((cur.board.main || null) === (design.board.main || null)
    // another board only answers a wood they named when it's that wood (birch plywood isn't oak)
    || coloursLeft(words, [{ name: '-' }], notes.unsupported.filter(x => FINISH_ELSE.test(x.replace(SOLID, ''))), (boardOf('main', cur.board.main) || {}).name).length > 0);
  for (let errors = []; rounds < most; rounds++) {
    step(rounds ? 'fixing' : 'asking');
    let res;
    const send = () => S.cloud.design.ask({ text, mode, spec: cur, fit: designFit(cur, designCtx(cur)), boards: designBoards(), errors, ...(ask ? { ask } : {}),
      ...(!rounds && images.length ? { images } : {}), ...(named !== undefined ? { named } : {}), ...(answers.length ? { answers } : {}), ...(space ? { space } : {}), ...(brief ? { brief } : {}), ...(columns ? { columns } : {}) });
    try {
      res = await send();
      // it saw or was asked for things side by side and said it couldn't, not having been told how: asked again from the start, once
      if (!rounds && !columns && (res.unsupported || []).some(x => NOTE_BESIDE.test(x) || COLUMN_WORDS.test(x))) { columns = true; ask = res.ask || ask; if (res.named !== undefined) named = res.named; res = await send(); }
    } catch (e) {
      if (!rounds) throw e;                      // nothing drawn yet: the screen says why (the API gave the credit back)
      fixLost = true; break;                     // the draft so far stays, with the checks it failed
    }
    if (res.named !== undefined) named = res.named;
    ask = res.ask || ask; credits = res.credits === undefined ? credits : res.credits; model = res.model || model;
    finish = finishOver(finish, res.finish || []);
    if (res.askFirst && trial && !rounds) step('checking');
    const asks = res.askFirst && trial && !rounds ? await designTrial(text, design, res.questions || [], { mode, images, ask, limit, brief, named, step: () => {} }) : { questions: res.questions || [] };
    // nothing left for them to choose: the piece it drew is the answer
    if (asks.tried && !asks.questions.length) return { ...asks.tried.result, credits, ask, ms: Date.now() - t0 };
    if (res.askFirst && rounds && mode === 'new' && trial && askHigher(cur, limit, words)) { rounds++; break; }
    if (res.askFirst) return { named, design: cur, name: res.name || name, assumptions: res.assumptions || [], ...asks, unsupported: (res.unsupported || []).filter(x => !finish.length || !COLOUR_SAID.test(x) || FINISH_ELSE.test(x)), finish, most: res.askFirst && trial && !rounds ? 2 : 3,
      askFirst: true, checks: [], rounds: rounds + 1, skipped, model, credits, ask, ms: Date.now() - t0 };
    const applied = applyDesignPatch(cur, res.patch);
    for (const op of res.patch || []) {
      const at = String(op.path);
      if (at.startsWith('/rows') || at.startsWith('/frame')) wrote.add('rows');
      for (const k of ['w', 'd', 'h']) if (at === `/size/${k}` || (at === '/size' && op.value && op.value[k] !== undefined)) wrote.add(k);
    }
    // a new piece starts as Kobo's 90 cm chest, on 13.5 cm legs: unless DeepSeek chose the base, the legs follow the new height as on
    // any Kobo cabinet (pieceDesign). On the chest's legs a 40 cm nightstand's drawers were 3.6 cm tall inside.
    // The legs Kobo buys: the nearest real leg to that (hardware.js).
    if (mode === 'new' && !rounds && applied.design.base.type === 'legs' && !(res.patch || []).some(op => String(op.path).startsWith('/base'))) {
      const leg = hwLeg(Math.min(0.14, applied.design.size.h * 0.15));
      applied.design = cleanDesign({ ...applied.design, base: { type: 'legs', h: leg.h } });
      koboLegs = { h: leg.h, part: leg.part };
    }
    if (mode === 'new' && !rounds && shelfTooLow(applied.design, [text, brief, ...answers.map(a => a.answer)].join(' '))) {
      const low = uLen(applied.design.base.h, 'in'), { h, ...base } = applied.design.base;
      applied.design = cleanDesign({ ...applied.design, base });
      res.assumptions = (res.assumptions || []).filter(a => !a.includes(low));
    }
    const bedside = mode === 'new' && !rounds ? bedsideHigh(applied.design, [text, brief, ...answers.map(a => a.answer)].join(' ')) : null;
    if (bedside !== null) {
      const high = uLen(applied.design.base.h, 'in');
      applied.design = cleanDesign({ ...applied.design, base: { ...applied.design.base, h: bedside } });
      res.assumptions = (res.assumptions || []).filter(a => !a.includes(high));
    }
    const noLid = mode === 'new' && !!applied.design.lid && topBoard(words);
    if (noLid) applied.design = cleanDesign({ ...applied.design, lid: false });
    // castors are as high as the ones that carry it: Kobo's to set, whatever height the model sent
    applied.design = settleCastors(applied.design, designCtx(applied.design));
    if (mode === 'new') applied.design = shareRows(applied.design, designCtx(applied.design, limit), words);
    // what the API dropped (paths that aren't the design's) counts as skipped too: the person is told the piece may not be all they asked
    cur = applied.design; skipped += applied.skipped + (res.dropped || 0); name = res.name || name;
    // a fix round restates the whole request's assumptions as the piece now is (design.mjs): they replace the last round's, which
    // may no longer be true ("raised to 42 cm", then "raised from 42 to 45 cm"); what it couldn't make adds up
    if (rounds && (res.assumptions || []).length) notes.assumptions = [];
    for (const k of ['assumptions', 'unsupported']) for (const x of res[k] || []) if (!notes[k].some(y => (k === 'unsupported' ? sameLine(x, y) : x === y)) && (k !== 'unsupported' || cantOnce(x, notes[k]))) notes[k].push(x);
    if (res.questions && res.questions.length) notes.questions = res.questions;
    if (mode === 'new') {
      settled.clear();
      if (cur.frame) cur = frameRight(cur, words);
      else cur = seatRows(seatUpright(cur), words);
      for (const right of cur.frame ? [] : [hooksFit, kneeDown, pullsRight, slideThree]) { const r = right(cur, words); cur = r.s; if (r.said) settled.add(r.said); }
    }
    checks = designChecks(cur, designCtx(cur, limit, useSaid(words), SIT_SAID.test(words)));
    // a new piece whose top is too big for the lid's stays keeps its size: what the lid opened becomes a drawer, else a door, and Kobo says so
    if (mode === 'new' && checks.some(c => c.code === 'lid-stays')) for (const fill of ['drawer', 'door']) {
      const next = cleanDesign({ ...cur, lid: false, rows: [{ h: cur.rows[0].h, fill }, ...cur.rows.slice(1)] }), said = designChecks(next, designCtx(next, limit, useSaid(words), SIT_SAID.test(words)));
      if (said.some(c => c.level === 'error')) continue;
      cur = next; checks = said; unlid = `A top this big is heavier than Kobo’s lid stays hold up, so it doesn’t lift: what’s under it opens with a ${fill} instead.`; break;
    }
    errors = checks.filter(c => c.level === 'error').map(c => c.msg);
    if (!sheeted && checks.some(c => c.code === 'sheet-back')) sheeted = cur.size;
    if (mode === 'new' && !wrote.size) errors.unshift('Your patch wrote neither the size nor the rows, so the piece is still Kobo’s placeholder, a chest of three drawers. Write /size and /rows for what the person asked, as near as the design comes to it, even when they are the placeholder’s own.');
    else if (mode === 'new' && !limit && !rounds && ['w', 'd', 'h'].some(k => !wrote.has(k))) errors.unshift(`Your patch left ${['w', 'd', 'h'].filter(k => !wrote.has(k)).map(k => `/size/${k}`).join(' and ')} as Kobo’s placeholder has it. Write it: what the person said, else what that kind of piece usually is.`);
    const metal = mode === 'new' && !rounds ? frameWrong(cur, words) : null;
    if (metal) errors.unshift(metal);
    if (noLid && !rounds) errors.push('The "tapa" they ask for is the top board, not a lid: Kobo took "lid" out. Give the fronts the pulls or push-to-open fittings they asked for, and leave the lid out of the notes.');
    const shut = !rounds && !BLIND_SAID.test(words) ? checks.find(c => c.code === 'sealed') : null;
    if (shut) errors.push(`${shut.msg} ${shut.path === 'rows/0' ? 'It’s the top row, so when things are kept in it (hidden storage under the top), keep it closed and set "lid": true: Kobo can make that, the top lifts on a hinge along its back.' : 'If anything goes in it, make it a door, a drawer or an open row.'} A board to sit on is the one under an open row with "seat": true. Leave it closed only when they want a front that never opens.`);
    // a colour they named and the answer never mentions: once, it goes back for it
    if (!rounds && colourLost()) errors.push('They named a colour or a wood for it, and your answer has no "finish". Kobo can paint it or wrap it: give it in "finish", on the part they said, unless that part can’t have its own (a frame, legs), which goes in unsupported. The patch can be [] when the design is right.');
    const apart = !rounds && mode === 'new' ? coloursApart() : [];
    if (apart.length) errors.push(`They also said ${apart.map(x => `“${x}”`).join(' and ')}, and your answer puts that on nothing. Give "finish" again, whole, with the part they said it of: "top", "fronts" or one front by its place. A part that can’t have its own (legs, a frame, handles) goes in unsupported. The patch can be [] when the design is right.`);
    errors = errors.slice(0, 3);
    if (!errors.length) { rounds++; break; }
  }
  if (mode === 'new' && !wrote.size) throw { code: 'undrawn', body: { error: 'Kobo couldn’t draw that one. Say what it’s made of from the top down: drawers, doors, shelves or open spaces', ...(credits ? { credits } : {}) } };
  notes.assumptions = designNotes(notes.assumptions, cur, words, mode === 'new'); notes.unsupported = notSliding(words, cantSaid(notes.unsupported), cur, mode === 'new' && layCells(solveRows(cur, designCtx(cur).t)).some(c => c.fill === 'door'));
  const less = sheetCut(words, sheeted, cur);
  if (less.length) {
    const was = ['w', 'h'].filter(k => sheeted[k] - cur.size[k] > 0.006).map(k => String(Math.round(sheeted[k] * 100)));
    notes.assumptions = notes.assumptions.filter(n => !was.some(v => new RegExp(`(?<!\\d)${v}(?!\\d)`).test(n)));
    notes.unsupported.unshift(...less);
  }
  // the size kept, and a board put in for the back's pieces to meet on
  const joint = sheeted && !less.length ? backSaid(cur) : null;
  if (joint) notes.assumptions.push(joint);
  // a lid nobody spoke of isn't something they need telling about
  if (mode === 'new' && !LID_SAID.test(words)) notes.unsupported = notes.unsupported.filter(x => !/\b(?:lids?|tapas?)\b/i.test(x));
  if (mode === 'new') { const more = askedElse(cur, words); more.forEach(x => settled.add(x)); if (more.some(x => /^A flap/.test(x))) notes.assumptions = notes.assumptions.filter(x => !FLAP_SAID.test(x)); }
  if (settled.size) notes.unsupported = [...settled, ...notes.unsupported.filter(x => ![...settled].some(y => /hook/i.test(y) && /hook|perchero|gancho/i.test(x)))];
  if (unlid && !cur.lid) { const lid = /\b(?:lids?|lift\w*|tapa|abatible|elevable)\b/i; notes.assumptions = notes.assumptions.filter(x => !lid.test(x)); notes.unsupported = [unlid, ...notes.unsupported.filter(x => !lid.test(x))]; }
  if (colourLost()) notes.unsupported = notes.unsupported.filter(x => !COLOUR_SAID.test(x) || FINISH_ELSE.test(x)).concat('The colour isn’t on it: pick it on the piece once it’s in the room.');
  // what the finish puts on it isn't something Kobo can't do
  if (finish.length) {
    if (finish.some(f => f.on === 'top')) notes.unsupported = notes.unsupported.filter(x => !(FINISH_TOP.test(x) && (COLOUR_SAID.test(x) || /\bwood|\bmadera|\bfusta/i.test(x))));
    // one colour of two that's on nothing is said, when the piece has more than one colour asked of it
    const left = mode === 'new' ? coloursApart() : [];
    if (left.length) notes.unsupported.push(`You also said ${left.map(x => `“${x}”`).join(' and ')}, and nothing on the piece is in ${left.length > 1 ? 'those' : 'that'} yet: say which part.`);
    notes.unsupported = notes.unsupported.filter(x => /^You also said/.test(x) || (!COLOUR_SAID.test(x) || FINISH_ELSE.test(x)) && !(SOLID.test(x) && !SOLID.test(words)));
    notes.assumptions = notes.assumptions.filter(x => !/\bfinish|\bacabado|\bacabat|natural wood|madera natural|fusta natural/i.test(x));
  }
  // a frame Kobo made isn't something it can't make, whatever the model wrote before; what a slotted one's colour can't be is
  if (cur.frame) notes.unsupported = [...frameCant(cur.frame, words), ...notes.unsupported.filter(x => { if (FRAME_TOLD.test(x) && !FRAME_UNTOLD.test(x)) return false; const a = cantAbout(x); return !(a.length && a.every(i => i === CANT_METAL)); })];
  if (mode === 'new') notes.unsupported = notKobo(words, notes.unsupported, cur);
  if (mode === 'new' && trial && checks.some(c => c.level === 'error')) {
    const more = askHigher(cur, limit, words), was = answers.map(a => ({ ask: a.ask, options: [a.answer], default: a.answer })).slice(0, 2);
    if (more) {
      const qs = [...was, more.q], big = more.big, low = new RegExp(`(?<![\\d.,])${String(Math.round(cur.size.h * 1000) / 10).replace('.', '[.,]')}(?![\\d]|[.,]\\d)`);
      return { named, design, name, assumptions: [], questions: qs, unsupported: notes.unsupported, finish, askFirst: true, checks: [], rounds, skipped, model, credits, ask, ms: Date.now() - t0, most: 1,
        tried: { answers: qs.map(q => ({ ask: q.ask, answer: q.default })), result: { design: big, name, ...notes, assumptions: designNotes(notes.assumptions, big, words, true).filter(x => !low.test(x)), finish, askFirst: false, checks: designChecks(big, designCtx(big, limit)), rounds, skipped, model, credits, ask, fixLost, ms: Date.now() - t0 } } };
    }
  }
  // Kobo set the legs, not the model, which saw only the placeholder's: what it said about them is about legs the piece hasn't got
  // ("Kept the existing 13.5 cm legs" on a 60 cm nightstand standing on 9 cm ones, 2026-12-03), so Kobo says what it did instead.
  // Unless a fix round changed the base since: then the model's notes describe it.
  if (koboLegs !== null && cur.base.type === 'legs' && Math.abs(cur.base.h - koboLegs.h) < 0.0005)
    notes.assumptions = [koboLegs.part
      ? `Legs ${uLen(koboLegs.h, 'in')} tall: Kobo’s cabinets stand on legs about 15% of their height, at most ${uLen(0.14, 'in')}, and these are the nearest it can buy.`
      : `Legs ${uLen(koboLegs.h, 'in')} tall: on Kobo’s cabinets they’re 15% of the height, at most ${uLen(0.14, 'in')}.`,
    ...notes.assumptions.filter(a => !/\b(legs?|patas?)\b/i.test(a))];
  // a desk the answer gave no name is never the chest it was drawn from
  if (!name && mode === 'new' && cur.rows.some(r => r.knee || (r.cells || []).some(c => c.knee))) name = 'Desk';
  return { named, design: cur, name, ...notes, finish, askFirst: false, checks, rounds, skipped, model, credits, ask, fixLost, ms: Date.now() - t0 };
}
