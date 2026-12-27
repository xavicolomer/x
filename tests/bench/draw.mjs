/* A piece drawn as a picture, in Node: no browser, no graphics card. For the pictures the model is shown (a piece shut, from the front
   and a little to one side, as shops photograph them: Kobo's own drawings, so their right answer is known and nobody else's photo is
   needed) and for stills of a piece taken apart. A z-buffer over flat triangles, each shaded by how it faces the light, with ink where
   one part ends and the next begins. */
import { crc32, deflateSync, inflateSync } from 'node:zlib';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const n = Math.hypot(...a) || 1; return a.map(v => v / n); };
const rgb = (hex) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)), luma = (c) => (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255;
// a box's six sides, each two triangles, their corners by which end of x, y and z they're at
const BOX = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].flatMap(n => {
  const a = n[0] ? [0, 1, 0] : [1, 0, 0], b = cross(n, a), at = (s, t) => n.map((v, k) => (v + a[k] * s + b[k] * t) / 2), [p, q, r, s] = [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
  return [[p, q, r], [p, r, s]];
});
const turn = (v, q) => { const u = [q[0], q[1], q[2]], c = cross(u, v).map((x, k) => 2 * x), d = cross(u, c); return v.map((x, k) => x + q[3] * c[k] + d[k]); };

/* The triangles of a piece taken apart (kobo.mjs, takeApart), apart from 0 (together) to 1: [corner, corner, corner, part, flat]. */
export function triangles(t, apart = 0) {
  return t.parts.flatMap((p, n) => {
    const o = p.c.map((v, k) => v + p.m[k] * apart);
    if (p.b) return BOX.map(f => [...f.map(v => v.map((x, k) => o[k] + x * p.b[k])), n, true]);
    const { p: P, i: I } = t.shapes[p.s], at = (i) => { const v = [P[3 * i], P[3 * i + 1], P[3 * i + 2]]; return (p.q ? turn(v, p.q) : v).map((x, k) => o[k] + x); };
    return Array.from({ length: I.length / 3 }, (_, k) => [at(I[3 * k]), at(I[3 * k + 1]), at(I[3 * k + 2]), n, false]);
  });
}
const METAL = new Set(['runner', 'hinge', 'pull', 'latch', 'stay', 'bar', 'castor']);
/* A piece seen from one side: its triangles (tri), their corners on the picture before it's fitted (flat), and see, X and Y, which take any
   point of the piece to the picture ([across, up, 1 / how far], then to pixels); back, right and up are the eye's own axes. Fitted to
   fill the picture by its own size, or by another's (as: that one's camera), so two pieces can be drawn over each other. */
export function camera(t, W, H, { apart = 0, yaw = 24, pitch = 12, fill = 0.82, as = null } = {}) {
  const tri = triangles(t, apart), r = Math.PI / 180;
  if (as) return { ...as, tri, flat: tri.map(f => [as.see(f[0]), as.see(f[1]), as.see(f[2])]) };
  const back = [Math.sin(yaw * r) * Math.cos(pitch * r), Math.sin(pitch * r), Math.cos(yaw * r) * Math.cos(pitch * r)], right = unit(cross([0, 1, 0], back)), up = cross(back, right);
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const f of tri) for (let i = 0; i < 3; i++) f[i].forEach((v, k) => { if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; });
  const mid = lo.map((v, k) => (v + hi[k]) / 2), far = 2.6 * Math.hypot(...sub(hi, lo));
  // each corner on the picture, before it's fitted: across, up and 1 / how far
  const see = (v) => { const d = sub(v, mid), z = far - dot(d, back); return [dot(d, right) / z, dot(d, up) / z, 1 / z]; };
  const flat = tri.map(f => [see(f[0]), see(f[1]), see(f[2])]);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const f of flat) for (const p of f) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
  const k = Math.min(W * fill / (x1 - x0), H * fill / (y1 - y0)), X = (p) => W / 2 + (p[0] - (x0 + x1) / 2) * k, Y = (p) => H / 2 - (p[1] - (y0 + y1) / 2) * k;
  return { tri, flat, see, X, Y, back, right, up, eye: mid.map((v, i) => v + back[i] * far) };
}
/* What's seen of a piece from one side, pixel by pixel: part (its number in t.parts, or -1), face (which side of a box, 0 for anything
   round), shade and deep (1 / how far); and whole, how many pixels each part would take with nothing in front of it. yaw: degrees round from the front
   (positive: from the right); pitch: degrees up; fill: how much of the picture the piece takes. */
