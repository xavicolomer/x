/* Kobo's bench: words or a picture go to the model, its design becomes an exploded view, and the result is scored against the right
   answer and judged by the owner, so a correction to the prompt or the code is kept only when it makes more of them right. README.md
   says how to work with it.
     node tests/bench/bench.mjs page                                   the page to judge them on, into private/site/
     node tests/bench/bench.mjs run [--note "what changed"] [--try name] [--grid] [--times 3] [--again] [--jobs 6] [--only id,id] [--fake 0.3]
     node tests/bench/bench.mjs run --set pieces [--show] ...           the other pieces and the napkin sketches (pieces.mjs), with a record of their own
     node tests/bench/bench.mjs add --id desk --said "..." [--picture file.jpg]
     node tests/bench/bench.mjs verdicts rows.json                     the page's verdicts: Good makes a right answer, Not right a new take
   The model is the dev server's (infra/dev/server.mjs, devLlm), from your shell: DEEPSEEK_API_KEY, or LLM_BASE_URL and LLM_MODEL.
   --try: a correction to what the model is asked, kept out of the live app's prompt until it's proven (tries.mjs).
   --grid: a measuring grid over every picture, to see whether the model reads sizes better with one (PNGs only: draw.mjs, withGrid).
   A question is asked until it has --times answers, and those it already got in exactly the same words count: a correction is asked only
   what it changes. --again: --times more of each, whatever they have.
   --show: beside the record, each answer laid over the picture it was asked with, into private/show/.
   --fake: a stand-in that gets that share of the pictures wrong, to try the bench itself; what it writes goes to private/fake/. */
import { createHash } from 'node:crypto';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { designPrompt, readDesign, namePrompt, nameShown } from '../../infra/lambda/design.mjs';
import { GRID_SAID, drawPng, linesOver, withGrid } from './draw.mjs';
import { closeness, frameSeen } from './close.mjs';
import { drawNapkin, linesOf } from './napkin.mjs';
import { PIECES, SKETCHED } from './pieces.mjs';
import { S, designOf, get, partFaults, pieceOf, product, rightAnswer, takeApart, withStructure } from './kobo.mjs';
import { frontOf, judge, score } from './score.mjs';
import { TRIES } from './tries.mjs';
import { meter, purse } from '../meter.mjs';

const here = fileURLToPath(new URL('./', import.meta.url)), at = (...p) => join(here, ...p), repo = (f) => join(here, '..', '..', f);
const read = (f, or) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : or), write = (f, o) => writeFileSync(f, JSON.stringify(o, null, 1) + '\n');
const lib = { ...Object.fromEntries(['solveRows', 'layCells', 'doorCells', 'doorLeaves'].map(k => [k, get(k)])), frame: frameSeen }, clean = (d) => JSON.parse(JSON.stringify(get('cleanDesign')(d)));
const hash = (v, n = 8) => createHash('sha1').update(typeof v === 'string' ? v : JSON.stringify(v)).digest('hex').slice(0, n), cm = (m) => Math.round(m * 1000) / 10;
export const takeId = (a) => hash(a.design || a.want);

/* The answers people judge: the public ones (answers.json) with the owner's own over them (private/answers.json: new pieces, new takes
   and the right answers their verdicts gave). One with a right answer (want) and no design is a piece nobody has asked the model yet. */
export function answers(dir = at('private')) {
  const mine = read(join(dir, 'answers.json'), { answers: [] }).answers, by = new Map(mine.map(a => [a.id, a]));
  const base = read(at('answers.json')).answers.map(a => ({ ...a, ...by.get(a.id) })), known = new Set(base.map(a => a.id));
  return [...base, ...mine.filter(a => !known.has(a.id))];
}
function keep(a, dir) {
  mkdirSync(dir, { recursive: true });
  const f = join(dir, 'answers.json'), all = read(f, { answers: [] }), i = all.answers.findIndex(x => x.id === a.id);
  if (i < 0) all.answers.push(a); else all.answers[i] = { ...all.answers[i], ...a };
  write(f, all);
}

/* What the words leave open (nothing about legs, or knobs, or how the drawers run), so no answer is marked down for its choice; a picture
   shows the base and the pulls, unless it's of something else (shows: `place`, where the piece goes; `example`, one to match). */
export const leftOpen = (a) => [['base', /\b(legs?|plinth|castors?|wheels?|floor|patas?|z[oó]calo|ruedas?|suelo)\b/i], ['pull', /\b(knobs?|handles?|push|pomos?|tirador(es)?|asas?|empujar?)\b/i], ['runners', /\b(soft|push|runners?|rollers?|gu[ií]as?|freno|empujar?)\b/i]]
  .filter(([k, said]) => !(a.picture && !a.shows && k !== 'runners') && !said.test([a.said, ...(a.asked || [])].join(' '))).map(([k]) => k);
/* What a picture can't tell: with no knob or handle to go by, a fixed front, or a drawer's that's nearly as high as it's wide, looks like
   a door. The words say which then. */
const unclear = (d, sketched = false) => (d.pull !== 'none' || !(sketched || !frontOf(d, lib).some(r => r.kind === 'closed' || (r.kind === 'drawer' && (r.y1 - r.y0) * d.size.h > 0.6 * (r.x1 - r.x0) * d.size.w))) ? ''
  : `. Its fronts, from the top and left to right: ${lib.layCells(lib.solveRows(d, 0.018)).sort((a, b) => b.y1 - a.y1 || a.x0 - b.x0).map(c => ({ door: c.fill === 'door' && lib.doorLeaves(d, c, 0.018).length > 1 ? 'a pair of doors' : 'a door', drawer: 'a drawer', open: 'an open space', closed: 'a fixed front' }[c.fill])).join(', ')}`);
