/* A cut through a piece, drawn flat with its guides over it, for checking by eye that everything lines up: a measured grid; centre lines
   and marks; for one fixing its holes' width and depth and how far they are from the edges; the right angle where two boards meet; the
   height of every row; and how far each drawer slides and each door swings, its radius and angle. Node writes it as SVG text, the page
   builds the same shapes. A piece and what holds it are takeApart's (kobo.mjs) and fixings.mjs's. */
import { boardsOf } from './fixings.mjs';
const AX = [0, 1, 2], lo = (p, k) => p.c[k] - p.b[k] / 2, hi = (p, k) => p.c[k] + p.b[k] / 2, thin = (p) => p.b.indexOf(Math.min(...p.b)), r2 = (v) => Math.round(v * 100) / 100 + 0;
const mm = (v) => String(Math.round(v * 10) / 10), cm = (v) => String(Math.round(v) / 10), put3 = (q, ...set) => { const v = q.slice(); for (const [i, x] of set) v[i] = x; return v; };
/* Which way each cut is looked at, by the axis it's square to: from the left side (the front to the right), from above (the front at the
   bottom), from the front. u across the picture, v up it. */
const VIEWS = [{ u: 2, v: 1, say: 'from the side' }, { u: 0, v: 2, down: true, say: 'from above' }, { u: 0, v: 1, say: 'from the front' }];
/* Where a point of the picture is in the piece. */
export const placeAt = (k, at, x, y) => { const V = VIEWS[k], q = [0, 0, 0]; q[k] = at; q[V.u] = x; q[V.v] = V.down ? y : -y; return q; };
const WOOD = { fill: '#efe3cb', stroke: '#6d5f45' }, METAL = { fill: '#b4bcc1', stroke: '#30363a' }, PIN = { fill: '#c08a4c', stroke: '#4d3416' }, AIR = { fill: '#ffffff', stroke: '#8f7f60' }, INK = '#141414', MID = '#2c6b58', MUTE = '#6a6a66';
const CLOSE = 420;                                               // a window narrower than this many mm shows every hole's own middle

/* The cut that shows a fixing: { k, at, mid }, k the axis it's square to, at where along it, mid the middle of what to look at. Left to
   itself, along the fixing and square to its joint, so both boards show their thickness; a cam lock is seen as a circle, with its bolt
   and the pins beside it. Asked for from another side (k), the same fixing from there. */
export function cutThrough(t, hold, f, k = null) {
  const P = t.parts, len = Math.max(...hold.kinds[f.k].bits.map(b => b[1])), on = boardsOf(t, hold, f), end = on.find(i => thin(P[i]) !== f.a), cam = /^cam/.test(f.k), mid = f.c.slice();
  if (k === null) k = cam ? f.a : end !== undefined ? 3 - f.a - thin(P[end]) : f.a === 2 ? 1 : 2;
  mid[f.a] += f.s * len / 2; if (k !== f.a) return { k, at: f.c[k], mid };
  const p = P[on.find(i => thin(P[i]) === f.a) ?? on[0]], [a, z] = [f.c[k], f.c[k] + f.s * len].sort((x, y) => x - y);
  return { k, at: !p ? mid[k] : cam ? p.c[k] : r2((Math.max(a, lo(p, k)) + Math.min(z, hi(p, k))) / 2), mid };
}

/* The pen the guides are drawn with, the same over a cut and over the 3D: it adds shapes ([tag, attributes, text]) to els, from flat points,
   line being how big a pixel is there. A text on a white edge, a line, a centre line (long dash, dot), a cross on a middle, a size between
   two places, and how something opens. */
