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
   ===================================================================== */
const PJ_KEY = 'kobo-projector-v2';
const PJ_PIXELS = 1920, PJ_KEEP = 40, PJ_ON_WALL = 0.1;   // the picture's long side in pixels; walls whose light's place is kept; metres of light kept on the wall
let pj = null, pjOpener = null, pjKeysTimer = 0;

/* The light's size (metres), whether it was measured, and where it fell on each wall it lit (by room and wall), on this device. */
function pjSettings() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(PJ_KEY) || 'null'); } catch (er) { s = null; }
  s = s && typeof s === 'object' ? s : {};
  const at = Object.create(null);
  if (s.at && typeof s.at === 'object') for (const [k, p] of Object.entries(s.at).slice(-PJ_KEEP)) {
    if (Array.isArray(p) && p.length === 2 && p.every(x => typeof x === 'number' && Number.isFinite(x))) at[k] = [p[0], p[1]];
  }
  return { pw: clamp(+s.pw || 2, 0.2, 10), ph: clamp(+s.ph || 1.125, 0.2, 10), measured: s.measured === true, at };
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
    const mw = fr.style === 'mould' && fr.moulding ? fr.moulding.face : 0.035, moulded = fr.style === 'mould' || fr.style === 'arch', e = moulded ? mw / 2 : 0;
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