/* Words that change what the picture shows (five of the drawn pieces asked a second time): the words win. what: the change to its right answer. */
const BUT = {
  'ikea-90392046': ['with knobs instead of the handles', (d) => ({ ...d, pull: 'knob' })],
  'ikea-00486327': ['on wheels', (d) => get('settleCastors')({ ...d, base: { type: 'castors', h: 0.06 } }, get('designCtx')(d))],
  'ikea-80437234': ['with five drawers of the same height instead of the doors', (d) => ({ ...d, rows: Array.from({ length: 5 }, () => ({ h: '1fr', fill: 'drawer' })) })],
  'ikea-30591299': ['straight on the floor, without the legs', (d) => ({ ...d, base: { type: 'none', h: 0 } })],
  'ikea-10234942': ['with a door instead of the drawer', (d) => ({ ...d, rows: d.rows.map(r => (r.fill === 'drawer' ? { h: r.h, fill: 'door' } : r)) })],
};
/* Words that leave the sizes out, or give one of the three (four of the drawn pieces asked again, and four of those held out): it has to
   ask before it draws, and gets the piece's own sizes for an answer. */
const UNSIZED = { 'ikea-80242627': 'Make this', 'ikea-90392046': 'Hazme este mueble', 'ikea-60483255': 'Make this, 105 cm wide', 'ikea-00486327': 'I’d like one like this for my bedroom' };
/* What a run asks: the answers above that have a right one, and a picture of each of IKEA's 50 structures, drawn by Kobo from its right
   answer (draw.mjs). A third of those are held out (held): scored, never looked at while making a correction, so the prompt isn't
   fitted to the pictures it's tested on. columns: the right answer has columns. asks: the size a
   person answers with when nobody has said it, so it has to ask first; `may`: it can go either way (a change to a piece); left out:
   every size is there, and asking is a step for nothing. */
export function cases(dir) {
  const all = answers(dir), by = new Map(all.map(a => [a.id, a])), hasColumns = (d) => d.rows.some(r => r.cells);
  const own = all.filter(a => a.want).map(a => ({ id: a.id, said: a.said, name: a.name, start: a.after ? by.get(a.after).design : null, picture: a.picture, want: rightAnswer(a.want, a.id), skip: leftOpen(a), held: false, asks: a.asks || (a.after ? 'may' : null) }));
  const drawn = Object.entries(read(repo('tools/ikea-structures.json')).products).map(([ref, make]) => {
    const p = withStructure(ref, make), id = ref.split(':').pop();
    const want = designOf(p); return { id, said: `Make this, ${cm(p.w)} × ${cm(p.d)} × ${cm(p.h)} cm${unclear(want)}`, start: null, draw: p, want, skip: ['runners'], held: parseInt(hash(id), 16) % 3 === 0 };
  });
  const but = drawn.filter(c => BUT[c.id]).map(c => ({ ...c, id: `${c.id}-but`, said: `${c.said}, but ${BUT[c.id][0]}`, want: rightAnswer(clean(BUT[c.id][1](c.want)), c.id), held: false, but: true }));
  const unsized = [...drawn.filter(c => UNSIZED[c.id]), ...drawn.filter(c => c.held && !hasColumns(c.want)).slice(0, 4)].map(c => { const { w, d, h } = c.want.size; return { ...c, id: `${c.id}-size`, said: (UNSIZED[c.id] || 'Make this') + unclear(c.want), asks: `${cm(w)} × ${cm(d)} × ${cm(h)} cm` }; });
  return [...own, ...drawn, ...but, ...unsized].map(c => ({ ...c, columns: hasColumns(c.want) }));
}
/* The other set (run --set pieces): each of PIECES asked three ways, in words, as Kobo's own drawing with only its sizes in words, and as
   a napkin sketch with its sizes written on it; and some of IKEA's pieces as sketches, where a plinth and the floor are the same line and
   fronts with nothing to open them by are only lines, so the words say what those are. A piece is held out in all three or in none. */
