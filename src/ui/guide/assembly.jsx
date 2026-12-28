/* =====================================================================
   How it's made: an assembly booklet in 3D for what Kobo can take apart (kits.js says what a kit holds).
   - GuideHost (shell.jsx draws it over the page, always) opens the guide the address names: #piece=owner/id (a published piece) or
     #make=shop/product (a catalogue product), and the guides opened from the studio, which have no address (openAssembly).
   - The 3D has its own renderer, scene, camera and controls, made once and drawn on demand, never in a loop; the studio's room stops
     drawing while a guide is open (pauseRoom). The canvas lives in the stage; the steps, the slider and the panel are React.
   - Closing a guide at its own address goes back to where the person was (guideFrom); one opened from the studio closes back to it.
   ===================================================================== */
const ASM_MAT = {
  face: new THREE.MeshLambertMaterial({ color: 0xf6f4ef }),
  whole: new THREE.MeshLambertMaterial({ color: 0xc9c7c1 }),          // a finished piece used whole: grey, double-click for its guide
  wall: new THREE.MeshBasicMaterial({ color: 0xeceae4 }),
  edge: new THREE.LineBasicMaterial({ color: 0x141414 }),
  faint: new THREE.LineBasicMaterial({ color: 0x141414, transparent: true, opacity: 0.28 }),
  dash: new THREE.LineDashedMaterial({ color: 0x141414, dashSize: 0.02, gapSize: 0.014 }),
};
let asmNow = null, asmN = 0, asm = null, asmState = null, asmAnim = 0;

/* ---------- The looks ----------
   Drawing: the booklet's line drawing. Textured: the boards as they're cut (pine's grain, MDF, the hardboard back) with the lines and
   letters kept, for building it. Real: the piece finished and lit as the room lights it (its environment, a sun and its shadow), no lines
   or letters. Chosen at the stage's top right (UI_CONTROLS: display options), kept for the next guide on this device. */
const ASM_LOOKS = [['drawing', 'Drawing'], ['textured', 'Textured'], ['real', 'Real']];
const asmKeptLook = () => { try { const v = localStorage.getItem('kobo-guide-look'); return ASM_LOOKS.some(([k]) => k === v) ? v : 'drawing'; } catch (e) { return 'drawing'; } };
let asmLook = asmKeptLook();
/* A board's UVs in metres, along its long side: its grain runs the way a board's does, and is the same size on every part. */
function asmGrainUV(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv; if (!p || !n || !uv) return;
  geo.computeBoundingBox();
  const s = geo.boundingBox.getSize(new THREE.Vector3()), ext = [s.x, s.y, s.z], at = [i => p.getX(i), i => p.getY(i), i => p.getZ(i)];
  for (let i = 0; i < p.count; i++) {
    const ax = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))], k = ax.indexOf(Math.max(...ax));
    const [a, b] = [0, 1, 2].filter(j => j !== k), [u, v] = ext[a] >= ext[b] ? [a, b] : [b, a];
    uv.setXY(i, at[u](i), at[v](i));
  }
  uv.needsUpdate = true;
}
/* The board a piece is cut from, as the guide draws it (BOARD_LOOK, boardTexture in finish.js): the main board, or the back's for what's
   cut from the back board (thin); tint, the colour its material is drawn in over its texture (boardTint); paints: whether the piece's colour goes on it as paint (MDF, melamine, a frame's moulding) or as a
   stain into the grain. */
function asmBoardOf(kit, thin) {
  const main = kit.boards && kit.boards.main ? kit.boards.main.board.material : kit.wall ? 'pine' : 'melamine';
  const kind = thin ? (kit.boards && kit.boards.back ? kit.boards.back.board.material : 'hardboard') : main;
  return { kind, L: BOARD_LOOK[kind] || BOARD_LOOK.pine, tex: boardTexture(kind), tint: boardTint(kind), paints: !!kit.wall || main === 'mdf' || main === 'melamine' };
}
/* A board in Real as its work leaves it (look: a stack's end, or a stage of a part's timeline, processes.js): painted flat in its colour,
   a primer's white, covered in its film or fabric, the board oiled (a little darker, a soft sheen), varnished (a harder one) or bare;
   null, the board as it comes; room, the piece's colour (painted, or stained into the grain: B.paints); bought, a product's own colour
   and surface. B: asmBoardOf. Made new each time: its caller disposes it (the board's texture is shared and stays). */
function asmWorkMat(look, B) {
  if (!look) return new THREE.MeshStandardMaterial({ color: B.tint, map: B.tex, roughness: B.L.rough });
  if (look.kind === 'paint' || look.kind === 'primer') return std(look.color, look.kind === 'primer' ? 0.8 : 0.5);
  if (look.kind === 'film' || look.kind === 'fabric' || look.kind === 'bought') return surfaceMat(look.surface, look.color, (c) => std(c, look.kind === 'bought' ? 0.6 : 0.5), look.tile);
  if (look.kind === 'room') return B.paints ? std(look.color, 0.5) : oakLike(look.color);
  return new THREE.MeshStandardMaterial({ color: look.kind === 'oil' ? new THREE.Color(B.tint).multiplyScalar(0.88) : B.tint, map: B.tex,
    roughness: look.kind === 'varnish' ? 0.3 : look.kind === 'oil' ? 0.5 : B.L.rough });
}
/* A piece's materials in Textured and in Real (kits.js gives each piece its role, and thin for what's cut from the back board):
   - the box, its shelves and the fronts: the board in Textured; in Real where its work leaves it (the end of the stack it's in, in the
     Parts tab's Work: kit.work, processes.js: painted flat in its colour, covered in its film, or the board oiled, a little darker with
     a soft sheen, varnished, with a harder one, or bare), else
     the colour (kit.finish), painted on boards that take paint (MDF, melamine, a frame's moulding), stained into the grain on the
     others, as the room draws furniture (oakLike);
   - the drawers' boxes and the back: the board as it comes, in both;
   - the doors: as the fronts; the runners, hinges, latches, handles or knobs, screws and wall brackets: metal; castors: dark; legs: wood, the finish's in Real; a piece used whole: its finish;
   - a light (an LED strip in its profile): its own in every look, Drawing's too, since it takes its light's colour as it comes on (asmDraw).
   Made for each kit (into mats, disposed with it); the board textures are shared (boardTexture, finish.js). */
function asmLookMats(kit, pc, mats) {
  const mk = (m) => { mats.push(m); return m; }, fin = kit.finish || '#f3f2ed', role = pc.whole ? 'whole' : pc.role || 'carcass';
  const B = asmBoardOf(kit, pc.thin), tex = B.tex;
  const raw = () => ({ textured: mk(new THREE.MeshLambertMaterial({ color: B.tint, map: tex })), real: mk(asmWorkMat(null, B)) });
  const W = kit.work, si = W ? stackFor(W.stacks, { key: pc.key, role }) : -1;
  const look = W ? (si >= 0 ? W.ends[si].look : null) : kit.finishing && kit.finishing.look;
  const finished = () => mk(asmWorkMat(look || { kind: 'room', color: fin }, B));
  // a piece to look at (kits.js, productKit, modelKit): in its own colours, as the room draws it, not in Kobo's boards; a model's
  // pieces in their own colour each (tint), drawn from both sides where the room draws them so (double: a cot's curved end)
  // a product's surface (finish.js, SURFACES: a velvet's sheen, a bouclé's bump, a gloss that reflects): Real draws it as the room
  // does, Textured flat-lit with the same grain or bump
  const surfaced = (key, color) => {
    const real = surfaceMat(key, color, (c) => std(c, 0.6));
    return { textured: mk(new THREE.MeshLambertMaterial({ color, map: real.map || null, normalMap: real.normalMap || null,
      ...(real.normalScale ? { normalScale: real.normalScale.clone() } : {}) })), real: mk(real) };
  };
  if (role === 'model') {
    if (!pc.double) return pc.surface ? surfaced(pc.surface, pc.tint) : { textured: mk(new THREE.MeshLambertMaterial({ color: pc.tint })), real: mk(std(pc.tint, 0.6)) };
    const two = (m) => { m.side = THREE.DoubleSide; return mk(m); };
    return { drawing: two(ASM_MAT.face.clone()), textured: two(new THREE.MeshLambertMaterial({ color: pc.tint })), real: two(std(pc.tint, 0.6)) };
  }
  // a bought piece with a structure (productKit): each part as the room draws it (kit.slots: its work's look, else the shop's colour and
  // surface, the trim's when the shop gives one)
  const sl = kit.lookOnly && pc.slot && kit.slots ? kit.slots[pc.slot] : null;
  if (sl && sl.look) return { textured: mk(new THREE.MeshLambertMaterial({ color: sl.look.color })), real: mk(asmWorkMat(sl.look, B)) };
  if (sl) return sl.surface ? surfaced(sl.surface, sl.color || fin) : { textured: mk(new THREE.MeshLambertMaterial({ color: sl.color || fin })), real: mk(oakLike(sl.color || fin)) };
  if (kit.lookOnly && !['runner', 'pull', 'hinge', 'latch', 'stay', 'castor', 'light', 'bar'].includes(role)) return kit.surface ? surfaced(kit.surface, fin) : { textured: mk(new THREE.MeshLambertMaterial({ color: fin })), real: mk(oakLike(fin)) };
  switch (role) {
    case 'runner': case 'pull': case 'hinge': case 'latch': case 'stay': case 'screw': case 'bracket': case 'bar': return { textured: mk(new THREE.MeshLambertMaterial({ color: 0xa9a8a3 })),
      real: mk(new THREE.MeshStandardMaterial({ color: 0xb4b3ae, metalness: 0.75, roughness: 0.32 })) };
    // a frame's tubes and connectors, in their own colour (frame-kit.js)
    case 'tube': case 'joint': return { textured: mk(new THREE.MeshLambertMaterial({ color: pc.tint })), real: mk(new THREE.MeshStandardMaterial({ color: pc.tint, metalness: pc.tint === FRAME_HEX.bare ? 0.75 : 0.15, roughness: 0.4 })) };
    case 'castor': return { textured: mk(new THREE.MeshLambertMaterial({ color: 0x3d3d3b })), real: mk(std(0x303030, 0.6)) };
    case 'light': { const own = (m) => { m.userData.base = m.color.clone(); return mk(m); };
      return { drawing: own(new THREE.MeshLambertMaterial({ color: 0xf6f4ef })), textured: own(new THREE.MeshLambertMaterial({ color: 0xdedcd7 })),
        real: own(new THREE.MeshStandardMaterial({ color: 0xf1f0ec, roughness: 0.35, emissiveIntensity: 2.4 })) }; }
    case 'whole': return { textured: mk(new THREE.MeshLambertMaterial({ color: fin })), real: mk(std(fin, 0.5)) };
    case 'leg': { const pine = boardTexture('pine'), tint = boardTint('pine');
      return { textured: mk(new THREE.MeshLambertMaterial({ color: tint, map: pine })),
        real: look && look.kind === 'paint' ? mk(std(look.color, 0.5)) : look ? mk(new THREE.MeshStandardMaterial({ color: tint, map: pine, roughness: 0.55 })) : mk(oakLike(fin)) }; }
    // the back and the drawers' boxes are drawn finished when a stack names them, or the finish's own rule counts them (finishFaces)
    case 'box': case 'back': return look && partTakesWork(W ? W.stacks : [], si, role, pc.key) ? { textured: raw().textured, real: finished() } : raw();
    default: return { textured: raw().textured, real: finished() };
  }
}
function asmPickLook(v) {
  asmLook = v;
  // Load is a check, not a way of drawing it: the next guide opens in the look kept
  if (v !== 'load') try { localStorage.setItem('kobo-guide-look', v); } catch (e) { /* this browser keeps nothing: the look lasts until the page closes */ }
  asmApplyLook();
}
/* ---------- The Load look: what it can carry ----------
   Each part coloured by how much of its limit it uses with what goes in it (kitLoads, kits.js: green fine, amber near it, red over;
   light grey what Kobo doesn't check: the hardware, the sides, a part whose maker gives no load), and each board that carries something
   bent as it sags months on, drawn ASM_BEND times over so a millimetre shows. Only for what kitLoads can check: Kobo's cabinets and the
   KALLAX. What goes in it (LOAD_USES) is chosen on the Load card and kept on the device (kobo-load-use). */
const ASM_BEND = 10;
// at full strength: the stage's light pales them (red to pink); amber brighter than the stars' (#b77a0a), which turns to pine
const asmTint = (c) => new THREE.MeshLambertMaterial({ color: new THREE.Color(c) });
const ASM_LOAD = { ok: asmTint(K.accent), watch: asmTint('#e3a008'), over: asmTint(K.bad), none: new THREE.MeshLambertMaterial({ color: 0xe4e2dc }) };
const ASM_LOAD_SAYS = { ok: 'Fine', watch: 'Near its limit', over: 'Too much', unknown: 'Not given' };
// null until someone picks one: then a piece with drawers is shown with clothes in it, any other with books
let asmLoadUse = (() => { try { const v = localStorage.getItem('kobo-load-use'); return LOAD_USES[v] ? v : null; } catch (e) { return null; } })();
const asmUseFor = (kit) => asmLoadUse || ((kit.moves || []).some(m => m.kind === 'slide') ? 'clothes' : 'books');
function asmPickUse(k) {
  asmLoadUse = k;
  try { localStorage.setItem('kobo-load-use', k); } catch (e) { /* kept until the page closes */ }
}
/* A piece's verdict in the Load look: a cabinet's board by its key, a KALLAX panel by what it carries (its carry). */
const asmLoadOf = (pc, L) => (pc.key && L.of[pc.key]) || (pc.carry && L.of[pc.carry]) || null;
/* A board bent by sag (metres, at its middle), drawn ASM_BEND times over: its box cut into strips along its length (x, between the
   sides that hold it) and each strip let down on a uniformly loaded beam's curve, held at both ends, y/ymax = (16/5)(ξ − 2ξ³ + ξ⁴).
   A board with holes cut through it is drawn without them while it's bent. */
function asmBentGeo(geo, sag) {
  geo.computeBoundingBox();
  const s = geo.boundingBox.getSize(new THREE.Vector3()), c = geo.boundingBox.getCenter(new THREE.Vector3());
  const g = new THREE.BoxGeometry(s.x, s.y, s.z, 24, 1, 1).translate(c.x, c.y, c.z), p = g.attributes.position, x0 = c.x - s.x / 2;
  for (let i = 0; i < p.count; i++) { const xi = (p.getX(i) - x0) / s.x; p.setY(i, p.getY(i) - sag * ASM_BEND * 3.2 * (xi - 2 * xi ** 3 + xi ** 4)); }
  g.computeVertexNormals();
  return g;
}
/* Bend a piece for the Load look (L: kitLoads), or straighten it (L null). Its flat geometry and lines are kept to put back; the bent
   ones are made again when the sag changes, and go with the kit (asmDisposeLooks). */
function asmBend(pc, L) {
  const sag = L && pc.key ? L.bend[pc.key] || 0 : 0;
  if (!pc.flat) { if (!sag) return; pc.flat = { geo: pc.mesh.geometry, lines: pc.lines.geometry }; }
  if (pc.bent && pc.bent.sag !== sag) { pc.bent.geo.dispose(); pc.bent.lines.dispose(); pc.bent = null; }
  if (sag && !pc.bent) { const geo = asmBentGeo(pc.flat.geo, sag); pc.bent = { sag, geo, lines: new THREE.EdgesGeometry(geo, 25) }; }
  pc.mesh.geometry = sag ? pc.bent.geo : pc.flat.geo; pc.lines.geometry = sag ? pc.bent.lines : pc.flat.lines;
}
/* Put the chosen look on the scene: the pieces' materials and lines, the light, the shadow and its floor, and the letters (in asmDraw). */
function asmApplyLook() {
  const A = asm, st = asmState; if (!A || !st) return;
  // Load, on a kit Kobo can't check (kitLoads null), draws as the Drawing does
  // a part's timeline (asmTimelineOpen) shows it finished as it gets there: in Real, whatever look is chosen
  const look = st.look = st.tl ? 'real' : asmLook === 'load' && !st.loads ? 'drawing' : asmLook, real = look === 'real', L = look === 'load' ? st.loads : null;
  A.r.toneMapping = real ? THREE.NeutralToneMapping : THREE.NoToneMapping;
  if (real && !A.env) A.env = new THREE.PMREMGenerator(A.r).fromScene(new RoomEnvironment(), 0.04).texture;
  A.s.environment = real ? A.env : null;
  A.hemi.groundColor.set(real ? 0xcdbfa8 : 0xdcd8cf);
  A.amb.visible = real; A.sun.castShadow = real;
  A.ground.visible = real && !st.kit.wall; A.dashes.visible = !real;
  asmLight();
  for (const pc of st.pieces) {
    pc.mesh.material = L ? (pc.whole ? ASM_MAT.whole : pc.role === 'light' ? pc.looks.drawing : ASM_LOAD[asmLoadOf(pc, L)] || ASM_LOAD.none)
      : look === 'drawing' ? (pc.whole ? ASM_MAT.whole : pc.looks.drawing || ASM_MAT.face) : pc.looks[look];
    asmBend(pc, L);
    pc.lines.visible = !real; pc.mesh.castShadow = pc.mesh.receiveShadow = real;
    if (pc.dots) pc.dots.visible = !real && !L;           // a bent board's holes would float off it
    for (const sl of pc.slides || []) { sl.m.material = pc.mesh.material; sl.l.visible = !real; sl.m.castShadow = sl.m.receiveShadow = real; }
  }
  if (st.wall) { st.wall.material = real ? st.wallReal : ASM_MAT.wall; st.wall.receiveShadow = real; }
  asmDraw();
}
/* The stage's light: the look's, and in Real an evening while the piece's own lights are on, the room's light going down as they come
   up (the brightest of them sets how far: they fade). The shadow stays on, so nothing recompiles. Each strip's spot light shines
   down from under it in Real only, as bright as it's on; in Drawing and Textured a strip only takes its light's colour (asmDraw). */
