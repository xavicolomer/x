/* How close a design is to the right one, measured on the pieces themselves: right or wrong (score.mjs) says whether it's the piece they
   meant, this says how far off it is. Both are drawn from the same place, as lines, and every point of one is matched with the nearest
   line of the other. */
import { get, pieceOf, takeApart } from './kobo.mjs';
import { linesOf } from './napkin.mjs';

const SIZE = 384, NEAR = 0.01;                                    // the drawing's side in pixels; a line is in its place within 1% of the piece's longest side
const SEEN = { yaw: 24, pitch: 12, fill: 0.82 }, taken = new Map();
/* A design as the lines you'd see. The right ones are asked for again and again, so they're kept. */
function drawn(design, as = null) {
  const key = as ? null : JSON.stringify(design); if (key && taken.has(key)) return taken.get(key);
  const t = takeApart(pieceOf(design)), got = { t, ...linesOf(t, SIZE, SIZE, { ...SEEN, as }) };
  if (key) taken.set(key, got);
  return got;
}
const points = (lines) => lines.flatMap(({ a, b }) => { const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)); return Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); });
/* How far each pixel is from the nearest line (two passes, 3-4 chamfer: within 6% of the true distance). */
function distances(lines) {
  const D = new Float32Array(SIZE * SIZE).fill(1e6), at = (x, y) => y * SIZE + x;
  for (const [x, y] of points(lines)) { const i = Math.round(x), j = Math.round(y); if (i >= 0 && j >= 0 && i < SIZE && j < SIZE) D[at(i, j)] = 0; }
  const pass = (from, to, by, near) => { for (let y = from; y !== to; y += by) for (let x = by > 0 ? 0 : SIZE - 1; x >= 0 && x < SIZE; x += by) for (const [i, j, c] of near) { const u = x + i * by, v = y + j * by; if (u >= 0 && v >= 0 && u < SIZE && v < SIZE && D[at(u, v)] + c < D[at(x, y)]) D[at(x, y)] = D[at(u, v)] + c; } };
  const near = [[-1, 0, 1], [0, -1, 1], [-1, -1, 1.333], [1, -1, 1.333]]; pass(0, SIZE, 1, near); pass(SIZE - 1, -1, -1, near);
  return D;
}
/* got against want: lines, the share of the lines in their place, both ways (a line that's missing and one that shouldn't be there each
   bring it down); off, how far a line is from its place on average, in cm, no more than a tenth of the piece counted for any point; size, each side's
   difference in cm; lean, the legs' in degrees (metal frames). null when it can't be built at all. */
export function closeness(got, want) {
  try {
    const W = drawn(want), G = drawn(got, W.cam), most = Math.max(...Object.values(want.size)), dist = [distances(W.lines), distances(G.lines)];
    // how many pixels a centimetre takes, half way through the piece
    const h = want.size.h * 1000, up = W.t.parts.reduce((m, p) => Math.min(m, p.b ? p.c[1] - p.b[1] / 2 : p.c[1]), 1e9), a = W.px([0, up, 0]), b = W.px([0, up + h, 0]), cm = Math.hypot(a[0] - b[0], a[1] - b[1]) / (h / 10);
    const cap = most * 10, away = (lines, D) => points(lines).map(([x, y]) => { const i = Math.round(x), j = Math.round(y); return i < 0 || j < 0 || i >= SIZE || j >= SIZE ? cap : Math.min(cap, D[j * SIZE + i] / cm); });
    const all = [away(G.lines, dist[0]), away(W.lines, dist[1])], mean = (v, f) => v.reduce((n, x) => n + f(x), 0) / Math.max(1, v.length), in2 = NEAR * most * 100;
    const [p, q] = all.map(v => mean(v, x => (x <= in2 ? 1 : 0))), round = (v, n) => Math.round(v * n) / n;
    return { lines: p + q ? round(2 * p * q / (p + q), 1000) : 0, off: round((mean(all[0], x => x) + mean(all[1], x => x)) / 2, 10),
      size: Object.fromEntries(['w', 'd', 'h'].map(k => [k, round(Math.abs(got.size[k] - want.size[k]) * 100, 10)])), lean: got.frame && want.frame && want.frame.legs !== 'straight' && got.frame.legs === want.frame.legs ? round(Math.abs(frameSeen(got).lean - frameSeen(want).lean), 10) : null };
  } catch { return null; }
}
/* What a metal frame comes to once Kobo has worked it out: how high its boards' tops are and what's under the top of it, and how far its
   legs lean, in degrees. */
export function frameSeen(design) {
  const { L } = get('frameWork')(design, get('designCtx')(design)), t = 0.018, legs = L.bars.filter(b => b.part === 'post');
  return { boards: L.boards.map(b => b.y).filter(y => y < design.size.h - 0.001), top: design.frame.top === 'board' ? design.size.h - t : design.size.h,
    lean: Math.round(Math.max(0, ...legs.map(b => (b.u ? Math.acos(Math.min(1, Math.abs(b.u[1]))) * 180 / Math.PI : 0))) * 10) / 10 };
}
