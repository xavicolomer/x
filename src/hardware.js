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
/* A screw Kobo buys (kind screw; supply: its key in kits.js's SUPPLIES), null when the library hasn't it: its thread's outside (d),
   len, its core (the thread's inside), its countersunk head's diameter and height (head, headH) and its maker's pre-drilling bit
   (pilot) for wood up to pilotUpTo kg/m³; null where no page Kobo links gives them. */
const hwScrew = (supply) => hwParts('screw').find(p => p.supply === supply) || null;
/* The holes a wood screw d thick takes when its maker gives none, from Fabory's table (HARDWARE.woodScrewHoles): the pilot in softwood
   (soft) and hardwood (hard), and the clearance hole through the part in front (clear). A size the table skips takes the next one up
   (a hole a touch wide rather than one that grips); null past the table. */
const HW_WOOD = typeof HARDWARE !== 'undefined' && HARDWARE && HARDWARE.woodScrewHoles && Array.isArray(HARDWARE.woodScrewHoles.rows) ? HARDWARE.woodScrewHoles.rows : [];
const hwWoodHole = (d) => HW_WOOD.find(r => r.d >= d - 1e-9) || null;
/* The hole a machine screw (a knob's or a handle's: 'M4') goes through a front in: ISO 273's medium series, the one for general use
   (HARDWARE.boltHoles); null for a screw it hasn't. */
const hwBoltHole = (screw) => { const b = typeof HARDWARE !== 'undefined' && HARDWARE && HARDWARE.boltHoles; return (b && b[screw] && hwNum(b[screw].medium)) || null; };
/* How wide a hole through a drawer's box lets the head of a knob's or a handle's screw through, with the screwdriver behind it: the widest
   head its makers sell it with (HARDWARE.boltHeads) and REACH_PLAY round it, Kobo's own. */
const REACH_PLAY = 0.002;
const hwReach = (screw) => { const b = typeof HARDWARE !== 'undefined' && HARDWARE && HARDWARE.boltHeads; return ((b && b[screw] && hwNum(b[screw].wide)) || 0.01) + REACH_PLAY; };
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
  // a piece hung on the wall has its hanging rail, a board thick, across the back of its top row: drawers there stop in front of it,
  // and all its drawers are made alike
  const rail = s.base && s.base.type === 'wall' && s.rows[0] && (s.rows[0].fill === 'drawer' || (s.rows[0].cells || []).some(c => c.fill === 'drawer')) ? t : 0;
  const room = s.size.d - tb - rail - t, cap = hwNum(s.drawerLen) !== null ? s.drawerLen : Infinity;
  let at = -1;
  lens.forEach((L, i) => { if (need(i) <= room + 1e-9 && L <= cap + 1e-9 && (at < 0 || L > lens[at])) at = i; });
  const shortest = lens.reduce((a, L, i) => (L < lens[a] ? i : a), 0), i = at < 0 ? shortest : at, len = lens[i];
  const box = R.under ? len - (part && hwNum(part.shorter) !== null ? part.shorter : 0.01) : len;
  // where it's screwed at this length (null where the sheet doesn't say): the points from the front (hwRunnerHoles)
  const pts = (list) => { const a = at_(list, i); return Array.isArray(a) && a.length && a.every(v => hwNum(v) !== null) ? a : null; };
  const line = part && part.screwLine && hwNum(part.screwLine.at) !== null ? part.screwLine : null, cab = pts('cabinetHoles');
  return { key, part, len, rail, ok: at >= 0, gap: part && hwNum(part.gap) !== null ? part.gap : R.gap, railH: part ? hwNum(part.railH) : null,
    reach: t + len, behind: room - len, box, need: need(i), shortest: lens[shortest], shortestNeed: need(shortest),
    ref: (part && (at_('refs', i) || part.ref)) || null, url: (part && (at_('urls', i) || part.url)) || null, amazon: (part && at_('amazon', i)) || null,
    sides: part && Array.isArray(part.sides) ? part.sides : null,
    holes: cab && line ? { cabinet: cab, drawer: pts('drawerHoles'), before: hwNum(part.screwBefore) || 0, line, railFront: hwNum(part.railFront),
      pin: part.rearPin && ['dia', 'deep', 'in', 'up'].every(k => hwNum(part.rearPin[k]) !== null) ? part.rearPin : null } : null,
    lock: R.under ? hwParts('lock').find(p => Array.isArray(p.for) && p.for.includes(key)) || null : null };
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
/* A wardrobe's hanging rail across `space` metres: the rails' kit, how long to cut one (its supports' plates, one each end, are what
   the rail stands between: their thickness is in the maker's drawing) and whether the longest it's sold in reaches (ok). null when the
   library has none. */