const ASM_DAY = new THREE.Color(0xf2f2f0), ASM_NIGHT = new THREE.Color(0x2e2d2a), ASM_BG = new THREE.Color();
const ASM_LED_CD = 3;                                       // a strip's spot light, a metre of it (three's units, set by eye)
function asmLight() {
  const A = asm, st = asmState; if (!A || !st) return;
  const real = st.look === 'real', moves = st.kit.moves || [];
  const lit = real ? Math.max(0, ...moves.map((m, i) => (m.kind === 'light' ? st.open[i] || 0 : 0))) : 0, mix = (a, b) => a + (b - a) * lit;
  A.hemi.intensity = mix(real ? 1.4 : 2.1, 0.12); A.amb.intensity = mix(0.3, 0.02); A.sun.intensity = mix(real ? 2.4 : 1.1, 0.03);
  A.s.environmentIntensity = mix(0.35, 0.03);
  A.r.setClearColor(real ? ASM_BG.copy(ASM_DAY).lerp(ASM_NIGHT, lit) : ASM_BG.set(0xffffff), 1);
  for (const sp of st.spots) sp.light.intensity = real && sp.pc.obj.visible ? ASM_LED_CD * sp.len * (st.open[sp.pc.act] || 0) : 0;
}
/* The page the guide was opened from: where closing goes back to, and the page drawn under it (PageFor, shell.jsx). */
let guideFrom = 'explore';
function guideTrack() { const h = location.hash.replace(/^#/, ''); if (!parseRoute(h).guide) guideFrom = h || 'explore'; }
guideTrack();
window.addEventListener('hashchange', guideTrack);

/* ---------- The 3D ---------- */
/* The view's own renderer, scene, camera and controls, made the first time it opens; each time it opens its canvas is put in the stage. */
function asmKit() {
  if (asm) return asm;
  const r = new THREE.WebGLRenderer({ antialias: true });
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  r.setClearColor(0xffffff, 1);
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;      // only the Real look casts any (asmApplyLook)
  const s = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffffff, 1.1), hemi = new THREE.HemisphereLight(0xffffff, 0xdcd8cf, 2.1);
  const amb = new THREE.AmbientLight(0xffffff, 0.3), ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.16, depthWrite: false }));
  sun.position.set(1, 2, 3);
  const map = matchMedia('(max-width: 760px)').matches ? 1024 : 2048;      // a phone's sharper shadow isn't worth its time
  sun.shadow.mapSize.set(map, map); sun.shadow.radius = 4; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; ground.visible = false; amb.visible = false;
  s.add(hemi, amb, sun, sun.target, ground);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 100), ctl = new OrbitControls(cam, r.domElement);
  ctl.enableDamping = false;
  ctl.addEventListener('change', asmDraw);
  r.domElement.addEventListener('pointerdown', asmDown); r.domElement.addEventListener('pointerup', asmUp); r.domElement.addEventListener('pointermove', asmHover);
  r.domElement.addEventListener('pointercancel', asmCancel);
  const root = new THREE.Group(), dashes = new THREE.LineSegments(new THREE.BufferGeometry(), ASM_MAT.dash);
  s.add(root, dashes);
  asm = { r, s, cam, ctl, root, dashes, sun, hemi, amb, ground, env: null, el: null, ctrl: null, pad: 0 };
  return asm;
}
function asmResize() {
  const A = asm; if (!A || !A.el || !A.ctrl) return;
  const w = A.el.clientWidth, h = A.el.clientHeight; if (!w || !h) return;
  // the steps and the slider float over the bottom (two rows on a phone): the camera centres on the space above them
  const box = A.el.getBoundingClientRect(), ctl = A.ctrl.getBoundingClientRect();
  A.pad = Math.max(0, Math.min(h * 0.5, box.bottom - ctl.top + 8));
  A.r.setSize(w, h); A.cam.aspect = w / (h + A.pad); A.cam.setViewOffset(w, h + A.pad, 0, A.pad, w, h); A.cam.updateProjectionMatrix();
  if (asmState && asmState.tl) asmTimelineFrame();
  asmDraw();
}
/* Which pieces show, and how: every piece apart on the slider ("All", and the step that cuts them); in a step, those fixed in an
   earlier one in place (and faint), its own apart, the later ones not yet. Something made several times (the drawers) is shown
   being made once: its repeats wait for the next step. The steps on the parts alone (cutting, drilling, a finish put on flat: a
   step's boards) show only the boards, apart. */
function asmHow(pc, st) {
  const s = st.step, step = s && st.kit.steps[s - 1];
  if (s && step.boards) return pc.key ? 'apart' : 'hidden';
  if (!s || step.all) return 'apart';
  if (pc.step === s) return pc.rep ? 'hidden' : 'apart';
  return pc.step < s ? 'fixed' : 'hidden';
}
/* Which way a piece goes apart: its own move, or in All, where a fixing rides with its panel (a dowel in the panel it's tapped into). */
const asmApartBy = (pc, st) => (!st.step && pc.all ? pc.all : pc.move);
// a board's photo has come and replaced its drawn stand-in (boardTexture, finish.js): the guide open is drawn again to show it
onBoardPhotos(() => asmDraw());
function asmDraw() {
  const A = asm, st = asmState; if (!A || !st || !A.el) return;
  const dash = [], W = A.el.clientWidth, H = A.el.clientHeight;
  // the holes drilled at assembly (kits.js: kind 'joint') wait till then: not shown on the parts being cut, drilled or finished flat
  const prep = !!(st.step && st.kit.steps[st.step - 1] && st.kit.steps[st.step - 1].boards);
  for (const pc of st.pieces) {
    const how = pc.how = asmHow(pc, st), e = how === 'apart' ? st.e : 0, mv = asmApartBy(pc, st);
    if (pc.dots) for (const m of pc.dots.children) if (m.userData.hole.kind === 'joint') m.visible = !prep;
    pc.obj.visible = how !== 'hidden' && !(pc.role === 'screw' && st.look === 'real');
    pc.obj.position.copy(pc.base).addScaledVector(mv, e); pc.obj.quaternion.copy(pc.quat);      // its own turn (a timeline lays it flat)
    pc.lines.material = how === 'fixed' ? ASM_MAT.faint : ASM_MAT.edge;
    pc.at.copy(pc.home).addScaledVector(mv, e);
    // a part that moves (its move, kit.moves), where it is as far as it's open (movePose, kits.js): a drawer's box, front and knob out
    // towards the front, pressed a little in past shut on push-to-open runners, its runners' moving rails out with it (the middle one
    // half as far); a door turned about its hinges' line with its cups and knob, a flap about its bottom edge, a folding door's second
    // leaf the other way about the hinges joining it to the first; its letters with it
    const act = pc.act !== undefined ? st.kit.moves[pc.act] : null, o = act ? st.open[pc.act] || 0 : 0;
    if (act && act.kind !== 'light') {
      const P = movePose(act, pc, o), q = ASM_TURN.setFromAxisAngle(P.axis === 'x' ? ASM_ACROSS : ASM_UP, P.angle);
      const from = ASM_HINGE.set(...P.from), to = ASM_TO.set(...P.to);
      pc.obj.position.copy(pc.base).sub(from).applyQuaternion(q).add(to).addScaledVector(mv, e);
      pc.obj.quaternion.copy(q).multiply(pc.quat);
      pc.at.copy(pc.home).sub(from).applyQuaternion(q).add(to).addScaledVector(mv, e);
    }
    // being dragged (asmDragMove): up or down with what's fixed to it
    if (st.drag && st.drag.dy && st.drag.on(pc)) { pc.obj.position.y += st.drag.dy; pc.at.y += st.drag.dy; }
    // a light: its strip takes its light's colour as it comes on (and glows, in Real); its spot light goes where the strip is
    if (act && act.kind === 'light') {
      const m = pc.mesh.material, col = st.cols[pc.act];
      if (m.userData.base) m.color.copy(m.userData.base).lerp(col, o * 0.85);
      if (m.emissive) m.emissive.copy(col).multiplyScalar(o);
    }
    if (pc.slides) {
      const o = Math.max(0, st.open[pc.rail] || 0);
      for (const sl of pc.slides) { sl.o.visible = o > 0.002; sl.o.position.z = sl.z + o * st.kit.moves[pc.rail].dist * sl.f; sl.l.material = pc.lines.material; }
    }
    const from = !st.step && pc.from ? pc.home.clone().addScaledVector(pc.from, e) : pc.home.clone();      // in All, from its panel's hole
    if (how === 'apart' && e > 0.03 && pc.move.lengthSq() > 1e-6 && from.distanceToSquared(pc.at) > 1e-6) dash.push(from, pc.at.clone());
  }
  for (const sp of st.spots) { sp.light.position.copy(sp.pc.obj.position); sp.light.position.y -= sp.drop; sp.light.target.position.copy(sp.light.position); sp.light.target.position.y -= 1; }
  asmLight();
  if (st.tl) asmTimelineDraw(st);
  A.dashes.geometry.dispose();
  A.dashes.geometry = new THREE.BufferGeometry().setFromPoints(dash);
  A.dashes.computeLineDistances();
  A.r.render(A.s, A.cam);
  // one letter for each kind of piece, as a booklet does (the parts list gives how many): on the one nearest the eye, and only on
  // pieces coming apart, since those fixed in an earlier step had theirs then
  const v = new THREE.Vector3(), near = new Map();
  st.pieces.forEach((pc, i) => {
    const tag = st.tags[i]; if (!tag) return;
    v.copy(pc.at).project(A.cam);
    tag.hidden = true;
    if (pc.how !== 'apart' || v.z > 1 || st.look === 'real') return;       // Real is the finished piece: no letters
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
const ASM_UP = new THREE.Vector3(0, 1, 0), ASM_ACROSS = new THREE.Vector3(1, 0, 0), ASM_TURN = new THREE.Quaternion(), ASM_HINGE = new THREE.Vector3(), ASM_TO = new THREE.Vector3();
/* Glide the pieces apart (e: 0 together, 1 apart). */
function asmTo(e) {
  const st = asmState, from = st.e, t0 = performance.now();
  st.target = e;                                     // where it's heading: what a board or runner chosen meanwhile keeps
  cancelAnimationFrame(asmAnim);
  const tick = (now) => {
    if (asmState !== st) return;
    const k = Math.min(1, (now - t0) / 320);
    st.e = from + (e - from) * (1 - Math.pow(1 - k, 3)); st.setX(Math.round(st.e * 100));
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
/* Go to a step (0 is All): the pieces glide to e, or, by default, apart (in All, at least partly, or as far as the kit asks). */
function asmGoStep(s, e) {
  const st = asmState; if (!st) return;
  const opens = (k) => (k && st.kit.steps[k - 1].opens) || [];          // open on a step that works behind them, shut again after it
  asmPlay(opens(st.step), 0); asmPlay(opens(s), 1);
  st.step = s; st.setStep(s);
  asmTo(e ?? (s ? 1 : Math.max(st.e, st.kit.apart || 0.6)));
}
/* A board's holes drawn on it (kits.js: each { u, v, face, dia }, measured on the board's own frame): a thin disc on its face, in the
   board's own place (its geometry is centred on it), for each hole not cut through it in the 3D; one into an edge (a screw's, drilled
   at assembly: its normal, the way out of the edge) on that edge, in the middle of the board. Null when there are none. */
const ASM_HOLE = { kobo: new THREE.MeshBasicMaterial({ color: 0x141414 }), mine: new THREE.MeshBasicMaterial({ color: K.accent }) };
function asmHoleDots(pc) {
  const f = pc.frame, list = pc.holes.filter(o => !o.cut);
  if (!list.length) return null;
  const g = new THREE.Group();
  for (const o of list) {
    const at = fromPart(f, o.u, o.v, o.face), geo = new THREE.CylinderGeometry(o.dia / 2, o.dia / 2, 0.0006, o.dia > 0.02 ? 28 : 12);
    const ax = o.edge && o.normal ? o.normal.findIndex(c => c !== 0) : 'xyz'.indexOf(f.thin), out = o.edge && o.normal ? o.normal[ax] : f.faces.indexOf(o.face) === 0 ? -1 : 1;
    if (ax === 0) geo.rotateZ(Math.PI / 2); else if (ax === 2) geo.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(geo, o.kind === 'mine' ? ASM_HOLE.mine : ASM_HOLE.kobo), lift = 0.0004 * out;
    m.position.set(at.x - f.c[0], at.y - f.c[1], at.z - f.c[2]);
    m.position.setComponent(ax, m.position.getComponent(ax) + lift);
    m.userData.hole = o;
    g.add(m);
  }
  return g;
}
/* Build the scene for a kit in the shared renderer. Returns the state the drawing works from. */
function asmBuild(kit, tags, setStep, setX) {
  const A = asm;
  asmDisposeLooks();
  disposeTree(A.root); A.root.clear();
  const size = kit.wall ? Math.max(kit.wall.w, kit.wall.h) : Math.max(...kit.pieces.map(pc => pc.move.length()), 0.3);
  ASM_MAT.dash.dashSize = size * 0.025; ASM_MAT.dash.gapSize = size * 0.018;
  const mats = [];
  let wall = null;
  if (kit.wall) {                                    // the wall, and the frame's outline pencilled on it
    const { w, h } = kit.wall;
    wall = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.5, h + 0.5), ASM_MAT.wall);
    wall.position.z = -0.001; A.root.add(wall);
    const ol = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => new THREE.Vector3(x, y, 0.0005))),
      new THREE.LineDashedMaterial({ color: 0x6a6a66, dashSize: 0.02, gapSize: 0.012 }));
    ol.material.userData.own = true; ol.computeLineDistances(); A.root.add(ol);
  }
  const hardware = new Set(['runner', 'pull', 'castor', 'hinge', 'latch', 'light', 'stay', 'screw', 'bracket', 'bar']);
  const pieces = kit.pieces.map(pc => {
    const geo = pc.geo(), obj = new THREE.Group(), lines = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 25), ASM_MAT.edge);
    // laid in metres for a grain or a cover's bump: a model's pieces only when they have a surface, or a part a timeline may cover
    if (!pc.whole && !hardware.has(pc.role) && (pc.role !== 'model' || pc.surface || pc.slot)) asmGrainUV(geo);
    const mesh = new THREE.Mesh(geo, pc.whole ? ASM_MAT.whole : ASM_MAT.face);
    obj.add(mesh, lines);
    const dots = pc.holes && pc.frame ? asmHoleDots(pc) : null;
    if (dots) obj.add(dots);
    // a runner's moving rails, drawn only when its drawer opens (not parts: the list counts the runner once): the inner one goes
    // with the drawer; full-extension runners have a middle one that goes half as far
    let slides = null;
    if (pc.rail !== undefined && kit.moves && kit.moves[pc.rail]) {
      geo.computeBoundingBox();
      const s = geo.boundingBox.getSize(new THREE.Vector3()), c = geo.boundingBox.getCenter(new THREE.Vector3());
      const slide = (kx, ky, f) => {
        const g = new THREE.BoxGeometry(s.x * kx, s.y * ky, s.z), o = new THREE.Group(), m = new THREE.Mesh(g, mesh.material), l = new THREE.LineSegments(new THREE.EdgesGeometry(g), ASM_MAT.edge);
        o.add(m, l); o.position.copy(c); o.visible = false; obj.add(o);
        return { o, m, l, f, z: c.z };
      };
      slides = [slide(0.55, 0.7, 1), ...(kit.moves[pc.rail].partial ? [] : [slide(0.8, 0.85, 0.5)])];
    }
    const base = new THREE.Vector3(), quat = new THREE.Quaternion(), scale = new THREE.Vector3();
    pc.mat.decompose(base, quat, scale); obj.quaternion.copy(quat);
    geo.computeBoundingBox();
    const home = geo.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(pc.mat);
    A.root.add(obj);
    return { ...pc, obj, mesh, lines, slides, dots, looks: asmLookMats(kit, pc, mats), base, quat, home, at: home.clone() };
  });
  // the Real look's sun and its shadow: aimed at the piece, wide enough for it all the way apart; on the floor, or on the wall for a frame
  A.root.updateMatrixWorld(true);
  const sunFor = { box: new THREE.Box3().setFromObject(A.root), size, wall: !!kit.wall };
  asmSunFor(sunFor);
  const wallReal = wall ? std(0xeceae4, 0.95) : null;
  if (wallReal) mats.push(wallReal);
  const n = (kit.moves || []).length;
  // each light's colour (LAMP_TONES, as the room's lamps), and a spot light under each strip, aimed down, reaching about as far as its
  // row is tall and a half: no shadow, so it also lights what's below the shelf under it, which is fine for a guide
  const cols = (kit.moves || []).map(m => (m.kind === 'light' ? new THREE.Color(...LAMP_TONES[LAMP_TONES[m.tone] ? m.tone : 'warm'][2]) : null));
  const spots = pieces.filter(pc => pc.role === 'light' && pc.act !== undefined).map(pc => {
    const m = kit.moves[pc.act], light = new THREE.SpotLight(cols[pc.act], 0, Math.max(0.4, (m.h || 0.3) * 1.6), 1.2, 0.85, 2);
    A.root.add(light, light.target);
    return { pc, light, len: m.len || 0.5, drop: 0.008 };
  });
  // loads: what it can carry with what goes in it (kitLoads), set by the view (AsmBody) for the Load look
  return { kit, step: 0, e: 0, pieces, tags, setStep, setX, mats, wall, wallReal, look: asmLook, cols, spots, loads: null, sunFor, tl: null, setTl: null,
    open: Array(n).fill(0), openTo: Array(n).fill(0), go: Array(n).fill(null), setMoving: null };
}
/* The Real look's sun aimed at what's in box, its shadow wide enough for it and size more (how far it comes apart), and the floor that
   catches it; on a wall, the sun from the front. */
function asmSunFor({ box, size, wall }) {
  const A = asm, c = box.getCenter(new THREE.Vector3()), R = Math.max(0.3, box.getSize(new THREE.Vector3()).length() / 2) + size;
  A.sun.target.position.copy(c);
  A.sun.position.copy(c).add(new THREE.Vector3(wall ? 0.5 : 1, wall ? 1.1 : 2.2, wall ? 3 : 1.6).normalize().multiplyScalar(R * 3));
  Object.assign(A.sun.shadow.camera, { left: -R * 1.6, right: R * 1.6, top: R * 1.6, bottom: -R * 1.6, near: R * 0.5, far: R * 6 });
  A.sun.shadow.camera.updateProjectionMatrix();
  A.ground.scale.set(R * 8, R * 8, 1); A.ground.position.set(c.x, 0, c.z);
}
/* Open or shut a kit's moving parts (which: their moves' indices, kit.moves; to: 1 open, 0 shut), each the way its hardware moves it
   (moveAt, kits.js), on its own frame while the slider's glide goes on (not asmAnim). One sent back halfway turns round from where it
   is. The controls hear where each is heading (setMoving). Someone who asked for less motion sees them there at once. */
let asmMoveAnim = 0;
function asmPlay(which, to) {
  const st = asmState; if (!st || !st.open.length) return;
  const t0 = performance.now(), send = (list, end) => { for (const i of list) if (i >= 0 && i < st.open.length && st.openTo[i] !== end) { st.openTo[i] = end; st.go[i] = { from: st.open[i], t0 }; } };
  // of a row's sliding doors, only one is open at a time (movesTogether, kits.js)
  const { go, shut } = to ? movesTogether(st.kit.moves, which) : { go: which, shut: [] };
  send(shut, 0); send(go, to);
  if (st.setMoving) st.setMoving([...st.openTo]);
  cancelAnimationFrame(asmMoveAnim);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tick = (now) => {
    if (asmState !== st) return;
    let moving = false;
    st.go.forEach((g, i) => {
      if (!g) return;
      const r = moveAt(st.kit.moves[i], g.from, st.openTo[i], now - g.t0, still);
      st.open[i] = r.at;
      if (r.done) st.go[i] = null; else moving = true;
    });
    asmDraw();
    if (moving) asmMoveAnim = requestAnimationFrame(tick);
  };
  asmMoveAnim = requestAnimationFrame(tick);
}
/* Each kind of move's icons, shut and open (or off and on). */
const ASM_MOVE_ICONS = { slide: [PanelBottomCloseIcon, PanelBottomOpenIcon], swing: [DoorClosedIcon, DoorOpenIcon], glide: [DoorClosedIcon, DoorOpenIcon], fold: [DoorClosedIcon, DoorOpenIcon],
  flap: [PanelTopCloseIcon, PanelTopOpenIcon], lid: [PackageIcon, PackageOpenIcon], light: [LightbulbOffIcon, LightbulbIcon] };
