/* =====================================================================
   How it's made: an assembly view, like a flat-pack booklet, for what Kobo can take apart.
   - A frame moulding: four pieces cut at 45° from a shop's strips, fixed to the wall with adhesive and pins.
   - The cabinets among Kobo's basics (a bedside table, a chest of drawers, a bookcase): boards cut to size, glued and screwed.
   - IKEA's KALLAX 77 × 77, on the floor or on its underframe: what's in IKEA's boxes, put together as its booklets show.
   A shop's own furniture isn't otherwise taken apart: Kobo can't know how it's really made, and its instructions are on the shop's
   page. The KALLAX is the exception because its booklets were read, step by step, into kallaxKit.
   A kit says what something is made of: its pieces (a letter each, where each goes, which way it comes apart, for a fixing where it
   goes in All when that differs (all: a dowel rides with the panel it's tapped into), the step that fixes
   it), the steps, the stock it's cut from (strips or boards) with a cut plan, the fixings and tools, and what it costs.
   The view (openAssembly) covers the studio. The room stops drawing while it's open (pauseRoom), and this view's own 3D draws
   only when something changes: turning it, the slider, a step.
   ===================================================================== */

/* Raw materials come from shops' catalogues: a moulding's strips, and boards (wood shops list them; Kobo's basic boards stand in until
   they do). Fixings and tools come from no shop in Kobo yet: they link to a search on Amazon (amazon.es) through the provisional
   Kobo Paint vendor, so its affiliate tag and disclosure go on them too, and like it they show no prices (docs/CATALOG.md). */
const WORKSHOP_REF = 'shop:kobo-paint:workshop';
const amazonSearch = (q) => 'https://www.amazon.es/s?k=' + q.trim().split(/\s+/).map(encodeURIComponent).join('+');
/* Each supply: its name, the Amazon search for it, its Lucide icon (ICONS, app-ui.js) and what it's for (the Catalogue says it). */
const SUPPLIES = {
  adhesive: ['Mounting adhesive for mouldings', 'adhesivo montaje molduras', 'test-tube', 'For moulding frames'],
  pins25: ['Panel pins, 25 mm', 'clavos sin cabeza 25 mm', 'pin', 'For moulding frames'],
  pins20: ['Panel pins, 20 mm', 'puntas 20 mm', 'pin', 'For the backs of the furniture you make'],
  filler: ['Wood filler', 'masilla madera', 'cylinder', 'For frames and the furniture you make'],
  sand: ['Sandpaper, 120 and 180 grit', 'papel lija madera grano 120 180', 'sticky-note', 'For frames and the furniture you make'],
  glue: ['Wood glue', 'cola blanca carpinteria', 'droplet', 'For the furniture you make'],
  screws40: ['Wood screws, 4 × 40 mm', 'tornillos madera 4x40', 'bolt', 'For the furniture you make: its box and drawers'],
  screws25: ['Wood screws, 3.5 × 25 mm', 'tornillos madera 3,5x25', 'bolt', 'For drawer fronts'],
  screws16: ['Wood screws, 3.5 × 16 mm', 'tornillos madera 3,5x16', 'bolt', 'For drawer runners'],
  knobs: ['Knobs', 'pomos cajon', 'circle-dot', 'For drawers'],
  legs: ['Furniture legs with mounting plates', 'patas mueble con placa', 'package', 'For chests of drawers and bedside tables'],
  finish: ['Paint for furniture, or a wood oil', 'pintura muebles madera', 'paintbrush', 'For the furniture you make'],
  wall: ['Screws and plugs for your wall', 'tacos y tornillos cabeza redonda pared', 'bolt', 'For fixing furniture to the wall: not in IKEA’s boxes'],
};
/* Each tool: its name, the Amazon search for it, and its Lucide icon (ICONS, app-ui.js): the nearest Lucide has, the toolbox when it
   has none near (no saw, caulking gun, filling knife or clamp: a blade, a syringe-like tube, a blade, the toolbox). */
const TOOLS = {
  tape: ['Tape measure', 'cinta metrica', 'ruler'],
  pencil: ['Pencil', 'lapiz carpintero', 'pencil'],
  level: ['Spirit level', 'nivel de burbuja', 'ruler-dimension-line'],
  mitre: ['Mitre saw, or a mitre box and saw', 'caja ingletes con sierra', 'slice'],
  gun: ['Caulking gun', 'pistola silicona', 'syringe'],
  hammer: ['Hammer and a nail punch', 'martillo botador', 'hammer'],
  knife: ['Filling knife', 'espatula masilla', 'slice'],
  sander: ['Sanding block', 'taco lijar', 'eraser'],
  square: ['Try square', 'escuadra carpintero', 'triangle-right'],
  saw: ['A saw, or have the boards cut to size where you buy them', 'sierra de calar', 'slice'],
  drill: ['Drill-driver', 'taladro atornillador', 'drill'],
  bits: ['3 mm drill bit and a countersink', 'broca avellanadora madera', 'drill'],
  bit6: ['6 mm wood drill bit', 'broca madera 6 mm', 'drill'],
  clamps: ['Two clamps', 'sargentos carpintero', 'toolbox'],
  brush: ['Brush', 'brocha', 'paintbrush'],
  screwdrivers: ['Flat and cross-head screwdrivers', 'juego destornilladores plano estrella', 'toolbox'],
  claw: ['Hammer', 'martillo carpintero', 'hammer'],
};
/* What each kind of kit needs (a cabinet's 6 mm bit only for hidden runners); IKEA's booklets draw theirs, and the drill is for the
   wall. */
const FRAME_TOOLS = ['tape', 'pencil', 'level', 'mitre', 'gun', 'hammer', 'knife', 'sander'];
const CABINET_TOOLS = ['tape', 'pencil', 'square', 'saw', 'drill', 'bits', 'bit6', 'clamps', 'hammer', 'sander', 'brush'];
const IKEA_TOOLS = ['screwdrivers', 'claw', 'pencil', 'level', 'drill'];
/* The tools, and the fixings and supplies, as products for the Catalogue (under Wood and tools): Amazon searches like How it's
   made's, through Kobo Paint's vendor so they take its Amazon tag and disclosure and show no prices; each with its icon and what
   it's for. Only bought, never placed in a room. */
const toolUse = (k) => (k === 'bit6' ? 'For hidden drawer runners' : !FRAME_TOOLS.includes(k) && !CABINET_TOOLS.includes(k) ? 'For flat-pack furniture'
  : FRAME_TOOLS.includes(k) && CABINET_TOOLS.includes(k) ? 'For frames and the furniture you make'
  : FRAME_TOOLS.includes(k) ? 'For moulding frames' : 'For the furniture you make');
const amazonProduct = (kind, key, [name, q, ic], use) => ({ ref: `shop:kobo-paint:${kind}-${key}`, id: `${kind}-${key}`, kind, name, shop: 'Amazon search',
  url: amazonSearch(q), price: null, priceOnSite: true, icon: ic, use, color: '#d4dad5', photo: null, model: null, w: 0.1, d: 0.1, h: 0.1 });
const toolProducts = () => Object.entries(TOOLS).map(([k, t]) => amazonProduct('tool', k, t, toolUse(k)));
const fixingProducts = () => Object.entries(SUPPLIES).map(([k, s]) => amazonProduct('fixing', k, s, s[3]));
const cm1 = (m) => uLen(m, 'cut');                      // a cut: to the millimetre, or to the sixteenth of an inch
const fmt1 = (v) => v.toLocaleString(undefined, { maximumFractionDigits: 1 });
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/* ---------- Kits ---------- */
/* A length of moulding cut at 45° at both ends, the long side out: its profile across x (the outer edge at +x) and y (out of the
   wall), its length along z, from 0 to len along the outer edge. */
function mitredPiece(m, len) {
  const geo = new THREE.ExtrudeGeometry(mouldingShape(m), { depth: len, bevelEnabled: false, curveSegments: 12 });
  const pos = geo.attributes.position, half = m.face / 2;
  for (let i = 0; i < pos.count; i++) { const cut = half - pos.getX(i); pos.setZ(i, pos.getZ(i) < len / 2 ? cut : len - cut); }
  geo.computeVertexNormals();
  return geo;
}
/* A frame of moulding: A along the top and the bottom, B up the sides, each cut at 45° at both ends, fixed with adhesive and pins.
   n frames are built alike (a frame and its linked copies): the strips, fixings and cost are for all of them. The frame stands in
   the wall's plane (x across, y up), z out of the wall. */