function hwRail(space) {
  const p = hwParts('rail')[0] || null;
  if (!p) return null;
  const len = Math.round((space - 2 * p.end.plate) * 10000) / 10000;
  return { part: p, end: p.end, len, ok: len <= Math.max(...p.lengths) + 1e-9, most: Math.max(...p.lengths) + 2 * p.end.plate };
}
/* The kits to buy for rails cut to these lengths: all of the shortest that's long enough for the longest, each kit's rails cut where two
   short ones come out of one. */
function hwRailKit(lens) {
  const p = hwParts('rail')[0], i = Math.max(0, p.lengths.findIndex(v => v >= Math.max(...lens) - 1e-9)), bar = p.lengths[i], left = [];
  for (const l of [...lens].sort((a, b) => b - a)) { const n = left.findIndex(x => x >= l - 1e-9); if (n < 0) left.push(bar - l); else left[n] -= l; }
  // a kit brings supports for its own rails only, so two rails cut from one still need a pair each
  const kits = Math.ceil(Math.max(left.length, lens.length) / p.rails);
  return { part: p, ref: p.refs[i], len: bar, kits, spare: kits * p.rails - lens.length };
}
/* What's screwed to a cabinet's outside: its coat hook, and the longest towel rail that goes in `space` metres (null when none does). */
const hwHook = () => hwParts('hook').find(p => hwNum(p.holeStep) !== null) || null;
const hwTowel = (space) => hwParts('towel').filter(p => p.len <= space + 1e-9).sort((a, b) => b.len - a.len)[0] || null;
/* A keyboard tray's slides (kind tray), hung from the board above by their brackets: the longest up to `deep`, and where their maker's
   drawing puts the screws, back from the slides' front (tray: into the tray's sides; top: up into the board above). */
function hwTray(deep) {
  const p = hwParts('tray')[0] || null, i = p ? p.lengths.reduce((b, v, n) => (v <= deep + 1e-9 ? n : b), -1) : -1;
  return i < 0 ? null : { part: p, ref: p.refs[i], len: p.lengths[i], travel: p.travel[i], tray: p.trayHoles[i], top: p.topHoles[i] };
}
/* The light with no cable, held by magnets, for a piece on the wall: the longest that goes in `space` metres. */
function hwStick(space) {
  const p = hwParts('stick')[0] || null, i = p ? p.lengths.reduce((b, v, n) => (v <= space + 1e-9 ? n : b), -1) : -1;
  return i < 0 ? null : { part: p, ref: p.refs[i], len: p.lengths[i], lm: p.lm[i] };
}
/* A coat hook's shape on a face looking out along +z, its plate's middle at 0: a tube from the low prong's tip past the plate up to the
   high one's, its height and reach the maker's, the curve Kobo's own. */
function hookGeo(p) {
  const [H, , D] = p.size, V = (y, z) => new THREE.Vector3(0, y, z), low = -p.plate[1] / 2 - 0.012;
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(low + 0.022, D - 0.004), V(low + 0.004, D * 0.8), V(low + 0.004, D * 0.45), V(0, 0.006), V(H * 0.3, D * 0.4), V(H * 0.55, D * 0.85), V(low + H, D - 0.004)]), 40, 0.004, 8, false);
}
/* What's on the drawer fronts, frontW wide: for knobs, the library's knob; for handles, the one with the longest centres whose
   length leaves 2 cm of front each side. A drawer's front under 10 cm high (openH, its opening) takes a shorter one when there is one,
   whose holes stop before the ends of the box's screws, PULL_CLEAR in all: no height is clear of them. ok is false when no handle fits. */
const PULL_CLEAR = 0.118;
function hwPull(pull, frontW, openH = 1) {
  if (pull === 'knob') { const k = hwParts('knob')[0] || null; return { part: k, ok: true, dia: (k && hwNum(k.dia)) || 0.028, proj: (k && hwNum(k.proj)) || 0.024 }; }
  if (pull !== 'handle') return { part: null, ok: true };
  const all = hwParts('handle').filter(p => hwNum(p.centres) !== null), len = (p) => hwNum(p.len) ?? p.centres + 0.02;
  const fit = all.filter(p => len(p) + 0.04 <= frontW + 1e-9).sort((a, b) => b.centres - a.centres);
  if (!all.length) { const c = Math.min(0.128, Math.max(0.064, frontW - 0.06)); return { part: null, ok: frontW >= 0.1, centres: c, len: c + 0.02, proj: 0.03 }; }
  const p = (openH < 0.1 - 1e-9 && fit.find(q => q.centres + PULL_CLEAR <= frontW + 1e-9)) || fit[0] || all.reduce((a, b) => (b.centres < a.centres ? b : a));
  return { part: p, ok: fit.length > 0, centres: p.centres, len: len(p), proj: hwNum(p.proj) ?? 0.03 };
}

