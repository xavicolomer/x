/* =====================================================================
   Describe it: a Kobo cabinet as a design, the small shape a person's words are turned into (by DeepSeek, through the API's
   /me/design route, infra/lambda/design.mjs) and that Kobo's own code builds: cabinetKit (kits.js) its parts, holes, cut plan, steps
   and cost, buildCabinet (engine.js) its 3D in the room. The model only ever edits the design, as a patch; it never works out a
   part, a cut or where a hole goes. Every patch is cleaned (cleanDesign) and checked (designChecks) here, and the checks that fail
   go back to the model to fix (designAsk).
   A design, lengths in metres, rows from the top down:
     { v: 1, size: {w, d, h}, base: {type: legs|plinth|castors|none, h}, board: {main: <board ref>|null, back: <board ref>|null},
       rows: [{h: "1fr"|metres, fill: drawer|open}], runners: <RUNNERS key>, drawerLen: null|metres, pull: knob|handle|none,
       holes: [{on: top|bottom|back|left|right, u, v, dia}] }
   drawerLen: how long the drawers are, front to back (their runners' length); null is as long as fits. Shorter drawers leave room
   behind them, for a cable through a hole in the top. The parts (the runners at their length, the legs, the castors, the handles
   or knobs) are Kobo's to pick from its hardware library (hardware.js); a castors base's h is the castors' own (settleCastors).
   Where a hole is: on the top and the bottom, u from the left side and v from the front edge; on the back, u from the left side (as
   you face the piece) and v up from the floor; on the left and right sides, u from the front edge and v up from the floor. "center"
   is the middle of that board. The piece keeps its size in p.w, d, h, its boards and runners in p.make.main, .back and .runners
   (where How it's made's pickers put them), and the rest, its layout, in p.make.spec (cleanLayout); a piece with no layout is built
   as it always was (pieceDesign), so homes from before keep their pieces.
   ===================================================================== */
const DESIGN_FILLS = ['drawer', 'open'], DESIGN_BASES = ['legs', 'plinth', 'castors', 'none'], DESIGN_FACES = ['top', 'bottom', 'back', 'left', 'right'];
const DESIGN_PULLS = ['knob', 'handle', 'none'], DESIGN_ROWS = 8, DESIGN_HOLES = 6;
/* A number, or one written as text: the model sometimes sends "0.1" for 0.1 (deepseek-flash, 2026-12-03 evals), which read as no
   number turned a 10 cm drawer back into a share of the rest without a word. */
