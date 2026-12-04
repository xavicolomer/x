/* =====================================================================
   Hardware: the runners, legs, castors, handles and knobs Kobo's cabinets are made with, from their makers' published sheets
   (src/data/hardware.json, inlined by build.mjs as HARDWARE; docs/CATALOG.md says how a part is added). Kobo picks the part by rule
   (the model never names one): the runners of the design's kind at the longest length that fits, the leg nearest its height, the
   smallest castor that carries it, the longest handle its fronts take. Every number a part has is as its maker publishes it, in
   metres and kg; one that isn't published is null, and the rule that needs it falls back to what Kobo did before it had parts
   (the usual sizes, said as "any maker's"). The model is told the parts (infra/lambda/design.mjs, HARDWARE) and, for the piece as
   it is, the numbers they give (designFit).
   ===================================================================== */
const HW_PARTS = typeof HARDWARE !== 'undefined' && HARDWARE && Array.isArray(HARDWARE.parts) ? HARDWARE.parts : [];
const hwParts = (kind) => HW_PARTS.filter(p => p.kind === kind);
const hwNum = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
/* The lengths runners come in when the library has none of a kind: every 5 cm from 20 to 60, as before. */
const RUNNER_STEPS = [0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6];

/* The runners for a design, with boards t and tb thick: its kind's part at the longest length that fits between the back of the
   fronts and the back board, and isn't longer than the design's drawerLen (how deep the drawers go, null for as deep as fits).
   A runner part: its lengths, and for each its maker's reference, the page it was read on, its own listing on Amazon (amazon, null
   where Amazon has none that names the same reference; amazonPack, how many pairs come in one) and its minimum inside depth ("Profundidad mínima del módulo",
   measured from behind the fronts here, as Kobo's fronts sit inside the box; null where the maker gives none: the runner and 5 mm),
   the gap each side of the drawer, the rail's height, the load, the drawer sides' thickness it takes ([at least, at most], either
   null), how much shorter than the runner the drawer box is on hidden runners (shorter), and how many come in a pack.
   Returns the part (null: any maker's), the length with its ref, maker's page and Amazon listing, whether one fits (ok), the gap, the rail's height
   (null when not published), how far back from the front the drawers reach, the room left behind them, the drawer box's length,
   the drawer sides it takes, and the shortest length with what it needs. */
function hwRunner(s, t, tb) {
  const key = Object.prototype.hasOwnProperty.call(RUNNERS, s.runners) ? s.runners : 'soft', R = RUNNERS[key];
  const part = hwParts('runner').find(p => p.type === key) || null;
  const lens = part && Array.isArray(part.lengths) && part.lengths.length ? part.lengths : RUNNER_STEPS;
  const at_ = (list, i) => (part && Array.isArray(part[list]) ? part[list][i] : undefined);
  const need = (i) => (hwNum(at_('minInside', i)) !== null ? at_('minInside', i) : lens[i] + 0.005);
  const room = s.size.d - tb - t, cap = hwNum(s.drawerLen) !== null ? s.drawerLen : Infinity;
  let at = -1;
  lens.forEach((L, i) => { if (need(i) <= room + 1e-9 && L <= cap + 1e-9 && (at < 0 || L > lens[at])) at = i; });
  const shortest = lens.reduce((a, L, i) => (L < lens[a] ? i : a), 0), i = at < 0 ? shortest : at, len = lens[i];
  const box = R.under ? len - (part && hwNum(part.shorter) !== null ? part.shorter : 0.01) : len;
  return { key, part, len, ok: at >= 0, gap: part && hwNum(part.gap) !== null ? part.gap : R.gap, railH: part ? hwNum(part.railH) : null,
    reach: t + len, behind: room - len, box, need: need(i), shortest: lens[shortest], shortestNeed: need(shortest),
    ref: (part && (at_('refs', i) || part.ref)) || null, url: (part && (at_('urls', i) || part.url)) || null, amazon: (part && at_('amazon', i)) || null,
    sides: part && Array.isArray(part.sides) ? part.sides : null };
}
/* The leg for a base h tall: an adjustable one whose range takes h, else the one nearest it. off: how far it is from h. */
function hwLeg(h) {
  let best = null;
  for (const p of hwParts('leg')) {
    const lo = p.adjust ? p.adjust[0] : p.h, hi = p.adjust ? p.adjust[1] : p.h;
    if (hwNum(lo) === null || hwNum(hi) === null) continue;
    const got = Math.min(hi, Math.max(lo, h)), off = Math.abs(got - h);
    if (!best || off < best.off - 1e-9) best = { part: p, h: got, off };
  }
  return best || { part: null, h, off: 0 };
}
/* The heights the library's legs come in, as text: "10 cm, 12–15 cm". */
const hwLegHeights = () => hwParts('leg').map(p => (p.adjust ? `${uLen(p.adjust[0], 'in')}–${uLen(p.adjust[1], 'in')}` : uLen(p.h, 'in'))).join(', ');