/* The hinges for a design's doors, of its kind (HINGES, app-data.js): the library's part of that kind (null: any maker's), the door
   thickness it takes ([at least, at most], either null; any maker's take 16 mm and up), how far it lets the door open in degrees,
   its cup's diameter, and for push to open the library's latch (null: any maker's). */
function hwHinge(s) {
  const key = Object.prototype.hasOwnProperty.call(HINGES, s.hinges) ? s.hinges : 'soft', H = HINGES[key];
  const part = hwParts('hinge').find(p => p.type === key) || null;
  return { key, part, latch: H.push ? hwParts('latch')[0] || null : null, gap: H.gap,
    door: part && Array.isArray(part.door) ? part.door : [0.016, null], angle: (part && hwNum(part.angle)) || H.angle, cup: (part && hwNum(part.cup)) || 0.035 };
}
/* A drop-down flap's hardware (a door row that opens down, design.js). It hangs along its bottom edge on the design's own concealed
   hinges (hwHinge; how many by hingeCount along its width, the hinge line), their plates screwed to the board below, and the stays
   on the sides (kind stay; null: any maker's) hold it level and slow its fall: the flap thickness they take, the lowest flap they
   hold, and how much one and a pair carry (load ranges in kg·cm, flapLoad). Emuca's two-cup secretary hinge would leave the open
   flap flush with the board below instead of on it: BACKLOG.md says why it waits. */
const FLAP_MIN_H = 0.3;
function hwFlap() {
  const stay = hwParts('stay').find(p => p.type !== 'lid') || null, load = (stay && stay.load) || {};
  const range = (a, d) => (Array.isArray(a) && a.length === 2 && a.every(v => hwNum(v) !== null) ? a : d);
  return { stay, door: stay && Array.isArray(stay.door) ? stay.door : null, minH: (stay && hwNum(stay.minHeight)) || FLAP_MIN_H,
    one: range(load.one, [20, 70]), two: range(load.two, [40, 140]) };
}
/* How hard a flap flapH high (metres, from its hinges to its top) that weighs flapKg pulls on its stays, in kg·cm: the stays' sheet
   (Emuca's NSDX), its height in cm times its weight over 2. */
const flapLoad = (flapH, flapKg) => (flapH * 100 * flapKg) / 2;
/* How many stays a flap needs (fh: hwFlap) for its load (flapLoad) and its width (metres): 1 or 2, or null past what a pair carries.
   It sets the stays in Shopping and drawn in How it's made, and the check that a flap can be held (design.js, flap-heavy). */
function flapStays(fh, load, flapW) {
  // TODO(owner): Kobo's rule. Emuca's sheet only gives the load: one stay for 20 to 70 kg·cm, a pair for 40 to 140 (the ranges
  // overlap), and says nothing on width or below 20. One stay holds a flap from one side only, so a wide one can twist as it falls.
  // Until then, the sheet alone: as few as carry it.
  return load <= fh.one[1] ? 1 : load <= fh.two[1] ? 2 : null;
}
/* A lid's stay (kind stay, type lid: Emuca's Elbow) and the piano hinge it's hung on (kind piano), as their makers draw them, or null
   when the library hasn't one. A lid is the top of a piece that lifts up and back, hinged along a fixed strip at the back of the top
   (design.js, LID_STRIP), and held open upright by one stay or two, one a side.
   - stay: the stay's part; door, the lid thicknesses it takes; angle, how far it opens it; from its drawing, measured from the hinge
     line: lid, its lid bracket's two screws along the lid's underside, lidIn in from the side's inner face; side, its side bracket's
     two screws along the side's inner face, sideDown below the side's top edge; plate, how far a bracket's plate reaches past its
     outer screw (read off the drawing at its scale); chart, how many stays a lid needs (lidStays).
   - piano: the hinge's part, its length (cut to the lid's width), the width of its two leaves open, the pitch of its holes along each
     leaf and how far in from a leaf's outer edge they are (holeIn). Its holes face each other across the knuckle. */
