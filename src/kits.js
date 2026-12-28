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
   they do). Fixings, supplies and tools come from no shop in Kobo yet: each is one product on Amazon (amazon.es), its own listing,
   never a search (the owner, 3 December 2026: "only specific items"; a search for wood screws shows whatever Amazon pushes). They go
   through the provisional Kobo Paint vendor, so its affiliate tag and disclosure go on them too, and like it they show no prices
   (docs/CATALOG.md, "Fixings, supplies and tools"). Each was read on its own page on 3 December 2026: its size, its count, in stock. */
const WORKSHOP_REF = 'shop:kobo-paint:workshop';
const amz = (asin) => 'https://www.amazon.es/dp/' + asin;
/* A part of the hardware library bought as a supply: its own Amazon listing and what it is, else null (hardware.js). */
const hwBuy = (id) => {
  const p = HW_PARTS.find(x => x.id === id);
  if (!p || typeof p.amazon !== 'string') return null;
  const size = p.kind === 'handle' && p.centres ? `, ${mm(p.centres)} mm between holes` : p.kind === 'knob' && p.dia ? `, ${mm(p.dia)} mm` : '';
  return [p.amazon, `${p.maker} ${p.ref}, ${p.name}${size}${p.kind !== 'castor' && p.amazonPack > 1 ? `, ${p.amazonPack} in a pack` : ''}`];
};
/* Each supply: its name, what to buy (its Amazon listing and what that product is, or null when there's no one product to buy), its
   Lucide icon (ICONS, app-ui.js) and what it's for (the Catalogue says it). The legs wait for a leg in the library at the heights
   Kobo's pieces stand on (BACKLOG, "Legs"): until then, no link. */
const SUPPLIES = {
  adhesive: ['Mounting adhesive for mouldings', [amz('B00CWKFZAQ'), 'Pattex No More Nails mounting adhesive, white, a 370 g cartridge'], 'test-tube', 'For moulding frames'],
  pins25: ['Panel pins, 25 mm', [amz('B09S9T249J'), 'Keple flat-head panel pins, 1.4 × 25 mm, 500 in a pack'], 'pin', 'For moulding frames'],
  pins20: ['Panel pins, 20 mm', [amz('B09SB2FJ1V'), 'Keple flat-head panel pins, 1.2 × 20 mm, 500 in a pack'], 'pin', 'For the backs of the furniture you make'],
  filler: ['Wood filler', [amz('B00W9MIGU8'), 'Bruguer wood filler, pine, 200 g'], 'cylinder', 'For frames and the furniture you make'],
  sand: ['Sandpaper, 120 and 180 grit', [amz('B085QCYMRY'), 'STEBRUAM sandpaper, 42 sheets from 120 to 3000 grit'], 'sticky-note', 'For frames and the furniture you make'],
  glue: ['Wood glue', [amz('B00K7Y1BPM'), 'Ceys fast white wood glue, 500 g'], 'droplet', 'For the furniture you make'],
  screws40: ['Wood screws, 4 × 40 mm', [amz('B084T5WZT5'), 'fischer Power-Fast II wood screws, 4 × 40 mm, 200 in a box'], 'bolt', 'For the furniture you make: its box and drawers'],
  screws30: ['Wood screws, 3.5 × 30 mm', [amz('B08GM2S1NT'), 'fischer Power-Fast II wood screws, 3.5 × 30 mm, 90 in a pack'], 'bolt', 'For drawer fronts on 18 mm boards'],
  screws25: ['Wood screws, 3.5 × 25 mm', [amz('B08GM424TX'), 'fischer Power-Fast II wood screws, 3.5 × 25 mm, 90 in a pack'], 'bolt', 'For drawer fronts'],
  screws16: ['Wood screws, 3.5 × 16 mm', [amz('B084T5FZ6Q'), 'fischer wood screws, 3.5 × 16 mm, 200 in a box'], 'bolt', 'For drawer runners, hinges and the profiles of lights'],
  // the size Hettich gives for its Quadro runners' locking devices (their sheet, 2026-12-05); no one listing checked yet
  screws20: ['Wood screws, 3.5 × 20 mm', null, 'bolt', 'For the locking devices of hidden drawer runners'],
  knobs: ['Knobs', hwBuy('emuca-9176869'), 'circle-dot', 'For drawers'],
  handles: ['Drawer handles', hwBuy('emuca-9163551'), 'grip-horizontal', 'For drawers'],
  castors: ['Furniture castors, two with brakes', hwBuy('emuca-2036221'), 'circle-dot', 'For furniture on wheels'],
  legs: ['Furniture legs with mounting plates', null, 'package', 'For chests of drawers and bedside tables'],
  finish: ['Paint for furniture, or a wood oil', [amz('B00XAHZHG2'), 'Bruguer Acrylic Multisuperficie furniture paint, satin, permanent white, 750 ml'], 'paintbrush', 'For the furniture you make'],
  // a finish's own (FINISH_STUFF below has their tins, how far they go and how long they dry; docs/CATALOG.md, "Finishes")
  primer: ['Water-based primer for wood', [amz('B010VHYW1O'), 'Bruguer Preparación Universal Acrylic primer, white, 750 ml'], 'paint-roller', 'For painting the furniture you make'],
  oil: ['Oil for wooden furniture', [amz('B01F8YI4BY'), 'PROA teak oil, clear, 750 ml: for indoor and outdoor wood'], 'droplet', 'For oiling the furniture you make'],
  varnish: ['Clear varnish for furniture', [amz('B0CBVHN4SV'), 'Xylazel Barniz Interior al Agua, a water-based varnish, satin, clear, 750 ml'], 'sparkles', 'For varnishing the furniture you make'],
  cloth: ['Lint-free cotton cloths', [amz('B0DGGGTWK1'), 'Furniture Clinic lint-free cloths, 30 × 30 cm, 6 in a pack'], 'package', 'For wiping on oil'],
  wall: ['Round-headed screws for the wall', [amz('B00725B2KS'), 'SPAX pan-head screws, 5 × 50 mm, 100 in a pack'], 'bolt', 'For fixing furniture to the wall: not in IKEA’s boxes'],
  plugs: ['Wall plugs', [amz('B019ETZ2ZU'), 'fischer DuoPower wall plugs, 6 × 30 mm, 100 in a box'], 'bolt', 'For fixing furniture to a wall that needs them'],
  // TOX's kit (01160130): two brackets, two plugs for an 8 mm hole 70 mm deep, two 5 × 60 wall screws with washers, four 4 × 16 screws
  // for the top. It gives no load and no size for its brackets (TOX's page and the listing, 2026-12-04)
  antitip: ['Anti-tip kit, two brackets', [amz('B0C37HP687'), 'TOX Kipp-Stopp anti-tip kit 01160130: 2 brackets, with their plugs and screws'], 'package','For fixing tall furniture to the wall'],
};
/* Each tool: its name, what to buy (as a supply's), and its Lucide icon (ICONS, app-ui.js): the nearest Lucide has, the toolbox when
   it has none near (no saw, caulking gun, filling knife, nail punch or clamp: a blade, a syringe-like tube, a blade, the toolbox). */
const TOOLS = {
  tape: ['Tape measure', [amz('B0024QL8MC'), 'Stanley Tylon tape measure, 5 m'], 'ruler'],
  pencil: ['Pencil', [amz('B09C1QMK4M'), 'Hiboom carpenter’s pencils, 2 with refills'], 'pencil'],
  level: ['Spirit level', [amz('B06Y48R9SQ'), 'Milwaukee Redstick Slim spirit level, 40 cm'], 'ruler-dimension-line'],
  mitre: ['Mitre saw, or a mitre box and saw', [amz('B00ESERCFU'), 'kwb mitre box with a fine saw, 250 mm'], 'slice'],
  gun: ['Caulking gun', [amz('B013SW1EO2'), 'Wolfcraft MG 200 caulking gun'], 'syringe'],
  hammer: ['Hammer', [amz('B071JS9MCN'), 'Stanley STHT0-51309 claw hammer, 450 g'], 'hammer'],
  punch: ['Nail punch', [amz('B0001IW748'), 'Stanley Dynagrip nail punches, a set of 3'], 'toolbox'],
  knife: ['Filling knife', [amz('B07C84S3PF'), 'WORKPRO filling knives, a set of 4'], 'slice'],
  sander: ['Sanding block', [amz('B00LPGL9IU'), 'Bosch sanding block, 85 × 165 mm'], 'eraser'],
  square: ['Try square', [amz('B00K6JCIX2'), 'Alyco try square, 250 mm'], 'triangle-right'],
  saw: ['A saw, or have the boards cut to size where you buy them', [amz('B0CNS2VBF4'), 'BLACK+DECKER BES602 jigsaw, 400 W'], 'slice'],
  drill: ['Drill-driver', [amz('B09PLLDCG4'), 'Bosch EasyDrill 18V-40 drill-driver, with a battery'], 'drill'],
  // the screws' bits, their sizes from the holes (a cabinet's kit names them, bitsLine): no one listing has them all, checked yet
  bits: ['Wood drill bits and a countersink', null, 'drill'],
  bit6: ['6 mm wood drill bit', [amz('B000R5K5JO'), 'Bosch 6 mm wood drill bit'], 'drill'],
  bit8: ['8 mm wood drill bit', [amz('B0009W86IC'), 'Bosch Professional 8 mm wood drill bit'], 'drill'],
  bit35: ['35 mm Forstner bit, and a template to mark the hinges', [amz('B000P3BU2Y'), 'wolfcraft 8728000 hinge set: a 35 mm Forstner bit and a marking template'], 'drill'],
  clamps: ['Two clamps', [amz('B0875RW1Y6'), 'WORKPRO bar clamps, 305 mm, a pair'], 'toolbox'],
  brush: ['Brush', [amz('B0DCV9314N'), 'GRIFEMA paint brushes, a set of 3'], 'paintbrush'],
  roller: ['Small foam roller and tray', [amz('B07B4RPG3H'), 'ProDec foam mini rollers, 10 cm: 5 rollers, a frame and a tray'], 'paint-roller'],
  screwdrivers: ['Flat and cross-head screwdrivers', [amz('B01KG2ED04'), 'WIESEMANN screwdrivers, flat and cross-head, a set of 7'], 'toolbox'],
  holesaw: ['Hole saw the size of the hole', [amz('B07Y1K7L2K'), 'HYCHIKA hole saws, 13 from 19 to 152 mm'], 'drill'],
  // no one listing checked yet: any 8 mm masonry bit fits the anti-tip kit's plugs, and those of a piece that hangs on the wall
  masonry: ['8 mm masonry drill bit', null, 'drill'],
};
/* The bits with a listing of their own, by their size as the listing names it: a hole that size is drilled with it, any other with
   the screws' bits (TOOLS.bits). */
const BIT_DIA = { bit6: 0.006, bit8: 0.008, bit35: 0.035 };
const listedBit = (dia) => Object.keys(BIT_DIA).find(k => Math.abs(BIT_DIA[k] - dia) < 5e-5) || null;
/* A hole's or a screw's size in millimetres, to the tenth (4.5, 3.5): as said in the steps and the screws' names. */
const mmd = (m) => String(Math.round(m * 10000) / 10);
/* What each kind of kit needs (a cabinet's 6 mm bit only for hidden runners, its 8 mm bit only for lights, its 35 mm bit only for
   doors, its hole saw only when it has holes, its roller only for a finish with a primer, paint or varnish); IKEA's booklets
   draw theirs, and the drill is for the wall. A frame's pins are punched below the face and filled; a back's needn't be. */
const FRAME_TOOLS = ['tape', 'pencil', 'level', 'mitre', 'gun', 'hammer', 'punch', 'knife', 'sander'];
const CABINET_TOOLS = ['tape', 'pencil', 'level', 'square', 'saw', 'drill', 'bits', 'bit6', 'bit8', 'bit35', 'holesaw', 'masonry', 'clamps', 'hammer', 'sander', 'roller', 'brush'];
const IKEA_TOOLS = ['screwdrivers', 'hammer', 'pencil', 'level', 'drill'];
/* The tools, and the fixings and supplies, as products for the Catalogue (under Wood and tools): each the product How it's made links
   to, named as itself, through Kobo Paint's vendor so it takes its Amazon tag and disclosure and shows no price; each with its icon
   and what it's for. Only bought, never placed in a room. One with nothing to buy (the legs, for now) isn't listed. */
const toolUse = (k) => (k === 'bit6' ? 'For hidden drawer runners' : k === 'bit8' ? 'For the cables of the lights in the furniture you make' : k === 'bit35' ? 'For concealed hinges' : k === 'holesaw' ? 'For holes in the furniture you make, for cables'
  : k === 'masonry' ? 'For fixing furniture to the wall' : !FRAME_TOOLS.includes(k) && !CABINET_TOOLS.includes(k) ? 'For flat-pack furniture'
  : FRAME_TOOLS.includes(k) && CABINET_TOOLS.includes(k) ? 'For frames and the furniture you make'
  : FRAME_TOOLS.includes(k) ? 'For moulding frames' : 'For the furniture you make');
const amazonProduct = (kind, key, [, [url, item], ic], use) => ({ ref: `shop:kobo-paint:${kind}-${key}`, id: `${kind}-${key}`, kind, name: item, shop: 'Amazon',
  url, price: null, priceOnSite: true, icon: ic, use, color: '#d4dad5', photo: null, model: null, w: 0.1, d: 0.1, h: 0.1 });
const toolProducts = () => Object.entries(TOOLS).filter(([, t]) => t[1]).map(([k, t]) => amazonProduct('tool', k, t, toolUse(k)));
const fixingProducts = () => Object.entries(SUPPLIES).filter(([, s]) => s[1]).map(([k, s]) => amazonProduct('fixing', k, s, s[3]));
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
    finish: f.color || null,                           // its paint, for the guide's Real look
    dims: `${cm1(lw)} × ${cm1(lh)}`,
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
/* Every other piece of furniture opens in the same 3D view, to look at, not to make (kit.lookOnly: no steps, slider, letters, Parts,
   Shopping or Load). A product you buy that has a structure (make.spec: its own, a vendor's, or one an admin set, catalog.js) is
   cabinetKit's pieces and moves, so its drawers and doors open as a Kobo cabinet's do, without what Kobo would cut and fix: the screws,
   the wall's brackets, every hole and mark (a shop's product isn't drilled where Kobo would drill it), and the loads (Kobo never tested
   a shop's). Its boards take the product's colour. */
const LOOK_DROP = new Set(['screw', 'bracket']);
/* Which of a bought piece's parts (productSlots) a piece of its kit is: the legs, castors and plinth are its trim, the rest its body.
   The hardware (runners, hinges, pulls, castors…) is neither: no work goes on it, and the room draws it as it is. */
const SLOT_TRIM = /^plinth-/, SLOT_NONE = new Set(['runner', 'pull', 'hinge', 'latch', 'stay', 'light', 'bar', 'castor']);
const kitSlot = (pc) => (SLOT_NONE.has(pc.role) ? null : pc.role === 'leg' || SLOT_TRIM.test(pc.key || '') ? 'trim' : 'main');
/* How a bought piece's two parts look in the view: as the room draws them (workedM in engine.js), each as its work leaves it when that
   changes how it looks (a paint, a film, a fabric: a look with a colour), else as the shop sells it (the trim in the body's colour when
   the shop gives none). */
function productSlotLooks(p) {
  const worked = (slot) => { const look = p.make && p.make.stacks ? workLook(p, { role: slot }) : null; return look && look.color ? look : null; };
  return { main: { look: worked('main'), color: p.color || null, surface: p.surface || null },
    trim: { look: worked('trim'), color: (p.trim && p.trim.color) || p.color || null, surface: p.trim ? p.trim.surface || null : p.surface || null } };
}
function productKit(p) {
  const kit = cabinetKit(p);
  return { title: p.name, sub: uDims(p.w, p.d, p.h), dims: uDims(p.w, p.d, p.h), lookOnly: true, source: () => productKit(p), choose: null, product: p, slots: productSlotLooks(p),
    runners: kit.runners, hinges: kit.hinges, ledTone: kit.ledTone, finish: p.color || null, surface: p.surface || null, moves: kit.moves, design: kit.design, t: kit.t, view: kit.view,
    pieces: kit.pieces.filter(pc => !LOOK_DROP.has(pc.role) && !/^(K[3-6]|T\d)$/.test(pc.letter)).map(pc => ({ ...pc, holes: [], marks: [], slot: kitSlot(pc) })),
    partList: null, partHoles: {}, partChecks: [], finishing: null, boards: null, parts: [], steps: [], stock: null, supplies: [], tools: [], cost: [], unpriced: [] };
}
/* A piece with no structure (a sofa, a lamp, a product nobody has said how it opens): shown in 3D only, as the room draws it (its shop's
   3D model, else its kind's builder: previewObject), its meshes merged into one piece per colour (role 'model', tint: the colour) so
   the guide's looks draw it as they draw a kit. Nothing moves. A model's textures show as their base colour. A surface drawn from
   both sides in the room (a cot's curved end, a lamp's shade, a model's thin parts: a material's DoubleSide) keeps that (double),
   or its far side would vanish from view. */
async function modelKit(p) {
  const obj = await previewObject(p), byTint = new Map();
  obj.updateMatrixWorld(true);
  obj.traverse((m) => {
    if (!m.isMesh || !m.geometry || !m.geometry.attributes || !m.geometry.attributes.position) return;
    const mat = Array.isArray(m.material) ? m.material[0] : m.material, tint = mat && mat.color ? '#' + mat.color.getHexString() : '#d4dad5';
    // a product's surface (finish.js, SURFACES: a velvet, a gloss) stays with its colour, so the view draws it as the room does
    const surface = (mat && mat.userData && mat.userData.surface) || null;
    // and its part (the room's builders tag their materials: surfaceM, trimM), so a part's timeline can find it; a shop's 3D model has none
    const slot = (mat && mat.userData && mat.userData.slot) || null;
    const double = !!mat && mat.side === THREE.DoubleSide, key = tint + '|' + surface + '|' + slot + (double ? '|2' : '');
    if (!byTint.has(key)) byTint.set(key, { tint, surface, slot, double, list: [] });
    byTint.get(key).list.push({ geo: m.geometry, m: m.matrixWorld.clone() });
  });
  const pieces = [...byTint.values()].map(({ tint, surface, slot, double, list }) => {
    const geo = mergedMeshes(list);
    return { role: 'model', tint, ...(surface ? { surface } : {}), ...(slot ? { slot } : {}), double, name: p.name, letter: '', step: 0, geo: () => geo.clone(), mat: new THREE.Matrix4(), move: new THREE.Vector3() };
  });
  disposeTree(obj);
  return { title: p.name, sub: uDims(p.w, p.d, p.h), dims: uDims(p.w, p.d, p.h), lookOnly: true, model: true, source: null, choose: null, finish: p.color || null, product: p,
    moves: [], view: new THREE.Vector3(1.1, 0.75, 1.6), pieces, partList: null, partHoles: {}, partChecks: [], finishing: null, boards: null, parts: [], steps: [],
    stock: null, supplies: [], tools: [], cost: [], unpriced: [] };
}
/* Meshes (their geometry and where each sits) as one geometry, positions and normals only, in the piece's own coordinates. */
function mergedMeshes(list) {
  const gs = list.map(({ geo, m }) => {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone()).applyMatrix4(m);
    if (!g.attributes.normal) g.computeVertexNormals();
    return g;
  });
  // read a vertex at a time: a model's attributes can be interleaved, where .array is the whole buffer
  const n = gs.reduce((t, g) => t + g.attributes.position.count * 3, 0), pos = new Float32Array(n), nor = new Float32Array(n);
  let at = 0;
  for (const g of gs) {
    const P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++, at += 3) { pos[at] = P.getX(i); pos[at + 1] = P.getY(i); pos[at + 2] = P.getZ(i); nor[at] = N.getX(i); nor[at + 1] = N.getY(i); nor[at + 2] = N.getZ(i); }
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n / 3 * 2), 2));   // laid in metres by the view (asmGrainUV) for a surface's bump
  return geo;
}
/* The 3D view of any piece of furniture: How it's made for one Kobo takes apart, else one to look at (productKit or modelKit). */
const viewKit = (p) => (canTakeApart(p) ? pieceKit(p) : p.make && p.make.spec && SPEC_KINDS.has(p.kind) ? productKit(p) : modelKit(p));
/* The boards a cabinet is cut from, chosen in the view and kept with the piece (p.make.main and .back): one 12 mm or thicker for the
   box and drawers, one under 8 mm for the back and the drawer bottoms. Any board in the catalogue; Kobo's basic pine and hardboard
   when none is chosen, or the chosen one is no longer listed. Its runners are p.make.runners (RUNNERS, app-data.js). */
const BOARD_DEFAULT = { main: 'basic:board-pine18', back: 'basic:board-hdf3' };
const boardList = (which) => allProducts().filter(p => p.kind === 'board' && p.board && (which === 'back' ? p.board.thick < 0.008 : p.board.thick >= 0.012));
const boardOf = (which, ref) => { const list = boardList(which); return list.find(p => p.ref === ref) || list.find(p => p.ref === BOARD_DEFAULT[which]) || list[0] || null; };
/* ---------- A cabinet's parts: their own frames, holes and screws ---------- */
/* A board's own frame, to draw it flat and measure its holes from two of its edges, as a maker does with a tape (its drawing names
   them): u along its first side, v along its second, its thickness, and its two faces, by its thinnest side:
   - upright across the piece's depth (a side, a drawer's side, a plinth's side): u from its front edge, v up from its bottom edge; its
     faces outside and inside;
   - flat (the top, the bottom, a shelf, a drawer's bottom): u from its left edge, v from its front edge; its faces top and underside;
   - upright across the width (the back, a door, a drawer's front, a drawer box's front or back, the plinth's front and back): u from
     its left edge as you face the piece, v up from its bottom edge; its faces front and back (the one towards the piece's front, and
     the one behind).
   faces: the one on the low side of its thin axis first. c, s: its centre and size in the piece. */
function boardFrame(sx, sy, sz, cx, cy, cz) {
  const thin = sx <= sy && sx <= sz ? 'x' : sy <= sz ? 'y' : 'z', c = [cx, cy, cz], s = [sx, sy, sz], r4 = (v) => Math.round(v * 10000) / 10000;
  if (thin === 'x') return { thin, len: r4(sz), wid: r4(sy), t: r4(sx), c, s, faces: cx < 0 ? ['outside', 'inside'] : ['inside', 'outside'], edges: ['front', 'bottom'] };
  if (thin === 'y') return { thin, len: r4(sx), wid: r4(sz), t: r4(sy), c, s, faces: ['underside', 'top'], edges: ['left', 'front'] };
  return { thin, len: r4(sx), wid: r4(sy), t: r4(sz), c, s, faces: ['back', 'front'], edges: ['left', 'bottom'] };
}
/* How much higher every second column's drawers sit in their openings: runners back to back on the board between two columns would
   have their screws meet in the middle of it. The drawer's box moves with its runners, so its own holes don't change; it has 25 mm
   over it and 15 mm under it, and this keeps the 15 on both sides. */
const COL_LIFT = 0.01;
/* How far apart, edge to edge, two holes in a board between columns are kept, whichever of its faces each is drilled from. */
const COL_GAP = 0.004;
/* How much room a drill-driver needs beside a board to put a screw in next to it. */
const DRIVER_ROOM = 0.03;
/* The wooden dowels a board between columns stands on (hardware.json, kind dowel): how deep each hole is, by wolfcraft's guide
   (docs/CATALOG.md, "Columns"): in the face of the shelf two thirds of its thickness at most, and in the board's end the rest and 2 mm
   for the glue. */
const dowelHoles = (D, t) => { const face = Math.min(D.len / 2, Math.floor(t * 2000 / 3 + 1e-6) / 1000); return { dia: D.dia, face, end: Math.round((D.len - face + 0.002) * 1000) / 1000 }; };
/* What a part's drawing is called: its letter and name in the Parts list, and which of a pair it is (left or right: a mirror image of
   the other, so drilled from its own drawing; the plinth's front or back, each screwed from its own face). */
function partLabel(b) {
  if (b.at) return `${b.letter} · ${b.name}, ${b.at}`;                 // one of a back's pieces
  const side = /side-l$|plinth-l$/.test(b.key) ? ', left' : /side-r$|plinth-r$/.test(b.key) ? ', right' : b.key === 'plinth-f' ? ': the front one' : b.key === 'plinth-b' ? ': the back one' : '';
  return `${b.letter} · ${b.name}${side}`;
}
/* A point of the piece (x across, y up, z to the front) on a board, in its frame: u and v from its edges, and the face it's on. */
function toPart(f, x, y, z) {
  const [cx, cy, cz] = f.c, [sx, sy, sz] = f.s, r4 = (v) => Math.round(v * 10000) / 10000;
  if (f.thin === 'x') return { u: r4(cz + sz / 2 - z), v: r4(y - (cy - sy / 2)), face: f.faces[x < cx ? 0 : 1] };
  if (f.thin === 'y') return { u: r4(x - (cx - sx / 2)), v: r4(cz + sz / 2 - z), face: f.faces[y < cy ? 0 : 1] };
  return { u: r4(x - (cx - sx / 2)), v: r4(y - (cy - sy / 2)), face: f.faces[z < cz ? 0 : 1] };
}
/* And back: a point u, v on one of a board's faces, in the piece; on one of its edges (a face that isn't one of its two: 'left edge'),
   in the middle of its thickness. */
function fromPart(f, u, v, face) {
  const [cx, cy, cz] = f.c, [sx, sy, sz] = f.s, i = f.faces.indexOf(face), k = i === 0 ? -1 : i === 1 ? 1 : 0;
  if (f.thin === 'x') return { x: cx + k * sx / 2, y: cy - sy / 2 + v, z: cz + sz / 2 - u };
  if (f.thin === 'y') return { x: cx - sx / 2 + u, y: cy + k * sy / 2, z: cz + sz / 2 - v };
  return { x: cx - sx / 2 + u, y: cy - sy / 2 + v, z: cz + k * sz / 2 };
}
/* Where the screws go along a joint len long: end in from each end (a quarter of a short one), at most `most` apart, at least two. */
function screwSpots(len, most = 0.15, end = 0.05) {
  const e = Math.min(end, len / 4), span = len - 2 * e, n = Math.max(2, Math.ceil(span / most - 1e-9) + 1);
  return Array.from({ length: n }, (_, i) => Math.round((e + span * i / (n - 1)) * 10000) / 10000);
}
/* The screws a Kobo cabinet is put together with: the box's and the drawers' boxes' (W, 4 × 40 mm, through 18 mm into the end of
   the next board), and the drawers' fronts' (Z), screwed on from inside through the box's front, as long as reaches well into the
   front without coming through it: 3.5 × 30 mm for boards 17 mm or thicker (a 25 mm screw would bite only 7 mm of an 18 mm front),
   3.5 × 25 for 14 to 16 mm, 3.5 × 16 thinner. Every size from the screw Kobo buys (hwScrew, hardware.json). */
/* A screw Kobo buys, as a kit draws and drills it (its SUPPLIES key): len, head and shaft for screwGeo, its name, its thread's outside
   (d) and core, and its maker's pilot bit (pilot, for wood up to pilotUpTo kg/m³). One whose head no page gives is drawn with the head
   of the library's screw as thick that has one: every screw Kobo buys is countersunk. */
const screwOf = (key) => {
  const p = hwScrew(key), like = hwParts('screw').find(q => q.d === p.d && hwNum(q.head) !== null);
  return { key, len: p.len, d: p.d, shaft: p.d, head: hwNum(p.head) ?? (like ? like.head : p.d), core: hwNum(p.core), pilot: hwNum(p.pilot),
    pilotUpTo: hwNum(p.pilotUpTo), name: `${mmd(p.d)} × ${mmd(p.len)} mm` };
};
const SCREW_W = screwOf('screws40');
const screwZ = (t) => screwOf(t >= 0.017 - 1e-9 ? 'screws30' : t >= 0.014 - 1e-9 ? 'screws25' : 'screws16');
/* The fittings' screws, which Kobo buys: the runners', the hinges' and their plates', the centre hinges' and the lights' profiles'
   (3.5 × 16 mm, SUPPLIES.screws16), and the hidden runners' locking devices' (the size Hettich gives, SUPPLIES.screws20), each into the
   face of a board through its fitting, in a blind pilot hole (fitPilot). Where a part comes with its own screws (a castor, a push latch,
   a flap's stay, a leg), Kobo marks where they go and leaves the screws to it. */
const SCREW_FIT = screwOf('screws16');
const SCREW_LOCK = screwOf('screws20');
/* A lid's piano hinge's screws (hardware.json, supply screwsPiano: the screws its maker gives none of, Hettich's for its own piano
   hinges), into the strip and the lid through the hinge's leaves; null when the library hasn't them (and then no lid is built). */
const SCREW_PIANO = hwScrew('screwsPiano') ? screwOf('screwsPiano') : null;
/* The hole a box screw S goes through first (the part it pulls tight against the next): the clearance hole Fabory gives for its
   thread, so the thread doesn't grip that part, countersunk to its head (sink). */
const clearHole = (S) => { const r = hwWoodHole(S.d); return { dia: r ? r.clear : S.d, sink: S.head }; };
/* The hole a knob's or a handle's machine screw goes through its front in (hwBoltHole), from the screw its part takes (pl: hwPull's;
   one of any maker's: the screw the library's knobs and handles take), else as wide as the screw's own size (M4: 4 mm). */
const pullHole = (pl) => {
  const sc = (pl && pl.part && pl.part.screw) || [...hwParts('handle'), ...hwParts('knob')].map(p => p.screw).find(Boolean) || null;
  const own = sc && /^M(\d+(?:\.\d+)?)$/.exec(sc);
  return hwBoltHole(sc) ?? (own ? Number(own[1]) / 1000 : null);
};
/* The bit for the pilot hole a wood screw S's thread goes into, in a board of a material (BOARD_KG_M3's keys): what the box screws'
   receiving holes (jointPilot) and the fittings' (fitPilot) are drilled with. */
function pilotBit(S, material) {
  // TODO(owner): a maker's rule, which source wins. A pilot too narrow and the screw splits the board (worst in an edge: end grain, or
  // chipboard's and MDF's soft core); too wide and it strips out. What the sources give: the screw's maker, fischer (S.pilot, its
  // ETA-19/0175, Table B3.1): 2.5 mm for a 4 mm Power-Fast II, 2 mm for a 3.5, the same in softwood and hardwood, never wider than
  // the core, for wood up to 730 kg/m³ (S.pilotUpTo; Kobo's MDF is 750, BOARD_KG_M3). Fabory (hwWoodHole, for any maker's): 2.5
  // softwood / 3 hardwood for a 4 mm, 2.5 / 3 for a 3.5. MDF: 85–95 % of the core (mdf-info.eu, "Screwing"). Until then: the
  // maker's, else Fabory's softwood column for pine and OSB and its hardwood column for the rest.
  // A screw thinner than the table's first row (the piano hinge's 2.5 mm; Fabory starts at 3) gets that row's softwood pilot in every
  // material: its hardwood one (2.5) is as wide as the screw and would hold nothing. Kobo's stand-in: no source gives a 2.5 mm pilot.
  if (S.pilot !== null) return S.pilot;
  const r = hwWoodHole(S.d);
  return r ? (['pine', 'osb'].includes(material) || r.d > S.d + 1e-9 ? r.soft : r.hard) : S.core ?? S.d;
}
/* The pilot hole for a fitting's screw S going through its fitting into the face of a board t thick of a material (BOARD_KG_M3's
   keys): its bit (pilotBit) and how deep (depth), in metres. */