/* The ray under the pointer, and the piece it meets first (and where), so a drawer behind a side panel isn't reached through it. */
function asmRay(e) {
  const A = asm, b = A.r.domElement.getBoundingClientRect(), ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1), A.cam);
  return ray;
}
function asmHit(e) {
  const A = asm, st = asmState; if (!A || !st) return null;
  const hit = asmRay(e).intersectObjects(st.pieces.filter(pc => pc.obj.visible).map(pc => pc.mesh), false)[0];
  const pc = hit && st.pieces.find(x => x.mesh === hit.object);
  return pc ? { pc, point: hit.point.clone() } : null;
}
const asmPick = (e) => { const h = asmHit(e); return h ? h.pc : null; };
/* A tap (not a drag that turns the view) on a part that moves (a drawer) opens or shuts it at once; on a board of a Kobo cabinet that
   doesn't move, it opens the board's drawing (drawing.jsx), once it's clear no second tap is coming (ASM_TWICE). Two taps in that time
   near the same spot (a double click, or a double tap on a phone, where the canvas takes every touch for the view and the browser's
   own dblclick isn't sure to come) open the part's timeline (asmTimelineOpen), or a whole piece's own guide (asmWhole). The pointer
   shows which parts do something. */
let asmPress = null, asmTap = null;
const ASM_TWICE = 300, ASM_TWICE_PX = 20;
const asmTappable = (st, pc) => !!pc && (pc.act !== undefined || (!!pc.key && !!st.kit.partList));
/* Dragging in the 3D, in someone's own piece with its parts together: a shelf up or down (dragShelf in design.js; the shelves behind
   the doors too, with the doors open), a drawer's front or a door to another row (dragRow; with everything shut). What's fixed to it
   (its screws: group) goes with it, and a label says what it will be. A press on one holds the view still: up or down more than
   ASM_DRAG px drags it, sideways hands the press back to the view (which turns from where the press began). Let go: the design is
   saved (kit.choose: one step of the studio's undo) and the guide built again, its parts named after their rows so the maker's holes
   go with them. */
const ASM_DRAG = 4;
function asmDragOf(st, pc) {
  const kit = st.kit;
  if (!pc || !pc.key || !kit.choose || !kit.design || !asmNow || asmNow.kit !== kit || st.e > 0.02 || st.tl) return null;
  if (/^(shelf:r\d+|inner:r\d+:\d)$/.test(pc.key)) return dragShelf(kit.design, pc.key, pc.frame.c[1], kit.t) ? { kind: 'shelf', key: pc.key } : null;
  const m = /^(?:drawer:(r\d+):face|door:(r\d+):\d|front:(r\d+))$/.exec(pc.key);
  return m && st.open.every(o => Math.abs(o) < 0.01) ? { kind: 'row', id: m[1] || m[2] || m[3] } : null;
}
function asmDown(e) {
  asmPress = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;
  const A = asm, st = asmState; if (!asmPress || !A || !st) return;
  const hit = asmHit(e), g = hit && asmDragOf(st, hit.pc);
  if (!g) return;
  // the drag runs on an upright plane through where it was pressed, facing the eye
  const n = new THREE.Vector3().subVectors(A.cam.position, hit.point); n.y = 0;
  if (n.lengthSq() < 1e-8) n.set(0, 0, 1);
  asmPress.grab = { ...g, pc: hit.pc, plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n.normalize(), hit.point), y0: hit.point.y, on: false };
  A.ctl.enabled = false;
}
function asmDragMove(e, p, g) {
  const A = asm, st = asmState, kit = st.kit, dx = e.clientX - p.x, dy = e.clientY - p.y;
  if (!g.on) {
    if (Math.abs(dy) > ASM_DRAG && Math.abs(dy) >= Math.abs(dx)) g.on = true;
    else { if (Math.abs(dx) > ASM_DRAG) { p.grab = null; A.ctl.enabled = true; } return; }
  }
  const q = asmRay(e).ray.intersectPlane(g.plane, new THREE.Vector3()); if (!q) return;
  const y = g.pc.frame.c[1] + q.y - g.y0;
  A.r.domElement.style.cursor = 'grabbing';
  if (g.kind === 'shelf') {
    const r = dragShelf(kit.design, g.key, y, kit.t);
    g.result = r && Math.abs(r.y - g.pc.frame.c[1]) > 1e-6 ? r : null;
    st.drag = { on: (pc) => pc.key === g.key || pc.group === g.key, dy: r ? r.y - g.pc.frame.c[1] : 0 };
    asmTip(e, r ? `${uLen(r.spaces[0], 'cut')} above, ${uLen(r.spaces[1], 'cut')} below` : 'There’s no room to move this shelf');
  } else {
    // the row it lands in: the one its middle is over now (from the top)
    const lay = solveRows(kit.design, kit.t), rows = lay.rows, top = rows[0].y1, bottom = rows[rows.length - 1].y0, at = Math.min(top, Math.max(bottom, y));
    const ids = designIds(kit.design.rows), from = ids.indexOf(g.id), to = Math.max(0, rows.findIndex(r => at >= r.y0 - 1e-9 && at <= r.y1 + 1e-9));
    g.to = to;
    // with it: its row's boards and their screws, and what opens with it (its knob, its runners, its hinges: the same move)
    const pre = `${/^drawer:/.test(g.pc.key) ? 'drawer' : 'door'}:${g.id}:`, mv = g.pc.act;
    st.drag = { on: (pc) => (pc.key || pc.group || '').startsWith(pre) || (mv !== undefined && (pc.act === mv || pc.rail === mv)), dy: at - g.pc.frame.c[1] };
    asmTip(e, to === from ? 'It stays in its row' : `To row ${to + 1} of ${rows.length}, from the top`);
  }
  asmDraw();
}
function asmDragEnd(g) {
  const st = asmState; if (!st) return;
  const kit = st.kit, design = g.kind === 'shelf' ? g.result && g.result.design : g.to !== undefined ? dragRow(kit.design, g.id, g.to) : null;
  st.drag = null; asmTipHide();
  if (!design || !kit.choose || !asmNow || asmNow.kit !== kit) { asmDraw(); return; }
  kit.choose({ spec: cleanLayout(designWithIds(design)) });
  openAssembly(kit.source(), true);
}
function asmCancel() {
  const A = asm, st = asmState; asmPress = null;
  if (A) A.ctl.enabled = true;
  if (st && st.drag) { st.drag = null; asmTipHide(); asmDraw(); }
}
/* The label beside the pointer while something is dragged. */
function asmTip(e, text) {
  const A = asm; if (!A || !A.el) return;
  let t = A.tip;
  if (!t) {
    t = A.tip = document.createElement('div'); t.setAttribute('role', 'status');
    Object.assign(t.style, { position: 'absolute', zIndex: 3, pointerEvents: 'none', whiteSpace: 'nowrap', padding: '4px 8px', borderRadius: '6px',
      background: K.fg, color: '#fff', font: `600 12.5px ${K.mono}` });
  }
  if (t.parentNode !== A.el) A.el.appendChild(t);
  const b = A.el.getBoundingClientRect();
  t.textContent = text; t.style.left = `${Math.min(e.clientX - b.left + 14, b.width - 10 - t.offsetWidth)}px`; t.style.top = `${Math.max(4, e.clientY - b.top - 36)}px`; t.hidden = false;
}
function asmTipHide() { if (asm && asm.tip) asm.tip.hidden = true; }
function asmUp(e) {
  const st = asmState, p = asmPress, A = asm; asmPress = null;
  if (A) A.ctl.enabled = true;
  if (p && p.grab && p.grab.on) { asmDragEnd(p.grab); return; }
  if (!st || !p || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 5) return;
  const pc = asmPick(e), now = performance.now(), was = asmTap;
  if (was) clearTimeout(was.wait);
  asmTap = { x: e.clientX, y: e.clientY, t: now, wait: 0 };
  if (was && now - was.t < ASM_TWICE && Math.hypot(e.clientX - was.x, e.clientY - was.y) < ASM_TWICE_PX) { asmTap = null; asmTwice(pc); return; }
  if (st.tl) return;                                 // while a timeline shows, one tap does nothing: two open another part's
  if (pc && pc.act !== undefined) asmPlay([pc.act], st.openTo[pc.act] === 1 ? 0 : 1);
  else if (pc && pc.key && st.kit.partList) {
    const kit = st.kit, key = pc.key;
    asmTap.wait = setTimeout(() => { asmTap = null; if (asmState === st && !st.tl && asmNow && asmNow.kit === kit) partDialog(kit, key); }, ASM_TWICE);
  }
}
/* Two taps on a part: its timeline, from the sheet it's cut from (a board of a Kobo cabinet), or what's done to it (a bought piece's
   cover or legs, in its 3D view); a whole piece's own guide. */
function asmTwice(pc) {
  const st = asmState; if (!pc || !st) return;
  if (pc.whole) asmWhole(pc.whole);
  else if (st.kit.lookOnly) { if (pc.slot && st.kit.product) asmTimelineSlot(pc.slot); }
  else if (pc.key) asmTimelineOpen(pc.key);
}
const asmTimed = (st, pc) => !!pc && (st.kit.lookOnly ? !!pc.slot && !!st.kit.product
  : !!pc.key && !!pc.frame && !!st.kit.work && !!st.kit.stock && st.kit.stock.kind === 'sheets');
function asmHover(e) {
  const A = asm, st = asmState; if (!A || !st) return;
  const p = asmPress;
  if (p && p.grab && (e.buttons & 1)) { asmDragMove(e, p, p.grab); return; }
  if (e.buttons || e.pointerType === 'touch') return;
  const pc = asmPick(e);
  A.r.domElement.style.cursor = asmDragOf(st, pc) ? 'grab' : asmTappable(st, pc) && !st.tl ? 'pointer' : '';
  A.r.domElement.title = !asmTimed(st, pc) || (st.tl && st.tl.key === (st.kit.lookOnly ? 'slot:' + pc.slot : pc.key)) ? ''
    : st.kit.lookOnly ? 'Double-click to see what’s done to it' : 'Double-click to see it made';
}
/* The materials the last kit's looks were made of (asmLookMats), and its boards bent in the Load look (asmBend: each put back flat
   first, so the flat ones go with disposeTree, the scene's own). */
function asmDisposeLooks() {
  const st = asmState; if (!st || !st.mats) return;
  for (const m of st.mats) m.dispose();
  st.mats = [];
  for (const pc of st.pieces) if (pc.flat) asmBend(pc, null);
}
/* A whole piece's guide: at its own address when this guide has one (Back comes back), otherwise opened over this one (from a room's
   piece), which closing it brings back. */
function asmWhole(w) {
  const st = asmState;
  if (st && st.kit.route) { location.hash = '#' + w.route; return; }
  const p = allProducts().find(x => x.ref === w.ref), kit = p && canTakeApart(p) ? pieceKit(JSON.parse(JSON.stringify(p))) : null;
  if (!kit) { toast('Kobo can’t show how that one is made.'); return; }
  kit.back = st ? st.kit : null; openAssembly(kit);
}

/* ---------- A part's timeline: from the board as bought to its place in the piece ----------
   Two taps on a board of a Kobo cabinet (asmTwice) show it being made, in the guide's own 3D (partTimeline, processes.js): the sheet
   it's cut from with every part pencilled on it and this one picked out; the saw's cuts drawn in, in the order a saw makes them
   (sheetCuts, kits.js), the part lifting out as the rest of the sheet sinks away; the part laid flat (layFlat), drilled, its coats
   and films on it as its stack puts them (each stage's look, from the stack's cache); then into its place as the rest of the piece
   fades in, and what's done to it put together. The card under it (AsmTimeline) scrolls through the stages and the scroll drives the
   3D between them (asmTimelineAt), so scrolling back undoes it. It shows everything put together and shut, in Real; closing it puts
   back the step, how far apart, what was open, the camera and the look. */
const asmStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const asmEase = (k) => k * k * (3 - 2 * k);
const asmClamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ASM_TL_FILL = 0.35;                  // how strongly the part shows on its sheet, before it's cut out
function asmTimelineOpen(key) {
  const A = asm, st = asmState; if (!A || !st) return false;
  const data = partTimeline(st.kit, key), pc = data && data.stages.length > 1 && st.pieces.find(p => p.key === key && p.frame);
  if (!pc) return false;
  if (st.tl) asmTimelineClose(true);
  cancelAnimationFrame(asmAnim); cancelAnimationFrame(asmMoveAnim); asmTipHide();
  const kit = st.kit, saved = { step: st.step, e: st.target ?? st.e, open: [...st.openTo], cam: A.cam.position.clone(), target: A.ctl.target.clone(), near: A.cam.near, far: A.cam.far };
  // everything put together and shut, in All: where it's measured from
  st.drag = null; st.step = 0; st.setStep(0); st.e = st.target = 0; st.setX(0);
  st.open = st.open.map(() => 0); st.openTo = st.open.slice(); st.go = st.go.map(() => null);
  if (st.setMoving) st.setMoving(st.openTo.slice());
  asmDraw();
  A.root.updateMatrixWorld(true);
  const whole = new THREE.Box3().setFromObject(A.root), c = whole.getCenter(new THREE.Vector3()), V = THREE.Vector3;
  // the sheet, flat on the floor under the piece: its length along x, the cuts measured from its corner (sheet coordinates: x along
  // its length, y across it)
  const S = data.sheet, cut = data.part.cut, t = S.t, ox = c.x - S.len / 2, oz = c.z - S.wid / 2, own = [];
  const made = (o) => { own.push(o); return o; };
  const sheetGeo = made(new THREE.BoxGeometry(S.len, t, S.wid)); asmGrainUV(sheetGeo);
  const sheet = new THREE.Mesh(sheetGeo); sheet.position.set(c.x, t / 2, c.z); sheet.receiveShadow = true;
  const P = (x, y, up = 0) => new V(ox + x, t + 0.0008 + up, oz + y);
  const rect = (r) => [P(r.x, r.y), P(r.x + r.w, r.y), P(r.x + r.w, r.y), P(r.x + r.w, r.y + r.h), P(r.x + r.w, r.y + r.h), P(r.x, r.y + r.h), P(r.x, r.y + r.h), P(r.x, r.y)];
  const lines = (pts, color) => new THREE.LineSegments(made(new THREE.BufferGeometry().setFromPoints(pts)), made(new THREE.LineBasicMaterial({ color, transparent: true })));
  const pencil = lines(S.cuts.filter(x => !x.me).flatMap(rect), 0x8d8b85), mine = lines(rect(cut), K.accent);
  const saw = lines(S.saw.flatMap(x => [P(x.x0, x.y0, 0.0003), P(x.x1, x.y1, 0.0003)]), K.fg), sawAt = saw.geometry.attributes.position.array.slice();
  const fill = new THREE.Mesh(made(new THREE.PlaneGeometry(cut.w, cut.h).rotateX(-Math.PI / 2)), made(new THREE.MeshBasicMaterial({ color: K.accent, transparent: true, opacity: ASM_TL_FILL, depthWrite: false })));
  fill.position.set(ox + cut.x + cut.w / 2, t + 0.0005, oz + cut.y + cut.h / 2);
  fill.renderOrder = 1;          // after the sheet: both are see-through, and sorted by distance the sheet could paint over it
  const g = new THREE.Group(); g.add(sheet, fill, pencil, mine, saw); A.s.add(g);
  // the part: flat where it was cut (its thickness up, the face with its holes up), or in its place in the piece
  const m = layFlat(pc.frame, cut, pc.holes).m, qFlat = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1));
  const spot = new V(ox + cut.x + cut.w / 2, t / 2, oz + cut.y + cut.h / 2);
  const flat = { pos: spot.clone().sub(pc.home.clone().sub(pc.base).applyQuaternion(qFlat)), quat: qFlat.clone().multiply(pc.quat) };
  const built = { pos: pc.base.clone(), quat: pc.quat.clone() }, R = Math.max(0.2, whole.getSize(new V()).length() / 2);
  // what the camera frames at each pose: the sheet, the part, the piece
  const frames = { sheet: { c: new V(c.x, t / 2, c.z), r: Math.hypot(S.len, S.wid) / 2 }, flat: { c: spot, r: Math.max(0.15, Math.hypot(cut.w, cut.h) / 2) }, built: { c, r: R } };
  // the parts in its stack that take what it takes (the rest of the box, when it's the box's side): drawn as it is, once together
  const W = kit.work, roleOf = (p) => p.role || 'carcass', si = stackFor(W.stacks, { key, role: roleOf(pc) }), takes = partTakesWork(W.stacks, si, roleOf(pc), key);
  const mates = new Set(st.pieces.filter(p => p !== pc && p.frame && p.key && stackFor(W.stacks, { key: p.key, role: roleOf(p) }) === si && partTakesWork(W.stacks, si, roleOf(p), p.key) === takes));
  // a board with holes cut through it (a light's cable) is a plain board until they're drilled
  const geo = pc.mesh.geometry; let plain = null;
  if (pc.holes.some(h => h.cut)) {
    geo.computeBoundingBox();
    const sz = geo.boundingBox.getSize(new V()), cc = geo.boundingBox.getCenter(new V());
    plain = new THREE.BoxGeometry(sz.x, sz.y, sz.z).translate(cc.x, cc.y, cc.z); asmGrainUV(plain);
  }
  // looking down on the sheet a little more than a guide usually does (35° at least), from the same side
  const away = A.cam.position.distanceTo(A.ctl.target), dir = A.cam.position.clone().sub(A.ctl.target).normalize(), lift = Math.sin(35 * Math.PI / 180);
  if (dir.y < lift) { const hz = Math.hypot(dir.x, dir.z) || 1, k = Math.cos(Math.asin(lift)); dir.set(dir.x / hz * k, lift, dir.z / hz * k); }
  A.cam.position.copy(A.ctl.target).addScaledVector(dir, away);
  const at = (kind) => data.stages.findIndex(x => (kind === 'built' ? x.pose === 'built' : x.kind === kind));
  st.tl = { key, data, pc, at: 0, saved, g, sheet, fill, lines: [pencil, mine, saw], saw, sawAt, own, flat, built, frames, mates, geo, plain,
    ci: Math.max(1, at('cut')), ai: at('built'), di: at('drill'), arc: R * 0.35, mats: new Map(), touched: new Map(), board: asmBoardOf(kit, pc.thin),
    fin: kit.finish || '#f3f2ed', zoom: 1, lastDist: 0 };
  // the sun and its floor wide enough for the sheet
  g.updateMatrixWorld(true);
  asmSunFor({ box: whole.clone().union(new THREE.Box3().setFromObject(g)), size: 0.2, wall: false });
  asmApplyLook();
  asmTimelineFrame();
  asmDraw();
  if (st.setTl) st.setTl({ key, data });
  return true;
}
/* A bought piece's part (slot: its cover or body, its legs or frame; productTimeline) from as the shop sells it through what's done to
   it, in its 3D view: only its looks change, nothing moves or hides. The camera keeps its angle and backs off to fit the whole piece
   above the card (put back on closing). A part with nothing done to it says so instead. */
