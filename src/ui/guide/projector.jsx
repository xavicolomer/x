/* =====================================================================
   Project a wall: two pictures to show on the real wall with a projector.
   - The guide: white lines on black. The wall's edges, its doors and windows, the skirting and the rail, each frame's moulding
     with its mitres, size and place, the wall's middle and a 10 cm grid. Lined up on the real wall, it shows where things go.
   - The result: the wall as planned, drawn flat and evenly lit (renderWallParts in engine.js), to see it there before buying.
   The picture is the patch of light the projector throws on the wall, measured with a tape where the projector stands: its
   width, its height, and where its bottom left corner falls (from the wall's left corner, and up from the floor). Drawing exactly
   that part of the wall over the whole screen makes it true size, whatever the projector and however far back it stands. When
   the light is smaller than the wall, it's dragged on the wall's map to the part to see, and the projector moved to match.
   In full screen the keys move, size and turn the picture for the last few millimetres.
   The full screen is live, in modes (the owner, 6 December 2026: "Lets create modes but initially the spotlight"):
   - Spotlight, the first: only a patch of the picture is lit, the rest black, so the real wall shows round it as it is today.
     Dragging moves the patch, never the picture, which stays on the wall where the projector puts it; the wheel sizes it.
   - Line up: the whole picture lit, and dragging moves it onto the wall's corners, as the arrow keys do a pixel at a time.
   - Measure: the screen white, to measure the light with a tape.
   A bar over it (shown while the pointer moves, gone a few seconds after) picks the wall, the light's size and place, the mode,
   and the guide or the result; each change draws the pictures again at once.
   GuideHost (assembly.jsx) draws PjView while `pj` is set; the drawing of the pictures is plain canvas, as it always was.
   ===================================================================== */
const PJ_KEY = 'kobo-projector-v2';
const PJ_PIXELS = 1920, PJ_KEEP = 40, PJ_ON_WALL = 0.1;   // the picture's long side in pixels; walls whose light's place is kept; metres of light kept on the wall
const PJ_MODES = { spot: 'Spotlight', line: 'Line up', measure: 'Measure' };   // the full screen's modes, in the order M goes through them
const PJ_SPOT = 0.6, PJ_BAR_MS = 3000;   // the spotlight's width on the wall to start with (m); how long the bar stays once the pointer stops (ms)
let pj = null, pjBump = () => {}, pjKeysTimer = 0, pjBarTimer = 0, pjFrame = 0;
const pjEls = { view: null, stage: null, fc: null, root: null, bar: null };   // the canvases, the view's root and the full screen's bar, set by PjView

/* The light's size (metres), whether it was measured, and where it fell on each wall it lit (by room and wall), on this device. */
function pjSettings() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(PJ_KEY) || 'null'); } catch (er) { s = null; }
  s = s && typeof s === 'object' ? s : {};
  const at = Object.create(null);
  if (s.at && typeof s.at === 'object') for (const [k, p] of Object.entries(s.at).slice(-PJ_KEEP)) {
    if (Array.isArray(p) && p.length === 2 && p.every(x => typeof x === 'number' && Number.isFinite(x))) at[k] = [p[0], p[1]];
  }
  return { pw: clamp(+s.pw || 2, 0.2, 10), ph: clamp(+s.ph || 1.125, 0.2, 10), measured: s.measured === true, at,
    mode: s.mode === 'line' ? 'line' : 'spot', spot: clamp(+s.spot || PJ_SPOT, 0.1, 3) };   // the full screen's last mode (never Measure) and the spotlight's width
}
function pjKeep(s) { try { localStorage.setItem(PJ_KEY, JSON.stringify(s)); } catch (er) { /* storage blocked: kept for this visit */ } }

/* The part of the wall the light covers, its bottom left corner at `at`, and the picture's pixels: the light's shape, its long
   side PJ_PIXELS. */
function pjPlan(s, at) {
  const k = PJ_PIXELS / Math.max(s.pw, s.ph);
  return { t: { u0: at[0], u1: at[0] + s.pw, v0: at[1], v1: at[1] + s.ph }, px: Math.max(1, Math.round(s.pw * k)), py: Math.max(1, Math.round(s.ph * k)) };
}
/* Some of the light stays on the wall: a picture of the floor or the ceiling helps nobody. */
function pjClamp(u, v, s, w) {
  return [clamp(u, PJ_ON_WALL - s.pw, w.len - PJ_ON_WALL), clamp(v, PJ_ON_WALL - s.ph, w.h - PJ_ON_WALL)];
}
/* A wall lit for the first time: the light in its middle. */
const pjCentre = (s, w) => pjClamp(Math.round((w.len - s.pw) * 50) / 100, Math.round((w.h - s.ph) * 50) / 100, s, w);
/* Where a dragged or typed light settles: (u, v) is its bottom left corner, in metres from the wall's left corner and up from
   the floor; s is the light (pw × ph) and w the wall (len, h, frames, ops).
   TODO: what it snaps to is a choice. This rounds to whole centimetres. It could also catch the wall's corner, the floor or the
   ceiling when an edge comes within a few centimetres, or centre the light on a frame it's dropped near. */
function pjSnap(u, v, s, w) {
  return [Math.round(u * 100) / 100, Math.round(v * 100) / 100];
}

