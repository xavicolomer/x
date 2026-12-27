/* The app's logic files in a vm, inlined as build.mjs inlines them (every built-in catalogue, the hardware library, RAL), with a
   stand-in for THREE that does real vector sums and gives anything else back as itself (no WebGL in node). For the tests of
   what Ask Kobo uses: fits.js, furnish.js and ask.js, and the data layer under them. get(name) reads a top-level name from the
   shared scope; shops() puts the built-in catalogues into S.shops, as the app does once it connects. */
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';

const src = (f) => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const loose = (o) => new Proxy(o, { get: (t, k) => (k in t ? t[k] : typeof k === 'string' ? function () { return this; } : undefined) });
class V3 {
  constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); return loose(this); }
  clone() { return new V3(this.x, this.y, this.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  addScaledVector(v, k) { this.x += v.x * k; this.y += v.y * k; this.z += v.z * k; return this; }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
}
class M4 { constructor() { return loose(this); } }
const any = new Proxy(function () {}, { construct: () => any, apply: () => any, get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'prototype' ? {} : k === Symbol.iterator ? function* () {} : any), set: () => true });
const STANDIN = new Proxy({ Vector3: V3, Matrix4: M4, DoubleSide: 2 }, { get: (t, k) => t[k] || any });
const SHOPS = ['ikea-es', 'servei-estacio', 'kobo-paint', 'bruguer', 'titanlux', 'proa', 'dc-fix', 'venilia'];
const LOGIC = ['app-data.js', 'hardware.js', 'frame.js', 'weld.js', 'design.js', 'catalog.js', 'plans.js', 'kits.js', 'frame-kit.js', 'hw-guide.js', 'processes.js', 'fits.js', 'furnish.js', 'restyle.js', 'ask.js'];

export function logic({ units = 'metric', shapes = null } = {}) {
  // shapes: three itself, for its real vectors and geometry (a kit's pieces measured where they stand); what draws stays a stand-in
  const THREE = shapes ? new Proxy({}, { get: (t, k) => (typeof k === 'string' && /^(Vector|Matrix|Euler|Quaternion|Box3|Shape|Path)|Geometry$|Attribute$|^DoubleSide$/.test(k) ? shapes[k] : any[k]) }) : STANDIN;
  const store = new Map([['kobo-units', units]]);
  const ctx = vm.createContext({ THREE, localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
    navigator: { language: 'en-GB' }, window: any, document: any, requestAnimationFrame() {}, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }),
    devicePixelRatio: 1, innerWidth: 1280, innerHeight: 800, ResizeObserver: any, MutationObserver: any, IntersectionObserver: any, Image: any, fetch: any, location: any,
    history: any, URL, URLSearchParams, Blob: any, crypto: any, performance: { now: () => 0 }, getComputedStyle: any, RoomEnvironment: any, OrbitControls: any,
    RoundedBoxGeometry: any, GLTFLoader: any, render() {}, toast() {}, console, setTimeout, clearTimeout, TextEncoder });
  const data = `const SHOP_SEEDS = { ${SHOPS.map(id => `'${id}': ${src(`data/${id}.json`)}`).join(', ')} };\n`
    + `const HARDWARE = ${src('data/hardware.json')};\nconst RAL = ${src('data/ral.json')};`;
  const files = LOGIC.filter(f => existsSync(new URL(`../../src/${f}`, import.meta.url))).map(src).join('\n');
  vm.runInContext(`${data}\n${src('engine.js').replace('/*@@FINISH@@*/', src('finish.js'))}\n${files}`, ctx);
  const get = (name) => vm.runInContext(name, ctx);
  const shops = () => {
    const S = get('S'), cleanShop = get('cleanShop'), seeds = get('SHOP_SEEDS');      // app-data.js's own S, not the context's
    for (const [id, seed] of Object.entries(seeds)) S.shops.set(id, cleanShop(JSON.parse(JSON.stringify(seed)), id));
    get('catalogueChanged')();
  };
  return { ctx, get, shops, S: get('S') };
}