function asmTimelineSlot(slot) {
  const A = asm, st = asmState; if (!A || !st) return false;
  const p = st.kit.product, data = p ? productTimeline(p, slot) : null, pcs = data ? st.pieces.filter(x => x.slot === slot) : [];
  if (!pcs.length) return false;
  if (data.stages.length < 2) { toast(`${data.part.name} is as ${p.shop || 'its shop'} sells it. Paint it, wrap it or re-cover it from its panel in a room.`); return false; }
  if (st.tl) asmTimelineClose(true);
  asmTipHide();
  A.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(A.root), c = box.getCenter(new THREE.Vector3()), r = Math.max(0.05, box.getSize(new THREE.Vector3()).length() / 2);
  const saved = { cam: A.cam.position.clone(), target: A.ctl.target.clone(), near: A.cam.near, far: A.cam.far };
  st.tl = { key: 'slot:' + slot, slot, data, pcs, at: 0, mats: new Map(), board: asmBoardOf(st.kit, false), saved,
    frames: { built: { c, r } }, zoom: 1, lastDist: 0 };
  asmApplyLook();
  if (st.setTl) st.setTl({ key: st.tl.key, data });
  return true;
}
/* A stage's look on one of the part's pieces: as its work or its shop gives it (asmWorkMat), else (a trim the shop gives no colour)
   as the view drew it. Each keeps its colour to blend from. */
function asmTlSlotMat(T, look, pc) {
  let byPc = T.mats.get(look);
  if (!byPc) T.mats.set(look, byPc = new Map());
  let m = byPc.get(pc);
  // the last stage is how the view drew it (its work's look, in the room's own shades): closing changes nothing
  const last = look === T.data.stages[T.data.stages.length - 1].look;
  if (!m) { m = look && look.color && !last ? asmWorkMat(look, T.board) : pc.looks.real.clone(); m.userData.from = m.color.clone(); byPc.set(pc, m); }
  return m;
}
/* A stage's look as a material (asmWorkMat), made once for each look: for the part, the parts it's drawn with (mates: faded in on
   their own) and the sheet (fading, and pushed back a hair so the part lying in it wins). Each keeps its colour to blend from. */
function asmTlMat(T, look, which) {
  let e = T.mats.get(look);
  if (!e) {
    const part = asmWorkMat(look && look.kind === 'room' ? { ...look, color: look.color || T.fin } : look, T.board);
    part.userData.from = part.color.clone();
    T.mats.set(look, e = { part });
  }
  if (!e[which]) {
    const m = e[which] = e.part.clone(); m.userData.from = e.part.userData.from;
    if (which === 'sheet') Object.assign(m, { transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  }
  return e[which];
}
/* Between two stages' looks at f: the first's material until halfway and the second's after, its colour blending all the way. */
function asmTlBlend(T, L0, L1, f, which) {
  const m = asmTlMat(T, f < 0.5 ? L0 : L1, which);
  m.color.copy(asmTlMat(T, L0, 'part').userData.from).lerp(asmTlMat(T, L1, 'part').userData.from, f);
  return m;
}
/* A material faded to o (0 gone, 1 as it was), kept as it was to put back on closing. */
function asmTlFade(T, m, o) {
  if (!T.touched.has(m)) T.touched.set(m, { transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite });
  const was = T.touched.get(m), see = o < 1 || was.transparent;
  if (m.transparent !== see) { m.transparent = see; m.needsUpdate = true; }
  m.opacity = was.opacity * o; m.depthWrite = o < 1 ? false : was.depthWrite;
}
/* Where the timeline is (T.at, stages from 0, between them while it's scrolled), drawn over asmDraw's pass. */
function asmTimelineDraw(st) {
  const T = st.tl, { pc, data } = T, stages = data.stages, n = stages.length;
  const a = asmClamp(T.at, 0, n - 1), i = Math.min(n - 2, Math.floor(a)), f0 = a - i, f = asmStill() ? Math.round(f0) : f0, x = i + f;
  const S0 = stages[i], S1 = stages[i + 1];
  if (T.slot) {                                      // a bought piece's part: its looks, blended between two stages
    for (const p of T.pcs) {
      const m = asmTlSlotMat(T, f < 0.5 ? S0.look : S1.look, p);
      m.color.copy(asmTlSlotMat(T, S0.look, p).userData.from).lerp(asmTlSlotMat(T, S1.look, p).userData.from, f);
      p.mesh.material = m;
    }
    return;
  }
  // how far into stage k it is, between the fractions lo and hi of the way there from the one before
  const into = (k, lo = 0, hi = 1) => (k < 0 ? 1 : asmClamp((x - (k - 1) - lo) / (hi - lo), 0, 1));
  const sawn = into(T.ci, 0, 0.6), gone = into(T.ci, 0.6, 1), together = asmEase(into(T.ai)), drilled = T.di >= 0 ? asmEase(into(T.di)) : 1, joined = asmEase(into(T.ai, 0.4, 1));
  // the sheet: its look while it's still whole (a film put on before the cut), the saw's lines drawn in, then sinking away
  T.g.visible = gone < 1;
  if (T.g.visible) {
    const k = Math.min(i, T.ci - 1), mat = i < T.ci - 1 ? asmTlBlend(T, S0.look, S1.look, f, 'sheet') : asmTlBlend(T, stages[k].look, stages[k].look, 0, 'sheet');
    T.sheet.material = mat; mat.opacity = 1 - gone; T.sheet.position.y = T.data.sheet.t * (0.5 - 1.5 * gone); T.sheet.castShadow = gone < 0.5;
    for (const l of T.lines) l.material.opacity = 1 - gone;
    T.fill.material.opacity = ASM_TL_FILL * (1 - gone);
    const pos = T.saw.geometry.attributes.position, arr = pos.array, ns = arr.length / 6, k2 = sawn * ns, full = Math.floor(k2), fr = k2 - full;
    arr.set(T.sawAt);
    if (full < ns && fr > 0) for (let j = 0; j < 3; j++) arr[full * 6 + 3 + j] = T.sawAt[full * 6 + j] + (T.sawAt[full * 6 + 3 + j] - T.sawAt[full * 6 + j]) * fr;
    pos.needsUpdate = true; T.saw.geometry.setDrawRange(0, (full + (fr > 0 ? 1 : 0)) * 2);
  }
  // the part: in the sheet until it's cut free, flat, then into its place along an arc
  pc.obj.visible = x >= T.ci - 1 + 0.6;
  pc.mesh.material = asmTlBlend(T, S0.look, S1.look, f, 'part');
  pc.mesh.geometry = T.plain && (T.di < 0 || x < T.di - 0.5) ? T.plain : T.geo;
  pc.mesh.castShadow = pc.mesh.receiveShadow = true;
  const P0 = S0.pose === 'built' ? T.built : T.flat, P1 = S1.pose === 'built' ? T.built : T.flat, e = asmEase(f);
  pc.obj.position.copy(P0.pos).lerp(P1.pos, e); pc.obj.quaternion.copy(P0.quat).slerp(P1.quat, e);
  if (P0 !== P1) pc.obj.position.y += Math.sin(Math.PI * e) * T.arc;
  // its holes: drilled at the drill, the ones drilled as it's clamped once it's together
  if (pc.dots) {
    pc.dots.visible = true;
    for (const d of pc.dots.children) { const k = d.userData.hole.kind === 'joint' ? joined : drilled; d.scale.setScalar(Math.max(1e-3, k)); d.visible = k > 0.01; }
  }
  // the rest of the piece, fading in as it goes together; its stack's parts as this one is
  for (const p of st.pieces) {
    if (p === pc || !p.obj.visible) continue;
    if (together <= 0.001) { p.obj.visible = false; continue; }
    if (T.mates.has(p)) p.mesh.material = asmTlBlend(T, S0.look, S1.look, f, 'mates');
    asmTlFade(T, p.mesh.material, together);
    p.mesh.castShadow = together > 0.5; p.mesh.receiveShadow = true;
  }
}
/* The camera on where the timeline is: the sheet, the part, the piece, each framed in the space above the card, from where the person
   looks from (the way they turned it), as near as they zoomed it (T.zoom: their distance over the last one set). */
function asmTimelineFrame() {
  const A = asm, st = asmState, T = st && st.tl; if (!T || !A.el) return;
  const stages = T.data.stages, n = stages.length, a = asmClamp(T.at, 0, n - 1), i = Math.min(n - 2, Math.floor(a)), f = a - i;
  const F0 = T.frames[stages[i].pose], F1 = T.frames[stages[i + 1].pose];
  const k = i === T.ci - 1 ? asmClamp((f - 0.6) / 0.4, 0, 1) : f, e = asmStill() ? Math.round(k) : asmEase(k);
  const c = F0.c.clone().lerp(F1.c, e), r = F0.r * Math.pow(F1.r / F0.r, e);
  const was = A.cam.position.distanceTo(A.ctl.target);
  if (T.lastDist && Math.abs(was - T.lastDist) > 1e-4) T.zoom = asmClamp(T.zoom * was / T.lastDist, 0.3, 3);
  const h = A.el.clientHeight || 1, pad = A.pad || 0, tv = Math.tan(THREE.MathUtils.degToRad(A.cam.fov) / 2);
  const half = Math.min(Math.atan(tv * Math.max(0.2, (h - pad) / (h + pad))), Math.atan(tv * A.cam.aspect));
  const dist = r / Math.sin(half) * 1.06 * T.zoom, dir = A.cam.position.clone().sub(A.ctl.target);
  if (dir.lengthSq() < 1e-12) dir.set(0, 1, 1);
  dir.normalize();
  A.ctl.target.copy(c); A.cam.position.copy(c).addScaledVector(dir, dist); A.cam.lookAt(c);
  A.cam.near = dist / 100; A.cam.far = dist * 20; A.cam.updateProjectionMatrix();
  T.lastDist = dist;
}
/* Scrolled to at (stages from 0; between two while it's moving). */
function asmTimelineAt(at) {
  const st = asmState, T = st && st.tl; if (!T) return;
  T.at = at; asmTimelineFrame(); asmDraw();
}
/* Close the timeline: what it made disposed, what it changed put back. quiet: the scene is being built again or taken down, so
   nothing is drawn. */
function asmTimelineClose(quiet = false) {
  const A = asm, st = asmState, T = st && st.tl; if (!A || !T) return;
  st.tl = null;
  if (T.slot) {
    for (const byPc of T.mats.values()) for (const m of byPc.values()) m.dispose();
    A.cam.position.copy(T.saved.cam); A.ctl.target.copy(T.saved.target); A.cam.near = T.saved.near; A.cam.far = T.saved.far;
    A.cam.updateProjectionMatrix(); A.ctl.update();
    if (st.setTl) st.setTl(null);
    if (!quiet) asmApplyLook();
    return;
  }
  A.s.remove(T.g);
  for (const o of T.own) o.dispose();
  for (const e of T.mats.values()) for (const m of Object.values(e)) m.dispose();
  for (const [m, was] of T.touched) { Object.assign(m, was); m.needsUpdate = true; }
  T.pc.mesh.geometry = T.geo; if (T.plain) T.plain.dispose();
  if (T.pc.dots) for (const d of T.pc.dots.children) { d.scale.setScalar(1); d.visible = true; }
  const s = T.saved;
  st.step = s.step; st.setStep(s.step); st.e = st.target = s.e; st.setX(Math.round(s.e * 100));
  st.open = s.open.slice(); st.openTo = s.open.slice();
  if (st.setMoving) st.setMoving(s.open.slice());
  A.cam.position.copy(s.cam); A.ctl.target.copy(s.target); A.cam.near = s.near; A.cam.far = s.far; A.cam.lookAt(s.target); A.cam.updateProjectionMatrix();
  asmSunFor(st.sunFor);
  if (st.setTl) st.setTl(null);
  if (!quiet) asmApplyLook();
}

/* ---------- Opening and closing ---------- */
/* Open the view on a kit; the room stops drawing until it closes. keep: the same thing made again (another board chosen), so the
   step, the slider, the camera and the panel's scroll stay where they were. */
function openAssembly(kit, keep = false) {
  if (!kit) return;
  asmNow = { kit, keep: !!keep && !!asmNow, n: ++asmN };
  render();
}
/* Close the view: back to the guide it was opened over (a whole piece's, from a project's), or out of it. A guide at its own address
   (kit.route: a published piece, a catalogue product's) goes back to where the person was before; fromRoute: the address already
   changed (Back, another link), so it's left as it is. */
function closeAssembly(fromRoute = false) {
  const kit = asmNow && asmNow.kit; if (!kit) return;
  if (kit.back && !fromRoute) { openAssembly(kit.back); return; }
  asmNow = null; render();
  if (kit.route && !fromRoute) location.hash = '#' + guideFrom;
}
/* A guide that can't open: say why and take the address back to where it came from (replacing it, so Back isn't trapped). */
function guideLeave(msg) {
  trackFail('guide_missing'); toast(msg);
  history.replaceState(null, '', location.pathname + '#' + guideFrom);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
/* A published piece's page: How it's made for it, read-only, with its maker's words and links on top. */
async function guideLoadPiece(g) {
  if (!piecesOn()) { guideLeave('Furniture projects open in Kobo on the web.'); return null; }
  loadPieces();
  let r = null;
  try { r = await S.cloud.pieces.open(g.owner, g.id); } catch (e) { r = null; }
  const pc = r && r.doc ? cleanPiece(r.doc) : null;
  if (!pc || !canTakeApart(pc.p)) { guideLeave(r ? 'This piece can’t be shown here.' : 'This piece isn’t in Explore any more.'); return null; }
  const kit = pieceKit(pc.p), by = str(r.ownerName, 60) || 'someone', route = `piece=${g.owner}/${g.id}`;
  kit.title = pc.name; kit.sub = `By ${by}`;
  kit.route = route;
  kit.piece = { owner: g.owner, id: g.id, pc, by, house: r.house === true, pictures: asmPics(r.pictures), url: `${location.origin}${location.pathname}#${route}` };
  return kit;
}
/* A product of the catalogue in 3D, at its own address (viewKit, kits.js): How it's made for one Kobo takes apart, else one to look at,
   its drawers and doors opening when it has a structure; with Place in a room, its shop, its link, and the projects published as made
   with it (what a project made from a whole one, like a KALLAX on legs, opens on double-clicking its grey block). */
async function guideLoadMake(g) {
  const route = `make=${g.shop}/${g.product}`, ref = g.shop === 'basic' ? 'basic:' + g.product : `shop:${g.shop}:${g.product}`, p = allProducts().find(x => x.ref === ref);
  let kit = null;
  try { kit = p && KINDS[p.kind] ? await viewKit(JSON.parse(JSON.stringify(p))) : null; } catch (e) { kit = null; }
  if (!kit) { guideLeave(p ? 'Kobo can’t show that one in 3D.' : 'That product isn’t in the catalogue any more.'); return null; }
  const made = piecesOn() ? (S.pieces || []).filter(x => x.uses.some(u => u.ref === ref)) : [];
  kit.route = route;
  kit.piece = { pc: { p, name: p.name }, base: p, url: `${location.origin}${location.pathname}#${route}`, made };
  return kit;
}
/* The product open in the 3D view as another of its variants (catalog.js, withVariant: a cover, a colour): built again in that
   variant's colour and surface, keeping the camera and what's open; its price, shop link and Place in a room follow it. */
async function asmChooseVariant(kit, id) {
  const P = kit.piece, p = P && P.base ? withVariant(P.base, id) : null;
  if (!p || id === P.pc.p.variant) return;
  let next = null;
  try { next = await viewKit(JSON.parse(JSON.stringify(p))); } catch (e) { next = null; }
  if (!next || !asmNow || asmNow.kit !== kit) return;
  next.route = kit.route; next.piece = { ...P, pc: { p, name: p.name } };
  openAssembly(next, true);
}
/* A product's choices (its styles: Cover, Colour, Frame), a row of chips each, every chip its colour and its name; the one it is now
   pressed. With two choices, changing one keeps the other where the shop sells it so (pickVariant). */
function AsmVariants({ kit }) {
  const P = kit.piece, base = P.base, now = P.pc.p.variant || (base.variants.find(v => v.id === base.id) || base.variants[0]).id;
  const cur = base.variants.find(v => v.id === now) || base.variants[0];
  return (
    <Stack spacing={2}>
      {base.styles.map((st, i) => (
        <Box key={st} role="group" aria-label={STYLE_NAMES[st]}>
          <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, mb: 1 }}>
            <Box component="span" sx={{ fontWeight: 700 }}>{STYLE_NAMES[st]}</Box> {cur.pick[i]}
          </Typography>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
            {styleValues(base, i, now).map(x => {
              const on = x.value === cur.pick[i];
              return (
                <Chip key={x.value} size="small" label={x.value} variant={on ? 'filled' : 'outlined'} color={on ? 'primary' : 'default'} aria-pressed={on} data-ga="pc:variant"
                  onClick={() => { if (!on && x.id) asmChooseVariant(kit, x.id); }}
                  avatar={<Box component="span" aria-hidden="true" sx={{ bgcolor: x.color, borderRadius: '50%',
                    boxShadow: on ? '0 0 0 1.5px #fff' : 'inset 0 0 0 1px rgba(17,17,17,.18)' }} />} />
              );
            })}
          </Stack>
        </Box>
      ))}
    </Stack>
  );
}
/* A product's 3D view at its address built again, once how it opens has been set (structureDialog), if it's still the one open. */
async function asmReloadMake(kit) {
  const m = /^make=([\w-]+)\/([\w-]+)$/.exec(kit.route || ''); if (!m) return;
  const next = await guideLoadMake({ shop: m[1], product: m[2] });
  if (next && asmNow && asmNow.kit === kit) openAssembly(next);
}
/* Whether what a guide at its address reads has come: a shop's product needs the shops' catalogue (Kobo's basics are built in), and
   a product's guide lists the projects made with it. On a fresh load both arrive after Kobo connects; without the wait a KALLAX's
   address found no KALLAX and went back to Explore. */
const guideReady = (g) => g.kind === 'piece' || ((g.shop === 'basic' || S.ready.shops) && (!piecesOn() || S.ready.pieces));
/* Draws the guides over the page: the one the address names, one opened from the studio, and Project this wall. */
function GuideHost({ route }) {
  const connected = useKobo() >= 0 && S.connected;
  const g = route.guide, ready = !g || guideReady(g);
  useEffect(() => {
    if (!g) { if (asmNow && asmNow.kit.route) closeAssembly(true); return undefined; }
    if (!connected) return undefined;
    if (!ready) { loadPieces(); return undefined; }                   // render() runs again when they come

    if (asmNow && asmNow.kit.route === (g.kind === 'piece' ? `piece=${g.owner}/${g.id}` : `make=${g.shop}/${g.product}`)) return undefined;     // already open
    let dead = false;
    Promise.resolve(g.kind === 'piece' ? guideLoadPiece(g) : guideLoadMake(g)).then(kit => {
      if (dead || !kit) return;
      openAssembly(kit);
      trackView(g.kind === 'piece' ? gaProject({ type: 'piece', id: g.id, house: kit.piece.house }) : gaItem(kit.piece.pc.p));
    });
    return () => { dead = true; };
  }, [route, connected, ready]);
  return <>{asmNow && <AsmView now={asmNow} />}{pj && <PjView />}</>;
}

/* ---------- The view ---------- */
const AsmH = ({ children, id }) => <Typography variant="subtitle2" component="h3" id={id} sx={{ color: 'text.secondary', mt: 3 }}>{children}</Typography>;
const AsmNote = ({ children, sx }) => <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, overflowWrap: 'anywhere', ...sx }}>{children}</Typography>;
const AsmList = ({ children }) => <Box sx={{ display: 'flex', flexDirection: 'column' }}>{children}</Box>;
/* The letter of a kind of piece, as the booklet draws it: a circle. */
function AsmTag({ children, sx, ...rest }) {
  return <Box component="span" sx={{ display: 'inline-grid', placeItems: 'center', flex: 'none', width: 24, height: 24, borderRadius: '50%', bgcolor: 'background.paper', border: `1.5px solid ${K.fg}`,
    color: 'text.primary', fontWeight: 800, fontSize: 12, lineHeight: 1, '&[hidden]': { display: 'none' }, ...sx }} {...rest}>{children}</Box>;
}
const AsmIcon = ({ name, size = 20 }) => { const Ic = CAT_TOOL_ICONS[name] || ToolboxIcon; return <Box component="span" sx={{ flex: 'none', display: 'grid', placeItems: 'center', width: 24, color: 'text.secondary' }}><Ic size={size} aria-hidden="true" /></Box>; };
/* A row of a list: something at the start, a name with a small line under it, something at the end. labelFor: the id of the box at
   its start, which a tap on its name ticks too; dim: faded (taken off a list). */