/* ---------- The pictures ---------- */
function pjGuide() {
  const P = pj.plan, w = pj.w, t = P.t;
  const c = document.createElement('canvas'); c.width = P.px; c.height = P.py;
  const g = c.getContext('2d'), ppm = P.px / (t.u1 - t.u0), ppv = P.py / (t.v1 - t.v0);   // pixels a metre across and up: the same but for rounding
  const X = (u) => (u - t.u0) * ppm, Y = (v) => (t.v1 - v) * ppv, lw = (m) => Math.max(1, m * ppm);
  const WHITE = '#fff', SOFT = 'rgba(255,255,255,.6)', MID = '#5ad1ff';
  const pen = (color, width, dash) => { g.strokeStyle = color; g.lineWidth = lw(width); g.setLineDash(dash ? dash.map(d => d * ppm) : []); };
  const line = (pts, color, width, dash) => {
    g.beginPath(); pts.forEach(([u, v], i) => (i ? g.lineTo(X(u), Y(v)) : g.moveTo(X(u), Y(v))));
    pen(color, width, dash); g.stroke();
  };
  const rect = (u0, u1, v0, v1, color, width, dash) => line([[u0, v0], [u1, v0], [u1, v1], [u0, v1], [u0, v0]], color, width, dash);
  const cross = (u, v, arm, color, width) => { line([[u - arm, v], [u + arm, v]], color, width); line([[u, v - arm], [u, v + arm]], color, width); };
  const text = (s, u, v, size, color, align = 'center', base = 'middle') => {
    g.font = `700 ${Math.max(11, Math.round(size * ppm))}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    g.fillStyle = color; g.textAlign = align; g.textBaseline = base; g.fillText(s, X(u), Y(v));
  };
  const arch = (u0, u1, v0, v1, ry) => {        // archShape (finish.js) on the canvas: y runs down, so the top half goes anticlockwise
    const rx = (u1 - u0) / 2;
    g.moveTo(X(u0), Y(v0)); g.lineTo(X(u1), Y(v0)); g.lineTo(X(u1), Y(v1 - ry));
    g.ellipse(X(u0 + rx), Y(v1 - ry), rx * ppm, ry * ppv, 0, 0, Math.PI, true); g.closePath();
  };
  g.fillStyle = '#000'; g.fillRect(0, 0, P.px, P.py);
  // the grid, on the wall only: every 10 cm, stronger and numbered every 50 cm along the floor and up the left end; in imperial
  // every 3 inches, stronger and numbered every foot
  const gs = imperial() ? 3 * INCH : 0.1, gk = imperial() ? 4 : 5, gn = (i) => (imperial() ? `${i / gk}′` : `${i * 10}`);
  g.save(); g.beginPath(); g.rect(X(0), Y(w.h), w.len * ppm, w.h * ppv); g.clip();
  for (let i = 1; i * gs < w.len - 1e-6; i++) line([[i * gs, 0], [i * gs, w.h]], i % gk ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.32)', i % gk ? 0.001 : 0.0018);
  for (let i = 1; i * gs < w.h - 1e-6; i++) line([[0, i * gs], [w.len, i * gs]], i % gk ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.32)', i % gk ? 0.001 : 0.0018);
  for (let i = gk; i * gs < w.len - 0.08; i += gk) text(gn(i), i * gs + 0.006, 0.09, 0.018, SOFT, 'left', 'bottom');
  for (let i = gk; i * gs < w.h - 0.05; i += gk) text(gn(i), 0.012, i * gs + 0.006, 0.018, SOFT, 'left', 'bottom');
  g.restore();
  // the skirting's top, and the rail or the line where a split wall's two parts meet
  line([[0, 0.07], [w.len, 0.07]], SOFT, 0.0015);
  const cfg = w.cfg;
  if (cfg && cfg.layout === 'split') {
    const y = Math.min(cfg.split, w.h), f = cfg.rail ? (cfg.railStyle === 'straight' ? (cfg.railM ? cfg.railM.face : 0.045) : 0.03) : 0;
    if (f) { line([[0, y - f / 2], [w.len, y - f / 2]], WHITE, 0.003); line([[0, y + f / 2], [w.len, y + f / 2]], WHITE, 0.003); }
    else line([[0, y], [w.len, y]], WHITE, 0.003, [0.03, 0.015]);
    text(`${cfg.rail ? 'Rail' : 'Paint line'}, ${uLen(y)} up`, 0.06, y + f / 2 + 0.012, 0.022, WHITE, 'left', 'bottom');
  }
  // doors and windows: dark, so the projector doesn't shine through them
  for (const o of w.ops) {
    g.fillStyle = '#000'; g.fillRect(X(o.u0), Y(o.v1), (o.u1 - o.u0) * ppm, (o.v1 - o.v0) * ppv);
    rect(o.u0, o.u1, o.v0, o.v1, WHITE, 0.004);
    text(o.kind === 'window' ? 'Window' : 'Door', (o.u0 + o.u1) / 2, (o.v0 + o.v1) / 2, 0.03, SOFT);
  }
  for (const o of w.rads) { rect(o.u0, o.u1, o.v0, o.v1, SOFT, 0.002, [0.02, 0.012]); text('Radiator', (o.u0 + o.u1) / 2, (o.v0 + o.v1) / 2, 0.022, SOFT); }
  // the frames: a moulding's two edges and its mitres (finishGroup: the frame's rectangle is the moulding's centre line)
  for (const fr of w.frames) {
    const mw = frameMould(fr) ? fr.moulding.face : 0.035, moulded = fr.style === 'mould' || fr.style === 'arch', e = moulded ? mw / 2 : 0;
    const u0 = fr.u, u1 = fr.u + fr.w, v0 = fr.v, v1 = fr.v + fr.h, ry = Math.min(fr.w / 2, fr.h * 0.45);
    if (fr.style === 'mould') {
      rect(u0 - e, u1 + e, v0 - e, v1 + e, WHITE, 0.003); rect(u0 + e, u1 - e, v0 + e, v1 - e, WHITE, 0.003);
      for (const [a, b, sx, sy] of [[u0, v0, -1, -1], [u1, v0, 1, -1], [u1, v1, 1, 1], [u0, v1, -1, 1]]) line([[a + sx * e, b + sy * e], [a - sx * e, b - sy * e]], WHITE, 0.002);
    } else if (fr.style === 'arch') {
      g.beginPath(); arch(u0 - e, u1 + e, v0 - e, v1 + e, ry + e); arch(u0 + e, u1 - e, v0 + e, v1 - e, Math.max(0.01, ry - e)); pen(WHITE, 0.003); g.stroke();
      for (const [a, sx] of [[u0, -1], [u1, 1]]) line([[a + sx * e, v0 - e], [a - sx * e, v0 + e]], WHITE, 0.002);
    } else if (fr.style === 'soft') {
      g.beginPath(); g.roundRect(X(u0), Y(v1), fr.w * ppm, fr.h * ppv, Math.min(0.05, fr.w / 2) * ppm); pen(WHITE, 0.003); g.stroke();
    } else { g.beginPath(); arch(u0, u1, v0, v1, ry); pen(WHITE, 0.003); g.stroke(); }
    // its middle, its outside size, and where its outside bottom left corner goes
    const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, arm = Math.min(0.03, fr.w / 4, fr.h / 4), ts = clamp(Math.min(fr.w, fr.h) * 0.07, 0.014, 0.026);
    cross(cu, cv, arm, SOFT, 0.0015);
    text(uDims(fr.w + 2 * e, fr.h + 2 * e), cu, cv - arm - ts * 0.4, ts, WHITE, 'center', 'top');
    text(`${uLen(u0 - e)} from the left, ${uLen(v0 - e)} up`, cu, cv - arm - ts * 1.8, ts * 0.8, SOFT, 'center', 'top');
  }
  // the wall's middle, and its edges
  line([[w.len / 2, 0], [w.len / 2, w.h]], MID, 0.002, [0.04, 0.02]);
  line([[0, w.h / 2], [w.len, w.h / 2]], MID, 0.002, [0.04, 0.02]);
  text('Middle', w.len / 2 + 0.012, w.h - 0.03, 0.02, MID, 'left', 'top');
  rect(0, w.len, 0, w.h, WHITE, 0.005);
  return c;
}
/* The result: dark off the wall and over its doors and windows. */
function pjMask(c, w, t) {
  const g = c.getContext('2d'), ppm = c.width / (t.u1 - t.u0), ppv = c.height / (t.v1 - t.v0), X = (u) => (u - t.u0) * ppm, Y = (v) => (t.v1 - v) * ppv;
  g.fillStyle = '#000';
  g.beginPath(); g.rect(0, 0, c.width, c.height); g.rect(X(0), Y(w.h), w.len * ppm, w.h * ppv); g.fill('evenodd');
  for (const o of w.ops) g.fillRect(X(o.u0), Y(o.v1), (o.u1 - o.u0) * ppm, (o.v1 - o.v0) * ppv);
  return c;
}
function pjImage(what = pj.show) {
  const P = pj.plan;
  if (what === 'guide') return pj.guide || (pj.guide = pjGuide());
  return pj.result || (pj.result = pjMask(renderWallParts(pj.r, pj.wid, [P.t], P.px, P.py)[0], pj.w, P.t));
}

/* ---------- Opening, closing and changing ---------- */
function openProjector(r, wid) {
  if (!r || !WALL_IDS.includes(wid)) return;
  const w = wallPlan(r, wid), s = pjSettings(), key = `${r.id}:${wid}`, was = s.at[key];
  const at = was ? pjClamp(was[0], was[1], s, w) : pjCentre(s, w);
  const lens = Object.fromEntries(WALL_IDS.map(id => [id, id === wid ? w.len : wallPlan(r, id).len]));   // for the bar's wall picker
  pj = { r, wid, w, s, key, at, lens, plan: pjPlan(s, at), show: 'guide', guide: null, result: null, align: { dx: 0, dy: 0, s: 1, r: 0 }, full: false,
    mode: s.mode, spot: null, drag: null, M: null, keysOff: true, barOff: true };
  render();
}
/* Another wall of the room, from the full screen's bar: the projector is turned to it, so the lining up starts over. The light
   falls where it last fell on that wall, else in its middle. */
function pjWall(wid) {
  if (!pj || !WALL_IDS.includes(wid) || wid === pj.wid) return;
  const w = wallPlan(pj.r, wid), key = `${pj.r.id}:${wid}`, was = pj.s.at[key];
  Object.assign(pj, { wid, w, key, at: was ? pjClamp(was[0], was[1], pj.s, w) : pjCentre(pj.s, w), align: { dx: 0, dy: 0, s: 1, r: 0 }, spot: null });
  pjSave(); pjRefresh();
}
/* What the full screen does. Spotlight and Line up are remembered on this device; Measure is for a moment. */
function pjMode(m) {
  if (!pj || !PJ_MODES[m] || m === pj.mode) return;
  pj.mode = m; pj.drag = null;
  if (m !== 'measure') { pj.s.mode = m; pjKeep(pj.s); }
  pjBump(); pjKeysShow();
}
function pjSpotSize(m) {
  pj.s.spot = clamp(m, 0.1, 3); pjKeep(pj.s); pjBump();
}
function closeProjector() {
  if (!pj) return;
  clearTimeout(pjKeysTimer);
  pj = null;
  render();
}
function pjSave() {
  delete pj.s.at[pj.key]; pj.s.at[pj.key] = pj.at.slice();          // the wall lit last goes last, so the oldest drop off first
  const ks = Object.keys(pj.s.at);
  for (const k of ks.slice(0, Math.max(0, ks.length - PJ_KEEP))) delete pj.s.at[k];
  pjKeep(pj.s);
}
function pjRefresh() {
  pj.plan = pjPlan(pj.s, pj.at); pj.guide = null; pj.result = null;
  pjBump();
}
/* The light measured again: a new size, so the fine lining up starts over. Its bottom left corner stays where it was. */
function pjSize(ch) {
  const pw = clamp(ch.pw ?? pj.s.pw, 0.2, 10), ph = clamp(ch.ph ?? pj.s.ph, 0.2, 10);
  if (pj.s.measured && pw === pj.s.pw && ph === pj.s.ph) return;        // a field left as it was: the lining up stays
  pj.s.pw = pw; pj.s.ph = ph; pj.s.measured = true;
  pj.at = pjClamp(pj.at[0], pj.at[1], pj.s, pj.w);
  pj.align = { dx: 0, dy: 0, s: 1, r: 0 };
  pjSave(); pjRefresh();
}
/* The light moved on the wall: the projector moves with it, still as far back and as square, so only the nudges start over. */
function pjPlace(u, v) {
  const [su, sv] = pjSnap(u, v, pj.s, pj.w), at = pjClamp(su, sv, pj.s, pj.w);
  if (at[0] === pj.at[0] && at[1] === pj.at[1]) return;                // a field left as it was: the lining up stays
  pj.at = at;
  pj.align.dx = 0; pj.align.dy = 0;
  pjSave(); pjRefresh();
}
function pjShow(which) {
  pj.show = which === 'result' ? 'result' : 'guide';
  pjBump();
  if (pj.full) pjKeysShow();
}

/* ---------- The picture on the stage ---------- */
/* The picture, fitted to the stage with room for the buttons over it. */
function pjDrawView() {
  const cv = pjEls.view, st = pjEls.stage; if (!pj || !cv || !st) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1), W = st.clientWidth, H = st.clientHeight;
  if (!W || !H) return;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const g = cv.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
  const img = pjImage(); if (!img) return;
  const top = 60, bot = 16, side = 16, k = Math.min((W - 2 * side) / img.width, (H - top - bot) / img.height);
  if (k <= 0) return;
  const w = img.width * k, h = img.height * k, x = (W - w) / 2, y = top + (H - top - bot - h) / 2;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, x * dpr, y * dpr, w * dpr, h * dpr);
  g.strokeStyle = '#3a3a3a'; g.lineWidth = dpr; g.strokeRect(x * dpr - dpr / 2, y * dpr - dpr / 2, w * dpr + dpr, h * dpr + dpr);
}

/* ---------- Full screen, for the projector ---------- */
function pjFull(on, measure) {
  if (on) {
    pj.mode = measure ? 'measure' : pj.s.mode;
    if (pj.mode !== 'measure' && !pjImage()) return;
    pj.full = true; pj.keysOff = false; pj.drag = null;
    pjBump(); pjKeysShow(); pjBarShow();
    return;
  }
  const back = pj.mode === 'measure' ? 'measure' : 'full';
  pj.full = false; pj.mode = pj.s.mode; pj.drag = null; pj.barOff = true;
  clearTimeout(pjBarTimer);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  pjBump();
  requestAnimationFrame(() => { const b = pjEls.root && pjEls.root.querySelector(`[data-pj="${back}"]`); if (b) b.focus(); });
}
/* The whole screen is the light measured on the wall, so the picture fills it: stretched a hair if the light's shape was measured
   a little off, which is what puts every centimetre in its place. */
function pjDrawFull() {
  const cv = pjEls.fc; if (!pj || !cv) return;
  const dpr = window.devicePixelRatio || 1, W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr);
  if (!W || !H) return;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (pj.mode === 'measure') { pjDrawMeasure(g, W, H); return; }
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const img = pjImage(); if (!img) return;
  const a = pj.align;
  g.translate(W / 2 + a.dx * dpr, H / 2 + a.dy * dpr); g.rotate(a.r * Math.PI / 180); g.scale(W / img.width * a.s, H / img.height * a.s);
  g.translate(-img.width / 2, -img.height / 2);
  pj.M = g.getTransform();                 // the picture's pixels to the screen's, to find the wall under the pointer
  g.imageSmoothingQuality = 'high';
  if (pj.mode !== 'spot') { g.drawImage(img, 0, 0); return; }
  const t = pj.plan.t, ku = img.width / (t.u1 - t.u0), kv = img.height / (t.v1 - t.v0), [su, sv] = pjSpotAt();
  pjSpotDraw(g, img, (su - t.u0) * ku, (t.v1 - sv) * kv, pj.s.spot / 2 * ku, pj.s.spot / 2 * kv);
}
/* Where the spotlight is, in wall metres: where it was last put, kept inside the light; the light's middle to start with. */
function pjSpotAt() {
  const t = pj.plan.t, p = pj.spot || [(t.u0 + t.u1) / 2, (t.v0 + t.v1) / 2];
  return (pj.spot = [clamp(p[0], t.u0, t.u1), clamp(p[1], t.v0, t.v1)]);
}
/* The spotlight: the picture only inside it, its edge fading to black, so the real wall shows round it as it is today. g draws in
   the picture's pixels; (x, y) is the spotlight's middle there, rx and ry half its width and height (the same on the wall, but
   for rounding).
   TODO(owner): its shape is a choice. This is a round light whose outer tenth fades. It could take the light's own shape (a
   rectangle, which shows a frame or a panel whole), or keep a hard edge, which lines up better but looks less like a lamp. */
function pjSpotDraw(g, img, x, y, rx, ry) {
  g.save();
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.clip();
  g.drawImage(img, 0, 0);
  g.translate(x, y); g.scale(1, ry / rx);
  const fade = g.createRadialGradient(0, 0, rx * 0.9, 0, 0, rx);
  fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, '#000');
  g.fillStyle = fade; g.fillRect(-rx, -rx, 2 * rx, 2 * rx);
  g.restore();
}
const pjDrawSoon = () => { if (!pjFrame) pjFrame = requestAnimationFrame(() => { pjFrame = 0; pjDrawFull(); }); };

/* A pointer on the full screen, in wall metres: through the picture's pixels, undoing the nudges. */
function pjWallAt(e) {
  const cv = pjEls.fc, img = pjImage(); if (!cv || !pj.M || !img) return null;
  const b = cv.getBoundingClientRect(); if (!b.width || !b.height) return null;
  const p = pj.M.inverse().transformPoint(new DOMPoint((e.clientX - b.left) * cv.width / b.width, (e.clientY - b.top) * cv.height / b.height));
  const t = pj.plan.t;
  return [t.u0 + p.x / img.width * (t.u1 - t.u0), t.v1 - p.y / img.height * (t.v1 - t.v0)];
}
/* Dragging on the full screen: in Spotlight the light's patch follows the pointer and the picture stays put; in Line up the picture
   follows it, onto the wall's corners. A tap without a drag puts the spotlight there and brings the bar back (a finger has no
   hover to show it). */
function pjDown(e) {
  if (!pj || !pj.full || !e.isPrimary || e.button > 0 || pj.mode === 'measure') return;
  e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
  pj.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false };
}
function pjMove(e) {
  if (!pj || !pj.full) return;
  const d = pj.drag;
  if (!d) { if (e.pointerType === 'mouse') pjBarShow(); return; }
  if (e.pointerId !== d.id) return;
  if (!d.moved && Math.abs(e.clientX - d.x0) + Math.abs(e.clientY - d.y0) < 4) return;   // a press, not yet a drag
  if (!d.moved) { d.moved = true; pjBarHide(true); }
  if (pj.mode === 'spot') { const at = pjWallAt(e); if (at) pj.spot = at; }
  else { pj.align.dx += e.clientX - d.x; pj.align.dy += e.clientY - d.y; }
  d.x = e.clientX; d.y = e.clientY;
  pjDrawSoon();
}
function pjUp(e) {
  const d = pj && pj.drag; if (!d || e.pointerId !== d.id) return;
  pj.drag = null;
  if (d.moved || e.type === 'pointercancel') return;
  if (pj.mode === 'spot') { const at = pjWallAt(e); if (at) { pj.spot = at; pjDrawSoon(); } }
  pjBarShow();
}
/* The wheel sizes the spotlight: by how far it turned, so a mouse's notch is about a sixth and a trackpad's glide is smooth. */
function pjWheel(e) {
  if (!pj || !pj.full || pj.mode !== 'spot' || !e.deltaY) return;
  const dy = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);    // lines and pages as pixels
  pjSpotSize(pj.s.spot * Math.exp(-clamp(dy, -300, 300) * 0.0015));
}
/* The bar over the full screen: shown while the pointer moves and gone a few seconds after it stops, since it lights the wall too;
   kept while the pointer is over it or one of its fields is being typed in, and put away (its field taken) when a drag starts. */
function pjBarShow() {
  if (!pj || !pj.full) return;
  clearTimeout(pjBarTimer);
  if (pj.barOff) { pj.barOff = false; pjBump(); }
  pjBarTimer = setTimeout(() => pjBarHide(false), PJ_BAR_MS);
}
function pjBarHide(now) {
  clearTimeout(pjBarTimer);
  if (!pj || pj.barOff) return;
  const bar = pjEls.bar, inside = bar && bar.contains(document.activeElement);
  if (!now && bar && (inside || bar.matches(':hover'))) { pjBarTimer = setTimeout(() => pjBarHide(false), PJ_BAR_MS); return; }
  if (inside) document.activeElement.blur();
  pj.barOff = true; pjBump();
}
/* For measuring: the screen all white, so the light's edges are sharp on the wall, its middle crossed and its bottom left corner
   marked, with what to measure. */
function pjDrawMeasure(g, W, H) {
  const m = Math.min(W, H), arm = m * 0.04, fs = Math.round(m * 0.032);
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#000'; g.lineWidth = Math.max(2, m * 0.003);
  g.beginPath(); g.moveTo(W / 2 - arm, H / 2); g.lineTo(W / 2 + arm, H / 2); g.moveTo(W / 2, H / 2 - arm); g.lineTo(W / 2, H / 2 + arm); g.stroke();
  g.beginPath(); g.arc(0, H, arm * 2, -Math.PI / 2, 0); g.stroke();
  g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'top';
  g.font = `700 ${fs}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ['Measure this light with a tape: its width and its height,', 'and where its bottom left corner is: from the wall’s left corner,', 'and up from the floor. Esc goes back.']
    .forEach((s, i) => g.fillText(s, W / 2, H / 2 + arm * 1.6 + i * fs * 1.35));
}
/* The keys, shown for a few seconds over the picture (never over the light being measured). */
function pjKeysShow() {
  clearTimeout(pjKeysTimer);
  if (!pj) return;
  pj.keysOff = pj.mode === 'measure';
  pjBump();
  if (!pj.keysOff) pjKeysTimer = setTimeout(() => { if (pj) { pj.keysOff = true; pjBump(); } }, 6000);
}
function pjFullKey(e) {
  const k = e.key;
  if (k === 'Escape') { pjFull(false); return true; }
  if (k === 'm' || k === 'M') { const ms = Object.keys(PJ_MODES); pjMode(ms[(ms.indexOf(pj.mode) + 1) % ms.length]); return true; }
  if (pj.mode === 'measure') return false;
  const a = pj.align, step = e.shiftKey ? 10 : 1;
  if (k === 'ArrowLeft') a.dx -= step; else if (k === 'ArrowRight') a.dx += step;
  else if (k === 'ArrowUp') a.dy -= step; else if (k === 'ArrowDown') a.dy += step;
  else if (k === '+' || k === '=') a.s *= 1.003; else if (k === '-' || k === '_') a.s /= 1.003;
  else if (k === ']') a.r += 0.1; else if (k === '[') a.r -= 0.1;
  else if (k === '0') Object.assign(a, { dx: 0, dy: 0, s: 1, r: 0 });
  else if (k === 'g' || k === 'G') { pjShow(pj.show === 'guide' ? 'result' : 'guide'); return true; }
  else if (k === 'h' || k === 'H' || k === '?') { pjKeysShow(); return true; }
  else return false;
  pjDrawFull();
  return true;
}

/* ---------- Saving the pictures ---------- */
async function pjDownload() {
  if (!S.downloads) { toast('Downloading files isn’t available here.'); return; }
  const room = (pj.r.name || 'room').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'room';
  try {
    for (const what of ['guide', 'result']) {
      const blob = await new Promise((res) => pjImage(what).toBlob(res, 'image/png'));
      await S.downloads.save({ filename: `${room}-${pj.wid}-wall-${what}.png`, data: blob });
    }
    toast('Downloaded the guide and the result.');
  } catch (er) { toast('The pictures couldn’t be downloaded.'); }
}

/* ---------- The screens ---------- */
/* A length typed in the panel: taken when it's left or Enter is pressed (the pictures are made again then, not on every key). */
function PjLen({ label, value, onCommit, ga, min, max, size, sx }) {
  const shown = lenValue(value), [v, setV] = useState(shown);
  useEffect(() => { setV(shown); }, [shown]);
  const commit = () => { const m = readLen(v); if (v !== '' && Number.isFinite(m)) onCommit(m); else setV(shown); };
  return (
    <TextField label={label} value={v} size={size} sx={sx} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }}
      title={imperial() ? catLenHint : undefined}
      slotProps={{ htmlInput: imperial() ? { inputMode: 'text', autoComplete: 'off', spellCheck: false, 'data-pjf': ga } : { inputMode: 'decimal', type: 'number', min, max, step: 1, 'data-pjf': ga },
        input: imperial() ? undefined : { endAdornment: <InputAdornment position="end">cm</InputAdornment> } }} />
  );
}
const PjSec = ({ title, children }) => <Stack spacing={3}>{title && <Typography variant="subtitle2" component="h3" sx={{ color: 'text.secondary' }}>{title}</Typography>}{children}</Stack>;
const PjNote = ({ children }) => <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0 }}>{children}</Typography>;
/* The panel: the light on the wall, where it falls (with the wall's map, where the light is dragged), and the actions. */
function PjInfo() {
  const { s, at, w } = pj, t = pj.plan.t;
  const [dragAt, setDragAt] = useState(null), drag = useRef(null), noClick = useRef(false);
  const here = dragAt || at, all = t.u0 <= 0 && t.u1 >= w.len && t.v0 <= 0 && t.v1 >= w.h;
  // the map: the wall, its doors, windows and frames, and the light on it, which can be dragged
  const pad = Math.max(w.len, w.h) * 0.04;
  const U0 = Math.min(0, t.u0) - pad, U1 = Math.max(w.len, t.u1) + pad, V0 = Math.min(0, t.v0) - pad, V1 = Math.max(w.h, t.v1) + pad;
  const box = (u0, u1, v0, v1) => ({ x: u0 - U0, y: V1 - v1, width: u1 - u0, height: v1 - v0 });
  const down = (e) => {
    if (!e.isPrimary || e.button > 0) return;
    const m = e.currentTarget.ownerSVGElement && e.currentTarget.ownerSVGElement.getScreenCTM(); if (!m || !m.a) return;
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, u: at[0], v: at[1], ku: m.a, kv: m.d, at: null };
  };
  const move = (e) => {
    const d = drag.current; if (!d || e.pointerId !== d.id) return;
    if (!d.at && Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) < 4) return;   // a press, not yet a drag
    d.at = pjClamp(d.u + (e.clientX - d.x) / d.ku, d.v - (e.clientY - d.y) / d.kv, s, w);
    setDragAt(d.at);
  };
  const drop = (e) => {
    const d = drag.current; if (!d || e.pointerId !== d.id) return;
    drag.current = null; setDragAt(null);
    if (!d.at) return;
    noClick.current = true; setTimeout(() => { noClick.current = false; }, 0);   // the click that ends a drag isn't one on the wall
    pjPlace(d.at[0], d.at[1]);
  };
  const onMap = (e) => {                                  // a click on the wall: the light's middle goes there
    if (noClick.current || e.target.hasAttribute('data-pjpatch')) return;
    const m = e.currentTarget.getScreenCTM(); if (!m) return;
    pjPlace((e.clientX - m.e) / m.a + U0 - s.pw / 2, V1 - (e.clientY - m.f) / m.d - s.ph / 2);
  };
  return (
    <>
      <PjSec title="The light on the wall">
        {!s.measured && <Typography variant="body2">Measure the light first: until then the picture isn’t true size.</Typography>}
        <Stack direction="row" spacing={3}>
          <PjLen label="Width" value={s.pw} ga="pw" min={20} max={1000} onCommit={(m) => { if (m > 0) pjSize({ pw: m }); }} />
          <PjLen label="Height" value={s.ph} ga="ph" min={20} max={1000} onCommit={(m) => { if (m > 0) pjSize({ ph: m }); }} />
        </Stack>
        <Box><Button variant="outlined" data-pj="measure" onClick={() => pjFull(true, true)}>Light the wall to measure it</Button></Box>
        <PjNote>Stand the projector where it will stay, square to the wall, with its own zoom at 100% and its keystone off. The patch of light is the picture’s true size.</PjNote>
      </PjSec>
      <PjSec title="Where it falls">
        <Typography variant="body2">The wall is <Num>{uFloor(w.len, w.h)}</Num>{all ? ': the light covers all of it' : ''}.</Typography>
        <Stack direction="row" spacing={3}>
          <PjLen label="From the left corner" value={here[0]} ga="pu" onCommit={(m) => pjPlace(m, at[1])} />
          <PjLen label="Up from the floor" value={here[1]} ga="pv" onCommit={(m) => pjPlace(at[0], m)} />
        </Stack>
        <svg viewBox={`0 0 ${(U1 - U0).toFixed(3)} ${(V1 - V0).toFixed(3)}`} role="img" aria-label="The wall, and the light on it" onClick={onMap} style={{ width: '100%', height: 'auto', display: 'block', cursor: 'pointer' }}>
          <rect {...box(0, w.len, 0, w.h)} fill={K.surface2} stroke={K.fg} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          {w.ops.map((o, i) => <rect key={'o' + i} {...box(o.u0, o.u1, o.v0, o.v1)} fill={K.bg} stroke={K.muted} strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
          {w.frames.map((fr, i) => <rect key={'f' + i} {...box(fr.u, fr.u + fr.w, fr.v, fr.v + fr.h)} fill="none" stroke={K.muted} strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
          <rect {...box(here[0], here[0] + s.pw, here[1], here[1] + s.ph)} data-pjpatch="" fill={K.accent} fillOpacity=".2" stroke={K.accent} strokeWidth="2" vectorEffect="non-scaling-stroke"
            style={{ cursor: dragAt ? 'grabbing' : 'grab', touchAction: 'none' }} onPointerDown={down} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} />
        </svg>
        <PjNote>Where the light’s bottom left corner is, facing the wall. To show another part, drag the light on the wall or click where its middle should go, then move the projector to match.</PjNote>
      </PjSec>
      <PjSec>
        <Box><Button variant="contained" data-pj="full" onClick={() => pjFull(true)}>Project full screen</Button></Box>
        <PjNote>Move this window to the projector’s screen first, or mirror your screen to it. In full screen, moving the mouse brings up a bar to pick the wall, the light’s size and place, and a mode. Line up: drag the guide onto the wall’s corners, doors and windows (the arrow keys move it, + and − size it, [ and ] turn it). Spotlight: only a patch of it is lit, and dragging moves the patch, to see the plan on one part of the real wall with the rest as it is today.</PjNote>
        <Box><Button variant="outlined" data-pj="dl" startIcon={<DownloadIcon size={16} />} onClick={pjDownload}>Download</Button></Box>
      </PjSec>
    </>
  );
}
/* The full screen's bar (UI_CONTROLS.md): the inputs first (the wall, the light's size and place, the spotlight's width), the mode
   as chips, then the one display option, Guide or Result, at its right, and leaving. Its select is the browser's own, since a
   menu drawn outside the full screen's element wouldn't show in it. */
function PjBar() {
  const { s, at } = pj, mode = pj.mode, f = { size: 'small', sx: { width: 128 } };
  return (
    <Paper ref={(el) => { pjEls.bar = el; }} elevation={6} data-off={pj.barOff ? '' : undefined} data-pjbar=""
      onPointerDown={(e) => e.stopPropagation()} onPointerMove={(e) => { e.stopPropagation(); pjBarShow(); }} onWheel={(e) => e.stopPropagation()} onFocus={pjBarShow}
      sx={{ position: 'absolute', top: 16, left: '50%', transform: 'translateX(-50%)', width: 'max-content', maxWidth: 'calc(100% - 32px)', p: 3, borderRadius: 4,
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 3, cursor: 'default', transition: 'opacity .3s', '&[data-off]': { opacity: 0, pointerEvents: 'none' } }}>
      <TextField select size="small" fullWidth={false} label="Wall" value={pj.wid} onChange={(e) => pjWall(e.target.value)} data-ga="pj-wall" sx={{ width: 196 }}
        slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
        {WALL_IDS.map(id => <option key={id} value={id}>{`${WALL_NAMES[id]}, ${uLen(pj.lens[id])}`}</option>)}
      </TextField>
      <PjLen {...f} label="Light width" value={s.pw} ga="pw" min={20} max={1000} onCommit={(m) => { if (m > 0) pjSize({ pw: m }); }} />
      <PjLen {...f} label="Light height" value={s.ph} ga="ph" min={20} max={1000} onCommit={(m) => { if (m > 0) pjSize({ ph: m }); }} />
      <PjLen {...f} label="From the left corner" value={at[0]} ga="pu" onCommit={(m) => pjPlace(m, at[1])} />
      <PjLen {...f} label="Up from the floor" value={at[1]} ga="pv" onCommit={(m) => pjPlace(at[0], m)} />
      {mode === 'spot' && <PjLen {...f} label="Spotlight width" value={s.spot} ga="spot" min={10} max={300} onCommit={(m) => { if (m > 0) pjSpotSize(m); }} />}
      <Stack direction="row" role="group" aria-label="Mode" sx={{ gap: 2 }}>
        {Object.entries(PJ_MODES).map(([m, name]) => (
          <Chip key={m} label={name} clickable aria-pressed={m === mode} data-pjmode={m} data-ga={`pj-mode-${m}`}
            color={m === mode ? 'primary' : 'default'} variant={m === mode ? 'filled' : 'outlined'} onClick={() => pjMode(m)} />
        ))}
      </Stack>
      {mode !== 'measure' && (
        <ToggleButtonGroup exclusive size="small" value={pj.show} aria-label="Show" onChange={(e, v) => { if (v) pjShow(v); }} sx={{ borderRadius: 999 }}>
          <ToggleButton value="guide" data-pjshow="guide">Guide</ToggleButton>
          <ToggleButton value="result" data-pjshow="result">Result</ToggleButton>
        </ToggleButtonGroup>
      )}
      <IconButton onClick={() => pjFull(false)} aria-label="Leave full screen" data-ga="pj-leave"><XIcon size={20} /></IconButton>
    </Paper>
  );
}
/* The modal draws its content a moment after it mounts, so everything that needs the stage is in PjBody, which mounts with it. */
function PjView() {
  const phone = useMediaQuery('(max-width:760px)');
  const onKey = (e) => {                            // while it's open the keys are its own: the studio's shortcuts wait
    e.stopPropagation();
    if (!pj || pj.full) return;
    if (e.key === 'Escape') { e.preventDefault(); closeProjector(); return; }
    if (e.target.closest && e.target.closest('input, select, textarea')) return;
    if (e.key === 'g' || e.key === 'G') pjShow(pj.show === 'guide' ? 'result' : 'guide');
  };
  return (
    <Modal open hideBackdrop disableEscapeKeyDown sx={{ zIndex: 1260 }}>
      <Box role="dialog" aria-modal="true" aria-labelledby="pj-title" tabIndex={-1} data-area="guide" onKeyDown={onKey}
        sx={{ position: 'fixed', inset: 0, bgcolor: 'background.default', outline: 'none', display: 'grid', gridTemplateColumns: phone ? '1fr' : 'minmax(0, 1fr) 380px',
          gridTemplateRows: phone ? 'auto minmax(300px, 54%) minmax(0, 1fr)' : 'auto minmax(0, 1fr)' }}>
        <PjBody phone={phone} />
      </Box>
    </Modal>
  );
}
function PjBody({ phone }) {
  const [, bump] = useReducer(n => n + 1, 0);
  const stage = useRef(null), view = useRef(null), full = useRef(null), fc = useRef(null), closeBtn = useRef(null);
  pjBump = bump;
  useLayoutEffect(() => { if (stage.current) Object.assign(pjEls, { view: view.current, stage: stage.current, fc: fc.current, root: stage.current.parentElement }); });
  // while it's open the room stops drawing; the full screen's keys are its own, and leaving the browser's full screen leaves it
  useEffect(() => {
    pauseRoom(true);
    const was = gaScreenNow; gaScreenNow = 'guide';
    closeBtn.current && closeBtn.current.focus();
    const ro = new ResizeObserver(() => pjDrawView()); ro.observe(stage.current);
    const keys = (e) => {
      if (!pj || !pj.full) return;
      e.stopPropagation();
      if (e.key !== 'Escape' && e.target.closest && e.target.closest('input, select, textarea')) return;   // typing in the bar
      if (pjFullKey(e)) e.preventDefault();
    };
    const fsc = () => { if (pj && pj.full && !document.fullscreenElement && document.fullscreenEnabled) pjFull(false); else if (pj && pj.full) pjDrawFull(); };
    const size = () => { if (pj && pj.full) pjDrawFull(); };
    window.addEventListener('keydown', keys, true); document.addEventListener('fullscreenchange', fsc); window.addEventListener('resize', size);
    return () => {
      ro.disconnect(); window.removeEventListener('keydown', keys, true); document.removeEventListener('fullscreenchange', fsc); window.removeEventListener('resize', size);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      clearTimeout(pjKeysTimer); clearTimeout(pjBarTimer); cancelAnimationFrame(pjFrame); pjFrame = 0;
      pauseRoom(false); gaScreenNow = was; pjEls.view = pjEls.stage = pjEls.fc = pjEls.root = pjEls.bar = null;
    };
  }, []);
  const isFull = !!(pj && pj.full);
  useEffect(() => { if (isFull && full.current && full.current.requestFullscreen) full.current.requestFullscreen().then(() => pjDrawFull(), () => {}); }, [isFull]);   // refused (in a frame, say): it still fills the window
  useEffect(() => { pjDrawView(); if (pj && pj.full) pjDrawFull(); });
  if (!pj) return null;
  return (
    <>
        <Box sx={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '44px minmax(0, 1fr) 44px', alignItems: 'center', gap: 2, px: 3, py: 2, minHeight: 56, borderBottom: 1, borderColor: 'divider' }}>
          <IconButton ref={closeBtn} onClick={closeProjector} aria-label="Close" data-ga="pj-close"><XIcon size={20} /></IconButton>
          <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', minWidth: 0 }}>
            <Typography id="pj-title" component="b" variant="subtitle1" sx={{ fontSize: 16, fontWeight: 800 }}>Project this wall</Typography>
            <Typography component="small" variant="caption" color="text.secondary" noWrap sx={{ maxWidth: '100%' }}>{WALL_NAMES[pj.wid]} · {pj.r.name}</Typography>
          </Box>
          <span aria-hidden="true" />
        </Box>
        <Box ref={stage} sx={{ position: 'relative', minHeight: 0, overflow: 'hidden', bgcolor: '#000', '& canvas': { display: 'block', width: '100%', height: '100%' } }}>
          <canvas ref={view} aria-hidden="true" />
          <ToggleButtonGroup exclusive size="small" value={pj.show} aria-label="Show" onChange={(e, v) => { if (v) pjShow(v); }}
            sx={{ position: 'absolute', top: 12, right: 12, bgcolor: 'background.paper', borderRadius: 999 }}>
            <ToggleButton value="guide" data-pjshow="guide">Guide</ToggleButton>
            <ToggleButton value="result" data-pjshow="result">Result</ToggleButton>
          </ToggleButtonGroup>
        </Box>
        <Box sx={{ overflow: 'auto', borderLeft: phone ? 0 : 1, borderTop: phone ? 1 : 0, borderColor: 'divider', p: 4, display: 'flex', flexDirection: 'column', gap: 5 }}>
          <PjInfo />
        </Box>
        <Box ref={full} data-pjfull={isFull ? pj.mode : undefined} onPointerDown={pjDown} onPointerMove={pjMove} onPointerUp={pjUp} onPointerCancel={pjUp} onWheel={pjWheel}
          sx={{ position: 'fixed', inset: 0, zIndex: 5, bgcolor: '#000', touchAction: 'none', display: isFull ? 'block' : 'none', '& canvas': { display: 'block', width: '100%', height: '100%' },
            cursor: pj.barOff ? 'none' : pj.mode === 'spot' ? 'crosshair' : pj.mode === 'line' ? 'move' : 'default' }}>
          <canvas ref={fc} aria-hidden="true" />
          {isFull && <PjBar />}
          <Box role="status" data-off={pj.keysOff ? '' : undefined} sx={{ position: 'absolute', left: 16, bottom: 16, maxWidth: 'min(620px, calc(100% - 32px))', color: '#ddd', bgcolor: 'rgba(0, 0, 0, .78)', border: '1px solid #333',
            borderRadius: 2, px: 3, py: 2, fontSize: 13, lineHeight: 1.6, transition: 'opacity .3s', pointerEvents: 'none', '&[data-off]': { opacity: 0 }, '& b': { color: '#fff' } }}>
            {isFull && pj.mode !== 'measure' && <>
              <b>{PJ_MODES[pj.mode]} · {pj.show === 'guide' ? 'Guide' : 'Result'}</b><br />
              {pj.mode === 'spot' ? 'Drag to move the spotlight, or tap where it goes · the wheel sizes it' : 'Drag the picture onto the wall’s corners'}<br />
              Arrow keys nudge the picture (with Shift, more) · + and − size it · [ and ] turn it · 0 puts it back<br />
              M mode · G guide or result · H these keys · Esc leaves
            </>}
          </Box>
        </Box>
    </>
  );
}