/* ---------- The view ---------- */
function openProjector(r, wid) {
  if (!r || !WALL_IDS.includes(wid)) return;
  pjOpener = document.activeElement;
  const w = wallPlan(r, wid), s = pjSettings(), key = `${r.id}:${wid}`, was = s.at[key];
  const at = was ? pjClamp(was[0], was[1], s, w) : pjClamp(Math.round((w.len - s.pw) * 50) / 100, Math.round((w.h - s.ph) * 50) / 100, s, w);   // new here: in the middle
  pj = { r, wid, w, s, key, at, plan: pjPlan(s, at), show: 'guide', guide: null, result: null, align: { dx: 0, dy: 0, s: 1, r: 0 }, full: false, measure: false, drag: null, box: null, noClick: false };
  $('pj-sub').textContent = `${WALL_NAMES[wid]} · ${r.name}`;
  $('pj').hidden = false;
  pauseRoom(true);
  pjRender();
  $('pj-close').focus();
}
function closeProjector() {
  if (!pj) return;
  if (pj.full) pjFull(false);
  $('pj').hidden = true;
  pj = null;
  pauseRoom(false);
  if (pjOpener && pjOpener.isConnected) pjOpener.focus();
  pjOpener = null;
}
function pjSave() {
  delete pj.s.at[pj.key]; pj.s.at[pj.key] = pj.at.slice();          // the wall lit last goes last, so the oldest drop off first
  const ks = Object.keys(pj.s.at);
  for (const k of ks.slice(0, Math.max(0, ks.length - PJ_KEEP))) delete pj.s.at[k];
  pjKeep(pj.s);
}
function pjRefresh(refocus) {
  pj.plan = pjPlan(pj.s, pj.at); pj.guide = null; pj.result = null;
  pjRender();
  if (refocus) $('pj-info').querySelector(`[data-pjf="${refocus}"]`)?.focus();
}
/* The light measured again: a new size, so the fine lining up starts over. Its bottom left corner stays where it was. */
function pjSize(ch, refocus) {
  pj.s.pw = clamp(ch.pw ?? pj.s.pw, 0.2, 10); pj.s.ph = clamp(ch.ph ?? pj.s.ph, 0.2, 10); pj.s.measured = true;
  pj.at = pjClamp(pj.at[0], pj.at[1], pj.s, pj.w);
  pj.align = { dx: 0, dy: 0, s: 1, r: 0 };
  pjSave(); pjRefresh(refocus);
}
/* The light moved on the wall: the projector moves with it, still as far back and as square, so only the nudges start over. */
function pjPlace(u, v, refocus) {
  const [su, sv] = pjSnap(u, v, pj.s, pj.w);
  pj.at = pjClamp(su, sv, pj.s, pj.w);
  pj.align.dx = 0; pj.align.dy = 0;
  pjSave(); pjRefresh(refocus);
}
function pjShow(which) {
  pj.show = which === 'result' ? 'result' : 'guide';
  pjRender();
  if (pj.full) { pjDrawFull(); pjKeysShow(); }
}
function pjRender() {
  $('pj-info').innerHTML = pjInfo();
  for (const b of $('pj-stage').querySelectorAll('[data-pjshow]')) b.setAttribute('aria-pressed', String(b.dataset.pjshow === pj.show));
  pjDrawView();
}
function pjInfo() {
  const { s, at, w } = pj, t = pj.plan.t;
  const field = (label, key, m, attrs) => `<label class="field"><span>${label}</span><span class="in">${lenIn(`data-pjf="${key}" ${attrs}`, m)}</span></label>`;
  const light = psec('The light on the wall', `${s.measured ? '' : '<p class="pj-p">Measure the light first: until then the picture isn’t true size.</p>'}
    <div class="fields two">${field('Width', 'pw', s.pw, 'min="20" max="1000" step="1"')}${field('Height', 'ph', s.ph, 'min="20" max="1000" step="1"')}</div>
    <button type="button" class="btn" data-pj="measure">Light the wall to measure it</button>
    <p class="note">Stand the projector where it will stay, square to the wall, with its own zoom at 100% and its keystone off. The patch of light is the picture’s true size.</p>`);
  const all = t.u0 <= 0 && t.u1 >= w.len && t.v0 <= 0 && t.v1 >= w.h;
  const place = psec('Where it falls', `<p class="pj-p">The wall is ${uFloor(w.len, w.h)}${all ? ': the light covers all of it' : ''}.</p>
    <div class="fields two">${field('From the left corner', 'pu', at[0], 'step="1"')}${field('Up from the floor', 'pv', at[1], 'step="1"')}</div>
    ${pjMap()}
    <p class="note">Where the light’s bottom left corner is, facing the wall. To show another part, drag the light on the wall or click where its middle should go, then move the projector to match.</p>`);
  const acts = psec('', `<button type="button" class="btn primary" data-pj="full">Project full screen</button>
    <p class="note">Move this window to the projector’s screen first, or mirror your screen to it. Show the guide and line it up with the wall’s corners, doors and windows: the arrow keys move it, + and − size it, [ and ] turn it.</p>
    <button type="button" class="btn" data-pj="dl">Download</button>`);
  return light + place + acts;
}
/* The wall, its doors, windows and frames, and the light on it, which can be dragged. */
function pjMap() {
  const { w, plan: { t } } = pj, pad = Math.max(w.len, w.h) * 0.04;
  const U0 = Math.min(0, t.u0) - pad, U1 = Math.max(w.len, t.u1) + pad, V0 = Math.min(0, t.v0) - pad, V1 = Math.max(w.h, t.v1) + pad;
  pj.box = { U0, V1 };
  const f = (x) => x.toFixed(3), r = (u0, u1, v0, v1, a) => `<rect x="${f(u0 - U0)}" y="${f(V1 - v1)}" width="${f(u1 - u0)}" height="${f(v1 - v0)}" ${a}/>`;
  return `<svg class="pj-map" viewBox="0 0 ${f(U1 - U0)} ${f(V1 - V0)}" role="img" aria-label="The wall, and the light on it">
    ${r(0, w.len, 0, w.h, 'class="pj-wall"')}${w.ops.map(o => r(o.u0, o.u1, o.v0, o.v1, 'class="pj-op"')).join('')}
    ${w.frames.map(fr => r(fr.u, fr.u + fr.w, fr.v, fr.v + fr.h, 'class="pj-fr"')).join('')}
    ${r(t.u0, t.u1, t.v0, t.v1, 'class="pj-tile on" data-pjpatch')}
  </svg>`;
}
/* The picture, fitted to the stage with room for the buttons over it. */
function pjDrawView() {
  const cv = $('pj-view'), st = $('pj-stage'), dpr = Math.min(2, window.devicePixelRatio || 1), W = st.clientWidth, H = st.clientHeight;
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
  const el = $('pj-full');
  if (on) {
    pj.measure = !!measure;
    if (!pj.measure && !pjImage()) return;
    pj.full = true; el.hidden = false;
    pjDrawFull(); pjKeysShow();
    if (el.requestFullscreen) el.requestFullscreen().then(() => pjDrawFull(), () => {});   // refused (in a frame, say): it still fills the window
    return;
  }
  const back = pj.measure ? 'measure' : 'full';
  pj.full = false; pj.measure = false; el.hidden = true;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  $('pj-info').querySelector(`[data-pj="${back}"]`)?.focus();
}
/* The whole screen is the light measured on the wall, so the picture fills it: stretched a hair if the light's shape was measured
   a little off, which is what puts every centimetre in its place. */