function frameKit(f, n = 1, title = 'Frame') {
  const m = f.moulding, prof = m || { face: 0.035, depth: 0.016, shape: 'flat' }, L = m ? m.len : 2.4;
  const lw = f.w + prof.face, lh = f.h + prof.face, out = Math.max(lw, lh) * 0.3;
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), neg = (v) => v.clone().negate();
  const at = (xa, ya, za, x, y) => new THREE.Matrix4().makeBasis(xa, ya, za).setPosition(x, y, 0);
  const piece = (letter, len, mat, dx, dy, step) => ({ letter, geo: () => mitredPiece(prof, len), mat, move: new THREE.Vector3(dx * out, dy * out, out * 0.45), step });
  const pieces = [
    piece('A', lw, at(neg(Y), Z, neg(X), lw / 2, -f.h / 2), 0, -1, 3),       // the bottom: its outer edge down
    piece('B', lh, at(neg(X), Z, Y, -f.w / 2, -lh / 2), -1, 0, 4),
    piece('B', lh, at(X, Z, neg(Y), f.w / 2, lh / 2), 1, 0, 4),
    piece('A', lw, at(Y, Z, X, -lw / 2, f.h / 2), 0, 1, 5),
  ];
  const each = [['A', lw], ['A', lw], ['B', lh], ['B', lh]], cuts = [];
  for (let i = 0; i < n; i++) for (const [letter, len] of each) cuts.push({ letter, len });
  const strips = stripPlan(cuts, L), metres = n * 2 * (lw + lh), pins = n * each.reduce((t, [, len]) => t + Math.ceil(len / 0.3) + 1, 0);
  const name = m ? m.name : 'Any moulding, 35 × 16 mm', two = n > 1 ? `two a frame, ${2 * n} in all` : 'two';
  return {
    title, copies: n > 1 ? n : 0,                       // shown beside the title, centred at the top: "Frame 1 × 3"
    sub: n > 1 ? `Made with its ${plural(n - 1, 'linked copy', 'linked copies')}: the parts, strips and cost are for all ${n}` : 'A frame of moulding',
    // said where the numbers are: one piece per side, and with linked copies, why there are more
    alike: n > 1 ? `One piece of moulding per side: 4 for each frame. ${title} and its ${plural(n - 1, 'linked copy', 'linked copies')} are made alike, so the parts, strips and cost here are for all ${n} frames.` : '',
    view: new THREE.Vector3(0.45, 0.28, 1),            // looked at from in front of the wall, a little to the right and above
    wall: { w: lw, h: lh },
    pieces,
    parts: [
      { letter: 'A', name: 'Top and bottom', size: cm1(lw), count: 2 * n, each: n > 1 ? '2 a frame' : '', note: '45° at both ends, long side out', prof },
      { letter: 'B', name: 'Sides', size: cm1(lh), count: 2 * n, each: n > 1 ? '2 a frame' : '', note: '45° at both ends, long side out', prof },
    ],
    steps: [
      { text: `Mark where it goes: its outer edge in pencil, ${cm1(lw)} wide and ${cm1(lh)} high, its bottom ${cm1(Math.max(0, f.v - prof.face / 2))} off the floor. Check the lines with a level.` },
      { text: `Cut the pieces, each at 45° at both ends with the long side out: A ${cm1(lw)} (${two}) and B ${cm1(lh)} (${two}). Cut one, hold it against the line, then cut the rest.`, all: true },
      { text: `Fix A along the bottom line: a bead of adhesive along its back, pressed on, and a pin every ${uLen(0.3)}. Check it is level.` },
      { text: 'Fix the sides B the same way, their mitres closing on the ends of A.' },
      { text: 'Fix the top A last, closing the corners. Wipe off any adhesive that squeezes out.' },
      { text: 'When the adhesive has set, punch the pins in, fill the joints and the holes, sand them smooth and paint.' },
    ],
    stock: { kind: 'strips', len: L, list: strips, name, prof,
      text: `${plural(strips.length, 'strip')} of ${uRun(L)}${n > 1 ? ` for the ${n} frames` : ''} · ${plural(cuts.length, 'piece')}, ${uRun(metres)} along their long sides · ${uMm(0.005)} lost a cut` },
    supplies: [[SUPPLIES.adhesive, plural(Math.max(1, Math.ceil(metres / 10)), 'cartridge')], [SUPPLIES.pins25, `about ${pins}`], [SUPPLIES.filler, 'a small tub'], [SUPPLIES.sand, 'a sheet or two']],
    tools: FRAME_TOOLS.map(k => TOOLS[k]),
    cost: m && m.price !== null ? [{ text: `${plural(strips.length, 'strip')} of ${m.name}`, amount: strips.length * m.price, url: m.url, ref: m.ref }] : [],
    unpriced: [m ? '' : 'the moulding (none chosen from a shop)', 'the adhesive, pins, filler and sandpaper (Amazon shows its prices)'].filter(Boolean),
  };
}
/* The pieces Kobo can take apart: its own basic pieces that are boxes of boards (cabinetKit), and IKEA's KALLAX 77 × 77 on the floor
   or on its underframe, from IKEA's booklets (kallaxKit). pieceKit makes How it's made for one, null for anything else. */
const isCabinet = (p) => !!p && String(p.ref || '').startsWith('basic:') && (p.kind === 'dresser' || p.kind === 'bookcase');
const isKallax22 = (p) => { const k = kallaxOf(p); return !!k && k.cols === 2 && k.rows === 2; };
const canTakeApart = (p) => isCabinet(p) || isKallax22(p);
const pieceKit = (p, choose = null) => (isCabinet(p) ? cabinetKit(p, choose) : isKallax22(p) ? kallaxKit(p) : null);
/* The boards a cabinet is cut from, chosen in the view and kept with the piece (p.make.main and .back): one 12 mm or thicker for the
   box and drawers, one under 8 mm for the back and the drawer bottoms. Any board in the catalogue; Kobo's basic pine and hardboard
   when none is chosen, or the chosen one is no longer listed. Its runners are p.make.runners (RUNNERS, app-data.js). */
const BOARD_DEFAULT = { main: 'basic:board-pine18', back: 'basic:board-hdf3' };
const boardList = (which) => allProducts().filter(p => p.kind === 'board' && p.board && (which === 'back' ? p.board.thick < 0.008 : p.board.thick >= 0.012));
const boardOf = (which, ref) => { const list = boardList(which); return list.find(p => p.ref === ref) || list.find(p => p.ref === BOARD_DEFAULT[which]) || list[0] || null; };
/* A cabinet at the piece's outside size, from its boards (their thickness sets the parts' sizes, their sheets the cut plan and their
   price the cost) and its runners. A bedside table or a chest of drawers stands on legs with drawers (as the 3D draws it: one drawer
   about every 25 cm); a bookcase has a shelf about every 36 cm. Pieces sit on the floor's centre (x across, y up, z to the front).
   choose(change): what the view calls with another board or kind of runner ({ main }, { back } or { runners }); the studio keeps it
   with the piece when the home is the person's own. */