function hwLid() {
  const stay = hwParts('stay').find(p => p.type === 'lid') || null, piano = hwParts('piano')[0] || null;
  const two = (a) => (Array.isArray(a) && a.length === 2 && a.every(v => hwNum(v) !== null) ? a : null);
  const c = stay && stay.chart, chart = c && Array.isArray(c.kg) && ['one', 'two'].every(k => Array.isArray(c[k]) && c[k].length === c.kg.length) ? c : null;
  return { stay, door: stay ? two(stay.door) : null, angle: (stay && hwNum(stay.angle)) || 90,
    lid: stay ? two(stay.lidHoles) : null, lidIn: stay ? hwNum(stay.lidIn) : null, side: stay ? two(stay.sideHoles) : null,
    sideDown: stay ? hwNum(stay.sideDown) : null, plate: (stay && hwNum(stay.plate)) || 0, chart,
    piano, pianoLen: piano ? hwNum(piano.len) : null, pianoW: piano ? hwNum(piano.width) : null,
    pitch: piano ? hwNum(piano.pitch) : null, holeIn: piano ? hwNum(piano.holeIn) : null };
}
/* How many stays hold a lid lidHcm deep (from its hinge to its front edge, in cm: the chart's "height of top") that weighs lidKg,
   on the chart lh gives (hwLid: Emuca's Elbow, its "90º lift-up lid", read off at each kg): 1 or 2, or null past what two carry.
   It sets the stays in Shopping and drawn in How it's made, and the check that a lid can be held (design.js, lid-stays). */
function lidStays(lh, lidHcm, lidKg) {
  // TODO(owner): Kobo's rule. Emuca's chart only: a band where one stay holds the lid, one where two do, and "Excess load" past it,
  // from 1 kg to 10 kg (a lid lighter than 1 kg isn't on it). It says nothing about width: one stay holds a lid from one side only,
  // so a wide lid can twist as it's lifted (the flap's rule, flapStays, has the same question). Until then, the chart alone, a lid
  // lighter than 1 kg read as 1 kg: as few as carry it.
  const c = lh.chart; if (!c) return 1;
  const kg = Math.max(lidKg, c.kg[0]); if (kg > c.kg[c.kg.length - 1] + 1e-9) return null;
  const i = Math.max(0, c.kg.findIndex((k, j) => j < c.kg.length - 1 && kg <= c.kg[j + 1] + 1e-9));
  const at = (ys) => ys[i] + (ys[i + 1] - ys[i]) * (kg - c.kg[i]) / (c.kg[i + 1] - c.kg[i]);
  return lidHcm <= at(c.one) ? 1 : lidHcm <= at(c.two) ? 2 : null;
}
/* The hinges that join a folding door's two leaves (kind hinge, type fold; null: any maker's), the door thickness they take, their cup
   and how far they fold. The first leaf hangs on the design's own hinges (hwHinge), carrying both leaves. */
function hwFold() {
  const part = hwParts('hinge').find(p => p.type === 'fold') || null;
  return { part, door: part && Array.isArray(part.door) ? part.door : [0.016, null], cup: (part && hwNum(part.cup)) || 0.035, angle: (part && hwNum(part.angle)) || 180 };
}
/* The kit that a row of sliding doors runs on (kind slider; docs/CATALOG.md, "Sliding doors"), for an opening iw across and ih high with
   doors t thick of a material (BOARD_KG_M3's keys), n of them (2 or 3; else 2 up to SLIDE_TWO across and 3 over, Kobo's own number): the
   small one, whose doors hang from the board above on gliders, while they're light enough and its rails long enough; else the big one,
   on wheels. Each door is w wide and h high, as the maker's sheet works them out, and weighs kg. at: its length's place in the kit's
   lists. pitch: from the front of one door to the front of the other. depth: how much of the cabinet's depth the doors and the kit take.
   wrong: what no kit takes ('thin', 'thick', 'long', 'heavy'), else null. null with no kits. */
