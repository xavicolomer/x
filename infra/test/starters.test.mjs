/* New home's starters (TEMPLATES and exampleFlat in src/app-data.js) as they come out of makeHome: only Kobo's basics, and nothing
   standing in a door's swing, against a radiator or on another piece, by the same rectangles "Fill the gap" goes round
   (spaceBlockers in src/fits.js). The logic files run in a vm as kits.test.mjs runs them, but the stand-in for THREE does real
   vector sums: doorBetween places the flat's hall doors with them. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = (f) => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const loose = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : typeof k === 'string' ? function () { return this; } : undefined) });
class V3 {
  constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); return loose(this); }
  clone() { return new V3(this.x, this.y, this.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
}
class M4 { constructor() { return loose(this); } }
const any = new Proxy(function () {}, { construct: () => any, apply: () => any, get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'prototype' ? {} : k === Symbol.iterator ? function* () {} : any), set: () => true });
const THREE = new Proxy({ Vector3: V3, Matrix4: M4, DoubleSide: 2 }, { get: (t, k) => t[k] || any });
const ctx = vm.createContext({ THREE, S: { shops: new Map(), units: 'metric' }, localStorage: { getItem: () => null, setItem() {} }, navigator: { language: 'en-GB' },
  window: any, document: any, requestAnimationFrame() {}, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), devicePixelRatio: 1,
  innerWidth: 1280, innerHeight: 800, ResizeObserver: any, MutationObserver: any, IntersectionObserver: any, Image: any, fetch: any, location: any, history: any,
  URL, URLSearchParams, Blob: any, crypto: any, performance: { now: () => 0 }, getComputedStyle: any, RoomEnvironment: any, OrbitControls: any,
  RoundedBoxGeometry: any, GLTFLoader: any, render() {}, toast() {}, console, setTimeout, clearTimeout });
const data = ['SHOP_SEEDS', 'HARDWARE', 'RAL'].map(n => n === 'SHOP_SEEDS'
  ? `const SHOP_SEEDS = { ${['ikea-es', 'servei-estacio', 'kobo-paint', 'bruguer', 'titanlux', 'proa'].map(id => `'${id}': ${src(`data/${id}.json`)}`).join(', ')} };`
  : `const ${n} = ${src(`data/${n === 'HARDWARE' ? 'hardware' : 'ral'}.json`)};`).join('\n');
vm.runInContext(`${data}\n${src('engine.js').replace('/*@@FINISH@@*/', src('finish.js'))}\n${['app-data.js', 'hardware.js', 'design.js', 'catalog.js', 'plans.js', 'kits.js', 'processes.js', 'fits.js'].map(src).join('\n')}
this.__k = { makeHome, TEMPLATES, BASICS, spaceBlockers, alongWall };`, ctx);
const { makeHome, TEMPLATES, BASICS, spaceBlockers, alongWall } = ctx.__k;

// every starter at the size New home offers it (the flat's rooms have their own)
const starters = () => Object.keys(TEMPLATES).map(key => { const [w, l, h] = TEMPLATES[key].size || [3.6, 4.2, 2.6]; return [key, makeHome(key, 'Test', w, l, h)]; });
const box = (it) => { const [w, d] = it.rot % 2 ? [it.p.d, it.p.w] : [it.p.w, it.p.d]; return { x0: it.x - w / 2, x1: it.x + w / 2, z0: it.z - d / 2, z1: it.z + d / 2 }; };
const E = 0.01;          // a centimetre: pieces may touch
const meet = (a, b) => a.x0 < b.x1 - E && b.x0 < a.x1 - E && a.z0 < b.z1 - E && b.z0 < a.z1 - E;
const cm = (b) => [b.x0, b.x1, b.z0, b.z1].map(v => Math.round(v * 100)).join(' ');

test('starters: every piece New home places is one of Kobo’s basics (a comment once swallowed the wardrobe, leaving a grey cube)', () => {
  for (const [key, home] of starters()) for (const r of home.rooms) for (const it of r.items) {
    const b = BASICS.find(x => x.ref === it.p.ref);
    assert.ok(b, `${key} / ${r.name}: ${it.p.name} (${it.p.ref}) isn't a basic`);
    assert.equal(it.p.kind, b.kind, `${key} / ${r.name}: ${b.id}'s kind`);
  }
  assert.ok(BASICS.some(b => b.id === 'wardrobe' && b.kind === 'wardrobe'));
});

test('starters: the flat’s hall doors are where doorBetween puts them, in the middle of the wall each room shares with the hall', () => {
  const flat = makeHome('flat', 'Test', 3.6, 4.2, 2.6);
  for (const name of ['Living room', 'Kitchen', 'Bedroom', 'Nursery']) {
    const r = flat.rooms.find(x => x.name === name), d = r.openings.find(o => o.kind === 'door');
    const [a, b] = alongWall(r, d);
    assert.ok(Math.abs((a + b) / 2) < 0.02, `${name}'s door is centred: ${cm({ x0: a, x1: b, z0: 0, z1: 0 })}`);
  }
});

test('starters: no piece stands in a door’s swing, against a radiator or on another piece (the Nursery’s wardrobe stood across its door)', () => {
  const bad = [];
  for (const [key, home] of starters()) for (const r of home.rooms) for (const it of r.items) {
    if (it.p.kind === 'rug') continue;
    const others = new Map(r.items.map(o => [cm(box(o)), o]));
    for (const b of spaceBlockers(r, it, home)) {
      if (!meet(box(it), b)) continue;
      const o = others.get(cm(b));
      if (o && [it.p.kind, o.p.kind].sort().join() === 'chair,table') continue;      // chairs tuck under a table
      bad.push(`${key} / ${r.name}: ${it.p.name} (${cm(box(it))}) meets ${o ? o.p.name : 'a door’s swing or a radiator'} (${cm(b)})`);
    }
  }
  assert.deepEqual(bad, []);
});
