/* A piece as someone would sketch it on a napkin: the lines you'd see, drawn by an unsteady hand that runs past the corners and goes over
   some of them twice, with the sizes written beside it, on soft paper photographed a little crooked. The bench draws it from the right
   answer, so it's known what each sketch says; the same piece always gives the same sketch. A sketch by a real person is harder still:
   `add` puts one in (README.md). */
import { camera, view, writePng } from './draw.mjs';

const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((n, v, i) => n + v * b[i], 0), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/* The same numbers for the same word, between 0 and 1 (mulberry32). */
function dice(word) {
  let s = 2166136261; for (const c of word) s = Math.imul(s ^ c.charCodeAt(0), 16777619);
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/* Slow noise over the picture, from -1 to 1: how the hand wanders. */
function wander(rnd, step) {
  const G = 40, at = Float32Array.from({ length: G * G }, () => rnd() * 2 - 1), ease = (t) => t * t * (3 - 2 * t);
  return (x, y) => { const u = Math.max(0, x / step), v = Math.max(0, y / step), i = Math.floor(u) % (G - 1), j = Math.floor(v) % (G - 1), a = ease(u - Math.floor(u)), b = ease(v - Math.floor(v)), g = (p, q) => at[q * G + p]; return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b; };
}

/* The lines of a piece that can be seen: where two sides of a part meet, or where a round one turns away. Each { a, b } in pixels. */
const SKIP = new Set(['joint', 'hinge', 'runner', 'latch', 'stay', 'back']);        // what nobody draws on a napkin
const PULL = 'pull';                                             // drawn as a ring or a bar, as people draw them (drawNapkin)
export function linesOf(t, W, H, how) {
  const cam = camera(t, W, H, how), { part, deep } = view(t, W, H, how), px = (v) => { const p = cam.see(v); return [cam.X(p), cam.Y(p), p[2]]; }, out = [], edges = new Map(), key = (v) => v.map(x => Math.round(x * 5)).join();
  for (const f of cam.tri) {
    if (SKIP.has(t.parts[f[3]].r)) continue;
    const n = cross(sub(f[1], f[0]), sub(f[2], f[0])), L = Math.hypot(...n); if (L < 1e-9) continue;
    const N = n.map(v => v / L), faces = dot(N, sub(cam.eye, f[0])) > 0;
    for (let i = 0; i < 3; i++) { const a = f[i], b = f[(i + 1) % 3], k = `${f[3]}|${[key(a), key(b)].sort().join('|')}`; if (!edges.has(k)) edges.set(k, { a, b, part: f[3], sides: [] }); edges.get(k).sides.push({ N, faces }); }
  }
  // seen: a pixel or two of that part, at about that depth, right beside it
  const seen = ([x, y, z], n) => { let c = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const p = Math.round(x) + i, q = Math.round(y) + j; if (p >= 0 && q >= 0 && p < W && q < H && part[q * W + p] === n && Math.abs(deep[q * W + p] / z - 1) < 0.012) c++; } return c >= 2; };
  for (const e of edges.values()) {
    if (!e.sides.some(s => s.faces) || (e.sides.length > 1 && dot(e.sides[0].N, e.sides[1].N) > 0.6 && e.sides[0].faces === e.sides[1].faces)) continue;
    const A = px(e.a), B = px(e.b), n = Math.max(1, Math.ceil(Math.hypot(B[0] - A[0], B[1] - A[1]) / 3)), at = (i) => { const s = i / n, z = A[2] + (B[2] - A[2]) * s; return [A[0] + (B[0] - A[0]) * s, A[1] + (B[1] - A[1]) * s, z]; };
    for (let i = 0, from = null; i <= n + 1; i++) { const on = i <= n && seen(at(i), e.part); if (on && from === null) from = i; else if (!on && from !== null) { if (i - 1 > from) out.push({ a: at(from).slice(0, 2), b: at(i - 1).slice(0, 2), role: t.parts[e.part].r }); from = null; } }
  }
  return { cam, px, lines: out.sort((p, q) => len(q) - len(p)) };
}
const turn = (q, v) => { if (!q) return v; const [x, y, z, w] = q, u = cross([x, y, z], v), k = cross([x, y, z], u); return v.map((a, i) => a + 2 * (w * u[i] + k[i])); };
const len = ({ a, b }) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/* What a hand writes: each letter as strokes in a box one wide and two high, y down. */
const arc = (x, y, rx, ry, from, to, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const g = (from + (to - from) * i / n) * Math.PI / 180; return [x + rx * Math.cos(g), y + ry * Math.sin(g)]; });
const PEN = {
  0: [arc(0.5, 1, 0.45, 0.95, -100, 262, 18)], 1: [[[0.2, 0.45], [0.55, 0.05], [0.55, 1.95]]], 2: [[...arc(0.48, 0.55, 0.42, 0.5, -165, 25), [0.05, 1.95], [0.98, 1.92]]],
  3: [[...arc(0.45, 0.52, 0.42, 0.47, -150, 90), ...arc(0.45, 1.45, 0.48, 0.5, -90, 150)]], 4: [[[0.62, 0.05], [0.05, 1.3], [0.98, 1.28]], [[0.68, 0.75], [0.66, 1.98]]],
  5: [[[0.92, 0.08], [0.2, 0.08], [0.13, 0.88], ...arc(0.45, 1.33, 0.46, 0.6, -120, 145)]], 6: [[[0.75, 0.05], [0.2, 0.85], ...arc(0.5, 1.42, 0.42, 0.52, 190, 540, 18)]],
  7: [[[0.05, 0.1], [0.95, 0.08], [0.35, 1.97]], [[0.3, 1.02], [0.85, 0.98]]], 8: [[...arc(0.5, 0.52, 0.36, 0.46, 90, 450, 16), ...arc(0.5, 1.46, 0.44, 0.5, -90, 270, 16)]], 9: [[...arc(0.5, 0.58, 0.42, 0.52, 0, 360, 16), [0.88, 0.9], [0.7, 1.97]]],
  '.': [arc(0.3, 1.9, 0.05, 0.05, 0, 360, 6)], '°': [arc(0.35, 0.3, 0.2, 0.24, 0, 360, 10)], c: [arc(0.5, 1.45, 0.4, 0.48, -50, -310)], m: [[[0.05, 1.95], [0.08, 1], [0.08, 1.25], ...arc(0.28, 1.25, 0.2, 0.25, 180, 360, 6), [0.48, 1.95]], [[0.48, 1.3], ...arc(0.7, 1.25, 0.21, 0.25, 180, 360, 6), [0.92, 1.95]]],
  d: [arc(0.42, 1.48, 0.36, 0.46, -30, -390, 14), [[0.82, 0.1], [0.82, 1.95]]], e: [[[0.12, 1.48], [0.85, 1.44], ...arc(0.48, 1.46, 0.38, 0.48, -10, -300, 12)]], p: [[[0.12, 1], [0.12, 2.6]], arc(0.48, 1.46, 0.36, 0.46, -170, 180, 14)], ' ': [],
};
const written = (s, x, y, size) => [...s].flatMap((ch, i) => (PEN[ch] || []).map(st => st.map(([u, v]) => [x + (i * 1.35 + u) * size, y + v * size]))), wide = (s, size) => (s.length * 1.35 - 0.35) * size;