export function sketches(dir) {
  const out = [];
  for (const p of PIECES) {
    const want = rightAnswer(p.want, p.id), { w, d, h } = want.size, hung = want.base.type === 'wall', frame = want.frame, held = parseInt(hash(p.id), 16) % 3 === 0, skip = ['runners', ...(want.pull === 'none' ? ['pull'] : [])], columns = want.rows.some(r => r.cells);
    // what nobody could tell: from a drawing, legs that lean stand on the same bars whichever kind it is, and a sketch's tube is two lines
    const told = p.says || [], unsaid = frame ? [...(told.includes('type') ? [] : ['type']), ...(frame.tube === 'square' ? ['tube'] : [])] : [...(hung || p.id.startsWith('desk') ? [] : ['base']), 'up'], drawnSo = frame ? [...(frame.legs === 'straight' ? [] : ['type']), ...(frame.tube === 'rect' ? ['tube'] : [])] : ['up'];
    const base = { piece: p.id, start: null, want, whole: true, most: 3, held, columns, asks: null }, piece = pieceOf(want);
    out.push({ ...base, way: 'words', id: `${p.id}-words`, said: p.said, skip: [...skip, ...unsaid] },
      { ...base, way: 'drawing', id: `${p.id}-drawing`, said: `Make this, ${cm(w)} × ${cm(d)} × ${cm(h)} cm`, draw: piece, hung, skip: [...skip, ...drawnSo] },
      { ...base, way: 'napkin', id: `${p.id}-napkin`, said: 'Make this', draw: piece, napkin: { size: want.size, note: p.note || {}, up: hung ? want.base.h : null }, skip: [...skip, ...(frame ? [...new Set([...drawnSo, 'tube'])] : [])] });
  }
  const shop = cases(dir).filter(c => c.draw && !c.but && !/-size$/.test(c.id)), left = { ...SKETCHED };
  for (const c of shop.sort((a, b) => (hash(`${a.id} sketch`) < hash(`${b.id} sketch`) ? -1 : 1))) {
    const k = c.held ? 'held' : 'open'; if (left[k]-- <= 0) continue;
    out.push({ ...c, piece: c.id, way: 'napkin', id: `${c.id}-napkin`, said: `Make this${unclear(c.want, true)}`, asks: null, skip: [...c.skip, ...(['plinth', 'none'].includes(c.want.base.type) ? ['base'] : [])], napkin: { size: c.want.size, flat: left[k] % 3 === 0 } });
  }
  return out;
}
/* An answer laid over the picture it was asked with, in red; null for words alone, or when the answer can't be built. */
export function laidOver(c, design) {
  if (!c.draw) return null;
  try {
    const t = takeApart(c.draw), g = takeApart(pieceOf(clean(design)));
    if (c.napkin) return drawNapkin(t, { id: c.id, ...c.napkin, over: g });
    const how = c.hung ? { fill: 0.6 } : {}, { cam } = linesOf(t, 768, 768, how);
    return linesOver(drawPng(t, { hung: !!c.hung }), linesOf(g, 768, 768, { ...how, as: cam }).lines);
  } catch { return null; }
}
const mustAsk = (c) => (c.asks && c.asks !== 'may' ? c.asks : null);
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };
const pictureFile = (name, dir = at('private')) => [join(dir, 'pictures', name), at('private', 'pictures', name), at('pictures', name)].find(existsSync);
const drawn = new Map();
export function pictureOf(c, dir, grid = false) {
  if (!c.draw && !c.picture) return null;
  if (c.draw && !drawn.has(c.id)) drawn.set(c.id, c.napkin ? drawNapkin(takeApart(c.draw), { id: c.id, ...c.napkin }) : drawPng(takeApart(c.draw), { hung: !!c.hung }));
  const f = c.draw ? c.id + '.png' : pictureFile(c.picture, dir), type = f && TYPES[extname(f).toLowerCase()]; if (!f) throw new Error(`${c.id}: no picture ${c.picture}`);
  const file = c.draw ? drawn.get(c.id) : readFileSync(f); return `data:${type};base64,${(grid && type === 'image/png' ? withGrid(file) : file).toString('base64')}`;
}

/* One question asked as the app asks it: the same prompt, reader, checks and rounds (src/design.js, designAsk). When the model asks
   first (questions, kept with the take), a question about the size is answered with the piece's own (size), as someone who has measured
   it would, and any other with the model's own default, as someone pressing Draw it would. again: it asked once more after that. A call
   the network or the server lost is asked once more; lost twice, the take is lost, not wrong. */
const ABOUT_SIZE = /\b(sizes?|dimensions?|measure\w*|wide|width|deep|depth|high|height|tall|big|large|medidas?|tama[ñn]o|dimensiones|ancho|anchura|alto|altura|fondo|profund\w*|grande)\b/i;
const spent = { calls: 0, fixed: 0, fresh: 0, out: 0, blind: 0 };          // characters sent (the rules, the rest) and received, for the estimate; blind: pictures it says it didn't see
const used = purse();                                                        // what DeepSeek counted for this run's answers (meter.mjs)
/* What each question got back, word for word (by the id the app carries through its rounds), and the corrections being tried (tries.mjs). */
const heard = new Map(); let asks = 0;
const LATE = 90000;                                                          // an answer that never comes stopped a whole run (27 December 2026): lost after this long, and asked once more
const inTime = (llm) => (...a) => { let t; return Promise.race([llm(...a), new Promise((_, no) => { t = setTimeout(() => no(Object.assign(new Error('no answer in time'), { timeout: true })), LATE); })]).finally(() => clearTimeout(t)); };
export function connect(model, tries = []) {
  const llm = inTime(model);
  // what the picture shows, named first as the API does (nameShown), but with time to answer: here many are asked at once
  const quick = async (messages) => { const out = await llm(messages, { naming: true }); spent.calls++; spent.fixed += messages[0].content.length; spent.fresh += 4096; spent.out += String(out.text || '').length; return out; };
  S.cloud = { design: { ask: async (given) => {
    const { named } = await nameShown(quick, given), body = { ...given, named }, messages = tries.reduce((m, k) => TRIES[k](m, body), designPrompt(body)), user = messages[1].content, words = typeof user === 'string' ? user : user[0].text;
    let out;
    for (let go = 0; !out; go++) {
      try { out = await llm(messages, { body }); } catch (e) { if (go || !(e.timeout || e.status >= 429 || /fetch/.test(e.message))) throw e; await new Promise(r => setTimeout(r, 3000)); }
    }
    spent.calls++; spent.fixed += messages[0].content.length; spent.fresh += words.length + 4096 * (body.images || []).length; spent.out += String(out.text || '').length;
    if (heard.has(body.ask)) heard.get(body.ask).push(out.text);
    const d = readDesign(out.text); if ((body.images || []).length && d.seen === 0) spent.blind++;
    return { ...d, ...((body.images || []).length && body.mode === 'new' ? { named } : {}), model: out.model };
  } } };
}
/* What it says it sees in the picture, before its patch (design.mjs, LOOK_FIRST), and the sizes it was given (LOOK_SIZES). */
const sawIn = (text) => { try { const o = JSON.parse(String(text).slice(String(text).indexOf('{'), String(text).lastIndexOf('}') + 1)); return o.look && { ...o.look, ...(o.sizes ? { sizes: o.sizes } : {}) }; } catch { return null; } };
export async function ask(said, { start = null, image = null, most = 3, size = null } = {}) {
  const from = clean(start || designOf(product('basic:dresser'))), id = `bench-${++asks}`, opts = { trial: false, mode: start ? 'change' : 'new', images: image ? [image] : [], most, ask: id }; heard.set(id, []);
  let r = await get('designAsk')(said, from, opts); const questions = r.askFirst ? JSON.parse(JSON.stringify(r.questions)) : [];
  if (r.askFirst) r = await get('designAsk')(said, from, { ...opts, answers: questions.map(q => ({ ask: q.ask, answer: (size && ABOUT_SIZE.test(q.ask) ? size : q.default || q.options[0] || 'whatever you think best').slice(0, 120) })) });
  r = JSON.parse(JSON.stringify(r)); const first = heard.get(id).map(sawIn).find(Boolean); heard.delete(id);
  return { ...(r.named !== undefined ? { named: r.named } : {}), ...(first ? { look: first } : {}), questions, ...(r.askFirst ? { again: true } : {}), design: r.design, name: r.name, notes: r.assumptions, cant: r.unsupported, model: r.model, rounds: r.rounds, errors: r.checks.filter(c => c.level === 'error').map(c => c.code) };
}
/* A take scored: against its right answer, by Kobo's own checks, and by whether it asked when it had to and only then. A piece nobody
   could build is never right, but a check the right answer fails too doesn't count: a shop's drawers with a grip cut in them have no
   knobs, which Kobo refuses on a piece it cuts. Since 27 December 2026 Kobo gives such a piece knobs by itself (pullsRight, src/design.js),
   so there knobs and none are both right: marked wrong, 22 of the 77 questions could not be answered right by anyone. */