function cabinetKit(p, choose = null) {
  const make = p.make || {}, main = boardOf('main', make.main), back = boardOf('back', make.back);
  const t = main ? main.board.thick : 0.018, tb = back ? back.board.thick : 0.003;
  const drawers = p.kind === 'dresser', { w, d, h } = p;
  const legH = drawers ? Math.min(0.14, h * 0.15) : 0, H = h - legH, sd = d - tb, k = Math.max(w, h, d) * 0.45;
  const pieces = [], parts = new Map(), boards = [], thin = [];
  const row = (letter, name, size, note) => { const r = parts.get(letter) || { letter, name, size, note, count: 0 }; r.count++; parts.set(letter, r); };
  const board = (letter, name, sx, sy, sz, cx, cy, cz, mv, step) => {
    pieces.push({ letter, geo: () => new THREE.BoxGeometry(sx, sy, sz), mat: new THREE.Matrix4().makeTranslation(cx, cy, cz), move: new THREE.Vector3(...mv), step });
    const [a, b, c] = [sx, sy, sz].sort((x, y) => y - x), hard = c < 0.01;
    row(letter, name, `${cm1(a)} × ${cm1(b)}`, `${mm(hard ? tb : t)} mm ${hard ? 'back board' : 'board'}`);
    (hard ? thin : boards).push({ letter, a, b });
  };
  const bought = (letter, name, size, geo, cx, cy, cz, mv, step) => {
    pieces.push({ letter, geo, mat: new THREE.Matrix4().makeTranslation(cx, cy, cz), move: new THREE.Vector3(...mv), step });
    row(letter, name, size, 'bought');
  };
  const run = runnerOf(p);
  let steps, n = 0, bw = 0, bd = 0, NL = 0;
  if (drawers) {
    const sideH = H - t, ih = H - 2 * t;
    n = Math.max(1, Math.min(5, Math.round(H / 0.25)));
    const oh = ih / n;
    // the runners: the longest usual length (20 to 60 cm, every 5 cm) that fits behind the fronts with 5 mm to spare. The drawer
    // is as long (10 mm less on hidden ones) and narrower than its opening by the runners' gap each side.
    NL = Math.min(0.6, Math.max(0.2, Math.floor((d - tb - t - 0.005) / 0.05 + 1e-6) * 0.05));
    bw = w - 2 * t - 2 * run.gap; bd = run.under ? NL - 0.01 : NL;
    const bh = oh - 0.04, bz = d / 2 - t - bd / 2, lift = run.under ? 0.013 : 0;
    board('A', 'Sides', t, sideH, sd, -(w / 2 - t / 2), legH + sideH / 2, tb / 2, [-k, 0, 0], 1);
    board('A', 'Sides', t, sideH, sd, w / 2 - t / 2, legH + sideH / 2, tb / 2, [k, 0, 0], 1);
    board('C', 'Bottom', w - 2 * t, t, sd, 0, legH + t / 2, tb / 2, [0, 0, 0], 1);
    board('B', 'Top', w, t, d, 0, legH + H - t / 2, 0, [0, k, 0], 2);
    board('D', 'Back', w, sideH, tb, 0, legH + sideH / 2, -d / 2 + tb / 2, [0, 0, -k], 3);
    for (const sx of [-1, 1]) for (const sz of [-1, 1])
      bought('L', 'Legs, with their plates', `${cm1(legH)} high`, () => new THREE.CylinderGeometry(0.02, 0.015, legH, 14), sx * (w / 2 - 0.05), legH / 2, sz * (d / 2 - 0.05), [0, -k * 0.5, 0], 4);
    for (let i = n - 1; i >= 0; i--) {                 // from the top drawer down: the top one is shown being made, the others alike
      const y0 = legH + t + i * oh, by = y0 + 0.015, from = pieces.length;
      board('F', 'Drawer sides', t, bh, bd, -(bw / 2 - t / 2), by + bh / 2, bz, [-k * 0.3, 0, k * 1.1], 5);
      board('F', 'Drawer sides', t, bh, bd, bw / 2 - t / 2, by + bh / 2, bz, [k * 0.3, 0, k * 1.1], 5);
      // the front and back between the sides: on hidden runners they stand on the bottom, cut from the box's board and fixed
      // between the sides 13 mm up, so the runners fit under it; otherwise a thin bottom is pinned underneath
      const gh = bh - (run.under ? lift + t : 0), gy = by + bh - gh / 2;
      board('G', 'Drawer fronts and backs', bw - 2 * t, gh, t, 0, gy, bz + bd / 2 - t / 2, [0, 0, k * 1.35], 5);
      board('G', 'Drawer fronts and backs', bw - 2 * t, gh, t, 0, gy, bz - bd / 2 + t / 2, [0, 0, k * 0.85], 5);
      if (run.under) board('H', 'Drawer bottoms', bw - 2 * t, t, bd, 0, by + lift + t / 2, bz, [0, -k * 0.25, k * 1.1], 5);
      else board('H', 'Drawer bottoms', bw, tb, bd, 0, by - tb / 2, bz, [0, -k * 0.25, k * 1.1], 5);
      if (i < n - 1) for (const pc of pieces.slice(from)) pc.rep = true;
      // a runner each side, its front the fronts' thickness back from the box's front edge: in the gap beside the drawer (rollers
      // along its lower edge), or, hidden, under its bottom just inside its sides
      const [rw, rh, rx, ry] = run.under ? [0.022, 0.012, bw / 2 - t - 0.011, by + 0.006]
        : run.rollers ? [0.0125, 0.03, bw / 2 + 0.00625, by + 0.011] : [0.0127, Math.min(0.045, bh - 0.01), bw / 2 + 0.00635, by + bh / 2];
      for (const sx of [-1, 1])
        bought('M', 'Runners', `${run.chip}, ${uLen(NL, 'in')}, one each side`, () => new THREE.BoxGeometry(rw, rh, NL), sx * rx, ry, d / 2 - t - NL / 2, [sx * k * 0.45, 0, k * 0.9], 6);
      board('E', 'Drawer fronts', w - 2 * t - 0.004, oh - 0.004, t, 0, y0 + oh / 2, d / 2 - t / 2, [0, 0, k * 1.6], 7);
      if (!run.push) bought('K', 'Knobs', 'any', () => new THREE.CylinderGeometry(0.014, 0.014, 0.024, 16).rotateX(Math.PI / 2), 0, y0 + oh / 2, d / 2 + 0.012, [0, 0, k * 2], 7);
    }
    const each = n > 1, s = each ? 's' : '', make = each ? `the ${n} drawers, each the same way` : 'the drawer', back = mm(t);
    steps = [
      { text: 'Glue the bottom C between the sides A, flush at the front, and screw through each side into it. Drill 3 mm pilot holes and countersink them first.' },
      { text: 'Glue and screw the top B onto the sides, flush at the back and at the sides.' },
      { text: `Check the box is square (its two diagonals the same), then pin the back D on, a pin every ${uLen(0.15)}.` },
      { text: 'Lay it on its back and screw a leg L into each corner of the bottom with its plate.' },
      { text: `Make ${make}: ${run.under
        ? 'glue and screw the bottom H between two sides F, 13 mm up from their lower edges so the runners fit under it, then the front and back G onto it, between the sides. Check it is square, then cut the notches and drill the holes the runners’ sheet shows at the back.'
        : 'glue and screw a front and a back G between two sides F, check it is square, and pin a bottom H underneath.'}` },
      { text: run.under
        ? `Screw the runners M to the box’s sides at the bottom of ${each ? 'each drawer’s' : 'the drawer’s'} space, level and ${back} mm back from the front edge, and their clips under the front corners of ${each ? 'each drawer’s' : 'the drawer’s'} bottom. Set ${each ? 'each drawer' : 'the drawer'} on its runners and push it in until the clips click.`
        : run.rollers
        ? `Screw the runners’ box parts M to the box’s sides, level and ${back} mm back from the front edge, the wheel at the front, and their drawer parts along the lower edges of the drawer sides, the wheel at the back. Set the drawer${s} in.`
        : `Screw the runners M into the box, level, ${each ? 'each at its drawer’s height' : 'at the drawer’s height'} and ${back} mm back from the front edge, and onto the drawer${s}; slide ${each ? 'them' : 'it'} in.` },
      { text: run.push
        ? `Fix the fronts E from inside the drawers with two short screws each, a 2 mm gap all round. Push ${each ? 'each drawer' : 'the drawer'} in and let go: it should spring out (the runners’ catch sets how far).`
        : 'Fix the fronts E from inside the drawers with two short screws each, a 2 mm gap all round, and fit the knobs K.' },
      { text: 'Fill the screw holes, sand, and paint or oil it.' },
    ];
  } else {
    const sideH = h - t, sh = Math.max(1, Math.round(h / 0.36)), sp = sideH / sh;
    board('A', 'Sides', t, sideH, sd, -(w / 2 - t / 2), sideH / 2, tb / 2, [-k, 0, 0], 1);
    board('A', 'Sides', t, sideH, sd, w / 2 - t / 2, sideH / 2, tb / 2, [k, 0, 0], 1);
    board('C', 'Bottom', w - 2 * t, t, sd, 0, t / 2, tb / 2, [0, 0, 0], 1);
    board('B', 'Top', w, t, d, 0, h - t / 2, 0, [0, k, 0], 2);
    for (let i = 1; i < sh; i++) board('E', 'Shelves', w - 2 * t, t, sd - 0.01, 0, i * sp + t / 2, tb / 2 + 0.005, [0, 0, k * 1.2], 3);
    board('D', 'Back', w, sideH, tb, 0, sideH / 2, -d / 2 + tb / 2, [0, 0, -k], 4);
    steps = [
      { text: 'Glue the bottom C between the sides A, flush at the front, and screw through each side into it. Drill 3 mm pilot holes and countersink them first.' },
      { text: 'Glue and screw the top B onto the sides, flush at the back and at the sides.' },
      { text: sh > 1 ? 'Mark the shelves’ heights on both sides with a square, then glue and screw the shelves E in, two screws through each side.' : 'Check the box is square.' },
      { text: `Check the box is square (its two diagonals the same), then pin the back D on, a pin every ${uLen(0.15)}.` },
      { text: 'Fill the screw holes, sand, and paint or oil it.' },
    ];
  }
  const mb = main ? main.board : { len: 2.44, wid: 1.22 }, bb = back ? back.board : { len: 2.44, wid: 1.22 };
  const sheets = sheetPlan(boards, mb.len, mb.wid), sheets3 = sheetPlan(thin, bb.len, bb.wid);
  const area = boards.reduce((s, r) => s + r.a * r.b, 0), perJoint = Math.max(2, Math.ceil(sd / 0.25));
  const joints = 4 + (drawers ? 0 : 2 * Math.max(0, parts.has('E') ? parts.get('E').count : 0));
  // the back's pins, and the drawers' bottoms when they're pinned on; the drawers' screws: 8 for each box, and 6 more where the bottom
  // is screwed between the sides; 4 short ones a front; the runners' own, about 4 a part
  const pins = Math.ceil(2 * (w + H) / 0.15) + (run.under ? 0 : n * Math.ceil(2 * (bw + bd) / 0.15));
  const supplies = [
    [SUPPLIES.glue, 'a bottle'],
    [SUPPLIES.screws40, `about ${joints * perJoint + n * (run.under ? 14 : 8)}`],
    ...(drawers ? [[SUPPLIES.screws25, `about ${n * 4}, for the fronts`], [SUPPLIES.screws16, `about ${n * (run.under ? 12 : 16)}, for the runners`]] : []),
    [SUPPLIES.pins20, `about ${pins}`],
    ...(drawers ? [[[`${run.name}, ${uLen(NL, 'in')}`, `${run.q} ${Math.round(NL * 1000)} mm`, 'package'], plural(n, 'pair')], ...(run.push ? [] : [[SUPPLIES.knobs, String(n)]]), [SUPPLIES.legs, `4, ${cm1(legH)} high`]] : []),
    [SUPPLIES.filler, 'a small tub'], [SUPPLIES.sand, 'a sheet or two'], [SUPPLIES.finish, `enough for about ${uArea(area * 2)}`],
  ];
  return {
    title: p.name, sub: `${uDims(w, d, h)}, made from ${mm(t)} mm boards`,
    source: () => cabinetKit(p, choose), choose, runners: drawers ? Object.keys(RUNNERS).find(key => RUNNERS[key] === run) : null,
    boards: { main, back, labels: !drawers ? { main: 'Box and shelves', back: 'Back' } : run.under ? { main: 'Box and drawers', back: 'Back' } : { main: 'Box and drawers', back: 'Back and drawer bottoms' } },
    view: new THREE.Vector3(1.1, 0.75, 1.6),           // a three-quarter view from the front right, above it
    pieces, parts: [...parts.values()].sort((a, b) => a.letter.localeCompare(b.letter)), steps,
    stock: { kind: 'sheets', main: mb, back: bb, list: sheets, thin: sheets3,
      text: `${plural(sheets.length, 'sheet')} of ${main ? main.name : 'board'} and ${plural(sheets3.length, 'sheet')} of ${back ? back.name : 'back board'}${(main && main.board.cut) || (back && back.board.cut) ? '; the shop cuts them to size' : ', or have the parts cut to size where you buy them'} · 4 mm lost a cut` },
    supplies, tools: CABINET_TOOLS.filter(k => k !== 'bit6' || (drawers && run.under)).map(k => TOOLS[k]),
    cost: [[main, sheets.length], [back, sheets3.length]].filter(([b, n]) => b && n && b.price !== null).map(([b, n]) => ({ text: `${plural(n, 'sheet')} of ${b.name}`, amount: n * b.price, url: b.url, ref: b.ref })),
    unpriced: [...[main, back].filter(b => b && b.price === null).map(b => `${b.name} (${b.shop}, no price)`), 'the fixings and finish (Amazon shows its prices)'],
  };
}

