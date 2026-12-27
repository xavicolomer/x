// src/hardware.js, the parts Kobo picks for a design (runners, legs, castors, handles, knobs), with a small library of its own so
// the rules are tested apart from the maker's catalogue; then the real library (src/data/hardware.json) for its shape, and the
// prompt's HARDWARE, TYPICAL SIZES and KOBO'S NUMBERS (infra/lambda/design.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { designPrompt, hardwareText, typicalSizes, readFit, RUNNER_KEYS, HINGE_KEYS, LID_STRIP } from '../lambda/design.mjs';

const src = (f) => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8');
const appData = src('app-data.js'), { RUNNERS, HINGES } = new Function(`${appData.slice(appData.indexOf('const RUNNERS = {'), appData.indexOf('const runnerOf'))} return { RUNNERS, HINGES };`)();
const part = (kind, ref, more) => ({ id: `test-${ref}`, kind, maker: 'Maker', ref, name: `${kind} ${ref}`, url: `https://example.com/${ref}`, price: null, checked: '2026-12-03', ...more });
const LIB = { parts: [
  part('runner', 'R1', { type: 'soft', lengths: [0.25, 0.3, 0.35, 0.4, 0.45, 0.5], amazon: [null, null, 'https://www.amazon.es/dp/B000000035', null, null, null], railH: 0.045, gap: 0.0127, load: 25 }),
  part('runner', 'R2', { type: 'hidden', lengths: [0.3, 0.35, 0.4], refs: ['R2a', 'R2b', 'R2c'], urls: ['https://example.com/a', 'https://example.com/b', 'https://example.com/c'],
    gap: 0.005, sides: [0.016, 0.016], minInside: [0.31, 0.36, 0.41], shorter: 0.01 }),
  part('runner', 'R3', { type: 'rollers', lengths: [0.3, 0.35], sides: [0.019, null] }),
  part('leg', 'L10', { h: 0.1 }), part('leg', 'L15', { h: 0.15 }), part('leg', 'LA', { adjust: [0.12, 0.14] }),
  part('castor', 'C50', { h: 0.065, wheel: 0.05, load: 30, brake: false }), part('castor', 'C50B', { h: 0.065, wheel: 0.05, load: 30, brake: true }),
  part('castor', 'C75', { h: 0.1, wheel: 0.075, load: 60, brake: false }),
  part('handle', 'H96', { centres: 0.096, len: 0.11, proj: 0.03 }), part('handle', 'H128', { centres: 0.128, len: 0.142, proj: 0.03 }),
  part('handle', 'H320', { centres: 0.32, len: 0.336, proj: 0.035 }), part('knob', 'K30', { dia: 0.03, proj: 0.025, price: 2.5 }),
] };
const ctx = vm.createContext({ RUNNERS, HINGES, cleanMake: (m) => m, uLen: (m) => `${(m * 100).toFixed(1)} cm`, uMm: (m) => `${Math.round(m * 1000)} mm` });
vm.runInContext(`const HARDWARE = ${JSON.stringify(LIB)};\n${src('hardware.js')}\n${src('design.js')}`, ctx);
const D = (name) => { const f = vm.runInContext(name, ctx); return (...a) => JSON.parse(JSON.stringify(f(...a))); };
const [hwRunner, hwLeg, hwCastor, hwPull, cleanDesign, designChecks, designFit, pieceKg] =
  ['hwRunner', 'hwLeg', 'hwCastor', 'hwPull', 'cleanDesign', 'designChecks', 'designFit', 'pieceKg'].map(D);
const boards = { t: 0.018, tb: 0.003, sheet: { len: 2.44, wid: 1.22 }, backSheet: { len: 2.44, wid: 1.22 }, material: 'pine', backMaterial: 'hardboard' };
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);
const checks = (s) => designChecks(cleanDesign(s), boards);
const codes = (s) => checks(s).map(c => c.code);
// a bedside table 45 × 40 × 50 on legs, two drawers, soft-close runners
const night = { size: { w: 0.45, d: 0.4, h: 0.5 }, base: { type: 'legs', h: 0.1 }, runners: 'soft', pull: 'knob',
  rows: [{ h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'drawer' }], holes: [] };

test('runners: the longest that fits behind the fronts, no longer than drawerLen; what they leave behind', () => {
  const r = hwRunner(cleanDesign(night), 0.018, 0.003);                  // 37.9 cm behind the fronts: 35 cm and 5 mm to spare
  assert.equal(r.part.ref, 'R1'); near(r.len, 0.35); assert.ok(r.ok); near(r.reach, 0.368); near(r.behind, 0.029); near(r.gap, 0.0127);
  assert.equal(r.amazon, 'https://www.amazon.es/dp/B000000035');        // that length's own listing
  assert.equal(hwRunner(cleanDesign({ ...night, drawerLen: 0.3 }), 0.018, 0.003).amazon, null);   // none for 30 cm: the maker's page
  near(hwRunner(cleanDesign({ ...night, drawerLen: 0.3 }), 0.018, 0.003).len, 0.3);
  near(hwRunner(cleanDesign({ ...night, drawerLen: 0.32 }), 0.018, 0.003).len, 0.3, 1e-9);     // the longest at most that
  assert.equal(hwRunner(cleanDesign({ ...night, drawerLen: 0.2 }), 0.018, 0.003).ok, false);
  assert.ok(codes({ ...night, drawerLen: 0.2 }).includes('drawer-len'));
  assert.ok(codes({ ...night, size: { ...night.size, d: 0.25 } }).includes('drawer-depth'));    // the shortest is 25 cm
  assert.ok(!codes(night).some(c => /^drawer|runner/.test(c)));
  // a kind the library hasn't got: as before, every 5 cm from 20 to 60, with RUNNERS' gap
  const ball = hwRunner(cleanDesign({ ...night, runners: 'ball' }), 0.018, 0.003);
  assert.equal(ball.part, null); near(ball.len, 0.35); near(ball.gap, 0.013);
});