/* The sketch, as a PNG. id: which one, for the hand. flat: seen straight from the front, as many people draw, with its depth in words.
   over: another piece, laid over the sketch in red from the same place, as the bench shows what came back. sizes: false leaves them off. note: { deg } an angle by a leg. size: the design's, in metres. up: how high it hangs (written from a
   line for the floor), or null for one that stands. */
export function drawNapkin(t, { id, size, flat = false, sizes = true, note = {}, up = null, over = null, width = 768, height = 768 } = {}) {
  const rnd = dice(id), W = width, H = height, how = flat ? { yaw: 0, pitch: 0, fill: up ? 0.5 : 0.62 } : { yaw: 26 + rnd() * 10, pitch: 13 + rnd() * 7, fill: up ? 0.5 : 0.62 }, { px, lines, cam } = linesOf(t, W, H, how);
  const strokes = [], near = new Uint8Array(W * H), mark = (x, y) => { for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { const p = Math.round(x) + i, q = Math.round(y) + j; if (p >= 0 && q >= 0 && p < W && q < H && i * i + j * j <= 18) near[q * W + p] = 1; } };
  // the longest first; one that runs along a line already there isn't drawn again (a 2 cm tube is one line at this size)
  for (const l of lines) {
    const L = len(l), n = Math.max(1, Math.round(L / 3)), at = (s) => [l.a[0] + (l.b[0] - l.a[0]) * s, l.a[1] + (l.b[1] - l.a[1]) * s]; let on = 0;
    for (let i = 0; i <= n; i++) { const [x, y] = at(i / n).map(Math.round); if (near[Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))]) on++; }
    if (on > 0.7 * (n + 1) || l.role === PULL) continue;
    for (let i = 0; i <= n; i++) mark(...at(i / n));
    const over = L > 40 ? 3 + rnd() * 6 : 0, u = L ? [(l.b[0] - l.a[0]) / L, (l.b[1] - l.a[1]) / L] : [0, 0], bow = L > 40 ? (rnd() - 0.5) * 0.018 * L : 0, times = L > 60 && rnd() < 0.3 ? 2 : 1;
    for (let k = 0; k < times; k++) { const o = k ? 2.4 * (rnd() - 0.5) + 1.4 : 0; strokes.push({ p: Array.from({ length: n + 1 }, (_, i) => { const s = i / n, x = -over + s * (L + 2 * over), b = bow * 4 * s * (1 - s) + o; return [l.a[0] + u[0] * x - u[1] * b, l.a[1] + u[1] * x + u[0] * b]; }), w: 1.5 + rnd() * 0.5 }); }
  }
  for (const p of t.parts.filter(p => p.r === PULL)) {
    const pts = p.b ? [[-1, -1, -1], [1, 1, 1], [-1, 1, 1], [1, -1, 1]].map(k => k.map((v, i) => p.c[i] + v * p.b[i] / 2)) : Array.from({ length: t.shapes[p.s].p.length / 3 }, (_, i) => turn(p.q, t.shapes[p.s].p.slice(3 * i, 3 * i + 3)).map((v, k) => v + p.c[k])), q = pts.map(px), x0 = Math.min(...q.map(v => v[0])), x1 = Math.max(...q.map(v => v[0])), y0 = Math.min(...q.map(v => v[1])), y1 = Math.max(...q.map(v => v[1])), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.max(4, (x1 - x0) / 2), ry = Math.max(4, (y1 - y0) / 2);
    strokes.push({ p: dense(arc(cx, cy, rx, ry, -80, 300, 20)), w: 1.5 });
  }
  const say = (s, x, y, big = 15) => { for (const p of written(s, x - wide(s, big) / 2, y - big, big)) strokes.push({ p: dense(p), w: 1.5 }); };
  const arrow = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; strokes.push({ p: dense([a, b]), w: 1.1 }); for (const [q, s] of [[a, 1], [b, -1]]) for (const g of [0.45, -0.45]) { const c = Math.cos(g), k = Math.sin(g); strokes.push({ p: dense([q, [q[0] + s * 10 * (u[0] * c - u[1] * k), q[1] + s * 10 * (u[1] * c + u[0] * k)]]), w: 1.1 }); } };
  const mm = (v) => v * 1000, { w, d, h } = size, cm = (v) => String(Math.round(v * 1000) / 10), B = Math.min(...t.parts.map(p => (p.b ? p.c[1] - p.b[1] / 2 : p.c[1]))) > 100 ? mm(up || 0) : 0, corner = (x, y, z) => px([x * mm(w) / 2, y ? B + mm(h) : B, z * mm(d) / 2]).slice(0, 2);
  if (sizes) {
    const off = 26, a = corner(-1, 0, 1), b = corner(1, 0, 1), c = corner(-1, 1, 1), e = corner(1, 0, -1);
    arrow([a[0], a[1] + off], [b[0], b[1] + off]); say(`${cm(w)} cm`, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + off + 26);
    arrow([a[0] - off, a[1]], [c[0] - off, c[1]]); say(cm(h), (a[0] + c[0]) / 2 - off - 34, (a[1] + c[1]) / 2);
    if (flat) say(`${cm(d)} deep`, Math.min(W - 80, (a[0] + b[0]) / 2 + 130), (a[1] + b[1]) / 2 + off + 62);
    else { const g = [b, e].map(p => [p[0] + 20, p[1] + 20]); arrow(...g); say(cm(d), (g[0][0] + g[1][0]) / 2 + 34, (g[0][1] + g[1][1]) / 2 + 18); }
  }
  if (note.deg) { const p = corner(1, 0, 1); say(`${note.deg}°`, p[0] - 62, p[1] - 34, 13); }
  if (up !== null) {
    const y = H * 0.93, x = corner(-1, 0, 1); strokes.push({ p: dense([[40, y], [W - 40, y - 4]]), w: 1.4 }); for (let i = 60; i < W - 60; i += 34) strokes.push({ p: dense([[i, y], [i - 12, y + 14]]), w: 1 });
    if (sizes) { arrow([x[0] - 40, y - 4], [x[0] - 40, x[1] + 6]); say(cm(up), x[0] - 84, (y + x[1]) / 2 + 20); }
  }
  if (over) for (const l of linesOf(over, W, H, { ...how, as: cam }).lines) strokes.push({ p: dense([l.a, l.b]), w: 1.5, red: true });
  return ink(strokes, W, H, rnd);
}
const dense = (p) => p.flatMap((a, i) => { if (!i) return [a]; const b = p[i - 1], n = Math.max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 1.5)); return Array.from({ length: n }, (_, k) => [b[0] + (a[0] - b[0]) * (k + 1) / n, b[1] + (a[1] - b[1]) * (k + 1) / n]); });

