/* =====================================================================
   Kobo screens: Explore, My rooms, Catalogue, For shops, and the 3D studio.
   ===================================================================== */
let toastTimer = 0;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 4200); }
/* opts.full: a picker, full screen on phones (its search and filters stay at the top while the choices scroll). */
function openDialog(html, onClick, onSubmit, opts) {
  const back = $('dlg'), box = $('dlg-box');
  box.innerHTML = html; back.hidden = false; back.classList.toggle('full', !!(opts && opts.full));
  box.onclick = (e) => { const t = e.target.closest('[data-close]'); if (t) { closeDialog(); return; } onClick && onClick(e); };
  box.onsubmit = (e) => { e.preventDefault(); onSubmit && onSubmit(e); };
  box.onchange = box.oninput = null; box.style.cssText = '';
  dialogButtons(box, !!(opts && opts.full));
  const first = box.querySelector('input, select, textarea, button:not(.dlg-x)') || box.querySelector('button'); first && first.focus();
  return box;
}
/* Where a dialog's buttons go (DESIGN.md, Dialogs), whatever its own markup says: the way out written in its header (Cancel, Close)
   joins the main button at the bottom right, on its left, and is called Cancel there. That's when the main button (the filled one,
   or the form's submit) ends the dialog, with nothing to fill in after it. Otherwise, the way out stays at the top right as an ×,
   for a dialog that does its work as you go (Units, Privacy) or has a main button partway down (Share). Pickers keep their Done at
   the top, which stays put while the choices scroll. */
function dialogButtons(box, full) {
  const out = box.querySelector('.dlg-h > [data-close]');
  if (!out || full) return;
  const main = [...box.querySelectorAll('.btn.primary:not(.small), button[type="submit"]')].filter(b => !b.closest('.dlg-h, .card, .grid, .opts')).pop();
  const row = main && main.parentElement;
  const later = row && [...box.querySelectorAll('button, input, select, textarea, a[href]')].some(el => !row.contains(el) && (row.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING));
  if (main && !later) {
    let foot = row;
    if (row === box || row.tagName === 'FORM' || row.children.length > 6) {         // the button stands alone in the dialog: give it a row
      foot = document.createElement('div'); row.insertBefore(foot, main); foot.appendChild(main);
    }
    foot.classList.add('dlg-foot');
    if (foot.querySelector('[data-close]')) { out.remove(); return; }              // it has its own Cancel there already
    const spacer = [...foot.children].find(c => c.classList.contains('grow') || /flex:\s*1/.test(c.getAttribute('style') || ''));
    out.classList.remove('small');
    if (/^(close|done)$/i.test(out.textContent.trim())) out.textContent = 'Cancel';
    foot.insertBefore(out, spacer ? spacer.nextSibling : foot.firstElementChild);
    return;
  }
  const label = out.textContent.trim() || 'Close';
  out.className = 'dlg-x'; out.setAttribute('aria-label', label); out.title = label;
  out.innerHTML = icon('x', 20);
}
function closeDialog() { $('dlg').hidden = true; $('dlg').classList.remove('full'); $('dlg-box').innerHTML = ''; }
$('dlg').addEventListener('click', (e) => { if (e.target === $('dlg')) closeDialog(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('dlg').hidden) closeDialog(); });
/*! The icons below are Lucide's (https://lucide.dev), copied from lucide-react 1.25.0:
    ISC License. Copyright (c) 2026 Lucide Icons and Contributors.
    Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided
    that the above copyright notice and this permission notice appear in all copies.
    THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED
    WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR
    CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT,
    NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE. */
/* Kobo's icons are Lucide's, drawn in the text's colour: the catalogue's groups and the tools. A new one is copied from Lucide too
   (a node of lucide-react's icons, as SVG), never drawn by hand; where Lucide has none that fits, the toolbox. */
const ICONS = {
  bookmark: '<path d="M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z"/>',
  star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
  megaphone: '<path d="M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z"/><path d="M6 14a12 12 0 0 0 2.4 7.2 2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14"/><path d="M8 6v8"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  'lock-open': '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>',
  'layout-grid': '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  sofa: '<path d="M20 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v3"/><path d="M2 16a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-5a2 2 0 0 0-4 0v1.5a.5.5 0 0 1-.5.5h-11a.5.5 0 0 1-.5-.5V11a2 2 0 0 0-4 0z"/><path d="M4 18v2"/><path d="M20 18v2"/><path d="M12 4v9"/>',
  'lamp-floor': '<path d="M12 10v12"/><path d="M17.929 7.629A1 1 0 0 1 17 9H7a1 1 0 0 1-.928-1.371l2-5A1 1 0 0 1 9 2h6a1 1 0 0 1 .928.629z"/><path d="M9 22h6"/>',
  'flower-2': '<path d="M12 5a3 3 0 1 1 3 3m-3-3a3 3 0 1 0-3 3m3-3v1M9 8a3 3 0 1 0 3 3M9 8h1m5 0a3 3 0 1 1-3 3m3-3h-1m-2 3v-1"/><circle cx="12" cy="8" r="2"/><path d="M12 10v12"/><path d="M12 22c4.2 0 7-1.667 7-5-4.2 0-7 1.667-7 5Z"/><path d="M12 22c-4.2 0-7-1.667-7-5 4.2 0 7 1.667 7 5Z"/>',
  'paint-roller': '<rect width="16" height="6" x="2" y="2" rx="2"/><path d="M10 16v-2a2 2 0 0 1 2-2h8a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect width="4" height="6" x="8" y="16" rx="1"/>',
  wallpaper: '<path d="M12 17v4"/><path d="M8 21h8"/><path d="m9 17 6.1-6.1a2 2 0 0 1 2.81.01L22 15"/><circle cx="8" cy="9" r="2"/><rect x="2" y="3" width="20" height="14" rx="2"/>',
  'grid-2x2': '<path d="M12 3v18"/><path d="M3 12h18"/><rect x="3" y="3" width="18" height="18" rx="2"/>',
  hammer: '<path d="m15 12-9.373 9.373a1 1 0 0 1-3.001-3L12 9"/><path d="m18 15 4-4"/><path d="m21.5 11.5-1.914-1.914A2 2 0 0 1 19 8.172v-.344a2 2 0 0 0-.586-1.414l-1.657-1.657A6 6 0 0 0 12.516 3H9l1.243 1.243A6 6 0 0 1 12 8.485V10l2 2h1.172a2 2 0 0 1 1.414.586L18.5 14.5"/>',
  ruler: '<path d="M21.3 15.3a2.4 2.4 0 0 1 0 3.4l-2.6 2.6a2.4 2.4 0 0 1-3.4 0L2.7 8.7a2.41 2.41 0 0 1 0-3.4l2.6-2.6a2.41 2.41 0 0 1 3.4 0Z"/><path d="m14.5 12.5 2-2"/><path d="m11.5 9.5 2-2"/><path d="m8.5 6.5 2-2"/><path d="m17.5 15.5 2-2"/>',
  'ruler-dimension-line': '<path d="M10 15v-3"/><path d="M14 15v-3"/><path d="M18 15v-3"/><path d="M2 8V4"/><path d="M22 6H2"/><path d="M22 8V4"/><path d="M6 15v-3"/><rect x="2" y="12" width="20" height="8" rx="2"/>',
  pencil: '<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>',
  slice: '<path d="M11 16.586V19a1 1 0 0 1-1 1H2L18.37 3.63a1 1 0 1 1 3 3l-9.663 9.663a1 1 0 0 1-1.414 0L8 14"/>',
  syringe: '<path d="m18 2 4 4"/><path d="m17 7 3-3"/><path d="M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5"/><path d="m9 11 4 4"/><path d="m5 19-3 3"/><path d="m14 4 6 6"/>',
  eraser: '<path d="M21 21H8a2 2 0 0 1-1.42-.587l-3.994-3.999a2 2 0 0 1 0-2.828l10-10a2 2 0 0 1 2.829 0l5.999 6a2 2 0 0 1 0 2.828L12.834 21"/><path d="m5.082 11.09 8.828 8.828"/>',
  'triangle-right': '<path d="M22 18a2 2 0 0 1-2 2H3c-1.1 0-1.3-.6-.4-1.3L20.4 4.3c.9-.7 1.6-.4 1.6.7Z"/>',
  drill: '<path d="M10 18a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H5a3 3 0 0 1-3-3 1 1 0 0 1 1-1z"/><path d="M13 10H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1l-.81 3.242a1 1 0 0 1-.97.758H8"/><path d="M14 4h3a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-3"/><path d="M18 6h4"/><path d="m5 10-2 8"/><path d="m7 18 2-8"/>',
  toolbox: '<path d="M16 12v4"/><path d="M16 6a2 2 0 0 1 1.414.586l4 4A2 2 0 0 1 22 12v7a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 .586-1.414l4-4A2 2 0 0 1 8 6z"/><path d="M16 6V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/><path d="M2 14h20"/><path d="M8 12v4"/>',
  paintbrush: '<path d="m14.622 17.897-10.68-2.913"/><path d="M18.376 2.622a1 1 0 1 1 3.002 3.002L17.36 9.643a.5.5 0 0 0 0 .707l.944.944a2.41 2.41 0 0 1 0 3.408l-.944.944a.5.5 0 0 1-.707 0L8.354 7.348a.5.5 0 0 1 0-.707l.944-.944a2.41 2.41 0 0 1 3.408 0l.944.944a.5.5 0 0 0 .707 0z"/><path d="M9 8c-1.804 2.71-3.97 3.46-6.583 3.948a.507.507 0 0 0-.302.819l7.32 8.883a1 1 0 0 0 1.185.204C12.735 20.405 16 16.792 16 15"/>',
  // fixings and supplies
  bolt: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><circle cx="12" cy="12" r="4"/>',
  pin: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  'test-tube': '<path d="M14.5 2v17.5c0 1.4-1.1 2.5-2.5 2.5c-1.4 0-2.5-1.1-2.5-2.5V2"/><path d="M8.5 2h7"/><path d="M14.5 16h-5"/>',
  cylinder: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14a9 3 0 0 0 18 0V5"/>',
  droplet: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
  'sticky-note': '<path d="M21 9a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z"/><path d="M15 3v5a1 1 0 0 0 1 1h5"/>',
  'circle-dot': '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="1"/>',
  'undo-2': '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>',
  'redo-2': '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13"/>',
  package: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><polyline points="3.29 7 12 12 20.71 7"/><path d="m7.5 4.27 9 5.15"/>',
  'badge-check': '<path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/>',
  flag: '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
};
/* A Lucide icon: size in px; stroke 2 as Lucide draws them (thinner for big pictures). Decorative: its label says what it is. */
const icon = (name, size = 16, stroke = 2) => `<svg class="ico" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.toolbox}</svg>`;
const sizeText = (r) => uFloor(r.w, r.l);
const homeText = (h) => (h.rooms > 1 ? `${h.rooms} rooms · ${uArea(h.area, 0)}` : uFloor(h.w, h.l));
const assetSrc = (id) => blobSrc('/_blob/' + id);
const ago = (t) => { if (!t) return ''; const s = (Date.now() - t) / 1000; return s < 90 ? 'just now' : s < 5400 ? `${Math.round(s / 60)} min ago` : s < 129600 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} days ago`; };
const cleanSummary = (x, owner) => ({ id: str(x.id, 60), owner, name: str(x.name, 60, 'Room'), w: num(x.w, 1, 15, 3), l: num(x.l, 1, 15, 3), h: num(x.h, 2, 5, 2.5),
  cover: ASSET.test(x.cover || '') ? x.cover : null, items: num(x.items, 0, 9999, 0), rooms: num(x.rooms, 1, 99, 1), area: num(x.area, 0, 10000, num(x.w, 1, 15, 3) * num(x.l, 1, 15, 3)), shops: Array.isArray(x.shops) ? x.shops.slice(0, 6).map(s => str(s, 60)) : [],
  total: num(x.total, 0, 1e8, 0), updatedAt: num(x.updatedAt, 0, 1e14, 0), rating: cleanRating(x.rating), saves: saveCount(x.saves) });

/* A small floor plan for cards without a picture: every room, its openings and furniture. */
function planSVG(h) {
  if (!h.rooms || !Array.isArray(h.rooms)) return roomSVG({ w: h.w, l: h.l, openings: [], items: [] }, Math.min(150 / h.w, 90 / h.l), 100 - h.w * Math.min(150 / h.w, 90 / h.l) / 2, 62 - h.l * Math.min(150 / h.w, 90 / h.l) / 2, true);
  const b = homeBox(h), s = Math.min(170 / b.w, 104 / b.l);
  const gx = 100 - b.w * s / 2, gy = 62 - b.l * s / 2;
  return `<svg viewBox="0 0 200 124" width="100%" height="100%" aria-hidden="true">${h.rooms.map(r => roomSVG(r, s, gx + (r.x - r.w / 2 - b.x0) * s, gy + (r.z - r.l / 2 - b.z0) * s, false)).join('')}</svg>`;
}
function roomSVG(r, s, ox, oy, wrap) {
  const w = r.w * s, l = r.l * s;
  let out = `${wrap ? '<svg viewBox="0 0 200 124" width="100%" height="100%" aria-hidden="true">' : ''}<rect x="${ox}" y="${oy}" width="${w}" height="${l}" fill="var(--surface)" stroke="var(--fg)" stroke-width="${Math.max(1.2, Math.min(2.5, s / 20))}"/>`;
  for (const o of r.openings || []) {
    const len = o.off * s, ww = o.w * s, col = o.kind === 'window' ? '#5b8fcf' : o.kind === 'door' ? 'var(--surface)' : 'var(--muted)', sw = o.kind === 'radiator' ? 2 : 4;
    const seg = { back: [ox + len, oy, ox + len + ww, oy], front: [ox + w - len, oy + l, ox + w - len - ww, oy + l], left: [ox, oy + l - len, ox, oy + l - len - ww], right: [ox + w, oy + len, ox + w, oy + len + ww] }[o.wall];
    if (seg) out += `<line x1="${seg[0]}" y1="${seg[1] + (o.kind === 'radiator' ? (o.wall === 'back' ? 4 : 0) : 0)}" x2="${seg[2]}" y2="${seg[3] + (o.kind === 'radiator' ? (o.wall === 'back' ? 4 : 0) : 0)}" stroke="${col}" stroke-width="${sw}"/>`;
  }
  for (const it of r.items || []) {
    const f = it.rot % 2 ? [it.p.d, it.p.w] : [it.p.w, it.p.d];
    out += `<rect x="${ox + (it.x + r.w / 2 - f[0] / 2) * s}" y="${oy + (it.z + r.l / 2 - f[1] / 2) * s}" width="${f[0] * s}" height="${f[1] * s}" rx="1.5" fill="${it.p.kind === 'rug' ? 'none' : 'var(--accent-soft)'}" stroke="var(--accent)" stroke-width="1"${it.p.kind === 'rug' ? ' stroke-dasharray="3 2"' : ''}/>`;
  }
  return out + (wrap ? `<text x="100" y="${oy + l + 11 > 122 ? 122 : oy + l + 11}" text-anchor="middle" font-size="9" fill="var(--muted)" font-family="Geist Mono, monospace">${imperial() ? uFloor(r.w, r.l) : `${cm(r.w)} × ${cm(r.l)}`}</text></svg>` : '');
}

/* ---------- Router ---------- */
const VIEWS = ['explore', 'rooms', 'saved', 'catalogue', 'shop', 'makers', 'admin', 'by'];       // makers and admin: makers.js; by: an author's page
let view = 'explore';
/* Guides have their own addresses: a published piece's page (#piece=owner/id) and How it's made for a catalogue product
   (#make=shop/product, basic/id for Kobo's own), opened over Explore. guideFrom: where closing one goes back to. */
let guideFrom = 'explore', pendingMake = null;
function route() {
  const h = location.hash.slice(1), join = h.startsWith('join='), pm = /^piece=([\w-]{1,80})\/([\w-]{1,60})$/.exec(h);
  const mm = /^make=([\w-]{1,60})\/([\w-]{1,80})$/.exec(h);
  if (!pm && !mm) guideFrom = h && !join ? h : 'explore';
  if (asmState && asmState.kit.route && asmState.kit.route !== h) closeAssembly(true);      // Back, or another link: that guide closes
  pendingMake = mm ? [mm[1], mm[2]] : null;
  const lm = /^saved\/([\w-]{1,60})$/.exec(h), sm = /^list=([\w-]{20,100})$/.exec(h), km = /^maker=([\w-]{1,60})$/.exec(h);
  const bm = /^by=([\w-]{1,80})$/.exec(h);
  view = VIEWS.includes(h) && h !== 'by' ? h : join ? 'rooms' : lm || sm ? 'saved' : km ? 'makers' : bm ? 'by' : 'explore';     // an invite's link: My homes, then the invite
  makerOpen = km ? km[1] : null;                                                   // a maker's page (makers.js)
  byOwner = bm ? bm[1] : null;                                                     // an author's page: their account, or kobo
  openListId = lm ? lm[1] : null; armedList = null;                              // one of your lists, or one shared by its link
  if (!sm) sharedList = null;
  else if (!S.connected) sharedList = { token: sm[1], state: 'wait' };
  else if (!sharedList || sharedList.token !== sm[1] || sharedList.state === 'wait') { if (listsOn()) openSharedList(sm[1]); else sharedList = { token: sm[1], state: 'web' }; }
  if (pm) { exploreKind = 'furniture'; pendingPiece = [pm[1], pm[2]]; }         // a piece's link: Explore's furniture, then the piece
  for (const v of VIEWS) $('view-' + v).hidden = v !== view;
  for (const a of document.querySelectorAll('[data-nav]')) { if (a.dataset.nav === view) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  if (view === 'rooms' && S.connected) loadShared();
  render();
  trackPage();                                         // analytics.js: only with a yes, and only the page's kind
  if (join) { takeJoin(); if (S.connected) offerJoin(); }
  if (pendingPiece && S.connected) takePiece();
  if (pendingMake && S.ready.shops) takeMake();
}
window.addEventListener('hashchange', route);
function render() {
  renderWho();
  if (pendingMake && S.ready.shops) takeMake();                 // a product's guide from its link, once the catalogue is in
  $('nav-saved').hidden = !listsOn();
  $('nav-makers').hidden = !makersOn();
  if (view === 'explore') renderExplore();
  else if (view === 'rooms') renderMyRooms();
  else if (view === 'saved') renderSaved();
  else if (view === 'catalogue') renderCatalogue();
  else if (view === 'shop') renderShop();
  else if (view === 'makers') renderMakers();
  else if (view === 'admin') renderAdmin();
  else if (view === 'by') renderBy();
}
/* The profile menu: your name opens it; a click anywhere else or Escape closes it. */
function whoMenu(open) {
  const m = $('who-menu'), b = $('who-btn'); if (!m || !b) return;
  m.hidden = !open; b.setAttribute('aria-expanded', open);
  if (open) m.querySelector('[role="menuitem"]').focus();
}
document.addEventListener('pointerdown', (e) => { if ($('who-menu') && !$('who-menu').hidden && !e.target.closest('#who')) whoMenu(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('who-menu') && !$('who-menu').hidden) { whoMenu(false); $('who-btn').focus(); } });
function renderWho() {
  const el = $('who');
  if (S.cloud) {
    if (!S.uid) { el.innerHTML = '<span>Your homes stay in this browser until you sign in</span><button type="button" class="btn small primary" id="sign-in">Sign in</button>'; return; }
    el.innerHTML = `<button type="button" class="who-btn" id="who-btn" aria-haspopup="menu" aria-expanded="false" aria-controls="who-menu"><img alt="" referrerpolicy="no-referrer" src="${esc(S.me.avatarUrl)}"></button>
      <div class="menu" id="who-menu" role="menu" aria-labelledby="who-btn" hidden><div class="menu-h"><b></b><small></small></div>${S.isAdmin ? '<button type="button" role="menuitem" id="open-admin">Admin</button><button type="button" role="menuitem" id="open-settings">Settings</button><button type="button" role="menuitem" id="open-explore">Explore’s hero and ads</button><button type="button" role="menuitem" id="open-feedback">Feedback people sent</button>' : ''}<button type="button" role="menuitem" id="open-units">Units…</button>${analyticsAsks() ? '<button type="button" role="menuitem" id="open-privacy">Privacy and cookies…</button>' : ''}<button type="button" role="menuitem" id="sign-out">Sign out</button></div>`;
    const name = S.me.name || 'You', b = el.querySelector('#who-btn'), img = b.querySelector('img');
    b.setAttribute('aria-label', `Your account: ${name}`); b.title = name;
    img.addEventListener('error', () => { if (S.me.initialsUrl) img.src = S.me.initialsUrl; }, { once: true });   // a photo that won't load: the initials
    el.querySelector('.menu-h b').textContent = name;
    el.querySelector('.menu-h small').textContent = S.me.email || 'Signed in';
    return;
  }
  if (!S.user || !S.uid) { el.innerHTML = '<span>Not signed in · rooms stay in this browser</span>'; return; }
  const me = S.me;
  el.innerHTML = `<img alt="" src="${esc(me.avatarUrl)}"><span></span>`;
  el.querySelector('span').textContent = S.offline ? 'Offline · saved in this browser' : (me.name || 'You') + (S.local ? ' · view only' : '');
}
function accessNote() {
  if (S.cloud) return S.uid ? '' : 'Sign in to keep your homes in your account and publish them. You can look around everything without one.';
  if (S.offline) return localRuntime.persistent ? '' : 'This browser isn’t letting Kobo keep data (a private window, or storage turned off). Download your homes before closing it.';
  if (!S.db) return 'You’re trying Kobo without a connection to the shared gallery. Rooms you make stay in this browser.';
  if (!S.uid) return 'Sign in to save rooms and publish them. You can still look around every room here.';
  if (S.canWrite === false) return 'You can look around and copy rooms into this browser. To publish rooms or list products, ask the owner of this page for Contributor access.';
  if (S.slow && !S.ready.homes) return 'The gallery is taking a while to load. It will appear here when it does.';
  return '';
}

/* ---------- Explore: the gallery ----------
   Every published project in one gallery: homes (several rooms), rooms (one), and on the web pieces of furniture, picked with the
   chips. Top ranks them by their ratings (topScore), New by when they were last published; ratings are on the web only, and
   without them it's New. Above the gallery, the hero shows the season of the day and its picks; between its cards, the ads of
   the day. */
let exploreKind = 'all', exploreSort = 'top', pendingPiece = null, piecesAt = 0, adTurn = Math.floor(Math.random() * 1000);
const EXPLORE_KINDS = ['all', 'homes', 'rooms', 'furniture'];
const piecesOn = () => !!(S.cloud && S.cloud.pieces);
const ratingsOn = () => !!(S.cloud && S.cloud.ratings);
/* How Top ranks a project from its ratings ({ sum, count }: everyone's stars added up, and how many people rated it). Higher first.
   TODO (yours): this decides what Explore shows first. As it is, a project nobody rated counts as three ratings of 3.5 stars, so
   one 5-star rating doesn't put a project above one that 40 people gave 4.6. Things to weigh: how many ratings it takes to trust
   an average (WEIGHT), what an unrated project is worth (PRIOR: lower keeps new ones down, higher gives them a chance), and
   whether a newer project should get a lift (x.at is when it was last published; it isn't passed in yet). */
function topScore(rating) {
  const PRIOR = 3.5, WEIGHT = 3;
  return (rating.sum + PRIOR * WEIGHT) / (rating.count + WEIGHT);
}
/* Every published project as the gallery lists it: which and whose, its kind, when, its ratings and its summary (r). */
function exploreList() {
  const out = [];
  for (const [owner, list] of S.homes) for (const x of list) {
    const r = cleanSummary(x, owner);
    out.push({ type: 'home', kind: r.rooms > 1 ? 'homes' : 'rooms', owner, id: r.id, at: r.updatedAt, rating: r.rating, r });
  }
  if (piecesOn()) for (const x of S.pieces) out.push({ type: 'piece', kind: 'furniture', owner: x.owner, id: x.id, at: x.updatedAt, rating: x.rating, r: x });
  return out;
}
const AD_FIRST = 6, AD_EVERY = 12;       // the first ad after six cards, then one every twelve; a shorter gallery ends with one
function withAds(list) {
  const ads = S.explore.ads.filter(a => onToday(a));
  if (!ads.length || !list.length) return list;
  const out = []; let n = adTurn;
  list.forEach((x, i) => { out.push(x); if (i + 1 >= AD_FIRST && (i + 1 - AD_FIRST) % AD_EVERY === 0) out.push({ type: 'ad', ad: ads[n++ % ads.length] }); });
  if (list.length < AD_FIRST) out.push({ type: 'ad', ad: ads[n % ads.length] });
  return out;
}
const starsText = (rt) => (rt.sum / rt.count).toFixed(1);
const starsLine = (rt) => (ratingsOn() && rt.count ? `<span class="stars" role="img" aria-label="Rated ${starsText(rt)} out of 5 by ${rt.count} ${rt.count === 1 ? 'person' : 'people'}">${icon('star', 13)}${starsText(rt)} <small>(${rt.count})</small></span>` : '');
/* How many people saved it in a list (on the web, where lists are), beside its stars. */
const savesLine = (n) => (listsOn() && n ? `<span class="saves" role="img" aria-label="Saved by ${n} ${n === 1 ? 'person' : 'people'}">${icon('bookmark', 13)}${n}</span>` : '');
/* Who made a project, as a link to their page (#by=<owner>, or #by=kobo for Kobo's own): a round avatar, Kobo's mark or their
   initials on a colour of their own, and their name. Names go in afterwards, as text (fillBy). */
const KOBO_MARK = '<svg viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 11.5 12 7.5l5 4V17H7z"/></svg>';
const AVATAR_TINTS = ['#dfe8e2', '#efe0d6', '#e3e0ee', '#efe6cc', '#dbe6ee', '#eedadf', '#e4e9d6'];
const avatarTint = (id) => AVATAR_TINTS[[...String(id)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % AVATAR_TINTS.length];
const initialsOf = (name) => String(name || '?').trim().split(/\s+/).map(w => [...w][0] || '').join('').slice(0, 2).toUpperCase() || '?';
function byChip(x, big = false) {
  const house = x.type === 'piece' && !!x.r.house, to = house ? 'kobo' : x.owner;
  return `<a class="owner" href="#by=${esc(to)}" data-by-owner="${esc(x.owner)}"${house ? ' data-house' : ''}><span class="av${big ? ' big' : ''}" aria-hidden="true" style="background:${house ? 'var(--accent-soft)' : avatarTint(x.owner)}">${house ? KOBO_MARK : ''}</span><span class="nm"></span></a>`;
}
/* The names and initials in the author chips under root: a piece carries its author's name; a home's comes from the people the
   lists name (profilesFor). Yours says You. */
async function fillBy(root, list) {
  const chips = [...root.querySelectorAll('[data-by-owner]')], need = [];
  chips.forEach((c, i) => {
    const x = list ? list[i] : null, house = c.hasAttribute('data-house');
    const name = house ? 'Kobo' : x && x.type === 'piece' ? x.r.ownerName : null;
    if (name !== null) setChip(c, name, house); else need.push(c);
  });
  if (!need.length) return;
  const ps = await profilesFor([...new Set(need.map(c => c.dataset.byOwner))]);
  for (const c of need) { const p = ps[c.dataset.byOwner] || {}; setChip(c, p.isMe ? 'You' : p.name || 'Someone', false); }
}
/* An author's page (#by=<owner>, from any author chip): their avatar and name, how many projects, their stars all together and how
   many times their projects were saved, then the projects, newest first. #by=kobo is Kobo's own (pieces published as Kobo), which
   nobody has built yet, and says so; a person's page leaves those out, as Explore shows them by Kobo. */
let byOwner = null;
function renderBy() {
  const el = $('by-body'); if (!el) return;
  if (piecesOn()) loadPieces();
  if (!S.ready.homes || (piecesOn() && !S.ready.pieces)) { el.innerHTML = '<p class="note">Loading…</p>'; return; }
  const kobo = byOwner === 'kobo';
  const mine = exploreList().filter(x => (kobo ? x.type === 'piece' && x.r.house : x.owner === byOwner && !(x.type === 'piece' && x.r.house))).sort((a, b) => b.at - a.at);
  const rated = mine.filter(x => x.rating && x.rating.count), votes = rated.reduce((t, x) => t + x.rating.count, 0), stars = rated.reduce((t, x) => t + x.rating.sum, 0);
  const saves = mine.reduce((t, x) => t + (x.r.saves || 0), 0), n = mine.length;
  const facts = [`${n} project${n === 1 ? '' : 's'}`, ratingsOn() && votes ? `★ ${(stars / votes).toFixed(1)} from ${votes} rating${votes === 1 ? '' : 's'}` : '', listsOn() && saves ? `saved ${saves} time${saves === 1 ? '' : 's'}` : ''].filter(Boolean).join(' · ');
  const first = mine[0] || { type: kobo ? 'piece' : 'home', owner: byOwner, r: { house: kobo } };
  el.innerHTML = `<p style="margin:0 0 14px"><a href="#explore">← Explore</a></p>
    <div class="by-head">${byChip(first, true)}<div><h1 id="by-name"></h1><p class="meta">${facts}</p>
      ${kobo ? '<p class="note">Kobo’s own designs. Nobody has built them yet: each comes with its parts, its cut plan and what it costs to make.</p>' : ''}</div></div>
    <div class="grid" id="by-grid">${mine.map(cardHtml).join('') || '<div class="empty" style="grid-column:1/-1"><b>Nothing published</b><span>They may have taken their projects out of Explore.</span></div>'}</div>`;
  const self = el.querySelector('.by-head .owner'); self.removeAttribute('href'); self.setAttribute('aria-hidden', 'true');   // the avatar, not a link to here
  fillCards($('by-grid'), mine);
  fillBy(el.querySelector('.by-head'), [first]).then(() => { const nm = el.querySelector('.by-head .nm'); if ($('by-name') && nm) $('by-name').textContent = nm.textContent; });
}
function setChip(c, name, house) {
  c.querySelector('.nm').textContent = c.dataset.byOwner === S.uid && !house ? 'You' : name || 'Someone';
  if (!house) c.querySelector('.av').textContent = initialsOf(name);
  c.setAttribute('aria-label', `By ${name || 'someone'}: see their projects`);
}
/* A card of the gallery or the hero: a home or a room, a piece, or an ad. Words go in afterwards, as text (fillCards). */
function cardHtml(x) {
  if (x.type === 'ad') {
    const a = x.ad, href = esc(a.url);
    return `<article class="card ad">
    <a class="pic" href="${href}" target="_blank" rel="sponsored noopener" tabindex="-1" aria-hidden="true"><span class="plan">${icon('megaphone', 40, 1.5)}</span>${a.image ? `<img alt="" loading="lazy" src="${assetSrc(a.image)}" onerror="this.remove()">` : ''}</a>
    <div class="body"><span class="ad-tag" data-sp></span><a class="t" href="${href}" target="_blank" rel="sponsored noopener"><span data-at></span> ↗</a>${a.text ? '<p class="note" data-ax></p>' : ''}
      ${S.isAdmin ? '<div class="row"><button type="button" class="btn small" data-explore-edit="ads">Edit the ads</button></div>' : ''}</div></article>`;
  }
  const k = esc(`${x.owner}|${x.id}`), r = x.r;
  if (x.type === 'piece') return `<article class="card">${saveBtn('piece', x.owner, x.id)}
    <button type="button" class="pic" data-open-piece="${k}" tabindex="-1" aria-hidden="true"><span class="plan">${icon('hammer', 40, 1.5)}</span>${r.cover ? `<img alt="" loading="lazy" src="${assetSrc(r.cover)}" onerror="this.remove()">` : ''}</button>
    <div class="body"><button type="button" class="t" data-open-piece="${k}"></button>
      <div class="meta">${byChip(x)}<span class="num">${uDims(r.w, r.d, r.h)}</span></div>
      ${starsLine(x.rating) || savesLine(r.saves) ? `<div class="meta">${starsLine(x.rating)}${savesLine(r.saves)}</div>` : ''}
      ${r.offers.length ? `<div class="meta">${offerPills(r.offers)}</div>` : ''}
    </div></article>`;
  return `<article class="card">${saveBtn('home', x.owner, x.id)}
    <button type="button" class="pic" data-open-pub="${k}" tabindex="-1" aria-hidden="true"><span class="plan">${planSVG(r)}</span>${r.cover ? `<img alt="" loading="lazy" src="${assetSrc(r.cover)}" onerror="this.remove()">` : ''}</button>
    <div class="body">
      <button type="button" class="t" data-open-pub="${k}"></button>
      <div class="meta">${byChip(x)}<span class="num">${homeText(r)}</span>${starsLine(x.rating)}${savesLine(r.saves)}</div>
      <div class="meta"><span>${r.items} piece${r.items === 1 ? '' : 's'}</span>${r.total ? `<span class="price">${euro(r.total)}</span>` : ''}${r.shops.length ? `<span class="shops"></span>` : ''}</div>
    </div></article>`;
}
function fillCards(root, list) {
  [...root.querySelectorAll('.card')].forEach((c, i) => {
    const x = list[i];
    if (x.type === 'ad') {
      c.querySelector('[data-sp]').textContent = `Sponsored · ${x.ad.sponsor}`; c.querySelector('[data-at]').textContent = x.ad.title;
      const t = c.querySelector('[data-ax]'); if (t) t.textContent = x.ad.text;
      return;
    }
    c.querySelector('.t').textContent = x.r.name;
    if (x.type === 'piece') return;
    const sh = c.querySelector('.shops'); if (sh) sh.textContent = 'From ' + x.r.shops.join(', ');
  });
  const cards = list.filter(x => x.type !== 'ad');                 // one author chip each, in the cards' order
  fillBy(root, cards);
}
function emptyExplore() {
  if (exploreKind === 'furniture') return '<div class="empty" style="grid-column:1/-1"><b>No furniture yet</b><span>The pieces Kobo can make (a bedside table, a chest of drawers, a bookcase) are published from the studio: select one, then Publish as a project.</span></div>';
  return `<div class="empty" style="grid-column:1/-1"><b>${exploreKind === 'homes' ? 'No homes' : exploreKind === 'rooms' ? 'No rooms' : 'Nothing'} published yet</b><span>${S.offline ? 'Draw a room or a whole flat from its measurements, furnish it, then press Publish to keep it here. Homes opened from files appear in My homes.' : S.cloud ? 'Draw a room or a whole flat from its measurements, furnish it, then press Publish. Everyone who opens Kobo will see it here.' : 'Draw a room or a whole flat from its measurements, furnish it, then press Publish. It will appear here for everyone with access to this page.'}</span><button type="button" class="btn primary" data-new-room>Draw your first room</button></div>`;
}
/* The hero: the season showing today (when two overlap, the one that started last) with its picks still in Explore. Nothing to
   feature, no hero. */
function renderHero(all) {
  const el = $('explore-hero');
  const season = S.explore.seasons.filter(s => onToday(s)).sort((a, b) => b.from.localeCompare(a.from))[0];
  const picks = season ? season.picks.map(p => all.find(x => x.type === p.kind && x.owner === p.owner && x.id === p.id)).filter(Boolean) : [];
  el.hidden = !picks.length;
  if (!picks.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="hero-h"><div><h2 id="hero-t"></h2>${season.text ? '<p></p>' : ''}</div>${S.isAdmin ? '<button type="button" class="btn small" data-explore-edit="seasons">Edit</button>' : ''}</div>
    <div class="hero-row">${picks.map(cardHtml).join('')}</div>`;
  el.querySelector('h2').textContent = season.title;
  if (season.text) el.querySelector('.hero-h p').textContent = season.text;
  fillCards(el.querySelector('.hero-row'), picks);
}
function renderExplore() {
  const note = accessNote();
  $('access-note').hidden = !note; $('access-note').textContent = note;
  if (piecesOn()) loadPieces();
  if (ratingsOn() && S.uid && !S.ratedAt) loadMyRatings();
  if (listsOn() && S.uid && !S.listsAt) loadLists();
  if (exploreKind === 'furniture' && !piecesOn()) exploreKind = 'all';
  const sort = ratingsOn() ? exploreSort : 'new';
  $('explore-sort').hidden = !ratingsOn();
  for (const b of $('explore-sort').querySelectorAll('[data-es]')) { const on = b.dataset.es === sort; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; }
  for (const b of $('explore-kind').querySelectorAll('[data-ek]')) { b.setAttribute('aria-pressed', String(b.dataset.ek === exploreKind)); if (b.dataset.ek === 'furniture') b.hidden = !piecesOn(); }
  const all = exploreList(), g = $('gallery');
  renderHero(all);
  if (!S.ready.homes || (exploreKind === 'furniture' && !S.ready.pieces)) { g.innerHTML = '<p class="note">Loading…</p>'; return; }
  const list = all.filter(x => exploreKind === 'all' || x.kind === exploreKind)
    .sort(sort === 'top' ? (a, b) => topScore(b.rating) - topScore(a.rating) || b.at - a.at : (a, b) => b.at - a.at);
  if (!list.length) { g.innerHTML = emptyExplore(); return; }
  const shown = withAds(list);
  g.innerHTML = shown.map(cardHtml).join('');
  fillCards(g, shown);
}
async function fillOwners(root) {
  const els = [...root.querySelectorAll('[data-owner]')];
  const ps = await profilesFor([...new Set(els.map(e => e.dataset.owner))]);
  for (const e of els) {
    const p = ps[e.dataset.owner] || {};
    const img = e.querySelector('img');       // hidden until there's a picture: Cognito accounts have none
    img.hidden = !p.avatarUrl; if (p.avatarUrl) img.src = p.avatarUrl;
    e.querySelector('span').textContent = p.isMe ? 'You' : (p.name || 'Someone');
  }
}

/* ---------- Explore's furniture: pieces published as projects (on the web) ---------- */
async function loadPieces(force) {
  if (!piecesOn() || (!force && Date.now() - piecesAt < 30000)) return;      // at most every 30 seconds: nothing polls
  piecesAt = Date.now();
  try { S.pieces = (await S.cloud.pieces.list()).map(cleanPieceSummary).filter(Boolean); } catch (e) { /* keep the list there is */ }
  S.ready.pieces = true;
  if (view === 'explore' || view === 'saved' || view === 'by') render();
  refreshRateBoxes();                    // a piece's page opened from its link before the list came
}
/* How a card says what its maker sells.
   TODO (yours): this is a choice about what makes people open a piece. It shows each offer with its price ("Made · 420 €",
   "Kit · 180 €"); it could show only the lowest ("From 180 €"), or just "For sale" and keep prices for the piece's page. */
function offerPills(offers) {
  return offers.map(o => `<span class="pill live">${o.type === 'made' ? 'Made' : 'Kit'}${o.price !== null ? ` · ${money(o.price, o.currency)}` : ''}</span>`).join('');
}
$('explore-kind').addEventListener('click', (e) => {
  const b = e.target.closest('[data-ek]'); if (!b || !EXPLORE_KINDS.includes(b.dataset.ek)) return;
  exploreKind = b.dataset.ek; renderExplore();
});
/* Top and New: a row of tabs (UI_CONTROLS.md), the arrow keys move between them. */
function exploreSortTo(s) { exploreSort = s === 'new' ? 'new' : 'top'; renderExplore(); $('explore-sort').querySelector(`[data-es="${exploreSort}"]`).focus(); }
$('explore-sort').addEventListener('click', (e) => { const b = e.target.closest('[data-es]'); if (b) exploreSortTo(b.dataset.es); });
$('explore-sort').addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); exploreSortTo(exploreSort === 'top' ? 'new' : 'top'); } });

/* ---------- Ratings (on the web): 1 to 5 stars for someone else's home or piece ----------
   One each, changed at any time; your stars tapped again take the rating back. Signed out, the stars ask you to sign in; your
   own shows only what others gave it. The totals come with Explore's lists; yours load once, after signing in. */
const rateBusy = new Set(), rateSeen = new Map();     // totals your own ratings brought back, for projects not in the lists yet
async function loadMyRatings() {
  if (!ratingsOn() || !S.uid || S.ratedAt) return;
  S.ratedAt = Date.now();
  try {
    const list = await S.cloud.ratings.mine();
    S.myRatings = new Map(list.filter(x => x && (x.kind === 'home' || x.kind === 'piece') && /^[\w-]{1,80}$/.test(x.owner || '') && /^[\w-]{1,60}$/.test(x.id || '') && Number.isInteger(x.stars) && x.stars >= 1 && x.stars <= 5)
      .map(x => [`${x.kind}|${x.owner}|${x.id}`, x.stars]));
  } catch (e) { S.ratedAt = 0; }
  refreshRateBoxes();
}
function ratingOf(type, owner, id) {
  const x = type === 'piece' ? S.pieces.find(p => p.owner === owner && p.id === id) : (S.homes.get(owner) || []).find(h => h.id === id);
  return x ? cleanRating(x.rating) : rateSeen.get(`${type}|${owner}|${id}`) || { sum: 0, count: 0 };
}
function setRatingTotal(type, owner, id, r) {
  const x = type === 'piece' ? S.pieces.find(p => p.owner === owner && p.id === id) : (S.homes.get(owner) || []).find(h => h.id === id);
  if (x) x.rating = r;
  rateSeen.set(`${type}|${owner}|${id}`, r);
}
function rateHtml(type, owner, id) {
  if (!ratingsOn()) return '';
  const key = `${type}|${owner}|${id}`, rt = ratingOf(type, owner, id), mine = S.myRatings.get(key) || 0;
  const avg = rt.count ? `${starsText(rt)} from ${rt.count} rating${rt.count === 1 ? '' : 's'}` : 'No ratings yet';
  if (owner === S.uid) return `<div class="rate-box" data-rate-key="${esc(key)}"><span class="stars">${icon('star', 15)}${avg}</span></div>`;
  return `<div class="rate-box" data-rate-key="${esc(key)}">
    <div class="rate" role="radiogroup" aria-label="Your rating">${[1, 2, 3, 4, 5].map(n => `<button type="button" role="radio" aria-checked="${mine === n}" aria-label="${n} star${n === 1 ? '' : 's'}" tabindex="${(mine || 1) === n ? 0 : -1}" data-rate="${n}"${n <= mine ? ' class="on"' : ''}>${icon('star', 22)}</button>`).join('')}</div>
    <span class="note">${!S.uid ? 'Sign in to rate it' : mine ? 'Your rating: tap it again to take it back' : 'Rate it'} · ${avg}</span></div>`;
}
function refreshRateBoxes() {
  for (const el of [...document.querySelectorAll('[data-rate-key]')]) {
    const key = el.dataset.rateKey, [type, owner, id] = key.split('|'), had = el.contains(document.activeElement) && document.activeElement.dataset.rate;
    el.outerHTML = rateHtml(type, owner, id);
    if (had) { const b = document.querySelector(`[data-rate-key="${CSS.escape(key)}"] [data-rate="${had}"]`); if (b) b.focus(); }
  }
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-rate]'), box = b && b.closest('[data-rate-key]'); if (!box) return;
  if (!S.uid) { toast('Sign in to rate it.'); return; }
  const key = box.dataset.rateKey, [type, owner, id] = key.split('|');
  if (rateBusy.has(key)) return;
  const n = +b.dataset.rate, stars = (S.myRatings.get(key) || 0) === n ? 0 : n;
  rateBusy.add(key);
  try {
    const r = await S.cloud.ratings.rate(type, owner, id, stars);
    if (stars) S.myRatings.set(key, stars); else S.myRatings.delete(key);
    setRatingTotal(type, owner, id, cleanRating(r));
  } catch (er) { toast(er && er.status === 404 ? 'This isn’t in Explore any more.' : 'Couldn’t keep your rating. Try again.'); }
  rateBusy.delete(key);
  refreshRateBoxes();
});
document.addEventListener('keydown', (e) => {                  // the arrow keys move along the stars; Enter or Space rates
  const b = e.target.closest && e.target.closest('[data-rate]'); if (!b || !/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
  e.preventDefault();
  const all = [...b.parentNode.children], i = all.indexOf(b) + (e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : -1), to = all[Math.max(0, Math.min(all.length - 1, i))];
  for (const x of all) x.tabIndex = x === to ? 0 : -1;
  to.focus();
});
/* ---------- Lists (on the web, signed in): saving projects ----------
   The bookmark on a card, on a published home and on a piece's page saves it in one of your lists or several (Save to a list).
   Saved shows them all; a list opens at #saved/<id>, where you change its name and note, take things out, delete it or share it.
   Shared, it has a link (#list=<token>) that opens it read-only for anyone, signed in or not, who can copy it to their lists. */
const listsOn = () => !!(S.cloud && S.cloud.lists);
let openListId = null, sharedList = null, armedList = null;    // sharedList: one opened by its link, { token, state, owner, ownerName, list }
const sameItem = (i, kind, owner, id) => i.kind === kind && i.owner === owner && i.id === id;
const listsWith = (kind, owner, id) => [...S.lists.values()].filter(l => l.items.some(i => sameItem(i, kind, owner, id)));
const listsByDate = () => [...S.lists.values()].sort((a, b) => b.updatedAt - a.updatedAt);
const listUrl = (token) => `${location.origin}${location.pathname}#list=${token}`;
async function loadLists(force) {
  if (!listsOn() || !S.uid || (!force && S.listsAt)) return;
  S.listsAt = Date.now();
  try {
    const got = await S.cloud.lists.mine();
    S.lists = new Map(got.filter(x => x && /^[\w-]{1,60}$/.test(x.id || '')).map(x => [x.id, { ...cleanList(x.doc), id: x.id, token: LINK_TOKEN.test(x.token || '') ? x.token : null }]));
    S.ready.lists = true;
  } catch (e) { S.listsAt = 0; }
  render(); refreshSaveBtns();
}
/* Saves one list as it is now; its link stays as the server has it. */
async function saveList(l) {
  const doc = cleanList({ ...l, updatedAt: Date.now() }), r = await S.cloud.lists.save(l.id, doc);
  const now = { ...doc, id: l.id, token: r && LINK_TOKEN.test(r.token || '') ? r.token : null };
  S.lists.set(l.id, now);
  return now;
}
/* The bookmark, filled when it's in one of your lists: icon only on cards and in the studio's bar, with its word on a piece's page. */
const saveSay = (n) => (n ? `Saved in ${n} list${n === 1 ? '' : 's'}` : 'Save to a list');
function saveBtn(kind, owner, id, cls = 'save-btn', word = false) {
  if (!listsOn()) return '';
  const n = listsWith(kind, owner, id).length;
  return `<button type="button" class="${cls}${n ? ' on' : ''}" data-save="${esc(`${kind}|${owner}|${id}`)}" aria-label="${saveSay(n)}" title="${saveSay(n)}">${icon('bookmark', word ? 16 : 18)}${word ? `<span>${n ? 'Saved' : 'Save'}</span>` : ''}</button>`;
}
function refreshSaveBtns() {
  for (const b of document.querySelectorAll('[data-save]')) {
    const [kind, owner, id] = b.dataset.save.split('|'), n = listsWith(kind, owner, id).length, w = b.querySelector('span');
    b.classList.toggle('on', n > 0); b.setAttribute('aria-label', saveSay(n)); b.title = saveSay(n);
    if (w) w.textContent = n ? 'Saved' : 'Save';
  }
}
function nameFor(kind, owner, id) {
  const x = exploreList().find(y => y.type === kind && y.owner === owner && y.id === id);
  if (x) return x.r.name;
  if (studio && studio.owner === owner && studio.id === id) return studio.home.name;
  const P = asmState && asmState.kit && asmState.kit.piece;
  return P && P.owner === owner && P.id === id ? P.pc.name : '';
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-save]'); if (!b) return;
  const [kind, owner, id] = b.dataset.save.split('|');
  saveDialog(kind, owner, id);
});
/* Save to a list: each of your lists with a box, ticked where it is already, and a new list made right there; Done saves only the
   lists whose box changed. */
async function saveDialog(kind, owner, id) {
  if (!S.uid) { toast('Sign in to save it in a list.'); return; }
  if (!S.ready.lists) { await loadLists(true); if (!S.ready.lists) { toast('Couldn’t get your lists. Try again.'); return; } }
  const rows = listsByDate().map(l => { const on = l.items.some(i => sameItem(i, kind, owner, id)); return { id: l.id, name: l.name, on, was: on }; });
  const draw = () => {
    const el = $('sv-lists');
    el.innerHTML = rows.map((r, i) => `<label class="check sv-row" for="sv-${i}"><input type="checkbox" id="sv-${i}" data-sv="${i}"${r.on ? ' checked' : ''}><span></span></label>`).join('')
      || '<p class="note">No lists yet. Name your first one below.</p>';
    el.querySelectorAll('.sv-row span').forEach((s, i) => { s.textContent = rows[i].name; });
  };
  const add = () => {
    const inp = $('sv-new'), name = inp.value.trim().slice(0, 60);
    if (!name) { inp.focus(); return; }
    if (S.lists.size + rows.filter(r => !S.lists.has(r.id)).length >= 100) { $('sv-status').textContent = 'You have 100 lists, the most there can be. Delete one in Saved first.'; return; }
    rows.unshift({ id: newId('l'), name, on: true, was: false }); inp.value = ''; draw(); $('sv-0').focus();
  };
  const box = openDialog(`<form class="dlg-form"><div class="dlg-h"><h2 id="dlg-title">Save to a list</h2><button type="button" class="btn small" data-close>Cancel</button></div>
    <p class="note" data-svw style="margin:0"></p>
    <div id="sv-lists" class="sv-lists"></div>
    <div class="sv-add"><label class="field" for="sv-new"><span>A new list</span><span class="in"><input id="sv-new" maxlength="60" placeholder="Bedroom ideas" enterkeyhint="done"></span></label><button type="button" class="btn small" data-sv-add>Add</button></div>
    <p class="note" id="sv-status" role="status"></p>
    <div style="display:flex;justify-content:flex-end"><button type="submit" class="btn primary">Done</button></div></form>`,
  (e) => { if (e.target.closest('[data-sv-add]')) add(); },
  async () => {
    if ($('sv-new').value.trim()) add();
    const changed = rows.filter(r => r.on !== r.was);
    if (!changed.length) { closeDialog(); return; }
    const go = box.querySelector('[type="submit"]'); go.disabled = true;
    try {
      for (const r of changed) {
        const l = S.lists.get(r.id) || { id: r.id, name: r.name, note: '', items: [], token: null };
        await saveList({ ...l, items: r.on ? [{ kind, owner, id, at: Date.now() }, ...l.items] : l.items.filter(i => !sameItem(i, kind, owner, id)) });
        r.was = r.on;
      }
      closeDialog();
      const added = changed.filter(r => r.on), out = changed.filter(r => !r.on);
      toast(added.length ? `Saved in ${added.map(r => r.name).join(', ')}.` : `Taken out of ${out.map(r => r.name).join(', ')}.`);
    } catch (er) { go.disabled = false; $('sv-status').textContent = er && er.status === 409 ? 'It didn’t save: you may have 100 lists already, or a list changed meanwhile. Try again.' : 'Couldn’t save it. Try again.'; }
    refreshSaveBtns(); if (view === 'saved') renderSaved();
  });
  box.querySelector('[data-svw]').textContent = nameFor(kind, owner, id);
  box.onchange = (e) => { const c = e.target.closest('[data-sv]'); if (c) rows[+c.dataset.sv].on = c.checked; };
  $('sv-new').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
  draw();
}

/* ---------- Saved: your lists, one of them, or one shared with you by its link ---------- */
function resolveItems(l) {
  const all = exploreList(), found = [], gone = [];
  for (const i of l.items) { const x = all.find(y => y.type === i.kind && y.owner === i.owner && y.id === i.id); if (x) found.push(x); else gone.push(i); }
  return { found, gone };
}
/* The pictures on a list's card: up to four of what's in it (found: its projects still in Explore, newest saved first).
   TODO (yours): which four say most about a list? As it is, the four saved last, so the card follows what you're into lately.
   Others: the first four ever saved (the card never changes), the best rated, or one of each kind (a home, a room, a piece). */
function listCover(found) {
  return found.slice(0, 4);
}
const coverCell = (x) => `<span class="m">${x.r.cover ? `<img alt="" loading="lazy" src="${assetSrc(x.r.cover)}" onerror="this.remove()">` : x.type === 'piece' ? icon('hammer', 28, 1.5) : planSVG(x.r)}</span>`;
const listsLoading = () => !S.ready.homes || (piecesOn() && !S.ready.pieces);
function renderSaved() {
  const el = $('saved-body');
  if (sharedList) { renderSharedList(el); return; }
  const head = (btn = '') => `<div class="head"><div><h1>Saved</h1><p>Homes, rooms and furniture you saved from Explore, in lists of your own. Only you see a list until you share it with a link.</p></div>${btn}</div>`;
  if (!S.connected) { el.innerHTML = head() + '<p class="note">Loading…</p>'; return; }
  if (!listsOn()) { el.innerHTML = head() + '<div class="empty"><b>Lists are on Kobo on the web</b><span>Open Kobo at app.kobo.design to save homes and furniture in lists.</span></div>'; return; }
  if (!S.uid) { el.innerHTML = head() + '<div class="empty"><b>Sign in to save</b><span>Save homes, rooms and furniture from Explore in lists, and share a list with a link.</span><button type="button" class="btn primary" data-sign-in>Sign in</button></div>'; return; }
  if (!S.ready.lists) { loadLists(); el.innerHTML = head() + '<p class="note">Loading your lists…</p>'; return; }
  if (piecesOn()) loadPieces();
  if (openListId) {
    const l = S.lists.get(openListId);
    if (l) renderListPage(el, l, null);
    else el.innerHTML = head() + '<div class="empty"><b>This list isn’t here</b><span>It may have been deleted.</span><a class="btn" href="#saved">All lists</a></div>';
    return;
  }
  const lists = listsByDate();
  el.innerHTML = head('<button type="button" class="btn primary" data-list-new>New list</button>') + (lists.length ? `<div class="grid">${lists.map(l => {
    const cov = listCover(resolveItems(l).found).slice(0, 4), k = esc(l.id);
    return `<article class="card">
    <button type="button" class="pic mosaic n${cov.length}" data-open-list="${k}" tabindex="-1" aria-hidden="true">${cov.length ? cov.map(coverCell).join('') : `<span class="plan">${icon('bookmark', 40, 1.5)}</span>`}</button>
    <div class="body"><button type="button" class="t" data-open-list="${k}"></button>
      <div class="meta"><span>${l.items.length} saved</span>${l.token ? '<span class="pill live">Shared with a link</span>' : '<span class="pill">Only you</span>'}</div></div></article>`; }).join('')}</div>`
    : '<div class="empty"><b>No lists yet</b><span>Tap the bookmark on anything in Explore to save it in a list, or start one with New list.</span></div>');
  el.querySelectorAll('.card .t').forEach((t, i) => { t.textContent = lists[i].name; });
}
/* One list: yours (#saved/<id>), to change, share or delete, or someone's opened by its link (read-only, with Copy to my lists).
   What's no longer in Explore isn't shown: a line says how many, and on yours a button takes them out. */
function renderListPage(el, l, shared) {
  const mine = !shared, { found, gone } = resolveItems(l), wait = listsLoading();
  const acts = mine ? `<div class="row"><button type="button" class="btn" data-list-share>Share…</button><button type="button" class="btn" data-list-edit>Edit name and note</button><button type="button" class="btn danger" data-list-del>${armedList === l.id ? 'Click again to delete it' : 'Delete'}</button></div>`
    : S.uid && listsOn() ? '<div class="row"><button type="button" class="btn primary" data-list-copy>Copy to my lists</button></div>' : '';
  el.innerHTML = `<div class="head list-head"><div>${mine ? '<a class="back" href="#saved">← All lists</a>' : ''}<h1 data-ln></h1>${l.note ? '<p data-lnote></p>' : ''}<p class="meta" data-lby></p></div>${acts}</div>
    ${wait && l.items.length ? '<p class="note">Loading what’s in it…</p>' : ''}
    ${gone.length && !wait ? `<p class="note">${gone.length} of the things saved here ${gone.length === 1 ? 'isn’t' : 'aren’t'} in Explore any more.${mine ? ' <button type="button" class="btn small" data-list-clean>Take ' + (gone.length === 1 ? 'it' : 'them') + ' out</button>' : ''}</p>` : ''}
    <div class="grid" id="list-grid">${found.map(cardHtml).join('')}</div>
    ${!l.items.length ? `<div class="empty"><b>Nothing saved here yet</b><span>${mine ? 'Tap the bookmark on anything in Explore to save it here.' : 'Its owner hasn’t saved anything in it yet.'}</span>${mine ? '<a class="btn" href="#explore">Go to Explore</a>' : ''}</div>` : ''}`;
  el.querySelector('[data-ln]').textContent = l.name;
  if (l.note) el.querySelector('[data-lnote]').textContent = l.note;
  el.querySelector('[data-lby]').textContent = mine ? `${l.items.length} saved · ${l.token ? 'Shared with a link' : 'Only you see it'}` : `A list by ${shared.ownerName || 'someone'} · ${l.items.length} saved`;
  const g = el.querySelector('#list-grid');
  fillCards(g, found);
  if (mine) g.querySelectorAll('.card .body').forEach((b, i) => { const x = found[i]; b.insertAdjacentHTML('beforeend', `<div class="row"><button type="button" class="btn small" data-list-rm="${esc(`${x.type}|${x.owner}|${x.id}`)}">Take out</button></div>`); });
}
function renderSharedList(el) {
  const s = sharedList;
  if (s.state === 'wait' || s.state === 'loading') { el.innerHTML = '<p class="note">Opening the list…</p>'; return; }
  if (s.state === 'web') { el.innerHTML = '<div class="empty"><b>Shared lists open in Kobo on the web</b><span>Open this link at app.kobo.design.</span></div>'; return; }
  if (s.state === 'gone') { el.innerHTML = '<div class="empty"><b>This list isn’t shared any more</b><span>Its owner stopped sharing it or deleted it. Ask them for a new link.</span><a class="btn" href="#explore">Go to Explore</a></div>'; return; }
  if (s.state === 'error') { el.innerHTML = '<div class="empty"><b>Couldn’t open the list</b><span>Check your connection and try again.</span><button type="button" class="btn" data-list-retry>Try again</button></div>'; return; }
  renderListPage(el, s.list, s);
}
async function openSharedList(token) {
  sharedList = { token, state: 'loading' };
  if (piecesOn()) loadPieces();
  try {
    const r = await S.cloud.lists.open(token);
    if (!sharedList || sharedList.token !== token) return;
    if (S.uid && r.owner === S.uid && /^[\w-]{1,60}$/.test(r.id || '')) { sharedList = null; location.replace(`#saved/${r.id}`); return; }   // your own
    sharedList = { token, state: 'ok', owner: str(r.owner, 80), ownerName: str(r.ownerName, 60), list: cleanList(r.doc) };
  } catch (e) { if (!sharedList || sharedList.token !== token) return; sharedList = { token, state: e && e.status === 404 ? 'gone' : 'error' }; }
  if (view === 'saved') renderSaved();
}
$('view-saved').addEventListener('click', async (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.hasAttribute('data-sign-in')) { S.cloud.signIn(); return; }
  if (t.dataset.openList) { location.hash = `#saved/${t.dataset.openList}`; return; }
  if (t.hasAttribute('data-list-new')) { listEditDialog(null); return; }
  if (t.hasAttribute('data-list-retry')) { openSharedList(sharedList.token); renderSaved(); return; }
  if (t.hasAttribute('data-list-copy')) {
    const s = sharedList; if (!s || !s.list) return;
    t.disabled = true;
    if (!S.ready.lists) await loadLists(true);
    if (S.lists.size >= 100) { t.disabled = false; toast('You have 100 lists, the most there can be. Delete one first.'); return; }
    try { const id = newId('l'); await saveList({ id, name: s.list.name, note: s.list.note, items: s.list.items, token: null }); toast('Copied to your lists. Only you see the copy.'); location.hash = `#saved/${id}`; }
    catch (er) { t.disabled = false; toast('Couldn’t copy it. Try again.'); }
    return;
  }
  const l = openListId && S.lists.get(openListId); if (!l) return;
  if (t.hasAttribute('data-list-share')) { listShareDialog(l); return; }
  if (t.hasAttribute('data-list-edit')) { listEditDialog(l); return; }
  if (t.hasAttribute('data-list-del')) {                 // asks again, on the button itself
    if (armedList !== l.id) {
      armedList = l.id; renderSaved(); $('saved-body').querySelector('[data-list-del]').focus();
      setTimeout(() => { if (armedList === l.id) { armedList = null; if (view === 'saved') renderSaved(); } }, 4000);
      return;
    }
    armedList = null; t.disabled = true;
    try { await S.cloud.lists.remove(l.id); S.lists.delete(l.id); toast('List deleted.'); refreshSaveBtns(); location.hash = '#saved'; }
    catch (er) { t.disabled = false; toast('Couldn’t delete it. Try again.'); }
    return;
  }
  const out = t.dataset.listRm ? [t.dataset.listRm] : t.hasAttribute('data-list-clean') ? resolveItems(l).gone.map(i => `${i.kind}|${i.owner}|${i.id}`) : null;
  if (out) {
    t.disabled = true;
    try { await saveList({ ...l, items: l.items.filter(i => !out.includes(`${i.kind}|${i.owner}|${i.id}`)) }); refreshSaveBtns(); }
    catch (er) { toast('Couldn’t take it out. Try again.'); }
    renderSaved();
  }
});
/* A list's name and note. A new list starts here too (Saved's New list) and opens once made. */
function listEditDialog(l) {
  const fresh = !l;
  const box = openDialog(`<form class="dlg-form"><div class="dlg-h"><h2 id="dlg-title">${fresh ? 'New list' : 'Edit the list'}</h2><button type="button" class="btn small" data-close>Cancel</button></div>
    <label class="field" for="le-name"><span>Name</span><span class="in"><input id="le-name" maxlength="60" placeholder="Bedroom ideas"></span></label>
    <label class="field" for="le-note"><span>Note</span><span class="in"><textarea id="le-note" maxlength="300" placeholder="What it’s for, what to look out for"></textarea></span></label>
    <p class="note" id="le-status" role="status"></p>
    <div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn primary">${fresh ? 'Make the list' : 'Save'}</button></div></form>`, null,
  async () => {
    const name = $('le-name').value.trim();
    if (!name) { $('le-status').textContent = 'Give the list a name.'; $('le-name').focus(); return; }
    if (fresh && S.lists.size >= 100) { $('le-status').textContent = 'You have 100 lists, the most there can be. Delete one first.'; return; }
    const go = box.querySelector('[type="submit"]'); go.disabled = true;
    try {
      const saved = await saveList({ ...(l || { id: newId('l'), items: [], token: null }), name, note: $('le-note').value });
      closeDialog();
      if (fresh) location.hash = `#saved/${saved.id}`; else renderSaved();
    } catch (er) { go.disabled = false; $('le-status').textContent = 'Couldn’t save it. Try again.'; }
  });
  if (l) { $('le-name').value = l.name; $('le-note').value = l.note; }
}
/* Sharing a list: one switch, "Anyone with the link can see it". On, its link to copy or send; off, the link stops working for
   good, and turning it on again makes a new one. */
function listShareDialog(l) {
  const box = openDialog(`<div class="dlg-form"><div class="dlg-h"><h2 id="dlg-title">Share the list</h2><button type="button" class="btn small" data-close>Done</button></div>
    <label class="switch" for="ls-on"><input type="checkbox" role="switch" id="ls-on"${l.token ? ' checked' : ''}><span class="sw" aria-hidden="true"></span><span>Anyone with the link can see it</span></label>
    <div id="ls-link" class="dlg-stack"></div></div>`,
  async (e) => {
    if (e.target.closest('[data-copy]')) { try { await navigator.clipboard.writeText($('ls-url').value); toast('Link copied.'); } catch (er) { $('ls-url').select(); } return; }
    if (e.target.closest('[data-send]')) { try { await navigator.share({ title: l.name, url: $('ls-url').value }); } catch (er) {} }
  });
  const show = () => {
    const cur = S.lists.get(l.id) || l, el = $('ls-link');
    el.innerHTML = cur.token ? `<label class="field" for="ls-url"><span>The list’s link</span><span class="in"><input id="ls-url" readonly></span></label>
      <div class="addrow"><button type="button" class="btn small" data-copy>Copy</button>${navigator.share ? '<button type="button" class="btn small" data-send>Send…</button>' : ''}</div>
      <p class="note">Whoever has it sees the list’s name and note, what’s in it and your name, signed in or not. They can’t change it; they can copy it to their own lists.</p>`
      : '<p class="note">Only you see this list. Turn the switch on to get a link to it. Turning it off later stops that link for good.</p>';
    if (cur.token) { const i = $('ls-url'); i.value = listUrl(cur.token); i.onfocus = () => i.select(); }
  };
  box.onchange = async (e) => {
    const sw = e.target.closest('#ls-on'); if (!sw) return;
    const on = sw.checked, cur = S.lists.get(l.id); if (!cur) return;
    sw.disabled = true;
    try {
      if (on) { const t = await S.cloud.lists.share(l.id); cur.token = LINK_TOKEN.test(t || '') ? t : null; }
      else { await S.cloud.lists.unshare(l.id); cur.token = null; }
      toast(on ? 'Shared: anyone with the link can see it.' : 'Not shared any more: its link opens nothing now.');
    } catch (er) { sw.checked = !on; toast('Couldn’t change that just now. Try again.'); }
    sw.disabled = false; sw.focus(); show();
    if (view === 'saved') renderSaved();
  };
  box.style.width = 'min(520px, 100%)';
  show();
}

/* A piece's page: How it's made for it, read-only, with its maker's words and links on top, Place in a room, and its link to
   share (a vendor's "See it in your room"). Its owner, or an admin, can take it out of Explore. */
async function openPiece(owner, id) {
  let r = null;
  try { r = await S.cloud.pieces.open(owner, id); } catch (e) { r = null; }
  const pc = r && r.doc ? cleanPiece(r.doc) : null;
  if (!pc || !canTakeApart(pc.p)) { history.replaceState(null, '', location.pathname + '#' + guideFrom); toast(r ? 'This piece can’t be shown here.' : 'This piece isn’t in Explore any more.'); return; }
  const kit = pieceKit(pc.p), by = str(r.ownerName, 60) || 'someone', url = `${location.origin}${location.pathname}#piece=${owner}/${id}`;
  kit.title = pc.name; kit.sub = `By ${by}`;
  kit.piece = { owner, id, pc, url }; kit.route = `piece=${owner}/${id}`;
  kit.top = (f) => `<div class="pc-top">
      ${pc.notes ? `<p class="pc-notes" ${f(pc.notes)}></p>` : ''}
      ${rateHtml('piece', owner, id)}
      ${pc.offers.length ? `<div class="pc-buy">${pc.offers.map(o => `<a class="btn" href="${esc(o.url)}" target="_blank" rel="noopener nofollow ugc"><span ${f(OFFER_TYPES[o.type] + (o.price !== null ? ' · ' + money(o.price, o.currency) : ''))}></span> ↗</a>`).join('')}</div>
        <p class="note" ${f(`Sold by ${by}, on their own site. Kobo takes no part in the sale.`)}></p>` : ''}
      <div class="pair"><button type="button" class="btn primary" data-pc="place">Place in a room</button><button type="button" class="btn" data-pc="link">Copy its link</button></div>
      ${saveBtn('piece', owner, id, 'btn', true)}
      ${S.isAdmin ? '<button type="button" class="btn small" data-pc="feature">Feature on Explore…</button>' : ''}
      ${owner === S.uid || S.isAdmin ? '<button type="button" class="btn small danger" data-pc="off">Take out of Explore</button>' : ''}
    </div>`;
  openAssembly(kit);
}
function takePiece() {
  const [o, id] = pendingPiece; pendingPiece = null;
  if (asmState && asmState.kit.route === `piece=${o}/${id}`) return;                       // already open
  if (piecesOn()) { loadPieces(); openPiece(o, id); }
  else { history.replaceState(null, '', location.pathname + '#' + guideFrom); toast('Furniture projects open in Kobo on the web.'); }
}
/* How it's made for a product in the catalogue, at its own address: Place in a room, its shop, its link, and the projects published
   as made with it (what a project made from a whole one, like a KALLAX on legs, opens on double-clicking its grey block). */
function takeMake() {
  const [a, b] = pendingMake, route = `make=${a}/${b}`; pendingMake = null;
  if (asmState && asmState.kit.route === route) return;
  const ref = a === 'basic' ? 'basic:' + b : `shop:${a}:${b}`, p = allProducts().find(x => x.ref === ref);
  const kit = p && canTakeApart(p) ? pieceKit(JSON.parse(JSON.stringify(p))) : null;
  if (!kit) { history.replaceState(null, '', location.pathname + '#' + guideFrom); toast('Kobo can’t show how that one is made.'); return; }
  const made = piecesOn() ? S.pieces.filter(x => x.uses.some(u => u.ref === ref)) : [];
  kit.route = route;
  kit.piece = { pc: { p, name: p.name }, url: `${location.origin}${location.pathname}#${route}` };
  kit.top = (f) => `<div class="pc-top">
      <div class="pair"><button type="button" class="btn primary" data-pc="place">Place in a room</button><button type="button" class="btn" data-pc="link">Copy its link</button></div>
      ${shopLink(p.url, p.ref, 'See it in the shop ↗', ' class="btn small"')}
      ${made.length ? `<div class="sec-h">Made with it</div><div class="asm-list">${made.map(x => `<a class="asm-row" href="#piece=${x.owner}/${x.id}"><span class="tx"><b ${f(x.name)}></b><small ${f('By ' + (x.ownerName || 'someone'))}></small></span></a>`).join('')}</div>` : ''}
    </div>`;
  openAssembly(kit);
}
$('asm-info').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-pc]'), P = asmState && asmState.kit && asmState.kit.piece; if (!b || !P) return;
  if (b.dataset.pc === 'place') { closeAssembly(); placeInRoomDialog(P.pc.p.ref, P.pc.p); return; }
  if (b.dataset.pc === 'feature') { featureDialog({ kind: 'piece', owner: P.owner, id: P.id, name: P.pc.name }); return; }
  if (b.dataset.pc === 'link') {
    try { await navigator.clipboard.writeText(P.url); toast('Link copied. On your own site it can be a “See it in your room” button.'); } catch (er) { toast(P.url); }
    return;
  }
  if (b.dataset.pc === 'off') {                    // asks again, on the button itself
    if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Click again to take it out'; setTimeout(() => { if (b.isConnected) { b.dataset.armed = ''; b.textContent = 'Take out of Explore'; } }, 4000); return; }
    b.disabled = true;
    try { await S.cloud.pieces.remove(P.owner, P.id); closeAssembly(); toast('Taken out of Explore.'); loadPieces(true); }
    catch (er) { b.disabled = false; toast('Couldn’t take it out just now. Try again.'); }
  }
});
/* Publishing a piece from the studio: one Kobo can make, in your own home. The project keeps its id on the piece, so publishing
   again updates it. Its picture is the piece alone, as the catalogue draws it. Selling it needs a vendor account. An admin can
   publish it as Kobo: shown by Kobo instead of their name (Kobo's own projects), still theirs to update or take out. */
async function pieceDialog(it) {
  let was = null, house = false;
  if (it.piece) { try { const r = await S.cloud.pieces.open(S.uid, it.piece); was = r && r.doc ? cleanPiece(r.doc) : null; house = !!(was && r.house === true); } catch (e) { was = null; } }
  const vendor = !!S.isVendor, offer = (type) => (was && was.offers.find(o => o.type === type)) || null;
  const row = (type, label) => { const o = offer(type); return `<div class="fields two">
      <label class="field"><span>${label}: price</span><span class="in"><input type="number" inputmode="decimal" min="0" step="1" data-pf="${type}-price" value="${o && o.price !== null ? o.price : ''}"><span class="u">€</span></span></label>
      <label class="field"><span>Link to where you sell it</span><span class="in"><input type="url" data-pf="${type}-url" placeholder="https://" value="${o ? esc(o.url) : ''}"></span></label></div>`; };
  const box = openDialog(`<div class="dlg-h"><h2 id="dlg-title">${was ? 'Update the project' : 'Publish as a project'}</h2><button type="button" class="btn small" data-close>Cancel</button></div>
    <p class="note" style="margin:0">It goes in Explore under Furniture with its parts, steps, fixings and cost, as How it’s made shows them. Anyone can place it in their rooms.</p>
    <label class="field"><span>Name</span><span class="in"><input data-pf="name" maxlength="60"></span></label>
    <label class="field"><span>What to know</span><span class="in"><textarea data-pf="notes" maxlength="1200" placeholder="The wood you used, what you’d change, how long it took"></textarea></span></label>
    ${S.isAdmin ? `<div class="sec-h">Who it’s by</div>
    <label class="switch" for="pf-kobo"><input type="checkbox" role="switch" id="pf-kobo"${house ? ' checked' : ''}><span class="sw" aria-hidden="true"></span><span>Publish as Kobo</span></label>
    <p class="note" style="margin:0">Explore shows it by Kobo instead of your name: for Kobo’s own projects. It stays yours to update or take out.</p>` : ''}
    <div class="sec-h">Sell it</div>
    ${vendor ? row('made', 'Made') + row('kit', 'As a kit') + '<p class="note">Buyers go to your link: Kobo takes no part in the sale. Leave a link empty to not offer it that way.</p>'
      : '<p class="note">Selling it made or as a kit, with links to your own shop, needs a vendor account.</p>'}
    <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap">${was ? '<button type="button" class="btn danger" data-pf-off>Take out of Explore</button>' : ''}<button type="button" class="btn primary" data-pf-go>${was ? 'Update' : 'Publish'}</button></div>`,
  async (e) => {
    const val = (k) => { const el = box.querySelector(`[data-pf="${k}"]`); return el ? el.value.trim() : ''; };
    const off = e.target.closest('[data-pf-off]');
    if (off) {
      if (off.dataset.armed !== '1') { off.dataset.armed = '1'; off.textContent = 'Click again to take it out'; return; }
      off.disabled = true;
      try { await S.cloud.pieces.remove(S.uid, it.piece); closeDialog(); toast('Taken out of Explore. The piece stays in your room.'); loadPieces(true); }
      catch (er) { off.disabled = false; toast('Couldn’t take it out just now. Try again.'); }
      return;
    }
    const go = e.target.closest('[data-pf-go]'); if (!go) return;
    const wrong = vendor && ['made', 'kit'].find(t => val(t + '-url') && !safeUrl(val(t + '-url')));
    if (wrong) { toast('A link starts with https://, like the address of your shop’s page.'); box.querySelector(`[data-pf="${wrong}-url"]`).focus(); return; }
    const offers = vendor ? ['made', 'kit'].filter(t => val(t + '-url')).map(t => ({ type: t, url: val(t + '-url'), price: val(t + '-price') === '' ? null : +val(t + '-price'), currency: 'EUR' })) : [];
    go.disabled = true;
    const asKobo = !!S.isAdmin && !!(box.querySelector('#pf-kobo') || {}).checked;
    try { await publishPiece(it, { name: val('name'), notes: box.querySelector('[data-pf="notes"]').value, offers, asKobo }); closeDialog(); toast(was ? 'Updated in Explore.' : 'Published. It’s in Explore under Furniture.'); }
    catch (er) { go.disabled = false; toast(er && er.code === 'invalid_argument' ? 'Selling it needs a vendor account.' : 'Couldn’t publish it. Try again.'); }
  });
  box.querySelector('[data-pf="name"]').value = was ? was.name : it.p.name;
  box.querySelector('[data-pf="notes"]').value = was ? was.notes : '';
}
/* A copied home's pieces aren't the projects they were published as: publishing one from the copy makes a new project. */
function unlinkPieces(h) { for (const r of [...h.rooms, ...(h.looks || []).flatMap(l => Object.values(l.rooms || {}))]) for (const i of r.items || []) delete i.piece; }
async function publishPiece(it, f) {
  const id = it.piece || newId('pc');
  let cover = null;
  try { const png = await (await fetch(await productPreview(it.p))).blob(); cover = (await S.assets.upload(png, { type: 'image/png' })).id; } catch (e) { /* published without a picture */ }
  const doc = cleanPiece({ name: f.name, notes: f.notes, p: it.p, cover, offers: f.offers, updatedAt: Date.now() });
  const kit = pieceKit(doc.p), uses = kit && kit.uses ? kit.uses : [];        // what it's made from, so a product's guide lists it
  const summary = { name: doc.name, cover: doc.cover, w: doc.p.w, d: doc.p.d, h: doc.p.h, uses, offers: doc.offers.map(o => ({ type: o.type, price: o.price, currency: o.currency })) };
  await S.cloud.pieces.publish(id, doc, summary, !!f.asKobo);
  track('publish', { content_type: 'piece', as_kobo: !!f.asKobo });
  if (studio && studio.mode === 'edit' && it.piece !== id) { it.piece = id; changed(false); renderProps(); }
  loadPieces(true);
}

/* ---------- My rooms ---------- */
let armedDelete = null;
function renderMyRooms() {
  renderShared();
  const g = $('my-rooms');
  if (!S.ready.drafts) { g.innerHTML = '<p class="note">Loading your homes…</p>'; return; }
  const list = [...S.drafts.entries()].sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  if (!list.length) {
    g.innerHTML = `<div class="empty" style="grid-column:1/-1"><b>Nothing here yet</b><span>Start with one room from your measurements, or with an example flat you can rearrange.</span><button type="button" class="btn primary" data-new-room>New home</button></div>`;
    return;
  }
  g.innerHTML = list.map(([id, r]) => `<article class="card">
    <button type="button" class="pic" data-edit="${esc(id)}" tabindex="-1" aria-hidden="true">${r.cover ? `<img alt="" src="${assetSrc(r.cover)}" onerror="this.remove()">` : `<span class="plan">${planSVG(r)}</span>`}</button>
    <div class="body"><button type="button" class="t" data-edit="${esc(id)}"></button>
      <div class="meta"><span class="num">${homeSize(r)}</span>${r.published ? '<span class="pill live">In Explore</span>' : '<span class="pill">Draft</span>'}</div>
      <div class="meta"><span>${((n) => `${n} piece${n === 1 ? '' : 's'}`)(r.rooms.reduce((t, x) => t + pieceCount(x), 0))}</span>${r.looks ? `<span>${r.looks.length} looks</span>` : ''}<span>Saved ${ago(r.updatedAt)}</span></div>
      <div class="row"><button type="button" class="btn small" data-dup="${esc(id)}">Duplicate</button><button type="button" class="btn small danger" data-del="${esc(id)}">${armedDelete === id ? 'Click again to delete' : 'Delete'}</button></div>
    </div></article>`).join('');
  [...g.querySelectorAll('.card')].forEach((c, i) => { c.querySelector('.t').textContent = list[i][1].name; });
}
const homeSize = (r) => (r.rooms.length > 1 ? `${r.rooms.length} rooms · ${uArea(homeArea(r), 0)}` : `${sizeText(r.rooms[0])} · ${uLen(r.rooms[0].h)} high`);
/* Homes other people shared with you (on the web, signed in): open one to change it or to look at it, or leave it. */
let armedLeave = null, sharedAt = 0;
function renderShared() {
  const wrap = $('shared-wrap'), g = $('shared-rooms'), list = [...S.shared.values()].sort((a, b) => b.home.updatedAt - a.home.updatedAt);
  wrap.hidden = !list.length;
  g.innerHTML = list.map(s => { const k = esc(`${s.owner}|${s.id}`), r = s.home; return `<article class="card">
    <button type="button" class="pic" data-open-shared="${k}" tabindex="-1" aria-hidden="true">${r.cover ? `<img alt="" src="${assetSrc(r.cover)}" onerror="this.remove()">` : `<span class="plan">${planSVG(r)}</span>`}</button>
    <div class="body"><button type="button" class="t" data-open-shared="${k}"></button>
      <div class="meta"><span class="num">${homeSize(r)}</span><span class="pill${s.role === 'edit' ? ' live' : ''}">${s.role === 'edit' ? 'You can edit' : 'You can look'}</span></div>
      <div class="meta"><span data-by></span><span>Saved ${ago(r.updatedAt)}</span></div>
      <div class="row"><button type="button" class="btn small danger" data-leave="${k}">${armedLeave === `${s.owner}|${s.id}` ? 'Click again to leave' : 'Leave'}</button></div>
    </div></article>`; }).join('');
  [...g.querySelectorAll('.card')].forEach((c, i) => {
    c.querySelector('.t').textContent = list[i].home.name; c.querySelector('[data-by]').textContent = `Shared by ${list[i].ownerName}`;
  });
}
/* The homes shared with you, from the server: at the start, after joining or leaving one, and when My homes opens (at most every
   30 seconds: nothing polls). */
async function loadShared(force) {
  const sh = S.cloud && S.uid && S.cloud.sharing;
  if (!sh || (!force && Date.now() - sharedAt < 30000)) return;
  sharedAt = Date.now();
  try {
    const list = await sh.shared();
    S.shared = new Map(list.map(s => [`${s.owner}/${s.id}`, { owner: str(s.owner, 80), id: str(s.id, 60), role: s.role === 'edit' ? 'edit' : 'view', ownerName: str(s.ownerName, 60) || 'Someone', home: cleanHome(s.doc), rev: num(s.rev, 0, 1e12, 0) }]));
  } catch (e) { sharedAt = 0; }
  S.ready.shared = true;
  if (view === 'rooms' && !studio) renderMyRooms();
}
function newRoomDialog(after) {
  let tpl = 'empty';
  const box = openDialog(`<form id="nr" class="dlg-form">
    <div class="dlg-h"><h2 id="dlg-title">New home</h2><button type="button" class="btn small" data-close>Close</button></div>
    <label class="field" for="nr-name"><span>Name</span><span class="in"><input id="nr-name" maxlength="60" value="My room" required></span></label>
    <div><div class="sec-h" style="margin-bottom:6px">Start from</div><div class="templates" id="nr-tpl">${Object.entries(TEMPLATES).map(([k, t]) => `<button type="button" class="tpl" data-tpl="${k}" aria-pressed="${k === 'empty'}"><b>${esc(t.name)}</b><span>${esc(t.note)}</span></button>`).join('')}</div></div>
    <div class="fields" id="nr-size">
      <label class="field" for="nr-w"><span>Width (window wall)</span><span class="in">${lenIn('id="nr-w" min="100" max="1500" step="1" required', 3.5)}</span></label>
      <label class="field" for="nr-l"><span>Length (side walls)</span><span class="in">${lenIn('id="nr-l" min="100" max="1500" step="1" required', 4)}</span></label>
      <label class="field" for="nr-h"><span>Ceiling height</span><span class="in">${lenIn('id="nr-h" min="200" max="500" step="1" required', 2.5)}</span></label>
    </div>
    <p class="note" id="nr-note">Measure along the floor, wall to wall. You can add more rooms, and windows, doors and radiators, once it’s open.</p>${imperial() ? `<p class="note">${LEN_HINT}</p>` : ''}
    <div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn primary">Create room</button></div></form>`,
  (e) => {
    const b = e.target.closest('[data-tpl]'); if (!b) return;
    tpl = b.dataset.tpl;
    for (const x of box.querySelectorAll('[data-tpl]')) x.setAttribute('aria-pressed', x === b);
    const sz = TEMPLATES[tpl].size;
    if (sz) { $('nr-w').value = lenValue(sz[0]); $('nr-l').value = lenValue(sz[1]); $('nr-h').value = lenValue(sz[2]); }
    for (const l of $('nr-size').querySelectorAll('label')) l.hidden = tpl === 'flat' && !l.querySelector('#nr-h');
    $('nr-note').textContent = tpl === 'flat' ? `An example flat of about ${uArea(75, 0)} with doors between the rooms. Resize rooms, move them in Plan view, add or remove rooms.` : 'Measure along the floor, wall to wall. You can add more rooms, and windows, doors and radiators, once it’s open.';
    if ($('nr-name').value === 'My room' || Object.values(TEMPLATES).some(t => t.name === $('nr-name').value)) $('nr-name').value = tpl === 'empty' ? 'My room' : TEMPLATES[tpl].name;
  },
  () => {
    const w = readLen($('nr-w').value), l = readLen($('nr-l').value), h = readLen($('nr-h').value);
    if (!(w >= 1 && w <= 15 && l >= 1 && l <= 15 && h >= 2 && h <= 5)) { $('nr-note').textContent = `Walls are ${uLen(1)} to ${uLen(15)} long, and ceilings ${uLen(2)} to ${uLen(5)} high.${imperial() ? ' ' + LEN_HINT : ''}`; return; }
    const id = newId('r'), r = makeHome(tpl, $('nr-name').value.trim() || 'My room', w, l, h);
    saveDraft(id, r);
    closeDialog();
    openEditor(id);
    after && after(id);
  });
}
$('import-file').addEventListener('change', async (e) => {
  const file = e.target.files && e.target.files[0]; e.target.value = '';
  if (!file) return;
  const text = await file.text();
  let j = null; try { j = JSON.parse(text); } catch (er) {}
  if (j && (j.app === 'kobo-home' || j.app === 'nido-home') && j.home) { await importHomeFile(j, file.name); return; }      // nido-home: FROM_NIDO
  const r = fromPlannerFile(text);
  if (!r) { toast(`${file.name} isn’t a room file from the planner.`); return; }
  r.name = file.name.replace(/\.json$/i, '').slice(0, 60) || r.name;
  const id = newId('r'); saveDraft(id, r); toast('Room imported. Wallpapers from the planner come in as paint.'); openEditor(id);
});

/* A home as a file: the home plus every picture and 3D model it uses, so it opens anywhere. */
const blobToDataUrl = (b) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(b); });
async function exportHome(home) {
  if (!S.downloads) { toast('Downloading files isn’t available here.'); return; }
  const assets = {};
  for (const id of new Set(JSON.stringify(home).match(/\b[0-9a-f]{32}\b/g) || [])) {
    try { const res = await fetch(assetSrc(id)); if (!res.ok) continue; const b = await res.blob(); if (b.size) assets[id] = await blobToDataUrl(b); } catch (er) {}
  }
  const name = (home.name || 'home').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'home';
  try { await S.downloads.save({ filename: `${name}.kobo.json`, data: JSON.stringify({ app: 'kobo-home', v: 2, exportedAt: new Date().toISOString(), home, assets }) }); toast('Downloaded. Open it in Kobo on any computer with “Open a file”.'); }
  catch (er) { if (!er || er.code !== 'declined') toast('Couldn’t download the file.'); }
}
async function importHomeFile(j, fileName) {
  let s = JSON.stringify(j.home), missing = 0;
  for (const [old, data] of Object.entries(j.assets && typeof j.assets === 'object' ? j.assets : {})) {
    if (!ASSET.test(old) || typeof data !== 'string' || !/^data:[\w/+.-]+;base64,/.test(data)) continue;
    try { const b = await (await fetch(data)).blob(); const up = await uploadFile(b, b.type); s = s.split(old).join(up.id); } catch (er) { missing++; }
  }
  const h = cleanHome(JSON.parse(s));
  h.published = false;
  const id = newId('r'); await saveDraft(id, h);
  toast(missing ? `Opened ${h.name}. ${missing} picture${missing === 1 ? '' : 's'} couldn’t be stored here.` : `Opened ${h.name} from ${fileName}.`);
  openEditor(id);
}

/* ---------- Catalogue ---------- */
/* Lists that can run to thousands (a brand's whole colour chart) are drawn a page at a time, with a button for more. */
const PAGE = 48;
let catGroup = 'all', catKind = 'all', catFam = 'all', catQ = '', catLimit = 0;
/* Who sells a product, with its line when it has one ("Bruguer Dux enamel, gloss"): on cards, and what a paint's copy keeps as its shop. */
const shopName = (p) => (p.line ? `${p.shop} ${p.line}` : p.shop || '');
/* "Show more" under a list drawn a page at a time; rest: how many aren't drawn yet. */
const moreRow = (rest, attr) => (rest > 0 ? `<div class="more" style="grid-column:1/-1"><button type="button" class="btn" ${attr}>Show more</button><span class="note">${rest.toLocaleString()} more</span></div>` : '');
/* A link to buy something, with Kobo's affiliate tracking for its website (catalog.js, buyLink); marked sponsored when it has some. */
function shopLink(url, ref, label = 'Shop ↗', attrs = '', lead = '') {
  if (!url) return '';
  const { href, sponsored } = buyLink(url, ref);
  return `${lead}<a${attrs} href="${esc(href)}" target="_blank" rel="${sponsored ? 'sponsored noopener' : 'noopener'}">${label}</a>`;
}
/* The disclosure for a set of products, when any of their links earn Kobo a commission: each programme's own wording, or Kobo's. */
function disclosureFor(items) {
  const out = new Set();
  for (const { url, ref } of items) { const b = url && buyLink(url, ref); if (b && b.sponsored) out.add(b.disclosure || 'Some shop links earn Kobo a commission, at no extra cost to you.'); }
  return [...out].join(' ');
}
/* Under a single shop link (a piece's panel, a wall's paint, paper or moulding): its disclosure, when it earns a commission. */
function linkDisclosure(url, ref) {
  const d = disclosureFor([{ url, ref }]);
  return d ? `<p class="note">${esc(d)}</p>` : '';
}
/* Under a grid of product cards (the Catalogue, Add furniture): the disclosure, across the whole row. */
function gridDisclosure(g, list) {
  const d = disclosureFor(list);
  if (d) g.insertAdjacentHTML('beforeend', `<p class="note" style="grid-column:1/-1">${esc(d)}</p>`);
}
/* Products the 3D can draw get pictures made by it (engine.js, productPreview): a three-quarter view, then side, top and
   front while the pointer is on the picture, or a tap at a time on a phone. A shop's photo, when there is one, comes first. */
const canPreview = (p) => !!(KINDS[p.kind] || (p.kind === 'moulding' && p.moulding));
const VIEW_NAMES = { photo: 'Photo', '3q': '3D', side: 'Side', top: 'Top', front: 'Front' };
let pvObserver = null;
function wirePreviews(box, list) {
  if (!pvObserver && 'IntersectionObserver' in window) pvObserver = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { pvObserver.unobserve(e.target); e.target.pvShow(0); } }, { rootMargin: '300px' });
  box.querySelectorAll('.pic[data-pv]').forEach(pic => {
    const p = list[+pic.dataset.pv]; if (!p) return;
    const views = p.photo ? ['photo', '3q', 'side', 'top'] : ['3q', 'side', 'top', 'front'], img = pic.querySelector('img.pv'), tag = pic.querySelector('.pv-tag');
    let at = 0, timer = 0;
    pic.pvShow = (i) => {
      at = i; const v = views[i];
      tag.hidden = i === 0; tag.textContent = VIEW_NAMES[v];
      if (v === 'photo') { img.hidden = true; return; }
      productPreview(p, v).then(url => { if (views[at] !== v) return; img.src = url; img.hidden = false; const plan = pic.querySelector('.plan'); if (plan) plan.hidden = true; }).catch(() => {});
      if (i > 0 && views[i + 1]) productPreview(p, views[i + 1]).catch(() => {});   // while pointed at: the next view, ready before it's needed
    };
    pic.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'mouse') return; clearInterval(timer); pic.pvShow(1); timer = setInterval(() => pic.pvShow(at + 1 < views.length ? at + 1 : 1), 1100); });
    pic.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'mouse') return; clearInterval(timer); pic.pvShow(0); });
    pic.addEventListener('click', (e) => { if (e.pointerType === 'mouse') return; pic.pvShow((at + 1) % views.length); });
    if (!p.photo) { if (pvObserver) pvObserver.observe(pic); else pic.pvShow(0); }
  });
}
/* A product's picture, size line and price, as catalogue cards and the material picker show them. */
function productPic(p) {
  return p.kind === 'paint' && p.paint && p.paint.mix ? `<span style="position:absolute;inset:0;background:linear-gradient(90deg,#ece6d8 0 20%,#c9d6cf 20% 40%,#e3b9a8 40% 60%,#b4c3d3 60% 80%,#efe0b0 80%)"></span><span class="pill" style="position:absolute;left:10px;bottom:10px">Any colour, mixed in the shop</span>`
    : p.kind === 'paint' ? `<span style="position:absolute;inset:0;background:${p.color}"></span><span class="pill" style="position:absolute;left:10px;bottom:10px">${esc((p.paint && p.paint.code) || p.color)}</span>`
    : p.kind === 'wallpaper' && p.wallpaper && p.wallpaper.tile ? `<span style="position:absolute;inset:0;background:url(${assetSrc(p.wallpaper.tile)}) 0 0 / ${p.wallpaper.mural ? 'cover' : '33%'} repeat"></span>`
    : p.kind === 'flooring' ? `<span style="position:absolute;inset:0;background:${p.flooring && p.flooring.pic ? `url(${p.flooring.pic}) center / cover` : p.flooring && p.flooring.tile ? `url(${assetSrc(p.flooring.tile)}) 0 0 / 50% repeat` : p.color}"></span>`
    : BOUGHT.has(p.kind) ? `<span class="plan">${icon(p.icon, 56, 1.5)}</span>`        // a tool or a fixing: its Lucide icon
    : p.photo ? `<img alt="" loading="lazy" src="${assetSrc(p.photo)}" onerror="this.remove()">`
    : p.kind === 'moulding' && p.moulding ? `<span class="plan">${profileSvg(p.moulding, p.color)}</span>`
    : p.kind === 'board' && p.board ? `<span class="plan">${boardSvg(p.board)}</span>`
    : `<span class="plan"><svg viewBox="0 0 120 75" width="70%" height="70%" aria-hidden="true"><rect x="${60 - p.w / Math.max(p.w, p.d) * 40}" y="${38 - p.d / Math.max(p.w, p.d) * 28}" width="${p.w / Math.max(p.w, p.d) * 80}" height="${p.d / Math.max(p.w, p.d) * 56}" rx="4" fill="${p.color}" stroke="var(--line)"/></svg></span>`;
}
function productDims(p) {
  if (p.kobo) return `${FLOOR_SURFACES[p.flooring.surface]} · drawn by Kobo`;
  if (p.mine) return p.mine.mural ? 'Your image, as a mural' : `Your image · repeat ${uLen(p.mine.width / 100, 'in')}`;
  if (BOUGHT.has(p.kind)) return p.use || '';
  return p.kind === 'paint' ? (p.paint ? `${uVol(p.paint.tinL)} tin · ${uCover(p.paint.coverage)}${p.paint.finish ? ' · ' + esc(p.paint.finish) : ''}` : '') : p.kind === 'wallpaper' ? (p.wallpaper ? (p.wallpaper.mural ? 'Mural, made to measure' : `Repeat ${uLen(p.wallpaper.width / 100, 'in')} · roll ${uLen(p.wallpaper.rollW / 100, 'in')} × ${uRun(p.wallpaper.rollL / 100, 2)}`) : '')
    : p.kind === 'moulding' ? (p.moulding ? mouldText(p.moulding) : '')
    : p.kind === 'board' ? (p.board ? boardText(p.board) : '')
    : p.kind === 'flooring' ? (p.flooring ? `${FLOOR_SURFACES[p.flooring.surface]} · ${p.flooring.pack ? `${uArea(p.flooring.pack, 2)} a pack` : 'by the m²'}` : '') : uDims(p.w, p.d, p.h);
}
function productPrice(p) {
  const byArea = (p.kind === 'wallpaper' && p.wallpaper && p.wallpaper.unit === 'm2') || (p.kind === 'flooring' && !(p.flooring && p.flooring.unit === 'pack'));
  return p.price !== null ? `<span class="price">${euro(byArea ? uAreaPrice(p.price) : p.price)}${p.kind === 'wallpaper' ? (byArea ? ' /' + uAreaUnit() : ' /roll') : p.kind === 'paint' ? ' /tin' : p.kind === 'moulding' ? ' /strip' : p.kind === 'board' ? ' /sheet' : p.kind === 'flooring' ? (byArea ? ' /' + uAreaUnit() : ' /pack') : ''}</span>` : p.priceOnSite ? '<span class="note">Price on the shop’s site</span>' : '';
}
function productCard(p, actions, i) {
  const pv = canPreview(p) && i !== undefined;
  return `<article class="card"><div class="pic" ${pv ? `data-pv="${i}" title="Point at it to see it from other sides"` : 'style="cursor:default"'}>${productPic(p)}${pv ? '<img class="pv" alt="" hidden><span class="pill pv-tag" hidden></span>' : ''}</div><div class="body">
    <div class="t" data-name></div><div class="meta"><span data-shop></span>${p.curated ? '<span class="pill" title="Copied from the shop’s website by Kobo, not listed by the shop itself">Added by Kobo</span>' : ''}${p.model ? '<span class="pill live">3D model</span>' : ''}</div>
    <div class="meta"><span${BOUGHT.has(p.kind) ? '' : ' class="num"'}>${productDims(p)}</span>${productPrice(p)}</div>
    <div class="row">${actions}${shopLink(p.url, p.ref, "Shop ↗", " class=\"btn small\"", "")}</div></div></article>`;
}
/* A moulding's size the way shops label it: face × thickness in mm, and the strip's length. */
const mm = (m) => Math.round(m * 1000);
const mouldText = (m) => `${MOULD_SHAPES[m.shape]} · ${mm(m.face)} × ${mm(m.depth)} mm · ${uRun(m.len, 2)} strip`;
/* A board's sheet the way wood shops label it: material, length × width × thickness in mm, and whether they cut it to size. */
const boardText = (b) => `${BOARD_MATERIALS[b.material]} · ${mm(b.len)} × ${mm(b.wid)} × ${mm(b.thick)} mm${b.cut ? ' · cut to size' : ''}`;
const BOARD_COLOURS = { pine: '#e8cf9e', plywood: '#ead8b4', mdf: '#c9a57a', melamine: '#efede7', osb: '#d3b27b', hardboard: '#a8805a' };
/* A sheet seen from the front, to its proportions, its edge below it as thick as it is (drawn thicker, so a 3 mm one shows). */
function boardSvg(b) {
  const k = Math.min(96 / b.len, 52 / b.wid), w = b.len * k, h = b.wid * k, x = 60 - w / 2, y = 35 - h / 2, t = Math.max(2.5, Math.min(7, b.thick * 330));
  const col = BOARD_COLOURS[b.material] || '#e8cf9e', grain = b.material === 'pine' || b.material === 'plywood' || b.material === 'osb'
    ? [0.28, 0.52, 0.76].map(f => `<path d="M${x + 4} ${y + h * f} q${w * 0.3} ${-3} ${w * 0.55} 0 t${w * 0.4} 0" fill="none" stroke="#000" stroke-opacity=".1"/>`).join('') : '';
  return `<svg viewBox="0 0 120 75" width="80%" height="80%" aria-hidden="true"><rect x="${x}" y="${y + h}" width="${w}" height="${t}" fill="${col}" stroke="var(--line)"/><rect x="${x}" y="${y + h}" width="${w}" height="${t}" fill="#000" opacity=".14"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${col}" stroke="var(--line)"/>${grain}</svg>`;
}
/* Its cross-section, to scale, for catalogue cards: a half round is drawn as one, a corner as an L (its legs the face and the
   thickness, as the shop's label gives them). */
function profileSvg(m, color) {
  const k = 60 / Math.max(m.face, m.depth * 2), w = m.face * k, d = m.depth * k, x = 60 - w / 2, y = 38 + d / 2, t = Math.min(d * 0.6, Math.max(3, Math.min(w, d) * 0.35));
  const shape = m.shape === 'half' ? `<path d="M${x} ${y} A${w / 2} ${d} 0 0 1 ${x + w} ${y} Z"/>`
    : m.shape === 'corner' ? `<path d="M${x} ${y} h${w} v${-t} h${-(w - t)} v${-(d - t)} h${-t} Z"/>`
    : m.shape === 'profiled' ? `<path d="M${x} ${y} h${w} v${-d * 0.45} q${-w * 0.2} 0 ${-w * 0.3} ${-d * 0.55} h${-w * 0.7} Z"/>`
    : `<rect x="${x}" y="${y - d}" width="${w}" height="${d}"/>`;
  return `<svg viewBox="0 0 120 75" width="70%" height="70%" aria-hidden="true"><g fill="${color}" stroke="var(--line)">${shape}</g><line x1="${x - 6}" y1="${y + 0.5}" x2="${x + w + 6}" y2="${y + 0.5}" stroke="var(--muted)" stroke-dasharray="2 2"/></svg>`;
}
/* The same cross-section as a technical drawing, for the picker's cards: in ink, hatched as a cut, scaled to fill the card, its width
   (the face) and thickness measured in mm, the measuring lines outside it with a slash at each end. The flat side, at the bottom, goes
   on the wall. Each drawing has its own hatch pattern, as SVG ids are shared by the whole page. */
let techN = 0;
function profileTech(m) {
  const id = 'tech' + (++techN), k = Math.min(92 / m.face, 42 / m.depth), w = m.face * k, d = m.depth * k;
  const x0 = Math.round((160 - w - 46) / 2) + 0.5, x1 = x0 + w, yb = Math.round((100 - d - 25) / 2 + d) + 0.5, yt = yb - d;
  const t = Math.min(d * 0.6, Math.max(2, Math.min(w, d) * 0.35));
  const [shape, topX] = m.shape === 'half' ? [`M${x0} ${yb}A${w / 2} ${d} 0 0 1 ${x1} ${yb}Z`, x0 + w / 2]          // topX: where its top is highest
    : m.shape === 'corner' ? [`M${x0} ${yb}H${x1}V${yb - t}H${x0 + t}V${yt}H${x0}Z`, x0 + t]
    : m.shape === 'profiled' ? [`M${x0} ${yb}H${x1}V${yb - d * 0.45}Q${x0 + w * 0.8} ${yb - d * 0.45} ${x0 + w * 0.7} ${yt}H${x0}Z`, x0 + w * 0.7]
    : [`M${x0} ${yb}H${x1}V${yt}H${x0}Z`, x1];
  const xd = x1 + 11, yd = yb + 11, tick = (x, y) => `M${x - 2.5} ${y + 2.5}l5 -5`;      // the two measuring lines, and their slashes
  return `<svg viewBox="0 0 160 100" width="100%" height="100%" aria-hidden="true"><defs><pattern id="${id}" width="3.5" height="3.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V3.5" stroke="var(--fg)" stroke-opacity=".3"/></pattern></defs>
    <path d="${shape}" fill="var(--surface)"/><path d="${shape}" fill="url(#${id})" stroke="var(--fg)" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M${x0} ${yb + 3}V${yd + 3}M${x1} ${yb + 3}V${yd + 3}M${x0} ${yd}H${x1}${tick(x0, yd)}${tick(x1, yd)}M${topX + 3} ${yt}H${xd + 3}M${x1 + 3} ${yb}H${xd + 3}M${xd} ${yt}V${yb}${tick(xd, yt)}${tick(xd, yb)}" fill="none" stroke="var(--fg)" stroke-width=".8"/>
    <g fill="var(--fg)" style="font: 600 9.5px var(--font-num)"><text x="${(x0 + x1) / 2}" y="${yd + 12}" text-anchor="middle">${mm(m.face)} mm</text><text x="${xd + 5}" y="${(yt + yb) / 2 + 3.5}">${mm(m.depth)} mm</text></g></svg>`;
}
/* What the Catalogue and Add furniture sort products into, in the order their chips show: each group holds kinds of KINDS (things
   put in rooms) or of MATERIALS (what goes on walls and floors, or is cut to make things: boards and mouldings are bought and cut
   like wood, so they're with the tools, 'tool' being How it's made's tools, toolProducts in assembly.js). A kind no group names
   (the box shape, or a new one) counts as furniture. The last item: the group's Lucide icon (ICONS). */
const GROUPS = [
  ['furniture', 'Furniture', ['sofa', 'bed', 'cot', 'wardrobe', 'dresser', 'bookcase', 'table', 'chair'], 'sofa'],
  ['lights', 'Lights', ['lamp'], 'lamp-floor'],
  ['decor', 'Decoration', ['plant', 'rug'], 'flower-2'],
  ['paint', 'Paint', ['paint'], 'paint-roller'],
  ['wallpaper', 'Wallpaper', ['wallpaper'], 'wallpaper'],
  ['flooring', 'Flooring', ['flooring'], 'grid-2x2'],
  ['wood', 'Wood and tools', ['board', 'moulding', 'tool', 'fixing'], 'hammer'],
];
const KIND_LABEL = { plant: 'Plants and planters', moulding: 'Mouldings', board: 'Boards', tool: 'Tools', fixing: 'Fixings and supplies' };
/* Not put in rooms: materials go on walls and floors; tools, fixings and supplies are only bought (as Amazon searches, with an icon). */
const BOUGHT = new Set(['tool', 'fixing']);
const placeable = (p) => !MATERIALS[p.kind] && !BOUGHT.has(p.kind);
const kindName = (k) => KIND_LABEL[k] || KINDS[k] || MATERIALS[k] || k;
const groupOf = (kind) => (GROUPS.find(([, , ks]) => ks.includes(kind)) || GROUPS[0])[0];
const inGroup = (p, sel) => (sel.group === 'all' || groupOf(p.kind) === sel.group) && (sel.kind === 'all' || p.kind === sel.kind);
/* Two rows of filter chips: the groups, then the chosen group's kinds when it has several (with "All" first). sel: { group, kind };
   pre: the chips' data attribute prefix, data-<pre>-group and data-<pre>-kind. The chip that had the focus keeps it. */
function groupChips(el, groups, sel, pre) {
  const g = groups.find(([id]) => id === sel.group), focus = document.activeElement && el.contains(document.activeElement) ? document.activeElement : null;
  const chip = (what, v, label, on, ic) => `<button type="button" class="chip" data-${pre}-${what}="${v}" aria-pressed="${on}">${ic ? icon(ic) : ''}${esc(label)}</button>`;
  el.innerHTML = `<div class="chips" role="group" aria-label="Show">${chip('group', 'all', 'Everything', sel.group === 'all', 'layout-grid')}${groups.map(([id, n, , ic]) => chip('group', id, n, sel.group === id, ic)).join('')}</div>`
    + (g && g[2].length > 1 ? `<div class="chips" role="group" aria-label="${esc(g[1])}">${chip('kind', 'all', 'All ' + g[1].toLowerCase(), sel.kind === 'all')}${g[2].map(k => chip('kind', k, kindName(k), sel.kind === k)).join('')}</div>` : '');
  if (focus) {
    const [what, v] = focus.dataset[pre + 'Group'] ? ['group', focus.dataset[pre + 'Group']] : ['kind', focus.dataset[pre + 'Kind']];
    el.querySelector(`[data-${pre}-${what}="${v}"]`)?.focus();
  }
}
function catalogueList() {
  const q = catQ.trim().toLowerCase(), sel = { group: catGroup, kind: catKind };
  return allProducts().filter(p => inGroup(p, sel) && (catGroup !== 'paint' || catFam === 'all' || (p.kind === 'paint' && paintFam(p) === catFam))
    && (!q || [p.name, p.shop, p.line, p.paint && p.paint.code].join(' ').toLowerCase().includes(q)) && catFiltOk(p));     // Fits in, colour, price, shop: spaces.js
}
/* Paint's second row of chips: its colour families, each with a dot of its colour. focus: the family whose chip had the focus. */
function famChips(el, sel, focus) {
  el.insertAdjacentHTML('beforeend', `<div class="chips" role="group" aria-label="Colours">${[['all', 'All colours'], ...PAINT_FAMILIES].map(([k, n]) =>
    `<button type="button" class="chip" data-cat-fam="${k}" aria-pressed="${sel === k}">${k === 'all' ? '' : famDot(k)}${esc(n)}</button>`).join('')}</div>`);
  if (focus) el.querySelector(`[data-cat-fam="${focus}"]`)?.focus();
}
function renderCatalogue() {
  const famFocus = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.catFam : null;
  groupChips($('cat-kinds'), GROUPS, { group: catGroup, kind: catKind }, 'cat');
  if (catGroup === 'paint') famChips($('cat-kinds'), catFam, famFocus);
  drawCatFilters();
  const all = catalogueList(), g = $('catalogue');
  if (!all.length) {                     // a search or a colour that matches nothing, or a kind no shop has listed yet
    const one = GROUPS.find(([id]) => id === catGroup), k = catKind !== 'all' ? catKind : one && one[2].length === 1 ? one[2][0] : null;
    g.innerHTML = catFiltOn() && catFiltSet() ? '<div class="empty" style="grid-column:1/-1"><b>Nothing matches</b><span>Try a bigger size, or fewer filters.</span></div>'
      : catQ.trim() || (catGroup === 'paint' && catFam !== 'all') ? '<div class="empty" style="grid-column:1/-1"><b>Nothing matches</b><span>Try another word or colour.</span></div>'
      : `<div class="empty" style="grid-column:1/-1"><b>Nothing here yet</b><span>${MATERIALS[k] ? `No shop has listed ${MATERIALS[k].toLowerCase()} yet.` : 'No products match.'} Shops can list theirs under For shops.</span></div>`;
    return;
  }
  const list = all.slice(0, catLimit || PAGE);
  g.innerHTML = list.map((p, i) => productCard(p, !placeable(p) ? '' : `<button type="button" class="btn small primary" data-place="${esc(p.ref)}">Place in a room</button>`, i)).join('')
    + moreRow(all.length - list.length, 'data-cat-more');
  [...g.querySelectorAll('.card')].forEach((c, i) => { c.querySelector('[data-name]').textContent = list[i].name; c.querySelector('[data-shop]').textContent = shopName(list[i]); });
  wirePreviews(g, list);
  gridDisclosure(g, list);
}
$('cat-q').addEventListener('input', (e) => { catQ = e.target.value; catLimit = 0; renderCatalogue(); });
function placeInRoomDialog(ref, product = null) {
  const rooms = [...S.drafts.entries()].sort((a, b) => b[1].updatedAt - a[1].updatedAt).flatMap(([id, h]) => h.rooms.map(r => ({ id, h, r })));
  openDialog(`<div class="dlg-h"><h2 id="dlg-title">Place in which room?</h2><button type="button" class="btn small" data-close>Close</button></div>
    <div class="list">${rooms.map((x, i) => `<button type="button" class="lrow" data-into="${i}"><span class="tx"><b></b><small class="num">${sizeText(x.r)}</small></span></button>`).join('')}</div>
    <button type="button" class="btn" data-into-new>New home</button>`,
  (e) => {
    const b = e.target.closest('[data-into]');
    if (b) { const x = rooms[+b.dataset.into]; closeDialog(); openEditor(x.id, x.r.id); addProduct(ref, product); return; }
    if (e.target.closest('[data-into-new]')) newRoomDialog(() => addProduct(ref, product));
  });
  [...$('dlg-box').querySelectorAll('[data-into] b')].forEach((b, i) => { b.textContent = rooms[i].h.rooms.length > 1 ? `${rooms[i].h.name} · ${rooms[i].r.name}` : rooms[i].r.name; });
}

/* ---------- For shops: a vendor, its products and its offers (catalog.js, docs/CATALOG.md) ---------- */
let pendingLogo = null, shopSeen = '', vendorId = null;      // vendorId: the vendor being edited; null is your own shop
const curVendor = () => (vendorId ? S.shops.get(vendorId) || null : myShop());
const vendorDraft = () => JSON.parse(JSON.stringify(curVendor() || { id: vendorId || S.uid, name: '', url: null, about: '', logo: null, curated: false, locations: [], products: [], offers: [] }));
const money = (v, cur) => v.toLocaleString(undefined, { style: 'currency', currency: CURRENCIES[cur] ? cur : 'EUR' });
const offerOf = (v, p) => v.offers.find(o => o.productId === p.id) || null;
/* A product's specs in a line: "33 mm · 5 mm · 2.4 m · Flat strip", a choice by its name. */
const specLine = (p) => p.specs.filter(s => s.value !== '').slice(0, 4).map(s => {
  const pre = TYPES[p.type].specs.find(x => x.key === s.key), name = pre && pre.options && pre.options[s.value];
  return name || `${typeof s.value === 'number' ? s.value.toLocaleString() : s.value}${s.unit ? ' ' + unitLabel(s.unit) : ''}`;
}).join(' · ');
const SPEC_GRID = 'display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) minmax(0,.8fr) minmax(0,.8fr) 32px;gap:6px;align-items:center';
function renderShop() {
  const needsVendor = !!S.cloud && !!S.uid && !S.isVendor;          // on the web, listing products is a vendor account's
  const can = !S.local && S.db && !needsVendor, v = curVendor(), own = !vendorId || vendorId === S.uid;
  $('vendor-pick-wrap').hidden = !S.isAdmin;
  if (S.isAdmin) {                       // admins keep vendors that aren't on Kobo themselves
    const others = [...S.shops.values()].filter(x => x.id !== S.uid), pick = $('vendor-pick');
    pick.innerHTML = '<option value="">Your shop</option>' + others.map(x => `<option value="${esc(x.id)}"></option>`).join('') + (vendorId && !v ? `<option value="${esc(vendorId)}"></option>` : '') + '<option value="+">New vendor…</option>';
    [...pick.options].forEach(o => { const x = S.shops.get(o.value); if (x && o.value) o.textContent = x.name + (x.curated ? ' · added by Kobo' : ''); else if (o.value === vendorId && !x) o.textContent = 'New vendor (not saved yet)'; });
    pick.value = own ? '' : vendorId;
  }
  $('shop-title').textContent = own ? 'Your shop' : 'Vendor';
  for (const el of $('shop-form').elements) el.disabled = !can;
  $('add-product').disabled = !can;
  const sig = v ? `${v.id}:${v.updatedAt}` : `new:${vendorId}`;
  if (sig !== shopSeen) {                // fill the form from the saved vendor, once per save or switch
    shopSeen = sig;
    $('shop-name').value = v ? v.name : ''; $('shop-url').value = (v && v.url) || ''; $('shop-about').value = v ? v.about : '';
    renderLocations(v ? v.locations : []);
  }
  $('aff-box').hidden = !S.isAdmin;                    // affiliate links are set per website in Settings, for every vendor at once
  const logo = pendingLogo || (v && v.logo);
  $('shop-logo-prev').style.backgroundImage = logo ? `url(${assetSrc(logo)})` : '';
  $('shop-status').textContent = needsVendor ? 'Listing products in Kobo needs a vendor account. They aren’t open to everyone yet.' : can ? (v ? `Live in the catalogue · ${v.products.length} product${v.products.length === 1 ? '' : 's'}` : own ? 'Save your shop, then add products.' : 'Save this vendor, then add its products.') : (accessNote() || 'Listing products needs Contributor access.');
  const list = v ? v.products.filter(p => !p.range) : [], box = $('shop-products');
  const charts = v && v.ranges && v.ranges.length ? `<p class="note">Colour charts: ${v.ranges.map(r => `${esc(r.line || r.id)} (${r.colours.length.toLocaleString()})`).join(' · ')}. Each colour is a paint in the catalogue, listed here by chart.</p>` : '';
  if (!list.length) { box.innerHTML = charts || `<div class="empty"><b>No products yet</b><span>Add a product with its specs, a photo, its price and the link where people buy it.</span></div>`; return; }
  box.innerHTML = charts + `<div style="overflow-x:auto"><table class="ptable"><thead><tr><th></th><th>Product</th><th>Specs</th><th>Price</th><th></th></tr></thead><tbody>${list.map(p => {
    const o = offerOf(v, p), pr = priceOf(p, o, p.unit);
    return `<tr><td><div class="thumb" style="background-image:${p.image && p.type !== 'paint' ? `url(${assetSrc(p.image)})` : 'none'};background-color:${p.color}"></div></td>
    <td><b data-pn></b><div class="note">${esc(TYPES[p.type].label)}${p.material ? ' · ' + esc(p.material) : ''}${p.model ? ' · 3D model' : ''}</div></td>
    <td class="num">${esc(specLine(p))}</td>
    <td class="price">${pr !== null ? `${money(pr, (o && o.currency) || p.currency)} /${esc(unitLabel(p.unit))}` : '—'}</td>
    <td style="white-space:nowrap"><button type="button" class="btn small" data-pedit="${esc(p.id)}">Edit</button> <button type="button" class="btn small danger" data-pdel="${esc(p.id)}">${armedDelete === p.id ? 'Click again' : 'Remove'}</button></td></tr>`;
  }).join('')}</tbody></table></div>`;
  [...box.querySelectorAll('[data-pn]')].forEach((b, i) => { b.textContent = list[i].name; });
}
/* Where people can see the products in person: a name, an address and a link to it on a map. */
function renderLocations(locs) {
  $('shop-locs').innerHTML = locs.map(() => `<div class="locrow"><div class="fields">
    <label class="field"><span>Name</span><span class="in"><input data-loc="name" maxlength="60" placeholder="Gràcia shop"></span></label>
    <label class="field"><span>Address</span><span class="in"><input data-loc="address" maxlength="160"></span></label>
    <label class="field"><span>Map link</span><span class="in"><input data-loc="map" type="url" maxlength="300" placeholder="https://"></span></label></div>
    <button type="button" class="btn small" data-loc-del>Remove</button></div>`).join('');
  [...$('shop-locs').querySelectorAll('.locrow')].forEach((row, i) => { for (const k of ['name', 'address', 'map']) row.querySelector(`[data-loc="${k}"]`).value = locs[i][k] || ''; });
}
const rawLocations = () => [...$('shop-locs').querySelectorAll('.locrow')].map(row => ({ name: row.querySelector('[data-loc="name"]').value.trim(), address: row.querySelector('[data-loc="address"]').value.trim(), map: row.querySelector('[data-loc="map"]').value.trim() }));
const readLocations = () => rawLocations().map(cleanLocation).filter(Boolean);
$('vendor-pick').addEventListener('change', (e) => {
  if (e.target.value !== '+') { vendorId = e.target.value || null; pendingLogo = null; renderShop(); return; }
  openDialog(`<form class="dlg-form"><div class="dlg-h"><h2 id="dlg-title">New vendor</h2><button type="button" class="btn small" data-close>Close</button></div>
    <label class="field" for="nv-name"><span>Vendor name</span><span class="in"><input id="nv-name" maxlength="60" required placeholder="Bruguer"></span></label>
    <p class="note">A shop, a brand or a marketplace that isn't on Kobo itself. It shows in the catalogue as added by Kobo.</p>
    <div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn primary">Continue</button></div></form>`, null, () => {
    const name = $('nv-name').value.trim(); if (!name) return;
    let id = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'vendor', n = 2;
    while (S.shops.has(id)) id = id.replace(/-\d+$/, '') + '-' + n++;
    vendorId = id; closeDialog(); renderShop(); $('shop-name').value = name; $('shop-url').focus();
  });
  renderShop();                          // the select goes back to the vendor still being edited until the new one exists
});
$('shop-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = vendorDraft();
  v.id = vendorId || S.uid; v.curated = v.id !== S.uid;
  v.name = $('shop-name').value.trim().slice(0, 60); v.url = safeUrl($('shop-url').value.trim()); v.about = $('shop-about').value.trim().slice(0, 400);
  v.logo = pendingLogo || v.logo || null; v.locations = readLocations();
  if ($('shop-url').value.trim() && !v.url) { $('shop-status').textContent = 'The website needs to start with https://'; return; }
  const bad = [...$('shop-locs').querySelectorAll('[data-loc="map"]')].find(i => i.value.trim() && !safeUrl(i.value.trim()));
  if (bad) { $('shop-status').textContent = 'Map links need to start with https://'; bad.focus(); return; }
  try { await saveVendor(v); pendingLogo = null; $('shop-status').textContent = v.curated ? 'Saved. This vendor is in the catalogue.' : 'Saved. Your shop is in the catalogue.'; }
  catch (er) { $('shop-status').textContent = 'Couldn’t save. Check your access and try again.'; }
});
/* ---------- Feedback: from anywhere on the web, kept in Kobo's database for its admins ----------
   The header's Feedback, How it's made's bar, the studio's ⋯. What someone writes goes with its kind and where they are: the page's
   kind (analytics.js's pagePath), the studio's mode, a guide at its own address (its title: a published piece's or a product's
   name); never a home's name. Signed in, with their account, so Kobo can answer; signed out, without a name. */
const FEEDBACK_KINDS = { idea: 'An idea', problem: 'Something’s wrong', praise: 'Something I like', privacy: 'My data' };
function feedbackWhere() {
  const st = asmState, guide = st && st.kit.route ? ` · ${st.kit.title}` : st ? ' · How it’s made' : '';
  return (studio ? '/studio/' + (studio.mode === 'edit' ? 'edit' : 'view') : pagePath()) + guide;
}
function feedbackDialog() {
  if (!S.cloud || !S.cloud.feedback) { toast('Feedback is sent from Kobo on the web.'); return; }
  let kind = 'idea';
  const box = openDialog(`<form class="dlg-form"><div class="dlg-h"><h2 id="dlg-title">Send feedback</h2><button type="button" class="btn small" data-close>Cancel</button></div>
    <div class="chips" role="group" aria-label="What it's about">${Object.entries(FEEDBACK_KINDS).map(([k, n]) => `<button type="button" class="chip" data-fb-kind="${k}" aria-pressed="${k === kind}">${n}</button>`).join('')}</div>
    <label class="field"><span>What would you tell us?</span><span class="in"><textarea id="fb-text" maxlength="2000" rows="5" required placeholder="What you were doing, what you expected, what would make Kobo better"></textarea></span></label>
    <p class="note" style="margin:0">${S.uid ? 'Sent with your account, so we can answer you.' : 'Sent without your name. Sign in first if you’d like an answer.'} It says which page you’re on, never what’s in your homes.${S.cloud.contact ? ` Or write to <a href="mailto:${esc(S.cloud.contact)}">${esc(S.cloud.contact)}</a>.` : ''} ${analyticsAsks() ? '<button type="button" class="asm-buy link" data-fb-privacy style="padding:0">Privacy and cookies</button>' : ''}</p>
    <div style="display:flex;justify-content:flex-end"><button type="submit" class="btn primary" id="fb-send">Send</button></div></form>`,
  (e) => {
    const k = e.target.closest('[data-fb-kind]');
    if (k) { kind = k.dataset.fbKind; for (const c of box.querySelectorAll('[data-fb-kind]')) c.setAttribute('aria-pressed', c === k); return; }
    if (e.target.closest('[data-fb-privacy]')) privacyDialog();
  },
  async () => {
    const text = $('fb-text').value.trim(), send = $('fb-send');
    if (!text) { $('fb-text').focus(); return; }
    send.disabled = true;
    try { await S.cloud.feedback.send({ kind, text, where: feedbackWhere() }); closeDialog(); track('feedback_sent', { kind }); toast('Thanks: it’s with us now.'); }
    catch (er) { send.disabled = false; toast('Couldn’t send it just now. Try again in a moment.'); }
  });
  box.style.width = 'min(580px, 100%)';
  $('fb-text').focus();
}
/* Privacy and cookies: the one choice Kobo asks for (analytics.js), changed at any time, and its page. */
function privacyDialog() {
  const on = consentRead() === 'granted';
  const box = openDialog(`<div class="dlg-h"><h2 id="dlg-title">Privacy and cookies</h2><button type="button" class="btn small" data-close>Done</button></div>
    <label class="switch" for="pv-ga"><input type="checkbox" role="switch" id="pv-ga"${on ? ' checked' : ''}><span class="sw" aria-hidden="true"></span><span>Count my visits and clicks with Google Analytics</span></label>
    <p class="note" style="margin:0">It shows us what people use, so we know what to make better: the kinds of page you open and the controls you click, never your homes, your name or what you type. Off, nothing from Google loads, and its cookies are deleted.</p>
    <p class="note" style="margin:0"><a href="privacy.html" target="_blank" rel="noopener">What Kobo keeps, and why ↗</a></p>`);
  box.style.cssText += ';width:min(480px, 100%)';
  box.onchange = (e) => { if (e.target.id === 'pv-ga') { setConsent(e.target.checked ? 'granted' : 'denied'); toast(e.target.checked ? 'Thanks: Kobo counts your visits now.' : 'Off: nothing more goes to Google, and its cookies are gone.'); } };
}
/* What people sent, for Kobo's admins: open first, newest first, each with its kind, where it came from, who (when signed in), and
   Done. Their words go in as text. */
async function feedbackList() {
  let list = [];
  try { list = await S.cloud.feedback.list(); } catch (e) { toast('Couldn’t load the feedback just now.'); return; }
  const fill = [], f = (t) => `data-ff="${fill.push(t) - 1}"`;
  const rows = () => [...list].sort((a, b) => (a.done - b.done) || (b.at - a.at)).map(x => `<div class="fbk${x.done ? ' done' : ''}">
      <div class="fbk-h"><span class="pill">${esc(FEEDBACK_KINDS[x.kind] || 'Other')}</span><small ${f(`${new Date(x.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${x.signedIn ? x.ownerName || 'Signed in' : 'Signed out'} · ${x.where || '—'}`)}></small></div>
      <p ${f(x.text)}></p>
      <label class="check"><input type="checkbox" data-fb-done="${esc(x.id)}"${x.done ? ' checked' : ''}><span>Done</span></label>
    </div>`).join('') || '<p class="note">Nothing yet.</p>';
  const draw = () => { box.querySelector('#fbk-list').innerHTML = rows(); for (const el of box.querySelectorAll('[data-ff]')) el.textContent = fill[+el.dataset.ff] || ''; };
  const box = openDialog(`<div class="dlg-h"><h2 id="dlg-title">Feedback people sent</h2><button type="button" class="btn small" data-close>Close</button></div>
    <p class="note" style="margin:0">${list.filter(x => !x.done).length} open, ${list.filter(x => x.done).length} done.</p><div id="fbk-list" style="display:flex;flex-direction:column;gap:10px"></div>`);
  box.style.cssText += ';width:min(640px, 100%)';
  draw();
  box.onchange = async (e) => {
    const id = e.target.dataset && e.target.dataset.fbDone; if (!id) return;
    const x = list.find(y => y.id === id); if (!x) return;
    e.target.disabled = true;
    try { await S.cloud.feedback.done(id, e.target.checked); x.done = e.target.checked; fill.length = 0; draw(); }
    catch (er) { e.target.checked = !e.target.checked; e.target.disabled = false; toast('Couldn’t change that just now.'); }
  };
}
/* ---------- Units: metric or imperial, for this device (app-data.js) ---------- */
function unitsDialog() {
  const region = browserRegion();
  let place = region; try { place = region ? new Intl.DisplayNames(['en'], { type: 'region' }).of(region) || region : ''; } catch (e) { /* the code, then */ }
  const opt = (u, name, about) => `<button type="button" class="tpl" data-units="${u}" aria-pressed="${unitSys() === u}"><b>${name}</b><span>${about}</span></button>`;
  const note = () => { $('un-note').textContent = `${unitsPicked() ? 'Your choice, on this device.' : `Chosen from your browser’s country${place ? `, ${place}` : ''}.`} Your measurements stay as they are; only how they’re shown and typed changes.`; };
  const box = openDialog(`<div class="dlg-form"><div class="dlg-h"><h2 id="dlg-title">Units</h2><button type="button" class="btn small" data-close>Close</button></div>
    <div class="templates" role="group" aria-label="Units">${opt('metric', 'Metric', 'Centimetres and metres, m², litres')}${opt('imperial', 'Imperial', 'Feet and inches, square feet, US gallons')}</div>
    <p class="note" id="un-note"></p></div>`, (e) => {
    const b = e.target.closest('[data-units]'); if (!b) return;
    pickUnits(b.dataset.units);
    for (const x of box.querySelectorAll('[data-units]')) x.setAttribute('aria-pressed', x === b);
    note(); unitsChanged();
  });
  note();
}
/* Everything on screen again, in the new units. */
function unitsChanged() {
  render();
  if (studio) { renderStudio(); renderProps(); }
}
/* ---------- Settings, for Kobo's admins: the affiliate programmes (catalog.js, docs/CATALOG.md) ----------
   One programme per shop website: its tracking reaches every link to that website, whichever vendor's product it is. Homes keep
   plain links and the tracking is added when a link is drawn, so a change here reaches every home at once. Each programme says how
   many of the catalogue's links it reaches. Names and values are set as values, never as HTML. */
const NEW_PROGRAMME = { name: '', hosts: [], mode: 'param', param: '', value: '', template: '', disclosure: '', priceOnSite: false };
function settingsDialog() {
  if (!S.db) { toast('Settings need a connection to Kobo.'); return; }
  let rows = S.affiliates.programmes.length ? JSON.parse(JSON.stringify(S.affiliates.programmes))
    : [{ ...NEW_PROGRAMME, name: 'Amazon', hosts: ['amazon.es'], param: 'tag', priceOnSite: true }];
  const links = allProducts().map(p => p.url).filter(Boolean);
  const reach = (hosts) => links.filter(u => { const h = hostOf(u); return hosts.some(x => h === x || h.endsWith('.' + x)); }).length;
  const reachText = (hosts) => { const n = reach(hosts); return hosts.length ? `Reaches ${n.toLocaleString()} link${n === 1 ? '' : 's'} in the catalogue` : 'Type the shop’s website, like amazon.es'; };
  const own = [...S.shops.values()].filter(v => v.affiliate).map(v => v.name);
  const read = () => [...$('dlg-box').querySelectorAll('[data-prog]')].map((el, i) => {
    const v = (k) => el.querySelector(`[data-k="${k}"]`).value.trim();
    return { id: rows[i] && rows[i].id, name: v('name'), hosts: v('hosts').split(/[\s,]+/).map(cleanHost).filter(Boolean), mode: v('mode'), param: v('param'), value: v('value'),
      template: v('template'), disclosure: v('disclosure'), priceOnSite: el.querySelector('[data-k="onsite"]').checked };
  });
  const field = (i, k, label, attrs) => `<label class="field" for="pg${i}-${k}"><span>${label}</span><span class="in"><input id="pg${i}-${k}" data-k="${k}" ${attrs}></span></label>`;
  const show = (el) => { const m = el.querySelector('[data-k="mode"]').value; el.querySelector('[data-show="param"]').hidden = m !== 'param'; el.querySelector('[data-show="wrap"]').hidden = m !== 'wrap'; };
  const draw = () => {
    $('set-progs').innerHTML = rows.map((p, i) => `<fieldset class="prog" data-prog="${i}"><legend class="vh">Programme ${i + 1}</legend>
      <div class="fields two">${field(i, 'name', 'Name', 'maxlength="60" placeholder="Amazon"')}${field(i, 'hosts', 'Shop’s website', 'maxlength="160" spellcheck="false" autocapitalize="off" placeholder="amazon.es"')}</div>
      <label class="field" for="pg${i}-mode"><span>Tracking</span><span class="in"><select id="pg${i}-mode" data-k="mode"><option value="">None yet</option><option value="param">Add a parameter to each link (Amazon)</option><option value="wrap">Send each link through a network’s deep link (Awin, CJ, Impact, Tradedoubler)</option></select></span></label>
      <div class="fields two" data-show="param">${field(i, 'param', 'Parameter', 'maxlength="30" spellcheck="false" autocapitalize="off" placeholder="tag"')}${field(i, 'value', 'Value', 'maxlength="60" spellcheck="false" autocapitalize="off" placeholder="yourtag-21"')}</div>
      <div data-show="wrap">${field(i, 'template', 'Deep link, with {url} where the product’s link goes', 'maxlength="400" spellcheck="false" autocapitalize="off" placeholder="https://www.awin1.com/cread.php?awinmid=…&amp;awinaffid=…&amp;ued={url}"')}</div>
      ${field(i, 'disclosure', 'Disclosure shown with these links', 'maxlength="300" placeholder="Some shop links earn Kobo a commission, at no extra cost to you."')}
      <label class="check" for="pg${i}-onsite"><input type="checkbox" id="pg${i}-onsite" data-k="onsite"><span>Prices stay on the shop’s site (Amazon’s rule): Kobo shows none and leaves them out of totals</span></label>
      <div class="prog-f"><span class="note" data-reach></span><button type="button" class="btn small danger" data-prog-del="${i}">Remove</button></div></fieldset>`).join('')
      || '<p class="note">No programmes: shop links go out with no tracking.</p>';
    [...$('set-progs').querySelectorAll('[data-prog]')].forEach((el, i) => {
      const p = rows[i], set = (k, v) => { el.querySelector(`[data-k="${k}"]`).value = v || ''; };
      set('name', p.name); set('hosts', p.hosts.join(', ')); set('mode', p.mode); set('param', p.param); set('value', p.value); set('template', p.template); set('disclosure', p.disclosure);
      el.querySelector('[data-k="onsite"]').checked = !!p.priceOnSite; el.querySelector('[data-reach]').textContent = reachText(p.hosts); show(el);
    });
  };
  const status = (m) => { $('set-status').textContent = m; return false; };
  const check = (list) => {
    const seen = new Map();
    for (const p of list) {
      const who = p.name || p.hosts[0] || 'A programme';
      if (!p.hosts.length || !p.hosts.every(h => HOST.test(h))) return status(`${who}: type the shop’s website as its domain, like amazon.es.`);
      for (const h of p.hosts) { if (seen.has(h)) return status(`${h} is in two programmes. Keep it in one.`); seen.set(h, true); }
      if (p.mode === 'param' && !(/^[\w-]{1,30}$/.test(p.param) && /^[\w.-]{1,60}$/.test(p.value))) return status(`${who}: the parameter and its value can only use letters, numbers, dots and dashes.`);
      if (p.mode === 'wrap' && !(LINK.test(p.template) && p.template.includes('{url}'))) return status(`${who}: the deep link needs to start with https:// and contain {url}.`);
    }
    return true;
  };
  const box = openDialog(`<form class="dlg-form"><div class="dlg-h"><h2 id="dlg-title">Settings</h2><button type="button" class="btn small" data-close>Close</button></div>
    <div class="sec-h">Affiliate links</div>
    <p class="note">Kobo adds each programme’s tracking to every link to its shop’s website, whichever vendor’s product it is. Homes keep plain links, so a change here reaches every home.${own.length ? ` <span data-own></span>` : ''}</p>
    <div id="set-progs" style="display:flex;flex-direction:column;gap:12px"></div>
    <div><button type="button" class="btn small" data-prog-add>Add a shop’s website</button></div>
    <p class="note" id="set-status" role="status"></p>
    <div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn primary">Save</button></div></form>`,
  (e) => {
    if (e.target.closest('[data-prog-add]')) { rows = [...read(), { ...NEW_PROGRAMME }]; draw(); $('set-progs').querySelector(`[data-prog="${rows.length - 1}"] [data-k="name"]`).focus(); return; }
    const del = e.target.closest('[data-prog-del]');
    if (del) { const list = read(); list.splice(+del.dataset.progDel, 1); rows = list; draw(); box.querySelector('[data-prog-add]').focus(); }
  },
  async () => {
    const list = read(); if (!check(list)) return;
    try { await saveAffiliates(list); closeDialog(); toast('Saved. Shop links use this tracking from now on.'); render(); }
    catch (er) { status('Couldn’t save. Check that you’re signed in as an admin and try again.'); }
  });
  box.style.width = 'min(640px, 100%)';
  box.onchange = (e) => { const el = e.target.closest('[data-prog]'); if (el && e.target.dataset.k === 'mode') show(el); };
  box.oninput = (e) => { const el = e.target.closest('[data-prog]'); if (el && e.target.dataset.k === 'hosts') el.querySelector('[data-reach]').textContent = reachText(e.target.value.split(/[\s,]+/).map(cleanHost).filter(h => HOST.test(h))); };
  if (own.length) box.querySelector('[data-own]').textContent = `${own.join(', ')} still ${own.length === 1 ? 'has its' : 'have their'} own tracking from before; a programme here wins for its website.`;
  draw();
}
/* ---------- Explore's hero and ads, for admins (the setting explore; cleanExplore in app-data.js) ----------
   Seasons: the hero's title and line, the days it shows and its picks (added from a project's own page with Feature on Explore,
   taken out here). Ads: who it's for (shown with Sponsored), a title, a line, a picture and an https link, and the days it runs.
   Everything is saved together. Names and words are set as values, never as HTML. */
const dayText = (d) => new Date(d + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
function slotWhen(x) {
  const t = todayKey();
  if (x.to && x.to < t) return `Ended on ${dayText(x.to)}`;
  if (x.from && x.from > t) return `Shows from ${dayText(x.from)}`;
  return x.to ? `On Explore now, until ${dayText(x.to)}` : 'On Explore now';
}
function exploreDialog(focus) {
  if (!S.db) { toast('This needs a connection to Kobo.'); return; }
  let seasons = JSON.parse(JSON.stringify(S.explore.seasons)), ads = JSON.parse(JSON.stringify(S.explore.ads)), armed = null;
  const all = exploreList(), nameOf = (p) => { const x = all.find(y => y.type === p.kind && y.owner === p.owner && y.id === p.id); return x ? x.r.name : 'Not in Explore any more'; };
  const field = (id, k, label, attrs = '') => `<label class="field" for="${id}-${k}"><span>${label}</span><span class="in"><input id="${id}-${k}" data-k="${k}" ${attrs}></span></label>`;
  const read = () => {
    const v = (el, k) => el.querySelector(`[data-k="${k}"]`).value.trim();
    seasons = [...$('ex-seasons').querySelectorAll('[data-season]')].map((el, i) => ({ ...seasons[i], title: v(el, 'title'), text: v(el, 'text'), from: v(el, 'from'), to: v(el, 'to') }));
    ads = [...$('ex-ads').querySelectorAll('[data-ad]')].map((el, i) => ({ ...ads[i], sponsor: v(el, 'sponsor'), title: v(el, 'title'), text: v(el, 'text'), url: v(el, 'url'), from: v(el, 'from'), to: v(el, 'to') }));
  };
  const fill = (root, sel, list, keys, more) => [...root.querySelectorAll(sel)].forEach((el, i) => {
    for (const k of keys) el.querySelector(`[data-k="${k}"]`).value = list[i][k] || '';
    el.querySelector('[data-when]').textContent = slotWhen(list[i]);
    if (more) more(el, list[i]);
  });
  const draw = () => {
    $('ex-seasons').innerHTML = seasons.map((s, i) => `<fieldset class="prog" data-season="${i}"><legend class="vh">Season ${i + 1}</legend>
      <div class="fields two">${field(`se${i}`, 'title', 'Title on the hero', 'maxlength="60" placeholder="Christmas at home"')}${field(`se${i}`, 'text', 'A line under it', 'maxlength="200"')}</div>
      <div class="fields two">${field(`se${i}`, 'from', 'From', 'type="date"')}${field(`se${i}`, 'to', 'To', 'type="date"')}</div>
      ${s.picks.length ? `<div class="list">${s.picks.map((p, j) => `<div class="lrow" style="cursor:default"><span class="tx"><b data-pick></b><small>${p.kind === 'piece' ? 'Furniture' : 'Home'}</small></span><button type="button" class="btn small" data-pick-del="${i}:${j}">Take out</button></div>`).join('')}</div>`
        : '<p class="note">Nothing featured yet: open a home or a piece in Explore, then Feature on Explore (in ⋯ on a home).</p>'}
      <div class="prog-f"><span class="note" data-when></span><button type="button" class="btn small danger" data-season-del="${i}">${armed === `s${i}` ? 'Click again to remove it' : 'Remove the season'}</button></div></fieldset>`).join('')
      || '<p class="note">No seasons: Explore shows no hero.</p>';
    fill($('ex-seasons'), '[data-season]', seasons, ['title', 'text', 'from', 'to'], (el, s) => el.querySelectorAll('[data-pick]').forEach((b, j) => { b.textContent = nameOf(s.picks[j]); }));
    $('ex-ads').innerHTML = ads.map((a, i) => `<fieldset class="prog" data-ad="${i}"><legend class="vh">Ad ${i + 1}</legend>
      <div class="fields two">${field(`ad${i}`, 'sponsor', 'Who it’s for, shown with Sponsored', 'maxlength="60"')}${field(`ad${i}`, 'title', 'Title', 'maxlength="60"')}</div>
      ${field(`ad${i}`, 'text', 'A line under it', 'maxlength="140"')}
      ${field(`ad${i}`, 'url', 'Link', 'type="url" maxlength="300" spellcheck="false" autocapitalize="off" placeholder="https://"')}
      <div class="fields two">${field(`ad${i}`, 'from', 'From', 'type="date"')}${field(`ad${i}`, 'to', 'To', 'type="date"')}</div>
      <div class="ad-pic"><span class="ad-prev"${a.image ? ` style="background-image:url(${assetSrc(a.image)})"` : ''}>${a.image ? '' : icon('megaphone', 24, 1.5)}</span><button type="button" class="btn small" data-ad-pick="${i}">${a.image ? 'Change the picture' : 'Add a picture'}</button><input type="file" accept="image/jpeg,image/png,image/webp" data-ad-pic="${i}" hidden></div>
      <div class="prog-f"><span class="note" data-when></span><button type="button" class="btn small danger" data-ad-del="${i}">${armed === `a${i}` ? 'Click again to remove it' : 'Remove the ad'}</button></div></fieldset>`).join('')
      || '<p class="note">No ads: Explore shows none.</p>';
    fill($('ex-ads'), '[data-ad]', ads, ['sponsor', 'title', 'text', 'url', 'from', 'to']);
  };
  const status = (m, el) => { $('ex-status').textContent = m; if (el) el.focus(); };
  const box = openDialog(`<form class="dlg-form"><div class="dlg-h"><h2 id="dlg-title">Explore’s hero and ads</h2><button type="button" class="btn small" data-close>Close</button></div>
    <div class="sec-h">Seasons on the hero</div>
    <p class="note">The hero shows the season of the day with the projects it features; when two overlap, the one that started last.</p>
    <div id="ex-seasons" class="dlg-stack"></div>
    <div><button type="button" class="btn small" data-season-add>Add a season</button></div>
    <div class="sec-h" id="ex-ads-h">Ads</div>
    <p class="note">Blocks between Explore’s cards, each marked Sponsored with who it’s for. An ad is a picture and a link: nothing tracks who sees it.</p>
    <div id="ex-ads" class="dlg-stack"></div>
    <div><button type="button" class="btn small" data-ad-add>Add an ad</button></div>
    <p class="note" id="ex-status" role="status"></p>
    <div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn primary">Save</button></div></form>`,
  (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.hasAttribute('data-season-add')) { read(); armed = null; seasons.push({ id: newId('season'), title: '', text: '', from: todayKey(), to: '', picks: [] }); draw(); $('ex-seasons').querySelector(`[data-season="${seasons.length - 1}"] [data-k="title"]`).focus(); return; }
    if (t.hasAttribute('data-ad-add')) { read(); armed = null; ads.push({ id: newId('ad'), sponsor: '', title: '', text: '', image: null, url: '', from: todayKey(), to: '' }); draw(); $('ex-ads').querySelector(`[data-ad="${ads.length - 1}"] [data-k="sponsor"]`).focus(); return; }
    if (t.dataset.pickDel) { read(); const [i, j] = t.dataset.pickDel.split(':').map(Number); seasons[i].picks.splice(j, 1); draw(); return; }
    if (t.dataset.adPick !== undefined) { box.querySelector(`[data-ad-pic="${t.dataset.adPick}"]`).click(); return; }
    const del = t.dataset.seasonDel !== undefined ? `s${t.dataset.seasonDel}` : t.dataset.adDel !== undefined ? `a${t.dataset.adDel}` : null;
    if (!del) return;
    read();
    if (armed !== del) { armed = del; draw(); box.querySelector(del[0] === 's' ? `[data-season-del="${del.slice(1)}"]` : `[data-ad-del="${del.slice(1)}"]`).focus(); return; }
    armed = null;
    if (del[0] === 's') seasons.splice(+del.slice(1), 1); else ads.splice(+del.slice(1), 1);
    draw();
  },
  async () => {
    read();
    for (const [i, s] of seasons.entries()) {
      const el = $('ex-seasons').querySelector(`[data-season="${i}"]`), at = (k) => el.querySelector(`[data-k="${k}"]`);
      if (!s.title) return status('Every season needs a title for the hero.', at('title'));
      if (s.from && s.to && s.to < s.from) return status(`${s.title}: it ends before it starts.`, at('to'));
    }
    for (const [i, a] of ads.entries()) {
      const el = $('ex-ads').querySelector(`[data-ad="${i}"]`), at = (k) => el.querySelector(`[data-k="${k}"]`), who = a.title || a.sponsor || `Ad ${i + 1}`;
      if (!a.sponsor) return status(`${who}: say who it’s for. It shows with Sponsored.`, at('sponsor'));
      if (!a.title) return status(`${who}: give it a title.`, at('title'));
      if (!/^https:\/\/[^\s"'<>]+$/i.test(a.url)) return status(`${who}: the link needs to start with https://`, at('url'));
      if (a.from && a.to && a.to < a.from) return status(`${who}: it ends before it starts.`, at('to'));
    }
    try { await saveExplore({ seasons, ads }); closeDialog(); toast('Saved. Explore shows the change now.'); render(); }
    catch (er) { status('Couldn’t save. Check that you’re signed in as an admin and try again.'); }
  });
  box.style.width = 'min(680px, 100%)';
  box.onchange = async (e) => {
    const inp = e.target.closest('[data-ad-pic]'); if (!inp) return;
    const f = inp.files[0], i = +inp.dataset.adPic; inp.value = ''; if (!f) return;
    status('Uploading the picture…');
    try { const up = await uploadFile(f); read(); ads[i].image = up.id; draw(); status('Picture added. Save to keep it.'); }
    catch (er) { status(uploadError(er)); }
  };
  draw();
  if (focus === 'ads') $('ex-ads-h').scrollIntoView({ block: 'start' });
}
/* Featuring a project on the hero (admins), from its own page: in a season there is, or in a new one. */
function featureDialog(pick) {
  if (!S.db) return;
  const seasons = S.explore.seasons;
  const box = openDialog(`<form class="dlg-form"><div class="dlg-h"><h2 id="dlg-title">Feature on Explore</h2><button type="button" class="btn small" data-close>Cancel</button></div>
    <p class="note" data-fn></p>
    <label class="field" for="ft-season"><span>Season</span><span class="in"><select id="ft-season">${seasons.map(s => `<option value="${esc(s.id)}"></option>`).join('')}<option value="">A new season…</option></select></span></label>
    <div id="ft-new" class="dlg-stack"${seasons.length ? ' hidden' : ''}>
      <label class="field" for="ft-title"><span>Title on the hero</span><span class="in"><input id="ft-title" maxlength="60" placeholder="Christmas at home"></span></label>
      <div class="fields two"><label class="field" for="ft-from"><span>From</span><span class="in"><input type="date" id="ft-from" value="${todayKey()}"></span></label><label class="field" for="ft-to"><span>To</span><span class="in"><input type="date" id="ft-to"></span></label></div>
    </div>
    <p class="note" id="ft-status" role="status"></p>
    <div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn primary">Feature it</button></div></form>`, null,
  async () => {
    const status = (m, el) => { $('ft-status').textContent = m; if (el) el.focus(); };
    const doc = JSON.parse(JSON.stringify(S.explore)), sid = $('ft-season').value;
    let s = sid && doc.seasons.find(x => x.id === sid);
    if (!s) {
      const title = $('ft-title').value.trim(), from = $('ft-from').value, to = $('ft-to').value;
      if (!title) return status('Give the new season a title for the hero.', $('ft-title'));
      if (from && to && to < from) return status('It ends before it starts.', $('ft-to'));
      s = { id: newId('season'), title, text: '', from, to, picks: [] }; doc.seasons.push(s);
    }
    if (s.picks.some(p => p.kind === pick.kind && p.owner === pick.owner && p.id === pick.id)) return status(`It’s already in ${s.title}.`);
    if (s.picks.length >= 8) return status(`${s.title} features 8 projects already. Take one out in Explore’s hero and ads first.`);
    s.picks.push({ kind: pick.kind, owner: pick.owner, id: pick.id });
    try { await saveExplore(doc); closeDialog(); toast(`Featured in ${s.title}. ${slotWhen(s)}.`); render(); }
    catch (er) { status('Couldn’t save. Check that you’re signed in as an admin and try again.'); }
  });
  box.querySelector('[data-fn]').textContent = `${pick.name}, on Explore’s hero for the days of the season you choose.`;
  box.querySelectorAll('#ft-season option[value]:not([value=""])').forEach((o, i) => { o.textContent = `${seasons[i].title} · ${slotWhen(seasons[i])}`; });
  $('ft-season').addEventListener('change', () => { $('ft-new').hidden = !!$('ft-season').value; });
}
async function uploadFile(file, type) {
  if (!S.assets) throw { code: 'not_granted' };
  return S.assets.upload(file, type ? { type } : undefined);
}
const uploadError = (e) => e && e.code === 'too_large' ? 'That file is too big (20 MB at most).' : e && e.code === 'unsupported_type' ? 'That file type isn’t supported.'
  : e && e.code === 'not_granted' ? 'Uploading isn’t available for your account here.' : 'The upload didn’t work. Try again in a moment.';
$('shop-logo').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const up = await uploadFile(f); pendingLogo = up.id; $('shop-logo-prev').style.backgroundImage = `url(${up.url})`; $('shop-status').textContent = 'Logo uploaded. Save to keep it.'; }
  catch (er) { $('shop-status').textContent = uploadError(er); }
});
function imageAspect(file) {
  return new Promise((res) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => { res(i.naturalHeight / i.naturalWidth); URL.revokeObjectURL(u); }; i.onerror = () => res(1); i.src = u; });
}

/* The product editor. A product is its type, what it's sold by and its price, words and pictures, and spec rows:
   the type's own rows first (TYPES[type].specs), then any the vendor adds. The listing is this vendor's link, price and reference. */
function productDialog(pid) {
  const v0 = curVendor();
  if (!v0) { $('shop-status').textContent = 'Save the vendor first, then add products.'; $('shop-name').focus(); return; }
  const cur = pid ? v0.products.find(p => p.id === pid) : null, curOffer = cur ? offerOf(v0, cur) : null;
  const p = cur ? JSON.parse(JSON.stringify(cur)) : cleanCatalogProduct({ type: 'moulding' });
  const o = curOffer ? { ...curOffer } : cleanOffer({ productId: p.id });
  let rows = specRows(p.type, p.specs);
  const typeOpts = [['furniture', 'In rooms'], ['floor', 'On floors'], ['wall', 'On walls'], ['wood', 'To build with']].map(([g, n]) => `<optgroup label="${n}">${Object.entries(TYPES).filter(([, T]) => T.group === g).map(([k, T]) => `<option value="${k}" ${k === p.type ? 'selected' : ''}>${esc(T.label)}</option>`).join('')}</optgroup>`).join('');
  const box = openDialog(`<form id="pf" class="dlg-form">
    <div class="dlg-h"><h2 id="dlg-title">${cur ? 'Edit product' : 'Add a product'}</h2><button type="button" class="btn small" data-close>Close</button></div>
    <div class="fields two">
      <label class="field" for="pf-name"><span>Name</span><span class="in"><input id="pf-name" maxlength="80" required></span></label>
      <label class="field" for="pf-type"><span>What it is</span><span class="in"><select id="pf-type">${typeOpts}</select></span></label>
    </div>
    <div class="fields">
      <label class="field" for="pf-unit"><span>Sold by</span><span class="in"><select id="pf-unit"></select></span></label>
      <label class="field" for="pf-price"><span id="pf-price-lab">Price</span><span class="in"><input id="pf-price" type="number" inputmode="decimal" min="0" step="0.01"></span></label>
      <label class="field" for="pf-cur"><span>Currency</span><span class="in"><select id="pf-cur">${Object.keys(CURRENCIES).map(c => `<option value="${c}" ${c === p.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></span></label>
    </div>
    <div class="fields two">
      <label class="field" for="pf-mat"><span>Material</span><span class="in"><input id="pf-mat" maxlength="60" placeholder="Pine, beech, MDF…"></span></label>
      <label class="field" for="pf-color"><span id="pf-color-lab">Colour</span><span class="in"><input id="pf-color" type="color" value="${p.color}" style="height:33px;padding:3px"></span></label>
    </div>
    <label class="field" for="pf-about"><span>Description</span><span class="in"><textarea id="pf-about" maxlength="600"></textarea></span></label>
    <div class="sec-h">Technical specs</div>
    <div id="pf-specs" style="display:flex;flex-direction:column;gap:8px"></div>
    <div><button type="button" class="btn small" data-spec-add>Add a spec</button></div>
    <p class="note">A price on a spec is for one of what the product is sold by. The product's price comes before it, and your listing's price before both.</p>
    <div class="uploader"><div class="thumb" id="pf-photo-prev"></div><label class="btn small" for="pf-photo" id="pf-photo-lab">Upload a photo</label><input type="file" id="pf-photo" class="vh" accept="image/*"><span class="note" id="pf-photo-note"></span></div>
    <div class="uploader" id="pf-model-row"><div class="thumb" style="display:grid;place-items:center;font-size:11px;font-weight:800">3D</div><label class="btn small" for="pf-model">Upload a 3D model</label><input type="file" id="pf-model" class="vh" accept=".glb,.gltf,model/gltf-binary,model/gltf+json"><span class="note" id="pf-model-note"></span></div>
    <div class="sec-h">Your listing</div>
    <div class="fields">
      <label class="field" for="pf-url"><span>Link to buy it</span><span class="in"><input id="pf-url" type="url" maxlength="300" placeholder="https://"></span></label>
      <label class="field" for="pf-oprice"><span>Your price</span><span class="in"><input id="pf-oprice" type="number" inputmode="decimal" min="0" step="0.01" placeholder="The product’s"></span></label>
      <label class="field" for="pf-sku"><span>Reference</span><span class="in"><input id="pf-sku" maxlength="40" placeholder="Ref. 10131"></span></label>
    </div>
    <p class="note" id="pf-status" aria-live="polite"></p>
    <div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn primary">${cur ? 'Save product' : 'Add product'}</button></div></form>`,
  (e) => {
    if (e.target.closest('[data-spec-add]')) { rows = readSpecRows(rows); rows.push({ key: '', label: '', value: '', unit: '', price: null, own: true }); drawSpecs(); const l = $('pf-specs').querySelectorAll('[data-sl]'); l[l.length - 1].focus(); return; }
    const del = e.target.closest('[data-spec-del]');
    if (del) { rows = readSpecRows(rows); rows.splice(+del.dataset.specDel, 1); drawSpecs(); }
  },
  async () => {
    rows = readSpecRows(rows);
    const T = TYPES[$('pf-type').value];
    p.type = $('pf-type').value; p.name = $('pf-name').value.trim().slice(0, 80) || 'Product'; p.unit = $('pf-unit').value; p.currency = $('pf-cur').value;
    p.price = $('pf-price').value === '' ? null : Math.max(0, +$('pf-price').value);
    p.material = $('pf-mat').value.trim().slice(0, 60); p.color = $('pf-color').value; p.about = $('pf-about').value.trim().slice(0, 600);
    const missing = T.specs.find(s => s.need && !(rows.find(r => r.key === s.key && typeof r.value === 'number' && r.value > 0)));
    if (missing) { $('pf-status').textContent = `Fill in the ${missing.label.toLowerCase()}.`; return; }
    if (p.type === 'wallpaper' && !p.image) { $('pf-status').textContent = 'Upload the pattern first: one repeat, cut so it tiles.'; return; }
    if (p.type === 'flooring' && p.unit === 'pack' && !rows.find(r => r.key === 'pack' && typeof r.value === 'number' && r.value > 0)) { $('pf-status').textContent = 'Fill in how much one pack covers, or sell it by the m².'; return; }
    p.specs = rows.filter(r => r.value !== '' && r.key).map(({ key, label, value, unit, price }) => ({ key, label, value, unit, price, currency: p.currency }));
    if (T.group !== 'furniture') p.model = null;
    o.url = safeUrl($('pf-url').value.trim()); o.sku = $('pf-sku').value.trim().slice(0, 40);
    o.price = $('pf-oprice').value === '' ? null : Math.max(0, +$('pf-oprice').value);
    if ($('pf-url').value.trim() && !o.url) { $('pf-status').textContent = 'The link needs to start with https://'; return; }
    const next = vendorDraft(), clean = cleanCatalogProduct(p);
    next.id = vendorId || S.uid;
    next.products = [...next.products.filter(x => x.id !== clean.id), clean];
    next.offers = [...next.offers.filter(x => x.productId !== clean.id), cleanOffer({ ...o, productId: clean.id })];
    $('pf-status').textContent = 'Saving…';
    try { await saveVendor(next); closeDialog(); toast(`${clean.name} is in the catalogue.`); } catch (er) { $('pf-status').textContent = 'Couldn’t save. Check your access and try again.'; }
  });
  $('pf-name').value = cur ? p.name : ''; $('pf-mat').value = p.material; $('pf-about').value = p.about;
  $('pf-price').value = p.price ?? ''; $('pf-url').value = o.url || ''; $('pf-oprice').value = o.price ?? ''; $('pf-sku').value = o.sku;
  /* Spec rows on screen: the type's own (label fixed, unit among those that convert) and the vendor's (everything typed). */
  function drawSpecs() {
    const T = TYPES[$('pf-type').value];
    $('pf-specs').innerHTML = rows.map((r, i) => {
      const pre = T.specs.find(s => s.key === r.key && !r.own), dim = pre && UNITS[pre.unit] && UNITS[pre.unit].dim;
      const units = dim ? Object.keys(UNITS).filter(u => UNITS[u].dim === dim) : null;
      const value = pre && pre.options ? `<select data-sv>${Object.entries(pre.options).map(([k, n]) => `<option value="${k}">${esc(n)}</option>`).join('')}</select>` : `<input data-sv maxlength="60" ${pre && pre.unit !== '' && !pre.options && pre.key !== 'code' && pre.key !== 'finish' ? 'inputmode="decimal"' : ''}>`;
      const unit = units ? `<select data-su>${units.map(u => `<option value="${u}">${esc(UNITS[u].label)}</option>`).join('')}</select>` : pre ? `<input data-su disabled>` : `<input data-su maxlength="12" placeholder="mm, kg, %">`;
      return `<div class="specrow" data-i="${i}" ${pre ? `data-key="${pre.key}"` : `data-own ${r.key ? `data-key="${esc(r.key)}"` : ''}`} style="${SPEC_GRID}">
        <span class="in">${pre ? `<input data-sl disabled aria-label="Spec">` : '<input data-sl maxlength="40" placeholder="Radius, finish…" aria-label="Spec">'}</span>
        <span class="in">${value.replace(/^<(\w+)/, '<$1 aria-label="Value"')}</span>
        <span class="in">${unit.replace(/^<(\w+)/, '<$1 aria-label="Unit"')}</span>
        <span class="in"><input data-sp type="number" inputmode="decimal" min="0" step="0.01" aria-label="Price" placeholder="—"></span>
        ${pre && pre.need ? '<span></span>' : `<button type="button" class="btn small" data-spec-del="${i}" aria-label="Remove this spec">×</button>`}</div>`;
    }).join('');
    $('pf-specs').insertAdjacentHTML('afterbegin', `<div class="note" style="${SPEC_GRID};font-weight:700"><span>Spec</span><span>Value</span><span>Unit</span><span>Price</span><span></span></div>`);
    [...$('pf-specs').querySelectorAll('.specrow')].forEach((el, i) => {
      const r = rows[i];
      el.querySelector('[data-sl]').value = r.label; el.querySelector('[data-sv]').value = r.value === null ? '' : String(r.value);
      const su = el.querySelector('[data-su]'); su.value = r.unit || ''; if (su.tagName === 'SELECT' && !su.value) su.selectedIndex = 0;
      el.querySelector('[data-sp]').value = r.price ?? '';
    });
  }
  const sync = () => {
    const T = TYPES[$('pf-type').value], wp = $('pf-type').value === 'wallpaper', pt = $('pf-type').value === 'paint', fl = $('pf-type').value === 'flooring', u = $('pf-unit');
    const keep = T.sold.includes(u.value) ? u.value : T.sold.includes(p.unit) ? p.unit : T.sold[0];
    u.innerHTML = T.sold.map(x => `<option value="${x}">${esc(unitLabel(x))}</option>`).join(''); u.value = keep;
    $('pf-price-lab').textContent = `Price per ${unitLabel(u.value)}`;
    $('pf-model-row').hidden = T.group !== 'furniture';
    $('pf-color-lab').textContent = pt ? 'Colour, as close as a screen can show it' : T.group === 'furniture' ? 'Main colour (when there’s no 3D model)' : fl ? 'Colour (when there’s no picture)' : 'Colour';
    $('pf-photo-lab').textContent = wp ? 'Upload the pattern' : fl ? 'Upload the floor' : 'Upload a photo';
    $('pf-photo-note').textContent = wp ? 'One repeat of the pattern, cut so it tiles seamlessly (a mural: the whole picture).'
      : fl ? 'A photo straight down at the floor, cut so it tiles seamlessly. Give the width of floor it shows in the specs.' : 'A photo for the catalogue.';
    $('pf-photo-prev').style.backgroundImage = p.image ? `url(${assetSrc(p.image)})` : '';
    $('pf-model-note').textContent = p.model ? '3D model uploaded. Upload another to replace it.' : 'Optional: a .glb file, scaled to the width, depth and height.';
  };
  drawSpecs(); sync();
  box.onchange = async (e) => {
    const t = e.target;
    if (t.id === 'pf-type') { rows = specRows(t.value, readSpecRows(rows)); drawSpecs(); sync(); }
    if (t.id === 'pf-unit') sync();
    if (t.id === 'pf-photo' && t.files[0]) {
      const f = t.files[0]; t.value = '';
      $('pf-status').textContent = 'Uploading…';
      try { const up = await uploadFile(f); p.image = up.id; p.imageAspect = await imageAspect(f); $('pf-status').textContent = 'Uploaded.'; sync(); }
      catch (er) { $('pf-status').textContent = uploadError(er); }
    }
    if (t.id === 'pf-model' && t.files[0]) {
      const f = t.files[0]; t.value = '';
      $('pf-status').textContent = 'Preparing the model…';
      try {
        const text = /\.gltf$/i.test(f.name) ? selfContainedGltf(await f.text()) : await glbToGltfText(await f.arrayBuffer());
        const up = await uploadFile(new Blob([text], { type: 'application/json' }), 'application/json');
        p.model = up.id; $('pf-status').textContent = '3D model uploaded.'; sync();
      } catch (er) { $('pf-status').textContent = er && er.message === 'external' ? 'This .gltf points to other files. Export it as a single .glb instead.' : er && er.message === 'not-glb' ? 'That isn’t a .glb file.' : uploadError(er); }
    }
  };
}
/* The rows a type starts with, filled from the specs a product has; specs of another type stay as the vendor's own rows. */
function specRows(type, specs) {
  const T = TYPES[type], have = (k) => specs.find(s => s.key === k);
  const pre = T.specs.map(s => { const h = have(s.key); return { key: s.key, label: s.label, value: h ? h.value : s.options ? Object.keys(s.options)[0] : '', unit: h && h.unit ? h.unit : s.unit, price: h ? h.price : null, own: false }; });
  const own = specs.filter(s => !T.specs.some(x => x.key === s.key) && s.value !== '').map(s => ({ ...s, own: true }));
  return [...pre, ...own];
}
/* What's typed in the spec rows now. A vendor's row gets its key from its label; numbers are kept as numbers. */
function readSpecRows(prev) {
  return [...$('pf-specs').querySelectorAll('.specrow')].map((el) => {
    const i = +el.dataset.i;
    const r = prev[i] || {}, label = el.querySelector('[data-sl]').value.trim().slice(0, 40), raw = el.querySelector('[data-sv]').value.trim().replace(',', '.');
    const key = el.dataset.key || label.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').replace(/^(\d)/, 's$1').slice(0, 30);
    const value = raw === '' ? '' : /^-?\d+(\.\d+)?$/.test(raw) ? +raw : raw.slice(0, 60), pr = el.querySelector('[data-sp]').value;
    return { key, label: label || r.label || '', value, unit: el.querySelector('[data-su]').value.trim().slice(0, 12), price: pr === '' ? null : Math.max(0, +pr), own: el.hasAttribute('data-own') };
  });
}

/* ---------- Global clicks ---------- */
document.addEventListener('click', async (e) => {
  const t = e.target.closest('button, a'); if (!t || t.closest('#studio') || t.closest('#dlg')) return;
  if (t.hasAttribute('data-new-room')) { newRoomDialog(); return; }
  if (t.id === 'sign-in') { S.cloud.signIn(); return; }
  if (t.id === 'who-btn') { whoMenu($('who-menu').hidden); return; }
  if (t.id === 'sign-out') { whoMenu(false); S.cloud.signOut(); return; }
  if (t.id === 'open-settings' || t.hasAttribute('data-settings')) { if ($('who-menu')) whoMenu(false); settingsDialog(); return; }
  if (t.id === 'open-units') { whoMenu(false); unitsDialog(); return; }
  if (t.id === 'fb-open' || t.id === 'asm-fb') { feedbackDialog(); return; }
  if (t.id === 'open-privacy') { whoMenu(false); privacyDialog(); return; }
  if (t.id === 'open-feedback') { whoMenu(false); feedbackList(); return; }
  if (t.id === 'open-admin') { whoMenu(false); location.hash = '#admin'; return; }
  if (t.id === 'open-explore' || t.dataset.exploreEdit) { if ($('who-menu')) whoMenu(false); exploreDialog(t.dataset.exploreEdit); return; }
  if (t.dataset.edit) { openEditor(t.dataset.edit); return; }
  if (t.dataset.openPub) { const [o, id] = t.dataset.openPub.split('|'); openViewer(o, id); return; }
  if (t.dataset.openShared) { const [o, id] = t.dataset.openShared.split('|'); openShared(o, id); return; }
  if (t.dataset.openPiece) { const [o, id] = t.dataset.openPiece.split('|'); location.hash = `#piece=${o}/${id}`; return; }     // its own address: route() opens it
  if (t.dataset.leave) {                 // asks again, like Delete; its owner can invite them back
    const k = t.dataset.leave;
    if (armedLeave !== k) { armedLeave = k; renderMyRooms(); setTimeout(() => { if (armedLeave === k) { armedLeave = null; renderMyRooms(); } }, 4000); return; }
    armedLeave = null; const [o, id] = k.split('|');
    try { await S.cloud.sharing.leave(o, id); S.shared.delete(`${o}/${id}`); toast('You’ve left it. Its owner can invite you again.'); }
    catch (er) { toast('Couldn’t leave it just now. Try again.'); }
    renderMyRooms(); return;
  }
  if (t.dataset.dup) {                   // a private copy of one of your homes; pictures are shared, they never change
    const src = S.drafts.get(t.dataset.dup); if (!src) return;
    const copy = cleanHome(JSON.parse(JSON.stringify(src)));
    copy.name = copyName(src.name, [...S.drafts.values()].map(h => h.name)); copy.published = false; copy.cover = null; delete copy.coverPicked; unlinkPieces(copy);
    if (copy.rooms.length === 1) copy.rooms[0].name = copy.name;
    await saveDraft(newId('r'), copy); renderMyRooms(); toast(`Made ${copy.name}. The original is unchanged.`); return;
  }
  if (t.dataset.del) {
    if (armedDelete !== t.dataset.del) { armedDelete = t.dataset.del; renderMyRooms(); setTimeout(() => { if (armedDelete === t.dataset.del) { armedDelete = null; renderMyRooms(); } }, 4000); return; }
    armedDelete = null; await deleteDraft(t.dataset.del); toast('Room deleted.'); renderMyRooms(); return;
  }
  if (t.dataset.catGroup) { catGroup = t.dataset.catGroup; catKind = 'all'; catFam = 'all'; catLimit = 0; renderCatalogue(); return; }
  if (t.dataset.catKind) { catKind = t.dataset.catKind; catLimit = 0; renderCatalogue(); return; }
  if (t.dataset.catFam) { catFam = t.dataset.catFam; catLimit = 0; renderCatalogue(); return; }
  if (t.hasAttribute('data-cat-more')) {                 // the next page; the focus goes to its first card
    const at = $('catalogue').querySelectorAll('.card').length; catLimit = (catLimit || PAGE) + PAGE; renderCatalogue();
    $('catalogue').querySelectorAll('.card')[at]?.querySelector('a, button')?.focus({ preventScroll: true }); return;
  }
  if (t.dataset.place) { placeInRoomDialog(t.dataset.place); return; }
  if (t.id === 'add-product') { productDialog(null); return; }
  if (t.dataset.pedit) { productDialog(t.dataset.pedit); return; }
  if (t.id === 'loc-add') { renderLocations([...rawLocations(), { name: '', address: '', map: '' }]); const n = $('shop-locs').querySelectorAll('[data-loc="name"]'); n[n.length - 1].focus(); return; }
  if (t.hasAttribute('data-loc-del')) { t.closest('.locrow').remove(); return; }
  if (t.dataset.pdel) {
    if (armedDelete !== t.dataset.pdel) { armedDelete = t.dataset.pdel; renderShop(); return; }
    armedDelete = null;
    const next = vendorDraft(); next.id = vendorId || S.uid;
    next.products = next.products.filter(p => p.id !== t.dataset.pdel); next.offers = next.offers.filter(o => o.productId !== t.dataset.pdel);
    try { await saveVendor(next); toast('Product removed from the catalogue.'); } catch (er) { toast('Couldn’t remove it. Try again.'); }
  }
});

/* =====================================================================
   Studio: the 3D room, editable (your draft) or read-only (someone's published room)
   ===================================================================== */
let studio = null, saveTimer = 0;
/* studio.home is the whole home; studio.room the room being worked on, or null for the whole home. */
function openStudio(st) {
  studio = st;
  histReset();
  trackPage('/studio/' + (st.version ? 'version' : st.share ? 'shared' : st.mode === 'edit' ? 'edit' : 'view'));     // its kind, never its name
  const one = st.home.rooms.length === 1;
  studio.room = st.focus ? st.home.rooms.find(r => r.id === st.focus) || null : one ? st.home.rooms[0] : null;
  document.body.classList.add('studio-open');
  $('studio').hidden = false;
  closeDialog();
  placeProps();
  sheetTo('low', 'instant');           // the room first: the sheet waits low and the camera frames what's left
  showHome(st.home, { editable: st.mode === 'edit', focus: studio.room && studio.room.id });
  if (!studio.room) studio.tab = st.mode === 'edit' ? 'flat' : 'list';
  renderStudio();
  nameTools();
}
function openEditor(id, roomId) {
  const h = S.drafts.get(id); if (!h) { toast('That home isn’t here any more.'); return; }
  openStudio({ mode: 'edit', id, home: h, focus: roomId || null, tab: 'room', node: null, wall: 'back', part: 'lo' });
}
function focusRoom(id) {
  if (!studio) return;
  studio.room = id ? studio.home.rooms.find(r => r.id === id) || null : null;
  studio.node = null;                  // another room opens on its tree
  if (!studio.room) studio.tab = studio.mode === 'edit' ? 'flat' : 'list';
  else if (studio.mode === 'edit' && (studio.tab === 'flat')) studio.tab = 'room';
  selectItem(null);
  setFocus(studio.room && studio.room.id);
  renderStudio();
}
$('st-room').addEventListener('change', (e) => focusRoom(e.target.value || null));
async function openViewer(owner, id) {
  if (!S.db) return;
  toast('Opening…');
  let r = null; try { r = await fetchPublished(owner, id); } catch (e) {}
  if (!r) { toast('That room is no longer published.'); return; }
  $('toast').hidden = true;
  openStudio({ mode: 'view', owner, id, home: r, tab: 'list' });
}
/* A home someone shared with you, as it is now on the server: to change, or to look at (as a published one). studio.share says
   whose it is and what you can do; studio.rev is the revision your saves start from. */
async function openShared(owner, id) {
  const sh = S.cloud && S.cloud.sharing; if (!sh) return;
  toast('Opening…');
  let r = null;
  try { r = await sh.open(owner, id); }
  catch (e) {
    const gone = e && (e.status === 403 || e.status === 404);
    toast(e && e.status === 404 ? 'Its owner deleted this home.' : e && e.status === 403 ? 'This home isn’t shared with you any more.' : 'Couldn’t open it. Try again.');
    if (gone) { S.shared.delete(`${owner}/${id}`); if (studio && studio.share && studio.id === id) closeStudio(); else if (!studio) renderMyRooms(); }
    return;
  }
  $('toast').hidden = true;
  if (!r || !r.doc) return;
  if (r.role === 'owner') { openEditor(id); return; }             // your own home, from one of your own invites
  const share = { owner, role: r.role === 'edit' ? 'edit' : 'view', ownerName: str(r.ownerName, 60) || 'Someone' }, home = cleanHome(r.doc), rev = num(r.rev, 0, 1e12, 0);
  S.shared.set(`${owner}/${id}`, { ...share, id, home, rev });
  const keep = studio && studio.share && studio.id === id ? studio : null;      // reopened after a change of access: same room
  openStudio({ mode: share.role === 'edit' ? 'edit' : 'view', id, owner, share, rev, home, focus: keep && keep.room ? keep.room.id : null,
    tab: share.role === 'edit' ? 'room' : 'list', node: null, wall: 'back', part: 'lo' });
}
function closeStudio() {
  if (studio && studio.version) { const back = studio.version.back; setTool('select'); stMenu(false); openStudio(back); return; }      // a version: back to the home
  if (studio && studio.mode === 'edit') flushSave();
  setTool('select');
  hideRoom(); studio = null; histReset();
  $('studio').hidden = true; $('props').hidden = true;
  stMenu(false); endNames();
  document.body.classList.remove('studio-open');
  render();
  trackPage();                                          // back on the page it opened from
}
$('st-back').addEventListener('click', closeStudio);

/* ---------- Layout: the top bar, the panel (a bottom sheet on phones), and the part of the room they leave clear ---------- */
const studioEl = $('studio'), side = $('side'), studioBar = document.querySelector('#studio .sbar');
const isSheet = () => window.innerWidth <= 760;
let sheet = 'low';
/* The panels the camera keeps the room clear of, in px: the top bar, and the side panel or the sheet. how: 'instant' (opening, a
   resize), 'live' (the sheet following a finger: the room's centre moves, the framing waits), or nothing (it glides). A sheet
   higher than half covers the room anyway, so the room stays framed for half. */
function syncPads(how, sheetPx) {
  const box = studioEl.getBoundingClientRect(), top = Math.round(studioBar.getBoundingClientRect().bottom - box.top + 8);
  if (!isSheet()) { setPads(Math.round(side.getBoundingClientRect().right - box.left + 12), top, 0, how); return; }
  const hs = sheetHeights();
  setPads(0, top, Math.min(sheetPx ?? hs[sheet], hs.half), how);
}
/* The sheet's three resting heights: low shows its handle and one line, half the panel, and full stops under the top bar. */
function sheetHeights() {
  const H = studioEl.clientHeight || window.innerHeight, safe = parseFloat(getComputedStyle(side).paddingBottom) || 0;
  const top = studioBar.getBoundingClientRect().bottom - studioEl.getBoundingClientRect().top;
  const low = Math.round(96 + safe), half = Math.max(low + 120, Math.round(H * 0.46));
  return { low, half, full: Math.max(half, Math.round(H - top - 8)) };
}
const setSheetPx = (px) => studioEl.style.setProperty('--sheet-h', px + 'px');
const sheetShown = () => Math.round(studioEl.getBoundingClientRect().bottom - side.getBoundingClientRect().top);    // mid-slide too
function sheetTo(s, how) {
  sheet = s;
  side.dataset.sheet = s; studioEl.dataset.sheet = s;
  if (isSheet()) {
    if (how === 'instant') studioEl.classList.add('still');      // opening, or a resize: it takes its place without sliding there
    const hs = sheetHeights();
    studioEl.style.setProperty('--sheet-full', hs.full + 'px'); studioEl.style.setProperty('--sheet-rest', hs[s] + 'px');
    setSheetPx(hs[s]);
    if (how === 'instant') { void side.offsetHeight; studioEl.classList.remove('still'); }    // laid out at its place first, so nothing slides
  }
  $('st-grab').setAttribute('aria-label', s === 'low' ? 'Open the panel' : s === 'half' ? 'Open the panel fully' : 'Lower the panel');
  syncPads(how);
}
const raiseSheet = () => { if (isSheet() && sheet === 'low') sheetTo('half'); };
/* A piece's panel and the tools' panel float at the right on wide screens; on phones they live in the sheet, in the place of its tabs. */
function placeProps() {
  const p = $('props'), home = isSheet() ? side : studioEl;
  if (p.parentNode !== home) home.appendChild(p);
  side.classList.toggle('with-props', !p.hidden && home === side);
}
window.addEventListener('resize', () => { if (!studio) return; placeProps(); sheetTo(sheet, 'instant'); });
/* The side panel and the view switch start below the top bar, whatever its height. */
new ResizeObserver(() => { studioEl.style.setProperty('--bar', studioBar.offsetHeight + 'px'); if (studio) syncPads('instant'); }).observe(studioBar);
/* Tapping the handle steps the sheet up (low, half, full, then low again); the summary line opens it to half. Dragging the handle,
   the line or the tabs moves it with the finger; let go and it rests at the nearest height, or the next one along after a quick
   flick. A drag isn't a tap, so the click after it is swallowed. */
$('st-grab').addEventListener('click', () => sheetTo(sheet === 'low' ? 'half' : sheet === 'half' ? 'full' : 'low'));
$('st-peek').addEventListener('click', () => sheetTo('half'));
let sheetDrag = null, swallowClick = false;
for (const el of [$('st-grab'), $('st-peek'), $('side-tabs')]) el.addEventListener('pointerdown', (e) => {
  if (!isSheet() || (e.pointerType === 'mouse' && e.button !== 0)) return;
  sheetDrag = { id: e.pointerId, el, y0: e.clientY, h0: sheetShown(), hs: sheetHeights(), moved: false, trail: [[e.timeStamp, e.clientY]] };
});
document.addEventListener('pointermove', (e) => {
  const d = sheetDrag; if (!d || e.pointerId !== d.id) return;
  const dy = e.clientY - d.y0;
  if (!d.moved) {
    if (Math.abs(dy) < 6) return;
    d.moved = true; studioEl.classList.add('dragging');
    try { d.el.setPointerCapture(e.pointerId); } catch (er) {}
  }
  const px = clamp(d.h0 - dy, d.hs.low, d.hs.full), s = px < d.hs.low + 30 ? 'low' : px > d.hs.half + 30 ? 'full' : 'half';
  setSheetPx(px); side.dataset.sheet = s; studioEl.dataset.sheet = s;
  d.trail.push([e.timeStamp, e.clientY]); if (d.trail.length > 5) d.trail.shift();
  syncPads('live', px);
});
function sheetUp(e) {
  const d = sheetDrag; if (!d || e.pointerId !== d.id) return;
  sheetDrag = null;
  if (!d.moved) return;                                  // a tap: the button's own click deals with it
  swallowClick = true; setTimeout(() => { swallowClick = false; }, 0);
  studioEl.classList.remove('dragging');
  const px = sheetShown(), [t0, y0] = d.trail[0], v = (e.clientY - y0) / Math.max(1, e.timeStamp - t0);   // px per ms, down is +
  const order = ['low', 'half', 'full'], hs = d.hs;
  let s = order.reduce((a, b) => (Math.abs(hs[b] - px) < Math.abs(hs[a] - px) ? b : a));
  if (Math.abs(v) > 0.45) s = v < 0 ? order.find(k => hs[k] > px + 1) || 'full' : [...order].reverse().find(k => hs[k] < px - 1) || 'low';
  sheetTo(s);
}
document.addEventListener('pointerup', sheetUp);
document.addEventListener('pointercancel', sheetUp);
side.addEventListener('click', (e) => { if (swallowClick) { e.stopPropagation(); e.preventDefault(); } }, true);
/* The sheet's line when it rests low: what's open and its gist. Names come from storage: set as text. */
function renderPeek() {
  if (!studio) return;
  const [t, s] = peekInfo();
  $('peek-t').textContent = t; $('peek-s').textContent = s;
}
function peekInfo() {
  const st = studio, h = st.home, r = st.room;
  if (tool === 'measure') { const [a, b] = st.measure || []; return ['Measure', !a ? 'Tap a face, then a second one' : !b ? 'Now tap the second face' : uLen(measureBetween(a, b).d)]; }
  if (tool === 'paint') {
    const p = paintSums(), n = p.rows.length;
    return ['Paint', n ? `${n} surface${n === 1 ? '' : 's'} · ${p.tins} tin${p.tins === 1 ? '' : 's'} of ${uVol(st.paint.tinL)}` : 'Tap walls or furniture to add them'];
  }
  const f = selId && findItem(selId);
  if (f) return [f.it.p.name, uDims(f.it.p.w, f.it.p.d, f.it.p.h)];
  if (st.tab === 'list') return [st.mode === 'edit' ? 'Shopping' : r ? 'In this room' : 'In this home', `${euro(shopping(h).total)} in all`];
  if (st.tab === 'flat' || !r) return ['Rooms', `${h.rooms.length} rooms · ${uArea(homeArea(h), 0)}`];
  if (!st.node) return ['Room', `${sizeText(r)} · ${uLen(r.h)} high · ${pieceCount(r)} piece${pieceCount(r) === 1 ? '' : 's'}`];
  return [nodeName(st.node), nodeSummary(st.node)];
}
/* The ⋯ menu in the top bar: what most people need less often (Download, Take out of Explore). */
function stMenu(open) {
  const m = $('st-menu'), b = $('st-more'); if (!m || !b) return;
  m.hidden = !open; b.setAttribute('aria-expanded', open);
  if (open) m.querySelector('[role="menuitem"]').focus();
}
document.addEventListener('pointerdown', (e) => { if ($('st-menu') && !$('st-menu').hidden && !e.target.closest('.menuwrap')) stMenu(false); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('st-menu') && !$('st-menu').hidden) { stMenu(false); $('st-more').focus(); } });
const PUB_ARROW = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 7-7 7 7"/><path d="M12 19V5"/></svg>';
const DOTS = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
const moreMenu = (items) => (items.length ? `<span class="menuwrap"><button type="button" class="rbtn" id="st-more" aria-label="More" title="More" aria-haspopup="menu" aria-expanded="false" aria-controls="st-menu">${DOTS}</button>
  <div class="menu" id="st-menu" role="menu" aria-labelledby="st-more" hidden>${items.join('')}</div></span>` : '');
/* The round buttons have their names beside them on the first visit, until one is tapped or a few seconds pass. */
let namesTimer = 0;
function nameTools() {
  try { if (localStorage.getItem('kobo-tools-named') === '1' || localStorage.getItem('nido-tools-named') === '1') return; } catch (e) { return; }      // FROM_NIDO
  studioEl.classList.add('named');
  clearTimeout(namesTimer); namesTimer = setTimeout(endNames, 6000);
}
function endNames() {
  clearTimeout(namesTimer);
  if (!studioEl.classList.contains('named')) return;
  studioEl.classList.remove('named');
  try { localStorage.setItem('kobo-tools-named', '1'); } catch (e) {}
}
for (const el of studioEl.querySelectorAll('.rbtn')) el.addEventListener('click', endNames);
$('st-fit').addEventListener('click', () => { if (studio) resetView(true); });
function changed(rebuild) {
  if (!studio || studio.mode !== 'edit') return;
  const fr = curFrame(); if (fr) syncLinked(fr);       // a moulding's page is open: its linked copies follow it
  if (rebuild) { buildRoom(); showSelection(); }
  if (tool === 'paint') renderProps();          // the areas follow edits made in the side panel
  $('st-save').textContent = 'Saving…';
  studio.dirty = true;
  clearTimeout(saveTimer); saveTimer = setTimeout(() => flushSave(true), 700);
  if (hist && hist.st === studio) { hist.dirty = true; clearTimeout(histTimer); histTimer = setTimeout(histCommit, UNDO_SETTLE); syncUndo(); }
}
/* ---------- Undo and redo, while the home is open here ----------
   The steps are the home's rooms and name as each change left them. Changes close together (a drag, typing a size, a slider) settle
   into one step. Kept out: whether it's published, its cover, the evening light and the recent materials, which aren't edits to undo. */
const UNDO_MAX = 60, UNDO_SETTLE = 450;
let hist = null, histTimer = 0;
const histSnap = (h) => JSON.stringify({ name: h.name, rooms: h.rooms });
function histReset() {
  clearTimeout(histTimer);
  hist = studio && studio.mode === 'edit' && !studio.version ? { st: studio, past: [], future: [], cur: histSnap(studio.home), dirty: false } : null;
}
function histCommit() {
  clearTimeout(histTimer);
  if (!hist || hist.st !== studio) return;
  hist.dirty = false;
  const s = histSnap(studio.home);
  if (s !== hist.cur) { hist.past.push(hist.cur); if (hist.past.length > UNDO_MAX) hist.past.shift(); hist.cur = s; hist.future = []; }
  syncUndo();
}
function histStep(back) {
  if (!hist || hist.st !== studio || studio.mode !== 'edit') return;
  histCommit();                                   // a change still settling is a step of its own
  const from = back ? hist.past : hist.future;
  if (!from.length) return;
  (back ? hist.future : hist.past).push(hist.cur);
  hist.cur = from.pop();
  const doc = JSON.parse(hist.cur), h = studio.home, roomId = studio.room && studio.room.id;
  h.name = doc.name; h.rooms = doc.rooms;         // the same home object: the drafts list and the engine see the change
  studio.room = roomId ? h.rooms.find(r => r.id === roomId) || null : null;
  if (selId && !findItem(selId)) selectItem(null);
  changed(true);
  if (roomId && !studio.room) focusRoom(null); else renderStudio();      // the room you were in was the step: back to the whole home
  clearTimeout(histTimer); hist.cur = histSnap(h); hist.dirty = false;  // as the step left it (linked mouldings tidied)
  syncUndo();
}
function syncUndo() {
  const ok = !!hist && hist.st === studio, u = $('st-undo'), r = $('st-redo');
  if (u) u.disabled = !(ok && (hist.past.length || hist.dirty));
  if (r) r.disabled = !(ok && hist.future.length && !hist.dirty);
}
/* Ctrl+Z (⌘Z on a Mac) undoes; Ctrl+Shift+Z or Ctrl+Y redoes. Not in a field: it has its own. */
document.addEventListener('keydown', (e) => {
  if (!studio || studio.mode !== 'edit' || !(e.ctrlKey || e.metaKey) || e.altKey || !$('dlg').hidden) return;
  if (e.target && e.target.closest && e.target.closest('input, textarea, select')) return;
  const k = (e.key || '').toLowerCase();
  if (k === 'z' || k === 'y') { e.preventDefault(); histStep(k === 'z' && !e.shiftKey); }
});
/* Saves what changed since the last save, if anything did (opening Share or Versions, closing or downloading save first, and a home
   merely behind the server mustn't be sent back, or it would be refused for nothing). edited: called by a change (after a refused
   save, a change asks again). */
function flushSave(edited) {
  clearTimeout(saveTimer);
  if (!studio || studio.mode !== 'edit' || studio.version || !studio.dirty) return;
  const st = studio;
  st.dirty = false;
  if (st.share) { saveShared(st, edited); return; }
  if (conflicted.has(st.id)) { notSaved(st); if (edited) showConflict(st, conflicted.get(st.id)); return; }
  saveDraft(st.id, st.home).then(() => {
    if (studio !== st || !$('st-save')) return;
    if (conflicted.has(st.id)) { notSaved(st); return; }
    $('st-save').textContent = S.local ? 'Saved in this browser' : (st.home.published ? 'Saved · press Update to refresh Explore' : 'Saved');
  });
}
const notSaved = (st) => { if (studio === st && $('st-save')) $('st-save').textContent = 'Not saved: it changed somewhere else'; };
/* A home shared with you that you can edit: one save at a time, each from the revision the last one left; changes made meanwhile go
   in the next. A refused save (someone saved first) stops saving until you choose (showConflict). */
function saveShared(st, edited) {
  if (st.lost) return;
  if (st.conflict) { notSaved(st); if (edited) showConflict(st, st.conflict); return; }
  if (st.saving) { st.again = true; return; }
  st.saving = true; st.again = false;
  st.home.updatedAt = Date.now();
  const doc = JSON.parse(JSON.stringify(st.home)), key = `${st.share.owner}/${st.id}`;
  S.cloud.sharing.save(st.share.owner, st.id, doc, st.rev).then((r) => {
    st.rev = r.rev;
    const e = S.shared.get(key); if (e) { e.home = doc; e.rev = r.rev; }
    if (studio === st && $('st-save') && !st.again) $('st-save').textContent = 'Saved';
  }, (e) => {
    if (e && e.code === 'conflict') { st.conflict = e.body || {}; notSaved(st); if (studio === st) showConflict(st, st.conflict); return; }
    if (e && (e.status === 403 || e.status === 404)) { lostAccess(st, e.status); return; }
    if (studio === st && $('st-save')) $('st-save').textContent = 'Not saved yet';
    toast('Couldn’t save just now. Your changes are kept on this page; they’ll save with the next change.');
  }).finally(() => { st.saving = false; if (st.again && !st.conflict && !st.lost) saveShared(st); });
}
/* Its owner took away your editing (you can still look at it, or not even that) or deleted it while you were changing it. */
function lostAccess(st, status) {
  st.lost = true;
  toast(status === 404 ? 'Its owner deleted this home.' : 'Its owner changed what you can do here: your last changes weren’t saved.');
  if (studio !== st) return;
  if (status === 404) { S.shared.delete(`${st.share.owner}/${st.id}`); closeStudio(); } else openShared(st.share.owner, st.id);
}
/* Someone saved this home after this page opened it: another of your devices or tabs, or someone you share it with. Nothing more is
   saved until the person chooses: open the newer one, or keep theirs (the newer one becomes a version, so nothing is lost). */
function showConflict(st, newer) {
  if (studio !== st || !$('dlg').hidden) return;
  const box = openDialog(`<div class="dlg-h"><h2 id="dlg-title">This home changed somewhere else</h2></div>
    <p id="cf-what" style="margin:0"></p>
    <p class="note">Your changes since then aren’t saved. If you keep yours, the other one stays in Versions, so nothing is lost.</p>
    <div style="display:flex;justify-content:flex-end;gap:8px;flex-wrap:wrap"><button type="button" class="btn" data-keep>Keep mine</button><button type="button" class="btn primary" data-theirs>Open the newer one</button></div>`,
  (e) => {
    const theirs = e.target.closest('[data-theirs]'), keep = e.target.closest('[data-keep]');
    if (!theirs && !keep) return;
    closeDialog();
    if (theirs) takeTheirs(st, newer); else keepMine(st);
  });
  box.querySelector('#cf-what').textContent = `${str(newer.savedByName, 60) || 'Someone'} saved it ${newer.updatedAt ? ago(newer.updatedAt) : 'just now'}, after this page opened it.`;
}
function takeTheirs(st, newer) {
  let doc = null; try { doc = JSON.parse(newer.doc); } catch (e) {}
  if (!doc) { toast('Couldn’t open the newer one. Reload the page.'); return; }
  const roomId = st.room && st.room.id, rev = num(newer.rev, 0, 1e12, 0);
  if (st.share) {
    st.conflict = null; st.rev = rev; st.home = cleanHome(doc); st.focus = roomId;
    const e = S.shared.get(`${st.share.owner}/${st.id}`); if (e) { e.home = st.home; e.rev = rev; }
    if (studio === st) openStudio(st);
  } else {
    conflicted.delete(st.id);
    S.cloud.sharing.adopt(st.id, doc, rev);                       // S.drafts follows, through the drafts listener
    if (studio === st) openEditor(st.id, roomId);
  }
  toast('This is the newer one.');
}
async function keepMine(st) {
  const owner = st.share ? st.share.owner : S.uid, base = st.share ? st.rev : S.cloud.sharing.rev(st.id);
  st.home.updatedAt = Date.now();
  try {
    const r = await S.cloud.sharing.save(owner, st.id, JSON.parse(JSON.stringify(st.home)), base, true);
    if (st.share) { st.conflict = null; st.rev = r.rev; } else conflicted.delete(st.id);
    if (studio === st && $('st-save')) $('st-save').textContent = 'Saved';
    toast('Kept yours. The other one is in Versions.');
  } catch (e) {
    if (e && e.code === 'conflict') { if (st.share) st.conflict = e.body || {}; else conflicted.set(st.id, e.body || {}); showConflict(st, e.body || {}); return; }
    toast('Couldn’t save just now. Try again.');
  }
}
/* An own home's refused save (saveDraft, app-data.js): ask, if it's the one open; otherwise its newer version simply wins. */
onSaveConflict = (id, newer) => {
  if (studio && !studio.share && !studio.version && studio.id === id) { notSaved(studio); showConflict(studio, newer); return; }
  let doc = null; try { doc = JSON.parse(newer.doc); } catch (e) {}
  if (doc) { conflicted.delete(id); S.cloud.sharing.adopt(id, doc, num(newer.rev, 0, 1e12, 0)); }
};
engineHooks.onChange = () => { changed(false); if (studio && studio.tab === 'room') renderPane(); };
engineHooks.onRoomTap = (id) => { if (studio) focusRoom(id); };
engineHooks.onRoomMoved = (id, done) => { if (done) { changed(false); if (studio && studio.tab === 'flat') renderPane(); } };
/* A piece selected (on the way down, in the tree): its panel opens, and the tree marks it (a wall's page stays as it is). */
engineHooks.onSelect = (id) => { renderProps(); if (studio && (studio.tab !== 'room' || !studio.node || studio.node === 'furniture')) renderPane(); };
/* A tap, not a drag, on a piece raises the sheet to show its panel; dragging it leaves the sheet where it is, so the room doesn't
   slide under the finger. */
engineHooks.onItemTap = () => { if (studio && selId) raiseSheet(); };
engineHooks.onLocked = (what) => toast(what === 'piece' ? 'It’s locked in place. Untick Lock in place in its panel to move it.'
  : 'This room’s measurements are locked. Untick Lock the measurements on its Name and size page to move it.');
/* A small lock beside the name of what's locked, in the tree and the lists (the words are for screen readers). */
const lockMark = (on) => (on ? `<span class="lk">${icon('lock', 12)}<span class="vh">Locked, </span></span>` : '');
/* The tick that locks a piece or a room's measurements: its lock, open or shut, and what it does. */
const lockBox = (attr, on, label) => `<label class="check"><input type="checkbox" ${attr} ${on ? 'checked' : ''}><span class="lockl">${icon(on ? 'lock' : 'lock-open', 15)}${label}</span></label>`;     // (arranging rooms in the plan selects nothing)
/* A wall tapped in the room opens its page (and raises the sheet on phones). "Zoom to this wall" moves the view. */
engineHooks.onWall = (roomId, wid) => {
  if (!studio || studio.mode !== 'edit') return;
  if (!studio.room || studio.room.id !== roomId) focusRoom(roomId);
  if (selId) selectItem(null);           // the wall's page, not the piece's panel
  setNode('wall:' + wid); studio.tab = 'room'; renderStudio(); $('pane').scrollTop = 0;
  raiseSheet();
};
/* A window, door or radiator tapped in the room opens its own page (and raises the sheet on phones). */
engineHooks.onOpening = (roomId, id) => {
  if (!studio || studio.mode !== 'edit') return;
  if (!studio.room || studio.room.id !== roomId) focusRoom(roomId);
  if (selId) selectItem(null);
  setNode('op:' + id); studio.tab = 'room'; renderStudio(); $('pane').scrollTop = 0;
  raiseSheet();
};
/* One dragged along the walls and let go: saved, and its page shows where it is now. The sheet stays where it was, so the room
   stays in view. */
engineHooks.onOpMoved = (roomId, id) => {
  if (!studio || !studio.room || studio.room.id !== roomId) return;
  setNode('op:' + id); studio.tab = 'room';
  changed(false); renderStudio();
};
/* A moulding, the same: tapped, its page; dragged and let go, saved and its page (its place is its own: the linked copies stay put). */
engineHooks.onFrame = (roomId, id) => {
  if (!studio || studio.mode !== 'edit') return;
  if (!studio.room || studio.room.id !== roomId) focusRoom(roomId);
  if (selId) selectItem(null);
  setNode('frame:' + id); studio.tab = 'room'; renderStudio(); $('pane').scrollTop = 0;
  raiseSheet();
};
engineHooks.onFrameMoved = (roomId, id) => {
  if (!studio || !studio.room || studio.room.id !== roomId) return;
  setNode('frame:' + id); studio.tab = 'room';
  changed(false); renderStudio();
};
/* Empty floor tapped on a phone: whatever was picked is let go (a piece, a wall's page) and the sheet goes back down. */
engineHooks.onBlankTap = () => {
  if (!studio || !isSheet()) return;
  const k = studio.node ? studio.node.split(':')[0] : '';
  if (['wall', 'part', 'frames', 'rail', 'op'].includes(k)) { studio.node = null; renderPane(); }
  if (sheet !== 'low') sheetTo('low');
};
/* How the room is shown: one round toggle, Plan view, and 3D when it's off. */
engineHooks.onMode = (m) => { $('v-plan').setAttribute('aria-pressed', m === 'plan'); };
$('v-plan').addEventListener('click', () => setMode(mode === 'plan' ? '3d' : 'plan'));
/* The evening light: a setting, so an icon toggle (the moon fills when it's on). */
$('t-eve').addEventListener('click', () => { if (!studio) return; studio.home.evening = !studio.home.evening; syncLamps(); syncTod(); changed(false); });
const syncTod = () => { $('t-eve').setAttribute('aria-pressed', !!studio.home.evening); };

function renderStudio() {
  const st = studio, h = st.home, r = st.room, edit = st.mode === 'edit';
  /* the bar: the room's name (the home's for the whole home), a menu of the rooms when there are several, and under it "Saved" or
     whose room it is */
  $('st-title').textContent = r ? r.name : h.name;
  $('st-name').classList.toggle('rooms', h.rooms.length > 1);
  $('st-room').innerHTML = '<option value="">Whole home</option>' + h.rooms.map(x => `<option value="${esc(x.id)}" ${r && r.id === x.id ? 'selected' : ''}></option>`).join('');
  [...$('st-room').options].slice(1).forEach((o, i) => { o.textContent = h.rooms[i].name; });
  if (!r) $('st-room').value = '';
  const lk = h.looks;                   // the home's looks, when it has several
  $('st-lookbox').hidden = !lk;
  if (lk) {
    $('st-look').innerHTML = lk.map(l => `<option value="${esc(l.id)}"${l.id === h.look ? ' selected' : ''}></option>`).join('');
    [...$('st-look').options].forEach((o, i) => { o.textContent = lk[i].name; });
    $('st-look-t').textContent = (lk.find(l => l.id === h.look) || lk[0]).name;
  }
  const sub = $('st-sub'), stale = st.share ? !!st.conflict : conflicted.has(st.id);
  if (st.version) { sub.innerHTML = '<span id="st-ver"></span>'; $('st-ver').textContent = `As it was ${whenText(st.version.at)}`; }
  else if (edit) {
    sub.innerHTML = `${st.share ? '<span id="st-by"></span> · ' : ''}<span id="st-save"></span>`;
    if (st.share) $('st-by').textContent = `${st.share.ownerName}’s`;
    $('st-save').textContent = stale ? 'Not saved: it changed somewhere else' : S.local ? 'Saved in this browser' : 'Saved';
  }
  else if (st.share) { sub.innerHTML = '<span id="st-by"></span>'; $('st-by').textContent = `${st.share.ownerName}’s · you can look`; }
  else { sub.innerHTML = `<span class="owner" data-owner="${esc(st.owner)}"><img alt="" hidden><span></span></span>`; fillOwners(sub); }
  syncTod();
  syncTools();
  // the ⋯ menu: Share and Versions for your own home on the web; Versions and a copy for one shared with you to edit
  const acts = $('st-actions'), more = [], cloud = !!(S.cloud && S.cloud.sharing && S.uid && !S.local);
  if (st.version) more.push('<button type="button" role="menuitem" id="st-copy2">Copy to my homes</button>');
  else if (edit && cloud && !st.share) more.push('<button type="button" role="menuitem" id="st-share">Share…</button>', '<button type="button" role="menuitem" id="st-vers">Versions</button>');
  else if (edit && st.share) more.push('<button type="button" role="menuitem" id="st-vers">Versions</button>', '<button type="button" role="menuitem" id="st-copy2">Copy to my homes</button>');
  if (edit && !st.share && !st.version && S.assets) more.push('<button type="button" role="menuitem" id="st-cover">Use this view as its picture</button>');
  if (edit && !st.version) {
    more.push('<button type="button" role="menuitem" id="st-look-new">New look…</button>');
    if (h.looks) more.push('<button type="button" role="menuitem" id="st-look-cmp">Compare looks</button>', '<button type="button" role="menuitem" id="st-look-ren">Rename this look…</button>', '<button type="button" role="menuitem" class="danger" id="st-look-del">Delete this look</button>');
  } else if (h.looks) more.push('<button type="button" role="menuitem" id="st-look-cmp">Compare looks</button>');
  if (S.downloads) more.push('<button type="button" role="menuitem" id="st-dl">Download</button>');
  more.push('<button type="button" role="menuitem" id="st-units">Units…</button>');
  if (S.cloud && S.cloud.feedback) more.push('<button type="button" role="menuitem" id="st-feedback">Send feedback…</button>');
  if (st.version) acts.innerHTML = moreMenu(more) + '<button type="button" class="btn small primary" id="st-restore"><span class="lbl-long">Restore this version</span><span class="lbl-short">Restore</span></button>';
  else if (edit && st.share) acts.innerHTML = UNDO_BTNS + moreMenu(more);          // only its owner publishes it
  else if (edit) {
    const canPub = !S.local && S.db;
    if (h.published && S.isAdmin) more.push('<button type="button" role="menuitem" id="st-feature">Feature on Explore…</button>');
    if (h.published) more.push('<button type="button" role="menuitem" id="st-unpub">Take out of Explore</button>');
    const pub = h.published ? 'Update in Explore' : 'Publish';
    acts.innerHTML = UNDO_BTNS + moreMenu(more) + `<button type="button" class="rbtn primary" id="st-pub" title="${canPub ? pub : 'Publishing needs Contributor access'}" ${canPub ? '' : 'disabled'}>${PUB_ARROW}<span class="vh">${pub}</span></button>`;
  } else {
    if (S.isAdmin && !st.share) more.push('<button type="button" role="menuitem" id="st-feature">Feature on Explore…</button>');
    if (S.isAdmin && st.owner !== S.uid && !st.share) more.push('<button type="button" role="menuitem" class="danger" id="st-remove">Remove from Explore</button>');
    acts.innerHTML = (st.share ? '' : saveBtn('home', st.owner, st.id, 'rbtn save-r')) + moreMenu(more) + '<button type="button" class="btn small primary" id="st-copy"><span class="lbl-long">Copy to my homes</span><span class="lbl-short">Copy</span></button>';
  }
  syncUndo();
  const tabs = !edit ? [['list', r ? 'In this room' : 'In this home']] : r ? [['room', 'Room'], ['list', 'Shopping']] : [['flat', 'Rooms'], ['list', 'Shopping']];
  if (!tabs.some(([k]) => k === st.tab)) st.tab = tabs[0][0];
  $('side-tabs').innerHTML = tabs.map(([k, n]) => `<button type="button" role="tab" data-tab="${k}" aria-selected="${st.tab === k}">${n}</button>`).join('');
  renderPane(); renderProps();
}
function syncTools() {
  const st = studio, r = st.room, edit = st.mode === 'edit', h = st.home;
  for (const b of $('st-tools').querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', b.dataset.tool === tool);
  $('st-hint').textContent = tool === 'measure' ? 'Tap a face, then a second one · drag to look around'
    : tool === 'paint' ? 'Tap walls or furniture to add them · tap again to take one off'
    : !r ? (edit && h.rooms.length > 1 ? 'Tap a room to work on it on its own · in Plan view, drag rooms to arrange them' : 'Tap a room to see it on its own · drag to look around')
    : edit ? 'Drag furniture, windows and doors to move them · tap a wall to change its finish · drag empty space to look around' : 'Drag to look around · tap a piece of furniture to see what it is';
}
/* Measure and Paint are toggles: tapping the one that's on goes back to selecting (as does its panel's ×). */
$('st-tools').addEventListener('click', (e) => { const b = e.target.closest('[data-tool]'); if (b && studio) useTool(tool === b.dataset.tool ? 'select' : b.dataset.tool); });
function useTool(t) {
  studio.measure = [];                // before setTool: it clears the selection, which redraws the panel
  if (!studio.paint) studio.paint = { surfaces: [], coats: 2, coverage: 10, tinL: 4 };
  setTool(t);
  syncTools(); renderProps(); syncWallMark();
  if (t !== 'select' && isSheet() && sheet !== 'low') sheetTo('low');      // the room free to tap; the sheet's line keeps the result
}
$('side-tabs').addEventListener('click', (e) => {     // the Room tab, tapped again, goes back up to the tree
  const b = e.target.closest('[data-tab]'); if (!b) return;
  if (b.dataset.tab === 'room' && studio.tab === 'room') studio.node = null;
  studio.tab = b.dataset.tab; renderStudio();
});
/* Undo and redo: actions, so two buttons, together in one chip at the top right while you edit (UI_CONTROLS.md). */
const UNDO_BTNS = `<div class="chipbox undo" role="group" aria-label="Undo and redo"><button type="button" class="ibtn" id="st-undo" aria-label="Undo" title="Undo" disabled>${icon('undo-2', 20)}</button><button type="button" class="ibtn" id="st-redo" aria-label="Redo" title="Redo" disabled>${icon('redo-2', 20)}</button></div>`;
$('st-actions').addEventListener('click', async (e) => {
  const b = e.target.closest('button'); if (!b) return;
  const st = studio;
  if (b.id === 'st-undo' || b.id === 'st-redo') { histStep(b.id === 'st-undo'); return; }
  if (b.id === 'st-more') { stMenu($('st-menu').hidden); return; }
  if (b.closest('#st-menu') && b.id !== 'st-remove' && b.id !== 'st-look-del') stMenu(false);      // these ask again, so the menu stays open
  if (b.id === 'st-look-new') { lookNameDialog(null); return; }
  if (b.id === 'st-look-ren') { lookNameDialog(st.home.looks.find(l => l.id === st.home.look)); return; }
  if (b.id === 'st-look-cmp') { compareLooks(); return; }
  if (b.id === 'st-units') { unitsDialog(); return; }
  if (b.id === 'st-feedback') { feedbackDialog(); return; }
  if (b.id === 'st-look-del') {
    if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Click again to delete it'; return; }
    stMenu(false);
    const h = st.home, gone = h.looks.find(l => l.id === h.look);
    dropLook(h, h.look); lookChanged();
    toast(h.looks ? `Deleted the look ${gone.name}.` : `Deleted the look ${gone.name}. The home has one look again.`);
    return;
  }
  if (b.id === 'st-pub') {
    b.disabled = true; if ($('st-save')) $('st-save').textContent = 'Publishing…';
    selectItem(null);
    try {
      const picked = !!st.home.coverPicked;
      await publish(st.id, st.home, picked ? null : await captureCover());
      track('publish', { content_type: 'home', rooms: st.home.rooms.length });
      const lk = st.home.looks && st.home.looks.find(l => l.id === st.home.look);        // one look goes to Explore: the one you're in
      toast(`${lk ? `Published as the look ${lk.name}; the others stay with you.` : 'Published.'} ${picked ? 'It’s in Explore with the picture you chose.' : 'It’s in Explore with a picture of this view.'}`);
    }
    catch (er) { toast('Couldn’t publish. Check your access and try again.'); }
    if (studio === st) renderStudio();
  }
  if (b.id === 'st-cover') {             // this view, as the home's picture: in My homes now, in Explore from its next publish
    selectItem(null);
    try {
      const up = await S.assets.upload(await captureCover(), { type: 'image/jpeg' });
      if (studio !== st || st.mode !== 'edit') return;
      st.home.cover = up.id; st.home.coverPicked = true; changed();
      toast(st.home.published ? 'This view is its picture now. Update it in Explore to show it there too.' : 'This view is its picture now, in My homes and when you publish it.');
    } catch (er) { toast('Couldn’t keep the picture. Try again.'); }
    return;
  }
  if (b.id === 'st-dl') { flushSave(); exportHome(st.home); return; }
  if (b.id === 'st-unpub') { try { await unpublish(st.id); toast('Taken out of Explore. It’s still in My rooms.'); } catch (er) { toast('Couldn’t unpublish. Try again.'); } if (studio === st) renderStudio(); }
  if (b.id === 'st-copy' || b.id === 'st-copy2') {          // someone's published home, one shared with you, or a version
    if (st.mode === 'edit') flushSave();
    const id = newId('r'), copy = cleanHome(JSON.parse(JSON.stringify(st.home)));
    copy.name = ('Copy of ' + st.home.name).slice(0, 60); copy.published = false; copy.cover = null; delete copy.coverPicked; unlinkPieces(copy); copy.recent = [];
    copy.from = { owner: st.owner || S.uid, id: st.id, name: st.home.name };
    await saveDraft(id, copy); toast('Copied to My homes. Change the sizes to match yours.'); openEditor(id);
  }
  if (b.id === 'st-share') { shareDialog(st); return; }
  if (b.id === 'st-feature') { featureDialog({ kind: 'home', owner: st.owner || S.uid, id: st.id, name: st.home.name }); return; }
  if (b.id === 'st-vers') { versionsDialog(st); return; }
  if (b.id === 'st-restore') { b.disabled = true; restoreVersion(st.version.back, st.version.at); return; }
  if (b.id === 'st-remove') {
    if (b.dataset.armed !== '1') { b.dataset.armed = '1'; b.textContent = 'Click again to remove'; return; }
    try { await unpublish(st.id, st.owner); toast('Removed from Explore.'); closeStudio(); } catch (er) { toast('Couldn’t remove it.'); }
  }
});

/* ---------- Looks (app-data.js): the home's menu of looks, making, renaming and deleting one, and comparing them ---------- */
/* After the look changes (another opened, a new one, one deleted): the room is drawn again, the panel goes back to the room (a
   moulding or a piece open there belonged to the other look), undo starts again (its steps were the other look's) and the home is
   saved. A home only looked at (shared to look at, a version) changes here only. */
function lookChanged() {
  const st = studio; if (!st) return;
  selectItem(null); st.node = null;
  if (st.mode === 'edit') changed(true); else buildRoom();
  histReset();
  renderStudio();
}
function useLook(id) { if (studio && switchLook(studio.home, id)) lookChanged(); }
$('st-look').addEventListener('change', (e) => useLook(e.target.value));
/* Naming a look: a new one (a copy of the look open, which it then opens), or the one open. */
function lookNameDialog(l) {
  const h = studio.home, fresh = !l;
  if (fresh && h.looks && h.looks.length >= MAX_LOOKS) { toast(`A home can have ${MAX_LOOKS} looks. Delete one to make another.`); return; }
  openDialog(`<form class="dlg-form"><div class="dlg-h"><h2 id="dlg-title">${fresh ? 'New look' : 'Rename the look'}</h2><button type="button" class="btn small" data-close>Cancel</button></div>
    ${fresh ? '<p class="note" style="margin:0">A copy of the look you’re in, to change its paint, wallpaper, mouldings, floor and furniture. The rooms’ sizes, windows and doors stay the same in every look.</p>' : ''}
    <label class="field" for="lk-name"><span>Name</span><span class="in"><input id="lk-name" maxlength="40" placeholder="Warm oak"></span></label>
    <div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn primary">${fresh ? 'Make the look' : 'Rename'}</button></div></form>`, null,
  () => {
    const name = $('lk-name').value.trim().slice(0, 40);
    if (!name) { $('lk-name').focus(); return; }
    closeDialog();
    if (!studio || studio.home !== h) return;
    if (fresh) { if (addLook(h, name)) { lookChanged(); toast(`You’re in ${name}, a copy to change. The menu beside the name switches looks.`); } }
    else { l.name = name; changed(); renderStudio(); }
  });
  $('lk-name').value = fresh ? `Look ${(h.looks ? h.looks.length : 1) + 1}` : l.name;
  $('lk-name').select();
}
/* Compare looks: the same view of the home in each look (drawn in turn behind the dialog, then the look you're in again), what
   each costs at the shops' listed prices, how much more or less than the one you're in, and Work on this look. */
let cmpUrls = [];
async function compareLooks() {
  const st = studio, h = st && st.home; if (!h || !h.looks) return;
  if (st.mode === 'edit') flushSave();
  selectItem(null);
  for (const u of cmpUrls) URL.revokeObjectURL(u);
  cmpUrls = [];
  const looks = h.looks.slice(), cost = looks.map(l => { const s = shopping(lookHome(h, l.id)); return { total: s.total, pieces: s.groups.reduce((t, g) => t + g.n, 0), unpriced: s.missing + s.onSite }; });
  const here = cost[Math.max(0, looks.findIndex(l => l.id === h.look))];
  const diff = (d) => (Math.abs(d) < 0.5 ? '<span>Costs the same</span>' : `<span class="${d > 0 ? 'more' : 'less'}">${euro(Math.abs(d))} ${d > 0 ? 'more' : 'less'}</span>`);
  const box = openDialog(`<div class="cmp"><div class="dlg-h"><h2 id="dlg-title">Compare looks</h2><button type="button" class="btn small" data-close>Close</button></div>
    <p class="note" style="margin:0">The same view of the home in each look, and what each costs at the shops’ listed prices.</p>
    <div class="cmp-row">${looks.map((l, i) => { const on = l.id === h.look; return `<article class="card cmp-card${on ? ' on' : ''}">
      <div class="pic"><span class="plan">${icon('layout-grid', 32, 1.5)}</span></div>
      <div class="body"><b class="t" data-cn></b>
        <div class="meta"><span class="price">${euro(cost[i].total)}</span><span>${cost[i].pieces} piece${cost[i].pieces === 1 ? '' : 's'}</span></div>
        <div class="meta">${on ? '<span class="pill live">The look you’re in</span>' : diff(cost[i].total - here.total)}</div>
        ${on ? '' : `<div class="row"><button type="button" class="btn small" data-cmp-use="${esc(l.id)}">Work on this look</button></div>`}
      </div></article>`; }).join('')}</div>
    ${cost.some(c => c.unpriced) ? '<p class="note">Totals leave out what has no listed price, or shows it only on the shop’s site.</p>' : ''}</div>`,
  (e) => { const b = e.target.closest('[data-cmp-use]'); if (b) { closeDialog(); useLook(b.dataset.cmpUse); } }, null, { full: true });
  box.querySelectorAll('[data-cn]').forEach((b, i) => { b.textContent = looks[i].name; });
  box.style.width = 'min(1100px, 100%)';
  const pics = [...box.querySelectorAll('.cmp-card .pic')], open = () => pics[0].isConnected && !$('dlg').hidden;
  await lookPictures(h, looks.map(l => l.id), (i, url) => { cmpUrls.push(url); if (pics[i].isConnected) pics[i].insertAdjacentHTML('beforeend', `<img alt="" src="${url}">`); }, open);
}
/* Each look's picture of the view on screen: the engine draws the home as that look has it (HOME), once the pictures it uses have
   loaded, then the look you're in again. alive(): stop when the dialog closes. The room can't be touched meanwhile. */
async function lookPictures(h, ids, each, alive) {
  const keep = HOME, stage = $('stage');
  stage.style.pointerEvents = 'none';
  try {
    for (const [i, id] of ids.entries()) {
      if (!alive()) break;
      HOME = id === h.look ? keep : lookHome(h, id);
      buildRoom(); await texturesSettled(1500);
      if (!alive()) break;
      each(i, URL.createObjectURL(await captureCover()));
    }
  } finally { HOME = keep; buildRoom(); showSelection(); stage.style.pointerEvents = ''; }
}
$('pane').addEventListener('click', (e) => { if (e.target.closest('[data-look-cmp]')) compareLooks(); });

/* ---------- Sharing and versions (on the web, signed in: S.cloud.sharing) ---------- */
const whenText = (t) => new Date(t).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const dateText = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
/* Sharing one of your homes. Invite someone: a link that works once, for 7 days, to look at the home or to change it too. Then who
   has access (what each can do, or remove them) and the invites not used yet (cancel one and its link opens nothing). Only the owner
   shares; publishing is something else (a copy in Explore for everyone). */
function shareDialog(st) {
  const sh = S.cloud.sharing, id = st.id;
  let role = 'view', armed = null;
  flushSave();
  const WHAT = { view: 'They can walk around it, see what’s in it and what it costs, and copy it to their own homes.',
    edit: 'They can also change it, and look at and restore its versions. Only you can share it, publish it or delete it.' };
  const box = openDialog(`<div class="dlg-h"><h2 id="dlg-title">Share this home</h2><button type="button" class="btn small" data-close>Close</button></div>
    <p class="note">Only the people you invite can open it, for as long as you let them. Publishing is something else: it puts a copy in Explore for everyone.</p>
    <section class="psec"><h3 class="sec-h" id="sh-h">Invite someone</h3>
      <div class="chips" role="group" aria-labelledby="sh-h"><button type="button" class="chip" data-role="view">Can look</button><button type="button" class="chip" data-role="edit">Can edit</button></div>
      <p class="note" id="sh-what"></p>
      <div><button type="button" class="btn primary" data-invite>Create an invite link</button></div>
      <div class="stack" id="sh-link"></div></section>
    <section class="psec"><h3 class="sec-h">People with access</h3><div class="list" id="sh-people"><p class="note">Loading…</p></div></section>
    <section class="psec" id="sh-wait" hidden><h3 class="sec-h">Invites not used yet</h3><div class="list" id="sh-invites"></div></section>`,
  async (e) => {
    const c = e.target.closest('[data-role]'); if (c) { role = c.dataset.role; sync(); return; }
    const inv = e.target.closest('[data-invite]');
    if (inv) {
      inv.disabled = true;
      try { const r = await sh.invite(id, role); showLink(`${location.origin}${location.pathname}#join=${r.token}`, r.role, r.expiresAt); load(); }
      catch (er) { toast(er && er.status === 409 ? 'Too many invites are waiting: cancel some first.' : 'Couldn’t make an invite just now. Try again.'); }
      inv.disabled = false; return;
    }
    if (e.target.closest('[data-copy]')) {
      const i = box.querySelector('#sh-url');
      try { await navigator.clipboard.writeText(i.value); toast('Link copied. Send it to one person: it works once.'); } catch (er) { i.focus(); i.select(); toast('Select the link and copy it.'); }
      return;
    }
    if (e.target.closest('[data-send]')) { try { await navigator.share({ title: st.home.name, url: box.querySelector('#sh-url').value }); } catch (er) {} return; }
    const rm = e.target.closest('[data-remove]');
    if (rm) {                             // asks again, like Delete
      if (armed !== rm.dataset.remove) { armed = rm.dataset.remove; rm.textContent = 'Click again to remove'; return; }
      armed = null;
      try { await sh.remove(id, rm.dataset.remove); toast('Removed: they can’t open it any more.'); } catch (er) { toast('Couldn’t remove them just now.'); }
      load(); return;
    }
    const cx = e.target.closest('[data-cancel]');
    if (cx) { try { await sh.cancel(id, cx.dataset.cancel); toast('Cancelled: that link opens nothing now.'); } catch (er) { toast('Couldn’t cancel it just now.'); } load(); }
  });
  box.onchange = async (e) => {
    const s = e.target.closest('select[data-member]'); if (!s) return;
    try { await sh.setRole(id, s.dataset.member, s.value); toast(s.value === 'edit' ? 'They can edit it now.' : 'They can look at it now, not change it.'); }
    catch (er) { toast('Couldn’t change that just now.'); load(); }
  };
  box.style.width = 'min(560px, 100%)';
  const sync = () => {
    for (const b of box.querySelectorAll('[data-role]')) b.setAttribute('aria-pressed', b.dataset.role === role);
    box.querySelector('#sh-what').textContent = WHAT[role];
  };
  const showLink = (url, r, until) => {
    box.querySelector('#sh-link').innerHTML = `<label class="field" for="sh-url"><span>Invite link, to ${r === 'edit' ? 'edit' : 'look'}</span><span class="in"><input id="sh-url" readonly></span></label>
      <div class="addrow"><button type="button" class="btn small" data-copy>Copy</button>${navigator.share ? '<button type="button" class="btn small" data-send>Send…</button>' : ''}</div>
      <p class="note">It works once, until ${esc(dateText(until))}: whoever opens it first signs in and gets in. Make one link for each person.</p>`;
    const i = box.querySelector('#sh-url'); i.value = url; i.onfocus = () => i.select();
  };
  const load = async () => {
    let a = null; try { a = await sh.access(id); } catch (er) {}
    const ppl = box.querySelector('#sh-people'), wait = box.querySelector('#sh-wait'), list = box.querySelector('#sh-invites');
    if (!ppl) return;                    // closed meanwhile
    if (!a) { ppl.innerHTML = '<p class="note">Couldn’t load who has access. Close this and try again.</p>'; return; }
    const ms = a.members || [], ivs = a.invites || [];
    ppl.innerHTML = '<div class="lrow" style="cursor:default"><span class="tx"><b>You</b><small>Owner</small></span></div>'
      + ms.map(m => `<div class="lrow" style="cursor:default"><span class="tx"><b data-n></b><small>Since ${esc(dateText(m.addedAt))}</small></span>
        <span class="in" style="flex:none"><select data-member="${esc(m.member)}"><option value="view" ${m.role === 'view' ? 'selected' : ''}>Can look</option><option value="edit" ${m.role === 'edit' ? 'selected' : ''}>Can edit</option></select></span>
        <button type="button" class="btn small danger" data-remove="${esc(m.member)}">Remove</button></div>`).join('');
    [...ppl.querySelectorAll('[data-n]')].forEach((b, i) => { b.textContent = str(ms[i].name, 60) || 'Someone'; });
    [...ppl.querySelectorAll('select')].forEach((s, i) => s.setAttribute('aria-label', `What ${str(ms[i].name, 60) || 'they'} can do`));
    wait.hidden = !ivs.length;
    list.innerHTML = ivs.map(x => `<div class="lrow" style="cursor:default"><span class="tx"><b>To ${x.role === 'edit' ? 'edit' : 'look'}</b><small>Works until ${esc(dateText(x.expiresAt))}</small></span><button type="button" class="btn small" data-cancel="${esc(x.invite)}">Cancel</button></div>`).join('');
  };
  sync(); load();
}
/* A home's versions, newest first, for its owner and the people who can edit it: look at one, or restore it (the home as it is now
   is kept as a version first, so a restore can be undone). */
async function versionsDialog(st) {
  const owner = st.share ? st.share.owner : S.uid;
  flushSave();
  const box = openDialog(`<div class="dlg-h"><h2 id="dlg-title">Versions</h2><button type="button" class="btn small" data-close>Close</button></div>
    <p class="note">Kobo keeps this home as it was before each sitting of changes (at most one every 15 minutes), before a restore, and before a save that replaced someone else’s. Each is kept for 30 days.</p>
    <div class="list" id="ver-list"><p class="note">Loading…</p></div>`,
  (e) => {
    const look = e.target.closest('[data-look]'), back = e.target.closest('[data-restore]');
    if (look) lookAtVersion(st, look.dataset.look);
    if (back) { back.disabled = true; restoreVersion(st, back.dataset.restore); }
  });
  box.style.width = 'min(560px, 100%)';
  let list = null; try { list = await S.cloud.sharing.versions(owner, st.id); } catch (er) {}
  const el = box.querySelector('#ver-list'); if (!el) return;          // closed meanwhile
  if (!list) { el.innerHTML = '<p class="note">Couldn’t load the versions. Close this and try again.</p>'; return; }
  if (!list.length) { el.innerHTML = '<p class="note">None yet. The first is kept when someone starts changing it.</p>'; return; }
  el.innerHTML = list.map(v => `<div class="lrow" style="cursor:default"><span class="tx"><b>${esc(whenText(v.at))}</b><small data-by></small></span>
    <button type="button" class="btn small" data-look="${num(v.at, 0, 1e14, 0)}">Look</button><button type="button" class="btn small" data-restore="${num(v.at, 0, 1e14, 0)}">Restore</button></div>`).join('');
  [...el.querySelectorAll('[data-by]')].forEach((s, i) => { const n = str(list[i].byName, 60); s.textContent = n ? `Saved by ${n}` : ''; });
}
/* A version, read-only in the studio: back (the top bar's arrow) returns to the home; Restore makes it the home. */
async function lookAtVersion(st, at) {
  const owner = st.share ? st.share.owner : S.uid;
  let v = null; try { v = await S.cloud.sharing.version(owner, st.id, at); } catch (e) { toast(e && e.status === 404 ? 'That version has expired.' : 'Couldn’t open it. Try again.'); return; }
  if (!v || !v.doc) return;
  closeDialog();
  openStudio({ mode: 'view', id: st.id, owner, home: cleanHome(v.doc), tab: 'list', version: { at: num(+at, 0, 1e14, 0), back: st } });
}
async function restoreVersion(st, at) {
  const owner = st.share ? st.share.owner : S.uid;
  try {
    const r = await S.cloud.sharing.restore(owner, st.id, at);
    if (!r.doc) throw {};
    const roomId = st.room && st.room.id;
    closeDialog();
    if (st.share) {
      st.home = cleanHome(r.doc); st.rev = num(r.rev, 0, 1e12, 0); st.conflict = null; st.focus = roomId;
      const e = S.shared.get(`${owner}/${st.id}`); if (e) { e.home = st.home; e.rev = st.rev; }
      openStudio(st);
    } else { conflicted.delete(st.id); S.drafts.set(st.id, cleanHome(r.doc)); openEditor(st.id, roomId); }     // the runtime has its revision
    toast('Restored. The home as it was before is in Versions too.');
  } catch (e) {
    toast(e && e.code === 'conflict' ? 'Someone saved it just now. Open Versions again to restore.' : e && e.status === 404 ? 'That version has expired.' : 'Couldn’t restore it. Try again.');
    if (studio && studio.version && $('st-restore')) $('st-restore').disabled = false;
  }
}

/* ---------- Side panel ---------- */
let fills = [];          // untrusted names, set as text after the pane's HTML is in place
function renderPane() {
  if (!studio) return;
  const p = $('pane'), keep = p.scrollTop;
  fills = [];
  if (studio.room) { ctx(studio.room); setNode(studio.node); }
  p.innerHTML = studio.tab === 'flat' ? flatPane() : studio.tab === 'room' ? (studio.node ? nodePage() : roomTree()) : listPane();
  for (const el of p.querySelectorAll('[data-fill]')) el.textContent = fills[+el.dataset.fill] || '';
  p.scrollTop = keep;
  if (studio.tab === 'list') fillListNames();
  syncWallMark();
  renderPeek();
}
/* Tint the wall (or the part of it) whose page is open: a wall, one of its parts, its rail, or a window on it; or just the moulding
   whose page it is. Nothing on the tree, the other pages, or with Measure or Paint on. */
function syncWallMark() {
  const st = studio, r = st && st.room, k = st && st.node ? st.node.split(':')[0] : '';
  if (!r || st.mode !== 'edit' || st.tab !== 'room' || !['wall', 'part', 'frame', 'rail', 'op'].includes(k) || tool !== 'select') { showWall(null); return; }
  const fr = curFrame();
  if (fr) { showWall({ r, wid: fr.wall, z0: fr.v, z1: fr.v + fr.h, u0: fr.u, u1: fr.u + fr.w }); return; }
  const cfg = r.walls[st.wall], sp = Math.min(cfg.split, r.h);
  const [z0, z1] = k === 'part' && cfg.layout === 'split' ? (st.part === 'hi' ? [sp, r.h] : [0, sp]) : [0, r.h];
  showWall({ r, wid: st.wall, z0, z1 });
}
const numField = (label, act, val, extra = '', unit = 'cm', attrs = '') => `<label class="field"><span>${label}</span><span class="in"><input type="number" inputmode="decimal" data-act="${act}" ${extra} value="${val}" ${attrs}><span class="u">${unit}</span></span></label>`;
/* A length's input: a number of cm, or in imperial text in inches or feet and inches (readLen). attrs are its own; min, max and step
   count only for cm. style as for uLen. */
const lenIn = (attrs, m, style) => (imperial()
  ? `<input type="text" inputmode="text" autocomplete="off" spellcheck="false" ${attrs.replace(/\s(min|max|step)="[^"]*"/g, '')} value="${esc(uLen(m, style))}" title="${LEN_HINT}">`
  : `<input type="number" inputmode="decimal" ${attrs} value="${cm(m)}"><span class="u">cm</span>`);
const lenField = (label, act, m, extra = '', attrs = '', style) => `<label class="field"><span>${label}</span><span class="in">${lenIn(` data-act="${act}" ${extra} ${attrs}`, m, style)}</span></label>`;
const LEN_HINT = 'Type it in inches, or in feet and inches: 141, 11′ 9″ or 11 ft 9 in.';
/* A page of the panel in parts: each with a line above it and its name in ink, so the page reads as sections rather than one long
   column of fields with grey labels. title '': the line alone (a closing row of buttons). An empty body leaves nothing. */
const psec = (title, body) => (body && body.trim() ? `<section class="psec">${title ? `<h4 class="sec-h">${title}</h4>` : ''}${body}</section>` : '');
let armedRoom = null;
function flatPane() {
  const h = studio.home;
  return `<label class="field"><span>Home name</span><span class="in"><input data-act="hname" maxlength="60" value="${esc(h.name)}"></span></label>
    <div class="sec-h">Rooms · ${h.rooms.length} · ${uArea(homeArea(h), 0)}</div>
    <div class="list">${h.rooms.map(r => `<button type="button" class="lrow" data-act="focus" data-id="${esc(r.id)}"><span class="thumb" style="display:grid;place-items:center;font-size:10px;font-weight:800;color:var(--muted);line-height:1.1;text-align:center">${uAreaNum(r.w * r.l, 0)}<br>${uAreaUnit()}</span>
      <span class="tx"><b data-fill="${fills.push(r.name) - 1}"></b><small class="num">${lockMark(r.lockMeasures)}${sizeText(r)} · ${pieceCount(r)} piece${pieceCount(r) === 1 ? '' : 's'}</small></span></button>`).join('')}</div>
    <button type="button" class="btn primary" data-act="addroom">Add a room</button>
    <p class="note">Tap a room, here or in the 3D view, to work on it on its own. In Plan view, drag rooms to arrange them: they snap together with a ${uLen(0.1)} wall between, and doors cut through both sides.</p>`;
}
/* Where a duplicated room goes in the home's plan. placeBeside(o, r, side) sets r.x and r.z so r sits against
   that side of o with a 10 cm wall between; homeBox(home) and each room's x, z, w, l (centre and size) describe the plan.
   TODO: this always puts the copy on the original's right, so in a flat it can land on top of another room.
   Pick a free spot instead: for example, try the sides in turn and keep the first one where the copy overlaps no room,
   or fall back to the far edge of the whole home. */
function placeCopy(home, src, copy) {
  placeBeside(src, copy, 'right');
}
/* "Kids' room" → "Kids' room (copy)", then "(copy 2)", "(copy 3)"…, skipping names in use; never "(copy) (copy)". */
function copyName(name, taken) {
  const base = name.replace(/ \(copy(?: \d+)?\)$/, '').slice(0, 49);
  for (let n = 1; ; n++) { const c = `${base} (copy${n > 1 ? ' ' + n : ''})`; if (!taken.includes(c)) return c; }
}
function addRoomDialog() {
  const h = studio.home, last = h.rooms[h.rooms.length - 1];
  const box = openDialog(`<form id="ar" class="dlg-form">
    <div class="dlg-h"><h2 id="dlg-title">Add a room</h2><button type="button" class="btn small" data-close>Close</button></div>
    <label class="field" for="ar-name"><span>Name</span><span class="in"><input id="ar-name" maxlength="60" value="Bedroom" required></span></label>
    <div class="fields">
      <label class="field" for="ar-w"><span>Width</span><span class="in">${lenIn('id="ar-w" min="100" max="1500" step="1" required', 3)}</span></label>
      <label class="field" for="ar-l"><span>Length</span><span class="in">${lenIn('id="ar-l" min="100" max="1500" step="1" required', 3.5)}</span></label>
      <label class="field" for="ar-h"><span>Ceiling</span><span class="in">${lenIn('id="ar-h" min="200" max="500" step="1" required', last.h)}</span></label>
    </div>
    <p class="note" id="ar-note"${imperial() ? '' : ' hidden'}>${imperial() ? LEN_HINT : ''}</p>
    <div class="fields two">
      <label class="field" for="ar-next"><span>Next to</span><span class="in"><select id="ar-next">${h.rooms.map((r, i) => `<option value="${i}" ${r === last ? 'selected' : ''}></option>`).join('')}</select></span></label>
      <label class="field" for="ar-side"><span>On its</span><span class="in"><select id="ar-side"><option value="right">right side</option><option value="left">left side</option><option value="back">back side</option><option value="front">front side</option></select></span></label>
    </div>
    <label class="check" for="ar-door"><input type="checkbox" id="ar-door" checked><span>Put a door between them</span></label>
    <div style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" data-close>Cancel</button><button type="submit" class="btn primary">Add room</button></div></form>`,
  null, () => {
    const w = readLen($('ar-w').value), l = readLen($('ar-l').value), hh = readLen($('ar-h').value);
    if (!(w >= 1 && w <= 15 && l >= 1 && l <= 15 && hh >= 2 && hh <= 5)) { $('ar-note').hidden = false; $('ar-note').textContent = `Walls are ${uLen(1)} to ${uLen(15)} long, and ceilings ${uLen(2)} to ${uLen(5)} high.${imperial() ? ' ' + LEN_HINT : ''}`; return; }
    const o = h.rooms[+$('ar-next').value], side = $('ar-side').value;
    const r = cleanRoom({ name: $('ar-name').value.trim() || 'Room', w, l, h: hh, floor: o.floor, flooring: o.flooring });
    placeBeside(o, r, side);
    if ($('ar-door').checked) { const d = doorBetween(o, r, side); if (d) r.openings.push(d); }
    h.rooms.push(r);
    closeDialog(); changed(true); resetView(); focusRoom(r.id);
    toast(`${r.name} added. Arrange rooms by dragging them in Plan view.`);
  });
  [...box.querySelectorAll('#ar-next option')].forEach((op, i) => { op.textContent = h.rooms[i].name; });
}
/* ---------- The room as a tree ---------- */
/* The Room tab shows the room as a tree: the room, its floor, its four walls with what's on each (windows, doors, radiators,
   mouldings, the rail, the two parts of a split wall) and its furniture. Each line opens its own page (studio.node):
   'room', 'floor', 'furniture', 'wall:<wid>', 'part:<wid>:<hi|lo>', 'frame:<id>' (a moulding), 'rail:<wid>', 'op:<id>'; null is the tree.
   Wall pages (and a moulding's) set studio.wall and studio.part, which the wall editors and their events read (zoneOf). Furniture opens its own
   floating panel, as when it's tapped in the room. */
const PART_NAMES = { hi: 'Top part', lo: 'Bottom part' };
const GLYPHS = {
  room: '<path d="M3 21V9.5L12 3l9 6.5V21z"/><path d="M9 21v-6h6v6"/>',
  window: '<rect x="5" y="4" width="14" height="16" rx="1"/><path d="M12 4v16M5 12h14"/>',
  door: '<path d="M6 21V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17M3 21h18"/><circle cx="14.5" cy="12" r=".8" fill="currentColor"/>',
  radiator: '<path d="M6 6v12M10 6v12M14 6v12M18 6v12M4 18h16"/>',
  frames: '<rect x="4" y="4" width="7" height="16" rx="1"/><rect x="13" y="4" width="7" height="16" rx="1"/>',
  rail: '<path d="M3 11h18M3 14h18M3 5v15M21 5v15"/>',
  furniture: '<path d="M5 12V9a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3"/><path d="M3 12h18v5H3zM5 17v2M19 17v2"/>',
};
const glyph = (k) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${GLYPHS[k]}</svg>`;
const CHEV = '<svg class="chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';
/* One line of the tree: a picture (a style, or a glyph), a name and a summary. Names come from storage: set as text. */
function tnode(node, pic, name, sub) {
  return `<button type="button" class="tnode" data-act="node" data-v="${esc(node)}"><span class="thumb" style="${pic.style || ''}">${pic.glyph ? glyph(pic.glyph) : ''}</span>
    <span class="tx"><b data-fill="${fills.push(name) - 1}"></b><small data-fill="${fills.push(sub) - 1}"></small></span>${CHEV}</button>`;
}
/* What a finish is, in a few words, and its colour or picture. */
function finishText(f) {
  if (f.type === 'image') return f.img ? `Wallpaper · ${f.img.name}` : 'Wallpaper, none chosen';
  if (f.type === 'pattern') return `Pattern · ${PATTERNS[f.pattern]}`;
  const what = f.type === 'panel' ? 'Panelling' : 'Paint', pre = PRESETS.find(([, c]) => c === String(f.color).toLowerCase());
  return `${what} · ${f.paint ? f.paint.name + (f.paint.mix && f.paint.code ? ' ' + f.paint.code : '') : pre ? pre[0] : f.color}`;
}
const finishPic = (f) => ({ style: f.type === 'image' && f.img ? `background-image:url(${blobSrc(f.img.src)})` : `background:${f.color}` });
/* ---------- Mouldings: objects on the walls, alone or linked (app-data.js, Mouldings) ---------- */
const curFrame = () => { const n = studio && studio.node; return n && n.startsWith('frame:') && studio.room ? studio.room.frames.find(f => f.id === n.slice(6)) || null : null; };
const partOf = (r, f) => (r.walls[f.wall].layout === 'split' && f.v + f.h / 2 > Math.min(r.walls[f.wall].split, r.h) ? 'hi' : 'lo');
/* The mouldings on a wall, or on one part of a split wall (key), left to right. */
function framesOn(r, wid, key) {
  const split = r.walls[wid].layout === 'split';
  return r.frames.filter(f => f.wall === wid && (!split || !key || partOf(r, f) === key)).sort((a, b) => a.u - b.u || a.v - b.v);
}
const linkCount = (f) => studio.home.rooms.reduce((t, r) => t + r.frames.filter(g => g.link === f.link).length, 0);
/* "Frame 2": its kind, and its place among the wall's mouldings from the left. */
const frameName = (f, r = studio.room) => `${FRAME_NAMES[f.style]} ${framesOn(r, f.wall).indexOf(f) + 1}`;
const frameSub = (f) => { const n = linkCount(f); return `${uDims(f.w, f.h)}${n > 1 ? ` · ${n} linked` : ''}`; };
const frameNodes = (r, wid, key) => framesOn(r, wid, key).map(f => tnode('frame:' + f.id, { glyph: 'frames' }, frameName(f, r), frameSub(f))).join('');
/* Its linked copies, in every room of the home, take its kind, size, moulding, colour and inside (their places stay their own). */
function syncLinked(f) {
  for (const r of studio.home.rooms) for (const g of r.frames) if (g !== f && g.link === f.link) copyLinked(f, g, r);
}
/* A copy of moulding f, linked to it or on its own, at the same height in the free stretch of its wall nearest to it: 10 cm clear of
   the other mouldings and the windows and doors at that height. With no room left on the wall it sits 10 cm off the original, to be
   dragged where it goes (fits: false). */
function copyFrame(r, f, linked) {
  const len = frameLen(r, f.wall), gap = 0.1, c = JSON.parse(JSON.stringify(f));
  c.id = newId('f'); if (!linked) c.link = newId('k');
  const at = (v0, v1) => v0 < f.v + f.h && v1 > f.v;
  const busy = [...r.frames.filter(g => g.wall === f.wall && at(g.v, g.v + g.h)).map(g => [g.u, g.u + g.w]),
    ...r.openings.filter(o => o.wall === f.wall && at(opV(o), opV(o) + o.h)).map(o => [o.off, o.off + o.w])];
  // the nearest free place starts at a wall's end or just clear of something on it (a millimetre's slack: the place of one just
  // removed, exactly its width and two gaps, still fits)
  let best = null;
  for (const u of [0, len - f.w, ...busy.flatMap(([a, b]) => [b + gap, a - gap - f.w])]) {
    if (u < -0.001 || u > len - f.w + 0.001 || !busy.every(([a, b]) => u + f.w + gap <= a + 0.001 || u >= b + gap - 0.001)) continue;
    if (best === null || Math.abs(u - f.u) < Math.abs(best - f.u)) best = clamp(u, 0, len - f.w);
  }
  const fits = best !== null;
  c.u = fits ? best : clamp(f.u + gap, 0, Math.max(0, len - f.w));
  r.frames.push(c);
  return { c, fits };
}
/* Every finish in a room: its walls' and the insides of its mouldings. */
const roomFinishes = (r) => [...WALL_IDS.flatMap(wid => [r.walls[wid].lo.f, r.walls[wid].hi.f]), ...r.frames.map(f => f.inner).filter(Boolean)];
const railText = (cfg) => (RAIL_STYLES.find(([k]) => k === cfg.railStyle) || ['', 'Rail'])[1] + (cfg.railStyle === 'straight' && cfg.railM ? ` · ${cfg.railM.name}` : '');
const opText = (o) => `${uDims(o.w, o.h)}, ${uLen(o.off)} from the left`;
/* A wall's finish: once when both parts of a split wall have the same one. */
function wallText(cfg) {
  if (cfg.layout !== 'split') return finishText(cfg.lo.f);
  const hi = finishText(cfg.hi.f), lo = finishText(cfg.lo.f);
  return hi === lo ? hi : `${hi}, over ${lo.toLowerCase()}`;
}
/* A page's gist, as its line in the tree says it (the sheet's line shows it when the sheet rests low). */
function nodeSummary(n) {
  const [k, a, b] = n.split(':'), r = studio.room, cfg = r.walls[a];
  if (k === 'room') return `${sizeText(r)} · ${uLen(r.h)} high`;
  if (k === 'floor') return r.flooring ? r.flooring.name : FLOORS[r.floor][0];
  if (k === 'furniture') return pieceCount(r) ? `${pieceCount(r)} piece${pieceCount(r) === 1 ? '' : 's'}` : 'None yet';
  if (k === 'op') { const o = r.openings.find(x => x.id === a); return o ? opText(o) : ''; }
  if (k === 'wall') return cfg ? wallText(cfg) : '';
  if (k === 'frame') { const f = curFrame(); return f ? frameSub(f) : ''; }
  if (!cfg) return '';
  if (k === 'part') return cfg[b] ? finishText(cfg[b].f) : '';
  if (k === 'rail') return railText(cfg);
  return '';
}
/* What hangs on a wall, as lines of the tree: its windows, doors and radiators, then its parts and their mouldings (each its own
   line), then the rail. */
function wallKids(r, wid) {
  const cfg = r.walls[wid], split = cfg.layout === 'split', out = [];
  for (const o of r.openings.filter(x => x.wall === wid)) out.push(tnode('op:' + o.id, { glyph: o.kind }, OP_KINDS[o.kind], opText(o)));
  if (split) for (const key of ['hi', 'lo']) {
    out.push(tnode(`part:${wid}:${key}`, finishPic(cfg[key].f), PART_NAMES[key], finishText(cfg[key].f)));
    const f = frameNodes(r, wid, key); if (f) out.push(`<div class="tgroup">${f}</div>`);
  } else out.push(frameNodes(r, wid));
  if (split && cfg.rail) out.push(tnode('rail:' + wid, { glyph: 'rail' }, 'Rail', railText(cfg)));
  return out.join('');
}
function roomTree() {
  const r = studio.room, fl = r.flooring, n = pieceCount(r);
  const walls = WALL_IDS.map(wid => {
    const cfg = r.walls[wid], split = cfg.layout === 'split', kids = wallKids(r, wid);
    return tnode('wall:' + wid, finishPic(cfg[split ? 'hi' : 'lo'].f), WALL_NAMES[wid], wallText(cfg)) + (kids ? `<div class="tgroup">${kids}</div>` : '');
  }).join('');
  const items = r.items.map(it => `<button type="button" class="tnode" data-act="sel" data-id="${esc(it.id)}" aria-pressed="${selId === it.id}">
      <span class="thumb" style="${it.p.photo ? `background-image:url(${assetSrc(it.p.photo)})` : `background:${it.p.color}`}"></span>
      <span class="tx"><b data-fill="${fills.push(it.p.name) - 1}"></b><small class="num">${lockMark(it.locked)}${uDims(it.p.w, it.p.d, it.p.h)}</small></span></button>`).join('');
  return `<div class="tree">
    ${tnode('room', { glyph: 'room' }, r.name, `${sizeText(r)} · ${uLen(r.h)} high${r.lockMeasures ? ' · measurements locked' : ''}`)}
    ${tnode('floor', { style: fl ? (fl.src ? `background-image:url(${blobSrc(fl.src)})` : `background:${fl.color}`) : `background-image:url(${floorPic(r.floor)})` }, 'Floor', fl ? fl.name : FLOORS[r.floor][0])}
    ${walls}
    ${tnode('furniture', { glyph: 'furniture' }, 'Furniture', n ? `${n} piece${n === 1 ? '' : 's'}` : 'None yet')}
    <div class="tgroup">${items}<button type="button" class="tadd" data-act="addfurn">+ Add furniture</button><button type="button" class="tadd" data-act="addspace">+ Find what fits a space</button></div></div>
    <p class="note">Tap a line to change it, or tap a wall or a piece of furniture in the room.</p>`;
}
/* The page a line opens: a way back, its name, its editor. */
function nodeParent(n) {
  const [k, a, b] = n.split(':'), r = studio.room;
  if (k === 'op') { const o = r.openings.find(x => x.id === a); return o ? 'wall:' + o.wall : null; }
  if (k === 'frame') { const f = r.frames.find(x => x.id === a); return f ? (r.walls[f.wall].layout === 'split' ? `part:${f.wall}:${partOf(r, f)}` : 'wall:' + f.wall) : null; }
  if (k === 'part' || k === 'rail') return 'wall:' + a;
  return null;
}
function nodeName(n) {
  const [k, a, b] = n.split(':'), r = studio.room;
  if (k === 'room') return 'Name and size';     // the crumb above it already says the room's name
  if (k === 'wall') return WALL_NAMES[a];
  if (k === 'part') return `${PART_NAMES[b]} of the ${WALL_NAMES[a].toLowerCase()}`;
  if (k === 'frame') { const f = r.frames.find(x => x.id === a); return f ? frameName(f) : ''; }
  if (k === 'op') { const o = r.openings.find(x => x.id === a); return o ? OP_KINDS[o.kind] : ''; }
  return { floor: 'Floor', furniture: 'Furniture', rail: 'Rail' }[k] || '';
}
/* A node that no longer exists (a window removed, a wall no longer split) falls back to the nearest one that does. */
function validNode(n) {
  if (!n) return null;
  const [k, a, b] = n.split(':'), r = studio.room;
  if (k === 'op') return r.openings.some(o => o.id === a) ? n : null;
  if (k === 'frame') return r.frames.some(f => f.id === a) ? n : null;
  if (!['part', 'rail', 'wall'].includes(k)) return n;
  if (!r.walls[a]) return null;
  const split = r.walls[a].layout === 'split';
  if (k === 'part') return split ? n : 'wall:' + a;
  if (k === 'rail') return split && r.walls[a].rail ? n : 'wall:' + a;
  return n;
}
function setNode(n) {
  const st = studio, r = st.room;
  n = r ? validNode(n) : null;
  st.node = n;
  if (!n) return;
  const [k, a, b] = n.split(':'), fr = k === 'frame' && r.frames.find(f => f.id === a);
  const wid = k === 'op' ? r.openings.find(o => o.id === a).wall : fr ? fr.wall : r.walls[a] ? a : null;
  if (wid) { st.wall = wid; st.part = r.walls[wid].layout !== 'split' ? 'lo' : fr ? partOf(r, fr) : b === 'hi' || b === 'lo' ? b : st.part || 'hi'; }
}
function goNode(n) { setNode(n); studio.tab = 'room'; renderPane(); $('pane').scrollTop = 0; }
function nodePage() {
  const n = studio.node, [k, a, b] = n.split(':'), par = nodeParent(n), r = studio.room;
  const sub = k === 'op' ? `On the ${WALL_NAMES[studio.wall].toLowerCase()}` : k === 'frame' ? `On the ${WALL_NAMES[studio.wall].toLowerCase()}${r.walls[studio.wall].layout === 'split' ? ', ' + PART_NAMES[studio.part].toLowerCase() : ''}`
    : k === 'wall' ? `${uLen(wallLen(a))} long` : k === 'rail' ? `Along the ${WALL_NAMES[a].toLowerCase()}, ${uLen(Math.min(r.walls[a].split, r.h))} up` : '';
  const body = k === 'room' ? roomEditor() : k === 'floor' ? floorNote(r) : k === 'furniture' ? furnitureEditor() : k === 'wall' ? wallEditor(a)
    : k === 'part' ? partEditor(a, b) : k === 'frame' ? frameEditor(a) : k === 'rail' ? railEditor(a) : opEditor(a);
  return `<div class="node-top"><button type="button" class="crumb" data-act="nodeback"><span aria-hidden="true">‹</span> <span data-fill="${fills.push(par ? nodeName(par) : r.name) - 1}"></span></button>
    <div class="node-row"><h3 class="node-h" data-fill="${fills.push(nodeName(n)) - 1}"></h3>${k === 'frame' ? frameHead(a) : ''}</div>${sub ? `<p class="note">${sub}</p>` : ''}</div>${body}`;
}
/* A frame moulding's page, at the top right: what its strips cost (for it and its linked copies, as How it's made counts them, when
   the shop's moulding has a price) and See how it's made. Other kinds of moulding aren't made from strips, so they have neither. */
function frameHead(id) {
  const f = studio.room.frames.find(x => x.id === id); if (!f || f.style !== 'mould') return '';
  const n = linkCount(f), total = frameKit(f, n, frameName(f)).cost.reduce((t, c) => t + c.amount, 0);
  return `<div class="head-act">${total > 0 ? `<span class="price">${euro(total)}${n > 1 ? ` <small>${n === 2 ? 'for both' : `for all ${n}`}</small>` : ''}</span>` : ''}<button type="button" class="btn small primary" data-act="khow">${icon('hammer', 15)}See how it’s made</button></div>`;
}
/* A room's name and size, and the lock on its measurements: locked, its size, its place in the home's plan and its windows, doors and
   radiators can't be dragged or changed (nor the room removed), so nothing measured moves by accident. Its finishes, mouldings
   and furniture stay free; each piece has a lock of its own. */
function roomEditor() {
  const r = studio.room, lk = !!r.lockMeasures, dis = lk ? 'disabled' : '';
  return `<label class="field"><span>Room name</span><span class="in"><input data-act="rname" maxlength="60" value="${esc(r.name)}"></span></label>
    <div class="fields">${lenField('Width', 'dim', r.w, 'data-k="w" min="100" max="1500" step="1"', dis)}${lenField('Length', 'dim', r.l, 'data-k="l" min="100" max="1500" step="1"', dis)}${lenField('Ceiling', 'dim', r.h, 'data-k="h" min="200" max="500" step="1"', dis)}</div>${imperial() && !dis ? `<p class="note">${LEN_HINT}</p>` : ''}
    <p class="note">Width runs along the back and front walls, length along the left and right walls. “From the left” is measured facing the wall.</p>
    ${lockBox('data-act="rlock"', lk, 'Lock the measurements')}
    <p class="note">${lk ? 'Locked: the room’s size, its place in the plan, and its windows, doors and radiators can’t be dragged or changed. Untick to change them.'
      : 'Once they match the real room, lock them, so nothing measured gets dragged or changed by accident: the room’s size, its place in the plan, and its windows, doors and radiators.'}</p>
    ${psec('This home', `<div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="btn small" data-act="addroom">Add another room</button><button type="button" class="btn small" data-act="rdup">Duplicate this room</button>${studio.home.rooms.length > 1 && !lk ? `<button type="button" class="btn small danger" data-act="rdel">${armedRoom === r.id ? 'Click again to remove this room' : 'Remove this room'}</button>` : ''}</div>`)}`;
}
function furnitureEditor() {
  const r = studio.room;
  return `<div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn primary" data-act="addfurn">Add furniture</button><button type="button" class="btn" data-act="addspace">Find what fits a space</button></div>
    <div class="list">${r.items.map(it => `<button type="button" class="lrow" data-act="sel" data-id="${esc(it.id)}" aria-pressed="${selId === it.id}">
      <span class="thumb" style="${it.p.photo ? `background-image:url(${assetSrc(it.p.photo)})` : `background-color:${it.p.color}`}"></span>
      <span class="tx"><b data-fill="${fills.push(it.p.name) - 1}"></b><small class="num">${lockMark(it.locked)}${uDims(it.p.w, it.p.d, it.p.h)}</small></span></button>`).join('') || '<p class="note">Nothing yet. Add a sofa, a bed or anything from a shop.</p>'}</div>
    ${r.items.length ? '<p class="note">Tap a piece to rotate, copy or remove it, or drag it in the room.</p>' : ''}`;
}
function opEditor(id) {
  const o = studio.room.openings.find(x => x.id === id), lk = !!studio.room.lockMeasures, dis = lk ? 'disabled' : '';
  return `<label class="field"><span>Wall</span><span class="in"><select data-act="op" data-id="${esc(o.id)}" data-k="wall" ${dis}>${WALL_IDS.map(w => `<option value="${w}" ${w === o.wall ? 'selected' : ''}>${WALL_NAMES[w]}</option>`).join('')}</select></span></label>
    <div class="fields two">
      ${lenField('From the left', 'op', o.off, `data-id="${esc(o.id)}" data-k="off" min="0" step="1"`, dis)}
      ${lenField('Width', 'op', o.w, `data-id="${esc(o.id)}" data-k="w" min="20" step="1"`, dis, 'in')}
      ${lenField('Height', 'op', o.h, `data-id="${esc(o.id)}" data-k="h" min="10" step="1"`, dis, 'in')}
      ${o.kind === 'door' ? '' : lenField(o.kind === 'window' ? 'Sill height' : 'From the floor', 'op', o.y, `data-id="${esc(o.id)}" data-k="y" min="0" step="1"`, dis, 'in')}
    </div>
    ${lk ? `<p class="note"><span class="lk">${icon('lock', 12)}</span>The room’s measurements are locked, so this ${OP_KINDS[o.kind].toLowerCase()} stays where it is.</p><div><button type="button" class="btn small" data-act="runlock">Unlock the measurements</button></div>`
      : `<p class="note">“From the left” is measured facing the wall. You can also drag it in the room, along this wall or onto another: its distances to the wall's ends, the floor and the ceiling show as it moves.</p>
    <div><button type="button" class="btn small danger" data-act="opdel" data-id="${esc(o.id)}">Remove this ${OP_KINDS[o.kind].toLowerCase()}</button></div>`}`;
}

/* Shopping list: furniture grouped by product, flooring packs from the rooms, wallpaper rolls, paint tins and moulding strips from the walls. */
function shopping(home) {
  const groups = new Map(), rooms = home.rooms;
  for (const it of rooms.flatMap(x => x.items)) {
    if (it.p.kind === SPACE_KIND) continue;                    // a space to fill isn't bought
    const k = it.p.ref || it.p.name;
    const g = groups.get(k) || { p: it.p, n: 0 }; g.n++; groups.set(k, g);
  }
  const papers = new Map();
  for (const r of rooms) for (const f of roomFinishes(r)) if (f.type === 'image' && f.img && f.img.ref) papers.set(f.img.ref, f.img);
  const paperRows = [...papers.values()].map(img => ({ img, plan: paperPlan(rooms, img) })).filter(x => x.plan.uses.length);
  const paints = new Map(), addPaint = (m) => { if (m && !paints.has(paintKey(m))) paints.set(paintKey(m), m); };     // the first wall names the line
  for (const r of rooms) {
    for (const f of roomFinishes(r)) { addPaint(f.paint); if (f.type === 'image') addPaint(f.base); }
    for (const f of r.frames) addPaint(f.paint);                 // mouldings and painted panels
    for (const wid of WALL_IDS) addPaint(r.walls[wid].trimPaint);  // rails
  }
  const paintRows = [...paints.values()].map(paint => ({ paint, plan: paintPlan(rooms, paint) })).filter(x => x.plan.tins);
  const moulds = new Map();
  for (const r of rooms) { for (const wid of WALL_IDS) if (r.walls[wid].railM) moulds.set(r.walls[wid].railM.ref, r.walls[wid].railM); for (const f of r.frames) if (f.style === 'mould' && f.moulding) moulds.set(f.moulding.ref, f.moulding); }
  const mouldRows = [...moulds.values()].map(m => ({ m, plan: mouldingPlan(rooms, m) })).filter(x => x.plan.strips);
  const floors = new Map();
  for (const r of rooms) if (r.flooring && !floors.has(r.flooring.ref)) floors.set(r.flooring.ref, r.flooring);     // the first room names the line
  const floorRows = [...floors.values()].map(fl => ({ fl, plan: floorPlan(rooms, fl) }));
  let total = 0, missing = 0;
  let onSite = 0;
  for (const g of groups.values()) { if (g.p.price !== null) total += g.p.price * g.n; else if (priceOnSite(g.p.ref, g.p.url)) onSite++; else if (!g.p.ref.startsWith('basic:')) missing++; }
  for (const x of paperRows) if (x.plan.cost !== null) total += x.plan.cost;
  for (const x of paintRows) if (x.plan.cost !== null) total += x.plan.cost;
  for (const x of mouldRows) if (x.plan.cost !== null) total += x.plan.cost;
  for (const x of floorRows) if (x.plan.cost !== null) total += x.plan.cost;
  return { groups: [...groups.values()], floorRows, paperRows, paintRows, mouldRows, total, missing, onSite };
}
function listPane() {
  const r = studio.home, s = shopping(r), view = studio.mode === 'view';
  const rows = s.groups.map(g => `<div class="lrow" style="cursor:default">
      <span class="thumb" style="${g.p.photo ? `background-image:url(${assetSrc(g.p.photo)})` : `background-color:${g.p.color}`}"></span>
      <span class="tx"><b data-gname></b><small><span data-gshop></span>${g.n > 1 ? ` · ${g.n} ×` : ''}</small></span>
      <span style="display:flex;flex-direction:column;align-items:flex-end;gap:2px">${g.p.price !== null ? `<span class="price">${euro(g.p.price * g.n)}</span>` : priceOnSite(g.p.ref, g.p.url) ? '<small class="note">Price at the shop</small>' : '<small class="note">—</small>'}${shopLink(g.p.url, g.p.ref, "Shop ↗", " style=\"font-size:12px\"", "")}</span></div>`).join('');
  const papers = s.paperRows.map(x => `<div class="lrow" style="cursor:default"><span class="thumb" style="background-image:url(${blobSrc(x.img.src)})"></span>
      <span class="tx"><b data-pname></b><small>${x.plan.text}</small></span>
      <span style="display:flex;flex-direction:column;align-items:flex-end;gap:2px">${x.plan.cost !== null ? `<span class="price">${euro(x.plan.cost)}</span>` : priceOnSite(x.img.ref, x.img.url) ? '<small class="note">Price at the shop</small>' : ''}${shopLink(x.img.url, x.img.ref, "Shop ↗", " style=\"font-size:12px\"", "")}</span></div>`).join('');
  const rate = view && !studio.share && !studio.version && studio.owner ? rateHtml('home', studio.owner, studio.id) : '';
  const look = r.looks ? '<p class="note look-note">For the look <b data-lkn></b>. <button type="button" class="btn small" data-look-cmp>Compare looks</button></p>' : '';
  return `${rate}${look}${view ? `<p class="note">Everything in this ${r.rooms.length > 1 ? 'home' : 'room'}, with the prices the shops listed when it was furnished. Tap a piece to see it.</p>` : r.rooms.length > 1 ? '<p class="note">Everything in every room of this home.</p>' : ''}
    <div class="sec-h">Furniture</div><div class="list">${rows || '<p class="note">No furniture yet.</p>'}</div>
    ${s.floorRows.length ? `<div class="sec-h">Flooring</div><div class="list">${s.floorRows.map(x => `<div class="lrow" style="cursor:default"><span class="thumb" style="${x.fl.src ? `background-image:url(${blobSrc(x.fl.src)})` : `background-color:${x.fl.color}`}"></span>
      <span class="tx"><b data-fname></b><small>${x.plan.text}</small></span>
      <span style="display:flex;flex-direction:column;align-items:flex-end;gap:2px">${x.plan.cost !== null ? `<span class="price">${euro(x.plan.cost)}</span>` : priceOnSite(x.fl.ref, x.fl.url) ? '<small class="note">Price at the shop</small>' : ''}${shopLink(x.fl.url, x.fl.ref, "Shop ↗", " style=\"font-size:12px\"", "")}</span></div>`).join('')}</div>` : ''}
    ${papers ? `<div class="sec-h">Wallpaper</div><div class="list">${papers}</div>` : ''}
    ${s.paintRows.length ? `<div class="sec-h">Paint</div><div class="list">${s.paintRows.map(x => `<div class="lrow" style="cursor:default"><span class="thumb" style="background-color:${x.paint.color || '#ddd'}"></span>
      <span class="tx"><b data-ptname></b><small>${x.plan.text}</small></span>
      <span style="display:flex;flex-direction:column;align-items:flex-end;gap:2px">${x.plan.cost !== null ? `<span class="price">${euro(x.plan.cost)}</span>` : priceOnSite(x.paint.ref, x.paint.url) ? '<small class="note">Price at the shop</small>' : ''}${shopLink(x.paint.url, x.paint.ref, "Shop ↗", " style=\"font-size:12px\"", "")}</span></div>`).join('')}</div>` : ''}
    ${s.mouldRows.length ? `<div class="sec-h">Mouldings</div><div class="list">${s.mouldRows.map(x => `<div class="lrow" style="cursor:default"><span class="thumb" style="display:grid;place-items:center">${profileSvg(x.m, '#d8c3a0')}</span>
      <span class="tx"><b data-mname></b><small>${mm(x.m.face)} × ${mm(x.m.depth)} mm · ${x.plan.text}</small></span>
      <span style="display:flex;flex-direction:column;align-items:flex-end;gap:2px">${x.plan.cost !== null ? `<span class="price">${euro(x.plan.cost)}</span>` : priceOnSite(x.m.ref, x.m.url) ? '<small class="note">Price at the shop</small>' : ''}${shopLink(x.m.url, x.m.ref, "Shop ↗", " style=\"font-size:12px\"", "")}</span></div>`).join('')}</div>` : ''}
    <div class="total"><span>Total</span><span class="price">${euro(s.total)}</span></div>
    <p class="note">${s.missing ? `${s.missing} product${s.missing === 1 ? ' has' : 's have'} no price listed. ` : ''}Generic pieces from Kobo basics have no price.${s.onSite ? ` ${s.onSite} product${s.onSite === 1 ? ' shows its' : 's show their'} price only on the shop’s site, so the total leaves ${s.onSite === 1 ? 'it' : 'them'} out.` : ''}${papers ? ` Wallpaper includes ${uLen(0.1)} per strip to trim, rounded up to the pattern repeat.` : ''}</p>
    ${(() => { const d = disclosureFor([...s.groups.map(g => g.p), ...s.floorRows.map(x => x.fl), ...s.paperRows.map(x => x.img), ...s.paintRows.map(x => x.paint), ...s.mouldRows.map(x => x.m)]); return d ? `<p class="note">${esc(d)}</p>` : ''; })()}`;
}
function fillListNames() {
  const s = shopping(studio.home), p = $('pane'), lk = p.querySelector('[data-lkn]'), h = studio.home;
  if (lk && h.looks) lk.textContent = (h.looks.find(l => l.id === h.look) || h.looks[0]).name;
  p.querySelectorAll('[data-gname]').forEach((b, i) => { b.textContent = s.groups[i].p.name; });
  p.querySelectorAll('[data-gshop]').forEach((b, i) => { b.textContent = s.groups[i].p.shop || ''; });
  p.querySelectorAll('[data-fname]').forEach((b, i) => { const fl = s.floorRows[i].fl; b.textContent = fl.name + (fl.shop ? ' · ' + fl.shop : ''); });
  p.querySelectorAll('[data-mname]').forEach((b, i) => { const m = s.mouldRows[i].m; b.textContent = m.name + (m.shop ? ' · ' + m.shop : ''); });
  p.querySelectorAll('[data-ptname]').forEach((b, i) => { const x = s.paintRows[i]; b.textContent = x.paint.name + (x.paint.code ? ' · ' + x.paint.code : '') + (x.paint.shop ? ' · ' + x.paint.shop : ''); });
  p.querySelectorAll('[data-pname]').forEach((b, i) => { b.textContent = s.paperRows[i].img.name + (s.paperRows[i].img.shop ? ' · ' + s.paperRows[i].img.shop : ''); });
}

/* ---------- Walls ---------- */
const finOf = (z, slot) => (slot === 'in' ? (curFrame() || {}).inner : z.f);      // 'in': the inside of the moulding whose page is open
function zoneOf() { const cfg = studio.room.walls[studio.wall]; return cfg[cfg.layout === 'split' ? studio.part : 'lo']; }
function swatchRow(act, current, slot, withAuto) {
  return `<div class="swatches">${withAuto ? `<button type="button" class="btn small" data-act="${act}" data-slot="${slot || ''}" data-v="" aria-pressed="${!current}">Auto</button>` : ''}${PRESETS.map(([n, c]) => `<button type="button" class="dot" data-act="${act}" data-slot="${slot || ''}" data-v="${c}" title="${n}" aria-label="${n}" aria-pressed="${(current || '').toLowerCase() === c}" style="background:${c}"></button>`).join('')}
    <label class="in hexin"><input type="text" data-act="${act}" data-slot="${slot || ''}" data-hex="1" value="${current || ''}" placeholder="#rrggbb" maxlength="20" spellcheck="false" aria-label="Colour code"></label></div>`;
}
function wallpapers() {
  const shopWp = allProducts().filter(p => p.kind === 'wallpaper' && p.wallpaper && p.wallpaper.tile);
  const mine = new Map();
  for (const r of [studio.home, ...S.drafts.values()].flatMap(h => h.rooms)) for (const f of roomFinishes(r)) if (f.img && !f.img.ref) mine.set(f.img.src, f.img);
  return { shopWp, mine: [...mine.values()] };
}
/* A finish (a wall's, a part's, the inside of a moulding): its kind, then what that kind needs. It goes in a section of the page
   (psec), which names it. */
function finishEditor(f, slot) {
  const tw = FIN_TYPES.map(([t, n]) => `<button type="button" data-act="ftype" data-slot="${slot}" data-v="${t}" aria-pressed="${f.type === t}">${n}</button>`).join('');
  let body = '';
  if (f.type === 'paint' || f.type === 'panel') {
    const mixed = !!(f.paint && f.paint.mix), cur = f.paint, link = cur ? shopLink(cur.url, cur.ref, 'See it in the shop ↗') : '';
    body = `${pickField('Paint', 'pickpaint', `data-slot="${slot}"`, cur ? { thumb: `background:${f.color}`, name: cur.name,
      sub: subLine(cur.shop, mixed ? 'mixed in the shop' : cur.code, priceEach(cur.price, `a ${uVol(cur.tinL)} tin`)) }
      : { thumb: `background:${f.color}`, name: 'Your own colour', sub: `${f.color} · not from a shop` })}
      ${mixed ? `<label class="field"><span>Colour code</span><span class="in"><input data-act="fcode" data-slot="${slot}" maxlength="40" value="${esc(cur.code)}" placeholder="NCS S 1005-Y20R, RAL 9010, or the tin’s code"></span></label>` : ''}
      ${mixed || link ? `<p class="note">${mixed ? 'Copy the code from the fan deck or the tin; the shop mixes it. Pick below how it looks on screen.' : ''}${link ? (mixed ? ' ' : '') + link : ''}</p>${linkDisclosure(cur.url, cur.ref)}` : ''}
      ${mixed ? `<span class="note">How it looks on screen</span>${swatchRow('fcolor', f.color, slot)}`
        : `<label class="field"><span>Or type any colour</span><span class="in hexin"><input type="text" data-act="fcolor" data-slot="${slot}" data-hex="1" value="${f.color}" placeholder="#rrggbb" maxlength="20" spellcheck="false"></span></label>`}${f.type === 'panel' ? numField('Board width', 'fsize', f.board, `data-slot="${slot}" min="3" max="60" step="1"`) : ''}`;
  }
  if (f.type === 'pattern') body = `<span class="note">Background</span>${swatchRow('fcolor', f.color, slot)}
    <div class="fields two"><label class="field"><span>Pattern</span><span class="in"><select data-act="fpattern" data-slot="${slot}">${Object.entries(PATTERNS).map(([k, n]) => `<option value="${k}" ${k === f.pattern ? 'selected' : ''}>${n}</option>`).join('')}</select></span></label>
    <label class="field"><span>Pattern colour</span><span class="in"><input type="color" data-act="fcolor2" data-slot="${slot}" value="${f.color2}" style="height:31px;padding:3px"></span></label></div>
    ${numField('Pattern size', 'fsize', f.tile, `data-slot="${slot}" min="5" max="300" step="1"`)}`;
  if (f.type === 'image') {
    const cur = f.img;
    body = `${pickField('Wallpaper', 'pickpaper', `data-slot="${slot}"`, cur && { thumb: `background-image:url(${blobSrc(cur.src)})`, name: cur.name,
      sub: cur.ref ? subLine(cur.shop, priceEach(cur.unit === 'm2' ? uAreaPrice(cur.price) : cur.price, cur.unit === 'm2' ? `a ${uAreaUnit()}` : 'a roll')) : 'Your image, not from a shop' }, ['None yet', 'Pick a shop’s paper, or upload a photo of a sample'])}
      ${cur ? `<p class="note">${cur.mural ? 'A mural: one picture stretched to cover this part of the wall.' : `One repeat is ${uLen(cur.width / 100, 'in')} wide.`}${shopLink(cur.url, cur.ref, 'See it in the shop ↗', '', ' ')}</p>${linkDisclosure(cur.url, cur.ref)}` : '<p class="note">Pick a paper, or upload a photo of a sample.</p>'}
      ${cur && !cur.mural && !cur.ref ? numField('Repeat width', 'fsize', f.imgW, `data-slot="${slot}" min="5" max="400" step="1"`) : ''}`;
  }
  return `<div class="types" role="group" aria-label="Kind of finish">${tw}</div>${body}`;
}
/* A shop's moulding for the panel frames or the rail, and how many strips of it the whole home needs. */
function mouldPick(act, cur) {
  const list = allProducts().filter(p => p.kind === 'moulding' && p.moulding);
  const listed = cur && list.some(p => p.ref === cur.ref);
  const plan = cur && mouldingPlan(studio.home.rooms, cur);
  return `${pickField('', 'pickmould', `data-v="${act}"`, cur && { html: profileSvg(cur, '#d8c3a0'), name: cur.name + (listed ? '' : ' (no longer listed)'),
    sub: subLine(cur.shop, `${mm(cur.face)} × ${mm(cur.depth)} mm`, priceEach(cur.price, 'a strip')) }, ['Any moulding, not from a shop', inShops(list.length, list.length === 1 ? 'moulding' : 'mouldings')])}
    ${plan ? `<div>${plan.text}</div>${plan.cost !== null ? `<div class="price">${euro(plan.cost)}</div>` : ''}
    <p class="note">Across the whole home: each frame side and rail stretch cut from ${uRun(cur.len, 2)} strips, corners mitred, ${uMm(0.005)} lost a cut.${shopLink(cur.url, cur.ref, "Shop ↗", "", " ")}</p>${linkDisclosure(cur.url, cur.ref)}` : ''}`;
}
/* What can be added to a wall or a part of it, as buttons under its lines. */
function addRow(wid, key) {
  const cfg = studio.room.walls[wid], split = cfg.layout === 'split', b = (act, v, label, extra = '') => `<button type="button" class="btn small${extra.includes('data-danger') ? ' danger' : ''}" data-act="${act}" data-v="${v}" data-wall="${wid}" ${extra}>${label}</button>`;
  const here = key || studio.room.lockMeasures ? [] : Object.entries(OP_KINDS).map(([k, n]) => b('opadd', k, 'Add ' + n.toLowerCase()));
  if (key || !split) here.push(framesOn(studio.room, wid, key).length ? b('framesdel', key || 'lo', 'Remove the mouldings', 'data-danger="1"') : b('framesadd', key || 'lo', 'Add mouldings or panels'));
  if (!key && split && !cfg.rail) here.push(b('railadd', '', 'Add a rail'));
  const lockNote = !key && studio.room.lockMeasures ? `<p class="note"><span class="lk">${icon('lock', 12)}</span>The room’s measurements are locked, so no windows, doors or radiators can be added.</p>` : '';
  return lockNote + (here.length ? `<div class="addrow">${here.join('')}</div>` : '');
}
/* A wall: how it's laid out (one part, or split in two at a height), its finish when it's one part, and what's on it. */
function wallEditor(wid) {
  const r = studio.room, cfg = r.walls[wid], split = cfg.layout === 'split', z = cfg.lo, kids = wallKids(r, wid);
  return `<div class="pair"><button type="button" class="btn small" data-act="wallzoom">Zoom to this wall</button><button type="button" class="btn small" data-act="wallroom">Whole room</button></div>
    <button type="button" class="btn small" data-act="wallproject">Project this wall</button>
    ${psec('Layout', `<div class="seg wide" role="group" aria-label="Layout"><button type="button" data-act="layout" data-v="whole" aria-pressed="${!split}">One part</button><button type="button" data-act="layout" data-v="split" aria-pressed="${split}">Split in two</button></div>
      ${split ? lenField('Split height', 'split', cfg.split, 'min="20" max="400" step="1"') : ''}`)}
    ${split ? '' : psec('Finish', `${finishEditor(z.f, 'f')}${paperNote(z.f)}${baseNote(z.f, 'f')}${paintNote(z.f)}`)}
    ${psec('On this wall', `${kids ? `<div class="tree">${kids}</div>` : '<p class="note">Nothing yet.</p>'}${addRow(wid)}`)}
    ${psec('', '<button type="button" class="btn" data-act="allwalls">Use this wall on all four walls</button>')}`;
}
/* One part of a split wall: its finish and its mouldings. */
function partEditor(wid, key) {
  const z = studio.room.walls[wid][key], fr = frameNodes(studio.room, wid, key);
  return `${psec('Finish', `${finishEditor(z.f, 'f')}${paperNote(z.f)}${baseNote(z.f, 'f')}${paintNote(z.f)}`)}
    ${psec('On this part', `${fr ? `<div class="tree">${fr}</div>` : ''}${addRow(wid, key)}`)}`;
}
/* One moulding: its kind, then its parts: the shop's moulding, its colour, its size and place (its own), what's inside it, and copies.
   All but its place it shares with the copies linked to it. A padded panel is fabric, so its colour is any colour rather than a
   paint; a painted panel is its own inside, so its paint sits with the choice between a plain colour and a finish of its own. */
function frameEditor(id) {
  const f = curFrame(); if (!f) return '';
  const r = studio.room, n = linkCount(f), soft = f.style === 'soft', tops = f.style === 'tops';
  const inside = (same) => `<div class="seg wide" role="group" aria-label="${tops ? 'Panel' : 'Inside'}"><button type="button" data-act="kinner" data-v="same" aria-pressed="${!f.inner}">${same}</button><button type="button" data-act="kinner" data-v="own" aria-pressed="${!!f.inner}">Its own finish</button></div>
    ${f.inner ? finishEditor(f.inner, 'in') + paperNote(f.inner) + baseNote(f.inner, 'in') + paintNote(f.inner) : ''}`;
  const paint = trimPaintField('pickkpaint', 'kcolor', f.paint, f.mould, { color: frameColor({ ...f, mould: null }, r.walls[f.wall][partOf(r, f)]),
    name: 'Same as the wall', sub: tops ? 'A shade darker than the wall around it' : 'The colour of the wall around it' });
  return `<div class="seg wide" role="group" aria-label="Kind">${FRAME_STYLES.map(([k, nm]) => `<button type="button" data-act="kstyle" data-v="${k}" aria-pressed="${f.style === k}">${nm}</button>`).join('')}</div>
    ${f.style === 'mould' ? psec('Moulding', `${mouldPick('fmould', f.moulding)}`) : ''}
    ${soft ? psec('Fabric colour', swatchRow('kcolor', f.mould, '', true)) : tops ? psec('Panel', inside('Plain colour') + (f.inner ? '' : paint)) : psec('Colour', paint)}
    ${psec('Size and place', `<div class="fields two">${lenField('Width', 'kdim', f.w, 'data-k="w" min="5" max="1500" step="1"', '', 'in')}${lenField('Height', 'kdim', f.h, 'data-k="h" min="5" max="500" step="1"', '', 'in')}
      ${lenField('From the left', 'kpos', f.u, 'data-k="u" min="0" max="1500" step="1"')}${lenField('From the floor', 'kpos', f.v, 'data-k="v" min="0" max="500" step="1"')}</div>
      <p class="note">“From the left” is measured facing the wall. You can also drag it in the room, along this wall or onto another.</p>`)}
    ${soft || tops ? '' : psec('Inside', inside('Same as the wall'))}
    ${psec('', `${n > 1 ? `<p class="note">Linked with ${n - 1} other${n === 2 ? '' : 's'}: its kind, moulding, colour, size and inside are theirs too, so a change here changes them all; its place is its own.</p>` : ''}
      <div class="addrow"><button type="button" class="btn small" data-act="kdup">Duplicate</button><button type="button" class="btn small" data-act="klink">Linked copy</button>${n > 1 ? '<button type="button" class="btn small" data-act="kunlink">Unlink</button>' : ''}<button type="button" class="btn small danger" data-act="kdel">Remove</button></div>`)}`;
}
/* The rail where a split wall changes finish: its shape, then its moulding and its colour. */
function railEditor(wid) {
  const cfg = studio.room.walls[wid];
  return `<div class="seg wide" role="group" aria-label="Rail shape">${RAIL_STYLES.map(([k, n]) => `<button type="button" data-act="railStyle" data-v="${k}" aria-pressed="${cfg.railStyle === k}">${n}</button>`).join('')}</div>
    ${cfg.railStyle === 'straight' ? psec('Moulding', mouldPick('railmould', cfg.railM)) : ''}
    ${psec('Colour', trimPaintField('picktrim', 'trim', cfg.trimPaint, cfg.trim, { color: '#fbfbf9', name: 'Like the skirting board', sub: 'White · not from a shop' }))}
    ${psec('', `<div><button type="button" class="btn small danger" data-act="raildel" data-wall="${wid}">Remove the rail</button></div>`)}`;
}
/* A moulding's or a rail's colour: a paint from the library (Kobo's or a shop's ready-made colours; its tins go on the shopping list),
   the colour it takes with none (auto: { color, name, sub }), or any colour typed in. The hex field is empty for the first two. */
function trimPaintField(pickAct, hexAct, paint, color, auto) {
  const cur = paint ? { thumb: `background:${color || paint.color}`, name: paint.name, sub: subLine(paint.shop, paint.code, priceEach(paint.price, `a ${uVol(paint.tinL)} tin`)) }
    : color ? { thumb: `background:${color}`, name: 'Your own colour', sub: `${color} · not from a shop` }
    : { thumb: `background:${auto.color}`, name: auto.name, sub: auto.sub };
  return `${pickField('', pickAct, '', cur)}
    ${paint && paint.url ? `<p class="note">${shopLink(paint.url, paint.ref, 'See it in the shop ↗')}</p>${linkDisclosure(paint.url, paint.ref)}` : ''}
    <label class="field"><span>Or type any colour</span><span class="in hexin"><input type="text" data-act="${hexAct}" data-hex="1" value="${paint ? '' : color || ''}" placeholder="#rrggbb" maxlength="20" spellcheck="false"></span></label>
    ${paint ? paintBox(paint) : ''}`;
}
/* A wall's area between two heights: its length × the height, minus the windows and doors in it (radiators are painted behind). */
function wallPartArea(r, wid, z0, z1) {
  const len = wid === 'back' || wid === 'front' ? r.w : r.l;
  let area = len * (z1 - z0);
  for (const o of r.openings) if (o.wall === wid && o.kind !== 'radiator') {
    const v0 = o.kind === 'door' ? 0 : o.y;
    area -= Math.max(0, Math.min(o.off + o.w, len) - Math.max(o.off, 0)) * Math.max(0, Math.min(v0 + o.h, z1) - Math.max(v0, z0));
  }
  return area;
}
/* Every piece of one moulding the home needs, in metres: four mitred sides per panel frame (outer length) and the rail
   between the windows and doors it meets, the way the 3D draws them. */
function mouldingPieces(rooms, m) {
  const pieces = [];
  for (const r of rooms) for (const wid of WALL_IDS) {
    const cfg = r.walls[wid];
    for (const f of r.frames) if (f.wall === wid && f.style === 'mould' && f.moulding && f.moulding.ref === m.ref) pieces.push(f.w + m.face, f.w + m.face, f.h + m.face, f.h + m.face);
    if (cfg.railStyle === 'straight' && cfg.railM && cfg.railM.ref === m.ref) pieces.push(...railRuns(r, wid));
  }
  return pieces;
}
/* A rail's lengths, in metres: along its wall between the windows and doors it meets, 4.5 cm clear of each, the way the 3D draws it.
   None when the wall isn't split, has no rail, or the rail would sit at the ceiling. */
function railRuns(r, wid) {
  const cfg = r.walls[wid], len = frameLen(r, wid), runs = [];
  if (cfg.layout !== 'split' || !cfg.rail || cfg.split >= r.h - 0.03) return runs;
  const y = cfg.split, blocks = r.openings.filter(o => o.wall === wid).map(o => ({ u0: o.off, u1: o.off + o.w, v0: o.kind === 'door' ? 0 : o.y, v1: (o.kind === 'door' ? 0 : o.y) + o.h }));
  let cur = 0;
  for (const o of blocks.filter(o => o.v0 < y + 0.03 && o.v1 > y - 0.03).sort((a, b) => a.u0 - b.u0)) { if (o.u0 - 0.045 - cur > 0.01) runs.push(o.u0 - 0.045 - cur); cur = o.u1 + 0.045; }
  if (len - cur > 0.01) runs.push(len - cur);
  return runs;
}
/* What a paint covers on a moulding, in m²: the front and both edges of its strips (the back is on the wall), at the size the 3D
   draws it (a shop's moulding at its own; any other 35 × 16 mm); on a painted panel, its face. Padded panels are fabric. */
function framePaintArea(f) {
  if (f.style === 'soft') return 0;
  const ry = Math.min(f.w / 2, f.h * 0.45), rx = f.w / 2;        // the round top of an arch or a painted panel, as the 3D draws it
  if (f.style === 'tops') return f.inner ? 0 : f.w * (f.h - ry) + Math.PI * rx * ry / 2;
  const m = f.style === 'mould' && f.moulding, face = m ? m.face : 0.035, depth = m ? m.depth : 0.016, girth = face + 2 * depth;
  if (f.style === 'arch') return (2 * (f.h - ry) + f.w + Math.PI * (3 * (rx + ry) - Math.sqrt((3 * rx + ry) * (rx + 3 * ry))) / 2) * girth;
  return 2 * (f.w + f.h + 2 * face) * girth;
}
/* What a paint covers on a rail, in m²: its lengths × its front and edges (a shop's moulding at its own size, a plain one 45 × 22 mm;
   scallops and waves about 8 cm round). */
function railPaintArea(r, wid) {
  const cfg = r.walls[wid], m = cfg.railM, girth = cfg.railStyle !== 'straight' ? 0.08 : m ? m.face + 2 * m.depth : 0.045 + 2 * 0.022;
  return railRuns(r, wid).reduce((a, b) => a + b, 0) * girth;
}
/* Strips to buy: longest piece first, each cut from the first strip with room left (5 mm lost a cut).
   A piece longer than a strip takes whole strips joined end to end, then the rest like any other piece. */
function mouldingPlan(rooms, m) {
  const pieces = mouldingPieces(rooms, m).sort((a, b) => b - a), kerf = 0.005, left = [];
  let strips = 0, metres = 0;
  for (let p of pieces) {
    metres += p;
    while (p > m.len + 1e-6) { strips++; p -= m.len; }
    const need = Math.min(p + kerf, m.len), i = left.findIndex(l => l >= need - 1e-6);
    if (i >= 0) left[i] -= need; else { strips++; left.push(m.len - need); }
  }
  const fmt = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 1 });
  return { pieces: pieces.length, metres, strips, cost: m.price !== null ? strips * m.price : null,
    text: `${strips} strip${strips === 1 ? '' : 's'} of ${uRun(m.len, 2)} · ${pieces.length} piece${pieces.length === 1 ? '' : 's'}, ${uRun(metres)} in all` };
}
/* Litres of a shop's paint across the whole home: the area it covers (walls minus windows and doors, the insides of mouldings, and
   the mouldings, painted panels and rails painted with it) × coats ÷ coverage, in whole tins. */
function paintPlan(rooms, paint) {
  let area = 0;
  const key = paintKey(paint), same = (m) => !!m && paintKey(m) === key;
  const uses = (f) => !!f && same(f.type === 'image' ? f.base : (f.type === 'paint' || f.type === 'panel') && f.paint);
  for (const r of rooms) {
    for (const wid of WALL_IDS) {
      const cfg = r.walls[wid];
      const parts = cfg.layout === 'split' ? [['lo', 0, Math.min(cfg.split, r.h)], ['hi', Math.min(cfg.split, r.h), r.h]] : [['lo', 0, r.h]];
      for (const [k, z0, z1] of parts) if (uses(cfg[k].f)) area += wallPartArea(r, wid, z0, z1);
      if (same(cfg.trimPaint)) area += railPaintArea(r, wid);
    }
    for (const f of r.frames) {
      if (f.style !== 'soft' && uses(f.inner)) area += f.w * f.h;      // the inside of a moulding
      if (same(f.paint)) area += framePaintArea(f);                    // the moulding itself, or a painted panel
    }
  }
  const litres = area * paint.coats / paint.coverage, tins = area > 0.01 ? Math.ceil(litres / paint.tinL - 1e-6) : 0;
  const fmt = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 1 });       // a tin's size as the shop labels it: 0.75 L, not 0.8
  return { area, litres, tins, cost: paint.price !== null ? tins * paint.price : null,
    text: `${tins} tin${tins === 1 ? '' : 's'} of ${uVol(paint.tinL)} · ${uVol(litres, 1)} for ${uArea(area)}, ${paint.coats} coat${paint.coats === 1 ? '' : 's'}` };
}
function paintNote(f) {
  const paint = f && (f.type === 'paint' || f.type === 'panel') && f.paint;
  return paint ? paintBox(paint) : '';
}
/* How much of one shop's paint the whole home needs, under the field that picks it (a wall's, a moulding's, a rail's). */
function paintBox(paint) {
  const plan = paintPlan(studio.home.rooms, paint);
  return `<div class="finish"><div class="fin-h">How much paint</div><div>${plan.text}</div>${plan.cost !== null ? `<div class="price">${euro(plan.cost)}</div>` : ''}<p class="note">Across the whole home: every wall, moulding and rail painted with it, windows and doors left out. Coverage and tin size from the shop.</p></div>`;
}
/* Paint on the wall before the paper goes up. Any paint unless a shop's is picked: one coat, 10 m² a litre, 4 L tins.
   Walls papered over the same base paint add up, like any other paint. */
const anyBase = (coats = 1) => cleanPaint({ ref: 'base:any', name: 'Paint under the wallpaper', tinL: 4, coverage: 10, coats });
/* The library's ready-made paints (not mixed to a code in the shop), and one of them as a moulding or a rail keeps it. */
const readyPaints = () => allProducts().filter(p => p.kind === 'paint' && p.paint && !p.paint.mix);
const shopPaint = (p) => cleanPaint({ ref: p.ref, name: p.name, shop: shopName(p), url: p.url, price: p.price, color: p.color, ...p.paint });
function baseNote(f, slot) {
  if (!f || f.type !== 'image') return '';
  const b = f.base;
  const box = `<label class="check"><input type="checkbox" data-act="fbase" data-slot="${slot}" ${b ? 'checked' : ''}><span>Paint the wall before papering</span></label>`;
  if (!b) return `<div class="finish">${box}</div>`;
  const paints = allProducts().filter(p => p.kind === 'paint' && !(p.paint && p.paint.mix)), plan = paintPlan(studio.home.rooms, b), own = b.ref !== 'base:any';
  return `<div class="finish">${box}
    ${pickField('Paint', 'pickbase', `data-slot="${slot}"`, own && { thumb: `background:${b.color || '#e6e3dc'}`, name: b.name,
      sub: subLine(b.shop, b.code, priceEach(b.price, `a ${uVol(b.tinL)} tin`)) }, ['Any paint', inShops(paints.length, paints.length === 1 ? 'paint' : 'paints')])}
    ${own && b.url ? `<p class="note">${shopLink(b.url, b.ref, 'See it in the shop ↗')}</p>${linkDisclosure(b.url, b.ref)}` : ''}
    ${numField('Coats', 'fbasecoats', b.coats, `data-slot="${slot}" min="1" max="4" step="1"`, '')}
    <div>${plan.text}</div>${plan.cost !== null ? `<div class="price">${euro(plan.cost)}</div>` : ''}
    <p class="note">Across the whole home, on every wall papered with this base, windows and doors left out. ${own ? 'Coverage and tin size from the shop.' : `Any paint: ${uCover(10)} and ${uVol(4)} tins assumed${paints.length ? '; pick a shop’s paint for its own coverage and price' : ''}.`}</p></div>`;
}
function paperNote(f) {
  const img = f && f.type === 'image' && f.img;
  if (!img) return '';
  const plan = paperPlan(studio.home.rooms, img);
  return `<div class="finish"><div class="fin-h">How much paper</div><div>${plan.text}</div>${plan.cost !== null ? `<div class="price">${euro(plan.cost)}</div>` : ''}<p class="note">Across the whole home. ${img.ref ? 'Roll size from the shop.' : `For your own image, rolls of ${uLen(0.53, 'in')} × ${uRun(10.05, 2)} are assumed.`}</p></div>`;
}

/* ---------- Flooring from shops ---------- */
/* A shop's flooring as a room keeps it (cleanFlooring), keeping the room's extra for cuts when it swaps one floor for another. */
function shopFlooring(p, prev) {
  const f = p.flooring;
  return cleanFlooring({ ref: p.ref, name: p.name, shop: p.shop, url: p.url, price: p.price, color: p.color, src: f.tile ? '/_blob/' + f.tile : null,
    aspect: f.aspect, width: f.width, pack: f.pack, surface: f.surface, extra: prev ? prev.extra : 10 });
}
/* Every room laid with this flooring: its floor area plus that room's extra for cuts, in whole packs, or in m² to a tenth when it has no pack. */
function floorPlan(rooms, fl) {
  let area = 0, need = 0;
  const extras = new Set();
  for (const r of rooms) if (r.flooring && r.flooring.ref === fl.ref) { const a = r.w * r.l; area += a; need += a * (1 + r.flooring.extra / 100); extras.add(r.flooring.extra); }
  const fmt = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 2 }), ex = [...extras];
  const tail = ex.length > 1 ? ' + extra for cuts' : ex[0] ? ` + ${ex[0]}% for cuts` : '';
  if (fl.pack) {
    const packs = area > 0.01 ? Math.ceil(need / fl.pack - 1e-6) : 0;
    return { area, packs, cost: fl.price !== null ? packs * fl.price : null, text: `${packs} pack${packs === 1 ? '' : 's'} of ${uArea(fl.pack, 2)} · ${uArea(area, 2)} of floor${tail}` };
  }
  const m2 = Math.ceil(need * 10 - 1e-6) / 10;
  return { area, m2, cost: fl.price !== null ? m2 * fl.price : null, text: `${uOrder(m2, 2)} · ${uArea(area, 2)} of floor${tail}` };
}
/* The room's floor: one field that opens the picker (Kobo's floors and the shops'), and for a shop's, what the whole home needs. */
function floorNote(r) {
  const fl = r.flooring, many = studio.home.rooms.length > 1;
  const pick = pickField('', 'pickfloor', '', fl ? { thumb: fl.src ? `background-image:url(${blobSrc(fl.src)})` : `background:${fl.color}`,
    name: fl.name, sub: subLine(fl.shop, priceEach(fl.pack ? fl.price : uAreaPrice(fl.price), fl.pack ? `a pack of ${uArea(fl.pack, 2)}` : `a ${uAreaUnit()}`)) }
    : { thumb: `background-image:url(${floorPic(r.floor)})`, name: FLOORS[r.floor][0], sub: 'Kobo basics · drawn by Kobo, no shop' });
  if (!fl) return pick;
  const plan = floorPlan(studio.home.rooms, fl), link = shopLink(fl.url, fl.ref, 'See it in the shop ↗');
  return `${pick}<div class="finish"><div class="fin-h">How much flooring</div>
    ${link ? `<p class="note">${link}</p>${linkDisclosure(fl.url, fl.ref)}` : ''}
    ${numField('Extra for cuts', 'floorextra', fl.extra, 'min="0" max="50" step="1"', '%')}
    <div>${plan.text}</div>${plan.cost !== null ? `<div class="price">${euro(plan.cost)}</div>` : ''}
    <p class="note">Across the whole home${many ? ', in every room with this floor' : ''}. ${fl.pack ? 'Pack size from the shop.' : 'Sold by the m².'}${SURFACE_LOOK[fl.surface][2] ? ' Laying it diagonally or in herringbone? Add 15% or more.' : ''}</p>
    ${many ? '<button type="button" class="btn small" data-act="floorall">Use this floor in every room</button>' : ''}</div>`;
}
/* Strips of roll width; shorter where a window or door takes the whole strip; 10 cm to trim; rounded up to the repeat. */
function paperPlan(rooms, img) {
  const rw = img.rollW / 100, rl = img.rollL / 100, rep = img.mural ? 0 : img.width * img.aspect / 100, trim = 0.1;
  const cutLen = (h) => (rep > 0.01 ? Math.ceil((h + trim) / rep - 1e-6) * rep : h + trim);
  const uses = [], pieces = [], slivers = [], same = (f) => f && f.type === 'image' && f.img && (img.ref ? f.img.ref === img.ref : f.img.src === img.src);
  let area = 0, order = 0;
  for (const r of rooms) for (const wid of WALL_IDS) {
    const cfg = r.walls[wid], len = wid === 'back' || wid === 'front' ? r.w : r.l;
    const box2 = (o) => ({ u0: o.off, u1: o.off + o.w, v0: o.kind === 'door' ? 0 : o.y, v1: (o.kind === 'door' ? 0 : o.y) + o.h });
    const holes = r.openings.filter(o => o.wall === wid && o.kind !== 'radiator').map(box2), blocks = r.openings.filter(o => o.wall === wid).map(box2);
    const parts = cfg.layout === 'split' ? [['lo', 0, Math.min(cfg.split, r.h)], ['hi', Math.min(cfg.split, r.h), r.h]] : [['lo', 0, r.h]];
    for (const [key, z0, z1] of parts) {
      const z = cfg[key];
      if (same(z.f) && z1 - z0 > 0.01) {
        uses.push(wid); order += (len + 0.1) * (z1 - z0 + 0.1);
        for (let u = 0; u < len - 0.005; u += rw) {
          const a = u, b = Math.min(u + rw, len);
          let spans = [[z0, z1]];
          for (const o of holes) if (o.u0 <= a + 0.005 && o.u1 >= b - 0.005) spans = spans.flatMap(([s0, s1]) => [[s0, Math.min(s1, o.v0)], [Math.max(s0, o.v1), s1]]).filter(([s0, s1]) => s1 - s0 > 0.01);
          for (const [s0, s1] of spans) { area += (b - a) * (s1 - s0); pieces.push(cutLen(s1 - s0)); }
        }
      }
    }
    const inside = r.frames.filter(f => f.wall === wid && f.style !== 'soft' && same(f.inner));       // papered inside a moulding
    if (inside.length) uses.push(wid);
    for (const f of inside) {
      const full = Math.floor(f.w / rw + 1e-3), rest = f.w - full * rw;
      area += f.w * f.h; order += (f.w + 0.1) * (f.h + 0.1);
      for (let k = 0; k < full; k++) pieces.push(cutLen(f.h));
      if (rest > 0.01) slivers.push({ w: rest, len: cutLen(f.h) });
    }
  }
  slivers.sort((a, b) => b.w - a.w);
  const shared = [];
  for (const sl of slivers) { const st = shared.find(t => t.free >= sl.w - 1e-6); if (st) { st.free -= sl.w; st.len = Math.max(st.len, sl.len); } else shared.push({ free: rw - sl.w, len: sl.len }); }
  for (const st of shared) pieces.push(st.len);
  pieces.sort((a, b) => b - a);
  const rolls = [];
  for (const pc of pieces) { const i = rolls.findIndex(left => left >= pc - 1e-6); if (i >= 0) rolls[i] -= pc; else rolls.push(rl - Math.min(pc, rl)); }
  const fmt = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 1 });
  if (img.mural || img.unit === 'm2') {
    return { uses, area, cost: img.price !== null ? order * img.price : null, text: `Order ${uOrder(order)} (made to measure, ${uLen(0.05, 'in')} extra on every side)` };
  }
  return { uses, area, rolls: rolls.length, cost: img.price !== null ? rolls.length * img.price : null,
    text: `${rolls.length} roll${rolls.length === 1 ? '' : 's'} · ${pieces.length} strip${pieces.length === 1 ? '' : 's'} up to ${uLen(pieces[0] || 0)} · covers ${uArea(area)}` };
}

/* ---------- Pane events ---------- */
async function paneEvent(e) {
  if (!studio) return;
  const t = e.target.closest('[data-act]'); if (!t) return;
  const act = t.dataset.act, r = studio.room, type = e.type;
  if (r) ctx(r);
  if (type === 'click' && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'LABEL')) return;
  if (type === 'input' && !(t.type === 'color' || t.dataset.hex)) return;
  const rerender = () => renderPane();
  if (act === 'rlock' && type === 'change') { if (t.checked) r.lockMeasures = true; else delete r.lockMeasures; changed(false); rerender(); return; }
  if (act === 'runlock') { delete r.lockMeasures; changed(false); rerender(); toast('The measurements are unlocked.'); return; }
  if (r && r.lockMeasures && ['dim', 'op', 'opadd', 'opdel', 'rdel'].includes(act)) { rerender(); return; }
  // room
  if (act === 'dim' && type === 'change') {
    const v = readLen(t.value), k = t.dataset.k, lim = { w: [1, 15], l: [1, 15], h: [2, 5] }[k];
    if (!(v >= lim[0] && v <= lim[1])) { rerender(); return; }
    r[k] = v;
    Object.assign(r, cleanRoom(r), { items: r.items });
    for (const it of r.items) { const c = clampItem(r, it); it.x = c.x; it.z = c.z; }
    changed(true); resetView(); renderStudio(); return;
  }
  if (act === 'hname' && type === 'change') {          // the home's name (a single room's is its room's, set on its page)
    studio.home.name = t.value.trim().slice(0, 60) || 'Untitled home';
    if (studio.home.rooms.length === 1) studio.home.rooms[0].name = studio.home.name;
    changed(false); renderStudio(); return;
  }
  if (act === 'pickfloor') {             // one of Kobo's floors, or a shop's
    pickMaterial({ kind: 'flooring', title: 'Floor', list: [...koboFloors(), ...allProducts().filter(p => p.kind === 'flooring')], cur: r.flooring ? r.flooring.ref : 'kobo:floor:' + r.floor,
      onPick: (p) => { if (p.kobo) { r.floor = p.kobo; r.flooring = null; } else r.flooring = shopFlooring(p, r.flooring); ctx(r); changed(true); renderPane(); } });
    return;
  }
  if (act === 'floorextra' && type === 'change' && r.flooring) { const v = +t.value; if (v >= 0 && v <= 50) r.flooring.extra = v; changed(true); rerender(); return; }
  if (act === 'floorall' && r.flooring) { for (const x of studio.home.rooms) x.flooring = { ...r.flooring }; changed(true); rerender(); toast('Every room has this floor now.'); return; }
  // the tree: open a line, go back up, add or remove what hangs on a wall
  if (act === 'node') { goNode(t.dataset.v); return; }
  if (act === 'nodeback') { goNode(studio.node && nodeParent(studio.node)); return; }
  if (act === 'framesadd' || act === 'framesdel') {         // a part filled with mouldings, linked to one another; or all of them taken off
    const w = t.dataset.wall, key = t.dataset.v, cfg = r.walls[w]; if (!cfg || !cfg[key]) return;
    const split = cfg.layout === 'split', back = split ? `part:${w}:${key}` : 'wall:' + w;
    if (act === 'framesdel') { const gone = new Set(framesOn(r, w, split ? key : null)); r.frames = r.frames.filter(f => !gone.has(f)); goNode(back); changed(true); return; }
    const added = fillFrames(r, w, key, { style: 'mould' });
    if (!added.length) { toast('There’s no room for mouldings on this part of the wall.'); return; }
    r.frames.push(...added); goNode(back); changed(true);
    toast(added.length > 1 ? `${added.length} mouldings added, linked: change one and they all change.` : 'A moulding added.'); return;
  }
  if (act === 'railadd' || act === 'raildel') {
    const w = t.dataset.wall; if (!r.walls[w]) return;
    r.walls[w].rail = act === 'railadd'; changed(true); goNode(act === 'railadd' ? 'rail:' + w : 'wall:' + w); return;
  }
  if (act === 'opadd') {                 // on the wall whose page it was added from; then its own page
    const k = t.dataset.v, wall = WALL_IDS.includes(t.dataset.wall) ? t.dataset.wall : k === 'door' ? 'front' : 'back', len = wall === 'back' || wall === 'front' ? r.w : r.l;
    const d = { window: { w: 1.2, h: 1.3, y: 0.9 }, door: { w: 0.82, h: 2.03, y: 0 }, radiator: { w: 0.8, h: 0.6, y: 0.12 } }[k];
    const o = { id: newId('o'), kind: k, wall, off: Math.max(0, (len - d.w) / 2), ...d };
    r.openings.push(o); changed(true); goNode('op:' + o.id); return;
  }
  if (act === 'opdel') { const o = r.openings.find(x => x.id === t.dataset.id); r.openings = r.openings.filter(x => x !== o); changed(true); goNode(o ? 'wall:' + o.wall : null); return; }
  if (act === 'op' && type === 'change') {
    const o = r.openings.find(x => x.id === t.dataset.id); if (!o) return;
    const k = t.dataset.k;
    if (k === 'wall') o.wall = t.value;
    else { const v = readLen(t.value); if (!isFinite(v)) { rerender(); return; } o[k] = v; }
    const len = o.wall === 'back' || o.wall === 'front' ? r.w : r.l;
    o.w = clamp(o.w, 0.2, len); o.off = clamp(o.off, 0, len - o.w); o.h = clamp(o.h, 0.1, r.h - 0.02); o.y = o.kind === 'door' ? 0 : clamp(o.y, 0, r.h - o.h - 0.02);
    changed(true); rerender(); return;
  }
  if (act === 'focus') { focusRoom(t.dataset.id); return; }
  if (act === 'addroom') { addRoomDialog(); return; }
  if (act === 'rdup') {                  // same size, walls, windows and furniture; new ids so nothing is shared with the original
    if (studio.home.rooms.length >= 24) { toast('A home can have at most 24 rooms.'); return; }
    const copy = JSON.parse(JSON.stringify(r));
    copy.id = newId('room'); copy.name = copyName(r.name, studio.home.rooms.map(x => x.name)); delete copy.lockMeasures;     // the copy is to be moved
    for (const o of copy.openings) o.id = newId('o');
    for (const it of copy.items) it.id = newId('i');
    const links = new Map();              // its mouldings stay linked among themselves, not to the original's
    for (const f of copy.frames) { f.id = newId('f'); if (!links.has(f.link)) links.set(f.link, newId('k')); f.link = links.get(f.link); }
    placeCopy(studio.home, r, copy);
    studio.home.rooms.push(copy);
    changed(true); resetView(); focusRoom(copy.id);
    toast(`${copy.name} added. Drag it in Plan view to move it.`); return;
  }
  if (act === 'rname' && type === 'change') { r.name = t.value.trim().slice(0, 60) || 'Room'; if (studio.home.rooms.length === 1) studio.home.name = r.name; changed(false); renderStudio(); return; }
  if (act === 'rdel') {
    if (armedRoom !== r.id) { armedRoom = r.id; rerender(); setTimeout(() => { if (armedRoom === r.id) { armedRoom = null; if (studio && studio.tab === 'room') renderPane(); } }, 4000); return; }
    armedRoom = null; studio.home.rooms = studio.home.rooms.filter(x => x !== r); studio.room = null; changed(true); focusRoom(null); toast(`${r.name} removed.`); return;
  }
  // furniture
  if (act === 'addfurn') { pickFurnitureDialog(); return; }
  if (act === 'addspace') { addSpace(); return; }                  // spaces.js
  if (act === 'sel') { selectItem(t.dataset.id); return; }
  // walls
  const wid = studio.wall, cfg = r.walls[wid], z = zoneOf(), part = cfg.layout === 'split' ? studio.part : 'lo';
  if (act === 'wallzoom') { flyTo(studio.wall); return; }
  if (act === 'wallproject') { openProjector(r, wid); return; }
  if (act === 'wallroom') { setMode('3d'); resetView(true); return; }
  if (act === 'layout') { cfg.layout = t.dataset.v; if (cfg.layout === 'split') studio.part = 'hi'; changed(true); rerender(); return; }
  if (act === 'split' && type === 'change') { const v = readLen(t.value); if (v >= 0.2 && v <= r.h - 0.1) cfg.split = v; changed(true); rerender(); return; }
  if (act === 'railStyle') { cfg.railStyle = t.dataset.v; changed(true); rerender(); return; }
  if (act === 'pickmould') {              // a moulding no longer listed stays until another is picked
    const which = t.dataset.v, fr = curFrame(), was = which === 'fmould' ? fr && fr.moulding : cfg.railM;
    pickMaterial({ kind: 'moulding', title: which === 'fmould' ? 'Moulding for the frame' : 'Rail moulding', cur: was && was.ref,
      none: ['Any moulding, not from a shop', 'Kobo draws a plain one and leaves it out of the shopping list'],
      onPick: (p) => {
        const m = p ? cleanMoulding({ ref: p.ref, name: p.name, shop: p.shop, url: p.url, price: p.price, ...p.moulding }) : null;
        if (which === 'fmould') { if (fr) fr.moulding = m; } else cfg.railM = m;
        changed(true); renderPane();
      } });
    return;
  }
  const hexVal = () => (t.dataset.hex ? (parseHex(t.value) || null) : t.tagName === 'INPUT' ? t.value : t.dataset.v);
  if (act === 'trim') { const h = hexVal(); if (!h && t.dataset.hex) return; cfg.trim = h || null; cfg.trimPaint = null; changed(true); if (type !== 'input') rerender(); return; }
  if (act === 'picktrim') {               // the rail's paint: one of the library's ready-made colours, or white like the skirting
    pickMaterial({ kind: 'paint', title: 'Paint for the rail', list: readyPaints(), cur: cfg.trimPaint ? cfg.trimPaint.ref : cfg.trim ? 'own' : null,
      none: ['Like the skirting board', 'White, as Kobo draws the skirting; not on the shopping list'],
      onPick: (p) => { cfg.trimPaint = p ? shopPaint(p) : null; cfg.trim = cfg.trimPaint && cfg.trimPaint.color; if (!cfg.trim) cfg.trimPaint = cfg.trim = null; changed(true); renderPane(); } });
    return;
  }
  // a moulding: what it is and how big (its linked copies follow: changed() syncs them), where it is, copies of it
  const fr = curFrame();
  if (fr && act === 'khow') { openAssembly(frameKit(fr, linkCount(fr), frameName(fr))); return; }       // assembly.js
  if (fr && act === 'kstyle') { fr.style = t.dataset.v; changed(true); rerender(); return; }
  // its colour: any colour (a swatch, Auto or one typed in; emptying the field gives it the wall's again), or a paint from the library
  if (fr && act === 'kcolor') { const h = hexVal(); if (!h && t.dataset.hex && (t.value || type === 'input')) return; fr.mould = h || null; fr.paint = null; changed(true); if (type !== 'input') rerender(); return; }
  if (fr && act === 'pickkpaint') {
    pickMaterial({ kind: 'paint', title: fr.style === 'tops' ? 'Paint for the panel' : 'Paint for the moulding', list: readyPaints(), cur: fr.paint ? fr.paint.ref : fr.mould ? 'own' : null,
      none: ['Same as the wall', 'It takes the colour of the wall around it; not on the shopping list'],
      onPick: (p) => { fr.paint = p ? shopPaint(p) : null; fr.mould = fr.paint && fr.paint.color; if (!fr.mould) fr.paint = fr.mould = null; changed(true); renderPane(); } });
    return;
  }
  if (fr && act === 'kinner') { fr.inner = t.dataset.v === 'own' ? (fr.inner || defaultFinish({ color: '#d9a195' })) : null; changed(true); rerender(); return; }
  if (fr && (act === 'kdim' || act === 'kpos') && type === 'change') {
    const v = readLen(t.value), k = t.dataset.k, len = frameLen(r, fr.wall);
    if (!isFinite(v) || (act === 'kdim' && v < 0.05)) { rerender(); return; }
    if (k === 'w') fr.w = Math.min(v, len); else if (k === 'h') fr.h = Math.min(v, r.h); else fr[k] = v;
    fr.u = clamp(fr.u, 0, Math.max(0, len - fr.w)); fr.v = clamp(fr.v, 0, Math.max(0, r.h - fr.h));
    changed(true); rerender(); return;
  }
  if (fr && (act === 'kdup' || act === 'klink')) {
    const { c, fits } = copyFrame(r, fr, act === 'klink');
    goNode('frame:' + c.id); changed(true);
    toast(!fits ? 'No free room on this wall: the copy is on top of the original. Drag it where it goes.'
      : act === 'klink' ? 'A linked copy, in the nearest free space: change one and they all change.' : 'A copy of its own, in the nearest free space.'); return;
  }
  if (fr && act === 'kunlink') { fr.link = newId('k'); changed(false); rerender(); toast('Unlinked: this one changes on its own now.'); return; }
  if (fr && act === 'kdel') { const back = nodeParent(studio.node); r.frames = r.frames.filter(x => x !== fr); goNode(back); changed(true); return; }
  if (act === 'allwalls') {              // the other walls take this one's finish and its mouldings, linked to these
    const mine = r.frames.filter(f => f.wall === wid);
    r.frames = mine.slice();
    for (const w of WALL_IDS) if (w !== wid) {
      r.walls[w] = JSON.parse(JSON.stringify(cfg));
      for (const f of mine) { const c = JSON.parse(JSON.stringify(f)); c.id = newId('f'); c.wall = w; copyLinked(f, c, r); r.frames.push(c); }
    }
    changed(true); toast('All four walls now match this one. Undo, at the top, puts them back.'); return;
  }
  const f = t.dataset.slot ? finOf(z, t.dataset.slot) : null;
  if (!f) return;
  if (act === 'ftype') {
    f.type = t.dataset.v;
    if (f.type === 'image' && !f.img) {
      const { shopWp, mine } = wallpapers();
      if (shopWp[0]) applyShopPaper(f, shopWp[0]); else if (mine[0]) { f.img = { ...mine[0] }; } else f.type = 'image';
    }
    changed(true); rerender(); return;
  }
  if (act === 'fcolor') {                 // any colour drops a shop's ready-made paint; a mixed one keeps its base and code
    const h = hexVal(); if (!h) return; f.color = h;
    if (f.paint && f.paint.mix) f.paint.color = h; else f.paint = null;
    changed(true); if (type !== 'input') rerender(); return;
  }
  if (act === 'pickpaint') {             // a ready-made colour sets the wall's colour; one mixed in the shop keeps it and asks for the code
    const slot = t.dataset.slot;
    pickMaterial({ kind: 'paint', title: 'Paint', cur: f.paint && f.paint.ref, none: ['Your own colour', 'Not from a shop: type any colour code in the panel'],
      onPick: (p) => {
        if (!p) f.paint = null;
        else if (p.paint.mix) f.paint = cleanPaint({ ref: p.ref, name: p.name, shop: shopName(p), url: p.url, price: p.price, ...p.paint, mix: true, color: f.color, code: f.paint && f.paint.mix ? f.paint.code : '' });
        else { f.color = p.color; f.paint = cleanPaint({ ref: p.ref, name: p.name, shop: shopName(p), url: p.url, price: p.price, color: p.color, ...p.paint }); }
        changed(true); renderPane();
        if (p && p.paint.mix) { const c = $('pane').querySelector(`[data-act="fcode"][data-slot="${slot}"]`); if (c && !c.value) c.focus(); }
      } });
    return;
  }
  if (act === 'fcode' && type === 'change' && f.paint && f.paint.mix) { f.paint.code = t.value.trim().slice(0, 40); changed(true); rerender(); return; }
  if (act === 'fbase') { f.base = t.checked ? anyBase() : null; changed(true); rerender(); return; }
  if (act === 'pickbase' && f.base) {
    pickMaterial({ kind: 'paint', title: 'Paint under the wallpaper', list: allProducts().filter(p => p.kind === 'paint' && p.paint && !p.paint.mix),
      cur: f.base.ref !== 'base:any' ? f.base.ref : null, none: ['Any paint', `${uCover(10)} and ${uVol(4)} tins assumed`],
      onPick: (p) => { f.base = p ? cleanPaint({ ref: p.ref, name: p.name, shop: shopName(p), url: p.url, price: p.price, color: p.color, ...p.paint, coats: f.base.coats }) : anyBase(f.base.coats); changed(true); renderPane(); } });
    return;
  }
  if (act === 'fbasecoats' && type === 'change' && f.base) { const n = parseInt(t.value, 10); if (n >= 1 && n <= 4) f.base.coats = n; changed(true); rerender(); return; }
  if (act === 'fcolor2') { f.color2 = t.value; changed(true); return; }
  if (act === 'fpattern' && type === 'change') { f.pattern = t.value; changed(true); return; }
  if (act === 'fsize' && type === 'change') {
    const v = +t.value, key = f.type === 'pattern' ? 'tile' : f.type === 'panel' ? 'board' : 'imgW';
    if (v >= 3 && v <= 400) f[key] = v; changed(true); rerender(); return;
  }
  if (act === 'pickpaper') {             // the shops' papers, the images you uploaded, or a new upload
    pickMaterial({ kind: 'wallpaper', title: 'Wallpaper', list: [...wallpapers().shopWp, ...myPapers()], cur: f.img && (f.img.ref || 'mine:' + f.img.src),
      onPick: (p) => {
        if (p.mine) { f.img = { ...p.mine }; f.imgW = p.mine.width; } else applyShopPaper(f, p);
        f.type = 'image'; changed(true); renderPane();
      },
      upload: async (file) => {
        toast('Uploading…');
        try {
          const up = await uploadFile(file), aspect = await imageAspect(file);
          f.img = cleanImg({ src: '/_blob/' + up.id, aspect, width: 60, name: file.name.slice(0, 80) }); f.imgW = 60; f.type = 'image';
          $('toast').hidden = true; changed(true); renderPane();
        } catch (er) { toast(uploadError(er)); }
      } });
    return;
  }
}
function applyShopPaper(f, p) {
  const wp = p.wallpaper;
  f.img = cleanImg({ src: '/_blob/' + wp.tile, aspect: wp.aspect, width: wp.width, mural: wp.mural, name: p.name, ref: p.ref, shop: p.shop, url: p.url, price: p.price, unit: wp.unit, rollW: wp.rollW, rollL: wp.rollL });
  f.imgW = wp.width;
}
function parseHex(v) {
  v = String(v || '').trim().toLowerCase();
  let m = v.match(/^#?([0-9a-f]{6})$/); if (m) return '#' + m[1];
  m = v.match(/^#?([0-9a-f]{3})$/); if (m) return '#' + [...m[1]].map(c => c + c).join('');
  m = v.match(/^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/);
  if (m) return '#' + [m[1], m[2], m[3]].map(n => Math.min(255, +n).toString(16).padStart(2, '0')).join('');
  return null;
}
for (const ev of ['click', 'change', 'input']) $('pane').addEventListener(ev, paneEvent);
$('pane').addEventListener('keydown', (e) => { const l = e.target.closest('label[for^="up-"]'); if (l && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); $(l.htmlFor).click(); } });

/* ---------- Furniture: add, inspect, rotate ---------- */
/* Add furniture, and "Find what fits" for a space to fill (opts.space: its item's id; spaces.js): then only what fits in it, turned
   either way, the ones that fill it most first, and "Put it here" puts one in its place. Both filter by category (the chips), and by
   colour, price and shop (furnFilters, spaces.js). */
function pickFurnitureDialog(opts = {}) {
  const sp = opts.space ? findItem(opts.space) : null, space = sp && sp.it.p.kind === SPACE_KIND ? sp.it.p : null;
  let sel = { group: 'all', kind: 'all' }, q = '';
  const filt = { colour: 'all', price: 0, shop: '' };
  const PLACED = GROUPS.filter(([, , ks]) => ks.every(k => KINDS[k]));        // what goes in a room: furniture, lights, decoration
  const pool = allProducts().filter(p => placeable(p) && (!space || fitsIn(p, space)));
  const draw = () => {
    groupChips($('pick-chips'), PLACED, sel, 'pk');
    const list = pool.filter(p => inGroup(p, sel) && furnMatch(p, filt) && (!q || (p.name + ' ' + p.shop).toLowerCase().includes(q)));
    if (space) list.sort((a, b) => spaceUse(b, space) - spaceUse(a, space));
    const g = $('pick-grid');
    g.innerHTML = list.map((p, i) => productCard(p, space ? `<button type="button" class="btn small primary" data-put="${esc(p.ref)}">Put it here</button>`
      : `<button type="button" class="btn small primary" data-add="${esc(p.ref)}">Add</button>`, i)).join('')
      || `<p class="note">${space ? (pool.length ? 'Nothing that fits matches these filters.' : 'Nothing in the catalogue fits in this space. Make it bigger, or try Fill the gap.') : 'No products match.'}</p>`;
    [...g.querySelectorAll('.card')].forEach((c, i) => { c.querySelector('[data-name]').textContent = list[i].name; c.querySelector('[data-shop]').textContent = list[i].shop; });
    wirePreviews(g, list);
    gridDisclosure(g, list);
    if (space) $('pick-count').textContent = `${list.length} of ${pool.length} that fit${list.length === 1 ? 's' : ''}, turned either way, the ones that fill it most first.`;
  };
  const box = openDialog(`<div class="dlg-top"><div class="dlg-h"><h2 id="dlg-title">${space ? `What fits in ${uDims(space.w, space.d, space.h)}` : 'Add furniture'}</h2><button type="button" class="btn small" data-close>Done</button></div>
    <label class="in" for="pick-q"><input id="pick-q" type="search" placeholder="Search products or shops" aria-label="Search products or shops"></label>
    <div class="chip-rows" id="pick-chips"></div><div class="mk-bar" id="pick-filters">${furnFilters(pool, filt)}</div>${space ? '<p class="note" id="pick-count"></p>' : ''}</div>
    <div class="grid" id="pick-grid" style="grid-template-columns:repeat(auto-fill,minmax(170px,1fr))"></div>`,
  (e) => {
    const g = e.target.closest('[data-pk-group]'); if (g) { sel = { group: g.dataset.pkGroup, kind: 'all' }; draw(); return; }
    const k = e.target.closest('[data-pk-kind]'); if (k) { sel = { ...sel, kind: k.dataset.pkKind }; draw(); return; }
    const a = e.target.closest('[data-add]'); if (a) { addProduct(a.dataset.add); toast('Added to the room. Drag it into place.'); return; }
    const pt = e.target.closest('[data-put]'); if (pt) { closeDialog(); putInSpace(pt.dataset.put, opts.space); }
  }, null, { full: true });
  box.oninput = (e) => { if (e.target.id === 'pick-q') { q = e.target.value.trim().toLowerCase(); draw(); } };
  box.onchange = (e) => { if (readFurnFilter(e.target, filt)) draw(); };
  $('dlg-box').style.width = 'min(860px, 100%)';
  draw();
}

/* ---------- Picking a material: flooring, paint, wallpaper, moulding ---------- */
/* What tells one material's products apart, for the dialog's one row of filters (shown when there are two kinds or more). */
/* A paint's colour family, worked out from its colour alone, so every brand's chart sorts the same way: near-greys by how light
   they are, warm muted colours as beiges and browns, the rest by hue (light reds are pinks). For the pickers' and the Catalogue's
   chips; a paint mixed to any code in the shop is 'any'. */
const PAINT_FAMILIES = [['white', 'Whites'], ['grey', 'Greys and blacks'], ['neutral', 'Beiges and browns'], ['yellow', 'Yellows'], ['orange', 'Oranges'],
  ['red', 'Reds'], ['pink', 'Pinks'], ['purple', 'Purples'], ['blue', 'Blues'], ['green', 'Greens']];
const FAMILY_DOTS = { white: '#f3f0e8', grey: '#8e9193', neutral: '#c4a684', yellow: '#efcd55', orange: '#e48a3e', red: '#c0392f', pink: '#e7a2b4', purple: '#8566a6', blue: '#4b7db3', green: '#5c9a5a' };
function paintFamily(hex) {
  const n = parseInt(String(hex).slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), c = max - min, l = (max + min) / 2, s = c === 0 ? 0 : c / (1 - Math.abs(2 * l - 1));
  const h = c === 0 ? 0 : 60 * (max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4);
  if (c < 0.06 || s < 0.08) return l > 0.85 ? 'white' : 'grey';
  if (l > 0.87 && c < 0.13) return 'white';                                  // off-whites with a hint of colour
  if (h >= 14 && h < 52 && (s < 0.4 || l < 0.4 || (l > 0.78 && s < 0.75))) return 'neutral';
  if (h < 12 || h >= 342) return l > 0.7 ? 'pink' : 'red';
  if (h < 40) return 'orange';
  if (h < 68) return 'yellow';
  if (h < 168) return 'green';
  if (h < 248) return 'blue';                                                // lavender-blues stay blue; violets and lilacs are purple
  if (h < 315) return 'purple';
  return l > 0.55 ? 'pink' : 'red';
}
const famCache = new Map();
const paintFam = (p) => (p.paint && p.paint.mix ? 'any' : famCache.get(p.color) || (famCache.set(p.color, paintFamily(p.color)), famCache.get(p.color)));
const famDot = (k) => `<span class="dot" style="background:${FAMILY_DOTS[k] || 'linear-gradient(90deg,#ece6d8,#c9d6cf,#e3b9a8,#b4c3d3)'}" aria-hidden="true"></span>`;
const FAMILY_NAME = Object.fromEntries(PAINT_FAMILIES);
/* The order a material's filter chips come in, where it matters. */
const FACET_ORDER = { paint: [...PAINT_FAMILIES.map(([k]) => k), 'any'] };
const MATERIAL_FACETS = {
  flooring: (p) => [p.flooring.surface, FLOOR_SURFACES[p.flooring.surface]],
  paint: (p) => { const k = paintFam(p); return [k, k === 'any' ? 'Any colour, mixed in the shop' : FAMILY_NAME[k]]; },
  wallpaper: (p) => (p.mine ? ['mine', 'Your images'] : p.wallpaper.mural ? ['mural', 'Murals'] : ['roll', 'By the roll']),
  moulding: (p) => [p.moulding.shape, MOULD_SHAPES[p.moulding.shape]],
  board: (p) => [p.board.material, BOARD_MATERIALS[p.board.material]],
};
/* Choices that aren't a shop's, in the same pickers as the shops' products: the floors Kobo draws, and the wallpaper images
   you uploaded. (Paint has no such list: until a paint shop is in Kobo, the provisional Kobo Paint brand stands in.) */
const floorPics = new Map();
function floorPic(k) {                    // a small picture of a built-in floor, cut from the texture the 3D uses
  if (!floorPics.has(k)) {
    const c = document.createElement('canvas'); c.width = c.height = 192;
    c.getContext('2d').drawImage(floorTexture(k).image, 0, 0, 1024, 1024, 0, 0, 192, 192);
    floorPics.set(k, c.toDataURL('image/jpeg', 0.82));
  }
  return floorPics.get(k);
}
const koboFloors = () => Object.entries(FLOORS).map(([k, [name]]) => ({ ref: 'kobo:floor:' + k, kind: 'flooring', kobo: k, name, shop: 'Kobo basics', color: '#c8b49a', price: null, url: null,
  flooring: { pic: floorPic(k), surface: k === 'tile' ? 'tile' : k === 'carpet' ? 'carpet' : 'wood' } }));
const myPapers = () => wallpapers().mine.map(m => ({ ref: 'mine:' + m.src, kind: 'wallpaper', mine: m, name: m.name, shop: 'Your image', price: null, url: null,
  wallpaper: { tile: m.src.slice(7), mural: m.mural, width: m.width } }));
/* What the home in the studio uses, for the pickers' "In this home": first what was picked for it lately, newest first (home.recent,
   kept by noteUsed), then the rest of what it uses, room by room. Only products in the picker's own list, at most eight. */
const MATERIAL_PLURAL = { wallpaper: 'wallpapers', paint: 'paints', moulding: 'mouldings', flooring: 'floors', board: 'boards' };
function usedRefs(h, kind) {
  const out = [], finish = (f) => {
    if (kind === 'paint') out.push(f.type === 'image' ? f.base && f.base.ref : (f.type === 'paint' || f.type === 'panel') && f.paint && f.paint.ref);
    if (kind === 'wallpaper' && f.type === 'image' && f.img) out.push(f.img.ref || 'mine:' + f.img.src);
  };
  for (const r of h.rooms) {
    if (kind === 'flooring') out.push(r.flooring ? r.flooring.ref : 'kobo:floor:' + r.floor);
    for (const wid of WALL_IDS) {
      const cfg = r.walls[wid], split = cfg.layout === 'split';
      finish(cfg.lo.f); if (split) finish(cfg.hi.f);
      if (split && cfg.rail && kind === 'paint' && cfg.trimPaint) out.push(cfg.trimPaint.ref);
      if (split && cfg.rail && kind === 'moulding' && cfg.railStyle === 'straight' && cfg.railM) out.push(cfg.railM.ref);
    }
    for (const fr of r.frames) {
      if (kind === 'moulding' && fr.style === 'mould' && fr.moulding) out.push(fr.moulding.ref);
      if (kind === 'paint' && fr.style !== 'soft' && fr.paint) out.push(fr.paint.ref);
      if (fr.style !== 'soft' && fr.inner) finish(fr.inner);
    }
    if (kind === 'board') for (const it of r.items) if (it.p.make) out.push(it.p.make.main, it.p.make.back);
  }
  return out.filter(Boolean);
}
function recentIn(kind, all) {
  const h = studio && studio.home; if (!h) return [];
  const byRef = new Map(all.map(p => [p.ref, p]));
  return [...new Set([...(h.recent || []), ...usedRefs(h, kind)])].map(ref => byRef.get(ref)).filter(Boolean).slice(0, 8);
}
/* A material picked for the person's own home goes to the front of its recent list; the change that follows the pick saves it. */
function noteUsed(ref) {
  const h = studio && studio.mode === 'edit' && studio.home;
  if (h && ref) h.recent = cleanRecent([ref, ...(h.recent || [])]);
}
/* The shops' products of one material as option cards: search, filters, tap one to choose it. Full screen on phones. With nothing
   searched or filtered, what the home uses comes first ("In this home"), then everything. A moulding's card is its measured drawing;
   with a mouse on it, the strip in wood as the 3D draws it (productPreview, made when the picker opens and kept).
   o: { kind, title, cur: the chosen ref, list: the products (default: all of that kind), none: [label, note] for "not from a shop",
   upload(file): offers a card to upload your own, onPick(product, or null for none) } */
function pickMaterial(o) {
  const all = (o.list || allProducts().filter(p => p.kind === o.kind)).filter(p => p[o.kind]);
  const order = FACET_ORDER[o.kind], facets = new Map([...new Map(all.map(MATERIAL_FACETS[o.kind]))].sort((a, b) => (order ? order.indexOf(a[0]) - order.indexOf(b[0]) : 0)));
  const fromShops = all.some(p => p.ref.startsWith('shop:'));
  const here = recentIn(o.kind, all), wood = o.kind === 'moulding' && matchMedia('(hover: hover) and (pointer: fine)').matches;
  let facet = 'all', q = '', limit = PAGE;
  const draw = () => {
    const found = all.filter(p => (facet === 'all' || MATERIAL_FACETS[o.kind](p)[0] === facet)
      && (!q || [p.name, p.shop, p.line, p.material, p.paint && p.paint.code].join(' ').toLowerCase().includes(q)));
    const list = found.slice(0, limit), recent = facet === 'all' && !q ? here : [], shown = [...recent, ...list];
    const extra = (on, inner, label, note, attrs) => `<button type="button" class="opt" ${attrs} aria-pressed="${on}"><span class="pic"><span class="plan" aria-hidden="true">${inner}</span>${on ? '<span class="pill live on">✓ Chosen</span>' : ''}</span>
      <span class="body"><span class="t">${esc(label)}</span><span class="meta">${esc(note)}</span></span></button>`;
    const up = o.upload && (facet === 'all' || facet === 'mine') && !q ? extra(false, '+', 'Upload a photo of a sample', 'One repeat, cut so it tiles, or a whole mural', 'data-upload') : '';
    const none = o.none && facet === 'all' && !q ? extra(!o.cur, '—', o.none[0], o.none[1], 'data-pick=""') : '';
    const card = (p, i) => {
      const on = p.ref === o.cur, m = o.kind === 'moulding' && p.moulding;
      return `<button type="button" class="opt" data-pick="${esc(p.ref)}" aria-pressed="${on}"><span class="pic"${m ? ` data-tex="${i}"` : ''}>${m ? `<span class="plan">${profileTech(m)}</span>${wood ? '<img class="pv" alt="">' : ''}` : productPic(p)}${on ? '<span class="pill live on">✓ Chosen</span>' : ''}</span>
      <span class="body"><span class="t" data-name></span><span class="meta" data-shop></span><span class="meta"><span class="num">${productDims(p)}</span>${productPrice(p)}</span></span></button>`;
    };
    const head = (t) => `<h3 class="sec-h opts-h">${t}</h3>`;
    const g = $('pick-grid');
    g.innerHTML = (recent.length ? head('In this home') + recent.map(card).join('') + head(`All ${MATERIAL_PLURAL[o.kind] || 'of them'}`) : '')
      + up + none + list.map((p, i) => card(p, recent.length + i)).join('') + moreRow(found.length - list.length, 'data-more')
      + (!found.length && (facet !== 'all' || q) ? '<p class="note" style="grid-column:1/-1">Nothing matches. Try another word or filter.</p>' : '')
      + (!fromShops && facet === 'all' && !q ? `<p class="note" style="grid-column:1/-1">No shop has listed ${MATERIALS[o.kind].toLowerCase()} yet. Shops can list theirs under For shops.</p>` : '');
    [...g.querySelectorAll('[data-name]')].forEach((el, i) => { el.textContent = shown[i].name; });
    [...g.querySelectorAll('[data-shop]')].forEach((el, i) => { el.textContent = shopName(shown[i]); });
    if (wood) for (const pic of g.querySelectorAll('.pic[data-tex]')) {
      const img = pic.querySelector('img.pv');
      productPreview(shown[+pic.dataset.tex], '3q').then(url => { img.src = url; img.classList.add('ready'); }).catch(() => {});
    }
    for (const b of $('dlg-box').querySelectorAll('[data-facet]')) b.setAttribute('aria-pressed', b.dataset.facet === facet);
  };
  const box = openDialog(`<div class="dlg-top"><div class="dlg-h"><h2 id="dlg-title">${esc(o.title)}</h2><button type="button" class="btn small" data-close>Close</button></div>
    <label class="in" for="pick-q"><input id="pick-q" type="search" placeholder="Search by name or shop${o.kind === 'paint' ? ', or a colour code' : ''}" aria-label="Search ${esc(o.title.toLowerCase())}"></label>
    ${facets.size > 1 ? `<div class="chips">${[['all', 'All'], ...facets].map(([k, n]) => `<button type="button" class="chip" data-facet="${esc(k)}" aria-pressed="${k === 'all'}">${o.kind === 'paint' && k !== 'all' ? famDot(k) : ''}${esc(n)}</button>`).join('')}</div>` : ''}</div>
    <div class="opts" id="pick-grid"></div>${o.upload ? '<input type="file" id="pick-up" class="vh" accept="image/*">' : ''}`,
  (e) => {
    const c = e.target.closest('[data-facet]'); if (c) { facet = c.dataset.facet; limit = PAGE; draw(); return; }
    if (e.target.closest('[data-more]')) {                // the next page; the focus goes to its first card
      const at = $('pick-grid').querySelectorAll('[data-pick]').length; limit += PAGE; draw();
      $('pick-grid').querySelectorAll('[data-pick]')[at]?.focus({ preventScroll: true }); return;
    }
    if (e.target.closest('[data-upload]')) { $('pick-up').click(); return; }
    const b = e.target.closest('[data-pick]'); if (!b) return;
    const p = b.dataset.pick ? all.find(x => x.ref === b.dataset.pick) : null;
    if (b.dataset.pick && !p) return;
    closeDialog(); if (p) noteUsed(p.ref); o.onPick(p);
  }, null, { full: true });
  box.oninput = (e) => { if (e.target.id === 'pick-q') { q = e.target.value.trim().toLowerCase(); limit = PAGE; draw(); } };
  box.onchange = (e) => { if (e.target.id === 'pick-up' && e.target.files[0]) { const file = e.target.files[0]; closeDialog(); o.upload(file); } };
  box.style.width = 'min(860px, 100%)';
  draw();
}
/* In a pane: the chosen material as one field (its picture, name, shop and price) that opens the picker.
   cur: { thumb: the thumb's style, html: inside it, name, sub } (names are untrusted: set as text), or null and empty: [line, small line]. */
function pickField(label, act, attrs, cur, empty) {
  return `<div class="field">${label ? `<span>${label}</span>` : ''}<button type="button" class="pickf" data-act="${act}" ${attrs} aria-haspopup="dialog">
    <span class="thumb" style="${cur && cur.thumb || ''}">${cur && cur.html || ''}</span>
    <span class="tx">${cur ? `<b data-fill="${fills.push(cur.name) - 1}"></b><small data-fill="${fills.push(cur.sub) - 1}"></small>` : `<b>${esc(empty[0])}</b><small>${esc(empty[1])}</small>`}</span>
    <svg class="chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button></div>`;
}
const MIX_SWATCH = 'background:linear-gradient(90deg,#ece6d8 0 20%,#c9d6cf 20% 40%,#e3b9a8 40% 60%,#b4c3d3 60% 80%,#efe0b0 80%)';
const subLine = (...parts) => parts.filter(Boolean).join(' · ');
const priceEach = (price, per) => (price !== null && price !== undefined ? `${euro(price)} ${per}` : '');
const inShops = (n, what) => `${n} ${what} in the shops`;
function addProduct(ref, product = null) {
  if (!studio || studio.mode !== 'edit') return;
  const p = product || allProducts().find(x => x.ref === ref); if (!p) return;
  if (!studio.room) { toast('Pick a room first, then add furniture to it.'); return; }
  const r = studio.room, it = { id: newId('i'), x: 0, z: 0, rot: 0, p: cleanProduct(p) };
  track('add_to_room', { item_id: gaRef(p.ref), item_category: p.kind });
  ctx(r);
  const c = freeSpot(r, it); it.x = c.x; it.z = c.z;
  r.items.push(it);
  syncItems(); selectItem(it.id); changed(false);
  if (studio.tab === 'room') renderPane();
}
/* The free spot nearest the middle of the room, so a new piece doesn't land inside another one. Rugs go anywhere. */
function freeSpot(r, it) {
  const f = (i) => (i.rot % 2 ? { w: i.p.d, d: i.p.w } : { w: i.p.w, d: i.p.d }), me = f(it);
  const rects = r.items.filter(o => o !== it && o.p.kind !== 'rug').map(o => { const g = f(o); return [o.x - g.w / 2, o.x + g.w / 2, o.z - g.d / 2, o.z + g.d / 2]; });
  if (it.p.kind === 'rug') return clampItem(r, it);
  let best = null;
  for (let x = -r.w / 2 + me.w / 2; x <= r.w / 2 - me.w / 2 + 1e-6; x += 0.05) for (let z = -r.l / 2 + me.d / 2; z <= r.l / 2 - me.d / 2 + 1e-6; z += 0.05) {
    if (rects.some(([a, b, c, d]) => x - me.w / 2 < b - 0.01 && x + me.w / 2 > a + 0.01 && z - me.d / 2 < d - 0.01 && z + me.d / 2 > c + 0.01)) continue;
    const dd = x * x + z * z; if (!best || dd < best.d) best = { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, d: dd };
  }
  return best || clampItem(r, it);
}
/* ---------- Measure and Paint (the tool switch beside the view) ---------- */
engineHooks.onToolTap = (t, hit) => {
  if (!studio) return;
  if (t === 'measure') {
    if (!hit) return;
    if (studio.measure.length >= 2) studio.measure = [];          // a third tap starts a new measurement
    studio.measure.push({ point: hit.point, normal: hit.normal, name: faceName(hit) });
    const [a, b] = studio.measure;
    if (!b) drawMeasure([a.point], null, '');
    else { const m = measureBetween(a, b); drawMeasure([a.point, b.point], [m.from, m.to], uLen(m.d)); }
    renderProps(); return;
  }
  if (t === 'paint') {
    const s = hit && surfaceOf(hit), f = s && s.item && findItem(s.item);
    if (!s || (f && f.it.p.kind === SPACE_KIND)) { toast('Tap a wall or a piece of furniture.'); return; }
    const P = studio.paint, i = P.surfaces.findIndex(x => sameSurface(x, s));
    if (i >= 0) P.surfaces.splice(i, 1); else P.surfaces.push(s);
    renderProps();
  }
};
function faceName(hit) {
  if (hit.item) { const f = findItem(hit.item); return f ? f.it.p.name : 'Furniture'; }
  if (hit.wall) return WALL_NAMES[hit.wall];
  return hit.floor ? 'Floor' : 'Surface';
}
/* What a paint tap chose: a whole wall, or the part tapped when the wall is split, or a piece of furniture. */
function surfaceOf(hit) {
  if (hit.item) return { item: hit.item };
  if (!hit.wall) return null;
  const r = roomById(hit.room), cfg = r && r.walls[hit.wall]; if (!cfg) return null;
  return { room: r.id, wid: hit.wall, part: cfg.layout !== 'split' ? 'all' : hit.point.y < Math.min(cfg.split, r.h) ? 'lo' : 'hi' };
}
const sameSurface = (a, b) => a.item ? a.item === b.item : a.room === b.room && a.wid === b.wid && a.part === b.part;
/* Name, room and area of a chosen surface as the home is now; null when it has been removed. */
function surfaceInfo(s) {
  if (s.item) { const f = findItem(s.item); return f && { name: f.it.p.name, where: f.r.name, area: furnitureArea(f.it, f.r), mark: { r: f.r, it: f.it } }; }
  const r = roomById(s.room); if (!r) return null;
  const cfg = r.walls[s.wid], sp = Math.min(cfg.split, r.h), part = cfg.layout === 'split' ? s.part : 'all';
  const [z0, z1] = part === 'lo' ? [0, sp] : part === 'hi' ? [sp, r.h] : [0, r.h];
  return { name: WALL_NAMES[s.wid] + (part === 'hi' ? ', top part' : part === 'lo' ? ', bottom part' : ''), where: r.name, area: wallPartArea(r, s.wid, z0, z1), mark: { r, wid: s.wid, z0, z1 } };
}
/* How much of a piece of furniture you'd paint, in m². The model is the piece's box: p.w and p.d across, p.h high, in metres.
   TODO: this counts the top and all four sides. A back pushed against a wall never gets painted, and open shelves have
   insides that do. Decide which faces count: check whether the piece touches a wall (fp(it) gives its footprint after
   rotation, room.w and room.l the room; it.x and it.z are its centre), and whether p.kind (for example 'shelf') adds more. */
function furnitureArea(it, room) {
  const { w, d, h } = it.p;
  return w * d + 2 * (w + d) * h;
}
/* The surfaces chosen with Paint that still exist, their area in m², the litres for the coats asked and the tins to buy. */
function paintSums() {
  const P = studio.paint, rows = P.surfaces.map(s => ({ s, i: surfaceInfo(s) })).filter(x => x.i);
  const area = rows.reduce((t, x) => t + x.i.area, 0), litres = area * P.coats / P.coverage;
  return { rows, area, litres, tins: area > 0.01 ? Math.ceil(litres / P.tinL - 1e-6) : 0 };
}
function toolPanel(el) {
  const P = studio.paint, head = (t) => `<div style="display:flex;justify-content:space-between;gap:8px;align-items:start"><h3>${t}</h3><button type="button" class="btn small" data-tl="close" aria-label="Back to Select">×</button></div>`;
  const names = [];        // untrusted names (furniture, rooms), set as text below
  const fill = (t) => `data-tf="${names.push(t) - 1}"`;
  if (tool === 'measure') {
    const [a, b] = studio.measure, m = b && measureBetween(a, b);
    el.innerHTML = head('Measure') + (!a ? '<p class="note">Tap a face: a wall, the side of a piece of furniture, the floor. Then tap a second face.</p>'
      : `${m ? `<div class="measure">${uLen(m.d)}</div>` : ''}<dl class="kv"><dt>From</dt><dd ${fill(a.name)}></dd>${b ? `<dt>To</dt><dd ${fill(b.name)}></dd>` : ''}</dl>
        <p class="note">${!b ? 'Now tap the second face.' : m.along ? 'Both points are on the same face, so this is the straight line between them.' : 'Measured straight out from the first face, so for two faces that look at each other it doesn’t matter where on the second you tap.'}</p>
        ${b ? '<p class="note">Tap again to start a new measurement.</p>' : ''}`);
  } else {
    const { rows, area, litres, tins } = paintSums();
    P.surfaces = rows.map(x => x.s);
    markSurfaces(rows.map(x => x.i.mark));
    const fmt = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 1 });
    const field = (label, k, v, attrs, unit) => `<label class="field"><span>${label}</span><span class="in"><input type="number" inputmode="decimal" data-tl="${k}" value="${v}" ${attrs}><span class="u">${unit}</span></span></label>`;
    el.innerHTML = head('Paint') + (!rows.length ? '<p class="note">Tap walls or furniture to add them. Tap one again to take it off.</p>'
      : `<div class="list">${rows.map((x, n) => `<div class="surf"><span class="tx"><b ${fill(x.i.name)}></b><small ${fill(x.i.where)}></small></span><span class="num">${uArea(x.i.area)}</span><button type="button" class="btn small" data-tl="off" data-n="${n}" aria-label="Take off">×</button></div>`).join('')}</div>`)
      + `<div class="fields two">${field('Coats', 'coats', P.coats, 'min="1" max="4" step="1"', '')}${imperial() ? field('Covers', 'coverage', Math.round(P.coverage * GALLON / SQFT), 'min="80" max="1000" step="5"', 'sq ft/gal') + field('Tin size', 'tinL', +(P.tinL / GALLON).toFixed(2), 'min="0.03" max="8" step="0.05"', 'gal')
        : field('Covers', 'coverage', P.coverage, 'min="2" max="25" step="0.5"', 'm²/L') + field('Tin size', 'tinL', P.tinL, 'min="0.1" max="30" step="0.25"', 'L')}</div>`
      + (rows.length ? `<div class="total"><span>${tins} tin${tins === 1 ? '' : 's'} of ${uVol(P.tinL)}</span><span class="num">${uVol(litres, 1)}</span></div>
        <p class="note">${uArea(area)} × ${P.coats} coat${P.coats === 1 ? '' : 's'} ÷ ${uCover(P.coverage)}. Windows and doors left out. The tin says how much it covers: wall paint is often ${imperial() ? '400 to 500 sq ft/gal' : '10–12 m²/L'}, furniture paint more.</p>` : '');
  }
  for (const n of el.querySelectorAll('[data-tf]')) n.textContent = names[+n.dataset.tf] || '';
}
function toolEvent(e) {
  const t = e.target.closest('[data-tl]'); if (!t) return;
  const k = t.dataset.tl, P = studio.paint;
  if (e.type === 'click' && k === 'close') { useTool('select'); return; }
  if (e.type === 'click' && k === 'off') { P.surfaces.splice(+t.dataset.n, 1); renderProps(); return; }
  if (e.type === 'change' && (k === 'coats' || k === 'coverage' || k === 'tinL')) {
    const lim = { coats: [1, 4, 2], coverage: [2, 25, 10], tinL: [0.1, 30, 4] }[k];
    const per = imperial() ? { coverage: SQFT / GALLON, tinL: GALLON }[k] || 1 : 1;      // sq ft/gal and gal, back to m²/L and L
    P[k] = clamp(+t.value * per || lim[2], lim[0], lim[1]); if (k === 'coats') P.coats = Math.round(P.coats);
    setTimeout(() => {                  // after focus has moved on (change fires first): redraw, and keep the cursor where Tab took it
      const a = document.activeElement, nk = a && $('props').contains(a) && a.dataset.tl;
      renderProps();
      if (nk) $('props').querySelector(`[data-tl="${nk}"]`)?.focus();
    }, 0);
  }
}
/* The piece's or the tool's panel, then where it shows: on phones it takes the sheet's place, and the sheet's line follows it. */
function renderProps() {
  drawProps();
  side.classList.toggle('with-props', !$('props').hidden && $('props').parentNode === side);
  renderPeek();
}
function drawProps() {
  const el = $('props'), toolOn = !!studio && tool !== 'select';
  el.classList.toggle('tool', toolOn);
  if (toolOn) { el.hidden = false; toolPanel(el); return; }
  const found = studio && selId && findItem(selId), it = found && found.it;
  if (!it) { el.hidden = true; return; }
  const edit = studio.mode === 'edit', locked = !!it.locked, p = it.p, canSize = edit && p.editable && !locked;
  if (p.kind === SPACE_KIND) { el.hidden = false; el.innerHTML = spaceProps(it, edit); $('pr-name').textContent = 'Space to fill'; return; }     // spaces.js
  /* What it costs, at the top right: to make it (How it's made's total, when its boards have prices), or the shop's price (a shop's
     flat-pack Kobo takes apart, like IKEA's KALLAX, too). */
  const kit = canTakeApart(p) ? pieceKit(p) : null, how = !!kit, made = kit && !kit.bought ? kit.cost.reduce((t, c) => t + c.amount, 0) : 0;
  const cost = made > 0 ? `${euro(made)} <small>to make</small>` : (!kit || kit.bought) && p.price !== null ? euro(p.price) : '';
  el.hidden = false;
  el.innerHTML = `<div class="pr-head"><div class="pr-top"><h3 id="pr-name"></h3><button type="button" class="btn small" data-pr="close" aria-label="Close">×</button></div>
      ${cost || how ? `<div class="head-act">${cost ? `<span class="price">${cost}</span>` : ''}${how ? `<button type="button" class="btn small primary" data-pr="how">${icon('hammer', 15)}See how it’s made</button>` : ''}</div>` : ''}</div>
    ${p.photo ? `<img alt="" src="${assetSrc(p.photo)}" style="border-radius:10px;aspect-ratio:4/3;object-fit:cover;width:100%;background:var(--surface-2)" onerror="this.remove()">` : ''}
    ${p.ref.startsWith('shop:') && (allProducts().find(x => x.ref === p.ref) || {}).curated ? '<p class="note">Copied from the shop’s website by Kobo. Check the link for today’s price.</p>' : ''}
    <dl class="kv"><dt>Shop</dt><dd id="pr-shop"></dd><dt>Size</dt><dd class="num">${uDims(p.w, p.d, p.h)}</dd></dl>
    ${shopLink(p.url, p.ref, "See it in the shop ↗", " class=\"btn small\"", "")}${linkDisclosure(p.url, p.ref)}
    ${how && edit && !studio.share && !studio.version && piecesOn() && S.uid ? `<button type="button" class="btn small" data-pr="publish">${it.piece ? 'Update the project' : 'Publish as a project'}</button>` : ''}
    ${canSize ? `<div class="fields">${lenField('Width', 'pw', p.w, 'data-k="w" min="5" max="800"', '', 'in')}${lenField('Depth', 'pw', p.d, 'data-k="d" min="5" max="800"', '', 'in')}${lenField('Height', 'pw', p.h, 'data-k="h" min="1" max="400"', '', 'in')}</div>
      <div class="swatches">${PRESETS.map(([n, c]) => `<button type="button" class="dot" data-pr="color" data-v="${c}" title="${n}" aria-label="${n}" aria-pressed="${p.color === c}" style="background:${c}"></button>`).join('')}<label class="in" style="width:44px"><input type="color" data-pr="colorpick" value="${p.color}" aria-label="Any colour" style="height:26px;padding:2px;border:0"></label></div>` : ''}
    ${edit && !locked && p.kind === 'lamp' ? lampLightHtml(it) : ''}
    ${edit ? `${lockBox('data-pr="lock"', locked, 'Lock in place')}${locked ? '<p class="note">Locked: it can’t be dragged, rotated, resized, recoloured or removed. Untick to change it.</p>' : ''}
      <div style="display:flex;gap:6px;flex-wrap:wrap">${locked ? '' : '<button type="button" class="btn small" data-pr="rot">Rotate 90°</button>'}<button type="button" class="btn small" data-pr="dup">Duplicate</button>${locked ? '' : '<button type="button" class="btn small danger" data-pr="del">Remove</button>'}</div>` : ''}`;
  $('pr-name').textContent = p.name; $('pr-shop').textContent = p.shop || '—';
}
/* A lamp's light in the evening view: its colour and how bright it is. Inputs, so chips (UI_CONTROLS.md). */
function lampLightHtml(it) {
  const l = it.light || {};
  const row = (what, opts, cur, label) => `<div class="chips" role="group" aria-label="${label}">${Object.entries(opts).map(([k, o]) =>
    `<button type="button" class="chip" data-pr="light" data-${what}="${k}" aria-pressed="${k === cur}"${what === 'tone' ? ` title="${o[1]} K"` : ''}>${o[0]}</button>`).join('')}</div>`;
  return `<div class="sec-h">Light</div>${row('tone', LAMP_TONES, l.tone || 'warm', 'Light colour')}${row('level', LAMP_LEVELS, l.level || 'normal', 'Brightness')}
    ${studio.home.evening ? '' : '<p class="note">It shines in the evening view: the moon button.</p>'}`;
}
async function propsEvent(e) {
  if (studio && tool !== 'select') { toolEvent(e); return; }
  const t = e.target.closest('[data-pr], [data-act="pw"]'); if (!t || !studio) return;
  const found = findItem(selId); if (!found) return;
  const it = found.it, room = found.r; ctx(room);
  const k = t.dataset.pr;
  if (k === 'lock') { if (e.type === 'change') { if (t.checked) it.locked = true; else delete it.locked; changed(false); renderProps(); renderPane(); } return; }
  if (it.locked && (['rot', 'del', 'color', 'colorpick', 'light'].includes(k) || t.dataset.act === 'pw')) { renderProps(); return; }      // locked: nothing changes it
  if (e.type === 'click') {
    if (k === 'close') { selectItem(null); return; }
    if (k === 'how') {                                  // assembly.js; a locked piece's choices there aren't kept
      const mine = studio.mode === 'edit' && !it.locked, piece = mine ? it.p : JSON.parse(JSON.stringify(it.p));
      openAssembly(pieceKit(piece, (change) => {
        const make = cleanMake({ ...piece.make, ...change });
        if (make) piece.make = make; else delete piece.make;
        if (mine) { buildItem(it); changed(false); }
      }));
      return;
    }
    if (k === 'publish') { pieceDialog(it); return; }
    if (k === 'fill') { fillSpace(room, it); return; }                                      // spaces.js
    if (k === 'fits') { pickFurnitureDialog({ space: it.id }); return; }
    if (k === 'rot') { it.rot = (it.rot + 1) % 4; const c = clampItem(room, it); it.x = c.x; it.z = c.z; placeItem(it); showSelection(); changed(false); return; }
    if (k === 'dup') { const c2 = JSON.parse(JSON.stringify(it)); delete c2.locked; delete c2.piece; c2.id = newId('i'); c2.x += 0.3; c2.z += 0.3; const c = clampItem(room, c2); c2.x = c.x; c2.z = c.z; room.items.push(c2); syncItems(); selectItem(c2.id); changed(false); return; }
    if (k === 'del') { room.items = room.items.filter(i => i !== it); syncItems(); selectItem(null); changed(false); renderPane(); return; }
    if (k === 'color') { it.p.color = t.dataset.v; buildItem(it); syncLamps(); changed(false); renderProps(); return; }
    if (k === 'light') {
      const c = cleanLight({ ...it.light, ...(t.dataset.tone ? { tone: t.dataset.tone } : {}), ...(t.dataset.level ? { level: t.dataset.level } : {}) });
      if (c.light) it.light = c.light; else delete it.light;
      syncLamps(); changed(false); renderProps(); return;
    }
  }
  if (k === 'colorpick' && e.type === 'input') { it.p.color = t.value; buildItem(it); syncLamps(); changed(false); return; }
  if (t.dataset.act === 'pw' && e.type === 'change') {
    const v = readLen(t.value); if (!(v >= 0.01 && v <= 8)) { renderProps(); return; }
    it.p[t.dataset.k] = v; const c = clampItem(room, it); it.x = c.x; it.z = c.z;
    buildItem(it); syncLamps(); showSelection(); changed(false); renderProps();
  }
}
for (const ev of ['click', 'change', 'input']) $('props').addEventListener(ev, propsEvent);
document.addEventListener('keydown', (e) => {
  if (studio && tool !== 'select' && e.key === 'Escape' && $('dlg').hidden) { useTool('select'); return; }
  if (!studio || studio.mode !== 'edit' || !selId || e.target.closest('input, textarea, select')) return;
  if (e.key === 'r' || e.key === 'R') { $('props').querySelector('[data-pr="rot"]')?.click(); }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); $('props').querySelector('[data-pr="del"]')?.click(); }
});

/* ---------- An invite's link: #join=<token> ---------- */
let joinToken = null;
function takeJoin() { const m = /^#join=([\w-]{20,100})$/.exec(location.hash); if (m) joinToken = m[1]; }
/* What the invite opens, then, with a yes, the home: the invite is used then, not before. Signed out, sign in first (the sign-in page
   brings the link back). Once read, the link leaves the address bar, so a reload doesn't ask again. Someone it's already shared with
   just opens the home, unless the invite lets them do more. */
async function offerJoin() {
  const token = joinToken; if (!token) return;
  const sh = S.cloud && S.cloud.sharing;
  if (!sh) { joinToken = null; toast('Invites open in Kobo on the web.'); return; }
  if (!S.uid) {
    openDialog(`<div class="dlg-h"><h2 id="dlg-title">You’re invited to a home</h2><button type="button" class="btn small" data-close>Not now</button></div>
      <p style="margin:0">Sign in, or make an account, to open it. The invite works once: it’s yours when you open it.</p>
      <div style="display:flex;justify-content:flex-end"><button type="button" class="btn primary" data-signin>Sign in</button></div>`,
    (e) => { if (e.target.closest('[data-signin]')) S.cloud.signIn(); });
    return;
  }
  joinToken = null;
  history.replaceState(null, '', location.pathname + '#rooms');
  let info = null; try { info = await sh.peek(token); } catch (e) {}
  if (!info) {
    openDialog(`<div class="dlg-h"><h2 id="dlg-title">This invite can’t be used</h2></div>
      <p style="margin:0">It has been used already, it has expired (invites last 7 days), or its home was deleted. Ask for a new one.</p>
      <div style="display:flex;justify-content:flex-end"><button type="button" class="btn primary" data-close>OK</button></div>`);
    return;
  }
  if (info.current === 'owner') { openEditor(info.id); return; }
  if (info.current === 'edit' || info.current === info.role) { openShared(info.owner, info.id); return; }
  const box = openDialog(`<div class="dlg-h"><h2 id="dlg-title">Open this home?</h2><button type="button" class="btn small" data-close>Not now</button></div>
    <p style="margin:0" id="jn-what"></p>
    <p class="note">The invite is used when you open it, so it won’t work for anyone else.</p>
    <div style="display:flex;justify-content:flex-end"><button type="button" class="btn primary" data-accept>Open it</button></div>`,
  async (e) => {
    const a = e.target.closest('[data-accept]'); if (!a) return;
    a.disabled = true;
    try { const r = await sh.accept(token); closeDialog(); await loadShared(true); openShared(r.owner, r.id); }
    catch (er) { closeDialog(); toast(er && er.status === 404 ? 'This invite has been used or has expired. Ask for a new one.' : 'Couldn’t open it just now. Try the link again.'); }
  });
  box.querySelector('#jn-what').textContent = `${str(info.ownerName, 60) || 'Someone'} invites you to ${info.role === 'edit' ? 'look at and change' : 'look at'} “${str(info.homeName, 60) || 'a home'}”.`;
}

/* ---------- Boot ----------
   Once every file has run (assembly.js comes after this one, and the Catalogue lists its tools), not as this file ends. */
queueMicrotask(() => { route(); connect().then(() => {
  if (S.offline) {           // the same app, kept on this computer
    $('explore-intro').textContent = 'Homes you’ve published on this computer. Open one to walk around it, see what’s in it and what it costs, or copy it as a start for a new one.';
    $('rooms-intro').textContent = 'A single room or a whole flat, kept in this browser. Download a home to keep a copy or send it to someone; open their files with “Open a file”.';
    $('shop-intro').textContent = 'Add products with their real sizes, price and link, then place them in your homes. Wallpaper and paint work out how many rolls or tins you need.';
  }
  if (S.cloud) $('rooms-intro').textContent = 'A single room or a whole flat. Only you, and the people you share one with, see these. Publishing puts a copy in Explore, with a picture of the view you’re looking at.';
  S.connected = true;
  // on the web: Feedback in the header and How it's made's bar, and analytics, which asks first (analytics.js)
  $('fb-open').hidden = $('asm-fb').hidden = !(S.cloud && S.cloud.feedback);
  analyticsStart(S.gaId);
  loadShared(true);
  // an invite's link, also when it's back from the sign-in page (which brings the address's #join= back only now): route() offers it
  if (/^#(join|piece|list|make)=/.test(location.hash)) route(); else render();
}); });
