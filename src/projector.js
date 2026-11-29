/* =====================================================================
   Project a wall: pictures to show on the real wall with a projector, two of each.
   - The guide: white lines on black. The wall's edges, its doors and windows, the skirting and the rail, each frame's moulding
     with its mitres, size and place, the wall's middle and a 10 cm grid. Lined up on the real wall, it shows where things go.
   - The result: the wall as planned, drawn flat and evenly lit (renderWallParts in engine.js), to see it there before buying.
   A projector's picture is (distance ÷ throw ratio) wide. When one picture can't cover the wall from as far back as the projector
   can stand, the wall is shared between pictures that overlap, with round targets in each overlap: marked on the wall while one
   picture shows, the next one lines up on them. In full screen the keys move, size and turn the picture to match the wall.
   ===================================================================== */
const PJ_KEY = 'kobo-projector-v1';
const PJ_ASPECTS = { '16:9': [1920, 1080], '16:10': [1920, 1200], '4:3': [1600, 1200] };
const PJ_OVERLAP = 0.05, PJ_MARGIN = 0.05, PJ_MAX = 24;   // pictures share at least 5 cm; one picture reaches 5 cm past the wall
let pj = null, pjOpener = null, pjKeysTimer = 0;

function pjSettings() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(PJ_KEY) || 'null'); } catch (er) { s = null; }
  s = s && typeof s === 'object' ? s : {};
  return { throw: clamp(+s.throw || 1.4, 0.2, 3), aspect: hasKey(PJ_ASPECTS, s.aspect) ? s.aspect : '16:9', dist: clamp(+s.dist || 3, 0.3, 15) };
}
function pjKeep(s) { try { localStorage.setItem(PJ_KEY, JSON.stringify(s)); } catch (er) { /* storage blocked: kept for this visit */ } }

/* Where pictures `cover` metres long start along a stretch `len` metres long (a wall's length, or its height), so that together
   they cover all of it and each overlaps the next by at least `overlap`. Returns the starts in order. A start can be below 0, and
   a picture can end past len: those parts fall off the wall and are left dark.
   TODO: how the pictures sit on the wall is a choice; this one starts at the left corner (or the floor) and lets the last
   picture hang over the far end. */
function spreadTiles(len, cover, overlap) {
  if (cover >= len) return [(len - cover) / 2];                      // one picture, centred
  const n = Math.ceil((len - overlap) / (cover - overlap));
  return Array.from({ length: n }, (_, i) => i * (cover - overlap));
}

/* The pictures for a wall len × h metres with the projector settings s: how far back the projector stands, each picture's
   size (cw × ch metres, px × py pixels) and the pictures in reading order, top row first, with the round targets in the overlaps. */
function pjPlan(len, h, s) {
  const [px, py] = PJ_ASPECTS[s.aspect], aspect = px / py;
  const one = s.throw * Math.max(len + 2 * PJ_MARGIN, (h + 2 * PJ_MARGIN) * aspect);   // how far back one picture covers it all
  const dist = Math.min(s.dist, one), cw = dist / s.throw, ch = cw / aspect;
  const us = spreadTiles(len, cw, PJ_OVERLAP), vs = spreadTiles(h, ch, PJ_OVERLAP).slice().sort((a, b) => b - a);
  const tiles = [];
  vs.forEach((v0, row) => us.forEach((u0, col) => tiles.push({ u0, u1: u0 + cw, v0, v1: v0 + ch, col, row })));
  // two targets in each strip where neighbouring pictures overlap, on the wall, a quarter of the way in from each end
  const targets = [], on = (a, b, lo, hi) => [Math.max(lo, a), Math.min(hi, b)];
  if (tiles.length <= PJ_MAX) {
    for (let i = 0; i + 1 < us.length; i++) {
      const a0 = us[i + 1], a1 = us[i] + cw;
      if (a1 - a0 < 0.03) continue;
      for (const v0 of vs) { const [b0, b1] = on(v0, v0 + ch, 0, h); if (b1 - b0 > 0.1) targets.push([(a0 + a1) / 2, b0 + (b1 - b0) / 4], [(a0 + a1) / 2, b0 + (b1 - b0) * 3 / 4]); }
    }
    for (let i = 0; i + 1 < vs.length; i++) {
      const a0 = vs[i], a1 = vs[i + 1] + ch;
      if (a1 - a0 < 0.03) continue;
      for (const u0 of us) { const [b0, b1] = on(u0, u0 + cw, 0, len); if (b1 - b0 > 0.1) targets.push([b0 + (b1 - b0) / 4, (a0 + a1) / 2], [b0 + (b1 - b0) * 3 / 4, (a0 + a1) / 2]); }
    }
  }
  return { dist, cw, ch, px, py, cols: us.length, rows: vs.length, tiles, targets, one: dist >= one - 1e-9 };
}

