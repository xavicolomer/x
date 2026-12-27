/* =====================================================================
   The shop list as a PDF, to take to the shop: Kobo's mark and green, what to buy with its measures (each with a box to tick there),
   the total, and the cut list with its plans to scale.
   - A module of its own, outside the app's shared scope: the app hands it everything as plain text and numbers (shopSheet,
     ui/guide/assembly.jsx) and it reads nothing else. On the web build.mjs splits it (with jsPDF and its fonts) into a file under
     assets/, fetched the first time someone downloads a list; in the offline file and on claude.ai it's inside, as everything is.
   - A tube with angled ends comes as its outline (`ends`, millimetres on the paper) and what each end is (`angles`).
   - Lengths arrive already written in the person's units; the paper is A4, or US Letter for imperial.
   ===================================================================== */
import { jsPDF } from 'jspdf';
import qrcode from 'qrcode-generator';
import geist400 from '../fonts/geist-400.ttf';
import geist700 from '../fonts/geist-700.ttf';

const INK = '#141414', MUTED = '#6a6a66', LINE = '#e7e7e4', GREEN = '#2c6b58', SOFT = '#e8f2ee', CUT = '#f3eee4', LEFT = '#f4f4f2';
const MM = 0.3528;                                      // a point, in mm: a line of text is about its size in points × MM × 1.35

/* Text the fonts can draw. The Geist here is its Latin subset made static (src/fonts, geist-400.ttf and geist-700.ttf): it has no
   eighths of an inch, so 15⅝ is written 15 5/8; arrows are dropped; a letter with an accent it lacks keeps its letter; anything
   else it can't draw becomes a "?" rather than an empty box. */
