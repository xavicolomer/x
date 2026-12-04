/* Where a duplicated room goes in the home's plan (placeCopy, src/app-data.js): against a side of the original where it overlaps
   no room, with the 10 cm wall between, else past the home's far edge. Cut out of app-data.js as design.test.mjs cuts its runners. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const appData = readFileSync(new URL('../../src/app-data.js', import.meta.url), 'utf8');
const { placeCopy } = new Function(`${appData.slice(appData.indexOf('function homeBox(h) {'), appData.indexOf('/* A door in the new room'))} return { placeCopy };`)();

const room = (name, x, z, w = 3, l = 4) => ({ name, x, z, w, l });
const copyOf = (r) => ({ name: `${r.name} 2`, x: r.x, z: r.z, w: r.w, l: r.l });
const edges = (r) => [r.x - r.w / 2, r.x + r.w / 2, r.z - r.l / 2, r.z + r.l / 2];
// two rooms whose walls would meet: closer than the 10 cm wall (to the centimetre) on both axes
const clash = (a, b) => { const [ax0, ax1, az0, az1] = edges(a), [bx0, bx1, bz0, bz1] = edges(b);
  return ax0 < bx1 + 0.09 && bx0 < ax1 + 0.09 && az0 < bz1 + 0.09 && bz0 < az1 + 0.09; };
const place = (rooms, src) => { const home = { rooms }, copy = copyOf(src), side = placeCopy(home, src, copy);
  assert.ok(rooms.every(o => !clash(o, copy)), `${copy.name} lands clear of every room`); return { side, x: copy.x, z: copy.z }; };

test('rooms: a room on its own is copied to its right, as before', () => {
  const a = room('Bedroom', 0, 0);
  assert.deepEqual(place([a], a), { side: 'right', x: 3.1, z: 0 });
});

test('rooms: in a flat, the copy skips the sides that are taken', () => {
  const a = room('Bedroom', 0, 0), right = room('Bath', 3.1, 0), left = room('Hall', -3.1, 0), front = room('Kitchen', 0, 4.1);
  assert.deepEqual(place([a, right], a), { side: 'left', x: -3.1, z: 0 });
  assert.deepEqual(place([a, right, left], a), { side: 'front', x: 0, z: 4.1 });
  assert.deepEqual(place([a, right, left, front], a), { side: 'back', x: 0, z: -4.1 });
});

test('rooms: a small room in part of a side takes that side too', () => {
  const a = room('Bedroom', 0, 0), wc = room('WC', 4, 1.9, 1, 1);   // in the right slot's far corner only
  assert.equal(place([a, wc], a).side, 'left');
});

test('rooms: a room 5 cm away takes the side (the walls would meet); 10 cm away leaves it free', () => {
  const a = room('Bedroom', 0, 0);
  assert.equal(place([a, room('Study', 6.15, 0)], a).side, 'left');    // 5 cm past where the copy would end
  assert.equal(place([a, room('Study', 6.2, 0)], a).side, 'right');    // a 10 cm wall: they snap together
});

test('rooms: with every side taken, the copy goes past the home\'s far edge, lined up with the original', () => {
  const a = room('Bedroom', 0, 0), rooms = [a, room('Bath', 3.1, 0), room('Hall', -3.1, 0), room('Kitchen', 0, 4.1), room('Living', 0, -4.1), room('Terrace', 9.3, 1, 6, 2)];
  const got = place(rooms, a);
  assert.equal(got.side, null);
  assert.equal(got.x, 13.9);                                          // the terrace's right edge (12.3), the wall, half the copy
  assert.equal(got.z, 0);
});