/* What each of a piece's four castors must carry, in kg, for a piece that weighs pieceKg empty (pieceKg below), with the design s
   (its size and rows say how much goes in it). The castor Kobo picks is the smallest whose maker's load is at least this. */
function castorLoad(pieceKg, s) {
  // TODO(owner): a maker's rule. What goes in it (a toy chest gets full; a bedside table holds a few books), and the margin: on an
  // uneven floor one castor can be off it, so the other three carry it all. Return the kg each castor must be rated for.
  return (pieceKg + 30) / 3;
}
/* The castors for a piece that weighs kg: the smallest (by mounting height) that carries castorLoad, two with brakes and two
   without when the maker has both at that height, or a kit of four that has both (brakes: how many of its four have one; it is
   then the plain and the braked pair at once). ok is false when none carries it (the biggest is given). With no castors in the
   library: any maker's, 6 cm high. */
const hwKit = (p) => (hwNum(p.brakes) ?? 0) > 0;
const hwPair = (same) => {
  const kit = same.find(hwKit) || null, braked = kit || same.find(p => p.brake) || null;
  return { plain: kit || same.find(p => !p.brake) || braked, braked };
};
function hwCastor(kg, s) {
  // swivel castors only: fixed ones roll one way, which isn't what "on wheels" means
  const all = hwParts('castor').filter(p => hwNum(p.h) !== null && p.swivel !== false), need = castorLoad(kg, s);
  if (!all.length) return { plain: null, braked: null, h: 0.06, load: null, need, ok: true };
  const carry = all.filter(p => hwNum(p.load) !== null && p.load >= need), list = carry.length ? carry : all;
  const h = carry.length ? Math.min(...list.map(p => p.h)) : Math.max(...list.map(p => p.h));
  const same = list.filter(p => Math.abs(p.h - h) < 1e-6), { plain, braked } = hwPair(same);
  return { plain, braked: braked || plain, h, load: Math.min(...same.map(p => hwNum(p.load) ?? Infinity)), need, ok: carry.length > 0 };
}
/* The lowest castors the library has (a castors base before Kobo has weighed the piece), else 6 cm. */
const hwCastorLow = () => { const hs = hwParts('castor').filter(p => p.swivel !== false).map(p => hwNum(p.h)).filter(v => v !== null); return hs.length ? Math.min(...hs) : 0.06; };
/* The castors at a base h tall, for How it's made and the room: the pair picked for that height (hwCastor kept it in the design). */
function hwCastorAt(h) {
  const same = hwParts('castor').filter(p => hwNum(p.h) !== null && p.swivel !== false && Math.abs(p.h - h) < 0.0005), { plain, braked } = hwPair(same);
  return { plain, braked: braked || plain, h, wheel: (plain && hwNum(plain.wheel)) || h * 0.7 };
}
/* What's on the drawer fronts, frontW wide: for knobs, the library's knob; for handles, the one with the longest centres whose
   length leaves 2 cm of front each side. ok is false when no handle fits. */
function hwPull(pull, frontW) {
  if (pull === 'knob') { const k = hwParts('knob')[0] || null; return { part: k, ok: true, dia: (k && hwNum(k.dia)) || 0.028, proj: (k && hwNum(k.proj)) || 0.024 }; }
  if (pull !== 'handle') return { part: null, ok: true };
  const all = hwParts('handle').filter(p => hwNum(p.centres) !== null), len = (p) => hwNum(p.len) ?? p.centres + 0.02;
  const fit = all.filter(p => len(p) + 0.04 <= frontW + 1e-9).sort((a, b) => b.centres - a.centres);
  if (!all.length) { const c = Math.min(0.128, Math.max(0.064, frontW - 0.06)); return { part: null, ok: frontW >= 0.1, centres: c, len: c + 0.02, proj: 0.03 }; }
  const p = fit[0] || all.reduce((a, b) => (b.centres < a.centres ? b : a));
  return { part: p, ok: fit.length > 0, centres: p.centres, len: len(p), proj: hwNum(p.proj) ?? 0.03 };
}

/* What a design weighs empty, in kg, for main boards t thick of one material and back boards tb thick of another: its boards'
   volume at a board's usual density. Close enough to choose castors (they come in steps of tens of kg), not a shipping weight. */