const dNum = (v) => (typeof v === 'number' ? v : typeof v === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(v) ? parseFloat(v) : NaN);
const dClamp = (v, lo, hi, d) => { const n = dNum(v); return isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
const dRef = (v) => (typeof v === 'string' && v ? v.slice(0, 140) : null);
/* A row's height: a share of what's left ("2fr" is twice a "1fr") or a height in metres. */
function designRowH(h) {
  if (isFinite(dNum(h))) return dClamp(h, 0.03, 2.5, 0.2);
  const m = /^\s*(\d+(?:\.\d+)?)\s*fr\s*$/.exec(String(h || ''));
  return m ? `${dClamp(parseFloat(m[1]), 0.1, 10, 1)}fr` : '1fr';
}
const designFr = (h) => (typeof h === 'string' ? parseFloat(h) : 0);
function designHole(o) {
  if (!o || typeof o !== 'object' || !DESIGN_FACES.includes(o.on)) return null;
  const at = (v) => (v === 'center' ? 'center' : dClamp(v, 0, 3, 'center'));
  return { on: o.on, u: at(o.u), v: at(o.v), dia: dClamp(o.dia, 0.005, 0.12, 0.05) };
}
function designBase(b) {
  const type = b && DESIGN_BASES.includes(b.type) ? b.type : 'none';
  return { type, h: type === 'legs' ? dClamp(b.h, 0.03, 0.4, 0.1) : type === 'plinth' ? dClamp(b.h, 0.04, 0.2, 0.07)
    : type === 'castors' ? dClamp(b.h, 0.03, 0.2, hwCastorLow()) : 0 };
}
/* How long the drawers are: null (as long as fits), or 15 cm to 1.2 m. */
const designDrawerLen = (v) => (isFinite(dNum(v)) ? dClamp(v, 0.15, 1.2, null) : null);
/* What p.make.spec keeps: the layout, cleaned like anything read from storage. Null when there's none. */
function cleanLayout(m) {
  if (!m || typeof m !== 'object' || !Array.isArray(m.rows) || !m.rows.length) return null;
  const rows = m.rows.slice(0, DESIGN_ROWS).map(r => ({ h: designRowH(r && r.h), fill: r && DESIGN_FILLS.includes(r.fill) ? r.fill : 'open' }));
  return { base: designBase(m.base), rows, pull: DESIGN_PULLS.includes(m.pull) ? m.pull : 'knob', drawerLen: designDrawerLen(m.drawerLen),
    holes: (Array.isArray(m.holes) ? m.holes : []).map(designHole).filter(Boolean).slice(0, DESIGN_HOLES) };
}
/* A whole design: the layout plus the size, boards and runners. */
function cleanDesign(s) {
  s = s && typeof s === 'object' ? s : {};
  const size = s.size || {}, board = s.board || {};
  const lay = cleanLayout(s) || { base: designBase(null), rows: [{ h: '1fr', fill: 'open' }], pull: 'knob', drawerLen: null, holes: [] };
  return { v: 1, size: { w: dClamp(size.w, 0.15, 3, 0.45), d: dClamp(size.d, 0.15, 1.2, 0.4), h: dClamp(size.h, 0.15, 2.6, 0.5) },
    base: lay.base, board: { main: dRef(board.main), back: dRef(board.back) }, rows: lay.rows,
    runners: Object.prototype.hasOwnProperty.call(RUNNERS, s.runners) ? s.runners : 'soft', drawerLen: lay.drawerLen, pull: lay.pull, holes: lay.holes };
}
/* The design of a Kobo cabinet as it stands. With no layout, the one it has always had: a chest of drawers or a bedside table on
   legs (15% of its height, at most 14 cm) with a drawer about every 25 cm, at most 5; a bookcase on the floor with a shelf about
   every 36 cm. */
function pieceDesign(p) {
  const make = (p && p.make) || {}, { w, d, h } = p;
  let lay = cleanLayout(make.spec);
  if (!lay) {
    if (p.kind === 'dresser') {
      const legH = Math.min(0.14, h * 0.15), n = Math.max(1, Math.min(5, Math.round((h - legH) / 0.25)));
      lay = { base: { type: 'legs', h: legH }, rows: Array.from({ length: n }, () => ({ h: '1fr', fill: 'drawer' })), pull: 'knob', drawerLen: null, holes: [] };
    } else {
      const n = Math.max(1, Math.round(h / 0.36));
      lay = { base: { type: 'none', h: 0 }, rows: Array.from({ length: n }, () => ({ h: '1fr', fill: 'open' })), pull: 'knob', drawerLen: null, holes: [] };
    }
  }
  return { v: 1, size: { w, d, h }, base: lay.base, board: { main: make.main || null, back: make.back || null }, rows: lay.rows,
    runners: Object.prototype.hasOwnProperty.call(RUNNERS, make.runners) ? make.runners : 'soft', drawerLen: lay.drawerLen, pull: lay.pull, holes: lay.holes };
}
/* A design back onto a piece: its size, boards and runners where the rest of Kobo reads them, its layout in make.spec. A piece with
   drawers is a chest of drawers, one without a bookcase (what the room draws and the filters show). */
function designToPiece(p, s) {
  s = cleanDesign(s);
  const make = cleanMake({ ...(p.make || {}), main: s.board.main, back: s.board.back, runners: s.runners, spec: cleanLayout(s) });
  const out = { ...p, kind: s.rows.some(r => r.fill === 'drawer') ? 'dresser' : 'bookcase', w: s.size.w, d: s.size.d, h: s.size.h };
  if (make) out.make = make; else delete out.make;
  return out;
}
/* Where the rows go, for boards t thick: the body between the bottom board's top and the top board's underside, a divider board
   between two rows unless both are drawers (drawers stack on their runners), fixed heights first and the rest shared by the fr rows.
   With no fr row the bottom row takes what's left. Each row: its opening from y0 to y1 (from the floor). ok is false when the rows
   don't fit. */
function solveRows(s, t) {
  const baseH = s.base.type === 'none' ? 0 : s.base.h, H = s.size.h, rows = s.rows, n = rows.length;
  const divAfter = rows.map((r, i) => i < n - 1 && !(r.fill === 'drawer' && rows[i + 1].fill === 'drawer'));
  const inner = H - baseH - 2 * t - divAfter.filter(Boolean).length * t;
  const fixed = rows.reduce((a, r) => a + (typeof r.h === 'number' ? r.h : 0), 0), fr = rows.reduce((a, r) => a + designFr(r.h), 0);
  const hs = fr > 0 ? rows.map(r => (typeof r.h === 'number' ? r.h : designFr(r.h) * (inner - fixed) / fr))
    : rows.map((r, i) => (i === n - 1 ? inner - (fixed - r.h) : r.h));
  const out = [], dividers = [];
  let y = H - t;
  rows.forEach((r, i) => {
    out.push({ fill: r.fill, y0: y - hs[i], y1: y, h: hs[i] });
    y -= hs[i];
    if (divAfter[i]) { dividers.push({ y0: y - t, y1: y }); y -= t; }
  });
  return { baseH, t, rows: out, dividers, ok: hs.every(v => v >= 0.03) };
}
/* Where a hole is on its board, and the part of the board it must stay inside: [x or z across, y or z along] in the piece's
   coordinates (x across, y up, z to the front, the floor's centre at 0), the hole's centre, and the box it must keep within. */
function holeAt(s, o, t, tb) {
  // m: from the hole's centre to the nearest edge or joint it may come, its radius and 15 mm of wood round it
  const { w, d, h } = s.size, baseH = s.base.type === 'none' ? 0 : s.base.h, sideH = h - baseH - t, r = o.dia / 2, m = r + 0.015;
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
/* Whether a shelf (an open row's divider, or the top over an open row) of this span sags under books, for a board of this thickness
   and material (a key of BOARD_MATERIALS). Returns the longest span that's safe when this one isn't, else null. */
function shelfSags(span, thick, material) {
  // TODO(owner): a maker's rule. A loaded shelf sags over a long span, more for MDF and melamine than for plywood or pine, less the
  // thicker the board. Return the longest safe span (in metres) when `span` is longer than it, or null when it's fine.
  return null;
}
/* Kinds of runner in words, for a check's message: "Ball-bearing, hidden soft-close and roller" (RUNNERS' names, without "drawer
   runners"). */
const runnerWords = (keys) => {
  const w = keys.map(k => RUNNERS[k].name.replace(/ drawer runners$/i, '').toLowerCase());
  const s = w.length > 1 ? `${w.slice(0, -1).join(', ')} and ${w[w.length - 1]}` : w[0] || '';
  return s.charAt(0).toUpperCase() + s.slice(1);
};
/* What's wrong with a design, for boards t and tb thick and sheets of the given sizes: [{ code, level, path, msg }]. Errors go back
   to the model to fix; warnings are only shown. ctx: { t, tb, sheet: {len, wid}, backSheet: {len, wid}, material }. */
function designChecks(s, ctx) {
  const t = ctx.t, tb = ctx.tb, { w, d, h } = s.size, out = [];
  const add = (level, code, path, msg) => out.push({ level, code, path, msg });
  const lay = solveRows(s, t), drawers = lay.rows.filter(r => r.fill === 'drawer'), baseH = lay.baseH, sideH = h - baseH - t;
  if (!lay.ok) add('error', 'rows-fit', 'rows', `The rows don’t fit in the body: it’s ${uLen(h - baseH - 2 * t)} inside, less ${uMm(t)} for each board between rows.`);
  lay.rows.forEach((r, i) => {
    // the drawer's box is 4 cm lower than its opening (kits.js), so 9 cm is a box 5 cm tall inside: less isn't a drawer anyone uses
    if (r.fill === 'drawer' && lay.ok && (r.h < 0.09 || r.h > 0.4))
      add('error', 'drawer-opening', `rows/${i}`, `Drawer ${i + 1} from the top would open ${uLen(r.h, 'cut')} high; drawers need ${uLen(0.09, 'in')} to ${uLen(0.4, 'in')}, so the drawer inside is at least ${uLen(0.05, 'in')} tall.`);
  });
  const run = drawers.length ? hwRunner(s, t, tb) : null;
  if (run) {
    // the runners Kobo has for this kind (hardware.js): what the shortest needs, and the length the design asks for
    const room = d - tb - t;
    if (run.shortestNeed > room + 1e-9) {
      // other kinds of runner may be shorter (Hettich's soft-close start at 30 cm, its ball-bearing ones at 25): said, so the model
      // can change the runners, a default, rather than the depth the person gave
      const fit = Object.keys(RUNNERS).filter(k => k !== run.key && hwRunner({ ...s, runners: k, drawerLen: null }, t, tb).shortestNeed <= room + 1e-9);
      add('error', 'drawer-depth', 'size/d', `It’s too shallow for ${RUNNERS[run.key].name.toLowerCase()}: the shortest are ${uLen(run.shortest, 'in')}, so it needs to be at least ${uLen(run.shortestNeed + tb + t)} deep.${fit.length
        ? ` ${runnerWords(fit)} runners fit at this depth.` : ''}`);
    }
    else if (!run.ok) add('error', 'drawer-len', 'drawerLen', `Drawers ${uLen(s.drawerLen, 'in')} long are shorter than the shortest ${RUNNERS[run.key].name.toLowerCase()}, ${uLen(run.shortest, 'in')}: make drawerLen at least that.`);
    const bw = w - 2 * t - 2 * run.gap;
    if (bw < 0.15) add('error', 'drawer-width', 'size/w', `It’s too narrow for drawers: they’d be ${uLen(bw, 'cut')} wide inside; make it at least ${uLen(0.15 + 2 * t + 2 * run.gap)} wide.`);
    else if (bw > 1.2) add('warn', 'drawer-wide', 'size/w', `Drawers ${uLen(bw)} wide sag and rack; split them into columns, or keep them under ${uLen(1.2)}.`);
    // the drawer sides the runners take, by their maker's sheet; the sides are cut from the main board
    const [lo, hi] = run.sides || [null, null];
    if ((lo !== null && t < lo - 1e-6) || (hi !== null && t > hi + 1e-6))
      add('error', 'runner-sides', 'runners', `These runners take drawer sides ${lo !== null && hi !== null ? `${uMm(lo)} to ${uMm(hi)}` : lo !== null ? `at least ${uMm(lo)}` : `at most ${uMm(hi)}`} thick, and the drawers’ sides would be ${uMm(t)}: choose a board that fits, or other runners.`);
    // a drawer's box is 4 cm lower than its opening (kits.js): the runners' rail has to fit on its side
    if (run.railH && !RUNNERS[run.key].under) lay.rows.forEach((r, i) => {
      if (r.fill === 'drawer' && lay.ok && r.h >= 0.09 && r.h - 0.04 < run.railH - 1e-9)
        add('error', 'runner-rail', `rows/${i}`, `Drawer ${i + 1} from the top is too low for its runners: their rail is ${uMm(run.railH)} high and the drawer’s side would be ${uMm(r.h - 0.04)}.`);
    });
  }
  if (s.pull === 'none' && !RUNNERS[s.runners].push) add('error', 'no-pull', 'pull', 'With no knobs the drawers need push-to-open runners, or they can’t be opened.');
  if (drawers.length && s.pull === 'handle' && !RUNNERS[s.runners].push) {
    const fw = w - 2 * t - 0.004, pull = hwPull('handle', fw);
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
  // the biggest parts against their sheets, either way round
  const fits = (a, b, sh) => Math.max(a, b) <= sh.len + 1e-9 && Math.min(a, b) <= sh.wid + 1e-9;
  if (!fits(w, d, ctx.sheet) || !fits(sideH, d - tb, ctx.sheet)) add('error', 'sheet', 'size', `A part is bigger than a ${uLen(ctx.sheet.len)} × ${uLen(ctx.sheet.wid)} sheet: make it smaller.`);
  else if (!fits(w, sideH, ctx.backSheet)) add('error', 'sheet-back', 'size', `The back is bigger than a ${uLen(ctx.backSheet.len)} × ${uLen(ctx.backSheet.wid)} sheet: make it smaller.`);
  // holes: inside their board, clear of the boards that meet it, and not where a drawer runs
  s.holes.forEach((o, i) => {
    const at = holeAt(s, o, t, tb), path = `holes/${i}`, dia = uMm(o.dia);
    if (!at.fits) { add('error', 'hole-edge', path, `The ${dia} hole on the ${o.on} is too near an edge or a joint: keep its edge at least ${uMm(0.015)} from the board’s edges and from the boards that meet it.`); return; }
    const across = (a) => at.y + at.r > a.y0 && at.y - at.r < a.y1;
    if (o.on === 'back' || o.on === 'left' || o.on === 'right') {
      if (lay.dividers.some(across)) add('error', 'hole-divider', path, `The ${dia} hole on the ${o.on} crosses a shelf between two rows: move it up or down.`);
      else if (drawers.some(across)) add('error', o.on === 'back' ? 'hole-behind-drawer' : 'hole-beside-drawer', path, o.on === 'back'
        ? `The ${dia} hole in the back is behind a drawer, which would catch the cable: put it beside an open row, or in the top, behind the drawers.`
        : `The ${dia} hole on the ${o.on} is where a drawer’s runner goes: put it beside an open row.`);
    }
    if (o.on === 'top' && lay.rows[0].fill === 'drawer' && run) {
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
  if (h > 3 * d && h > 0.9) add('warn', 'tip', 'size', 'It’s tall for its depth: fix it to the wall so it can’t tip over.');
  const span = w - 2 * t, sag = lay.rows.some(r => r.fill === 'open') ? shelfSags(span, t, ctx.material) : null;
  if (sag) add('warn', 'sag', 'rows', `Shelves ${uLen(span)} wide sag under books in this board; keep them under ${uLen(sag)}, or use a thicker board.`);
  return out;
}
/* The paths of a design a patch may change (RFC 6902, add, replace and remove only). The API's design.mjs keeps the same list. */
const DESIGN_PATHS = [/^\/size(\/(w|d|h))?$/, /^\/base(\/(type|h))?$/, /^\/board(\/(main|back))?$/, /^\/rows(\/(\d+|-)(\/(h|fill))?)?$/,
  /^\/(runners|pull|drawerLen)$/, /^\/holes(\/(\d+|-)(\/(on|u|v|dia))?)?$/];
/* A whole /size or /board changes what it names and keeps the rest: DeepSeek often sends the three sizes as one object, and once
   only some of them. */
const DESIGN_MERGED = ['size', 'board'];
/* A patch applied to a copy of a design, an operation at a time; one that doesn't apply is skipped and counted. Cleaned after.
   Of the design's own parts only the holes (no holes) and drawerLen (drawers as long as fit) can be removed whole; its rows, size
   and the rest can only be changed. */
function applyDesignPatch(s, ops) {
  const doc = JSON.parse(JSON.stringify(s));
  let skipped = 0;
  for (const op of Array.isArray(ops) ? ops.slice(0, 30) : []) {
    try {
      if (!op || !['add', 'replace', 'remove'].includes(op.op) || typeof op.path !== 'string' || !DESIGN_PATHS.some(re => re.test(op.path))) throw 0;
      const keys = op.path.split('/').slice(1), last = keys.pop();
      const parent = keys.reduce((x, k) => { if (!x || typeof x !== 'object' || !(k in x)) throw 0; return x[k]; }, doc);
      if (Array.isArray(parent)) {
        const i = last === '-' ? parent.length : Number(last);
        if (!Number.isInteger(i) || i < 0 || i > parent.length - (op.op === 'add' ? 0 : 1)) throw 0;
        if (op.op === 'add') parent.splice(i, 0, op.value);
        else if (op.op === 'replace') parent[i] = op.value;
        else parent.splice(i, 1);
      } else if (op.op === 'remove') {
        if (!(last in parent) || (parent === doc && last !== 'holes' && last !== 'drawerLen')) throw 0;
        delete parent[last];
      } else {
        const merge = parent === doc && DESIGN_MERGED.includes(last) && op.value && typeof op.value === 'object' && !Array.isArray(op.value);
        parent[last] = merge ? { ...parent[last], ...op.value } : op.value;
      }
    } catch (e) { skipped++; }
  }
  return { design: cleanDesign(doc), skipped };
}
/* The numbers the checks need, from the boards a design names (kits.js: boardOf, Kobo's basics when it names none). */
function designCtx(s) {
  const main = boardOf('main', s.board.main), back = boardOf('back', s.board.back);
  const sheet = (b) => (b ? { len: b.board.len, wid: b.board.wid } : { len: 2.44, wid: 1.22 });
  return { t: main ? main.board.thick : 0.018, tb: back ? back.board.thick : 0.003, sheet: sheet(main), backSheet: sheet(back), material: main ? main.board.material : 'pine',
    backMaterial: back ? back.board.material : 'hardboard' };
}
/* The boards and runners the model may choose from: the catalogue's, by ref, as few words as tell them apart. */
const designBoards = () => [...boardList('main'), ...boardList('back')].slice(0, 40)
  .map(b => ({ ref: b.ref, name: b.name, material: b.board.material, thick_mm: Math.round(b.board.thick * 1000), for: b.board.thick < 0.008 ? 'back' : 'main' }));
/* Asks for a design and checks it: the person's words and the piece's design go to the API, its patch is applied and checked here,
   and the errors go back for the model to fix, at most twice. mode: 'new' (a piece being drafted) or 'change' (one in a room).
   step(where) says what it's doing ('asking', 'fixing'). Returns the design, what the model assumed and asks, what it couldn't do,
   the checks that still fail or warn, how long it all took, and the wallet after it (credits; null for admins). The first round
   takes a credit; the fix rounds carry its ask id and the same words, so the API doesn't take another. images: the person's pictures
   as JPEG data URLs (designPicture), sent with the first round only: a fix round works on the design they already shaped. */
/* answers + ask: the answers to what the model asked first (askFirst), sent with the same words and the Send's ask id, so they cost
   nothing; with them the model draws. An answer that asks first returns at once: nothing applied, nothing checked, only questions. */
async function designAsk(text, design, { mode = 'change', step = () => {}, images = [], answers = [], ask: askIn = null } = {}) {
  const t0 = Date.now(), notes = { assumptions: [], questions: [], unsupported: [] };
  let cur = design, checks = [], rounds = 0, name = null, model = null, skipped = 0, ask = askIn, credits = null, koboLegs = null;
  for (let errors = []; rounds < 3; rounds++) {
    step(rounds ? 'fixing' : 'asking');
    const res = await S.cloud.design.ask({ text, mode, spec: cur, fit: designFit(cur, designCtx(cur)), boards: designBoards(), errors, ...(ask ? { ask } : {}),
      ...(!rounds && images.length ? { images } : {}), ...(answers.length ? { answers } : {}) });
    ask = res.ask || ask; credits = res.credits === undefined ? credits : res.credits; model = res.model || model;
    if (res.askFirst) return { design: cur, name: res.name || name, assumptions: res.assumptions || [], questions: res.questions || [], unsupported: res.unsupported || [],
      askFirst: true, checks: [], rounds: rounds + 1, skipped, model, credits, ask, ms: Date.now() - t0 };
    const applied = applyDesignPatch(cur, res.patch);
    // a new piece starts as Kobo's 90 cm chest, on 13.5 cm legs: unless DeepSeek chose the base, the legs follow the new height as on
    // any Kobo cabinet (pieceDesign). On the chest's legs a 40 cm nightstand's drawers were 3.6 cm tall inside.
    // The legs Kobo buys: the nearest real leg to that (hardware.js).
    if (mode === 'new' && !rounds && applied.design.base.type === 'legs' && !(res.patch || []).some(op => String(op.path).startsWith('/base'))) {
      const leg = hwLeg(Math.min(0.14, applied.design.size.h * 0.15));
      applied.design = cleanDesign({ ...applied.design, base: { type: 'legs', h: leg.h } });
      koboLegs = { h: leg.h, part: leg.part };
    }
    // castors are as high as the ones that carry it: Kobo's to set, whatever height the model sent
    applied.design = settleCastors(applied.design, designCtx(applied.design));
    // what the API dropped (paths that aren't the design's) counts as skipped too: the person is told the piece may not be all they asked
    cur = applied.design; skipped += applied.skipped + (res.dropped || 0); name = res.name || name;
    // a fix round restates the whole request's assumptions as the piece now is (design.mjs): they replace the last round's, which
    // may no longer be true ("raised to 42 cm", then "raised from 42 to 45 cm"); what it couldn't make adds up
    if (rounds && (res.assumptions || []).length) notes.assumptions = [];
    for (const k of ['assumptions', 'unsupported']) for (const x of res[k] || []) if (!notes[k].includes(x)) notes[k].push(x);
    if (res.questions && res.questions.length) notes.questions = res.questions;
    checks = designChecks(cur, designCtx(cur));
    errors = checks.filter(c => c.level === 'error').slice(0, 2).map(c => c.msg);
    if (!errors.length) { rounds++; break; }
  }
  // Kobo set the legs, not the model, which saw only the placeholder's: what it said about them is about legs the piece hasn't got
  // ("Kept the existing 13.5 cm legs" on a 60 cm nightstand standing on 9 cm ones, 2026-12-03), so Kobo says what it did instead.
  // Unless a fix round changed the base since: then the model's notes describe it.
  if (koboLegs !== null && cur.base.type === 'legs' && Math.abs(cur.base.h - koboLegs.h) < 0.0005)
    notes.assumptions = [koboLegs.part
      ? `Legs ${uLen(koboLegs.h, 'in')} tall: Kobo’s cabinets stand on legs about 15% of their height, at most ${uLen(0.14, 'in')}, and these are the nearest it can buy.`
      : `Legs ${uLen(koboLegs.h, 'in')} tall: on Kobo’s cabinets they’re 15% of the height, at most ${uLen(0.14, 'in')}.`,
    ...notes.assumptions.filter(a => !/\b(legs?|patas?)\b/i.test(a))];
  return { design: cur, name, ...notes, askFirst: false, checks, rounds, skipped, model, credits, ask, ms: Date.now() - t0 };
}