const SLIDE_TWO = 2.1, SLIDE_GAP = 0.004;        // SLIDE_GAP: the least between two doors passing, for the pull’s 2 mm rim
function hwSlide(iw, ih, t, material, n) {
  const count = n === 2 || n === 3 ? n : iw > SLIDE_TWO + 1e-9 ? 3 : 2, kits = hwParts('slider').slice().sort((a, b) => a.load - b.load);
  const with_ = (part) => {
    const w = (iw + (count - 1) * part.overlap) / count, h = ih - part.less, kg = doorKg({ w, h }, t, material), len = iw - (hwNum(part.rail.less) ?? 0);
    const at = part.lengths.findIndex((l, i) => l >= len - 1e-9 && part.doorsFor[i].includes(count)), pitch = Math.max(part.pitch[0], part.pitch[1] === null ? 0 : part.pitch[1] + t);
    return { part, n: count, w, h, kg, at, rail: len, pitch, depth: part.front + pitch + t + part.back, wrong: t < part.door[0] - 1e-6 ? 'thin' : pitch - t < SLIDE_GAP - 1e-9 ? 'thick' : at < 0 ? 'long' : kg > part.load ? 'heavy' : null };
  };
  const all = kits.map(with_);
  return all.find(k => !k.wrong) || all[all.length - 1] || null;
}
// the pull sunk into a sliding door: a knob would catch the door beside it
const hwRecess = () => hwParts('recess')[0] || null;
/* How many hinges a door doorH high (metres) that weighs doorKg needs; null when it's past what hinges like these carry. It sets the
   hinges in Shopping, the ones drawn in How it's made, and the check that a door can be hung (design.js, hinge-count). */
function hingeCount(doorH, doorKg) {
  // TODO(owner): a maker's rule. Hinge makers chart it by the door's height and weight (a tall door levers on its hinges; a heavy one
  // sags its top hinge): more of both, more hinges. Return how many, or null past the chart. Until then, Emuca's chart (its FAQ,
  // "¿Cómo puedo saber el número de bisagras…", for doors up to 60 cm wide; checked 2026-12-04): 2 to 90 cm and 8 kg, 3 to 1.6 m and
  // 13 kg, 4 to 2 m and 17 kg, 5 to 2.4 m and 20 kg. It says the door's width and material count too, and that it's a guide.
  const byH = doorH <= 0.9 ? 2 : doorH <= 1.6 ? 3 : doorH <= 2 ? 4 : doorH <= 2.4 ? 5 : null;
  const byKg = doorKg <= 8 ? 2 : doorKg <= 13 ? 3 : doorKg <= 17 ? 4 : doorKg <= 20 ? 5 : null;
  return byH && byKg ? Math.max(byH, byKg) : null;
}
/* The lights for a design's lit rows (led, design.js), for boards t thick: an LED strip under the board above each, in a profile with
   a diffuser, all on one plug-in driver behind the piece and a switch. From the library (kind led, by type): the strip, and its
   maker's ref in the design's tone (stripRef null when the maker has none in that tone: any maker's 24 V strip), each strip the row's
   inside width less 2 cm cut down to the strip's cut marks; the profile's bars, each strip cut from one; the driver, the smallest
   whose watts take the strips' with a fifth to spare (driverRef null past the biggest: led-watts in designChecks); and the switches,
   enough for the watts. 24 V all through: nobody wires the mains. */
const LED_SPARE = 1.2;
function hwLed(s, t) {
  const of = (type) => hwParts('led').find(p => p.type === type) || null, strip = of('strip'), profile = of('profile'), driver = of('driver'), sw = of('switch');
  const tone = typeof s.ledTone === 'string' && ['warm', 'neutral', 'cool'].includes(s.ledTone) ? s.ledTone : 'warm';
  const cut = (strip && hwNum(strip.cutEvery)) || 0.05, len = Math.max(0, Math.round(Math.floor((s.size.w - 2 * t - 0.02) / cut + 1e-9) * cut * 1000) / 1000);
  const n = s.rows.filter(r => r.led).length, total = n * len, watts = total * ((strip && hwNum(strip.wPerM)) || 9.6);
  const stripRef = strip && strip.tones && typeof strip.tones[tone] === 'string' ? strip.tones[tone] : null;
  // the profile's bars: each strip from one bar, first in the bar with the least left that still takes it
  const barLen = (profile && hwNum(profile.len)) || 2, left = [];
  for (let i = 0; i < n; i++) { const fit = left.map((l, j) => [l, j]).filter(([l]) => l >= len - 1e-9).sort((a, b) => a[0] - b[0])[0]; if (fit) left[fit[1]] -= len; else left.push(barLen - len); }
  const sizes = driver && driver.byWatts ? Object.keys(driver.byWatts).map(Number).filter(isFinite).sort((a, b) => a - b) : [];
  const driverW = sizes.find(v => v >= watts * LED_SPARE - 1e-9) ?? null;
  return { tone, strip, stripRef, len, n, total, watts, cut, profile, bars: left.length, driver, driverW, driverRef: driverW === null ? null : driver.byWatts[driverW],
    biggest: sizes.length ? sizes[sizes.length - 1] : null, sw, switches: Math.max(1, Math.ceil(watts / ((sw && hwNum(sw.maxW)) || 72))) };
}
/* What a door leaf (doorLeaves, design.js) weighs, in kg, cut from a board t thick of a material (BOARD_KG_M3). */
const doorKg = (leaf, t, material) => Math.round(leaf.w * leaf.h * t * (BOARD_KG_M3[material] || 600) * 10) / 10;

