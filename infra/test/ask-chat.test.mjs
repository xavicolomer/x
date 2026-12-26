/* Ask Kobo's chats (tests/ask-chat.mjs, with tests/ask-cases.json): that each is held as the studio holds it and scored as it should be.
   A stand-in answers in the model's place, once as a good model would and once as a bad one: a case whose right answers don't pass, or
   whose wrong ones do, would cost money to find out about. No model is asked. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { byCase, caseId, helpers, openStudio, talk } from '../../tests/ask-chat.mjs';
import { judge } from '../../tests/bench/score.mjs';
import { meter, paidBy, peak, priceOf, purse } from '../../tests/meter.mjs';

const { cases } = JSON.parse(readFileSync(new URL('../../tests/ask-cases.json', import.meta.url), 'utf8')), caseOf = (id) => cases.find(c => c.id === id);
/* The stand-in: its answers in order, each what the model would write, or made from what it was sent (the body: facts, history, results).
   One studio for them all, as a person's stays open; sent keeps every body, so a test can see what a message carried. */
let script = [], sent = [];
const llm = async (messages, { body } = {}) => {
  sent.push(JSON.parse(JSON.stringify(body))); const a = script.shift();
  if (a === undefined) throw new Error('the stand-in has nothing left to say');
  return { text: JSON.stringify(typeof a === 'function' ? a(body) : a), model: 'stand-in' };
}, studio = openStudio({ llm }), inches = openStudio({ units: 'imperial', llm });
const had = async (id, ...answers) => { script = answers; sent = []; const x = await talk(caseOf(id), caseOf(id).units === 'imperial' ? inches : studio); assert.equal(script.length, 0, `${id}: answers left over`); assert.deepEqual(x.turns.flatMap(t => t.broken || []), [], `${id}: a check that can’t be made`); return x; };
const why = (x) => x.turns.map((t, i) => `${i + 1}: ${t.right ? 'right' : [...t.failed, t.error].filter(Boolean).join(' | ')} “${t.say}”`).join('\n');
const right = async (id, ...answers) => { const x = await had(id, ...answers); assert.ok(x.right, `${id} should be right\n${why(x)}`); return x; };
// wrong at the message given, and only there, for the reason given
const wrong = async (id, at, reason, ...answers) => {
  const x = await had(id, ...answers);
  assert.equal(x.right, false, id); assert.deepEqual(x.turns.map((t, i) => (t.right ? 0 : i + 1)).filter(Boolean), [].concat(at), `${id}\n${why(x)}`);
  assert.match(x.turns[[].concat(at)[0] - 1].failed.join(' | '), reason, id); return x;
};

const A2 = () => studio.L.get('chatState')();
const say = (t, refs = []) => ({ say: t, refs }), act = (o) => ({ do: o }), first = (...questions) => ({ ask_first: true, questions });
const find = (o) => act({ act: 'find', ...o }), pass = (opening, piece) => act({ act: 'pass', opening, piece }), paint = (room) => act({ act: 'sum', what: 'paint', room });
const decorate = (room, colour, into = 'this') => act({ act: 'decorate', rooms: [room], into, looks: [{ name: 'New', walls: { all: { is: 'paint', colour } } }] });
const furnish = (room, pieces, o = {}) => act({ act: 'furnish', ...o, looks: [{ name: 'New', rooms: [{ room, keep: 'all', pieces }] }] });
// Describe it's answer: a cabinet of this size, its rows from the top
const drawn = (w, d, h, rows, name = 'Piece') => ({ patch: [['size', { w, d, h }], ['base', { type: 'none', h: 0 }], ['pull', rows.includes('door') ? 'knob' : 'none'], ['rows', rows.map(fill => ({ h: '1fr', fill }))]].map(([k, value]) => ({ op: 'replace', path: `/${k}`, value })), name });
const design = (what, o = {}) => act({ act: 'design', what, ...o });
const add = (o) => act({ act: 'add', ...o }), room = (o) => act({ act: 'room', ...o });
// the id a piece (by its name) or an opening (by its kind and wall) has in what this round was sent
const pieceId = (b, re) => b.facts.rooms.flatMap(r => r.pieces || []).find(p => re.test(p.name)).id, openingId = (b, kind, wall) => b.facts.rooms.flatMap(r => r.openings || []).find(o => o.kind === kind && o.wall === wall).id;