function fitPilot(S, t, material) {
  // TODO(owner): a maker's rule. Too deep and the bit comes out of the board's far face (a door's front). MDF and chipboard want a
  // pilot the screw's full depth. Until then: as deep as the screw goes less the fitting (2 mm), stopping 4 mm short of the far face.
  // No fitting's page Kobo links gives its thickness under the screw.
  return { dia: pilotBit(S, material), depth: Math.round(Math.max(0.004, Math.min(S.len - 0.002, t - 0.004)) * 1000) / 1000 };
}
/* The hole a box screw S (the W, the fronts' Z) goes into, in the part behind the one it goes through (thru: how thick that is), of a
   material (BOARD_KG_M3's keys): into an edge (a shelf's end, a side's top edge) or a face (a drawer's front). Drilled at assembly,
   through the clearance hole in the part in front once the two are clamped, so the two line up: its bit (pilotBit) and how deep, as
   far as the screw goes in (screwZ keeps a front's screws short of its face). */
const jointPilot = (S, thru, material) => ({ dia: pilotBit(S, material), depth: Math.round((S.len - thru) * 1000) / 1000 });
/* Which way an edge hole (one of jointPilot's, its u, v on the edge it goes into) runs into its part f: [du, dv]. */
const holeInward = (o, f) => (o.u < 1e-4 ? [1, 0] : o.u > f.len - 1e-4 ? [-1, 0] : o.v < 1e-4 ? [0, 1] : [0, -1]);
/* Whether a maker's hole o runs into one of Kobo's, q, on a part f (2 mm of wood left between them): two in a face when they overlap
   and either goes through or both are on the same face; one into an edge, all along it, when o goes deep enough to reach the middle
   of the part, where the edge's hole runs. */
function holeMeets(q, o, f) {
  const gap = o.dia / 2 + q.dia / 2 + 0.002;
  if (!q.edge) return Math.hypot(q.u - o.u, q.v - o.v) < gap && (q.depth === null || o.depth === null || q.face === o.face);
  if (o.depth !== null && o.depth < f.t / 2 - q.dia / 2) return false;
  const [du, dv] = holeInward(q, f), s = Math.max(0, Math.min(q.depth, (o.u - q.u) * du + (o.v - q.v) * dv));
  return Math.hypot(q.u + du * s - o.u, q.v + dv * s - o.v) < gap;
}
/* A tall cabinet's anti-tip kit (SUPPLIES.antitip): its brackets, one kit (two) up to WALL_ONE wide, two kits over; their upright
   drawn roughly, since TOX gives no measurements. */
const WALL_ONE = 1.2;
const wallBracketGeo = () => mergedBoxes([[0, 0, 0.001, 0.02, 0.02, 0.002, 0.04], [0, 0, 0.03, 0.001, 0.02, 0.06, 0.002]]);
/* A screw lying along dir (a unit axis), its head at (x, y, z): screwGeo is made head down at the origin, pointing up. */
const screwMat = (x, y, z, dir) => new THREE.Matrix4().makeTranslation(x, y, z)
  .multiply(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...dir))));
/* A screw with a flat-seated head (the wall's), as screwGeo makes one: its head stands on the board, so it's before the origin. */
const panScrewGeo = (len, head, shaft, headH) => new THREE.LatheGeometry([[0, -headH], [head * 0.3, -headH], [head / 2, -headH * 0.35], [head / 2, 0], [shaft / 2, 0], [shaft / 2, len - shaft],
  [shaft * 0.2, len], [0, len]].map(([r, y]) => new THREE.Vector2(r, y)), 16);
/* Where the screws go down through a floating shelf's top into its batten, len long with wall screws at `wall`: halfway to each end
   from the outer ones, and evenly between each two, no more than 20 cm apart, so none meets a wall screw. */
const battenSpots = (len, wall) => {
  if (!wall.length) return screwSpots(len, 0.25);
  const out = [wall[0] / 2];
  wall.slice(1).forEach((b, i) => { const a = wall[i], n = Math.max(2, Math.ceil((b - a) / 0.2 - 1e-9)); for (let j = 1; j < n; j++) out.push(a + (b - a) * j / n); });
  out.push(len - (len - wall[wall.length - 1]) / 2);
  return out.map(v => Math.round(v * 10000) / 10000);
};
/* The guide's last two steps for a piece that hangs on the wall (cabinetKit's): the line, the holes and the plugs (and a floating
   shelf's batten), then hanging it, what's in front of the rail open so its screws are seen going in (opens: those moves). at: the
   wall screws along the rail, from its left end; down: the screws down into a batten. */
function wallSteps({ s, t, tb, hung, hw, pull, at, down, opens }) {
  const edge = (s.size.w - hung.len) / 2 + at[0], gap = at[1] - at[0], up = s.base.h, plug = hw.plug, low = Math.round(plug.loads.hollow);
  const top = s.rows[0].fill, drill = `Drill them with ${anMm(mm(plug.holeDia))} mm masonry bit, ${uMm(hw.deep)} deep, and tap in the plugs Y2`;
  return [
    { text: `Find out what the wall is made of, and where its pipes and cables run, before you drill: Load says how much this piece holds in each kind of wall. Draw a level line on the wall ${uLen(up + hung.up, 'cut')} above the floor (the piece’s underside then hangs at ${uLen(up, 'cut')}). Mark ${pull.n} holes along it, the first ${uLen(edge, 'cut')} in from where the piece’s left side goes${at.length > 2 ? ` and the others ${uLen(gap, 'cut')} apart` : ` and the other ${uLen(gap, 'cut')} from it`}. ${drill}. A plug holds in the wall itself, not in its plaster: under thick plaster, drill deeper, push the plugs in past it and use screws longer by as much.${hung.loose ? ` Screw the batten I to the wall along the line, its wider face against it: a screw Y1 in each hole, tightened with a PZ3 bit.` : ''}` },
    { text: hung.loose ? `Slide the shelf over the batten until its back edges touch the wall, and check it’s level. Screw it down through the top into the batten, so it can’t come off: ${down} screws W, first drilling through their holes into the batten.`
      : `${top === 'drawer' ? 'Take the top drawers out. ' : ''}With someone to help, hold the piece up with the holes in its rail over the plugs, and put a screw Y1 through each from inside, with a PZ3 bit. Check it’s level, then tighten them all.`, opens },
  ];
}
/* The board of a kit at a point of the piece (pieces with a key: the boards), within tol of its faces; null when none. */
const boardAt = (pieces, x, y, z, tol = 0.003) => pieces.find(pc => pc.key && [x, y, z].every((v, i) => Math.abs(v - pc.frame.c[i]) <= pc.frame.s[i] / 2 + tol)) || null;

/* The holes a maker added to a kit's parts (make.parts), put on their boards (byKey): each where its drawing has it, cut through in the 3D
   when it goes right through and is big enough to see. Returns what's wrong with them: on a part that's gone, too near an edge, on one of
   Kobo's own. */
function mineHoles(make, byKey, pieces) {
  const lost = [];
  for (const [key, part] of Object.entries(make.parts || {})) {
    const pc = byKey.get(key);
    if (!pc) { lost.push({ key, n: part.holes.length }); continue; }
    const f = pc.frame;
    for (const o of part.holes) {
      const face = f.faces.includes(o.face) ? o.face : f.faces[1], u = Math.min(o.u, f.len), v = Math.min(o.v, f.wid), depth = o.depth === null ? null : Math.min(o.depth, f.t);
      const x = { u, v, face, dia: o.dia, depth, kind: 'mine', id: o.id, label: 'Your hole' };
      if (depth === null && o.dia >= 0.006) { const at = fromPart(f, u, v, face); pc.cut.push({ mine: true, o: { dia: o.dia }, at: { ...at, r: o.dia / 2 } }); x.cut = true; }
      pc.holes.push(x);
    }
  }
  // what's wrong with them: too near an edge (15 mm of wood round it, as the design's own holes), on top of one of Kobo's
  const partChecks = lost.map(x => ({ level: 'warn', code: 'part-hole-gone', key: x.key, msg: `${plural(x.n, 'hole')} you added ${x.n === 1 ? 'was' : 'were'} on a part that isn’t in the piece any more: ${x.n === 1 ? 'it’s' : 'they’re'} left out.` }));
  for (const pc of pieces) if (pc.key) for (const o of pc.holes) {
    if (o.kind !== 'mine') continue;
    const f = pc.frame, r = o.dia / 2, edge = Math.min(o.u, f.len - o.u, o.v, f.wid - o.v) - r;
    if (edge < 0.015 - 1e-9) partChecks.push({ level: 'warn', code: 'part-hole-edge', key: pc.key, id: o.id, msg: `It’s ${edge < 0 ? 'over' : `${uMm(Math.max(0, edge))} from`} the part’s edge: leave at least ${uMm(0.015)} of wood round it.` });
    else if (pc.holes.some(q => q.kind !== 'mine' && holeMeets(q, o, f)))
      partChecks.push({ level: 'warn', code: 'part-hole-clash', key: pc.key, id: o.id, msg: 'It runs into one of Kobo’s holes on this part: move it.' });
  }
  return partChecks;
}
/* A cabinet at the piece's outside size, from its boards (their thickness sets the parts' sizes, their sheets the cut plan and their
   price the cost), its runners and its design (design.js: pieceDesign, solveRows): a box on legs, a plinth or the floor, its body in
   rows from the top down, drawers (stacked on their runners) and open rows (a shelf board between rows unless both are drawers),
   and round holes drilled through its boards. A chest of drawers or a bedside table with no design of its own stands on legs with a
   drawer about every 25 cm, a bookcase on the floor with a shelf about every 36 cm, as they always have. Pieces sit on the floor's
   centre (x across, y up, z to the front). choose(change): what the view calls with another board or kind of runner ({ main },
   { back } or { runners }), a finish, the parts' holes ({ parts }) or a layout dragged in the 3D ({ spec }); the studio keeps it with
   the piece when the home is the person's own.
   The steps go as a maker works: cut the parts, drill them as their drawings show (each board's holes, measured from two of its
   edges: kit.partList, partDrawings), finish them flat when the finish says so (make.finish.when), then put it together, finish it
   (or fill the screws' heads, when it was finished flat), fix it to the wall when it's tall for its footprint (tipsOver) and fit the
   lights. Every board has a key (side-l, top, shelf:r2, door:r3:0…: a row's parts are named after its id, designIds) that a maker's
   own holes hang on (make.parts) and the 3D drags it by. */
