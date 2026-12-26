/* A home whose stored values aren't what the app writes (anyone's published home is read by everyone): one-item arrays where a string
   goes, which a pattern alone reads as their text, and names every object has (toString, constructor) as a kind, a floor, a shape.
   cleanHome keeps none of them, and the home still opens: its rooms, openings and pieces each with a value the engine knows. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { logic } from './logic-vm.mjs';

const L = logic(), get = L.get, HEX = '#aa8855', ID = '0123456789abcdef0123456789abcdef', BLOB = `/_blob/${ID}`;
const finish = (type) => ({ type, color: [HEX], color2: [HEX], pattern: 'toString', img: { src: [BLOB], ref: 'x', name: 'x' }, paint: { ref: 'x', name: 'x', color: [HEX] }, film: { ref: 'x', color: [HEX], src: [BLOB], surface: 'constructor' } });
const wall = (type) => ({ layout: 'split', trim: [HEX], railStyle: 'toString', railM: { ref: 'm', shape: 'toString' }, lo: { f: finish(type) }, hi: { f: finish('paint') } });
const odd = () => ({ v: 2, name: 'Odd', cover: [ID], coverPicked: true, from: { owner: ['a'], id: ['b'] }, looks: [{ id: ['l1'], rooms: { toString: 1 } }, { id: 'l2' }], look: 'l2', recent: { paint: [['x']], toString: ['y'] },
  rooms: ['paint', 'pattern', 'image', 'film', 'constructor'].map((type, i) => ({ id: [`r${i}`], name: ['Room'], w: 3, l: 4, h: 2.5, floor: i ? 'toString' : ['oak'], flooring: { ref: 'f', color: [HEX], src: [BLOB], surface: 'constructor' },
    openings: [{ id: ['o1'], kind: 'toString', wall: 'back' }, { id: ['o2'], kind: 'door', wall: 'back' }, { kind: ['window'], wall: 'left' }],
    walls: { back: wall(type), left: wall(type) }, frames: [{ id: ['f1'], link: ['k1'], wall: 'back', style: 'toString', mould: [HEX], moulding: { ref: 'm', shape: 'constructor' } }],
    items: ['toString', 'constructor', '__proto__', 'hasOwnProperty', ['chair'], 'lamp', 'dresser'].map((kind, n) => ({ id: [`i${n}`], x: 0, z: 0, rot: 0, piece: ['p'], light: { tone: 'toString', level: ['dim'] },
      p: { kind, name: 'Odd', w: 1, d: 0.5, h: 1, color: [HEX], photo: [ID], model: [ID], surface: 'toString', trim: { color: [HEX] }, variant: ['v'],
        make: { runners: 'toString', hinges: 'constructor', stacks: [{ id: ['s'], on: ['all'], steps: [{ id: ['t'], kind: 'toString' }, { id: ['u'], kind: 'paint', paint: { ref: 'x', color: [HEX] } }] }], finish: { layers: [{ kind: 'constructor' }, { kind: 'paint', color: [HEX] }] } } } })) })) });

test('homes: odd stored values are dropped, and the home still opens', () => {
  const h = get('cleanHome')(odd()), KINDS = get('KINDS'), own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
  assert.equal(h.rooms.length, 5); assert.equal(h.cover, null); assert.equal(h.from, null); assert.ok(!('coverPicked' in h));
  // nothing kept in an array where the app writes a string: every array in the home holds objects, but a home's recent refs and a part list
  const strays = [], names = [];
  (function walk(v, path) {
    if (Array.isArray(v)) { if (v.length === 1 && typeof v[0] === 'string') strays.push(path); v.forEach((x, i) => walk(x, `${path}[${i}]`)); }
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
    else if (['toString', 'constructor', '__proto__', 'hasOwnProperty'].includes(v)) names.push(path);
  })(JSON.parse(JSON.stringify(h)), 'home');
  assert.deepEqual(strays, []); assert.deepEqual(names, []);
  for (const r of h.rooms) {
    assert.ok(own(get('FLOORS'), r.floor)); assert.deepEqual([...r.openings].map(o => o.kind), ['door']);
    assert.ok(own(get('FRAME_NAMES'), r.frames[0].style)); assert.equal(r.frames[0].mould, null);
    assert.deepEqual([...r.items].map(i => i.p.kind), ['box', 'box', 'box', 'box', 'box', 'lamp', 'dresser']);
    for (const i of r.items) { assert.ok(own(KINDS, i.p.kind)); assert.match(i.p.color, /^#[0-9a-f]{6}$/i); assert.equal(typeof get('builderOf')(i.p), 'function'); assert.ok(get('previewObject')(i.p)); }
  }
  assert.deepEqual(JSON.parse(JSON.stringify(get('cleanHome')(JSON.parse(JSON.stringify(h))))), JSON.parse(JSON.stringify(h)), 'cleaned once, it stays as it is');
});