/* IKEA's KALLAX 77 × 77, on the floor or on its underframe, put together as IKEA's booklets do: AA-2703306 for the shelving unit (the
   2026 version, from the same series as the underframe's, which older units don't always line up with) and AA-2703667 for the
   underframe. Its panels and steel come in IKEA's boxes, so there's nothing to cut: the parts are what's in the boxes, where the
   panels go is kallaxPanels and kallaxFrame (engine.js, as the room draws it), the fixings are IKEA's with their part numbers (which
   IKEA's spare parts service asks for), and the cost is the piece's own price. Only the screws and plugs for the wall aren't in the
   boxes. The booklets work with it lying on its back; the view shows it standing. */
const KALLAX_BOOKLETS = {
  unit: ['KALLAX shelving unit, 2 × 2', '202.758.14', 'https://www.ikea.com/es/es/assembly_instructions/kallax-estanteria-blanco__AA-2703306-1-2.pdf'],
  frame: ['KALLAX underframe', '904.955.96', 'https://www.ikea.com/es/es/assembly_instructions/kallax-estructura-inferior-blanco__AA-2703667-1-2.pdf'],
};
/* Each box's fixings: [icon, name, how many, IKEA's part number, the letter it has in the view when it's drawn]. Both boxes have a
   set for the wall: one is used. Where a booklet gives a part several numbers (a colour each, it seems), the first both share. */
const KALLAX_FIXINGS = {
  unit: [['bolt', 'Long screws, turned in with the hex key', 8, '104321', 'K'], ['pin', 'Wooden dowels', 10, '101339', 'L'], ['bolt', 'Short screws, for the wall brackets', 4, '100372'],
    ['package', 'Corner brackets, for the wall', 2, '115753', 'M'], ['package', 'Wall plates', 2, '103693'], ['package', 'Bracket covers', 2, '115754'],
    ['sticky-note', 'Felt pads, a sheet of four', 1, '10002300', 'P'], ['toolbox', 'Hex key', 1, '100001']],
  frame: [['circle-dot', 'Feet', 4, '157732', 'H'], ['circle-dot', 'Round plugs', 4, '10082310', 'J'], ['bolt', 'Screws, for the frame’s corners', 4, '116654', 'N'],
    ['bolt', 'Short screws, for the wall brackets', 4, '100372'], ['package', 'Corner brackets, for the wall', 2, '115753'], ['package', 'Wall plates', 2, '103693'],
    ['package', 'Bracket covers', 2, '115754'], ['toolbox', 'Hex key', 1, '100001']],
};
/* IKEA's fixings as its booklets draw them, at full size on their A5 pages: a long screw about 6.5 mm across its thread, 77 mm
   long, with an 11.6 mm head; a fluted wooden dowel about 6 × 50 mm; a corner bracket for the wall, a plate inside the side with a
   flange along its back edge; the underframe's short corner screws; a felt pad. A screw is made head down at y = 0, pointing up. */
const KX_SCREW = { len: 0.077, head: 0.0116, shaft: 0.0065 }, KX_DOWEL = { len: 0.05, dia: 0.0063 };
const screwGeo = (len, head, shaft) => new THREE.LatheGeometry([[0, 0], [head / 2, 0], [head / 2, head * 0.12], [shaft / 2, head * 0.45], [shaft / 2, len - shaft],
  [shaft * 0.2, len], [0, len]].map(([r, y]) => new THREE.Vector2(r, y)), 14);
/* The bracket on a side's inner face (sx: which side, -1 left), hanging from the origin: its plate 35 mm square against the side, its
   flange 25 mm along the back edge, inwards. */
function bracketGeo(sx) {
  const s = -sx, pts = [[0, 0], [s * 0.025, 0], [s * 0.025, 0.002], [s * 0.002, 0.002], [s * 0.002, 0.035], [0, 0.035]];
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z))), { depth: 0.035, bevelEnabled: false });
  return geo.rotateX(Math.PI / 2);                   // the shape's second axis to z (forwards from the back edge), its depth down
}
/* Boxes [kind, x, y, z, w, h, d] as one geometry: a whole piece drawn as one block (a KALLAX in a project made from one). */
function mergedBoxes(list) {
  const pos = [], nor = [];
  for (const [, x, y, z, sx, sy, sz] of list) {
    const g = new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z).toNonIndexed();
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return geo;
}
/* A kit's pieces and its parts list, filled together: row counts one more of a kind (a letter), piece places one.
   all: where a fixing goes in the All view, when that's not where its step shows it (a dowel stays in the panel it was tapped into);
   from: where its dashed line starts there, when not at its place in the assembled piece (a screw's, at its panel's hole);
   whole: a finished piece used whole, drawn as one grey block that opens its own guide (its ref, its guide's address, its name). */
function kitParts() {
  const pieces = [], parts = new Map();
  const row = (letter, name, size, note, extra = null) => { const r = parts.get(letter) || { letter, name, size, note, count: 0, ...(extra || {}) }; r.count++; parts.set(letter, r); };
  const piece = (letter, geo, x, y, z, mv, step, { all = null, from = null, whole = null } = {}) => pieces.push({ letter, geo, mat: new THREE.Matrix4().makeTranslation(x, y, z),
    move: new THREE.Vector3(...mv), step, ...(all ? { all: new THREE.Vector3(...all) } : {}), ...(from ? { from: new THREE.Vector3(...from) } : {}), ...(whole ? { whole } : {}) });
  return { pieces, parts, row, piece, list: () => [...parts.values()].sort((a, b) => a.letter.localeCompare(b.letter)) };
}
const KALLAX_WALL = 'Fix it to the wall, so it can’t tip over: screw a corner bracket M inside each side, at the top at the back, with two short screws. Stand it where it goes, check it’s level and mark the wall through the brackets. At each mark drive a round-headed screw, with a plug if your wall needs one, its head left out; hang the wall plates on them, clip them into the brackets, tighten, and push the covers on.';
/* The KALLAX 2 × 2 that a KALLAX project is made from, whole: its catalogue product and its guide's address. */
const KALLAX_UNIT = { ref: 'shop:ikea-es:ikea-20275814', route: 'make=ikea-es/ikea-20275814', name: 'KALLAX shelving unit, 2 × 2', art: '202.758.14' };
function kallaxKit(p) {
  const kx = kallaxOf(p); if (!kx) return null;
  return kx.legs > 0.02 ? kallaxOnFrameKit(p, kx) : kallaxUnitKit(p, kx);
}
/* What both share: the boxes and booklets, the wall's screws, the tools, the shop's price. */
function kallaxKitBase(p, boxNames, text) {
  const boxes = boxNames.map(b => { const [name, art, booklet] = KALLAX_BOOKLETS[b]; return { name, art, booklet, items: KALLAX_FIXINGS[b] }; });
  return {
    title: p.name, sub: `${uDims(p.w, p.d, p.h)}, from IKEA’s booklets`,
    view: new THREE.Vector3(1.1, 0.75, 1.6),           // a three-quarter view from the front right, above it
    apart: 1,                                          // All opens fully apart: only then does nothing cover anything else
    stock: { kind: 'box', boxes, text },
    supplies: [[SUPPLIES.wall, '2 round-headed screws, and plugs if your wall needs them']], tools: IKEA_TOOLS.map(t => TOOLS[t]),
    bought: true,                                      // its price is the shop's, not what it costs to make
    cost: p.price !== null && p.price !== undefined ? [{ text: p.name, amount: p.price, url: p.url, ref: p.ref }] : [],
    unpriced: [...(p.price === null || p.price === undefined ? ['the furniture itself (its shop gives no price)'] : []), 'the screws and plugs for your wall (Amazon shows their prices)'],
  };
}
/* The KALLAX 2 × 2 itself, panel by panel. Apart, as a booklet draws it from the view's front right: the bottom stays; the sides go
   out to either side, far enough that the column between them clears them on screen; the dividers, the shelf and the top lift out of
   the box in a column, in the order they go in, a gap g between each (seen from above, a panel's depth shows, so the gap grows with
   it), a little more above the lower divider so the shelf clears the side's top in its own step. Fully apart (where All opens) and
   in every step, nothing crosses another piece, in 3D or on screen. */