export function view(t, W, H, how = {}) {
  const { tri, flat, X, Y, back, right, up } = camera(t, W, H, how);
  const deep = new Float32Array(W * H), part = new Int16Array(W * H).fill(-1), face = new Uint8Array(W * H), shade = new Float32Array(W * H), whole = new Float32Array(t.parts.length);
  const light = unit([right[0] * -0.35 + back[0] * 0.75 + up[0] * 0.8, right[1] * -0.35 + back[1] * 0.75 + up[1] * 0.8, right[2] * -0.35 + back[2] * 0.75 + up[2] * 0.8]);
  tri.forEach((f, n) => {
    const N = unit(cross(sub(f[1], f[0]), sub(f[2], f[0]))), s = 0.66 + 0.36 * Math.max(0, dot(N, light)), id = f[4] ? 1 + (Math.abs(N[0]) > 0.5 ? 0 : Math.abs(N[1]) > 0.5 ? 1 : 2) : 0;
    const [a, b, c] = flat[n], ax = X(a), ay = Y(a), bx = X(b), by = Y(b), cx = X(c), cy = Y(c), A = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(A) < 1e-9) return;
    whole[f[3]] += Math.abs(A) / 4;               // half the triangle's area, and a shut shape shows half its sides
    if (A > 0) return;                            // its back: always behind its own front
    const xa = Math.max(0, Math.floor(Math.min(ax, bx, cx))), xb = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))), ya = Math.max(0, Math.floor(Math.min(ay, by, cy))), yb = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
    const ux = (by - cy) / A, vx = (cy - ay) / A;
    for (let y = ya; y <= yb; y++) {
      const px = xa + 0.5, py = y + 0.5;
      let u = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / A, v = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / A;
      for (let x = xa, i = y * W + xa; x <= xb; x++, i++, u += ux, v += vx) {
        const w = 1 - u - v;
        if (u < 0 || v < 0 || w < 0) continue;
        const z = u * a[2] + v * b[2] + w * c[2];
        if (z > deep[i]) { deep[i] = z; part[i] = f[3]; face[i] = id; shade[i] = s; }
      }
    }
  });
  return { part, face, shade, whole, deep };
}
/* The parts nobody can see from here: less than `least` of what each would show with nothing in front of it. What an exploded view is
   for is showing every part, so the bench counts these (hinges and runners are small and sit behind their boards: boards only). */
export function hiddenParts(t, { apart = 1, yaw = 32, pitch = 18, least = 0.08 } = {}) {
  const W = 420, H = 420, v = view(t, W, H, { apart, yaw, pitch }), seen = new Uint32Array(t.parts.length);
  for (const p of v.part) if (p >= 0) seen[p]++;
  return t.parts.filter((p, i) => p.cut && seen[i] < least * v.whole[i]);
}
/* The picture, as a PNG (view's options, and its size and background). hung: on a wall, with the floor well below it. */
export function drawPng(t, { width = 768, height = 768, bg = '#f2f2f0', hung = false, ...how } = {}) {
  const S = 2, W = width * S, H = height * S, { part, face, shade } = view(t, W, H, hung ? { fill: 0.6, ...how } : how), floor = hung ? H * 0.9 : H, boards = [205, 196, 180];
  const body = rgb(t.color), trim = rgb(t.trim || t.color), paper = rgb(bg), ink = luma(body) < 0.3 ? [150, 148, 144] : [44, 42, 38];
  const col = t.parts.map(p => (p.k ? rgb(p.k) : METAL.has(p.r) ? [168, 170, 170] : p.r === 'leg' || /^plinth/i.test(p.n) ? trim : body)), px = new Float32Array(W * H * 3);
  // ink where the next pixel right, down or left is another part, or another side of this one (no arrays in here: it runs for every pixel)
  const other = (i, j) => part[j] !== part[i] || (face[j] !== face[i] && face[i] !== 0);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
    const p = part[i], edge = (x + 1 < W && other(i, i + 1)) || (y + 1 < H && other(i, i + W)) || (x > 0 && other(i, i - 1)), c = edge ? ink : p < 0 ? (y > floor ? boards : paper) : col[p], k = edge || p < 0 ? 1 : shade[i], o = 3 * i;
    px[o] = Math.min(255, c[0] * k); px[o + 1] = Math.min(255, c[1] * k); px[o + 2] = Math.min(255, c[2] * k);
  }
  const raw = Buffer.alloc(width * height * 3);
  for (let y = 0, o = 0; y < height; y++) { for (let x = 0; x < width; x++) for (let c = 0; c < 3; c++) { let v = 0; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) v += px[3 * ((y * S + j) * W + x * S + i) + c]; raw[o++] = Math.round(v / (S * S)); } }
  return writePng(raw, width, height);
}

/* A picture's pixels (three bytes each, a row after another) as a PNG, and a PNG's pixels back: the plain 8-bit kind, over white where
   it's see-through. */