/* ---------- The pictures ---------- */
function pjGuide(k) {
  const P = pj.plan, w = pj.w, t = P.tiles[k];
  const c = document.createElement('canvas'); c.width = P.px; c.height = P.py;
  const g = c.getContext('2d'), ppm = P.px / (t.u1 - t.u0);
  const X = (u) => (u - t.u0) * ppm, Y = (v) => (t.v1 - v) * ppm, lw = (m) => Math.max(1, m * ppm);
  const WHITE = '#fff', SOFT = 'rgba(255,255,255,.6)', MID = '#5ad1ff', MARK = '#ffd84a';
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
    g.ellipse(X(u0 + rx), Y(v1 - ry), rx * ppm, ry * ppm, 0, 0, Math.PI, true); g.closePath();
  };
  g.fillStyle = '#000'; g.fillRect(0, 0, P.px, P.py);
  // the grid, on the wall only: every 10 cm, stronger every 50 cm, numbered every 50 cm along the floor and up the left end
  g.save(); g.beginPath(); g.rect(X(0), Y(w.h), w.len * ppm, w.h * ppm); g.clip();
  for (let i = 1; i * 0.1 < w.len - 1e-6; i++) line([[i * 0.1, 0], [i * 0.1, w.h]], i % 5 ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.32)', i % 5 ? 0.001 : 0.0018);
  for (let i = 1; i * 0.1 < w.h - 1e-6; i++) line([[0, i * 0.1], [w.len, i * 0.1]], i % 5 ? 'rgba(255,255,255,.14)' : 'rgba(255,255,255,.32)', i % 5 ? 0.001 : 0.0018);
  for (let i = 5; i * 0.1 < w.len - 0.08; i += 5) text(`${i * 10}`, i * 0.1 + 0.006, 0.09, 0.018, SOFT, 'left', 'bottom');
  for (let i = 5; i * 0.1 < w.h - 0.05; i += 5) text(`${i * 10}`, 0.012, i * 0.1 + 0.006, 0.018, SOFT, 'left', 'bottom');
  g.restore();
  // the skirting's top, and the rail or the line where a split wall's two parts meet
  line([[0, 0.07], [w.len, 0.07]], SOFT, 0.0015);
  const cfg = w.cfg;
  if (cfg && cfg.layout === 'split') {
    const y = Math.min(cfg.split, w.h), f = cfg.rail ? (cfg.railStyle === 'straight' ? (cfg.railM ? cfg.railM.face : 0.045) : 0.03) : 0;
    if (f) { line([[0, y - f / 2], [w.len, y - f / 2]], WHITE, 0.003); line([[0, y + f / 2], [w.len, y + f / 2]], WHITE, 0.003); }
    else line([[0, y], [w.len, y]], WHITE, 0.003, [0.03, 0.015]);
    text(`${cfg.rail ? 'Rail' : 'Paint line'}, ${cm(y)} cm up`, 0.06, y + f / 2 + 0.012, 0.022, WHITE, 'left', 'bottom');
  }
  // doors and windows: dark, so the projector doesn't shine through them
  for (const o of w.ops) {
    g.fillStyle = '#000'; g.fillRect(X(o.u0), Y(o.v1), (o.u1 - o.u0) * ppm, (o.v1 - o.v0) * ppm);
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
      g.beginPath(); g.roundRect(X(u0), Y(v1), fr.w * ppm, fr.h * ppm, Math.min(0.05, fr.w / 2) * ppm); pen(WHITE, 0.003); g.stroke();
    } else { g.beginPath(); arch(u0, u1, v0, v1, ry); pen(WHITE, 0.003); g.stroke(); }
    // its middle, its outside size, and where its outside bottom left corner goes
    const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, arm = Math.min(0.03, fr.w / 4, fr.h / 4), ts = clamp(Math.min(fr.w, fr.h) * 0.07, 0.014, 0.026);
    cross(cu, cv, arm, SOFT, 0.0015);
    text(`${cm(fr.w + 2 * e)} × ${cm(fr.h + 2 * e)} cm`, cu, cv - arm - ts * 0.4, ts, WHITE, 'center', 'top');
    text(`${cm(u0 - e)} from the left, ${cm(v0 - e)} up`, cu, cv - arm - ts * 1.8, ts * 0.8, SOFT, 'center', 'top');
  }
  // the wall's middle, and its edges
  line([[w.len / 2, 0], [w.len / 2, w.h]], MID, 0.002, [0.04, 0.02]);
  line([[0, w.h / 2], [w.len, w.h / 2]], MID, 0.002, [0.04, 0.02]);
  text('Middle', w.len / 2 + 0.012, w.h - 0.03, 0.02, MID, 'left', 'top');
  rect(0, w.len, 0, w.h, WHITE, 0.005);
  // the targets the next picture lines up on, and this picture's own middle and number
  for (const [u, v] of P.targets) {
    if (u < t.u0 || u > t.u1 || v < t.v0 || v > t.v1) continue;
    g.beginPath(); g.arc(X(u), Y(v), 0.016 * ppm, 0, Math.PI * 2); pen(MARK, 0.0025); g.stroke();
    cross(u, v, 0.026, MARK, 0.0015);
  }
  if (P.tiles.length > 1) {
    cross((t.u0 + t.u1) / 2, (t.v0 + t.v1) / 2, 0.05, MARK, 0.002);
    text(`${k + 1} / ${P.tiles.length}`, t.u0 + 0.025, t.v1 - 0.025, 0.03, MARK, 'left', 'top');
  }
  return c;
}
/* The result: dark off the wall and over its doors and windows. */
function pjMask(c, w, t) {
  const g = c.getContext('2d'), ppm = c.width / (t.u1 - t.u0), X = (u) => (u - t.u0) * ppm, Y = (v) => (t.v1 - v) * ppm;
  g.fillStyle = '#000';
  g.beginPath(); g.rect(0, 0, c.width, c.height); g.rect(X(0), Y(w.h), w.len * ppm, w.h * ppm); g.fill('evenodd');
  for (const o of w.ops) g.fillRect(X(o.u0), Y(o.v1), (o.u1 - o.u0) * ppm, (o.v1 - o.v0) * ppm);
  return c;
}
function pjImage(k, what = pj.show) {
  const P = pj.plan, t = P.tiles[k];
  if (!t || P.tiles.length > PJ_MAX) return null;
  if (what === 'guide') return pj.guides[k] || (pj.guides[k] = pjGuide(k));
  return pj.results[k] || (pj.results[k] = pjMask(renderWallParts(pj.r, pj.wid, [t], P.px, P.py)[0], pj.w, t));
}

