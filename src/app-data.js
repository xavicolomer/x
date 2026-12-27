/* =====================================================================
   Kobo data: room model, templates, the starter catalogue and the shared store.
   Shared store layout (db):
     homes/<person>                 { rooms: [summary…] }            published homes, one list per person
     homes/<person>/rooms/<home>    full home (one or more rooms)     readable by everyone
     shops/<person>                 { name, url, about, logo, products: […] }
     data/users/<person>/<room>     drafts, private to that person
   ===================================================================== */
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cm = (m) => Math.round(m * 100);
const newId = (p) => p + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const HEX = /^#[0-9a-f]{6}$/i, ASSET = /^[0-9a-f]{32}$/, BLOB = /^\/_blob\/[0-9a-f]{32}$/;
const num = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) && v >= lo && v <= hi ? v : d);
const str = (v, max, d = '') => (typeof v === 'string' ? v.slice(0, max) : d);
/* Whether a value read from storage is a string the pattern matches. A pattern on its own tests any value as its text, so a
   one-item array passes (String(['#aa8855']) is '#aa8855') and is kept where a string is read: a colour, an id. */
const strIs = (re, v) => typeof v === 'string' && re.test(v);
const safeUrl = (u) => (typeof u === 'string' && /^https?:\/\/[^\s"'<>]+$/i.test(u) ? u.slice(0, 300) : null);
const euro = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'EUR' });

/* ---------- Units: metric or imperial ----------
   Kobo keeps every measurement in metres; the units change only what's shown and typed. Metric: cm, m, m², litres. Imperial (US):
   feet and inches to the half inch (How it's made's cuts to the sixteenth), sq ft and US gallons. What names a product stays as
   its shop gives it: a board's thickness and a moulding's profile in mm, and the shops' own product forms. Each person picks on
   their own device (Units…, in the account menu and the studio's ⋯); until they do, their browser's country decides. */
const UNITS_KEY = 'kobo-units', INCH = 0.0254, FOOT = 0.3048, SQFT = FOOT * FOOT, GALLON = 3.785411784;
let UNIT_SYS = null;
/* The country this browser is set to: the first of its languages with a region (es-ES: ES), or else the likeliest for the first
   one (en: US). '' when it can't tell. */
function browserRegion() {
  try {
    const langs = [...(navigator.languages || []), navigator.language].filter(l => typeof l === 'string' && l);
    for (const l of langs) { const r = new Intl.Locale(l).region; if (r) return r; }
    return langs.length ? new Intl.Locale(langs[0]).maximize().region || '' : '';
  } catch (e) { return ''; }
}
const browserZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } };
/* The units for someone who hasn't picked any. region: the browser's country (ES, US, GB; '' when unknown). zone: its time zone
   (Europe/Madrid, America/Chicago; '' when unknown). 'metric' or 'imperial'.
   TODO (yours): which countries start in imperial, and which signal wins when they disagree. Only the US, Liberia and Myanmar
   measure homes in feet and inches; the UK is the hard one (estate agents give rooms in feet, the shops sell flooring by the m²
   and paint in litres). The region is what the person set their browser to; the time zone is where the computer is, so a
   Spaniard with an American English browser in Madrid has region US and zone Europe/Madrid. */
function countryUnits(region, zone) {
  return ['US', 'LR', 'MM'].includes(region) ? 'imperial' : 'metric';
}
function unitSys() {
  if (UNIT_SYS) return UNIT_SYS;
  let u = null; try { u = localStorage.getItem(UNITS_KEY); } catch (e) {}
  return (UNIT_SYS = u === 'metric' || u === 'imperial' ? u : countryUnits(browserRegion(), browserZone()) === 'imperial' ? 'imperial' : 'metric');
}
const unitsPicked = () => { try { return !!localStorage.getItem(UNITS_KEY); } catch (e) { return false; } };
function pickUnits(u) { if (u !== 'metric' && u !== 'imperial') return; UNIT_SYS = u; try { localStorage.setItem(UNITS_KEY, u); } catch (e) { /* this visit only */ } }
const imperial = () => unitSys() === 'imperial';
const unum = (v, d = 1) => v.toLocaleString(undefined, { maximumFractionDigits: d });
const FRACS = { '1/2': '½', '1/4': '¼', '3/4': '¾', '1/8': '⅛', '3/8': '⅜', '5/8': '⅝', '7/8': '⅞' };
/* Inches as text, to 1/den of an inch: 35½, ¾, 23 5/16. */
function inchText(x, den = 2) {
  const n = Math.round(Math.max(0, x) * den), w = Math.floor(n / den);
  let f = n - w * den, d = den;
  while (f && f % 2 === 0) { f /= 2; d /= 2; }
  if (!f) return String(w);
  const g = FRACS[`${f}/${d}`];
  return g ? (w ? w + g : g) : w ? `${w} ${f}/${d}` : `${f}/${d}`;
}
/* One length. Metric: 360 cm ('cut', for How it's made: 45.5 cm). Imperial: feet and inches from 2 ft up (11′ 10½″), inches below
   (18½″); 'in' always in inches (a piece, a window, a moulding: the way shops give their sizes); 'cut' inches to the sixteenth. */
function uLen(m, style) {
  if (!imperial()) return style === 'cut' ? `${(m * 100).toFixed(1)} cm` : `${cm(m)} cm`;
  if (style === 'cut') return `${inchText(m / INCH, 16)}″`;
  const h = Math.round(m / INCH * 2) / 2;
  if (style === 'in' || h < 24) return `${inchText(h)}″`;
  const ft = Math.floor(h / 12), i = h - ft * 12;
  return i ? `${ft}′ ${inchText(i)}″` : `${ft}′`;
}
const uMm = (m) => (imperial() ? `${inchText(m / INCH, 16)}″` : `${Math.round(m * 1000)} mm`);       // a few millimetres: a saw cut
// how far a shelf sags (a millimetre or two: a sixteenth of an inch would make 1.3 and 2 mm the same), as sag calculators give it
const uSag = (m) => (imperial() ? `${(m / INCH).toFixed(2)}″` : `${(m * 1000).toFixed(1)} mm`);
const uDims = (...ms) => (imperial() ? `${ms.map(m => inchText(m / INCH)).join(' × ')} in` : `${ms.map(cm).join(' × ')} cm`);
const uFloor = (w, l) => (imperial() ? `${uLen(w)} × ${uLen(l)}` : `${cm(w)} × ${cm(l)} cm`);        // a room's floor
const uAreaUnit = () => (imperial() ? 'sq ft' : 'm²');
const uAreaNum = (m2, d = 1) => (imperial() ? unum(m2 / SQFT, Math.max(0, d - 1)) : unum(m2, d));   // a square foot is a tenth of a m²
const uArea = (m2, d = 1) => `${uAreaNum(m2, d)} ${uAreaUnit()}`;
const uOrder = (m2, d = 1) => (imperial() ? `${uArea(m2, d)} (${unum(m2, d)} m²)` : uArea(m2, d));    // what to ask a shop that sells by the m² for
const uAreaPrice = (p) => (p === null || p === undefined || !imperial() ? p : p * SQFT);            // a price per m², per sq ft
const uRun = (m, d = 1) => (imperial() ? `${unum(m / FOOT, d)} ft` : `${unum(m, d)} m`);            // a length in all, or a strip's
// an amount that would round to nothing shows a decimal or two more: "0.04 gal", never "0 gal"
const volNum = (v, d) => { let k = d; while (v > 0 && k < d + 2 && v < 0.5 * 10 ** -k) k++; return unum(v, k); };
const uVol = (l, d = 2) => (imperial() ? `${volNum(l / GALLON, d)} gal` : `${volNum(l, d)} L`);
const uCover = (c) => (imperial() ? `${unum(c * GALLON / SQFT, 0)} sq ft/gal` : `${unum(c, 1)} m²/L`);
/* What a length field shows, and what was typed in one back in metres (NaN when it isn't a length). Metric fields are numbers of
   cm. Imperial ones are text that takes inches, or feet and inches: 141, 141.5, 141 1/2, 141½, 11' 9", 11′ 9½″, 11 ft 9 in, 11'. */