/* What a design weighs empty, in kg, for main boards t thick of one material and back boards tb thick of another: its boards'
   volume at a board's usual density. Close enough to choose castors (they come in steps of tens of kg), not a shipping weight. */
const BOARD_KG_M3 = { pine: 500, plywood: 680, mdf: 750, melamine: 650, osb: 620, hardboard: 900 };
function pieceKg(s, ctx) {
  const { w, d, h } = s.size, t = ctx.t, tb = ctx.tb, rows = s.rows, n = rows.length;
  const baseH = s.base.type === 'plinth' || s.base.type === 'legs' ? s.base.h : s.base.type === 'castors' ? 0.07 : 0;
  const body = h - baseH, sd = d - tb, divs = solveRows(s, t).dividers.length;
  const drawers = rows.filter(r => r.fill === 'drawer').length, rowH = (body - 2 * t) / Math.max(1, n);
  const doorRows = rows.filter(r => r.fill === 'door'), loose = doorRows.reduce((a, r) => a + (r.shelves || 0), 0), closed = rows.filter(r => r.fill === 'closed').length;
  // the split rows, a column at a time: each as wide as it is, with the boards between
  const lay = rows.some(r => r.fill === 'cells') ? solveRows(s, t) : null, split = lay ? lay.rows.filter(r => r.cells.length > 1) : [];
  let main = 2 * (body - t) * sd + w * d + (w - 2 * t) * sd + divs * (w - 2 * t) * (sd - 0.01);
  if (s.base.type === 'wall' && !isShelfBox(s)) main += (w - 2 * t) * WALL_RAIL;           // its hanging rail (a batten stays on the wall)
  if (s.base.type === 'plinth') main += 2 * w * baseH + 2 * (d - 0.03 - 2 * t) * baseH;
  // a drawer: its front, two sides and a front and back of the box, each about its row's height less 4 cm, and its bottom
  main += drawers * ((w - 2 * t) * rowH + 2 * (rowH - 0.04) * (sd - 0.02) + 2 * (w - 4 * t) * (rowH - 0.04));
  // a door row: its doors across the opening, and the loose shelves behind them; a closed row: its fixed front across the opening
  // (sliding doors lie over each other a little, and in front of a split row they cross all of it)
  main += (doorRows.length + closed + rows.filter(r => r.fill === 'cells' && r.opens === 'slide').length) * (w - 2 * t) * rowH + loose * (w - 2 * t) * (sd - 0.02);
  let back = w * (body - t) + drawers * (w - 2 * t) * (sd - 0.02);
  for (const r of split) {
    main += r.vdivs.length * r.h * (sd - 0.01);
    for (const c of r.cells) {
      const cw = c.x1 - c.x0;
      if (c.fill === 'open') main += (c.shelves || 0) * cw * (sd - 0.02);
      if (c.fill === 'drawer') { main += cw * c.h + 2 * (c.h - 0.04) * (sd - 0.02) + 2 * (cw - 2 * t) * (c.h - 0.04); back += cw * (sd - 0.02); }
      else if (c.fill === 'door' || c.fill === 'closed') main += cw * r.h + (c.shelves || 0) * cw * (sd - 0.02);
    }
  }
  const kg = main * t * (BOARD_KG_M3[ctx.material] || 600) + back * tb * (BOARD_KG_M3[ctx.backMaterial] || 900);
  return Math.round(kg * 10) / 10;
}
/* ---------- What it can carry: How it's made's Load look (kitLoads, kits.js) and designChecks' shelf-sag and drawer-load ----------
   A sum for each part, as woodworkers' shelf calculators do it, no finite elements: a shelf is a board resting on its two ends (the
   sides) under what goes on it and its own weight; a drawer is what fits in it against what its runners carry. The joints aren't sums
   anyone can do (nobody publishes how stiff a screw in chipboard is), so they aren't judged. Sources: docs/CATALOG.md, "What it can
   carry". */
/* A board's bending stiffness (E, the mean, MPa) and how much more it sags under a load left on it for months (k_def indoors, heated:
   Eurocode 5's service class 1), by material (BOARD_KG_M3's names). A material not listed is taken as the weakest. */