/* ---------- The view ---------- */
function openProjector(r, wid) {
  if (!r || !WALL_IDS.includes(wid)) return;
  pjOpener = document.activeElement;
  const w = wallPlan(r, wid), s = pjSettings();
  pj = { r, wid, w, s, plan: pjPlan(w.len, w.h, s), k: 0, show: 'guide', guides: [], results: [], align: [], last: { s: 1, r: 0 }, full: false };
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
function pjSet(ch, refocus) {
  const s = { ...pj.s, ...ch };
  pj.s = { throw: clamp(s.throw, 0.2, 3), aspect: hasKey(PJ_ASPECTS, s.aspect) ? s.aspect : '16:9', dist: clamp(s.dist, 0.3, 15) };
  pjKeep(pj.s);
  pj.plan = pjPlan(pj.w.len, pj.w.h, pj.s); pj.guides = []; pj.results = []; pj.align = [];
  pj.k = Math.min(pj.k, pj.plan.tiles.length - 1);
  pjRender();
  if (refocus) $('pj-info').querySelector(`[data-pjf="${refocus}"]`)?.focus();
}
function pjGo(d) {
  const k = clamp(pj.k + d, 0, pj.plan.tiles.length - 1);
  if (k === pj.k) return;
  pj.k = k; pjRender();
  if (pj.full) { pjDrawFull(); pjKeysShow(); }
}
function pjShow(which) {
  pj.show = which === 'result' ? 'result' : 'guide';
  pjRender();
  if (pj.full) { pjDrawFull(); pjKeysShow(); }
}
function pjRender() {
  const P = pj.plan, n = P.tiles.length, ok = n <= PJ_MAX;
  $('pj-info').innerHTML = pjInfo();
  for (const b of $('pj-stage').querySelectorAll('[data-pjshow]')) b.setAttribute('aria-pressed', String(b.dataset.pjshow === pj.show));
  $('pj-nav').hidden = !ok || n < 2;
  $('pj-count').textContent = `Picture ${pj.k + 1} of ${n}`;
  $('pj-prev').disabled = pj.k === 0; $('pj-next').disabled = pj.k === n - 1;
  pjDrawView();
}
function pjInfo() {
  const { s, plan: P } = pj, n = P.tiles.length, t = P.tiles[pj.k], d = `${cm(P.dist)} cm`;
  const field = (label, key, val, attrs, unit) => `<label class="field"><span>${label}</span><span class="in"><input type="number" inputmode="decimal" data-pjf="${key}" value="${val}" ${attrs}><span class="u">${unit}</span></span></label>`;
  const proj = psec('Projector', `<div class="fields two">${field('Throw ratio', 'throw', s.throw, 'min="0.2" max="3" step="0.01"', ': 1')}${field('Furthest from the wall', 'dist', cm(s.dist), 'min="30" max="1500" step="1"', 'cm')}</div>
    <div class="field"><span>Picture shape</span><div class="chips" role="group" aria-label="Picture shape">${Object.keys(PJ_ASPECTS).map(a =>
      `<button type="button" class="chip" data-pjaspect="${a}" aria-pressed="${a === s.aspect}">${a}</button>`).join('')}</div></div>
    <p class="note">The throw ratio is in the projector’s manual: how far back it stands for each metre of picture, often 1.2 to 1.6.</p>`);
  if (n > PJ_MAX) return proj + psec('Pictures', `<p class="note">From ${d} away that’s ${n} pictures, too many to line up. Stand the projector further back, or use one with a lower throw ratio.</p>`);
  const sum = P.one ? `One picture covers the whole wall from ${d} away${P.dist < s.dist - 0.005 ? ': closer than you can go, so it’s brighter and sharper' : ''}.`
    : `${n} pictures, ${P.cols} across and ${P.rows} up, each ${cm(P.cw)} × ${cm(P.ch)} cm, from ${d} away. Each overlaps the next by at least ${cm(PJ_OVERLAP)} cm.`;
  const cu = (t.u0 + t.u1) / 2, cv = (t.v0 + t.v1) / 2;
  const here = psec(n > 1 ? `Picture ${pj.k + 1} of ${n}` : 'Setting it up', `<p class="pj-p">Stand the projector ${d} from the wall, square to it, and aim the middle of the picture ${cm(cu)} cm from the left corner and ${cm(cv)} cm up from the floor.</p>
    <p class="note">Show the guide and line it up with the wall’s corners, doors and windows: the projector’s own focus and keystone first, then in full screen the arrow keys move it, + and − size it, [ and ] turn it.${n > 1 ? ' Before moving the projector on, mark the yellow targets on the wall: the next picture lines up on them.' : ''}</p>`);
  const acts = psec('', `<button type="button" class="btn primary" data-pj="full">Project full screen</button>
    <p class="note">Move this window to the projector’s screen first, or mirror your screen to it.</p>
    <div class="pair"><button type="button" class="btn" data-pj="dl">${n > 1 ? 'Download this picture' : 'Download'}</button>${n > 1 ? '<button type="button" class="btn" data-pj="dlall">Download all</button>' : ''}</div>`);
  return proj + psec('Pictures', `<p class="pj-p">${sum}</p>${pjMap()}`) + here + acts;
}
/* The wall, its doors and windows, and where each picture goes: the one showing filled. */
function pjMap() {
  const { w, plan: P } = pj, ts = P.tiles, pad = Math.max(w.len, w.h) * 0.03;
  const U0 = Math.min(0, ...ts.map(t => t.u0)) - pad, U1 = Math.max(w.len, ...ts.map(t => t.u1)) + pad;
  const V0 = Math.min(0, ...ts.map(t => t.v0)) - pad, V1 = Math.max(w.h, ...ts.map(t => t.v1)) + pad;
  const f = (x) => x.toFixed(3), r = (u0, u1, v0, v1, a) => `<rect x="${f(u0 - U0)}" y="${f(V1 - v1)}" width="${f(u1 - u0)}" height="${f(v1 - v0)}" ${a}/>`;
  const order = ts.map((t, i) => i).filter(i => i !== pj.k).concat(pj.k), fs = Math.min(P.cw, P.ch) * 0.3;
  return `<svg class="pj-map" viewBox="0 0 ${f(U1 - U0)} ${f(V1 - V0)}" role="img" aria-label="The wall, and where each picture goes">
    ${r(0, w.len, 0, w.h, 'class="pj-wall"')}${w.ops.map(o => r(o.u0, o.u1, o.v0, o.v1, 'class="pj-op"')).join('')}
    ${order.map(i => { const t = ts[i]; return r(t.u0, t.u1, t.v0, t.v1, `class="pj-tile${i === pj.k ? ' on' : ''}"`)
      + (ts.length > 1 ? `<text x="${f((t.u0 + t.u1) / 2 - U0)}" y="${f(V1 - (t.v0 + t.v1) / 2)}" font-size="${f(fs)}">${i + 1}</text>` : ''); }).join('')}
  </svg>`;
}
/* The picture showing, fitted to the stage with room for the buttons over it. */
function pjDrawView() {
  const cv = $('pj-view'), st = $('pj-stage'), dpr = Math.min(2, window.devicePixelRatio || 1), W = st.clientWidth, H = st.clientHeight;
  if (!W || !H) return;
  cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  const g = cv.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, cv.width, cv.height);
  const img = pjImage(pj.k); if (!img) return;
  const top = 60, bot = 64, side = 16, k = Math.min((W - 2 * side) / img.width, (H - top - bot) / img.height);
  if (k <= 0) return;
  const w = img.width * k, h = img.height * k, x = (W - w) / 2, y = top + (H - top - bot - h) / 2;
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, x * dpr, y * dpr, w * dpr, h * dpr);
  g.strokeStyle = '#3a3a3a'; g.lineWidth = dpr; g.strokeRect(x * dpr - dpr / 2, y * dpr - dpr / 2, w * dpr + dpr, h * dpr + dpr);
}

