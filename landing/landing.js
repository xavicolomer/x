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

  /* ---------- Describe it: four recorded chats, each with the piece Kobo drew up ----------
     Real answers from the AI service through Kobo's own prompt and loop (infra/lambda/design.mjs, src/design.js), recorded on
     3 December 2026; where it asked first, the answer is the option it suggested. Some of its notes are left out to fit, none
     reworded. Each piece's facts are Kobo's own (cabinetKit), as the app's dialog lists them, and the drawing is that design drawn
     here, every example to one scale. It plays once when it comes into view; a chip plays one example; Pause stops; with reduced
     motion each example shows as it ends. Add the sketch example once pictures are seen on the live model (BACKLOG.md). */
  if ($('describe')) describeIt();
  function describeIt() {
    const NIGHT = { w: 0.45, d: 0.4, h: 0.55, base: { type: 'legs', h: 0.1 }, rows: [['d', 0.138], ['d', 0.138], ['d', 0.138]],
      runners: 'soft', pull: 'knob', holes: [], cut: 23, buy: 13, sheets: [1, 1] };
    const NIGHT2 = { ...NIGHT, rows: [['d', 0.104], ['d', 0.104], ['d', 0.207]], runners: 'push', pull: 'none',
      holes: [{ on: 'top', u: 0.225, v: 0.35, dia: 0.06 }], buy: 10 };
    const CHEST = { w: 1, d: 0.45, h: 0.85, base: { type: 'legs', h: 0.1275 }, rows: [['o', 0.13], ['o', 0.13], ['d', 0.13], ['d', 0.13], ['d', 0.13]],
      runners: 'soft', pull: 'knob', holes: [], cut: 25, buy: 13, sheets: [2, 1] };
    const D = es ? {
      chips: ['Primero pregunta', 'Cámbiala', 'Lo que no puede hacer', 'Estantes y cajones'],
      you: 'Tú', assumed: 'Lo que Kobo ha supuesto', cant: 'Lo que Kobo aún no puede hacer', check: 'Lo que ha comprobado Kobo',
      asks: 'Antes de dibujarla', free: 'Contestar es gratis.', picked: ' (elegida)', drawer: 'cajón', open: 'hueco',
      labels: ['Medidas', 'Desde arriba', 'Base', 'Tableros', 'Guías', 'Agujeros', 'Piezas'],
      base: { legs: 'Patas', plinth: 'Zócalo', none: 'En el suelo' }, boards: 'Pino, 18 mm, y tablero de fibras, 3 mm',
      runners: { soft: 'Cierre suave', push: 'Empujar para abrir, sin pomos' }, hole: (mm) => `${mm} mm en la tapa`,
      parts: (p) => `${p.cut} para cortar de ${p.sheets[0] === 1 ? 'un tablero' : 'dos tableros'} de pino y uno de fibras; ${p.buy} para comprar`,
      svg: (name, p) => `Dibujo a escala de la ${name.toLowerCase()} que ha preparado Kobo: ${F.dims(p.w, p.d, p.h)}, ${p.rows.length} filas, sobre patas de ${F.in(p.base.h)}.`,
      pause: 'Pausar los ejemplos', play: 'Ver los ejemplos',
      ex: [
        { name: 'Mesita de noche', piece: NIGHT, said: 'Una mesita de noche con tres cajones',
          ask: { q: '¿Qué tamaño quieres para la mesita de noche (ancho × fondo × alto)?', opts: ['45 × 40 × 55 cm', '40 × 35 × 50 cm', '50 × 40 × 60 cm', '60 × 45 × 65 cm'], pick: 0 },
          assumed: ['Tres cajones iguales, de altura repartida a partes iguales.', 'Mantengo los cajones con guías de cierre suave y tiradores de pomo, que es lo que ya traía el diseño.'] },
        { name: 'Mesita de noche', piece: NIGHT2, from: 0, said: 'El cajón de abajo el doble de alto, que se abran al empujar sin pomos, y un agujero arriba para el cable de la lámpara',
          assumed: ['He mantenido la altura total de la pieza (0,55 m), así que los dos cajones de arriba quedan más bajos para que el de abajo sea el doble de alto.', 'El agujero para el cable va en la tapa, centrado de izquierda a derecha y a 5 cm del borde trasero, de 6 cm de diámetro.'],
          check: 'El agujero de 60 mm de la tapa queda sobre el cajón de arriba: un cable que pase por él cae dentro del cajón.' },
        { name: 'Mesita de noche', piece: NIGHT2, from: 1, said: 'Mejor dos puertas delante, en roble macizo',
          cant: ['Dos puertas delante: el diseño solo admite cajones o huecos abiertos, así que los tres cajones se quedan como están.', 'Roble macizo: no está entre los tableros disponibles y no se puede cambiar el material.'],
          assumed: ['El tablero se queda como está (pino de 18 mm, el valor por defecto), que es lo más parecido al roble que hay en la lista.'] },
        { name: 'Cómoda', piece: CHEST, said: 'Una cómoda de 100 × 45 × 85 cm: dos estantes abiertos arriba y tres cajones debajo',
          assumed: ['Tomé las medidas 100 × 45 × 85 cm como ancho × fondo × alto.', 'Repartí los cinco niveles a la misma altura: dos estantes abiertos arriba y tres cajones debajo.'] },
      ],
    } : {
      chips: ['It asks first', 'Change it', 'What it can’t make', 'Shelves and drawers'],
      you: 'You', assumed: 'What Kobo assumed', cant: 'What Kobo can’t make yet', check: 'What Kobo checked',
      asks: 'Before Kobo draws it', free: 'Answering is free.', picked: ' (picked)', drawer: 'drawer', open: 'open',
      labels: ['Size', 'From the top', 'Base', 'Boards', 'Runners', 'Holes', 'Parts'],
      base: { legs: 'Legs', plinth: 'A plinth', none: 'On the floor' }, boards: 'Pine board, 18 mm and Hardboard, 3 mm',
      runners: { soft: 'Soft-close', push: 'Push to open, no knobs' }, hole: (mm) => `${mm} mm in the top`,
      parts: (p) => `${p.cut} to cut from ${p.sheets[0] === 1 ? 'one sheet' : 'two sheets'} of pine and one of hardboard; ${p.buy} to buy`,
      svg: (name, p) => `A drawing to scale of the ${name.toLowerCase()} Kobo drew up: ${F.dims(p.w, p.d, p.h)}, ${p.rows.length} rows, on ${F.in(p.base.h)} legs.`,
      pause: 'Pause the examples', play: 'Play the examples',
      ex: [
        { name: 'Nightstand', piece: NIGHT, said: 'A nightstand with three drawers',
          ask: { q: 'How big should the nightstand be? (width × depth × height)', opts: ['45 × 40 × 55 cm', '50 × 45 × 60 cm', '60 × 40 × 65 cm'], pick: 0 },
          assumed: ['Legs 10 cm tall, since a low nightstand suits short legs.', 'Three equal drawers filling the body, with soft-close runners, knobs and pine boards (hardboard back).'] },
        { name: 'Nightstand', piece: NIGHT2, from: 0, said: 'Make the bottom drawer twice as tall, push to open with no knobs, and a hole in the top for a lamp cable',
          assumed: ['The bottom drawer is made twice as tall as each of the two drawers above it.', 'The cable hole is 60 mm across, centered across the width and 5 cm in from the back edge so a lamp lead drops clear of the drawers.'],
          check: 'The 60 mm hole in the top is over the top drawer, so a cable through it drops into the drawer.' },
        { name: 'Nightstand', piece: NIGHT2, from: 1, said: 'Two doors at the front instead, in solid oak',
          cant: ['Doors can’t be drawn in Kobo — the front stays as drawers.', 'Solid oak isn’t one of the available boards; the nearest is pine, and no oak finish can be shown.'],
          assumed: ['The three drawer rows, the push-to-open runners and the cable hole in the top are left exactly as they are.'] },
        { name: 'Chest of drawers', piece: CHEST, said: 'A chest of drawers, 100 × 45 × 85 cm: two open shelves at the top and three drawers below',
          assumed: ['The three sizes are width × depth × height, converted from the 100 × 45 × 85 cm you wrote.', 'The two open shelves and three drawers share the body height in five equal rows, since you didn’t give heights.'] },
      ],
    };
    const MARK = 'M6 6H42V12H6ZM6 18H15.51L6 27.51ZM32.49 18H42V27.51ZM6 42V36L24 18 42 36V42Z';
    const chat = $('dz-chat'), svg = $('dz-svg'), facts = $('dz-facts'), title = $('dz-name'), bar = $('dz-bar'), made = svg.parentNode;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

    /* ---- The piece, drawn: an oblique view, the front true to size, depth going back up to the right ---- */
    const OX = Math.cos(Math.PI / 6) * 0.45, OY = Math.sin(Math.PI / 6) * 0.45, TB = 0.018;
    const VB = { w: 400, h: 320, ml: 46, mr: 44, mb: 44 };
    const SC = Math.min((VB.w - VB.ml - VB.mr) / (CHEST.w + CHEST.d * OX), (VB.h - 14 - VB.mb) / (CHEST.h + CHEST.d * OY));   // the largest fills it
    function drawing(p) {
      const X0 = VB.ml + (VB.w - VB.ml - VB.mr - (p.w + p.d * OX) * SC) / 2, Y0 = VB.h - VB.mb;
      const P = (x, y, z) => [X0 + (x + z * OX) * SC, Y0 - (y + z * OY) * SC];
      const n = (v) => v.toFixed(1), path = (pts, cls) => `<path class="${cls}" pathLength="1" d="M${pts.map(q => `${n(q[0])} ${n(q[1])}`).join('L')}Z"/>`;
      const face = (cls, ...pts) => path(pts, `face ${cls}`);
      const block = (x0, x1, y0, y1, z0, z1) => face('side', P(x1, y0, z0), P(x1, y0, z1), P(x1, y1, z1), P(x1, y1, z0))
        + face('top', P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)) + face('front', P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z0), P(x0, y1, z0));
      const bh = p.base.h, out = [];
      if (p.base.type === 'legs') {                       // the back ones first: the front ones stand in front of them
        const L = 0.03, i = 0.02;
        for (const [x, z] of [[p.w - i - L, p.d - i - L], [i, p.d - i - L], [i, i], [p.w - i - L, i]]) out.push(block(x, x + L, 0, bh, z, z + L));
      } else if (p.base.type === 'plinth') out.push(block(0.03, p.w - 0.03, 0, bh, 0.03, p.d - 0.03));
      out.push(block(0, p.w, bh, p.h, 0, p.d));
      // the rows from the top down: a drawer front 2 mm in from its opening, an open row its shadowed inside; a board between two
      // rows unless both are drawers (src/design.js, solveRows)
      let yt = p.h - TB;
      p.rows.forEach(([fill, oh], k) => {
        const yb = yt - oh;
        if (fill === 'd') {
          out.push(path([P(TB + 0.002, yb + 0.002, 0), P(p.w - TB - 0.002, yb + 0.002, 0), P(p.w - TB - 0.002, yt - 0.002, 0), P(TB + 0.002, yt - 0.002, 0)], 'in'));
          const knob = p.knob === undefined ? (p.pull === 'knob' ? 1 : 0) : p.knob, c = P(p.w / 2, (yb + yt) / 2, 0);
          if (knob > 0.01) out.push(`<circle class="knob" cx="${n(c[0])}" cy="${n(c[1])}" r="${n(0.011 * SC)}" opacity="${knob.toFixed(2)}"/>`);
        } else out.push(path([P(TB, yb, 0), P(p.w - TB, yb, 0), P(p.w - TB, yt, 0), P(TB, yt, 0)], 'open'));
        const next = p.rows[k + 1];
        yt = yb - (next && !(fill === 'd' && next[0] === 'd') ? TB : 0);
      });
      for (const o of p.holes) if (o.on === 'top' && o.dia > 0.001) {
        const r = o.dia / 2, pts = [];
        for (let a = 0; a < 24; a++) pts.push(P(o.u + r * Math.cos(a / 24 * 2 * Math.PI), p.h, o.v + r * Math.sin(a / 24 * 2 * Math.PI)));
        out.push(path(pts, 'hole'));
      }
      // its sizes, as on a drawing: the width under it, the height at its left, the depth along the floor on its right
      const g = 0.045, tick = (a, dx, dy) => `M${n(a[0] - dx)} ${n(a[1] - dy)}L${n(a[0] + dx)} ${n(a[1] + dy)}`;
      const wA = P(0, -g, 0), wB = P(p.w, -g, 0), hA = P(-g, 0, 0), hB = P(-g, p.h, 0), dA = P(p.w + g, 0, 0), dB = P(p.w + g, 0, p.d);
      out.push(`<g class="dim"><path d="M${n(wA[0])} ${n(wA[1])}L${n(wB[0])} ${n(wB[1])}${tick(wA, 0, 5)}${tick(wB, 0, 5)}M${n(hA[0])} ${n(hA[1])}L${n(hB[0])} ${n(hB[1])}${tick(hA, 5, 0)}${tick(hB, 5, 0)}M${n(dA[0])} ${n(dA[1])}L${n(dB[0])} ${n(dB[1])}${tick(dA, 5, 0)}${tick(dB, 5, 0)}"/>`
        + `<text x="${n((wA[0] + wB[0]) / 2)}" y="${n(wA[1] + 17)}" text-anchor="middle">${F.in(p.w)}</text>`
        + `<text transform="translate(${n(hA[0] - 9)} ${n((hA[1] + hB[1]) / 2)}) rotate(-90)" text-anchor="middle">${F.in(p.h)}</text>`
        + `<text x="${n(dB[0] - 2)}" y="${n(dB[1] + 18)}" text-anchor="middle">${F.in(p.d)}</text></g>`);
      return out.join('');
    }
    let shown = null, tweenId = 0;
    function draw(p, how) {                              // how: 'ink' (drawn on), 'morph' (from the piece shown), or at once
      const id = ++tweenId;
      if (how === 'morph' && shown && !calm) {
        const a = shown, t0 = performance.now(), MS = 900;
        const same = a.rows.length === p.rows.length && a.rows.every((r, i) => r[0] === p.rows[i][0]);
        const frame = (t) => {
          if (id !== tweenId) return;
          const k = Math.min(1, (t - t0) / MS), e = 1 - Math.pow(1 - k, 3), L = (x, y) => x + (y - x) * e;
          svg.innerHTML = drawing({ ...p, w: L(a.w, p.w), d: L(a.d, p.d), h: L(a.h, p.h), base: { type: p.base.type, h: L(a.base.h, p.base.h) },
            rows: same ? p.rows.map((r, i) => [r[0], L(a.rows[i][1], r[1])]) : p.rows, knob: L(a.pull === 'knob' ? 1 : 0, p.pull === 'knob' ? 1 : 0),
            holes: p.holes.map(o => { const was = a.holes.find(x => x.on === o.on); return { ...o, dia: was ? L(was.dia, o.dia) : o.dia * e }; }) });
          if (k < 1) requestAnimationFrame(frame);
        };
        svg.classList.remove('draw'); requestAnimationFrame(frame);
      } else {
        svg.innerHTML = drawing(p);
        svg.classList.remove('draw');
        if (how === 'ink' && !calm) { void svg.getBoundingClientRect(); svg.classList.add('draw'); }
      }
      shown = p;
    }

    /* ---- What the app's dialog lists for it (design.jsx, designFacts), through the page's units ---- */
    function showFacts(ex, animate) {
      const p = ex.piece, rows = [
        [D.labels[0], F.dims(p.w, p.d, p.h)],
        [D.labels[1], p.rows.map(([f, h]) => `${f === 'd' ? D.drawer : D.open} ${F.in(h)}`).join(', ')],
        [D.labels[2], p.base.type === 'none' ? D.base.none : `${D.base[p.base.type]}, ${F.in(p.base.h)}`],
        [D.labels[3], D.boards],
        [D.labels[4], D.runners[p.runners]],
        p.holes.length && [D.labels[5], p.holes.map(o => D.hole(Math.round(o.dia * 1000))).join(', ')],
        [D.labels[6], D.parts(p)],
      ].filter(Boolean);
      facts.replaceChildren(...rows.map(([k, v], i) => { const d = el('div'); d.style.animationDelay = `${i * 60}ms`; d.append(el('dt', '', k), el('dd', '', v)); return d; }));
      facts.classList.toggle('in', !!animate && !calm);
      title.textContent = ex.name;
      svg.setAttribute('aria-label', D.svg(ex.name, p));
    }

    /* ---- The chat ---- */
    const who = () => { const s = el('span', 'dz-who'); s.innerHTML = `<svg width="14" height="14" viewBox="0 0 48 48" fill="currentColor" aria-hidden="true"><path d="${MARK}"/></svg>`; s.append('Kobo'); return s; };
    const list = (head, items, cls = '') => { const w = el('div', cls); w.append(el('h4', '', head)); const ul = el('ul'); ul.append(...items.map(x => el('li', '', x))); w.append(ul); return w; };
    function youSays(text, typed) {
      const m = el('div', 'dz-msg you in'), sr = el('span', 'sr', `${D.you}: ${text}`), seen = el('span', '', typed ? '' : text);
      seen.setAttribute('aria-hidden', 'true'); m.append(sr, seen); chat.append(m); return seen;
    }
    function koboAsks(ask, picked) {
      const m = el('div', 'dz-msg kobo in'), ul = el('ul', 'dz-opts');
      ul.append(...ask.opts.map((o, i) => { const li = el('li', i === ask.pick && picked ? 'on' : '', o); if (i === ask.pick) li.append(el('span', 'sr', D.picked)); return li; }));
      m.append(who(), el('h4', '', D.asks), el('p', '', ask.q), ul, el('p', 'dz-free', D.free)); chat.append(m); return ul;
    }
    function koboAnswers(ex) {
      const m = el('div', 'dz-msg kobo in'); m.append(who());
      if (ex.cant) m.append(list(D.cant, ex.cant));
      if (ex.check) { const c = el('p', 'dz-note'); c.append(el('b', '', D.check), ex.check); m.append(c); }
      if (ex.assumed) m.append(list(D.assumed, ex.assumed));
      chat.append(m);
    }
    const dots = () => { const d = el('span', 'dz-dots'); d.setAttribute('aria-hidden', 'true'); d.append(el('i'), el('i'), el('i')); chat.append(d); return d; };

    /* ---- Playing them ---- */
    let at = -1, run = 0, auto = false, inView = false, wake = null;
    const chips = D.chips.map((c, i) => { const b = el('button', 'dz-chip', c); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.dataset.ga = 'describe-example'; b.addEventListener('click', () => { stopAuto(); play(i, true); }); return b; });
    const pause = el('button', 'dz-pause'); pause.type = 'button'; pause.dataset.ga = 'describe-pause';
    const ICON = { pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>', play: '<path d="M7 4.5v15l12-7.5z"/>' };
    const setPause = () => { pause.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${auto ? ICON.pause : ICON.play}</svg>`; pause.setAttribute('aria-label', auto ? D.pause : D.play); pause.title = auto ? D.pause : D.play; };
    pause.addEventListener('click', () => { if (auto) { stopAuto(); play(at, false); } else { auto = true; setPause(); play(at < 0 || at === D.ex.length - 1 ? 0 : at, true); } });
    bar.replaceChildren(...chips, pause); bar.hidden = false; setPause();
    function stopAuto() { auto = false; setPause(); }
    const wait = (ms, id) => new Promise((ok, no) => setTimeout(() => (id === run ? ok() : no(new Error('gone'))), ms));
    const visible = (id) => (inView ? Promise.resolve() : new Promise((ok) => { wake = () => { wake = null; ok(); }; })).then(() => { if (id !== run) throw new Error('gone'); });

    async function play(i, animate) {
      const id = ++run, ex = D.ex[i];
      at = i;
      chips.forEach((c, j) => c.setAttribute('aria-pressed', String(j === i)));
      chat.replaceChildren();
      if (!animate || calm) {                            // as it ends, at once
        youSays(ex.said, false);
        if (ex.ask) { koboAsks(ex.ask, true); youSays(ex.ask.opts[ex.ask.pick], false); }
        koboAnswers(ex); showFacts(ex, false); draw(ex.piece);
        chat.querySelectorAll('.in').forEach(m => m.classList.remove('in'));
        made.classList.remove('wait');
        return;
      }
      // a new piece stays hidden until Kobo answers; a change shows the piece it changes, as that example left it
      const base = ex.from !== undefined && D.ex[ex.from];
      made.classList.toggle('wait', !base);
      if (base && shown !== base.piece) { showFacts(base, false); draw(base.piece); }
      try {
        await visible(id);
        const typed = youSays(ex.said, true);
        typed.classList.add('dz-caret');
        for (let k = 1; k <= ex.said.length; k++) { typed.textContent = ex.said.slice(0, k); await wait(26, id); }
        typed.classList.remove('dz-caret');
        await wait(350, id);
        if (ex.ask) {
          let d = dots(); await wait(1000, id); d.remove();
          const opts = koboAsks(ex.ask, false);
          await wait(1500, id); opts.children[ex.ask.pick].classList.add('on');
          await wait(600, id); youSays(ex.ask.opts[ex.ask.pick], false);
          await wait(350, id);
        }
        const d = dots(); await wait(1100, id); d.remove();
        made.classList.remove('wait'); koboAnswers(ex); showFacts(ex, true);
        draw(ex.piece, base ? 'morph' : 'ink');
        await wait(6500, id);
        if (auto) { if (i + 1 < D.ex.length) play(i + 1, true); else stopAuto(); }
      } catch (e) { /* another example took over */ }
    }

    // the first example as it ends, until the section comes into view; then, unless someone has picked one, all four once
    play(0, false);
    let started = false;
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((seen) => {
        inView = seen[0].isIntersecting;
        if (inView && wake) wake();
        if (inView && !started && !calm) { started = true; auto = true; setPause(); play(0, true); }
      }, { threshold: 0.35 }).observe($('describe'));
    }
  }
})();