function cabinetKit(p, choose = null) {
  if (pieceDesign(p).frame) return tubeFrameKit(p, choose);            // a metal frame's guide is its own (frame-kit.js)
  const make = p.make || {}, s = pieceDesign(p), noBack = isShelfBox(s);            // a floating shelf has no back
  const main = boardOf('main', make.main), back = noBack ? null : boardOf('back', make.back);
  const t = main ? main.board.thick : 0.018, tb = noBack ? 0 : back ? back.board.thick : 0.003;
  const lay = solveRows(s, t), { w, d, h } = p, ids = designIds(s.rows), cells = layCells(lay);
  // a row's parts are named after its id, a split row's column's after its row's id and the column (r2c0, r2c1…): idOf takes a row or
  // a column (a row not split is one column, named as its row)
  const idOf = (r) => (r.ri === undefined ? ids[lay.rows.indexOf(r)] : cellKey(ids, r));
  // what a column's side is fixed to (sx -1 its left, 1 its right): the piece's side, or the board between it and the next column
  const cols = columnBoards(s, lay), colAt = (ri, j) => cols.find(b => b.j === j && b.first <= ri && ri <= b.last).key;
  const wallOf = (c, sx) => (sx < 0 ? (c.i === 0 ? 'side-l' : colAt(c.ri, c.i - 1)) : c.i === c.n - 1 ? 'side-r' : colAt(c.ri, c.i));
  // the shelves of a split row, behind its doors or in its open columns, lie loose on pins (hardware.json, kind pin); the boards between columns stand on dowels
  const looseRows = cells.filter(c => c.n > 1 && c.shelves), pinPart = hwParts('pin')[0] || null, dowel = hwParts('dowel')[0] || null;
  // the drawers, the doors: each a row's, or a split row's column's, from the top and from the left
  const drawerRows = cells.filter(r => r.fill === 'drawer'), n = drawerRows.length, drawers = n > 0;
  const allDoors = doorCells(lay), doorRows = allDoors.filter(r => r.opens !== 'slide'), doors = doorRows.length > 0;      // doors: those on hinges
  // the rows whose doors slide (slideRows: r, its kit, slideOf), how many steps their kits take (the small one's, then the big one's),
  // and the shelves fixed behind any doors, across the whole inside
  const slideRows = allDoors.filter(r => r.opens === 'slide').map(r => ({ r, S: slideOf(s, r, t) })).filter(x => x.S), slides = slideRows.length > 0;
  const slideOn = (type) => slideRows.some(x => x.S.part.type === type), slideN = (slideOn('hung') ? SLIDE_STEPS.hung : 0) + (slideOn('rolling') ? SLIDE_STEPS.rolling : 0);
  const innerRows = cells.filter(r => r.fill === 'door' && r.shelves && r.n === 1), inner = innerRows.length > 0;
  const ledRows = s.base.type === 'wall' ? [] : lay.rows.filter(r => r.led), led = ledRows.length ? hwLed(s, t) : null, leds = !!led && led.len > 0;
  const baseH = lay.baseH, H = h - baseH, sideH = H - t, sd = d - tb, k = Math.max(w, h, d) * 0.45;
  const pieces = [], parts = new Map(), boards = [], thin = [], every = [], byKey = new Map();      // every: each board cut, for the finish's area
  // its work (processes.js, kitWork): its stacks (its own, else its finish as one stack on all of it), the guide's order from them,
  // and how many of the guide's steps come before it's put together (pre) and after (post); fin: the finish as it was kept, before
  // there were stacks (the Parts tab's Finish reads it); mat: its main board's material, which the finish's steps and advice read
  const W = kitWork(make), fin = W.fin, mat = main ? main.board.material : 'pine';
  // a tall one is fixed to the wall, unless it stands on castors (it's moved about)
  // a piece narrower than it's deep (one that opens from its end) tips across its width: its brackets go along a side, the side that
  // stands against the wall (wallSide), and the kits are counted along that side
  // a lid (s.lid, hwLid): built only with its stay, its piano hinge and that hinge's screws in the library; its hinge line where the
  // top's fixed strip meets it (lidZ). The wall's brackets then go on the strip, at the back
  const lidHw = s.lid ? hwLid() : null, lidOn = !!(lidHw && lidHw.stay && lidHw.piano && lidHw.lid && lidHw.side && lidHw.sideDown !== null && lidHw.pitch && lidHw.pianoLen && lidHw.pianoW && lidHw.holeIn && SCREW_PIANO);
  const lidZ = -d / 2 + LID_STRIP;
  // one that hangs on the wall (hung: its rail or batten, wallRail; hw: its plugs and screws, hwWall; pull: how many and what they
  // hold, wallPull) needs no anti-tip kit
  const hung = wallRail(s, t), hw = hung ? hwWall(t + tb) : null, pullW = hw ? wallPull(s, designCtx(s), hung) : null;
  const wallFix = !hung && tipsOver(w, d, h) && s.base.type !== 'castors', wallSide = w < d && !lidOn, wallKits = (wallSide ? d : w) > WALL_ONE + 1e-9 ? 2 : 1;
  // the back's pieces (backPanels: one when it comes out of a sheet). In more than one, the shelves and the boards between columns reach
  // the back, which they otherwise stop 1 cm short of, so the pieces meet on them (sdIn: how deep those boards are)
  const backs = noBack ? [] : backPanels(s, lay, t, back ? { len: back.board.len, wid: back.board.wid } : designCtx(s).backSheet) || [{ x0: -w / 2, x1: w / 2, y0: baseH, y1: h - t }];
  // what no sheet can give at this size (a piece stretched by hand): the guide says so instead of drawing it as if it could be cut
  const cannot = designChecks(s, designCtx(s)).filter(c => c.code === 'sheet' || c.code === 'sheet-back').map(c => c.msg);
  const joined = backs.length > 1, inBack = joined ? 0 : 0.01, sdIn = sd - inBack, backKey = (x, y) => { const i = backs.findIndex(q => x >= q.x0 && x <= q.x1 && y >= q.y0 && y <= q.y1); return i > 0 ? `back:${i}` : 'back'; };
  // a part's row in the list: one for each letter, name, size and note, so parts of a letter that differ are listed apart
  const row = (letter, name, size, note) => { const key = [letter, name, size, note].join('|'), r = parts.get(key) || { letter, name, size, note, count: 0, key }; r.count++; parts.set(key, r); return key; };
  // the holes through a board, from where they are in the piece (holeAt, design.js): which face each is on
  const holesOn = (...faces) => s.holes.map(o => ({ o, at: holeAt(s, o, t, tb) })).filter(x => faces.includes(x.o.on));
  // a board: its piece, its row, its frame (boardFrame) and its holes; cut: the holes cut right through it in the 3D (holedBox)
  const board = (letter, name, sx, sy, sz, cx, cy, cz, mv, step, cut = [], key = null) => {
    const [a, b, c] = [sx, sy, sz].sort((x, y) => y - x), hard = c < 0.01;
    const note = `${mm(hard ? tb : t)} mm ${hard ? 'back board' : 'board'}${cut.length === 1 ? `, with ${anMm(mm(cut[0].o.dia))} mm hole` : cut.length ? `, with ${cut.length} holes` : ''}`;
    // thin: cut from the back board (the guide's Textured look shows it as that board)
    const pc = { letter, name, geo: () => (cut.length ? holedBox(sx, sy, sz, { x: cx, y: cy, z: cz }, cut.map(x => x.at)) : new THREE.BoxGeometry(sx, sy, sz)),
      mat: new THREE.Matrix4().makeTranslation(cx, cy, cz), move: new THREE.Vector3(...mv), step, thin: hard, key, group: key,
      frame: boardFrame(sx, sy, sz, cx, cy, cz), holes: [], marks: [], cut };
    pc.row = row(letter, name, `${cm1(a)} × ${cm1(b)}`, note);
    if (/^div:/.test(key || '')) pc.frame.faces = ['left', 'right'];
    pieces.push(pc);
    if (key) byKey.set(key, pc);
    // on the cut plan: its key (which cut is which part, for its timeline) and its place in every (which stack it's in)
    (hard ? thin : boards).push({ letter, a, b, key, i: every.length });
    every.push({ letter, a, b, t: c, key });
    // the holes cut through it: a cable's for a light, or one of the design's (a hole saw)
    for (const x of cut) pc.holes.push({ ...toPart(pc.frame, x.at.x, x.at.y, x.at.z), dia: x.o.dia, depth: null, kind: x.cable ? 'cable' : 'hole', cut: true,
      label: x.cable ? 'For the light’s cable' : 'For cables' });
    return pc;
  };
  const bought = (letter, name, size, geo, cx, cy, cz, mv, step) => {
    pieces.push({ letter, geo, mat: new THREE.Matrix4().makeTranslation(cx, cy, cz), move: new THREE.Vector3(...mv), step });
    row(letter, name, size, 'bought');
  };
  // a hole in a board at a point of the piece (hole: what's drilled, its face from where it is), and a mark (where a part is screwed on)
  const hole = (pc, x, y, z, o) => { if (pc) pc.holes.push({ ...toPart(pc.frame, x, y, z), depth: null, ...o }); };
  const markAt = (x, y, z, label) => { const pc = boardAt(pieces, x, y, z); if (pc) pc.marks.push({ ...toPart(pc.frame, x, y, z), label }); };
  // a screw: through the board `key` (its clearance hole, clearHole, countersunk where it goes in) into the next, its head at (x, y, z)
  // on that board's face, going in along dir. In its step it comes out along its axis from wherever its board is (mv: that board's
  // move in this step); in All it sits in its hole, with its board (all). group: the part it fixes, which a drag moves it with
  const screwN = { W: 0 }, joints = [];
  const screw = (S, letter, key, x, y, z, dir, step, mv, all, group) => {
    const pc = byKey.get(key), ch = clearHole(S);
    joints.push({ S, letter, key, at: [x, y, z], dir });
    if (pc) pc.holes.push({ ...toPart(pc.frame, x - dir[0] * 1e-4, y - dir[1] * 1e-4, z - dir[2] * 1e-4), dia: ch.dia, sink: ch.sink, depth: null, kind: 'clear', screw: letter,
      label: `For a screw ${letter}, countersunk to ${mmd(ch.sink)} mm` });
    const out = k * 0.25;
    pieces.push({ letter, geo: () => screwGeo(S.len, S.head, S.shaft), mat: screwMat(x, y, z, dir), move: new THREE.Vector3(mv[0] - dir[0] * out, mv[1] - dir[1] * out, mv[2] - dir[2] * out),
      all: new THREE.Vector3(...all), from: new THREE.Vector3(...all), step, group: group || key, screw: true });
    row(letter, 'Wood screws', S.name, 'bought');
    screwN[letter] = (screwN[letter] || 0) + 1;
  };
  const run = runnerOf(p), pulls = !run.push && s.pull !== 'none', fw = w - 2 * t - 0.004;
  // the parts Kobo buys (hardware.js): the runners at their length, what's on the fronts, the legs or castors
  const hr = hwRunner(s, t, tb), pull = pulls ? hwPull(s.pull, fw) : null, rowPull = pull, handle = pulls && s.pull === 'handle';
  // the screws besides the box's (W): Z, or Z1, Z2… when it takes more than one size: the drawers' fronts' (screwZ), the fittings'
  // (SCREW_FIT) and the hidden runners' locking devices' (SCREW_LOCK); a size both take (thin fronts) is one letter
  const Z = screwZ(t), RH = drawers ? hr.holes : null;
  const zKeys = [...new Set([drawers && Z.key, (drawers || doors || leds || cells.some(c => c.rail || c.tray)) && SCREW_FIT.key, drawers && run.under && hr.lock && SCREW_LOCK.key, lidOn && SCREW_PIANO.key].filter(Boolean))];
  const zOf = (S) => (zKeys.length > 1 ? `Z${zKeys.indexOf(S.key) + 1}` : 'Z'), ZF = zOf(Z), ZK = zOf(SCREW_FIT), ZL = zOf(SCREW_LOCK);
  // a fitting's screw: its head on the fitting at (x, y, z), going in along dir into the face of the board `key` (else whichever board
  // is there), in a blind pilot hole (fitPilot). It comes with its fitting: in its step out along its axis from where the fitting is
  // (mv), in All on it. more: what else the piece carries (the move it goes with, its leaf, the part a drag moves it with)
  // (edge: into one of its edges, 'left' or 'right')
  const fit = (S, x, y, z, dir, step, mv, label, key = null, { edge = null, ...more } = {}) => {
    const pc = key ? byKey.get(key) : boardAt(pieces, x + dir[0] * 0.003, y + dir[1] * 0.003, z + dir[2] * 0.003), L = zOf(S);
    if (pc) { const fp = fitPilot(S, pc.frame.t, mat); pc.holes.push({ ...toPart(pc.frame, x - dir[0] * 1e-4, y - dir[1] * 1e-4, z - dir[2] * 1e-4), dia: fp.dia, depth: fp.depth, kind: 'fit', screw: L, label: `${label} ${L}`, ...(edge ? { u: edge === 'left' ? 0 : pc.frame.len, face: `${edge} edge`, edge, normal: dir.map(c => -c) } : {}) }); }
    const out = k * 0.12;
    pieces.push({ letter: L, geo: () => screwGeo(S.len, S.head, S.shaft), mat: screwMat(x, y, z, dir), move: new THREE.Vector3(mv[0] - dir[0] * out, mv[1] - dir[1] * out, mv[2] - dir[2] * out),
      all: new THREE.Vector3(...mv), step, screw: true, ...more });
    row(L, 'Wood screws', S.name, 'bought');
    screwN[L] = (screwN[L] || 0) + 1;
  };
  const leg = s.base.type === 'legs' ? hwLeg(s.base.h) : null, cas = s.base.type === 'castors' ? hwCastorAt(s.base.h) : null;
  // whether holes of diameter dia at these points of the piece (each [x, y, z]) keep clear of those already in the board key, on
  // either face (a board between columns is drilled from both)
  const clearOf = (key, pts, dia) => { const pc = byKey.get(key); return !pc || pts.every(q => { const at = toPart(pc.frame, ...q); return pc.holes.every(o => o.edge || Math.hypot(o.u - at.u, o.v - at.v) >= (o.dia + dia) / 2 + COL_GAP - 1e-9); }); };
  // a step for the shelves only when there are some (an open box with none, a low bench, has nothing to put in)
  // a closed row's fixed front goes in with the shelves; lettered with the doors (Q), after them when there are doors too: Q2, or the
  // number after theirs when doors of different sizes are numbered Q1, Q2…
  const doorSizes = new Set(allDoors.flatMap(r => doorLeaves(s, r, t)).map(lf => `${Math.round(lf.w * 1e6)}|${Math.round(lf.h * 1e6)}`)).size;
  const closedRows = cells.filter(r => r.fill === 'closed'), fixedL = doors || slides ? `Q${Math.max(1, doorSizes) + 1}` : 'Q';
  const vdivs = cols.length > 0, rails = cells.filter(c => c.rail), trays = cells.map(c => ({ c, T: c.tray ? trayAt(s, c, t) : null })).filter(x => x.T);
  const shelfL = drawers ? 'J' : 'E', shelfStep = lay.dividers.length > 0 || inner || closedRows.length > 0 || vdivs;
  // the steps before it's put together: cut, drill, and the work that goes on the boards or the parts laid flat
  let step = W.pre;
  const S1 = ++step, S2 = ++step, SS = shelfStep ? ++step : 0, SB = noBack ? 0 : ++step, SL = s.base.type !== 'none' && !hung ? ++step : 0, SN = looseRows.length ? ++step : 0, SR = rails.length ? ++step : 0, ST = trays.length ? ++step : 0;
  // the last steps of one that hangs: the wall drilled and plugged (SW, with a floating shelf's batten screwed on), then it's hung (SH)
  const SEh = hung ? lastStep(step, drawers, doors, W.post, lidOn, slideN) : 0, SWh = SEh + 1, SHh = SEh + 2;
  // a lid's two steps, after the drawers' and the doors': hung on its piano hinge (SLD), then its stays (SLS)
  const SLD = lidOn ? step + (drawers ? 3 : 0) + (doors ? 2 : 0) + slideN + 1 : 0, SLS = lidOn ? SLD + 1 : 0;
  const legName = leg && leg.part ? `Legs, ${leg.part.maker} ${leg.part.ref}` : 'Legs, with their plates';
  board('A', 'Sides', t, sideH, sd, -(w / 2 - t / 2), baseH + sideH / 2, tb / 2, [-k, 0, 0], S1, holesOn('left'), 'side-l');
  board('A', 'Sides', t, sideH, sd, w / 2 - t / 2, baseH + sideH / 2, tb / 2, [k, 0, 0], S1, holesOn('right'), 'side-r');
  // the bottom, in pieces beside a desk's knee space (bottomBoards); one held by a side goes in with the sides, one between two boards that
  // stand on the floor with those
  const bottoms = bottomBoards(s, lay, t), bottomLs = bottoms.map(q => Math.round((q.x1 - q.x0) * 1e5)), bottomL = (i) => { const u = [...new Set(bottomLs)]; return u.length > 1 && u.indexOf(bottomLs[i]) ? `C${u.indexOf(bottomLs[i]) + 1}` : 'C'; }, boxed = (q) => /^side/.test(q.left) || /^side/.test(q.right);
  const knees = bottoms.length !== 1 || bottoms[0].right !== 'side-r' || bottoms[0].left !== 'side-l', bottomSaid = bottoms.map((q, i) => bottomL(i)).filter((x, i, a) => a.indexOf(x) === i).join(' and ');
  bottoms.forEach((q, i) => board(bottomL(i), 'Bottom', q.x1 - q.x0, t, sd, (q.x0 + q.x1) / 2, baseH + t / 2, tb / 2, boxed(q) ? [0, 0, 0] : [0, 0, k * 1.2], boxed(q) ? S1 : SS, holesOn('bottom').filter(o => o.at.x > q.x0 && o.at.x < q.x1), q.key));
  if (lidOn) {
    // the top in two: the strip at the back, glued and screwed down into the sides as a top is, and the lid in front of it, which only
    // lies on them (and on a closed top row's front); the design's holes in the top go through whichever they're in
    const tops = holesOn('top');
    board('B', 'Top strip', w, t, LID_STRIP, 0, h - t / 2, -d / 2 + LID_STRIP / 2, [0, k, 0], S2, tops.filter(x => x.at.z < lidZ), 'top');
    board('B2', 'Lid', w, t, d - LID_STRIP, 0, h - t / 2, lidZ + (d - LID_STRIP) / 2, [0, k, k * 0.5], SLD, tops.filter(x => x.at.z >= lidZ), 'lid');
  } else board('B', 'Top', w, t, d, 0, h - t / 2, 0, [0, k, 0], S2, holesOn('top'), 'top');
  // the hanging rail, between the sides, flush with their top and back edges; or a floating shelf's batten, screwed to the wall first
  const wallKey = hung && (hung.loose ? 'batten' : 'rail-wall'), railZ = -d / 2 + tb + t / 2, railMv = hung && hung.loose ? [0, 0, -k] : [0, k * 0.5, 0];
  if (hung) board('I', hung.loose ? 'Wall batten' : 'Hanging rail', hung.len, hung.h, t, 0, hung.y0 + hung.h / 2, railZ, railMv, hung.loose ? SWh : S1, [], wallKey);
  for (const dv of [...lay.dividers].reverse()) board(shelfL, 'Shelves', w - 2 * t, t, sdIn, 0, dv.y0 + t / 2, (tb + inBack) / 2, [0, 0, k * 1.2], SS, [], `shelf:${ids[dv.after]}`);
  // the shelves behind doors, fixed like the others, set back by a door's thickness and 5 mm so the doors close over them, where they
  // were dragged to (innerShelves) or evenly spaced
  // (in a split row, loose on pins, as much narrower than their column as the pins' maker says: put in once the box is together)
  const looseName = looseRows.some(r => r.fill === 'open' && !r.slid) ? 'Loose shelves' : 'Loose shelves behind the doors';
  for (const r of [...cells.filter(c => c.fill === 'door'), ...looseRows.filter(c => c.fill === 'open')]) { const gap = behindDoors(s, r, t); innerShelves(r, t).forEach((b, i) => r.n > 1
    ? board('S2', looseName, r.x1 - r.x0 - 2 * (pinPart ? pinPart.gap : 0.0005), t, sd - 0.01 - gap, (r.x0 + r.x1) / 2, r.y0 + b + t / 2, (tb + 0.01 - gap) / 2, [0, 0, k * 1.2], SN, [], `inner:${idOf(r)}:${i}`)
    : board('S', 'Shelves behind the doors', r.x1 - r.x0, t, sd - 0.01 - gap, (r.x0 + r.x1) / 2, r.y0 + b + t / 2, (tb + 0.01 - gap) / 2, [0, 0, k * 1.2], SS, [], `inner:${idOf(r)}:${i}`)); }
  // a closed row's front: a fixed board between the sides, flush with their front edges, standing on the board under the row, as high
  // as its opening; glued, and screwed through each side into its ends (W)
  for (const r of closedRows) board(fixedL, 'Closed fronts', r.x1 - r.x0, r.y1 - r.y0, t, (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, d / 2 - t / 2, [0, 0, k * 1.2], SS, [], `front:${idOf(r)}`);
  // a split row's boards between its columns (columnBoards), standing on the board under them and set back like the shelves (in the top
  // row of a piece that hangs, in front of its hanging rail; and clear of the doors that slide in front of it, columnIn)
  for (const b of cols) { const gap = columnIn(s, lay, b, t), bdp = sdIn - (hung && b.first === 0 ? t + 0.01 - inBack : 0) - gap;
    board(shelfL + '2', 'Boards between columns', t, b.y1 - b.y0, bdp, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, d / 2 - gap - bdp / 2, [0, 0, k * 1.2], SS, [], b.key); }
  // the back, with an 8 mm hole for each light's cable, just under the board above its row and near the right side
  const cables = leds ? ledRows.map(r => ({ cable: true, o: { on: 'back', dia: LED_HOLE }, at: { x: w / 2 - t - 0.03, y: r.y1 - 0.015, z: -d / 2, r: LED_HOLE / 2 } })) : [];
  // (in pieces: lettered by size, D, D2…, each with the holes that are in it, and a little apart from each other when they come off)
  const backSizes = [...new Set(backs.map(q => `${mm(q.x1 - q.x0)}|${mm(q.y1 - q.y0)}`))], backL = (q) => { const i = backSizes.indexOf(`${mm(q.x1 - q.x0)}|${mm(q.y1 - q.y0)}`); return i ? `D${i + 1}` : 'D'; };
  const backAt = (q) => { const mine = (a, b, lo, hi, first, mid, last) => (a <= lo + 1e-6 && b >= hi - 1e-6 ? '' : a <= lo + 1e-6 ? first : b >= hi - 1e-6 ? last : mid); return [mine(q.y0, q.y1, baseH, h - t, 'bottom', 'middle', 'top'), mine(q.x0, q.x1, -w / 2, w / 2, 'left', 'middle', 'right')].filter(Boolean).join(' '); };
  backs.forEach((q, i) => {
    const cx = (q.x0 + q.x1) / 2, cy = (q.y0 + q.y1) / 2, key = i ? `back:${i}` : 'back';
    const pc = board(backL(q), 'Back', q.x1 - q.x0, q.y1 - q.y0, tb, cx, cy, -d / 2 + tb / 2, joined ? [cx / w * k * 0.2, (cy - baseH - sideH / 2) / sideH * k * 0.2, -k] : [0, 0, -k], SB, [...holesOn('back'), ...cables].filter(x => backKey(x.at.x, x.at.y) === key), key);
    if (joined) pc.at = backAt(q);
  });
  // the legs, each its plate centred on a mark under the bottom, screwed with what comes with it (any maker's: where its screws go is
  // its own plate's)
  if (s.base.type === 'legs')
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      bought('L', legName, `${cm1(baseH)} high`, () => new THREE.CylinderGeometry(0.02, 0.015, baseH, 14), sx * (w / 2 - 0.05), baseH / 2, sz * (d / 2 - 0.05), [0, -k * 0.5, 0], SL);
      markAt(sx * (w / 2 - 0.05), baseH + 0.001, sz * (d / 2 - 0.05), 'A leg’s plate, centred here');
    }
  // the castors: the braked pair at the front, a wheel each, and its fork and plate; their plate's holes marked under the bottom, as
  // their maker's sheet spaces them (plateHoles, a square), for the screws that come with them
  if (cas)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const c = sz > 0 ? cas.braked : cas.plain, x = sx * (w / 2 - 0.06), z = sz * (d / 2 - 0.06), mv = [0, -k * 0.5, 0], [wheel, fork] = castorGeos(baseH, cas.wheel);
      bought('N', c ? `Castors, ${c.maker} ${c.ref}${c.brake || (sz > 0 && hwKit(c)) ? ', with a brake' : ''}` : 'Castors', `${cm1(baseH)} high`, wheel.geo, x, wheel.y, z, mv, SL);
      pieces.push({ letter: 'N', geo: fork.geo, mat: new THREE.Matrix4().makeTranslation(x, fork.y, z), move: new THREE.Vector3(...mv), step: SL });
      const q = c && hwNum(c.plateHoles);
      if (q) for (const qx of [-1, 1]) for (const qz of [-1, 1]) markAt(x + qx * q / 2, baseH + 0.001, z + qz * q / 2, `A castor’s screw (they come with it)${hwNum(c.holeDia) ? `, through its plate’s ${Math.round(c.holeDia * 10000) / 10} mm hole` : ''}`);
      else markAt(x, baseH + 0.001, z, 'A castor’s plate, centred here');
    }
  const pfz = d / 2 - 0.03 - t / 2, pbz = -d / 2 + t / 2;
  if (s.base.type === 'plinth') {                        // a frame under the bottom, its front 3 cm back so feet don't hit it
    board('P', 'Plinth, front and back', w, baseH, t, 0, baseH / 2, pfz, [0, -k * 0.5, 0], SL, [], 'plinth-f');
    board('P', 'Plinth, front and back', w, baseH, t, 0, baseH / 2, pbz, [0, -k * 0.5, 0], SL, [], 'plinth-b');
    for (const sx of [-1, 1]) board('P', 'Plinth, sides', t, baseH, d - 0.03 - 2 * t, sx * (w / 2 - t / 2), baseH / 2, -0.015, [0, -k * 0.5, 0], SL, [], sx < 0 ? 'plinth-l' : 'plinth-r');
  }
  // the box's screws (W): through each side into the bottom, down through the top into each side, through each side into each shelf,
  // and the plinth's: through its front and back into its sides, and down through the bottom into its front and back
  const sideSpots = screwSpots(sd), shelfSpots = screwSpots(sdIn), innerSpots = [...new Set(innerRows.map(r => screwSpots(sd - 0.01 - behindDoors(s, r, t)).length))].sort((a, b) => a - b).join(' or ');
  // (into a bottom beside a knee space too, through the board that stands there, from the knee space)
  for (const q of bottoms) for (const [key, sx] of [[q.left, -1], [q.right, 1]]) { const side = /^side/.test(key), us = side ? sideSpots : screwSpots(sdIn);
    for (const u of us) screw(SCREW_W, 'W', key, (sx < 0 ? q.x0 : q.x1) + sx * t, baseH + t / 2, d / 2 - u, [-sx, 0, 0], side ? S1 : SS, side ? [sx * k, 0, 0] : [0, 0, 0], side ? [sx * k, 0, 0] : [0, 0, k * 1.2], q.key); }
  const topSpots = lidOn ? screwSpots(LID_STRIP) : sideSpots;
  for (const sx of [-1, 1]) for (const u of topSpots) screw(SCREW_W, 'W', 'top', sx * (w / 2 - t / 2), h, lidOn ? -d / 2 + u : d / 2 - u, [0, -1, 0], S2, [0, k, 0], [0, k, 0], 'top');
  // the hanging rail's: through each side into its ends, and down through the top along it. A batten's: down through the top into it,
  // between the wall screws so they never meet, once the shelf is over it. Then what holds it to the wall: a plug and a screw at each
  // spot (wallSpots), the screw through a plain hole in the rail and the back (the clearance for its thread), its flat head on the rail
  // (a board between columns may stand in a screw's way: those go beside it, with room for the driver)
  const beside = (us, half, bs) => us.map(u => { const b = bs.find(v => u - half > v.x0 - DRIVER_ROOM && u - half < v.x1 + DRIVER_ROOM); return !b ? u : Math.round((half + (u - half < (b.x0 + b.x1) / 2 ? b.x0 - DRIVER_ROOM : b.x1 + DRIVER_ROOM)) * 10000) / 10000; });
  const wallAts = hung && pullW ? beside(wallSpots(hung.len, pullW.n), hung.len / 2, cols.filter(b => b.first === 0)) : [], railTop = !hung ? [] : hung.loose ? battenSpots(hung.len, wallAts) : screwSpots(hung.len, 0.25);
  if (hung) {
    if (!hung.loose) for (const [key, sx] of [['side-l', -1], ['side-r', 1]]) for (const u of screwSpots(hung.h)) screw(SCREW_W, 'W', key, sx * w / 2, hung.y0 + u, railZ, [-sx, 0, 0], S1, [sx * k, 0, 0], [sx * k, 0, 0], wallKey);
    for (const u of railTop) screw(SCREW_W, 'W', 'top', -hung.len / 2 + u, h, railZ, [0, -1, 0], hung.loose ? SHh : S2, hung.loose ? [0, 0, 0] : [0, k, 0], [0, k, 0], 'top');
    const S = hw && screwOf('screws70'), bore = hw && hwWoodHole(S.d), clear = bore ? bore.clear : S ? S.d : 0;
    for (const u of wallAts) {
      const x = -hung.len / 2 + u, y = hung.up, z = -d / 2 + tb + t;
      for (const [key, hz] of [[wallKey, z], [backKey(x, y), -d / 2 + tb]]) hole(byKey.get(key), x, y, hz - 1e-4, { dia: clear, kind: 'wall', screw: 'Y1', label: 'For a wall screw Y1' });
      pieces.push({ letter: 'Y1', geo: () => panScrewGeo(S.len, S.head, S.shaft, hw.screw.headH), mat: screwMat(x, y, z, [0, 0, -1]), move: new THREE.Vector3(0, 0, hung.loose ? -k * 0.7 : k * 1.2),
        all: new THREE.Vector3(...railMv), step: hung.loose ? SWh : SHh, group: wallKey, screw: true });
      row('Y1', 'Wall screws', S.name, 'bought');
      bought('Y2', 'Wall plugs', `${mmd(hw.plug.dia)} × ${mmd(hw.plug.len)} mm`, () => new THREE.CylinderGeometry(hw.plug.dia / 2, hw.plug.dia / 2, hw.plug.len, 12).rotateX(Math.PI / 2), x, y, -d / 2 - hw.plug.len / 2, [0, 0, -k * 1.4], SWh);
    }
  }
  for (const pc of pieces.filter(x => x.key && /^(shelf|inner):/.test(x.key) && x.letter !== 'S2')) {
    const y = pc.frame.c[1], front = pc.frame.c[2] + pc.frame.s[2] / 2, spots = pc.letter === 'S' ? screwSpots(pc.frame.s[2]) : shelfSpots;
    for (const [key, sx] of [['side-l', -1], ['side-r', 1]]) for (const u of spots) screw(SCREW_W, 'W', key, sx * w / 2, y, front - u, [-sx, 0, 0], SS, [0, 0, 0], [sx * k, 0, 0], pc.key);
  }
  // the closed fronts: through each side into each end, spaced up its height
  for (const pc of pieces.filter(x => x.key && /^front:/.test(x.key) && !/c\d+$/.test(x.key))) {
    const y0 = pc.frame.c[1] - pc.frame.s[1] / 2, z = pc.frame.c[2];
    for (const [key, sx] of [['side-l', -1], ['side-r', 1]]) for (const u of screwSpots(pc.frame.s[1])) screw(SCREW_W, 'W', key, sx * w / 2, y0 + u, z, [-sx, 0, 0], SS, [0, 0, 0], [sx * k, 0, 0], pc.key);
  }
  // what stands inside a split row, the boards between its columns and a closed column's front: screwed down through the board over it
  // into its top end, and at the bottom up through the bottom board, or, on a shelf (whose own boards underneath are in a driver's
  // way), on dowels between where the screws go. The dowels' holes are drilled with the others: both ends are on the drawings
  const stands = [...cols.map(b => ({ pc: byKey.get(b.key), first: b.first, last: b.last, floor: b.floor })), ...closedRows.filter(r => r.n > 1).map(r => ({ pc: byKey.get(`front:${idOf(r)}`), first: r.ri, last: r.ri }))];
  const standW = { down: 0, up: 0 }; let dowels = 0;
  for (const { pc, first, last, floor } of stands) {
    const f = pc.frame, x = f.thin === 'x', L = x ? f.s[2] : f.s[0], y1 = f.c[1] + f.s[1] / 2, y0 = f.c[1] - f.s[1] / 2, spots = screwSpots(L);
    const at = (u) => (x ? [f.c[0], f.c[2] + L / 2 - u] : [f.c[0] - L / 2 + u, f.c[2]]);
    const over = first === 0 ? 'top' : `shelf:${ids[first - 1]}`, under = last === lay.rows.length - 1 ? 'bottom' : `shelf:${ids[last]}`, shelfMv = [0, 0, k * 1.2];
    if (!(lidOn && first === 0)) for (const u of spots) { const [px, pz] = at(u); standW.down++; screw(SCREW_W, 'W', over, px, y1 + t, pz, [0, -1, 0], SS, first ? shelfMv : [0, 0, 0], first ? shelfMv : [0, k, 0], pc.key); }
    if (floor) continue;                                     // on the floor, screwed to the bottom beside it (above)
    const low = under === 'bottom' && (bottoms.find(q => f.c[0] > q.x0 && f.c[0] < q.x1) || {}).key;
    if (under === 'bottom') for (const u of spots) { const [px, pz] = at(u); standW.up++; screw(SCREW_W, 'W', low, px, y0 - t, pz, [0, 1, 0], SS, [0, 0, 0], [0, 0, 0], pc.key); }
    else if (dowel) {
      const dh = dowelHoles(dowel, t), sh = byKey.get(under);
      // (moved along when what stands under the shelf is screwed there)
      const clearD = (u) => { const [px, pz] = at(u), q = toPart(sh.frame, px, y0 + 1e-4, pz); return sh.holes.every(o => o.edge || Math.hypot(o.u - q.u, o.v - q.v) >= (o.dia + dh.dia) / 2 + COL_GAP); };
      const mids = spots.slice(1).map((b, i) => (spots[i] + b) / 2), two = mids.length > 1 ? mids : [L * 0.35, L * 0.65];
      for (let u of two) {
        for (const step of [0, 0.02, -0.02, 0.04, -0.04]) if (clearD(u + step) && u + step > 0.015 && u + step < L - 0.015) { u += step; break; }
        u = Math.round(u * 1000) / 1000;
        const [px, pz] = at(u), a = toPart(f, px, y0 - 1e-4, pz);
        hole(sh, px, y0 + 1e-4, pz, { dia: dh.dia, depth: dh.face, kind: 'dowel', screw: 'W2', label: `For a dowel W2 under ${pc.letter}` });
        pc.holes.push({ u: a.u, v: 0, dia: dh.dia, depth: dh.end, face: 'bottom edge', edge: 'bottom', kind: 'dowel', screw: 'W2', normal: [0, -1, 0], label: 'For a dowel W2' });
        pieces.push({ letter: 'W2', geo: () => new THREE.CylinderGeometry(dh.dia / 2, dh.dia / 2, dowel.len, 12), mat: new THREE.Matrix4().makeTranslation(px, y0 - dh.face + dowel.len / 2, pz),
          move: new THREE.Vector3(0, k * 0.12, k * 1.2), all: new THREE.Vector3(0, k * 0.06, k * 1.2), step: SS, group: pc.key, screw: true, peg: { axis: 1, way: -1, dia: dh.dia, len: dowel.len } });
        row('W2', 'Wooden dowels', `${mmd(dowel.dia)} × ${mmd(dowel.len)} mm`, 'bought'); dowels++;
      }
    }
  }
  const plinthSpots = s.base.type === 'plinth' ? screwSpots(baseH) : [], underSpots = s.base.type === 'plinth' ? beside(screwSpots(w - 2 * t, 0.25), w / 2 - t, cols.filter(b => b.last === lay.rows.length - 1)) : [];
  if (s.base.type === 'plinth') {
    for (const [key, z, dz] of [['plinth-f', pfz + t / 2, -1], ['plinth-b', pbz - t / 2, 1]]) {
      for (const sx of [-1, 1]) for (const u of plinthSpots) screw(SCREW_W, 'W', key, sx * (w / 2 - t / 2), u, z, [0, 0, dz], SL, [0, -k * 0.5, 0], [0, -k * 0.5, 0], key);
      for (const u of underSpots) screw(SCREW_W, 'W', 'bottom', -(w / 2 - t) + u, baseH + t, z + dz * t / 2, [0, -1, 0], SL, [0, 0, 0], [0, 0, 0], key);
    }
  }
  // the drawers, from the top down: the first of each height is shown being made, the others like it alike. Drawers of different
  // heights have their parts numbered by size, 1 the tallest's at the top
  let bw = 0, bd = 0, NL = 0, boxSpots = 0, bottomSpots = 0, frontScrews = 0;
  const sizes = [], drawerPulls = [], moves = [], atTop = [];      // atTop: the moves of what is in the top row
  // how far each drawer pulls out on its runners: the runner's length on full-extension ones, three quarters of it on the rollers; and
  // how it moves, from its runners (moveAt): springing out on push-to-open ones, easing shut over the end on soft-close ones
  const partial = !!run.rollers || !!(hr.part && hr.part.extension === 'partial');
  if (drawers) {
    NL = hr.len;
    // the drawer is as long as its runners (shorter on hidden ones, by their maker's sheet) and narrower than its opening by the
    // runners' gap each side
    bd = hr.box;
    const bz = d / 2 - t - bd / 2, lift = run.under ? 0.013 : 0;
    // drawers alike are the same height and, in split rows, the same width
    const alike = (a, b) => Math.abs(a.h - b.h) < 1e-6 && Math.abs((a.x1 - a.x0) - (b.x1 - b.x0)) < 1e-6;
    for (const r of drawerRows) if (!sizes.some(x => alike(x, r))) sizes.push(r);
    // how high the line of a runner's screws is, for a box standing at by, bh high (hwRunner's holes, along the maker's screw line)
    const railY = (by, bh) => (run.under ? by + 0.006 : run.rollers ? by + 0.011 : by + bh / 2);
    const lineAt = (by, bh) => (!RH ? 0 : RH.line.from === 'rail' ? railY(by, bh) - (hr.railH || (run.under ? 0.012 : run.rollers ? 0.03 : Math.min(0.045, bh - 0.01))) / 2 + RH.line.at : RH.line.from === 'side' ? by + RH.line.at : by + lift + RH.line.at);
    // a drawer in a column sits up to COL_LIFT higher, so its runners' screws miss those on the other face of the board between
    const liftOf = (r, by, bh) => {
      if (r.n === 1 || !RH) return 0;
      const tries = r.i % 2 ? [COL_LIFT, 0, COL_LIFT / 2] : [0, COL_LIFT, COL_LIFT / 2];
      return tries.find(v => [-1, 1].every(sx => { const key = wallOf(r, sx); return !/^div:/.test(key) || clearOf(key, RH.cabinet.map(p => [sx < 0 ? r.x0 : r.x1, lineAt(by + v, bh), d / 2 - (t + p - RH.before)]), SCREW_FIT.d); })) ?? tries[0];
    };
    const SD = step + 1, SR = step + 2, SF = step + 3;
    for (const r of drawerRows) {
      const oh = r.h, y0 = r.y0, si = sizes.findIndex(x => alike(x, r)), num = sizes.length > 1 ? String(si + 1) : '', id = idOf(r);
      const bh = oh - 0.04, by = y0 + 0.015 + liftOf(r, y0 + 0.015, bh), from = pieces.length, rep = drawerRows.indexOf(r) > drawerRows.findIndex(x => alike(x, r));
      // its column: cx its centre, cw its width (a row not split: the inside, cx 0); its knob or handle for a front that wide
      const cx = (r.x0 + r.x1) / 2, cw = r.x1 - r.x0, pull = pulls ? hwPull(s.pull, cw - 0.004, r.h) : rowPull;
      if (pulls) drawerPulls.push(pull);
      bw = cw - 2 * hr.gap;
      const fl = [-k * 0.3, 0, k * 1.1], fr = [k * 0.3, 0, k * 1.1];
      board('F' + num, 'Drawer sides', t, bh, bd, cx - (bw / 2 - t / 2), by + bh / 2, bz, fl, SD, [], `drawer:${id}:side-l`);
      board('F' + num, 'Drawer sides', t, bh, bd, cx + bw / 2 - t / 2, by + bh / 2, bz, fr, SD, [], `drawer:${id}:side-r`);
      // the front and back between the sides: on hidden runners they stand on the bottom, cut from the box's board and fixed
      // between the sides 13 mm up, so the runners fit under it; otherwise a thin bottom is pinned underneath
      const gh = bh - (run.under ? lift + t : 0), gy = by + bh - gh / 2, gz = [bz + bd / 2 - t / 2, bz - bd / 2 + t / 2];
      board('G' + num, 'Drawer fronts and backs', bw - 2 * t, gh, t, cx, gy, gz[0], [0, 0, k * 1.35], SD, [], `drawer:${id}:front`);
      board('G' + num, 'Drawer fronts and backs', bw - 2 * t, gh, t, cx, gy, gz[1], [0, 0, k * 0.85], SD, [], `drawer:${id}:back`);
      if (run.under) board('H' + num, 'Drawer bottoms', bw - 2 * t, t, bd, cx, by + lift + t / 2, bz, [0, -k * 0.25, k * 1.1], SD, [], `drawer:${id}:bottom`);
      else board('H' + num, 'Drawer bottoms', bw, tb, bd, cx, by - tb / 2, bz, [0, -k * 0.25, k * 1.1], SD, [], `drawer:${id}:bottom`);
      // its box's screws (W): through each side into the ends of its front and back, and on hidden runners into its bottom
      const gs = screwSpots(gh), hs = run.under ? screwSpots(bd) : [];
      boxSpots = gs.length; bottomSpots = hs.length;
      for (const [key, sx, mv] of [[`drawer:${id}:side-l`, -1, fl], [`drawer:${id}:side-r`, 1, fr]]) {
        for (const z of gz) for (const v of gs) screw(SCREW_W, 'W', key, cx + sx * bw / 2, gy - gh / 2 + v, z, [-sx, 0, 0], SD, mv, mv, key);
        for (const u of hs) screw(SCREW_W, 'W', key, cx + sx * bw / 2, by + lift + t / 2, bz + bd / 2 - u, [-sx, 0, 0], SD, mv, mv, key);
      }
      if (rep) for (const pc of pieces.slice(from)) pc.rep = true;
      // a runner each side, its front the fronts' thickness back from the box's front edge: in the gap beside the drawer (rollers
      // along its lower edge), or, hidden, under its bottom just inside its sides
      const [rw, rh, rx, ry] = run.under ? [0.022, 0.012, bw / 2 - t - 0.011, by + 0.006]
        : run.rollers ? [hr.gap, hr.railH || 0.03, bw / 2 + hr.gap / 2, by + 0.011] : [hr.gap, Math.min(hr.railH || 0.045, bh - 0.01), bw / 2 + hr.gap / 2, by + bh / 2];
      const rmv = (sx) => [sx * k * 0.45, 0, k * 0.9];
      for (const sx of [-1, 1])
        bought('M', hr.part ? `Runners, ${hr.part.maker} ${hr.ref}` : 'Runners', `${run.chip}, ${uLen(NL, 'in')}, one each side`, () => new THREE.BoxGeometry(rw, rh, NL), cx + sx * rx, ry, d / 2 - t - NL / 2, rmv(sx), SR);
      // the runners' screws where their maker's sheet puts them (hwRunner's holes), along their screw line: the drawer part's into the
      // drawer's sides, measured from the box's front; on hidden runners, the locking devices' into the bottom's underside, near its
      // front corners (they go with the drawer). The box part's go in below, once the drawer's move is set
      const ly = lineAt(by, bh);
      if (RH && RH.drawer) for (const sx of [-1, 1]) for (const p of RH.drawer)
        fit(SCREW_FIT, cx + sx * (bw / 2 + 0.002), ly, d / 2 - t - p, [-sx, 0, 0], SR, rmv(sx), 'For a runner’s screw', `drawer:${id}:side-${sx < 0 ? 'l' : 'r'}`);
      if (run.under && hr.lock) for (const sx of [-1, 1]) for (const a of hr.lock.screws)
        fit(SCREW_LOCK, cx + sx * (bw / 2 - t - a), by + lift - 0.002, d / 2 - t - hr.lock.back, [0, 1, 0], SR, [sx * k * 0.3, -k * 0.3, k * 0.9], 'For a locking device’s screw', `drawer:${id}:bottom`);
      const E = board('E' + num, 'Drawer fronts', cw - 0.004, oh - 0.004, t, cx, y0 + oh / 2, d / 2 - t / 2, [0, 0, k * 1.6], SF, [], `drawer:${id}:face`);
      // where its knob or handle goes, and the holes its screws are reached through: they go into the front from its back, and the box's
      // own front lies flat behind it, so the heads and the screwdriver go through that (a low drawer on hidden runners has its box's
      // front high up: its knob or handle goes where that is)
      const zIn = gz[0] - t / 2, reach = pulls ? hwReach((pull.part && pull.part.screw) || 'M4') : 0, room = Math.max(0, gh / 2 - reach / 2 - COL_GAP);
      const py = Math.max(gy - room, Math.min(gy + room, handle ? y0 + oh - handleDrop(oh) : y0 + oh / 2)), ats = !pulls ? [] : handle ? [-1, 1].map(sx => cx + sx * pull.centres / 2) : [cx];
      for (const x of ats) hole(byKey.get(`drawer:${id}:front`), x, py, zIn, { dia: reach, kind: 'reach', label: `For the head of the ${handle ? 'handle' : 'knob'}’s screw` });
      // the front (Z): from inside the drawer through its box's front, near its four corners, further in than the box's own screws reach
      // into its ends and clear of those holes
      const wide = clearHole(Z).sink, e = Math.min(0.03, gh / 4), half = bw / 2 - t, from1 = Math.max(0.03, SCREW_W.len - t + wide / 2 + 0.002), tries = [];
      for (let q = from1; q <= half - 0.01; q += 0.005) tries.push(q);
      const ex = tries.find(q => ats.every(x => [-1, 1].every(sx => [-1, 1].every(sy => Math.hypot(cx + sx * (half - q) - x, gy + sy * (gh / 2 - e) - py) >= (reach + wide) / 2 + COL_GAP)))) ?? Math.min(from1, half / 2);
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) screw(Z, ZF, `drawer:${id}:front`, cx + sx * (half - ex), gy + sy * (gh / 2 - e), zIn, [0, 0, 1], SF, [0, 0, 0], [0, 0, k * 1.35], `drawer:${id}:face`);
      frontScrews = 4;
      if (pulls && !handle) {
        bought('K', pull.part ? `Knobs, ${pull.part.maker} ${pull.part.ref}` : 'Knobs', pull.part ? `${uMm(pull.dia)} across` : 'any',
          () => new THREE.CylinderGeometry(pull.dia / 2, pull.dia / 2, pull.proj, 16).rotateX(Math.PI / 2), cx, py, d / 2 + pull.proj / 2, [0, 0, k * 2], SF);
        hole(E, cx, py, d / 2, { dia: pullHole(pull), kind: 'pull', label: 'For the knob’s screw' });
      }
      if (handle) {
        bought('K', pull.part ? `Handles, ${pull.part.maker} ${pull.part.ref}` : 'Handles', `${uMm(pull.centres)} between holes`,
          () => handleGeo(pull.centres, pull.proj), cx, py, d / 2, [0, 0, k * 2], SF);
        for (const x of ats) hole(E, x, py, d / 2, { dia: pullHole(pull), kind: 'pull', label: 'For the handle’s screw' });
      }
      // the drawer's move, and which of its parts go with it, so the guide can open it: the box, front and knob slide out together
      // (act); the runners' box parts (M) stay, and the guide draws their moving rails with the drawer (rail)
      const di = drawerRows.indexOf(r), mi = moves.push({ kind: 'slide', name: r.n > 1 ? cellName(r, lay.rows.length, 'drawer') : drawerName(di, n), motion: run.push ? 'push' : run.soft ? 'soft' : 'plain',
        dist: NL * (partial ? 0.75 : 1), partial, under: !!run.under }) - 1;
      if (r.y1 > lay.rows[0].y1 - 1e-6) atTop.push(mi);
      for (const pc of pieces.slice(from)) if (pc.letter === 'M') pc.rail = mi; else pc.act = mi;
      // the runners' box parts' screws, into the box's sides from inside, from its front edge: the inset front's thickness further back
      // than the sheet's (it measures for a front laid on), less how far in front of each point the wood screw goes
      if (RH) for (const sx of [-1, 1]) for (const p of RH.cabinet)
        fit(SCREW_FIT, sx < 0 ? r.x0 + 0.002 : r.x1 - 0.002, ly, d / 2 - (t + p - RH.before), [sx, 0, 0], SR, rmv(sx), 'For a runner’s screw', wallOf(r, sx), { group: `drawer:${id}:runner` });
    }
  }
  // the doors, from the top down, inset in their rows (doorLeaves), each its own move so the guide can open it the way it opens:
  // - to the side on concealed hinges (hwHinge): the leaf with its hinges' cups and pull turns about its hinges' line (swing); the
  //   hinges' plates stay on the side;
  // - down (a flap, hwFlap): it hangs along its bottom edge on the same hinges, their plates on the board below, and turns about that
  //   edge to level, held by its stays (X) on the sides;
  // - fold (a folding door, hwFold): its first leaf hangs on the side's concealed hinges, which carry both leaves, and turns like a
  //   door; its second (leaf 1), joined to it by the centre hinges (V: a cup in each leaf), turns back the other way as it goes
  //   (movePose), its pull or latch by its free edge.
  // A door hung on the board between two columns opens only to DOOR_BESIDE when the column beside it has doors or drawers: past
  // square it leans over that column's front, into the door or drawer coming out of it, so two doors hung on the same board would
  // pass through each other (doorBeside).
  // Doors of different sizes are numbered by size, 1 the first from the top
  const hk = HINGES[s.hinges] || HINGES.soft, hg = doors ? hwHinge(s) : null, dpulls = doors && !hk.push && s.pull !== 'none', dhandle = dpulls && s.pull === 'handle';
  const fh = doorRows.some(r => r.opens === 'down') ? hwFlap() : null, fo = doorRows.some(r => r.opens === 'fold') ? hwFold() : null;
  const bore = hg && hg.part && Array.isArray(hg.part.boring) ? hg.part.boring : null;
  const cupDeep = (part) => (part && hwNum(part.cupDepth)) || null;
  const SQ = step + (drawers ? 3 : 0) + 1, SH = SQ + 1, dsizes = [], pullBuys = [];
  // hingeLeaves: leaves on the hinges (side doors, folding doors' first leaves, flaps); flapLeaves: the flaps
  let hingeN = 0, leafN = 0, pullN = 0, hingeMost = 0, foldN = 0, stayN = 0, hingeLeaves = 0, flapLeaves = 0, dpull = null;
  // what goes on the fronts, counted for Shopping: knobs alike are one line, handles one a size
  const addPull = (pl, isHandle, count) => {
    const same = pullBuys.find(x => x.handle === isHandle && x.part === pl.part && (!isHandle || Math.abs(x.centres - pl.centres) < 1e-6));
    if (same) same.count += count; else pullBuys.push({ part: pl.part, handle: isHandle, centres: pl.centres, count });
  };
  for (const pl of drawerPulls) addPull(pl, handle, 1);
  // a hinge's cup: its edge b in from the leaf's edge (4 mm unless the hinge's sheet says)
  const motion = hk.push ? 'push' : hk.soft ? 'soft' : 'plain', cupAt = (edge, inward, cup, b = 0.004) => edge + inward * (b + cup / 2);
  const foldB = fo && fo.part && Array.isArray(fo.part.boring) && hwNum(fo.part.boring[0]) !== null ? fo.part.boring[0] : 0.004;
  const disc = (dia) => () => new THREE.CylinderGeometry(dia / 2, dia / 2, 0.004, 20).rotateX(Math.PI / 2);
  const plateMarks = [];                                 // where the hinges' plates, the stays and the latches go: marked on their boards
  // where they're screwed, from their makers' sheets (null where a sheet doesn't say): a hinge's two screws beside its cup (hsc: how
  // far apart, how far from the cup's centre away from the edge), the centre hinges' (fsc), the plates' two holes (phl: how far apart,
  // the line from the carcass's front edge) and a push latch's holes from the carcass's front edge, behind its gap (lh, lgap)
  const two = (a) => (Array.isArray(a) && a.length === 2 && a.every(v => hwNum(v) !== null) ? a : null);
  const hsc = hg && hg.part ? two(hg.part.screws) : null, phl = hg && hg.part ? two(hg.part.plateHoles) : null, fsc = fo && fo.part ? two(fo.part.screws) : null;
  const lh = hg && hg.latch && Array.isArray(hg.latch.holes) && hg.latch.holes.length && hg.latch.holes.every(v => hwNum(v) !== null) ? hg.latch.holes : null;
  const lgap = (hg && hg.latch && hwNum(hg.latch.gap)) || 0, plateFits = [];      // plateFits: the plates' screws, put in once their door's move is set
  doorRows.forEach((r, ri) => {
    const ls = doorLeaves(s, r, t), opens = ls[0].opens, id = idOf(r);
    // the doors of the row: each side-hung leaf, the flap, or each folding door's two leaves (its first, then its second)
    const groups = opens === 'fold' ? [0, 1].slice(0, ls.length / 2).map(j => [ls[2 * j], ls[2 * j + 1]].sort((a, b) => a.fold - b.fold)) : ls.map(lf => [lf]);
    const leafPc = new Map();
    for (const grp of groups) {
      const lf0 = grp[0], L = lf0.side === 'left', dir = L ? -1 : 1, pair = opens === 'fold' ? groups.length > 1 : ls.length > 1;
      const noun = opens === 'down' ? 'flap' : opens === 'fold' ? 'folding door' : 'door';
      const name = r.n > 1 ? cellName(r, lay.rows.length, pair ? `${lf0.side} door` : noun) : doorName(allDoors.indexOf(r), allDoors.length, lf0.side, pair, noun);
      const mv = opens === 'down' ? [0, -k * 0.2, k * 1.6] : [dir * k * 0.3, 0, k * 1.6];
      const mi = moves.push(opens === 'down' ? { kind: 'flap', name, motion, angle: 90, y: lf0.y0, z: d / 2 }
        : opens === 'fold' ? { kind: 'fold', name, motion, angle: 88, x: L ? lf0.x0 : lf0.x1, z: d / 2, dir, jx: L ? (lf0.x1 + grp[1].x0) / 2 : (lf0.x0 + grp[1].x1) / 2, jz: d / 2 - t }
        : { kind: 'swing', name, motion, angle: doorBeside(cells, r, L) ? Math.min(hg.angle, DOOR_BESIDE) : hg.angle, x: L ? lf0.x0 : lf0.x1, z: d / 2, dir }) - 1;
      if (r.y1 > lay.rows[0].y1 - 1e-6) atTop.push(mi);
      const plates = [];
      for (const lf of grp) {
        let si = dsizes.findIndex(x => Math.abs(x.w - lf.w) < 1e-6 && Math.abs(x.h - lf.h) < 1e-6);
        if (si < 0) si = dsizes.push({ w: lf.w, h: lf.h }) - 1;
        leafN++;
        const kg = doorKg(lf, t, main ? main.board.material : 'pine'), at = pieces.length, free = L ? lf.x1 - 0.04 : lf.x0 + 0.04, back = d / 2 - t;
        const Q = board('Q', opens === 'down' ? 'Flaps' : opens === 'fold' ? 'Folding doors, two leaves each' : 'Doors', lf.w, lf.h, t, (lf.x0 + lf.x1) / 2, (lf.y0 + lf.y1) / 2, d / 2 - t / 2, mv, SQ, [], `door:${id}:${ls.indexOf(lf)}`);
        Q.size = si; leafPc.set(lf, Q);
        const cup = (pc, x, y, part, dia, label) => hole(pc, x, y, back, { dia, depth: cupDeep(part) || 0.0125, kind: 'cup', label });
        if (opens === 'down') {
          // the flap's hinges along its bottom edge (as many as a door as high as it is wide), their cups in its back and their plates on
          // the board below, as far back as a door's; the stays on the sides, inside, low by the hinges, as their sheet places them
          const count = hingeCount(lf.w, kg) || 2, ns = flapStays(fh, flapLoad(lf.h, kg), lf.w) || 2;
          hingeN += count; hingeMost = Math.max(hingeMost, count); hingeLeaves++; flapLeaves++; stayN += ns;
          for (const x of hingeYs({ y0: lf.x0, y1: lf.x1, h: lf.w }, count)) {
            const cy = cupAt(lf.y0, 1, hg.cup), pz = phl ? d / 2 - phl[1] : d / 2 - t - 0.035;
            bought('R', hg.part ? `Hinges, ${hg.part.maker} ${hg.part.ref}` : 'Hinges', `${hk.chip}, opening ${hg.angle}°, with their plates`, disc(hg.cup), x, cy, d / 2 - t - 0.002, mv, SQ);
            cup(Q, x, cy, hg.part, hg.cup, 'For a hinge’s cup');
            if (hsc) for (const q of [-1, 1]) fit(SCREW_FIT, x + q * hsc[0] / 2, cy + hsc[1], back - 0.002, [0, 0, 1], SQ, mv, 'For a hinge’s screw', Q.key);
            plates.push({ letter: 'R', geo: () => new THREE.BoxGeometry(0.04, 0.012, phl ? 0.026 : 0.05), mat: new THREE.Matrix4().makeTranslation(x, r.y0 + 0.006, pz),
              move: new THREE.Vector3(0, k, 0), step: SQ, role: 'hinge', group: `door:${id}:plate` });     // apart: up off the board it's screwed to
            if (phl) for (const q of [-1, 1]) plateFits.push([x + q * phl[0] / 2, r.y0 + 0.003, pz, [0, -1, 0], [0, k, 0], null, `door:${id}:plate`]);
            else plateMarks.push([x, r.y0 - 0.001, pz, 'A hinge’s plate']);
          }
          for (let q = 0; q < ns; q++) {
            const sx = ns === 1 || q ? 1 : -1;
            plates.push({ letter: 'X', geo: () => new THREE.BoxGeometry(0.013, 0.03, 0.15), mat: new THREE.Matrix4().makeTranslation(sx * (w / 2 - t - 0.0065), lf.y0 + 0.107, d / 2 - t - 0.1),
              move: new THREE.Vector3(sx * k, 0, 0), step: SH, role: 'stay' });
            row('X', fh.stay ? `Flap stays, ${fh.stay.maker} ${fh.stay.ref}` : 'Flap stays', 'inside the sides, by the flap’s hinges', 'bought');
            plateMarks.push([sx * (w / 2 - t + 0.001), lf.y0 + 0.107, d / 2 - t - 0.1, 'A stay, as its template shows']);
          }
        } else if (!lf.fold) {
          // a leaf hung on the side: its hinges' cups in its back, 4 mm from the hinged edge, the plates on the side behind it; a
          // folding door's first leaf carries its second too
          const count = hingeCount(lf.h, kg * (opens === 'fold' ? 2 : 1)) || 2, hx = L ? lf.x0 : lf.x1;
          hingeN += count; hingeMost = Math.max(hingeMost, count); hingeLeaves++;
          // on a board between columns, their plates' screws clear of the ones on its other face: half a plate's holes up or down
          const wall = wallOf(r, dir), ys = hingeYs(lf, count), plateAt = (y) => [-1, 1].map(q => [L ? r.x0 - 1e-4 : r.x1 + 1e-4, y + q * phl[0] / 2, d / 2 - phl[1]]);
          const shelfYs = r.shelves ? innerShelves(r, t).map(b => r.y0 + b + t / 2) : [];      // nor where a shelf runs into the plate
          const off = !phl || !/^div:/.test(wall) ? 0 : [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2].map(q => q * phl[0]).find(q => ys.every(y => clearOf(wall, plateAt(y + q), SCREW_FIT.d) && shelfYs.every(v => Math.abs(y + q - v) > t / 2 + 0.022))) || 0;
          for (const y of ys.map(v => v + off)) {
            const cx = cupAt(hx, -dir, hg.cup), pz = phl ? d / 2 - phl[1] : d / 2 - t - 0.035;
            bought('R', hg.part ? `Hinges, ${hg.part.maker} ${hg.part.ref}` : 'Hinges', `${hk.chip}, opening ${hg.angle}°, with their plates`, disc(hg.cup), cx, y, d / 2 - t - 0.002, mv, SQ);
            cup(Q, cx, y, hg.part, hg.cup, 'For a hinge’s cup');
            if (hsc) for (const q of [-1, 1]) fit(SCREW_FIT, cx - dir * hsc[1], y + q * hsc[0] / 2, back - 0.002, [0, 0, 1], SQ, mv, 'For a hinge’s screw', Q.key);
            plates.push({ letter: 'R', geo: () => new THREE.BoxGeometry(0.012, 0.04, phl ? 0.026 : 0.05), mat: new THREE.Matrix4().makeTranslation(L ? r.x0 + 0.006 : r.x1 - 0.006, y, pz),
              move: new THREE.Vector3(-dir * k, 0, 0), step: SQ, role: 'hinge', group: `door:${id}:plate` });     // apart: in off the side it's screwed to
            if (phl) for (const q of [-1, 1]) plateFits.push([L ? r.x0 + 0.003 : r.x1 - 0.003, y + q * phl[0] / 2, pz, [dir, 0, 0], [-dir * k, 0, 0], wallOf(r, dir), `door:${id}:plate`]);
            else plateMarks.push([L ? r.x0 - 0.001 : r.x1 + 0.001, y, pz, 'A hinge’s plate']);
          }
        } else {
          // the second leaf of a folding door, on as many centre hinges as its own weight needs: each a cup in its back by the joint and
          // one in the first leaf's back facing it (counted once)
          const count = hingeCount(lf.h, kg) || 2, jx = L ? lf.x0 : lf.x1, ax = L ? grp[0].x1 : grp[0].x0;
          foldN += count;
          for (const y of hingeYs(lf, count)) {
            const c1 = cupAt(jx, -dir, fo.cup, foldB), c0 = cupAt(ax, dir, fo.cup, foldB), first = leafPc.get(grp[0]);
            bought('V', fo.part ? `Centre hinges, ${fo.part.maker} ${fo.part.ref}` : 'Centre hinges', `joining the leaves, folding ${fo.angle}°`, disc(fo.cup), c1, y, d / 2 - t - 0.002, mv, SQ);
            pieces[pieces.length - 1].leaf = 1;
            pieces.push({ letter: 'V', geo: disc(fo.cup), mat: new THREE.Matrix4().makeTranslation(c0, y, d / 2 - t - 0.002),
              move: new THREE.Vector3(...mv), step: SQ, act: mi, leaf: 0 });
            cup(Q, c1, y, fo.part, fo.cup, 'For a centre hinge’s cup');
            cup(first, c0, y, fo.part, fo.cup, 'For a centre hinge’s cup');
            // its screws beside each cup, away from the edges that meet: the first leaf's go with that leaf
            if (fsc) for (const q of [-1, 1]) {
              fit(SCREW_FIT, c1 - dir * fsc[1], y + q * fsc[0] / 2, back - 0.002, [0, 0, 1], SQ, mv, 'For a centre hinge’s screw', Q.key);
              fit(SCREW_FIT, c0 + dir * fsc[1], y + q * fsc[0] / 2, back - 0.002, [0, 0, 1], SQ, mv, 'For a centre hinge’s screw', first.key, { act: mi, leaf: 0 });
            }
          }
        }
        // its pull or latch: by a door's free edge, at a flap's top; push to open: a latch under the board above that it rests on
        if (lf.pull) {
          pullN++;
          const fx = opens === 'down' ? 0 : free;
          if (hk.push) {
            // its holes as its sheet gives them from the carcass's front edge, which here is the shut door's back and the gap it asks for
            const lz = d / 2 - t - lgap, lmid = lh ? lz - (lh[0] + lh[lh.length - 1]) / 2 : d / 2 - t - 0.027;
            bought('T', hg.latch ? `Push latches, ${hg.latch.maker} ${hg.latch.ref}` : 'Push latches', opens === 'down' ? 'one a flap' : 'one a door',
              () => new THREE.CylinderGeometry(0.006, 0.006, 0.05, 12).rotateX(Math.PI / 2), fx, lf.y1 - 0.008, lmid, [0, k * 0.5, k * 0.6], SH);
            if (lh) for (const p of lh) plateMarks.push([fx, r.y1 + 0.001, lz - p, 'A push latch’s hole, from its sheet (its screws come with it)']);
            else plateMarks.push([fx, r.y1 + 0.001, d / 2 - t - 0.027, 'A push latch']);
          } else if (dpulls) {
            const across = opens === 'down', pl = dhandle ? hwPull('handle', across ? lf.w : lf.h) : hwPull('knob', lf.w);
            dpull = dpull || pl;
            addPull(pl, dhandle, 1);
            if (dhandle) {
              const hx = across ? 0 : L ? lf.x1 - 0.035 : lf.x0 + 0.035, hy = across ? lf.y1 - HANDLE_DROP : lf.y1 - 0.04 - pl.centres / 2;
              bought('K', pl.part ? `Handles, ${pl.part.maker} ${pl.part.ref}` : 'Handles', `${uMm(pl.centres)} between holes`,
                () => (across ? handleGeo(pl.centres, pl.proj) : handleGeo(pl.centres, pl.proj).rotateZ(Math.PI / 2)), hx, hy, d / 2, [mv[0], 0, k * 2], SH);
              for (const q of [-1, 1]) hole(Q, hx + (across ? q * pl.centres / 2 : 0), hy + (across ? 0 : q * pl.centres / 2), d / 2, { dia: pullHole(pl), kind: 'pull', label: 'For the handle’s screw' });
            } else {
              const ky = across ? lf.y1 - 0.04 : lf.y1 - Math.min(lf.h / 3, 0.07);
              bought('K', pl.part ? `Knobs, ${pl.part.maker} ${pl.part.ref}` : 'Knobs', pl.part ? `${uMm(pl.dia)} across` : 'any',
                () => new THREE.CylinderGeometry(pl.dia / 2, pl.dia / 2, pl.proj, 16).rotateX(Math.PI / 2), fx, ky, d / 2 + pl.proj / 2, [mv[0], 0, k * 2], SH);
              hole(Q, fx, ky, d / 2, { dia: pullHole(pl), kind: 'pull', label: 'For the knob’s screw' });
            }
          }
        }
        // what's on this leaf moves with it (its leaf of a folding door); the latch stays
        for (const pc of pieces.slice(at)) if (pc.letter !== 'T' && pc.act === undefined) { pc.act = mi; pc.leaf = lf.fold || 0; }
      }
      pieces.push(...plates);
      // the plates' screws, two a plate on the holes its sheet gives: into the side (a flap's into the board below), where they stay
      for (const [x, y, z, dr, pmv, key, group] of plateFits.splice(0)) fit(SCREW_FIT, x, y, z, dr, SQ, pmv, 'For a hinge plate’s screw', key, { group });
    }
  });
  // the sliding doors (slideParts), after the ones on hinges
  const slideAt = step + (drawers ? 3 : 0) + (doors ? 2 : 0);
  if (slides) slideParts({ s, t, d, k, slideRows, allDoors, idOf, step: slideAt, moves, atTop, pieces, board, bought, hole, markAt, sized: (lf) => { const i = dsizes.findIndex(x => Math.abs(x.w - lf.w) < 1e-6 && Math.abs(x.h - lf.h) < 1e-6); return i < 0 ? dsizes.push({ w: lf.w, h: lf.h }) - 1 : i; } });
  for (const [x, y, z, label] of plateMarks) markAt(x, y, z, label);
  // the hanging rails, across their column under the board above (RAIL_DROP), in the middle of what's inside: the library's rail cut to
  // go between its two supports (hwRail), each support's two screws one over the other as its drawing has them. Where what's on the
  // other face of a board between columns is screwed in the same place, the rail goes a little further back or forward
  const railLens = [];
  for (const c of rails) {
    const sp = c.x1 - c.x0, R = hwRail(sp), y = c.y1 - RAIL_DROP, z0 = (tb - doorDeep(s, c, t)) / 2;
    if (!R) { bought('K2', 'Hanging rails', uLen(sp, 'cut'), () => railGeo(sp), (c.x0 + c.x1) / 2, y, z0, [0, 0, k * 1.2], SR); pieces[pieces.length - 1].bar = true; continue; }
    const e = R.end, at = (z, sx) => [-1, 1].map(q => [sx < 0 ? c.x0 : c.x1, y + q * e.holeStep / 2, z]);
    const z = z0 + ([0, 1, -1, 2, -2, 3, -3, 4, -4].map(q => q * 0.012).find(o => [-1, 1].every(sx => clearOf(wallOf(c, sx), at(z0 + o, sx), SCREW_FIT.d))) || 0);
    bought('K2', `Hanging rails, ${R.part.maker} ${R.part.ref}`, uLen(R.len, 'cut'), () => railGeo(R.len), (c.x0 + c.x1) / 2, y, z, [0, 0, k * 1.2], SR);
    pieces[pieces.length - 1].bar = true; railLens.push(R.len);
    for (const sx of [-1, 1]) {
      bought('K3', `Hanging rail supports, ${R.part.maker}`, 'come with the rails', () => new THREE.BoxGeometry(e.plate, e.h, e.w), (sx < 0 ? c.x0 : c.x1) - sx * e.plate / 2, y, z, [0, 0, k * 1.2], SR);
      pieces[pieces.length - 1].bar = true;
      for (const [x, yy, zz] of at(z, sx)) fit(SCREW_FIT, x - sx * e.plate, yy, zz, [sx, 0, 0], SR, [0, 0, k * 1.2], 'For a hanging rail support’s screw', wallOf(c, sx));
    }
  }
  // the keyboard trays: their slides hang from the board above on two brackets each, as low as they go, and the tray is screwed between
  // the slides' moving rails, every screw where the maker's drawing puts it (hwTray)
  for (const { c, T } of trays) {
    const { H } = T, p = H.part, b = p.bracket, mv = [0, -k * 0.25, k * 1.2], key = `tray:${idOf(c)}`, over = c.ri ? `shelf:${ids[c.ri - 1]}` : 'top', low = c.y1 - p.drop[1];
    const mi = moves.push({ kind: 'slide', name: trays.length > 1 ? cellName(c, lay.rows.length, 'keyboard tray') : 'The keyboard tray', motion: 'plain', dist: H.travel, partial: true }) - 1;
    board('O', 'Keyboard tray', T.w, t, T.len, T.x, T.y, T.z0 - T.len / 2, mv, ST, [], key);
    byKey.get(key).act = mi;
    for (const sx of [-1, 1]) {
      const e = T.x + sx * T.w / 2, out = e + sx * (p.play + p.gap + b.deep), edge = sx < 0 ? 'left' : 'right', smv = [0, -k * 0.12, k * 0.6];
      bought('M2', `Keyboard tray slides, ${p.maker} ${H.ref}`, `${uLen(H.len, 'in')}, a pair a tray`, () => new THREE.BoxGeometry(p.gap, p.railH, H.len), e + sx * (p.play + p.gap / 2), low + p.railH / 2, T.z0 - H.len / 2, smv, ST);
      pieces[pieces.length - 1].rail = mi;
      for (const m of [0, 2]) { const z = T.z0 - (H.top[m] + H.top[m + 1]) / 2;
        for (const [size, x, y] of [[[b.t, p.drop[1] - p.railH / 2, b.w], out - sx * b.t / 2, c.y1 - (p.drop[1] - p.railH / 2) / 2], [[b.arm, b.t, b.w], out - sx * b.arm / 2, c.y1 - b.t / 2]])
          pieces.push({ letter: 'M2', geo: () => new THREE.BoxGeometry(...size), mat: new THREE.Matrix4().makeTranslation(x, y, z), move: new THREE.Vector3(...smv), step: ST }); }
      for (const v of H.top) fit(SCREW_FIT, out - sx * (b.arm - b.in), c.y1 - b.t, T.z0 - v, [0, 1, 0], ST, smv, 'For a tray slide’s bracket’s screw', over);
      for (const v of H.tray) fit(SCREW_FIT, e + sx * 0.002, T.y, T.z0 - v, [-sx, 0, 0], ST, mv, 'For a tray slide’s screw', key, { edge, act: mi });
    }
  }
  // the pins a split row's loose shelves lie on, two at each end: their holes level under the shelf, 5 cm in from its front and back,
  // or a little further in where the board between columns is drilled from its other face
  let pins2 = 0;
  if (pinPart) for (const r of looseRows) innerShelves(r, t).forEach((b, i) => {
    const sh = byKey.get(`inner:${idOf(r)}:${i}`), y = r.y0 + b - pinPart.down, zf = sh.frame.c[2] + sh.frame.s[2] / 2, zb = sh.frame.c[2] - sh.frame.s[2] / 2;
    for (const sx of [-1, 1]) { const key = wallOf(r, sx), xw = sx < 0 ? r.x0 : r.x1;
      const more = [0, 0.012, 0.024, 0.036].find(m => clearOf(key, [[xw - sx * -1e-4, y, zf - 0.05 - m], [xw - sx * -1e-4, y, zb + 0.05 + m]], pinPart.dia)) || 0;
      for (const z of [zf - 0.05 - more, zb + 0.05 + more]) {
        hole(byKey.get(key), xw - sx * 1e-4, y, z, { dia: pinPart.dia, depth: pinPart.deep, kind: 'pin', screw: 'S3', label: 'For a shelf pin S3' });
        pieces.push({ letter: 'S3', geo: () => new THREE.CylinderGeometry(pinPart.dia / 2, pinPart.dia / 2, 2 * pinPart.deep, 12).rotateZ(Math.PI / 2), mat: new THREE.Matrix4().makeTranslation(xw, y, z),
          move: new THREE.Vector3(-sx * k * 0.12, 0, k * 0.6), step: SN, group: sh.key, screw: true, peg: { axis: 0, way: sx, dia: pinPart.dia, len: 2 * pinPart.deep } });
        row('S3', `Shelf pins, ${pinPart.maker} ${pinPart.ref}`, `${mmd(pinPart.dia)} mm`, 'bought'); pins2++;
      }
    }
  });
  // doors of different sizes: numbered, 1 the first from the top
  if (dsizes.length > 1) for (const pc of pieces) if (pc.letter === 'Q') pc.letter = 'Q' + (pc.size + 1);
  // the lid (lidOn): hinged to the strip's front edge by the piano hinge on top, cut to the lid's width, a leaf screwed to each on the
  // hinge's own holes (its pitch, centred on the length it's cut to); held up by its stays (lidStays: one on the right, or one a side),
  // each a bracket inside the side and one under the lid where the stay's drawing puts them from the hinge line, with the screws that
  // come with it; its knob or handle on top, by its front edge. It turns up and back about the hinge line (movePose), and what's on it
  // goes with it. Lettered after the doors' hinges and the flaps' stays when there are some (R2, X2)
  const pianoL = doors ? 'R2' : 'R', lidStayL = fh ? 'X2' : 'X', ZP = lidOn ? zOf(SCREW_PIANO) : null;
  let lidStayN = 0, lidHinge = null;
  if (lidOn) {
    const lid = byKey.get('lid'), lk = lidOf(s, t, mat), lmv = [0, k, k * 0.5];
    const mi = moves.push({ kind: 'lid', name: 'The lid', motion: 'plain', angle: lidHw.angle, y: h, z: lidZ }) - 1;
    lid.act = mi;
    const pw = lidHw.pianoW, leaf = 0.0015, L = w, nh = Math.max(2, Math.floor(L / lidHw.pitch + 1e-9)), e = (L - (nh - 1) * lidHw.pitch) / 2;
    lidHinge = { len: L, n: nh, end: e };
    bought(pianoL, `Piano hinge, ${lidHw.piano.maker} ${lidHw.piano.ref}`, `cut to ${uLen(L, 'cut')}`, () => new THREE.BoxGeometry(L, leaf, pw / 2), 0, h + leaf / 2, lidZ - pw / 4, lmv, SLD);
    pieces.push({ letter: pianoL, geo: () => new THREE.BoxGeometry(L, leaf, pw / 2), mat: new THREE.Matrix4().makeTranslation(0, h + leaf / 2, lidZ + pw / 4), move: new THREE.Vector3(...lmv), step: SLD, act: mi });
    for (let i = 0; i < nh; i++) for (const [sz, key] of [[-1, 'top'], [1, 'lid']])
      fit(SCREW_PIANO, -L / 2 + e + i * lidHw.pitch, h + leaf, lidZ + sz * (pw / 2 - lidHw.holeIn), [0, -1, 0], SLD, lmv, 'For the piano hinge’s screw', key, sz > 0 ? { act: mi } : {});
    lidStayN = lidStays(lidHw, lk.depth * 100, lk.kg) || 2;
    for (let q = 0; q < lidStayN; q++) {
      const sx = lidStayN === 1 || q ? 1 : -1, ys = h - t - lidHw.sideDown, xl = sx * (w / 2 - t - lidHw.lidIn);
      pieces.push({ letter: lidStayL, geo: () => new THREE.BoxGeometry(0.004, 0.02, lidHw.side[1] - lidHw.side[0] + 2 * lidHw.plate), mat: new THREE.Matrix4().makeTranslation(sx * (w / 2 - t - 0.002), ys, lidZ + (lidHw.side[0] + lidHw.side[1]) / 2),
        move: new THREE.Vector3(sx * k, 0, 0), step: SLS });
      pieces.push({ letter: lidStayL, geo: () => new THREE.BoxGeometry(0.02, 0.004, lidHw.lid[1] - lidHw.lid[0] + 2 * lidHw.plate), mat: new THREE.Matrix4().makeTranslation(xl, h - t - 0.002, lidZ + (lidHw.lid[0] + lidHw.lid[1]) / 2),
        move: new THREE.Vector3(0, -k * 0.5, 0), step: SLS, act: mi });
      row(lidStayL, `Lid stays, ${lidHw.stay.maker} ${lidHw.stay.ref}`, lidStayN > 1 ? 'inside the sides, under the lid' : 'inside the right side, under the lid', 'bought');
      for (const z of lidHw.side) markAt(sx * (w / 2 - t + 0.001), ys, lidZ + z, 'A lid stay’s side bracket screw (they come with it), from its drawing');
      for (const z of lidHw.lid) markAt(xl, h - t + 0.001, lidZ + z, 'A lid stay’s lid bracket screw (they come with it), from its drawing');
    }
    if (s.pull !== 'none') {
      const isH = s.pull === 'handle', pl = hwPull(isH ? 'handle' : 'knob', w), lz = d / 2 - 0.04;
      addPull(pl, isH, 1);
      if (isH) {
        bought('K', pl.part ? `Handles, ${pl.part.maker} ${pl.part.ref}` : 'Handles', `${uMm(pl.centres)} between holes`, () => handleGeo(pl.centres, pl.proj).rotateX(-Math.PI / 2), 0, h, lz, [0, k * 2, 0], SLD);
        for (const q of [-1, 1]) hole(lid, q * pl.centres / 2, h, lz, { dia: pullHole(pl), kind: 'pull', label: 'For the handle’s screw' });
      } else {
        bought('K', pl.part ? `Knobs, ${pl.part.maker} ${pl.part.ref}` : 'Knobs', pl.part ? `${uMm(pl.dia)} across` : 'any', () => new THREE.CylinderGeometry(pl.dia / 2, pl.dia / 2, pl.proj, 16), 0, h + pl.proj / 2, lz, [0, k * 2, 0], SLD);
        hole(lid, 0, h, lz, { dia: pullHole(pl), kind: 'pull', label: 'For the knob’s screw' });
      }
      pieces[pieces.length - 1].act = mi;
    }
  }
  // the steps call the leaves on hinges flaps when that's all they are
  const onlyFlaps = flapLeaves > 0 && flapLeaves === hingeLeaves, leafW = onlyFlaps ? 'flap' : 'door';
  // the steps from the finish on: the finish (or, when it went on flat, the screws' heads filled), the wall, the lights
  const SE = lastStep(step, drawers, doors, W.post, lidOn, slideN), SW = wallFix ? SE + 1 : 0, SU = leds ? (SW || SE) + 1 : 0;
  // fixed to the wall: the anti-tip kit's brackets on the top at the back, about 5 cm in from each side (two a kit), their upright
  // legs against the wall; their screws into the top marked on it
  // on a piece turned to open from its end (wallSide), along its left side instead, turned a quarter, 5 cm in from its front and back
  const brackets = 2 * wallKits;
  if (wallFix) for (let i = 0; i < brackets; i++) {
    const along = (L) => -(L / 2 - 0.05) + (L - 0.1) * i / (brackets - 1), bracketMark = 'An anti-tip bracket’s screw (4 × 16 mm, from the kit)';
    if (wallSide) {
      const z = along(d);
      pieces.push({ letter: 'Y', geo: wallBracketGeo, mat: new THREE.Matrix4().makeTranslation(-w / 2, h, z).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)), move: new THREE.Vector3(-k * 0.3, k * 0.5, 0), step: SW });
      for (const dz of [-0.006, 0.006]) markAt(-w / 2 + 0.025, h, z + dz, bracketMark);
    } else {
      const x = along(w);
      pieces.push({ letter: 'Y', geo: wallBracketGeo, mat: new THREE.Matrix4().makeTranslation(x, h, -d / 2), move: new THREE.Vector3(0, k * 0.5, -k * 0.3), step: SW });
      for (const dx of [-0.006, 0.006]) markAt(x + dx, h, -d / 2 + 0.025, bracketMark);
    }
    row('Y', 'Anti-tip brackets, TOX Kipp-Stopp', 'from the kit', 'bought');
  }
  // the lights, fitted once it's finished: a strip in its profile under the board above each lit row, its front 2 cm behind the
  // front edge (behind the doors' backs on a door row), each its own move so the guide can switch it on (act)
  let ledSpots = [];
  const ledDrill = leds && led.profile ? hwNum(led.profile.drill) : null;
  if (leds) {
    const pw = (led.profile && hwNum(led.profile.w)) || 0.018, ph = (led.profile && hwNum(led.profile.h)) || 0.011;
    const name = led.stripRef ? `LED strips, ${led.strip.maker} ${led.stripRef}` : 'LED strips';
    ledSpots = screwSpots(led.len);
    ledRows.forEach((r, li) => {
      const z = d / 2 - Math.max(...r.cells.map(c => doorDeep(s, c, t))) - 0.02 - pw / 2, y = r.y1 - ph / 2;
      const mi = moves.push({ kind: 'light', name: lightName(li, ledRows.length), motion: 'plain', tone: led.tone, x: 0, y: r.y1 - ph, z, len: led.len, h: r.h }) - 1;
      bought('U', name, `${uLen(led.len, 'cut')}, in their profile`, () => new THREE.BoxGeometry(led.len, ph, pw), 0, y, z, [0, -k * 0.25, k * 1.3], SU);
      pieces[pieces.length - 1].act = mi;
      // its profile screwed up into the board above through holes drilled in its base (its maker gives the bit, not where: Kobo spaces
      // them as it spaces the box's screws, screwSpots)
      for (const u of ledSpots) fit(SCREW_FIT, -led.len / 2 + u, r.y1 - 0.002, z, [0, 1, 0], SU, [0, -k * 0.25, k * 1.3], 'For a light’s profile screw');
    });
  }
  // what goes on last, on the outside or by magnets: the lights with no cable of a piece on the wall, then its hooks and towel rails
  const outer = outerParts({ s, lay, t, d, k, last: hung ? SHh : SU || SW || SE, pieces, moves, bought, markAt });
  // the holes a maker added to the parts (make.parts, cleanPartHoles), each where its drawing puts it on its part: cut through in the
  // 3D when it goes right through and is big enough to see, else drawn as a dot. Those on parts that are gone (a row taken out) are
  // left out and said
  // the holes the screws go into (jointPilot): in the part behind the one each goes through, where its tip goes in. Into an edge (a
  // shelf's end, a side's top edge) it's on that edge, in the middle of the part's thickness, as the screw is; into a face (a drawer's
  // front) on that face. None is drilled with the others: each is drilled at assembly, through the clearance hole in the part in front
  for (const j of joints) {
    const thru = byKey.get(j.key), a = j.dir.findIndex(c => c !== 0), sg = Math.sign(j.dir[a]);
    if (!thru) continue;
    const tt = thru.frame.s[a], e = j.at.slice(), p = j.at.slice();
    e[a] += sg * tt; p[a] += sg * (tt + 0.004);
    const into = pieces.find(pc => pc.key && pc !== thru && p.every((c, i) => Math.abs(c - pc.frame.c[i]) <= pc.frame.s[i] / 2));
    if (!into) continue;
    const f = into.frame, edge = a !== 'xyz'.indexOf(f.thin), at = toPart(f, ...e), jp = jointPilot(j.S, tt, mat);
    // an edge's name, by the way the screw goes in: across (x) the left or right, up (y) the bottom or top, along (z) the back or front
    const side = edge ? [['left', 'right'], ['bottom', 'top'], ['back', 'front']][a][sg > 0 ? 0 : 1] : null;
    for (const [c, n] of [['u', f.len], ['v', f.wid]]) at[c] = Math.abs(at[c]) < 5e-4 ? 0 : Math.abs(at[c] - n) < 5e-4 ? n : at[c];
    into.holes.push({ u: at.u, v: at.v, face: edge ? `${side} edge` : f.faces[sg > 0 ? 0 : 1], ...(edge ? { edge: side } : {}), dia: jp.dia, depth: jp.depth,
      kind: 'joint', screw: j.letter, normal: j.dir.map(c => -c), label: `For a screw ${j.letter}, drilled at assembly through its clearance hole in ${thru.letter}` });
  }
  const partChecks = mineHoles(make, byKey, pieces);
  const each = n > 1, sfx = each ? 's' : '', castorHoles = !!cas && [cas.plain, cas.braked].every(c => c && hwNum(c.plateHoles));
  // the runners: how many screws a runner's box part and drawer part take, where its rail's front goes, and the hidden runners' pin
  const cabN = RH ? RH.cabinet.length : 0, drwN = RH && RH.drawer ? RH.drawer.length : 0, pin = RH ? RH.pin : null;
  const railAt = RH ? `on the holes the sides’ drawings give${RH.railFront !== null ? `, the rail’s front ${uMm(t + RH.railFront)} back from the front edge` : ''}: ${cabN} screws ${ZK} a runner` : `${uMm(t)} back from the front edge`;
  const makeWhat = !each ? 'the drawer' : sizes.length > 1 ? `the ${n} drawers, each the same way from its own parts (numbered by size, 1 at the top)` : `the ${n} drawers, each the same way`;
  // the holes, counted for the drilling step: the screws' clearance holes, the pulls', the lights' cables, the design's own, the maker's
  const allHoles = pieces.filter(pc => pc.key).flatMap(pc => pc.holes), count = (kind) => allHoles.filter(o => o.kind === kind).length;
  const nClear = count('clear'), nPull = count('pull'), nMine = count('mine'), nDowel = count('dowel'), nPin = count('pin'), nSunk = count('sunk'), reached = allHoles.filter(o => o.kind === 'reach'), FACE = { top: 'the top B', bottom: 'the bottom C', back: 'the back D', left: 'the left side A', right: 'the right side A' };
  // the holes the screws go into (jointPilot), drilled at assembly: into the parts' edges, and the drawers' fronts' backs; how deep
  // (one depth when they share one) and with what bit (pilotBit's)
  const joints1 = allHoles.filter(o => o.kind === 'joint'), edgeJoints = joints1.filter(o => o.edge), faceJoints = joints1.filter(o => !o.edge);
  const jointHow = (list) => { const ds = [...new Set(list.map(o => o.depth))], bs = [...new Set(list.map(o => o.dia))];
    return `with the ${andList(bs.map(x => `${mmd(x)} mm`))} bit, ${ds.length === 1 ? uMm(ds[0]) : 'as deep as each drawing gives'}`; };
  const jointText = joints1.length ? 'Leave the holes the drawings say are drilled at assembly: each is drilled through the clearance hole in the part screwed to it once the two are clamped, so they line up.' : '';
  // on a joint under 20 cm screwSpots puts its two a quarter of the way in (the lid's strip: 12.5 mm, which 'in' would call 1 cm)
  const spotsText = (spots, of) => `${spots.length} screws W ${of}, ${spots[0] < 0.05 - 1e-9 ? 'a quarter of the way in from each end' : `${uLen(spots[0], 'in')} from ${spots.length > 2 ? 'each end and evenly between' : 'each end'}`}`;
  const cupText = hingeN ? `Mark the hinges’ cups on the back of ${hingeLeaves > 1 ? `each ${leafW}` : `the ${leafW}`} Q${onlyFlaps ? ', along its bottom edge,' : `${fo ? ' (on a folding door, the leaf by the side)' : ''}${flapLeaves ? ' (on a flap, along its bottom edge)' : ''}`} with the template and drill them with the ${mm(hg.cup)} mm bit, ${hg.part && hwNum(hg.part.cupDepth) ? `${uMm(hg.part.cupDepth)} deep` : 'as deep as the hinges’ sheet says (a strip of tape round the bit marks the depth)'}: each cup’s edge ${bore ? `${uMm(bore[0])} to ${uMm(bore[1])}` : 'as far as the hinges’ sheet says'} from the ${leafW}’s hinged edge, the first and last ${uLen(HINGE_IN, 'in')} from its ${onlyFlaps ? 'ends' : 'top and bottom edges'}${hingeMost > 2 ? ', the others evenly between' : ''}.` : '';
  const foldText = foldN ? `Drill the centre hinges’ cups V in both leaves of each folding door with the same bit${fo.part && hwNum(fo.part.cupDepth) ? `, ${uMm(fo.part.cupDepth)} deep` : ''}, each cup’s edge ${uMm(foldB)} from the edges that meet.` : '';
  const pullBits = andList([...new Set(allHoles.filter(o => o.kind === 'pull').map(o => o.dia))].map(mmd));
  const pullText = !nPull ? '' : (handle && drawers) || dhandle ? `the ${pullBits} mm holes for the handles’ screws K, right through, ${andList([...new Set(pullBuys.filter(x => x.handle).map(x => mm(x.centres)))])} mm apart` : `the ${pullBits} mm holes for the knobs’ screws K, right through`;
  const own = s.holes.length ? s.holes.map(o => `the ${mm(o.dia)} mm hole in ${FACE[o.on]}`) : [];
  // the fittings' pilot holes (fit, fitPilot): blind, by their bit and how deep
  const fits = allHoles.filter(o => o.kind === 'fit'), fitSizes = [...new Map(fits.map(o => [`${o.dia}|${o.depth}`, o])).values()];
  const fitText = fits.length ? `the ${fits.length} pilot holes for the fittings’ screws (${[...new Set(fits.map(o => o.screw))].join(' and ')}): ${fitSizes.map(o => `${mmd(o.dia)} mm, ${uMm(o.depth)} deep`).join(' or ')} as each drawing gives, not right through (a strip of tape round the bit marks the depth)` : '';
  const clears = allHoles.filter(o => o.kind === 'clear'), clearSizes = [...new Map(clears.map(o => [`${o.dia}|${o.sink}`, o])).values()];
  const nWall = count('wall'), wallHole = nWall ? allHoles.find(o => o.kind === 'wall').dia : 0;
  const drillBits = [nClear && `the ${nClear} clearance holes for the screws (${[...new Set(clears.map(o => o.screw))].join(' and ')}), so their thread pulls the next part tight: ${clearSizes.map(o => `${mmd(o.dia)} mm, countersunk to ${mmd(o.sink)} mm`).join(' or ')} as each drawing gives, right through, countersunk on the face the screw goes in from`,
    fitText,
    pullText,
    reached.length && `${reached.length > 1 ? `the ${reached.length} holes of ${andList([...new Set(reached.map(o => mmd(o.dia)))])} mm` : `the ${andList([...new Set(reached.map(o => mmd(o.dia)))])} mm hole`} in the box’s front${sfx} G, right through, for the head${reached.length > 1 ? 's' : ''} of the ${handle ? 'handles’' : 'knobs’'} screws and the screwdriver`,
    nDowel && `the ${nDowel} holes for the dowels W2, ${mmd(dowel.dia)} mm: ${mm(dowelHoles(dowel, t).face)} mm deep in the shelves’ faces, ${mm(dowelHoles(dowel, t).end)} mm in the ends of the boards that stand on them (the two have to meet: measure both from the front edge)`,
    nPin && `the ${nPin} holes for the shelf pins S3, ${mmd(pinPart.dia)} mm and ${mm(pinPart.deep)} mm deep`,
    nSunk && ((o) => `the ${nSunk} holes for the sliding doors’ pulls K6 in their fronts, ${mmd(o.dia)} mm and ${mmd(o.depth)} mm deep, not right through`)(allHoles.find(o => o.kind === 'sunk')),
    nWall && `the ${mmd(wallHole)} mm holes for the wall screws Y1, right through the ${hung.loose ? 'batten I' : 'hanging rail I and the back D'}, not countersunk`,
    leds && `${ledRows.length > 1 ? `the ${mmd(LED_HOLE)} mm holes for the lights’ cables` : `${anMm(mmd(LED_HOLE))} mm hole for the light’s cable`} in the back D, with the ${mmd(LED_HOLE)} mm bit (wide enough for the plug at the cable’s converter end): ${cm1(0.015)} below where the board above ${ledRows.length > 1 ? 'each lit row' : 'the lit row'} meets the back, and ${cm1(0.03)} in from the right side`,
    own.length && `${andList(own)}, with a hole saw, halfway from each face so it doesn’t splinter`,
    nMine && `the ${plural(nMine, 'hole')} you added`].filter(Boolean);
  // the bits the holes take: each with a listing of its own by its size (bit6, bit8, bit35), the rest named in one line (TOOLS.bits),
  // with a countersink when there are clearance holes; a hole saw cuts the design's own holes, the maker's own are theirs
  const drilled = [...slideBits(slideRows, t, mat), ...allHoles.filter(o => !['hole', 'mine'].includes(o.kind)).map(o => o.dia), ...(pin ? [pin.dia] : [])];
  const bitsUsed = new Set(drilled.map(listedBit).filter(Boolean)), bitSizes = [...new Set(drilled.filter(v => !listedBit(v)))].sort((a, b) => a - b);
  const bitsTool = [`${bitSizes.length > 1 ? 'Wood drill bits' : 'A wood drill bit'} of ${andList(bitSizes.map(mmd))} mm${nClear ? ', and a countersink' : ''}`, null, TOOLS.bits[2]];
  // what goes in with the shelves: the shelves (between rows and behind doors), and the closed fronts with their screws a side
  // the boards a joint in the back lies on: those between columns where it runs down, the shelves where it runs across
  const meetOn = [backs.some(q => q.x0 > -w / 2 + 1e-6) && shelfL + '2', backs.some(q => q.y0 > baseH + 1e-6) && shelfL].filter(Boolean).join(' and '), laidOn = [...new Set(backs.map(backL))].map(l => `${l} ${andList(backs.filter(q => backL(q) === l).map(q => `${/^(?:left|right)$/.test(backAt(q)) ? 'on the' : /^middle$/.test(backAt(q)) ? 'in the' : 'at the'} ${backAt(q)}`))}`).join(', ');
  const colL = shelfL + '2', closedCols = closedRows.filter(r => r.n > 1), closedWide = closedRows.filter(r => r.n === 1);
  const shelvesIn = [lay.dividers.length && shelfL, inner && `S (behind the doors, ${[...new Set(innerRows.map(r => uMm(behindDoors(s, r, t))))].join(' or ')} back from the front edge so the doors ${slides ? 'clear' : 'close over'} them)`].filter(Boolean).join(' and ');
  const fixedSpots = [...new Set(closedWide.map(r => screwSpots(r.y1 - r.y0).length))];
  // the guide: its work's order (W.order, mergeStacks) with the cutting, the drilling and putting it together (togetherSteps) where
  // that order puts them, each stack's own steps in its runs (runSteps), then the wall's brackets and the lights
  // each board's role (the work's stacks go on roles, and the guide's looks draw by them), read from its letter
  const ROLE = { A: 'carcass', B: 'carcass', C: 'carcass', J: 'carcass', P: 'carcass', S: 'carcass', D: 'back', E: drawers ? 'front' : 'carcass',
    F: 'box', G: 'box', H: 'box', M: 'runner', K: 'pull', L: 'leg', N: 'castor', Q: 'door', R: 'hinge', T: 'latch', U: 'light', V: 'hinge', X: 'stay', W: 'screw', Z: 'screw', Y: 'bracket', I: 'carcass' };
  const roleOf = (b) => ROLE[b.letter[0]] || 'carcass', roles = [...new Set(every.map(roleOf))];
  // who cuts, drills and puts it together (the first stack's say, sharedBy): you, the board's shop or a maker; theirs says so
  const byCut = sharedBy(W.stacks, 'cut'), byDrill = sharedBy(W.stacks, 'drill'), byBuild = sharedBy(W.stacks, 'assemble');
  const cutLead = byCut ? `Have ${byCut.who === 'shop' ? 'the shop that sells the boards' : 'a maker'} cut the parts to the sizes in the Parts list (Makers lists who cuts boards near you): `
    : 'Cut the parts to the sizes in the Parts list, or have them cut where you buy the boards: ';
  const cutStep = { text: `${cutLead}${plural(boards.length, 'part')} from the ${mm(t)} mm board${thin.length ? ` and ${plural(thin.length, 'part')} from the ${mm(tb)} mm back board` : ''}. Mark each with its letter in pencil, on a face that won’t show.`, all: true, boards: true };
  const drillStep = { text: [byDrill ? 'Have a maker drill the parts, from their drawings (Makers lists who has a CNC): take them the PDF of the list and parts.' : '', drillBits.length ? `Drill the parts, each as its drawing shows (Parts: tap a part), every hole measured from the two edges the drawing names, with the part on a scrap board so the bit comes out clean: ${drillBits.length > 1 ? `${drillBits.slice(0, -1).join('; ')}; and ${drillBits[drillBits.length - 1]}` : drillBits[0]}.` : '', cupText, foldText, jointText].filter(Boolean).join(' ')
      || 'Nothing to drill before it goes together.', all: true, boards: true };
  const togetherSteps = [
    { text: `${byBuild ? 'Have a maker put it together: these steps are theirs. ' : ''}${knees ? (bottoms.some(boxed) ? `Lay the sides A down and glue each bottom ${bottomSaid} that ends at a side to it, flush at the front` : 'Stand the sides A up, as far apart as the top B is wide') : 'Glue the bottom C between the sides A, flush at the front'}, ${hung && !hung.loose ? 'and the hanging rail I between them too, flush with their top and back edges, ' : ''}${knees && !bottoms.some(boxed) ? 'and hold them there' : 'and clamp them'}. Each time a screw goes through one part into the edge of another, drill through its clearance hole ${edgeJoints.length ? jointHow(edgeJoints) : 'as deep as the screw goes'} into that edge first (the hole that part’s drawing gives), so it doesn’t split.${bottoms.some(boxed) ? ` Screw through ${knees ? 'the side' : 'each side'} into the bottom: ${spotsText(sideSpots, 'a side')}.` : ''}${hung && !hung.loose ? ` Then into each end of the rail: ${screwSpots(hung.h).length} screws W.` : ''}` },
    { text: `Glue the top ${lidOn ? 'strip ' : ''}B onto the sides, flush at the back and at the sides, and screw down through it into each side: ${spotsText(topSpots, 'a side')}.${hung && !hung.loose ? ` Screw down into the rail too: ${railTop.length} screws W along it.` : ''}${lidOn ? ' The lid goes on once the box is together.' : ''}` },
    // with columns, the inside is put together on its own first, on the bench, then goes into the box in one piece
    ...(vdivs ? [{ text: `${lay.dividers.length ? `Put the inside together on the bench, from the bottom up. Stand the boards between columns ${colL}${closedCols.length ? ` and the closed fronts ${fixedL}` : ''} under their shelf ${shelfL} with glue, and screw down through the shelf into them, ${screwSpots(sdIn).length} screws W into each ${colL}, as its drawing shows. What stands on a shelf goes on glue and dowels W2: tap them into the shelf’s holes, then push the board down onto them. ` : ''}Mark ${lay.dividers.length ? 'the shelves’ heights on both sides' : 'where each stands on the top and the bottom'} with a square and slide ${lay.dividers.length ? 'the inside' : `the boards between columns ${colL}${closedCols.length ? ` and the closed fronts ${fixedL}` : ''}`} in from the front, glue on every end, flush with the sides’ front edges${((g) => (g.length ? ` (the boards ${colL} behind sliding doors ${uMm(g[0])} back from them)` : ''))(cols.map(b => columnIn(s, lay, b, t)).filter(v => v > 0))}. ${lay.dividers.length ? `Screw through each side into ${shelfL}: ${shelfSpots.length} screws W a side${closedWide.length ? `, and into ${fixedL} as the sides’ drawings show` : ''}${inner ? `, and ${innerSpots} into S` : ''}. Then screw` : 'Screw'} ${cols.some(b => b.first === 0) || closedCols.some(r => r.ri === 0) ? 'down through the top' : ''}${(cols.some(b => b.first === 0) || closedCols.some(r => r.ri === 0)) && standW.up ? ' and ' : ''}${standW.up ? 'up through the bottom' : ''} into the ends of ${closedCols.length ? 'those boards' : `the boards ${colL}`}, through the holes their drawings give.${cols.some(b => b.floor) ? ` The boards beside the space for your knees stand on the floor: ${bottoms.length ? `screw through ${cols.filter(b => b.floor).length > 1 ? 'each' : 'it'} from that space into the end of the bottom ${bottomSaid}, ${screwSpots(sd - 0.01).length} screws W.` : ''}` : ''}` }] : shelfStep ? [{ text: `${shelvesIn ? 'Mark the shelves’ heights on both sides with a square, then glue' : 'Glue'} ${[shelvesIn && `the shelves ${shelvesIn}`,
      closedRows.length && `the closed front${closedRows.length > 1 ? 's' : ''} ${fixedL} (flush with the sides’ front edges, ${closedRows.length > 1 ? 'each standing on the board under its row' : 'standing on the board under it'})`].filter(Boolean).join(' and ')} in and screw through each side into each: ${[lay.dividers.length && `${shelfSpots.length} screws W a side into ${shelfL}`, inner && `${innerSpots} into S`,
      closedRows.length && `${fixedSpots.length === 1 ? `${fixedSpots[0]} screws W a side` : 'as many screws W as its drawing shows'} into ${closedRows.length > 1 ? 'each ' : ''}${fixedL}`].filter(Boolean).join(', ')}, as the sides’ drawings show.` }] : []),
    ...(noBack ? [] : [{ text: `Check the box is square (its two diagonals the same). Run a thin line of glue along the back edges of the sides${hung ? ', the bottom and the rail' : ' and the bottom'}${joined ? ` and of the boards the pieces of the back meet on (${meetOn}), ${meetOn.includes(' and ') ? 'whose back edges are' : 'whose back edge is'} level with the sides’. Mark the middle of ${backs.length > 2 || meetOn.includes(' and ') ? 'those edges' : 'that edge'}: the pieces meet on the mark. Lay them on, edge to edge: ${laidOn}. Pin them on, a pin every ${uLen(0.15)}, with a row of pins on each side of every joint, leaning a little towards the middle of the board.` : `, then pin the back D on, a pin every ${uLen(0.15)}.`}` }]),
    ...(s.base.type === 'legs' ? [{ text: `Lay it on its back and screw a leg L into each corner of the bottom, its plate centred on the mark the bottom’s drawing gives (${uLen(0.05, 'in')} in from the edges), with the screws that come with the legs.` }] : []),
    ...(cas ? [{ text: `Lay it on its back and screw a castor N into each corner of the bottom, ${uLen(0.06)} in from the edges, ${castorHoles ? 'through the four holes in its plate on the marks the bottom’s drawing gives' : 'through its plate'}, with the screws that come with them${cas.braked !== cas.plain || (cas.plain && hwKit(cas.plain)) ? ', the two with brakes at the front' : ''}.` }] : []),
    ...(s.base.type === 'plinth' ? [{ text: `Glue and screw the plinth P together, square, the sides between the front and the back: ${plinthSpots.length} screws W through the front and the back into each end of the sides. Lay the box on its back, set the plinth on the bottom 3 cm in from the front edge and flush at the back and sides, and screw down through the bottom into the plinth’s front and back: ${underSpots.length} screws W along each.` }] : []),
    ...(looseRows.length ? [{ text: `Push the shelf pins S3 into their holes, two at each end of a shelf, and lay the loose shelves S2 on them: no glue, so you can take them out.` }] : []),
    ...(rails.length ? [{ text: hwRail(1) ? railText(railLens, ZK) : `Fix the hanging rail${rails.length > 1 ? 's' : ''} K2 across, just under the board above.` }] : []),
    ...(trays.length ? [(({ T: { H } }) => ({ text: `Hang the keyboard tray${trays.length > 1 ? 's' : ''}. Set the brackets on the slides M2 so they hang as low as they go: ${uMm(H.part.drop[1])} from the board above to the slides’ lower edges. Screw the brackets up into that board, ${H.top.length} screws ${ZK} a slide, on the holes its drawing gives, with the slides’ fronts ${uMm(0.01)} back from its front edge. Take the moving rails off, screw them to the tray O’s sides, ${H.tray.length} screws ${ZK} each, and slide the tray in.` }))(trays[0])] : []),
    ...(drawers ? [
      { text: `Make ${makeWhat}: ${run.under
        ? `glue the bottom H between two sides F, 13 mm up from their lower edges so the runners fit under it, then the front and back G onto it, between the sides, and screw through each side into them: ${boxSpots} screws W into each end of the front and the back, and ${bottomSpots} into the bottom. Check it is square, then ${pin
          ? `drill a ${mm(pin.dia)} mm hole ${uMm(pin.deep)} deep into the back edge of the bottom H for each runner’s pin, ${uMm(pin.in)} in from each side’s inside face and ${uMm(pin.up)} up from the bottom’s underside (the sheet’s notch is for a back that reaches below the bottom: this one stands on it, so there’s none to cut).`
          : 'cut the notches and drill the holes the runners’ sheet shows at the back.'}`
        : `glue a front and a back G between two sides F and screw through each side into them: ${boxSpots} screws W into each end. Check it is square, and pin a bottom H underneath.`}` },
      { text: run.under
        ? `Screw the runners M to the box’s sides at the bottom of ${each ? 'each drawer’s' : 'the drawer’s'} space, level, ${railAt}, and ${hr.lock
          ? `a locking device under each front corner of ${each ? 'each drawer’s' : 'the drawer’s'} bottom H (${hr.lock.maker} ${hr.lock.ref}: a left and a right), ${hr.lock.screws.length} screws ${ZL} each where the bottom’s drawing gives them. Set ${each ? 'each drawer' : 'the drawer'} on its runners and push it in until the locking devices click.`
          : `their clips under the front corners of ${each ? 'each drawer’s' : 'the drawer’s'} bottom. Set ${each ? 'each drawer' : 'the drawer'} on its runners and push it in until the clips click.`}`
        : run.rollers
        ? `Screw the runners’ box parts M to the box’s sides, level, the wheel at the front, ${railAt}, and their drawer parts along the lower edges of the drawer sides, the wheel at the back, a screw ${ZK} in each of their holes. Set the drawer${sfx} in.`
        : `Screw the runners M into the box, level, ${each ? 'each at its drawer’s height' : 'at the drawer’s height'}, ${railAt}, and onto the drawer${sfx}${drwN ? `, on the holes the drawer sides’ drawings give: ${drwN} screws ${ZK} a runner` : ''}; slide ${each ? 'them' : 'it'} in.` },
      { text: `Fix the fronts E from inside the drawers, a 2 mm gap all round: ${frontScrews} screws ${ZF} (${Z.name}) each, through the corners of the box’s front G.${faceJoints.length ? ` Before each screw, with the front clamped in place, drill on through its hole ${jointHow(faceJoints)} into the front’s back, as the front’s drawing gives.` : ''}${run.push
        ? ` Push ${each ? 'each drawer' : 'the drawer'} in and let go: it should spring out (the runners’ catch sets how far).`
        : pulls ? ` Fit the ${handle ? 'handles' : 'knobs'} K from inside the drawers: each screw goes in head and all through the ${andList([...new Set(reached.map(o => mmd(o.dia)))])} mm hole in the box’s front, up against the back of the front E.` : ''}` },
    ] : []),
    ...(doors ? [
      { text: [hingeN && `Press a hinge R into each cup and screw it on${hsc ? `, two screws ${ZK} in the holes beside its cup` : ''}, then screw the hinges’ plates to ${onlyFlaps ? 'the board under it, in line with the cups' : `the side at the same heights${flapLeaves ? ' (a flap’s to the board under it, in line with its cups)' : ''}`}, ${phl
          ? `two screws ${ZK} each on the holes the ${onlyFlaps ? 'board’s' : 'side’s'} drawing gives, ${uMm(phl[1])} back from the front edge.`
          : 'as far back from the front edge as the hinges’ sheet gives for inset doors, where the parts’ drawings mark them.'}`,
        foldN && `Lay each folding door’s two leaves face down, edge to edge with a ${uMm(hk.gap)} gap, and join them with the centre hinges V, pressed into their cups and screwed on${fsc ? `, two screws ${ZK} into each leaf beside its cup` : ''}.`].filter(Boolean).join(' ') },
      { text: `${[hingeN && `Clip ${hingeLeaves > 1 ? `each ${leafW}` : `the ${leafW}`} onto its plates and turn the hinges’ adjusting screws until there’s a ${uMm(hk.gap)} gap all round and ${hingeLeaves > 1 ? 'each' : 'it'} sits flush with the front.`,
        foldN && 'Fold each folding door shut and open to check its leaves clear each other and the side.',
        stayN && `Screw the stays X inside the sides, low by the ${flapLeaves > 1 ? 'flaps’' : 'flap’s'} hinges, and their brackets to the flap${flapLeaves > 1 ? 's' : ''}, with the template they come with; set their speed screws so ${flapLeaves > 1 ? 'each flap' : 'the flap'} comes down slowly and stops level.`].filter(Boolean).join(' ')}${hk.push
        ? ` Screw a push latch T under the board above ${pullN > 1 ? `each ${leafW}` : `the ${leafW}`}, ${onlyFlaps ? 'in the middle' : `near its free edge${flapLeaves ? ' (a flap’s in the middle)' : ''}`}, with the screws that come with it${lh ? ', on the marks the board’s drawing gives' : ''}, so the shut ${leafW} rests against it: push it and it springs open.`
        : dhandle ? ` Screw the handle${pullN > 1 ? 's' : ''} K on from inside, through ${pullN > 1 ? 'their' : 'its'} holes.`
        : dpulls ? ` Fit the knob${pullN > 1 ? 's' : ''} K, ${onlyFlaps ? `in the middle, ${cm1(0.04)} below the top edge` : `${cm1(0.04)} in from the free edge${flapLeaves ? ' (on a flap, in the middle of its top edge)' : ''}`}.` : ''}` },
    ] : []),
    ...(slides ? slideSteps({ s, t, tb, mat, slideRows }) : []),
    ...(lidOn ? [
      { text: `Hang the lid B2: lay it on the sides with its back edge against the strip B, and the piano hinge ${pianoL} on top across the joint, its knuckle over it. Cut the hinge to ${uLen(lidHinge.len, 'cut')} with metal shears, cutting between two holes so it ends ${uLen(lidHinge.end, 'cut')} past the last hole at each end (${lidHinge.n} holes along each leaf), then screw it on: ${2 * lidHinge.n} screws ${ZP} (${SCREW_PIANO.name}), one in each hole, on the pilot holes the strip’s and the lid’s drawings give.${s.pull === 'handle' ? ' Screw the handle K on from under the lid, through its holes.' : s.pull !== 'none' ? ` Fit the knob K on top of the lid, in the middle, ${cm1(0.04)} from its front edge.` : ''}` },
      { text: `Screw the stay${lidStayN > 1 ? 's' : ''} ${lidStayL} in, ${lidStayN > 1 ? 'one inside each side' : 'inside the right side'}: ${lidStayN > 1 ? 'each' : 'its'} side bracket on the marks the side’s drawing gives, ${uMm(lidHw.sideDown)} below its top, and ${lidStayN > 1 ? 'each' : 'its'} lid bracket on the marks under the lid, with the screws that come with ${lidStayN > 1 ? 'them' : 'it'}. Lift the lid upright and turn the screw in the stay’s round middle, towards + to stiffen it and − to free it, until the lid stays where you leave it.` },
    ] : []),
  ];
  // a coat put on the parts laid flat: once it's together, the screws' heads filled and touched up with the last of it that shows
  const flatCoats = W.touch.flatMap(r => r.steps);
  const touchUp = W.touch.length ? [{ text: `Fill the screws’ heads with wood filler, sand it flush when it’s dry, and touch it up with a little of the ${(flatCoats.find(l => l.kind === 'paint') && 'paint') || (flatCoats.some(l => l.kind === 'varnish') && 'varnish') || (flatCoats.some(l => l.kind === 'oil') && 'oil') || 'finish'}.` }] : [];
  const workO = { mat, drawers: n, leaves: hingeLeaves, slid: slideRows.reduce((n, x) => n + x.S.n, 0), leafW, knobs: (pulls && drawers && !handle) || (dpulls && !dhandle), handles: (handle && drawers) || dhandle };
  // the screws' holes are filled once, by a run on the piece put together that sands or coats it: the box's stack's (the screws' heads
  // are in its sides and top), else the first
  const coatRuns = W.order.filter(e => !e.kind && e.at === 'built' && e.steps.some(x => COATED.includes(x.kind)));
  const boxStack = stackFor(W.stacks, { role: 'carcass' }), fillRun = coatRuns.find(e => e.stack === boxStack) || coatRuns[0];
  // orderAt: the guide's step (from 1) each entry of the order starts at, null for one that made none (a part's timeline links to it)
  const orderAt = [];
  let orderN = 0;
  const steps = [
    ...W.order.flatMap(e => {
      const out = e.kind === 'cut' ? [cutStep] : e.kind === 'drill' ? [drillStep] : e.kind === 'assemble' ? [...togetherSteps, ...touchUp]
        : runSteps(e, { ...workO, it: stackSaid(W.stacks, e.stack, roles, byKey), fill: e === fillRun });
      orderAt.push(out.length ? orderN + 1 : null); orderN += out.length;
      return out;
    }),
    ...(W.generic ? [{ text: 'Fill the screw holes, sand, and paint or oil it.' }] : []),
    ...(wallFix ? [{ text: `Fix it to the wall, so it can’t tip over: screw the ${brackets === 2 ? 'two' : 'four'} anti-tip brackets Y onto the top B ${wallSide ? 'along its left side (it opens from its end, so it tips sideways: stand that side against the wall)' : 'at the back'}, ${brackets === 2 ? `${uLen(0.05, 'in')} in from ${wallSide ? 'its front and back' : 'each side'}` : `one ${uLen(0.05, 'in')} in from ${wallSide ? 'its front and its back' : 'each side'} and the others evenly between`}, each with two of the kit’s short screws (4 × 16 mm), its upright leg against the wall. Stand it where it goes and check it’s level. Mark the wall through each bracket’s slot, drill there with an ${mm(0.008)} mm masonry bit, ${uLen(0.07, 'cut')} deep, tap in the kit’s plugs, and screw the brackets to the wall with the kit’s long screws and their washers. On plasterboard, use fixings made for it instead of the kit’s plugs.` }] : []),
    ...(hung && pullW ? wallSteps({ s, t, tb, hung, hw, pull: pullW, at: wallAts, down: railTop.length, opens: atTop }) : []),
    ...(leds ? [{ text: `Fit the light${ledRows.length > 1 ? 's' : ''}: cut ${ledRows.length > 1 ? 'each strip' : 'the strip'} to ${uLen(led.len, 'cut')} at its cut marks and ${ledRows.length > 1 ? 'each' : 'its'} profile U to the same length, drill ${ledSpots.length} holes${ledDrill ? ` of ${mm(ledDrill)} mm` : ''} through ${ledRows.length > 1 ? 'each' : 'its'} profile’s base, ${uLen(ledSpots[0], 'in')} from each end${ledSpots.length > 2 ? ' and evenly between' : ''}, and screw it under the board above ${ledRows.length > 1 ? 'its' : 'the'} row, ${uLen(0.02, 'in')} back from the front edge${ledRows.some(r => r.fill === 'door' || r.opens === 'slide') ? ' (behind the doors there)' : ''}: ${ledSpots.length} screws ${ZK} a profile, on the holes the board’s drawing gives. Press the strip into its profile. Run ${ledRows.length > 1 ? 'each strip’s' : 'its'} cable along the board and out through ${ledRows.length > 1 ? 'its' : 'the'} hole in the back D to the switch and the driver behind the piece, with the strip maker’s connectors. Plug the driver in last.` }] : []),
  ];
  steps.push(...outer.steps);
  const mb = main ? main.board : { len: 2.44, wid: 1.22 }, bb = back ? back.board : { len: 2.44, wid: 1.22 };
  // which stack each board is in; a stack whose film goes on before the boards are cut covers whole sheets, so its boards are cut from
  // sheets of their own (each marked with its stack), planned apart from the rest: the cut plan, the film's rolls and a part's
  // timeline then agree. The grain kept along the parts when the board asks (keepGrain)
  const inStack = every.map(b => stackFor(W.stacks, { key: b.key, role: roleOf(b) }));
  const filmFirst = W.stacks.map(st => st.steps.some((x, i) => x.kind === 'film' && st.steps.slice(i + 1).some(y => y.kind === 'cut')));
  const planOf = (list, B) => {
    const by = new Map();
    for (const r of list) { const g = filmFirst[inStack[r.i]] ? inStack[r.i] : -1; by.set(g, [...(by.get(g) || []), r]); }
    return [...by.entries()].sort((x, y) => x[0] - y[0]).flatMap(([g, rs]) => sheetPlan(rs, B.len, B.wid, 0.004, keepGrain(B)).map(sh => (g >= 0 ? { ...sh, stack: g } : sh)));
  };
  const sheets = planOf(boards, mb), sheets3 = planOf(thin, bb);
  const area = boards.reduce((a, r) => a + r.a * r.b, 0);
  // the back's pins, and the drawers' bottoms when they're pinned on
  const pins = (noBack ? 0 : Math.ceil(2 * (w + H) / 0.15)) + (run.under ? 0 : n * Math.ceil(2 * (bw + bd) / 0.15));
  // what each piece is, for the guide's looks (assembly.jsx): the box and shelves, the drawers' fronts, their boxes, the back, the hardware
  for (const pc of pieces) pc.role = pc.bar ? 'bar' : ROLE[pc.letter[0]] || 'carcass';
  // the area each coat covers, from the faces of each board that get it (finishFaces), for each stack the boards it's on
  const stackArea = W.stacks.map((_, i) => every.reduce((sum, b, j) => sum + (inStack[j] === i ? finishFaces({ ...b, role: roleOf(b) }) : 0), 0));
  const farea = fin ? every.reduce((sum, b) => sum + finishFaces({ ...b, role: roleOf(b) }), 0) : stackArea.reduce((x, y) => x + y, 0);
  // each film's pieces: the faces a coat covers, each cut FILM_WRAP bigger all round (filmFaces), or the whole boards when the film
  // goes on before they're cut
  const filmParts = W.stacks.map((_, i) => every.filter((b, j) => inStack[j] === i).flatMap(b => filmFaces({ ...b, role: roleOf(b) })));
  // a film put on before the cut: the whole sheets its stack's boards come from, on as many faces as the parts on each need (at least one)
  const filmSheets = (i) => [[sheets, mb], [sheets3, bb]].flatMap(([list, B]) => list.filter(sh => sh.stack === i)
    .map(sh => ({ len: B.len, wid: B.wid, faces: Math.max(1, ...sh.cuts.map(c => filmFaces({ ...every[c.i], role: roleOf(every[c.i]) }).length)) })));
  // a part from the hardware library (hardware.js), named by its maker and reference, and bought where that exact part is sold: its own
  // listing on Amazon when there's one (Kobo's Amazon tag applies), else its maker's page, with how many come in what that link sells
  // when that's more than are needed (amazonPack on Amazon; pack at the maker's, as Hettich sells to the trade, by the ten or the
  // hundred). Never a search: a similar part from someone else can be a few millimetres off what Kobo cut the boards for.
  const partLine = (part, size, icon, amount, count, { ref = part.ref, url = part.url, amazon = part.amazon } = {}) => {
    const pack = amazon ? part.amazonPack : part.pack;
    // a part no page of its maker's or exact listing opens (url and amazon null) has no link, like a supply with none
    return [[`${part.maker} ${ref}, ${part.name}${size ? `, ${size}` : ''}`, '', icon],
      pack > count ? `${amount} · sold in packs of ${pack}` + (part.perSide && !amazon ? ' a side' : '') : amount,
      ...(amazon || url ? [{ url: amazon || url, amazon: !!amazon, maker: part.maker, page: url, packs: { amazon: part.amazonPack, maker: part.pack } }] : [])];
  };
  const castorLines = !cas ? [] : cas.plain && cas.braked !== cas.plain ? [partLine(cas.plain, '', 'circle-dot', '2', 2), partLine(cas.braked, '', 'circle-dot', '2, at the front', 2)]
    : cas.plain ? [partLine(cas.plain, '', 'circle-dot', hwKit(cas.plain) ? 'one kit' : '4', 4)]
    : [[SUPPLIES.castors, `4, ${cm1(baseH)} high, two with brakes`]];
  // the screws besides the box's, a line a size, counted from the screws placed: the fronts', the fittings' (runners, hinges and their
  // plates, centre hinges, the lights' profiles) and the locking devices'. The castors, latches, stays and legs come with their own.
  // A roller runner's drawer part isn't dimensioned: as many as its box part, said as about
  const zLines = zKeys.map(key => {
    if (SCREW_PIANO && key === SCREW_PIANO.key) return null;            // a lid's, on its own line with its hinge
    const S = key === SCREW_FIT.key ? SCREW_FIT : key === SCREW_LOCK.key ? SCREW_LOCK : Z, c = screwN[zOf(S)] || 0;
    const more = key === SCREW_FIT.key && drawers && RH && !RH.drawer && !run.under ? 2 * n * cabN : 0;
    const what = [key === Z.key && drawers && 'fronts', ...(key === SCREW_FIT.key ? [drawers && RH && 'runners', ...(hingeN && hsc ? ['hinges', ...(phl ? ['their plates'] : [])] : []), foldN && fsc && 'centre hinges', leds && 'lights’ profiles', railLens.length && 'hanging rail supports', trays.length && 'keyboard tray slides'] : []),
      key === SCREW_LOCK.key && 'runners’ locking devices'].filter(Boolean);
    return c + more && what.length ? [SUPPLIES[key], `${more ? 'about ' : ''}${c + more}, for the ${andList(what)}`] : null;
  }).filter(Boolean);
  const supplies = [
    [SUPPLIES.glue, 'a bottle'],
    [SUPPLIES.screws40, `${screwN.W}, for the box${drawers ? ' and the drawers' : ''}`],
    ...zLines,
    ...(pins ? [[SUPPLIES.pins20, `about ${pins}`]] : []),
    ...(railLens.length ? [((R) => partLine(R.part, uLen(R.len, 'cut'), 'package', `${R.kits}${R.spare ? ` · ${R.spare} rail${R.spare > 1 ? 's' : ''} left over` : ''}`, R.kits, { ref: R.ref }))(hwRailKit(railLens))] : []),
    ...(trays.length ? [partLine(trays[0].T.H.part, uLen(trays[0].T.len, 'in'), 'package', plural(trays.length, 'pair'), trays.length, { ref: trays[0].T.H.ref })] : []),
    ...outer.lines(partLine),
    ...(dowels ? [partLine(dowel, '', 'package', String(dowels), dowels)] : []),
    ...(pins2 ? [partLine(pinPart, '', 'package', String(pins2), pins2)] : []),
    ...(pullW ? [partLine(hw.plug, '', 'bolt', String(pullW.n), pullW.n), partLine(hw.screw, '', 'bolt', String(pullW.n), pullW.n)] : []),
    ...(drawers ? [hr.part ? partLine(hr.part, uLen(NL, 'in'), 'package', plural(n, 'pair'), n, { ref: hr.ref, url: hr.url, amazon: hr.amazon }) : [[`${run.name}, ${uLen(NL, 'in')}`, null, 'package'], plural(n, 'pair')]] : []),
    // the hidden runners' front locking devices, sold apart: a left and a right a drawer
    ...(drawers && run.under && hr.lock ? [partLine(hr.lock, '', 'package', plural(n, 'pair'), n)] : []),
    // the hinges (with their plates, or the plates their maker sells apart) and push latches; then the knobs or handles for all
    ...(hingeN ? [hg.part ? partLine(hg.part, `opening ${hg.angle}°`, 'package', String(hingeN), hingeN)
      : [[`${hk.name}, inset, with their plates`, null, 'package'], String(hingeN)]] : []),
    ...(hingeN && hg.part && hg.part.plate === false && hg.part.plateRef ? [[[`${hg.part.maker} ${hg.part.plateRef}, plates for the hinges`, '', 'package'],
      hg.part.pack > hingeN ? `${hingeN} · sold in packs of ${hg.part.pack}` : String(hingeN), { url: hg.part.plateUrl || hg.part.url, amazon: false, maker: hg.part.maker }]] : []),
    // a folding door's centre hinges between its leaves; a flap's stays (hwFold, hwFlap: any maker's when the library has none)
    ...(foldN ? [fo.part ? partLine(fo.part, '', 'package', String(foldN), foldN) : [['Centre hinges for folding doors, 35 mm cups, joining two inset leaves', null, 'package'], String(foldN)]] : []),
    ...(stayN ? [fh.stay ? partLine(fh.stay, '', 'package', String(stayN), stayN) : [['Flap stays that hold a drop-down flap level and slow its fall', null, 'package'], String(stayN)]] : []),
    // a lid's piano hinge (cut to its width), the screws for it, and its stays
    ...(lidOn ? [partLine(lidHw.piano, `cut to ${uLen(lidHinge.len, 'cut')}`, 'package', '1', 1), partLine(hwScrew('screwsPiano'), '', 'bolt', `${screwN[ZP] || 0}, for the piano hinge`, screwN[ZP] || 0),
      partLine(lidHw.stay, '', 'package', String(lidStayN), lidStayN)] : []),
    // the sliding doors' kits, one a row, and their pulls
    ...slideLines(slideRows, partLine),
    ...(doors && hk.push ? [hg.latch ? partLine(hg.latch, '', 'package', String(pullN), pullN) : [['Push latches for doors', null, 'package'], String(pullN)]] : []),
    ...pullBuys.map(x => (x.part ? partLine(x.part, x.handle ? `${mm(x.centres)} mm between holes` : '', x.handle ? 'grip-horizontal' : 'circle-dot', String(x.count), x.count)
      : [x.handle ? SUPPLIES.handles : SUPPLIES.knobs, x.handle ? `${x.count}, ${mm(x.centres)} mm between holes` : String(x.count)])),
    ...ledLines(led, leds, partLine),
    ...(leg ? [leg.part ? partLine(leg.part, '', 'package', `4, ${cm1(baseH)} high`, 4) : [SUPPLIES.legs, `4, ${cm1(baseH)} high`]] : []),
    ...castorLines,
    ...(wallFix ? [[SUPPLIES.antitip, wallKits === 1 ? '1 kit, 2 brackets' : '2 kits, 4 brackets']] : []),
    ...(W.generic ? [[SUPPLIES.filler, 'a small tub'], [SUPPLIES.sand, 'a sheet or two'], [SUPPLIES.finish, `enough for about ${uArea(area * 2)}`]]
      : workLines(W.stacks.map((st, i) => ({ layers: stackCoats(st.steps).filter(x => x.kind !== 'film' && x.kind !== 'fabric'), area: stackArea[i] })))),
    ...filmLines(W.stacks.map((st, i) => ({ steps: st.steps, parts: filmParts[i], sheets: filmSheets(i) }))),
  ];
  // the roller for a primer, a paint or a varnish, the squeegee and knife for a film: only for the steps you do yourself
  const yours = W.stacks.flatMap(st => st.steps).filter(x => !(x.by && x.by.who === 'maker'));
  const roller = yours.some(l => l.kind === 'primer' || l.kind === 'paint' || l.kind === 'varnish'), filmTools = yours.some(l => l.kind === 'film');
  // each board as its drawing shows it (partDrawings): its key, letter, name, row, frame and holes, the holes numbered by where they are
  const partList = pieces.filter(pc => pc.key).map(pc => ({ key: pc.key, letter: pc.letter, name: pc.name, row: pc.row, thin: !!pc.thin, ...(pc.at ? { at: pc.at } : {}),
    frame: { len: pc.frame.len, wid: pc.frame.wid, t: pc.frame.t, faces: pc.frame.faces, edges: pc.frame.edges },
    holes: pc.holes.map(({ u, v, dia, depth, face, kind, label, id, screw, edge, sink }) => ({ u, v, dia, depth, face, kind, label, ...(id ? { id } : {}), ...(screw ? { screw } : {}), ...(edge ? { edge } : {}), ...(sink ? { sink } : {}) })).sort((a, b) => a.v - b.v || a.u - b.u),
    marks: pc.marks.slice().sort((a, b) => a.v - b.v || a.u - b.u) }));
  return {
    title: p.name, sub: `${uDims(w, d, h)}, made from ${mm(t)} mm boards`, dims: uDims(w, d, h),
    source: () => cabinetKit(p, choose), choose, runners: drawers ? Object.keys(RUNNERS).find(key => RUNNERS[key] === run) : null, hinges: doors ? hg.key : null, ledTone: leds ? led.tone : null,
    finish: p.color || null, moves,
    // its design and boards' thickness (what a drag in the 3D changes: dragShelf, dragRow), each board as its drawing shows it, the
    // maker's holes as stored, and what's wrong with them
    design: s, t, cannot, partList, partHoles: make.parts || {}, partChecks,
    // its finish as chosen (null: none chosen, the one step and line it always had), the area a coat covers, its layers as the Parts
    // tab lists them, advice on them, how the guide's Real look draws it (finishLook), and when it goes on (before: flat)
    finishing: { layers: fin, area: farea, rows: fin ? fin.layers.map(l => finishRow(l, farea, mat)) : [], notes: finishNotes(fin, mat), material: mat,
      look: finishLook(fin), preset: finishPresetOf(fin), when: fin && fin.when === 'before' ? 'before' : 'after' },
    // its work as stacks (processes.js): each stack, where it ends (stackState: its look and checks), the area it covers, and the
    // guide's order with stop when the stacks disagree on it
    work: { stacks: W.stacks, legacy: W.legacy, order: W.order, orderAt, stop: W.stop, areas: stackArea, material: mat, targets: ['all', ...roles], roles,
      ends: W.stacks.map((st, i) => { const end = stackState({ kit: true, soft: false, material: mat }, st.steps); return end.look ? end : { ...end, look: kitLook(W.stacks, i, mat) }; }) },
    boards: { main, back, labels: { main: doors || slides ? (drawers ? 'Box, drawers and doors' : 'Box, shelves and doors') : drawers ? 'Box and drawers' : 'Box and shelves',
      back: !drawers || run.under ? 'Back' : 'Back and drawer bottoms' } },
    view: new THREE.Vector3(1.1, 0.75, 1.6),           // a three-quarter view from the front right, above it
    pieces, parts: [...parts.values()].sort((a, b) => a.letter.localeCompare(b.letter)), steps,
    stock: { kind: 'sheets', main: mb, back: bb, list: sheets, thin: sheets3,
      text: `${plural(sheets.length, 'sheet')} of ${main ? main.name : 'board'}${sheets3.length ? ` and ${plural(sheets3.length, 'sheet')} of ${back ? back.name : 'back board'}` : ''}${(main && main.board.cut) || (back && back.board.cut) ? '; the shop cuts them to size' : ', or have the parts cut to size where you buy them'} · 4 mm lost a cut` },
    supplies, tools: CABINET_TOOLS.filter(key => (key !== 'bits' || bitSizes.length) && (!BIT_DIA[key] || bitsUsed.has(key)) && (key !== 'holesaw' || s.holes.length)
      && (key !== 'roller' || roller) && (key !== 'masonry' || wallFix || hung) && (key !== 'level' || hung) && (key !== 'saw' || !byCut)).map(key => (key === 'bits' ? bitsTool : TOOLS[key])).concat(filmTools ? [FILM_TOOLS] : [], railLens.length || slides ? [[`A hacksaw, for the ${[railLens.length && 'hanging rail', slides && 'sliding doors’ rails'].filter(Boolean).join(' and the ')}`, null, 'slice']] : [], slideOn('rolling') ? [['Metal drill bits, for the sliding doors’ rails: 4 mm, 8 mm and 2 mm', null, 'drill']] : []),
    cost: [[main, sheets.length], [back, sheets3.length]].filter(([b, c]) => b && c && b.price !== null).map(([b, c]) => ({ text: `${plural(c, 'sheet')} of ${b.name}`, amount: c * b.price, url: b.url, ref: b.ref })),
    unpriced: [...[main, back].filter(b => b && b.price === null).map(b => `${b.name} (${b.shop}, no price)`),
      ...supplies.filter(x => x[2] && !x[2].amazon && x[2].url).map(([x, , buy]) => `${x[0]} (${buy.maker}’s shop, no price)`), 'the fixings, hardware and finish (Amazon shows their prices)'],
  };
}
/* Each part's drawing, as the guide's Parts tab and the PDF show them (kit.partList): parts alike (same letter, size, holes and marks)
   share one, with how many; each with its outline, its holes numbered from 1 and its marks. */