function kallaxUnitKit(p, kx) {
  const { w, d, h } = p, k = Math.max(w, d, h) * 0.45, { pieces, row, piece, list } = kitParts();
  const size = (a, b) => `${cm1(Math.max(a, b))} × ${cm1(Math.min(a, b))}`;
  const g = d * 0.5 + 0.03, side = k * 1.25, mid = kx.legs + kx.body / 2;
  const MV = { bottom: [0, 0, 0], top: [0, 4.4 * g, 0], left: [-side, 0, 0], right: [side, 0, 0], low: [0, g, 0], shelf: [0, 2.4 * g, 0], high: [0, 3.4 * g, 0] };
  let xd = 0, ys = 0;                                // the dividers' x, the shelf's height
  for (const [kind, x, y, z, sx, sy, sz] of kallaxPanels(p, kx)) {
    const geo = () => new THREE.BoxGeometry(sx, sy, sz);
    if (kind === 'bottom' || kind === 'top') { piece('A', geo, x, y, z, MV[kind], kind === 'top' ? 5 : 1); row('A', 'Top and bottom', size(sx, sz), `${mm(KALLAX_T)} mm panel`); }
    if (kind === 'side') { piece('B', geo, x, y, z, MV[x < 0 ? 'left' : 'right'], x < 0 ? 1 : 5); row('B', 'Sides', size(sy, sz), `${mm(KALLAX_T)} mm panel`); }
    if (kind === 'shelf') { ys = y; piece('C', geo, x, y, z, MV.shelf, 3); row('C', 'Middle shelf', size(sx, sz), `${mm(KALLAX_IN)} mm panel`); }
    if (kind === 'divider') { const low = y < mid; xd = x; piece('D', geo, x, y, z, MV[low ? 'low' : 'high'], low ? 2 : 4); row('D', 'Dividers', size(sy, sz), `${mm(KALLAX_IN)} mm panel`); }
  }
  // The fixings, as the booklet shows them going in. Dowels, two at each joint, a quarter of the depth in from the front and the
  // back: in their step they stand in the panel they're tapped into first, half out, the next panel apart beyond them; in All they
  // stay in that panel wherever it goes. The long screws, two at each corner near the front and the back edges, up through the bottom
  // or down through the top into the sides' ends: apart, they hang in line with their holes.
  const y0 = kx.legs, yB = y0 + KALLAX_T, yT = y0 + kx.body - KALLAX_T, xi = w / 2 - KALLAX_T, xs = w / 2 - KALLAX_T / 2, zs = d / 2 - 0.0175;
  const dowel = (axis) => () => { const c = new THREE.CylinderGeometry(KX_DOWEL.dia / 2, KX_DOWEL.dia / 2, KX_DOWEL.len, 12); return axis === 'x' ? c.rotateZ(Math.PI / 2) : c; };
  for (const sz of [-1, 1]) {
    const z = sz * d / 4;
    piece('L', dowel('y'), xd, yB, z, [0, 0, 0], 2, { all: MV.bottom });                    // in the bottom, for the lower divider
    piece('L', dowel('x'), -xi, ys, z, [0, 0, 0], 3, { all: MV.left });                     // in the left side, for the shelf
    piece('L', dowel('y'), xd, ys + KALLAX_IN / 2, z, [0, 0, 0], 4, { all: MV.shelf });     // in the shelf, for the upper divider
    piece('L', dowel('x'), xi, ys, z, [0, 0, 0], 5, { all: MV.shelf });                     // in the shelf's free end, for the right side
    piece('L', dowel('y'), xd, yT, z, [0, 0, 0], 5, { all: MV.high });                      // in the upper divider's top, for the top
  }
  for (let i = 0; i < 10; i++) row('L', 'Wooden dowels', cm1(KX_DOWEL.len), 'IKEA part 101339');
  const hang = KX_SCREW.len + 0.24;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    piece('K', kxScrew(true), sx * xs, y0, sz * zs, [0, -hang, 0], sx < 0 ? 1 : 5);                                   // up through the bottom
    piece('K', kxScrew(false), sx * xs, y0 + kx.body, sz * zs, [0, MV.top[1] + hang, 0], 5, { from: MV.top });     // down through the top
    for (let i = 0; i < 2; i++) row('K', 'Long screws', cm1(KX_SCREW.len), 'IKEA part 104321');
  }
  // the wall brackets, inside each side at the top at the back (the booklet's step 10): apart, inwards and up over the top; in All,
  // inwards of their side, wherever it goes
  for (const sx of [-1, 1]) {
    const S = MV[sx < 0 ? 'left' : 'right'];
    piece('M', () => bracketGeo(sx), sx * xi, yT, -d / 2, [-sx * 0.06, KALLAX_T + 0.1, 0], 7, { all: [S[0] - sx * 0.06, 0, 0], from: S });
    row('M', 'Corner brackets, for the wall', 'two short screws each', 'IKEA part 115753');
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    piece('P', () => new THREE.CylinderGeometry(0.02, 0.02, 0.003, 6), sx * (w / 2 - 0.03), 0.0015, sz * (d / 2 - 0.03), [0, -0.4, 0], 6);   // below the screws
    row('P', 'Felt pads', 'stuck under the corners', 'IKEA part 10002300');
  }
  const steps = [
    { text: 'Lay a rug or the box’s cardboard on the floor: it’s put together lying on its back. Join the bottom A and a side B at their corner with two long screws K, up through the bottom, turned in with the hex key.' },
    { text: 'Tap two dowels L into the bottom, in the middle, and push a divider D onto them.' },
    { text: 'Tap two dowels L into the side and push the middle shelf C onto them, on top of the divider.' },
    { text: 'Tap two dowels L into the middle shelf and push the other divider D onto them, in line with the first.' },
    { text: 'Tap four dowels L into the free ends of the shelf and the divider. Push the other side B and the top A on, and turn in the six long screws K left at the three open corners.' },
    { text: 'Stand it up. To stand it on the floor, stick the four felt pads P under its corners.' },
    { text: KALLAX_WALL },
  ];
  const cube = (w - 2 * KALLAX_T - KALLAX_IN) / 2;
  return { ...kallaxKitBase(p, ['unit'], 'Everything above comes in IKEA’s box, with its booklet.'),
    alike: `IKEA gives only the outside sizes. The panels are measured: about ${mm(KALLAX_T)} mm for the frame and ${mm(KALLAX_IN)} mm inside, so a cube is about ${cm1(cube)} across inside.`,
    pieces, parts: list(), steps, uses: [] };
}
const kxScrew = (up) => () => { const s = screwGeo(KX_SCREW.len, KX_SCREW.head, KX_SCREW.shaft); return up ? s : s.rotateX(Math.PI); };
/* A KALLAX 2 × 2 on IKEA's underframe: a project made from a whole KALLAX. The KALLAX is one grey block, made as its own guide shows
   (double-click it); only what the underframe adds comes apart: under the KALLAX, its four bottom screws come out and go back
   through the plugs, and the frame drops as a whole, its rails well above the legs they hook into (from the front right the back
   legs show between the front ones) and its feet below them. */
function kallaxOnFrameKit(p, kx) {
  const { w, d, h } = p, k = Math.max(w, d, h) * 0.45, { pieces, row, piece, list } = kitParts();
  const y0 = kx.legs, yT = y0 + kx.body - KALLAX_T, xi = w / 2 - KALLAX_T, xs = w / 2 - KALLAX_T / 2, zs = d / 2 - 0.0175;
  piece('A', () => mergedBoxes(kallaxPanels(p, kx)), 0, 0, 0, [0, 0, 0], 1, { whole: KALLAX_UNIT });
  row('A', KALLAX_UNIT.name, 'made as its own guide shows', `IKEA article ${KALLAX_UNIT.art}`, { go: true });
  const hang = KX_SCREW.len + 0.24;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    piece('K', kxScrew(true), sx * xs, y0, sz * zs, [0, -hang, 0], 2);
    row('K', 'Long screws, the KALLAX’s own', cm1(KX_SCREW.len), 'IKEA part 104321: 4 of its 8');
  }
  // the plugs, under the bottom where each leg's top takes one, between the bottom and its screw, which goes through it; then the
  // frame: legs, rails, the screws that hold its corners, and feet
  const drop = k * 2.2, out = k * 0.12, lift = k * 0.8;
  for (const [kind, x, y, z, sx, sy, sz] of kallaxFrame(p, kx)) {
    const geo = () => new THREE.BoxGeometry(sx, sy, sz), ox = Math.sign(x) * out, oz = Math.sign(z) * out, s = Math.sign(x);
    if (kind === 'leg') {
      piece('E', geo, x, y, z, [ox, -drop, oz], 3); row('E', 'Legs', `${cm1(sy)} high`, 'steel');
      piece('J', () => new THREE.CylinderGeometry(0.014, 0.014, 0.012, 20), x, kx.legs - 0.006, z, [0, -0.19, 0], 2); row('J', 'Round plugs', 'under the bottom', 'IKEA part 10082310');
      // a short screw into the leg's inner face, at the rail's height: apart, a little inwards of its leg
      piece('N', () => screwGeo(0.014, 0.008, 0.004).rotateZ(-s * Math.PI / 2), x - s * 0.0175, kx.legs - 0.0175, z, [ox - s * 0.06, -drop + lift * 0.5, oz], 3);
      row('N', 'Screws, for the frame’s corners', cm1(0.014), 'IKEA part 116654');
    }
    if (kind === 'foot') { piece('H', () => hexFoot(sx, sy), x, y, z, [ox, -drop - k * 0.25, oz], 3); row('H', 'Feet', 'screwed into the legs', 'IKEA part 157732'); }
    if (kind === 'rail') { piece('F', geo, x, y, z, [0, -drop + lift, oz], 3); row('F', 'Rails, front and back', cm1(sx), 'steel'); }
    if (kind === 'end') { piece('G', geo, x, y, z, [ox, -drop + lift, 0], 3); row('G', 'Rails, the ends', cm1(sz), 'steel'); }
  }
  for (const sx of [-1, 1]) {
    piece('M', () => bracketGeo(sx), sx * xi, yT, -d / 2, [-sx * 0.06, KALLAX_T + 0.1, 0], 4);
    row('M', 'Corner brackets, for the wall', 'two short screws each', 'IKEA part 115753');
  }
  const steps = [
    { text: 'Put the KALLAX A together first, as its own guide shows: double-click it, or open “Its guide” beside it under Parts.' },
    { text: 'Lay it on its top. One at a time, take out the four long screws K at the bottom’s corners with the hex key, put each through a round plug J and turn it back in.' },
    { text: 'Hook the rails F and G into the legs E and fix each corner with a screw N, then screw a foot H into the bottom of each leg. With two people, lift the shelving unit onto the frame, the plugs into the tops of the legs: lift it, don’t tip it over its front edge.' },
    { text: KALLAX_WALL },
  ];
  return { ...kallaxKitBase(p, ['unit', 'frame'], 'Everything above comes in IKEA’s two boxes, with their booklets; the KALLAX’s own fixings are in its guide. Both boxes have a set of fixings for the wall: you need one.'),
    alike: 'The KALLAX is made as its own guide shows, so here it’s one grey piece: only what the underframe adds comes apart. The steel is as the underframe’s booklet draws it.',
    pieces, parts: list(), steps, uses: [{ ref: KALLAX_UNIT.ref, whole: true }] };
}