export function writePng(px, w, h) {
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length, 0); b.write(type, 4, 'latin1'); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length); return b; };
  const head = Buffer.alloc(13), raw = Buffer.alloc((w * 3 + 1) * h); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  for (let y = 0; y < h; y++) px.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}
export function readPng(file) {
  const got = {}, data = []; let o = 8;
  while (o < file.length) { const n = file.readUInt32BE(o), k = file.toString('latin1', o + 4, o + 8), d = file.subarray(o + 8, o + 8 + n); if (k === 'IDAT') data.push(d); else got[k] = d; o += 12 + n; }
  const H = got.IHDR, w = H.readUInt32BE(0), h = H.readUInt32BE(4), n = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[H[9]]; if (H[8] !== 8 || H[12]) throw new Error('only a plain 8-bit PNG can be read');
  const raw = inflateSync(Buffer.concat(data)), row = w * n, all = Buffer.alloc(row * h), px = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0, f = raw[y * (row + 1)], i = y * row; x < row; x++, i++) {
    const a = x >= n ? all[i - n] : 0, b = y ? all[i - row] : 0, c = x >= n && y ? all[i - row - n] : 0, p = a + b - c, [pa, pb, pc] = [Math.abs(p - a), Math.abs(p - b), Math.abs(p - c)];
    all[i] = raw[y * (row + 1) + 1 + x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
  }
  for (let i = 0; i < w * h; i++) {
    const at = all.subarray(i * n, i * n + n), c = H[9] === 3 ? got.PLTE.subarray(at[0] * 3, at[0] * 3 + 3) : n < 3 ? [at[0], at[0], at[0]] : at, a = H[9] === 3 ? (got.tRNS && at[0] < got.tRNS.length ? got.tRNS[at[0]] : 255) : n % 2 ? 255 : at[n - 1];
    for (let k = 0; k < 3; k++) px[3 * i + k] = Math.round((c[k] * a + 255 * (255 - a)) / 255);
  }
  return { px, w, h };
}
/* A measuring grid over a picture (a PNG in, a PNG out), so the model reads where an edge is instead of guessing: a dot at every tenth of
   its height, up and across, numbered in a margin added to its left and under it, so no number covers a size somebody wrote on it. Dots,
   not lines: a line across a cabinet's front could be taken for the edge of a drawer. GRID_SAID goes with it, after the person's words. */
export const GRID_SAID = 'Red dots are printed over the picture to measure with, a square grid numbered up the left side and along the bottom. They are not part of the piece. Before you give a height or a width, read off which numbers its edges are at.';
const DIGITS = [0b111101101101111, 0b010110010010111, 0b111001111100111, 0b111001111001111, 0b101101111001001, 0b111100111001111, 0b111100111101111, 0b111001001001001, 0b111101111101111, 0b111101111001111];          // three across, five down
export function withGrid(file) {
  const { px, w, h } = readPng(file), step = h / 10, big = Math.max(2, Math.round(h / 256)), left = 11 * big, W = w + left, H = h + 9 * big, out = Buffer.alloc(W * H * 3, 255);
  for (let y = 0; y < h; y++) px.copy(out, 3 * (y * W + left), 3 * y * w, 3 * (y + 1) * w);
  const red = (x, y, n) => { x = Math.round(x); y = Math.round(y); for (let j = y; j < y + n; j++) for (let i = x; i < x + n; i++) out.set([214, 38, 30], 3 * (j * W + i)); };
  const number = (x, y, n) => [...String(n)].forEach((d, k) => { for (let i = 0; i < 15; i++) if ((DIGITS[d] >> (14 - i)) & 1) red(x + big * (4 * k + (i % 3)), y + big * Math.floor(i / 3), big); });
  for (let y = 1; y < 10; y++) { number(2 * big, h - y * step - 2.5 * big, 10 * y); for (let x = 1; x * step < w - big; x++) red(left + x * step - big, h - y * step - big, 2 * big); }
  for (let x = 1; x * step < w - 5 * big; x++) number(left + x * step - (x < 10 ? 3.5 : 5.5) * big, h + 2 * big, 10 * x);
  return writePng(out, W, H);
}
/* Lines over a picture already drawn (a PNG), each { a, b } in its pixels: how the bench lays what came back over what was asked. */
export function linesOver(png, lines, colour = [214, 40, 40], thick = 1.6) {
  const { px, w, h } = readPng(png);
  for (const { a, b } of lines) {
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1])));
    for (let i = 0; i <= n; i++) {
      const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n;
      for (let v = Math.floor(y - thick); v <= y + thick; v++) for (let u = Math.floor(x - thick); u <= x + thick; u++) if (u >= 0 && v >= 0 && u < w && v < h && Math.hypot(u - x, v - y) <= thick) for (let k = 0; k < 3; k++) px[3 * (v * w + u) + k] = colour[k];
    }
  }
  return writePng(px, w, h);
}