const BOARD_BEND = {
  pine: { E: 8000, kdef: 0.6 },          // C16 (EN 338), the low end of graded softwood: furniture pine isn't graded
  plywood: { E: 10000, kdef: 0.8 },      // birch, along the face grain (UPM's WISA birch, 18 mm)
  mdf: { E: 3000, kdef: 2.25 },          // MDF.LA, 12-19 mm (EN 12369-1)
  melamine: { E: 1600, kdef: 2.25 },     // chipboard P2, the least EN 312 allows at 13-20 mm (most are stiffer); P4's k_def
  osb: { E: 4930, kdef: 1.5 },           // OSB/3, along the strands (EN 12369-1)
  hardboard: { E: 5000, kdef: 2.25 },    // HB.HLA2, 3.5 mm or less (EN 12369-1)
};
/* What goes on a shelf (perM: kg a metre of it) or in a drawer (perL: kg a litre), the Load look's chips. Estimates, the owner's to
   change: a metre of hardbacks 24 cm tall and 22 cm deep is about 50 litres of book, about 0.6 kg a litre packed; plates and glasses
   a few stacks and a row; folded clothes about a quarter of a kg a litre. */
const LOAD_USES = {
  books: { name: 'Books', perM: 30, perL: 0.6 },
  dishes: { name: 'Plates and glasses', perM: 25, perL: 0.5 },
  clothes: { name: 'Clothes', perM: 8, perL: 0.25 },
  light: { name: 'Light things', perM: 5, perL: 0.1 },
};
/* How much a shelf sags at its middle, in metres: a board resting on its two ends span apart, depth deep and t thick, of a material,
   under kgPerM and its own weight (5wL⁴/384EI). now: the day it's loaded; later: months on, the creep added (× (1 + k_def)). */
function shelfSag(span, depth, t, material, kgPerM) {
  const m = BOARD_BEND[material] || BOARD_BEND.melamine, EI = m.E * 1e6 * depth * t ** 3 / 12;
  const w = (kgPerM + (BOARD_KG_M3[material] || 650) * depth * t) * 9.81;
  const now = 5 * w * span ** 4 / (384 * EI);
  return { now, later: now * (1 + m.kdef), span };
}
/* Whether a shelf's sag is fine ('ok'), worth watching ('watch') or too much ('over'): the Load look's green, amber and red, and
   designChecks' shelf-sag. TODO(owner): a maker's rule. As it stands, the woodworkers' calculators' line: a sag of 1/600 of the span
   (0.02″ a foot) is about where people start to see it, so up to that months on is fine, up to twice it worth watching, more a shelf
   that bends. Should it judge the day it's loaded, or months on? Should a short shelf get a floor (a millimetre is hard to see on any
   span)? */
function sagVerdict(now, later, span) {
  return later <= span / 600 ? 'ok' : later <= span / 300 ? 'watch' : 'over';
}
/* What a part holds against what it's rated to carry (a drawer's runners, IKEA's 13 kg a KALLAX shelf): fine up to 80% of it, worth
   watching up to all of it, more is over. null when nobody says what it carries. */
const carryVerdict = (kg, cap) => (!(cap > 0) ? null : kg <= cap * 0.8 ? 'ok' : kg <= cap ? 'watch' : 'over');
/* A drawer full (perL a litre) in an opening oh high, in a piece w wide on runners hr (hwRunner), cut from boards t thick of a
   material with a bottom tb thick: the litres inside its box (4 cm lower than its opening, as kits.js makes it) and the kg, its box
   and front included. */
function drawerHolds(oh, w, t, tb, hr, material, perL) {
  const bw = w - 2 * t - 2 * hr.gap, bd = hr.box, bh = oh - 0.04;
  const litres = Math.max(0, bw - 2 * t) * Math.max(0, bd - 2 * t) * Math.max(0, bh - tb) * 1000;
  const box = ((w - 2 * t) * oh + 2 * bd * bh + 2 * (bw - 2 * t) * bh) * t * (BOARD_KG_M3[material] || 650) + bw * bd * tb * (BOARD_KG_M3.hardboard || 900);
  return { litres, kg: litres * perL + box };
}
/* ---------- Hung on the wall (a design's base `wall`) ----------
   One plug and one screw for every wall-hung piece (hardware.json, kind plug: fischer's DuoPower 8 × 40, and the 6 × 70 mm screw
   fischer makes for it), through the hanging rail and the back into the wall. The loads are the maker's own, for one plug in each kind
   of wall; docs/CATALOG.md, "Hung on the wall", has the sources and the sum. */