const errorsOf = (d) => get('designChecks')(d, get('designCtx')(d)).filter(c => c.level === 'error').map(c => c.code);
export function scored(c, t) {
  const given = !c.skip.includes('pull') && !c.want.frame && c.want.pull === 'none' && get('pullsRight')(clean(c.want), c.said).s.pull === t.design.pull;
  const s = score(clean(t.design), c.want, lib, { skip: given ? [...c.skip, 'pull'] : c.skip, whole: !!c.whole }), own = new Set(errorsOf(c.want)), broke = (t.errors || []).filter(e => !own.has(e)), q = t.questions || [];
  const asking = mustAsk(c) && !q.some(x => ABOUT_SIZE.test(x.ask)) ? 'Never asked for the size nobody had given' : t.again ? 'Asked again after its questions were answered' : !c.asks && q.length ? `Asked with nothing missing: “${q[0].ask}”` : null;
  return { ...s, ...(c.way ? { close: closeness(clean(t.design), c.want) } : {}), diffs: [...(asking ? [asking] : []), ...s.diffs], right: s.right && !broke.length && !asking, wrong: [...new Set([...(asking ? ['asking'] : []), ...s.facts.filter(f => !f.ok).map(f => f.what), ...(s.facts.every(f => f.ok) && !s.right ? ['heights'] : []), ...(broke.length ? ['checks'] : [])])] };
}

/* A stand-in for the model: the right answer for whatever picture and words it's given (or the picture alone, for a comment on what it
   made), once it has asked for a size nobody gave, spoiled for a share of them (rate) the way DeepSeek got the sketch wrong: nothing
   asked, legs that aren't there, rows all as high as each other, or an answer that isn't JSON. */
export function fakeLlm(cs, rate, dir, grid = false) {
  const by = new Map(cs.flatMap(c => { const p = pictureOf(c, dir, grid); return [[`${p}|${c.said}`, c], ...(p ? [[p, c]] : [])]; })), n = new Map();
  return async (messages, { body, naming }) => {
    if (naming) return { text: '{"shows":"piece"}', model: 'stand-in' };
    const image = (body.images || [])[0] || null, c = by.get(`${image}|${body.text.replace(`. ${GRID_SAID}`, '')}`) || by.get(image), i = n.get(c && c.id) || 0;
    if (!c || body.errors.length) return { text: '{"patch":[]}', model: 'stand-in' };
    const w = JSON.parse(JSON.stringify(c.want)), r = parseInt(hash(c.id + i), 16) / 0xffffffff;
    if (mustAsk(c) && !(body.answers || []).length && r >= rate) return { text: JSON.stringify({ patch: [], ask_first: true, questions: [{ ask: 'What size should it be?', options: ['80 × 40 × 80 cm', '100 × 45 × 90 cm'], default: '80 × 40 × 80 cm' }], seen: 1 }), model: 'stand-in' };
    n.set(c.id, i + 1);
    if (r < rate * 0.1) return { text: 'I think it is a chest.', model: 'stand-in' };
    if (r < rate * 0.6) w.base = w.base.type === 'none' ? { type: 'legs', h: 0.12 } : { type: 'none', h: 0 };
    else if (r < rate) w.rows = w.rows.slice(0, -1).concat(w.rows.length > 1 ? [] : [{ h: '1fr', fill: 'drawer' }, { h: '1fr', fill: 'drawer' }]);
    if (c.columns && !body.columns) return { text: JSON.stringify({ patch: [], unsupported: ['What stands side by side'], seen: 1 }), model: 'stand-in' };      // asked again, told how
    const rows = w.rows.map(({ id, ...x }) => x);
    return { text: JSON.stringify({ patch: ['size', 'base', 'pull', 'runners', 'hinges', ...(w.frame ? ['frame'] : [])].map(k => ({ op: 'replace', path: '/' + k, value: w[k] })).concat({ op: 'replace', path: '/rows', value: rows }), name: c.id, assumptions: ['A stand-in answered this'], seen: 1 }), model: 'stand-in' };
  };
}