function pjDrawFull() {
  const cv = $('pj-fc'), dpr = window.devicePixelRatio || 1, W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr);
  if (!W || !H) return;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (pj.measure) { pjDrawMeasure(g, W, H); return; }
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const img = pjImage(); if (!img) return;
  const a = pj.align;
  g.translate(W / 2 + a.dx * dpr, H / 2 + a.dy * dpr); g.rotate(a.r * Math.PI / 180); g.scale(W / img.width * a.s, H / img.height * a.s);
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, -img.width / 2, -img.height / 2);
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
function pjKeysShow() {
  const el = $('pj-keys');
  clearTimeout(pjKeysTimer);
  if (pj.measure) { el.setAttribute('data-off', ''); return; }     // nothing over the light while it's measured
  el.innerHTML = `<b>${pj.show === 'guide' ? 'Guide' : 'Result'}</b><br>
    Arrow keys move it (with Shift, faster) · + and − size it · [ and ] turn it · 0 puts it back<br>
    G guide or result · H these keys · Esc leaves`;
  el.removeAttribute('data-off');
  pjKeysTimer = setTimeout(() => el.setAttribute('data-off', ''), 6000);
}
function pjFullKey(e) {
  const k = e.key;
  if (k === 'Escape') { pjFull(false); return true; }
  if (pj.measure) return false;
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

$('pj-close').addEventListener('click', closeProjector);
$('pj-stage').addEventListener('click', (e) => { const b = e.target.closest('[data-pjshow]'); if (b && pj) pjShow(b.dataset.pjshow); });
$('pj-info').addEventListener('change', (e) => {
  const f = e.target.closest('[data-pjf]'), key = f && f.dataset.pjf, v = f ? readLen(f.value) : NaN;
  if (!pj || !f || f.value === '' || !Number.isFinite(v)) return;
  if (key === 'pw' || key === 'ph') { if (v > 0) pjSize(key === 'pw' ? { pw: v } : { ph: v }, key); return; }
  pjPlace(key === 'pu' ? v : pj.at[0], key === 'pv' ? v : pj.at[1], key);
});
$('pj-info').addEventListener('click', (e) => {
  if (!pj) return;
  const b = e.target.closest('[data-pj]');
  if (b) { const a = b.dataset.pj; if (a === 'full') pjFull(true); else if (a === 'measure') pjFull(true, true); else if (a === 'dl') pjDownload(); return; }
  const map = e.target.closest('.pj-map');                // a click on the wall: the light's middle goes there
  if (!map || pj.noClick || e.target.closest('[data-pjpatch]') || !pj.box) return;
  const m = map.getScreenCTM(); if (!m) return;
  const u = (e.clientX - m.e) / m.a + pj.box.U0, v = pj.box.V1 - (e.clientY - m.f) / m.d;
  pjPlace(u - pj.s.pw / 2, v - pj.s.ph / 2);
});
/* Dragging the light: it follows the pointer, and the pictures are made again where it's let go. */
$('pj-info').addEventListener('pointerdown', (e) => {
  const p = e.target.closest('[data-pjpatch]');
  if (!pj || !p || !e.isPrimary || e.button > 0) return;
  const m = p.ownerSVGElement && p.ownerSVGElement.getScreenCTM(); if (!m || !m.a) return;
  e.preventDefault(); p.setPointerCapture(e.pointerId);
  pj.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, u: pj.at[0], v: pj.at[1], ku: m.a, kv: m.d, el: p, at: null };
});
$('pj-info').addEventListener('pointermove', (e) => {
  const d = pj && pj.drag; if (!d || e.pointerId !== d.id) return;
  if (!d.at && Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) < 4) return;   // a press, not yet a drag
  d.at = pjClamp(d.u + (e.clientX - d.x) / d.ku, d.v - (e.clientY - d.y) / d.kv, pj.s, pj.w);
  d.el.setAttribute('x', (d.at[0] - pj.box.U0).toFixed(3)); d.el.setAttribute('y', (pj.box.V1 - d.at[1] - pj.s.ph).toFixed(3));
  const fu = $('pj-info').querySelector('[data-pjf="pu"]'), fv = $('pj-info').querySelector('[data-pjf="pv"]');
  if (fu) fu.value = lenValue(d.at[0]); if (fv) fv.value = lenValue(d.at[1]);
});
const pjDrop = (e) => {
  const d = pj && pj.drag; if (!d || e.pointerId !== d.id) return;
  pj.drag = null;
  if (!d.at) return;
  pj.noClick = true; setTimeout(() => { if (pj) pj.noClick = false; }, 0);   // the click that ends a drag isn't one on the wall
  pjPlace(d.at[0], d.at[1]);
};
$('pj-info').addEventListener('pointerup', pjDrop);
$('pj-info').addEventListener('pointercancel', pjDrop);
$('pj-full').addEventListener('click', () => { if (pj) pjKeysShow(); });
document.addEventListener('fullscreenchange', () => { if (pj && pj.full && !document.fullscreenElement && document.fullscreenEnabled) pjFull(false); else if (pj && pj.full) pjDrawFull(); });
window.addEventListener('resize', () => { if (pj && pj.full) pjDrawFull(); });
new ResizeObserver(() => { if (pj && !$('pj').hidden) pjDrawView(); }).observe($('pj-stage'));
/* While it's open, the keys are its own: in full screen they line the picture up; otherwise Escape closes it and G changes
   what's shown (not while typing in a field). The studio's shortcuts wait. */
window.addEventListener('keydown', (e) => {
  if (!pj || $('pj').hidden || !$('dlg').hidden) return;
  e.stopPropagation();
  if (pj.full) { if (pjFullKey(e)) e.preventDefault(); return; }
  if (e.key === 'Escape') { e.preventDefault(); closeProjector(); return; }
  if (e.target.closest && e.target.closest('input, select, textarea')) return;
  if (e.key === 'g' || e.key === 'G') pjShow(pj.show === 'guide' ? 'result' : 'guide');
}, true);