function partDrawings(kit) {
  const out = [];
  for (const b of kit.partList || []) {
    const sig = JSON.stringify([b.letter, b.name, b.frame, b.holes.map(o => [o.u, o.v, o.dia, o.depth, o.face, o.kind, o.sink || 0]), b.marks.map(m => [m.u, m.v, m.label])]);
    const same = out.find(x => x.sig === sig);
    if (same) { same.count++; same.keys.push(b.key); if (same.at) same.label = partLabel({ ...b, at: null }); continue; }
    out.push({ ...b, sig, count: 1, keys: [b.key], label: partLabel(b) });
  }
  return out;
}
/* What a kit's parts carry with useKey (a key of LOAD_USES) on its shelves and in its drawers, for the guide's Load look (hardware.js,
   "What it can carry"):
   - lines: one for each part that carries something (alike boards together), what it does and whether that's fine ('ok', 'watch',
     'over': sagVerdict, carryVerdict; 'unknown' when nobody gives the load), worst first;
   - of: each piece's verdict, by its key (a cabinet's boards) or its carry (the KALLAX's panels), which the 3D colours;
   - bend: how far each board sags months on, which the 3D draws bent (exaggerated).
   Kobo's cabinets (every board things go on, every drawer against its runners) and the KALLAX alone (IKEA's own load a shelf and on
   its top); null for any other kit, which Kobo can't test. */