/* What's put to the model for a question, with the corrections being tried: the messages of one of the app's rounds. */
/* What a picture may be named (design.mjs, readNamed): every kind once, so that a change to any kind's rules asks the pictures again. */
const NAMES = [{ frame: 'posts', legs: 'straight', boards: 3 }, { frame: 'ends', legs: 'x', boards: 1, open_top: true, diagonals: true, round: true, clothes_rail: true }, { hangs: true }, { knees: true }, { clothes_rail: true }];
const sent = (tries, c = { said: '(what the person wrote)', picture: true }, round = {}) => { const body = { text: c.said, spec: {}, mode: c.start ? 'change' : 'new', images: c.draw || c.picture ? ['(the picture)'] : [], ...round }; const all = [designPrompt(body), ...(body.mode === 'new' && body.images.length ? [namePrompt(body), ...NAMES.map(named => designPrompt({ ...body, named }))] : [])]; return all.flatMap(m => tries.reduce((n, k) => TRIES[k](n, body), m)); };
const source = (f) => readFileSync(repo(f), 'utf8').replace(/\r\n/g, '\n');                          // git may write the line endings either way
/* The words a question is asked in, as one number: every round the app could send (the first, the one with the answers to what was asked,
   one with a check that failed). An answer counts for every prompt that asks its question in the same words, so a correction is asked
   only what it changes, and a question it leaves alone can't be lost to chance. */
const ROUNDS = [{}, { answers: [{ ask: 'What size?', answer: '80 × 40 × 80 cm' }] }, { errors: ['(a check)'], images: [] }];
export const wording = (c, tries = [], grid = false) => hash([(c.columns ? [...ROUNDS, ...ROUNDS.map(r => ({ ...r, columns: true }))] : ROUNDS).map(r => sent(tries, c, r)), grid && !!(c.draw || c.picture)]);
/* How Kobo reads an answer and builds it, as one number: with another, the same words have to be asked again. */
export const reading = () => { const d = source('infra/lambda/design.mjs'); return hash([String(readDesign), ...[/^const PATHS = [\s\S]*?\];$/m, /^const clip = .*$/m].map(re => re.exec(d)[0]), source('src/design.js'), source('src/kits.js')]); };
const tally = (r) => { const n = r.takes.length; return { ...r, n, right: r.takes.filter(t => t.right).length, front: n ? Math.round(1000 * r.takes.reduce((a, t) => a + t.front, 0) / n) / 1000 : 0 }; };
/* The ledger's runs whose answers are still here. last: the last one that was kept, and rows: what it was asked, then or since. counted: for
   each question in a list, every answer to the same words (m) about the same picture and right answer (q), read the same way by the same
   model, whichever run it came from. */
function book(dir, ledger) {
  const lines = (existsSync(ledger) ? readFileSync(ledger, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)) : []).filter(l => existsSync(join(dir, 'runs', l.file))), of = new Map(lines.map(l => [l, read(join(dir, 'runs', l.file)).results]));
  const last = lines.filter(l => l.verdict === 'keep').pop() || null, since = last ? lines.slice(lines.indexOf(last)).filter(l => l === last || l.verdict === 'again') : [];
  const counted = (list, { reads, model }) => { const from = lines.filter(l => l.verdict !== 'void' && l.reads === reads && l.model === model).flatMap(l => of.get(l)).filter(r => r.takes); return list.map(r => tally({ ...r, takes: from.filter(x => x.id === r.id && x.q === r.q && x.m === r.m).flatMap(x => x.takes) })).filter(r => r.n); };
  return { lines, last, since, rows: [...new Map(since.flatMap(l => of.get(l)).map(({ takes, ...r }) => [r.id, r])).values()], counted };
}
/* Every case with its answers, asked for the ones it hasn't got, scored and set against the last thing that was kept. cs: the cases, all of
   them unless a test gives its own. again (--again): asks each of them times more, whatever it has. */
