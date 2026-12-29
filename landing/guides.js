/* The moving drawings and the sums in kobo.design's guides (hinges, drawer runners; the pages are written by tools/guide-pages.mjs).
   Each drawing is a plain function of where its slider is and what was chosen, and gives SVG text back. The build calls the same
   functions for the picture each page is served with, so a page is whole without this script and nothing moves out of step with it.
   Sizes are the makers', in millimetres; what goes on inside a mechanism is simplified, and the pages say so.
   A figure: seg (its choices), slide (its slider's name), play ('there', open and shut again, or 'once'), inputs (its own sliders:
   key, least, most, step, first, name, unit), draw(v, T, n, d) and out(v, T, n, d), its lines of numbers. T(en, es) picks the words,
   n(x, decimals) writes a number as the language does, d is what the page passes in from the hardware library. */

const G = 9.81, rad = (d) => d * Math.PI / 180, mix = (a, b, t) => a + (b - a) * t, part = (t, a, b) => Math.max(0, Math.min(1, (t - a) / (b - a)));
const r1 = (x) => Math.round(x * 100) / 100;
const C = { wood: '#e6d3b1', line: '#a58a5c', door: '#d3b988', metal: '#c3cac7', dark: '#7d8884', hole: '#fffdf8', ink: '#141414', muted: '#6a6a66', rule: '#e7e7e4', green: '#2c6b58', mid: '#6aa892', soft: '#e8f2ee', clay: '#a5543f' };