function AsmRow({ lead, title, small, end, labelFor, dim }) {
  return (
    <Stack direction="row" spacing={2.5} sx={{ alignItems: 'center', minHeight: 40, py: 1, borderBottom: 1, borderColor: 'divider', '&:last-of-type': { borderBottom: 0 } }}>
      {lead}
      <Box component={labelFor ? 'label' : 'div'} htmlFor={labelFor} sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', opacity: dim ? 0.5 : 1, cursor: labelFor ? 'pointer' : 'auto' }}>
        <Typography component="b" variant="body2" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{title}</Typography>
        {small && <Typography component="small" variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{small}</Typography>}
      </Box>
      {end}
    </Stack>
  );
}
/* A Shopping line's picture, boxed as the Room tree boxes its own (RoomThumb): a board or a moulding drawn to its proportions, the
   shop's photo of a piece, else the line's Lucide icon. */
const ASM_THUMB = { width: 36, height: 36, borderRadius: '6px', flex: 'none', display: 'grid', placeItems: 'center', overflow: 'hidden',
  bgcolor: 'grey.100', color: 'text.secondary', border: 1, borderColor: 'divider' };
function AsmThumb({ pic, dim }) {
  const sx = { ...ASM_THUMB, opacity: dim ? 0.5 : 1 }, Ic = CAT_TOOL_ICONS[pic && pic.icon] || ToolboxIcon;
  if (pic && pic.photo) return <Box aria-hidden="true" sx={{ ...sx, ...pickImg(assetSrc(pic.photo)) }} />;
  if (pic && pic.swatch) return <Box aria-hidden="true" sx={{ ...sx, bgcolor: pic.swatch }} />;
  return (
    <Box aria-hidden="true" sx={sx}>
      {pic && pic.board ? <BoardSvg b={pic.board} /> : pic && pic.profile ? <ProfileSvg m={pic.profile} color="#e7e1d6" /> : <Ic size={18} />}
    </Box>
  );
}
/* Where to buy a line (its links, kits.js shopLines): one place, a cart that opens it; several (Amazon, and the maker's own page),
   a cart with a menu of them, each with how it's sold there. Each names its site, not a brand, and carries Kobo's affiliate tracking
   for that site when it has some (buyLink), marked sponsored then. */
function AsmBuyMenu({ links, title }) {
  const [at, setAt] = useState(null);
  const ok = (links || []).map(l => {
    const { href, sponsored } = buyLink(l.url, l.ref), to = safeUrl(href);
    return to ? { ...l, to, rel: sponsored ? 'sponsored noopener' : 'noopener', site: hostOf(l.url).replace(/^www\./, '') || 'the shop' } : null;
  }).filter(Boolean);
  if (!ok.length) return null;
  const btn = { width: 44, height: 44, flex: 'none', color: 'primary.main' };
  if (ok.length === 1) {
    const l = ok[0];
    return (
      <Tooltip title={`Buy it on ${l.site}`}>
        <IconButton component="a" href={l.to} target="_blank" rel={l.rel} aria-label={`Buy ${title} on ${l.site}`} data-ga="shop-link" sx={btn}><ShoppingCartIcon size={20} /></IconButton>
      </Tooltip>
    );
  }
  return (
    <>
      <Tooltip title="Where to buy it">
        <IconButton aria-label={`Where to buy ${title}`} aria-haspopup="menu" aria-expanded={at ? 'true' : 'false'} onClick={e => setAt(e.currentTarget)} data-ga="shop-links" sx={btn}>
          <ShoppingCartIcon size={20} />
        </IconButton>
      </Tooltip>
      <Menu anchorEl={at} open={!!at} onClose={() => setAt(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}>
        {ok.map(l => (
          <MenuItem key={l.to} component="a" href={l.to} target="_blank" rel={l.rel} onClick={() => setAt(null)} data-ga="shop-link" sx={{ gap: 3, minHeight: 48 }}>
            <ListItemText primary={l.site} secondary={l.note || null} slotProps={{ primary: { sx: { fontWeight: 700 } } }} />
            <ExternalLinkIcon size={14} aria-hidden="true" />
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
/* The kits draw their cut plans as SVG text (kits.js): numbers and their own letters only, never anything from storage. */
function AsmSvgHtml({ html }) {
  return <Box dangerouslySetInnerHTML={{ __html: html }} sx={{ '& svg': { width: '100%', height: 'auto', display: 'block', mb: 2 }, '& svg text': { font: `700 9px ${K.font}`, fill: K.fg },
    '& .asm-cut': { fill: '#f3eee4', stroke: K.fg, strokeWidth: 1 }, '& .asm-left': { fill: K.surface2, stroke: K.line, strokeWidth: 1 } }} />;
}
/* The boards of a cabinet, each chosen from the catalogue's boards (wood shops' when they list them, Kobo's basic ones meanwhile). */
function asmBoardDialog(kit, which) {
  showDialog(({ close }) => {
    const list = boardList(which), cur = (kit.boards[which] || {}).ref;
    return (
      <KoboDialog title={`Board for the ${kit.boards.labels[which].toLowerCase()}`} onClose={close} width={520} area="asm-board">
        <List disablePadding sx={{ border: 1, borderColor: 'divider', borderRadius: 2.5, overflow: 'hidden' }}>
          {list.map((b, i) => (
            <ListItemButton key={b.ref} divider={i < list.length - 1} selected={b.ref === cur} data-ga="asm-board-pick"
              onClick={() => { close(); if (asmNow && asmNow.kit === kit) { kit.choose({ [which]: b.ref }); openAssembly(kit.source(), true); } }}>
              <Box sx={{ width: 56, height: 40, flex: 'none', mr: 3, display: 'grid', placeItems: 'center', bgcolor: 'grey.100', borderRadius: 1.5 }}><BoardSvg b={b.board} /></Box>
              <ListItemText primary={b.name} secondary={[shopName(b), boardText(b.board), b.price !== null && b.price !== undefined ? `${euro(b.price)} a sheet` : ''].filter(Boolean).join(' · ')}
                slotProps={{ primary: { sx: { fontWeight: 600 } } }} />
              {b.ref === cur && <CheckIcon size={18} aria-hidden="true" />}
            </ListItemButton>
          ))}
        </List>
      </KoboDialog>
    );
  });
}
function AsmBoardField({ kit, which, label }) {
  const b = kit.boards[which], sub = b ? [shopName(b), boardText(b.board), b.price !== null && b.price !== undefined ? `${euro(b.price)} a sheet` : ''].filter(Boolean).join(' · ') : '';
  const body = (
    <>
      <Box sx={{ width: 56, height: 40, flex: 'none', display: 'grid', placeItems: 'center', bgcolor: 'grey.100', borderRadius: 1.5 }}>{b && <BoardSvg b={b.board} />}</Box>
      <Box sx={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{b ? b.name : 'None'}</Typography>
        <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, overflowWrap: 'anywhere' }}>{sub}</Typography>
      </Box>
    </>
  );
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" component="p" sx={{ m: 0, mb: 1, fontWeight: 700 }}>{label}</Typography>
      {kit.choose
        ? <ButtonBase onClick={() => asmBoardDialog(kit, which)} data-board={which} aria-haspopup="dialog" sx={{ width: '100%', display: 'flex', gap: 3, alignItems: 'center', p: 2, border: 1, borderColor: 'divider', borderRadius: 2.5, '&:hover': { bgcolor: 'grey.100' } }}>
          {body}<ChevronRightIcon size={18} aria-hidden="true" />
        </ButtonBase>
        : <Box sx={{ display: 'flex', gap: 3, alignItems: 'center', p: 2, border: 1, borderColor: 'divider', borderRadius: 2.5 }}>{body}</Box>}
    </Box>
  );
}
function asmCopyLink(url) {
  navigator.clipboard.writeText(url).then(() => toast('Link copied. On your own site it can be a “See it in your room” button.'), () => toast(url));
}
/* The top of the panel, which stays while the tabs below it scroll (on a phone it scrolls with them, to leave room for the 3D): who
   made it, its stars and saves, its size and how many parts, and what to do with it. A guide opened from the studio has only its
   facts: its piece is already in the room. */
function AsmSummary({ kit }) {
  useKobo();
  // the piece as Explore's cards have it (exploreList, social.js), so its chip names Kobo for Kobo's own and its stars are its total
  const P = kit.piece, r = P && P.owner ? (S.pieces || []).find(q => q.owner === P.owner && q.id === P.id) : null;
  const x = r ? { type: 'piece', owner: r.owner, id: r.id, rating: r.rating, saves: r.saves, r } : null;
  // a piece to look at: its size and its shop's price; one to make: its parts too
  const parts = kit.parts.reduce((t, p) => t + p.count, 0), price = kit.lookOnly ? (P && P.pc.p.price) || 0 : kit.bought ? kit.cost.reduce((t, c) => t + c.amount, 0) : 0;
  const facts = [kit.dims, !kit.lookOnly && plural(parts, 'part'), price > 0 ? euro(price) : ''].filter(Boolean).join(' · ');
  return (
    <Stack spacing={3} sx={{ p: 4, pb: 3 }}>
      {x && (
        <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 3, rowGap: 1 }}>
          <AuthorChip x={x} /><Stars rating={x.rating} /><Saves n={x.saves} />
        </Stack>
      )}
      {facts && <Typography variant="body2" color="text.secondary" sx={{ m: 0 }}>{facts}</Typography>}
      {(kit.cannot || []).map(m => <Alert key={m} severity="warning">{`It can’t be made at this size. ${m}`}</Alert>)}
      {P && !P.inRoom && !P.owner && P.base && P.base.variants && <AsmVariants kit={kit} />}
      {P && !P.inRoom && (
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
          <Button variant="contained" data-pc="place" onClick={() => { closeAssembly(); placeDialog(P.pc.p); }}>Place in a room</Button>
          {P.owner && <SaveButton kind="piece" owner={P.owner} id={P.id} word />}
          <Button variant="outlined" data-pc="link" onClick={() => asmCopyLink(P.url)}>Copy its link</Button>
          {!P.owner && <CatShopLink p={P.pc.p} label="See it in the shop ↗" />}
        </Stack>
      )}
    </Stack>
  );
}
/* Whether a guide has an About tab: a published piece always (its maker's words and its stars); a catalogue product when its shop
   or the projects made with it have something to say. */
const asmAboutOn = (kit) => { const P = kit.piece; return !!P && (!!kit.lookOnly || !!P.owner || !!(P.made && P.made.length) || !!(P.pc.p.url && catDisclosure([P.pc.p]))); };
function AsmAbout({ kit, onPhoto }) {
  const P = kit.piece;
  return P.owner ? <AsmPieceAbout P={P} onPhoto={onPhoto} /> : <AsmMakeAbout P={P} kit={kit} />;
}
/* A published piece's pictures as the API lists them ([{ id, at }]; infra/lambda/pictures.mjs): its maker's, each checked before
   anyone sees it. Only blob ids go on the page. */
const ASM_PICS = 6;
const asmPics = (list) => (Array.isArray(list) ? list : []).filter(x => x && typeof x.id === 'string' && /^[0-9a-f]{32}$/.test(x.id)).slice(0, ASM_PICS).map(x => ({ id: x.id }));
const asmPicError = (er) => (er && er.body && typeof er.body.error === 'string' ? er.body.error
  : er && er.code === 'unsupported_type' ? 'Kobo can’t read that file. Try a JPEG or PNG photo.'
  : er && er.code === 'too_large' ? 'That picture is too big.'
  : 'Couldn’t add it just now. Try again in a moment.');
/* The About tab's pictures: everyone sees them (a tap shows one big, under Photos); the piece's maker adds and removes them (any
   admin adds to Kobo's own and removes any). Each one is checked on the server before it's added, and refused with people in it. */
function AsmPictures({ P, onPhoto }) {
  const pics = P.pictures || [], adds = !!S.uid && (P.owner === S.uid || (P.house && S.isAdmin)), removes = !!S.uid && (P.owner === S.uid || S.isAdmin);
  const [line, setLine] = useState(null), [busy, setBusy] = useState(false), [armed, setArmed] = useState('');
  // the pictures the check refused, each shown beside what it saw and how to take it again, until it's dismissed or another goes up
  const [refused, setRefused] = useState([]), urls = useRef(new Set());
  useEffect(() => { if (!armed) return undefined; const t = setTimeout(() => setArmed(''), 4000); return () => clearTimeout(t); }, [armed]);
  useEffect(() => () => { for (const u of urls.current) URL.revokeObjectURL(u); }, []);
  if (!pics.length && !adds) return null;
  const set = (list) => { P.pictures = asmPics(list); render(); };
  const forget = (url) => { URL.revokeObjectURL(url); urls.current.delete(url); };
  const dismiss = (url) => { forget(url); setRefused(list => list.filter(r => r.url !== url)); };
  const add = async (e) => {
    const files = [...e.target.files], room = ASM_PICS - pics.length; e.target.value = '';
    if (!files.length) return;
    if (room <= 0) { setLine({ text: `That’s ${ASM_PICS} pictures already. Remove one first.`, error: true }); return; }
    const take = files.slice(0, room);
    for (const r of refused) forget(r.url);
    setRefused([]);
    let added = 0;
    setBusy(true);
    for (const [i, file] of take.entries()) {
      setLine({ text: take.length > 1 ? `Checking picture ${i + 1} of ${take.length}…` : 'Checking your picture…' });
      let jpeg = null;
      try { jpeg = await makerSmallerPhoto(file); set(await S.cloud.pieces.addPicture(P.owner, P.id, jpeg)); added++; }
      catch (er) {
        if (er && er.body && er.body.refused && jpeg) {
          const url = URL.createObjectURL(jpeg); urls.current.add(url);
          setRefused(list => [...list, { url, headline: str(er.body.headline, 200) || 'The check flagged something in this picture that Kobo can’t show.', tip: str(er.body.tip, 300) }]);
          continue;
        }
        setBusy(false); setLine({ text: asmPicError(er), error: true }); return;
      }
    }
    setBusy(false);
    const said = [added === 1 ? 'Added: everyone sees it now.' : added ? `${added} added: everyone sees them now.` : '',
      files.length > room ? `There was room for ${room} more.` : ''].filter(Boolean).join(' ');
    setLine(said ? { text: said } : null);
  };
  const remove = async (id) => {
    if (armed !== id) { setArmed(id); return; }
    setArmed(''); setBusy(true);
    try { set(await S.cloud.pieces.removePicture(P.owner, P.id, id)); setLine({ text: 'Removed.' }); }
    catch (er) { setLine({ text: 'Couldn’t remove it just now. Try again.', error: true }); }
    setBusy(false);
  };
  return (
    <Box>
      <AsmH>Pictures</AsmH>
      {pics.length > 0 && (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 2, mt: 2 }}>
          {pics.map((x, i) => (
            <Box key={x.id} sx={{ position: 'relative' }}>
              <ButtonBase onClick={() => onPhoto(i)} aria-label={`Show picture ${i + 1} of ${pics.length}`} data-ga="piece-pic"
                sx={{ display: 'block', width: '100%', borderRadius: 2, overflow: 'hidden', border: 1, borderColor: 'divider' }}>
                <Box component="img" alt="" loading="lazy" src={assetSrc(x.id)} sx={{ width: '100%', aspectRatio: '1', objectFit: 'cover', display: 'block' }} />
              </ButtonBase>
              {removes && (armed === x.id
                ? <Button size="small" variant="outlined" color="error" disabled={busy} onClick={() => remove(x.id)} data-ga="piece-pic-remove"
                    sx={{ position: 'absolute', top: 4, right: 4, minHeight: 28, px: 2, bgcolor: 'background.paper', '&:hover': { bgcolor: 'background.paper' } }}>Remove</Button>
                : <IconButton size="small" disabled={busy} onClick={() => remove(x.id)} aria-label={`Remove picture ${i + 1}`} title="Remove (tap again to confirm)" data-ga="piece-pic-x"
                    sx={{ position: 'absolute', top: 4, right: 4, width: 32, height: 32, bgcolor: 'background.paper', border: 1, borderColor: 'divider', '&:hover': { bgcolor: 'background.paper' } }}><XIcon size={14} /></IconButton>)}
            </Box>
          ))}
        </Box>
      )}
      {adds && (
        <Stack direction="row" spacing={3} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 2, mt: 2 }}>
          <Button component="label" size="small" variant="outlined" startIcon={busy ? <CircularProgress size={14} /> : <ImagePlusIcon size={16} />} disabled={busy || pics.length >= ASM_PICS} data-ga="piece-pic-add">
            {busy ? 'Checking…' : 'Add pictures'}<input type="file" hidden accept="image/*" multiple onChange={add} />
          </Button>
          <AsmNote sx={{ flex: 1, minWidth: 180 }}>Up to {ASM_PICS} photos of the piece as you made it. Kobo checks each one before it shows, and adds none with people in them. They go up smaller, without where they were taken.</AsmNote>
        </Stack>
      )}
      <Typography variant="body2" role="status" color={line && line.error ? 'error' : 'text.primary'} sx={{ mt: line ? 2 : 0 }}>{line ? line.text : ''}</Typography>
      {refused.map(r => (
        <Notice key={r.url} icon={false} sx={{ mt: 2 }}
          action={<IconButton size="small" color="inherit" aria-label="Dismiss" onClick={() => dismiss(r.url)} data-ga="piece-pic-ok"><XIcon size={16} /></IconButton>}>
          <Stack direction="row" spacing={3} sx={{ alignItems: 'flex-start' }}>
            <Box component="img" src={r.url} alt="The picture that wasn’t added" sx={{ flex: 'none', width: 56, height: 56, objectFit: 'cover', borderRadius: 1.5 }} />
            <Box role="status" sx={{ minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 700 }}>Not added. {r.headline}</Typography>
              {r.tip && <Typography variant="body2" sx={{ mt: 0.5 }}>{r.tip}</Typography>}
              <Typography variant="caption" component="p" color="text.secondary" sx={{ mt: 1.5 }}>
                Nobody saw it, and it’s been deleted. The check is automatic and can get it wrong:{' '}
                <Link component="button" type="button" variant="caption" onClick={() => feedbackDialog('problem')} data-ga="piece-pic-wrong" sx={{ verticalAlign: 'baseline' }}>tell us if it did</Link>.
              </Typography>
            </Box>
          </Stack>
        </Notice>
      ))}
    </Box>
  );
}
/* Photos, in the stage: the piece's pictures one at a time, with arrows, dots and a swipe; the steps and the slider wait. */
function AsmPhotos({ pics, at, setAt, name, phone }) {
  const n = pics.length, i = Math.min(at, n - 1), swipe = useRef(null);
  const go = (d) => setAt((i + d + n) % n);
  const round = { bgcolor: 'background.paper', border: 1, borderColor: 'divider', '&:hover': { bgcolor: 'background.paper' } };
  return (
    <Box role="group" aria-roledescription="carousel" aria-label={`Pictures of ${name}`} data-area="asm-photos"
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1); }}
      onPointerDown={(e) => { swipe.current = e.clientX; }}
      onPointerUp={(e) => { const dx = swipe.current === null ? 0 : e.clientX - swipe.current; swipe.current = null; if (n > 1 && Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); }}
      sx={{ position: 'absolute', inset: 0, zIndex: 1, bgcolor: 'background.default', display: 'grid', gridTemplate: 'minmax(0, 1fr) / minmax(0, 1fr)', placeItems: 'center', touchAction: 'pan-y',
        pt: '60px', pb: n > 1 ? 'calc(60px + env(safe-area-inset-bottom, 0px))' : 3, px: phone ? 1 : '68px' }}>
      <Box component="img" key={pics[i].id} src={assetSrc(pics[i].id)} alt={`${name}: picture ${i + 1} of ${n}, by its maker`} draggable={false}
        sx={{ maxWidth: '100%', maxHeight: '100%', minHeight: 0, objectFit: 'contain', display: 'block', borderRadius: 2, userSelect: 'none' }} />
      {n > 1 && (
        <>
          <IconButton aria-label="Previous picture" onClick={() => go(-1)} data-ga="asm-photo-prev" sx={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', width: 44, height: 44, ...round }}><ChevronLeftIcon size={20} /></IconButton>
          <IconButton aria-label="Next picture" onClick={() => go(1)} data-ga="asm-photo-next" sx={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', width: 44, height: 44, ...round }}><ChevronRightIcon size={20} /></IconButton>
          <Stack direction="row" sx={{ position: 'absolute', left: '50%', bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))', transform: 'translateX(-50%)', gap: 0.5, px: 1, borderRadius: 999, ...round }}>
            {pics.map((x, j) => (
              <ButtonBase key={x.id} onClick={() => setAt(j)} aria-label={`Picture ${j + 1}`} aria-current={j === i ? 'true' : undefined} data-ga="asm-photo-dot"
                sx={{ width: 28, height: 36, display: 'grid', placeItems: 'center', borderRadius: 999 }}>
                <Box component="span" sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: j === i ? 'primary.main' : 'text.disabled' }} />
              </ButtonBase>
            ))}
          </Stack>
        </>
      )}
    </Box>
  );
}
function AsmPieceAbout({ P, onPhoto }) {
  const { pc, owner, id, by } = P, [armed, setArmed] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => { if (!armed) return undefined; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
  const off = async () => {
    if (!armed) { setArmed(true); return; }
    setBusy(true);
    try { await S.cloud.pieces.remove(owner, id); closeAssembly(); toast('Taken out of Explore.'); loadPieces(true); }
    catch (er) { setBusy(false); setArmed(false); toast('Couldn’t take it out just now. Try again.'); }
  };
  return (
    <>
      {pc.notes && <Typography variant="body2" sx={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{pc.notes}</Typography>}
      <AsmPictures key={`${owner}/${id}`} P={P} onPhoto={onPhoto} />
      <RateBox type="piece" owner={owner} id={id} />
      {pc.offers.length > 0 && (
        <>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2 }}>
            {pc.offers.map((o, i) => <Button key={i} component="a" variant="outlined" size="small" href={o.url} target="_blank" rel="noopener nofollow ugc" data-ga="piece-offer" endIcon={<ExternalLinkIcon size={14} />}>
              {OFFER_TYPES[o.type] + (o.price !== null ? ' · ' + money(o.price, o.currency) : '')}</Button>)}
          </Stack>
          <AsmNote>Sold by {by}, on their own site. Kobo takes no part in the sale.</AsmNote>
        </>
      )}
      {(S.isAdmin || owner === S.uid) && (
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2, pt: 3, borderTop: 1, borderColor: 'divider' }}>
          {S.isAdmin && <Button size="small" variant="outlined" data-pc="feature" onClick={() => featureDialog({ kind: 'piece', owner, id, name: pc.name })}>Feature on Explore…</Button>}
          <Button size="small" variant="outlined" color="error" data-pc="off" disabled={busy} onClick={off}>{armed ? ((P.pictures || []).length ? 'Click again: its pictures go too' : 'Click again to take it out') : 'Take out of Explore'}</Button>
        </Stack>
      )}
    </>
  );
}
function AsmMakeAbout({ P, kit }) {
  const p = P.pc.p, made = P.made || [], shop = p.url ? catDisclosure([p]) : '', only = !!kit.lookOnly;
  // a piece to look at: its shop's words, who sells it, and how it opens: its drawers and doors when it has a structure, else, for a
  // piece that could have some, that nobody has said yet
  const how = !only ? '' : kit.moves.length ? 'Tap a drawer or a door to open it, or use the buttons under it.'
    : SPEC_KINDS.has(p.kind) ? 'Shown in 3D only: how its drawers and doors open isn’t set yet.' : '';
  return (
    <>
      {only && p.about && <Typography variant="body2" sx={{ m: 0, overflowWrap: 'anywhere' }}>{p.about}</Typography>}
      {only && <AsmNote>{[shopName(p), p.material].filter(Boolean).join(' · ')}</AsmNote>}
      {how && <AsmNote>{how}</AsmNote>}
      {/* a catalogue Kobo copied in (IKEA's): an admin says how its products open (settings/structures); a vendor sets their own in For shops */}
      {only && S.isAdmin && p.curated && SPEC_KINDS.has(p.kind) && kit.route && (
        <Box><Button variant="outlined" size="small" startIcon={<Rows2Icon size={16} />} onClick={() => structureDialog(p, () => asmReloadMake(kit))} data-ga="str-open">
          {p.make ? 'Change how it opens' : 'Set how it opens'}</Button></Box>
      )}
      {shop && <AsmNote>{shop}</AsmNote>}
      {made.length > 0 && (
        <>
          <AsmH>Made with it</AsmH>
          <AsmList>
            {made.filter(x => /^[\w-]+$/.test(x.owner) && /^[\w-]+$/.test(x.id)).map(x => (
              <Link key={x.owner + '/' + x.id} href={`#piece=${x.owner}/${x.id}`} underline="none" color="inherit" data-ga="made-with">
                <AsmRow title={x.name} small={'By ' + (x.ownerName || 'someone')} end={<ChevronRightIcon size={16} aria-hidden="true" />} />
              </Link>
            ))}
          </AsmList>
        </>
      )}
    </>
  );
}
/* The Parts tab: the parts, the boards or runners chosen for them, and how they're cut from boards or strips (or what's in IKEA's
   boxes). */