/* ---------- Full screen, for the projector ---------- */
function pjAlign(k) {
  return pj.align[k] || (pj.align[k] = { dx: 0, dy: 0, s: pj.last.s, r: pj.last.r });   // a new picture starts at the last one's size and turn
}
function pjFull(on) {
  const el = $('pj-full');
  if (on) {
    if (!pjImage(pj.k)) return;
    pj.full = true; el.hidden = false;
    pjDrawFull(); pjKeysShow();
    if (el.requestFullscreen) el.requestFullscreen().then(() => pjDrawFull(), () => {});   // refused (in a frame, say): it still fills the window
    return;
  }
  pj.full = false; el.hidden = true;
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  $('pj-info').querySelector('[data-pj="full"]')?.focus();
}
function pjDrawFull() {
  const cv = $('pj-fc'), dpr = window.devicePixelRatio || 1, W = Math.round(cv.clientWidth * dpr), H = Math.round(cv.clientHeight * dpr);
  if (!W || !H) return;
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const img = pjImage(pj.k); if (!img) return;
  const a = pjAlign(pj.k), k = Math.min(W / img.width, H / img.height) * a.s;
  g.translate(W / 2 + a.dx * dpr, H / 2 + a.dy * dpr); g.rotate(a.r * Math.PI / 180); g.scale(k, k);
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, -img.width / 2, -img.height / 2);
}
function pjKeysShow() {
  const el = $('pj-keys'), n = pj.plan.tiles.length;
  el.innerHTML = `<b>${pj.show === 'guide' ? 'Guide' : 'Result'}${n > 1 ? ` · picture ${pj.k + 1} of ${n}` : ''}</b><br>
    Arrow keys move it (with Shift, faster) · + and − size it · [ and ] turn it · 0 puts it back<br>
    G guide or result${n > 1 ? ' · N or Page Down next picture · P or Page Up the one before' : ''} · H these keys · Esc leaves`;
  el.removeAttribute('data-off');
  clearTimeout(pjKeysTimer);
  pjKeysTimer = setTimeout(() => el.setAttribute('data-off', ''), 6000);
}
function pjFullKey(e) {
  const a = pjAlign(pj.k), k = e.key, step = e.shiftKey ? 10 : 1;
  if (k === 'ArrowLeft') a.dx -= step; else if (k === 'ArrowRight') a.dx += step;
  else if (k === 'ArrowUp') a.dy -= step; else if (k === 'ArrowDown') a.dy += step;
  else if (k === '+' || k === '=') a.s *= 1.003; else if (k === '-' || k === '_') a.s /= 1.003;
  else if (k === ']') a.r += 0.1; else if (k === '[') a.r -= 0.1;
  else if (k === '0') Object.assign(a, { dx: 0, dy: 0, s: 1, r: 0 });
  else if (k === 'PageDown' || k === 'n' || k === 'N' || k === ' ') { pjGo(1); return true; }
  else if (k === 'PageUp' || k === 'p' || k === 'P') { pjGo(-1); return true; }
  else if (k === 'g' || k === 'G') { pjShow(pj.show === 'guide' ? 'result' : 'guide'); return true; }
  else if (k === 'h' || k === 'H' || k === '?') { pjKeysShow(); return true; }
  else if (k === 'Escape') { pjFull(false); return true; }
  else return false;
  pj.last = { s: a.s, r: a.r };
  pjDrawFull();
  return true;
}