/* ---------- Cut plans ---------- */
/* Pieces (len along the long side) cut from strips of length L: longest first, each from the first strip with room left, 5 mm
   lost a cut; one longer than a strip takes whole strips joined end to end, then the rest. Each strip lists its cuts. */
function stripPlan(pieces, L, kerf = 0.005) {
  const strips = [];
  for (const pc of [...pieces].sort((a, b) => b.len - a.len)) {
    let rest = pc.len;
    while (rest > L + 1e-6) { strips.push({ cuts: [{ letter: pc.letter, len: L, joined: true }], left: 0 }); rest -= L; }
    const need = Math.min(rest + kerf, L), s = strips.find(x => x.left >= need - 1e-6);
    if (s) { s.cuts.push({ letter: pc.letter, len: rest }); s.left -= need; } else strips.push({ cuts: [{ letter: pc.letter, len: rest }], left: L - need });
  }
  return strips;
}
/* Rectangles (a × b, a the longer) laid on sheets SW × SH, 4 mm lost a cut: in rows along the sheet's length, and in rows across
   it, whichever takes fewer sheets (a back and three drawer bottoms fit one sheet across it, not along it). Each sheet lists its
   cuts, x along the length and y across. */
function sheetPlan(rects, SW, SH, kerf = 0.004) {
  const along = shelfPlan(rects, SW, SH, kerf), across = shelfPlan(rects, SH, SW, kerf);
  return across.length < along.length ? across.map(s => ({ cuts: s.cuts.map(c => ({ ...c, x: c.y, y: c.x, w: c.h, h: c.w })) })) : along;
}
/* Rows of rectangles on sheets W wide and H deep: each laid with its long side along the row when it fits (across it when it
   doesn't), the deepest first, each into the first row with room, else a new row, else a new sheet. */
function shelfPlan(rects, W, H, kerf) {
  const laid = rects.map(r => r.a <= W + 1e-6 ? { r, w: r.a, h: Math.min(r.b, H) } : { r, w: Math.min(r.b, W), h: Math.min(r.a, H) });
  const sheets = [];
  for (const { r, w, h } of laid.sort((x, y) => y.h - x.h || y.w - x.w)) {
    let placed = false;
    for (const s of sheets) {
      const row = s.rows.find(rw => rw.h >= h - 1e-6 && W - rw.x >= w - 1e-6);
      if (row) { s.cuts.push({ ...r, x: row.x, y: row.y, w, h }); row.x += w + kerf; placed = true; break; }
      if (H - s.y >= h - 1e-6) { s.rows.push({ y: s.y, h, x: w + kerf }); s.cuts.push({ ...r, x: 0, y: s.y, w, h }); s.y += h + kerf; placed = true; break; }
    }
    if (!placed) sheets.push({ rows: [{ y: 0, h, x: w + kerf }], cuts: [{ ...r, x: 0, y: 0, w, h }], y: h + kerf });
  }
  return sheets;
}
/* The strips drawn to scale: each piece with its 45° ends (turned every other way, as they're cut), and what's left over. */
function stripsSvg(stock) {
  const W = 320, bh = 16, gap = 10, k = (W - 2) / stock.len, run = 7;
  const rows = stock.list.map((s, i) => {
    const y = 1 + i * (bh + gap);
    let x = 1, flip = false, g = '';
    for (const c of s.cuts) {
      const pw = Math.max(c.len * k, run * 2 + 2), r = c.joined ? 0 : run;
      const pts = flip ? [[x, y], [x + pw, y], [x + pw - r, y + bh], [x + r, y + bh]] : [[x + r, y], [x + pw - r, y], [x + pw, y + bh], [x, y + bh]];
      g += `<polygon class="asm-cut" points="${pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}"/>`;
      g += `<text x="${(x + pw / 2).toFixed(1)}" y="${y + bh - 4}" text-anchor="middle">${c.letter}${pw > 60 ? ' ' + (imperial() ? inchText(c.len / INCH, 16) : fmt1(c.len * 100)) : ''}</text>`;
      x += pw + 1.5; flip = !flip;
    }
    if (W - 1 - x > 2) g += `<rect class="asm-left" x="${x.toFixed(1)}" y="${y}" width="${(W - 1 - x).toFixed(1)}" height="${bh}"/>`;
    return g;
  }).join('');
  return `<svg viewBox="0 0 ${W} ${stock.list.length * (bh + gap)}" role="img" aria-label="${plural(stock.list.length, 'strip')}, the pieces cut from each">${rows}</svg>`;
}
/* Each sheet drawn to scale with its parts on it, lettered, and its size. */
function sheetsSvg(list, SW, SH, label) {
  const W = 320, k = (W - 2) / SW, h = SH * k + 2;
  return list.map((s, i) => `<svg viewBox="0 0 ${W} ${h.toFixed(1)}" role="img" aria-label="${label} ${i + 1}, the parts cut from it"><rect class="asm-left" x="1" y="1" width="${W - 2}" height="${(SH * k).toFixed(1)}"/>
    ${s.cuts.map(c => `<rect class="asm-cut" x="${(1 + c.x * k).toFixed(1)}" y="${(1 + c.y * k).toFixed(1)}" width="${(c.w * k).toFixed(1)}" height="${(c.h * k).toFixed(1)}"/>
      <text x="${(1 + (c.x + c.w / 2) * k).toFixed(1)}" y="${(1 + (c.y + c.h / 2) * k + 4).toFixed(1)}" text-anchor="middle">${c.letter}</text>`).join('')}</svg>`).join('');
}

/* ---------- The view ---------- */
const ASM_MAT = {
  face: new THREE.MeshLambertMaterial({ color: 0xf6f4ef }),
  whole: new THREE.MeshLambertMaterial({ color: 0xc9c7c1 }),          // a finished piece used whole: grey, double-click for its guide
  wall: new THREE.MeshBasicMaterial({ color: 0xeceae4 }),
  edge: new THREE.LineBasicMaterial({ color: 0x141414 }),
  faint: new THREE.LineBasicMaterial({ color: 0x141414, transparent: true, opacity: 0.28 }),
  dash: new THREE.LineDashedMaterial({ color: 0x141414, dashSize: 0.02, gapSize: 0.014 }),
};
let asm = null, asmState = null, asmAnim = 0;
/* The view's own renderer, scene, camera and controls, made the first time it opens. It draws on demand, never in a loop. */
function asmKit() {
  if (asm) return asm;
  const el = $('asm-stage'), r = new THREE.WebGLRenderer({ antialias: true });
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  r.setClearColor(0xffffff, 1);
  el.prepend(r.domElement);
  const s = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffffff, 1.1);
  sun.position.set(1, 2, 3);
  s.add(new THREE.HemisphereLight(0xffffff, 0xdcd8cf, 2.1), sun);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 100), ctl = new OrbitControls(cam, r.domElement);
  ctl.enableDamping = false;
  ctl.addEventListener('change', asmDraw);
  r.domElement.addEventListener('dblclick', asmDouble);
  const root = new THREE.Group(), dashes = new THREE.LineSegments(new THREE.BufferGeometry(), ASM_MAT.dash);
  s.add(root, dashes);
  asm = { el, r, s, cam, ctl, root, dashes };
  new ResizeObserver(asmResize).observe(el);
  return asm;
}
function asmResize() {
  const A = asm; if (!A || $('asm').hidden) return;
  const w = A.el.clientWidth, h = A.el.clientHeight; if (!w || !h) return;
  // the steps and the slider float over the bottom (two rows on a phone): the camera centres on the space above them
  const box = A.el.getBoundingClientRect(), ctl = A.el.querySelector('.asm-ctrl').getBoundingClientRect();
  A.pad = Math.max(0, Math.min(h * 0.5, box.bottom - ctl.top + 8));
  A.r.setSize(w, h); A.cam.aspect = w / (h + A.pad); A.cam.setViewOffset(w, h + A.pad, 0, A.pad, w, h); A.cam.updateProjectionMatrix();
  asmDraw();
}
/* Which pieces show, and how: every piece apart on the slider ("All", and the step that cuts them); in a step, those fixed in an
   earlier one in place (and faint), its own apart, the later ones not yet. Something made several times (the drawers) is shown
   being made once: its repeats wait for the next step. */