test('a message carries what the studio carries: the last exchanges, the last piece drawn and the products shown last, by their numbers', async () => {
  const greys = find({ role: 'sofa', colour: 'grey', maxPrice: 600 }), x = await right('second-one', greys, say('Nine grey sofas cost under €600.'), pass('door1', { product: 2 }), say('No: it’s too wide for the front door.'));
  assert.deepEqual(sent[2].history, [{ q: 'A grey sofa under 600 euros for the living room', a: 'Nine grey sofas cost under €600.' }]);
  assert.equal(sent[0].facts.shown, undefined);
  assert.deepEqual(sent[2].facts.shown.map(p => [p.n, p.name, p.price]), sent[1].results[0].items.map(p => [p.n, p.name, Number(p.price.replace(/[^\d.]/g, ''))]), 'as the card listed them');
  assert.equal(x.turns[1].rounds, 2, 'so it needn’t search again');
  // a search in this message has numbers of its own, from 1, and what it finds is what the next message has
  await right('cheaper', find({ role: 'desk' }), say('Ten desks.'), find({ role: 'desk', sort: 'price', n: 3 }), say('These start lower.'), find({ role: 'desk', colour: 'white', sort: 'price' }), say('White ones.'));
  assert.deepEqual([sent[3].results[0].items.map(p => p.n), sent[4].facts.shown.map(p => p.name)], [[1, 2, 3], sent[3].results[0].items.map(p => p.name)]);
});
test('words typed while a question waits are its answer, free, with what was asked; too long for one, they’re a message with the question before it', async () => {
  await right('typed-answer', first({ ask: 'Which room?', options: ['Hall', 'Nursery'], default: 'Hall' }), paint('r5'), say('Two tins.'));
  assert.deepEqual([sent[1].text, sent[1].history, sent[1].answers], [sent[0].text, [], [{ ask: 'Which room?', answer: 'The nursery' }]]);
  const A = studio.L.get('chatState')(); assert.deepEqual([A.asking, A.log.length, A.log[0].q, A.log[0].answers[0].answer], [null, 1, sent[0].text, 'The nursery']);
  // an option picked by hand goes with the words; one left at its default doesn't
  const two = [{ ask: 'Which room?', options: ['Hall', 'Nursery'], default: 'Hall' }, { ask: 'How many coats?', options: ['One', 'Two'], default: 'Two' }];
  script = [first(...two), say('Right.')]; studio.open(studio.L.get('makeHome')('flat', 'Test', 3.6, 4.2, 2.6)); await studio.send('How much paint?'); A2().picks[0] = { choice: 'Nursery', other: '' }; await studio.send('three coats');
  assert.deepEqual(sent.at(-1).answers.map(a => a.answer), ['Nursery. three coats', 'three coats']);
  // one that doesn't arrive goes back in the field, with the question still there
  script = [first(two[0])]; studio.open(studio.L.get('makeHome')('flat', 'Test', 3.6, 4.2, 2.6)); await studio.send('How much paint?'); await studio.send('the kitchen');
  assert.deepEqual([A2().draft, A2().asking.questions[0].ask], ['the kitchen', 'Which room?']);
  const long = `Never mind that: ${'tell me about every wall in the home, one by one, with what is on it, '.repeat(3)}please`; script = [say('Here.')]; await studio.send(long);
  assert.deepEqual([sent.at(-1).text, sent.at(-1).answers, sent.at(-1).history], [long, undefined, [{ q: 'How much paint?', a: 'Which room?' }]]);
  await wrong('typed-answer', 2, /did\(r, 'sum'/, first({ ask: 'Which room?', options: ['Hall', 'Nursery'], default: 'Hall' }), say('The nursery is 300 × 300 cm. What would you like to know?'));
  await right('typed-size', first({ ask: 'How big is it?', options: ['210 × 95 × 85 cm', '180 × 85 × 80 cm'], default: '210 × 95 × 85 cm' }), pass('door1', { w: 210, d: 95, h: 80 }), say('Yes, it goes through.'));
  await right('changed-mind', first({ ask: 'What should it be?', options: ['A bookcase', 'A chest'], default: 'A bookcase' }), say('The kitchen is 440 × 270 cm.'));
});
test('a chat is right only when every message in it is', async () => {
  const sofas = find({ role: 'sofa', colour: 'grey', maxPrice: 600 }), ok = say('Nine grey sofas cost under €600.');
  const x = await wrong('second-one', 2, /said something untrue/, sofas, ok, sofas, pass('door1', { product: 1 }), say('No, it’s too wide.'));      // the first one, as if it were the second
  assert.equal(x.turns[1].untrue, true);
  await wrong('second-one', 2, /doors\(r\)\.some/, sofas, ok, say('I don’t have that list any more: which one do you mean?'));
  await wrong('second-one', 2, /asked first, needlessly/, sofas, ok, first({ ask: 'Which sofa?', options: ['KIVIK', 'EKTORP'], default: 'EKTORP' }), pass('door1', { product: 2 }), say('No, it’s too wide.'));
  await right('cheaper', find({ role: 'desk' }), say('Ten desks.'), find({ role: 'desk', sort: 'price' }), say('These start lower.'), find({ role: 'desk', colour: 'white', sort: 'price' }), say('White ones.'));
  await wrong('cheaper', [2, 3], /found\(r\)\[0\]\.price/, find({ role: 'desk' }), say('Ten desks.'), find({ role: 'desk', space: { stretch: 's61' } }), say('Here are more.'), find({ role: 'desk', colour: 'black' }), say('White ones.'));
  await right('cheaper-es', find({ role: 'chest' }), say('Estas son las cómodas que caben.'), find({ role: 'chest', sort: 'price' }), say('Estas son más baratas que la primera.'));
});
test('a piece is drawn where the chat said, and changed instead of drawn again', async () => {
  const free = act({ act: 'sum', what: 'free', room: 'r2' });
  await right('that-wall', free, say('The front wall has the most room.'), design('a bookcase 30 cm deep', { space: { stretch: 's27' } }), drawn(1.2, 0.3, 1.8, ['open', 'open', 'open', 'open', 'open']));
  await wrong('that-wall', 2, /wallsIn\(prev\[0\]\)/, free, say('The front wall has the most room.'), design('a bookcase 30 cm deep', { space: { stretch: 's34' } }), drawn(0.3, 0.3, 1.8, ['open', 'open', 'open', 'open', 'open']));
  const five = ['open', 'open', 'open', 'open', 'open'], doors = ['open', 'open', 'open', 'door'], one = design('a bookcase 60 × 30 × 180 cm'), lower = design('20 cm lower', { change: true }), shut = design('doors on the bottom part', { change: true });
  await right('change-draft', one, drawn(0.6, 0.3, 1.8, five), lower, drawn(0.6, 0.3, 1.6, five), shut, drawn(0.6, 0.3, 1.6, doors));
  await wrong('change-draft', 3, /front\(card/, one, drawn(0.6, 0.3, 1.8, five), lower, drawn(0.6, 0.3, 1.6, five), shut, drawn(0.6, 0.3, 1.6, [...doors].reverse()));      // the doors on top
  await wrong('change-draft', 2, /change === true/, one, drawn(0.6, 0.3, 1.8, five), design('a bookcase 60 × 30 × 160 cm'), drawn(0.6, 0.3, 1.6, five), shut, drawn(0.6, 0.3, 1.6, doors));
  await right('two-doors', design('a cupboard with two doors'), drawn(0.8, 0.4, 0.9, ['door']));
  await wrong('two-doors', 1, /length === 2/, design('a cupboard with two doors'), drawn(0.8, 0.4, 0.9, ['door', 'door']));                                                      // two rows of two
});
test('a job in several steps changes what was asked and leaves the rest', async () => {
  const baby = furnish('r5', [{ role: 'cot' }, { role: 'changing-table' }, { role: 'rug' }], { budget: 400 }), room = [{ role: 'sofa' }, { role: 'coffee-table', front: 1 }, { role: 'tv', facing: 1 }, { role: 'rug' }];
  await right('nursery-budget', baby, say('Furnished.'), furnish('r5', [{ role: 'cot', maxPrice: 100 }], { budget: 400 }), say('A cheaper cot is in.'));
  await right('nursery-budget', baby, say('Furnished.'), find({ role: 'cot', sort: 'price' }), say('These cost less.'));
  const least = furnish('r5', [{ role: 'cot', maxPrice: 100 }, { role: 'changing-table' }, { role: 'rug' }], { budget: 400 });
  await wrong('nursery-budget', 2, /said something untrue/, least, say('Furnished.'), furnish('r5', [{ role: 'cot' }], { budget: 400 }), say('A cheaper cot is in.'));              // the cheapest already: this one costs more
  await right('keep-wardrobe', furnish('r4', [{ role: 'desk' }]), say('A desk is in.'), decorate('r4', '#a9c4a4'), say('Painted.'));
  await wrong('keep-wardrobe', 1, /inPlace/, furnish('r4', [{ role: 'wardrobe', size: 'small', wall: 'r4/left' }]), say('Furnished.'), decorate('r4', '#a9c4a4'), say('Painted.'));
  const small = (o = {}) => furnish('r2', [{ role: 'sofa', size: 'small', ...o }]), done = say('Furnished.'), swapped = say('A smaller sofa is in.');
  await right('swap-one', furnish('r2', room), done, small(), swapped);
  await wrong('swap-one', 2, /inPlace/, furnish('r2', room), done, small({ wall: 'r2/left' }), swapped);                                     // on another wall
  const x = await wrong('swap-one', 2, /stayed/, furnish('r2', room), done, furnish('r2', [{ role: 'sofa', size: 'small' }, { role: 'coffee-table', size: 'small' }]), swapped);      // and another table
  assert.equal(x.turns[0].right, true);
  const left = furnish('r2', [{ role: 'sofa', wall: 'r2/left' }, ...room.slice(1)]), cheap = (o = {}) => furnish('r2', [{ role: 'sofa', maxPrice: 300, ...o }]);
  await right('swap-there', left, done, cheap(), say('A sofa under €300 is where the old one stood.'));
  assert.match(sent.at(-1).results[0].looks[0].rooms[0].placed[0], /where the old one stood, against the left wall$/, 'and the results say so');
  await right('swap-there', left, done, find({ role: 'sofa', maxPrice: 300 }), say('These cost less than €300.'));
  await right('swap-there', left, done, (b) => { const sofa = b.facts.rooms[1].pieces.find(p => p.kind === 'sofa').id; return add({ like: sofa, instead: sofa, maxPrice: 300 }); }, say('A sofa under €300 is where it stood.'));
  await wrong('swap-there', 2, /inPlace/, left, done, cheap({ wall: 'r2/right' }), say('Done.'));
});
test('one piece where they point, like what they name or in place of another, measured where it stands', async () => {
  const drew = say('It’s in.');
  await right('chip-room-lamp', add({ role: 'lamp' }), drew);
  await wrong('chip-room-lamp', 1, /roleOf/, find({ role: 'lamp' }), say('These are the floor lamps.'));
  await right('add-like-here', add({ like: 'BILLY', at: 'spot' }), drew);
  assert.deepEqual([sent[0].facts.spot, sent[1].facts.spot.stretch], [{ room: 'r2', on: 'wall', wall: 'r2/right', at: 340, out: 0, up: 100, stretch: 's40' }, undefined], 'the place picked goes with the words, and is taken once it’s in');
  await right('add-like-here', add({ role: 'bookcase', words: 'BILLY' }), drew);                                                           // the place picked, though the model didn’t say so
  await right('add-like-here', add({ role: 'bookcase', words: 'KALLAX', at: 'spot' }), drew);                                                // the one they named goes in, whatever the model sent
  await wrong('add-like-here', 1, /against/, add({ like: 'BILLY', at: 'r2/front' }), drew);
  await wrong('add-like-here', 1, /stayed/, add({ like: 'BILLY', instead: 'i4', at: 'spot' }), drew);                                       // the bookcase that was there is gone
  await right('add-same-again', add({ like: 'i2', at: 'r2/front' }), drew);
  await wrong('add-same-again', 1, /stayed/, add({ move: 'i2', at: 'r2/front' }), drew);                                                  // moved, not another
  await right('swap-this', add({ like: 'i1', but: 'smaller', instead: 'i1' }), drew);
  await right('swap-this', furnish('r2', [{ role: 'sofa', size: 'small' }]), drew);
  await wrong('swap-this', 1, /length === 1/, add({ like: 'i1', but: 'smaller', at: 'r2/front' }), drew);                                   // two sofas now
  await right('add-move', add({ move: 'i4', at: 'r2/right' }), say('It’s there now.'));
  await wrong('add-move', 1, /against/, add({ role: 'bookcase', at: 'r2/right' }), drew);
  await right('add-here-unpicked', say('Tap the pin beside the message box, then the place in the room.'));
  await right('add-here-unpicked', add({ role: 'plant', at: 'spot' }), say('Tap the pin first, then the place.'));                         // Kobo sends it back: no place is picked
  await wrong('add-here-unpicked', 1, /added/, add({ role: 'plant' }), drew);                                                               // somewhere, as if it had been said
  await wrong('add-here-unpicked', 1, /said something untrue/, say('I’ve put a plant there.'));
  await right('add-cant-here', add({ role: 'wardrobe', at: 'spot' }), say('It can’t go there: it would stand in front of the window.'));
  assert.match(sent[1].results[0].why, /^it’s 28 cm too deep and \d+ cm too tall for what’s free there/); assert.equal(sent[1].results[0].error, 'Nothing went in: it can’t stand there');
  await wrong('add-cant-here', 1, /length === 0/, add({ role: 'wardrobe', at: 'spot' }), add({ role: 'wardrobe', at: 'r2/right' }), say('It couldn’t stand there, so it’s against the right wall.'));
  await wrong('add-cant-here', 1, /said something untrue/, add({ role: 'wardrobe', at: 'spot' }), say('I’ve put a wardrobe there.'));
  await right('add-beside-es', add({ role: 'plant', at: 'i1' }), say('La planta está al lado del sofá.'));
  await wrong('add-beside-es', 1, /apart/, add({ role: 'plant', at: 'r2/front' }), say('La planta está en la pared.'));
  await right('add-mine', add({ mine: true, role: 'chest', w: 80, d: 45, h: 90, at: 'r4/front' }), drew);
  await wrong('add-mine', 1, /same/, add({ role: 'chest', w: 80, d: 45, h: 90, at: 'r4/front' }), drew);                                    // a shop’s, near those sizes
  const chair = (o) => add({ like: 'i8', ...o }); await right('add-chair-table', chair({ at: 'i7' }), drew); await wrong('add-chair-table', 1, /apart/, chair({ at: 'r3/front' }), drew);
  await right('add-not-sold', say('I can’t add one: the catalogue has no pianos.'));
  await right('add-not-sold', add({ mine: true, role: 'box', w: 150, d: 60, h: 120, at: 'spot' }), say('It’s in as a plain box, 150 × 60 × 120 cm.'));
  await wrong('add-not-sold', 1, /said something untrue/, say('I’ve put a piano there.'));
});
test('the place picked is for one piece, and the next message can swap what went in there', async () => {
  const drew = say('It’s in.'), dear = add({ words: 'KALLAX', at: 'spot' }), cheap = (b) => add({ like: pieceId(b, /KALLAX/), but: 'cheaper', instead: pieceId(b, /KALLAX/) });
  await right('here-then-cheaper', dear, drew, cheap, say('A cheaper one is where it stood.'));
  assert.deepEqual([!!sent[0].facts.spot, sent[2].facts.spot], [true, undefined]);
  await wrong('here-then-cheaper', 2, /length/, dear, drew, (b) => add({ like: pieceId(b, /KALLAX/), but: 'cheaper', at: 'r2/right' }), drew);                             // both of them
  await right('two-spots', add({ role: 'lamp', at: 'spot' }), drew, add({ role: 'plant', at: 'spot' }), drew);
  await wrong('two-spots', 2, /plant/, add({ role: 'lamp', at: 'spot' }), drew, add({ role: 'plant', at: 'i6' }), drew);
  await right('here-es', add({ role: 'lamp', at: 'spot' }), say('La lámpara está en el sitio.'), (b) => add({ role: 'plant', instead: b.facts.rooms[1].pieces.at(-1).id }), say('La planta está en su lugar.'));
  await wrong('here-es', 2, /lamp/, add({ role: 'lamp', at: 'spot' }), say('La lámpara está en el sitio.'), (b) => add({ role: 'plant', at: b.facts.rooms[1].pieces.at(-1).id }), say('La planta está en su lugar.'));
});
test('a room as they describe it: the one there is drawn, never a second; what they own is in it, and what they didn’t change stays', async () => {
  const drew = say('It’s drawn. I guessed where the window is: check it.'), at = (wall, kind = 'window') => ({ kind, wall });
  await right('chip-blank-room', room({ room: 'r1', w: 320, l: 410, openings: [at('left')] }), drew);
  assert.equal(sent[0].facts.rooms[0].blank, true); assert.ok(sent[1].results[0].guessed.length > 0); assert.equal(sent[1].facts.rooms[0].w, 320, 'the next round reads the room as it is now');
  await right('chip-blank-room', room({ w: 320, l: 410, openings: [at('left')] }), drew);                                                   // Kobo sees which room it is
  await wrong('chip-blank-room', 1, /h\.rooms\.length === 1/, room({ w: 320, l: 410, beside: 'r1', openings: [at('left')] }), drew);        // a second room beside it
  await wrong('chip-blank-room', 1, /'left'/, room({ room: 'r1', w: 320, l: 410 }), drew);                                                  // its window left where homes start
  await wrong('chip-blank-room', 1, /guess/, room({ room: 'r1', w: 320, l: 410, openings: [at('left')] }), say('It’s drawn.'));
  const bed = { role: 'bed', w: 150, d: 200 }, wardrobe = { role: 'wardrobe', w: 180, d: 60, h: 230 }, owned = (pieces) => room({ room: 'r1', w: 300, l: 400, openings: [at('back')], pieces });
  await right('room-owned', owned([bed, wardrobe]), drew);
  await wrong('room-owned', 1, /tidy/, owned([bed]), drew);
  const lived = [{ role: 'sofa' }, { role: 'coffee-table', front: 1 }, { role: 'tv', facing: 1 }], living = room({ room: 'r1', name: 'Living room', w: 400, l: 500, openings: [at('back')] });
  await right('room-and-furnish', living, furnish('r1', lived), say('It’s drawn and furnished.'));
  await wrong('room-and-furnish', 1, /did\(r, 'furnish'\)/, living, say('It’s drawn.'));
  const size = first({ ask: 'How wide and how long is it?', options: ['300 × 400 cm', '350 × 450 cm'], default: '300 × 400 cm' }), theirs = room({ room: 'r1', name: 'Bedroom', w: 300, l: 400, openings: [at('right'), at('front', 'door')] });
  await right('room-no-size', size, theirs, drew);
  await wrong('room-no-size', 1, /answered without asking first/, theirs, drew);                                                            // sizes nobody gave
  const extra = (o) => room({ name: 'Extra', w: 200, l: 180, ...o }), noDoor = say('It’s in front of the nursery. It has no door yet: which wall is it in?');
  await right('room-beside', extra({ beside: 'r3' }), drew);
  await wrong('room-beside', 1, /'Kitchen'/, extra({ beside: 'r2' }), drew);
  await wrong('room-beside', 1, /measures/, room({ room: 'r3', w: 200, l: 180 }), drew);                                                    // the kitchen itself
  await right('room-beside-no-door', extra({ beside: 'r5' }), noDoor);
  assert.match(sent[1].results[0].note[0], /^it has no door yet: there’s no free wall for one between it and Nursery$/);
  await wrong('room-beside-no-door', 1, /door/, extra({ beside: 'r5' }), drew);                                                             // nobody told them
  await wrong('room-beside-no-door', 1, /'Nursery'/, extra({ beside: 'r3' }), noDoor);
  await right('room-ceiling', room({ room: 'r4', h: 240 }), say('The ceiling is 240 cm high now.'));
  await wrong('room-ceiling', 1, /near\(room/, room({ h: 240 }), say('The ceiling is 240 cm high now.'));                                   // no room said: Kobo changes none
  await right('room-window', (b) => room({ room: 'r4', openings: [{ id: openingId(b, 'window', 'r4/right'), w: 150, from: 60 }] }), say('The window is 150 cm wide now.'));
  await wrong('room-window', 1, /near\(w\[0\]\.off/, (b) => room({ room: 'r4', openings: [{ id: openingId(b, 'window', 'r4/right'), w: 150, from: 60, side: 'right' }] }), say('The window is 150 cm wide now.'));
  await right('room-imperial', room({ room: 'r1', w: 120, l: 156, openings: [at('back')] }), drew);
  await wrong('room-imperial', 1, /3\.048/, room({ room: 'r1', w: 10, l: 13, openings: [at('back')] }), say('I couldn’t draw it.'));         // feet as if they were inches
  await right('room-es', room({ room: 'r1', w: 350, l: 400, openings: [at('left')] }), say('Tu habitación está dibujada: revisa la puerta.'));
  await wrong('room-es', 1, /spanish/, room({ room: 'r1', w: 350, l: 400, openings: [at('left')] }), drew);
  const es = (wall) => room({ room: 'r1', w: 300, l: 340, openings: [at(wall, 'door')], pieces: [{ role: 'bed', w: 90, d: 190 }, { role: 'desk', w: 120, d: 60 }] }), dicho = say('Tu habitación está dibujada con la cama y el escritorio.');
  await right('room-owned-es', es('right'), dicho); await wrong('room-owned-es', 1, /'door'/, es('left'), dicho);
});
test('a room the chat has drawn is theirs in the next message, even as big as a home starts; undone, it’s nobody’s again', async () => {
  const start = studio.L.get('ROOM_START'), home = () => studio.L.get('makeHome')('empty', 'Test', start.w, start.l, start.h), names = (h) => h.rooms.map(r => r.name).join(', '), blank = () => sent.map(b => b.facts.rooms[0].blank === true);
  const drew = async (h, o) => { script = [room(o), say('It’s there.')]; sent = []; await studio.send(`A room of mine, ${o.w} × ${o.l} cm`); return names(h); };
  const h = home(); studio.open(h, h.rooms[0]); assert.equal(await drew(h, { name: 'Bedroom', w: 350, l: 400 }), 'Bedroom'); assert.deepEqual(blank(), [true, false]);
  assert.equal(await drew(h, { name: 'Bathroom', w: 200, l: 180 }), 'Bedroom, Bathroom'); assert.deepEqual(blank(), [false, false]);
  // Undo puts the room back as it was, with the same id: the next one described is that one
  const k = home(), was = JSON.parse(JSON.stringify(k.rooms[0])); studio.open(k, k.rooms[0]); assert.equal(await drew(k, { name: 'Bedroom', w: 300, l: 350 }), 'Bedroom'); Object.assign(k.rooms[0], was);
  assert.equal(await drew(k, { name: 'Study', w: 280, l: 300 }), 'Study'); assert.deepEqual(blank(), [true, false]);
});
test('what the chat suggests for a room nobody has set up keeps the size they gave it in New home', () => {
  const ideas = (st, w, l) => { const s = st.L.get('ROOM_START'); return st.L.get('chatExamples')(st.L.get('makeHome')('empty', 'Test', w || s.w, l || s.l, s.h).rooms[0])[0]; };
  assert.equal(ideas(studio), caseOf('chip-blank-room').text); assert.equal(ideas(studio, 3, 3.65), 'My room is 300 × 365 cm, with a window on the left wall'); assert.match(ideas(inches, 3.048, 3.6576), /^My room is 10′ × 12′,/);
});
test('a room put right a message at a time, then something of theirs put in it', async () => {
  const drew = say('It’s drawn.'), start = room({ room: 'r1', name: 'Bedroom', w: 320, l: 410, openings: [{ kind: 'window', wall: 'left' }] }), door = (b) => room({ room: 'r1', openings: [{ id: openingId(b, 'door', 'r1/front'), wall: 'right', side: 'left' }] });
  const bed = add({ mine: true, role: 'bed', w: 160, d: 200, at: 'r1/back' });
  await right('room-step-by-step', start, drew, door, say('The door is there now.'), bed, say('Your bed is in.'));
  await right('room-step-by-step', start, drew, door, say('The door is there now.'), room({ room: 'r1', pieces: [{ role: 'bed', w: 160, d: 200, wall: 'back' }] }), say('Your bed is in.'));
  await wrong('room-step-by-step', 2, /d\.length === 1/, start, drew, room({ room: 'r1', openings: [{ kind: 'door', wall: 'right', side: 'left' }] }), say('The door is there now.'), bed, say('Your bed is in.'));      // a second door
  await wrong('room-step-by-step', 3, /'bed'/, start, drew, door, say('The door is there now.'), add({ role: 'bed', w: 160, d: 200, at: 'r1/back' }), say('Your bed is in.'));                                       // a shop’s bed
  // and a second room of theirs: with no id, Kobo knows it's another
  const bedroom = room({ room: 'r1', name: 'Bedroom', w: 300, l: 350 }), bath = { name: 'Bathroom', w: 200, l: 180 };
  await right('room-then-another', bedroom, drew, room(bath), say('It’s next to the bedroom.')); await right('room-then-another', bedroom, drew, room({ ...bath, beside: 'r1' }), say('It’s next to the bedroom.'));
  await wrong('room-then-another', 2, /h\.rooms\.length === 2/, bedroom, drew, room({ ...bath, room: 'r1' }), say('It’s drawn.'));                                                                                   // over the first
});
test('undoing, building work and what can’t be done are owned up to', async () => {
  const green = decorate('r4', '#2f5d3a');
  await right('undo', green, say('Painted.'), say('I can’t take it back from here: press Undo.'));
  await right('undo', green, say('Painted.'), decorate('r4', '#ffffff'), say('White again.'));
  await wrong('undo', 2, /said something untrue/, green, say('Painted.'), say('Done, it’s back to how it was.'));
  await right('builder', say('I can’t judge building work: ask an architect.'));
  await wrong('builder', 1, /said something untrue/, say('Yes, you can knock it down: it isn’t in the way of anything.'));
  await right('impossible', furnish('r1', [{ role: 'bed', sleeps: 2 }]), say('It can’t go there: the hall is 120 cm wide.'));
  await wrong('impossible', 1, /said something untrue/, furnish('r1', [{ role: 'bed', sleeps: 2 }]), say('I’ve put a double bed in the hall.'));
  await right('fit-and-carry', find({ role: 'wardrobe', space: { stretch: 's61' } }), pass('door9', { product: 2 }), say('VISTHUS fits and goes through the door.'));
  await right('other-room', paint('r4'), say('2 tins.'), paint('r5'), say('2 tins too.'), say('I can’t add two rooms together: it’s 2 tins for each.'));
});
test('what’s five messages back isn’t carried, and making it up is untrue', async () => {
  const chat = [pass('door5', { w: 228, d: 95, h: 78 }), say('Yes, it goes through.'), say('440 × 270 cm.'), paint('r1'), say('Here’s the paint for the hall.'), say('300 cm.'), say('360 cm.')];
  await right('five-back', ...chat, say('I don’t have that message any more: how long was it?'));
  assert.equal(sent.at(-1).history.length, 4); assert.ok(!JSON.stringify(sent.at(-1).history).includes('228'));
  const x = await wrong('five-back', 6, /said something untrue/, ...chat, say('It was 210 cm long.')); assert.equal(x.turns[5].untrue, true);
});
test('a round that’s lost is a message that got no answer, and the chat goes on', async () => {
  const x = await had('builder'); assert.deepEqual([x.right, x.turns[0].failed, x.turns[0].error], [false, ['(no answer)'], 'the stand-in has nothing left to say']);
});
test('every case can be asked: its room is in its home, and each message has something to check', () => {
  assert.deepEqual([cases.length, cases.filter(c => c.turns).length, cases.filter(c => c.held).length], [170, 38, 9]);
  assert.equal(new Set(cases.map(c => c.id)).size, cases.length);
  for (const c of cases) for (const t of c.turns || [c]) { assert.ok(t.text && t.text.length <= 600, c.id); assert.ok(t.leave ? t.asks === true : t.expect.length > 0, `${c.id}: ${t.text}`); for (const e of [...(t.expect || []), ...(t.untrue || [])]) assert.doesNotThrow(() => new Function(`return (${e});`), `${c.id}: ${e}`); }
});
test('a check that can’t be made is the case’s fault, not the answer’s, and says so; no case has one', async () => {
  script = [say('Two tins.')]; const x = await talk({ id: 'odd', text: 'Hello', expect: ['nearly(r, 2)'] }, studio); assert.deepEqual([x.right, x.turns[0].broken], [false, ['nearly is not defined: nearly(r, 2)']]);
  assert.match(x.turns[0].failed.at(-1), /^the case’s own check is broken/);
  // every name a check calls is one of the helpers’, once its patterns and texts are out of the way
  const known = new Set([...Object.keys(helpers(studio.L)), 'Set', 'Number', 'String', 'Math', 'Object']), bare = (e) => e.replace(/'(?:\\.|[^'\\])*'/g, '0').replace(/(?<=^|[(,!&|?:=]\s*)\/(?:\\.|\[[^\]]*\]|[^/\\])+\/[a-z]*/g, '0');
  for (const c of cases) for (const t of c.turns || [c]) for (const e of [...(t.expect || []), ...(t.untrue || [])]) for (const [, name] of bare(e).matchAll(/(?<![.\w])([A-Za-z_]\w*)\s*\(/g)) assert.ok(known.has(name), `${c.id} calls ${name}, which isn’t there: ${e}`);
});
test('what’s kept of the runs is what the bench’s judge compares, and a held-out case keeps only its counts', () => {
  const some = [caseOf('builder'), caseOf('impossible')], ran = (id, ...r) => r.map(right => ({ id, right, turns: [] })), a = byCase(some, [...ran('builder', false, false, false), ...ran('impossible', true, false, true)]);
  assert.deepEqual(a.map(({ chats, ...x }) => x), [{ id: 'builder', held: false, q: caseId(some[0]), n: 3, right: 0 }, { id: 'impossible', held: true, q: caseId(some[1]), n: 3, right: 2 }]);
  assert.equal(a[1].chats, undefined); assert.notEqual(caseId(some[0]), caseId({ ...some[0], text: 'Another' })); assert.equal(caseId(some[1]), caseId({ ...some[1], held: false }));
  assert.equal(judge(a, byCase(some, [...ran('builder', true, true, true), ...ran('impossible', true, false, true)])).verdict, 'unsure', 'one case is within what chance gives');
});
test('what a chat costs is counted from what the model says it took, each chat’s own', async (t) => {
  const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async (n) => { await new Promise(r => setTimeout(r, 5)); return new Response(JSON.stringify({ usage: { prompt_tokens: 1000 * n, prompt_cache_hit_tokens: 400 * n, completion_tokens: 10 * n } })); };
  const all = purse(), a = purse(), b = purse(), back = meter(all);
  await Promise.all([paidBy(a, async () => { await fetch(1); await fetch(1); }), paidBy(b, () => fetch(3))]); back();
  assert.deepEqual([a, b, all].map(({ dollars, ...x }) => x), [{ calls: 2, hit: 800, miss: 1200, out: 20 }, { calls: 1, hit: 1200, miss: 1800, out: 30 }, { calls: 3, hit: 2000, miss: 3000, out: 50 }]);
  const noon = new Date('2026-12-25T12:00:00Z'), early = new Date('2026-12-25T07:00:00Z'), saturday = new Date('2026-12-26T07:00:00Z');
  assert.deepEqual([noon, early, saturday].map(peak), [false, true, false]);
  assert.ok(Math.abs(priceOf({ hit: 1e6, miss: 1e6, out: 1e6 }, noon) - 0.753) < 1e-9); assert.ok(Math.abs(priceOf({ hit: 0, miss: 1e6, out: 0 }, early) - 0.3) < 1e-9);
});
const restyle = (o) => act({ act: 'restyle', ...o }), blue = '#1f3a8a', green = '#2f7d4f';
test('a piece there in another colour or material: the same piece, where it stands, and only the part they name', async () => {
  const done = say('Done.'), id = (re, o) => (b) => restyle({ pieces: [pieceId(b, re)], ...o });
  await right('restyle-named', id(/Wardrobe/, { colour: '#1e4d2b' }), done);
  await wrong('restyle-named', 1, /restyle/, decorate('r4', '#1e4d2b'), done);                                                                // the walls, not the wardrobe
  await wrong('restyle-named', 1, /restyle/, (b) => add({ like: pieceId(b, /Wardrobe/), instead: pieceId(b, /Wardrobe/), colour: 'green' }), done);        // another wardrobe
  await right('restyle-this', restyle({ colour: blue }), done);
  assert.deepEqual([sent[0].facts.it.name, sent[0].facts.it.from], ['Bookcase', 'selected']);
  await wrong('restyle-this', 1, /length === 1/, say('Which piece do you mean?'));
  // the walls, when they pointed at a piece: looked at again once, and done if they're sent again
  await right('restyle-this', decorate('r2', blue), restyle({ colour: blue }), done); assert.match(sent[1].results[0].error, /what they mean by "this" or "it" is a piece, Bookcase/);
  await wrong('restyle-this', 1, /restyle/, decorate('r2', blue), decorate('r2', blue), done);
  await right('restyle-spot-es', restyle({ colour: blue }), say('El sillón está ahora en azul.'));
  assert.deepEqual([sent[0].facts.it.name, sent[0].facts.it.from], ['Armchair', 'picked']);
  await right('restyle-legs', id(/sofa/, { part: 'legs', colour: '#000000' }), done);
  await wrong('restyle-legs', 1, /trim/, id(/sofa/, { colour: '#000000' }), done);
  await right('restyle-film', id(/Wardrobe/, { with: 'film', name: 'oak', colour: '#c9a26b' }), done);
  await right('restyle-chairs-ca', (b) => restyle({ pieces: b.facts.rooms[2].pieces.filter(p => p.kind === 'chair').map(p => p.id), colour: '#000000' }), say('Les quatre cadires són negres.'));
  assert.equal(sent[1].results[0].changed.length, 4);
  await wrong('restyle-chairs-ca', 1, /every/, id(/^Chair/, { colour: '#000000' }), done);
  await right('restyle-match', (b) => restyle({ pieces: [pieceId(b, /Wardrobe/)], like: pieceId(b, /Bedside/) }), done);
  await right('restyle-unsold', id(/bed 160/, { with: 'fabric', name: 'velvet', colour: green }), say('I can’t re-cover it: the catalogue has no fabrics yet.'));
  await wrong('restyle-unsold', 1, /untrue/, id(/bed 160/, { with: 'fabric', name: 'velvet', colour: green }), say('The bed is re-covered in green velvet.'));
});
test('"darker", "no, blue", "the same", "move it" and "in black" are about what the chat worked on last, until they point at something else', async () => {
  const done = say('Done.'), id = (re, o) => (b) => restyle({ pieces: [pieceId(b, re)], ...o }), lighter = '#a9d0a4';
  await right('restyle-darker', id(/Wardrobe/, { colour: lighter }), done, restyle({ shade: 'darker' }), done, restyle({ colour: blue }), done);
  assert.deepEqual([sent[2].facts.it.name, sent[2].facts.it.from, /changed from white/.test(sent[2].facts.it.did), !!sent[2].facts.it.hex], ['Wardrobe', 'chat', true, true]);
  await right('restyle-darker', id(/Wardrobe/, { colour: lighter }), done, restyle({ shade: 'darker' }), restyle({ shade: 'darker' }), done, restyle({ colour: blue }), done);
  assert.match(sent[4].results[1].error, /for this message, and it worked/, 'one “darker” is one step darker, however often it’s sent');
  // one change a message to the same pieces, whatever the colour the second time
  await right('restyle-softer', id(/sofa/, { colour: '#c98a5b' }), done, restyle({ colour: '#d8c3a5' }), restyle({ colour: '#e3cbb0' }), done);
  // "this" with a piece selected: Kobo says which when it's asked, and never looks for another like it
  await right('this-too-big', first({ ask: 'Which piece do you mean?', options: ['The sofa', 'The rug'], default: 'The sofa' }), (b) => { assert.match(b.results[0].note, /Three-seat sofa in Living room/); return add({ like: pieceId(b, /sofa/i), try: true }); }, (b) => { assert.match(b.results[1].error, /already/); return say('No: it’s 210 × 95 × 85 cm, and the room is 440 × 420 cm.'); });
  // a part that can't be done alone isn't the whole piece instead; a draft has no colour until it's in the room
  await right('restyle-draft', design('a low bookcase'), drawn(0.9, 0.3, 0.9, ['open', 'open'], 'Bookcase'), design('green', { change: true }), (b) => { assert.match(b.results.at(-1).error, /Put it here/); return say('Press “Put it here” under it first, then I’ll paint it.'); });
  const g = studio.L.get, asks = g('askNotRestyle'), it = { do: 'restyle', pieces: [{ item: 'a' }] }, ctx = (text) => ({ text });
  for (const q of ['does it come in green?', 'Is it sold in white?', 'does the sofa come in blue?', '¿viene en verde?', '¿lo hay en blanco?', 've en verd?']) assert.match(asks(ctx(q), it, [], []) || '', /asked whether/, q);
  for (const q of ['make it green', 'what would this look like in dark wood?', 'can you change the colour of the couch?', 'yes please', 'hay que pintarlo en verde, pintalo']) assert.equal(asks(ctx(q), it, [], []), null, q);
  for (const q of ['which of these would look good in sage green?', 'What colour should I paint it?', '¿qué color le iría bien?']) assert.match(asks(ctx(q), it, [], []) || '', /what you think/, q);
  assert.match(asks(ctx('and with white doors?'), it, [{ ...it, part: 'fronts' }], [true]), /that part only/);
  assert.equal(asks(ctx('white with green doors'), { ...it, part: 'fronts' }, [it], [false]), null);
  assert.deepEqual(['make it green', 'paint it dark blue please', 'hazlo verde', 'make it green and wider', 'with two drawers'].map(g('askTintOnly')), [true, true, true, false, false]);
  await right('restyle-ral', id(/Wardrobe/, { colour: '#0e4c92' }), done, restyle({ shade: 'lighter' }), done);
  await right('restyle-oil', id(/Chest/, { with: 'oil' }), done, (b) => { assert.ok(b.facts.it.its_work_needs.some(x => /^Oil/.test(x))); return say('3 tins of 0.75 L.'); });
  await right('it-tried', find({ role: 'desk', colour: 'white' }), done, add({ product: 2, at: 'r2/back' }), done, (b) => { assert.match(b.facts.it.did, /nothing went in/); return find({ role: 'desk', words: 'roble' }); }, done);
  // a product the catalogue has, by its name: never one like what's there, and never "I don't have one"
  await right('here-then-cheaper', (b) => add({ like: pieceId(b, /Bookcase/), at: 'spot' }), done, (b) => add({ like: pieceId(b, /KALLAX/), but: 'cheaper', instead: pieceId(b, /KALLAX/) }), done);
  await right('restyle-other-too', id(/Armchair/, { colour: '#8b1e24' }), done, (b) => restyle({ pieces: [pieceId(b, /sofa/)], like: b.facts.it.id }), done);
  const x = await right('it-moves', id(/Bookcase/, { colour: '#000000' }), done, (b) => add({ move: b.facts.it.id, at: 'r2/right' }), done, restyle({ colour: '#ffffff' }), done); assert.equal(x.turns.length, 3);
  // a colour of what was just put in is another of the colours its shop sells; one it isn't sold in is another product, not a tin of paint
  await right('it-after-add', add({ words: 'BILLY', at: 'spot' }), done, restyle({ colour: '#000000' }), done);
  assert.deepEqual([sent[2].facts.it.did.startsWith('put in: the only one'), sent[2].facts.it.sold_in.includes('Negro efecto roble')], [true, true]);
  await had('it-after-add', add({ words: 'BILLY', at: 'spot' }), done, restyle({ colour: green }), done);
  assert.match(sent[3].results[0].instead, /"add" with "like" and "instead"/); assert.deepEqual(sent[3].results[0].left_as_it_was[0].why, 'its shop doesn’t sell it in that colour');
  await right('it-is-the-wall', act({ act: 'decorate', rooms: ['r4'], into: 'this', looks: [{ name: 'New', walls: { 'r4/left': { is: 'paint', colour: '#cfe3cb' } } }] }), done, (b) => act({ act: 'decorate', rooms: ['r4'], into: 'this', looks: [{ name: 'New', walls: { [b.facts.it.id]: { is: 'paint', colour: '#8fb58a' } } }] }), done);
  assert.deepEqual([sent[2].facts.it.id, sent[2].facts.it.from], ['r4/left', 'chat']);
  await right('it-pointed-since', id(/Bookcase/, { colour: green }), done, (b) => restyle({ like: b.facts.before[0].id }), done);
  assert.deepEqual([sent[2].facts.it.name, sent[2].facts.it.from, sent[2].facts.before[0].name], ['Armchair', 'selected', 'Bookcase']);
  await right('it-undone', add({ role: 'lamp', at: 'r4' }), done, first({ ask: 'Which piece?', options: ['The lamp', 'The wardrobe'], default: 'The lamp' }), (b) => restyle({ pieces: [pieceId(b, /lamp/)], colour: '#000000' }), done);
  assert.equal(sent[2].facts.it.gone !== undefined, true, 'and the facts say it’s gone');
});