const lenValue = (m, style) => (imperial() ? uLen(m, style) : cm(m));
function readLen(v) {
  const s = String(v ?? '').trim().toLowerCase().replace(/,/g, '.');
  if (!imperial()) { const n = Number(s); return s && isFinite(n) ? n / 100 : NaN; }
  const t = s.replace(/[½¼¾⅛⅜⅝⅞]/g, (g) => ' ' + Object.keys(FRACS).find(k => FRACS[k] === g))
    .replace(/\s*(feet|foot|ft)\.?/g, "'").replace(/\s*(inches|inch|in)\.?/g, '"').replace(/[′’]/g, "'").replace(/[″”]|''/g, '"').trim();
  const m = /^(?:(\d+(?:\.\d+)?)\s*')?\s*(?:(\d+(?:\.\d+)?)?\s*(?:(\d+)\/(\d+))?\s*"?)?$/.exec(t);
  if (!m || (m[1] === undefined && m[2] === undefined && m[3] === undefined) || (m[4] !== undefined && !(+m[4] > 0))) return NaN;
  return ((+m[1] || 0) * 12 + (+m[2] || 0) + (m[3] !== undefined ? m[3] / m[4] : 0)) * INCH;
}

const PRESETS = [['White', '#f6f5f1'], ['Marfil', '#eee2d3'], ['Sand', '#e2d1b9'], ['Rosa arcilla', '#d9a195'], ['Terracota', '#c8705d'],
  ['Azul grisáceo', '#9aaeb6'], ['Topo rosado', '#b5968d'], ['Sage', '#bac7b1'], ['Butter', '#f2e3b3'], ['Charcoal', '#4a4d4b']];
const FIN_TYPES = [['paint', 'Paint'], ['pattern', 'Pattern'], ['panel', 'Panelling'], ['image', 'Wallpaper'], ['film', 'Adhesive film']];
const PATTERNS = { stars: 'Stars', dots: 'Dots', stripes: 'Stripes', gingham: 'Gingham', waves: 'Waves' };
const RAIL_STYLES = [['straight', 'Straight'], ['scallop', 'Scallops'], ['scallop-down', 'Scallop border'], ['wave', 'Wave']];
const FRAME_STYLES = [['mould', 'Frames'], ['arch', 'Arches'], ['soft', 'Padded'], ['tops', 'Painted']];
const FRAME_NAMES = { mould: 'Frame', arch: 'Arch', soft: 'Padded panel', tops: 'Painted panel' };

/* ---------- Wall finishes ---------- */
function defaultFinish(over) {
  return { type: 'paint', color: '#f6f5f1', color2: '#d9a195', pattern: 'stars', tile: 30, board: 12, imgW: 60, img: null, paint: null, base: null, film: null, ...over };
}
/* A shop's paint chosen for a wall: enough to work out litres and tins. */
function cleanPaint(m) {
  if (!m || typeof m !== 'object' || typeof m.ref !== 'string' || !m.ref) return null;
  return { ref: str(m.ref, 140), name: str(m.name, 80, 'Paint'), shop: str(m.shop, 60), url: safeUrl(m.url), price: num(m.price, 0, 100000, null),
    color: strIs(HEX, m.color) ? m.color : null, code: str(m.code, 40), tinL: num(m.tinL, 0.1, 30, 4), coverage: num(m.coverage, 2, 25, 10), coats: num(m.coats, 1, 4, 2),
    mix: !!m.mix,                         // mixed to order: a shop's base paint tinted to the code the person typed
    ...(m.wood ? { wood: true } : {}),    // sold for wood (an enamel), not for walls: kept only when it is (catalog.js, the paint type's surfaces)
    ...(num(m.recoat, 0.5, 336, null) ? { recoat: num(m.recoat, 0.5, 336, null) } : {}),   // hours before its next coat (a finish's steps)
    ...(m.solvent ? { solvent: true } : {}) };   // a synthetic enamel: a week over a water-based primer (kits.js, finishSteps)
}
/* Whole tins of a paint, oil or varnish for an area: litres = area × coats ÷ coverage (m² a litre a coat), in tins of tinL litres;
   none for next to no area. A wall's paint (plans.js, paintPlan) and a piece's finish (kits.js) count them alike. */
const tinsFor = (area, coats, coverage, tinL) => { const litres = area * coats / coverage; return { litres, tins: area > 0.01 ? Math.ceil(litres / tinL - 1e-6) : 0 }; };
/* Paints that are the same purchase: the same product, and for a mixed one the same colour code. */
const paintKey = (m) => m.ref + (m.mix ? '|' + String(m.code || '').trim().toLowerCase() : '');
const defaultZone = (over) => ({ f: defaultFinish(), ...over });       // a wall, or one part of a split wall: its finish (mouldings are the room's own objects)
const defaultWall = () => ({ layout: 'whole', split: 1.0, rail: true, trim: null, trimPaint: null, railStyle: 'straight', railSize: 0.09, railM: null, lo: defaultZone(), hi: defaultZone() });
function cleanImg(m) {
  if (!m || typeof m !== 'object' || !strIs(BLOB, m.src)) return null;
  return { src: m.src, aspect: num(m.aspect, 0.05, 20, 1), width: num(m.width, 5, 400, 60), mural: !!m.mural, name: str(m.name, 120, 'Wallpaper'),
    ref: str(m.ref, 120), shop: str(m.shop, 60), url: safeUrl(m.url), price: num(m.price, 0, 100000, null), unit: m.unit === 'm2' ? 'm2' : 'roll',
    rollW: num(m.rollW, 10, 300, 53), rollL: num(m.rollL, 50, 5000, 1005) };
}
function cleanFinish(src, def) {
  const f = { ...def };
  if (!src || typeof src !== 'object') return f;
  if (FIN_TYPES.some(([t]) => t === src.type)) f.type = src.type;
  for (const k of ['color', 'color2']) if (strIs(HEX, src[k])) f[k] = src[k];
  if (hasKey(PATTERNS, src.pattern)) f.pattern = src.pattern;
  f.tile = num(src.tile, 5, 300, f.tile); f.board = num(src.board, 3, 60, f.board); f.imgW = num(src.imgW, 5, 400, f.imgW);
  f.img = cleanImg(src.img);
  f.paint = f.type === 'paint' || f.type === 'panel' ? cleanPaint(src.paint) : null;
  f.base = f.type === 'image' ? cleanPaint(src.base) : null;          // paint put on the wall before the paper
  if (f.type === 'image' && !f.img) f.type = 'paint';
  f.film = f.type === 'film' ? cleanCover(src.film, 'film') : null;        // an adhesive film (catalog.js's film products), stuck on like a paper
  if (f.type === 'film' && !f.film) f.type = 'paint';
  return f;
}
const cleanPanels = (ps) => (Array.isArray(ps) ? ps.filter(q => q && typeof q.u === 'number' && typeof q.w === 'number' && q.w > 0.05 && q.u >= 0).slice(0, 24).map(q => ({ u: q.u, w: q.w })) : null);
function cleanZone(z, def) {
  z = z && typeof z === 'object' ? z : {};
  return { f: cleanFinish(z.f, def.f) };
}
/* ---------- Mouldings ----------
   Each moulding is an object of its room (room.frames): a frame, an arch, a padded or a painted panel on a wall. Its place is its own:
   the wall, u from the wall's left end facing it to its left edge, v from the floor to its bottom edge. The rest (LINKED: its kind,
   size, shop's moulding, colour and the paint it comes from, and the finish inside) it shares with the copies linked to it, the frames
   with the same link, in any room of the home: change one and they all change (syncLinked in the studio; cleanHome keeps them alike).
   mould: its colour, or null for the wall's; paint: the library's paint that colour is (cleanPaint), or null for a colour typed in. */
const LINKED = ['style', 'w', 'h', 'moulding', 'mould', 'paint', 'inner'];
const frameLen = (r, wid) => (wid === 'back' || wid === 'front' ? r.w : r.l);
function cleanFrame(f, r) {
  if (!f || typeof f !== 'object' || !WALL_IDS.includes(f.wall)) return null;
  const len = frameLen(r, f.wall), idOk = (v) => strIs(/^[\w-]{1,40}$/, v);
  const w = Math.min(num(f.w, 0.05, 15, 0.6), len), h = Math.min(num(f.h, 0.05, 5, 0.6), r.h), mould = strIs(HEX, f.mould) ? f.mould : null;
  return { id: idOk(f.id) ? f.id : newId('f'), link: idOk(f.link) ? f.link : newId('k'), wall: f.wall,
    u: clamp(num(f.u, -1, 16, 0), 0, Math.max(0, len - w)), v: clamp(num(f.v, -1, 6, 0.2), 0, Math.max(0, r.h - h)), w, h,
    style: hasKey(FRAME_NAMES, f.style) ? f.style : 'mould', moulding: cleanMoulding(f.moulding), mould, paint: mould ? cleanPaint(f.paint) : null,
    inner: f.inner ? cleanFinish(f.inner, defaultFinish()) : null };
}
/* Make frame f like frame a (they're linked): the shared values copied, its own place kept inside its wall. */
function copyLinked(a, f, r) {
  for (const k of LINKED) f[k] = a[k] && typeof a[k] === 'object' ? JSON.parse(JSON.stringify(a[k])) : a[k];
  const len = frameLen(r, f.wall);
  f.w = Math.min(f.w, len); f.h = Math.min(f.h, r.h);
  f.u = clamp(f.u, 0, Math.max(0, len - f.w)); f.v = clamp(f.v, 0, Math.max(0, r.h - f.h));
}
/* A part of a wall filled with mouldings in the stretches between its windows and doors, at the height the part leaves for them:
   copies linked together, one link per width (those beside a window can be narrower). Adding mouldings to a part does this; so does
   opening a home saved before mouldings were objects, from the setting its parts kept (their frames' kind, moulding, colour and
   inside, and a width to fill with or the frames' own places), so they land where they used to be drawn. */
function fillFrames(r, wid, key, look, panelW = 0.7, panelH = null, panels = null) {
  const cfg = r.walls[wid], len = frameLen(r, wid), out = [];
  const blocks = r.openings.filter(o => o.wall === wid).map(o => ({ u0: o.off, u1: o.off + o.w, v0: o.kind === 'door' ? 0 : o.y, v1: (o.kind === 'door' ? 0 : o.y) + o.h }));
  const [v0, v1] = frameSpan({ ...cfg, [key]: { panelH } }, key, r.h);
  if (v1 - v0 < 0.15) return out;
  const bl = blocks.filter(o => o.v0 < v1 && o.v1 > v0);
  const cols = panels ? panels.filter(c => c.u + c.w <= len + 0.001 && !bl.some(o => c.u < o.u1 + 0.02 && c.u + c.w > o.u0 - 0.02)) : autoColumns(len, blocks, v0, v1, panelW);
  const links = new Map();
  for (const c of cols) {
    const k = Math.round(c.w * 1000);
    if (!links.has(k)) links.set(k, newId('k'));
    out.push(cleanFrame({ ...look, wall: wid, u: c.u, v: v0, w: c.w, h: v1 - v0, link: links.get(k) }, r));
  }
  return out.filter(Boolean);
}
function legacyFrames(r, wid, raw) {
  if (!raw || typeof raw !== 'object') return [];
  return (r.walls[wid].layout === 'split' ? ['lo', 'hi'] : ['lo']).flatMap(key => {
    const z = raw[key];
    if (!z || typeof z !== 'object' || !z.frames) return [];
    return fillFrames(r, wid, key, { style: z.style, moulding: z.moulding, mould: z.mould, inner: z.inner }, num(z.panelW, 0.3, 2, 0.7), num(z.panelH, 0.1, 4, null), cleanPanels(z.panels));
  });
}
function cleanWall(w) {
  const d = defaultWall(); w = w && typeof w === 'object' ? w : {};
  const trim = strIs(HEX, w.trim) ? w.trim : null;                // the rail's colour (null: white, like the skirting) and its paint
  return { layout: w.layout === 'split' ? 'split' : 'whole', split: num(w.split, 0.2, 3, d.split), rail: w.rail !== false,
    trim, trimPaint: trim ? cleanPaint(w.trimPaint) : null, railStyle: RAIL_STYLES.some(([k]) => k === w.railStyle) ? w.railStyle : 'straight',
    railSize: num(w.railSize, 0.04, 0.3, 0.09), railM: cleanMoulding(w.railM), lo: cleanZone(w.lo, d.lo), hi: cleanZone(w.hi, d.hi) };
}

/* ---------- Products ---------- */
/* What goes on walls and floors rather than in the room, sold by the roll, the tin, the strip or the pack. */
const MATERIALS = { wallpaper: 'Wallpaper', paint: 'Paint', moulding: 'Moulding', flooring: 'Flooring', board: 'Boards', fabric: 'Fabric', film: 'Adhesive film' };
const MOULD_SHAPES = { flat: 'Flat strip', half: 'Half round', profiled: 'Profiled', corner: 'Corner' };
const BOARD_MATERIALS = { pine: 'Pine', plywood: 'Birch plywood', mdf: 'MDF', melamine: 'Melamine-faced board', osb: 'OSB', hardboard: 'Hardboard' };
const FLOOR_SURFACES = { wood: 'Wood or laminate', tile: 'Tiles or stone', vinyl: 'Vinyl, linoleum or cork', cement: 'Microcement, concrete or resin', carpet: 'Carpet' };
/* How each surface takes the light (roughness, clearcoat), and whether it's laid in pieces (planks, tiles) so the way it's laid changes the waste. */
const SURFACE_LOOK = { wood: [0.6, 0.2, true], tile: [0.35, 0.45, true], vinyl: [0.55, 0.12, true], cement: [0.7, 0.15, false], carpet: [1, 0, false] };
/* The runners a piece with drawers can have, chosen in How it's made (assembly.js) and kept with the piece. gap: the space between the
   drawer and its opening each side, so the drawer is twice that narrower: ball-bearing runners take 12.7 mm (to 13.2), rollers 12.5,
   so 13 suits both. Hidden ones sit under the drawer, 5 mm each side; its bottom goes 13 mm up from the sides' lower edges and it's
   10 mm shorter than the runners. Push to open has no knobs or handles. These are the usual sizes; each brand's sheet has its own,
   so the view says to check it before cutting. */
const RUNNERS = {
  ball: { chip: 'Ball-bearing', about: 'On the drawer’s sides; it comes out all the way.', name: 'Ball-bearing drawer runners', gap: 0.013 },
  soft: { chip: 'Soft-close', about: 'Ball-bearing, on the drawer’s sides; they pull it shut gently over the last few centimetres.', name: 'Soft-close drawer runners', gap: 0.013, soft: true },
  push: { chip: 'Push to open', about: 'Ball-bearing, on the drawer’s sides, with a catch instead of knobs: push the front and the drawer springs out.', name: 'Push-to-open drawer runners', gap: 0.013, push: true },
  hidden: { chip: 'Hidden, soft-close', about: 'Under the drawer, out of sight; it comes out all the way and closes gently.', name: 'Hidden soft-close drawer runners', gap: 0.005, under: true, soft: true },
  hiddenPush: { chip: 'Hidden, push to open', about: 'Under the drawer, out of sight, with no knobs: push the front and it springs out.', name: 'Hidden push-to-open drawer runners', gap: 0.005, under: true, push: true },
  rollers: { chip: 'Rollers', about: 'The cheapest: wheels under the drawer’s sides; it comes out three quarters of the way and closes itself at the end.', name: 'Roller drawer runners', gap: 0.013, rollers: true },
};
/* The hinges a piece with doors can have, chosen in How it's made beside the runners and kept with the piece (make.hinges). Kobo's
   doors sit inside the box, so they are inset concealed hinges: a 35 mm cup drilled into the door and a plate screwed to the side.
   gap: the space round the door each side. angle: how far the door opens, in degrees, when the library's part doesn't say. Push to
   open has no spring and no knobs or handles: a catch inside pushes the door out. */
const HINGES = {
  soft: { chip: 'Soft-close', about: 'Hidden inside, on a 35 mm cup; they pull the door shut gently over the last few degrees.', name: 'Soft-close concealed hinges', gap: 0.002, angle: 110, soft: true },
  plain: { chip: 'Standard', about: 'Hidden inside, on a 35 mm cup, with a spring that pulls the door shut once it’s nearly closed.', name: 'Concealed hinges', gap: 0.002, angle: 110 },
  push: { chip: 'Push to open', about: 'Hidden inside, with no spring and a catch instead of knobs: push the door and it springs open.', name: 'Concealed hinges without a spring, with push latches', gap: 0.002, angle: 110, push: true },
};
/* A cabinet's finish, chosen in How it's made and kept with the piece (make.finish): its layers in the order they go on. Sanding at
   each grit in turn (the grits of the sandpaper Kobo links to, kits.js), a primer, a paint (one of the library's paints for wood as
   cleanPaint keeps it, or null for any furniture paint, in its colour), an oil and a varnish, each with its coats. Kobo keeps one of
   each kind of coat and puts them in the only order that works: sanding coarse to fine, then primer, paint, oil, varnish. Whether
   two of them go together (paint over oil doesn't) is advice, not a rule: kits.js, finishNotes. */
const FINISH_GRITS = [120, 180, 240];
const FINISH_KINDS = {
  sand: { name: 'Sanding', icon: 'eraser' },
  primer: { name: 'Primer', icon: 'paint-roller', coats: [1, 2, 1] },
  paint: { name: 'Paint', icon: 'paintbrush', coats: [1, 4, 2] },
  oil: { name: 'Oil', icon: 'droplet', coats: [1, 4, 2] },
  varnish: { name: 'Varnish', icon: 'sparkles', coats: [1, 4, 3] },
};
const FINISH_ORDER = Object.keys(FINISH_KINDS);
const sandTo = (...grits) => grits.map(grit => ({ kind: 'sand', grit }));
/* Where most people start; each fills in the layers, which can then be changed one by one. */
const FINISH_PRESETS = {
  painted: { chip: 'Painted', about: 'Sanded, primed and painted in a colour: it hides the grain, and suits MDF.', layers: [...sandTo(120, 180), { kind: 'primer', coats: 1 }, { kind: 'paint', coats: 2 }] },
  oiled: { chip: 'Oiled', about: 'Sanded smooth and oiled: the grain shows, a little darker, with a soft sheen. For pine and plywood, not MDF.', layers: [...sandTo(120, 180, 240), { kind: 'oil', coats: 2 }] },
  varnished: { chip: 'Varnished', about: 'Sanded and varnished clear: the grain shows as it is, under a hard satin coat. For pine and plywood, not MDF.', layers: [...sandTo(120, 180), { kind: 'varnish', coats: 3 }] },
  bare: { chip: 'Bare', about: 'Only sanded smooth: nothing on it, so it marks and stains easily.', layers: sandTo(120, 180) },
};
function cleanFinishLayers(f) {
  if (!f || typeof f !== 'object' || !Array.isArray(f.layers)) return null;
  const out = [];
  for (const l of f.layers.slice(0, 20)) {
    if (!l || typeof l !== 'object' || !hasKey(FINISH_KINDS, l.kind)) continue;
    if (l.kind === 'sand') {
      if (FINISH_GRITS.includes(l.grit) && !out.some(x => x.kind === 'sand' && x.grit === l.grit)) out.push({ kind: 'sand', grit: l.grit });
      continue;
    }
    if (out.some(x => x.kind === l.kind)) continue;
    const [lo, hi, d] = FINISH_KINDS[l.kind].coats, layer = { kind: l.kind, coats: typeof l.coats === 'number' && isFinite(l.coats) ? clamp(Math.round(l.coats), lo, hi) : d };
    if (l.kind === 'paint') { layer.paint = cleanPaint(l.paint); layer.color = (layer.paint && layer.paint.color) || (strIs(HEX, l.color) ? l.color : '#f6f5f1'); }
    out.push(layer);
  }
  out.sort((a, b) => FINISH_ORDER.indexOf(a.kind) - FINISH_ORDER.indexOf(b.kind) || (a.grit || 0) - (b.grit || 0));
  // when: 'before' when the parts are finished flat, before they're put together (the maker's choice); after it, as it always was
  return out.length ? { layers: out, ...(f.when === 'before' ? { when: 'before' } : {}) } : null;
}
/* A preset's layers. Its paint keeps the paint the finish had, else any furniture paint in the piece's colour. */
function finishPreset(key, prev, color) {
  const P = hasKey(FINISH_PRESETS, key) ? FINISH_PRESETS[key] : null, was = prev && prev.layers ? prev.layers.find(l => l.kind === 'paint') : null;
  return P ? cleanFinishLayers({ layers: P.layers.map(l => (l.kind === 'paint' ? { ...l, paint: was ? was.paint : null, color: was ? was.color : color } : l)) }) : null;
}
/* Which preset a finish is by what goes on it (whatever its grits and coats): painted with or without a primer, oiled, varnished, or
   only sanded; null for anything else (paint and a varnish over it, say). */
function finishPresetOf(f) {
  if (!f || !f.layers) return null;
  const on = f.layers.filter(l => l.kind !== 'sand').map(l => l.kind).join(',');
  return on === 'paint' || on === 'primer,paint' ? 'painted' : on === 'oil' ? 'oiled' : on === 'varnish' ? 'varnished' : on === '' ? 'bare' : null;
}
/* ---------- Work stacks (processes.js): what's done to a piece, step by step, on the parts its owner chooses ----------
   A piece's work is a few stacks, each on some of its parts (by role, by a part's key, or all of it; a product without parts by its
   slots, main and trim) and each a list of steps in the order they're done. The steps a kit always takes (cut, drill, put together)
   are in every one of its stacks, once, and shared: one step each in the guide. The rest (sanding at a grit, a primer, paint, oil or
   varnish with their coats, an adhesive film, a fabric) belong to their stack. Each step says who does it: you, a maker (Makers, by
   the service its kind names; maker: their id, null for any) or, for the cutting, the shop that sells the boards. */
const WORK_KINDS = {
  cut: { name: 'Cutting', icon: 'slice', on: 'kit', shared: true, service: ['cut', 'cnc'] },
  drill: { name: 'Drilling', icon: 'drill', on: 'kit', shared: true, service: ['cnc'] },
  assemble: { name: 'Putting it together', icon: 'hammer', on: 'kit', shared: true, service: ['build'] },
  sand: { ...FINISH_KINDS.sand, on: 'hard', service: ['finish'] },
  primer: { ...FINISH_KINDS.primer, on: 'hard', service: ['finish'] },
  paint: { ...FINISH_KINDS.paint, on: 'hard', service: ['finish'] },
  oil: { ...FINISH_KINDS.oil, on: 'hard', service: ['finish'] },
  varnish: { ...FINISH_KINDS.varnish, on: 'hard', service: ['finish'] },
  film: { name: 'Adhesive film', icon: 'sticky-note', on: 'hard', service: ['film'] },
  fabric: { name: 'Fabric', icon: 'scissors', on: 'soft', service: ['upholstery'] },
};
const WORK_SHARED = ['cut', 'drill', 'assemble'];
const WORK_STACKS = 8, WORK_STEPS = 20;
const WORK_TARGET = /^[a-z][\w:-]{0,40}$/, STACK_ID = /^s\d{1,3}$/;
const STEP_MAKER = /^[\w-]{1,60}$/;          // a maker's id, as Makers keeps it (MAKER_ID, pages/makers.jsx)
/* A film or a fabric as a step keeps it, like a paint (cleanPaint): enough to draw it, count it and link to it. A film's roll (its
   width and length, metres) and price a roll; a fabric's width (metres) and price a metre; either one's surface (SURFACES, finish.js)
   and its own photo, when its shop gave one (src, its aspect, and repeat: the metres of it the photo shows). */
function cleanCover(m, kind) {
  if (!m || typeof m !== 'object' || typeof m.ref !== 'string' || !m.ref) return null;
  const out = { ref: str(m.ref, 140), name: str(m.name, 80, kind === 'film' ? 'Film' : 'Fabric'), shop: str(m.shop, 60), url: safeUrl(m.url), price: num(m.price, 0, 100000, null),
    color: strIs(HEX, m.color) ? m.color : '#c8b49a', code: str(m.code, 40),
    surface: hasKey(kind === 'film' ? FILM_SURFACES : FABRIC_SURFACES, m.surface) ? m.surface : kind === 'film' ? 'foil' : 'weave' };
  if (strIs(BLOB, m.src)) Object.assign(out, { src: m.src, aspect: num(m.aspect, 0.05, 20, 1), repeat: num(m.repeat, 0.02, 5, 0.5) });
  if (kind === 'film') Object.assign(out, { rollW: num(m.rollW, 0.1, 3, 0.45), rollL: num(m.rollL, 0.5, 100, 2) });
  else out.width = num(m.width, 0.3, 4, 1.4);
  return out;
}
/* A fabric or a film picked from the catalogue (productView's shape: its view's fabric or film block) as a step keeps it. */
function coverFromProduct(p, kind) {
  const v = p && p[kind];
  if (!v) return null;
  return cleanCover({ ref: p.ref, name: p.name, shop: shopName(p), url: p.url, price: p.price, color: p.color, code: v.code, surface: v.surface,
    ...(v.tile ? { src: '/_blob/' + v.tile, aspect: v.aspect, repeat: v.repeat } : {}), ...(kind === 'film' ? { rollW: v.rollW, rollL: v.rollL } : { width: v.width }) }, kind);
}
const WHO = { you: 'You', maker: 'A maker', shop: 'The shop' };
function cleanWorkStep(s) {
  if (!s || typeof s !== 'object' || !hasKey(WORK_KINDS, s.kind)) return null;
  const K = WORK_KINDS[s.kind], out = { kind: s.kind };
  if (s.kind === 'sand') { if (!FINISH_GRITS.includes(s.grit)) return null; out.grit = s.grit; }
  if (K.coats) { const [lo, hi, d] = K.coats; out.coats = typeof s.coats === 'number' && isFinite(s.coats) ? clamp(Math.round(s.coats), lo, hi) : d; }
  if (s.kind === 'paint') { out.paint = cleanPaint(s.paint); out.color = (out.paint && out.paint.color) || (strIs(HEX, s.color) ? s.color : '#f6f5f1'); }
  if (s.kind === 'film' || s.kind === 'fabric') { const c = cleanCover(s[s.kind], s.kind); if (!c) return null; out[s.kind] = c; }
  if (s.kind === 'fabric') { const m = num(s.metres, 0.1, 100, null); if (m) out.metres = Math.round(m * 10) / 10; }
  const b = s.by && typeof s.by === 'object' ? s.by : null;
  if (b && (b.who === 'maker' || (b.who === 'shop' && s.kind === 'cut'))) out.by = b.who === 'maker' ? { who: 'maker', maker: strIs(STEP_MAKER, b.maker) ? b.maker : null } : { who: 'shop' };
  return out;
}
/* A piece's stacks: at most WORK_STACKS of WORK_STEPS steps, each with an id, the parts it goes on and its steps; a shared step is kept
   once in a stack. Null when there are none (a piece no one has worked on; a Kobo cabinet then reads its old finish, processes.js). */
function cleanStacks(list) {
  if (!Array.isArray(list)) return null;
  const out = [], ids = new Set();
  for (const x of list.slice(0, WORK_STACKS)) {
    if (!x || typeof x !== 'object' || !strIs(STACK_ID, x.id) || ids.has(x.id)) continue;
    const on = [...new Set((Array.isArray(x.on) ? x.on : []).filter(t => typeof t === 'string' && WORK_TARGET.test(t)))].slice(0, 40);
    const steps = [];
    for (const s of (Array.isArray(x.steps) ? x.steps : []).slice(0, WORK_STEPS)) {
      const c = cleanWorkStep(s);
      if (c && !(WORK_SHARED.includes(c.kind) && steps.some(y => y.kind === c.kind))) steps.push(c);
    }
    if (!on.length) continue;
    ids.add(x.id);
    out.push({ id: x.id, on, steps });
  }
  return out.length ? out : null;
}
const runnerOf = (p) => { const k = p && p.make && p.make.runners; return Object.prototype.hasOwnProperty.call(RUNNERS, k) ? RUNNERS[k] : RUNNERS.soft; };
const hingeOf = (p) => { const k = p && p.make && p.make.hinges; return Object.prototype.hasOwnProperty.call(HINGES, k) ? HINGES[k] : HINGES.soft; };
/* A shop's flooring laid in a room: its picture and the width it shows, how much a pack covers, the price (per pack, or per m² when
   there's no pack), and the room's own extra for cuts. Enough to draw it and count packs. */
function cleanFlooring(m) {
  if (!m || typeof m !== 'object' || typeof m.ref !== 'string' || !m.ref) return null;
  return { ref: str(m.ref, 140), name: str(m.name, 80, 'Flooring'), shop: str(m.shop, 60), url: safeUrl(m.url), price: num(m.price, 0, 100000, null),
    src: strIs(BLOB, m.src) ? m.src : null, aspect: num(m.aspect, 0.05, 20, 1), width: num(m.width, 10, 1000, 100), color: strIs(HEX, m.color) ? m.color : '#c8b49a',
    pack: num(m.pack, 0.05, 100, null), surface: hasKey(FLOOR_SURFACES, m.surface) ? m.surface : 'wood', extra: num(m.extra, 0, 50, 10) };
}
const mouldSize = (m) => ({ face: num(m.face, 0.003, 0.3, 0.02), depth: num(m.depth, 0.002, 0.1, 0.01), len: num(m.len, 0.3, 6, 2.4), shape: hasKey(MOULD_SHAPES, m.shape) ? m.shape : 'flat' });
/* A shop's moulding chosen for panel frames or a rail: its size, strip length and price, enough to draw it and count strips. */
function cleanMoulding(m) {
  if (!m || typeof m !== 'object' || typeof m.ref !== 'string' || !m.ref) return null;
  return { ref: str(m.ref, 140), name: str(m.name, 80, 'Moulding'), shop: str(m.shop, 60), url: safeUrl(m.url), price: num(m.price, 0, 100000, null), ...mouldSize(m) };
}
/* How a piece Kobo can take apart is made, as chosen in How it's made: its drawers' runners, its doors' hinges, its finish
   (cleanFinishLayers), and the boards for its box and its back by their catalogue refs (only ever looked up among the boards, never
   shown as they are); and, for one described or changed in words, its layout (spec: rows, base, holes; design.js, cleanLayout). Null
   when nothing was chosen. */
function cleanMake(m) {
  if (!m || typeof m !== 'object') return null;
  const out = { runners: Object.prototype.hasOwnProperty.call(RUNNERS, m.runners) ? m.runners : null, main: str(m.main, 140) || null, back: str(m.back, 140) || null,
    hinges: Object.prototype.hasOwnProperty.call(HINGES, m.hinges) ? m.hinges : null, spec: cleanLayout(m.spec), finish: cleanFinishLayers(m.finish), parts: cleanPartHoles(m.parts),
    stacks: cleanStacks(m.stacks) };
  if (!out.spec) delete out.spec;
  if (!out.hinges) delete out.hinges;
  // its work (cleanStacks) takes the place of the finish kept before there were stacks: the finish is read only when there are none
  if (!out.finish || out.stacks) delete out.finish;
  if (!out.parts) delete out.parts;
  if (!out.stacks) delete out.stacks;
  return out.runners || out.main || out.back || out.hinges || out.spec || out.finish || out.parts || out.stacks ? out : null;
}
/* The holes a maker added to the parts of a Kobo cabinet in How it's made (its parts' drawings), by each part's name in the kit
   (kits.js: side-l, top, shelf:r2, door:r3:0…): each its id, the face it's drilled from, where it is from the two edges the part's
   drawing names (u, v, metres), how wide (2 to 120 mm) and how deep (null: right through). At most 12 a part and 60 a piece; a hole
   with no place is dropped. A part that's gone (its row taken out) keeps them until the next change; the kit leaves them out. */
const PART_KEY = /^(side-[lr]|top|bottom|back(?::[1-9])?|board:[0-6]|plinth-[fblr]|shelf:r[1-9]\d{0,2}|inner:r[1-9]\d{0,2}:[0-2]|drawer:r[1-9]\d{0,2}:(side-[lr]|front|back|bottom|face)|door:r[1-9]\d{0,2}:[0-3])$/;
const PART_FACES = ['outside', 'inside', 'top', 'underside', 'front', 'back'];
const PART_HOLES = 12, PIECE_HOLES = 60;
function cleanPartHoles(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
  const out = {};
  let all = 0;
  for (const [key, part] of Object.entries(m).slice(0, 80)) {
    if (!PART_KEY.test(key) || !part || typeof part !== 'object' || !Array.isArray(part.holes)) continue;
    const holes = [];
    for (const o of part.holes.slice(0, PART_HOLES)) {
      if (all >= PIECE_HOLES || !o || typeof o !== 'object' || typeof o.id !== 'string' || !/^h[1-9]\d{0,3}$/.test(o.id) || holes.some(x => x.id === o.id)) continue;
      const u = num(o.u, 0, 3, null), v = num(o.v, 0, 3, null);
      if (u === null || v === null) continue;
      const r4 = (x) => Math.round(x * 10000) / 10000, depth = typeof o.depth === 'number' && isFinite(o.depth) ? r4(clamp(o.depth, 0.001, 0.05)) : null;
      holes.push({ id: o.id, ...(PART_FACES.includes(o.face) ? { face: o.face } : {}), u: r4(u), v: r4(v), dia: r4(typeof o.dia === 'number' && isFinite(o.dia) ? clamp(o.dia, 0.002, 0.12) : 0.008), depth });
      all++;
    }
    if (holes.length) out[key] = { holes };
  }
  return Object.keys(out).length ? out : null;
}
/* A lamp's light (engine.js: LAMP_TONES, LAMP_LEVELS): kept only when it isn't the usual warm, normal one, as { light }. */
function cleanLight(l) {
  const tone = l && hasKey(LAMP_TONES, l.tone) && l.tone !== 'warm' ? l.tone : null;
  const level = l && hasKey(LAMP_LEVELS, l.level) && l.level !== 'normal' ? l.level : null;
  return tone || level ? { light: { ...(tone ? { tone } : {}), ...(level ? { level } : {}) } } : {};
}
/* A cot's official measures, as its shop gives them (IKEA's page: tools/fetch_ikea.py, cot_measures; a vendor's in For shops), in
   metres, each null when the shop doesn't say: the bed (mattress) it takes, [width, length]; the clear height under it; the gap between
   its bars; how thick the mattress its shop pairs it with is; the inside of a drawer under it, [width, depth]. engine.js draws the cot
   from them (cotLayout). Each to a tenth of a millimetre (rows in cm or mm come back with a float's noise). Null when there's none. */
function cleanCot(c) {
  if (!c || typeof c !== 'object') return null;
  const r4 = (v) => Math.round(v * 1e4) / 1e4, one = (v, lo, hi) => { const x = num(v, lo, hi, null); return x === null ? null : r4(x); };
  const pair = (a, lo, hi) => (Array.isArray(a) && a.length === 2 && one(a[0], lo, hi) !== null && one(a[1], lo, hi) !== null ? [one(a[0], lo, hi), one(a[1], lo, hi)] : null);
  const out = { bed: pair(c.bed, 0.3, 2.5), under: one(c.under, 0, 0.6), gap: one(c.gap, 0.01, 0.15), mattress: one(c.mattress, 0.01, 0.3),
    drawer: pair(c.drawer, 0.1, 2.5) };
  return Object.values(out).some(v => v !== null) ? out : null;
}
/* How a product's cover or boards draw (finish.js, SURFACES, which must have each of these keys), its trim (a frame's or the legs'
   colour and surface) and, on a placed copy, the variant it is (catalog.js, withVariant: the cover or colour chosen, by its id). */
const SURFACE_KEYS = ['weave', 'linen', 'textured', 'velvet', 'leather', 'wood', 'veneer', 'print', 'foil', 'matte', 'gloss', 'metal'];
const cleanSurface = (s) => (SURFACE_KEYS.includes(s) ? s : null);
/* The surfaces a fabric and an adhesive film can have (catalog.js, TYPES; a work stack's cleanCover): a fabric's are SURFACES' soft
   ones, a film's the hard ones a vinyl comes in (a wood or stone printed on it, plain satin, matt, gloss, metallic). */
const FABRIC_SURFACES = { weave: 'Woven', linen: 'Linen', textured: 'Bouclé and textured', velvet: 'Velvet', leather: 'Leather and faux leather' };
const FILM_SURFACES = { print: 'Printed: wood, stone, a pattern', foil: 'Plain, satin', matte: 'Matt', gloss: 'Gloss', metal: 'Metallic' };
const cleanTrim = (t) => (t && typeof t === 'object' && strIs(HEX, t.color) ? { color: t.color, ...(cleanSurface(t.surface) ? { surface: t.surface } : {}) } : null);
const VARIANT_ID = /^[\w-]{1,40}$/;
function cleanProduct(p) {
  p = p && typeof p === 'object' ? p : {};
  const kind = hasKey(KINDS, p.kind) || hasKey(MATERIALS, p.kind) || p.kind === SPACE_KIND ? p.kind : 'box', make = cleanMake(p.make);      // a space to fill: spaces.js
  const cot = kind === 'cot' ? cleanCot(p.cot) : null;
  return { kind, name: str(p.name, 80, 'Item'), w: num(p.w, 0.05, 8, 0.6), d: num(p.d, 0.05, 8, 0.6), h: num(p.h, 0.004, 4, 0.6),
    color: strIs(HEX, p.color) ? p.color : '#d4dad5', photo: strIs(ASSET, p.photo) ? p.photo : null, model: strIs(ASSET, p.model) ? p.model : null,
    price: num(p.price, 0, 1000000, null), url: safeUrl(p.url), shop: str(p.shop, 60), shopId: str(p.shopId, 80), ref: str(p.ref, 140),
    editable: !!p.editable, ...(make ? { make } : {}), ...(cot ? { cot } : {}), ...surfaceFields(p) };
}
const surfaceFields = (p) => {
  const surface = cleanSurface(p.surface), trim = cleanTrim(p.trim);
  return { ...(surface ? { surface } : {}), ...(trim ? { trim } : {}), ...(strIs(VARIANT_ID, p.variant) ? { variant: p.variant } : {}) };
};
/* Shops, their products and offers: catalog.js. */

/* Starter furniture anyone can place: generic pieces, sizes editable. */
const BASICS = [
  ['sofa3', 'sofa', 'Three-seat sofa', 2.1, 0.95, 0.85, '#d9d0c2'], ['armchair', 'sofa', 'Armchair', 0.85, 0.85, 0.85, '#cfc6b8'],
  ['bed160', 'bed', 'Double bed 160 × 200', 1.68, 2.1, 0.95, '#e5ded3'], ['bed90', 'bed', 'Single bed 90 × 190', 0.98, 2.0, 0.9, '#e5ded3'],
  ['cot', 'cot', 'Cot 60 × 120', 1.24, 0.66, 0.8, '#e6c398'],    // the size IKEA's SNIGLAR and GULLIVER 60 × 120 cots share (their pages)
  ['wardrobe', 'wardrobe', 'Wardrobe', 1.5, 0.6, 2.0, '#f3f2ed'],
  ['dresser', 'dresser', 'Chest of drawers', 0.96, 0.5, 0.9, '#c29a6f'], ['night', 'dresser', 'Bedside table', 0.45, 0.4, 0.5, '#c29a6f'],
  ['bookcase', 'bookcase', 'Bookcase', 0.8, 0.3, 1.8, '#f3f2ed'], ['desk', 'table', 'Desk', 1.2, 0.6, 0.75, '#c29a6f'],
  ['dining', 'table', 'Dining table', 1.6, 0.9, 0.75, '#c29a6f'], ['chair', 'chair', 'Chair', 0.45, 0.5, 0.85, '#c29a6f'],
  ['lamp', 'lamp', 'Paper floor lamp', 0.26, 0.26, 1.4, '#f6f2ea'], ['rug', 'rug', 'Rug 120 × 170', 1.2, 1.7, 0.01, '#d9a195'],
  ['rugbig', 'rug', 'Rug 200 × 300', 2.0, 3.0, 0.01, '#cbbfae'], ['plant', 'plant', 'Plant in a pot', 0.45, 0.45, 1.1, '#7d9a6a'],
  ['box', 'box', 'Box, any size', 0.6, 0.6, 0.6, '#d4dad5'],
].map(([id, kind, name, w, d, h, color]) => ({ id, ref: 'basic:' + id, kind, name, w, d, h, color, price: null, url: null, shop: 'Kobo basics', shopId: '', photo: null, model: null, editable: true }));

/* ---------- Rooms ---------- */
/* Ids that go into the page as attributes: letters, digits, _ and - only, so a home from a file or someone else can't carry markup in
   one (anything else gets a new id). */
const ITEM_ID = /^[\w-]{1,40}$/, PART_ID = /^[\w-]{1,60}$/, OWNER_ID = /^[\w-]{1,80}$/;
const OP_KINDS = { window: 'Window', door: 'Door', radiator: 'Radiator' }, MAX_ROOMS = 24;
/* What an opening measures until someone says otherwise. */
const ROOM_OP_SIZES = { window: { w: 1.2, h: 1.3, y: 0.9 }, door: { w: 0.82, h: 2.03, y: 0 }, radiator: { w: 0.8, h: 0.6, y: 0.12 } };
function cleanRoom(src) {
  src = src && typeof src === 'object' ? src : {};
  const r = { id: strIs(/^[\w-]{1,40}$/, src.id) ? src.id : newId('room'), x: num(src.x, -80, 80, 0), z: num(src.z, -80, 80, 0), name: str(src.name, 60, 'Untitled room'), notes: str(src.notes, 600), w: num(src.w, 1, 15, 3.5), l: num(src.l, 1, 15, 4), h: num(src.h, 2, 5, 2.5),
    floor: hasKey(FLOORS, src.floor) ? src.floor : 'oak', flooring: cleanFlooring(src.flooring), evening: !!src.evening, ...(src.lockMeasures ? { lockMeasures: true } : {}), openings: [], walls: {}, items: [],
    updatedAt: num(src.updatedAt, 0, 1e14, 0), published: !!src.published, cover: strIs(ASSET, src.cover) ? src.cover : null,
    from: src.from && typeof src.from === 'object' && strIs(OWNER_ID, src.from.owner) && strIs(PART_ID, src.from.id) ? { owner: src.from.owner, id: src.from.id, name: str(src.from.name, 60) } : null };
  for (const o of Array.isArray(src.openings) ? src.openings.slice(0, 30) : []) {
    if (!o || !hasKey(OP_KINDS, o.kind) || !WALL_IDS.includes(o.wall)) continue;
    const len = o.wall === 'back' || o.wall === 'front' ? r.w : r.l;
    const w = num(o.w, 0.2, len, 0.9), h = num(o.h, 0.1, r.h, o.kind === 'door' ? 2.03 : 1.2);
    r.openings.push({ id: strIs(ITEM_ID, o.id) ? o.id : newId('o'), kind: o.kind, wall: o.wall, off: Math.min(num(o.off, 0, len, 0.3), Math.max(0, len - w)), w, h,
      y: o.kind === 'door' ? 0 : Math.min(num(o.y, 0, r.h, 0.9), Math.max(0, r.h - h)) });
  }
  for (const wid of WALL_IDS) r.walls[wid] = cleanWall(src.walls && src.walls[wid]);
  r.frames = Array.isArray(src.frames) ? src.frames.slice(0, 200).map(f => cleanFrame(f, r)).filter(Boolean)
    : WALL_IDS.flatMap(wid => legacyFrames(r, wid, src.walls && src.walls[wid]));          // a home saved before mouldings were objects
  for (const it of Array.isArray(src.items) ? src.items.slice(0, 200) : []) {
    if (!it || typeof it !== 'object') continue;
    const p = cleanProduct(it.p);
    if (hasKey(MATERIALS, p.kind)) continue;
    r.items.push({ id: strIs(ITEM_ID, it.id) ? it.id : newId('i'), x: num(it.x, -10, 10, 0), z: num(it.z, -10, 10, 0), rot: [0, 1, 2, 3].includes(it.rot) ? it.rot : 0, p, ...(it.locked ? { locked: true } : {}),
      ...(typeof it.piece === 'string' && /^[\w-]{1,60}$/.test(it.piece) ? { piece: it.piece } : {}),        // the project it was published as
      ...(p.kind === 'lamp' ? cleanLight(it.light) : {}) });
  }
  return r;
}
/* Boards to make things from, until wood shops list their own: generic sheets with no price and no link, like the basic furniture.
   How it's made cuts its cabinets from them (assembly.js). */
const BASIC_BOARDS = [
  ['board-pine18', 'Pine board, 18 mm', 0.018, 'pine'], ['board-ply18', 'Birch plywood, 18 mm', 0.018, 'plywood'],
  ['board-mdf18', 'MDF, 18 mm', 0.018, 'mdf'], ['board-hdf3', 'Hardboard, 3 mm', 0.003, 'hardboard'],
].map(([id, name, thick, material]) => ({ id, ref: 'basic:' + id, kind: 'board', name, board: { len: 2.44, wid: 1.22, thick, material, cut: false },
  price: null, url: null, shop: 'Kobo basics', shopId: '', photo: null, color: '#e8cf9e', editable: false }));
const basic = (id, over = {}) => ({ ...BASICS.find(b => b.id === id), ...over });
const item = (id, x, z, rot = 0, over) => ({ id: newId('i'), x, z, rot, p: basic(id, over) });
/* Starting points. The nursery is laid out like a real 300 × 380 cm room. */
const TEMPLATES = {
  empty: { name: 'Empty room', note: 'Four walls, a window and a door', make: (w, l, h) => ({ w, l, h,
    openings: [{ kind: 'window', wall: 'back', off: Math.max(0, w / 2 - 0.6), w: Math.min(1.2, w - 0.4), h: 1.3, y: 0.9 }, { kind: 'door', wall: 'front', off: Math.max(0, w - 1.2), w: 0.82, h: 2.03 }], items: [] }) },
  nursery: { name: 'Nursery', note: 'Cot, wardrobe, chest, sofa bed, floor lamp', size: [3.0, 3.8, 2.65], make: (w, l, h) => ({ w, l, h,
    openings: [{ kind: 'window', wall: 'back', off: 0.21, w: 1.14, h: 1.65, y: 0.93 }, { kind: 'radiator', wall: 'back', off: 0.43, w: 0.77, h: 0.6, y: 0.12 },
      { kind: 'door', wall: 'front', off: 0.85, w: 0.82, h: 2.03 }],
    walls: { right: { layout: 'split', split: 0.9, rail: true, trim: '#eee2d3', lo: { f: { color: '#eee2d3' }, frames: true }, hi: { f: { color: '#eee2d3' }, frames: true } } },
    items: [item('wardrobe', w / 2 - 0.3, l / 2 - 0.55, 3, { w: 1.0 }), item('sofa3', -w / 2 + 0.52, -0.07, 1, { name: 'Sofa bed', w: 2.0, d: 0.95 }), item('cot', w / 2 - 0.33, 0, 3),
      item('dresser', w / 2 - 0.48, -l / 2 + 0.29, 0, { d: 0.58, h: 0.92 }), item('lamp', -w / 2 + 0.18, -l / 2 + 0.28), item('rug', 0.15, -0.25)] }) },
  flat: { name: 'Two-bedroom flat', note: 'Living room, kitchen, hall, bedroom and nursery, with doors between', flat: true },
  bedroom: { name: 'Bedroom', note: 'Double bed, bedside tables, wardrobe', size: [3.6, 4.2, 2.6], make: (w, l, h) => ({ w, l, h,
    openings: [{ kind: 'window', wall: 'left', off: l / 2 - 0.7, w: 1.4, h: 1.4, y: 0.85 }, { kind: 'door', wall: 'front', off: 0.3, w: 0.82, h: 2.03 }],
    walls: { back: { layout: 'split', split: 1.2, rail: true, railStyle: 'scallop', lo: { f: { type: 'panel', color: '#bac7b1' } }, hi: { f: { color: '#f6f5f1' } } } },
    items: [item('bed160', 0, -l / 2 + 1.05), item('night', -1.1, -l / 2 + 0.2), item('night', 1.1, -l / 2 + 0.2), item('wardrobe', -w / 2 + 0.9, l / 2 - 0.3, 2, { w: 1.8 }),
      item('rugbig', 0, -0.2, 1), item('lamp', -w / 2 + 0.25, -l / 2 + 0.25)] }) },
  living: { name: 'Living room', note: 'Sofa, armchair, dining table, shelves', size: [4.5, 5.2, 2.6], make: (w, l, h) => ({ w, l, h,
    openings: [{ kind: 'window', wall: 'back', off: 0.6, w: 1.6, h: 1.5, y: 0.8 }, { kind: 'window', wall: 'back', off: w - 2.0, w: 1.4, h: 1.5, y: 0.8 },
      { kind: 'radiator', wall: 'back', off: 0.8, w: 1.2, h: 0.6, y: 0.12 }, { kind: 'door', wall: 'right', off: l - 1.2, w: 0.82, h: 2.03 }],
    items: [item('sofa3', -w / 2 + 0.5, -0.6, 1), item('armchair', 0.6, -1.4, 3), item('rugbig', -0.4, -0.8, 1), item('bookcase', -w / 2 + 0.16, 1.4, 1),
      item('dining', 0.6, 1.4), item('chair', 0.25, 0.85), item('chair', 0.95, 0.85), item('chair', 0.25, 1.95, 2), item('chair', 0.95, 1.95, 2),
      item('plant', w / 2 - 0.35, -l / 2 + 0.4), item('lamp', -w / 2 + 0.25, -l / 2 + 0.3)] }) },
};
function roomFrom(tplKey, name, w, l, h, x = 0, z = 0) {
  const r = cleanRoom({ ...TEMPLATES[tplKey].make(w, l, h), name, x, z });
  for (const it of r.items) { const c = clampItem(r, it); it.x = c.x; it.z = c.z; }
  return r;
}
/* An example flat: a hall down the middle, rooms either side, 10 cm walls between. */
function exampleFlat(name, h) {
  const hall = cleanRoom({ name: 'Hall', w: 1.2, l: 7.0, h, x: 0, z: 0, floor: 'oak',
    openings: [{ kind: 'door', wall: 'front', off: 0.19, w: 0.82, h: 2.03 }] });
  const living = roomFrom('living', 'Living room', 4.4, 4.2, h, -2.9, -1.4);
  living.openings = living.openings.filter(o => o.kind !== 'door');
  living.items = living.items.filter(i => !['dining', 'chair'].includes(i.p.ref.split(':')[1]));
  const kitchen = cleanRoom({ name: 'Kitchen', w: 4.4, l: 2.7, h, x: -2.9, z: 2.15, floor: 'tile',
    openings: [{ kind: 'window', wall: 'left', off: 0.7, w: 1.2, h: 1.2, y: 1.0 }],
    items: [{ x: 0.4, z: 0, p: basic('dining', { name: 'Kitchen table', w: 1.2, d: 0.8 }) }, { x: 0.15, z: -0.6, p: basic('chair') }, { x: 0.75, z: -0.6, p: basic('chair') },
      { x: 0.15, z: 0.6, rot: 2, p: basic('chair') }, { x: 0.75, z: 0.6, rot: 2, p: basic('chair') }, { x: -1.9, z: 0, rot: 1, p: basic('box', { name: 'Kitchen units', w: 2.4, d: 0.6, h: 0.9, color: '#e9e6df' }) }] });
  const bed = roomFrom('bedroom', 'Bedroom', 3.6, 3.9, h, 2.5, -1.55);
  bed.openings = bed.openings.filter(o => o.kind !== 'door');
  bed.openings = [{ id: newId('o'), kind: 'window', wall: 'right', off: 0.3, w: 1.3, h: 1.4, y: 0.85 }];
  const nursery = roomFrom('nursery', 'Nursery', 3.0, 3.0, h, 2.2, 2.0);
  nursery.openings = [{ id: newId('o'), kind: 'window', wall: 'right', off: 0.9, w: 1.14, h: 1.4, y: 0.93 }, { id: newId('o'), kind: 'radiator', wall: 'right', off: 1.1, w: 0.77, h: 0.6, y: 0.12 }];
  nursery.frames = ['hi', 'lo'].flatMap(key => fillFrames(nursery, 'right', key, { style: 'mould' }));     // laid out again round the window it has now
  // laid out again too: the hall's door is on its left wall and the radiator under the window on its right, where the starter
  // puts the sofa bed and the cot. The cot and the wardrobe go on the wall it shares with the bedroom, the sofa bed opposite.
  const nW = nursery.w / 2, nL = nursery.l / 2;
  nursery.items = [item('wardrobe', -nW + 0.75, -nL + 0.3), item('cot', 0.7, -nL + 0.33), item('sofa3', -nW + 1.0, nL - 0.475, 2, { name: 'Sofa bed', w: 2.0, d: 0.95 }),
    item('dresser', nW - 0.48, nL - 0.29, 2, { d: 0.58, h: 0.92 }), item('lamp', nW - 0.18, 0.7), item('rug', 0, 0.05)];
  const rooms = [hall, living, kitchen, bed, nursery];
  for (const [r, side] of [[living, 'left'], [kitchen, 'left'], [bed, 'right'], [nursery, 'right']]) { const d = doorBetween(hall, r, side); if (d) r.openings.push(d); }
  for (const r of rooms) for (const it of r.items) { const c = clampItem(r, it); it.x = c.x; it.z = c.z; }
  return cleanHome({ name, rooms });
}
function makeHome(tplKey, name, w, l, h) {
  if (tplKey === 'flat') return exampleFlat(name, h);
  const t = TEMPLATES[tplKey] || TEMPLATES.empty;
  return cleanHome({ name, rooms: [roomFrom(TEMPLATES[tplKey] ? tplKey : 'empty', tplKey === 'empty' ? name : t.name, w, l, h)] });
}
/* A home: one or more rooms. Older saves were a single room. recent: the refs of the catalogue's materials picked for it lately,
   newest first (the pickers show them first); never your own uploads, which are listed in the pickers anyway. */
const cleanRecent = (v) => (Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string' && x && !x.startsWith('mine:')).map(x => x.slice(0, 160)))].slice(0, 20) : []);
/* FROM_NIDO: Kobo was called Nido until 2026-11-29, and what people kept from then still opens. Homes and files name Nido's
   paint vendor (nido-paint), its own floors (nido:floor:) and its shop names, and files say app 'nido-home' (or the old
   planner's 'nido-room'); a browser may hold drafts under nido-drafts-v1, the first-visit flag nido-tools-named, and the
   offline app's homes in the nido-offline database (runtime-local.js). fromNido turns the names inside a home into Kobo's. */
const FROM_NIDO = [[/"shop:nido-paint:/g, '"shop:kobo-paint:'], [/"nido:floor:/g, '"kobo:floor:'], [/"nido-paint"/g, '"kobo-paint"'],
  [/"Nido basics"/g, '"Kobo basics"'], [/"Nido Paint"/g, '"Kobo Paint"']];
function fromNido(src) {
  const s = JSON.stringify(src);
  if (!/nido/i.test(s)) return src;
  let t = s;
  for (const [a, b] of FROM_NIDO) t = t.replace(a, b);
  return JSON.parse(t);
}
function cleanHome(src) {
  src = src && typeof src === 'object' ? fromNido(src) : {};
  const rooms = Array.isArray(src.rooms) && src.rooms.length ? src.rooms.slice(0, MAX_ROOMS).map(cleanRoom) : [cleanRoom({ ...src, x: 0, z: 0 })];
  const ids = new Set();
  for (const r of rooms) { if (ids.has(r.id)) r.id = newId('room'); ids.add(r.id); delete r.evening; delete r.published; delete r.cover; delete r.updatedAt; delete r.from; delete r.notes; }
  linkFrames(rooms);
  return { v: 2, name: str(src.name, 60, rooms[0].name), rooms, ...cleanLooks(src, rooms), evening: !!src.evening, seams: !!src.seams, recent: cleanRecent(src.recent), updatedAt: num(src.updatedAt, 0, 1e14, 0), published: !!src.published,
    cover: strIs(ASSET, src.cover) ? src.cover : null, ...(src.coverPicked && strIs(ASSET, src.cover) ? { coverPicked: true } : {}),   // its owner chose this view: publishing keeps it
    ...(src.asKobo === true ? { asKobo: true } : {}),       // an admin publishes it as Kobo's own (the API checks they're one)
    from: src.from && typeof src.from === 'object' && strIs(OWNER_ID, src.from.owner) && strIs(PART_ID, src.from.id) ? { owner: src.from.owner, id: src.from.id, name: str(src.from.name, 60) } : null };
}
/* ---------- Looks: the same home decorated in different ways ----------
   Every look shares the home's rooms as they're measured: size, place, height, name, windows, doors and radiators. Each has its
   own LOOK_KEYS: walls, mouldings, floor and furniture. The rooms hold the look being worked on (h.look), as they always did; the
   others wait in h.looks with their decoration by room id, cleaned against each room as it is now (a room resized in one look
   changes in all: mouldings and furniture are kept inside it). A home has no looks until a second one is made, and one left alone
   is just the home again. */
const LOOK_KEYS = ['floor', 'flooring', 'walls', 'frames', 'items'], SHELL_KEYS = ['id', 'x', 'z', 'name', 'w', 'l', 'h', 'lockMeasures', 'openings'];
const MAX_LOOKS = 6;
const shellOf = (r) => { const o = {}; for (const k of SHELL_KEYS) if (r[k] !== undefined) o[k] = r[k]; return o; };
const lookOf = (r) => JSON.parse(JSON.stringify(Object.fromEntries(LOOK_KEYS.map(k => [k, r[k]]))));
/* A room a look hasn't decorated yet (one added while another look was open), as that look first shows it. r is the room as the
   look being left has it. null: bare, as a new room starts (white walls, oak floor, nothing in it).
   TODO (yours): the other choice is lookOf(r), a copy of the look being left, so a new room looks the same everywhere until you
   change it. Bare makes it plain which looks still need the room doing; a copy saves redoing it when the looks differ elsewhere. */
function unseenRoom(r) {
  return null;
}
function lookFor(r, d) {
  const dec = d && typeof d === 'object' ? { floor: d.floor, flooring: d.flooring, walls: d.walls, frames: Array.isArray(d.frames) ? d.frames : [], items: d.items } : { frames: [] };
  const c = cleanRoom({ ...shellOf(r), ...dec });
  for (const it of c.items) { const k = clampItem(c, it); it.x = k.x; it.z = k.z; }
  return lookOf(c);
}
const decorIn = (l, r) => (l.rooms && hasKey(l.rooms, r.id) ? l.rooms[r.id] : unseenRoom(r));
/* Linked mouldings stay alike: each link as its first copy (and no two mouldings with one id). */
function linkFrames(rooms) {
  const fids = new Set(), firsts = new Map();
  for (const r of rooms) for (const f of r.frames) {
    if (fids.has(f.id)) f.id = newId('f'); fids.add(f.id);
    if (firsts.has(f.link)) copyLinked(firsts.get(f.link), f, r); else firsts.set(f.link, f);
  }
}
function cleanLooks(src, rooms) {
  if (!Array.isArray(src.looks)) return {};
  const out = [], ids = new Set();
  for (const l of src.looks.slice(0, 40).filter(x => x && typeof x === 'object').slice(0, MAX_LOOKS)) {
    let id = strIs(/^[\w-]{1,40}$/, l.id) ? l.id : ''; if (!id || ids.has(id)) id = newId('look'); ids.add(id);
    out.push({ id, name: str(l.name, 40).trim() || `Look ${out.length + 1}`, rooms: l.rooms && typeof l.rooms === 'object' && !Array.isArray(l.rooms) ? l.rooms : null });
  }
  if (out.length < 2) return {};
  const on = out.find(l => l.id === src.look) || out[0];
  for (const l of out) {
    if (l === on) { delete l.rooms; continue; }
    l.rooms = Object.fromEntries(rooms.map(r => [r.id, lookFor(r, decorIn(l, r))]));
  }
  return { looks: out, look: on.id };
}
/* Working on another look: the one being left keeps its decoration, the other's comes into the rooms. The home object stays the
   same (the drafts list and the engine see the change). */
function switchLook(h, to) {
  const next = h.looks && h.looks.find(l => l.id === to), cur = h.looks && h.looks.find(l => l.id === h.look);
  if (!next || !cur || next === cur) return false;
  const want = h.rooms.map(r => lookFor(r, decorIn(next, r)));
  cur.rooms = Object.fromEntries(h.rooms.map(r => [r.id, lookOf(r)]));
  h.rooms.forEach((r, i) => Object.assign(r, want[i]));
  delete next.rooms; h.look = next.id;
  linkFrames(h.rooms);
  return true;
}
/* A new look: a copy of the one open, which it then opens. The first time, the home's decoration becomes the look "Original". */
function addLook(h, name) {
  if (!h.looks) { h.looks = [{ id: newId('look'), name: 'Original' }]; h.look = h.looks[0].id; }
  if (h.looks.length >= MAX_LOOKS) return null;
  const l = { id: newId('look'), name: str(name, 40).trim() || `Look ${h.looks.length + 1}`, rooms: Object.fromEntries(h.rooms.map(r => [r.id, lookOf(r)])) };
  h.looks.push(l);
  switchLook(h, l.id);
  return l;
}
function dropLook(h, id) {
  if (!h.looks || !h.looks.some(l => l.id === id)) return;
  if (h.look === id) switchLook(h, h.looks.find(l => l.id !== id).id);
  h.looks = h.looks.filter(l => l.id !== id);
  if (h.looks.length < 2) { delete h.looks; delete h.look; }
}
/* The home as one of its looks has it, for that look's shopping list and picture; h itself doesn't change. */
function lookHome(h, id) {
  const l = h.looks && h.looks.find(x => x.id === id);
  if (!l || id === h.look) return h;
  const rooms = h.rooms.map(r => ({ ...r, ...lookFor(r, decorIn(l, r)) }));
  linkFrames(rooms);
  return { ...h, rooms };
}

function homeArea(h) { return h.rooms.reduce((t, r) => t + r.w * r.l, 0); }
function homeBox(h) {
  const x0 = Math.min(...h.rooms.map(r => r.x - r.w / 2)), x1 = Math.max(...h.rooms.map(r => r.x + r.w / 2));
  const z0 = Math.min(...h.rooms.map(r => r.z - r.l / 2)), z1 = Math.max(...h.rooms.map(r => r.z + r.l / 2));
  return { x0, x1, z0, z1, w: x1 - x0, l: z1 - z0 };
}
/* Where a new room goes when it's placed against a side of another, edges lined up, a 10 cm wall between. */
const FACING = { right: 'left', left: 'right', back: 'front', front: 'back' };
function placeBeside(o, r, side) {
  const gap = 0.1;
  if (side === 'right' || side === 'left') { r.x = o.x + (side === 'right' ? 1 : -1) * (o.w / 2 + gap + r.w / 2); r.z = o.z - o.l / 2 + r.l / 2; }
  else { r.z = o.z + (side === 'front' ? 1 : -1) * (o.l / 2 + gap + r.l / 2); r.x = o.x - o.w / 2 + r.w / 2; }
  r.x = Math.round(r.x * 100) / 100; r.z = Math.round(r.z * 100) / 100;
}
/* Whether two rooms keep a wall's 10 cm between them: closer, their walls would meet (positions are rounded to the centimetre). */
function roomsApart(a, b) {
  const gap = 0.1 - 0.011;
  return Math.abs(a.x - b.x) >= (a.w + b.w) / 2 + gap || Math.abs(a.z - b.z) >= (a.l + b.l) / 2 + gap;
}
/* Where a duplicated room, or one the chat draws, goes: against the original's right, else its left, front or back, the first side
   where it overlaps no room; first, the side asked for when there is one. With every side taken, it goes past the right edge of the
   whole home, its back lined up with the original's. Gives back the side, or null for the far edge. */
const COPY_SIDES = ['right', 'left', 'front', 'back'];
function placeCopy(home, src, copy, first = null) {
  const apart = (o) => o === copy || roomsApart(o, copy), gap = 0.1;
  for (const side of first ? [first, ...COPY_SIDES] : COPY_SIDES) { placeBeside(src, copy, side); if (home.rooms.every(apart)) return side; }
  const b = homeBox(home);
  copy.x = Math.round((b.x1 + gap + copy.w / 2) * 100) / 100; copy.z = Math.round((src.z - src.l / 2 + copy.l / 2) * 100) / 100;
  return null;
}
/* A door in the new room's wall that faces its neighbour, in the middle of the stretch they share. */
function doorBetween(o, r, side) {
  const wall = FACING[side], horiz = side === 'back' || side === 'front';
  const a0 = horiz ? Math.max(o.x - o.w / 2, r.x - r.w / 2) : Math.max(o.z - o.l / 2, r.z - r.l / 2);
  const a1 = horiz ? Math.min(o.x + o.w / 2, r.x + r.w / 2) : Math.min(o.z + o.l / 2, r.z + r.l / 2);
  if (a1 - a0 < 0.95) return null;
  const c = (a0 + a1) / 2, P = horiz ? new THREE.Vector3(c, 0, wall === 'back' ? r.z - r.l / 2 : r.z + r.l / 2) : new THREE.Vector3(wall === 'left' ? r.x - r.w / 2 : r.x + r.w / 2, 0, c);
  const f = frameOf(r, wall), u = P.sub(new THREE.Vector3(r.x, 0, r.z).add(f.o)).dot(uDirOf(f.rot));
  return { id: newId('o'), kind: 'door', wall, off: Math.round((u - 0.41) * 100) / 100, w: 0.82, h: 2.03, y: 0 };
}
/* ---------- A room as someone says it is (Ask Kobo's room, ask.js) ----------
   The size New home starts a room at, until someone gives theirs. */
const ROOM_START = { w: 3.5, l: 4, h: 2.5 };
/* A starter room nobody has touched: bare, with the window and the door it came with (TEMPLATES.empty), which are only a guess. Its size
   may be theirs already (typed in New home): only at ROOM_START is that a guess too (roomUnsized). */
function roomStarter(r) {
  if (r.lockMeasures || r.items.length || r.frames.length || r.flooring || WALL_IDS.some(w => JSON.stringify(r.walls[w]) !== JSON.stringify(cleanWall()))) return false;
  const own = cleanRoom(TEMPLATES.empty.make(r.w, r.l, r.h)).openings;
  return own.length === r.openings.length && own.every((o, i) => o.kind === r.openings[i].kind && o.wall === r.openings[i].wall && ['off', 'w', 'h', 'y'].every(k => Math.abs(o[k] - r.openings[i][k]) < 0.006));
}
const roomUnsized = (r) => roomStarter(r) && Object.keys(ROOM_START).every(k => Math.abs(r[k] - ROOM_START[k]) < 0.006);
/* A room's windows, doors and radiators with what someone says of them. list: each { id (the one it changes; none: a new one), kind,
   wall, side ('left', 'middle' or 'right' of the wall, as you face it from inside), from (how far from that end, the left unless side is
   'right'), wish and near (a wall and a place in it that are only Kobo's guess), w, h, y }, in metres; gone: the ids taken out; others: what the rooms beside it
   keep in its walls (sharedOpenings). What nobody says is filled in: its usual size (ROOM_OP_SIZES), the back wall for a window and the front
   for a door, OP_END from the end named, else the wall's middle, a radiator under its window; moved along when another is there. A
   starter room's own window or door goes once the list has one. Returns { openings, guess }, guess a Map from an opening's id to what
   of it nobody said (w, h, y, wall, place, from), or { error: { code, kind, wall } }: 'wide' or 'tall' (than the wall), 'past' (where they
   said, it ends past the wall's end), 'over' (where they said, it's on another: on), 'full' (no room left there). Doesn't change r. */
const OP_END = 0.1;
function roomOps(r, list, gone = [], others = []) {
  const starter = roomStarter(r), kinds = new Set(list.filter(x => !x.id).map(x => x.kind)), guess = new Map(), y0 = (o) => (o.kind === 'door' ? 0 : o.y);
  const ops = r.openings.filter(o => !gone.includes(o.id) && !(starter && kinds.has(o.kind) && !list.some(x => x.id === o.id))).map(o => ({ ...o }));
  if (starter) for (const o of ops) guess.set(o.id, new Set(['w', 'h', 'y', 'wall', 'place']));
  // the ones whose place was said first, the radiators last (they look for a window)
  const order = (x) => ((x.kind || (ops.find(o => o.id === x.id) || {}).kind) === 'radiator' ? 4 : 0) + (x.from !== undefined ? 0 : x.side ? 1 : 2);
  for (const x of [...list].sort((a, b) => order(a) - order(b))) {
    const was = x.id ? ops.find(o => o.id === x.id) : null;
    if (x.id && !was) continue;
    const kind = was ? was.kind : x.kind, base = was || ROOM_OP_SIZES[kind], win = kind === 'radiator' && ops.find(o => o.kind === 'window' && (!x.wall || o.wall === x.wall));
    const wall = x.wall || (was ? was.wall : x.wish || (win ? win.wall : kind === 'door' ? 'front' : 'back')), len = wall === 'back' || wall === 'front' ? r.w : r.l, top = r.h - 0.02;
    const error = (code, more = {}) => ({ error: { code, kind, wall, ...more } });
    const w = x.w ?? Math.min(base.w, len), y = kind === 'door' ? 0 : x.y ?? (x.h !== undefined ? clamp(base.y, 0, Math.max(0, top - x.h)) : base.y);
    let h = x.h ?? Math.min(!was && kind === 'window' && y < 0.05 ? ROOM_OP_SIZES.door.h : base.h, top - y);
    if (w > len + 1e-6) return error('wide');
    if (h < 0.1 || y + h > r.h + 1e-6) return error('tall');
    h = Math.min(h, top - y);
    const end = x.side === 'right', said = x.from !== undefined, keeps = was && !said && !x.side && wall === was.wall, inside = (u) => clamp(u, 0, len - w);
    let off = said ? (end ? len - x.from - w : x.from) : x.side === 'left' ? inside(OP_END) : end ? inside(len - w - OP_END) : x.side ? (len - w) / 2
      : keeps ? inside(was.off) : x.near !== undefined ? inside(x.near) : win && win.wall === wall ? inside(win.off + (win.w - w) / 2) : (len - w) / 2;
    if (off < -1e-6 || off + w > len + 1e-6) return error('past');
    const there = [...ops, ...others].filter(o => o !== was && o.wall === wall && y0(o) < y + h - 0.001 && y0(o) + o.h > y + 0.001), on = (u) => there.find(o => o.off < u + w - 0.001 && o.off + o.w > u + 0.001);
    if (on(off)) {
      if (said || keeps) return error('over', { on: on(off) });
      const free = there.flatMap(o => [o.off - OP_END - w, o.off + o.w + OP_END]).filter(u => u > -1e-6 && u + w <= len + 1e-6 && !on(u)).sort((a, b) => Math.abs(a - off) - Math.abs(b - off));
      if (!free.length) return error('full');
      off = Math.max(0, free[0]);
    }
    const o = { id: was ? was.id : newId('o'), kind, wall, off: Math.round(off * 1000) / 1000, w, h, y }, g = was ? guess.get(was.id) || new Set() : new Set(kind === 'window' ? ['w', 'h', 'y', 'wall', 'place'] : ['w', 'h', 'wall', 'place']);
    for (const k of ['w', 'h', 'y', 'wall']) if (x[k] !== undefined) g.delete(k);
    if (said || x.side) { g.delete('place'); g.delete('from'); if (!said && x.side !== 'middle') g.add('from'); }
    if (was) Object.assign(was, o); else ops.push(o);
    guess.set(o.id, g);
  }
  return { openings: ops, guess };
}
function clampItem(r, it) {
  const f = it.rot % 2 ? { w: it.p.d, d: it.p.w } : { w: it.p.w, d: it.p.d };
  const lx = -r.w / 2 + f.w / 2, hx = r.w / 2 - f.w / 2, lz = -r.l / 2 + f.d / 2, hz = r.l / 2 - f.d / 2;
  const at = { x: lx > hx ? 0 : clamp(it.x, lx, hx), z: lz > hz ? 0 : clamp(it.z, lz, hz) };
  // one that hangs on the wall has its back to it: the wall its turn names (back, left, front, right)
  if (hangsAt(it.p)) { const k = it.rot % 4; if (k % 2) at.x = k === 1 ? lx : hx; else at.z = k ? hz : lz; }
  return at;
}
/* A layout file downloaded from the earlier single-room planner, or one of its own room files (app 'nido-room': FROM_NIDO). */
function fromPlannerFile(text) {
  let j; try { j = JSON.parse(text); } catch (e) { return null; }
  if (j && j.app === 'nido-room' && j.room) return cleanHome(j.room);
  const s = j && j.layout && typeof j.layout === 'object' ? j.layout : j;
  if (!s || typeof s.roomW !== 'number' || typeof s.roomL !== 'number' || !s.fix || !s.items) return null;
  const w = s.roomW, l = s.roomL, h = s.ceil || 2.5, f = s.fix;
  const openings = [];
  if (f.window) openings.push({ kind: 'window', wall: 'back', off: f.window.off, w: f.window.w, h: f.window.h, y: f.window.sill });
  if (f.radiator) openings.push({ kind: 'radiator', wall: 'back', off: f.radiator.off, w: f.radiator.w, h: f.radiator.h, y: f.radiator.y0 });
  if (f.door) openings.push({ kind: 'door', wall: 'front', off: f.door.off, w: f.door.w, h: f.door.h });
  const walls = {};
  for (const wid of WALL_IDS) {
    const ow = s.walls && s.walls[wid]; if (!ow) continue;
    const z = (zz) => zz && { ...zz, f: zz.f && zz.f.type === 'image' ? { color: '#eee2d3' } : zz.f, inner: zz.inner && zz.inner.type === 'image' ? null : zz.inner };
    walls[wid] = ow.lo ? { ...ow, lo: z(ow.lo), hi: z(ow.hi) } : { layout: ow.layout === 'split' ? 'split' : 'whole', split: ow.split, lo: { f: ow.a && ow.a.type !== 'image' ? ow.a : {} }, hi: { f: ow.b && ow.b.type !== 'image' ? ow.b : {} } };
  }
  const map = { wardrobe: ['wardrobe', 'Wardrobe'], sofa: ['sofa3', 'Sofa'], cot: ['cot', 'Cot'], dresser: ['dresser', 'Chest of drawers'], lamp: ['lamp', 'Paper floor lamp'], rug: ['rug', 'Rug'] };
  const items = [];
  for (const [k, [bid, name]] of Object.entries(map)) {
    const it = s.items[k]; if (!it) continue;
    items.push({ x: it.x, z: it.z, rot: it.rot || 0, p: basic(bid, { name, w: it.w, d: it.d, h: it.h }) });
  }
  return cleanHome({ name: 'Imported room', rooms: [{ name: 'Imported room', w, l, h, openings, walls, items }] });
}
function roomSummary(home, id) {
  const all = home.rooms.flatMap(r => r.items).filter(i => i.p.kind !== SPACE_KIND), b = homeBox(home);
  return { id, name: home.name, w: b.w, l: b.l, h: home.rooms[0].h, rooms: home.rooms.length, area: homeArea(home), cover: home.cover, items: all.length,
    shops: [...new Set(all.map(i => i.p.shop).filter(s => s && s !== 'Kobo basics'))].slice(0, 6), total: shopping(home).total, updatedAt: home.updatedAt };
}

/* ---------- Shared store ---------- */
const S = { db: null, user: null, assets: null, uid: null, canWrite: null, isAdmin: false, local: false,
  homes: new Map(), shops: new Map(), drafts: new Map(), pieces: [], isVendor: false,
  explore: { seasons: [], ads: [] },     // Explore's hero and ads (cleanExplore)
  myRatings: new Map(), ratedAt: 0,      // your stars (on the web, signed in): "kind|owner|id" -> 1..5
  lists: new Map(), listsAt: 0,          // your lists (on the web, signed in): id -> { ...cleanList, id, token (while shared) }
  ready: { homes: false, shops: false, drafts: false, shared: false, pieces: false, lists: false }, profiles: {},
  shared: new Map(),                     // homes others shared with you (on the web only): "owner/id" -> { owner, id, role, ownerName, home, rev }
  affiliates: { programmes: [] },       // Kobo's affiliate programmes, per shop website (Settings; cleanAffiliates in catalog.js)
  structures: { products: {} } };        // how copied-in catalogues' products open, by ref (settings/structures; cleanStructures in catalog.js)
const LOCAL_KEY = 'kobo-drafts-v1', LOCAL_KEY_NIDO = 'nido-drafts-v1';      // the old key still reads (FROM_NIDO)
function localDrafts() { try { return JSON.parse(localStorage.getItem(LOCAL_KEY) || localStorage.getItem(LOCAL_KEY_NIDO) || '{}') || {}; } catch (e) { return {}; } }
function saveLocalDrafts() { try { localStorage.setItem(LOCAL_KEY, JSON.stringify(Object.fromEntries(S.drafts))); } catch (e) {} }
/* The shops from storage, each cleaned on its own: a vendor's document is untrusted, and one that can't be read is left out, never
   keeping the others from loading (a throw here used to leave every visitor's Catalogue waiting for shops). */
function readShops(docs) {
  S.shops.clear();
  for (const d of docs) {
    try { S.shops.set(d.id, cleanShop(d.data(), d.id)); } catch (e) { console.warn('Kobo left out a shop it couldn\'t read:', d.id, e); }
  }
  catalogueChanged(); S.ready.shops = true; render();
}
async function connect() {
  // inside claude.ai the platform provides these; on a site with a config.json naming an API, the AWS runtime;
  // anywhere else (opened from disk, no API), the offline runtime keeps everything in this browser
  let rt = window.claude && window.claude.use ? window.claude : null;
  let signedIn = null;                   // coming back from signing in: how (runtime-aws.js, signInKind)
  if (!rt && typeof awsRuntime !== 'undefined' && /^https?:$/.test(location.protocol)) {
    try {
      const r = await fetch('config.json', { cache: 'no-store' });
      const cfg = r.ok ? await r.json() : null;
      if (cfg && cfg.apiBase) { rt = awsRuntime(cfg); signedIn = await rt.ready(); S.cloud = rt; S.gaId = typeof cfg.gaId === 'string' ? cfg.gaId : null; }
    } catch (e) {}
  }
  if (!rt && typeof localRuntime !== 'undefined') rt = localRuntime;
  S.offline = typeof localRuntime !== 'undefined' && rt === localRuntime;
  if (S.offline) { await localRuntime.ready(); blobResolver = localRuntime.urlFor; }
  const use = (n) => (rt ? rt.use(n).catch(() => null) : Promise.resolve(null));
  [S.db, S.user, S.assets, S.downloads] = await Promise.all([use('db'), use('user'), use('assets'), use('downloads')]);
  if (S.user) {
    const me = await S.user.me();
    S.uid = me.id; S.isAdmin = !!me.canEdit; S.isVendor = !!(me.vendor || me.canEdit); S.me = me;
    S.canWrite = await S.user.can('data.write');
  }
  if (signedIn && S.uid) trackSoon(signedIn.fresh ? 'sign_up' : 'login', { method: signedIn.method });   // sent once analytics may (analytics.js)
  S.local = !S.db || !S.uid || S.canWrite === false;
  if (S.local) { for (const [k, v] of Object.entries(localDrafts())) S.drafts.set(k, cleanHome(v)); S.ready.drafts = true; }
  else if (S.cloud) {                    // homes made in this browser before signing in move into the account
    const waiting = Object.entries(localDrafts());
    if (waiting.length) {
      for (const [k, v] of waiting) await saveDraft(k, cleanHome(v));
      try { localStorage.removeItem(LOCAL_KEY); localStorage.removeItem(LOCAL_KEY_NIDO); } catch (e) {}
      setTimeout(() => toast(`Moved ${waiting.length} home${waiting.length === 1 ? '' : 's'} from this browser into your account.`), 500);
    }
  }
  if (!S.db) { S.ready.homes = S.ready.shops = true; return; }
  const timer = setTimeout(() => { S.slow = true; render(); }, 10000);
  S.db.collection('homes').onSnapshot((snap) => {
    clearTimeout(timer);
    S.homes.clear();
    for (const d of snap.docs) {
      const v = d.data() || {};
      S.homes.set(d.id, Array.isArray(v.rooms) ? v.rooms.slice(0, 100).filter(x => x && typeof x === 'object' && typeof x.id === 'string') : []);
    }
    S.ready.homes = true; render();
  }, () => { S.ready.homes = true; render(); });
  S.db.collection('shops').onSnapshot((snap) => readShops(snap.docs), () => { S.ready.shops = true; render(); });
  S.db.doc('settings/affiliates').get().then((d) => { S.affiliates = cleanAffiliates(d && d.exists ? d.data() : null); catalogueChanged(); render(); }).catch(() => {});
  S.db.doc('settings/structures').get().then((d) => { S.structures = cleanStructures(d && d.exists ? d.data() : null); catalogueChanged(); render(); }).catch(() => {});
  S.db.doc('settings/explore').get().then((d) => { S.explore = cleanExplore(d && d.exists ? d.data() : null); render(); }).catch(() => {});
  if (!S.local) S.db.collection('data/users/' + S.uid).onSnapshot((snap) => {
    for (const ch of snap.docChanges()) {
      if (ch.type === 'removed') S.drafts.delete(ch.doc.id);
      else if (!pending.has(ch.doc.id)) S.drafts.set(ch.doc.id, cleanHome(ch.doc.data()));
    }
    S.ready.drafts = true; render();
  }, () => { S.ready.drafts = true; render(); });
}
/* Drafts: one write at a time per room, the latest state wins. On the web each save carries the revision it started from, and one
   made from an older copy (another tab or device saved since) is refused: then nothing more is sent for that home until the person
   chooses, in the studio, between the newer home and theirs (conflicted: id -> the newer one, { rev, doc, savedByName, updatedAt }). */
const pending = new Map(), conflicted = new Map();
let onSaveConflict = null;               // the studio's: (id, newer)
function saveDraft(id, room) {
  room.updatedAt = Date.now();
  S.drafts.set(id, room);
  if (S.local) { saveLocalDrafts(); return Promise.resolve(); }
  if (conflicted.has(id)) return Promise.resolve();
  const job = { room };
  const prev = pending.get(id);
  pending.set(id, job);
  if (prev) { prev.next = job; return prev.done; }
  const run = async () => {
    let j = job;
    while (j) {
      try { await S.db.collection('data/users/' + S.uid).doc(id).set(JSON.parse(JSON.stringify(j.room))); }
      catch (e) {
        if (e && e.code === 'conflict') { trackFail('save_conflict'); conflicted.set(id, e.body || {}); if (onSaveConflict) onSaveConflict(id, e.body || {}); break; }
        if (e && e.code !== 'invalid_argument') trackFail('save_failed');
        if (e && e.code === 'invalid_argument') { S.local = true; saveLocalDrafts(); toast('Saving in this browser only: your access here is view-only.'); } else toast('Couldn’t save just now. Your changes are kept on this page; they’ll save with the next change.');
      }
      j = j.next;
    }
    pending.delete(id);
  };
  job.done = run();
  return job.done;
}
async function deleteDraft(id) {
  const r = S.drafts.get(id);
  if (r && r.published) await unpublish(id);
  S.drafts.delete(id);
  if (S.local) saveLocalDrafts(); else await S.db.collection('data/users/' + S.uid).doc(id).delete();
}
/* ---------- A piece of furniture published as a project ----------
   The piece as rooms hold it (a copy of the product, with what How it's made chose: its boards and runners), its name, what to
   know about it, its picture, and, from vendor accounts only, where to buy it made or as a kit: links out to the maker's own
   shop, never a sale in Kobo. One of each kind at most. */
const OFFER_TYPES = { made: 'Buy it made', kit: 'Buy the kit' };
function cleanPieceOffer(o) {
  if (!o || typeof o !== 'object' || !hasKey(OFFER_TYPES, o.type)) return null;
  const url = safeUrl(o.url); if (!url) return null;
  return { type: o.type, url, price: num(o.price, 0, 1e6, null), currency: hasKey(CURRENCIES, o.currency) ? o.currency : 'EUR' };
}
const cleanPieceOffers = (list) => (Array.isArray(list) ? list.slice(0, 4) : []).map(cleanPieceOffer).filter((o, i, a) => o && a.findIndex(x => x && x.type === o.type) === i);
function cleanPiece(src) {
  src = src && typeof src === 'object' ? src : {};
  const p = cleanProduct(src.p);
  return { v: 1, kind: 'piece', name: str(src.name, 60).trim() || p.name, notes: str(src.notes, 1200), p,
    cover: strIs(ASSET, src.cover) ? src.cover : null, offers: cleanPieceOffers(src.offers), updatedAt: num(src.updatedAt, 0, 1e14, 0) };
}
/* A line of Explore's list of pieces, from the server: who, and the summary its owner sent. */
function cleanPieceSummary(x) {
  if (!x || typeof x !== 'object' || !strIs(/^[\w-]{1,80}$/, x.owner) || !strIs(/^[\w-]{1,60}$/, x.id)) return null;
  const s = x.summary && typeof x.summary === 'object' ? x.summary : {};
  return { owner: x.owner, id: x.id, ownerName: str(x.ownerName, 60), name: str(s.name, 60, 'Piece'), cover: strIs(ASSET, s.cover) ? s.cover : null,
    w: num(s.w, 0.05, 5, 0.6), d: num(s.d, 0.05, 5, 0.4), h: num(s.h, 0.05, 5, 0.8), rating: cleanRating(x.rating), updatedAt: num(x.updatedAt, 0, 1e14, 0),
    house: x.house === true, saves: saveCount(x.saves),       // Kobo's own; how many people saved it (the server's counts, like ratings)
    // the products it's made from (a whole KALLAX), by their catalogue refs: a product's guide lists what's made with it
    uses: (Array.isArray(s.uses) ? s.uses.slice(0, 8) : []).filter(u => u && typeof u.ref === 'string' && /^(shop|basic):[\w:-]{1,130}$/.test(u.ref)).map(u => ({ ref: u.ref, whole: u.whole === true })),
    offers: (Array.isArray(s.offers) ? s.offers.slice(0, 20) : []).filter((o, i, a) => o && hasKey(OFFER_TYPES, o.type) && a.findIndex(x => x && x.type === o.type) === i).slice(0, 2)
      .map(o => ({ type: o.type, price: num(o.price, 0, 1e6, null), currency: hasKey(CURRENCIES, o.currency) ? o.currency : 'EUR' })) };
}
/* How many people saved a project, as the server counts them. */
const saveCount = (n) => (Number.isInteger(n) && n > 0 && n <= 1e7 ? n : 0);
/* A project's ratings added up, as the server lists them: how many people, and their stars together. */
const cleanRating = (r) => {
  const count = r && typeof r === 'object' && Number.isInteger(r.count) && r.count > 0 && r.count <= 1e6 ? r.count : 0;
  const sum = count && Number.isInteger(r.sum) && r.sum >= count && r.sum <= 5 * count ? r.sum : 0;
  return sum ? { sum, count } : { sum: 0, count: 0 };
};

/* ---------- Explore's hero and ads (the setting explore: everyone reads it, admins write it) ----------
   Seasons: a title and a line for the hero, the days it shows (from and to, both included; either can be open) and the projects it
   features (homes and pieces, by owner and id; ones no longer published are skipped when it's drawn). Ads: blocks in Explore's
   gallery, each with who pays for it (always shown, with Sponsored), a title, a line, a picture and an https link, between two days.
   No ad network and nothing that tracks: an ad is a picture and a link. */
const DAY = /^\d{4}-\d{2}-\d{2}$/, SLOT_ID = /^[\w-]{1,40}$/;
const dayOf = (v) => (typeof v === 'string' && DAY.test(v) ? v : '');
function cleanPick(x) {
  if (!x || typeof x !== 'object' || (x.kind !== 'home' && x.kind !== 'piece') || !strIs(/^[\w-]{1,80}$/, x.owner) || !strIs(/^[\w-]{1,60}$/, x.id)) return null;
  return { kind: x.kind, owner: x.owner, id: x.id };
}
function cleanExplore(src) {
  src = src && typeof src === 'object' ? src : {};
  const list = (v) => (Array.isArray(v) ? v.slice(0, 40) : []).filter(x => x && typeof x === 'object');
  const seasons = list(src.seasons).map((s, i) => ({ id: strIs(SLOT_ID, s.id) ? s.id : `season-${i + 1}`, title: str(s.title, 60).trim(), text: str(s.text, 200).trim(),
    from: dayOf(s.from), to: dayOf(s.to),
    picks: (Array.isArray(s.picks) ? s.picks.slice(0, 40) : []).map(cleanPick).filter((p, j, a) => p && a.findIndex(q => q && q.kind === p.kind && q.owner === p.owner && q.id === p.id) === j).slice(0, 8) }))
    .filter(s => s.title);
  const ads = list(src.ads).map((a, i) => { const url = safeUrl(a.url); return { id: strIs(SLOT_ID, a.id) ? a.id : `ad-${i + 1}`, sponsor: str(a.sponsor, 60).trim(), title: str(a.title, 60).trim(),
    text: str(a.text, 140).trim(), image: strIs(ASSET, a.image) ? a.image : null, url: url && /^https:\/\//i.test(url) ? url : null, from: dayOf(a.from), to: dayOf(a.to) }; })
    .filter(a => a.sponsor && a.title && a.url);
  return { seasons, ads };
}
/* Today as YYYY-MM-DD, on this device's calendar; whether a season or an ad shows on it. */
const todayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const onToday = (x, t = todayKey()) => (!x.from || x.from <= t) && (!x.to || t <= x.to);
/* ---------- Lists (on the web): projects someone saved ----------
   A list is its name, a note and its items: published homes and pieces (kind, owner, id), newest first, each once, and when each
   was added. Private to its owner until they share it with a link, which opens it read-only. */
const LIST_ITEMS = 500, LINK_TOKEN = /^[\w-]{20,100}$/;
function cleanList(src) {
  src = src && typeof src === 'object' ? src : {};
  const items = (Array.isArray(src.items) ? src.items.slice(0, LIST_ITEMS + 100) : []).map(x => { const p = cleanPick(x); return p && { ...p, at: num(x.at, 0, 1e14, 0) }; })
    .filter((p, i, a) => p && a.findIndex(q => q && q.kind === p.kind && q.owner === p.owner && q.id === p.id) === i).slice(0, LIST_ITEMS);
  return { v: 1, name: str(src.name, 60).trim() || 'My list', note: str(src.note, 300).trim(), items, updatedAt: num(src.updatedAt, 0, 1e14, 0) };
}
async function saveExplore(x) {
  const doc = cleanExplore(x);
  await S.db.doc('settings/explore').set(JSON.parse(JSON.stringify(doc)));
  S.explore = doc;
}

async function publish(id, room, coverBlob) {
  if (S.local || !S.db) throw new Error('local');
  let cover = room.cover;
  if (coverBlob && S.assets) {
    try { const up = await S.assets.upload(coverBlob, { type: 'image/jpeg' }); cover = up.id; } catch (e) { /* keep the old picture */ }
  }
  const { recent, looks, look, ...shown } = room;    // what the owner picked lately, and the other looks, stay in their draft
  if (Array.isArray(shown.rooms)) shown.rooms = shown.rooms.map(r => ({ ...r, items: r.items.filter(i => i.p.kind !== SPACE_KIND) }));   // and the spaces they measured
  const pub = JSON.parse(JSON.stringify({ ...shown, cover, published: true, updatedAt: Date.now() }));
  await S.db.doc(`homes/${S.uid}/rooms/${id}`).set(pub);
  const list = (S.homes.get(S.uid) || []).filter(x => x.id !== id).map(({ owner, ...x }) => x);
  list.unshift(roomSummary(cleanHome(pub), id));
  await S.db.doc(`homes/${S.uid}`).set({ rooms: list.slice(0, 100) });
  room.cover = cover; room.published = true;
  await saveDraft(id, room);
}
async function unpublish(id, owner = S.uid) {
  await S.db.doc(`homes/${owner}/rooms/${id}`).delete();
  const list = (S.homes.get(owner) || []).filter(x => x.id !== id).map(({ owner: o, ...x }) => x);
  await S.db.doc(`homes/${owner}`).set({ rooms: list });
  if (owner === S.uid) { const r = S.drafts.get(id); if (r) { r.published = false; await saveDraft(id, r); } }
}
async function fetchPublished(owner, id) {
  const snap = await S.db.doc(`homes/${owner}/rooms/${id}`).get();
  return snap.exists ? cleanHome(snap.data()) : null;
}
async function profilesFor(ids) {
  if (!S.user || !ids.length) return {};
  try { const ps = await S.user.profiles(ids); Object.assign(S.profiles, ps); return ps; } catch (e) { return {}; }
}
/* glTF binary (.glb) to a self-contained .gltf JSON text, which the asset store accepts. */
async function glbToGltfText(buf) {
  const dv = new DataView(buf);
  if (dv.byteLength < 20 || dv.getUint32(0, true) !== 0x46546C67) throw new Error('not-glb');
  let off = 12, json = null, bin = null;
  while (off + 8 <= dv.byteLength) {
    const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true), chunk = buf.slice(off + 8, off + 8 + len);
    if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder().decode(chunk)); else if (type === 0x004E4942) bin = chunk;
    off += 8 + len;
  }
  if (!json) throw new Error('not-glb');
  if (bin && json.buffers && json.buffers[0]) {
    const bytes = new Uint8Array(bin); let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    json.buffers[0].uri = 'data:application/octet-stream;base64,' + btoa(s);
  }
  return JSON.stringify(json);
}
function selfContainedGltf(text) {
  const j = JSON.parse(text);
  const ext = [...(j.buffers || []), ...(j.images || [])].some(b => b.uri && !b.uri.startsWith('data:'));
  if (ext) throw new Error('external');
  return text;
}