const BOARD_KG_M3 = { pine: 500, plywood: 680, mdf: 750, melamine: 650, osb: 620, hardboard: 900 };
function pieceKg(s, ctx) {
  const { w, d, h } = s.size, t = ctx.t, tb = ctx.tb, rows = s.rows, n = rows.length;
  const baseH = s.base.type === 'plinth' || s.base.type === 'legs' ? s.base.h : s.base.type === 'castors' ? 0.07 : 0;
  const body = h - baseH, sd = d - tb, divs = rows.filter((r, i) => i < n - 1 && !(r.fill === 'drawer' && rows[i + 1].fill === 'drawer')).length;
  const drawers = rows.filter(r => r.fill === 'drawer').length, rowH = (body - 2 * t) / Math.max(1, n);
  let main = 2 * (body - t) * sd + w * d + (w - 2 * t) * sd + divs * (w - 2 * t) * (sd - 0.01);
  if (s.base.type === 'plinth') main += 2 * w * baseH + 2 * (d - 0.03 - 2 * t) * baseH;
  // a drawer: its front, two sides and a front and back of the box, each about its row's height less 4 cm, and its bottom
  main += drawers * ((w - 2 * t) * rowH + 2 * (rowH - 0.04) * (sd - 0.02) + 2 * (w - 4 * t) * (rowH - 0.04));
  const back = w * (body - t) + drawers * (w - 2 * t) * (sd - 0.02);
  const kg = main * t * (BOARD_KG_M3[ctx.material] || 600) + back * tb * (BOARD_KG_M3[ctx.backMaterial] || 900);
  return Math.round(kg * 10) / 10;
}
/* A design's castors set by Kobo: base.h becomes the height of the castors that carry it (the model never sets it). */
function settleCastors(s, ctx) {
  if (s.base.type !== 'castors') return s;
  const c = hwCastor(pieceKg(s, ctx), s);
  return Math.abs(c.h - s.base.h) < 1e-6 ? s : { ...s, base: { type: 'castors', h: c.h } };
}
/* The numbers the model is told about the design as it is (infra/lambda/design.mjs, KOBO'S NUMBERS): only numbers, the API checks
   each. Lengths in metres, from the drawers' runners, the legs, the castors and the handles it has; kg what it weighs empty. */
function designFit(s, ctx) {
  const out = { kg: pieceKg(s, ctx) };
  if (s.rows.some(r => r.fill === 'drawer')) {
    const r = hwRunner(s, ctx.t, ctx.tb);
    Object.assign(out, { runnerLen: r.len, reach: r.reach, behind: Math.max(0, r.behind) });
  }
  if (s.base.type === 'legs') out.legH = hwLeg(s.base.h).h;
  if (s.base.type === 'castors') out.castorH = s.base.h;
  if (s.pull === 'handle') { const p = hwPull('handle', s.size.w - 2 * ctx.t - 0.004); if (p.ok) out.pullCentres = p.centres; }
  return out;
}

/* ---------- The parts in 3D (How it's made's pieces, and the room: buildCabinet) ---------- */
/* A handle sits this far below the top edge of its front, centred across it. */
const HANDLE_DROP = 0.03;
/* A bar handle at a front's face (z = 0, out along +z): two posts its centres apart and the bar across them, as one bent rod. */
function handleGeo(centres, proj) {
  const r = 0.005, P = (x, z) => new THREE.Vector3(x, 0, z), path = new THREE.CurvePath(), out = Math.max(proj - r, 0.01);
  path.add(new THREE.LineCurve3(P(-centres / 2, 0), P(-centres / 2, out)));
  path.add(new THREE.LineCurve3(P(-centres / 2, out), P(centres / 2, out)));
  path.add(new THREE.LineCurve3(P(centres / 2, out), P(centres / 2, 0)));
  return new THREE.TubeGeometry(path, 32, r, 8, false);
}
/* A castor h tall with a wheel this wide across, standing at y = 0: its wheel (turning across x), and its fork and plate above it
   up to h. Each with the height of its centre. */
const castorGeos = (h, wheel) => [
  { geo: () => new THREE.CylinderGeometry(wheel / 2, wheel / 2, Math.min(0.025, wheel * 0.4), 20).rotateZ(Math.PI / 2), y: wheel / 2 },
  { geo: () => new THREE.BoxGeometry(Math.min(0.04, wheel * 0.7), Math.max(0.004, h - wheel / 2), Math.min(0.05, wheel * 0.8)), y: wheel / 2 + Math.max(0.004, h - wheel / 2) / 2 },
];