export function pen(els, line = 1) {
  const put = (tag, a, text) => els.push(text === undefined ? [tag, a] : [tag, a, text]), s = (p) => p.map(r2).join(' '), type = 13 * line, green = { stroke: MID, 'stroke-width': r2(line * 1.4) };
  const words = (x, y, text, o = {}) => put('text', { x: r2(x), y: r2(y), 'font-size': r2(type), fill: INK, stroke: '#ffffff', 'stroke-width': r2(line * 3.5), 'stroke-linejoin': 'round', 'paint-order': 'stroke', ...o }, text);
  const stroke = (d, o = {}) => put('path', { d, stroke: INK, 'stroke-width': r2(line), fill: 'none', ...o });
  const middle = (a, b) => stroke(`M${s(a)}L${s(b)}`, { stroke: MID, 'stroke-width': r2(line * 1.2), 'stroke-dasharray': s([9, 2.5, 2, 2.5].map(v => v * line)) });
  const cross = ([x, y], r) => { middle([x - r, y], [x + r, y]); middle([x, y - r], [x, y + r]); };
  // a size between A and B, its line moved off them by so many pixels; its number in the middle, or past B when there's no room between
  const between = (A, B, [ox, oy], text) => {
    const L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < line * 2) return;
    const d = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], to = (p, x, y) => [p[0] + (ox - d[1] * x + d[0] * y) * line, p[1] + (oy + d[0] * x + d[1] * y) * line], tick = (p) => `M${s(to(p, 4, -4))}L${s(to(p, -4, 4))}`;
    if (ox || oy) stroke(`M${s(A)}L${s(to(A, 0, 0))}M${s(B)}L${s(to(B, 0, 0))}`, { opacity: 0.4 }); stroke(`M${s(to(A, 0, 0))}L${s(to(B, 0, 0))}${tick(A)}${tick(B)}`);
    const flat = Math.abs(d[0]) > 0.7, half = flat ? 4 * text.length + 4 : 9, m = L / line >= 2 * half ? to(A, 0, L / line / 2) : to(B, 0, half + 5); words(m[0], m[1] + type * 0.35, text, { 'text-anchor': 'middle' });
  };
  // how something opens (a move of takeApart's), on: where a place in the piece shows: a drawer's way out, a door's radius, its angle and its edge's path
  const opens = (m, on) => {
    const path = m.path.map(on), last = path[path.length - 1], say = ([x, y], text, o = {}) => words(x, y + type * 0.35, text, { fill: MID, 'text-anchor': 'middle', ...o });
    if (m.kind === 'slide' || m.kind === 'glide') {
      const [a, b] = path, L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], tip = (x) => `M${s(b)}L${s([b[0] - (d[0] * 7 + d[1] * x) * line, b[1] - (d[1] * 7 - d[0] * x) * line])}`, up = Math.abs(d[1]) > 0.7;
      stroke(`M${s(a)}L${s(b)}${tip(4)}${tip(-4)}`, green); say([(a[0] + b[0]) / 2 + (up ? 8 * line : 0), (a[1] + b[1]) / 2 - (up ? 0 : 11 * line)], `${cm(m.r)} cm`, up ? { 'text-anchor': 'start' } : {}); return;
    }
    stroke('M' + path.map(s).join('L'), green); if (m.kind === 'fold') return;
    const c = on(m.c), out = (q, x) => on(q.map((v, i) => m.c[i] + (v - m.c[i]) * x)), small = Math.min(0.5, 24 * line / Math.max(line, Math.hypot(path[0][0] - c[0], path[0][1] - c[1])));
    stroke(`M${s(c)}L${s(last)}`, green); cross(c, 9 * line); stroke('M' + m.path.map(q => s(out(q, small))).join('L'), { stroke: MID });
    // its angle and its radius, one under the other when they'd run together
    const A = out(m.path[Math.floor(m.path.length / 2)], Math.min(0.8, small * 1.7)), B = out(m.path[m.path.length - 1], 0.6); if (Math.abs(A[1] - B[1]) < type * 1.2 && Math.abs(A[0] - B[0]) < type * 4.5) A[1] = B[1] + type * (A[1] < B[1] ? -1.25 : 1.25);
    say(A, `${m.angle}°`); say(B, `R ${cm(m.r)} cm`);
  };
  return { put, words, stroke, middle, cross, between, opens, green };
}