test('what a drawer carries: its litres full of clothes and its own box, against what its runners carry', () => {
  const drawerHolds = D('drawerHolds'), r = hwRunner(cleanDesign(night), 0.018, 0.003);
  // the bedside table's drawer, 18.2 cm high: a box 38.86 cm wide (45 less two sides and two runners' gaps) and as deep as the
  // runners (35 cm); inside, less its 18 mm sides, front and back and its 3 mm bottom, 35.26 × 31.4 × 13.9 cm = 15.39 litres
  const full = drawerHolds(0.182, 0.45, 0.018, 0.003, r, 'pine', 0.25);
  near(full.litres, 0.3526 * 0.314 * 0.139 * 1000, 1e-6);
  near(full.kg, full.litres * 0.25 + (0.414 * 0.182 + 2 * 0.35 * 0.142 + 2 * 0.3526 * 0.142) * 0.018 * 500 + 0.3886 * 0.35 * 0.003 * 900, 1e-6);
  assert.ok(!codes(night).includes('drawer-load'), 'about 7 kg on runners that carry 25');
  // one drawer 46 cm high and 90 cm wide: about 140 litres, some 35 kg of clothes; R1 carries 25
  const deep = { ...night, size: { w: 0.9, d: 0.5, h: 0.6 }, rows: [{ h: '1fr', fill: 'drawer' }] };
  const said = checks(deep).find(c => c.code === 'drawer-load');
  assert.equal(said.level, 'warn'); assert.equal(said.path, 'rows/0'); assert.match(said.msg, /runners carry 25 kg/);
  assert.ok(!codes({ ...deep, runners: 'ball' }).includes('drawer-load'), 'runners with no load given: nothing said');
});

test('hidden runners: the maker’s inside depth, a shorter drawer box, and the drawer sides they take', () => {
  const r = hwRunner(cleanDesign({ ...night, runners: 'hidden' }), 0.018, 0.003);
  near(r.len, 0.35); near(r.box, 0.34); near(r.need, 0.36); assert.equal(r.ref, 'R2b'); assert.equal(r.url, 'https://example.com/b');
  assert.ok(codes({ ...night, runners: 'hidden' }).includes('runner-sides'));                  // 18 mm sides, they take 16
  assert.match(checks({ ...night, runners: 'rollers' }).find(c => c.code === 'runner-sides').msg, /at least 19 mm thick/);
  assert.ok(!designChecks(cleanDesign({ ...night, runners: 'hidden' }), { ...boards, t: 0.016 }).some(c => c.code === 'runner-sides'));
});

test('a hole in the top over the drawers is an error that says what drawerLen clears it; with it, it passes', () => {
  const holed = { ...night, holes: [{ on: 'top', u: 'center', v: 0.35, dia: 0.06 }] };     // 5 cm from the back, as on 3 December
  const c = checks(holed).find(x => x.code === 'hole-over-drawer');
  assert.equal(c.level, 'error'); assert.match(c.msg, /reaches 36\.8 cm back/); assert.match(c.msg, /Set drawerLen to 25\.0 cm/);
  assert.ok(!codes({ ...holed, drawerLen: 0.25 }).includes('hole-over-drawer'));
  assert.ok(!codes({ ...holed, rows: [{ h: '1fr', fill: 'open' }, { h: '1fr', fill: 'drawer' }] }).includes('hole-over-drawer'));
  assert.doesNotMatch(c.msg, /move the hole back/);                                         // it's already as far back as it goes
  // hidden runners can't be that short (30 cm at the least): another kind can, with its drawerLen
  const hidden = checks({ ...holed, runners: 'hidden' }).find(x => x.code === 'hole-over-drawer');
  assert.match(hidden.msg, /Hidden soft-close runners are at least 30\.0 cm long; with [a-z -]+ runners, set drawerLen to 25\.0 cm\.$/);
  // nearer the front, no drawer stops before it: an open top row, or the hole further back
  const front = checks({ ...night, holes: [{ on: 'top', u: 'center', v: 0.25, dia: 0.06 }] }).find(x => x.code === 'hole-over-drawer');
  assert.match(front.msg, /Make the top row open, or move the hole back\.$/);
});

test('legs: an adjustable one takes the height, else the nearest; far from any is a warning naming them', () => {
  const l = hwLeg(0.13); assert.equal(l.part.ref, 'LA'); near(l.h, 0.13); near(l.off, 0);
  assert.equal(hwLeg(0.16).part.ref, 'L15'); near(hwLeg(0.16).h, 0.15);
  assert.equal(hwLeg(0.11).part.ref, 'L10');                                        // as near as 12 cm: the first wins
  const w = checks({ ...night, base: { type: 'legs', h: 0.3 } }).find(x => x.code === 'leg-height');
  assert.equal(w.level, 'warn'); assert.match(w.msg, /nearest is 15\.0 cm/); assert.match(w.msg, /10\.0 cm, 15\.0 cm, 12\.0 cm–14\.0 cm/);
  assert.ok(!codes(night).includes('leg-height'));
});