/* The strokes in ballpoint on the paper: every point moved by the hand's wandering and the paper's turn, the ink heavier here and there. */
function ink(strokes, W, H, rnd) {
  const wx = wander(rnd, 95), wy = wander(rnd, 95), fx = wander(rnd, 17), fy = wander(rnd, 17), press = wander(rnd, 40), light = wander(rnd, 330), g = (rnd() - 0.5) * 0.09, c = Math.cos(g), s = Math.sin(g), dark = new Float32Array(W * H), red = new Float32Array(W * H), pen = rnd() < 0.6 ? [34, 48, 122] : [38, 38, 42];
  for (const { p, w, red: laid } of strokes) for (const [x0, y0] of p.length > 1 ? dense(p) : p) {
    const u = x0 - W / 2 + 4 * wx(x0, y0) + 0.9 * fx(x0, y0), v = y0 - H / 2 + 4 * wy(x0, y0) + 0.9 * fy(x0, y0), x = W / 2 + u * c - v * s, y = H / 2 + u * s + v * c, r = w * (0.9 + 0.25 * press(x0, y0)), k = 0.82 + 0.16 * press(y0, x0);
    for (let j = Math.floor(y - r - 1); j <= y + r + 1; j++) for (let i = Math.floor(x - r - 1); i <= x + r + 1; i++) if (i >= 0 && j >= 0 && i < W && j < H) { const a = Math.max(0, Math.min(1, r + 0.5 - Math.hypot(i - x, j - y))) * k; const to = laid ? red : dark; if (a > to[j * W + i]) to[j * W + i] = a; }
  }
  const out = Buffer.alloc(W * H * 3), paper = [247, 244, 237];
  for (let j = 0, o = 0; j < H; j++) for (let i = 0; i < W; i++) {
    // the napkin's pressed dots, and the light across it
    const dot = Math.hypot((i % 14) - 7, ((j + (Math.floor(i / 14) % 2) * 7) % 14) - 7) < 1.6 ? -7 : 0, sh = Math.round(9 * light(i, j) - 10 * (i / W) - 6 * (j / H)) + dot, a = dark[j * W + i], q = red[j * W + i];
    for (let k = 0; k < 3; k++) out[o++] = Math.max(0, Math.min(255, Math.round(((paper[k] + sh) * (1 - a) + pen[k] * a) * (1 - q) + [214, 40, 40][k] * q)));
  }
  return writePng(out, W, H);
}