function asmHow(pc, st) {
  const s = st.step, step = s && st.kit.steps[s - 1];
  if (!s || step.all) return 'apart';
  if (pc.step === s) return pc.rep ? 'hidden' : 'apart';
  return pc.step < s ? 'fixed' : 'hidden';
}
/* Which way a piece goes apart: its own move, or in All, where a fixing rides with its panel (a dowel in the panel it's tapped into). */
const apartBy = (pc, st) => (!st.step && pc.all ? pc.all : pc.move);
function asmDraw() {
  const A = asm, st = asmState; if (!A || !st) return;
  const dash = [], W = A.el.clientWidth, H = A.el.clientHeight;
  for (const pc of st.pieces) {
    const how = pc.how = asmHow(pc, st), e = how === 'apart' ? st.e : 0, mv = apartBy(pc, st);
    pc.obj.visible = how !== 'hidden';
    pc.obj.position.copy(pc.base).addScaledVector(mv, e);
    pc.lines.material = how === 'fixed' ? ASM_MAT.faint : ASM_MAT.edge;
    pc.at.copy(pc.home).addScaledVector(mv, e);
    const from = !st.step && pc.from ? pc.home.clone().addScaledVector(pc.from, e) : pc.home.clone();      // in All, from its panel's hole
    if (how === 'apart' && e > 0.03 && pc.move.lengthSq() > 1e-6 && from.distanceToSquared(pc.at) > 1e-6) dash.push(from, pc.at.clone());
  }
  A.dashes.geometry.dispose();
  A.dashes.geometry = new THREE.BufferGeometry().setFromPoints(dash);
  A.dashes.computeLineDistances();
  A.r.render(A.s, A.cam);
  // one letter for each kind of piece, as a booklet does (the parts list gives how many): on the one nearest the eye, and only on
  // pieces coming apart, since those fixed in an earlier step had theirs then
  const v = new THREE.Vector3(), near = new Map();
  st.pieces.forEach((pc, i) => {
    const tag = st.tags[i];
    v.copy(pc.at).project(A.cam);
    tag.hidden = true;
    if (pc.how !== 'apart' || v.z > 1) return;
    const best = near.get(pc.letter);
    if (!best || v.z < best.z) near.set(pc.letter, { tag, z: v.z, x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H });
  });
  // letters that would cover each other (a drawer's front and the panel on it) move apart, the later one stepping aside
  const shown = [...near.values()], R = 27;
  shown.forEach((p, i) => {
    for (let round = 0; round < 3; round++) {
      let moved = false;
      for (const q of shown.slice(0, i)) {
        let dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy);
        if (d >= R) continue;
        if (d < 0.5) { dx = 0; dy = 1; d = 1; }
        p.x = q.x + dx / d * R; p.y = q.y + dy / d * R; moved = true;
      }
      if (!moved) break;
    }
    p.tag.style.left = p.x + 'px'; p.tag.style.top = p.y + 'px'; p.tag.hidden = false;
  });
}
/* Glide the pieces apart (e: 0 together, 1 apart). */
function asmTo(e) {
  const st = asmState, from = st.e, t0 = performance.now();
  st.target = e;                                     // where it's heading: what a board or runner chosen meanwhile keeps
  cancelAnimationFrame(asmAnim);
  const tick = (now) => {
    const k = Math.min(1, (now - t0) / 320);
    st.e = from + (e - from) * (1 - Math.pow(1 - k, 3)); $('asm-x').value = Math.round(st.e * 100);
    asmDraw();
    if (k < 1) asmAnim = requestAnimationFrame(tick);
  };
  asmAnim = requestAnimationFrame(tick);
}
/* Look at all of it, apart: from the kit's side, as close as the whole fits in the space above the steps and the slider. */
function asmFit() {
  const A = asm, st = asmState, box = new THREE.Box3();
  for (const pc of st.pieces) { pc.obj.visible = true; pc.obj.position.copy(pc.base).add(pc.all || pc.move); }
  A.root.updateMatrixWorld(true); box.setFromObject(A.root);
  const c = box.getCenter(new THREE.Vector3()), size = Math.max(0.05, box.getSize(new THREE.Vector3()).length()), dir = st.kit.view.clone().normalize();
  // the space above the controls, in the canvas's -1..1 from bottom to top: centred at mid, half tall
  const mid = (A.pad || 0) / (A.el.clientHeight || 1), half = 1 - mid;
  // each piece's own corners (and the wall's): the box around the whole is mostly empty once it's apart
  const corners = [];
  for (const o of A.root.children) {
    const b = new THREE.Box3().setFromObject(o);
    if (!b.isEmpty()) for (let i = 0; i < 8; i++) corners.push(new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z));
  }
  let dist = size * 2;
  for (let round = 0; round < 4; round++) {          // closer until the corners just fit (a few rounds: perspective isn't linear)
    A.cam.position.copy(c).addScaledVector(dir, dist); A.cam.lookAt(c); A.cam.updateMatrixWorld();
    let m = 0;
    for (const k of corners) { const p = k.clone().project(A.cam); m = Math.max(m, Math.abs(p.x), Math.abs(p.y - mid) / half); }
    dist = Math.max(size * 0.6, dist * m / 0.88);
  }
  A.cam.position.copy(c).addScaledVector(dir, dist);
  A.cam.near = dist / 100; A.cam.far = dist * 10; A.cam.updateProjectionMatrix();
  A.ctl.target.copy(c); A.ctl.update();
}
function asmStep(s, e) {
  const st = asmState; st.step = s;
  for (const b of $('asm-steps').querySelectorAll('[data-step]')) b.setAttribute('aria-pressed', +b.dataset.step === s);
  const box = $('asm-now');
  box.querySelector('b').textContent = s ? `Step ${s} of ${st.kit.steps.length}` : 'All the parts';
  box.querySelector('p').textContent = s ? st.kit.steps[s - 1].text : 'Take it apart with the slider, or go through it step by step.';
  asmTo(e ?? (s ? 1 : Math.max(st.e, st.kit.apart || 0.6)));      // All: at least partly apart, or as far as the kit asks
}
function asmInfo(kit) {
  const fill = [], f = (t) => `data-af="${fill.push(t) - 1}"`;          // names from shops: set as text
  const link = ([, q]) => shopLink(amazonSearch(q), WORKSHOP_REF, 'Amazon ↗', ' class="asm-buy"');
  const parts = kit.parts.map(p => `<div class="asm-row"><span class="asm-tag">${p.letter}</span>
    <span class="tx"><b>${p.name}</b><small>${p.size}${p.each ? ' · ' + p.each : ''}${p.note ? ' · ' + p.note : ''}</small></span>${p.go ? `<button type="button" class="asm-buy link" data-whole="${p.letter}">Its guide</button>` : ''}<span class="num">× ${p.count}</span></div>`).join('');
  // what it's cut from; or, for a shop's flat-pack, its boxes: each with its booklet and the fixings in it, by the shop's part numbers
  const st = kit.stock, boxed = st.kind === 'box', many = boxed && st.boxes.length > 1, plan = st.kind === 'strips'
    ? `<div class="asm-plan"><span class="asm-prof">${profileSvg(st.prof, '#e7e1d6')}</span><b ${f(st.name)}></b></div>${stripsSvg(st)}`
    : boxed ? st.boxes.map(b => `<div class="asm-list"><div class="asm-row"><span class="tx"><b ${f(b.name)}></b><small ${f(`IKEA article ${b.art}`)}></small></span><a class="asm-buy" href="${esc(b.booklet)}" target="_blank" rel="noopener">Booklet ↗</a></div>
      ${b.items.map(([ic, name, n, part, L]) => `<div class="asm-row">${L && kit.pieces.some(pc => pc.letter === L) ? `<span class="asm-tag">${L}</span>` : `<span class="asm-ico">${icon(ic, 20)}</span>`}<span class="tx"><b ${f(name)}></b><small ${f(`IKEA part ${part}`)}></small></span><span class="num">× ${n}</span></div>`).join('')}</div>`).join('')
    : `${sheetsSvg(st.list, st.main.len, st.main.wid, 'Board')}${sheetsSvg(st.thin, st.back.len, st.back.wid, 'Back board')}`;
  const total = kit.cost.reduce((t, c) => t + c.amount, 0);
  const cost = kit.cost.map(c => `<div class="asm-row"><span class="tx"><b ${f(c.text)}></b></span><span class="price">${euro(c.amount)}</span>${shopLink(c.url, c.ref, 'Shop ↗', ' class="asm-buy"')}</div>`).join('');
  const disc = disclosureFor([{ url: amazonSearch('x'), ref: WORKSHOP_REF }, ...kit.cost.map(c => ({ url: c.url, ref: c.ref }))]);
  // the boards, each a field that opens the catalogue's boards: wood shops' when they list them, Kobo's basic ones meanwhile
  const field = (which, b, label) => `<div class="field"><span>${label}</span><button type="button" class="pickf" data-board="${which}" aria-haspopup="dialog">
    <span class="thumb">${b ? boardSvg(b.board) : ''}</span><span class="tx"><b ${f(b ? b.name : 'None')}></b><small ${f(b ? subLine(b.shop, boardText(b.board), priceEach(b.price, 'a sheet')) : '')}></small></span>
    <svg class="chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button></div>`;
  const boards = kit.boards ? `<div class="sec-h">Boards</div>${field('main', kit.boards.main, kit.boards.labels.main)}${field('back', kit.boards.back, kit.boards.labels.back)}
    ${boardList('main').some(b => b.ref.startsWith('shop:')) ? '' : '<p class="note">No wood shop lists its boards in Kobo yet: these are Kobo’s basic ones, with no price. Shops can list theirs under For shops.</p>'}` : '';
  // the drawers' runners: one chip each kind, what the chosen kind does under them
  const runners = kit.runners ? `<div class="sec-h" id="asm-run-h">Runners</div><div class="chips" role="group" aria-labelledby="asm-run-h">${Object.entries(RUNNERS).map(([key, r]) =>
    `<button type="button" class="chip" data-runner="${key}" aria-pressed="${key === kit.runners}">${r.chip}</button>`).join('')}</div>
    <p class="note">${RUNNERS[kit.runners].about} Sizes vary between brands: check the runners’ sheet before cutting.</p>` : '';
  const html = `${kit.top ? kit.top(f) : ''}<div class="asm-now" id="asm-now"><b></b><p></p></div>
    <div class="sec-h">Parts</div>${kit.alike ? `<p class="note" ${f(kit.alike)}></p>` : ''}<div class="asm-list">${parts}</div>${boards}${runners}
    <div class="sec-h">${st.kind === 'strips' ? 'Cut from strips' : boxed ? (many ? 'In the boxes' : 'In the box') : 'Cut from boards'}</div>${plan}<p class="note" ${f(st.text)}></p>
    <div class="sec-h">${boxed ? (many ? 'Not in the boxes' : 'Not in the box') : 'Fixings and supplies'}</div><div class="asm-list">${kit.supplies.map(([s, amount]) => `<div class="asm-row"><span class="asm-ico">${icon(s[2], 20)}</span><span class="tx"><b>${s[0]}</b><small>${amount}</small></span>${link(s)}</div>`).join('')}</div>
    <div class="sec-h">Tools</div><div class="asm-list">${kit.tools.map(tl => `<div class="asm-row"><span class="asm-ico">${icon(tl[2], 20)}</span><span class="tx"><b>${tl[0]}</b></span>${link(tl)}</div>`).join('')}</div>
    <div class="sec-h">Cost</div><div class="asm-list">${cost || '<p class="note">Nothing here has a price in Kobo yet.</p>'}
      ${kit.cost.length ? `<div class="total"><span>Total</span><span class="price">${euro(total)}</span></div>` : ''}</div>
    <p class="note" ${f(`${kit.unpriced.length ? `Not counted: ${kit.unpriced.join('; ')}. ` : ''}Tools aren’t counted.`)}></p>
    ${disc ? `<p class="note">${esc(disc)}</p>` : ''}`;
  return { html, fill };
}
/* Open the view on a kit; the room stops drawing until it closes. keep: the same thing made again (another board chosen), so the
   step, the slider, the camera and the panel's scroll stay where they were. */