/* ---------- Saving the pictures ---------- */
async function pjDownload(all) {
  if (!S.downloads) { toast('Downloading files isn’t available here.'); return; }
  const P = pj.plan, n = P.tiles.length, ks = all ? P.tiles.map((_, i) => i) : [pj.k];
  const room = (pj.r.name || 'room').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'room';
  try {
    for (const k of ks) for (const what of ['guide', 'result']) {
      const blob = await new Promise((res) => pjImage(k, what).toBlob(res, 'image/png'));
      await S.downloads.save({ filename: `${room}-${pj.wid}-wall${n > 1 ? `-${k + 1}-of-${n}` : ''}-${what}.png`, data: blob });
    }
    toast(ks.length > 1 ? `Downloaded ${ks.length * 2} pictures: a guide and a result for each.` : 'Downloaded the guide and the result.');
  } catch (er) { toast('The pictures couldn’t be downloaded.'); }
}

$('pj-close').addEventListener('click', closeProjector);
$('pj-prev').addEventListener('click', () => pjGo(-1));
$('pj-next').addEventListener('click', () => pjGo(1));
$('pj-stage').addEventListener('click', (e) => { const b = e.target.closest('[data-pjshow]'); if (b && pj) pjShow(b.dataset.pjshow); });
$('pj-info').addEventListener('change', (e) => {
  const f = e.target.closest('[data-pjf]'), v = f ? +f.value : NaN;
  if (!pj || !Number.isFinite(v) || v <= 0) return;
  pjSet(f.dataset.pjf === 'throw' ? { throw: v } : { dist: v / 100 }, f.dataset.pjf);
});
$('pj-info').addEventListener('click', (e) => {
  if (!pj) return;
  const a = e.target.closest('[data-pjaspect]');
  if (a) { pjSet({ aspect: a.dataset.pjaspect }); $('pj-info').querySelector(`[data-pjaspect="${a.dataset.pjaspect}"]`)?.focus(); return; }
  const b = e.target.closest('[data-pj]'); if (!b) return;
  if (b.dataset.pj === 'full') pjFull(true); else if (b.dataset.pj === 'dl') pjDownload(false); else if (b.dataset.pj === 'dlall') pjDownload(true);
});
$('pj-full').addEventListener('click', () => { if (pj) pjKeysShow(); });
document.addEventListener('fullscreenchange', () => { if (pj && pj.full && !document.fullscreenElement && document.fullscreenEnabled) pjFull(false); else if (pj && pj.full) pjDrawFull(); });
window.addEventListener('resize', () => { if (pj && pj.full) pjDrawFull(); });
new ResizeObserver(() => { if (pj && !$('pj').hidden) pjDrawView(); }).observe($('pj-stage'));
/* While it's open, the keys are its own: in full screen they line the picture up; otherwise Escape closes it, ← → change pictures
   and G changes what's shown (not while typing in a field). The studio's shortcuts wait. */
window.addEventListener('keydown', (e) => {
  if (!pj || $('pj').hidden || !$('dlg').hidden) return;
  e.stopPropagation();
  if (pj.full) { if (pjFullKey(e)) e.preventDefault(); return; }
  if (e.key === 'Escape') { e.preventDefault(); closeProjector(); return; }
  if (e.target.closest && e.target.closest('input, select, textarea')) return;
  if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); pjGo(1); }
  else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); pjGo(-1); }
  else if (e.key === 'g' || e.key === 'G') pjShow(pj.show === 'guide' ? 'result' : 'guide');
}, true);