export async function run({ llm, cs: given = null, note = '', times = 3, jobs = 6, only = null, again = false, grid = false, tries = [], dir = at('private'), ledger = at('ledger.jsonl'), say = console.log } = {}) {
  const odd = tries.find(k => !TRIES[k]); if (odd) throw new Error(`No correction called ${odd} in tries.mjs (${Object.keys(TRIES).join(', ') || 'none now'})`);
  const { lines, last, rows, counted } = book(dir, ledger), reads = reading(), t0 = Date.now(), all = (given || cases(dir)).filter(c => !only || only.includes(c.id));
  const row = new Map(all.map(c => [c.id, { id: c.id, q: hash([c.said, c.want, c.skip, pictureOf(c, dir), ...(mustAsk(c) ? [c.asks] : [])]), m: wording(c, tries, grid), held: c.held, columns: c.columns }]));
  const code = hash([reads, ...[...row.values()].map(r => r.m)]);                                     // what this run tests, as one number: the words of all its questions, and how the answers are read
  const had = new Map(only || !last ? [] : counted([...row.values()], { reads, model: last.model }).map(r => [r.id, r])), due = (c) => (again ? times : Math.max(0, times - (had.has(c.id) ? had.get(c.id).n : 0)));
  const cs = all.filter(due), images = new Map(cs.map(c => [c.id, pictureOf(c, dir, grid)]));
  Object.assign(spent, { calls: 0, fixed: 0, fresh: 0, out: 0, blind: 0 }); Object.assign(used, purse()); connect(llm, tries);
  const queue = cs.flatMap(c => Array.from({ length: due(c) }, () => c)), takes = new Map(cs.map(c => [c.id, []])); let lost = 0, model = null;
  await Promise.all(Array.from({ length: Math.max(1, jobs) }, async () => {
    for (let c; (c = queue.shift());) {
      try { const image = images.get(c.id), t = await ask(grid && /^data:image\/png/.test(image || '') ? `${c.said}. ${GRID_SAID}` : c.said, { start: c.start, image, most: c.most || (c.draw ? 1 : 3), size: mustAsk(c) });      // a shop's piece is read, never cut: no rounds to make it buildable
         model = t.model || model; const { facts, ...s } = scored(c, t); takes.get(c.id).push({ ...t, ...s }); }
      catch (e) { if (e.timeout || e.status || /fetch/.test(e.message)) lost++; else takes.get(c.id).push({ front: 0, right: false, diffs: ['The answer could not be read'], wrong: ['unread'] }); }
    }
  }));
  const other = !!(last && model && model !== last.model); if (other && cs.length === all.length) had.clear();       // another model: what it was asked stands alone, if that was everything
  // results: what was asked now, and which words the others were asked in, whose answers are in the runs they came from; whole: both, with the answers
  const now = cs.map(c => tally({ ...row.get(c.id), takes: takes.get(c.id) })).filter(r => r.n), fresh = now.reduce((a, r) => a + r.n, 0), results = all.map(c => now.find(r => r.id === c.id) || (had.has(c.id) ? row.get(c.id) : null)).filter(Boolean);
  const whole = all.map(c => tally({ ...row.get(c.id), takes: [...(had.has(c.id) ? had.get(c.id).takes : []), ...(takes.get(c.id) || [])] })).filter(r => r.n), sum = (list, k) => list.reduce((a, r) => a + r[k], 0), why = {};
  const asked = sum(whole, 'n'), right = sum(whole, 'right'), held = whole.filter(r => r.held);
  for (const r of whole) if (!r.held) for (const t of r.takes) for (const w of t.wrong) why[w] = (why[w] || 0) + 1;
  // DeepSeek's prices off peak on 25 December 2026, per million tokens, at about four characters each: 0.003 the rules it has seen before, 0.15 the rest, 0.6 what it writes
  const dollars = (spent.fixed * 0.003 + spent.fresh * 0.15 + spent.out * 0.6) / 4e6, out = { at: new Date().toISOString(), note, model: model || (last && last.model), times, grid, tries, sent: sent(tries)[1].content[0].text, results };
  say(`${right} of ${asked} answers right (${all.length} cases)${fresh < asked ? `; ${asked - fresh} of them given before, to the same words` : ''}`);
  if (fresh) say(`  asked ${fresh} times now, in ${Math.round((Date.now() - t0) / 1000)} s and ${spent.calls} calls, ${used.out ? `$${used.dollars.toFixed(3)} by DeepSeek's own count (${used.hit} tokens it had seen, ${used.miss} new, ${used.out} written)` : `about $${dollars.toFixed(2)} off peak`}${lost ? `; ${lost} lost to the network` : ''}${spent.blind ? `; ${spent.blind} say they saw no picture` : ''}`);
  say(`  held out: ${sum(held, 'right')} of ${sum(held, 'n')}; why not, in the others: ` + (Object.entries(why).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', ') || 'nothing'));
  // the held-out ones too, as counts: whether it asks when it has to, and only then
  const by = new Map(whole.map(r => [r.id, r.takes])), takesOf = (f) => all.filter(f).flatMap(c => by.get(c.id) || []), must = takesOf(mustAsk), needless = takesOf(c => !c.asks);
  say(`  asked for the size nobody had given: ${must.filter(t => (t.questions || []).some(q => ABOUT_SIZE.test(q.ask))).length} of ${must.length}; asked with nothing missing: ${needless.filter(t => (t.questions || []).length).length} of ${needless.length}`);
  if (all.some(c => c.way)) for (const l of byWay(all, by)) say(l);
  if (only || !asked || (!fresh && lines.some(l => l.code === code))) return { ...out, results: whole, right, asked, fresh, why };        // some of them, or nothing that isn't in the ledger already
  const file = `${out.at.replace(/[:.]/g, '-')}.json`, was = new Map(rows.map(r => [r.id, r])), alike = last && last.reads === reads && last.model === out.model && whole.every(r => !was.has(r.id) || was.get(r.id).m === r.m);
  const v = !last ? { verdict: 'keep', why: 'the first run, to compare the next ones with', won: [], lost: [] }
    : other && had.size ? { verdict: 'void', why: `another model answered than the one whose answers it keeps (${last.model}): ask it everything, with --again`, won: [], lost: [] }
      : alike ? { verdict: 'again', why: 'the same words as the last kept, so these answers count with its own', won: [], lost: [] } : judge(counted(rows, last), whole);
  const can = sum(whole, 'n');
  mkdirSync(join(dir, 'runs'), { recursive: true }); write(join(dir, 'runs', file), out);
  appendFileSync(ledger, JSON.stringify({ at: out.at, note, model: out.model, code, reads, ...(grid ? { grid } : {}), ...(tries.length ? { tries } : {}), ...(used.out ? { dollars: Math.round(used.dollars * 1000) / 1000 } : {}), right, can, asked, fresh, held: [sum(held, 'right'), sum(held, 'n')], verdict: v.verdict, why: v.why, file }) + '\n');
  say(`${{ keep: 'Keep it', back: 'Put it back', unsure: 'Not yet', again: 'More answers', void: 'Not counted' }[v.verdict]}: ${v.why}${v.won.length ? `; now right: ${v.won.join(', ')}` : ''}`);
  return { ...out, results: whole, right, asked, fresh, why, verdict: v };
}

/* The other set's sums, a line for each way of asking and each kind of piece: how many are right, and how close they all are, right or
   not (close.mjs). The held-out ones are in the sums, never named. */