/* The walls the plug's maker gives a load for, strongest first, in words. */
const WALL_KINDS = { concrete: 'concrete', brick: 'solid brick', hollow: 'hollow brick', plasterboard: 'plasterboard', aerated: 'aerated concrete' };
/* What a wall-hung piece is fixed with: the plug, the screw, how thick a board (or a board and a back) the screw goes through and
   still reaches as far into the wall as the plug needs (most), and the hole in the wall for a screw through `thru` metres of wood:
   its bit and how deep, past the screw's tip, to the next half centimetre. null when the library has none. */
function hwWall(thru = 0.021) {
  const plug = hwParts('plug')[0] || null, screw = hwScrew('screws70');
  if (!plug || !screw || !plug.loads || [plug.holeDia, plug.holeDeep, plug.grip, plug.spacing, plug.len].some(v => hwNum(v) === null)) return null;
  const tip = screw.len - thru;
  return { plug, screw, most: Math.round((screw.len - plug.grip) * 10000) / 10000, dia: plug.holeDia, deep: Math.max(plug.holeDeep, Math.ceil(tip * 200 - 1e-9) / 200) };
}
/* Where the plugs go along a rail len long: WALL_END in from each end and evenly between, n of them. */
const WALL_END = 0.05;
const wallSpots = (len, n) => { const e = Math.min(WALL_END, len / 4); return Array.from({ length: n }, (_, i) => Math.round((e + (len - 2 * e) * i / (n - 1)) * 10000) / 10000); };
/* What pulls on a wall-hung piece's plugs (s: a design; ctx: designCtx's; rail: wallRail's, design.js), with useKey (LOAD_USES) on its
   shelves and top and in its drawers; left out, books on what's a shelf and clothes in the drawers, as the checks take them.
   own: what it weighs empty; goods: what goes in it; n: how many plugs, the fewest that hold it in hollow brick, at least two, never
   closer than the plug's spacing allows (count: how many of them count, one when two have to stand closer than that); each: the pull
   on each, in kg: the weight straight down and, as it hangs out from the wall, a pull straight out at the top that the bottom's back
   edge pushes against (its middle, half its depth out, over the plugs' height above that edge), shared evenly. takes(kind): what may
   go in it, in kg, for one kind of wall. */
function wallPull(s, ctx, rail, useKey = null) {
  const hw = hwWall(); if (!hw || !rail) return null;
  const { t, tb } = ctx, lay = solveRows(s, t), shelves = LOAD_USES[useKey] || LOAD_USES.books, inDrawers = LOAD_USES[useKey] || LOAD_USES.clothes;
  const own = pieceKg(s, ctx), hr = lay.rows.some(r => r.cells.some(c => c.fill === 'drawer')) ? hwRunner(s, t, tb) : null;
  const goodsOf = (sh, dr) => sh.perM * s.size.w + layCells(lay).reduce((a, r) => a + (r.fill === 'drawer' ? drawerHolds(Math.max(r.h, 0.05), r.x1 - r.x0 + 2 * t, t, tb, hr, ctx.material, dr.perL).litres * dr.perL
    : r.fill === 'open' || r.fill === 'door' ? sh.perM * (r.x1 - r.x0) * (1 + (r.shelves || 0)) : 0), 0);
  const lean = Math.hypot(1, (s.size.d / 2) / rail.up), most = Math.max(2, Math.floor((rail.len - 2 * WALL_END) / hw.plug.spacing + 1e-9) + 1);
  const counts = (n) => (n === 2 && rail.len - 2 * Math.min(WALL_END, rail.len / 4) < hw.plug.spacing - 1e-9 ? 1 : n);
  // how many: from what the checks take it to hold, whatever the Load look is asked about, so the guide's holes never move
  const full = own + goodsOf(LOAD_USES.books, LOAD_USES.clothes);
  let n = 2;
  while (n < most && carryVerdict(full * lean / counts(n), hw.plug.loads.hollow) === 'over') n++;
  const goods = goodsOf(shelves, inDrawers), count = counts(n);
  return { own, goods, n, count, lean, each: (own + goods) * lean / count, loads: hw.plug.loads, takes: (kind) => Math.max(0, hw.plug.loads[kind] * count / lean - own) };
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
/* A handle sits this far below the top edge of a flap, centred across it. */
const HANDLE_DROP = 0.03;
/* How far below the top edge of a drawer's front h high its handle sits: 4 cm, so the holes its screws are reached through have wood over
   them in the drawer's box (cabinetKit), whose top is 2.5 cm lower than the front's; halfway down on a front under 18 cm, where at 4 cm
   those holes would run into the box's own screws. */
const handleDrop = (h) => (h < 0.18 - 1e-9 ? h / 2 : 0.04);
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