const LOAD_RANK = { over: 3, watch: 2, unknown: 1, ok: 0 };
function kitLoads(kit, useKey) {
  const key = LOAD_USES[useKey] ? useKey : 'books', use = LOAD_USES[key], what = use.name.toLowerCase(), lines = [], of = {}, bend = {};
  const sagT = (m) => (m < 0.0008 ? 'hardly at all' : uSag(m));
  if (kit && kit.tubes) { const x = frameLoads(kit, key); lines.push(...x.lines); Object.assign(of, x.of); Object.assign(bend, x.bend); }
  else if (kit && kit.design && kit.partList) {
    const s = kit.design, t = kit.t, mat = kit.finishing.material, tb = kit.boards.back ? kit.boards.back.board.thick : 0.003, wide = s.size.w - 2 * t;
    // the boards things go on: the top, the shelves behind doors, a board under an open or a door row (shelf:<row>: under a drawer it
    // carries nothing, the drawer hangs on its runners), and the bottom under one on legs or castors (on a plinth or the floor it's held
    // all along). A closed row can't be reached, so nothing goes in it, unless it's the top row under a lid; the lid carries what's
    // stood on it as the top does, resting on the sides
    const lay = solveRows(s, t), ids = designIds(s.rows), rowOf = (id) => lay.rows[ids.indexOf(id)];
    const reach = (id) => !!rowOf(id) && rowOf(id).cells.some(c => rowHolds(s, c.ri, c.fill));
    const low = lay.rows.length ? ids[lay.rows.length - 1] : null;
    const shelfBox = isShelfBox(s);         // a floating shelf's top is held up all round, by its front, its sides and its batten: it doesn't sag
    const on = (b) => { if (shelfBox) return false; const m = /^(shelf|inner):([^:]+)/.exec(b.key);
      return b.key === 'top' || b.key === 'lid' || (m && (m[1] === 'inner' || reach(m[2])))
        || (b.key === 'bottom' && low !== null && reach(low) && ['legs', 'castors', 'wall'].includes(s.base.type)); };
    // how far each spans: between the sides and the boards between columns that hold it up (heldSpan), a loose shelf its own length;
    // the bottom rests on its corners
    const spanOf = (b) => { const m = /^shelf:(.+)$/.exec(b.key); return /^inner:/.test(b.key) ? Math.min(b.frame.len, wide) : b.key === 'top' ? heldSpan(s, lay, -1, t) : m ? heldSpan(s, lay, ids.indexOf(m[1]), t) : wide; };
    const groups = new Map();
    for (const b of kit.partList.filter(on)) {
      const span = spanOf(b), g = shelfSag(span, b.frame.wid, b.frame.t, mat, use.perM), verdict = sagVerdict(g.now, g.later, span);
      of[b.key] = verdict; bend[b.key] = g.later;
      const id = `${b.letter}|${b.name}|${Math.round(b.frame.wid * 1000)}|${Math.round(span * 1000)}`, same = groups.get(id);
      if (same) { same.count++; same.keys.push(b.key); continue; }
      groups.set(id, { letter: b.letter, name: b.name, count: 1, keys: [b.key], verdict,
        text: `Sags ${sagT(g.now)} the day it’s loaded, ${sagT(g.later)} months on, across ${uLen(span, 'cut')}.` });
    }
    lines.push(...groups.values());
    // its hanging rails and coat hooks, by what their makers give
    const bars = layCells(lay).filter(c => c.rail), R = bars.length ? hwRail(bars[0].x1 - bars[0].x0) : null, hk = fixedSpots(s, lay, t).find(f => f.o.what === 'hooks' && f.part);
    if (R) lines.push({ letter: 'K2', name: 'Hanging rail', count: bars.length, keys: [], verdict: 'unknown', text: `Its maker gives ${R.part.loadPerM} kg a metre: ${Math.floor(R.part.loadPerM * R.len)} kg along ${uLen(R.len, 'cut')}, spread out.` });
    if (hk) lines.push({ letter: 'K4', name: 'Coat hook', count: hk.at.length, keys: [], verdict: 'unknown', text: `Its maker gives ${hk.part.load} kg a hook.` });
    const drawers = layCells(lay).filter(r => r.fill === 'drawer');
    if (drawers.length) {
      const hr = hwRunner(s, t, tb), cap = hr.part ? hwNum(hr.part.load) : null;
      drawers.forEach((r, i) => {
        const full = drawerHolds(r.h, r.x1 - r.x0 + 2 * t, t, tb, hr, mat, use.perL), verdict = carryVerdict(full.kg, cap) || 'unknown';
        const keys = kit.partList.filter(b => b.key.startsWith(`drawer:${ids[r.ri]}${r.n > 1 ? `c${r.i}${r.of ? `d${r.k}` : ''}` : ''}:`)).map(b => b.key);
        keys.forEach(k => { of[k] = verdict; });
        lines.push({ letter: null, name: r.n > 1 ? cellName(r, lay.rows.length, 'drawer') : drawerName(i, drawers.length), count: 1, keys, verdict,
          text: `About ${Math.round(full.kg)} kg full (${Math.round(full.litres)} litres)${cap ? `; its runners carry ${cap} kg.` : '; its runners’ maker gives no load.'}` });
      });
    }
  } else if (kit && kit.carry) {
    const c = kit.carry, cube = use.perM * c.cubeW, top = use.perM * c.topW;
    of['kx:cube'] = carryVerdict(cube, c.shelfKg); of['kx:top'] = carryVerdict(top, c.topKg);
    lines.push({ letter: null, name: 'Each cube', count: c.cubes, keys: ['kx:cube'], verdict: of['kx:cube'], text: `About ${Math.round(cube)} kg on its shelf; IKEA says a shelf carries ${c.shelfKg} kg.` },
      { letter: null, name: 'The top', count: 1, keys: ['kx:top'], verdict: of['kx:top'], text: `About ${Math.round(top)} kg on it; IKEA says the top carries ${c.topKg} kg.` });
  } else return null;
  lines.sort((a, b) => LOAD_RANK[b.verdict] - LOAD_RANK[a.verdict]);
  const walls = kit.design ? wallLoads(kit.design, key) : [];
  return { use: key, lines, of, bend, ...(walls.length ? { walls } : {}), worst: lines.length ? lines[0].verdict : 'ok' };
}
/* What a piece that hangs on the wall holds in each kind of wall (WALL_KINDS), full of what useKey says, against its plugs' own loads
   (wallPull): its verdict and a line with how much may go in it. [] for one that stands. */
