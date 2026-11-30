/* Kobo's landing page: the room you import things into, the three doors, the piece taken apart, the widget preview.
   No dependencies. Everything on the page is readable and usable without this file except the switches themselves. */
(() => {
  const $ = (id) => document.getElementById(id);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const es = document.documentElement.lang === 'es';
  const IMG = es ? '../img/' : 'img/';

  /* ---------- Units ----------
     The page is written in metric. In a browser set to a country that measures homes in feet and inches, every figure
     tagged data-u (its value in metres) is shown the way the app shows it, to the same rounding: rooms in feet and inches
     to the half inch, pieces in inches, cuts to the sixteenth, areas in sq ft. The app keeps a person's own pick under
     kobo-units, but on app.kobo.design, which this page can't read; so the page uses the app's rule for people who haven't
     picked. Keep browserRegion and countryUnits in step with src/app-data.js. The HTML, its descriptions and its
     structured data stay metric; a crawler that runs scripts in a US browser (Google's does) sees the figures in inches. */
  function browserRegion() {
    try {
      const langs = [...(navigator.languages || []), navigator.language].filter(l => typeof l === 'string' && l);
      for (const l of langs) { const r = new Intl.Locale(l).region; if (r) return r; }
      return langs.length ? new Intl.Locale(langs[0]).maximize().region || '' : '';
    } catch (e) { return ''; }
  }
  const browserZone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } };
  function countryUnits(region, zone) {                // a copy of the app's: change both together
    return ['US', 'LR', 'MM'].includes(region) ? 'imperial' : 'metric';
  }
  const IMP = countryUnits(browserRegion(), browserZone()) === 'imperial';
  const INCH = 0.0254, SQFT = 0.3048 * 0.3048;
  const FRACS = { '1/2': '½', '1/4': '¼', '3/4': '¾', '1/8': '⅛', '3/8': '⅜', '5/8': '⅝', '7/8': '⅞' };
  const num = (v, d = 1) => v.toLocaleString(es ? 'es' : 'en', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  const fix1 = (v) => v.toLocaleString(es ? 'es' : 'en', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  function inchText(x, den = 2) {                     // 35½, ¾, 23 5/16
    const n = Math.round(Math.max(0, x) * den), w = Math.floor(n / den);
    let f = n - w * den, d = den;
    while (f && f % 2 === 0) { f /= 2; d /= 2; }
    if (!f) return String(w);
    const g = FRACS[`${f}/${d}`];
    return g ? (w ? w + g : g) : w ? `${w} ${f}/${d}` : `${f}/${d}`;
  }
  function feet(m) {                                   // 11′ 9½″ from 2 ft up, 18½″ below
    const h = Math.round(m / INCH * 2) / 2;
    if (h < 24) return `${inchText(h)}″`;
    const ft = Math.floor(h / 12), i = h - ft * 12;
    return i ? `${ft}′ ${inchText(i)}″` : `${ft}′`;
  }
  const cm = (m) => num(Math.round(m * 1000) / 10);
  const IN = es ? 'pulg.' : 'in', SQ = es ? 'pies²' : 'sq ft';
  const F = {
    len: (m) => (IMP ? feet(m) : `${cm(m)} cm`),
    in: (m) => (IMP ? `${inchText(m / INCH)}″` : `${cm(m)} cm`),
    floor: (w, l) => (IMP ? `${feet(w)} × ${feet(l)}` : `${cm(w)} × ${cm(l)} cm`),
    by: (w, l) => (IMP ? `${feet(w)} ${es ? 'por' : 'by'} ${feet(l)}` : `${cm(w)} ${es ? 'por' : 'by'} ${cm(l)} cm`),
    dims: (...ms) => (IMP ? `${ms.map(m => inchText(m / INCH)).join(' × ')} ${IN}` : `${ms.map(cm).join(' × ')} cm`),
    cut: (...ms) => (IMP ? `${ms.map(m => inchText(m / INCH, 16)).join(' × ')} ${IN}` : `${ms.map(m => fix1(m * 100)).join(' × ')} cm`),
    area: (m2) => (IMP ? `${num(m2 / SQFT, 0)} ${SQ}` : `${num(m2)} m²`),
    order: (m2) => (IMP ? `${num(m2 / SQFT, 0)} ${SQ} (${num(m2)} m²)` : `${num(m2)} m²`),   // a floor is sold by the m²
  };
  if (IMP) {
    document.querySelectorAll('[data-u]').forEach((el) => {
      const [k, ...v] = el.dataset.u.split(' ');
      if (F[k]) el.textContent = F[k](...v.map(Number));
    });
    const plan = $('plan-t');
    if (plan) plan.textContent = es
      ? `El plano del dormitorio: ${F.len(3.6)} de ancho y ${F.len(4.2)} de largo, con una mesita a ${F.in(0.48)} de la pared lateral.`
      : `The bedroom’s plan: ${F.len(3.6)} wide and ${F.len(4.2)} long, with a bedside table ${F.in(0.48)} from the side wall.`;
  }

  /* ---------- The room: three switches, eight renders ----------
     Each render is the same camera on the same room in Kobo, with or without the bedside tables (n), the sage paint (p)
     and the honey oak floor (f). A switch swaps to the render that has it. */
  const sizes = { n: F.dims(0.45, 0.4, 0.5), p: F.area(4.3), f: F.area(15.1) };
  const T = es ? {
    base: `Un dormitorio en 3D de ${F.by(3.6, 4.2)}: una cama doble, un armario y una alfombra`,
    n: ['con dos mesitas de noche de madera', `Mesitas importadas: ${sizes.n} cada una.`, 'Mesitas quitadas.'],
    p: ['con el friso pintado de verde salvia', `Pintura salvia en el friso: ${sizes.p}.`, 'Friso en blanco otra vez.'],
    f: ['sobre un suelo de roble miel', `Suelo de roble miel: ${sizes.f}.`, 'Suelo de roble claro otra vez.'],
    floor0: 'sobre un suelo de roble claro', see: 'Verlo en tu casa', hide: 'Cerrar la vista', sizes,
  } : {
    base: `A bedroom in 3D, ${F.by(3.6, 4.2)}: a double bed, a wardrobe and a rug`,
    n: ['with two wooden bedside tables', `Bedside tables imported: ${sizes.n} each.`, 'Bedside tables taken out.'],
    p: ['with sage green panelling behind the bed', `Sage on the panelling: ${sizes.p}.`, 'Panelling back to white.'],
    f: ['on a honey oak floor', `Honey oak floor: ${sizes.f}.`, 'Floor back to pale oak.'],
    floor0: 'on a pale oak floor', see: 'See it in your home', hide: 'Close the preview', sizes,
  };
  /* Where each thing lands in the picture, in percent of it: left, top, width, height. */
  const WHERE = { n: [17, 28, 36, 21], p: [8, 20, 47, 27], f: [11, 33, 77, 62] };
  const on = { n: false, p: false, f: false };
  const src = () => `${IMG}room-n${+on.n}p${+on.p}f${+on.f}.webp`;
  const a = $('room-a'), b = $('room-b'), scan = $('scan');
  let touched = false, swapId = 0;

  function show(what) {
    const id = ++swapId, next = src();
    const land = () => {
      if (id !== swapId) return;
      b.classList.add('in');
      setTimeout(() => { if (id !== swapId) return; a.src = next; a.alt = alt(); b.classList.remove('in'); }, calm ? 0 : 560);
    };
    b.classList.remove('in');
    b.onload = land; b.src = next;
    if (b.complete && b.naturalWidth) { b.onload = null; requestAnimationFrame(land); }
    if (what && on[what] && !calm) frame(what);
  }
  function frame(what) {
    const [x, y, w, h] = WHERE[what];
    scan.style.cssText = `--x:${x}%;--y:${y}%;--w:${w}%;--h:${h}%`;
    $('scan-t').textContent = T.sizes[what];
    $('scan-t').style.bottom = what === 'f' ? '12px' : '-30px';
    scan.classList.remove('go'); void scan.offsetWidth; scan.classList.add('go');
  }
  const alt = () => `${T.base}${on.n ? ', ' + T.n[0] : ''}${on.p ? ', ' + T.p[0] : ''}, ${on.f ? T.f[0] : T.floor0}.`;

  function toggle(btn, byHand) {
    const k = btn.dataset.imp;
    on[k] = !on[k];
    btn.setAttribute('aria-checked', String(on[k]));
    if (byHand) { touched = true; $('live').textContent = T[k][on[k] ? 1 : 2]; }
    show(k);
  }
  if (IMP) a.alt = alt();
  const switches = [...document.querySelectorAll('.imp')];
  switches.forEach((s) => s.addEventListener('click', () => toggle(s, true)));

  // The other seven renders, fetched once the page is idle, so a tap never waits.
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 800));
  idle(() => { for (let i = 1; i < 8; i++) new Image().src = `${IMG}room-n${i & 1}p${(i >> 1) & 1}f${(i >> 2) & 1}.webp`; });

  // Once, if nobody has touched a switch: import the three things one after another, so the page shows what the switches do.
  if (!calm && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((seen) => {
      if (!seen[0].isIntersecting) return;
      io.disconnect();
      switches.forEach((s, i) => setTimeout(() => { if (!touched && !on[s.dataset.imp]) toggle(s, false); }, 1300 + i * 2100));
    }, { threshold: 0.4 });
    io.observe($('stage'));
  }

  /* ---------- Three doors ---------- */
  const DOORS = ['client', 'maker', 'shop'];
  const seg = $('seg'), tabs = [...seg.querySelectorAll('[role=tab]')];

  /* Which door is open when someone arrives.
     TODO (yours): this decides what a first-time visitor reads first. Things you can use: `location.hash`
     (a link such as kobo.design/#maker), `localStorage.getItem('kobo-door')` (the door they chose last time; openDoor()
     saves it), `document.referrer` (did they come from a shop's site?). Return one of DOORS.
     For now everyone starts as a client. */
  function initialRole() {
    return 'client';
  }

  function openDoor(role, { focus = false, scroll = false, save = false } = {}) {
    if (!DOORS.includes(role)) return;
    tabs.forEach((t) => {
      const mine = t.dataset.door === role;
      t.setAttribute('aria-selected', String(mine)); t.tabIndex = mine ? 0 : -1;
      const panel = $('door-' + t.dataset.door);
      panel.hidden = !mine;
      if (mine) { panel.classList.remove('swap'); void panel.offsetWidth; panel.classList.add('swap'); if (focus) t.focus(); }
    });
    seg.style.setProperty('--i', DOORS.indexOf(role));
    if (save) { try { localStorage.setItem('kobo-door', role); } catch (e) { /* private mode: nothing to remember */ } }
    if (role === 'maker') madeReady();
    if (scroll) $('doors').scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => openDoor(t.dataset.door, { save: true }));
    t.addEventListener('keydown', (e) => {
      const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? 2 : null;
      if (to === null) return;
      e.preventDefault();
      openDoor(DOORS[(to + 3) % 3], { focus: true, save: true });
    });
  });
  document.querySelectorAll('a[data-door]').forEach((l) => l.addEventListener('click', (e) => {
    e.preventDefault();
    openDoor(l.dataset.door, { scroll: true, save: true });
  }));
  openDoor(initialRole());
  document.querySelectorAll('.door').forEach((d) => d.classList.remove('swap'));       // no entrance on first paint

  /* ---------- The piece, taken apart: nine frames of Kobo's How it's made view ---------- */
  const FRAMES = ['000', '012', '025', '037', '050', '062', '075', '087', '100'];
  const range = $('apart'), pics = $('made-pics');
  let frames = null, played = false;
  function madeReady() {
    if (!frames) {
      frames = FRAMES.map((f, i) => {
        if (i === 0) { const first = pics.querySelector('img'); first.classList.add('on'); return first; }
        const im = new Image(800, 800); im.alt = ''; im.decoding = 'async'; im.src = `${IMG}made-${f}.webp`;
        pics.appendChild(im); return im;
      });
    }
    if (played || calm) return;
    played = true;                                   // once: it opens by itself, so the slider explains itself
    let v = 0;
    const step = () => { if (range.dataset.held) return; v++; setFrame(v); if (v < 8) setTimeout(step, 110); };
    setTimeout(step, 500);
  }
  function setFrame(v) {
    range.value = v;
    range.style.setProperty('--fill', `${(v / 8) * 100}%`);
    if (frames) frames.forEach((im, i) => im.classList.toggle('on', i === +v));
  }
  range.addEventListener('input', () => { range.dataset.held = '1'; setFrame(+range.value); });
  range.addEventListener('pointerdown', () => { range.dataset.held = '1'; });

  /* ---------- The widget preview: a shop's page opens the customer's own room ---------- */
  const go = $('widget-go'), room = $('widget-room');
  go.addEventListener('click', () => {
    const open = room.hidden;
    room.hidden = !open;
    go.setAttribute('aria-expanded', String(open));
    $('widget-go-t').textContent = open ? T.hide : T.see;
    go.classList.toggle('primary', !open);
    if (open && !calm) room.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
})();
