/* =====================================================================
   Kobo 3D engine: one renderer shared by the editor and the room viewer.
   Room coordinates in metres: x across the window wall (W), z along the side walls (L),
   origin at the floor centre, the "back" wall at z = -L/2.
   ===================================================================== */
const T = 0.10;      // wall thickness
const CUT = 0.12;    // height of walls cut away for the view
const WALL_IDS = ['back', 'front', 'left', 'right'];
const WALL_NAMES = { back: 'Back wall', front: 'Front wall', left: 'Left wall', right: 'Right wall' };
let R = null;                       // the room being built or edited (see ctx)
let W = 3, L = 4, H = 2.5;
let editable = false;

/* ---------- Renderer, scene, cameras ---------- */
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
stage.appendChild(renderer.domElement);
const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const scene = new THREE.Scene();
scene.environment = envTex;
scene.environmentIntensity = 0.35;
const persp = new THREE.PerspectiveCamera(42, 1, 0.05, 80);
const ortho = new THREE.OrthographicCamera(-3, 3, 3, -3, 0.1, 40);
ortho.up.set(0, 0, -1);
ortho.position.set(0, 14, 0);
ortho.lookAt(0, 0, 0);
let mode = '3d', cam = persp;
const hemi = new THREE.HemisphereLight(0xffffff, 0xcdbfa8, 1.4);
const amb = new THREE.AmbientLight(0xffffff, 0.3);
scene.add(hemi, amb);
const sun = new THREE.DirectionalLight(0xfff3e2, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 4;
scene.add(sun, sun.target);

/* ---------- Materials and geometry helpers ---------- */
const std = (color, roughness = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...extra });
const own = (m) => { m.userData.own = true; return m; };
function boxUV(geo) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    if (ax >= ay && ax >= az) uv.setXY(i, p.getZ(i), p.getY(i));
    else if (ay >= az) uv.setXY(i, p.getX(i), p.getZ(i));
    else uv.setXY(i, p.getX(i), p.getY(i));
  }
  return geo;
}
const ghost = (o) => { o.userData.noAO = true; return o; };
function box(w, h, d, mat, shadow = true) {
  const m = new THREE.Mesh(boxUV(new THREE.BoxGeometry(Math.max(w, 0.001), Math.max(h, 0.001), Math.max(d, 0.001))), mat);
  m.castShadow = shadow; m.receiveShadow = true;
  return m;
}
function rbox(w, h, d, r, mat) {
  const rr = Math.max(0.002, Math.min(r, Math.min(w, h, d) / 2 - 0.002));
  const m = new THREE.Mesh(boxUV(new RoundedBoxGeometry(Math.max(w, 0.01), Math.max(h, 0.01), Math.max(d, 0.01), 3, rr)), mat);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function put(parent, mesh, x, y, z) { mesh.position.set(x, y, z); parent.add(mesh); return mesh; }
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/* Stored images and models are '/_blob/<id>' paths: claude.ai serves them; offline they come from this browser's storage. */
let blobResolver = null;
const blobSrc = (u) => (blobResolver && typeof u === 'string' && u.startsWith('/_blob/') ? blobResolver(u.slice(7)) || u : u);

/*@@FINISH@@*/

const M = {
  wall: std(0xf6f5f1, 0.95), cut: std(0xbfc5bf, 0.9), base: std(0xfbfbf9, 0.6), frame: std(0xfdfdfc, 0.45),
  glass: new THREE.MeshStandardMaterial({ color: 0x9cc3ea, roughness: 0.1, transparent: true, opacity: 0.45, emissive: 0x5b8fcf, emissiveIntensity: 0.3 }),
  winPlan: std(0x8dbbe8, 0.4, { emissive: 0x4a86cc, emissiveIntensity: 0.25 }),
  doorPlan: std(0xa6ada7, 0.6),
  radiator: std(0xf4f4f2, 0.4), doorLeaf: std(0xf7f6f2, 0.45), steel: std(0xb8b8b4, 0.3, { metalness: 0.8 }),
  ceiling: std(0xf7f6f3, 0.95, { normalMap: wallNormal, normalScale: new THREE.Vector2(0.5, 0.5) }),
  plinth: std(0x3f3a34, 0.7), mattress: cloth(0xf5f2ec, { sheen: 0.3 }), sheet: cloth(0xf1ece6), pillow: cloth(0xf4f1ec),
  pick: new THREE.MeshBasicMaterial({ visible: false }), caster: new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
  lampFoot: std(0xf2f0eb, 0.4, { metalness: 0.2 }), pot: std(0xd8cbbb, 0.7), soil: std(0x4a3a2c, 1),
};

/* ---------- Floors ---------- */
const FLOORS = {
  oak: ['Pale oak', [30, 18, 75]], honey: ['Honey oak', [32, 38, 62]], walnut: ['Walnut', [24, 28, 38]],
  grey: ['Grey wash', [40, 6, 70]], tile: ['Stone tiles', null], carpet: ['Carpet', null],
};
function floorTexture(kind) {
  const key = 'floor:' + kind;
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 1024;
  const x = c.getContext('2d'), rnd = seeded(11);
  if (kind === 'tile') {
    x.fillStyle = '#d8d3cb'; x.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      x.fillStyle = `hsl(35, 8%, ${78 + rnd() * 6}%)`; x.fillRect(i * 256 + 3, j * 256 + 3, 250, 250);
      for (let k = 0; k < 60; k++) { x.fillStyle = `rgba(90,80,70,${rnd() * 0.06})`; x.fillRect(i * 256 + rnd() * 250, j * 256 + rnd() * 250, 2 + rnd() * 6, 2 + rnd() * 6); }
    }
  } else if (kind === 'carpet') {
    x.fillStyle = '#cfc7bb'; x.fillRect(0, 0, 1024, 1024);
    for (let k = 0; k < 40000; k++) { x.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '80,70,60'},${rnd() * 0.12})`; x.fillRect(rnd() * 1024, rnd() * 1024, 2, 2); }
  } else {
    const [hue, sat, lig] = (FLOORS[kind] || FLOORS.oak)[1];
    const cols = 10, pw = 1024 / cols;
    x.fillStyle = `hsl(${hue},${sat}%,${lig}%)`; x.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < cols; i++) {
      let y = -rnd() * 700;
      while (y < 1024) {
        const len = 420 + rnd() * 320;
        x.save(); x.beginPath(); x.rect(i * pw, y, pw, len); x.clip();
        x.fillStyle = `hsl(${hue + rnd() * 5},${sat + rnd() * 6}%,${lig - 2 + rnd() * 4}%)`; x.fillRect(i * pw, y, pw, len);
        for (let g = 0; g < 16; g++) {
          x.strokeStyle = `rgba(80, 60, 40, ${0.035 + rnd() * 0.07})`; x.lineWidth = 0.8 + rnd() * 1.6;
          const gx = i * pw + rnd() * pw;
          x.beginPath(); x.moveTo(gx, y);
          x.bezierCurveTo(gx + rnd() * 10 - 5, y + len * 0.33, gx + rnd() * 10 - 5, y + len * 0.66, gx + rnd() * 8 - 4, y + len);
          x.stroke();
        }
        x.restore();
        x.fillStyle = 'rgba(60, 45, 30, 0.28)'; x.fillRect(i * pw, y, pw, 2);
        y += len;
      }
      x.fillStyle = 'rgba(60, 45, 30, 0.24)'; x.fillRect(i * pw, 0, 2, 1024);
    }
  }
  const t = canvasTex(c); texCache.set(key, t); return t;
}

/* ---------- Homes and rooms ----------
   A home is several rectangular rooms, each placed by its centre (x, z) in the home's plan.
   While a room is built, R/W/L/H hold it, so every wall helper works in that room's own coordinates. */
let HOME = null, focus = null;
const homeGroup = new THREE.Group();
scene.add(homeGroup);
const views = new Map();          // room id -> { group, items, walls: [...] }
let walls = [];
const ctx = (r) => { R = r; W = r.w; L = r.l; H = r.h; };
const roomById = (id) => (HOME ? HOME.rooms.find(r => r.id === id) : null);
const wallLen = (wid) => (wid === 'back' || wid === 'front' ? W : L);
function frameOf(r, wid) {
  const w = r.w, l = r.l;
  return {
    back: { o: new THREE.Vector3(-w / 2, 0, -l / 2), rot: 0, n: new THREE.Vector3(0, 0, 1), ext: T },
    front: { o: new THREE.Vector3(w / 2, 0, l / 2), rot: Math.PI, n: new THREE.Vector3(0, 0, -1), ext: T },
    left: { o: new THREE.Vector3(-w / 2, 0, l / 2), rot: Math.PI / 2, n: new THREE.Vector3(1, 0, 0), ext: 0 },
    right: { o: new THREE.Vector3(w / 2, 0, -l / 2), rot: -Math.PI / 2, n: new THREE.Vector3(-1, 0, 0), ext: 0 },
  }[wid];
}
const WALL_FRAME = new Proxy({}, { get: (_, wid) => () => frameOf(R, wid) });
const uDirOf = (rot) => new THREE.Vector3(Math.cos(rot), 0, -Math.sin(rot));
function wallPointOf(r, wid, u, v, z = 0) {
  const f = frameOf(r, wid);
  return f.o.clone().addScaledVector(uDirOf(f.rot), u).add(new THREE.Vector3(0, v, 0)).addScaledVector(f.n, z);
}
const wallPoint = (wid, u, v, z = 0) => wallPointOf(R, wid, u, v, z);
const roomOffset = (r) => new THREE.Vector3(r.x || 0, 0, r.z || 0);
const opV = (o) => (o.kind === 'door' ? 0 : o.y);
/* Doors and windows of the neighbouring rooms that sit in the same wall: cut through here too. */
function passOps(wid) {
  if (!HOME || HOME.rooms.length < 2) return [];
  const f = frameOf(R, wid), org = roomOffset(R).add(f.o), ud = uDirOf(f.rot), len = wallLen(wid), out = [];
  for (const o2 of HOME.rooms) {
    if (o2 === R) continue;
    for (const op of o2.openings || []) {
      if (op.kind === 'radiator') continue;
      const f2 = frameOf(o2, op.wall);
      if (Math.abs(f2.n.dot(f.n)) < 0.99) continue;
      const a = roomOffset(o2).add(wallPointOf(o2, op.wall, op.off, 0)), b = roomOffset(o2).add(wallPointOf(o2, op.wall, op.off + op.w, 0));
      if (Math.abs(a.clone().sub(org).dot(f.n)) > 0.26) continue;
      const ua = a.clone().sub(org).dot(ud), ub = b.clone().sub(org).dot(ud);
      const u0 = Math.max(0, Math.min(ua, ub)), u1 = Math.min(len, Math.max(ua, ub));
      if (u1 - u0 < 0.1) continue;
      out.push({ u0, u1, v0: opV(op), v1: Math.min(opV(op) + op.h, H - 0.02), o: { ...op, pass: true } });
    }
  }
  return out;
}
function wallOps(wid) {
  return (R.openings || []).filter(o => o.wall === wid && o.kind !== 'radiator')
    .map(o => ({ u0: o.off, u1: o.off + o.w, v0: opV(o), v1: Math.min(opV(o) + o.h, H - 0.02), o })).concat(passOps(wid));
}
function wallBlocks(wid) {
  return (R.openings || []).filter(o => o.wall === wid).map(o => ({ u0: o.off, u1: o.off + o.w, v0: opV(o), v1: opV(o) + o.h }))
    .concat(passOps(wid).map(({ u0, u1, v0, v1 }) => ({ u0, u1, v0, v1 })));
}
function wallPieces(uStart, uEnd, h, ops, mat) {
  const g = new THREE.Group();
  const cuts = ops.filter(o => o.v0 < h).map(o => ({ ...o, v1: Math.min(o.v1, h) })).sort((a, b) => a.u0 - b.u0);
  const piece = (u0, u1, v0, v1) => { if (u1 - u0 > 0.001 && v1 - v0 > 0.001) put(g, box(u1 - u0, v1 - v0, T, mat, false), (u0 + u1) / 2, (v0 + v1) / 2, -T / 2); };
  let cur = uStart;
  for (const o of cuts) { piece(cur, o.u0, 0, h); piece(o.u0, o.u1, 0, o.v0); piece(o.u0, o.u1, o.v1, h); cur = Math.max(cur, o.u1); }
  piece(cur, uEnd, 0, h);
  return g;
}
function buildWindow(g, op) {
  const u0 = op.u0, u1 = op.u1, cx = (u0 + u1) / 2, ww = u1 - u0, sill = op.v0, top = op.v1, wh = top - sill, f = 0.055, z = -T / 2;
  if (!op.o.pass) {
    put(g, box(ww, f, 0.07, M.frame, false), cx, sill + f / 2, z);
    put(g, box(ww, f, 0.07, M.frame, false), cx, top - f / 2, z);
    put(g, box(f, wh, 0.07, M.frame, false), u0 + f / 2, sill + wh / 2, z);
    put(g, box(f, wh, 0.07, M.frame, false), u1 - f / 2, sill + wh / 2, z);
    if (ww > 0.7) put(g, box(f * 0.9, wh, 0.07, M.frame, false), cx, sill + wh / 2, z);
    put(g, ghost(box(ww - 2 * f, wh - 2 * f, 0.006, M.glass, false)), cx, sill + wh / 2, z);
  }
  if (sill > 0.05) put(g, box(ww + 0.08, 0.025, T + 0.05, M.frame, false), cx, sill - 0.0125, -T / 2 + 0.025);
  const c = 0.045;
  put(g, box(c, wh + c, 0.015, M.frame, false), u0 - c / 2, sill + (wh + c) / 2, 0.0075);
  put(g, box(c, wh + c, 0.015, M.frame, false), u1 + c / 2, sill + (wh + c) / 2, 0.0075);
  put(g, box(ww + 2 * c, c, 0.015, M.frame, false), cx, top + c / 2, 0.0075);
}
function buildDoor(g, op) {
  const c = 0.07, dh = op.v1, w = op.u1 - op.u0, cx = (op.u0 + op.u1) / 2;
  put(g, box(c, dh + c, 0.015, M.frame, false), op.u0 - c / 2, (dh + c) / 2, 0.0075);
  put(g, box(c, dh + c, 0.015, M.frame, false), op.u1 + c / 2, (dh + c) / 2, 0.0075);
  put(g, box(w + 2 * c, c, 0.015, M.frame, false), cx, dh + c / 2, 0.0075);
  if (op.o.pass) return;                       // the leaf belongs to the room that owns the door
  put(g, box(w - 0.01, dh - 0.01, 0.04, M.doorLeaf), cx, dh / 2, -0.03);
  put(g, box(0.12, 0.016, 0.016, M.steel), op.u1 - 0.12, 1.0, 0.0);
}
/* A window, door or radiator of this room (not a neighbour's door cut through the shared wall) can be picked and dragged. */
const tagOp = (g, o) => { if (!o.pass) { g.userData.opId = o.id; g.userData.roomId = R.id; } return g; };
function makeWall(parent, wid) {
  const len = wallLen(wid), F = WALL_FRAME[wid](), ops = wallOps(wid), blocks = wallBlocks(wid);
  const full = new THREE.Group(), cut = new THREE.Group();
  full.add(wallPieces(-F.ext, len + F.ext, H, ops, M.wall));
  cut.add(wallPieces(-F.ext, len + F.ext, CUT, ops, M.cut));
  let cur = 0;
  const skirt = (u0, u1) => { if (u1 - u0 > 0.01) for (const grp of [full, cut]) put(grp, box(u1 - u0, 0.07, 0.012, M.base, false), (u0 + u1) / 2, 0.035, 0.006); };
  for (const o of ops.filter(o => o.v0 < 0.08).sort((a, b) => a.u0 - b.u0)) { skirt(cur, o.u0); cur = Math.max(cur, o.u1); }
  skirt(cur, len);
  full.add(finishGroup(R.walls[wid], len, H, ops, blocks, (R.frames || []).filter(f => f.wall === wid)));
  cut.add(finishGroup(R.walls[wid], len, CUT, ops, blocks, []));
  for (const op of ops) {                       // each in its own group, so a tap finds the window or door, not the wall
    const og = tagOp(new THREE.Group(), op.o), oc = tagOp(new THREE.Group(), op.o);
    if (op.o.kind === 'window') { buildWindow(og, op); if (!op.o.pass) put(oc, box(op.u1 - op.u0, CUT + 0.006, T * 0.5, M.winPlan, false), (op.u0 + op.u1) / 2, (CUT + 0.006) / 2, -T / 2); }
    else { buildDoor(og, op); put(oc, box(op.u1 - op.u0, 0.02, T, M.doorPlan, false), (op.u0 + op.u1) / 2, 0.01, -T / 2); }
    full.add(og); cut.add(oc);
  }
  const wrap = new THREE.Group();
  wrap.userData.wallId = wid; wrap.userData.roomId = R.id;
  wrap.add(full, cut);
  wrap.position.copy(F.o);
  wrap.rotation.y = F.rot;
  parent.add(wrap);
  walls.push({ id: wid, roomId: R.id, full, cut, normal: F.n, point: roomOffset(R).add(F.o) });
}
function disposeTree(o) {
  o.traverse(c => { if (c.geometry) c.geometry.dispose(); if (c.material && c.material.userData && c.material.userData.own) c.material.dispose(); });
}
function buildOneRoom(r) {
  ctx(r);
  const g = new THREE.Group();
  g.position.set(r.x || 0, 0, r.z || 0);
  g.userData.roomGroup = r.id;
  /* A shop's flooring: its photo, one repeat as wide as the shop says (or its colour, with no photo). Otherwise a built-in floor, 2 m a repeat. */
  const fl = r.flooring, [rough, coat] = fl ? SURFACE_LOOK[fl.surface] : r.floor === 'carpet' ? [1, 0] : [0.6, 0.2];
  const ft = fl ? (fl.src ? imageTexture(fl.src) : null) : floorTexture(r.floor || 'oak');
  const floorMat = own(new THREE.MeshPhysicalMaterial({ color: fl && !fl.src ? fl.color : 0xffffff, map: ft, bumpMap: fl ? null : ft, bumpScale: 1.2,
    roughness: rough, clearcoat: coat, clearcoatRoughness: 0.4 }));
  const tw = fl ? fl.width / 100 : 2, th = fl ? fl.width / 100 * fl.aspect : 2;
  const fgeo = new THREE.PlaneGeometry(W, L), fuv = fgeo.attributes.uv, fpos = fgeo.attributes.position;
  for (let i = 0; i < fuv.count; i++) fuv.setXY(i, (fpos.getX(i) + (r.x || 0)) / tw, (fpos.getY(i) - (r.z || 0)) / th);   // planks run on across rooms
  const floor = new THREE.Mesh(fgeo, floorMat);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.userData.floor = r.id;
  g.add(floor);
  for (const wid of WALL_IDS) makeWall(g, wid);
  for (const o of r.openings || []) if (o.kind === 'radiator') {
    const rg = tagOp(new THREE.Group(), o), fins = Math.max(3, Math.round(o.w / 0.08)), finW = o.w / fins, d = 0.08;
    for (let i = 0; i < fins; i++) put(rg, rbox(finW - 0.006, o.h, d, 0.012, M.radiator), -o.w / 2 + finW / 2 + i * finW, o.y + o.h / 2, 0);
    rg.position.copy(wallPoint(o.wall, o.off + o.w / 2, 0, d / 2 + 0.03)); rg.rotation.y = WALL_FRAME[o.wall]().rot;
    g.add(rg);
  }
  const cgeo = new THREE.PlaneGeometry(W, L), cp = cgeo.attributes.position, cuv1 = new Float32Array(cp.count * 2);
  for (let i = 0; i < cp.count; i++) { cuv1[i * 2] = cp.getX(i); cuv1[i * 2 + 1] = cp.getY(i); }
  cgeo.setAttribute('uv1', new THREE.BufferAttribute(cuv1, 2));
  const ceil = new THREE.Mesh(cgeo, M.ceiling);
  ceil.rotation.x = Math.PI / 2; ceil.position.y = H; ceil.castShadow = true; ceil.receiveShadow = true;
  g.add(ceil);
  for (const wid of WALL_IDS) {                 // invisible full-height walls: daylight comes in through the windows only
    const F = WALL_FRAME[wid](), cw = wallPieces(-F.ext, wallLen(wid) + F.ext, H, wallOps(wid), M.caster);
    cw.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = false; o.raycast = () => {}; } });
    cw.position.copy(F.o); cw.rotation.y = F.rot;
    g.add(cw);
  }
  const items = new THREE.Group();
  g.add(items);
  homeGroup.add(g);
  views.set(r.id, { group: g, items });
}
function homeBounds(onlyFocus = true) {
  const rs = HOME ? HOME.rooms.filter(r => !onlyFocus || !focus || r.id === focus) : [];
  if (!rs.length) return { x0: -2, x1: 2, z0: -2, z1: 2, cx: 0, cz: 0, w: 4, l: 4, h: 2.5 };
  const b = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, h: 0 };
  for (const r of rs) { b.x0 = Math.min(b.x0, r.x - r.w / 2); b.x1 = Math.max(b.x1, r.x + r.w / 2); b.z0 = Math.min(b.z0, r.z - r.l / 2); b.z1 = Math.max(b.z1, r.z + r.l / 2); b.h = Math.max(b.h, r.h); }
  return { ...b, cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, w: b.x1 - b.x0, l: b.z1 - b.z0 };
}
function buildRoom() {                         // rebuild the whole home (doors between rooms depend on neighbours)
  if (!HOME) return;
  disposeTree(homeGroup);
  pruneTextures();
  homeGroup.clear(); views.clear(); walls = []; meshes.clear();
  for (const r of HOME.rooms) buildOneRoom(r);
  const fr = roomById(focus) || HOME.rooms[0];
  if (fr) ctx(fr);
  // sun through the first window of the home, from outside
  const wr = HOME.rooms.find(r => (r.openings || []).some(o => o.kind === 'window')), win = wr && wr.openings.find(o => o.kind === 'window');
  const sp = win ? roomOffset(wr).add(wallPointOf(wr, win.wall, win.off + win.w / 2, 0)) : new THREE.Vector3(0, 0, -3);
  const n = win ? frameOf(wr, win.wall).n : new THREE.Vector3(0, 0, 1);
  sun.position.copy(sp).addScaledVector(n, -4.5).add(new THREE.Vector3(n.z * 1.5, 5, -n.x * 1.5));
  const b = homeBounds(false);
  sun.target.position.set(b.cx, 0, b.cz);
  const ext = Math.max(b.w, b.l) / 2 + 2;
  Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 0.5, far: 30 });
  sun.shadow.camera.updateProjectionMatrix();
  syncItems();
  applyFocus();
  applyOffset();
  updateWalls();          // the walls facing the camera cut away at once, so a tap before the next frame isn't blocked by them
}
function applyFocus() {
  for (const [id, v] of views) v.group.visible = !focus || id === focus;
  showSelection();
  syncLamps();
}

/* ---------- Furniture: one builder per kind, origin at the floor centre, front facing +z ---------- */
const KINDS = {
  sofa: 'Sofa or armchair', bed: 'Bed', cot: 'Cot', wardrobe: 'Wardrobe', dresser: 'Chest of drawers',
  bookcase: 'Shelves or bookcase', table: 'Table or desk', chair: 'Chair', lamp: 'Floor lamp', rug: 'Rug',
  plant: 'Plant', box: 'Other (box shape)',
};
const wood = (c) => own(oakLike(c));
const paintM = (c, r = 0.55) => own(std(c, r));
const fabricM = (c) => own(cloth(c));
const shade = (c, k) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
/* A product's own surface (catalog.js: `surface`, a variant's cover or boards; SURFACES in finish.js) when it has one, else what
   its builder always drew (plain); and its trim (`trim`: a frame's or the legs' colour and surface), else Kobo's dark plinth. */
/* A bought piece's part (its slot: main or trim) as the work done to it leaves it (processes.js workLook): its paint, flat, in its
   colour; its film or fabric, with its photo when it has one. Null when nothing done to it changes how it looks (an oil, a varnish, a
   sanding, or no work): it's drawn as the product is. dim: a shade of it, as a builder darkens a part. */
function workedM(p, slot, plain, dim = 1) {
  const look = p.make && p.make.stacks && !isCabinet(p) ? workLook(p, { role: slot }) : null;
  if (!look || !look.color) return null;
  const c = dim === 1 ? look.color : shade(look.color, dim);
  return look.kind === 'paint' ? paintM(c, 0.5) : own(surfaceMat(look.surface, c, plain, look.tile));
}
/* Each tagged with its part (userData.slot, productSlots in processes.js: main, the cover or body; trim, the legs, plinth or frame), so the
   3D view keeps them apart (modelKit) and a part's timeline knows which meshes are which. A trim with nothing given for it is drawn
   as none: Kobo's dark plinth, or what the builder passes (the body's own material, for legs drawn like the top), as a copy of its own. */
const slotted = (m, slot) => { m.userData.slot = slot; return m; };
const surfaceM = (p, plain, dim = 1) => slotted(workedM(p, 'main', plain, dim) || own(surfaceMat(p.surface, dim === 1 ? p.color : shade(p.color, dim), plain)), 'main');
const trimM = (p, none = M.plinth) => slotted(workedM(p, 'trim', wood) || (p.trim && p.trim.color ? own(surfaceMat(p.trim.surface, p.trim.color, wood)) : own(none.clone())), 'trim');
/* A Kobo piece's boards in the room, by their role (the stack each is in, processes.js workLook): flat paint in its colour when it's
   painted, its film or fabric (with its photo, when it has one) when it's covered, flat paint when its board has no grain (MDF,
   melamine), else wood in the colour its finish gave it (finishColor); with no work on them, as they always were (plain). */
function pieceSurface(p, plain, role = 'carcass', key = null) {
  const look = p.make ? workLook(p, { role, key }) : null;
  if (!look) return surfaceM(p, plain);
  if (look.kind === 'film' || look.kind === 'fabric') return own(surfaceMat(look.surface, look.color, plain, look.tile));
  // a part with no cover of its own, in a piece whose box has one, is in its board's colour: the piece's is its box's
  const b = boardOf('main', p.make.main), mat = b ? b.board.material : 'pine', box = isCabinet(p) ? workLook(p, { role: 'carcass' }) : null, own1 = box && box.color ? boardHex(p, look) : p.color;
  return look.kind === 'paint' ? paintM(look.color, 0.5) : mat === 'mdf' || mat === 'melamine' ? paintM(own1, 0.5) : wood(own1);
}
function buildSofa(p) {
  const { w, d, h } = p, g = new THREE.Group(), fab = surfaceM(p, fabricM), dark = surfaceM(p, fabricM, 0.92);
  const leg = 0.07, armW = Math.min(0.17, w * 0.12), armH = Math.min(0.64, h * 0.76), seatTop = Math.min(0.46, h * 0.56), backD = Math.min(0.24, d * 0.26);
  put(g, box(w - 0.1, leg, d - 0.1, trimM(p)), 0, leg / 2, 0);
  for (const s of [-1, 1]) put(g, rbox(armW, armH - leg, d, 0.06, fab), s * (w / 2 - armW / 2), leg + (armH - leg) / 2, 0);
  const iw = w - 2 * armW, baseH = seatTop - 0.14 - leg;
  put(g, rbox(iw, baseH, d - 0.01, 0.03, dark), 0, leg + baseH / 2, 0);
  put(g, rbox(iw, h - leg, backD, 0.06, fab), 0, leg + (h - leg) / 2, -d / 2 + backD / 2);
  const n = iw > 1.25 ? 2 : 1, cw = (iw - 0.012 * (n + 1)) / n, cd = d - backD - 0.02;
  for (let i = 0; i < n; i++) put(g, rbox(cw, 0.16, cd, 0.07, fab), -iw / 2 + 0.012 + cw / 2 + i * (cw + 0.012), seatTop - 0.06, -d / 2 + backD + cd / 2 + 0.01);
  return g;
}
function buildBed(p) {
  const { w, d, h } = p, g = new THREE.Group(), fab = surfaceM(p, fabricM), duvet = fabricM('#f3efe8');
  const baseH = 0.32, mat = 0.2, head = Math.max(h, baseH + mat + 0.2);
  put(g, rbox(w, baseH, d, 0.03, fab), 0, baseH / 2, 0);
  put(g, rbox(w - 0.06, mat, d - 0.12, 0.06, M.mattress), 0, baseH + mat / 2, 0.03);
  put(g, rbox(w + 0.04, head, 0.1, 0.04, fab), 0, head / 2, -d / 2 + 0.05);
  put(g, rbox(w - 0.02, 0.07, d * 0.62, 0.035, duvet), 0, baseH + mat + 0.03, d / 2 - d * 0.31 - 0.02);
  const np = w > 1.2 ? 2 : 1, pw = (w - 0.2) / np;
  for (let i = 0; i < np; i++) put(g, rbox(pw - 0.06, 0.13, 0.4, 0.06, M.pillow), -w / 2 + 0.1 + pw / 2 + i * pw, baseH + mat + 0.06, -d / 2 + 0.33);
  return g;
}
/* A cot, from its official measures only (p.cot, cleanCot in app-data.js: its shop's page, tools/fetch_ikea.py; docs/CATALOG.md, "Cots").
   Its size (w its length, d its width, h its height) and the bed it takes (cot.bed, [width, length]; else the size in its name or its
   shop's line, "60 × 120"; else 60 × 120, the bed every cot in Kobo's catalogue takes) leave the frame: (size − bed) ÷ 2 at the ends
   (fx) and the sides (fz), the posts' section and the rails' depth (COT_FRAME_MIN when a shop's sizes leave less). Nobody publishes a
   rail's height, a bar's thickness or the base's, so they come from that frame: rails as tall as its thicker side, bars and the base
   as thick as its thinner one. Rows of square bars run round all four sides between the rails, the fewest whose gaps aren't wider than
   the cot's own (cot.gap), else COT_GAP_MAX. The base is in its lowest position, its mattress (cot.mattress, the one its shop pairs it
   with: bed-sized) topping out COT_DEPTH under the top, the least EN 716-1:2017 allows (clause 4.4.8.2, from the top of the thickest
   mattress the cot takes); with no mattress known, none is drawn and the base's top is there. The bottom rail's underside is at the
   clear height under the cot (cot.under) when that's under the base, else just under the base; a cot with a drawer (cot.drawer) has
   it just under the base, and the drawer's box fills the frame from the clear height up to it. Pure numbers, in metres, from the
   cot's centre on the floor: the tests check them. The mattress takes the inside's size, which is the bed's unless a shop's sizes
   leave less. */
const COT_DEPTH = 0.5, COT_GAP_MAX = 0.065, COT_FRAME_MIN = 0.01, COT_BED = [0.6, 1.2];
function cotLayout(p) {
  const c = p.cot || {}, named = /(\d{2,3})\s*[x×]\s*(\d{2,3})/.exec(`${p.name || ''} ${p.about || ''}`);
  const bed = c.bed || (named ? [named[1] / 100, named[2] / 100] : COT_BED);
  const fx = Math.max(COT_FRAME_MIN, (p.w - bed[1]) / 2), fz = Math.max(COT_FRAME_MIN, (p.d - bed[0]) / 2);
  const inL = p.w - 2 * fx, inW = p.d - 2 * fz, rail = Math.max(fx, fz), bar = Math.min(fx, fz), baseT = bar;
  const mattress = c.mattress ? { t: c.mattress, top: p.h - COT_DEPTH } : null;
  const baseTop = Math.max(baseT, mattress ? mattress.top - mattress.t : p.h - COT_DEPTH);
  const snug = baseTop - baseT - rail, clear = typeof c.under === 'number' ? c.under : null;   // snug: the bottom rail right under the base
  const rail0 = Math.max(0, clear !== null && !c.drawer ? Math.min(clear, snug) : snug);
  const drawer = c.drawer && clear !== null && clear < rail0 ? { y0: clear, y1: rail0 } : null;
  const most = c.gap || COT_GAP_MAX;
  const row = (span) => { const n = Math.max(1, Math.ceil((span - most) / (bar + most))); return { n, gap: (span - n * bar) / (n + 1) }; };
  return { fx, fz, bed, inL, inW, rail, bar, baseT, baseTop, mattress, rail0, drawer, long: row(inL), short: row(inW) };
}
function buildCot(p) {
  const L = cotLayout(p), { w, d, h } = p, g = new THREE.Group(), oak = surfaceM(p, wood);
  const { fx, fz, inL, inW, rail, bar, rail0 } = L, barY0 = rail0 + rail, barH = h - rail - barY0;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, box(fx, h, fz, oak), sx * (w / 2 - fx / 2), h / 2, sz * (d / 2 - fz / 2));
  // the long sides and the ends: a top and a bottom rail between the posts, and the bars between the rails
  const sides = [...[-1, 1].map(s => ({ along: 'x', span: inL, deep: fz, at: s * (d / 2 - fz / 2), row: L.long })),
    ...[-1, 1].map(s => ({ along: 'z', span: inW, deep: fx, at: s * (w / 2 - fx / 2), row: L.short }))];
  for (const s of sides) {
    const at = (u, y, mesh) => (s.along === 'x' ? put(g, mesh, u, y, s.at) : put(g, mesh, s.at, y, u));
    const piece = (len, ht, dp) => (s.along === 'x' ? box(len, ht, dp, oak) : box(dp, ht, len, oak));
    at(0, h - rail / 2, piece(s.span, rail, s.deep));
    at(0, rail0 + rail / 2, piece(s.span, rail, s.deep));
    if (barH > 0) for (let i = 0; i < s.row.n; i++) at(-s.span / 2 + s.row.gap * (i + 1) + bar * (i + 0.5), barY0 + barH / 2, piece(bar, barH, bar));
    if (L.drawer) at(0, (L.drawer.y0 + L.drawer.y1) / 2, piece(s.span, L.drawer.y1 - L.drawer.y0, s.deep));
  }
  put(g, box(inL, L.baseT, inW, oak), 0, L.baseTop - L.baseT / 2, 0);
  if (L.mattress) put(g, rbox(inL, L.mattress.t, inW, L.mattress.t / 4, M.mattress), 0, L.mattress.top - L.mattress.t / 2, 0);
  return g;
}
function buildWardrobe(p) {
  const { w, d, h } = p, g = new THREE.Group(), m = surfaceM(p, paintM), line = paintM(shade(p.color, 0.7), 0.8);
  put(g, rbox(w, h - 0.06, d - 0.02, 0.01, m), 0, 0.06 + (h - 0.06) / 2, -0.01);
  put(g, box(w - 0.04, 0.06, d - 0.06, trimM(p)), 0, 0.03, -0.02);
  const n = Math.max(1, Math.round(w / 0.5)), dw = w / n;
  for (let i = 1; i < n; i++) put(g, box(0.004, h - 0.08, 0.004, line, false), -w / 2 + i * dw, 0.06 + (h - 0.06) / 2, d / 2 - 0.018);
  for (let i = 0; i < n; i++) {
    const hx = -w / 2 + i * dw + (i % 2 ? 0.04 : dw - 0.04);
    put(g, box(0.014, 0.18, 0.025, M.steel), hx, Math.min(1.05, h * 0.55), d / 2 - 0.005);
  }
  return g;
}
/* A Kobo cabinet with a design of its own (described or changed in words; design.js), drawn from the same rows How it's made builds
   (solveRows): its boards, so open rows show inside, the drawer fronts with a 2 mm gap round each and their knobs or handles (the
   parts How it's made buys, hardware.js) unless they push open, the doors, flaps and folding doors' leaves (doorLeaves) with theirs by the
   free edge (a flap's at its top) unless their hinges push open, the shelves between rows, the legs, castors or plinth, the LED strips under the boards above their rows (hwLed;
   syncLamps lights them in the evening), and the holes as dark discs on the faces that show them. Nothing opens in the room: How
   it's made opens them. */
function buildCabinet(p) {
  const s = pieceDesign(p);
  if (s.frame) return buildTubeFrame(p, s);
  const t = designCtx(s).t, lay = solveRows(s, t), { w, d, h } = p, b = lay.baseH, H = h - b;
  const g = new THREE.Group(), m = pieceSurface(p, wood), inside = paintM(shade(p.color, 0.78), 0.9), dark = paintM(shade(p.color, 0.45), 0.8);
  // the drawer fronts and the doors, each from the stack of work it's in (processes.js workLook) when that isn't the box's
  const split = workSplits(p), ids = designIds(s.rows), made = new Map();
  // each board's own surface, by its key (kits.js), the ones in the same stack alike
  const stacks = split ? kitStacks(p.make).stacks : null, on = (role, key) => { if (!split) return m; const i = stackFor(stacks, { role, key }); if (!made.has(i)) made.set(i, pieceSurface(p, wood, role, key)); return made.get(i); };
  // the top; with a lid, its fixed strip at the back and the lid in front of it, a hairline between, the lid's knob or handle on top
  // by its front edge (cabinetKit's B and B2). Nothing opens in the room
  if (s.lid) {
    const gap = 0.001, lz = -d / 2 + LID_STRIP, kz = d / 2 - 0.04;
    put(g, box(w, t, LID_STRIP - gap / 2, on('carcass', 'top')), 0, h - t / 2, -d / 2 + (LID_STRIP - gap / 2) / 2);
    put(g, box(w, t, d - LID_STRIP - gap / 2, on('carcass', 'lid')), 0, h - t / 2, lz + gap / 2 + (d - LID_STRIP - gap / 2) / 2);
    if (s.pull === 'handle') { const hp = hwPull('handle', w); put(g, new THREE.Mesh(handleGeo(hp.centres, hp.proj).rotateX(-Math.PI / 2), paintM('#8c8a86', 0.35)), 0, h, kz); }
    else if (s.pull !== 'none') { const kp = hwPull('knob', w); put(g, new THREE.Mesh(new THREE.CylinderGeometry(kp.dia / 2, kp.dia / 2, kp.proj, 16), paintM(shade(p.color, 0.45), 0.8)), 0, h + kp.proj / 2, kz); }
  } else put(g, box(w, t, d, on('carcass', 'top')), 0, h - t / 2, 0);
  for (const sx of [-1, 1]) put(g, box(t, H - t, d, on('carcass', sx < 0 ? 'side-l' : 'side-r')), sx * (w / 2 - t / 2), b + (H - t) / 2, 0);
  for (const q of bottomBoards(s, lay, t)) put(g, box(q.x1 - q.x0, t, d, on('carcass', q.key)), (q.x0 + q.x1) / 2, b + t / 2, 0);
  put(g, box(w - 2 * t, H - 2 * t, 0.006, inside), 0, b + H / 2, -d / 2 + 0.003);
  for (const dv of lay.dividers) put(g, box(w - 2 * t, t, d - 0.01, on('carcass', `shelf:${ids[dv.after]}`)), 0, (dv.y0 + dv.y1) / 2, 0.005);
  const drawerPull = !runnerOf(p).push && s.pull !== 'none', metal = paintM('#8c8a86', 0.35);
  const doorPull = !(HINGES[s.hinges] || HINGES.soft).push && s.pull !== 'none';
  // a split row's boards between its columns, set back like the shelves
  for (const c of layCells(lay)) if (c.tray) { const T = trayAt(s, c, t); if (T) put(g, box(T.w, t, T.len, m), T.x, T.y, T.z0 - T.len / 2); }
  for (const v of columnBoards(s, lay)) { const gap = columnIn(s, lay, v, t); put(g, box(t, v.y1 - v.y0, d - 0.01 - gap, m), (v.x0 + v.x1) / 2, (v.y0 + v.y1) / 2, 0.005 - gap / 2); }
  // each row's columns (a row not split is one across the inside, rowCells): x is a column's centre, cw its width. What the gaps round
  // the fronts show is close behind them, and dark, when nothing else tells the fronts apart (no knobs or handles)
  const plain = s.pull === 'none', behind = plain ? 0.004 : t + 0.002, gapM = plain ? dark : inside;
  for (const r of layCells(lay)) {
    const x = (r.x0 + r.x1) / 2, cw = r.x1 - r.x0, pull = drawerPull ? hwPull(s.pull, cw - 0.004, r.h) : null;
    // a hanging rail under the board above, across the column, in the middle of the inside's depth (RAIL_DROP, railGeo)
    if (r.rail) put(g, new THREE.Mesh(railGeo(cw), metal), x, r.y1 - RAIL_DROP, (designCtx(s).tb - doorDeep(s, r, t)) / 2);
    // an open column's loose shelves
    if (r.fill === 'open' && r.shelves) for (const b of innerShelves(r, t)) { const gap = behindDoors(s, r, t); put(g, box(cw - 0.001, t, d - 0.02 - gap, m), x, r.y0 + b + t / 2, 0.005 - gap / 2); }
    if (r.fill === 'door' && r.opens === 'slide') continue;                   // drawn below
    if (r.fill === 'door') {
      put(g, box(cw, r.h, 0.004, gapM, false), x, (r.y0 + r.y1) / 2, d / 2 - behind);       // what the gaps round the doors show
      // each leaf (a door, a flap, a folding door's two), and the knob or handle on the leaves that have one: by a door's free edge,
      // up it; across a flap's top
      for (const [li, lf] of doorLeaves(s, r, t).entries()) {
        const L = lf.side === 'left', flap = lf.opens === 'down';
        put(g, box(lf.w, lf.h, t, on('door', `door:${cellKey(ids, r)}:${li}`)), (lf.x0 + lf.x1) / 2, (lf.y0 + lf.y1) / 2, d / 2 - t / 2);
        if (!doorPull || !lf.pull) continue;
        if (s.pull === 'handle') { const hp = hwPull('handle', flap ? lf.w : lf.h), geo = handleGeo(hp.centres, hp.proj);
          put(g, new THREE.Mesh(flap ? geo : geo.rotateZ(Math.PI / 2), metal), flap ? 0 : L ? lf.x1 - 0.035 : lf.x0 + 0.035, flap ? lf.y1 - HANDLE_DROP : lf.y1 - 0.04 - hp.centres / 2, d / 2); }
        else { const kp = hwPull('knob', lf.w);
          put(g, new THREE.Mesh(new THREE.CylinderGeometry(kp.dia / 2, kp.dia / 2, kp.proj, 16).rotateX(Math.PI / 2), dark), flap ? 0 : L ? lf.x1 - 0.04 : lf.x0 + 0.04, flap ? lf.y1 - 0.04 : lf.y1 - Math.min(lf.h / 3, 0.07), d / 2 + kp.proj / 2); }
      }
      continue;
    }
    // a closed row's fixed front, inset between the sides and flush with their front edges (cabinetKit's Q, or the letter after the
    // doors')
    if (r.fill === 'closed') { put(g, box(cw, r.h, t, on('door', `front:${cellKey(ids, r)}`)), x, (r.y0 + r.y1) / 2, d / 2 - t / 2); continue; }
    if (r.fill !== 'drawer') continue;
    const y = (r.y0 + r.y1) / 2;
    put(g, box(cw - 0.004, r.h - 0.004, t, on('front', `drawer:${cellKey(ids, r)}:face`)), x, y, d / 2 - t / 2);
    put(g, box(cw, r.h, 0.004, gapM, false), x, y, d / 2 - behind);          // what the gaps round a front show
    if (pull && s.pull === 'handle') put(g, new THREE.Mesh(handleGeo(pull.centres, pull.proj), metal), x, r.y1 - handleDrop(r.h), d / 2);
    else if (pull) put(g, new THREE.Mesh(new THREE.CylinderGeometry(pull.dia / 2, pull.dia / 2, pull.proj, 16).rotateX(Math.PI / 2), dark), x, y, d / 2 + pull.proj / 2);
  }
  // the sliding doors, one in front of the next as their kit places them, each with its pull sunk into it; and the rails the small kit's
  // hang from, which show over them
  for (const r of doorCells(lay)) if (r.opens === 'slide') {
    const S = slideOf(s, r, t), rp = hwRecess(), own = String(p.ref || '').startsWith('basic:');      // a shop's product isn't built with Kobo's kit
    if (!S) continue;
    const slid = doorLeaves(s, r, t);
    // a line of shadow where one passes in front of the next: seen square on, they'd read as one board
    for (const [i, a] of slid.entries()) {
      const b = slid[i + 1], front = b && (a.z < b.z ? a : b);
      if (b) put(g, box(0.004, a.h, 0.001, dark, false), front === a ? a.x1 + 0.002 : b.x0 - 0.002, (a.y0 + a.y1) / 2, d / 2 - (front === a ? b : a).z + 0.0005);
    }
    for (const [li, lf] of slid.entries()) {
      const z = d / 2 - lf.z, at = slidePull(lf), rim = rp ? rp.dia / 2 : 0.02, out = rp ? rp.out : 0.002;
      put(g, box(lf.w, lf.h, t, on('door', `door:${ids[r.ri]}:${li}`)), (lf.x0 + lf.x1) / 2, (lf.y0 + lf.y1) / 2, z - t / 2);
      if (!own) continue;
      put(g, new THREE.Mesh(new THREE.CylinderGeometry(rim, rim, out, 24).rotateX(Math.PI / 2), metal), at.x, at.y, z + out / 2);
      put(g, new THREE.Mesh(new THREE.CircleGeometry(rim * 0.75, 24), dark), at.x, at.y, z + out + 0.0003);
      if (S.part.type === 'hung' && li < 2) put(g, box(r.x1 - r.x0, S.part.rail.h, S.part.rail.w, metal, false), (r.x0 + r.x1) / 2, r.y1 - S.part.rail.h / 2, z - t / 2);
    }
  }
  const legM = s.base.type === 'legs' ? trimM(p, m) : null;
  if (s.base.type === 'legs') for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, b, 14), legM);
    leg.castShadow = true; put(g, leg, sx * (w / 2 - 0.05), b / 2, sz * (d / 2 - 0.05));
  }
  if (s.base.type === 'castors') {
    const c = hwCastorAt(b), [wheel, fork] = castorGeos(b, c.wheel);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      put(g, new THREE.Mesh(wheel.geo(), dark), sx * (w / 2 - 0.06), wheel.y, sz * (d / 2 - 0.06));
      put(g, new THREE.Mesh(fork.geo(), metal), sx * (w / 2 - 0.06), fork.y, sz * (d / 2 - 0.06));
    }
  }
  if (s.base.type === 'plinth') put(g, box(w, b, d - 0.03, trimM(p)), 0, b / 2, -0.015);
  // on the wall: lights with no cable, as How it's made fits them (outerParts); then what's screwed to its outside
  if (s.base.type === 'wall') for (const r of [...lay.rows.filter(x => x.led), ...(s.under ? [null] : [])]) {
    const L = hwStick(r ? w - 2 * t - 0.02 : w - 0.02);
    if (!L) continue;
    const glow = paintM('#eeede9', 0.4), sh = L.part.h, z = d / 2 - (r ? Math.max(...r.cells.map(c => doorDeep(s, c, t))) : 0) - 0.02 - L.part.w / 2, y = r ? r.y1 : 0;
    put(g, box(L.len, sh, L.part.w, glow, false), 0, y - sh / 2, z).userData.strip = { mat: glow, color: new THREE.Color(...LAMP_TONES[s.ledTone || 'warm'][2]), y: y - sh, z, len: L.len, h: r ? r.h : 0.5 };
  }
  for (const f of fixedSpots(s, lay, t)) for (const at of f.at) {
    const p = f.part, hook = f.o.what === 'hooks', m2 = new THREE.Mesh(hook ? hookGeo(p) : handleGeo(p.len - p.flange, p.proj), paintM(hook ? '#c2a25a' : '#2b2b2b', 0.35));
    if (f.dir[0]) m2.rotation.y = f.dir[0] * Math.PI / 2;
    put(g, m2, ...at);
  }
  const led = s.base.type !== 'wall' && lay.rows.some(r => r.led) ? hwLed(s, t) : null;
  if (led && led.len > 0) {
    const pw = (led.profile && hwNum(led.profile.w)) || 0.018, ph = (led.profile && hwNum(led.profile.h)) || 0.011, glow = paintM('#eeede9', 0.4);
    const color = new THREE.Color(...LAMP_TONES[led.tone][2]);
    for (const r of lay.rows) if (r.led) {
      const z = d / 2 - Math.max(...r.cells.map(c => doorDeep(s, c, t))) - 0.02 - pw / 2;
      put(g, box(led.len, ph, pw, glow, false), 0, r.y1 - ph / 2, z).userData.strip = { mat: glow, color, y: r.y1 - ph, z, len: led.len, h: r.h };
    }
  }
  const hole = paintM('#2a2723', 0.95), turn = { top: [-Math.PI / 2, 0], bottom: [Math.PI / 2, 0], back: [0, Math.PI], left: [0, -Math.PI / 2], right: [0, Math.PI / 2] };
  for (const o of s.holes) {
    const at = holeAt(s, o, t, designCtx(s).tb), disc = new THREE.Mesh(new THREE.CircleGeometry(at.r, 28), hole), [rx, ry] = turn[o.on];
    disc.rotation.set(rx, ry, 0);
    const out = 0.0015;
    put(g, disc, at.x + (o.on === 'left' ? -out : o.on === 'right' ? out : 0), at.y + (o.on === 'top' ? out : o.on === 'bottom' ? -out : 0), at.z + (o.on === 'back' ? -out : 0));
  }
  return g;
}
/* A metal frame (frame.js): its bars where How it's made puts them, and its boards. The connectors are the tubes' own colour from this
   far, so only the square tube's cubes are drawn. */
function buildTubeFrame(p, s) {
  const ctx = designCtx(s), { f, st, L } = frameWork(s, ctx), g = new THREE.Group();
  const metal = own(std(FRAME_HEX[st.tone], 0.45, { metalness: st.tone === 'bare' ? 0.5 : 0.1 })), cube = f.tube === 'square' && !L.weld ? own(std(st.tone === 'grey' ? FRAME_HEX.grey : FRAME_HEX.black, 0.6)) : null;
  if (L.weld) for (const b of L.bars) { const m = new THREE.Mesh(weldGeo(b, f.tube === 'round', 16), metal); m.castShadow = m.receiveShadow = true; put(g, m, ...b.c); }
  else for (const b of L.bars) {
    const m = new THREE.Mesh(f.tube === 'round' ? new THREE.CylinderGeometry(b.sec.a / 2, b.sec.a / 2, b.len, 16) : new THREE.BoxGeometry(...b.s), metal);
    if (f.tube === 'round') { if (b.axis === 'x') m.rotation.z = Math.PI / 2; else if (b.axis === 'z') m.rotation.x = Math.PI / 2; }
    m.castShadow = m.receiveShadow = true; put(g, m, ...b.c);
  }
  if (cube) for (const n of L.nodes) put(g, box(st.link.body, st.link.body, st.link.body, cube), ...n.at);
  if (f.tube === 'round') for (const n of L.nodes) { const m = new THREE.Mesh(new THREE.CylinderGeometry(st.link.tube[0] / 2 + 0.005, st.link.tube[0] / 2 + 0.005, st.link.deep, 16), metal);
    if (!n.dirs.some(x => x[1] === 'y')) m.rotation.x = Math.PI / 2; m.castShadow = true; put(g, m, ...n.at); }
  for (const b of L.boards) put(g, box(b.x1 - b.x0, ctx.t, b.z1 - b.z0, pieceSurface(p, wood, 'carcass', b.key)), (b.x0 + b.x1) / 2, b.y - ctx.t / 2, (b.z0 + b.z1) / 2);
  return g;
}
function buildDresser(p) {
  // Kobo's own, stretched past one sheet, has its drawers in two columns (pieceDesign)
  if ((p.make && p.make.spec) || (isCabinet(p) && pieceDesign(p).rows[0].fill === 'cells')) return buildCabinet(p);
  const { w, d, h } = p, g = new THREE.Group(), m = pieceSurface(p, wood), groove = paintM(shade(p.color, 0.45), 0.8);
  const legH = Math.min(0.14, h * 0.15);
  put(g, rbox(w, h - legH, d, 0.02, m), 0, legH + (h - legH) / 2, 0);
  const n = Math.max(1, Math.min(5, Math.round((h - legH) / 0.25))), bot = legH + 0.02, top = h - 0.03, fh = (top - bot) / n;
  for (let i = 1; i < n; i++) put(g, box(w - 0.05, 0.006, 0.004, groove, false), 0, bot + i * fh, d / 2 + 0.001);
  if (!runnerOf(p).push)                                 // a handle on each drawer, unless its runners open it with a push
    for (let i = 0; i < n; i++) put(g, box(Math.min(0.12, w * 0.3), 0.012, 0.004, groove, false), 0, bot + (i + 1) * fh - 0.03, d / 2 + 0.001);
  const legM = trimM(p, m);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, legH, 14), legM);
    leg.castShadow = true; put(g, leg, sx * (w / 2 - 0.05), legH / 2, sz * (d / 2 - 0.05));
  }
  return g;
}
/* IKEA's KALLAX, drawn as IKEA's booklets build it (docs/FURNITURE-SOURCES.md): a frame of thick panels (the top and the bottom the
   whole width, the sides between them) round square cubes split by thin ones (a shelf across each row's top, dividers between the
   columns), open at the back. The one on its underframe stands on four steel legs joined by rails at their tops, the unit's own
   height above them. IKEA gives only the outside sizes: the panels are about 38 and 16 mm thick (measured by others, and as the
   booklets draw them), so a cube is about 33.7 cm inside. Known by its product in IKEA España's catalogue: its columns and rows,
   and on the underframe, the unit's height. How it's made takes apart the 2 × 2 ones (kallaxKit, assembly.js). */
const KALLAX_T = 0.038, KALLAX_IN = 0.016;
const KALLAX = { 'ikea-20275814': [2, 2], 'ikea-s89442641': [2, 2, 0.765], 'ikea-80275887': [2, 4], 'ikea-00275848': [1, 4],
  'ikea-90301555': [2, 1], 'ikea-30372188': [1, 3], 'ikea-90522420': [2, 3], 'ikea-10409932': [3, 4], 'ikea-30275861': [4, 4],
  'ikea-70301537': [5, 5] };
function kallaxOf(p) {
  const m = /^shop:ikea-es:(ikea-s?\d{8})$/.exec(String((p && p.ref) || ''));
  const k = m && Object.prototype.hasOwnProperty.call(KALLAX, m[1]) ? KALLAX[m[1]] : null;
  if (!k) return null;
  const body = k[2] ? Math.min(k[2], p.h) : p.h;
  return { id: m[1], cols: k[0], rows: k[1], body, legs: p.h - body };
}
/* Where a KALLAX's panels go, about the floor's centre with the front to +z: [kind, x, y, z, w, h, d], bottom row first. */
function kallaxPanels(p, k) {
  const { w, d } = p, T = KALLAX_T, t = KALLAX_IN, y0 = k.legs, H = k.body, iw = w - 2 * T, ih = H - 2 * T;
  const cw = (iw - (k.cols - 1) * t) / k.cols, ch = (ih - (k.rows - 1) * t) / k.rows;
  const out = [['bottom', 0, y0 + T / 2, 0, w, T, d], ['top', 0, y0 + H - T / 2, 0, w, T, d]];
  for (const s of [-1, 1]) out.push(['side', s * (w / 2 - T / 2), y0 + H / 2, 0, T, ih, d]);
  for (let r = 0; r < k.rows; r++) {
    const y = y0 + T + r * (ch + t);
    if (r) out.push(['shelf', 0, y - t / 2, 0, iw, t, d]);
    for (let c = 1; c < k.cols; c++) out.push(['divider', -iw / 2 + c * cw + (c - 1) * t + t / 2, y + ch / 2, 0, t, ch, d]);
  }
  return out;
}
/* Its underframe, the same way: a leg under each end of the sides, on a foot, and rails between the legs' tops, their outer faces
   flush with the legs'. IKEA gives the frame as 76 × 39 × 18 cm; the steel's own sizes are as its booklet draws them. */
function kallaxFrame(p, k) {
  const L = 0.035, R = 0.035, rt = 0.015, foot = 0.012, fw = Math.min(p.w, 0.76), fd = Math.min(p.d, 0.39), top = k.legs, out = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (fw / 2 - L / 2), z = sz * (fd / 2 - L / 2);
    out.push(['leg', x, foot + (top - foot) / 2, z, L, top - foot, L], ['foot', x, foot / 2, z, 0.026, foot, 0.026]);
  }
  for (const s of [-1, 1]) out.push(['rail', 0, top - R / 2, s * (fd / 2 - rt / 2), fw - 2 * L, R, rt], ['end', s * (fw / 2 - rt / 2), top - R / 2, 0, rt, R, fd - 2 * L]);
  return out;
}
const hexFoot = (w, h) => new THREE.CylinderGeometry(w / 2, w / 2, h, 6);      // a foot: a hexagonal bolt head
function buildKallax(p, k) {
  const g = new THREE.Group(), m = surfaceM(p, paintM), steel = paintM(p.color, 0.35);
  for (const [, x, y, z, sx, sy, sz] of kallaxPanels(p, k)) put(g, box(sx, sy, sz, m), x, y, z);
  if (k.legs > 0.02) for (const [kind, x, y, z, sx, sy, sz] of kallaxFrame(p, k)) {
    const part = kind === 'foot' ? new THREE.Mesh(hexFoot(sx, sy), M.plinth) : box(sx, sy, sz, steel);
    part.castShadow = true; put(g, part, x, y, z);
  }
  return g;
}
function buildBookcase(p) {
  const kx = kallaxOf(p); if (kx) return buildKallax(p, kx);
  if (p.make && p.make.spec) return buildCabinet(p);
  const { w, d, h } = p, g = new THREE.Group(), m = pieceSurface(p, paintM), t = 0.02, rnd = seeded(Math.round(w * 1000 + h * 10));
  for (const s of [-1, 1]) put(g, box(t, h, d, m), s * (w / 2 - t / 2), h / 2, 0);
  put(g, box(w, t, d, m), 0, h - t / 2, 0);
  put(g, box(w - 2 * t, h - t, 0.008, m), 0, (h - t) / 2, -d / 2 + 0.004);
  const n = Math.max(1, Math.round(h / 0.36)), sp = (h - t) / n;
  const colours = ['#c8705d', '#9aaeb6', '#e2d1b9', '#b5968d', '#7d8f6c', '#eee2d3', '#3d3833'];
  for (let i = 0; i < n; i++) {
    const y = i * sp;
    put(g, box(w - 2 * t, t, d, m), 0, y + t / 2, 0);
    let x = -w / 2 + t + 0.02;
    while (x < w / 2 - t - 0.12 && rnd() < 0.93) {
      const bw = 0.02 + rnd() * 0.035, bh = Math.min(sp - 0.06, 0.18 + rnd() * 0.12);
      if (rnd() < 0.2) { x += 0.08; continue; }
      put(g, box(bw, bh, Math.min(d - 0.04, 0.2), own(std(colours[Math.floor(rnd() * colours.length)], 0.8))), x + bw / 2, y + t + bh / 2, 0);
      x += bw + 0.002;
    }
  }
  return g;
}
function buildTable(p) {
  const { w, d, h } = p, g = new THREE.Group(), m = surfaceM(p, wood), legs = trimM(p, m), t = 0.035;
  put(g, rbox(w, t, d, 0.01, m), 0, h - t / 2, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, box(0.045, h - t, 0.045, legs), sx * (w / 2 - 0.06), (h - t) / 2, sz * (d / 2 - 0.06));
  return g;
}
function buildChair(p) {
  const { w, d, h } = p, g = new THREE.Group(), m = surfaceM(p, wood), frame = trimM(p, m), seat = Math.min(0.46, h * 0.55);
  put(g, rbox(w, 0.03, d, 0.01, m), 0, seat, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(g, box(0.03, seat, 0.03, frame), sx * (w / 2 - 0.03), seat / 2, sz * (d / 2 - 0.03));
  for (const sx of [-1, 1]) put(g, box(0.03, h - seat, 0.03, frame), sx * (w / 2 - 0.03), seat + (h - seat) / 2, -d / 2 + 0.03);
  put(g, rbox(w - 0.02, Math.min(0.2, (h - seat) * 0.5), 0.025, 0.01, m), 0, h - Math.min(0.1, (h - seat) * 0.25), -d / 2 + 0.03);
  return g;
}
const ribTex = (() => {
  const c = document.createElement('canvas'); c.width = 4; c.height = 32;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, 4, 32);
  x.fillStyle = 'rgba(120,108,92,0.35)'; x.fillRect(0, 0, 4, 3);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
function buildLamp(p) {
  const { w, h } = p, r = w / 2, g = new THREE.Group();
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.7, r * 0.78, 0.022, 32), M.lampFoot);
  foot.castShadow = true; put(g, foot, 0, 0.011, 0);
  const sh = Math.max(0.2, h - 0.04), geo = new THREE.CylinderGeometry(r, r, sh, 40, 1, true), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * sh / 0.028);
  const mat = own(new THREE.MeshStandardMaterial({ color: p.color, map: ribTex, emissiveMap: ribTex, emissive: 0x000000, roughness: 1, side: THREE.DoubleSide }));
  const s = new THREE.Mesh(geo, mat); s.castShadow = false;
  put(g, s, 0, 0.04 + sh / 2, 0);
  g.userData.lamp = { mat, y: 0.04 + sh * 0.55 };
  return g;
}
function buildRug(p) {
  const g = new THREE.Group();
  let mat;
  if (p.photo) {
    const tex = imageTexture(assetUrl(p.photo), true);
    mat = own(new THREE.MeshPhysicalMaterial({ map: tex, bumpMap: tex, bumpScale: 2, roughness: 1, sheen: 0.7, sheenRoughness: 0.85, sheenColor: 0xffffff, alphaTest: 0.5 }));
  } else mat = own(new THREE.MeshPhysicalMaterial({ color: p.color, roughness: 1, sheen: 0.7, sheenRoughness: 0.85, sheenColor: 0xffffff, normalMap: weaveNormal, normalScale: new THREE.Vector2(0.8, 0.8) }));
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.d), mat);
  plane.rotation.x = -Math.PI / 2; plane.position.y = 0.008; plane.receiveShadow = true;
  g.add(plane);
  return g;
}
function buildPlant(p) {
  const { w, h } = p, g = new THREE.Group(), r = w / 2, potH = Math.min(0.35, h * 0.3);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.62, r * 0.5, potH, 28), M.pot); pot.castShadow = true;
  put(g, pot, 0, potH / 2, 0);
  const leaf = own(std(p.color, 0.7)), rnd = seeded(Math.round(h * 1000));
  for (let i = 0; i < 14; i++) {
    const s = r * (0.35 + rnd() * 0.3), a = rnd() * Math.PI * 2, rr = rnd() * r * 0.55;
    const m = new THREE.Mesh(new THREE.SphereGeometry(s, 12, 10), leaf); m.castShadow = true;
    m.scale.y = 0.75;
    put(g, m, Math.cos(a) * rr, potH + (h - potH) * (0.3 + rnd() * 0.6), Math.sin(a) * rr);
  }
  return g;
}
function buildBox(p) { const g = new THREE.Group(); put(g, rbox(p.w, p.h, p.d, 0.015, surfaceM(p, paintM)), 0, p.h / 2, 0); return g; }
/* A space to fill (spaces.js): not furniture but a measured gap, a see-through box in the selection's green with its edges drawn.
   It casts no shadow; it's dragged and sized like a piece, and what's picked from "Find what fits" takes its place. Not in KINDS:
   shops can't list one. */
const SPACE_KIND = 'space';
const spaceFill = new THREE.MeshBasicMaterial({ color: 0x2c6b58, transparent: true, opacity: 0.16, depthWrite: false });
const spaceEdge = new THREE.LineBasicMaterial({ color: 0x2c6b58 });
function buildSpace(p) {
  const g = new THREE.Group(), geo = new THREE.BoxGeometry(p.w, p.h, p.d);
  put(g, ghost(new THREE.Mesh(geo, spaceFill)), 0, p.h / 2, 0);
  put(g, ghost(new THREE.LineSegments(new THREE.EdgesGeometry(geo), spaceEdge)), 0, p.h / 2, 0);
  return g;
}
const BUILD = { sofa: buildSofa, bed: buildBed, cot: buildCot, wardrobe: buildWardrobe, dresser: buildDresser, bookcase: buildBookcase,
  table: buildTable, chair: buildChair, lamp: buildLamp, rug: buildRug, plant: buildPlant, box: buildBox, [SPACE_KIND]: buildSpace };
const assetUrl = (id) => blobSrc('/_blob/' + id);
/* What draws a piece: its structure when it has one (a Kobo cabinet, or a product you buy whose structure is set: design.js, SPEC_KINDS),
   else its kind's builder. A shop's 3D model still replaces it in the room (buildItem): the structure is what opens, in its 3D view. */
// a Kobo cabinet whose fronts or doors are worked unlike its box is drawn as its boards (buildCabinet), so each shows its own work
const builderOf = (p) => ((p.make && p.make.spec && SPEC_KINDS.has(p.kind)) || workSplits(p) ? buildCabinet : BUILD[p.kind] || buildBox);

/* Shop 3D models (glTF), scaled to the product's measured size and stood on the floor. */
const gltfCache = new Map();
function loadModel(id) {
  if (!gltfCache.has(id)) gltfCache.set(id, fetch(assetUrl(id)).then(r => { if (!r.ok) throw new Error('missing'); return r.text(); })
    .then(text => new Promise((res, rej) => new GLTFLoader().parse(text, '', (g) => res(g.scene), rej))));
  return gltfCache.get(id);
}
function fitModel(src, p) {
  const m = src.clone(true);
  const b = new THREE.Box3().setFromObject(m), s = b.getSize(new THREE.Vector3());
  m.scale.set(p.w / (s.x || 1), p.h / (s.y || 1), p.d / (s.z || 1));
  const b2 = new THREE.Box3().setFromObject(m), c = b2.getCenter(new THREE.Vector3());
  m.position.set(-c.x, -b2.min.y, -c.z);
  m.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
  const g = new THREE.Group(); g.add(m); return g;
}

/* ---------- Product previews: pictures for catalogue cards, from a small renderer of their own ----------
   productPreview(p, view) resolves to a PNG data URL of the product as rooms draw it (its builder, or its shop's 3D model);
   a moulding is a short length of strip in wood, cut to its profile. One render at a time; each picture is kept. */
const PREVIEW_VIEWS = { '3q': [-0.8, 0.7, 1.15], side: [-1, 0.28, 0.02], top: [0.001, 1, 0.012], front: [0, 0.28, 1] };
const previewCache = new Map();
let pv = null, pvQueue = Promise.resolve();
function previewKit() {
  if (pv) return pv;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); r.setSize(320, 200, false);
  r.toneMapping = THREE.NeutralToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
  const s = new THREE.Scene();
  s.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.35;
  s.add(new THREE.HemisphereLight(0xffffff, 0xcdbfa8, 1.4), new THREE.AmbientLight(0xffffff, 0.3));
  const light = new THREE.DirectionalLight(0xfff3e2, 2.4);
  light.castShadow = true; light.shadow.mapSize.set(1024, 1024); light.shadow.radius = 4; light.shadow.bias = -0.0004; light.shadow.normalBias = 0.02;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ opacity: 0.16 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true;
  const holder = new THREE.Group();
  s.add(light, light.target, ground, holder);
  return (pv = { r, s, light, ground, holder, cam: new THREE.PerspectiveCamera(28, 320 / 200, 0.005, 100) });
}
/* A moulding's cross-section (u across its face, v its thickness, in metres), drawn like the catalogue's profile drawing. */
function mouldingShape(m) {
  const w = m.face, d = m.depth, s = new THREE.Shape();
  if (m.shape === 'half') { s.moveTo(-w / 2, 0); s.absellipse(0, 0, w / 2, d, Math.PI, 0, true); s.lineTo(-w / 2, 0); }
  else if (m.shape === 'corner') { const t = Math.min(d * 0.6, Math.max(0.003, Math.min(d, w) * 0.35)); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, t); s.lineTo(-w / 2 + t, t); s.lineTo(-w / 2 + t, d); s.lineTo(-w / 2, d); s.lineTo(-w / 2, 0); }
  else if (m.shape === 'profiled') { s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, d * 0.45); s.quadraticCurveTo(w * 0.3, d * 0.45, w * 0.2, d); s.lineTo(-w / 2, d); s.lineTo(-w / 2, 0); }
  else { s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(w / 2, d); s.lineTo(-w / 2, d); s.lineTo(-w / 2, 0); }
  return s;
}
/* A 30 cm length of a moulding lying face up, its end towards the viewer so the profile shows. */
function mouldingPiece(m, color) {
  const len = 0.3, geo = new THREE.ExtrudeGeometry(mouldingShape(m), { depth: len, bevelEnabled: false, curveSegments: 18 });
  geo.translate(0, 0, -len / 2);
  const pos = geo.attributes.position, uv = geo.attributes.uv;          // grain along the strip
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getZ(i) * 2, (pos.getX(i) + pos.getY(i)) * 2);
  const mesh = new THREE.Mesh(geo, wood(color || '#e0c08f'));
  mesh.castShadow = mesh.receiveShadow = true;
  const g = new THREE.Group(); g.add(mesh); return g;
}
async function previewObject(p) {
  if (p.kind === 'moulding' && p.moulding) return mouldingPiece(p.moulding, p.color);
  if (p.model) { try { return fitModel(await loadModel(p.model), p); } catch (e) { /* drawn by its builder instead */ } }
  const g = new THREE.Group(); g.add(builderOf(p)(p)); return g;
}
function productPreview(p, view = '3q') {
  const key = [p.ref, view, p.kind, p.w, p.d, p.h, p.color, p.model, p.moulding && JSON.stringify(p.moulding), p.make && JSON.stringify(p.make)].join('|');
  if (previewCache.has(key)) return previewCache.get(key);
  const job = pvQueue.then(async () => {
    const k = previewKit(), o = await previewObject(p);
    k.holder.add(o);
    const b = new THREE.Box3().setFromObject(o), c = b.getCenter(new THREE.Vector3()), rad = Math.max(0.02, b.getSize(new THREE.Vector3()).length() / 2);
    const dir = new THREE.Vector3(...PREVIEW_VIEWS[view] || PREVIEW_VIEWS['3q']).normalize();
    k.cam.up.set(0, view === 'top' ? 0 : 1, view === 'top' ? -1 : 0);
    k.cam.position.copy(c).addScaledVector(dir, rad / Math.sin(THREE.MathUtils.degToRad(k.cam.fov) / 2) * 0.92);
    k.cam.near = rad * 0.05; k.cam.far = rad * 20; k.cam.lookAt(c); k.cam.updateProjectionMatrix();
    // then move in or out so the corners this view sees fill the picture (a long sofa seen end-on is small in its sphere)
    let ext = 0;
    k.cam.updateMatrixWorld();                     // project() reads the camera's matrices, which lookAt alone doesn't refresh
    for (let i = 0; i < 8; i++) { const q = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).project(k.cam); ext = Math.max(ext, Math.abs(q.x), Math.abs(q.y)); }
    if (ext > 0.05) { const dist = k.cam.position.distanceTo(c) * ext / 0.86; k.cam.position.copy(c).addScaledVector(dir, dist); k.cam.lookAt(c); }
    k.ground.position.set(c.x, b.min.y - 0.0005, c.z); k.ground.scale.setScalar(rad * 8);
    k.light.position.set(c.x + rad * 1.2, c.y + rad * 3, c.z + rad * 2); k.light.target.position.copy(c);
    Object.assign(k.light.shadow.camera, { left: -rad * 1.6, right: rad * 1.6, top: rad * 1.6, bottom: -rad * 1.6, near: 0.01, far: rad * 8 });
    k.light.shadow.camera.updateProjectionMatrix();
    k.r.render(k.s, k.cam);
    const blob = await new Promise(res => k.r.domElement.toBlob(res, 'image/webp', 0.9));      // PNG where WebP can't be written
    k.holder.remove(o); disposeTree(o);
    if (!blob) throw new Error('no-picture');
    return URL.createObjectURL(blob);
  });
  pvQueue = job.catch(() => {});
  previewCache.set(key, job);
  job.catch(() => previewCache.delete(key));
  return job;
}

/* ---------- Placed items (positions are in their room's own coordinates) ---------- */
const meshes = new Map();       // item id -> group
const fp = (it) => (it.rot % 2 ? { w: it.p.d, d: it.p.w } : { w: it.p.w, d: it.p.d });
function clampIn(it, x, z) {
  const f = fp(it), lx = -W / 2 + f.w / 2, hx = W / 2 - f.w / 2, lz = -L / 2 + f.d / 2, hz = L / 2 - f.d / 2;
  return { x: lx > hx ? 0 : clamp(x, lx, hx), z: lz > hz ? 0 : clamp(z, lz, hz) };
}
/* How high a piece's underside is in room r: on the floor, or where one that hangs on the wall hangs (hangsAt, design.js), lower when
   its top would go through the ceiling. */
const itemUp = (it, r) => Math.max(0, Math.min(hangsAt(it.p), (r ? r.h : Infinity) - it.p.h));
/* The turn that puts a hung piece's back to the wall nearest (x, z), where it's dragged: it stays on its wall until another is
   clearly nearer, as a window does (planWallAt). */
function hungTurn(it, r, x, z) {
  const off = [z + r.l / 2, x + r.w / 2, r.l / 2 - z, r.w / 2 - x], now = it.rot % 4, best = off.reduce((a, v, i) => (v < off[a] ? i : a), 0);
  return off[now] - off[best] < 0.15 ? now : best;
}
const HUNG_WALLS = ['back', 'left', 'front', 'right'];          // by a piece's turn: the wall its back is to (clampItem)
/* A hung piece put with its middle u along wall wid, from that wall's left end: its turn and place. */
function hungOn(it, r, wid, u) {
  const f = frameOf(r, wid), at = f.o.clone().addScaledVector(uDirOf(f.rot), u), rot = HUNG_WALLS.indexOf(wid);
  return { rot, ...clampItem(r, { ...it, rot, x: at.x, z: at.z }) };
}
/* Where a drag holds a hung piece: in 3D, on a wall standing in view, along it from the piece's middle (dragged over the walls you see,
   as a window is); null in the plan or when its own wall is cut away, where it follows the pointer at its height instead. */
function hungHold(it, r) {
  const at = mode === 'plan' ? null : wallAt(r), wid = HUNG_WALLS[it.rot % 4]; if (!at || at.wid !== wid) return null;
  const f = frameOf(r, wid);
  return new THREE.Vector3(it.x, 0, it.z).sub(f.o).setY(0).dot(uDirOf(f.rot)) - at.u;
}
function snapWalls(it, x, z) {
  const S = 0.05, f = fp(it);
  if (x - f.w / 2 + W / 2 < S) x = -W / 2 + f.w / 2;
  if (W / 2 - x - f.w / 2 < S) x = W / 2 - f.w / 2;
  if (z - f.d / 2 + L / 2 < S) z = -L / 2 + f.d / 2;
  if (L / 2 - z - f.d / 2 < S) z = L / 2 - f.d / 2;
  return { x, z };
}
function findItem(id) {
  if (!HOME) return null;
  for (const r of HOME.rooms) { const it = r.items.find(i => i.id === id); if (it) return { r, it }; }
  return null;
}
function buildItem(it, room) {
  room = room || (findItem(it.id) || {}).r;
  const v = room && views.get(room.id); if (!v) return;
  const old = meshes.get(it.id);
  if (old) { disposeTree(old); old.parent && old.parent.remove(old); }
  const g = new THREE.Group();
  g.userData.itemId = it.id;
  const p = it.p;
  g.add(builderOf(p)(p));
  if (p.model) loadModel(p.model).then(src => {
    if (meshes.get(it.id) !== g) return;
    disposeTree(g); g.clear(); g.add(fitModel(src, p));
  }).catch(() => {});
  g.position.set(it.x, itemUp(it, room), it.z);
  g.rotation.y = it.rot * Math.PI / 2;
  v.items.add(g);
  meshes.set(it.id, g);
}
function syncItems() {
  if (!HOME) return;
  const ids = new Set();
  for (const r of HOME.rooms) for (const it of r.items) {
    ids.add(it.id);
    const g = meshes.get(it.id), v = views.get(r.id);
    if (!g || g.parent !== (v && v.items)) buildItem(it, r); else placeItem(it);
  }
  for (const [id, g] of meshes) if (!ids.has(id)) { disposeTree(g); g.parent && g.parent.remove(g); meshes.delete(id); }
  syncLamps();
}
function placeItem(it) { const g = meshes.get(it.id); if (g) { g.position.set(it.x, itemUp(it, (findItem(it.id) || {}).r), it.z); g.rotation.y = it.rot * Math.PI / 2; } }

/* ---------- Day and evening ---------- */
/* A lamp's light (a placed lamp's `light`, cleanLight in app-data.js): its colour as a bulb's colour temperature, and how bright
   it is. Warm and Normal are how every lamp shone before there was a choice. */
const LAMP_TONES = { warm: ['Warm', 2700, [1, 0.78, 0.55]], neutral: ['Neutral', 4000, [1, 0.88, 0.74]], cool: ['Cool', 6500, [0.9, 0.95, 1]] };
const LAMP_LEVELS = { dim: ['Dim', 2.5], normal: ['Normal', 6], bright: ['Bright', 12] };
const hasKey = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
function lampLight(it) {
  const l = it.light || {};
  return { color: new THREE.Color(...LAMP_TONES[hasKey(LAMP_TONES, l.tone) ? l.tone : 'warm'][2]),
    power: LAMP_LEVELS[hasKey(LAMP_LEVELS, l.level) ? l.level : 'normal'][1] };
}
const lampLights = new THREE.Group();
scene.add(lampLights);
function syncLamps() {
  if (!HOME) return;
  const ev = !!HOME.evening;
  disposeTree(lampLights); lampLights.clear();
  hemi.intensity = ev ? 0.08 : 1.4; amb.intensity = ev ? 0.03 : 0.3; sun.intensity = ev ? 0 : 2.6;
  scene.environmentIntensity = ev ? 0.05 : 0.35;
  renderer.toneMappingExposure = ev ? 1.3 : 1;
  const warm = new THREE.Color(1, 0.78, 0.55);
  let n = 0;
  for (const r of HOME.rooms) {
    const visible = !focus || r.id === focus;
    let inRoom = 0;
    for (const it of r.items) {
      const g = meshes.get(it.id); if (!g || it.p.kind !== 'lamp') continue;
      let info = null; g.traverse(o => { if (o.userData.lamp) info = o.userData.lamp; });
      if (!info) continue;
      const light = lampLight(it);                 // the shade glows in its light's colour, a little brighter for a brighter bulb
      info.mat.emissive.copy(ev ? light.color : new THREE.Color(0)); info.mat.emissiveIntensity = ev ? 1.1 * Math.sqrt(light.power / 6) : 0;
      if (ev && visible && n < 8) {
        const pl = new THREE.PointLight(light.color, light.power, 0, 2);
        pl.position.set(r.x + it.x, info.y, r.z + it.z);
        pl.userData.item = it.id;
        if (n < 2) { pl.castShadow = true; pl.shadow.mapSize.set(512, 512); pl.shadow.camera.near = 0.04; pl.shadow.camera.far = 8; pl.shadow.bias = -0.0012; pl.shadow.normalBias = 0.02; pl.shadow.camera.updateProjectionMatrix(); }
        lampLights.add(pl); n++; inRoom++;
      }
    }
    if (ev && visible && !inRoom && n < 8) {      // a room without lamps still gets a soft ceiling light
      const pl = new THREE.PointLight(warm, 4, 0, 2); pl.position.set(r.x, r.h - 0.3, r.z); lampLights.add(pl); n++;
    }
  }
  // the LED strips in Kobo's cabinets (buildCabinet) glow in the evening in their light's colour, and each piece that has them adds
  // one light, under its top strip and shining down: after the lamps, with no shadow and not counted as the room's lamp, a few at most
  let lit = 0;
  for (const r of HOME.rooms) {
    const visible = !focus || r.id === focus;
    for (const it of r.items) {
      const g = meshes.get(it.id); if (!g) continue;
      const strips = []; g.traverse(o => { if (o.userData.strip) strips.push(o.userData.strip); });
      if (!strips.length) continue;
      for (const sp of strips) { sp.mat.emissive.copy(ev ? sp.color : new THREE.Color(0)); sp.mat.emissiveIntensity = ev ? 1.6 : 0; }
      if (ev && visible && lit < 4) {
        const top = strips.reduce((a, b) => (b.y > a.y ? b : a)), off = [0, top.y - 0.01, top.z];
        const sl = new THREE.SpotLight(top.color, CAB_LED_CD * top.len, Math.max(0.5, top.h * 2), 1.2, 0.85, 2);
        sl.userData.item = it.id; sl.userData.off = off;
        lampLights.add(sl, sl.target); placeCabLight(sl, r, it); lit++;
      }
    }
  }
  applyTheme();
}
/* A cabinet's LED light (a SpotLight whose userData.off is where it is in the piece) and its target, where the piece is now: turned
   with it a quarter at a time. */
const CAB_LED_CD = 3;                                    // a metre of strip's light in the room, set by eye as the lamps are
function placeCabLight(sl, r, it) {
  const [x, y, z] = sl.userData.off, a = it.rot * Math.PI / 2, c = Math.cos(a), sn = Math.sin(a);
  sl.position.set(r.x + it.x + x * c + z * sn, y + itemUp(it, r), r.z + it.z - x * sn + z * c);
  sl.target.position.copy(sl.position); sl.target.position.y -= 1;
}
function syncLampPositions() {
  for (const pl of lampLights.children) {
    const f = pl.userData.item && findItem(pl.userData.item); if (!f) continue;
    if (pl.userData.off) { placeCabLight(pl, f.r, f.it); continue; }
    pl.position.x = f.r.x + f.it.x; pl.position.z = f.r.z + f.it.z;
  }
}

/* ---------- Selection highlight ---------- */
const hlMat = new THREE.LineBasicMaterial({ color: 0x2c6b58 });
const selBox = ghost(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), hlMat));
selBox.visible = false; scene.add(selBox);
let selId = null;
function showSelection() {
  const f = selId && findItem(selId);
  if (!f || (focus && f.r.id !== focus)) { selBox.visible = false; return; }
  const it = f.it, d = fp(it);
  selBox.visible = true;
  selBox.position.set(f.r.x + it.x, itemUp(it, f.r) + it.p.h / 2 + 0.005, f.r.z + it.z);
  selBox.scale.set(d.w + 0.02, Math.max(0.02, it.p.h + 0.01), d.d + 0.02);
}
function selectItem(id) { selId = id; showSelection(); engineHooks.onSelect(id); }
/* The wall the Walls tab is editing, tinted in the selection colour so picking a wall doesn't have to move the view.
   showWall({ r, wid, z0, z1 }) for that wall between two heights, showWall(null) to clear it. */
const wallFill = new THREE.MeshBasicMaterial({ color: 0x2c6b58, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });   // walls are pale in both themes, so a fixed dark green
const wallSel = new THREE.Group();
wallSel.add(ghost(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), wallFill)), ghost(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1)), hlMat)));
wallSel.visible = false; scene.add(wallSel);
let selWall = null, wallFlash = 0;
function showWall(m) {
  const same = m && selWall && m.r.id === selWall.r.id && m.wid === selWall.wid && m.z0 === selWall.z0 && m.z1 === selWall.z1 && m.u0 === selWall.u0 && m.u1 === selWall.u1;
  selWall = m;
  if (!m) return;
  if (!same) wallFlash = performance.now();       // a new pick flashes; editing the same wall doesn't
  const len = m.wid === 'back' || m.wid === 'front' ? m.r.w : m.r.l;
  const u0 = m.u0 ?? 0, u1 = m.u1 ?? len;                // m.u0, m.u1: just that stretch of it (a moulding)
  wallSel.position.copy(roomOffset(m.r).add(wallPointOf(m.r, m.wid, (u0 + u1) / 2, (m.z0 + m.z1) / 2, 0.035)));   // in front of padded panels (3.2 cm)
  wallSel.rotation.y = frameOf(m.r, m.wid).rot;
  wallSel.scale.set(u1 - u0, m.z1 - m.z0, 1);
}

/* ---------- Picking and dragging: furniture inside its room; whole rooms in the plan ---------- */
const canvas = renderer.domElement;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
let drag = null, down = null;
/* A press on something locked (a piece, or a room whose measurements are locked, and its windows, doors and radiators): it stays put
   and the drag turns the view; once the pointer has moved, onLocked says why, once a press. */
let lockedTry = null;
const engineHooks = { onSelect: () => {}, onWall: () => {}, onChange: () => {}, onRoomTap: () => {}, onRoomMoved: () => {}, onToolTap: () => {}, onItemTap: () => {}, onBlankTap: () => {},
  onOpening: () => {}, onOpMoved: () => {}, onFrame: () => {}, onFrameMoved: () => {}, onLocked: () => {} };
function aim(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  cam.updateMatrixWorld();             // the camera may have moved (a fit, a glide) since the last frame was drawn
  ray.setFromCamera(ndc, cam);
}
/* A tap on the wall within a fingertip of a piece that hangs there means the piece: a floating shelf is a few pixels tall on a phone.
   Its box on screen, at least FINGER across and down. */
const FINGER = 36, hungV = new THREE.Vector3();
function hungNear(roomId) {
  const r = roomById(roomId), px = canvas.clientWidth / 2, py = canvas.clientHeight / 2;
  let best = null, bestD = Infinity;
  for (const it of r ? r.items : []) {
    const g = meshes.get(it.id); if (!hangsAt(it.p) || !g || !shown(g)) continue;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    g.updateWorldMatrix(true, false);
    for (const x of [-it.p.w / 2, it.p.w / 2]) for (const y of [0, it.p.h]) for (const z of [-it.p.d / 2, it.p.d / 2]) {
      const v = hungV.set(x, y, z).applyMatrix4(g.matrixWorld).project(cam);
      x0 = Math.min(x0, v.x * px); x1 = Math.max(x1, v.x * px); y0 = Math.min(y0, v.y * py); y1 = Math.max(y1, v.y * py);
    }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, dx = Math.abs(ndc.x * px - cx), dy = Math.abs(ndc.y * py - cy);
    if (dx <= Math.max(x1 - x0, FINGER) / 2 && dy <= Math.max(y1 - y0, FINGER) / 2 && dx + dy < bestD) { best = it.id; bestD = dx + dy; }
  }
  return best;
}
const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
function pick() {
  for (const h of ray.intersectObjects([homeGroup], true)) {
    if (!shown(h.object)) continue;
    let o = h.object;
    while (o && !o.userData.itemId && !o.userData.opId && !o.userData.frameId && !o.userData.wallId && !o.userData.floor) o = o.parent;
    if (!o) continue;
    if (o.userData.itemId) return { item: o.userData.itemId, point: h.point };
    if (o.userData.opId) return { op: o.userData.opId, room: o.userData.roomId, point: h.point };
    if (o.userData.frameId) return { frame: o.userData.frameId, room: o.userData.roomId, point: h.point };
    if (o.userData.wallId) { const near = hungNear(o.userData.roomId); return near ? { item: near, point: h.point } : { wall: o.userData.wallId, room: o.userData.roomId }; }
    return { floor: o.userData.floor, point: h.point };
  }
  return null;
}
/* ---------- Tools: Select (the default), Measure, Paint and Spot ----------
   The others only read the home: a tap reports the face it hit, and nothing is dragged or selected. Spot is the chat's: the next tap
   is the place its message is about (chatSpotTap, ask.jsx). */
let tool = 'select';
function setTool(t) { tool = t; selectItem(null); clearMeasure(); markSurfaces([]); canvas.style.cursor = t === 'select' ? 'grab' : 'crosshair'; }
const normalMat = new THREE.Matrix3();
/* The face under the pointer: the point, its outward normal in the home's space, and what it belongs to (if anything). */
function pickFace() {
  for (const h of ray.intersectObjects([homeGroup], true)) {
    if (!shown(h.object) || !h.face) continue;
    const out = { point: h.point.clone(), normal: h.face.normal.clone().applyMatrix3(normalMat.getNormalMatrix(h.object.matrixWorld)).normalize() };
    let o = h.object;
    while (o && !o.userData.itemId && !o.userData.wallId && !o.userData.floor) o = o.parent;
    if (o && o.userData.itemId) out.item = o.userData.itemId;
    else if (o && o.userData.wallId) { out.wall = o.userData.wallId; out.room = o.userData.roomId; }
    else if (o) out.floor = o.userData.floor;
    return out;
  }
  return null;
}
/* Distance from face a to face b. Straight out from a, so for two parallel faces (a wall and the side of a wardrobe)
   it doesn't matter where on b you tap. When both points lie on the same face, the straight line between them. */
function measureBetween(a, b) {
  const off = b.point.clone().sub(a.point), s = off.dot(a.normal);
  if (Math.abs(s) < 0.01) return { d: off.length(), from: a.point.clone(), to: b.point.clone(), along: true };
  return { d: Math.abs(s), from: b.point.clone().addScaledVector(a.normal, -s), to: b.point.clone(), along: false };
}
const measureGroup = new THREE.Group(), markGroup = new THREE.Group();
scene.add(measureGroup, markGroup);
/* Measurements are drawn in ink (--fg), as on a drawing: they read on any wall. Paint's surface tints are clay (--clay). */
const toolMat = new THREE.MeshBasicMaterial({ color: 0x141414, depthTest: false }), toolLine = new THREE.LineBasicMaterial({ color: 0x141414, depthTest: false });
const markMat = new THREE.MeshBasicMaterial({ color: 0xa5543f, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide });
const dotGeo = new THREE.SphereGeometry(0.025, 14, 10);
const measureLabel = document.createElement('div');
measureLabel.className = 'mlabel'; measureLabel.hidden = true; stage.appendChild(measureLabel);
let measureMid = null;
function clearMeasure() {
  for (const c of measureGroup.children) if (c.isLine) c.geometry.dispose();
  measureGroup.clear(); measureLabel.hidden = true; measureMid = null;
}
/* Dots on the tapped points and, once there are two, the line that was measured with its length on it. */
function drawMeasure(dots, line, text) {
  clearMeasure();
  for (const p of dots) { const m = ghost(new THREE.Mesh(dotGeo, toolMat)); m.position.copy(p); m.renderOrder = 10; measureGroup.add(m); }
  if (line) {
    const l = ghost(new THREE.Line(new THREE.BufferGeometry().setFromPoints(line), toolLine)); l.renderOrder = 10; measureGroup.add(l);
    measureMid = line[0].clone().lerp(line[1], 0.5); measureLabel.textContent = text;
  }
}
/* Tint the surfaces chosen for painting: [{ r, wid, z0, z1 }] for part of a wall, [{ r, it }] for a piece of furniture. */
function markSurfaces(list) {
  for (const c of markGroup.children) c.geometry.dispose();
  markGroup.clear();
  for (const m of list) {
    let mesh;
    if (m.it) {
      const d = fp(m.it);
      mesh = new THREE.Mesh(new THREE.BoxGeometry(d.w + 0.02, m.it.p.h + 0.01, d.d + 0.02), markMat);
      mesh.position.set(m.r.x + m.it.x, itemUp(m.it, m.r) + m.it.p.h / 2 + 0.005, m.r.z + m.it.z);
    } else {
      const len = m.wid === 'back' || m.wid === 'front' ? m.r.w : m.r.l;
      mesh = new THREE.Mesh(new THREE.PlaneGeometry(len, m.z1 - m.z0), markMat);
      mesh.position.copy(roomOffset(m.r).add(wallPointOf(m.r, m.wid, len / 2, (m.z0 + m.z1) / 2, 0.006)));
      mesh.rotation.y = frameOf(m.r, m.wid).rot;
      mesh.userData.wall = m.wid;
    }
    mesh.userData.room = m.r.id;
    markGroup.add(ghost(mesh));
  }
}
/* The spot picked for Ask Kobo: a ring on the floor, on the wall or on top of the piece there, over everything, in ink with a white
   edge so it reads on any floor. spot: { room, x, z, y (how high it lies), wall? } in the room's own measures, or null. */
const spotMark = new THREE.Group();
for (const [r0, r1, color, order] of [[0.08, 0.16, 0xffffff, 10], [0.1, 0.14, 0x141414, 11], [0, 0.03, 0x141414, 11]]) {
  const m = ghost(new THREE.Mesh(new THREE.RingGeometry(r0, r1, 40), new THREE.MeshBasicMaterial({ color, depthTest: false, side: THREE.DoubleSide })));
  m.renderOrder = order; spotMark.add(m);
}
spotMark.visible = false; scene.add(spotMark);
let spotAt = null;
function showSpot(spot) { spotAt = spot || null; }
function placeSpotMark() {
  const r = spotAt && HOME && roomById(spotAt.room), w = r && spotAt.wall && walls.find(x => x.roomId === r.id && x.id === spotAt.wall);
  spotMark.visible = !!r && (!focus || focus === r.id) && (!w || w.full.visible);
  if (!spotMark.visible) return;
  spotMark.position.set((r.x || 0) + spotAt.x, spotAt.y + (w ? 0 : 0.02), (r.z || 0) + spotAt.z);
  if (w) { const f = frameOf(r, spotAt.wall); spotMark.position.addScaledVector(f.n, 0.04); spotMark.rotation.set(0, f.rot, 0); }
  else spotMark.rotation.set(-Math.PI / 2, 0, 0);
}
const labelV = new THREE.Vector3();
function updateToolMarks() {
  drawDims();
  placeSpotMark();
  for (const m of markGroup.children) {        // a tint on a cut-away wall would float in the air
    const w = m.userData.wall && walls.find(x => x.roomId === m.userData.room && x.id === m.userData.wall);
    m.visible = (!focus || m.userData.room === focus) && (!w || w.full.visible);
  }
  const sw = selWall && walls.find(x => x.roomId === selWall.r.id && x.id === selWall.wid);
  wallSel.visible = !!sw && sw.full.visible && (!focus || selWall.r.id === focus);
  // the tint shows for a second, then fades to the outline, so the finish being chosen reads in its true colour
  wallFill.opacity = 0.3 * Math.max(0, Math.min(1, (1.6 - (performance.now() - wallFlash) / 1000) / 0.6));
  wallSel.children[0].visible = wallFill.opacity > 0;
  if (!measureMid) return;
  labelV.copy(measureMid).project(cam);
  measureLabel.hidden = labelV.z > 1;
  measureLabel.style.left = ((labelV.x + 1) / 2 * stage.clientWidth) + 'px';
  measureLabel.style.top = ((1 - labelV.y) / 2 * stage.clientHeight) + 'px';
}

/* Snap a room's edges to its neighbours': flush with a 10 cm wall between, or lined up. */
function snapRoom(r, x, z) {
  const S = 0.18, gap = 0.1;
  let bx = null, bz = null;
  for (const o of HOME.rooms) {
    if (o === r) continue;
    const xs = [o.x + o.w / 2 + gap + r.w / 2, o.x - o.w / 2 - gap - r.w / 2, o.x - o.w / 2 + r.w / 2, o.x + o.w / 2 - r.w / 2];
    const zs = [o.z + o.l / 2 + gap + r.l / 2, o.z - o.l / 2 - gap - r.l / 2, o.z - o.l / 2 + r.l / 2, o.z + o.l / 2 - r.l / 2];
    for (const c of xs) if (Math.abs(c - x) < S && (bx === null || Math.abs(c - x) < Math.abs(bx - x))) bx = c;
    for (const c of zs) if (Math.abs(c - z) < S && (bz === null || Math.abs(c - z) < Math.abs(bz - z))) bz = c;
  }
  return { x: Math.round((bx ?? x) * 100) / 100, z: Math.round((bz ?? z) * 100) / 100 };
}
canvas.addEventListener('pointerdown', (e) => {
  if (!HOME || (e.pointerType === 'mouse' && e.button !== 0)) return;
  aim(e);
  down = { x: e.clientX, y: e.clientY };
  tween = null; lockedTry = null;
  if (tool !== 'select') return;               // Measure and Paint act on a tap, in endDrag
  const p = pick();
  if (!p) return;
  const arranging = editable && mode === 'plan' && !focus && HOME.rooms.length > 1;
  if (p.item && arranging) p.floor = findItem(p.item).r.id;      // in the whole-home plan, anything in a room moves the room
  if (p.item && !arranging) {
    selectItem(p.item);
    if (!editable) return;
    const f = findItem(p.item);
    if (f.it.locked) { lockedTry = { what: 'piece', x: e.clientX, y: e.clientY }; return; }
    drag = { id: p.item, pid: e.pointerId, ox: f.r.x + f.it.x - p.point.x, oz: f.r.z + f.it.z - p.point.z, along: hangsAt(f.it.p) ? hungHold(f.it, f.r) : null };
    floorPlane.constant = -p.point.y;
  } else if ((p.op || p.frame) && editable && focus === p.room) {      // a window, door, radiator or moulding: it slides along the walls
    const kind = p.op ? 'op' : 'frame', r = roomById(p.room), t = r && wallThing(r, kind, p.op || p.frame);
    if (!t) return;
    if (kind === 'op' && r.lockMeasures) { lockedTry = { what: 'measures', x: e.clientX, y: e.clientY }; return; }
    const f = frameOf(r, t.wall), u = p.point.clone().sub(roomOffset(r).add(f.o)).dot(uDirOf(f.rot));
    drag = { kind, id: t.o.id, wroom: r.id, pid: e.pointerId, du: t.u + t.w / 2 - u, dv: t.v + t.h / 2 - p.point.y, at: t.wall,   // where on it it was held
      wall0: t.wall, cu0: t.u + t.w / 2, cv0: t.v + t.h / 2 };                                                                  // and where it started
  } else if (p.floor && arranging) {
    const r = roomById(p.floor);
    if (r.lockMeasures) { lockedTry = { what: 'measures', x: e.clientX, y: e.clientY }; return; }
    drag = { room: r.id, pid: e.pointerId, ox: r.x - p.point.x, oz: r.z - p.point.z };
    floorPlane.constant = 0;
  } else return;
  controls().enabled = false;
  try { canvas.setPointerCapture(e.pointerId); } catch (er) {}      // a pointer already let go can't be captured
});
canvas.addEventListener('pointermove', (e) => {
  aim(e);
  if (lockedTry && Math.hypot(e.clientX - lockedTry.x, e.clientY - lockedTry.y) > 8) { engineHooks.onLocked(lockedTry.what); lockedTry = null; }
  if (drag && e.pointerId === drag.pid) {
    if (drag.kind) { dragThing(e); return; }
    if (drag.id && drag.along !== null) {                          // a hung piece, over the walls in view
      const f = findItem(drag.id), at = f && wallAt(f.r); if (!at) return;
      const to = hungOn(f.it, f.r, at.wid, at.u + drag.along);
      f.it.rot = to.rot; f.it.x = Math.round(to.x * 100) / 100; f.it.z = Math.round(to.z * 100) / 100;
      drag.moved = true; placeItem(f.it); showSelection();
      return;
    }
    if (!ray.ray.intersectPlane(floorPlane, hit)) return;
    if (drag.room) {
      const r = roomById(drag.room), s = snapRoom(r, hit.x + drag.ox, hit.z + drag.oz);
      r.x = s.x; r.z = s.z; views.get(r.id).group.position.set(r.x, 0, r.z);
      drag.moved = true; showSelection(); engineHooks.onRoomMoved(r.id, false);
      return;
    }
    const f = findItem(drag.id); if (!f) return;
    ctx(f.r);
    const px = hit.x + drag.ox - f.r.x, pz = hit.z + drag.oz - f.r.z;
    let c;
    if (hangsAt(f.it.p)) { f.it.rot = hungTurn(f.it, f.r, px, pz); c = clampItem(f.r, { ...f.it, x: px, z: pz }); }      // along the walls, and round a corner
    else { c = clampIn(f.it, px, pz); c = snapWalls(f.it, c.x, c.z); }
    f.it.x = Math.round(c.x * 100) / 100; f.it.z = Math.round(c.z * 100) / 100;
    drag.moved = true;
    placeItem(f.it); showSelection(); syncLampPositions();
    return;
  }
  if (e.pointerType !== 'mouse') return;
  if (tool !== 'select') { canvas.style.cursor = 'crosshair'; return; }
  const p = pick();
  const fixed = p && p.op && (roomById(p.room) || {}).lockMeasures;      // a window, door or radiator of a room whose measurements are locked
  canvas.style.cursor = p && editable && (p.op || p.frame) && p.room === focus && !fixed ? 'move' : p && (p.item || (editable && (p.wall || p.op || p.frame))) ? 'pointer' : p && p.floor && editable && mode === 'plan' && !focus && HOME && HOME.rooms.length > 1 && !(roomById(p.floor) || {}).lockMeasures ? 'move' : 'grab';
});
function endDrag(e) {
  lockedTry = null;
  if (drag && e.pointerId === drag.pid) {
    const d = drag; drag = null; controls().enabled = true;
    try { canvas.releasePointerCapture(e.pointerId); } catch (er) {}
    if (d.kind) { if (d.moved) { opDirty = false; buildRoom(); (d.kind === 'op' ? engineHooks.onOpMoved : engineHooks.onFrameMoved)(d.wroom, d.id); down = null; return; } }
    else if (d.moved && d.room) { buildRoom(); engineHooks.onRoomMoved(d.room, true); }
    else if (d.moved) engineHooks.onChange();
    if (d.moved) { down = null; return; }
  }
  if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) {       // a tap, not an orbit
    aim(e);
    if (tool !== 'select') { down = null; engineHooks.onToolTap(tool, pickFace()); return; }
    const p = pick();
    if (p && p.wall) engineHooks.onWall(p.room, p.wall);
    else if (p && p.floor && !focus) { selectItem(null); engineHooks.onRoomTap(p.floor); }
    else if (!p || p.floor) { selectItem(null); engineHooks.onBlankTap(); }
    else if (p.item) engineHooks.onItemTap(p.item);         // selected on the way down; a tap (not a drag) also opens its panel
    else if (p.op) engineHooks.onOpening(p.room, p.op);
    else if (p.frame) engineHooks.onFrame(p.room, p.frame);
  }
  down = null;
}
/* ---------- Windows, doors, radiators and mouldings, dragged along the walls ----------
   What hangs on a wall follows the pointer over its room's walls: in 3D over the inner faces standing full height (walls cut away for
   the view don't count), and on round a corner onto the next wall; in the plan along the wall nearest the pointer, any of the four. It
   stays inside the wall, moves by the centimetre and settles in the middle when it comes within 4 cm of it. It moves up and down too,
   but a door stands on the floor. The room is rebuilt once a frame while it moves (opDirty), and its distances to the wall's ends,
   the floor and the ceiling show as it goes (drawDims). */
let opDirty = false;
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), tmpHit = new THREE.Vector3();
function wallAt(r) {
  let best = null;
  for (const w of walls) {
    if (w.roomId !== r.id || !w.full.visible) continue;
    const f = frameOf(r, w.id), org = roomOffset(r).add(f.o), len = w.id === 'back' || w.id === 'front' ? r.w : r.l;
    const den = ray.ray.direction.dot(f.n); if (den > -1e-4) continue;                   // its inner face, seen from inside
    const t = org.clone().sub(ray.ray.origin).dot(f.n) / den; if (t <= 0) continue;
    ray.ray.at(t, tmpHit);
    const u = tmpHit.clone().sub(org).dot(uDirOf(f.rot)), v = tmpHit.y;
    if (u < -0.4 || u > len + 0.4 || v < -0.5 || v > r.h + 0.5) continue;              // a little past an end still counts
    if (!best || t < best.t) best = { t, wid: w.id, u, v };
  }
  return best;
}
function planWallAt(r, cur) {
  if (!ray.ray.intersectPlane(groundPlane, tmpHit)) return null;
  const x = tmpHit.x - (r.x || 0), z = tmpHit.z - (r.z || 0);
  const d = { back: Math.abs(z + r.l / 2), front: Math.abs(z - r.l / 2), left: Math.abs(x + r.w / 2), right: Math.abs(x - r.w / 2) };
  let wid = WALL_IDS.reduce((a, b) => (d[b] < d[a] ? b : a));
  if (cur && d[cur] - d[wid] < 0.15) wid = cur;            // stays on its wall unless another is clearly nearer
  const f = frameOf(r, wid);
  return { wid, u: tmpHit.clone().sub(roomOffset(r).add(f.o)).dot(uDirOf(f.rot)), v: null };
}
/* A window, door or radiator of room r ('op'), or a moulding ('frame'): its wall, and its rectangle in that wall's measures. */
function wallThing(r, kind, id) {
  if (kind === 'op') { const o = r.openings.find(x => x.id === id); return o && { o, wall: o.wall, u: o.off, v: opV(o), w: o.w, h: Math.min(o.h, r.h - 0.02 - opV(o)), floor: o.kind === 'door' }; }
  const f = (r.frames || []).find(x => x.id === id);
  return f && { o: f, wall: f.wall, u: f.u, v: f.v, w: f.w, h: f.h, floor: false };
}
/* Put it on wall wid with its middle at (cu, cv) in that wall's measures (cv null: it keeps its height). An opening too wide for the
   wall gets narrower; a moulding keeps its size, which its linked copies share. */
function moveThing(r, kind, t, wid, cu, cv) {
  const len = wid === 'back' || wid === 'front' ? r.w : r.l, o = t.o, w = kind === 'op' ? Math.min(o.w, len) : o.w;
  const off = clamp(cu - w / 2, 0, Math.max(0, len - w)), mid = (len - w) / 2, u = Math.abs(off - mid) < 0.04 ? mid : Math.round(off * 100) / 100;
  o.wall = wid;
  if (kind === 'op') {
    o.w = w; o.off = u;
    if (o.kind !== 'door' && cv !== null) o.y = Math.round(clamp(cv - o.h / 2, 0, Math.max(0, r.h - o.h - 0.02)) * 100) / 100;
  } else {
    o.u = u;
    if (cv !== null) o.v = Math.round(clamp(cv - o.h / 2, 0, Math.max(0, r.h - o.h)) * 100) / 100;
  }
}
function dragThing(e) {
  if (!drag.moved && down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5) return;      // not yet: it may be a tap
  const r = roomById(drag.wroom), t = r && wallThing(r, drag.kind, drag.id); if (!t) return;
  const o = t.o;
  const at = mode === 'plan' ? planWallAt(r, drag.at) : wallAt(r);
  if (!at) return;
  if (!drag.moved) { drag.moved = true; showWall(null); if (selId) selectItem(null); }     // the distances take over from the wall's tint
  drag.at = at.wid;
  /* A wall seen at an angle slopes on the screen, so a drag straight across it also drifts up or down the wall. A drag that is mostly
     sideways keeps the height it started at, one mostly up or down keeps its place along the wall, and a real diagonal moves both.
     Once on another wall it keeps its height. */
  let cu = at.u + drag.du, cv = at.v === null ? null : at.v + drag.dv;
  if (cv !== null) {
    const same = at.wid === drag.wall0, dU = same ? Math.abs(cu - drag.cu0) : Infinity, dV = Math.abs(cv - drag.cv0);
    if (dV < Math.max(0.12, 0.45 * dU)) cv = drag.cv0;
    else if (same && dU < Math.max(0.06, 0.45 * dV)) cu = drag.cu0;
  }
  const was = JSON.stringify(o);
  moveThing(r, drag.kind, t, at.wid, cu, cv);
  if (JSON.stringify(o) !== was) opDirty = true;
}
const dimMat = new THREE.LineBasicMaterial({ color: 0x141414, depthTest: false });        // ink, like the Measure tool
const dimLines = ghost(new THREE.LineSegments(new THREE.BufferGeometry(), dimMat));
dimLines.renderOrder = 10; dimLines.visible = false; scene.add(dimLines);
const dimLabels = [0, 1, 2, 3].map(() => { const l = document.createElement('div'); l.className = 'mlabel dim'; l.hidden = true; stage.appendChild(l); return l; });
/* What's being dragged, its distances: left and right to the wall's ends; in 3D also down to the floor (not for a door) and up to the
   ceiling. A line with a tick across each end, and its length on it (uLen, app-data.js). */
function drawDims() {
  const r = drag && drag.kind && drag.moved && roomById(drag.wroom), t = r && wallThing(r, drag.kind, drag.id);
  if (!t) { if (dimLines.visible) { dimLines.visible = false; for (const l of dimLabels) l.hidden = true; } return; }
  const len = t.wall === 'back' || t.wall === 'front' ? r.w : r.l, u0 = t.u, u1 = t.u + t.w, v0 = t.v, v1 = t.v + t.h;
  const um = (u0 + u1) / 2, vm = (v0 + v1) / 2, plan = mode === 'plan', k = 0.05;
  const P = (u, v, z = 0) => roomOffset(r).add(wallPointOf(r, t.wall, u, v, 0.03 + z));
  const pts = [], mids = [];
  const dim = (a, b, along) => {
    if (b - a < 0.005) return;
    const A = along === 'u' ? P(a, vm) : P(um, a), B = along === 'u' ? P(b, vm) : P(um, b);
    pts.push(A, B);
    for (const e of [a, b]) {
      if (along === 'v') pts.push(P(um - k, e), P(um + k, e));
      else if (plan) pts.push(P(e, vm, -k), P(e, vm, k));
      else pts.push(P(e, vm - k), P(e, vm + k));
    }
    mids.push({ p: A.clone().lerp(B, 0.5), text: uLen(b - a) });
  };
  dim(0, u0, 'u'); dim(u1, len, 'u');
  if (!plan) { if (!t.floor) dim(0, v0, 'v'); dim(v1, r.h, 'v'); }
  dimLines.geometry.dispose(); dimLines.geometry = new THREE.BufferGeometry().setFromPoints(pts); dimLines.visible = true;
  dimLabels.forEach((l, i) => {
    const m = mids[i];
    if (!m) { l.hidden = true; return; }
    labelV.copy(m.p).project(cam);
    l.hidden = labelV.z > 1; l.textContent = m.text;
    l.style.left = ((labelV.x + 1) / 2 * stage.clientWidth) + 'px'; l.style.top = ((1 - labelV.y) / 2 * stage.clientHeight) + 'px';
  });
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

/* ---------- Cameras, controls, cut-away walls ---------- */
const orbit = new OrbitControls(persp, canvas);
orbit.enableDamping = true; orbit.dampingFactor = 0.08; orbit.maxPolarAngle = Math.PI / 2 - 0.05; orbit.minDistance = 1.2; orbit.maxDistance = 40;
const pan = new OrbitControls(ortho, canvas);
pan.enableRotate = false; pan.screenSpacePanning = true;
pan.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
pan.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
pan.minZoom = 0.3; pan.maxZoom = 6; pan.enabled = false;
const controls = () => (mode === '3d' ? orbit : pan);
let tween = null, selfMove = false;
/* The room is drawn in the part of the stage the panels leave clear: padLeft is the side panel, padTop the top bar and padBottom the
   bottom sheet on phones, in CSS pixels. The view's centre (padNow) eases after them, so the room glides when a panel moves; fitting
   uses where the panels are going, not where they are on the way. ppm is the plan's scale, set when the view is fitted. */
let padLeft = 0, padTop = 0, padBottom = 0, ppm = 100, autoFrame = true, lastFrame = 0;
const padNow = { l: 0, t: 0, b: 0 };
const VIEW_DIR = new THREE.Vector3(-2.3, 5.2, 4.3).normalize();      // high, from the front left corner, looking over the furniture
function clearArea() {
  const w = stage.clientWidth || window.innerWidth, h = stage.clientHeight || window.innerHeight;
  return { w, h, vw: Math.max(1, w - padLeft), vh: Math.max(1, h - padTop - padBottom) };
}
/* The 3D view that frames the room, or the whole home: seen from VIEW_DIR, as close as it can be with every corner of the rooms' box
   inside the clear area less a margin, then moved sideways so the box's picture sits in the middle (the distance to each corner
   doesn't change when the camera moves across the view, so a few passes settle it). */
function fitPersp() {
  const b = homeBounds(), { h, vw, vh } = clearArea();
  const f = h / 2 / Math.tan(THREE.MathUtils.degToRad(persp.fov) / 2);        // focal length, in pixels
  const m = clamp(Math.min(vw, vh) * 0.06, 14, 36), hw = Math.max(20, vw / 2 - m), hh = Math.max(20, vh / 2 - m);
  const d = VIEW_DIR, right = new THREE.Vector3(d.z, 0, -d.x).normalize(), up = new THREE.Vector3().crossVectors(d, right);
  const pts = [], v = new THREE.Vector3(), t = new THREE.Vector3(b.cx, b.h * 0.35, b.cz);
  for (const x of [b.x0, b.x1]) for (const y of [0, b.h]) for (const z of [b.z0, b.z1]) pts.push(new THREE.Vector3(x, y, z));
  let dist = 0;
  for (let pass = 0; ; pass++) {
    dist = orbit.minDistance;
    for (const p of pts) { v.subVectors(p, t); dist = Math.max(dist, v.dot(d) + f * Math.max(Math.abs(v.dot(right)) / hw, Math.abs(v.dot(up)) / hh)); }
    if (pass === 3) break;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;          // the box's picture, in pixels from the view's centre
    for (const p of pts) {
      v.subVectors(p, t);
      const z = dist - v.dot(d), px = f * v.dot(right) / z, py = f * v.dot(up) / z;
      x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
    }
    t.addScaledVector(right, (x0 + x1) / 2 * dist / f).addScaledVector(up, (y0 + y1) / 2 * dist / f);
  }
  return { t, p: t.clone().addScaledVector(d, Math.min(orbit.maxDistance, dist)) };
}
/* Frame the room in 3D, at once or gliding there. Until someone turns or zooms it (orbit 'change' below), the view stays the fitted
   one: when a panel moves, it fits again. */
function frame3d(glide) {
  const fit = fitPersp();
  autoFrame = true;
  if (glide && mode === '3d' && running) { tween = { start: performance.now(), dur: 420, p0: persp.position.clone(), t0: orbit.target.clone(), p1: fit.p, t1: fit.t }; return; }
  tween = null; orbit.target.copy(fit.t); persp.position.copy(fit.p);
  selfMove = true; orbit.update(); selfMove = false;
}
function fitPlan() { const b = homeBounds(), { vw, vh } = clearArea(); ppm = Math.min(vw / (b.w + 1.0), vh / (b.l + 1.0)); }
function resetView(glide) {
  frame3d(glide);
  fitPlan();
  const b = homeBounds();
  ortho.zoom = 1; ortho.position.set(b.cx, 14, b.cz); pan.target.set(b.cx, 0, b.cz);
  ortho.updateProjectionMatrix(); pan.update();
  applyOffset();
}
orbit.addEventListener('change', () => { if (!selfMove) autoFrame = false; });
function setMode(m) {
  mode = m; cam = m === '3d' ? persp : ortho;
  orbit.enabled = m === '3d'; pan.enabled = m === 'plan';
  engineHooks.onMode && engineHooks.onMode(m);
}
function setFocus(id) {
  focus = id && roomById(id) ? id : null;
  if (focus) ctx(roomById(focus));
  applyFocus();
  resetView();
}
function flyTo(wid) {
  if (mode !== '3d') setMode('3d');
  const r = roomById(focus); if (!r) return;
  ctx(r);
  const F = WALL_FRAME[wid](), len = wallLen(wid), c = roomOffset(r).add(wallPoint(wid, len / 2, 0));
  const { h, vw, vh } = clearArea(), f = h / 2 / Math.tan(THREE.MathUtils.degToRad(persp.fov) / 2);
  const dist = f * Math.max((H + 0.5) / vh, (len + 0.7) / vw);       // the whole wall and a margin, in the part the panels leave clear
  autoFrame = false;
  tween = { start: performance.now(), dur: 650, p0: persp.position.clone(), t0: orbit.target.clone(),
    p1: c.clone().addScaledVector(F.n, dist).setY(H * 0.85), t1: c.clone().setY(H * 0.42) };
}
/* Centre both cameras on the clear area: setViewOffset slides the picture without moving the camera (as a map's padding does). */
function applyOffset() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  const ox = -padNow.l / 2, oy = (padNow.b - padNow.t) / 2;
  persp.aspect = w / h;
  persp.setViewOffset(w, h, ox, oy, w, h);
  persp.updateProjectionMatrix();
  ortho.left = -w / 2 / ppm; ortho.right = w / 2 / ppm; ortho.top = h / 2 / ppm; ortho.bottom = -h / 2 / ppm;
  ortho.setViewOffset(w, h, ox, oy, w, h);
  ortho.updateProjectionMatrix();
}
/* The panels moved (padding in CSS pixels). how: nothing, and the view glides there; 'instant' (opening a room, a resize); 'live' (a
   sheet following a finger: the centre follows at once, the framing waits for the sheet to come to rest). */
let padStale = false;
function setPads(l, t, b, how) {
  const moved = l !== padLeft || t !== padTop || b !== padBottom;
  padLeft = l; padTop = t; padBottom = b;
  if (how) { padNow.l = l; padNow.t = t; padNow.b = b; applyOffset(); }
  if (how === 'live') { padStale = padStale || moved; return; }
  if ((moved || padStale) && autoFrame && running) frame3d(how !== 'instant');
  padStale = false;
}
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h);
  fitPlan();
  if (autoFrame && running) frame3d(false);
  applyOffset();
}
new ResizeObserver(resize).observe(stage);
const tmpV = new THREE.Vector3();
function updateWalls() {
  for (const w of walls) {
    const full = mode === '3d' && tmpV.copy(persp.position).sub(w.point).dot(w.normal) > 0;
    w.full.visible = full; w.cut.visible = !full;
  }
}
function applyTheme() {
  const cs = getComputedStyle(document.documentElement);
  scene.background = new THREE.Color(HOME && HOME.evening ? '#1b201e' : (cs.getPropertyValue('--scene').trim() || '#e4e8e3'));
  hlMat.color.set(cs.getPropertyValue('--accent').trim() || '#2c6b58');
}
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
let running = false, roomPaused = false;
/* The room stops drawing while something covers it all (the assembly view), and starts again. */
function pauseRoom(on) { roomPaused = !!on; lastFrame = 0; }
renderer.setAnimationLoop((now) => {
  if (!running || roomPaused || !HOME) return;
  const dt = lastFrame ? Math.min(100, now - lastFrame) : 16;
  lastFrame = now;
  if (padNow.l !== padLeft || padNow.t !== padTop || padNow.b !== padBottom) {     // the view's centre follows a panel that moved
    const a = 1 - Math.exp(-dt / 80);
    for (const [k, v] of [['l', padLeft], ['t', padTop], ['b', padBottom]]) padNow[k] = Math.abs(v - padNow[k]) < 0.5 ? v : padNow[k] + (v - padNow[k]) * a;
    applyOffset();
  }
  if (tween && mode === '3d') {
    const t = Math.min(1, (performance.now() - tween.start) / tween.dur), e = 1 - Math.pow(1 - t, 3);
    persp.position.lerpVectors(tween.p0, tween.p1, e); orbit.target.lerpVectors(tween.t0, tween.t1, e);
    selfMove = true; orbit.update(); selfMove = false;            // our own move, not someone turning the room
    if (t >= 1) tween = null;
  } else if (mode === '3d') orbit.update(); else pan.update();
  if (opDirty) { opDirty = false; buildRoom(); }                // an opening being dragged: once a frame, however often the pointer moves
  updateWalls();
  updateToolMarks();
  renderer.render(scene, cam);
});

/* Show a home. editable: furniture (and rooms, in the plan) can be dragged. */
function showHome(home, opts = {}) {
  HOME = home; editable = !!opts.editable;
  focus = opts.focus && home.rooms.some(r => r.id === opts.focus) ? opts.focus : null;
  selId = null; selBox.visible = false;
  tool = 'select'; clearMeasure(); markSurfaces([]); showWall(null); showSpot(null);
  buildRoom();
  running = true;
  setMode('3d');
  resetView();
}
function hideRoom() { running = false; }
/* A cover picture of the current view: a 16:10 JPEG, 960 px wide. */
function captureCover() {
  return new Promise((res) => {
    const prevSel = selBox.visible, prevSpot = spotMark.visible; selBox.visible = spotMark.visible = false;
    updateWalls();
    renderer.render(scene, cam);
    const src = renderer.domElement, sw = src.width, sh = src.height;
    const out = document.createElement('canvas'); out.width = 960; out.height = 600;
    const ar = 960 / 600; let cw = sw, ch = sw / ar;
    if (ch > sh) { ch = sh; cw = sh * ar; }
    // around the middle of the part the panels leave clear, where the room is, not the middle of the screen
    const k = sw / Math.max(1, stage.clientWidth), cx = (padNow.l + (stage.clientWidth - padNow.l) / 2) * k, cy = (padNow.t + (stage.clientHeight - padNow.t - padNow.b) / 2) * k;
    out.getContext('2d').drawImage(src, clamp(cx - cw / 2, 0, sw - cw), clamp(cy - ch / 2, 0, sh - ch), cw, ch, 0, 0, 960, 600);
    selBox.visible = prevSel; spotMark.visible = prevSpot;
    out.toBlob(b => res(b), 'image/jpeg', 0.86);
  });
}

/* Resolves once the pictures the home uses (wallpapers, photos, floors) have loaded, or after ms: a picture of the view waits for
   them (Compare looks). */
function texturesSettled(ms = 1500) {
  const t0 = performance.now();
  return new Promise((res) => {
    const tick = () => {
      let wait = false;
      for (const [k, t] of texCache) if (k.startsWith('img:') && !t.image) { wait = true; break; }
      if (!wait || performance.now() - t0 > ms) requestAnimationFrame(() => res()); else setTimeout(tick, 60);
    };
    tick();
  });
}

/* ---------- A wall as a projector sees it (projector.js) ---------- */
/* What's on a wall, in its own metres: u along it from its left end as seen from inside the room, v up from the floor.
   Its doors and windows (with the neighbours' that cut through it), its radiators, its layout and the room's frames on it. */
function wallPlan(r, wid) {
  const was = R; ctx(r);
  const plan = { len: wallLen(wid), h: H, cfg: r.walls[wid],
    ops: wallOps(wid).map(o => ({ u0: o.u0, u1: o.u1, v0: o.v0, v1: o.v1, kind: o.o.kind })),
    rads: (r.openings || []).filter(o => o.wall === wid && o.kind === 'radiator').map(o => ({ u0: o.off, u1: o.off + o.w, v0: o.y, v1: o.y + o.h })),
    frames: (r.frames || []).filter(f => f.wall === wid) };
  if (was) ctx(was);
  return plan;
}
/* Parts of a wall (rects: [{ u0, u1, v0, v1 }] in wall metres) drawn square to it, px × py pixels each: the wall whole, nothing
   standing in the room, no highlights, and an even light that keeps the paint's own colour (no sun, no lamps), a little light from
   above so mouldings still read. What a projector puts back on the real wall. Returns one canvas per part. */
function renderWallParts(r, wid, rects, px, py) {
  const was = R; ctx(r);
  const F = frameOf(r, wid);
  const hide = [selBox, wallSel, measureGroup, markGroup, spotMark, dimLines, lampLights, ...[...views.values()].map(v => v.items)].filter(o => o.visible);
  for (const o of hide) o.visible = false;
  const w = walls.find(x => x.roomId === r.id && x.id === wid), fullWas = w ? w.full.visible : true;
  if (w) { w.full.visible = true; w.cut.visible = false; }
  const light = [hemi.intensity, amb.intensity, sun.visible, scene.environmentIntensity, renderer.toneMappingExposure];
  hemi.intensity = 0; amb.intensity = 2.4; sun.visible = false; scene.environmentIntensity = 0.15; renderer.toneMappingExposure = 1;
  const key = new THREE.DirectionalLight(0xffffff, 0.9);
  scene.add(key, key.target);
  const pr = renderer.getPixelRatio(), size = renderer.getSize(new THREE.Vector2());
  renderer.setPixelRatio(1); renderer.setSize(px, py, false);
  const cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 1);
  const out = rects.map(({ u0, u1, v0, v1 }) => {
    const mid = roomOffset(r).add(wallPointOf(r, wid, (u0 + u1) / 2, (v0 + v1) / 2, 0));
    Object.assign(cam2, { left: -(u1 - u0) / 2, right: (u1 - u0) / 2, top: (v1 - v0) / 2, bottom: -(v1 - v0) / 2 });
    cam2.position.copy(mid).addScaledVector(F.n, 0.6); cam2.up.set(0, 1, 0); cam2.lookAt(mid); cam2.updateProjectionMatrix();
    key.position.copy(mid).addScaledVector(F.n, 1).add(new THREE.Vector3(0, 1.2, 0)); key.target.position.copy(mid);
    renderer.render(scene, cam2);
    const c = document.createElement('canvas'); c.width = px; c.height = py;
    c.getContext('2d').drawImage(renderer.domElement, 0, 0);       // straight away: the drawing buffer isn't kept
    return c;
  });
  scene.remove(key, key.target); key.dispose();
  renderer.setPixelRatio(pr); renderer.setSize(size.x, size.y, false);
  [hemi.intensity, amb.intensity, sun.visible, scene.environmentIntensity, renderer.toneMappingExposure] = light;
  if (w) { w.full.visible = fullWas; w.cut.visible = !fullWas; }
  for (const o of hide) o.visible = true;
  if (was) ctx(was);
  return out;
}