export function byWay(all, by) {
  const pc = (v) => `${Math.round(v * 100)}%`, mean = (v) => v.reduce((n, x) => n + x, 0) / Math.max(1, v.length), kind = (c) => (c.want.frame ? 'metal frames' : /^ikea|^\d/.test(c.piece) ? 'cabinets' : 'desks, wall pieces and the wardrobe'), groups = new Map();
  for (const c of all) for (const k of [`${c.way}, all`, `${c.way}, ${kind(c)}`]) groups.set(k, [...(groups.get(k) || []), ...(by.get(c.id) || [])]);
  return [...groups].filter(([, t]) => t.length).sort().map(([k, t]) => {
    const got = t.map(x => x.close).filter(Boolean), lean = got.map(x => x.lean).filter(x => x !== null);
    return `  ${k}: ${t.filter(x => x.right).length} of ${t.length} right (${pc(t.filter(x => x.right).length / t.length)}); ${pc(mean(got.map(x => x.lines)))} of the lines in their place, ${mean(got.map(x => x.off)).toFixed(1)} cm off on average; a side is ${mean(got.flatMap(x => Object.values(x.size))).toFixed(1)} cm out${lean.length ? `, a leg ${mean(lean).toFixed(1)}°` : ''}${got.length < t.length ? `; ${t.length - got.length} can’t be built` : ''}`;
  });
}

/* A new piece, from words and maybe a picture (kept in private/pictures/, never in the repo). */
export async function add({ llm, id, said, picture = null, dir = at('private') }) {
  if (!/^[a-z0-9-]{2,40}$/.test(id || '') || !said) throw new Error('add needs --id (a-z, 0-9 and dashes) and --said');
  if (answers(dir).some(a => a.id === id)) throw new Error(`${id} is there already`);
  let name = null;
  if (picture) { if (!TYPES[extname(picture).toLowerCase()]) throw new Error('a picture is a PNG, JPEG or WebP'); name = id + extname(picture).toLowerCase(); mkdirSync(join(dir, 'pictures'), { recursive: true }); copyFileSync(picture, join(dir, 'pictures', name)); }
  connect(llm);
  const { rounds, ...t } = await ask(said, { image: pictureOf({ id, picture: name }, dir) }), a = { id, said, ...(name ? { picture: name } : {}), at: new Date().toISOString().slice(0, 10), ...t };
  keep(a, dir); return a;
}
/* The page's verdicts, as its database keeps them: [{ id: "<answer>-<take>", data: { verdict: 'good' | 'wrong', comment } }]. Good: that design
   is the answer's right one from now on, and every run is held to it. Not right, with what should change: the model is asked to change
   its own answer, with the picture it had, and the page shows the new take. A verdict on an older take is passed over. */
export async function verdicts({ llm, rows, dir = at('private'), say = console.log }) {
  const all = answers(dir), done = { good: [], fixed: [], left: [], look: [] };
  if (llm) connect(llm);
  for (const { id, data } of rows) {
    const a = all.find(x => id === `${x.id}-${takeId(x)}`);
    // a piece whose right answer is known: the owner's word against the bench's, for whoever corrects it to look at
    if (/^(run|ikea)-/.test(id) || (a && !a.design)) { done.look.push(`${id}: ${data.verdict === 'good' ? 'good' : `not right${data.comment ? `, "${data.comment}"` : ''}`}`); continue; }
    if (!a) { done.left.push(`${id}: not the take it shows now`); continue; }
    if (data.verdict === 'good') { keep({ ...a, want: a.design }, dir); done.good.push(a.id); continue; }
    if (!String(data.comment || '').trim()) { done.left.push(`${a.id}: no word on what should change`); continue; }
    if (!llm) { done.left.push(`${a.id}: needs a model`); continue; }
    const { rounds, ...t } = await ask(String(data.comment).slice(0, 600), { start: a.design, image: pictureOf(a, dir) });
    keep({ ...a, ...t, name: t.name || a.name, at: new Date().toISOString().slice(0, 10), asked: [...(a.asked || []), String(data.comment).slice(0, 600)] }, dir); done.fixed.push(a.id);
  }
  say(`${done.good.length} right answers kept, ${done.fixed.length} corrected${done.left.length ? `; left: ${done.left.join('; ')}` : ''}${done.look.length ? `; to look at: ${done.look.join('; ')}` : ''}`);
  return done;
}

/* The page's files: index.html and the two modules it shares with Node (fixings.js, section.js), data/index.json (the lists, and a small
   front of each) and data/<id>.json (a piece taken apart). */
