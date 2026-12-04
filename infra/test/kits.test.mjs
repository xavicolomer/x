/* How it's made's kits (src/kits.js, cabinetKit) as the guide's looks and drawers read them: what each piece is (role), which drawer
   it slides out with, and how far. The app's logic files run in a vm, inlined as build.mjs inlines them, with a stand-in for THREE
   that only records where pieces go (no WebGL in node). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = (f) => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const loose = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : typeof k === 'string' ? function () { return this; } : undefined) });
class V3 { constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); return loose(this); } clone() { return new V3(this.x, this.y, this.z); } }
class M4 { constructor() { return loose(this); } makeTranslation(x, y, z) { this.t = [x, y, z]; return this; } }
// anything else: every property, call and new gives itself back, and it reads as 0 (the page's canvas, renderer and the like)
const any = new Proxy(function () {}, { construct: () => any, apply: () => any, get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'prototype' ? {} : k === Symbol.iterator ? function* () {} : any), set: () => true });
const THREE = new Proxy({ Vector3: V3, Matrix4: M4 }, { get: (t, k) => t[k] || any });
const ctx = vm.createContext({ THREE, S: { shops: new Map(), units: 'metric' }, localStorage: { getItem: () => null, setItem() {} }, navigator: { language: 'en-GB' },
  window: any, document: any, requestAnimationFrame() {}, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), devicePixelRatio: 1,
  innerWidth: 1280, innerHeight: 800, ResizeObserver: any, MutationObserver: any, IntersectionObserver: any, Image: any, fetch: any, location: any, history: any,
  URL, URLSearchParams, Blob: any, crypto: any, performance: { now: () => 0 }, getComputedStyle: any, RoomEnvironment: any, OrbitControls: any,
  RoundedBoxGeometry: any, GLTFLoader: any, render() {}, toast() {}, console, setTimeout, clearTimeout });
const data = ['SHOP_SEEDS', 'HARDWARE', 'RAL'].map(n => n === 'SHOP_SEEDS'
  ? `const SHOP_SEEDS = { ${['ikea-es', 'servei-estacio', 'kobo-paint', 'bruguer', 'titanlux', 'proa'].map(id => `'${id}': ${src(`data/${id}.json`)}`).join(', ')} };`
  : `const ${n} = ${src(`data/${n === 'HARDWARE' ? 'hardware' : 'ral'}.json`)};`).join('\n');
vm.runInContext(`${data}\n${src('engine.js').replace('/*@@FINISH@@*/', src('finish.js'))}\n${['app-data.js', 'hardware.js', 'design.js', 'catalog.js', 'kits.js'].map(src).join('\n')}
this.__k = { cabinetKit, BASICS, pieceDesign, hwRunner };`, ctx);
const { cabinetKit, BASICS, pieceDesign, hwRunner } = ctx.__k;
const plain = (x) => JSON.parse(JSON.stringify(x));             // the vm's arrays and objects are another realm's
const basic = (id, extra = {}) => ({ ...BASICS.find(b => b.id === id), ...extra });
const NL = (p) => hwRunner(pieceDesign(p), 0.018, 0.003).len;          // Kobo's basic boards: 18 mm pine, 3 mm hardboard

test('kits: every piece says what it is, and the drawers\' fronts are fronts only when there are drawers', () => {
  const night = cabinetKit(basic('night')), book = cabinetKit(basic('bookcase'));
  const roles = (k) => Object.fromEntries(k.pieces.map(pc => [pc.letter[0], pc.role]));
  assert.ok(night.pieces.every(pc => typeof pc.role === 'string'));
  assert.deepEqual(plain(roles(night)), { A: 'carcass', C: 'carcass', B: 'carcass', D: 'back', L: 'leg', F: 'box', G: 'box', H: 'box', M: 'runner', E: 'front', K: 'pull' });
  assert.equal(roles(book).E, 'carcass');                               // a bookcase's E are its shelves
  assert.deepEqual(plain(book.drawers), []);
  assert.equal(night.finish, basic('night').color);
});

test('kits: each drawer\'s box, front and knob share its index; its runners stay, marked as its rails', () => {
  const k = cabinetKit(basic('dresser')), n = k.drawers.length;
  assert.ok(n >= 3, 'the chest of drawers has drawers');
  for (let i = 0; i < n; i++) {
    const own = k.pieces.filter(pc => pc.drawer === i).map(pc => pc.letter[0]).sort().join('');
    assert.equal(own, 'EFFGGHK', `drawer ${i}: two sides, a front and a back, a bottom, its front and its knob`);
    assert.deepEqual(plain(k.pieces.filter(pc => pc.rail === i).map(pc => pc.letter)), ['M', 'M']);
  }
  assert.ok(k.pieces.filter(pc => /^[ABCDL]/.test(pc.letter)).every(pc => pc.drawer === undefined && pc.rail === undefined));
});

test('kits: drawers pull out the runner\'s length on full-extension runners, three quarters of it on the rollers', () => {
  const soft = basic('night'), rollers = basic('night', { make: { runners: 'rollers' } }), hidden = basic('night', { make: { runners: 'hidden' } });
  for (const x of cabinetKit(soft).drawers) assert.deepEqual(plain(x), { dist: NL(soft), partial: false, under: false });
  for (const x of cabinetKit(rollers).drawers) { assert.equal(x.partial, true); assert.ok(Math.abs(x.dist - 0.75 * NL(rollers)) < 1e-9); }
  for (const x of cabinetKit(hidden).drawers) assert.equal(x.under, true);
});

test('kits: parts cut from the back board are marked thin (the back, and the drawers\' bottoms unless the runners are hidden)', () => {
  const thin = (p) => [...new Set(cabinetKit(p).pieces.filter(pc => pc.thin).map(pc => pc.letter[0]))].sort().join('');
  assert.equal(thin(basic('night')), 'DH');
  assert.equal(thin(basic('night', { make: { runners: 'hidden' } })), 'D');   // on hidden runners the bottom is cut from the box's board
});
