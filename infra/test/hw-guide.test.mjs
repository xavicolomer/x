/* The hardware page (src/hw-guide.js): every part of the library is on it once, every entry has a drawing and parts, and the
   makers' numbers are shown as published, gaps said. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { logic } from './logic-vm.mjs';

const { get } = await logic();
const src = (f) => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8');
const lib = JSON.parse(src('data/hardware.json')), all = [...lib.parts, ...lib.more];
const E = get('HW_ENTRIES'), parts = get('hwEntryParts'), facts = get('hwFacts'), find = get('hwFind');

test('every part of the library is in one entry, but the locking device, which comes with its runners', () => {
  for (const p of all) {
    const n = E.filter(e => e.is(p)).length;
    assert.equal(n, p.kind === 'lock' ? 0 : 1, p.id);
  }
  assert.equal(new Set(all.map(p => p.id)).size, all.length, 'no id twice');
});
test('every entry has a group, words, a drawing and at least one part', () => {
  const art = src('ui/pages/hardware.jsx'), groups = get('HW_GROUPS').map(g => g[0]);
  for (const e of E) {
    assert.ok(groups.includes(e.group), e.id); assert.ok(parts(e).length, e.id + ' has parts');
    assert.match(e.id, /^[a-z-]{1,40}$/); assert.match(art, new RegExp(`HW_ART = \\{[\\s\\S]*?'?${e.id}'?: Hw`), e.id + ' is drawn');
    for (const s of [e.say, ...e.how, ...e.drill, ...e.look]) { assert.ok(s.length > 10 && /[.]$/.test(s), `${e.id}: ${s}`); assert.doesNotMatch(s, /—|undefined|NaN/); }
  }
});
test('a part’s numbers: each a plain text or, not published, null', () => {
  for (const p of all.filter(p => p.kind !== 'lock')) {
    const f = facts(p);
    assert.ok(f.length, p.id + ' says something');
    for (const [k, v] of f) { assert.ok(k); assert.ok(v === null || (typeof v === 'string' && v && !/undefined|NaN|null|Infinity|\[object/.test(v)), `${p.id} ${k}: ${v}`); }
  }
  const of = (id) => Object.fromEntries(facts(all.find(p => p.id === id)));
  assert.equal(of('hettich-soft')['Gap on each side'], '12.7 mm');            // to the tenth, as its maker gives it
  assert.equal(of('hettich-9056579')['Cut the rail'], '7 mm shorter than the space'); assert.equal(of('hettich-9079718')['Cut the rail'], null);
  assert.equal(of('emuca-70704')['Cut the rail'], '4 mm shorter than the space'); assert.equal(of('cofan-43000071').Carries, null); assert.equal(of('amig-5105')['Screw holes'], '2, 32 mm apart');
  assert.equal(of('cofan-21201221')['Slots’ spacing'], null); assert.equal(of('hettich-1001481')['Two under a shelf 20 cm deep'], '160 kg on each m²');
  assert.equal(of('tente-3470UOO100P62').Plate, '105 mm × 80 mm');
});
test('parts Kobo only shows are never picked: none is in the list Kobo builds from', () => {
  const ids = new Set(lib.parts.map(p => p.id));
  for (const p of lib.more) {
    assert.ok(!ids.has(p.id), p.id); assert.match(p.url, /^https:\/\//); assert.match(p.checked, /^\d{4}-\d\d-\d\d$/); assert.ok(p.maker && p.name && p.ref, p.id);
  }
  assert.ok(!get('HW_PARTS').some(p => lib.more.some(q => q.id === p.id)));
});
test('searching the hardware: its words, a maker, a reference', () => {
  const ids = (q) => find(q).map(e => e.id);
  assert.ok(ids('wheel').includes('castor')); assert.deepEqual([...ids('9056579')], ['hanging-rail']); assert.ok(ids('soft-close').includes('cup-hinge'));
  assert.equal(ids('').length, E.length); assert.equal(ids('sofa').length, 0);
});