export function page({ dir = at('private'), out = join(dir, 'site'), ledger = at('ledger.jsonl'), say = console.log } = {}) {
  rmSync(out, { recursive: true, force: true }); mkdirSync(join(out, 'data'), { recursive: true }); mkdirSync(join(out, 'pictures'));
  const cs = new Map(cases(dir).map(c => [c.id, c])), all = answers(dir), faults = [], round = (r) => [r.kind, ...['x0', 'x1', 'y0', 'y1'].map(k => Math.round(r[k] * 1000) / 1000)];
  const put = (id, p, design) => { const t = takeApart(p); for (const f of [...partFaults(t), ...partFaults(t, 1)]) faults.push(`${id}: ${f}`); writeFileSync(join(out, 'data', `${id}.json`), JSON.stringify(t)); return { front: frontOf(design, lib).map(round), base: design.base.type, size: [p.w, p.d, p.h].map(cm), cut: true }; };
  const told = (t) => [...(t.questions || []).map(q => `It asked first: ${q.ask}${q.options.length ? ` (${q.options.join('; ')})` : ''}`), ...(t.notes || [])];
  const shot = (a) => { if (a.picture) copyFileSync(pictureFile(a.picture, dir), join(out, 'pictures', a.picture)); return a.picture || null; };
  const judged = all.filter(a => a.design).map(a => {
    const c = cs.get(a.id), s = c ? scored(c, a) : null, d = clean(a.design);
    return { id: a.id, take: takeId(a), said: a.said, asked: a.asked || [], after: a.after || null, picture: shot(a), at: a.at, notes: told(a), cant: a.cant || [], score: s && { front: s.front, right: s.right, diffs: s.diffs }, ...put(a.id, pieceOf(a.design), d) };
  });
  // and what the prompt that's kept still gets wrong, over all its runs: its newest wrong answer to each question, with the picture it was
  // shown. Not the held-out ones: only how many those are
  const { last: kept, since, rows, counted } = book(dir, ledger);
  for (const r of kept ? counted(rows, kept) : []) {
    const c = cs.get(r.id), t = r.takes.filter(t => !t.right && t.design).pop(), shown = c && (c.draw || c.picture) && pictureOf(c, dir, kept.grid);
    if (r.held || !c || !t) continue;
    if (shown) writeFileSync(join(out, 'pictures', `run-${r.id}.png`), Buffer.from(shown.split(',')[1], 'base64'));
    judged.push({ id: 'run-' + r.id, take: takeId(t), said: c.said, asked: [], after: null, picture: shown ? `run-${r.id}.png` : null, at: since.at(-1).at.slice(0, 10), notes: told(t), cant: t.cant, score: { front: t.front, right: false, diffs: t.diffs }, times: [r.right, r.n], ...put('run-' + r.id, pieceOf(t.design), clean(t.design)) });
  }
  const right = Object.entries(read(repo('tools/ikea-structures.json')).products).map(([ref, make]) => { const p = withStructure(ref, make), id = ref.split(':').pop(); return { id, take: takeId({ design: designOf(p) }), name: product(ref).name, url: product(ref).url, ...put(id, p, designOf(p)) }; });
  // and the ones made by hand, for what neither has: each says why it's here
  right.unshift(...all.filter(a => !a.design).map(a => ({ id: a.id, take: takeId(a), name: a.name, said: a.said, url: null, why: a.why || null, picture: shot(a), ...put(a.id, pieceOf(cs.get(a.id).want), cs.get(a.id).want) })));
  const called = (why) => why.replace(/(ikea-s?\d+)(-but|-size)?/g, (m, id) => ((right.find(r => r.id === id) || {}).name || m).split(' ')[0]);
  const runs = existsSync(ledger) ? readFileSync(ledger, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)).map(({ file, code, reads, grid, tries, dollars, held, ...l }) => ({ ...l, why: called(l.why) })) : [];
  writeFileSync(join(out, 'data', 'index.json'), JSON.stringify({ judged, right, runs, columns: [...cs.values()].filter(c => c.columns).length })); copyFileSync(at('page', 'index.html'), join(out, 'index.html'));
  for (const f of ['fixings', 'section']) writeFileSync(join(out, `${f}.js`), readFileSync(at(`${f}.mjs`), 'utf8').replace("'./fixings.mjs'", "'./fixings.js'"));
  say(`${judged.length} answers and ${right.length} right answers in ${out}${faults.length ? `; ${faults.length} faults in how they're built:\n  ${faults.slice(0, 10).join('\n  ')}` : ', none with a board in the wrong place'}`);
  return { judged, right, faults };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [cmd, file] = process.argv.slice(2), arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, fake = arg('--fake', null), grid = process.argv.includes('--grid');
  const dir = fake === null ? at('private') : at('private', 'fake'), ledger = fake === null ? at('ledger.jsonl') : join(dir, 'ledger.jsonl');
  mkdirSync(dir, { recursive: true });
  const model = async (must = true) => { const llm = fake !== null ? fakeLlm(cases(dir), Number(fake), dir, grid) : (await import('../../infra/dev/server.mjs')).devLlm(); if (!llm && must) throw new Error('No model: set DEEPSEEK_API_KEY in this shell (infra/README.md, "Develop without AWS")'); if (llm && fake === null) meter(used); return llm; };
  try {
    if (cmd === 'page') page({ dir, ledger });
    else if (cmd === 'run' && arg('--set', '') === 'pieces') {
      const cs = sketches(dir), one = (k) => (arg(k, '') ? arg(k).split(',') : null), llm = fake !== null ? fakeLlm(cs, Number(fake), dir, grid) : await model();
      const r = await run({ llm, cs, note: arg('--note', ''), times: Number(arg('--times', 2)), jobs: Number(arg('--jobs', 8)), only: one('--only'), again: process.argv.includes('--again'), tries: one('--try') || [], dir, ledger: fake === null ? at('ledger-pieces.jsonl') : join(dir, 'ledger-pieces.jsonl') });
      if (arg('--out', '')) write(arg('--out'), r.results);
      if (process.argv.includes('--show')) { const to = join(dir, 'show'); mkdirSync(to, { recursive: true }); for (const x of r.results) { const c = cs.find(q => q.id === x.id), t = x.takes.at(-1), png = !c.held && t.design ? laidOver(c, t.design) : null; if (png) writeFileSync(join(to, `${c.id}.png`), png); } }
    }
    else if (cmd === 'run') await run({ llm: await model(), note: arg('--note', ''), times: Number(arg('--times', 3)), jobs: Number(arg('--jobs', 6)), only: arg('--only', '') ? arg('--only').split(',') : null, again: process.argv.includes('--again'), grid, tries: arg('--try', '') ? arg('--try').split(',') : [], dir, ledger });
    else if (cmd === 'add') { const a = await add({ llm: await model(), id: arg('--id'), said: arg('--said'), picture: arg('--picture', null), dir }); console.log(`${a.id}: ${a.name || 'a piece'}, ${a.design.rows.map(r => r.fill).join(', ')}`); }
    else if (cmd === 'verdicts') await verdicts({ llm: await model(false), rows: read(file), dir });
    else console.log(readFileSync(at('bench.mjs'), 'utf8').split('\n').slice(3, 7).join('\n'));
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