/* The kind of runners or hinges a cabinet is made with (RUNNERS, HINGES: app-data.js), as chips (UI_CONTROLS: an input). Choosing
   one keeps it with the piece where the guide can (kit.choose) and rebuilds the guide, the parts moving the way the new kind does. */
function AsmKindChips({ kit, which, title, kinds }) {
  const now = kit[which], id = `asm-${which}-h`;
  return (
    <>
      <AsmH id={id}>{title}</AsmH>
      <Stack direction="row" role="group" aria-labelledby={id} sx={{ flexWrap: 'wrap', gap: 2 }}>
        {Object.entries(kinds).map(([key, r]) => (
          <Chip key={key} label={r.chip} clickable={!!kit.choose} aria-pressed={key === now} data-runner={which === 'runners' ? key : undefined} data-hinge={which === 'hinges' ? key : undefined}
            color={key === now ? 'primary' : 'default'} variant={key === now ? 'filled' : 'outlined'}
            onClick={() => { if (kit.choose && key !== now && asmNow && asmNow.kit === kit) { kit.choose({ [which]: key }); openAssembly(kit.source(), true); } }} />
        ))}
      </Stack>
      <AsmNote>{kinds[now].about} Sizes vary between brands: check the {which}’ sheet before {which === 'hinges' ? 'drilling' : 'cutting'}.</AsmNote>
    </>
  );
}
/* A metal frame's tube, its size and its colour, as chips: the guide is worked out again for each. Kobo picks the lightest size that
   holds until someone picks one. */
function AsmTubeChips({ kit }) {
  const s = kit.design, f = s.frame, F = kit.tubes.F, live = !!kit.choose;
  const set = (more) => { if (!live || !asmNow || asmNow.kit !== kit) return; kit.choose({ spec: cleanLayout({ ...s, frame: { ...f, ...more } }) }); openAssembly(kit.source(), true); };
  // what a choice leaves behind: connectors only make square corners, so pushing it together, or slotted profile, stands the legs up again
  const kitOnly = { join: 'kit', legs: 'straight', angle: null, size: null, ...(f.brace === 'cross' ? { brace: 'bar' } : {}) }, weld = f.join === 'weld', x = f.legs === 'x', lean = x ? [30, 35, 40, 45] : [5, 10, 15, 20, 30];
  const row = (id, title, list) => (
    <>
      <AsmH id={id}>{title}</AsmH>
      <Stack direction="row" role="group" aria-labelledby={id} sx={{ flexWrap: 'wrap', gap: 2 }}>
        {list.map(([key, label, on, more]) => (
          <Chip key={key} label={label} clickable={live} aria-pressed={on} data-ga="asm-tube" color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'} onClick={() => { if (!on) set(more); }} />
        ))}
      </Stack>
    </>
  );
  return (
    <>
      {row('asm-tube-h', 'Tube', Object.entries(TUBES).map(([k, r]) => [k, r.chip, k === f.tube, k === 'slotted' ? { ...kitOnly, tube: k } : { tube: k, size: null }]))}
      {JOIN_SAID[f.tube] && row('asm-tube-join-h', 'How it’s joined', [['kit', JOIN_SAID[f.tube], !weld, kitOnly], ...(f.tube === 'slotted' ? [] : [['weld', 'Welded', weld, { join: 'weld', size: null }]])])}
      <AsmNote>{frameAbout(f)}</AsmNote>
      {weld && row('asm-tube-legs-h', f.type === 'ends' || f.legs !== 'straight' ? 'Its legs' : 'Its posts', Object.entries(FRAME_LEGS).filter(([k]) => k !== 'x' || f.type === 'ends').map(([k, label]) => [k, label, k === f.legs, { legs: k, angle: null }]))}
      {weld && f.legs !== 'straight' && row('asm-tube-angle-h', 'How far from upright', [['auto', `Kobo picks${f.angle ? '' : `: ${degSaid(F.L.deg)}`}`, !f.angle, { angle: null }], ...[...new Set([...lean.filter(v => f.legs === 'x' || v <= legsMost(f, s.size, F.st.post.b)), ...(f.angle ? [f.angle] : [])])].sort((a, b) => a - b).map(v => [String(v), degSaid(v), f.angle === v, { angle: v }])])}
      {weld && ['straight', 'lean'].includes(f.legs) && row('asm-tube-back-h', 'Along its back', [...(F.L.levels.filter(l => l.long).length === 1 || f.brace === 'none' ? [['none', 'Nothing', f.brace === 'none', { brace: 'none' }]] : []), ['bar', F.L.levels.filter(l => l.long).length === 1 ? 'A low bar' : 'Only its rails', f.brace === 'bar', { brace: 'bar' }], ['cross', 'Diagonals', f.brace === 'cross', { brace: 'cross' }]])}
      {frameSizes(f).length > 1 && row('asm-tube-size-h', 'Its size', [['auto', `Kobo picks${f.size ? '' : `: ${F.mm} mm`}`, !f.size, { size: null }], ...frameSizes(f).map(v => [String(v), `${v} mm`, f.size === v, { size: v }])])}
      {row('asm-tube-tone-h', 'Its colour', Object.keys(FRAME_TONES).filter(k => frameTone({ ...f, tone: k }) === k).map(k => [k, FRAME_TONES[k].replace(/^./, c => c.toUpperCase()), F.st.tone === k, { tone: k }]))}
    </>
  );
}
function AsmParts({ kit }) {
  const st = kit.stock, boxed = st.kind === 'box', many = boxed && st.boxes.length > 1, strips = st.kind === 'strips';
  const wholeBy = (letter) => { const pc = asmState && asmState.pieces.find(x => x.whole && x.letter === letter); if (pc) asmWhole(pc.whole); };
  return (
    <>
      <AsmH>Parts</AsmH>
      {kit.alike && <AsmNote>{kit.alike}</AsmNote>}
      <AsmList>
        {kit.parts.map((p, i) => {
          // a Kobo cabinet's board has its drawing (drawing.jsx): its holes, where each is, to drill it
          const drawn = p.key && kit.partList && kit.partList.find(b => b.row === p.key);
          return (
            <AsmRow key={`${p.letter}-${i}`} lead={<AsmTag>{p.letter}</AsmTag>} title={p.name} small={[p.size, p.each, p.note].filter(Boolean).join(' · ')}
              end={<>{p.go && <Link component="button" type="button" data-whole={p.letter} onClick={() => wholeBy(p.letter)} sx={{ fontSize: 12.5, fontWeight: 700 }}>Its guide</Link>}
                {drawn && <Link component="button" type="button" data-ga="part-drawing" onClick={() => partDialog(kit, drawn.key)} sx={{ fontSize: 12.5, fontWeight: 700, flex: 'none' }}>Its drawing</Link>}
                <Num sx={{ flex: 'none' }}>× {p.count}</Num></>} />
          );
        })}
      </AsmList>
      {kit.boards && (
        <>
          <AsmH>Boards</AsmH>
          <AsmBoardField kit={kit} which="main" label={kit.boards.labels.main} />
          <AsmBoardField kit={kit} which="back" label={kit.boards.labels.back} />
          {!boardList('main').some(b => b.ref.startsWith('shop:')) && <AsmNote>No wood shop lists its boards in Kobo yet: these are Kobo’s basic ones, with no price. Shops can list theirs under For shops.</AsmNote>}
        </>
      )}
      {kit.tubes && <AsmTubeChips kit={kit} />}
      {kit.runners && <AsmKindChips kit={kit} which="runners" title="Runners" kinds={RUNNERS} />}
      {kit.hinges && <AsmKindChips kit={kit} which="hinges" title="Hinges" kinds={HINGES} />}
      {kit.work && <WorkStacks kit={kit} />}
      <AsmH>{kit.tubes ? 'Cut from lengths and boards' : strips ? 'Cut from strips' : boxed ? (many ? 'In the boxes' : 'In the box') : 'Cut from boards'}</AsmH>
      {strips && (
        <>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center', fontSize: 13 }}>
            <Box sx={{ width: 44, height: 30, display: 'grid', placeItems: 'center', border: 1, borderColor: 'divider', borderRadius: 1.5, bgcolor: 'grey.100', flex: 'none' }}><ProfileSvg m={st.prof} color="#e7e1d6" /></Box>
            <Typography component="b" variant="body2" sx={{ fontWeight: 700, overflowWrap: 'anywhere' }}>{st.name}</Typography>
          </Stack>
          <AsmSvgHtml html={stripsSvg(st)} />
        </>
      )}
      {boxed && st.boxes.map((b, i) => (
        <AsmList key={i}>
          <AsmRow title={b.name} small={`IKEA article ${b.art}`} end={safeUrl(b.booklet) && <Link href={safeUrl(b.booklet)} target="_blank" rel="noopener" data-ga="booklet" sx={{ flex: 'none', fontSize: 12.5, fontWeight: 700 }}>Booklet ↗</Link>} />
          {b.items.map(([ic, name, count, part, L], j) => (
            <AsmRow key={j} lead={L && kit.pieces.some(pc => pc.letter === L) ? <AsmTag>{L}</AsmTag> : <AsmIcon name={ic} />} title={name} small={`IKEA part ${part}`} end={<Num sx={{ flex: 'none' }}>× {count}</Num>} />
          ))}
        </AsmList>
      ))}
      {(st.tubes || []).map(g => <Box key={g.name}><AsmNote>{`${g.name}, ${uRun(g.len)} long`}</AsmNote><AsmSvgHtml html={stripsSvg(g, true)} /></Box>)}
      {!strips && !boxed && (
        <>
          <AsmSvgHtml html={sheetsSvg(st.list, st.main.len, st.main.wid, 'Board')} />
          <AsmSvgHtml html={sheetsSvg(st.thin, st.back.len, st.back.wid, 'Back board')} />
        </>
      )}
      <AsmNote>{st.text}</AsmNote>
    </>
  );
}

/* ---------- The Shopping tab ---------- */
/* What someone took off a kit's list is remembered on this device (localStorage kobo-shop-off: each kit's key and the ids of its
   lines taken off, for the 40 kits seen last), so the next visit, and the PDF, leave them off too. */
const SHOP_OFF = 'kobo-shop-off';
const shopKey = (kit) => (kit.route ? kit.route : 'kit:' + kit.title);
function shopOffRead(kit, lines) {
  try {
    const saved = JSON.parse(localStorage.getItem(SHOP_OFF) || '{}')[shopKey(kit)];
    if (Array.isArray(saved)) return new Set(saved.filter(id => typeof id === 'string'));
  } catch (e) { /* no storage here: start from the first visit's list */ }
  return new Set(lines.filter(shopStartsOff).map(l => l.id));
}
function shopOffSave(kit, off) {
  try {
    const all = JSON.parse(localStorage.getItem(SHOP_OFF) || '{}'), key = shopKey(kit);
    delete all[key]; all[key] = [...off];                       // to the end: the most recent last
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - 40))) delete all[k];
    localStorage.setItem(SHOP_OFF, JSON.stringify(all));
  } catch (e) { /* no storage here: it lasts while the guide is open */ }
}
/* Which lines start off the list the first time someone opens a kit's Shopping tab; after that, what they tick is remembered.
   line: a line from shopLines (kits.js): its group ('Boards', 'Moulding', 'Furniture', 'Fixings and supplies', 'Not in the box',
   'Tools'), id ('board:main', 'fix:Wood glue', 'tool:Tape measure'…), title, small, price.
   TODO (yours): every line starts ticked for now. Should tools start off (most people own a tape measure and a pencil, but
   someone making their first piece owns none of it)? Or only the everyday ones? */
