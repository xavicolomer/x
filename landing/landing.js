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
    in: (m) => (IMP ? `${inchText(m / INCH)}″` : `${num(Math.round(m * 100), 0)} cm`),      // as the app's uLen(m, 'in')
    part: (m) => (IMP ? `${inchText(m / INCH, 16)}″` : `${fix1(+(m * 100).toFixed(1))} cm`),  // a bought part: uLen(m, 'cut'), whose toFixed
                                                                                          // rounds 0.0945 to 9.4 where the locale's 9.45 gives 9.5
    mm: (m) => (IMP ? `${inchText(m / INCH, 16)}″` : `${Math.round(m * 1000)} mm`),           // a hole: uMm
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

  /* ---------- Describe it: five recorded chats, each with the piece Kobo drew up ----------
     Real answers from the AI service Kobo uses, recorded in the live app's Describe dialog (app.kobo.design, Add furniture) on
     19 December 2026, the day Describe it and Ask Kobo were switched on; where it asked first, the answer is the option it
     suggested. It asks first about half the time (that day, 4 of 8 English starts and 1 of 2 Spanish): the first chat is a run
     where it did. The English nightstand's first answer and its two changes come from two runs that reached the same design (a
     change sends the API the design and the words, never the chat, so the model saw the same thing). Left out because they failed
     live (BACKLOG.md, "The landing page's AI"): a lamp cable's hole in the top (three tries, each refused by Kobo's checks), and
     "Two doors at the front instead" (twice four doors, two rows of pairs), asked here as "One cupboard with two doors instead".
     Some notes are left out to fit, none reworded. Kobo's own lines (the legs, the warnings about the shelves and about tipping
     over) are the app's words, in Spanish on the Spanish page. Each piece is its recorded answers replayed through Kobo's own loop
     (designAsk) at the deployed commit: its rows as solveRows opens them, its facts as the dialog lists them (designFacts in
     design.jsx: real parts by maker and ref), its parts as How it's made counts them (cabinetKit: the boards to cut, the sheets they
     come from, what's bought besides the screws, and the screws' sizes), checked against the live How it's made for one of them.
     The sketch was drawn for this page. The drawing is each design drawn here, every example to one scale. It plays once when it
     comes into view; a chip plays one example; Pause stops; with reduced motion each example shows as it ends. */
  if ($('describe')) describeIt();
  function describeIt() {
    // rows from the top: [fill, opening] ('d' a drawer, 'o' open), or ['r', opening, doors]; runners and hinges { k, len|angle, ref }
    const KNOB = 'Emuca 9176869', HINGED = { k: 'soft', angle: 105, ref: 'Emuca 1011507' };
    const SOFT = { k: 'soft', len: 0.35, ref: 'Hettich 9114273' }, PUSH = { k: 'push', len: 0.35, ref: 'Hettich 9114282' };
    // each language's chain drew its own pieces: the English nightstand stands on 10 cm legs, the Spanish one on 8 (its doors' row
    // keeps a shelf behind them), and the Spanish sketch's cabinet on the floor, where the English one got Kobo's 14 cm legs
    const NIGHT = { w: 0.41, d: 0.4, h: 0.63, base: { type: 'legs', h: es ? 0.08 : 0.1 }, rows: Array(3).fill(['d', es ? 0.1713 : 0.1647]),
      runners: SOFT, hinges: null, pull: 'knob', holes: [], cut: 23, sheets: [1, 1], buy: 13, screws: 3 };
    const NIGHT2 = { ...NIGHT, rows: es ? [['d', 0.1285], ['d', 0.1285], ['d', 0.257]] : [['d', 0.1235], ['d', 0.1235], ['d', 0.247]], runners: PUSH,
      pull: 'none', buy: 10 };
    const NIGHT3 = { ...NIGHT2, rows: [['r', es ? 0.514 : 0.494, 2]], runners: null, hinges: HINGED, pull: 'knob', cut: es ? 8 : 7, screws: 2 };
    const CHEST = { w: 1, d: 0.45, h: 0.85, base: { type: 'legs', h: 0.1275 }, rows: [['o', 0.1301], ['o', 0.1301], ['d', 0.1301], ['d', 0.1301], ['d', 0.1301]],
      runners: { k: 'soft', len: 0.4, ref: 'Hettich 9114274' }, hinges: null, pull: 'knob', holes: [], cut: 25, sheets: [2, 1], buy: 13, screws: 3 };
    const open = es ? 0.2525 : 0.2175;
    const CABINET = { w: 0.72, d: 0.28, h: 1.1, base: es ? { type: 'none', h: 0 } : { type: 'legs', h: 0.14 }, rows: [['o', open], ['o', open], ['o', open], ['r', open, 2]],
      runners: null, hinges: HINGED, pull: 'knob', holes: [], cut: 10, sheets: [1, 1], buy: es ? 8 : 12, screws: 2 };
    const D = es ? {
      chips: ['Primero pregunta', 'Cámbiala', 'Lo que no puede hacer', 'Estantes y cajones', 'Desde un dibujo'],
      you: 'Tú', assumed: 'Lo que Kobo ha supuesto', cant: 'Lo que Kobo aún no puede hacer', warn: 'A tener en cuenta',
      asks: 'Antes de dibujarla', free: 'Contestar es gratis.', picked: ' (elegida)',
      fills: { d: 'cajón', o: 'hueco', r: ['puerta', 'puertas'] },
      labels: { size: 'Medidas', top: 'Desde arriba', base: 'Base', boards: 'Tableros', runners: 'Guías', hinges: 'Bisagras', knobs: 'Pomos', fronts: 'Frentes', holes: 'Agujeros', parts: 'Piezas' },
      base: { legs: 'Patas', plinth: 'Zócalo', none: 'En el suelo' }, boards: 'Pino, 18 mm, y tablero de fibras, 3 mm',
      moves: { soft: 'Cierre suave', push: 'Empujar para abrir' }, noKnobs: 'Sin pomos', hole: (s) => `${s} en la tapa`,
      parts: (p) => `${p.cut} para cortar de ${p.sheets[0] === 1 ? 'un tablero' : 'dos tableros'} de pino y uno de fibras; ${p.buy} para comprar, con tornillos de ${p.screws} medidas`,
      svg: (name, p) => `Dibujo a escala de la ${name.toLowerCase()} que ha preparado Kobo: ${F.dims(p.w, p.d, p.h)}, ${p.rows.length} ${p.rows.length === 1 ? 'fila' : 'filas'}, ${p.base.type === 'legs' ? `sobre patas de ${F.part(p.base.h)}` : 'apoyada en el suelo'}.`,
      pause: 'Pausar los ejemplos', play: 'Ver los ejemplos',
      ex: [
        { name: 'Mesita de noche', piece: NIGHT, said: 'Una mesita de noche con tres cajones',
          ask: { q: '¿Qué medidas quieres para la mesita de noche?', opts: ['41 × 40 × 63 cm (habitual)', '40 × 36 × 53 cm (pequeña)', '47 × 41 × 68 cm (grande)'], pick: 0 },
          assumed: ['Medidas 41 × 40 × 63 cm (ancho × fondo × alto), las habituales para una mesita de noche.', 'Patas de 8 cm para que los tres cajones tengan altura suficiente.'] },
        { name: 'Mesita de noche', piece: NIGHT2, from: 0, said: 'El cajón de abajo el doble de alto, y que se abran al empujar, sin pomos',
          assumed: ['Los tiradores se quitan porque los cajones se abren empujando y no hay puertas ni tapa.'] },
        { name: 'Mesita de noche', piece: NIGHT3, from: 1, said: 'Mejor un solo armario con dos puertas, en roble macizo',
          cant: ['El roble macizo no está disponible en BOARDS; no se puede cambiar el material a roble macizo.'],
          assumed: ['Un solo armario con dos puertas: una fila con puerta doble y una balda interior.', 'Se añaden tiradores de pomo, ya que las puertas necesitan algo para abrirse.'] },
        { name: 'Cómoda', piece: CHEST, said: 'Una cómoda de 100 × 45 × 85 cm: dos estantes abiertos arriba y tres cajones debajo',
          warn: 'Con libros, los estantes de 96 cm de ancho se comban en este tablero, y más con los meses; déjalos por debajo de 93 cm o usa un tablero más grueso o más rígido.',
          assumed: ['Patas de 13 cm: en los muebles de Kobo son el 15 % de la altura, como mucho 14 cm.', 'Los dos estantes abiertos van arriba y los tres cajones debajo, con alturas repartidas a partes iguales.'] },
        { name: 'Estantería con puertas', piece: CABINET, said: 'Haz este mueble, con las medidas del dibujo',
          pic: { src: '/img/describe-sketch-es.webp', alt: 'Un dibujo a lápiz de un mueble de 72 cm de ancho, 110 de alto y 28 de fondo: tres estantes abiertos, uno con libros, sobre dos puertas con pomos redondos.' },
          warn: 'Es alta para lo poco que tiene de fondo: fíjala a la pared para que no pueda volcar.',
          assumed: ['Del dibujo: 72 cm de ancho, 28 cm de fondo y 110 cm de alto.', 'Del dibujo: tres estantes abiertos y, debajo, dos puertas con tiradores redondos.', 'La pieza va directamente al suelo, sin patas ni zócalo.'] },
      ],
    } : {
      chips: ['It asks first', 'Change it', 'What it can’t make', 'Shelves and drawers', 'From a sketch'],
      you: 'You', assumed: 'What Kobo assumed', cant: 'What Kobo can’t make yet', warn: 'Worth knowing',
      asks: 'Before Kobo draws it', free: 'Answering is free.', picked: ' (picked)',
      fills: { d: 'drawer', o: 'open', r: ['door', 'doors'] },
      labels: { size: 'Size', top: 'From the top', base: 'Base', boards: 'Boards', runners: 'Runners', hinges: 'Hinges', knobs: 'Knobs', fronts: 'Fronts', holes: 'Holes', parts: 'Parts' },
      base: { legs: 'Legs', plinth: 'A plinth', none: 'On the floor' }, boards: 'Pine board, 18 mm and Hardboard, 3 mm',
      moves: { soft: 'Soft-close', push: 'Push to open' }, noKnobs: 'No knobs', hole: (s) => `${s} in the top`,
      parts: (p) => `${p.cut} to cut from ${p.sheets[0] === 1 ? 'one sheet' : 'two sheets'} of pine and one of hardboard; ${p.buy} to buy, with screws in ${p.screws} sizes`,
      svg: (name, p) => `A drawing to scale of the ${name.toLowerCase()} Kobo drew up: ${F.dims(p.w, p.d, p.h)}, ${p.rows.length} ${p.rows.length === 1 ? 'row' : 'rows'}, ${p.base.type === 'legs' ? `on ${F.part(p.base.h)} legs` : 'standing on the floor'}.`,
      pause: 'Pause the examples', play: 'Play the examples',
      ex: [
        { name: 'Nightstand', piece: NIGHT, said: 'A nightstand with three drawers',
          ask: { q: 'What size should the nightstand be?', opts: ['41 × 40 × 63 cm (typical bedside table)', '45 × 40 × 60 cm', '50 × 40 × 65 cm'], pick: 0 },
          assumed: ['Sized 41 × 40 × 63 cm as chosen (width × depth × height).', 'Short 10 cm legs suit the low piece.', 'Kept soft-close runners and round knobs.'] },
        { name: 'Nightstand', piece: NIGHT2, from: 0, said: 'Make the bottom drawer twice as tall, and push to open with no knobs',
          assumed: ['Push-to-open runners are used for all three drawers, so no knobs are fitted anywhere.'] },
        { name: 'Nightstand', piece: NIGHT3, from: 1, said: 'One cupboard with two doors instead, in solid oak',
          cant: ['Solid oak is not a board Kobo offers; the nearest is the current pine board.'],
          assumed: ['The cupboard is the whole piece: one door row replaces the three drawers.', 'Knobs are fitted because the doors are no longer push-to-open.'] },
        { name: 'Chest of drawers', piece: CHEST, said: 'A chest of drawers, 100 × 45 × 85 cm: two open shelves at the top and three drawers below',
          warn: 'Shelves 96 cm wide bend under books in this board, more as the months go by; keep them under 93 cm, or use a thicker or stiffer board.',
          assumed: ['Legs 13 cm tall: on Kobo’s cabinets they’re 15% of the height, at most 14 cm.', 'The two open shelves share the top of the body equally, and the three drawers share the rest equally.'] },
        { name: 'Cabinet', piece: CABINET, said: 'Make this cabinet, at the sizes on the sketch',
          pic: { src: '/img/describe-sketch.webp', alt: 'A pencil sketch of a cabinet 72 cm wide, 110 cm high and 28 cm deep: three open shelves, books on one, over two doors with round knobs.' },
          warn: 'It’s tall for its depth: fix it to the wall so it can’t tip over.',
          assumed: ['Legs 14 cm tall: on Kobo’s cabinets they’re 15% of the height, at most 14 cm.', 'From the picture: 72 cm wide, 28 cm deep and 110 cm high.', 'From the picture: three open shelves above a two-door cupboard.'] },
      ],
    };
    const MARK = 'M6 6H42V12H6ZM6 18H15.51L6 27.51ZM32.49 18H42V27.51ZM6 42V36L24 18 42 36V42Z';
    const chat = $('dz-chat'), svg = $('dz-svg'), facts = $('dz-facts'), title = $('dz-name'), bar = $('dz-bar'), made = svg.parentNode;
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

    /* ---- The piece, drawn: an oblique view, the front true to size, depth going back up to the right ---- */
    const OX = Math.cos(Math.PI / 6) * 0.45, OY = Math.sin(Math.PI / 6) * 0.45, TB = 0.018;
    const VB = { w: 400, h: 360, ml: 46, mr: 44, mb: 44 };            // its viewBox in index.html and aspect-ratio in landing.css too
    // one scale for all of them, the one that fits the widest and the tallest (the chest, the sketch's cabinet)
    const SC = Math.min(...D.ex.map(({ piece: p }) => Math.min((VB.w - VB.ml - VB.mr) / (p.w + p.d * OX), (VB.h - 14 - VB.mb) / (p.h + p.d * OY))));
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
      // the rows from the top down: a drawer front 2 mm in from its opening, an open row its shadowed inside, doors as their leaves
      // (doorLeaves: 2 mm in from the opening and from each other; a knob 4 cm in from a leaf's free edge, a third of the way down
      // it, at most 7 cm, as buildCabinet puts it); a board between two rows unless both are drawers (src/design.js, solveRows)
      const knob = p.knob === undefined ? (p.pull === 'knob' ? 1 : 0) : p.knob;
      const knobAt = (x, y) => { const c = P(x, y, 0); if (knob > 0.01) out.push(`<circle class="knob" cx="${n(c[0])}" cy="${n(c[1])}" r="${n(0.011 * SC)}" opacity="${knob.toFixed(2)}"/>`); };
      let yt = p.h - TB;
      p.rows.forEach(([fill, oh, leaves], k) => {
        const yb = yt - oh;
        if (fill === 'd') {
          out.push(path([P(TB + 0.002, yb + 0.002, 0), P(p.w - TB - 0.002, yb + 0.002, 0), P(p.w - TB - 0.002, yt - 0.002, 0), P(TB + 0.002, yt - 0.002, 0)], 'in'));
          knobAt(p.w / 2, (yb + yt) / 2);
        } else if (fill === 'r') {
          const nl = leaves || 1, a0 = TB + 0.002, lw = (p.w - 2 * a0 - (nl - 1) * 0.002) / nl, y0 = yb + 0.002, y1 = yt - 0.002;
          for (let j = 0; j < nl; j++) {
            const a = a0 + j * (lw + 0.002), b = a + lw;
            out.push(path([P(a, y0, 0), P(b, y0, 0), P(b, y1, 0), P(a, y1, 0)], 'in'));
            knobAt(j < nl / 2 ? b - 0.04 : a + 0.04, y1 - Math.min((y1 - y0) / 3, 0.07));
          }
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
            rows: same ? p.rows.map((r, i) => [r[0], L(a.rows[i][1], r[1]), r[2]]) : p.rows, knob: L(a.pull === 'knob' ? 1 : 0, p.pull === 'knob' ? 1 : 0),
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

    /* ---- What the app's dialog lists for it (design.jsx, designFacts), through the page's units, then its parts ---- */
    function showFacts(ex, animate) {
      const p = ex.piece, T = D.labels, rows = [
        [T.size, F.dims(p.w, p.d, p.h)],
        [T.top, p.rows.map(([f, h, nl]) => `${f === 'r' ? D.fills.r[nl > 1 ? 1 : 0] : D.fills[f]} ${F.in(h)}`).join(', ')],
        [T.base, p.base.type === 'none' ? D.base.none : `${D.base[p.base.type]}, ${p.base.type === 'legs' ? F.part(p.base.h) : F.in(p.base.h)}`],
        [T.boards, D.boards],
        p.runners && [T.runners, `${D.moves[p.runners.k]}, ${F.in(p.runners.len)} · ${p.runners.ref}`],
        p.hinges && [T.hinges, `${D.moves[p.hinges.k]}, ${p.hinges.angle}° · ${p.hinges.ref}`],
        p.pull === 'knob' ? [T.knobs, KNOB] : [T.fronts, D.noKnobs],
        p.holes.length && [T.holes, p.holes.map(o => D.hole(F.mm(o.dia))).join(', ')],
        [T.parts, D.parts(p)],
      ].filter(Boolean);
      facts.replaceChildren(...rows.map(([k, v], i) => { const d = el('div'); d.style.animationDelay = `${i * 60}ms`; d.append(el('dt', '', k), el('dd', '', v)); return d; }));
      facts.classList.toggle('in', !!animate && !calm);
      title.textContent = ex.name;
      svg.setAttribute('aria-label', D.svg(ex.name, p));
    }

    /* ---- The chat ---- */
    const who = () => { const s = el('span', 'dz-who'); s.innerHTML = `<svg width="14" height="14" viewBox="0 0 48 48" fill="currentColor" aria-hidden="true"><path d="${MARK}"/></svg>`; s.append('Kobo'); return s; };
    const list = (head, items, cls = '') => { const w = el('div', cls); w.append(el('h4', '', head)); const ul = el('ul'); ul.append(...items.map(x => el('li', '', x))); w.append(ul); return w; };
    // pic: a picture sent with the words (the sketch), shown whole above them while they're typed
    function youSays(text, typed, pic) {
      const m = el('div', 'dz-msg you in'), sr = el('span', 'sr', `${D.you}: ${text}`), seen = el('span', '', typed ? '' : text);
      seen.setAttribute('aria-hidden', 'true');
      if (pic) { const img = el('img', 'dz-pic'); Object.assign(img, { src: pic.src, alt: pic.alt, width: 360, height: 344, decoding: 'async' }); m.append(img); }
      m.append(sr, seen); chat.append(m); return seen;
    }
    function koboAsks(ask, picked) {
      const m = el('div', 'dz-msg kobo in'), ul = el('ul', 'dz-opts');
      ul.append(...ask.opts.map((o, i) => { const li = el('li', i === ask.pick && picked ? 'on' : '', o); if (i === ask.pick) li.append(el('span', 'sr', D.picked)); return li; }));
      m.append(who(), el('h4', '', D.asks), el('p', '', ask.q), ul, el('p', 'dz-free', D.free)); chat.append(m); return ul;
    }
    function koboAnswers(ex) {
      const m = el('div', 'dz-msg kobo in'); m.append(who());
      if (ex.cant) m.append(list(D.cant, ex.cant));
      if (ex.warn) { const c = el('p', 'dz-note'); c.append(el('b', '', D.warn), ex.warn); m.append(c); }
      if (ex.assumed) m.append(list(D.assumed, ex.assumed));
      chat.append(m);
    }
    const dots = () => { const d = el('span', 'dz-dots'); d.setAttribute('aria-hidden', 'true'); d.append(el('i'), el('i'), el('i')); chat.append(d); return d; };

    /* ---- Playing them ---- */
    let at = -1, run = 0, auto = false, inView = false, wake = null, started = false;   // started: playing, or someone picked
    const chips = D.chips.map((c, i) => { const b = el('button', 'dz-chip', c); b.type = 'button'; b.setAttribute('aria-pressed', 'false'); b.dataset.ga = 'describe-example'; b.addEventListener('click', () => { started = true; stopAuto(); play(i, true); }); return b; });
    const pause = el('button', 'dz-pause'); pause.type = 'button'; pause.dataset.ga = 'describe-pause';
    const ICON = { pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>', play: '<path d="M7 4.5v15l12-7.5z"/>' };
    const setPause = () => { pause.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${auto ? ICON.pause : ICON.play}</svg>`; pause.setAttribute('aria-label', auto ? D.pause : D.play); pause.title = auto ? D.pause : D.play; };
    pause.addEventListener('click', () => { started = true; if (auto) { stopAuto(); play(at, false); } else { auto = true; setPause(); play(at < 0 || at === D.ex.length - 1 ? 0 : at, true); } });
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
        youSays(ex.said, false, ex.pic);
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
        const typed = youSays(ex.said, true, ex.pic);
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

    // the first example as it ends, until the section comes into view; then, unless someone has picked one, all five once
    play(0, false);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((seen) => {
        inView = seen[0].isIntersecting;
        if (inView && wake) wake();
        if (inView && !started && !calm) { started = true; auto = true; setPause(); play(0, true); }
      }, { threshold: 0.35 }).observe($('describe'));
    }
  }
})();