let asmOpener = null;
function openAssembly(kit, keep = false) {
  if (!kit) return;
  const A = asmKit(), was = keep && asmState ? { step: asmState.step, e: asmState.target ?? asmState.e, scroll: $('asm-info').scrollTop } : null;
  if (!was && $('asm').hidden) asmOpener = document.activeElement;      // focus goes back there on closing (not a guide opened over one)
  disposeTree(A.root); A.root.clear();
  const size = kit.wall ? Math.max(kit.wall.w, kit.wall.h) : Math.max(...kit.pieces.map(pc => pc.move.length()), 0.3);
  ASM_MAT.dash.dashSize = size * 0.025; ASM_MAT.dash.gapSize = size * 0.018;
  if (kit.wall) {                                    // the wall, and the frame's outline pencilled on it
    const { w, h } = kit.wall, wall = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.5, h + 0.5), ASM_MAT.wall);
    wall.position.z = -0.001; A.root.add(wall);
    const ol = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => new THREE.Vector3(x, y, 0.0005))),
      new THREE.LineDashedMaterial({ color: 0x6a6a66, dashSize: 0.02, gapSize: 0.012 }));
    ol.material.userData.own = true; ol.computeLineDistances(); A.root.add(ol);
  }
  const pieces = kit.pieces.map(pc => {
    const geo = pc.geo(), obj = new THREE.Group(), lines = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), ASM_MAT.edge);
    obj.add(new THREE.Mesh(geo, pc.whole ? ASM_MAT.whole : ASM_MAT.face), lines);
    const base = new THREE.Vector3(), quat = new THREE.Quaternion(), scale = new THREE.Vector3();
    pc.mat.decompose(base, quat, scale); obj.quaternion.copy(quat);
    geo.computeBoundingBox();
    const home = geo.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(pc.mat);
    A.root.add(obj);
    return { ...pc, obj, lines, base, home, at: home.clone() };
  });
  $('asm-labels').innerHTML = pieces.map(pc => `<span class="asm-tag" hidden>${pc.letter}</span>`).join('');
  asmState = { kit, step: 0, e: 0, pieces, tags: [...$('asm-labels').children] };
  $('asm-title').textContent = kit.title; $('asm-sub').textContent = kit.sub;
  const many = $('asm-many'); many.hidden = !kit.copies; many.textContent = kit.copies ? `× ${kit.copies}` : '';      // a frame made with its linked copies
  many.title = kit.copies ? `Made ${kit.copies} times: this frame and its linked copies` : '';
  $('asm-steps').innerHTML = `<button type="button" data-step="0" aria-pressed="true">All</button>` + kit.steps.map((_, i) => `<button type="button" data-step="${i + 1}" aria-pressed="false" aria-label="Step ${i + 1}">${i + 1}</button>`).join('');
  const { html, fill } = asmInfo(kit), info = $('asm-info');
  info.innerHTML = html;
  for (const el of info.querySelectorAll('[data-af]')) el.textContent = fill[+el.dataset.af] || '';
  $('asm').hidden = false;
  pauseRoom(true);
  asmResize();
  if (was) { asmState.e = was.e; asmStep(Math.min(was.step, kit.steps.length), was.e); info.scrollTop = was.scroll; return; }   // after the step's text is in
  info.scrollTop = 0; asmFit(); asmStep(0);
  $('asm-close').focus();
}
/* Close the view: back to the guide it was opened over (a whole piece's, from a project's), or out of it. A guide at its own address
   (kit.route: a published piece, a catalogue product's) goes back to where the person was before; fromRoute: the address already
   changed (Back, another link), so it's left as it is. */
function closeAssembly(fromRoute = false) {
  const st = asmState, back = st && st.kit.back, route = st && st.kit.route;
  if (back && !fromRoute) { openAssembly(back); return; }
  cancelAnimationFrame(asmAnim);
  $('asm').hidden = true;
  if (asm) { disposeTree(asm.root); asm.root.clear(); }
  asmState = null;
  pauseRoom(false);
  if (asmOpener && asmOpener.isConnected) asmOpener.focus();
  asmOpener = null;
  if (route && !fromRoute) location.hash = '#' + guideFrom;
}
/* Double-click a whole piece (a KALLAX in a project made from one): its own guide. */
function asmDouble(e) {
  const A = asm, st = asmState; if (!A || !st) return;
  const b = A.r.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), A.cam);
  const objs = st.pieces.filter(pc => pc.whole && pc.obj.visible).map(pc => pc.obj), hit = ray.intersectObjects(objs, true)[0];
  const pc = hit && st.pieces.find(x => x.whole && x.obj === hit.object.parent);
  if (pc) openWhole(pc.whole);
}
/* A whole piece's guide: at its own address when this guide has one (Back comes back), otherwise opened over this one (from a room's
   piece), which closing it brings back. */
function openWhole(w) {
  const st = asmState;
  if (st && st.kit.route) { location.hash = '#' + w.route; return; }
  const p = allProducts().find(x => x.ref === w.ref), kit = p && canTakeApart(p) ? pieceKit(JSON.parse(JSON.stringify(p))) : null;
  if (!kit) { toast('Kobo can’t show how that one is made.'); return; }
  kit.back = st ? st.kit : null; openAssembly(kit);
}
$('asm-close').addEventListener('click', () => closeAssembly());
$('asm-info').addEventListener('click', (e) => {
  const kit = asmState && asmState.kit; if (!kit) return;
  const wb = e.target.closest('[data-whole]');                   // a whole piece's guide, from its row under Parts
  if (wb) { const pc = asmState.pieces.find(x => x.whole && x.letter === wb.dataset.whole); if (pc) openWhole(pc.whole); return; }
  if (!kit.choose) return;
  // another kind of runner: the piece takes it and its drawers are made again, the step and the slider kept
  const r = e.target.closest('[data-runner]');
  if (r) {
    const key = r.dataset.runner;
    if (key === kit.runners || !Object.prototype.hasOwnProperty.call(RUNNERS, key)) return;
    kit.choose({ runners: key }); openAssembly(kit.source(), true);
    $('asm-info').querySelector(`[data-runner="${key}"]`)?.focus();
    return;
  }
  const b = e.target.closest('[data-board]'), which = b && b.dataset.board; if (which !== 'main' && which !== 'back') return;
  pickMaterial({ kind: 'board', title: `Board for the ${kit.boards.labels[which].toLowerCase()}`, list: boardList(which), cur: (kit.boards[which] || {}).ref,
    onPick: (p) => {
      if (p && asmState && asmState.kit === kit) { kit.choose({ [which]: p.ref }); openAssembly(kit.source(), true); }
      $('asm-info').querySelector(`[data-board="${which}"]`)?.focus();
    } });
});
$('asm-steps').addEventListener('click', (e) => { const b = e.target.closest('[data-step]'); if (b && asmState) asmStep(+b.dataset.step); });
$('asm-x').addEventListener('input', (e) => { if (!asmState) return; cancelAnimationFrame(asmAnim); asmState.e = asmState.target = +e.target.value / 100; asmDraw(); });
/* While it's open, the keys are its own: Escape closes it, and the studio's shortcuts (R, Delete) wait. */
window.addEventListener('keydown', (e) => {
  if ($('asm').hidden || !$('dlg').hidden) return;          // a picker open over it has its own keys
  if (e.key === 'Escape') { e.preventDefault(); closeAssembly(); }
  e.stopPropagation();
}, true);