function shopStartsOff(line) {
  return false;
}
/* The tab: each thing to buy with a box, ticked unless taken off; its measures or how many, its price when a shop gives one, a link
   to buy it; the total of what's ticked, and the PDF of it to take to the shop. */
function AsmShopping({ kit }) {
  const lines = useMemo(() => shopLines(kit), [kit]), key = shopKey(kit);
  const [off, setOff] = useState(() => shopOffRead(kit, lines)), [busy, setBusy] = useState(false);
  useEffect(() => { setOff(shopOffRead(kit, lines)); }, [key]);
  const flip = (id) => { const next = new Set(off); if (next.has(id)) next.delete(id); else next.add(id); setOff(next); shopOffSave(kit, next); };
  const on = lines.filter(l => !off.has(l.id)), priced = on.filter(l => l.price !== null), unpriced = on.length - priced.length;
  const total = priced.reduce((t, l) => t + l.price, 0), groups = [];
  for (const l of lines) { const g = groups.find(x => x.name === l.group); if (g) g.lines.push(l); else groups.push({ name: l.group, lines: [l] }); }
  const disc = catDisclosure(lines.flatMap(l => l.links || []));
  const download = async () => { setBusy(true); try { await shopDownload(kit, on); } finally { setBusy(false); } };
  return (
    <>
      <AsmNote>Untick what you already have: the total and the PDF leave it out.</AsmNote>
      {groups.map(g => (
        <Box key={g.name}>
          <AsmH>{g.name}</AsmH>
          <AsmList>
            {g.lines.map(l => {
              const id = 'asm-shop-' + lines.indexOf(l);
              return (
                <AsmRow key={l.id} labelFor={id} dim={off.has(l.id)} title={l.title} small={l.small}
                  lead={<Stack direction="row" spacing={1} sx={{ alignItems: 'center', flex: 'none' }}>
                    <Checkbox id={id} checked={!off.has(l.id)} onChange={() => flip(l.id)} data-ga="shop-tick" sx={{ p: 1, ml: -1.5 }} />
                    <AsmThumb pic={l.pic} dim={off.has(l.id)} />
                  </Stack>}
                  end={<>{l.price !== null && <Num sx={{ flex: 'none', fontWeight: 600 }}>{euro(l.price)}</Num>}<AsmBuyMenu links={l.links} title={l.title} /></>} />
              );
            })}
          </AsmList>
        </Box>
      ))}
      <Box aria-live="polite" sx={{ pt: 3, borderTop: 1, borderColor: 'divider', display: 'flex', flexDirection: 'column', gap: 1 }}>
        {priced.length > 0 && (
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', fontWeight: 700 }}>
            <span>{unpriced ? 'Total, where Kobo has a price' : 'Total'}</span><Num>{euro(total)}</Num>
          </Stack>
        )}
        <AsmNote>{`${on.length} of ${lines.length} ticked.`}{unpriced ? ` Kobo has no price for ${plural(unpriced, 'of them', 'of them')}: ${unpriced === 1 ? 'its shop shows it' : 'their shops and Amazon show them'}.` : ''}</AsmNote>
      </Box>
      <Box>
        <Button variant="outlined" startIcon={<DownloadIcon size={16} />} disabled={busy || !on.length} onClick={download} data-ga="shop-pdf">
          {busy ? 'Making the PDF…' : kit.partList ? 'Download the list and parts as a PDF' : 'Download the list as a PDF'}
        </Button>
      </Box>
      {disc && <AsmNote>{disc}</AsmNote>}
    </>
  );
}
/* The PDF of what's ticked (pdf/shop-pdf.js), given everything as plain text: the lines, and the cut list of each board or moulding
   ticked, with its plans. Lengths are written in the person's units, and the paper is US Letter for imperial, A4 otherwise. */
function shopSheet(kit, on) {
  const P = kit.piece, st = kit.stock, priced = on.filter(l => l.price !== null), unpriced = on.length - priced.length, groups = [];
  for (const l of on) {
    const to = l.url ? safeUrl(buyLink(l.url, l.ref).href) : '';
    const row = { title: l.title, small: l.small, price: l.price !== null ? euro(l.price) : '', link: to || '', linkText: l.amazon ? 'Amazon' : l.seller || 'Shop' };
    const g = groups.find(x => x.name === l.group); if (g) g.lines.push(row); else groups.push({ name: l.group, lines: [row] });
  }
  const rowsOf = (letters) => kit.parts.filter(p => letters.has(p.letter)).map(p => ({ letter: p.letter, name: p.name, size: p.size, count: p.count }));
  const cuts = [];
  for (const l of on) {
    if (l.cuts === 'main' || l.cuts === 'back') {
      const list = l.cuts === 'main' ? st.list : st.thin, size = l.cuts === 'main' ? st.main : st.back;
      cuts.push({ kind: 'sheets', title: `Cut from ${l.title}`, sub: `${plural(list.length, 'sheet')} of ${mm(size.len)} × ${mm(size.wid)} mm`,
        rows: rowsOf(new Set(list.flatMap(s => s.cuts.map(c => c.letter)))), W: size.len, H: size.wid,
        sheets: list.map(s => ({ cuts: s.cuts.map(c => ({ x: c.x, y: c.y, w: c.w, h: c.h, letter: c.letter })) })) });
    }
    if (l.cuts === 'strips') {
      cuts.push({ kind: 'strips', title: `Cut from ${l.title}`, sub: `${plural(st.list.length, 'strip')} of ${uRun(st.len)}`,
        rows: rowsOf(new Set(kit.parts.map(p => p.letter))), L: st.len,
        strips: st.list.map(s => ({ cuts: s.cuts.map(c => ({ len: c.len, joined: !!c.joined, label: `${c.letter} ${uLen(c.len, 'cut')}` })) })) });
    }
  }
  for (const g of st.tubes || []) {
    cuts.push({ kind: 'strips', title: `Cut from ${g.name}`, sub: `${plural(g.list.length, 'length')} of ${uRun(g.len)}`, rows: rowsOf(new Set(g.list.flatMap(s => s.cuts.map(c => c.letter)))), L: g.len, square: true,
      strips: g.list.map(s => ({ cuts: s.cuts.map(c => ({ len: c.len, joined: !!c.joined, label: `${c.letter} ${uLen(c.len, 'cut')}` })) })) });
  }
  // each part's drawing (partDrawings, as Parts shows them: drawing.jsx), when the boards are Kobo's to cut: its outline to scale, its
  // holes and marks, and their table, written in the person's units (the bits in mm)
  const drawn = kit.partList ? partDrawings(kit) : [];
  if (drawn.length) {
    cuts.push({ kind: 'parts', title: 'Each part, to drill', sub: 'Every hole and mark to scale, measured from the two edges each part names, the heavy lines on its drawing. Dashed holes are drilled from the other face, filled ones go right through.',
      rows: [], parts: drawn.map(d => {
        const f = d.frame, heads = ['Hole', `From the ${f.edges[0]} edge`, `From the ${f.edges[1]} edge`, 'Bit', 'Depth', 'Face', 'For'];
        return { title: `${d.label}${d.count > 1 ? ` × ${d.count}` : ''}`, size: d.tube ? `${uLen(f.len, 'cut')} long${f.ends && !f.ends.cope[0] && !f.ends.cope[1] ? ' on its longest side' : ''}` : `${uLen(f.len, 'cut')} × ${uLen(f.wid, 'cut')}, ${mm(f.t)} mm thick`,
          ends: f.ends ? tubeOutline(f, 150, 22) : null, angles: f.ends ? [0, 1].map(i => (f.ends.cope[i] ? 'hollowed' : f.ends.deg[i] ? degSaid(f.ends.deg[i]) : 'square')) : null,
          seen: f.ends ? `${f.ends.said}. An angle is off a square cut, as a mitre saw’s scale has it.` : [`Seen from its ${f.faces[1]} face; measured from its ${f.edges[0]} edge (on the left) and its ${f.edges[1]} edge (at the bottom).`,
            d.holes.some(o => o.edge) && PART_EDGES, d.holes.some(o => o.kind === 'joint') && PART_JOINTS, d.holes.some(o => o.sink) && PART_SINK].filter(Boolean).join(' '),
          len: f.len, wid: f.wid, lenText: uLen(f.len, 'cut'), widText: uLen(f.wid, 'cut'), heads, bare: d.holes.length || d.marks.length ? '' : partBare(d),
          holes: d.holes.map((o, i) => ({ u: o.u, v: o.v, r: o.dia / 2, sink: o.sink ? o.sink / 2 : 0, through: o.depth === null, far: o.face === f.faces[0], mine: o.kind === 'mine',
            into: o.edge ? [...holeInward(o, f), o.depth] : null,
            cells: [String(i + 1), partMm(o.u), partMm(o.v), partBit(o.dia), o.depth === null ? 'through' : partMm(o.depth), o.face, o.label] })),
          marks: d.marks.map((m, i) => ({ u: m.u, v: m.v, cells: [`+${i + 1}`, partMm(m.u), partMm(m.v), 'mark', '', m.face, m.label] })) };
      }) });
  }
  const parts = kit.parts.reduce((t, p) => t + p.count, 0);
  // The QR code at the top: a printed list leads back to the project on Kobo, at Kobo's own address whatever copy made the PDF, with
  // tags that let Analytics count those visits (gaCampaign, analytics.js). A guide with no address (one from the studio: someone's
  // own home) leads to Kobo itself. The link printed under the title is the plain address.
  const QR_TAGS = 'utm_source=shop-list&utm_medium=print';
  const qr = kit.route ? { url: `https://app.kobo.design/?${QR_TAGS}#${kit.route}`, label: 'Scan to see it in 3D on Kobo' }
    : { url: `https://kobo.design/?${QR_TAGS}`, label: 'Scan to plan your own home on Kobo' };
  return {
    paper: imperial() ? 'letter' : 'a4', what: drawn.length ? 'Shopping list and parts' : 'Shopping list',
    title: kit.title, sub: P && P.owner ? `By ${P.by}` : '', facts: [kit.dims, plural(parts, 'part')].filter(Boolean).join(' · '),
    url: kit.route ? `https://app.kobo.design/#${kit.route}` : '', qr, date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), site: 'kobo.design',
    groups, totalLabel: unpriced ? 'Total, where Kobo has a price' : 'Total', total: priced.length ? euro(priced.reduce((t, l) => t + l.price, 0)) : '',
    note: unpriced ? `Kobo has no price for ${plural(unpriced, 'thing')} on this list: ${unpriced === 1 ? 'its shop shows it' : 'their shops and Amazon show them'}.` : '',
    cuts, cutNote: cuts.length ? st.text + (st.kind === 'strips' ? ' · each piece cut at 45° at both ends, the long side out' : '') : '',
  };
}
/* Download it: the PDF maker is fetched the first time (on the web it's a file of its own, build.mjs), then saved like a home's file. */
async function shopDownload(kit, on) {
  if (!S.downloads) { toast('Downloading files isn’t available here.'); return; }
  try {
    const { shopPdf } = await import('./pdf/shop-pdf.js');
    const sheet = shopSheet(kit, on), blob = await shopPdf(sheet);
    const name = String(kit.title).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Kobo';
    await S.downloads.save({ filename: `${name}, ${sheet.what.toLowerCase()}.pdf`, data: blob });
    track('shop_pdf');
  } catch (e) { toast('Couldn’t make the PDF just now. Try again.'); }
}
/* The Load look's card, over the 3D in the step's place: what goes in it (chips: UI_CONTROLS, an input), the parts that aren't fine,
   worst first (kitLoads' lines; one on a phone, where the stage is short), or that all of it is, and what the colours say. */
const ASM_LOAD_DOT = { ok: K.accent, watch: '#e3a008', over: K.bad, unknown: '#c9c7c1' };
function AsmLoadCard({ loads, onUse, phone }) {
  const bad = loads.lines.filter(l => l.verdict !== 'ok'), shown = bad.slice(0, phone ? 1 : 3), use = LOAD_USES[loads.use];
  const dot = (v, mt = 0) => <Box component="span" aria-hidden="true" sx={{ width: 10, height: 10, mt, borderRadius: '50%', bgcolor: ASM_LOAD_DOT[v], flex: 'none' }} />;
  const name = (l) => `${l.name}${l.letter ? ` ${l.letter}` : ''}${l.count > 1 ? ` × ${l.count}` : ''}`;
  return (
    <Paper variant="outlined" aria-live="polite" sx={{ flexBasis: '100%', maxWidth: 560, px: 3, py: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Typography component="b" variant="caption" sx={{ fontWeight: 700, color: 'primary.main' }}>What it can carry, full of</Typography>
      {/* on a phone one row that scrolls sideways: wrapped onto two, the card grew past half the stage and hid the piece's foot */}
      <Stack direction="row" role="group" aria-label="What goes in it"
        sx={{ gap: 1, ...(phone ? { flexWrap: 'nowrap', overflowX: 'auto', scrollbarWidth: 'none', '& > *': { flex: 'none' } } : { flexWrap: 'wrap' }) }}>
        {Object.entries(LOAD_USES).map(([k, u]) => (
          <Chip key={k} size="small" label={u.name} clickable aria-pressed={k === loads.use} color={k === loads.use ? 'primary' : 'default'}
            variant={k === loads.use ? 'filled' : 'outlined'} onClick={() => onUse(k)} data-ga={`asm-load:${k}`} />
        ))}
      </Stack>
      {shown.length ? shown.map((l, i) => (
        <Stack key={i} direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
          {dot(l.verdict, '5px')}
          <Typography variant="body2" sx={{ m: 0, overflowWrap: 'anywhere' }}><b>{name(l)}</b> ({ASM_LOAD_SAYS[l.verdict].toLowerCase()}). {l.text}</Typography>
        </Stack>
      )) : (
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
          {dot('ok', '5px')}<Typography variant="body2" sx={{ m: 0 }}>{loads.walls ? 'Its boards carry' : 'All of it carries'} {use.name.toLowerCase()} fine.</Typography>
        </Stack>
      )}
      {bad.length > shown.length && <Typography variant="caption" color="text.secondary">and {bad.length - shown.length} more in amber or red on the model</Typography>}
      {loads.walls && (
        <Box>
          <Typography variant="body2" sx={{ m: 0 }}>{`On the wall: what it holds, by what the wall is made of${loads.walls[0].goods ? `. Full, it’s about ${loads.walls[0].goods} kg` : ''}`}</Typography>
          <Stack direction="row" component="ul" sx={{ flexWrap: 'wrap', columnGap: 3, rowGap: 0.5, m: 0, mt: 1, p: 0, listStyle: 'none' }}>
            {loads.walls.map(w => (
              <Stack key={w.kind} component="li" direction="row" spacing={1} sx={{ alignItems: 'center' }}>{dot(w.verdict)}<Typography variant="caption">{w.name}: {w.kg < 1 ? 'no' : <Num>{w.kg} kg</Num>}</Typography></Stack>
            ))}
          </Stack>
        </Box>
      )}
      <Stack direction="row" sx={{ flexWrap: 'wrap', columnGap: 3, rowGap: 0.5, alignItems: 'center' }}>
        {['ok', 'watch', 'over'].map(v => <Stack key={v} direction="row" spacing={1} sx={{ alignItems: 'center' }}>{dot(v)}<Typography variant="caption">{ASM_LOAD_SAYS[v]}</Typography></Stack>)}
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>{dot('unknown')}<Typography variant="caption">Not checked</Typography></Stack>
        {Object.keys(loads.bend).length > 0 && <Typography variant="caption" color="text.secondary">Shelves drawn bent {ASM_BEND} times over</Typography>}
      </Stack>
    </Paper>
  );
}
/* A part's timeline card (asmTimelineOpen), over the 3D in the step's place, as tall whatever it shows so the 3D keeps its space: the
   part and where it is, and its stages as a list that scrolls a row at a time; the row in the middle is the one shown, and the scroll
   moves the 3D between them (asmTimelineAt). A row's tap or the arrow keys bring it to the middle; a stage done in a step of the guide
   links to it. */
const TL_ROW = 64;
const TL_WHO = { you: 'You', maker: 'A maker', shop: 'The shop' };
const tlWho = (s) => (s.kind === 'bought' ? (s.by ? `From ${s.by}` : '') : TL_WHO[s.by] || '');
const tlPic = (s) => (s.look && s.look.color && ['paint', 'primer', 'film', 'fabric', 'room', 'bought'].includes(s.look.kind) ? { swatch: s.look.color }
  : { icon: s.kind === 'bought' ? 'package' : s.kind === 'colour' ? 'paintbrush' : (WORK_KINDS[s.kind] || {}).icon });
function AsmTimeline({ tl, phone }) {
  const list = useRef(null), frame = useRef(0), [at, setAt] = useState(0), stages = tl.data.stages, n = stages.length, part = tl.data.part;
  const H = TL_ROW * (phone ? 2 : 3), pad = (H - TL_ROW) / 2;
  useLayoutEffect(() => {
    const el = list.current; if (!el) return undefined;
    el.scrollTop = 0; setAt(0); el.focus({ preventScroll: true });
    asmResize(); asmTimelineAt(0);
    return () => {
      cancelAnimationFrame(frame.current);
      // the list goes with the card: the guide keeps the keys (Escape)
      if (el.contains(document.activeElement)) { const g = el.closest('[data-area="guide"]'); if (g) g.focus({ preventScroll: true }); }
    };
  }, [tl]);
  const onScroll = () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const el = list.current; if (!el) return;
      const a = asmClamp(el.scrollTop / TL_ROW, 0, n - 1);
      setAt(Math.round(a)); asmTimelineAt(a);
    });
  };
  const go = (i) => { const el = list.current; if (el) el.scrollTo({ top: asmClamp(i, 0, n - 1) * TL_ROW, behavior: asmStill() ? 'auto' : 'smooth' }); };
  const keys = (e) => {
    const to = e.key === 'ArrowDown' ? at + 1 : e.key === 'ArrowUp' ? at - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : null;
    if (to !== null) { e.preventDefault(); go(to); }
  };
  const toStep = (k) => { asmTimelineClose(); asmGoStep(k); };
  return (
    <Paper variant="outlined" sx={{ flexBasis: '100%', maxWidth: 560, pl: 3, pr: 1, pt: 1, pb: 1.5, display: 'flex', flexDirection: 'column' }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 2, minHeight: 36 }}>
        <Typography component="b" variant="caption" aria-live="polite" sx={{ flex: 1, minWidth: 0, fontWeight: 700, color: 'primary.main' }} noWrap>
          {part.letter ? partLabel(part) : part.name} · {at + 1} of {n}: {stages[at].title}
        </Typography>
        <IconButton size="small" onClick={() => asmTimelineClose()} aria-label="Close how it’s made" data-ga="tl-close" sx={{ width: 36, height: 36 }}><XIcon size={18} /></IconButton>
      </Stack>
      <Box ref={list} role="list" tabIndex={0} aria-label={part.letter ? 'From the board as bought to its place in the piece: scroll through it' : 'From as it’s bought to what’s done to it: scroll through it'} onScroll={onScroll} onKeyDown={keys} data-ga="tl-list"
        sx={{ height: H, overflowY: 'auto', scrollSnapType: 'y mandatory', py: `${pad}px`, pr: 2, outline: 'none', scrollbarWidth: 'thin', overscrollBehavior: 'contain',
          maskImage: 'linear-gradient(transparent, #000 30%, #000 70%, transparent)', '&:focus-visible': { boxShadow: (th) => `inset 0 0 0 2px ${th.palette.primary.main}`, borderRadius: 2 } }}>
        {stages.map((s, i) => (
          <Box key={i} role="listitem" aria-current={i === at ? 'step' : undefined} onClick={() => go(i)}
            sx={{ height: TL_ROW, scrollSnapAlign: 'center', display: 'flex', alignItems: 'center', gap: 2.5, px: 2, borderRadius: 2, cursor: 'pointer',
              bgcolor: i === at ? 'action.selected' : 'transparent', transition: 'background-color .15s' }}>
            <AsmThumb pic={tlPic(s)} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography component="b" variant="body2" noWrap sx={{ display: 'block', fontWeight: 700 }}>{s.title}</Typography>
              <Typography component="small" variant="caption" color="text.secondary"
                sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', overflowWrap: 'anywhere', lineHeight: 1.35 }}>
                {[tlWho(s), s.say].filter(Boolean).join(' · ')}
              </Typography>
            </Box>
            {s.step && <Button size="small" variant="text" onClick={(e) => { e.stopPropagation(); toStep(s.step); }} title={`Step ${s.step} in the guide`}
              aria-label={`Step ${s.step} in the guide`} data-ga="tl-step" sx={{ flex: 'none', minWidth: 0, minHeight: 36 }}>Step {s.step}</Button>}
          </Box>
        ))}
      </Box>
    </Paper>
  );
}
/* How far down the app's header reaches (shell.jsx: sticky at the top of the window), so a guide can start under it. */
function useHeaderBottom(on) {
  const [y, setY] = useState(0);
  useLayoutEffect(() => {
    const el = on && document.querySelector('[data-area="header"]'); if (!el) return undefined;
    const set = () => setY(Math.max(0, Math.round(el.getBoundingClientRect().bottom)));
    const ro = new ResizeObserver(set); ro.observe(el); set();
    return () => ro.disconnect();
  }, [on]);
  return y;
}
/* A guide at its own address (#piece=, #make=) is a page: it sits under the app's header, which stays (the logo, the sections, Feedback,
   the account), and under the header's layer, so its menus open over it. One opened from the studio covers the window as a dialog, over
   the studio. The modal draws its content a moment after it mounts, so everything that needs the stage is in AsmBody, which mounts with it. */