function wallLoads(s, useKey) {
  const ctx = designCtx(s), pull = wallPull(s, ctx, wallRail(s, ctx.t), useKey);
  if (!pull) return [];
  return Object.entries(WALL_KINDS).map(([kind, name]) => {
    const kg = Math.floor(pull.takes(kind)), verdict = carryVerdict(pull.each, pull.loads[kind]);
    return { kind, name: name.charAt(0).toUpperCase() + name.slice(1), verdict, kg, goods: Math.round(pull.goods), text: kg < 1 ? 'Don’t hang it in this.' : `Holds up to about ${kg} kg in or on it; full of ${(LOAD_USES[useKey] || LOAD_USES.books).name.toLowerCase()}, about ${Math.round(pull.goods)} kg.` };
  });
}
/* What the guide calls a door (or a flap, or a folding door: noun): "The door", or "Left door" and "Right door" of a pair, in a row
   named from the top down when there are more ("Top left door", "Bottom flap", "Door, row 4") */
function doorName(ri, nr, side, pair, noun = 'door') {
  if (nr === 1 && !pair) return `The ${noun}`;
  const where = nr === 1 ? '' : ri === 0 ? 'top' : ri === nr - 1 ? 'bottom' : nr === 3 ? 'middle' : null;
  const name = where === null ? `${pair ? `${side} ${noun}` : noun}, row ${ri + 1}` : [where, pair && side, noun].filter(Boolean).join(' ');
  return name.charAt(0).toUpperCase() + name.slice(1);
}
/* What the guide calls a drawer or a door in a split row's column (c: rowCells', in one of nr rows): its column, then its row when
   there are more ("Left drawer, top row", "Middle column, left door, row 3", "Left column, top drawer"); what's in it, noun. */
const CELL_AT = { 2: ['left', 'right'], 3: ['left', 'middle', 'right'], 4: ['far left', 'centre left', 'centre right', 'far right'] };
function cellName(c, nr, noun) {
  const col = CELL_AT[c.n][c.i], row = nr === 1 ? '' : c.ri === 0 ? ', top row' : c.ri === nr - 1 ? ', bottom row' : `, row ${c.ri + 1}`;
  const nth = c.of ? (c.k === 0 ? 'top' : c.k === c.of - 1 ? 'bottom' : c.of === 3 ? 'middle' : ['', 'second', 'third', 'fourth'][c.k]) + ' ' : '';
  const name = nth || /^(left|right) door$/.test(noun) ? `${col} column, ${nth}${noun}` : `${col} ${noun}`;
  return name.charAt(0).toUpperCase() + name.slice(1) + row;
}
/* How far a door opens, in degrees, when it's hung on the board between two columns and the column beside it has doors or drawers:
   square to the front. There the board between them and the gaps either side keep it clear of the door or drawer beside it; any
   further and it leans over that column's front, into whatever comes out of it. */
const DOOR_BESIDE = 90;
/* Whether a door in column c (layCells', of a door row) is hung on the board between it and the column beside it on its hinged side
   (left: hung on its left), with doors or drawers in that column. A row not split has no board between columns: its doors hang on
   the piece's sides. */