/* The pens for a drawing w wide: u is a 360th of it, so lines and letters look alike at any scale. */
function pens(w) {
  const u = w / 360, st = (s, k = 1.2) => `stroke="${s}" stroke-width="${r1(k * u)}" stroke-linejoin="round"`;
  const box = (f, s) => (x, y, bw, bh, more = '') => `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(Math.max(0, bw))}" height="${r1(Math.max(0, bh))}" fill="${f}" ${st(s)} ${more}/>`;
  const text = (x, y, s, { at = 'middle', fill = C.muted, size = 11.5, bold = false, mono = false } = {}) =>
    `<text x="${r1(x)}" y="${r1(y)}" font-size="${r1(size * u)}" text-anchor="${at}" fill="${fill}"${bold ? ' font-weight="600"' : ''}${mono ? ' class="m"' : ''}>${s}</text>`;
  return {
    u, st, text, wood: box(C.wood, C.line), door: box(C.door, C.line), metal: box(C.metal, C.dark), hole: box(C.hole, C.line),
    dot: (x, y, r, f = C.metal, s = C.dark) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(r)}" fill="${f}" ${st(s)}/>`,
    bar: (pts, bw, col = C.dark) => `<polyline points="${pts.map(q => q.map(r1).join(',')).join(' ')}" fill="none" stroke="${col}" stroke-width="${r1(bw)}" stroke-linecap="round" stroke-linejoin="round"/>`,
    dash: (x1, y1, x2, y2, col = C.dark) => `<path d="M${r1(x1)} ${r1(y1)}L${r1(x2)} ${r1(y2)}" fill="none" ${st(col, 1)} stroke-dasharray="${r1(3 * u)} ${r1(3 * u)}"/>`,
    // a size between two points, a tick at each end; its words above a level one, beside an upright one (side: 1 right, -1 left)
    size: (x1, y1, x2, y2, s, { side = 1, below = false } = {}) => {
      const up = Math.abs(x2 - x1) < Math.abs(y2 - y1), k = 3.5 * u;
      return `<path d="M${r1(x1)} ${r1(y1)}L${r1(x2)} ${r1(y2)}M${r1(x1 - k)} ${r1(y1 + k)}l${r1(2 * k)} ${r1(-2 * k)}M${r1(x2 - k)} ${r1(y2 + k)}l${r1(2 * k)} ${r1(-2 * k)}" ${st(C.green, 1.1)} fill="none"/>`
        + text(up ? x1 + side * 7 * u : (x1 + x2) / 2, up ? (y1 + y2) / 2 + 4 * u : below ? y1 + 14 * u : y1 - 6 * u, s, { at: up ? (side > 0 ? 'start' : 'end') : 'middle', fill: C.green, bold: true, mono: true });
    },
    arrow: (x, y, dx, dy, col = C.clay) => {
      const L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, k = 6 * u, X = x + dx, Y = y + dy;
      return `<path d="M${r1(x)} ${r1(y)}L${r1(X)} ${r1(Y)}M${r1(X - ux * k + uy * k * 0.6)} ${r1(Y - uy * k - ux * k * 0.6)}L${r1(X)} ${r1(Y)}L${r1(X - ux * k - uy * k * 0.6)} ${r1(Y - uy * k + ux * k * 0.6)}" fill="none" stroke="${col}" stroke-width="${r1(1.8 * u)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    },
  };
}
const svg = (w, h, inside, label) => `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${label.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">${inside}</svg>`;
const g = (move, inside, more = '') => `<g transform="${move}"${more}>${inside}</g>`;
const turn = (x, y, a) => `translate(${r1(x)} ${r1(y)}) rotate(${r1(a)})`;
/* The knee of two bars, a from A and b from B, on side s of the line between them; straight when they're too far apart. */
function knee(A, B, a, b, s = 1) {
  const dx = B[0] - A[0], dy = B[1] - A[1], d = Math.max(1e-6, Math.hypot(dx, dy)), k = Math.min(d, a + b - 1e-6), x = (a * a - b * b + k * k) / (2 * k), h = Math.sqrt(Math.max(0, a * a - x * x));
  return [A[0] + (dx * x - s * dy * h) / d, A[1] + (dy * x + s * dx * h) / d];
}

/* ---------- The sums (each held by infra/test/guides.test.mjs) ---------- */
/* How many cup hinges a door takes by Emuca's chart, for doors up to 60 cm wide; null past it. As hingeCount in src/hardware.js. */
export function hingesFor(h, kg) {
  const byH = h <= 0.9 ? 2 : h <= 1.6 ? 3 : h <= 2 ? 4 : h <= 2.4 ? 5 : null, byKg = kg <= 8 ? 2 : kg <= 13 ? 3 : kg <= 17 ? 4 : kg <= 20 ? 5 : null;
  return byH && byKg ? Math.max(byH, byKg) : null;
}
export const HINGE_IN = 0.1;                      // how far the top and bottom hinges sit from the door's ends in the sum: Kobo's own
export const BOARD_KG = 0.018 * 650;              // a square metre of 18 mm melamine-faced chipboard (BOARD_KG_M3 in src/hardware.js)
/* A door w wide and h tall, in metres, that weighs kg: how hard its top hinge is pulled out, in kg. The weight acts half the width
   out from the hinges, and the top and bottom hinges, `apart`, hold it between them. */
export function topPull(w, h, kg) { const apart = h - 2 * HINGE_IN; return { apart, pull: kg * (w / 2) / apart }; }
/* The turning force of a panel len long (metres) and kg heavy, its centre halfway, reach times as far out as when it's level: N·m. */
export const moment = (len, kg, reach = 1) => kg * G * (len / 2) * reach;
/* Emuca's NSDX: one stay or a pair for a flap of height × kg ÷ 2, in kg·cm; 0 under its range, null past it. */
export function flapStaysFor(cm, kg, load) { const v = cm * kg / 2; return v < load.one[0] ? 0 : v <= load.one[1] ? 1 : v <= load.two[1] ? 2 : null; }
/* Emuca's Elbow at 90°: one stay or two for a lid cm deep, from its chart; null past it. */
export function lidStaysFor(cm, kg, c) {
  const k = Math.max(kg, c.kg[0]); if (k > c.kg[c.kg.length - 1]) return null;
  const i = Math.max(0, c.kg.findIndex((q, j) => j < c.kg.length - 1 && k <= c.kg[j + 1])), at = (ys) => ys[i] + (ys[i + 1] - ys[i]) * (k - c.kg[i]) / (c.kg[i + 1] - c.kg[i]);
  return cm <= at(c.one) ? 1 : cm <= at(c.two) ? 2 : null;
}
/* The struts in the drawing: fixed to the cabinet at S and to the door at D, millimetres from the hinge. How far their line passes from
   the hinge with the door a° open, and what each of two must push with to hold the door there, in newtons. */
const STRUT = { S: [-40, 260], D: 80 };
export function strut(len, kg, a) {
  const D = [STRUT.D * Math.sin(rad(a)), STRUT.D * Math.cos(rad(a))], [sx, sy] = STRUT.S, long = Math.hypot(D[0] - sx, D[1] - sy), arm = Math.abs(sx * D[1] - sy * D[0]) / long;
  return { D, long, arm, each: moment(len, kg, Math.sin(rad(a))) / (arm / 1000) / 2 };
}
/* A drawer in a cabinet w wide, its front h tall, on runners 500 mm long with 12.7 mm each side: how many litres it holds full, and
   what it weighs with perL kg in each. As drawerHolds in src/hardware.js, in 18 mm melamine with an 8 mm bottom of hardboard. */
export function drawerFull(w, h, perL) {
  const t = 0.018, tb = 0.008, bw = w - 2 * t - 2 * 0.0127, bd = 0.5, bh = h - 0.04, litres = (bw - 2 * t) * (bd - 2 * t) * (bh - tb) * 1000;
  return { bw, litres, kg: litres * perL + ((w - 2 * t) * h + 2 * bd * bh + 2 * (bw - 2 * t) * bh) * t * 650 + bw * bd * tb * 900 };
}
export const yearsOf = (cycles, aDay) => cycles / (aDay * 365);

/* ---------- Hinges ---------- */
function cup({ t, opt }, T) {
  const W = 260, H = 260, P = pens(W), F = 120, sx = 62, st = 18, dt = 18, A0 = 110, a = rad(A0 * t);
  const x0 = { full: sx + 2, half: sx + st / 2 + 1, inset: sx + st + 2 }[opt], y0 = opt === 'inset' ? F : F + 2 + dt, set = opt === 'inset' ? dt : 0, low = F + (set ? 0 : 20) + 24;
  const c = [x0 + 6 * t, y0 - 12 * t], at = (u, v) => [c[0] + u * Math.cos(a) + v * Math.sin(a), c[1] + u * Math.sin(a) - v * Math.cos(a)];
  const A = [sx + st + 13, F - set - 14], B = at(18, dt - 6), E = knee(A, B, 23, 23, -1), A2 = [A[0] + 5, A[1] - 9], B2 = at(29, dt - 7), E2 = knee(A2, B2, 27, 27, -1), still = t < 0.02;
  const over = { full: [sx + 2, sx + st, T('covers the side', 'tapa el lateral')], half: [sx + st / 2 + 1, sx + st, T('half each', 'mitad cada una')], inset: null }[opt];
  return svg(W, H, P.wood(sx, 14, st, F - 14)
    + (opt === 'half' ? g(`translate(${2 * sx + st} 0) scale(-1 1)`, P.door(x0, F + 2, 60, dt), ' opacity=".45"') : '')
    + g(turn(c[0], c[1], A0 * t), P.door(0, -dt, 130, dt) + P.hole(5, -dt, 35, 12.8) + P.metal(5, -dt - 1, 35, 2))
    + P.metal(sx + st, F - set - 62, 5, 50)
    + `<path d="M${sx + st + 5} ${F - set - 60}H${sx + st + 15}L${A[0] + 7} ${A[1] - 6}L${A[0]} ${A[1] + 3}H${sx + st + 5}Z" fill="${C.metal}" ${P.st(C.dark)}/>`
    + P.bar([A2, E2, B2], 3.2) + P.bar([A, E, B], 3.2) + [A, B, A2, B2].map(q => P.dot(q[0], q[1], 2)).join('')
    + (still ? P.size(x0 + 5, low, x0 + 40, low, '35 mm', { below: true }) + P.text(x0 + 105, y0 - dt - 6, T('Door', 'Puerta')) : P.text(sx + 60, 36, `${Math.round(A0 * t)}°`, { fill: C.green, bold: true, mono: true, size: 15 }))
    + (still && over ? P.text(sx - 6, F + 15, over[2], { at: 'end', fill: C.green, size: 10 }) : '')
    + (still && !over ? P.text(sx - 6, F - 5, T('flush', 'a ras'), { at: 'end', fill: C.green }) : '')
    + P.text(sx - 6, 44, T('Side', 'Lateral'), { at: 'end' }) + P.text(W - 6, 20, T('From above', 'Desde arriba'), { at: 'end' }),
  T(`A cup hinge from above, ${{ full: 'full overlay', half: 'half overlay', inset: 'inset' }[opt]}: the door turns on a four-bar linkage inside its 35 mm cup`,
    `Una bisagra de cazoleta desde arriba, ${{ full: 'recta', half: 'acodada', inset: 'superacodada' }[opt]}: la puerta gira con un mecanismo de cuatro barras dentro de su cazoleta de 35 mm`));
}
/* Where to drill: the cabinet's side and the door laid open flat, their hinge edges towards each other. */
function drill(v, T) {
  const W = 236, H = 172, P = pens(W), y = 86, F = 92, D = 122, cx = D + 5 + 17.5, bore = (x, yy, r) => P.dot(x, yy, r, C.hole, C.line);
  return svg(W, H, P.wood(8, 24, F - 8, 120) + P.door(D, 24, 106, 120)
    + bore(F - 37, y - 16, 2.5) + bore(F - 37, y + 16, 2.5) + bore(cx, y, 17.5) + bore(cx + 6, y - 24, 1.5) + bore(cx + 6, y + 24, 1.5)
    + P.dash(F - 37, y + 20, F - 37, 156) + P.size(F - 37, 156, F, 156, '37 mm', { below: true }) + P.size(F - 48, y - 16, F - 48, y + 16, '32', { side: -1 })
    + P.dash(cx - 17.5, y + 4, cx - 17.5, 134) + P.size(D, 130, cx - 17.5, 130, '') + P.text(D + 9, 141, '3–7 mm', { at: 'start', fill: C.green, bold: true, mono: true })
    + P.size(cx - 17.5, y, cx + 17.5, y, '35 mm') + P.size(cx + 40, y - 24, cx + 40, y + 24, '48') + P.dash(cx + 8, y - 24, cx + 38, y - 24) + P.dash(cx + 8, y + 24, cx + 38, y + 24)
    + P.dash(cx, y - 19, cx, 46) + P.dash(cx + 6, y - 27, cx + 6, 46) + P.text(cx + 10, 45, '6 mm', { at: 'start', fill: C.green, bold: true, mono: true })
    + P.text(50, 16, T('Cabinet side, inside', 'Lateral, por dentro')) + P.text(D + 53, 16, T('Door, back', 'Puerta, por detrás')) + P.text((F + D) / 2, 100, T('front', 'frente'), { size: 9 }),
  T('Where a cup hinge is drilled: a 35 mm cup 3 to 7 mm from the door’s edge, its two screws 48 mm apart and 6 mm behind the cup’s centre; the plate’s two holes 37 mm from the cabinet’s front and 32 mm apart',
    'Dónde se taladra una bisagra de cazoleta: cazoleta de 35 mm a 3–7 mm del canto de la puerta, sus dos tornillos a 48 mm entre sí y 6 mm por detrás del centro; los dos agujeros de la base a 37 mm del frente del mueble y a 32 mm entre sí'));
}
/* The other kinds, each turning about its own pin. */
function kind({ t, opt }, T) {
  const W = 240, H = 170, P = pens(W);
  if (opt === 'butt') {
    const x = 110, y = 92, a = 180 * t;
    return svg(W, H, P.wood(x - 19, 10, 18, 80) + g(turn(x, y, a), P.door(1, -20, 74, 18) + P.metal(0, -20, 1.4, 18)) + P.metal(x - 1.4, y - 20, 1.4, 18) + P.dot(x, y, 4) + P.text(x - 24, 24, T('Side', 'Lateral'), { at: 'end' }) + P.text(W - 4, 160, T('From above', 'Desde arriba'), { at: 'end' }),
      T('A butt hinge from above: two leaves on one pin, the knuckle outside the front', 'Una bisagra de libro desde arriba: dos palas y un eje, con el nudillo fuera del frente'));
  }
  if (opt === 'piano') {
    const x = 70, y = 116, a = -95 * t;
    return svg(W, H, P.wood(x - 48, y, 46, 18) + P.wood(x - 48, y + 18, 18, 34) + `<rect x="${x - 30}" y="${y + 18}" width="180" height="34" fill="${C.wood}" opacity=".4"/>` + g(turn(x, y, a), P.door(2, 0, 104, 18) + P.metal(0, -1, 16, 1.4)) + P.metal(x - 16, y - 1, 16, 1.4) + P.dot(x, y - 1, 3)
      + P.text(x - 24, y - 8, T('Fixed strip', 'Franja fija'), { size: 10 }) + (t < 0.05 ? P.text(x + 58, y - 8, T('Lid', 'Tapa')) : '') + P.text(W - 4, 14, T('From the side', 'De lado'), { at: 'end' }),
    T('A piano hinge from the side: one pin the whole width of a lid', 'Una bisagra de piano de lado: un solo eje a todo lo ancho de la tapa'));
  }
  if (opt === 'fold') {
    const x = 120, y = 120, a = 88 * t, leaf = (s) => `<g transform="translate(${x} ${y}) scale(${s} 1) rotate(${r1(-a)})">${P.door(1, 0, 98, 18)}${P.hole(6, 0, 35, 12)}${P.metal(6, -1, 35, 2.2)}</g>`;
    return svg(W, H, leaf(1) + leaf(-1) + P.bar([[x - 12 * (1 - t), y - 5 - 9 * t], [x, y - 9 + 5 * t], [x + 12 * (1 - t), y - 5 - 9 * t]], 3.6) + P.text(W - 4, 160, T('From above', 'Desde arriba'), { at: 'end' }) + (t < 0.05 ? P.text(x, y - 18, T('Inside', 'Dentro')) : ''),
      T('A centre hinge from above: it joins the two leaves of a folding door, which close back to back', 'Una bisagra central desde arriba: une las dos hojas de una puerta plegable, que se cierran una contra otra'));
  }
  if (opt === 'double') {
    const x = 70, y = 85, a = 88 * Math.sin(2 * Math.PI * t), s = a >= 0 ? 1 : -1, py = y + s * 11;
    return svg(W, H, P.wood(x - 52, y - 9, 48, 18) + g(turn(x, py, a), P.door(4, -9 - s * 11, 66, 18)) + P.bar([[x, y - 11], [x, y + 11]], 2.4, C.metal) + P.dot(x, y - 11, 4.4) + P.dot(x, y + 11, 4.4) + P.text(x - 28, y - 16, T('Frame', 'Marco')) + P.text(W - 4, 162, T('From above', 'Desde arriba'), { at: 'end' }),
      T('A double-action hinge from above: two knuckles, one for each way the door swings', 'Una bisagra de doble acción desde arriba: dos nudillos, uno para cada sentido'));
  }
  const x = 120, y = 112, a = 180 * (1 - t);          // shut, its boards lie face to face
  const barrel = (s) => P.metal(s > 0 ? 1 : -23, 2, 22, 12);
  return svg(W, H, P.wood(x - 101, y, 100, 18) + g(`translate(${x} ${y})`, barrel(-1)) + g(turn(x, y, -a), P.door(1, 0, 100, 18) + barrel(1)) + P.dot(x, y, 2.6) + P.text(x, 150, T('In the edges, from the side', 'En los cantos, de lado')),
    T('A barrel hinge: two cylinders let into the edges of two boards, out of sight when they’re shut', 'Una bisagra cilíndrica: dos cilindros metidos en los cantos de dos tableros, ocultos cuando están cerrados'));
}
function pull(v, T, n) {
  const W = 360, H = 316, P = pens(W), s = 0.1, w = v.w * 10 * s, h = v.h * 10 * s, x = 130, y = 24 + (240 - h) / 2, kg = v.w * v.h / 1e4 * BOARD_KG, q = topPull(v.w / 100, v.h / 100, kg), N = hingesFor(v.h / 100, kg) || 5;
  const at = Array.from({ length: N }, (_, i) => y + 10 + (h - 20) * i / (N - 1)), f = Math.min(44, 12 + q.pull * 1.8);
  return svg(W, H, P.wood(x - 16, 14, 12, 262) + P.door(x, y, w, h) + at.map(Y => P.metal(x - 8, Y - 3.5, 16, 7)).join('')
    + P.dot(x + w / 2, y + h / 2, 3, C.clay, C.clay) + P.arrow(x + w / 2, y + h / 2, 0, Math.min(34, h / 2 - 4)) + P.text(x, y + h + 18, `${n(kg, 1)} kg`, { at: 'start', fill: C.clay, bold: true, mono: true })
    + P.arrow(x + w + 10, at[0], f, 0) + P.text(x + w + 18 + f, at[0] + 4, T('pulled out', 'tira hacia fuera'), { at: 'start', fill: C.clay })
    + P.arrow(x + w + 10 + f, at[N - 1], -f, 0) + P.text(x + w + 18 + f, at[N - 1] + 4, T('pushed in', 'empuja hacia dentro'), { at: 'start', fill: C.clay })
    + P.size(x - 34, at[0], x - 34, at[N - 1], `${n(q.apart * 100)} cm`, { side: -1 }) + P.size(x, 308, x + w / 2, 308, `${n(v.w / 2, 1)} cm`),
  T(`A door seen from the front with its ${N} hinges: its weight pulls the top one out and pushes the bottom one in`, `Una puerta de frente con sus ${N} bisagras: su peso tira de la de arriba hacia fuera y empuja la de abajo hacia dentro`));
}
function pullOut(v, T, n) {
  const kg = v.w * v.h / 1e4 * BOARD_KG, q = topPull(v.w / 100, v.h / 100, kg), N = hingesFor(v.h / 100, kg);
  return [[T('The door weighs', 'La puerta pesa'), `${n(kg, 1)} kg`], [T('Hinges, by Emuca’s chart', 'Bisagras, según Emuca'), N ? String(N) : T('past the chart', 'fuera de la tabla')], [T('Pull on the top hinge', 'Tirón en la de arriba'), `${n(q.pull, 1)} kg (${n(q.pull * G)} N)`]];
}
/* A panel on a level axis: a flap that falls, a lid that lifts, a door that lifts up. */
function level({ t, opt, len, kg }, T, n) {
  const W = 360, H = 262, P = pens(W), s = 0.3, L = len * 10 * s, th = 18 * s;
  const weight = (x, y) => P.dot(x, y, 3, C.clay, C.clay) + P.arrow(x, y, 0, 30);
  if (opt === 'flap') {
    const x = 140, y = 206, a = 90 * t, k = Math.min(1, len / 33), A = [x - 90 * s, y - 235 * s * k], at = (u, q) => [x + u * s * Math.sin(rad(a)) - q * s * Math.cos(rad(a)), y - u * s * Math.cos(rad(a)) - q * s * Math.sin(rad(a))];
    const B = at(170, 6), open = [x + 170 * s, y - 6 * s], half = Math.hypot(open[0] - A[0], open[1] - A[1]) / 2 + 0.5, E = knee(A, B, half, half, 1), M = at(len * 5, -9);
    return svg(W, H, P.wood(20, y - L - th, x - 20, th) + P.wood(20, y, x - 20, th) + P.wood(20, y - L, 3, L) + g(turn(x, y, a), P.door(0, -L, th, L)) + P.bar([A, E], 3.6) + P.bar([E, B], 2.6, C.metal) + P.dot(A[0], A[1], 4) + P.dot(E[0], E[1], 2.4) + P.dot(B[0], B[1], 2.4)
      + P.dot(x, y, 3) + weight(M[0], M[1]) + (M[0] - x > 12 ? P.size(x, 252, M[0], 252, `${n(len / 2 * Math.sin(rad(a)), 1)} cm`) : '') + P.text(x + 4, 20, T('A flap, from the side', 'Abatible, de lado'), { at: 'start' }),
    T('A flap hinged along its bottom, falling level onto a stay', 'Una puerta abatible con el eje abajo, que cae hasta quedar horizontal sobre un compás'));
  }
  if (opt === 'lid') {
    const x = 96, y = 206, a = 90 * t, S = [x + 133 * s, y + 50 * s], c = Math.cos(rad(a)), q = Math.sin(rad(a)), D = [x + 135 * s * c + 14 * s * q, y - 135 * s * q + 14 * s * c], arm = Math.hypot(S[0] - (x + 14 * s), S[1] - (y - 135 * s)) / 2 + 0.6, E = knee(S, D, arm, arm, 1), M = [x + len * 5 * s * c + 9 * s * q, y - len * 5 * s * q + 9 * s * c];
    return svg(W, H, P.wood(x - 22, y, 21, th) + P.wood(x - 22, y + th, th, 40) + `<rect x="${x - 17}" y="${y + th}" width="${r1(L + 14)}" height="40" fill="${C.wood}" opacity=".35"/>` + g(turn(x, y, -a), P.door(0, 0, L, th)) + P.bar([S, E, D], 2.6) + P.dot(S[0], S[1], 2.4) + P.dot(E[0], E[1], 3.6) + P.dot(D[0], D[1], 2.4)
      + P.dot(x, y, 2.4) + weight(M[0], M[1]) + (M[0] - x > 12 ? P.size(x, 258, M[0], 258, `${n(len / 2 * c, 1)} cm`) : '') + P.text(x + 60, 20, T('A lid, from the side', 'Tapa, de lado'), { at: 'start' }),
    T('A lid hinged along its back, lifted upright and held by a stay', 'Una tapa con el eje detrás, que se levanta hasta la vertical y se sujeta con un compás'));
  }
  const x = 140, y = 34, a = 90 * t, z = strut(len / 100, kg, a), S = [x + STRUT.S[0] * s, y + STRUT.S[1] * s], D = [x + z.D[0] * s, y + z.D[1] * s], ux = (S[0] - D[0]) / (z.long * s), uy = (S[1] - D[1]) / (z.long * s), M = [x + len * 5 * s * Math.sin(rad(a)), y + len * 5 * s * Math.cos(rad(a))];
  return svg(W, H, P.wood(20, y - th, x - 20, th) + P.wood(20, y + Math.max(L, 90), x - 20, th) + P.wood(20, y, 3, Math.max(L, 90)) + g(turn(x, y, -a), P.door(0, 0, th, L)) + P.bar([S, D], 1.8, C.dark) + P.bar([D, [D[0] + ux * 150 * s, D[1] + uy * 150 * s]], 5.2, C.dark) + P.dot(S[0], S[1], 2.6) + P.dot(D[0], D[1], 2.6)
    + P.dot(x, y, 3) + weight(M[0], M[1]) + (M[0] - x > 12 ? P.size(x, 240, M[0], 240, `${n(len / 2 * Math.sin(rad(a)), 1)} cm`) : '') + P.text(20, 20, T('A lift-up door, from the side', 'Puerta elevable, de lado'), { at: 'start' }),
  T('A door hinged along its top, held up by gas struts with their rods pointing down', 'Una puerta con el eje arriba, sostenida por pistones de gas con el vástago hacia abajo'));
}
function levelOut({ t, opt, len, kg }, T, n, d) {
  const reach = opt === 'lid' ? Math.cos(rad(90 * t)) : Math.sin(rad(90 * t)), now = moment(len / 100, kg, reach), most = moment(len / 100, kg);
  const list = [[T('Turning force now', 'Momento ahora'), `${n(now, 1)} N·m`], [T('At its most, level', 'Máximo, en horizontal'), `${n(most, 1)} N·m`]];
  if (opt === 'flap') {
    const k = flapStaysFor(len, kg, d.flap);
    list.push([T('Emuca NSDX stays', 'Compases NSDX de Emuca'), k === 0 ? T('too light for them', 'pesa poco para ellos') : k === null ? T('too heavy for a pair', 'demasiado para dos') : k === 1 ? T('one', 'uno') : T('a pair', 'dos')]);
  } else if (opt === 'lid') {
    const k = lidStaysFor(len, kg, d.lid);
    list.push([T('Emuca Elbow stays', 'Compases Elbow de Emuca'), k === null ? T('too heavy for two', 'demasiado para dos') : k === 1 ? T('one', 'uno') : T('two', 'dos')]);
  } else list.push([T('Each of two struts, drawn like this', 'Cada uno de dos pistones, así puestos'), `${n(strut(len / 100, kg, 90).each)} N`]);
  return list;
}
/* A door let go of at 35°, three ways. The angles where each takes over are Hettich's for its Sensys; the timing is drawn. */
const FREE = 35, hand = (t) => mix(62, FREE, part(t, 0, 0.3));
export const SPRINGS = {
  none: (t) => hand(t),
  spring: (t) => (t < 0.3 ? hand(t) : FREE * (1 - part(t, 0.3, 0.5) ** 2)),
  soft: (t) => (t < 0.3 ? hand(t) : t < 0.42 ? mix(FREE, 22, part(t, 0.3, 0.42)) : 22 * (1 - part(t, 0.42, 0.95)) ** 2),
};
function spring({ t }, T) {
  const W = 360, H = 190, P = pens(W), names = { none: T('No spring', 'Sin muelle'), spring: T('Spring', 'Con muelle'), soft: T('Spring and damper', 'Muelle y freno') };
  return svg(W, H, Object.keys(SPRINGS).map((k, i) => {
    const x = 14 + i * 118, a = SPRINGS[k](t);
    return P.wood(x, 34, 7, 44) + P.wood(x + 86, 34, 7, 44) + g(turn(x + 1, 80, a), P.door(0, 0, 91, 7)) + P.text(x + 46, 18, names[k], { fill: C.ink, bold: true, size: 10.5 })
      + P.text(x + 46, 60, `${Math.round(a)}°`, { fill: C.green, bold: true, mono: true, size: 14 }) + (t < 0.3 ? P.arrow(x + 1 + 80 * Math.cos(rad(a)) + 8, 80 + 80 * Math.sin(rad(a)) + 12, 10, -20) : '');
  }).join('') + P.text(W - 6, H - 6, T('From above', 'Desde arriba'), { at: 'end' }),
  T('Three doors pushed to 35 degrees and let go: with no spring it stays, with a spring it shuts, with a spring and a damper it glides shut', 'Tres puertas empujadas hasta 35 grados y soltadas: sin muelle se queda, con muelle se cierra, con muelle y freno se cierra despacio'));
}

/* ---------- Drawer runners ---------- */
function extend({ t, opt }, T) {
  const W = 900, H = 372, P = pens(W), F = 460, L = 400, far = opt === 'partial' ? 331 : 400, x = far * t, y = 40, y1 = 262, ry = opt === 'partial' ? 216 : 150;
  const things = [0, 1, 2, 3].map(i => `<rect x="${F - L + 14 + i * 95}" y="${120 + (i % 2) * 22}" width="82" height="${104 - (i % 2) * 22}" rx="6" fill="${C.soft}" ${P.st(C.mid)}/>`).join('');
  return svg(W, H, `<rect x="30" y="${y}" width="${F - 30}" height="${y1 - y}" fill="${C.wood}" opacity=".35"/>` + P.wood(30, y - 16, F - 30, 16) + P.wood(30, y1, F - 30, 16) + P.wood(30, y, 10, y1 - y)
    + g(`translate(${r1(x)} 0)`, `<rect x="${F - L}" y="80" width="${L}" height="156" fill="${C.door}" opacity=".45" ${P.st(C.line)}/>` + things + P.door(F, 52, 18, 200))
    + P.metal(F - L, ry, L, 22) + (opt === 'full' ? g(`translate(${r1(x / 2)} 0)`, P.metal(F - L, ry + 4, L, 14)) : '') + g(`translate(${r1(x)} 0)`, P.metal(F - L, ry + 8, L, 6) + (opt === 'partial' ? P.dot(F - L + 14, ry + 11, 10) : '')) + (opt === 'partial' ? P.dot(F - 14, ry + 11, 10) : '')
    + P.dash(F, 30, F, 340) + (x > 60 ? P.size(F, 326, F + x, 326, `${Math.round(x)} mm`) : '') + (opt === 'partial' && t > 0.98 ? P.size(F - 69, 326, F, 326, '69', {}) : '') + P.text(30, 364, T('400 mm runner, from the side', 'Guía de 400 mm, de lado'), { at: 'start' }),
  opt === 'partial' ? T('A drawer on 400 mm roller runners opens 331 mm: the last 69 mm stay inside the cabinet', 'Un cajón con guías de rodillos de 400 mm abre 331 mm: los últimos 69 mm se quedan dentro del mueble')
    : T('A drawer on 400 mm full-extension runners opens all 400 mm, its middle rail moving half as far', 'Un cajón con guías de extensión total de 400 mm abre los 400 mm; la guía intermedia recorre la mitad'));
}
/* A drawer's corner from the front: where each kind of runner goes and the room it takes. */
function section({ opt }, T) {
  const W = 168, H = 146, P = pens(W), s = 24, dy = 14;
  const cab = P.wood(s - 18, 4, 18, 130) + P.text(s - 9, 142, T('Side', 'Lateral'), { size: 10 });
  if (opt === 'under') {
    const d = s + 4;
    return svg(W, H, cab + P.door(d, dy, 16, 78) + P.door(d + 12, 66, 122, 10) + P.bar([[s + 1, 70], [s + 1, 104], [s + 52, 104]], 1.6) + P.metal(s + 26, 79, 30, 11) + P.metal(s + 29, 90, 24, 12) + [s + 32, s + 50].map(x => P.dot(x, 90, 1.8, '#fff')).join('')
      + P.size(d, 9, d + 16, 9, '') + P.text(d + 21, 12, '≤ 19 mm', { at: 'start', fill: C.green, bold: true, mono: true }) + P.text(d + 80, 60, T('Drawer bottom', 'Fondo del cajón'), { size: 10 }) + P.text(s + 62, 99, T('Runner', 'Guía'), { at: 'start', size: 10 }),
    T('A hidden runner from the front: it sits under the drawer’s bottom, screwed to the cabinet’s side', 'Una guía oculta de frente: va debajo del fondo del cajón, atornillada al lateral del mueble'));
  }
  const gap = opt === 'ball' ? 12.7 : 12.5, d = s + gap, foot = opt === 'ball' ? 112 : 96;
  const inner = opt === 'ball'
    ? P.bar([[s + 9, 45], [s + 9, 41], [s + 0.9, 41], [s + 0.9, 85], [s + 9, 85], [s + 9, 81]], 1.5) + P.bar([[s + 10, 48], [s + 4, 48], [s + 4, 78], [s + 10, 78]], 1.4, C.metal) + P.bar([[s + 7, 55], [s + 11.6, 52], [s + 11.6, 74], [s + 7, 71]], 1.4)
      + [[6, 44.2], [6, 81.8], [7.6, 51], [7.6, 75]].map(q => P.dot(s + q[0], q[1], 1.7, '#fff')).join('') + P.size(d + 24, 40, d + 24, 86, '46 mm') + P.dash(s + 10, 40, d + 22, 40) + P.dash(s + 10, 86, d + 22, 86)
    : P.bar([[s + 0.8, 60], [s + 0.8, 101], [s + 9.5, 101], [s + 9.5, 98]], 1.5) + P.bar([[d - 0.8, 62], [d - 0.8, 97], [d + 12, 97]], 1.5) + P.metal(s + 2.6, 82, 7.4, 17, 'rx="2"');
  return svg(W, H, cab + P.door(d, dy, 16, foot - dy) + P.door(d + 10, foot - 22, W - d - 14, 8) + inner + P.dash(s, 6, s, 40) + P.size(s, 10, d, 10, '') + P.text(d + 5, 11, `${String(gap).replace('.', T('.', ','))} mm`, { at: 'start', fill: C.green, bold: true, mono: true }) + P.text(d + 66, foot - 27, T('Drawer', 'Cajón'), { size: 10 }) + P.text(W - 4, 142, T('From the front', 'De frente'), { at: 'end', size: 10 }),
    opt === 'ball' ? T('A ball-bearing runner from the front: 12.7 mm between the drawer and the cabinet, 46 mm tall', 'Una guía de bolas de frente: 12,7 mm entre el cajón y el mueble, 46 mm de alto')
      : T('A roller runner from the front: 12.5 mm between the drawer and the cabinet, hooked under the drawer’s side', 'Una guía de rodillos de frente: 12,5 mm entre el cajón y el mueble, enganchada bajo el lateral del cajón'));
}
/* A full-extension ball runner cut along its length. The middle rail goes half as fast as the drawer; balls roll at the average of
   the two rails they run between, so the outer row goes a quarter as far and the inner row three quarters. */
function balls({ t }, T) {
  const W = 360, H = 150, P = pens(W), x = 14, L = 170, d = 160 * t, row = (y, m, r) => Array.from({ length: 9 }, (_, i) => P.dot(x + 40 + i * 11.2 + d * m, y, r, '#fff')).join('');
  const rail = (dx, y, h, f) => `<rect x="${r1(x + dx)}" y="${y}" width="${L}" height="${h}" fill="${f}" ${P.st(C.dark)}/>`;
  return svg(W, H, rail(0, 22, 7, C.metal) + rail(0, 109, 7, C.metal) + rail(d / 2, 39, 7, '#dfe5e2') + rail(d / 2, 92, 7, '#dfe5e2') + rail(d, 56, 26, C.metal) + row(34, 0.25, 4.2) + row(104, 0.25, 4.2) + row(51, 0.75, 4.2) + row(87, 0.75, 4.2)
    + P.text(x, 15, T('Cabinet rail', 'Guía del mueble'), { at: 'start' }) + P.text(x + 85 + d, 73, T('Drawer rail', 'Guía del cajón'), { fill: C.ink }) + P.dash(x + L, 8, x + L, 124)
    + (d > 30 ? P.size(x + L, 140, x + L + d / 2, 140, '½') + P.size(x + L + d / 2, 140, x + L + d, 140, '½') : P.text(x, 140, T('Cut along its length', 'Corte a lo largo'), { at: 'start' })),
  T('A ball-bearing runner cut along its length: the middle rail moves half as far as the drawer, between two rows of balls', 'Una guía de bolas cortada a lo largo: la guía intermedia recorre la mitad que el cajón, entre dos filas de bolas'));
}
/* How each kind ends its travel: how far open (0 to 1, a press just under 0) as time goes. The shapes are drawn, not measured. */
export const MOTIONS = {
  self: (t) => (t < 0.35 ? mix(0.8, 0.25, t / 0.35) : t < 0.55 ? 0.25 * (1 - part(t, 0.35, 0.55) ** 2) : t < 0.7 ? 0.05 * Math.sin(Math.PI * part(t, 0.55, 0.7)) : 0),
  soft: (t) => (t < 0.35 ? mix(0.8, 0.25, t / 0.35) : 0.25 * (1 - part(t, 0.35, 0.95)) ** 2.2),
  push: (t) => (t < 0.12 ? -0.03 * t / 0.12 : t < 0.35 ? mix(-0.03, 0.22, 1 - (1 - part(t, 0.12, 0.35)) ** 2) : t < 0.5 ? 0.22 : mix(0.22, 0.8, part(t, 0.5, 0.95))),
};
function motion({ t, opt }, T) {
  const W = 360, H = 236, P = pens(W), f = MOTIONS[opt], F = 150, x = f(t) * 180, gx = (s) => 34 + s * 312, gy = (p) => 216 - p * 78, pts = Array.from({ length: 101 }, (_, i) => [gx(i / 100), gy(f(i / 100))]);
  const said = { self: [[0.17, T('hand', 'mano')], [0.45, T('slope', 'rampa')]], soft: [[0.17, T('hand', 'mano')], [0.6, T('damper', 'freno')]], push: [[0.07, T('press', 'pulsar')], [0.3, T('ejector', 'expulsor')], [0.74, T('hand', 'mano')]] }[opt];
  const cut = { self: [0.35], soft: [0.35], push: [0.12, 0.42] }[opt], by = opt === 'push' ? (t < 0.12 ? 1 : t > 0.5 ? 1 : 0) : t < 0.35 ? 1 : 0;
  return svg(W, H, `<rect x="20" y="16" width="${F - 20}" height="70" fill="${C.wood}" opacity=".35"/>` + P.wood(20, 10, F - 20, 6) + P.wood(20, 86, F - 20, 6) + g(`translate(${r1(x)} 0)`, `<rect x="30" y="28" width="${F - 30}" height="46" fill="${C.door}" opacity=".6" ${P.st(C.line)}/>` + P.door(F + 3, 18, 7, 66) + (by ? P.arrow(F + (opt === 'push' && t > 0.5 ? 16 : 44), 50, opt === 'push' && t > 0.5 ? 28 : -28, 0) : ''))
    + P.text(W - 6, 106, T('From the side', 'De lado'), { at: 'end' })
    + `<path d="M34 ${gy(0)}H346" ${P.st(C.rule, 1)} fill="none"/>` + cut.map(c => P.dash(gx(c), 128, gx(c), 222, '#c9c9c4')).join('') + P.bar(pts, 2, C.green) + P.dot(gx(t), gy(f(t)), 4.5, C.green, '#fff') + said.map(q => P.text(gx(q[0]), 126, q[1])).join('')
    + P.text(30, gy(0) + 4, '0', { at: 'end' }) + P.text(8, 112, T('How far open', 'Apertura'), { at: 'start', size: 10.5 }) + P.text(346, 232, T('time →', 'tiempo →'), { at: 'end', size: 10.5 }),
  { self: T('A self-closing drawer: over the last stretch a slope in the rail pulls it shut, and it may bounce', 'Un cajón de cierre automático: en el último tramo una rampa de la guía lo cierra, y puede rebotar'), soft: T('A soft-close drawer: a damper catches it over the last stretch and lets it glide shut', 'Un cajón con cierre suave: un freno lo frena en el último tramo y lo deja cerrarse despacio'), push: T('A push-to-open drawer: a press on the front releases an ejector that pushes it out', 'Un cajón push: al pulsar el frente, un expulsor lo empuja hacia fuera') }[opt]);
}
/* Accuride's own load tables: kg a pair by length. Slides DZ5321 at two numbers of cycles, and the lighter 3832. */
export const LOADS = {
  len: [300, 350, 400, 450, 500, 550, 600, 700, 790, 900, 1000, 1100],
  few: [130, 140, 150, 160, 160, 160, 150, 130, 100, 90, 80, 70], many: [120, 120, 130, 140, 140, 140, 120, 110, 100, 80, 70, 60],
  thin: [[300, 48], [350, 49], [400, 50], [450, 50], [500, 50], [550, 50], [600, 50], [650, 49], [700, 48]],
};
function load({ i }, T, n) {
  const W = 360, H = 232, P = pens(W), X = (mm) => 34 + (mm - 300) / 800 * 312, Y = (kg) => 200 - kg / 180 * 176, line = (q) => q.map(([a, b]) => [X(a), Y(b)]), D = LOADS, zip = (k) => D.len.map((a, j) => [a, D[k][j]]), at = D.len[i], th = D.thin.find(q => q[0] === at);
  return svg(W, H, [0, 50, 100, 150].map(k => `<path d="M34 ${r1(Y(k))}H346" ${P.st(C.rule, 1)} fill="none"/>` + P.text(29, Y(k) + 4, String(k), { at: 'end', size: 10 })).join('') + [300, 500, 700, 900, 1100].map(k => P.text(X(k), 214, String(k), { size: 10 })).join('')
    + P.text(346, 228, T('runner length, mm', 'largo de la guía, mm'), { at: 'end', size: 10 }) + P.text(6, 12, T('kg a pair', 'kg por par'), { at: 'start', size: 10 }) + `<path d="M${r1(X(at))} 18V200" ${P.st('#c9c9c4', 1)} fill="none"/>`
    + P.bar(line(D.thin), 2, C.ink) + P.bar(line(zip('few')), 2, C.mid) + P.bar(line(zip('many')), 2, C.green)
    + [[D.few[i], C.mid], [D.many[i], C.green], ...(th ? [[th[1], C.ink]] : [])].map(q => P.dot(X(at), Y(q[0]), 4, q[1], '#fff')).join('')
    + P.text(X(655), Y(153), T('19 mm, 10,000 cycles', '19 mm, 10.000 ciclos'), { at: 'start', fill: C.ink, size: 10 }) + P.text(X(330), Y(99), T('19 mm, 80,000 cycles', '19 mm, 80.000 ciclos'), { at: 'start', fill: C.ink, size: 10 }) + P.text(X(330), Y(32), T('12.7 mm, 80,000 cycles', '12,7 mm, 80.000 ciclos'), { at: 'start', fill: C.ink, size: 10 }),
  T('The load Accuride gives for two of its slides by length: the 19 mm one peaks between 450 and 550 mm and falls to 60 or 70 kg at 1,100 mm', 'La carga que da Accuride para dos de sus guías según el largo: la de 19 mm llega al máximo entre 450 y 550 mm y baja a 60 o 70 kg con 1.100 mm'));
}
function loadOut({ i }, T, n) {
  const at = LOADS.len[i], th = LOADS.thin.find(q => q[0] === at);
  return [[T('Length', 'Largo'), `${n(at)} mm`], [T('19 mm, 10,000 / 80,000 cycles', '19 mm, 10.000 / 80.000 ciclos'), `${LOADS.few[i]} / ${LOADS.many[i]} kg`], [T('12.7 mm, 80,000 cycles', '12,7 mm, 80.000 ciclos'), th ? `${th[1]} kg` : T('not made', 'no se fabrica')]];
}
const PER_L = { clothes: 0.25, dishes: 0.5, books: 0.6 };
function full(v, T, n, d) {
  const q = drawerFull(v.w / 100, v.h / 100, PER_L[v.opt]), rows = d.rows, W = 360, rowH = 21, H = 40 + rows.length * rowH, P = pens(W), X = (kg) => 150 + Math.min(104, kg) / 104 * 176, base = 30;
  return svg(W, H, rows.map(([name, kg], i) => { const y = base + i * rowH, ok = kg >= q.kg; return P.text(142, y + 10, name, { at: 'end', fill: ok ? C.ink : C.muted, size: 10.5 }) + `<path d="M150 ${y + 1}h${r1(X(kg) - 154)}a4 4 0 0 1 4 4v4a4 4 0 0 1 -4 4h${r1(154 - X(kg))}z" fill="${ok ? C.green : '#d9d9d5'}"/>` + P.text(X(q.kg) > X(kg) && X(q.kg) < X(kg) + 26 ? X(q.kg) + 5 : X(kg) + 5, y + 10.5, `${kg}${ok ? ' ✓' : ''}`, { at: 'start', fill: ok ? C.ink : C.muted, mono: true, size: 10 }); }).join('')
    + `<path d="M${r1(X(q.kg))} 20V${H - 8}" ${P.st(C.clay, 1.8)} fill="none"/>` + P.text(X(q.kg), 14, `${n(q.kg)} kg`, { fill: C.clay, bold: true, mono: true }),
  T(`A full drawer of ${Math.round(q.kg)} kg against each runner’s rated load`, `Un cajón lleno de ${Math.round(q.kg)} kg frente a la carga de cada guía`));
}
function fullOut(v, T, n) {
  const q = drawerFull(v.w / 100, v.h / 100, PER_L[v.opt]);
  return [[T('Drawer box, outside', 'Cajón, por fuera'), `${n(q.bw * 1000)} mm`], [T('It holds', 'Le caben'), `${n(q.litres)} ${T('litres', 'litros')}`], [T('Full, with the drawer', 'Lleno, con el cajón'), `${n(q.kg, 1)} kg`]];
}
/* Where a 500 mm runner's screws go on the cabinet's side: its maker's holes on the 32 mm grid that starts 37 mm back. */
function grid(v, T, n, d) {
  const W = 560, H = 168, P = pens(W), F = 530, y = 58, holes = d.holes;
  return svg(W, H, `<rect x="16" y="22" width="${F - 16}" height="72" fill="${C.wood}" ${P.st(C.line)}/>` + P.metal(F - 502, y - 23, 500, 46) + Array.from({ length: 15 }, (_, i) => `<circle cx="${F - 37 - 32 * i}" cy="${y}" r="2" fill="${C.dark}" opacity=".45"/>`).join('') + holes.map(h => P.dot(F - h, y, 5, C.hole, C.green) + P.text(F - h, 116, String(h), { fill: C.green, bold: true, mono: true, size: 10.5 })).join('')
    + P.size(F - 37, 140, F, 140, '37', { below: true }) + P.size(F - 69, 140, F - 37, 140, '32', { below: true }) + P.text(16, 146, T('mm from the cabinet’s front', 'mm desde el frente del mueble'), { at: 'start' }) + P.text(F, 15, T('Front', 'Frente'), { at: 'end' }),
  T(`The screws of a 500 mm runner on the cabinet’s side: ${holes.join(', ')} mm from the front`, `Los tornillos de una guía de 500 mm en el lateral: a ${holes.join(', ')} mm del frente`));
}
/* How long a tested number of cycles lasts at so many openings a day. */
function years(v, T, n, d) {
  const W = 360, rowH = 34, H = 14 + d.rows.length * rowH, P = pens(W), most = Math.max(...d.rows.map(r => r[1])), X = (c) => c / most * 250;
  return svg(W, H, d.rows.map(([name, c], i) => { const y = 14 + i * rowH, w = X(c); return P.text(0, y, `${name}: ${T(`${n(c)} cycles`, `${n(c)} ciclos`)}`, { at: 'start', fill: C.ink, size: 10.5 }) + `<path d="M0 ${y + 5}h${r1(w - 4)}a4 4 0 0 1 4 4v4a4 4 0 0 1 -4 4h${r1(4 - w)}z" fill="${C.green}"/>` + P.text(w + 6, y + 15, T(`${n(yearsOf(c, v.day), 1)} years`, `${n(yearsOf(c, v.day), 1)} años`), { at: 'start', fill: C.ink, bold: true, mono: true, size: 11 }); }).join(''),
    T(`How many years each tested number of cycles is at ${v.day} openings a day`, `Cuántos años son los ciclos de cada ensayo con ${v.day} aperturas al día`));
}

const OPEN = ['How far open', 'Apertura'], TIME = ['Time', 'Tiempo'];
export const FIGS = {
  cup: { seg: [['full', 'Full', 'Recta'], ['half', 'Half', 'Acodada'], ['inset', 'Inset', 'Superacodada']], slide: OPEN, play: 'there', draw: cup },
  drill: { draw: drill },
  kind: { slide: OPEN, play: 'there', draw: kind },
  pull: { inputs: [['h', 40, 240, 5, 200, 'Door height', 'Alto de la puerta', 'cm'], ['w', 25, 60, 5, 50, 'Door width', 'Ancho de la puerta', 'cm']], draw: pull, out: pullOut },
  level: { seg: [['flap', 'Flap down', 'Abatible'], ['lid', 'Lid', 'Tapa'], ['lift', 'Lift-up', 'Elevable']], slide: OPEN, play: 'there', inputs: [['len', 30, 60, 1, 40, 'Panel, hinge to edge', 'Panel, del eje al borde', 'cm'], ['kg', 1, 10, 0.5, 3, 'Its weight', 'Su peso', 'kg']], draw: level, out: levelOut },
  spring: { slide: TIME, play: 'once', draw: spring },
  extend: { seg: [['partial', 'Partial', 'Parcial'], ['full', 'Full', 'Total']], slide: OPEN, play: 'there', draw: extend },
  section: { seg: [['roller', 'Roller', 'Rodillos'], ['ball', 'Ball', 'Bolas'], ['under', 'Hidden', 'Oculta']], draw: section },
  balls: { slide: OPEN, play: 'there', draw: balls },
  motion: { seg: [['self', 'Self-closing', 'Automático'], ['soft', 'Soft-close', 'Suave'], ['push', 'Push to open', 'Push']], slide: TIME, play: 'once', draw: motion },
  load: { inputs: [['i', 0, 11, 1, 4, 'Runner length', 'Largo de la guía', null]], draw: load, out: loadOut },
  full: { seg: [['clothes', 'Clothes', 'Ropa'], ['dishes', 'Dishes', 'Vajilla'], ['books', 'Books', 'Libros']], inputs: [['w', 40, 100, 5, 80, 'Cabinet width', 'Ancho del mueble', 'cm'], ['h', 10, 40, 1, 25, 'Drawer front height', 'Alto del frente', 'cm']], draw: full, out: fullOut },
  grid: { draw: grid },
  years: { inputs: [['day', 5, 100, 5, 20, 'Openings a day', 'Aperturas al día', '']], draw: years },
};
export const numberIn = (lang) => (x, dec = 0) => new Intl.NumberFormat(lang === 'es' ? 'es-ES' : 'en-GB', { maximumFractionDigits: dec, minimumFractionDigits: 0, useGrouping: 'always' }).format(x);
export const wordsIn = (lang) => (en, es) => (lang === 'es' ? es : en);
/* What a figure starts as: its first choice (or the one the page names), shut, its own sliders where they start. */
export const startOf = (name, opt) => ({ t: 0, opt: opt || (FIGS[name].seg ? FIGS[name].seg[0][0] : null), ...Object.fromEntries((FIGS[name].inputs || []).map(q => [q[0], q[4]])) });
/* A slider's value in words. */
export const valueSaid = (name, key, x, lang) => { const q = FIGS[name].inputs.find(a => a[0] === key), n = numberIn(lang); return q[7] === null ? `${n(LOADS.len[x])} mm` : `${n(x, 1)}${q[7] ? ` ${q[7]}` : ''}`; };

/* ---------- On the page ---------- */
const PLAY_MS = { there: 3600, once: 3200 };
function start(fig) {
  const name = fig.dataset.fig, F = FIGS[name]; if (!F) return;
  const lang = document.documentElement.lang === 'es' ? 'es' : 'en', T = wordsIn(lang), n = numberIn(lang), d = fig.dataset.with ? JSON.parse(fig.dataset.with) : {}, v = startOf(name, fig.dataset.opt);
  const paper = fig.querySelector('.gd-draw'), out = fig.querySelector('.gd-out'), bar = fig.querySelector('.gd-t'), play = fig.querySelector('.gd-play');
  let run = 0;
  const show = () => {
    paper.innerHTML = F.draw(v, T, n, d);
    if (out && F.out) F.out(v, T, n, d).forEach(([, x], i) => { const dd = out.querySelectorAll('dd')[i], dt = out.querySelectorAll('dt')[i]; dd.textContent = x; dt.textContent = F.out(v, T, n, d)[i][0]; });
    if (bar) bar.value = Math.round(v.t * 1000);
  };
  const stop = () => { cancelAnimationFrame(run); run = 0; if (play) { play.setAttribute('aria-pressed', 'false'); play.setAttribute('aria-label', T('Play', 'Reproducir')); } };
  const go = () => {
    const t0 = performance.now(), ms = PLAY_MS[F.play];
    if (play) { play.setAttribute('aria-pressed', 'true'); play.setAttribute('aria-label', T('Pause', 'Pausar')); }
    const step = (now) => {
      const p = Math.min(1, (now - t0) / ms), ease = (x) => (x < 0.5 ? 2 * x * x : 1 - (2 - 2 * x) ** 2 / 2);
      v.t = F.play === 'once' || fig.dataset.opt === 'double' ? p : p < 0.45 ? ease(p / 0.45) : p < 0.6 ? 1 : 1 - ease((p - 0.6) / 0.4);
      show();
      if (p < 1) run = requestAnimationFrame(step); else stop();
    };
    run = requestAnimationFrame(step);
  };
  if (bar) bar.addEventListener('input', () => { stop(); v.t = bar.value / 1000; show(); });
  if (play) play.addEventListener('click', () => (run ? stop() : go()));
  fig.querySelectorAll('.gd-seg button').forEach(b => b.addEventListener('click', () => {
    v.opt = b.value; fig.querySelectorAll('.gd-seg button').forEach(q => q.setAttribute('aria-pressed', String(q === b))); show();
    if (F.play && !run && !still()) go();
  }));
  fig.querySelectorAll('.gd-in input').forEach(q => q.addEventListener('input', () => { v[q.name] = Number(q.value); const said = valueSaid(name, q.name, v[q.name], lang); q.nextElementSibling.textContent = said; q.setAttribute('aria-valuetext', said); show(); }));
  // the load chart answers a pointer over it as well as its slider
  if (name === 'load') paper.addEventListener('pointermove', (e) => {
    const box = paper.firstElementChild.getBoundingClientRect(), mm = 300 + ((e.clientX - box.left) / box.width * 360 - 34) / 312 * 800, i = LOADS.len.reduce((a, L, j) => (Math.abs(L - mm) < Math.abs(LOADS.len[a] - mm) ? j : a), 0), q = fig.querySelector('.gd-in input');
    if (i !== v.i) { q.value = i; q.dispatchEvent(new Event('input')); }
  });
  fig.classList.add('on');
  if (F.play) SEEN.set(fig, () => { if (!run && v.t === 0) go(); });
}
const SEEN = new Map(), still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
if (typeof document !== 'undefined') {
  document.querySelectorAll('[data-fig]').forEach(start);
  // each drawing plays once by itself the first time it's in view, unless the device asks for less motion
  if (!still() && 'IntersectionObserver' in window) {
    const eye = new IntersectionObserver((list) => list.forEach(e => { if (e.isIntersecting) { eye.unobserve(e.target); SEEN.get(e.target)(); } }), { threshold: 0.6 });
    SEEN.forEach((_, fig) => eye.observe(fig));
  }
}