const EIGHTHS = { '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };
const DRAWN = /[ -~ -ÿıŒœ–—‘’‚“”•…′″€™−]/;
export function pdfText(s) {
  const t = String(s ?? '').replace(/(\d)?([⅛⅜⅝⅞])/g, (_, d, f) => (d ? d + ' ' : '') + EIGHTHS[f]).replace(/\s*[↗→]/g, '');
  return [...t].map(ch => (DRAWN.test(ch) ? ch : DRAWN.test(ch.normalize('NFD')[0]) ? ch.normalize('NFD')[0] : '?')).join('');
}

/* sheet: { paper: 'a4' | 'letter', what (what it is: 'Shopping list', or 'Shopping list and parts'), title, sub, facts, url, date, site, qr: { url, label },
     groups: [{ name, lines: [{ title, small, price, link, linkText }] }], totalLabel, total, note,
     cuts: [{ kind: 'sheets', title, sub, rows: [{ letter, name, size, count }], W, H, sheets: [{ cuts: [{ x, y, w, h, letter }] }] }
          | { kind: 'strips', title, sub, rows, L, strips: [{ cuts: [{ len, joined, label }] }] }
          | { kind: 'parts', title, sub, rows: [], parts: [{ title, size, seen, len, wid, lenText, widText, heads: [7 texts],
              holes: [{ u, v, r, sink (its countersink's radius, 0 for none), through, far, mine, into: null | [du, dv, depth] (a hole into an edge: which way it runs in, how far),
              cells: [7 texts] }], marks: [{ u, v, cells }], bare: what to say when it has neither }] }],
     cutNote }
   Returns the PDF as a Blob. */
export async function shopPdf(sheet) {
  const doc = new jsPDF({ unit: 'mm', format: sheet.paper === 'letter' ? 'letter' : 'a4' });
  doc.addFileToVFS('Geist-Regular.ttf', geist400); doc.addFont('Geist-Regular.ttf', 'Geist', 'normal');
  doc.addFileToVFS('Geist-Bold.ttf', geist700); doc.addFont('Geist-Bold.ttf', 'Geist', 'bold');
  const what = sheet.what || 'Shopping list';
  doc.setProperties({ title: `${pdfText(sheet.title)}: ${what.toLowerCase()}`, subject: what, creator: 'Kobo' });
  // the pages: 16 mm margins; a light green band across the top (tall with the QR code on the first page, slim after it) and the
  // bottom, Kobo's soft green; the content between them
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight(), M = 16, R = W - M, CW = W - 2 * M;
  const TOP2 = 12, FOOT = 13, BOTTOM = H - FOOT - 7;
  let y = M;
  const font = (size, bold = false, color = INK) => { doc.setFont('Geist', bold ? 'bold' : 'normal'); doc.setFontSize(size); doc.setTextColor(color); };
  const lineH = (size) => size * MM * 1.35;
  const wrap = (s, w) => (s ? doc.splitTextToSize(pdfText(s), w) : []);
  const text = (s, x, yy, o) => doc.text(pdfText(s), x, yy, o);
  const room = (h) => { if (y + h > BOTTOM) { doc.addPage(); y = TOP2 + 10; } };
  const rule = (yy, color = LINE) => { doc.setDrawColor(color); doc.setLineWidth(0.2); doc.line(M, yy, R, yy); };
  const link = (s, x, yy, url, align) => {
    if (!url) return;
    const w = doc.getTextWidth(pdfText(s));
    text(s, x, yy, align ? { align } : undefined);
    doc.link(align === 'right' ? x - w : x, yy - 3, w, 4, { url });
  };
  // a closed shape through points, filled
  const shape = (pts, style = 'F') => doc.lines(pts.slice(1).map(([px, py], i) => [px - pts[i][0], py - pts[i][1]]), pts[0][0], pts[0][1], [1, 1], style, true);
  // Kobo's mark, the house with walls (KoboMark, ui/parts.jsx), from its 48-unit square
  const mark = (x, yy, size, color) => {
    const k = size / 48, P = (px, py) => [x + px * k, yy + py * k];
    doc.setFillColor(color);
    doc.rect(x + 6 * k, yy + 6 * k, 36 * k, 6 * k, 'F');
    shape([P(6, 18), P(15.51, 18), P(6, 27.51)]);
    shape([P(32.49, 18), P(42, 18), P(42, 27.51)]);
    shape([P(6, 42), P(6, 36), P(24, 18), P(42, 36), P(42, 42)]);
  };
  // the mark beside a line of text: its drawn part (36 of its 48 units) standing on the text's baseline, about 1.35 times as tall
  // as the capitals, its left edge on x; returns where the text goes
  const lockup = (x, baseline, size) => {
    const box = size * 0.71 * MM * 1.35 * 48 / 36;           // the capitals are about 0.71 of the size in points
    mark(x - box * 6 / 48, baseline - box * 42 / 48, box, GREEN);
    return x + box * 36 / 48 + size * MM * 0.45;
  };
  // a QR code, square, dark modules in ink: runs along each row drawn as one rectangle, a hair taller and wider than the module so
  // no viewer shows seams between them
  const qrDraw = (url, x, yy, size) => {
    const q = qrcode(0, 'M'); q.addData(url); q.make();
    const n = q.getModuleCount(), s = size / n;
    doc.setFillColor(INK);
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (!q.isDark(r, c)) continue;
        let e = c; while (e + 1 < n && q.isDark(r, e + 1)) e++;
        doc.rect(x + c * s, yy + r * s, (e - c + 1) * s + 0.02, s + 0.02, 'F');
        c = e;
      }
    }
  };
  const heading = (s) => { room(16); y += 5; font(8.5, true, MUTED); doc.setCharSpace(0.3); text(s.toUpperCase(), M, y); doc.setCharSpace(0); y += 3; };

  const capOf = (pt) => pt * 0.71 * MM;                          // the height of a size's capitals, in mm

  // ---- the top, on the light green band: the mark and the name at the left; at the right a QR code to the project on Kobo (a
  // printed list leads back to it), on a white square that keeps its quiet edge, and beside it what this is, when, and what
  // scanning it does; then the project, its facts and its link
  const QR = 22, QP = 2.5, QT = 4, HB = QT * 2 + QR + 2 * QP;
  doc.setFillColor(SOFT); doc.rect(0, 0, W, HB, 'F');
  const kBase = HB / 2 + capOf(20) / 2;
  font(20, true); text('Kobo', lockup(M, kBase, 20), kBase);
  let right = R;
  if (sheet.qr) {
    doc.setFillColor('#ffffff'); doc.roundedRect(R - QR - 2 * QP, QT, QR + 2 * QP, QR + 2 * QP, 1.5, 1.5, 'F');
    qrDraw(sheet.qr.url, R - QR - QP, QT + QP, QR);
    right = R - QR - 2 * QP - 4;
  }
  font(11, true); text(what, right, QT + QP + 3.4, { align: 'right' });
  font(9, false, MUTED); text(sheet.date, right, QT + QP + 8, { align: 'right' });
  if (sheet.qr) {
    const lines = wrap(sheet.qr.label, 46);
    font(8, false, MUTED); lines.forEach((l, i) => text(l, right, QT + QP + QR - 0.4 - (lines.length - 1 - i) * lineH(8), { align: 'right' }));
  }
  y = HB + 12;
  font(20, true);
  for (const l of wrap(sheet.title, CW)) { room(9); text(l, M, y); y += lineH(20); }
  font(10, false, MUTED);
  for (const l of wrap([sheet.sub, sheet.facts].filter(Boolean).join(' · '), CW)) { text(l, M, y); y += lineH(10); }
  if (sheet.url) { font(9, false, GREEN); link(sheet.url, M, y, sheet.url); y += lineH(9); }
  y += 2;

  // ---- what to buy, by group: a box to tick, the name, its measures or how many, its price and its shop
  for (const g of sheet.groups) {
    heading(g.name);
    for (const ln of g.lines) {
      font(10, true); const endW = Math.max(ln.price ? doc.getTextWidth(pdfText(ln.price)) : 0, 18);
      const title = wrap(ln.title, CW - 9 - endW - 4);
      font(8.5); const small = wrap(ln.small, CW - 9 - endW - 4);
      // the text's baselines from the first: the name's lines, then its measures'. The row has as much room above the capitals as
      // below the last baseline, and the box, and the price and link at the right, are centred on the text between them.
      const PAD = 3.4, base = [...title.map((_, i) => i * lineH(10)), ...small.map((_, j) => title.length * lineH(10) - 0.6 + j * lineH(8.5))];
      const last = base[base.length - 1], h = PAD + capOf(10) + last + PAD;
      room(h);
      const b0 = y + PAD + capOf(10), mid = y + PAD + (capOf(10) + last) / 2;
      doc.setDrawColor(INK); doc.setLineWidth(0.3); doc.roundedRect(M, mid - 1.9, 3.8, 3.8, 0.7, 0.7, 'S');
      font(10, true); title.forEach((l, i) => text(l, M + 9, b0 + base[i]));
      font(8.5, false, MUTED); small.forEach((l, j) => text(l, M + 9, b0 + base[title.length + j]));
      if (ln.price && ln.link) {
        font(10, true); text(ln.price, R, mid - 0.5, { align: 'right' });
        font(8.5, true, GREEN); link(ln.linkText || 'Shop', R, mid + 0.5 + capOf(8.5), ln.link, 'right');
      } else if (ln.price) { font(10, true); text(ln.price, R, mid + capOf(10) / 2, { align: 'right' }); }
      else if (ln.link) { font(8.5, true, GREEN); link(ln.linkText || 'Shop', R, mid + capOf(8.5) / 2, ln.link, 'right'); }
      y += h; rule(y);
    }
  }
  if (sheet.total) {
    room(12); y += 7;
    font(11, true); text(sheet.totalLabel, M, y); text(sheet.total, R, y, { align: 'right' });
    y += 3;
  }
  if (sheet.note) { y += 3; font(8.5, false, MUTED); for (const l of wrap(sheet.note, CW)) { room(5); text(l, M, y); y += lineH(8.5); } }

  // ---- the cut list: for each board or moulding, its parts and their sizes, then each sheet or strip drawn to scale
  for (const c of sheet.cuts) {
    heading(c.title);
    if (c.sub) { font(9, false, MUTED); for (const l of wrap(c.sub, CW)) { text(l, M, y + 1.5); y += lineH(9); } y += 0.5; }
    for (const r of c.rows) {
      room(8);
      doc.setDrawColor(INK); doc.setLineWidth(0.3); doc.setFillColor('#ffffff'); doc.circle(M + 2.4, y + 3.6, 2.4, 'FD');
      font(7.5, true); text(r.letter, M + 2.4, y + 4.6, { align: 'center' });
      font(9.5, true); text(r.name, M + 8, y + 4.6);
      font(9.5); text(r.size, M + CW * 0.5, y + 4.6);
      font(9.5, true); text(`× ${r.count}`, R, y + 4.6, { align: 'right' });
      y += 7.2; rule(y);
    }
    y += 4;
    if (c.kind === 'sheets') {
      const k = Math.min(CW / c.W, 72 / c.H), sh = c.H * k;      // at most 72 mm tall, so two sheets share a page
      c.sheets.forEach((s, i) => {
        room(sh + 9);
        font(8.5, false, MUTED); text(`Sheet ${i + 1} of ${c.sheets.length}`, M, y + 2); y += 4;
        doc.setDrawColor(LINE); doc.setLineWidth(0.25); doc.setFillColor(LEFT); doc.rect(M, y, c.W * k, sh, 'FD');
        doc.setDrawColor(INK);
        for (const p of s.cuts) {
          doc.setFillColor(CUT); doc.rect(M + p.x * k, y + p.y * k, p.w * k, p.h * k, 'FD');
          if (p.w * k > 5 && p.h * k > 4) { font(8, true); text(p.letter, M + (p.x + p.w / 2) * k, y + (p.y + p.h / 2) * k + 1.2, { align: 'center' }); }
        }
        y += sh + 5;
      });
    }
    if (c.kind === 'strips') {
      const k = CW / c.L, bh = 7, run = c.square ? 0 : 3;
      c.strips.forEach((s) => {
        room(bh + 4);
        let x = M, flip = false;
        doc.setDrawColor(INK); doc.setLineWidth(0.25);
        for (const p of s.cuts) {
          const pw = Math.max(p.len * k, run * 2 + 1), r = p.joined ? 0 : run;
          const pts = flip ? [[x, y], [x + pw, y], [x + pw - r, y + bh], [x + r, y + bh]] : [[x + r, y], [x + pw - r, y], [x + pw, y + bh], [x, y + bh]];
          doc.setFillColor(CUT); shape(pts, 'FD');
          if (pw > 22) { font(7.5, true); text(p.label, x + pw / 2, y + bh / 2 + 1.2, { align: 'center' }); }
          x += pw + 0.6; flip = !flip;
        }
        if (R - x > 1) { doc.setDrawColor(LINE); doc.setFillColor(LEFT); doc.rect(x, y, R - x, bh, 'FD'); }
        y += bh + 3;
      });
    }
    // each part as it's drilled: its name, size and how it's seen; its outline to scale (at most 46 mm tall, or 120 for a part that
    // stands tall and narrow, a side, so its holes have room), the two edges it's
    // measured from heavy, its holes numbered (the maker's own in green; through: filled; from the other face: dashed; into an edge: two
    // dashed lines in from it, as deep as it goes) and its marks as crosses; then the table of where each is
    if (c.kind === 'parts') {
      // the table's columns; what a hole is for wraps onto a second line when it's long
      const COLS = [0, 11, 45, 79, 93, 109, 126], cellW = (i) => (i < COLS.length - 1 ? COLS[i + 1] - COLS[i] - 1.5 : CW - COLS[i]);
      const row = (cells, bold, colorFirst) => {
        font(7.5); const last = wrap(cells[cells.length - 1], cellW(cells.length - 1)).slice(0, 2), h = 4.2 + (last.length - 1) * lineH(7.5);
        room(h + 0.2);
        cells.forEach((cv, i) => {
          font(7.5, bold || i === 0, i === 0 && colorFirst ? colorFirst : bold ? MUTED : INK);
          if (i === cells.length - 1) last.forEach((l, j) => text(l, M + COLS[i], y + j * lineH(7.5)));
          else text(wrap(cv, cellW(i))[0] || '', M + COLS[i], y);
        });
        return h;
      };
      for (const p of c.parts) {
        const k = Math.min((CW - 30) / p.len, (p.wid > p.len * 2 ? 120 : 46) / p.wid), dw = p.ends ? p.ends.w : p.len * k, dh = p.ends ? p.ends.h : p.wid * k;
        // the part and its table on one page when they fit on one, else at least its drawing and the table's first rows
        const whole = 14 + dh + 12 + 5 + (p.holes.length + p.marks.length) * 4.6;
        room(whole <= BOTTOM - TOP2 - 10 ? whole : 14 + dh + 12 + 5 + 3 * 4.6);
        y += 3; font(10, true); text(p.title, M, y); font(8.5, false, MUTED); text(p.size, R, y, { align: 'right' }); y += lineH(8.5) + 0.5;
        for (const l of wrap(p.seen, CW)) { text(l, M, y); y += lineH(8.5); }
        const x0 = M + 12, top = y + 5, yb = top + dh;
        // a tube whose ends aren't square: its outline (tubeOutline, frame-kit.js, in mm), with each end's angle
        if (p.ends) {
          font(7.5, false, MUTED); text(p.lenText, x0 + dw / 2, top - 1.6, { align: 'center' });
          doc.setDrawColor(INK); doc.setLineWidth(0.3);
          for (const q of p.ends.parts) q.forEach(([ax, ay], i) => { const [bx, by] = q[(i + 1) % q.length]; doc.line(x0 + ax, top + ay, x0 + bx, top + by); });
          font(8, true); text(p.angles[0], x0, yb + 4.5); text(p.angles[1], x0 + dw, yb + 4.5, { align: 'right' });
          y = yb + 11; continue;
        }
        font(7.5, false, MUTED); text(p.lenText, x0 + dw / 2, top - 1.6, { align: 'center' }); text(p.widText, x0 + dw + 2, top + dh / 2 + 1);
        doc.setDrawColor(INK); doc.setLineWidth(0.25); doc.setFillColor(CUT); doc.rect(x0, top, dw, dh, 'FD');
        doc.setLineWidth(0.8); doc.line(x0, top, x0, yb); doc.line(x0, yb, x0 + dw, yb);
        doc.setLineWidth(0.3);
        for (const m of p.marks) { const cx = x0 + m.u * k, cy = yb - m.v * k; doc.setDrawColor(MUTED); doc.line(cx - 1.4, cy, cx + 1.4, cy); doc.line(cx, cy - 1.4, cx, cy + 1.4); }
        p.holes.forEach((o, i) => {
          const cx = x0 + o.u * k, cy = yb - o.v * k, r = Math.max(0.55, o.r * k), col = o.mine ? GREEN : INK;
          if (o.into) {
            const [ex, ey0, deep] = o.into, ey = -ey0, w = Math.max(0.45, o.r * k), L = Math.max(1.2, deep * k);
            doc.setDrawColor(col); doc.setLineDashPattern([0.5, 0.4], 0);
            doc.line(cx - ey * w, cy + ex * w, cx - ey * w + ex * L, cy + ex * w + ey * L);
            doc.line(cx + ey * w, cy - ex * w, cx + ey * w + ex * L, cy - ex * w + ey * L);
            doc.line(cx - ey * w + ex * L, cy + ex * w + ey * L, cx + ey * w + ex * L, cy - ex * w + ey * L);
            doc.setLineDashPattern([], 0);
            if (p.holes.length <= 40) { font(5.5, true, col); text(String(i + 1), cx + ex * (L + 0.8), cy + ey * (L + 0.8) + (ey > 0 ? 1.8 : ey < 0 ? 0 : 0.9), { align: ex > 0 ? 'left' : ex < 0 ? 'right' : 'center' }); }
            return;
          }
          doc.setDrawColor(col); doc.setFillColor(o.through ? col : '#ffffff');
          if (o.far) doc.setLineDashPattern([0.5, 0.4], 0);
          doc.circle(cx, cy, r, 'FD');
          // its countersink: a ring as wide as the screw's head
          if (o.sink) { doc.setLineWidth(0.2); doc.circle(cx, cy, Math.max(r + 0.35, o.sink * k), 'S'); doc.setLineWidth(0.3); }
          if (o.far) doc.setLineDashPattern([], 0);
          if (p.holes.length <= 40) { font(5.5, true, col); text(String(i + 1), cx + r + 0.3, cy - r - 0.2); }
        });
        y = yb + 7;
        if (p.bare) { font(8.5, false, MUTED); for (const l of wrap(p.bare, CW)) { room(5); text(l, M, y); y += lineH(8.5); } y += 2; continue; }
        row(p.heads, true); y += 1.2; rule(y); y += 3.6;
        // (row may start a new page, moving y: so it's read after)
        for (const o of p.holes) { const h = row(o.cells, false, o.mine ? GREEN : null); y += h; }
        for (const m of p.marks) { const h = row(m.cells, false, MUTED); y += h; }
        y += 2;
      }
    }
  }
  if (sheet.cutNote) { y += 1; font(8.5, false, MUTED); for (const l of wrap(sheet.cutNote, CW)) { room(5); text(l, M, y); y += lineH(8.5); } }

  // ---- each page's bands: after the first, a slim one at the top with the mark and what this is; on every page one at the foot,
  // where it was made and the page
  const n = doc.getNumberOfPages(), short = doc.splitTextToSize(pdfText(sheet.title), CW * 0.6)[0] || '';
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    if (i > 1) {
      doc.setFillColor(SOFT); doc.rect(0, 0, W, TOP2, 'F');
      const tb = TOP2 / 2 + capOf(11) / 2;
      font(11, true); text('Kobo', lockup(M, tb, 11), tb);
      font(8.5, false, MUTED); text(`${short} · ${what}`, R, TOP2 / 2 + capOf(8.5) / 2, { align: 'right' });
    }
    doc.setFillColor(SOFT); doc.rect(0, H - FOOT, W, FOOT, 'F');
    const fb = H - FOOT / 2 + capOf(8.5) / 2;
    font(8.5, false, MUTED); text(`Made with Kobo · ${sheet.site}`, lockup(M, fb, 8.5), fb);
    text(`${i} / ${n}`, R, fb, { align: 'right' });
  }
  return doc.output('blob');
}