test('castors: the lowest pair that carries it, braked at the front; too heavy or too tall for them is said', () => {
  const light = hwCastor(10, null);                                                  // (10 + 30) / 3 = 13.3 kg each
  assert.equal(light.plain.ref, 'C50'); assert.equal(light.braked.ref, 'C50B'); near(light.h, 0.065); assert.ok(light.ok);
  assert.equal(hwCastor(80, null).plain.ref, 'C75');                                 // 36.7 kg each
  const heavy = hwCastor(200, null); assert.equal(heavy.ok, false); near(heavy.h, 0.1);
  const chest = { ...night, size: { w: 0.8, d: 0.45, h: 0.5 }, base: { type: 'castors', h: 0.065 } };
  assert.deepEqual(codes(chest), []);
  const big = { ...chest, size: { w: 2.4, d: 1.2, h: 1.2 }, rows: Array.from({ length: 8 }, () => ({ h: '1fr', fill: 'drawer' })) };
  assert.ok(pieceKg(cleanDesign(big), boards) > 150);                               // over 60 kg a castor with what goes in it
  assert.ok(codes(big).includes('castor-load'));
  assert.ok(codes({ ...chest, size: { w: 0.4, d: 0.4, h: 1 }, rows: [{ h: '1fr', fill: 'open' }] }).includes('castor-tip'));
  // its height is the castors', whatever was sent
  const settled = vm.runInContext('settleCastors', ctx)(cleanDesign({ ...chest, base: { type: 'castors', h: 0.2 } }), boards);
  near(settled.base.h, 0.065);
});

test('castors that come as a kit of four with two brakes: the kit is both pairs, and wins over a loose castor as high', () => {
  const kitLib = { parts: [part('castor', 'K64', { h: 0.064, wheel: 0.05, load: 45, brakes: 2, pack: 4 }), part('castor', 'P64', { h: 0.064, wheel: 0.05, load: 45, brake: false })] };
  const kc = vm.createContext({ RUNNERS, HINGES, uLen: (m) => `${(m * 100).toFixed(1)} cm` });
  vm.runInContext(`const HARDWARE = ${JSON.stringify(kitLib)};\n${src('hardware.js')}`, kc);
  const got = JSON.parse(JSON.stringify(vm.runInContext('hwCastor', kc)(10, null)));
  assert.equal(got.plain.ref, 'K64'); assert.equal(got.braked.ref, 'K64'); near(got.h, 0.064);
  const at = JSON.parse(JSON.stringify(vm.runInContext('hwCastorAt', kc)(0.064)));
  assert.equal(at.plain.ref, 'K64'); assert.equal(at.braked.ref, 'K64'); near(at.wheel, 0.05);
});

test('handles: the longest that leaves 2 cm of front each side; none that fits is an error; knobs are the library’s', () => {
  assert.equal(hwPull('handle', 0.41).part.ref, 'H320');
  assert.equal(hwPull('handle', 0.15).part.ref, 'H96');
  assert.equal(hwPull('handle', 0.12).ok, false);
  assert.ok(codes({ ...night, size: { w: 0.16, d: 0.4, h: 0.5 }, pull: 'handle' }).includes('handle-fit'));
  assert.ok(!codes({ ...night, pull: 'handle' }).includes('handle-fit'));
  const k = hwPull('knob', 0.4); assert.equal(k.part.ref, 'K30'); near(k.dia, 0.03);
});

test('Kobo’s numbers: only what the design has, in metres and kg', () => {
  const f = designFit(cleanDesign(night), boards);
  assert.deepEqual(Object.keys(f).sort(), ['behind', 'kg', 'legH', 'reach', 'runnerLen']);
  near(f.runnerLen, 0.35); near(f.legH, 0.1); assert.ok(f.kg > 8 && f.kg < 20, `${f.kg} kg`);
  const open = designFit(cleanDesign({ ...night, rows: [{ h: '1fr', fill: 'open' }], base: { type: 'castors', h: 0.065 }, pull: 'handle' }), boards);
  assert.deepEqual(Object.keys(open).sort(), ['castorH', 'kg', 'pullCentres']);
  assert.ok(pieceKg(cleanDesign({ ...night, size: { w: 0.9, d: 0.5, h: 1 } }), boards) > pieceKg(cleanDesign(night), boards));
});