function AsmView({ now }) {
  const phone = useMediaQuery('(max-width:760px)'), page = !!now.kit.route, top = useHeaderBottom(page);
  // while it's open the keys are its own: the studio's wait; Escape closes a part's timeline first, then the guide
  const stopKeys = (e) => { if (e.key === 'Escape') { e.preventDefault(); if (asmState && asmState.tl) asmTimelineClose(); else closeAssembly(); } e.stopPropagation(); };
  const view = (
    <Box role={page ? 'region' : 'dialog'} aria-modal={page ? undefined : 'true'} aria-labelledby="asm-title" tabIndex={-1} data-area="guide" onKeyDown={stopKeys}
      sx={{ position: 'fixed', inset: 0, ...(page && { top, zIndex: 1050 }), bgcolor: 'background.default', outline: 'none', display: 'grid', gridTemplateColumns: phone ? '1fr' : 'minmax(0, 1fr) 380px',
        gridTemplateRows: phone ? 'auto minmax(300px, 54%) minmax(0, 1fr)' : 'auto minmax(0, 1fr)' }}>
      <AsmBody now={now} phone={phone} page={page} />
    </Box>
  );
  return page ? view : <Modal open hideBackdrop disableEscapeKeyDown sx={{ zIndex: 1260 }}>{view}</Modal>;
}
function AsmBody({ now, phone, page }) {
  useKobo();
  const kit = now.kit;
  const stage = useRef(null), ctrl = useRef(null), labels = useRef(null), info = useRef(null), closeBtn = useRef(null), tabsRef = useRef(null);
  const [step, setStep] = useState(0), [x, setX] = useState(0), [tab, setTab] = useState('parts'), [look, setLook] = useState(asmLook);
  // a part's timeline, while one shows (asmTimelineOpen): its card takes the step's place
  const [tl, setTl] = useState(null);
  // what each of the kit's moving parts is heading to (kit.moves; asmPlay): 1 open, 0 shut
  const moves = kit.moves || [], [moving, setMoving] = useState([]), opens = moves.map((m, i) => (m.kind === 'light' ? -1 : i)).filter(i => i >= 0);
  // Photos: the maker's pictures in the stage, in place of the 3D (a published piece's, when it has some)
  const pics = (kit.piece && kit.piece.pictures) || [], [photos, setPhotos] = useState(false), [photoAt, setPhotoAt] = useState(0), showPhotos = photos && pics.length > 0;
  // Load: what it can carry with what goes in it (kitLoads), when Kobo can check it (its cabinets, the KALLAX)
  const [picked, setUse] = useState(asmLoadUse), use = picked || asmUseFor(kit), loads = useMemo(() => kitLoads(kit, use), [kit, use]);
  const looks = [...ASM_LOOKS, ...(loads ? [['load', 'Load']] : []), ...(pics.length ? [['photos', 'Photos']] : [])];
  const loadOn = look === 'load' && !!loads && !showPhotos;
  const pickUse = (k) => { asmPickUse(k); setUse(k); };
  // the panel's tabs (UI_CONTROLS: the page's one row of tabs): About for a published piece or a product with something to say; a
  // piece to look at (kit.lookOnly: a product you buy) has only About, since Kobo doesn't cut it
  const only = !!kit.lookOnly, tabs = only ? [['about', 'About']] : [...(asmAboutOn(kit) ? [['about', 'About']] : []), ['parts', 'Parts'], ['shop', 'Shopping']];
  const shown = tabs.some(([k]) => k === tab) ? tab : tabs[0][0];
  // another tab starts at its top: on a phone, where the whole panel scrolls, just under the tabs (they stick there)
  const pickTab = (v) => {
    setTab(v);
    const el = info.current; if (el) el.scrollTop = phone && tabsRef.current ? Math.min(el.scrollTop, tabsRef.current.offsetTop) : 0;
  };
  // the canvas goes in the stage while the view is open; the room stops drawing meanwhile
  useLayoutEffect(() => {
    const A = asmKit(); A.el = stage.current; A.ctrl = ctrl.current; A.el.prepend(A.r.domElement);
    const ro = new ResizeObserver(asmResize); ro.observe(A.el); ro.observe(A.ctrl);    // the controls grow with a step's words
    pauseRoom(true);
    const was = gaScreenNow; gaScreenNow = 'guide';
    closeBtn.current && closeBtn.current.focus();
    return () => {
      ro.disconnect(); cancelAnimationFrame(asmAnim); cancelAnimationFrame(asmMoveAnim);
      if (asmTap) { clearTimeout(asmTap.wait); asmTap = null; }
      asmTimelineClose(true); asmDisposeLooks(); disposeTree(A.root); A.root.clear(); asmState = null; A.el = A.ctrl = null;
      pauseRoom(false); gaScreenNow = was;
    };
  }, []);
  // the scene for this kit (made again when the same thing is made with another board or runner: the step, slider and scroll stay)
  useLayoutEffect(() => {
    asmTimelineClose(true);                          // made again: a timeline open puts back what it changed first
    const was = now.keep && asmState ? { step: asmState.step, e: asmState.target ?? asmState.e, scroll: info.current.scrollTop, to: asmState.openTo } : null;
    cancelAnimationFrame(asmAnim);
    cancelAnimationFrame(asmMoveAnim);
    asmState = asmBuild(kit, [...labels.current.children], setStep, setX);
    asmState.setMoving = setMoving; asmState.loads = loads; asmState.setTl = setTl; setTl(null);
    // Load on a kit Kobo can't check: the look kept on the device
    if (asmLook === 'load' && !loads) { asmLook = asmKeptLook(); setLook(asmLook); }
    // the same piece with another board or runner keeps what was open, if it still has as many moving parts
    if (was && was.to.length === asmState.open.length) { asmState.openTo = [...was.to]; asmState.open = [...was.to]; }
    asmApplyLook();
    setStep(0); setX(0); setMoving([...asmState.openTo]);
    asmResize();
    if (was) { asmState.e = was.e; setX(Math.round(was.e * 100)); asmGoStep(Math.min(was.step, kit.steps.length), was.e); info.current.scrollTop = was.scroll; return; }
    info.current.scrollTop = 0; setTab(asmAboutOn(kit) ? 'about' : 'parts'); setPhotos(false); setPhotoAt(0); asmFit(); asmGoStep(0, asmLook === 'load' || kit.lookOnly ? 0 : undefined);   // a look-only kit stays whole: it has no slider to put it back
  }, [now.n]);
  // another thing in it: the colours and the bends again
  useLayoutEffect(() => { if (asmState && asmState.kit === kit && asmState.loads !== loads) { asmState.loads = loads; asmApplyLook(); } }, [loads]);
  // the Load look shows it put together, in All: its steps and slider wait
  const pickLook = (v) => { asmTimelineClose(); asmPickLook(v); setLook(v); if (v === 'load') asmGoStep(0, 0); };
  return (
    <>
      <Box sx={{ gridColumn: '1 / -1', display: 'grid', gridTemplateColumns: '44px minmax(0, 1fr) 44px', alignItems: 'center', gap: 2, px: 3, py: 2, minHeight: 56, borderBottom: 1, borderColor: 'divider' }}>
        <IconButton ref={closeBtn} onClick={() => closeAssembly()} aria-label="Close" data-ga="asm-close"><XIcon size={20} /></IconButton>
        <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', minWidth: 0 }}>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center', justifyContent: 'center', maxWidth: '100%', minWidth: 0 }}>
            <Typography id="asm-title" component="b" variant="subtitle1" noWrap sx={{ fontSize: 16, fontWeight: 800 }}>{kit.title}</Typography>
            {kit.copies > 0 && <Chip size="small" color="primary" variant="outlined" label={`× ${kit.copies}`} title={`Made ${kit.copies} times: this frame and its linked copies`} />}
          </Stack>
          <Typography component="small" variant="caption" color="text.secondary" noWrap sx={{ maxWidth: '100%' }}>{kit.sub}</Typography>
        </Box>
        <Box sx={{ display: 'grid', placeItems: 'center' }}>
          {/* under the app's header, its Feedback is right there */}
          {!page && S.cloud && S.cloud.feedback && <IconButton onClick={() => feedbackDialog()} aria-label="Send feedback" data-ga="asm-fb"><MessageSquareTextIcon size={20} /></IconButton>}
        </Box>
      </Box>
      <Box ref={stage} sx={{ position: 'relative', minHeight: 0, overflow: 'hidden', '& canvas': { display: 'block', touchAction: 'none', outline: 'none' } }}>
        <Box ref={labels} aria-hidden="true" sx={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>
          {!only && kit.pieces.map((pc, i) => <AsmTag key={i} hidden sx={{ position: 'absolute', transform: 'translate(-50%, -50%)' }}>{pc.letter}</AsmTag>)}
        </Box>
        {showPhotos && <AsmPhotos pics={pics} at={photoAt} setAt={setPhotoAt} name={kit.title} phone={phone} />}
        {/* how it's shown (UI_CONTROLS: display options, the stage's top right, as the projector's Guide · Result): three ways of
            drawing it, and the maker's pictures when there are some */}
        <ToggleButtonGroup exclusive size="small" value={showPhotos ? 'photos' : tl ? 'real' : look} aria-label="Look"
          onChange={(e, v) => { if (!v) return; if (v === 'photos') { asmTimelineClose(); setPhotos(true); return; } setPhotos(false); pickLook(v); }}
          sx={{ position: 'absolute', top: 12, right: 12, zIndex: 2, bgcolor: 'background.paper', borderRadius: 999 }}>
          {looks.map(([k, label]) => <ToggleButton key={k} value={k} data-ga={`asm-look:${k}`} sx={{ minHeight: 36, px: phone ? 2 : 3 }}>{label}</ToggleButton>)}
        </ToggleButtonGroup>
        {/* hidden, not removed, under Photos: the stage keeps its measure of them (asmResize) */}
        <Stack ref={ctrl} direction="row" aria-hidden={showPhotos || undefined} sx={{ position: 'absolute', left: 12, right: 12, bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))', flexWrap: 'wrap', gap: 2, justifyContent: 'center', alignItems: 'center', pointerEvents: 'none', visibility: showPhotos ? 'hidden' : 'visible', '& > *': { pointerEvents: 'auto' } }}>
          {/* what the step says, over the 3D it describes (on a phone only in a step: All needs no words there); in the Load look,
              what it can carry in its place */}
          {tl ? <AsmTimeline key={tl.key} tl={tl} phone={phone} /> : loadOn ? <AsmLoadCard loads={loads} onUse={pickUse} phone={phone} /> : only ? null : (
            // on a phone a long step scrolls in its card, so the picture it speaks of stays in view
            <Paper variant="outlined" aria-live="polite" hidden={!step && phone} sx={{ flexBasis: '100%', maxWidth: 560, px: 3, py: 2, display: 'flex', flexDirection: 'column', gap: 0.5 }}>
              <Typography component="b" variant="caption" sx={{ fontWeight: 700, color: 'primary.main' }}>{step ? `Step ${step} of ${kit.steps.length}` : 'All the parts'}</Typography>
              <Typography key={step} variant="body2" tabIndex={phone ? 0 : undefined} sx={{ m: 0, overflowWrap: 'anywhere', ...(phone ? { maxHeight: 92, overflowY: 'auto', overscrollBehavior: 'contain' } : {}) }}>{step ? kit.steps[step - 1].text
                : `Take it apart with the slider, or go through it step by step.${kit.stock && kit.stock.kind === 'sheets' && kit.work ? ' Double-click a board to see it made.' : ''}`}</Typography>
            </Paper>
          )}
          {/* ten steps or more are wider than a phone: the row keeps to its width and scrolls, so All is never cut off */}
          <ToggleButtonGroup exclusive size="small" value={step} aria-label="Step" hidden={loadOn || only || !!tl} onChange={(e, v) => { if (v !== null) asmGoStep(v); }} sx={{ bgcolor: 'background.paper', maxWidth: '100%', minWidth: 0, overflowX: 'auto', '&[hidden]': { display: 'none' } }}>
            <ToggleButton value={0} data-step="0" sx={{ minWidth: 36, minHeight: 36 }}>All</ToggleButton>
            {kit.steps.map((_, i) => <ToggleButton key={i} value={i + 1} data-step={i + 1} aria-label={`Step ${i + 1}`} sx={{ minWidth: 36, minHeight: 36 }}>{i + 1}</ToggleButton>)}
          </ToggleButtonGroup>
          <Stack direction="row" spacing={3} hidden={loadOn || only || !!tl} sx={{ alignItems: 'center', px: 4, minHeight: 44, bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 999, fontSize: 12, fontWeight: 700, color: 'text.secondary', '&[hidden]': { display: 'none' } }}>
            <span>Together</span>
            <Slider size="small" value={x} min={0} max={100} aria-label="How far apart" data-ga="asm-x" sx={{ width: phone ? 110 : 150 }}
              onChange={(e, v) => { if (!asmState) return; cancelAnimationFrame(asmAnim); asmState.e = asmState.target = v / 100; setX(v); asmDraw(); }} />
            <span>Apart</span>
          </Stack>
          {/* the parts that move, each on its own (UI_CONTROLS rule 3: an icon toggle each, its icon showing its state, its name in the
              tooltip), in the order they are from the top; a switch for all of them at once; and a tap on a part on the model. On a
              phone the Load look's card takes their place too: with both, they covered most of the stage and the piece sat behind them
              (asmResize keeps at most half the stage for the controls) */}
          {moves.length > 0 && !tl && !(loadOn && phone) && (
            <Stack direction="row" role="group" aria-label="Open and shut" sx={{ alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center', pl: opens.length ? 2 : 1, pr: 1,
              minHeight: 44, bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 999 }}>
              {opens.length > 1 && (
                <FormControlLabel label="Open it all" title="Or tap a part to open or shut it"
                  control={<Switch size="small" checked={opens.every(i => moving[i] === 1 || (moves[i].kind === 'glide' && opens.some(j => moves[j].row === moves[i].row && moving[j] === 1)))} data-ga="asm-open-all" onChange={(e, on) => asmPlay(opens, on ? 1 : 0)} />}
                  sx={{ m: 0, mr: 1, gap: 1, '& .MuiFormControlLabel-label': { fontSize: 12, fontWeight: 700, color: 'text.secondary' } }} />
              )}
              {moves.map((m, i) => {
                const on = moving[i] === 1, Icon = ASM_MOVE_ICONS[m.kind][on ? 1 : 0];
                return (
                  <Tooltip key={i} title={`${m.name}: ${on ? (m.kind === 'light' ? 'on' : 'open') : (m.kind === 'light' ? 'off' : 'shut')}`}>
                    <IconButton aria-label={m.name} aria-pressed={on} data-ga={`asm-move-${m.kind}`} onClick={() => asmPlay([i], on ? 0 : 1)}
                      sx={{ width: 44, height: 44, color: on ? 'primary.main' : 'text.secondary' }}><Icon size={20} /></IconButton>
                  </Tooltip>
                );
              })}
            </Stack>
          )}
        </Stack>
      </Box>
      {/* the panel: the summary stays and the tab scrolls; on a phone all of it scrolls, the tabs sticking at its top */}
      <Box ref={phone ? info : null} sx={{ position: 'relative', minHeight: 0, borderLeft: phone ? 0 : 1, borderTop: phone ? 1 : 0, borderColor: 'divider',
        ...(phone ? { overflow: 'auto' } : { display: 'flex', flexDirection: 'column' }) }}>
        <AsmSummary kit={kit} />
        <Tabs ref={tabsRef} value={shown} onChange={(e, v) => pickTab(v)} variant="fullWidth" aria-label="Sections"
          sx={{ flex: 'none', px: 2, borderBottom: 1, borderColor: 'divider', bgcolor: 'background.default', ...(phone ? { position: 'sticky', top: 0, zIndex: 1 } : {}) }}>
          {tabs.map(([k, label]) => <Tab key={k} value={k} label={label} id={`asm-tab-${k}`} aria-controls="asm-tabpanel" data-ga={`asm-tab:${k}`} />)}
        </Tabs>
        <Box ref={phone ? null : info} role="tabpanel" id="asm-tabpanel" aria-labelledby={`asm-tab-${shown}`}
          sx={{ ...(phone ? {} : { flex: 1, minHeight: 0, overflow: 'auto' }), p: 4, display: 'flex', flexDirection: 'column', gap: 3 }}>
          {shown === 'about' ? <AsmAbout kit={kit} onPhoto={(i) => { setPhotoAt(i); setPhotos(true); }} /> : shown === 'shop' ? <AsmShopping kit={kit} /> : <AsmParts kit={kit} />}
        </Box>
      </Box>
    </>
  );
}