function doorBeside(cells, c, left) {
  const j = c.i + (left ? -1 : 1), next = j >= 0 && j < c.n ? cells.find(o => o.ri === c.ri && o.i === j) : null;
  return !!next && (next.fill === 'door' || next.fill === 'drawer');
}
/* The step that fits the hanging rails: how long each is cut, their supports' screws and what they carry. */
function railText(lens, L) {
  const many = lens.length > 1, p = hwRail(1).part;
  return `Fit the hanging rail${many ? 's' : ''}. Cut ${many ? 'each rail' : 'the rail'} K2 with a hacksaw to ${andList([...new Set(lens.map(l => uLen(l, 'cut')))])}: the space less its two supports’ plates, ${uMm(p.end.plate)} each. File the ends smooth. Screw a support K3 to each side of the space, its open side up, two screws ${L} each, in the pilot holes. Drop the rail${many ? 's' : ''} in. ${p.maker} gives ${p.loadPerM} kg for each metre of rail, spread out.`;
}
/* What's put on a finished cabinet with no part of the box changed: on one that hangs, the lights held by magnets (hwStick: under the
   board above each lit row and, when it's asked for, under its bottom), and the coat hooks and towel rails on its outside
   (fixedSpots in design.js), whose makers' screws come with them: the places are marks on the boards, never pilots. Adds the pieces and
   the lights' moves; gives their steps, after `last`, and what to buy. */
function outerParts({ s, lay, t, d, k, last, pieces, moves, bought, markAt }) {
  const steps = [], buys = [], hung = s.base.type === 'wall', lit = hung ? [...lay.rows.filter(r => r.led && r.n !== 0), ...(s.under ? [null] : [])] : [];
  const sticks = lit.map(r => ({ r, L: hwStick(r ? s.size.w - 2 * t - 0.02 : s.size.w - 0.02) })).filter(x => x.L);
  if (sticks.length) {
    const p = sticks[0].L.part, step = ++last;
    sticks.forEach(({ r, L }, i) => {
      const y = r ? r.y1 : 0, z = d / 2 - (r ? Math.max(...r.cells.map(c => doorDeep(s, c, t))) : 0) - 0.02 - p.w / 2;
      const mi = moves.push({ kind: 'light', name: r ? lightName(i, sticks.filter(x => x.r).length) : 'Light underneath', motion: 'plain', tone: s.ledTone || 'warm', x: 0, y: y - p.h, z, len: L.len, h: r ? r.h : 0.5 }) - 1;
      bought('U', `LED lights, ${p.maker} ${L.ref}`, `${uLen(L.len, 'in')}, no cable`, () => new THREE.BoxGeometry(L.len, p.h, p.w), 0, y - p.h / 2, z, [0, -k * 0.25, k * 1.3], step);
      pieces[pieces.length - 1].act = mi;
    });
    const many = sticks.length > 1, where = [sticks.some(x => x.r) && 'under the board above', s.under && sticks.some(x => !x.r) && 'under the bottom, near the front'].filter(Boolean).join(' and ');
    steps.push({ text: `Stick the metal plates of the light${many ? 's' : ''} U ${where} with their tape. The light${many ? 's hold' : ' holds'} on to them by magnets. Nothing to drill and no cable: pull ${many ? 'them' : 'it'} off to charge by USB-C. A sensor turns ${many ? 'each' : 'it'} on when someone moves near it in the dark and off ${p.offAfter} seconds later; a switch turns it on by hand. Choose the ${{ warm: '3,000', neutral: '4,000', cool: '6,000' }[s.ledTone || 'warm']} K white with its side button.` });
    for (const ref of new Set(sticks.map(x => x.L.ref))) { const same = sticks.filter(x => x.L.ref === ref); buys.push([p, uLen(same[0].L.len, 'in'), String(same.length), same.length, ref]); }
  }
  const on = fixedSpots(s, lay, t).filter(f => f.part && !f.wrong);
  if (on.length) {
    const step = ++last, hooks = on.filter(f => f.o.what === 'hooks'), towels = on.filter(f => f.o.what === 'towel');
    for (const f of on) for (const at of f.at) {
      const p = f.part, hook = f.o.what === 'hooks', L = hook ? 'K4' : 'K5', out = f.dir.map(v => v * k * 0.8);
      const turn = (g) => (f.dir[0] ? g.rotateY(f.dir[0] * Math.PI / 2) : g);
      if (hook) {
        bought(L, `Coat hooks, ${p.maker} ${p.ref}`, uDims(p.size[1], p.size[2], p.size[0]), () => turn(hookGeo(p)), ...at, out, step); pieces[pieces.length - 1].bar = true;
        pieces.push({ letter: L, bar: true, geo: () => turn(new THREE.CylinderGeometry(p.plate[1] / 2, p.plate[1] / 2, 0.004, 24).rotateX(Math.PI / 2).scale(p.plate[0] / p.plate[1], 1, 1)), mat: new THREE.Matrix4().makeTranslation(...at.map((v, i) => v + f.dir[i] * 0.002)), move: new THREE.Vector3(...out), step });
        for (const q of [-1, 1]) markAt(...at.map((v, i) => v - f.dir[i] * 0.001 + (i === (f.dir[0] ? 2 : 0) ? q * p.holeStep / 2 : 0)), 'A coat hook’s screw (it comes with the hook)');
      } else {
        bought(L, `Towel rails, ${p.maker} ${p.ref}`, uLen(p.len, 'in'), () => turn(handleGeo(p.len - p.flange, p.proj)), ...at, out, step); pieces[pieces.length - 1].bar = true;
        for (const q of p.mounts > 1 ? [-1, 1] : [-1]) markAt(...at.map((v, i) => v - f.dir[i] * 0.001 + (i === (f.dir[0] ? 2 : 0) ? q * (p.len - p.flange) / 2 : 0)), 'About where a towel rail’s foot goes: hold it up and mark its own holes');
      }
    }
    const nh = hooks.reduce((a, f) => a + f.at.length, 0), short = `Check the screws that come with ${on.length + nh > 1 ? 'them' : 'it'} first: if they go more than ${uMm(t)} into the board they come out inside, so use shorter ones.`;
    steps.push({ text: [nh && `Screw on the ${nh > 1 ? `${nh} coat hooks` : 'coat hook'} K4, two screws each, ${uMm(hooks[0].part.holeStep)} apart, on the marks in the parts’ drawings. ${hooks[0].part.maker} gives ${hooks[0].part.load} kg a hook.`,
      towels.length && `Hold the towel rail${towels.length > 1 ? 's' : ''} K5 level where the marks are, mark ${towels.length > 1 ? 'their' : 'its'} own holes and screw ${towels.length > 1 ? 'them' : 'it'} on. ${towels[0].part.maker} doesn’t say how much weight it takes.`, short].filter(Boolean).join(' ') });
    if (nh) buys.push([hooks[0].part, '', String(nh), nh]);
    for (const p of new Set(towels.map(f => f.part))) { const c = towels.filter(f => f.part === p).length; buys.push([p, '', String(c), c]); }
  }
  return { steps, lines: (partLine) => buys.map(([p, size, amount, n, ref]) => partLine(p, size, 'package', amount, n, ref ? { ref } : {})) };
}
/* A row's sliding doors as they're put together (slideRows: each row and its kit, hwSlide), in as many steps as SLIDE_STEPS says, the
   small kit's then the big one's (step: the last before them). Everything stands where the maker's drawing puts it, down to what the
   sheet only shows (hardware.json's about). The kit's screws come with it, and no sheet gives a pilot for them or where the rail's
   own holes are, so where each part goes is a mark, not a hole. Each door is its own move (glide), and only one of a row's is open at a
   time (row: which row's; asmPlay): two would stand in each other's way at the stop.
   Letters: T1 the rails, then the small kit's gliders T2, floor guide T3 and stop T4, or the big one's guides T2, wheels T3 and clips T4;
   the big one's go on from T5 when a piece has both. K6 is the pull. */
const SLIDE_STEPS = { hung: 3, rolling: 4 };
const slideBoth = (rows) => new Set(rows.map(x => x.S.part.type)).size > 1;
const slideL = (rows, type, i) => `T${i + (type === 'rolling' && slideBoth(rows) ? 4 : 0)}`;
// where the rails' middle lines are from the piece's front (hung), or their front edges (rolling), the front door's first
const slideRails = (S, t) => (S.part.type === 'hung' ? [S.part.front + t / 2, S.part.front + S.pitch + t / 2]
  : [t + S.part.rail.behind, t + S.part.rail.behind + S.part.rail.w + Math.max(0, t - S.part.rail.touchTo)]);
function slideParts({ s, t, d, k, slideRows, allDoors, idOf, step, moves, atTop, pieces, board, bought, hole, markAt, sized }) {
  const F = d / 2, rp = hwRecess(), both = slideBoth(slideRows), topY = Math.max(...slideRows.map(x => x.r.y1));
  const metal = (letter, geo, x, y, z, mv, st, act) => pieces.push({ letter, geo, mat: new THREE.Matrix4().makeTranslation(x, y, z), move: new THREE.Vector3(...mv), step: st, ...(act === undefined ? {} : { act }) });
  const part = (letter, name, size, geo, x, y, z, mv, st, act) => { bought(letter, name, size, geo, x, y, z, mv, st); if (act !== undefined) pieces[pieces.length - 1].act = act; };
  for (const { r, S } of slideRows) {
    const P = S.part, hung = P.type === 'hung', V = step + (hung ? 0 : both ? SLIDE_STEPS.hung : 0), L = (i) => slideL(slideRows, P.type, i);
    const ls = doorLeaves(s, r, t), id = idOf(r), cx = (r.x0 + r.x1) / 2, rails = slideRails(S, t), who = `${P.maker} ${P.refs[S.at] || P.ref}`, inKit = 'in the kit';
    const SDoor = V + 2, len = S.rail;
    // the rails: under the board above, and for the big kit on the board below too, straight under those. The small kit's are plain
    // bars from this far; the big one's a flat strip with its track along one side, the two back to back
    rails.forEach((v, i) => {
      const back = i > 0;
      if (hung) {
        part(L(1), `Sliding doors’ rails, ${who}`, `cut to ${uLen(len, 'cut')}, ${inKit}`, () => new THREE.BoxGeometry(len, P.rail.h, P.rail.w), cx, r.y1 - P.rail.h / 2, F - v, [0, -k * 0.35, k * 0.9], V + 1);
        for (const sx of [-1, 1]) markAt(cx + sx * (len / 2 - 0.01), r.y1 + 0.001, F - v, `The ${back ? 'rear' : 'front'} rail’s middle line`);
        return;
      }
      const tz = back ? -P.rail.w / 2 + P.rail.track : P.rail.w / 2 - P.rail.track;
      for (const up of [1, -1]) {
        const y = up > 0 ? r.y1 : r.y0, geo = () => mergedBoxes([[0, 0, -up * P.rail.flat / 2, 0, len, P.rail.flat, P.rail.w], [0, 0, -up * P.rail.h / 2, tz, len, P.rail.h, 0.004]]);
        part(L(1), `Sliding doors’ rails, ${who}`, `cut to ${uLen(len, 'cut')}, ${inKit}`, geo, cx, y, F - v - P.rail.w / 2, [0, up > 0 ? -k * 0.2 : k * 0.2, k * 0.9], up > 0 ? V + 1 : V + 3);
        for (const sx of [-1, 1]) markAt(cx + sx * (len / 2 - 0.01), y + up * 0.001, F - v, `The ${back ? 'rear' : 'front'} rail’s front edge`);
      }
    });
    // the doors, with what's screwed to them
    ls.forEach((lf, i) => {
      const n = ls.length, mid = n === 3 && i === 1, sideName = mid ? 'middle' : lf.side, mv = [0, 0, k * (lf.front ? 2.1 : 1.5)], z = F - lf.z, back = z - t;
      // the middle of three goes in front of the right one; every other goes towards the middle
      const mi = moves.push({ kind: 'glide', name: doorName(allDoors.indexOf(r), allDoors.length, sideName, true, 'sliding door'), motion: 'plain', dist: (i === n - 1 ? -1 : 1) * slideRun(S), row: id }) - 1;
      if (Math.abs(r.y1 - topY) < 1e-6 && allDoors[0] === r && !i) atTop.push(mi);
      const Q = board('Q', 'Sliding doors', lf.w, lf.h, t, (lf.x0 + lf.x1) / 2, (lf.y0 + lf.y1) / 2, z - t / 2, mv, SDoor, [], `door:${id}:${i}`);
      Q.size = sized(lf); Q.act = mi;
      for (const sx of [-1, 1]) {
        const e = sx < 0 ? lf.x0 : lf.x1;
        if (hung) {
          const g = P.glider;
          part(L(2), 'Gliders, on the doors’ top edges', inKit, () => new THREE.BoxGeometry(g.len, g.h, g.w), e - sx * (g.in + g.len / 2), lf.y1 + g.h / 2, z - t / 2, [mv[0], k * 0.15, mv[2]], SDoor, mi);
          markAt(e - sx * (g.in + g.len / 2), lf.y1 - 0.0001, z - t / 2, 'On the top edge: a glider’s screw, in the middle of the edge');
          continue;
        }
        const G = P.guides, Wh = P.wheels, wr = Wh.dia / 2, off = P.rail.behind + P.rail.track, back1 = [mv[0], mv[1], mv[2] - k * 0.35];
        const gx = e - sx * (G.in + 0.015), gy = lf.y1 - G.down, wx = e - sx * (Wh.in + wr + 0.005), wy = lf.y0 + Wh.up;
        part(L(2), 'Guides, at the doors’ heads', inKit, () => mergedBoxes([[0, 0, -0.01, -0.001, 0.03, 0.06, 0.002], [0, 0, -0.004, -0.006, 0.02, 0.04, 0.008], [0, 0, 0.016, -off, 0.02, 0.006, 0.01]]), gx, gy, back, back1, SDoor, mi);
        markAt(e - sx * G.in, gy, back - 0.0005, 'On the back: a guide’s plate, no nearer the side than this, its top screws on this line');
        part(L(3), 'Wheels, at the doors’ feet', inKit, () => new THREE.CylinderGeometry(wr, wr, 0.009, 24).rotateX(Math.PI / 2), wx, r.y0 + 0.004 + wr, back - off, back1, SDoor, mi);
        metal(L(3), () => new THREE.BoxGeometry(2 * wr + 0.01, 0.034, 0.002), wx, lf.y0 + 0.024, back - 0.001, back1, SDoor, mi);
        markAt(e - sx * Wh.in, wy, back - 0.0005, 'On the back: a wheel’s plate, no nearer the side than this, its lower screws on this line');
      }
      if (rp) {
        const at = slidePull(lf);
        hole(Q, at.x, at.y, z, { dia: rp.hole, depth: rp.deep, kind: 'sunk', label: 'For the pull K6' });
        part('K6', `Recessed pulls, ${rp.maker} ${rp.ref}`, `${uMm(rp.dia)} across`, () => new THREE.CylinderGeometry(rp.dia / 2, rp.dia / 2, rp.out, 24).rotateX(Math.PI / 2), at.x, at.y, z + rp.out / 2, [mv[0], 0, mv[2] + k * 0.4], SDoor, mi);
      }
      if (hung && lf.front && P.stop) {
        const x = lf.x0 + P.stop.takes - 0.01, y = r.y0 + P.stop.up * (r.y1 - r.y0);
        part(L(4), 'Stop, on the front door’s back', inKit, () => new THREE.BoxGeometry(0.02, 0.014, 0.012), x, y, back - 0.006, [-k * 0.3, 0, -k * 0.15], V + 3, mi);
        markAt(x, y, back - 0.0005, 'On the back: the stop, two thirds of the way up the opening');
      }
      // the clip that keeps an outer door shut, under its outer wheel at the rail's end
      if (!hung && P.clips && !mid) {
        const sx = lf.side === 'left' ? -1 : 1;
        part(L(4), 'Clips that keep the doors shut', inKit, () => new THREE.BoxGeometry(0.045, 0.002, 0.007), cx + sx * (len / 2 - P.clips.in), r.y0 + P.rail.flat + 0.001, back - P.rail.behind - P.rail.track - (lf.front ? 0.0075 : -0.0075), [0, k * 0.15, k * 0.5], V + 4);
      }
    });
    // the floor guide, in the middle where the doors overlap: its lip in front of the front door, and an upright behind each door
    if (hung && P.guide) {
      const gx = (ls[1].x0 + ls[0].x1) / 2, zs = [0.0015, ...ls.map(lf => lf.z + t + 0.0015)], end = S.depth;
      part(L(3), 'Floor guide', inKit, () => mergedBoxes([[0, 0, 0.0015, -end / 2, 0.012, 0.003, end], ...zs.map(z => [0, 0, 0.007, -z, 0.03, 0.014, 0.003])]), gx, r.y0, F, [0, k * 0.1, k * 0.7], V + 3);
      markAt(gx, r.y0 - 0.001, F - 0.004, 'The floor guide, its lip along the front edge');
    }
  }
}
/* What the maker's screws need drilled first (P: a kit), which its sheet doesn't say: Kobo's own advice, by the same table as for its
   other screws (pilotBit), in boards t thick of a material. rail: a short screw into a board's face; edge: a long one into a door's
   edge. The big kit's sheet doesn't give its screws' size either, so its bit is for a screw of 3.5 or 4 mm. */
function slidePilots(P, t, mat) {
  const own = (S) => ({ ...S, pilot: null }), short = own(P.screws ? P.screws[0] : { d: 0.0035, len: 0.016 }), long = P.screws ? own(P.screws[1]) : null;      // no pilot of their maker's
  return { rail: fitPilot(short, t, mat), edge: long ? { dia: pilotBit(long, mat), depth: long.len - 0.005 } : null };
}
const slideBits = (rows, t, mat) => rows.flatMap(({ S }) => { const p = slidePilots(S.part, t, mat); return [p.rail.dia, ...(p.edge ? [p.edge.dia] : [])]; });
/* The steps that put them on: SLIDE_STEPS of each kit there is. */
function slideSteps({ t, mat, slideRows }) {
  const out = [];
  for (const type of ['hung', 'rolling']) {
    const rows = slideRows.filter(x => x.S.part.type === type);
    if (!rows.length) continue;
    const { S } = rows[0], P = S.part, L = (i) => slideL(slideRows, type, i), at = slideRails(S, t).map(v => uMm(v)), pil = slidePilots(P, t, mat), many = rows.length > 1, bit = (p) => `${mmd(p.dia)} mm`;
    const cutTo = many ? 'to the length the Parts list gives' : `to ${uLen(S.rail, 'cut')}`, own = `${P.maker}’s sheet doesn’t say what to drill first, so this is Kobo’s advice`;
    const pull = hwRecess() ? 'Push a pull K6 into the hole in each door’s front; its sheet doesn’t say how it’s held, so if it’s loose, stick it in.' : '';
    if (type === 'hung') out.push(
      { text: `Cut the sliding doors’ two rails T1 ${cutTo} with a hacksaw and file the ends smooth. Screw them up under the board above${many ? ' each pair of doors' : ''}, side by side, their middle lines ${at[0]} and ${at[1]} back from its front edge, with the kit’s short screws through the holes in the rails. Drill ${bit(pil.rail)} first, no deeper than ${uMm(pil.rail.depth)} (${own}). Count those screws before you start: the floor guide and the stop take ${P.guide.screws + P.stop.screws} of them. The kit has ${P.screws[0].n[0]} to ${P.screws[0].n[1]}, and if they run out, any ${mmd(P.screws[0].d)} × ${mmd(P.screws[0].len)} mm wood screw does.` },
      { text: `Put a glider ${L(2)} at each end of each door’s top edge, in the middle of the edge and ${uMm(P.glider.in)} in from its side, and screw it down with one long screw. Drill ${bit(pil.edge)} first, ${uMm(pil.edge.depth)} deep and straight: into an edge, a screw with no hole splits the board (${own}). ${pull}` },
      { text: `Hook the rear door’s gliders into the rear rail with the door tilted, and swing it upright; then the front door, the left one, into the front rail. Set the floor guide ${L(3)} in the middle, where the doors overlap: screw its lip along the front edge of the board below, push an upright up against the back of each door, so the doors still run freely, screw each down with two screws, and cut off the rest of its strip with a knife. Then screw the stop ${L(4)} on the back of the front door, near its left side and two thirds of the way up, with two screws: it keeps one door from going right behind the other, where you couldn’t reach its pull.` });
    else {
      const n = P.railHoles.n[S.at] || null, gap = Math.max(0, t - P.rail.touchTo), G = P.guides, Wh = P.wheels;
      out.push(
        { text: `Cut the four rails ${L(1)} ${cutTo} with a hacksaw. Drill holes along the flat part of each, about every ${uLen(0.25, 'in')}${n && !many ? ` (the sheet has ${n} in a rail ${uLen(P.lengths[S.at], 'in')} long)` : ''}: ${mmd(P.railHoles.dia)} mm right through, then widened from inside to ${mmd(P.railHoles.head)} mm for the screw’s head, so it sits flush. Screw two up under the board above, their flat parts towards each other${gap > 5e-4 ? ` with ${uMm(gap)} between them` : ' and touching'}: the front one’s front edge ${at[0]} back from the front of the piece.` },
        { text: `Lay the sliding doors face down on something soft. On each one’s back, screw a guide ${L(2)} at each top corner, at least ${uMm(G.in)} in from the side, its upper screws ${uMm(G.down)} below the top edge: ${G.screws} screws each. Screw a wheel ${L(3)} at each bottom corner, at least ${uMm(Wh.in)} in from the side, its lower screws ${uMm(Wh.up)} above the bottom edge: ${Wh.screws[0]} screws for now. Each plate is its own template. ${P.maker} doesn’t give the screws’ size: measure one, and for 3.5 or 4 mm drill ${bit(pil.rail)} first, never right through the door (Kobo’s advice). ${pull}` },
        { text: `Put the doors in from the back forwards${S.n === 3 ? ': the left and the right one first, on the rear rails, then the middle one on the front rails' : ': the right one first, on the rear rails, then the left one on the front rails'}. Push a door’s guides up into its top rail with the door tilted, slip its bottom rail ${L(1)} under its wheels, and swing it upright with the rail. With all the doors in, screw the bottom rails down, straight below the top ones.` },
        { text: `Tilt each wheel’s plate until the door hangs level with the side of the piece, then put ${Wh.screws[1] - Wh.screws[0]} more screws in it. Push each guide up against its rail and tighten its screw. Wipe the rails clean. Stick a clip ${L(4)} on the bottom rail under each outer door’s outer wheel, its middle about ${uMm(P.clips.in)} from the rail’s end, drill ${mmd(P.clips.hole)} mm through its ${P.clips.screws} holes and screw it down: the wheel drops into it and the door stays shut.${S.n === 3 ? ' The sheet doesn’t say where the third one goes.' : ''}` });
    }
  }
  return out;
}
/* What they need bought: each row's kit, in the length that takes its rails, and a pull a door. */
function slideLines(rows, partLine) {
  if (!rows.length) return [];
  const by = new Map(), rp = hwRecess(), doors = rows.reduce((n, x) => n + x.S.n, 0);
  for (const { S } of rows) { const i = Math.max(0, S.at), key = `${S.part.id}|${i}`; by.set(key, { S, i, n: (by.get(key) || { n: 0 }).n + 1 }); }
  return [...[...by.values()].map(({ S, i, n }) => partLine(S.part, `rails ${uLen(S.part.lengths[i], 'cut')} long`, 'package', plural(n, 'kit'), n, { ref: S.part.refs[i], url: S.part.urls[i] })),
    ...(rp ? [partLine(rp, '', 'circle-dot', String(doors), doors)] : [])];
}
/* The step a cabinet's lights are fitted in: after its box (step), its drawers' three, its doors' two and its finish's (one when
   none was chosen; finishStepCount). */
const lastStep = (step, drawers, doors, finish = 1, lid = false, slide = 0) => step + (drawers ? 3 : 0) + (doors ? 2 : 0) + slide + (lid ? 2 : 0) + finish;

/* ---------- The finish ---------- */
/* How much of one board each coat of the finish covers, in m². part is a board as cabinetKit cuts it: { letter, role, a, b, t }, a and
   b its faces' long and short sides and t its thickness, in metres; role as the guide's looks read it ('carcass' the box's sides,
   top, bottom, shelves and plinth; 'front' a drawer's front; 'door' a door, a flap or a closed row's fixed front; 'box' a drawer's sides, front, back and bottom;
   'back' the back). It sets every tin Shopping counts.
   TODO(owner): which faces get the finish. As it stands: both faces of the box's boards and their front edge (the inside shows in an
   open row, and doing it all is simpler than masking), both faces and every edge of the fronts and doors, the back's front face (it
   shows in an open row), and the drawers' boxes left bare, as most makers leave them. Should the back count only behind open rows?
   The box's inside only where it shows? */
function finishFaces(part) {
  const face = part.a * part.b, edges = 2 * (part.a + part.b) * part.t;
  if (part.role === 'door' || part.role === 'front') return 2 * face + edges;
  if (part.role === 'carcass') return 2 * face + part.a * part.t;
  if (part.role === 'back') return face;
  return 0;
}
/* What a coat of each kind needs when no product of the library is chosen for it: the tin Kobo counts, how far a litre goes a coat
   (m²), the hours before the next coat, and an oil's minutes before the excess is wiped off. A library paint has its own (cleanPaint);
   the primer, oil and varnish are SUPPLIES' own, read on their makers' pages (docs/CATALOG.md, "Finishes"); where a range is given,
   the coverage is its low end and the wait its long end, so nobody runs short or paints too soon. null: as its tin says.
   - primer: Bruguer Preparación Universal Acrylic, 12-14 m²/L, the next coat after 2-5 h with a water-based enamel, but a week
     before a synthetic one (solventWait);
   - paint: any furniture paint, with no numbers of its own;
   - oil: PROA's teak oil, 7-12 m²/L, a coat a day; when to wipe the excess off is only in its data sheet;
   - varnish: Xylazel Barniz Interior al Agua, the next coat after about an hour; its page's coverage is broken and the listings
     disagree (10-18, 15-23 m²/L), so the generic 12. */
const FINISH_STUFF = {
  primer: { tinL: 0.75, coverage: 12, recoat: 5, solventWait: 168 },
  paint: { tinL: 0.75, coverage: 12, recoat: null },
  oil: { tinL: 0.75, coverage: 7, recoat: 24, wipe: null },
  varnish: { tinL: 0.75, coverage: 12, recoat: 1 },
};
const finishStuff = (l) => (l.kind === 'paint' && l.paint ? { ...FINISH_STUFF.paint, tinL: l.paint.tinL, coverage: l.paint.coverage, recoat: l.paint.recoat || null } : FINISH_STUFF[l.kind]);
const COATS = ['', 'one', 'two', 'three', 'four'];
/* Sheets of each grit in the sandpaper pack SUPPLIES.sand links (STEBRUAM: 3 of each of 14 grits, 120 to 3000; its listing, 2026-12-04). */
const SAND_EACH = 3;
/* How many steps a finish takes: one for the sanding, one for each coat. */
const finishStepCount = (fin) => Math.max(1, (fin.layers.some(l => l.kind === 'sand') ? 1 : 0) + fin.layers.filter(l => l.kind !== 'sand').length);
/* How much of a coat to buy: tins of its size, the litres for the area and its coats. */
function finishAmount(l, area) {
  const st = finishStuff(l), { litres, tins } = tinsFor(area, l.coats, st.coverage, st.tinL);
  return `${plural(tins, 'tin')} of ${uVol(st.tinL)} · ${uVol(litres, 1)} for ${uArea(area)}, ${plural(l.coats, 'coat')}`;
}
/* The grits to buy: the sanding's own, and 240 for a light sanding between coats of primer, paint or varnish. */
const finishGrits = (fin) => [...new Set([...fin.layers.filter(l => l.kind === 'sand').map(l => l.grit),
  ...(fin.layers.some(l => l.kind === 'primer' || ((l.kind === 'paint' || l.kind === 'varnish') && l.coats > 1)) ? [240] : [])])].sort((a, b) => a - b);
/* A finish's steps, after the piece is made: the sanding, then one step a coat, each after the last has dried. The drawers come out,
   the doors and flaps unclip from their plates and the knobs or handles come off first, so each is finished laid flat; they go back
   at the end of the last step. o: the board's material (mat), how many drawers and leaves on hinges, what the leaves are called
   (leafW), and whether there are knobs or handles. */
function finishSteps(fin, o) {
  const grain = o.mat === 'pine' || o.mat === 'plywood' || o.mat === 'osb', grits = fin.layers.filter(l => l.kind === 'sand').map(l => l.grit);
  // flat: on the parts before it's put together (make.finish.when 'before'): nothing to take off, and the edges that are glued kept bare.
  // A work stack's run (processes.js, runSteps) also says what it's on (it: "the doors"), and whether it starts the work on them (lead:
  // what comes off, the filler, the battens and the tape) and ends it (end: what goes back on); a finish alone does both.
  const flat = !!o.flat, it = o.it || (flat ? 'the parts' : 'it'), lead = o.lead !== false, end = o.end !== false, fill = o.fill !== false;
  const off = flat || !lead ? [] : [o.drawers && `take the drawer${o.drawers > 1 ? 's' : ''} out`, o.leaves && `unclip the ${o.leaves > 1 ? `${o.leafW}s` : o.leafW} from ${o.leaves > 1 ? 'their' : 'its'} plates`, o.slid && 'lift the sliding doors out',
    (o.knobs || o.handles) && `unscrew the ${o.knobs && o.handles ? 'knobs and handles' : o.knobs ? 'knobs' : 'handles'}`].filter(Boolean);
  // flat, the glued edges are taped after the sanding (sanding would go through tape put on first), and the coats go on a face at a time
  const tape = flat && lead && o.glued !== false ? ' Put masking tape along the edges and strips that get glued: glue doesn’t hold on paint, oil or varnish.' : '';
  const first = !lead ? '' : flat ? `Lay ${it} flat on battens, the faces that show up.`
    : `${off.length ? `${andList(off).replace(/^./, c => c.toUpperCase())}, so each is finished laid flat.${fill ? ' ' : ''}` : ''}${fill ? 'Fill the screw holes with wood filler, a little proud of the surface, and let it dry.' : ''}`;
  const along = grain ? ', along the grain' : '';
  const wait = (h) => (!h ? 'as long as its tin says' : h === 168 ? 'a week' : h === 24 ? 'a day' : h > 24 && h % 24 === 0 ? `${h / 24} days` : h === 1 ? 'an hour' : `${h} hours`);
  const spaced = (h) => (h ? `${wait(h)} apart` : 'as far apart as its tin says');
  // the primer's wait before the paint: a synthetic (solvent) enamel needs it a week; with any paint, the reader's tin decides which
  const paintL = fin.layers.find(l => l.kind === 'paint'), primed = (st) => (!paintL ? wait(st.recoat)
    : paintL.paint ? wait(paintL.paint.solvent ? st.solventWait : st.recoat) : `${wait(st.recoat)} (a week if the paint is a synthetic enamel)`);
  const steps = [];
  if (grits.length) steps.push(`${first ? `${first} ` : ''}Sand ${o.it || 'everything'} with the paper on the sanding block${along}: ${grits.length > 1 ? `${grits[0]} grit first, then ${andList(grits.slice(1).map(String))}` : `${grits[0]} grit`}, and round the sharp corners off a touch. Wipe the dust off with a damp cloth and let it dry.${tape}`);
  let sides = flat && lead;
  for (const l of fin.layers) {
    if (l.kind === 'sand') continue;
    const st = finishStuff(l), n = COATS[l.coats], many = l.coats > 1, pre = steps.length || !lead || !(first + tape) ? '' : `${first}${tape} `;
    const apart = many ? `, ${spaced(st.recoat)}` : '';
    // flat, said once, with the first coat and before any warning that ends the step
    const face = sides ? ' Do one face at a time: let it dry, then turn the parts over and do the other.' : '';
    sides = false;
    if (l.kind === 'primer') steps.push(`${pre}Prime ${it}: ${n} coat${many ? 's' : ''} of the primer, with the roller on the flat faces and the brush on the edges and in the corners${apart}${o.mat === 'mdf' && !many ? ', and a second on the cut edges, which soak it up' : ''}.${face} Let it dry ${primed(st)}, then sand it lightly with 240 grit and wipe the dust off.`);
    if (l.kind === 'paint') steps.push(`${pre}Paint ${it}: ${n} thin coat${many ? 's' : ''} of ${l.paint ? l.paint.name : 'the paint'}, with the roller on the flat faces and the brush on the edges and in the corners${apart}${many ? ', sanding lightly with 240 grit between coats and wiping the dust off' : ''}.${face} Thin coats dry smooth; thick ones run.`);
    if (l.kind === 'oil') steps.push(`${pre}Oil ${it}: wipe the oil on${along ? `${along},` : ''} with a lint-free cloth, leave it ${st.wipe ? `${st.wipe} minutes` : 'as long as its tin says'} to soak in, then wipe off what’s left on the surface${many ? `. ${n.replace(/^./, c => c.toUpperCase())} coats, ${spaced(st.recoat)}` : ''}.${face} Lay the oily cloths out flat outdoors to dry before throwing them away: screwed up, they can catch fire on their own.`);
    if (l.kind === 'varnish') steps.push(`${pre}Varnish ${it}: ${n} thin coat${many ? 's' : ''} of the varnish with the brush${along}${apart}${many ? ', sanding lightly with 240 grit between coats and wiping the dust off' : ''}.${face}`);
  }
  const back = flat || !end ? [] : [o.drawers && `put the drawer${o.drawers > 1 ? 's' : ''} back`, o.leaves && `clip the ${o.leaves > 1 ? `${o.leafW}s` : o.leafW} back on`, o.slid && 'put the sliding doors back in',
    (o.knobs || o.handles) && `screw the ${o.knobs && o.handles ? 'knobs and handles' : o.knobs ? 'knobs' : 'handles'} back on`].filter(Boolean);
  if (back.length) steps[steps.length - 1] += ` When it’s dry, ${andList(back)}.`;
  return steps.map(text => ({ text }));
}
/* What a finish needs in Shopping, in the place of the one paint-or-oil line: the filler, the sandpaper in its grits, then each coat's
   tins (a library paint by its own name and link, any furniture paint with none), and cloths for an oil. */