test('the library: every part from its maker’s page, its numbers in metres and kg, its runners of a kind Kobo has', () => {
  const lib = JSON.parse(src('data/hardware.json'));
  assert.ok(Array.isArray(lib.parts));
  const pos = (v, hi) => v === null || v === undefined || (typeof v === 'number' && v > 0 && v <= hi);
  for (const p of lib.parts) {
    const who = `${p.id}`;
    assert.match(p.id, /^[a-z]+-[\w.-]+$/, who); assert.ok(['runner', 'leg', 'castor', 'handle', 'knob', 'hinge', 'latch', 'stay', 'piano', 'led', 'lock', 'screw', 'plug', 'pin', 'dowel', 'rail', 'hook', 'towel', 'stick', 'tray', 'profile', 'connector', 'slider', 'recess'].includes(p.kind), who);
    const longer = (a) => a.length && a.every((v, i) => pos(v, 3) && v && (!i || v > a[i - 1]));
    if (p.kind === 'rail') assert.ok(longer(p.lengths) && p.refs.length === p.lengths.length && p.section.every(v => pos(v, 0.06)) && p.end.plate > 0 && p.end.holeStep < p.end.h && p.loadPerM > 0, who);
    // a frame's tube: its section and how long it's sold; slotted profile with its maker's own weight and stiffness (about each axis)
    // a tube to weld: its maker's own table (weight, area, stiffness about each axis), against the section's own sums, corners not counted
    if (p.kind === 'profile' && p.type === 'weld') {
      const [a, b] = p.size, t = p.wall, rd = p.shape === 'round', A = rd ? Math.PI * (a - t) * t : 2 * t * (a + b - 2 * t), I = rd ? Math.PI * (a ** 4 - (a - 2 * t) ** 4) / 64 : (a * b ** 3 - (a - 2 * t) * (b - 2 * t) ** 3) / 12;
      assert.ok(['square', 'rect', 'round'].includes(p.shape) && p.material === 'steel' && a <= b && (p.shape === 'rect') === (a < b) && p.yield === 235, who);
      assert.ok(p.area > 0.9 * A && p.area < 1.02 * A && p.inertia[1] > 0.85 * I && p.inertia[1] < 1.02 * I && p.inertia[0] <= p.inertia[1] && Math.abs(p.kgPerM / (p.area * 7850) - 1) < 0.02, who);
    } else if (p.kind === 'profile') {
      assert.ok(['square', 'slotted'].includes(p.type) && ['aluminium', 'steel'].includes(p.material) && ['bare', 'black'].includes(p.tone) && p.size.length === 2 && p.size.every(v => v && pos(v, 0.08)) && p.size[0] <= p.size[1] && pos(p.len, 6), who);
      if (p.type === 'square') assert.ok(p.size[0] === p.size[1] && p.wall > 0 && p.wall < p.size[0] / 4, who);
      else assert.ok(p.kgPerM > 0 && p.inertia.length === 2 && p.inertia[0] <= p.inertia[1] && p.inertia.every(v => v > 1e-10 && v < 1e-6), who);
    }
    if (p.kind === 'connector') {
      assert.ok(['push', 'clamp', 'bracket', 'nut'].includes(p.type), who);
      if (p.type === 'push') { assert.ok(p.body === p.tube[0] && p.plug < p.tube[0] - 2 * p.tube[1] + 0.0011 && p.arm > p.body && p.breaks >= 1000, who); assert.deepEqual(Object.keys(p.refs), ['1A-2W', '2A-2W', '2A-3W', '2A-4W', '3A-3W', '3A-4W', '3A-5W', '3A-6W'], who); }
      if (p.type === 'clamp') { assert.ok(p.cut > p.tube[0] / 2 && p.cut < p.reach && p.flange.length === 4 && p.flangeHole < p.flange[2], who); assert.deepEqual(Object.keys(p.refs), ['tee', 'elbow', 'corner', 'through', 'flange'], who); }
      if (p.type === 'bracket') assert.ok(p.legs.length === 2 && p.thick < p.legs[0] && p.hole < p.wide, who);
    }
    // a sliding door kit: every length with its own article and how many doors it takes; what the sheet works a door out from
    if (p.kind === 'slider') {
      assert.ok(['hung', 'rolling'].includes(p.type) && longer(p.lengths) && [p.refs, p.urls, p.doorsFor].every(a => a.length === p.lengths.length), who);
      assert.ok(p.doorsFor.every(a => a.length && a.every(n => n === 2 || n === 3)) && p.load > 0 && p.door[0] >= 0.01, who);
      for (const k of ['overlap', 'less', 'above', 'below', 'back']) assert.ok(p[k] > 0 && pos(p[k], 0.1), `${who}: ${k}`);
      assert.ok(Math.abs(p.above + p.below - p.less) < 1e-9 && p.front >= 0 && p.pitch[0] > 0 && p.rail.w > 0 && p.rail.h > 0, who);
      assert.ok(p.type === 'hung' ? p.glider && p.guide && p.stop && p.screws : p.guides && p.wheels && p.clips && p.railHoles.n.length === p.lengths.length, `${who}: what holds it`);
    }
    if (p.kind === 'recess') assert.ok(p.hole < p.dia && p.deep > p.out && pos(p.dia, 0.1), who);
    if (p.kind === 'hook') assert.ok(p.size.length === 3 && p.holeStep < p.plate[0] && p.load > 0, who);
    if (p.kind === 'towel') assert.ok(pos(p.len, 1) && p.proj > 0 && p.flange > 0 && [1, 2].includes(p.mounts) && pos(p.load, 50), who);
    if (p.kind === 'stick') assert.ok(longer(p.lengths) && p.refs.length === p.lengths.length && p.lm.length === p.lengths.length && p.h > 0, who);
    // a screw may be any maker's (the size a fitting's maker gives): then it has no numbers but its size
    if (p.kind !== 'screw') { assert.ok(p.maker && p.ref && p.name, who); assert.match(p.url, /^https:\/\//, who); }
    assert.match(p.checked, /^\d{4}-\d{2}-\d{2}$/, who);
    assert.equal(p.price, undefined, `${who}: no prices`);
    // an Amazon listing is a product page (never a search), with the date it was checked
    const listings = [].concat(p.amazon ?? []).filter(Boolean);
    assert.ok(listings.every(u => /^https:\/\/www\.amazon\.es\/dp\/[A-Z0-9]{10}$/.test(u)), `${who}: amazon`);
    if (listings.length) assert.match(p.amazonChecked, /^\d{4}-\d{2}-\d{2}$/, who);
    for (const k of ['pack', 'amazonPack']) assert.ok(p[k] === undefined || p[k] === null || (Number.isInteger(p[k]) && p[k] > 0), `${who}: ${k}`);
    if (p.kind === 'runner') {
      assert.ok(Object.hasOwn(RUNNERS, p.type), who);
      assert.ok(p.lengths.length && p.lengths.every((v, i) => pos(v, 1.2) && (!i || v > p.lengths[i - 1])), `${who}: lengths in metres, shortest first`);
      for (const k of ['refs', 'urls', 'minInside', 'amazon']) if (p[k]) assert.equal(p[k].length, p.lengths.length, `${who}: one ${k} a length`);
      for (const k of ['railH', 'gap']) assert.ok(pos(p[k], 0.1), `${who}: ${k}`);
      assert.ok(pos(p.load, 200), who);
      // where it's screwed: for each length, the points along it from the front, inside the runner and going back
      for (const k of ['cabinetHoles', 'drawerHoles']) if (p[k]) {
        assert.equal(p[k].length, p.lengths.length, `${who}: one ${k} a length`);
        p[k].forEach((a, i) => assert.ok(a.length >= 2 && a.every((v, j) => v > 0 && v < p.lengths[i] && (!j || v > a[j - 1])), `${who}: ${k} ${p.lengths[i]}`));
      }
      if (p.cabinetHoles) assert.ok(['rail', 'side', 'bottom'].includes(p.screwLine.from) && pos(p.screwLine.at, 0.05) && p.screwBefore >= 0 && p.screwBefore < 0.02, `${who}: screw line`);
    }
    if (p.kind === 'plug') {
      for (const k of ['dia', 'len', 'holeDia', 'holeDeep', 'grip', 'spacing']) assert.ok(p[k] && pos(p[k], 0.5), `${who}: ${k}`);
      assert.deepEqual(Object.keys(p.loads), ['concrete', 'brick', 'hollow', 'plasterboard', 'aerated'], who);
      assert.ok(Object.values(p.loads).every(v => v && pos(v, 200)), `${who}: loads`);
    }
    if (p.kind === 'pin') for (const k of ['dia', 'deep', 'down', 'gap']) assert.ok(p[k] && pos(p[k], 0.02), `${who}: ${k}`);
    if (p.kind === 'dowel') for (const k of ['dia', 'len']) assert.ok(p[k] && pos(p[k], 0.1), `${who}: ${k}`);
    if (p.kind === 'lock') assert.ok(p.for.every(k => Object.hasOwn(RUNNERS, k) && RUNNERS[k].under) && p.screws.every(v => pos(v, 0.2)) && pos(p.back, 0.05), who);
    if (p.screws && p.kind === 'hinge') assert.ok(p.screws.length === 2 && p.screws.every(v => pos(v, 0.1)), `${who}: screws`);
    if (p.plateHoles !== undefined) assert.ok([].concat(p.plateHoles).every(v => pos(v, 0.1)), `${who}: plate holes`);
    if (p.kind === 'leg') assert.ok(p.adjust ? p.adjust[0] < p.adjust[1] && pos(p.adjust[1], 1) : pos(p.h, 1) && p.h, who);
    if (p.kind === 'castor') { assert.ok(pos(p.h, 0.3) && p.h, who); assert.ok(pos(p.wheel, 0.3) && pos(p.load, 1000), who); }
    // a kit: four castors, some of them with brakes
    if (p.brakes !== undefined) assert.ok(p.kind === 'castor' && p.pack === 4 && Number.isInteger(p.brakes) && p.brakes > 0 && p.brakes < 4, `${who}: brakes`);
    if (p.kind === 'handle') assert.ok(pos(p.centres, 1) && p.centres && pos(p.len, 1.1), who);
    if (p.kind === 'knob') assert.ok(pos(p.dia, 0.2), who);
    // a hinge: of a kind Kobo has (or the centre hinge joining a folding door's leaves), its cup and the doors it takes in metres, how
    // far it opens in degrees
    if (p.kind === 'hinge') {
      assert.ok(Object.hasOwn(HINGES, p.type) || p.type === 'fold', who);
      assert.ok(pos(p.cup, 0.06) && p.cup && pos(p.cupDepth, 0.03), `${who}: cup`);
      assert.ok(Array.isArray(p.door) && p.door.length === 2 && p.door.every(v => pos(v, 0.06)), `${who}: door`);
      assert.ok(Array.isArray(p.boring) && p.boring.every(v => pos(v, 0.02)), `${who}: boring`);
      assert.ok(Number.isFinite(p.angle) && p.angle >= 90 && p.angle <= 180, `${who}: angle`);
      assert.ok(p.plate !== false || p.plateRef, `${who}: a plate, or the one sold apart`);
      if (p.type === 'fold') assert.equal(p.cups, 2, `${who}: a cup in each leaf`);
    }
    // a flap's stay: the flaps it takes (thickness, lowest), and the load one and a pair carry (kg·cm, flapLoad in src/hardware.js)
    if (p.kind === 'stay') assert.ok(Array.isArray(p.door) && p.door.length === 2 && p.door.every(v => pos(v, 0.06)), `${who}: door`);
    if (p.kind === 'stay' && p.type !== 'lid') {
      assert.ok(pos(p.minHeight, 1) && p.minHeight, `${who}: minHeight`);
      for (const k of ['one', 'two']) assert.ok(p.load && p.load[k].length === 2 && p.load[k][0] > 0 && p.load[k][0] < p.load[k][1], `${who}: load.${k}`);
    }
    // a lid's stay: its brackets' screws from the hinge line, in metres, and its chart, read off at each kg: the deepest lid (cm) one
    // stay holds and two do, less as the lid weighs more, two holding more than one
    if (p.kind === 'stay' && p.type === 'lid') {
      for (const k of ['lidHoles', 'sideHoles']) assert.ok(p[k].length === 2 && p[k].every(v => pos(v, 0.5) && v) && p[k][0] < p[k][1], `${who}: ${k}`);
      for (const k of ['lidIn', 'sideDown', 'plate']) assert.ok(pos(p[k], 0.1) && p[k], `${who}: ${k}`);
      assert.ok(p.angle > 0 && p.angle <= 90, `${who}: angle`);
      const c = p.chart, down = (a) => a.every((v, i) => !i || v <= a[i - 1]);
      assert.ok(c.kg.every((v, i) => v > 0 && (!i || v > c.kg[i - 1])) && c.one.length === c.kg.length && c.two.length === c.kg.length, `${who}: chart`);
      assert.ok(down(c.one) && down(c.two) && c.one.every((v, i) => v > 0 && v < c.two[i]), `${who}: chart's bands`);
    }
    // a piano hinge: its length (cut to size), its two leaves' width open, the pitch of its holes and how far in from a leaf's edge
    if (p.kind === 'piano') {
      assert.ok(pos(p.len, 3) && pos(p.width, 0.1) && pos(p.pitch, 0.2) && pos(p.holeIn, 0.05) && p.len && p.width && p.pitch && p.holeIn, who);
      assert.ok(p.holeIn < p.width / 2 && p.pitch < p.len && typeof p.cut === 'boolean' && p.screwsIncluded === false, who);
    }
    if (p.kind === 'latch') assert.ok(p.type === 'push' && pos(p.len, 0.3), who);
    if (p.kind === 'led') {
      assert.ok(['strip', 'profile', 'driver', 'switch', 'cable'].includes(p.type), who);
      if (p.type !== 'profile' && p.type !== 'cable') assert.equal(p.volts, 24, `${who}: low voltage, one system`);
      if (p.type === 'cable') for (const k of ['male', 'female']) assert.ok(p[k].length === 2 && p[k].every(v => pos(v, 0.02) && v), `${who}: ${k}`);
      if (p.type === 'strip') assert.ok(pos(p.wPerM, 30) && p.wPerM && pos(p.cutEvery, 0.2) && p.tones && p.tones.warm, who);
      if (p.type === 'driver') assert.ok(p.watts > 0 && Object.keys(p.byWatts).every(k => Number(k) > 0), who);
    }
    // a screw: what Kobo buys (its SUPPLIES key, once), its size, and its maker's numbers only with the page they're from; the core
    // inside the thread, the pilot no wider than the core (ETA-19/0175), the head wider than the thread
    if (p.kind === 'screw') {
      assert.match(p.supply, /^screws(\d+|[A-Z]\w*)$/, who); assert.ok(pos(p.d, 0.012) && p.d && pos(p.len, 0.2) && p.len, `${who}: size`);
      for (const k of ['core', 'head', 'headH', 'pilot']) assert.ok(pos(p[k], 0.03), `${who}: ${k}`);
      if (['core', 'head', 'headH', 'pilot'].some(k => p[k] !== null)) assert.ok(p.maker && /^https:\/\//.test(p.url), `${who}: whose numbers`);
      if (p.core) assert.ok(p.core < p.d && (p.pilot === null || p.pilot <= p.core) && (p.head === null || p.head > p.d), `${who}: core, pilot, head`);
      assert.ok(p.pilotUpTo === null || (p.pilot && p.pilotUpTo > 300 && p.pilotUpTo < 1200), `${who}: pilotUpTo`);
    }
  }
  const screws = lib.parts.filter(p => p.kind === 'screw');
  assert.equal(new Set(screws.map(p => p.supply)).size, screws.length, 'one screw a supply');
  // the holes a screw takes without its maker's: Fabory's rows by d, the pilot narrower than the clearance; ISO 273's M4, fine to coarse
  const rows = lib.woodScrewHoles.rows;
  assert.match(lib.woodScrewHoles.url, /^https:\/\//); assert.ok(rows.length >= 4);
  rows.forEach((r, i) => assert.ok(r.soft < r.hard && r.hard < r.d && r.d < r.clear && (!i || r.d > rows[i - 1].d), `Fabory row ${r.d}`));
  const m4 = lib.boltHoles.M4; assert.ok(m4.fine < m4.medium && m4.medium < m4.coarse && m4.fine > 0.004 && m4.coarse < 0.005, 'ISO 273 M4');
  // one hinge of each kind at most: Kobo picks by kind
  for (const k of [...Object.keys(HINGES), 'fold']) assert.ok(lib.parts.filter(p => p.kind === 'hinge' && p.type === k).length <= 1, k);
  // one stay of each type (a flap's and a lid's) and one piano hinge: Kobo picks by type
  for (const k of new Set(lib.parts.filter(p => p.kind === 'stay').map(p => p.type))) assert.ok(lib.parts.filter(p => p.kind === 'stay' && p.type === k).length <= 1, `stay ${k}`);
  assert.ok(lib.parts.filter(p => p.kind === 'piano').length <= 1, 'one piano hinge');
});

test('the prompt: the hardware Kobo buys, IKEA’s typical sizes, and Kobo’s numbers checked and in words', () => {
  const hw = hardwareText(LIB.parts);
  assert.match(hw, /runners soft: lengths 25 cm to 50 cm, every 5 cm; the drawer 25 mm narrower than its opening; carry 25 kg/);
  assert.match(hw, /runners ball: any maker's, lengths 20 cm to 60 cm, every 5 cm/);
  assert.match(hw, /runners hidden: lengths 30 cm to 40 cm, every 5 cm; .*need drawer sides 16 mm thick/);
  assert.match(hw, /runners rollers: lengths 30 cm to 35 cm, every 5 cm; need drawer sides at least 19 mm thick/);
  assert.match(hw, /legs: 10 cm, 15 cm, 12 cm to 14 cm \(adjustable\) tall/);
  assert.match(hw, /castors: 6\.5 cm high carrying 30 kg each; 10 cm high carrying 60 kg each/);
  assert.match(hw, /handles: 96 mm, 128 mm, 320 mm between their two screws/);
  // the flap's stays and the lid's are told apart; the lid's least depth and top row are the checks' own (lid-fit, lid-short)
  const real = hardwareText(JSON.parse(src('data/hardware.json')).parts);
  assert.match(real, /- flaps \("opens": "down"\): .*held level by stays for flaps 16 mm to 22 mm thick/);
  assert.match(real, /- lids \("lid": true\): a strip 5 cm deep .* piano hinge that comes 102 cm long, .*reaching 16\.1 cm forward of the hinge, so over a "closed" top row the piece is at least 22\.9 cm deep in 18 mm boards; they screw to the sides 6\.9 cm below the top/);
  assert.match(hardwareText([]), /- lids: Kobo has none yet; leave "lid" out/);
  const ikea = typicalSizes([...Array(5)].map((_, i) => ({ name: 'X mesita de noche, blanco', w: 0.4 + i / 100, d: 0.4, h: 0.6 })));
  assert.equal(ikea, '- bedside table (5 products): usually 42 × 40 × 60 cm; from 40–44 wide, 40–40 deep, 60–60 high');
  assert.equal(typicalSizes([{ name: 'X mesita de noche', w: 0.4, d: 0.4, h: 0.6 }]), '');            // fewer than 5: left out
  assert.deepEqual(readFit({ runnerLen: 0.35, reach: 0.368, kg: 9000, legH: '0.1', bogus: 1 }), { runnerLen: 0.35, reach: 0.368 });
  assert.deepEqual(readFit([1]), {}); assert.deepEqual(readFit(null), {});
  const [sys, user] = designPrompt({ text: 'a hole in the top', spec: {}, fit: { runnerLen: 0.35, reach: 0.368, behind: 0.029 } });
  assert.match(sys.content, /HARDWARE \(what Kobo buys/); assert.match(sys.content, /TYPICAL SIZES/); assert.match(sys.content, /bedside table \(\d+ products\)/);
  assert.match(user.content, /KOBO'S NUMBERS for it:\n- the drawers' runners are 35 cm long: the drawers reach 36\.8 cm back from the front, leaving 2\.9 cm behind them/);
  // a new piece's first round has only the placeholder's numbers: left out; its fix rounds have them
  assert.doesNotMatch(designPrompt({ text: 'x', spec: {}, mode: 'new', fit: { runnerLen: 0.35 } })[1].content, /KOBO'S NUMBERS/);
  assert.match(designPrompt({ text: 'x', spec: {}, mode: 'new', errors: ['e'], fit: { runnerLen: 0.35 } })[1].content, /KOBO'S NUMBERS/);
  assert.ok(sys.content.length + user.content.length < 16000, 'the prompt stays under about 4k tokens');
});

test('designAsk: a new piece’s legs are a real leg near 15% of its height; castors are Kobo’s to set; the numbers go with it', async () => {
  const sent = [];
  ctx.boardOf = () => null; ctx.boardList = () => [];
  ctx.S = { cloud: { design: { ask: async (body) => { sent.push(body); return sent.length === 1
    ? { patch: [{ op: 'replace', path: '/size', value: { w: 0.45, d: 0.4, h: 0.5 } }], name: 'Nightstand', assumptions: ['Kept the 13.5 cm legs.', 'Two drawers.'] }
    : { patch: [{ op: 'replace', path: '/base', value: { type: 'castors', h: 0.25 } }], assumptions: ['On castors.'] }; } } } };
  const ask = vm.runInContext('designAsk', ctx), start = cleanDesign({ ...night, size: { w: 0.9, d: 0.45, h: 0.9 }, base: { type: 'legs', h: 0.135 } });
  const a = JSON.parse(JSON.stringify(await ask('a nightstand', start, { mode: 'new' })));
  near(a.design.base.h, 0.1);                                                       // 7.5 cm asked: the 10 cm leg is the nearest
  assert.deepEqual(a.assumptions, ['Legs 10.0 cm tall: Kobo’s cabinets stand on legs about 15% of their height, at most 14.0 cm, and these are the nearest it can buy.', 'Two drawers.']);
  assert.ok(sent[0].fit && typeof sent[0].fit.kg === 'number' && sent[0].fit.runnerLen > 0);
  const b = JSON.parse(JSON.stringify(await ask('put it on wheels', a.design, { mode: 'change' })));
  assert.equal(b.design.base.type, 'castors'); near(b.design.base.h, 0.065);
});

test('fixings, supplies and tools: each one product’s own Amazon listing, never a search; the Catalogue lists them as themselves', () => {
  const kc = vm.createContext({});
  vm.runInContext(`const HARDWARE = ${src('data/hardware.json')};\n${src('hardware.js')}\nconst mm = (m) => Math.round(m * 1000);\n${src('kits.js')}`, kc);
  const { SUPPLIES, TOOLS, products } = JSON.parse(JSON.stringify(vm.runInContext('({ SUPPLIES, TOOLS, products: [...toolProducts(), ...fixingProducts()] })', kc)));
  const listing = /^https:\/\/www\.amazon\.es\/dp\/[A-Z0-9]{10}$/;
  for (const [k, e] of [...Object.entries(SUPPLIES), ...Object.entries(TOOLS)]) {
    if (e[1] === null) { assert.ok(['legs', 'masonry', 'screws20', 'bits'].includes(k), `${k}: only the legs, the 3.5 × 20 screws, the masonry bit and the screws' bits (no one listing has their sizes) wait for a product`); continue; }
    assert.match(e[1][0], listing, k); assert.ok(e[1][1].length > 8, `${k}: says what the product is`);
  }
  assert.equal(SUPPLIES.knobs[1][0], 'https://www.amazon.es/dp/B0D31WM4ZY');       // the library's own part, from hardware.json
  assert.equal(products.length, Object.keys(TOOLS).length + Object.keys(SUPPLIES).length - 4);
  assert.ok(products.every(p => listing.test(p.url) && p.shop === 'Amazon' && p.price === null));
  assert.ok(!/amazon\.es\/s\?|s\?k=/.test(src('kits.js') + src('app-data.js')), 'no Amazon search left in the kits');
});

test('the API takes the same patches as the app, and knows the same runners and hinges', () => {
  const api = readFileSync(new URL('../lambda/design.mjs', import.meta.url), 'utf8'), app = src('design.js');
  const list = (s, name) => { const i = s.indexOf(name); return s.slice(s.indexOf('[', i), s.indexOf('];', i)).replace(/\s+/g, ' '); };
  assert.equal(list(api, 'const PATHS ='), list(app, 'const DESIGN_PATHS ='));
  assert.equal(LID_STRIP, vm.runInContext('LID_STRIP', ctx), 'the lid’s strip as the prompt says it is');
  assert.deepEqual(RUNNER_KEYS, Object.keys(RUNNERS));
  assert.deepEqual(HINGE_KEYS, Object.keys(HINGES));
  const [sys] = designPrompt({ text: 'a cupboard', spec: {} });
  assert.match(sys.content, /\nHINGES\n- soft: soft-close/);
  assert.match(sys.content, /- hinges push: open 105°; take doors 14 mm to 24 mm thick/);
  assert.doesNotMatch(sys.content, /\(doors, columns/, 'doors are no longer unsupported');
  assert.match(sys.content, /"opens": "down": one flap across the whole row/);
  assert.match(sys.content, /- flaps \("opens": "down"\): on the row's hinges along the bottom edge, held level by stays for flaps 16 mm to 22 mm thick and at least 30 cm high/);
  assert.match(sys.content, /- folding doors \("opens": "fold"\): the first leaf on the row's hinges, the second on centre hinges that fold 180°/);
});

test('lights: strips cut to their marks, the profile’s bars shared, the driver with a fifth to spare, and too many watts an error', () => {
  const led = (ref, more) => part('led', ref, more);
  const L = { parts: [led('S1', { type: 'strip', wPerM: 9.6, cutEvery: 0.05, reel: 10, tones: { warm: 'S1', neutral: 'S2' } }), led('P1', { type: 'profile', w: 0.018, h: 0.011, len: 2.35 }),
    led('D30', { type: 'driver', watts: 30, byWatts: { 30: 'D30', 60: 'D60', 150: 'D150' } }), led('W1', { type: 'switch', maxW: 72 })] };
  const lc = vm.createContext({ RUNNERS, HINGES, cleanMake: (m) => m, uLen: (m) => `${(m * 100).toFixed(1)} cm`, uMm: (m) => `${Math.round(m * 1000)} mm` });
  vm.runInContext(`const HARDWARE = ${JSON.stringify(L)};\n${src('hardware.js')}\n${src('design.js')}`, lc);
  const run = (code) => JSON.parse(JSON.stringify(vm.runInContext(code, lc)));
  const lit = (w, n, tone) => `cleanDesign({ size: { w: ${w}, d: 0.4, h: 2 }, base: { type: 'none' }, rows: Array(${n}).fill({ h: '1fr', fill: 'open', led: true })${tone ? `, ledTone: '${tone}'` : ''} })`;
  // 1.2 m wide: 112.4 cm less 2 cm is 110 cm of strip a row
  const four = run(`hwLed(${lit(1.2, 4)}, 0.018)`);
  near(four.len, 1.1); assert.equal(four.n, 4); near(four.watts, 4 * 1.1 * 9.6, 1e-9);
  assert.equal(four.bars, 2, 'two 110 cm strips from each 235 cm bar');
  assert.equal(four.driverW, 60); assert.equal(four.driverRef, 'D60'); assert.equal(four.stripRef, 'S1'); assert.equal(four.switches, 1);
  const short = run(`hwLed(${lit(0.6, 3)}, 0.018)`);
  near(short.len, 0.5); assert.equal(short.bars, 1, 'three 50 cm strips from one bar'); assert.equal(short.driverRef, 'D30');
  assert.equal(run(`hwLed(${lit(0.6, 1, 'neutral')}, 0.018)`).stripRef, 'S2');
  assert.equal(run(`hwLed(${lit(0.6, 1, 'cool')}, 0.018)`).stripRef, null);
  // 2.4 m wide, eight lit rows: 18.4 m, about 177 W, past the biggest driver's 150 W
  const big = run(`hwLed(${lit(2.4, 8)}, 0.018)`);
  assert.equal(big.driverRef, null); assert.equal(big.biggest, 150); assert.equal(big.switches, 3);
  const codesL = (s) => run(`designChecks(${s}, ${JSON.stringify(boards)}).map(c => c.code)`);
  assert.ok(codesL(lit(2.4, 8)).includes('led-watts'));
  assert.ok(!codesL(lit(1.2, 4)).includes('led-watts'));
  // the prompt says what one driver takes, in metres of strip
  assert.match(hardwareText(L.parts), /- LED strips: 24 V, 9\.6 W a metre, warm and neutral white from their maker \(any other tone from any maker\); .*of at most 150 W, so at most about 13 m of strip in all/);
});