/* The shapes in a cut square to axis k at `at`: { box: [left, top, width, height], els: [[tag, attributes, text]] }, in millimetres, up the
   picture being minus. mid and wide: the middle of the window and its width (null: the whole piece); tall: its height over its width; px:
   how wide it's shown, for lines a pixel wide and numbers that can be read; focus: a fixing to measure; ring: a place to ring in red;
   guides: false for the bare cut; room: how many pixels to keep clear round the whole piece, across and up and down. */
export function section(t, hold, { k, at, mid = null, wide = null, tall = 0.8, ring = null, px = 420, focus = null, guides = true, room = [112, 84] }) {
  const P = t.parts, V = VIEWS[k], els = [], at2 = (q) => [q[V.u], V.down ? q[V.v] : -q[V.v]], size = [t.size[0], t.size[2], t.size[1]];
  const moves = wide ? [] : (t.moves || []).filter(m => m.lo[k] <= at && m.hi[k] >= at && (m.kind === 'slide' ? k !== 2 : m.kind === 'glide' ? k !== 0 : m.a === k));
  // the window: the one asked for, or the whole piece with the ways its doors and drawers open and room round it for its sizes
  const all = [[-size[V.u] / 2, V.down ? -size[2] / 2 : -size[1]], [size[V.u] / 2, V.down ? size[2] / 2 : 0], ...moves.flatMap(m => m.path.map(at2))], [xa, ya, xz, yz] = [Math.min(...all.map(p => p[0])), Math.min(...all.map(p => p[1])), Math.max(...all.map(p => p[0])), Math.max(...all.map(p => p[1]))];
  const line = wide ? wide / px : Math.max((xz - xa) / (px - room[0]), (yz - ya) / (px * tall - room[1])), w = line * px, h = w * tall, [cx, cy] = wide && mid ? at2(mid) : [(xa + xz) / 2, (ya + yz) / 2], x0 = cx - w / 2, y0 = cy - h / 2;
  const { put, words, stroke, middle, cross, between: size2, opens, green } = pen(els, line), s = (p) => p.map(r2).join(' '), seen = (x, y, W, H) => x < x0 + w && x + W > x0 && y < y0 + h && y + H > y0;
  const rect = (a, b, o) => { const [ax, ay] = at2(a), [bx, by] = at2(b), x = Math.min(ax, bx), y = Math.min(ay, by), W = Math.abs(ax - bx), H = Math.abs(ay - by); if (seen(x, y, W, H)) put('rect', { x: r2(x), y: r2(y), width: r2(W), height: r2(H), 'stroke-width': r2(line), ...o }); };
  // a round thing lying along axis a, from `from` to `to` past q, as this cut sees it: a circle end on, else as wide as the cut goes through it
  const round = (q, a, s, from, to, d, o, d2 = d) => {
    if (a === k) { const x = (at - q[k]) * s, [X, Y] = at2(q); if (x >= from - 0.01 && x <= to + 0.01 && seen(X - d, Y - d, 2 * d, 2 * d)) put('circle', { cx: r2(X), cy: r2(Y), r: r2(d / 2), 'stroke-width': r2(line), ...o }); return; }
    const off = Math.abs(q[k] - at), side = 3 - a - k, half = (v) => Math.sqrt(Math.max(0, v * v / 4 - off * off)); if (off >= Math.max(d, d2) / 2) return;
    const pt = (x, y) => put3(q, [a, q[a] + s * x], [side, q[side] + y]);
    if (d === d2) rect(pt(from, -half(d)), pt(to, half(d)), o);
    else put('path', { d: 'M' + [pt(from, -half(d)), pt(from, half(d)), pt(to, half(d2)), pt(to, -half(d2))].map(v => at2(v).map(r2).join(' ')).join('L') + 'Z', 'stroke-width': r2(line), ...o });
  };
  for (const p of P) if (p.b && lo(p, k) <= at && hi(p, k) >= at) rect(p.c.map((v, i) => v - p.b[i] / 2), p.c.map((v, i) => v + p.b[i] / 2), p.cut ? WOOD : METAL);
  // the holes, as empty as they are, then what's in them
  for (const q of hold.holes) { round(q.c, q.a, q.s, 0, q.deep, q.d, AIR); if (q.sink) round(q.c, q.a, q.s, 0, (q.sink - q.d) / 2, q.sink, AIR, q.d); }
  // what isn't a box (runners, hinges, wheels): the line the cut makes round it
  const cuts = [];
  for (const p of P) {
    if (p.b) continue;
    const { p: C, i: I } = t.shapes[p.s], pt = (i) => { let v = [C[3 * i], C[3 * i + 1], C[3 * i + 2]]; if (p.q) { const [a, b, c, d] = p.q, cr = (m, n) => [m[1] * n[2] - m[2] * n[1], m[2] * n[0] - m[0] * n[2], m[0] * n[1] - m[1] * n[0]], e = cr([a, b, c], v).map(x => 2 * x), g = cr([a, b, c], e); v = v.map((x, j) => x + d * e[j] + g[j]); } return v.map((x, j) => x + p.c[j]); };
    for (let n = 0; n < I.length; n += 3) {
      const tri = [pt(I[n]), pt(I[n + 1]), pt(I[n + 2])], hit = [];
      for (let e = 0; e < 3; e++) { const a = tri[e], b = tri[(e + 1) % 3]; if ((a[k] - at) * (b[k] - at) < 0) { const x = (at - a[k]) / (b[k] - a[k]); hit.push(a.map((v, j) => v + (b[j] - v) * x)); } }
      if (hit.length === 2) cuts.push('M' + hit.map(v => at2(v).map(r2).join(' ')).join('L'));
    }
  }
  if (cuts.length) put('path', { d: cuts.join(''), fill: 'none', stroke: METAL.stroke, 'stroke-width': r2(line * 1.4) });
  for (const f of hold.fix) for (const [a, b, d, grips, to = d] of hold.kinds[f.k].bits) round(f.c, f.a, f.s, a, b, d, { ...(f.k === 'pin' ? PIN : METAL), ...(grips ? { 'stroke-dasharray': `${r2(line * 3)} ${r2(line * 1.5)}` } : {}) }, to);

  // the grid: a line every centimetre close up, every ten when the whole piece shows, counted from the piece's left (or its front) and the floor
  const step = w > 500 ? 100 : 10, zero = [k === 0 ? size[2] / 2 : -size[0] / 2, V.down ? size[2] / 2 : 0], every = [1, 2, 5, 10, 20].find(n => n * step / line >= 44) || 50, type = 13 * line;
  const rule = (d, main) => put('path', { d, stroke: INK, 'stroke-width': r2(line * 0.7), opacity: main ? 0.26 : 0.09 }), number = (n) => String(Math.abs(n * step / 10));
  if (guides) for (let n = Math.ceil((x0 - zero[0]) / step); zero[0] + n * step < x0 + w; n++) { const x = r2(zero[0] + n * step), main = n % every === 0; rule(`M${x} ${r2(y0)}V${r2(y0 + h)}`, main); if (main && x + line * (6 + 8 * number(n).length) < x0 + w) words(x + line * 3, y0 + h - line * 5, number(n), { fill: MUTE }); }
  if (guides) for (let n = Math.ceil((y0 - zero[1]) / step); zero[1] + n * step < y0 + h; n++) { const y = r2(zero[1] + n * step), main = n % every === 0; rule(`M${r2(x0)} ${y}H${r2(x0 + w)}`, main); if (main && y < y0 + h - 24 * line && y > y0 + 16 * line) words(x0 + line * 3, y - line * 3, number(n), { fill: MUTE }); }

  // the guides, drawn over it: between, a size between two places in the piece
  const between = (a, b, off, text) => size2(at2(a), at2(b), off, text);
  // close up, the middle of every hole in the cut: a cross on one seen end on, a line along any other
  if (guides && wide && wide <= CLOSE) for (const q of hold.holes) {
    const x = (at - q.c[k]) * q.s, out = q.d * 0.3 + 4 * line, [X, Y] = at2(q.c), r = q.a === k ? q.d : q.deep + q.d; if (!seen(X - r, Y - r, 2 * r, 2 * r)) continue;
    if (q.a === k) { if (x >= -0.01 && x <= q.deep + 0.01) cross(at2(q.c), q.d / 2 + out); } else if (Math.abs(q.c[k] - at) < 0.3) middle(at2(put3(q.c, [q.a, q.c[q.a] - q.s * out])), at2(put3(q.c, [q.a, q.c[q.a] + q.s * (q.deep + out)])));
  }
  if (guides && focus) measure(focus); else if (guides && !wide) whole();
  if (ring) { const [x, y] = at2(ring); put('circle', { cx: r2(x), cy: r2(y), r: r2(line * (wide ? 42 : 14)), fill: 'none', stroke: '#b2391b', 'stroke-width': r2(line * 3) }); }
  return { box: [r2(x0), r2(y0), r2(w), r2(h)], els, say: `seen ${V.say}${guides ? `, sizes in ${focus ? 'mm' : 'cm'}, each square ${step / 10} cm` : ''}` };

  /* The whole piece: its middle, how wide and high it is, how high each row, and how what opens opens. */
  function whole() {
    const W = size[V.u] / 2, top = V.down ? -size[2] / 2 : -size[1], foot = V.down ? size[2] / 2 : 0, q = (x, y) => placeAt(k, at, x, y), rows = (t.rows || []).length > 1 && !V.down ? t.rows : [];
    middle([0, top - 14 * line], [0, foot + 14 * line]); if (V.down) middle([-W - 14 * line, 0], [W + 14 * line, 0]);
    between(q(-W, top), q(W, top), [0, -24], cm(2 * W)); const beside = k === 0 && rows.length; between(q(-W, foot), q(-W, top), [beside ? -44 : -20, 0], cm(foot - top)); for (const [a, b] of rows) between(q(beside ? -W : W, -a), q(beside ? -W : W, -b), [beside ? -18 : 20, 0], cm(b - a));
    for (const m of moves) opens(m, at2);
  }
  /* One fixing measured. Seen along its length: how wide and deep each of its holes is, where across the boards it runs, and the right
     angle to the joint. Seen end on: its radius, and how far its middle is from the edges, or from the next ones along the joint. */
  function measure(f) {
    const a = f.a, len = Math.max(...hold.kinds[f.k].bits.map(b => b[1])), on = boardsOf(t, hold, f), [f0, f1] = [f.c[a], f.c[a] + f.s * len].sort((x, y) => x - y), end = (q) => q.c[a] + q.s * q.deep;
    const own = hold.holes.filter(q => q.a === a && AX.every(i => i === a || Math.abs(q.c[i] - f.c[i]) < 0.15) && Math.min(q.c[a], end(q)) < f1 && Math.max(q.c[a], end(q)) > f0), round2 = Math.max(4, ...own.map(q => q.sink || q.d)) / 2 / line;
    if (a !== k) {
      const b = 3 - a - k, flat = V.u === a, q3 = (x, y = f.c[b]) => put3(f.c, [a, x], [b, y]), off = (n) => (flat ? [0, n] : [-n, 0]);          // along the fixing, across it, and so many pixels to its near side
      for (const q of own) {
        between(q3(q.c[a]), q3(end(q)), off(round2 + 14), mm(q.deep)); const [x, y] = at2(q3((q.c[a] + end(q)) / 2));
        if (flat) words(x, y - (round2 + 7) * line, `Ø${mm(q.d)}`, { 'text-anchor': 'middle' }); else words(x + (round2 + 7) * line, y + type * 0.35, `Ø${mm(q.d)}`);
      }
      const joint = on.length > 1 ? (f.s > 0 ? hi(P[on[0]], a) : lo(P[on[0]], a)) : null, cam = hold.holes.find(q => q.k === 'cam' && Math.abs(q.c[k] - at) < 0.15 && Math.abs(q.c[a] - f.c[a]) < 3 && P[q.p].cut && on.includes(q.p));
      if (cam) between(q3(joint), q3(cam.c[a]), off(-(round2 + 44)), mm(Math.abs(cam.c[a] - joint)));
      for (const q of own) {
        const p = P[q.p], [l, u] = [lo(p, b), hi(p, b)];
        // across a board drilled in its end, past the hole's bottom (and the cam's); beside one drilled in its face, to its nearest edge
        if (thin(p) === b) { const x = (cam && cam.p === q.p ? cam.c[a] + q.s * (cam.d / 2) : end(q)) + q.s * 12 * line; between(q3(x), q3(x, l), [0, 0], mm(f.c[b] - l)); between(q3(x), q3(x, u), [0, 0], mm(u - f.c[b])); }
        else { const near = f.c[b] - l < u - f.c[b] ? l : u, x = Math.abs(q.deep - p.b[a]) < 0.1 ? q.c[a] : q.s > 0 ? hi(p, a) : lo(p, a), out = Math.sign(x - p.c[a]) * 14, [dx, dy] = at2(put3([0, 0, 0], [a, out])); if (Math.abs(near - f.c[b]) < w * 0.45) between(q3(x), q3(x, near), [dx, dy], mm(Math.abs(near - f.c[b]))); }
      }
      if (joint !== null) { const [x, y] = at2(q3(joint)), [dx, dy] = at2(put3([0, 0, 0], [a, -f.s])), r = 9 * line; stroke(`M${s([x + dx * r, y + dy * r])}L${s([x + dx * r + dy * r, y + dy * r + dx * r])}L${s([x + dy * r, y + dx * r])}`, green); }
      return;
    }
    const q = own.find(q => (at - q.c[k]) * q.s >= -0.1 && (at - q.c[k]) * q.s <= q.deep + 0.1); if (!q) return;
    const p = P[q.p], [x, y] = at2(q.c), r = q.d / 2, e = Math.SQRT1_2 * r; stroke(`M${s([x, y])}L${s([x + e, y - e])}`, green); words(x + e + 3 * line, y - e - 2 * line, `R${Math.round(r * 100) / 100}`, { fill: MID });
    // a cam: along its joint, the edge, its bolt and the pins; and how far in from the joint. Anything else: from the nearest edges
    const bolt = q.k === 'cam' && hold.holes.filter(o => o.p === q.p && o.a !== k && Math.abs(o.c[3 - k - o.a] - q.c[3 - k - o.a]) < 0.1 && (o.k === 'bolt' || o.k === 'double')).sort((m, n) => Math.abs(m.c[m.a] - q.c[m.a]) - Math.abs(n.c[n.a] - q.c[n.a]))[0];
    if (bolt) {
      const b = bolt.a, run = 3 - k - b, x = q.c[b] + bolt.s * (r + 12 * line), row = [...new Set([lo(p, run), hi(p, run), ...hold.holes.filter(o => o.p === q.p && o.a === b && Math.abs(o.c[b] - bolt.c[b]) < 0.1).map(o => o.c[run])])].sort((m, n) => m - n), flat = V.u === b;
      row.slice(1).forEach((v, i) => between(put3(q.c, [b, x], [run, row[i]]), put3(q.c, [b, x], [run, v]), [0, 0], mm(v - row[i])));
      between(put3(q.c, [b, bolt.c[b]]), q.c, flat ? [0, -(r / line + 14)] : [-(r / line + 14), 0], mm(Math.abs(q.c[b] - bolt.c[b])));
    } else for (const i of [V.u, V.v]) { const near = q.c[i] - lo(p, i) < hi(p, i) - q.c[i] ? lo(p, i) : hi(p, i); if (Math.abs(near - q.c[i]) < w * 0.48) between(q.c, put3(q.c, [i, near]), i === V.u ? [0, r / line + 14] : [-(r / line + 14), 0], mm(Math.abs(near - q.c[i]))); }
  }
}
/* The same, as SVG text. */
export const svg = ({ box, els }, px = 420) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.join(' ')}" width="${px}" height="${Math.round(px * box[3] / box[2])}" font-family="sans-serif" style="background:#fff">` + els.map(([tag, a, text]) => `<${tag} ${Object.entries(a).map(([k, v]) => `${k}="${v}"`).join(' ')}${text === undefined ? '/>' : `>${text}</${tag}>`}`).join('') + '</svg>';