function finishLines(fin, area) {
  const grits = finishGrits(fin), out = [[SUPPLIES.filler, 'a small tub']];
  // a sheet for about 1.5 m² of each grit; the pack SUPPLIES.sand links has SAND_EACH of each of its grits, so more than that is packs
  const sheets = Math.max(1, Math.ceil(area / 1.5)), packs = Math.ceil(sheets / SAND_EACH);
  if (grits.length) out.push([[`Sandpaper, ${andList(grits.map(String))} grit`, ...SUPPLIES.sand.slice(1)], `${plural(sheets, 'sheet')} of each${packs > 1 ? `: ${packs} packs` : ''}`]);
  for (const l of fin.layers) {
    if (l.kind === 'sand') continue;
    const amount = finishAmount(l, area);
    out.push(l.kind === 'paint' ? paintLine(l, amount) : [SUPPLIES[l.kind], amount]);
    if (l.kind === 'oil') out.push([SUPPLIES.cloth, 'a pack']);
  }
  return out;
}
/* A paint coat's line in Shopping: a library paint by its own name and link, any furniture paint in its colour with none. */
const paintLine = (l, amount) => (l.paint
  ? [['Furniture paint', null, 'paintbrush'], amount, { url: l.paint.url, amazon: onAmazon(l.paint.url), maker: l.paint.shop || 'its shop', ref: l.paint.ref, item: [l.paint.shop, l.paint.name].filter(Boolean).join(' '), swatch: l.color }]
  : [['Furniture paint (an enamel), in your colour', null, 'paintbrush'], amount, { url: null, amazon: false, maker: null, swatch: l.color }]);
/* A layer as the Parts tab lists it: its name, and how much it takes or how it's done. */
function finishRow(l, area, mat) {
  if (l.kind === 'sand') return { title: `Sanding, ${l.grit} grit`, small: `On the sanding block${mat === 'pine' || mat === 'plywood' || mat === 'osb' ? ', along the grain' : ''}` };
  if (l.kind === 'paint') return { title: `Paint: ${l.paint ? l.paint.name : 'any furniture paint'}`, small: [l.paint && l.paint.shop, finishAmount(l, area)].filter(Boolean).join(' · ') };
  return { title: FINISH_KINDS[l.kind].name, small: finishAmount(l, area) };
}
/* Plain advice on a finish for the board it goes on, shown under its layers: what won't work, and what to do instead. */
function finishNotes(fin, mat) {
  if (!fin) return [];
  const has = (k) => fin.layers.some(l => l.kind === k), out = [];
  if (mat === 'melamine') out.push('Melamine-faced board comes finished: sanding, oil and varnish do nothing for it. To paint it, sand it lightly and use a primer made for melamine.');
  else if (mat === 'mdf' && !has('paint')) out.push('MDF has no grain to show, and it soaks oil and varnish up unevenly: paint it, over a primer.');
  else if (mat === 'mdf' && !has('primer')) out.push('Prime MDF before painting it: its cut edges soak paint up and dry rough.');
  if (!has('sand') && fin.layers.length) out.push('Sand it before the first coat: the finish shows every mark left on the boards.');
  if (has('paint') && has('oil')) out.push('Paint doesn’t stick to oiled wood, and oil can’t soak in through paint: keep one of them.');
  const paint = fin.layers.find(l => l.kind === 'paint');
  if (has('primer') && paint && paint.paint && paint.paint.solvent) out.push(`This paint is a synthetic enamel: it goes on a week after the water-based primer in Shopping, as the primer’s maker asks. A water-based enamel goes on ${FINISH_STUFF.primer.recoat} hours after it.`);
  if (has('oil') && has('varnish')) out.push('Most varnishes don’t grip oiled wood: keep one of them, or check the varnish’s tin says it goes over oil and let the oil cure a week first.');
  return out;
}
/* How a finish looks, for the guide's Real look and the room: painted in its colour, else the board itself, oiled (a little darker,
   with a soft sheen), varnished (a harder sheen) or bare; null with none chosen, as it always was. */
function finishLook(fin) {
  if (!fin) return null;
  const paint = fin.layers.find(l => l.kind === 'paint');
  return paint ? { kind: 'paint', color: paint.color } : { kind: fin.layers.some(l => l.kind === 'varnish') ? 'varnish' : fin.layers.some(l => l.kind === 'oil') ? 'oil' : 'bare', color: null };
}
/* The colour a cabinet's finish gives it in the room: its paint's, else its board's own (an oil darkens it a little); null without a
   finish, when the piece keeps the colour it has. */
function finishColor(p) {
  const look = isCabinet(p) ? workLook(p, { role: 'carcass' }) : finishLook(cleanFinishLayers(p && p.make && p.make.finish));
  if (!look) return null;
  if (look.kind === 'paint' || look.kind === 'film' || look.kind === 'fabric') return look.color;
  return boardHex(p, look);
}
/* Its board's own colour, a little darker under oil. */
function boardHex(p, look) {
  const b = boardOf('main', p.make.main), c = (BOARD_LOOK[b ? b.board.material : 'pine'] || BOARD_LOOK.pine).color, k = look && look.kind === 'oil' ? 0.88 : 1;
  return '#' + [16, 8, 0].map(s => Math.round(((c >> s) & 255) * k).toString(16).padStart(2, '0')).join('');
}
/* How wide the hole in the back is for a light's cable: the smallest bit with a listing of its own (BIT_DIA) that lets through the
   plug at the cable's converter end (the MINILED cable's male plug, across its corners: hardware.json, from its sheet). */
const LED_CABLE = hwParts('led').find(p => p.type === 'cable') || null;
const LED_PLUG = LED_CABLE && Array.isArray(LED_CABLE.male) ? Math.hypot(LED_CABLE.male[0], LED_CABLE.male[1]) : 0;
const LED_HOLE = Object.values(BIT_DIA).filter(v => v >= LED_PLUG - 1e-9).sort((a, b) => a - b)[0] ?? LED_PLUG;
/* "a 19" or "an 8": the article for a number of millimetres read out. */
const anMm = (n) => (/^(8|11|18)(\D|$)|^8\d/.test(String(n)) ? `an ${n}` : `a ${n}`);
/* What the guide calls a light, from the top down, as the drawers: "The light", "Top light", "Bottom light", "Middle light". */
const lightName = (i, n) => n === 1 ? 'The light' : i === 0 ? 'Top light' : i === n - 1 ? 'Bottom light' : n === 3 ? 'Middle light' : `Light ${i + 1} from the top`;
/* The lights' lines in Shopping (hwLed): the strip in its tone (sold by the reel), the profile's bars and their end caps, the driver for
   the watts and the switch. A part the library has in another ref (another tone, another driver's size) is bought by that ref, from
   the same page; the pack its maker sells applies only to the ref the library checked. */
function ledLines(led, leds, partLine) {
  if (!leds) return [];
  const n = led.n, tone = LAMP_TONES[led.tone], toneText = `${tone[0].toLowerCase()} white, ${tone[1]} K`, out = [];
  const reel = led.strip && hwNum(led.strip.reel), stripAmount = `${uRun(led.total)}${reel ? ` · sold in reels of ${uRun(reel, 0)}` : ''}`;
  out.push(led.strip && led.stripRef ? partLine(led.strip, toneText, 'lightbulb', stripAmount, 1, { ref: led.stripRef, amazon: null })
    : [[`LED strip, 24 V, about ${fmt1(led.strip ? hwNum(led.strip.wPerM) || 9.6 : 9.6)} W a metre, ${toneText}`, null, 'lightbulb'], uRun(led.total)]);
  if (led.profile) {
    const barLen = hwNum(led.profile.len);
    out.push(partLine(led.profile, '', 'package', `${plural(led.bars, 'bar')}${barLen ? ` of ${uRun(barLen, 2)}` : ''}`, led.bars));
    if (led.profile.endCapsRef) out.push([[`${led.profile.maker} ${led.profile.endCapsRef}, end caps for the profile`, '', 'package'], String(2 * n), { url: led.profile.url, amazon: false, maker: led.profile.maker }]);
  } else out.push([['Aluminium profile with a diffuser, for 24 V LED strip', null, 'package'], plural(n, 'piece')]);
  out.push(led.driver && led.driverRef ? (led.driverRef === led.driver.ref ? partLine(led.driver, `${led.driverW} W`, 'plug', '1', 1)
    : [[`${led.driver.maker} ${led.driverRef}, ${led.driver.name}, ${led.driverW} W`, '', 'plug'], '1', { url: led.driver.url, amazon: false, maker: led.driver.maker }])
    : [[`Plug-in LED driver, 24 V, at least ${Math.ceil(led.watts * LED_SPARE)} W`, null, 'plug'], '1']);
  out.push(led.sw ? partLine(led.sw, '', 'toggle-right', String(led.switches), led.switches) : [['Inline switch for 24 V LED strip', null, 'toggle-right'], String(led.switches)]);
  return out;
}
/* A list in words: "a", "a and b", "a, b and c". */
const andList = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0] || '');
/* What the guide calls a drawer, from the top down: "Top drawer", "Middle drawer", "Bottom drawer", or its number when there are more. */
const drawerName = (i, n) => n === 1 ? 'The drawer' : i === 0 ? 'Top drawer' : i === n - 1 ? 'Bottom drawer' : n === 3 ? 'Middle drawer' : `Drawer ${i + 1} from the top`;
/* How a kit's moving part (a kit's moves: a drawer sliding, later a door swinging or a light) goes from one position to another, the way
   its hardware moves it: 0 shut (or off), 1 open (or on), and below 0 pushed past shut. movePath gives the legs [to, ms, ease]:
   - plain: eased in and out, about half a second end to end;
   - soft (soft-close): opening is plain; shutting, it runs in until the damper catches it 15 % from shut, then glides the rest slowly;
   - push (push to open): opening from shut, it's pressed 4 mm in (2° for a door), springs out to 15 % and is pulled the rest of the way;
     shutting, it's pushed 4 mm past shut until the catch clicks, and comes back flush;
   - a flap comes down slowly on its stays, about a second, easing to level; it goes up as a door;
   - a light fades in a sixth of a second.
   A move stopped halfway and sent back goes plainly. moveAt(move, from, to, ms, still): where it is ms after it set off, and whether
   it's there; still (the reader asked for less motion) puts it there at once. */
const MOVE_EASE = { inOut: t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), out: t => 1 - (1 - t) ** 3, in: t => t * t };
function movePath(mv, from, to) {
  const span = Math.abs(to - from), opening = to > from;
  if (span < 1e-6) return [];
  if (mv.kind === 'light') return [[to, 150 * span, 'out']];
  const dip = mv.kind !== 'slide' ? 2 / (mv.angle || 100) : Math.min(0.1, 0.004 / Math.max(0.1, mv.dist || 0.4));
  if (mv.motion === 'push' && opening && from <= 0 && to >= 1) return [[-dip, 120, 'out'], [0.15, 180, 'out'], [to, 520, 'inOut']];
  if (mv.motion === 'push' && !opening && to <= 0 && from >= 1) return [[-dip, 420, 'inOut'], [0, 160, 'out']];
  if (mv.kind === 'flap' && opening && mv.motion !== 'push') return [[to, Math.max(250, 1000 * span), 'out']];
  if (mv.motion === 'soft' && !opening && to <= 0) return from > 0.15 ? [[0.15, Math.max(120, 300 * (from - 0.15) / 0.85), 'in'], [0, 600, 'out']] : [[0, 600 * from / 0.15, 'out']];
  return [[to, Math.max(150, 450 * span), 'inOut']];
}
function moveAt(mv, from, to, ms, still = false) {
  if (still) return { at: to, done: true };
  let at = from, t = Math.max(0, ms);
  for (const [end, len, ease] of movePath(mv, from, to)) {
    if (t < len) return { at: at + (end - at) * MOVE_EASE[ease](t / len), done: false };
    t -= len; at = end;
  }
  return { at: to, done: true };
}
/* Where a moving piece is when its move is at o (moveAt; 0 shut, 1 open, below 0 pushed past shut): a turn about an axis (x across,
   y up) through the point from, which then goes to to. The piece's place p goes to to + R(p − from), and it turns by R. Pure numbers,
   so the tests can follow each leaf:
   - a drawer (slide) goes out along z, as far as its runners let it;
   - a sliding door (glide) goes along x, in front of the next one or behind it (dist, below 0 to the left);
   - a door (swing) turns about its hinges' line (x, z) out of the front, dir -1 hung on the left, 1 on the right;
   - a flap turns about its bottom edge's line (y, z), its top coming out and down to level;
   - a lid turns the other way about its hinge line along the top (y, z), its front edge rising up and back to upright;
   - a folding door's first leaf turns like a door; its second (pc.leaf 1) turns as far the other way about the joint between the
     leaves (jx, jz: the middle of the gap, at their backs, where the centre hinges turn), which goes round with the first leaf. Its
     free edge runs along the front, and the leaves fold back to back, the joint coming out towards you. (About their front edges
     instead, the leaves' back corners would meet a few degrees in and the leaves pass through each other.)
   A light doesn't move. */
function movePose(mv, pc, o) {
  const at = (x, y, z) => [x, y, z], still = { axis: 'y', angle: 0, from: at(0, 0, 0), to: at(0, 0, 0) };
  if (!mv || !o || mv.kind === 'light') return still;
  if (mv.kind === 'slide') return { ...still, to: at(0, 0, o * mv.dist) };
  if (mv.kind === 'glide') return { ...still, to: at(o * mv.dist, 0, 0) };
  const a = o * (mv.angle || 0) * Math.PI / 180;
  if (mv.kind === 'flap') return { axis: 'x', angle: a, from: at(0, mv.y, mv.z), to: at(0, mv.y, mv.z) };
  if (mv.kind === 'lid') return { axis: 'x', angle: -a, from: at(0, mv.y, mv.z), to: at(0, mv.y, mv.z) };
  const turn = mv.dir * a, hinge = at(mv.x, 0, mv.z);
  if (mv.kind !== 'fold' || !pc || pc.leaf !== 1) return { axis: 'y', angle: turn, from: hinge, to: hinge };
  // the joint, carried round the first leaf's hinges: turning (dx, 0, dz) about y by turn gives (c dx + s dz, 0, −s dx + c dz)
  const dx = mv.jx - mv.x, dz = mv.jz - mv.z, c = Math.cos(turn), s = Math.sin(turn);
  return { axis: 'y', angle: -turn, from: at(mv.jx, 0, mv.jz), to: at(mv.x + c * dx + s * dz, 0, mv.z - s * dx + c * dz) };
}
/* A board with round holes through it: its face as a shape with the holes cut out, pushed out to its thickness and turned to lie as
   the board does (its thinnest side). c: the board's centre, holes: where they are in the piece, each with its radius. */
function holedBox(sx, sy, sz, c, holes) {
  const thin = sx <= sy && sx <= sz ? 'x' : sy <= sz ? 'y' : 'z', T = thin === 'x' ? sx : thin === 'y' ? sy : sz;
  const [A, B] = thin === 'x' ? [sz, sy] : thin === 'y' ? [sx, sz] : [sx, sy];
  const shape = new THREE.Shape([new THREE.Vector2(-A / 2, -B / 2), new THREE.Vector2(A / 2, -B / 2), new THREE.Vector2(A / 2, B / 2), new THREE.Vector2(-A / 2, B / 2)]);
  for (const o of holes) {
    const [a, b] = thin === 'x' ? [o.z - c.z, o.y - c.y] : thin === 'y' ? [o.x - c.x, o.z - c.z] : [o.x - c.x, o.y - c.y];
    shape.holes.push(new THREE.Path().absarc(a, b, o.r, 0, Math.PI * 2, true));
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: T, bevelEnabled: false, curveSegments: 24 }).translate(0, 0, -T / 2);
  return thin === 'y' ? g.rotateX(Math.PI / 2) : thin === 'x' ? g.rotateY(-Math.PI / 2) : g;   // the shape's (a, b) to (x, z), or (z, y)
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
/* Which of a kit's moves (which: their places in moves) can be open at once: one a row of sliding doors (row), the first of it asked
   for, as two of them stop each other. shut: what has to shut for them. */
function movesTogether(moves, which) {
  const seen = new Set(), go = which.filter(i => { const r = moves[i] && moves[i].kind === 'glide' ? moves[i].row : null; if (r === null) return true; if (seen.has(r)) return false; seen.add(r); return true; });
  return { go, shut: moves.map((m, i) => i).filter(i => moves[i].kind === 'glide' && seen.has(moves[i].row) && !go.includes(i)) };
}
/* A kit's pieces and its parts list, filled together: row counts one more of a kind (a letter), piece places one.
   all: where a fixing goes in the All view, when that's not where its step shows it (a dowel stays in the panel it was tapped into);
   from: where its dashed line starts there, when not at its place in the assembled piece (a screw's, at its panel's hole);
   whole: a finished piece used whole, drawn as one grey block that opens its own guide (its ref, its guide's address, its name). */
function kitParts() {
  const pieces = [], parts = new Map();
  const row = (letter, name, size, note, extra = null) => { const r = parts.get(letter) || { letter, name, size, note, count: 0, ...(extra || {}) }; r.count++; parts.set(letter, r); };
  // carry: what it holds up, for the Load look (kitLoads)
  const piece = (letter, geo, x, y, z, mv, step, { all = null, from = null, whole = null, carry = null } = {}) => pieces.push({ letter, geo, mat: new THREE.Matrix4().makeTranslation(x, y, z),
    move: new THREE.Vector3(...mv), step, ...(all ? { all: new THREE.Vector3(...all) } : {}), ...(from ? { from: new THREE.Vector3(...from) } : {}), ...(whole ? { whole } : {}), ...(carry ? { carry } : {}) });
  return { pieces, parts, row, piece, list: () => [...parts.values()].sort((a, b) => a.letter.localeCompare(b.letter)) };
}
const KALLAX_WALL = 'Fix it to the wall, so it can’t tip over: screw a corner bracket M inside each side, at the top at the back, with two short screws. Stand it where it goes, check it’s level and mark the wall through the brackets. At each mark drive a round-headed screw, with a plug if your wall needs one, its head left out; hang the wall plates on them, clip them into the brackets, tighten, and push the covers on.';
/* What IKEA says a KALLAX carries, in kg: each shelf (a cube's floor) and the top. IKEA's product pages ("Max. load/shelf: 13 kg") and
   its support article on KALLAX's loads (docs/CATALOG.md, "What it can carry"). */
const KALLAX_CARRY = { shelfKg: 13, topKg: 25 };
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
    title: p.name, sub: `${uDims(p.w, p.d, p.h)}, from IKEA’s booklets`, dims: uDims(p.w, p.d, p.h),
    finish: p.color || null,
    view: new THREE.Vector3(1.1, 0.75, 1.6),           // a three-quarter view from the front right, above it
    apart: 1,                                          // All opens fully apart: only then does nothing cover anything else
    stock: { kind: 'box', boxes, text },
    supplies: [[SUPPLIES.wall, '2'], [SUPPLIES.plugs, '2, if your wall needs them']], tools: IKEA_TOOLS.map(t => TOOLS[t]),
    bought: true,                                      // its price is the shop's, not what it costs to make
    photo: p.photo || null,                            // the shop's photo, for its line in Shopping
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
    if (kind === 'bottom' || kind === 'top') { piece('A', geo, x, y, z, MV[kind], kind === 'top' ? 5 : 1, { carry: kind === 'top' ? 'kx:top' : 'kx:cube' }); row('A', 'Top and bottom', size(sx, sz), `${mm(KALLAX_T)} mm panel`); }
    if (kind === 'side') { piece('B', geo, x, y, z, MV[x < 0 ? 'left' : 'right'], x < 0 ? 1 : 5); row('B', 'Sides', size(sy, sz), `${mm(KALLAX_T)} mm panel`); }
    if (kind === 'shelf') { ys = y; piece('C', geo, x, y, z, MV.shelf, 3, { carry: 'kx:cube' }); row('C', 'Middle shelf', size(sx, sz), `${mm(KALLAX_IN)} mm panel`); }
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
    // what IKEA says it carries (KALLAX_CARRY), for the Load look: a cube's shelf, and the top
    carry: { ...KALLAX_CARRY, cubeW: cube, topW: w, cubes: kx.rows * kx.cols },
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

/* ---------- What to buy ---------- */
/* How it's made's Shopping tab and its PDF: each thing to buy as a line. Its id stays the same for the same kit, so the lines someone
   takes off are remembered; group is the heading it goes under, icon a Lucide name (CAT_TOOL_ICONS) for fixings and tools, pic its
   picture (a board or a moulding drawn to its proportions, the shop's photo of a piece, a paint's colour, else that icon), small its measures or how
   many, price what a shop asks for all of it (null when Kobo has no price), url and ref the first place to buy it and links every
   place, first to last ({url, ref, note}: Amazon first, then its maker's own page, which sells it in its own packs). A line of boards
   or strips also says which cut plan is cut from it (cuts: 'main', 'back' or 'strips'), for the PDF's cut list. */
function shopLines(kit) {
  const st = kit.stock, lines = [], priced = (b) => !!b && b.price !== null && b.price !== undefined;
  const link = (url, ref, note = '') => (url ? [{ url, ref: ref || null, note }] : []);
  const packNote = (n) => (n > 1 ? `in packs of ${n}` : '');
  if (st.kind === 'sheets') {
    for (const [which, list, size] of [['main', st.list, st.main], ['back', st.thin, st.back]]) {
      if (!list.length) continue;
      const b = kit.boards && kit.boards[which];
      lines.push({ id: 'board:' + which, group: 'Boards', title: b ? b.name : which === 'main' ? 'Board' : 'Back board',
        small: `${plural(list.length, 'sheet')} · ${b ? boardText(b.board) : `${mm(size.len)} × ${mm(size.wid)} mm`}`,
        price: priced(b) ? list.length * b.price : null, url: b ? b.url : null, ref: b ? b.ref : null, cuts: which,
        links: b ? link(b.url, b.ref) : [], pic: b && b.board ? { board: b.board } : { icon: 'package' } });
    }
  }
  if (st.kind === 'strips') {
    const c = kit.cost[0];
    lines.push({ id: 'strips', group: 'Moulding', title: st.name, small: `${plural(st.list.length, 'strip')} of ${uRun(st.len)}`,
      price: c ? c.amount : null, url: c ? c.url : null, ref: c ? c.ref : null, cuts: 'strips',
      links: c ? link(c.url, c.ref) : [], pic: st.prof ? { profile: st.prof } : { icon: 'package' } });
  }
  if (st.kind === 'box') {
    const c = kit.cost[0];
    lines.push({ id: 'item', group: 'Furniture', title: c ? c.text : kit.title, small: st.boxes.map(b => `${b.name}, IKEA article ${b.art}`).join(' + '),
      price: c ? c.amount : null, url: c ? c.url : null, ref: c ? c.ref : null,
      links: c ? link(c.url, c.ref) : [], pic: kit.photo ? { photo: kit.photo } : { icon: 'package' } });
  }
  const fixings = st.kind === 'box' ? (st.boxes.length > 1 ? 'Not in the boxes' : 'Not in the box') : 'Fixings and supplies';
  // a part from the hardware library links to where that exact part is sold (its Amazon listing, tagged like the rest, or its maker's
  // page); a supply or a tool to its one product on Amazon, which the line names; one with nothing to buy (legs, a runner the library
  // lacks) to nothing. Never a search. None shows a price.
  // A shop's own product (a finish's paint from the library) carries its own ref, so its shop's affiliate tag applies.
  for (const [s, amount, part] of kit.supplies) {
    const buy = part || (s[1] ? { url: s[1][0], amazon: true, item: s[1][1] } : null), ref = buy ? buy.ref || (buy.amazon ? WORKSHOP_REF : null) : null;
    const packs = (buy && buy.packs) || {}, links = !buy ? [] : buy.amazon
      ? [...link(buy.url, ref, packNote(packs.amazon)), ...(buy.page && buy.page !== buy.url ? link(buy.page, null, packNote(packs.maker)) : [])]
      : link(buy.url, ref, packNote(packs.maker));
    lines.push({ id: 'fix:' + s[0], group: (part && part.group) || fixings, icon: s[2], pic: buy && buy.swatch ? { swatch: buy.swatch } : { icon: s[2] }, title: s[0], small: buy && buy.item ? `${amount} · ${buy.item}` : amount, price: null,
      url: buy ? buy.url : null, ref, amazon: !!(buy && buy.amazon), seller: buy && !buy.amazon ? buy.maker : null, links });
  }
  for (const tl of kit.tools) lines.push({ id: 'tool:' + tl[0], group: 'Tools', icon: tl[2], pic: { icon: tl[2] }, title: tl[0], small: tl[1] ? tl[1][1] : '', price: null,
    url: tl[1] ? tl[1][0] : null, ref: tl[1] ? WORKSHOP_REF : null, amazon: !!tl[1], links: tl[1] ? link(tl[1][0], WORKSHOP_REF) : [] });
  return lines;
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
   it, whichever takes fewer sheets (a back and three drawer bottoms fit one sheet across it, not along it); only along it when the
   board's grain must run along its parts (grain: keepGrain). Each sheet lists its cuts, x along the length and y across, each with
   the rectangle's own fields (its letter, its key); its rows (strips) as they were laid, and which way they run (dir: along or
   across the sheet), for the saw's order (sheetCuts). */
function sheetPlan(rects, SW, SH, kerf = 0.004, grain = false) {
  const along = shelfPlan(rects, SW, SH, kerf), across = grain ? null : shelfPlan(rects, SH, SW, kerf);
  const out = (list, dir) => list.map(s => ({ dir, rows: s.rows.map(r => ({ y: r.y, h: r.h })),
    cuts: dir === 'along' ? s.cuts : s.cuts.map(c => ({ ...c, x: c.y, y: c.x, w: c.h, h: c.w })) }));
  return across && across.length < along.length ? out(across, 'across') : out(along, 'along');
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
/* The saw's order on a sheet of sheetPlan's, as a panel saw cuts it: first the cuts between its strips (each right across what's
   left of the sheet), then in each strip the cuts between its parts, each followed by a trim where a part is narrower than its strip.
   Each cut is a line on the sheet (x along its length, y across, from x0, y0 to x1, y1, down the middle of the saw's kerf), its stage
   (rip, cross, trim) and which way it runs (way: along or across the sheet's length). Offcuts are cut off too, so each part ends up
   on its own. */
function sheetCuts(sheet, SW, SH, kerf = 0.004) {
  const across = sheet.dir === 'across', W = across ? SH : SW, H = across ? SW : SH, e = 1e-6;
  // in the plan's own frame (u along the strips, v across them), then back on the sheet
  const plan = sheet.cuts.map(c => (across ? { c, u: c.y, v: c.x, w: c.h, h: c.w } : { c, u: c.x, v: c.y, w: c.w, h: c.h }));
  const line = (u0, v0, u1, v1, stage, key) => {
    const [x0, y0, x1, y1] = across ? [v0, u0, v1, u1] : [u0, v0, u1, v1];
    return { x0, y0, x1, y1, stage, key, way: Math.abs(y1 - y0) < e ? 'along' : 'across' };
  };
  const out = [], rows = [...sheet.rows].sort((a, b) => a.y - b.y);
  for (const r of rows) if (r.y + r.h < H - e) out.push(line(0, Math.min(H, r.y + r.h + kerf / 2), W, Math.min(H, r.y + r.h + kerf / 2), 'rip'));
  for (const r of rows) {
    const inRow = plan.filter(p => Math.abs(p.v - r.y) < e).sort((a, b) => a.u - b.u);
    for (const p of inRow) {
      if (p.u + p.w < W - e) out.push(line(Math.min(W, p.u + p.w + kerf / 2), r.y, Math.min(W, p.u + p.w + kerf / 2), r.y + r.h, 'cross', p.c.key));
      if (p.h < r.h - e) out.push(line(p.u, Math.min(r.y + r.h, p.v + p.h + kerf / 2), p.u + p.w, Math.min(r.y + r.h, p.v + p.h + kerf / 2), 'trim', p.c.key));
    }
  }
  return out;
}
/* TODO(owner): whether a board's parts must keep its grain along their length, so the cut plan never lays them across the sheet
   (sheetPlan's `grain`). board: a board of the library (catalog.js, boardOf): its `material` ('pine', 'plywood', 'mdf', 'melamine',
   'osb', 'hardboard'), `len` and `wid`, and its `surface` when it has a printed one. Pine and plywood have a grain that shows and
   that a part's strength follows (a shelf bends less along it, BOARD_BEND); MDF and hardboard have none; a melamine printed with a
   wood has one that only shows. Keeping it can cost a sheet: Kobo's chest of drawers fits 2 either way, but a piece with long
   shelves across a narrow sheet may not. Until the owner writes it: never, which is the plan Kobo always made. */
function keepGrain(board) {
  return false;
}
/* The strips drawn to scale: each piece with its 45° ends (turned every other way, as they're cut), and what's left over. */
function stripsSvg(stock, square = false) {
  const W = 320, bh = 16, gap = 10, k = (W - 2) / stock.len, run = square ? 0 : 7;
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
