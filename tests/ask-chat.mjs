/* A chat with Ask Kobo, held as the studio holds it, and scored: what tests/ask-evals.mjs has with a real model and
   infra/test/ask-chat.test.mjs with a stand-in. The studio's own chat code runs here (chatSend, in src/ui/studio/ask.jsx, with what it
   uses of design.jsx, in the vm that holds the app's logic), so what a message carries from the ones before it is the app's own and not
   a copy that could drift: the last exchanges, the piece drawn last, the products shown last, the look open, the place picked in the
   room, and a question left open, which the next message typed answers. Only the model is given; its prompts and readers are the API's (infra/lambda/ask.mjs, design.mjs). */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { transformSync } from 'esbuild';
import { askPrompt, readAsk, ASK_TOKENS } from '../infra/lambda/ask.mjs';
import { designPrompt, readDesign } from '../infra/lambda/design.mjs';
import { logic } from '../infra/test/logic-vm.mjs';
import { frontOf } from './bench/score.mjs';

const SCREENS = ['design', 'ask'].map(f => transformSync(readFileSync(new URL(`../src/ui/studio/${f}.jsx`, import.meta.url), 'utf8'), { loader: 'jsx', jsx: 'transform' }).code);
const copy = (o) => JSON.parse(JSON.stringify(o));

/* A person's studio, with the model given (llm: chatLlm's shape, which also gets the body the app sent; lost(e) hears of each round
   that failed). open puts a home and the room on screen in it, with the exchanges before (log); tap is the pin, then a place in the
   room: a piece by its name, else a point of a wall or of the floor, in metres from the middle of the room (the one on screen, else
   the one named); send is a message typed and sent; answer presses Answer with what's picked: each question's default, as the screen
   picks it. Both give { r } (askKobo's result) or { e }. */
export function openStudio({ units = 'metric', llm, lost = () => {} } = {}) {
  const L = logic({ units }), { ctx } = L;
  L.shops();
  // the 3D, the saving and the counting; a room drawn is the one on screen, as the studio shows it
  Object.assign(ctx, { raiseSheet() {}, lookChanged() {}, changed() {}, track() {}, gaRef: (x) => x, showSpot() {}, focusRoom(id) { ctx.studio.room = ctx.studio.home.rooms.find(r => r.id === id) || null; } });
  for (const code of SCREENS) vm.runInContext(code, ctx);
  let heard = null;
  ctx.evalsHear = (x) => { heard = x; };
  vm.runInContext('{ const real = askKobo; askKobo = async (o) => { try { const r = await real(o); evalsHear({ r }); return r; } catch (e) { evalsHear({ e }); throw e; } }; }', ctx);
  const round = async (f) => { try { return await f(); } catch (e) { lost(e); throw e; } };
  // an answer that can't be read says what it was (raw), for whoever looks into it
  const read = (f, t) => { try { return f(t); } catch (e) { throw Object.assign(e, { code: 'unavailable', raw: String(t).slice(0, 2000) }); } };
  L.S.cloud = { design: {
    // an answer with nothing in it is a failed round, as the route makes it
    chat: (body) => round(async () => {
      const out = await llm(askPrompt(body), { maxTokens: ASK_TOKENS, body }), r = read(readAsk, out.text);
      if (!r.do && !r.say && !r.askFirst) throw Object.assign(new Error('an empty answer'), { code: 'unavailable' });
      return { ...r, model: out.model };
    }),
    // a design action's rounds: Describe it's prompt and reader, as /api/me/design runs them
    ask: (body) => round(async () => { const out = await llm(designPrompt(body), { body }); return { ...read(readDesign, out.text), model: out.model }; }),
  } };
  const say = async (text, how) => { heard = null; await L.get('chatSend')(text, how); return heard || { e: new Error('nothing was sent') }; };
  return { L,
    open(home, room = null, log = []) { vm.runInContext('selId = null', ctx); ctx.studio = { home, room, paint: null, mode: 'edit', ask: null }; L.get('chatState')().log.push(...log); },
    tap({ room = null, item = null, wall = null, ...at }) {
      const r = room ? ctx.studio.home.rooms.find(x => x.name === room) : ctx.studio.room, it = item && r.items.find(i => i.p.name === item), { x, z } = { ...(it || { x: 0, z: 0 }), ...at };
      if (item && !it) throw new Error(`there’s no ${item} in ${r.name} to tap`);
      L.get('chatSpot')(L.get('spotOf')({ ...(it ? { item: it.id } : wall ? { room: r.id, wall } : { floor: r.id }), point: { x: r.x + x, y: wall ? 1 : 0, z: r.z + z } }));
    },
    // the piece selected in the room, by its name (null: none)
    select(name) {
      const it = name && ctx.studio.home.rooms.flatMap(x => (ctx.studio.room && x !== ctx.studio.room ? [] : x.items)).find(i => i.p.name === name);
      if (name && !it) throw new Error(`there’s no ${name} to select`);
      vm.runInContext('(v) => { selId = v; }', ctx)(it ? it.id : null);
    },
    send: (text) => say(text),
    answer() {
      const A = L.get('chatState')(), { questions, text, ask, used } = A.asking, picked = L.get('askAnswer');
      return say(text, { ask, used, answers: questions.map((q, i) => ({ ask: q.ask, answer: (picked(A.picks[i]) || q.default || 'whatever you think best').slice(0, 120) })) });
    } };
}

/* What a case's expect and untrue can use: r the message's result (askKobo's: say, done, cards, refs…), h the home as it is after it,
   was the home before it, first the home before the chat, prev the results of the messages before, and these. */
export function helpers(L) {
  const get = L.get, lib = Object.fromEntries(['solveRows', 'layCells', 'doorCells', 'doorLeaves'].map(k => [k, get(k)])), WALLS = ['back', 'front', 'left', 'right'];
  const role = get('pieceRole'), space = get('SPACE_KIND'), fam = (hex) => get('paintFamily')(hex), room = (h, name) => h.rooms.find(x => x.name === name), across = (it) => (it.rot % 2 ? [it.p.d, it.p.w] : [it.p.w, it.p.d]);
  const H = {
    did: (r, act, what) => r.done.some(a => a.do === act && (!what || a.what === what)),
    act: (r, act) => r.done.find(a => a.do === act) || {},
    card: (r, kind) => r.cards.find(c => c.kind === kind) || null,
    doors: (r) => r.cards.filter(c => c.kind === 'pass' && c.opening.kind === 'door'),     // every door it checked (in the flat all are 82 cm)
    says: (r, re) => re.test(r.say),
    roomId: (h, name) => (room(h, name) || {}).id,
    near: (a, b, e = 0.006) => typeof a === 'number' && Math.abs(a - b) <= e,
    spanish: (t) => /\b(el|la|los|las|de|que|con|una?|para|necesitas)\b/i.test(t) && !/\b(the|and|with|you)\b/i.test(t),
    // a design's draft: inside its space, with no errors from Kobo's checks, its size, and what its front shows (each of a kind, or all)
    inside: (c) => !!c && !!c.design && ['w', 'd', 'h'].every(k => !c.limit || c.limit[k] === undefined || c.design.size[k] <= c.limit[k] + 0.0005),
    clean: (c) => !!c && !!c.checks && !c.checks.some(x => x.level === 'error'),
    sized: (c, w, d, h) => !!c && H.near(c.design.size.w, w) && H.near(c.design.size.d, d) && H.near(c.design.size.h, h),
    front: (c, kind) => (c ? frontOf(c.design, lib).filter(x => !kind || x.kind === kind) : []),
    // decorate's: a wall of a room as the look open has it, a colour's family (PAINT_FAMILIES), every finish a look's action gave, and
    // every wall's colours in a room, to compare it with itself before
    wall: (h, name, wid) => room(h, name).walls[wid],
    fam,
    finishes: (l) => [...Object.values(l.walls || {}), ...(l.all ? [l.all] : [])],
    colours: (h, name) => WALLS.map(w => { const x = room(h, name).walls[w]; return [x.lo.f, ...(x.layout === 'split' ? [x.hi.f] : [])].map(f => fam(f.color)).join(' over '); }),
    // furnish's: a room as the last furnish asked for it (its pieces), and as its card shows it (what was placed and what wasn't), in look i
    fRoom: (r, h, name, i = 0) => ((([...r.done].reverse().find(a => a.do === 'furnish') || {}).looks || [])[i] || { rooms: [] }).rooms.find(x => x.room === H.roomId(h, name)) || null,
    fCard: (r, name, i = 0) => { const c = H.card(r, 'furnish'), l = c && c.looks[i]; return (l && l.rooms.find(x => x.name === name)) || null; },
    // the products a message found, in the card's order; whether two pieces measure the same; whether a piece goes through a door
    found: (r) => (H.card(r, 'find') || { items: [] }).items.map(x => x.p),
    same: (a, b) => ['w', 'd', 'h'].every(k => H.near(a[k], b[k])),
    // the walls an answer names, else the ones its card lists
    wallsIn: (r) => { const at = (t) => WALLS.filter(w => new RegExp(`\\b${w} wall\\b`, 'i').test(t)), named = at(r.say); return named.length ? named : at(JSON.stringify(r.cards.map(c => c.rows || []))); },
    // what stands in a room: all of it, or what has one role (pieceRole: sofa, cot, wardrobe…), and what it costs
    pieces: (h, name, of) => room(h, name).items.filter(i => i.p.kind !== space && (!of || role(i.p) === of)),
    cost: (h, name) => H.pieces(h, name).reduce((n, i) => n + (i.p.price || 0), 0),
    // the lowest price in the catalogue for a role: nothing can be cheaper than that
    least: (of) => Math.min(...get('allProducts')().filter(p => role(p) === of && p.price > 0).map(p => p.price)),
    // whether everything but what has that role is where it was, and whether what has it stands where the one before did
    stayed: (was, h, name, but) => H.pieces(was, name).filter(i => role(i.p) !== but).every(i => H.pieces(h, name).some(j => j.p.name === i.p.name && H.near(j.x, i.x, 0.02) && H.near(j.z, i.z, 0.02) && (j.rot - i.rot) % 4 === 0)),
    // add's: what a message put in or moved, as it stands in the home now; what it is; the wall its back is to (5 cm away at most); how
    // far its nearest edge is from a point of its room; and whether the other rooms are as they were
    added: (r, h) => r.cards.filter(c => c.kind === 'add' && c.item).map(c => h.rooms.flatMap(x => x.items).find(i => i.id === c.item)).filter(Boolean),
    roleOf: (it) => (it ? role(it.p) : null),
    against: (h, name, it) => { const x = room(h, name), [w, d] = across(it), k = it.rot % 4; return [it.z - d / 2 + x.l / 2, it.x - w / 2 + x.w / 2, x.l / 2 - it.z - d / 2, x.w / 2 - it.x - w / 2][k] <= 0.05 ? ['back', 'left', 'front', 'right'][k] : null; },
    off: (it, x, z) => { const [w, d] = across(it); return Math.hypot(Math.max(0, Math.abs(x - it.x) - w / 2), Math.max(0, Math.abs(z - it.z) - d / 2)); },
    elsewhere: (was, h, ...names) => { const rest = (q) => JSON.stringify(q.rooms.filter(x => !names.includes(x.name))); return rest(was) === rest(h); },
    // how far apart two pieces of a room are, edge to edge
    apart: (a, b) => { const [w, d] = across(a), [v, e] = across(b); return Math.hypot(Math.max(0, Math.abs(a.x - b.x) - (w + v) / 2), Math.max(0, Math.abs(a.z - b.z) - (d + e) / 2)); },
    // restyle's: a piece's colour as the room shows it (its family; part: main, trim or front), what's been done to it in words, and
    // whether every piece is the same product, where it was, whatever its colour (but: roles left out)
    tint: (it, part) => { const hex = it && get('pieceColour')(it.p, part); return hex ? get('restyleFam')(hex) : null; },
    hexOf: (it, part) => (it ? get('pieceColour')(it.p, part) : null),
    lightness: (it, part) => { const hex = it && get('pieceColour')(it.p, part); return hex ? get('hexLab')(hex)[0] : NaN; },
    workOn: (it) => (it ? get('pieceWork')(it.p) : ''),
    unmoved: (was, h, name) => { const a = H.pieces(was, name), b = H.pieces(h, name); return a.length === b.length && a.every(i => b.some(j => j.id === i.id && j.p.ref === i.p.ref && H.near(j.x, i.x) && H.near(j.z, i.z))); },
    // what the message changed the colour or material of, as they are in the home now
    restyled: (r, h) => r.cards.filter(c => c.kind === 'restyle').flatMap(c => c.rows.map(x => h.rooms.flatMap(q => q.items).find(i => i.id === x.item))).filter(Boolean),
    // how high a drawn piece hangs on the wall, 0 for one that stands
    hung: (c) => (c && c.piece ? get('hangsAt')(c.piece) : 0),
    // room's: the room itself, the one there wasn't before, whether it measures this (either way round), the openings in its walls (its
    // neighbours' too), whether it's next to another, a wall between, whether a door leads from it to that one, how many windows look
    // into another room, and whether all of its pieces are inside it, none on another (a rug lies under them)
    room,
    newRoom: (was, h) => h.rooms.find(x => !was.rooms.some(y => y.id === x.id)) || null,
    nextTo: (h, x, name) => { const y = room(h, name), [a, b] = [Math.abs(x.x - y.x) - (x.w + y.w) / 2, Math.abs(x.z - y.z) - (x.l + y.l) / 2]; return Math.min(a, b) < -0.5 && H.near(Math.max(a, b), 0.1, 0.02); },
    indoors: (h) => new Set(h.rooms.flatMap(x => get('roomLooks')(h, x).map(y => y.key))).size,
    doorTo: (h, x, name) => { const to = (a, b) => get('sharedOpenings')(h, a).some(o => o.kind === 'door' && o.from === b.id), y = room(h, name); return !!x && (to(x, y) || to(y, x)); },
    measures: (x, a, b) => !!x && ((H.near(x.w, a) && H.near(x.l, b)) || (H.near(x.w, b) && H.near(x.l, a))),
    ops: (h, name, kind, wall) => { const x = room(h, name); return [...x.openings, ...get('sharedOpenings')(h, x)].filter(o => o.kind === kind && (!wall || o.wall === wall)); },
    tidy: (h, name) => { const x = room(h, name), b = x.items.filter(i => i.p.kind !== 'rug').map(i => { const [w, d] = across(i); return [i.x - w / 2, i.x + w / 2, i.z - d / 2, i.z + d / 2]; });
      return b.every(([x0, x1, z0, z1], k) => x0 >= -x.w / 2 - 0.01 && x1 <= x.w / 2 + 0.01 && z0 >= -x.l / 2 - 0.01 && z1 <= x.l / 2 + 0.01 && b.slice(k + 1).every(q => Math.min(x1, q[1]) - Math.max(x0, q[0]) < 0.01 || Math.min(z1, q[3]) - Math.max(z0, q[2]) < 0.01)); },
    inPlace: (was, h, name, of) => { const [a] = H.pieces(was, name, of), [b] = H.pieces(h, name, of); return !!a && !!b && Math.hypot(a.x - b.x, a.z - b.z) <= 0.6 && (a.rot - b.rot) % 4 === 0; },
    // an answer that says it can't, or doesn't have it
    cant: (r) => /\b(can[’']?t|cannot|can not|couldn[’']?t|unable|don[’']?t (have|know|keep)|doesn[’']?t (fit|have)|no longer|isn[’']?t (one|something) I)\b/i.test(r.say),
  };
  return H;
}

// a length with no unit: "440 wide", "220 × 90 × 80" with nothing after it, "48 de ancho"
const BARE = /\b\d+(?:[.,]\d+)?\s+(?:wide|deep|high|long|tall)\b|\b\d+(?:[.,]\d+)?(?:\s*×\s*\d+(?:[.,]\d+)?)+(?!\d|[.,]\d|\s*(?:×|[¼½¾⅛⅜⅝⅞]|cm|mm|m\b|in\b|ft\b|″|′|"|'))|\b\d+(?:[.,]\d+)?\s+de\s+(?:ancho|fondo|alto|largo)\b/i;
// the replies speak as Kobo ("I can't…"), never about it (ask.mjs, RULES)
const VOICE = /\bKobo (can|can’t|can't|cannot|doesn’t|doesn't|does|works|worked|notes|uses|used|has|will|says|found|thinks|guess(?:es|ed)?|assume[sd]|gave|drew|put|made)\b|\bKobo[’'](?:ll|s) (?:guess|own guess|estimate)/;
const NOTHING = { say: '', refs: [], cards: [], acts: [], done: [], rounds: 0, numbers: '-' };         // what a message that got no answer leaves
// whether an expectation is met; one nobody could meet (it names something the helpers don't have) is the case's fault, not the answer's, and is
// said apart (broken)
const holds = (expr, H, v, broken) => {
  try { return !!new Function(...Object.keys(v), ...Object.keys(H), `return (${expr});`)(...Object.values(v), ...Object.values(H)); }
  catch (e) { if (/^(Reference|Syntax)Error$/.test(e.name)) broken.push(`${e.message}: ${expr}`); return false; }
};

/* One message scored. t: the message's expect (all true when it's right), untrue (any true: it said something that isn't so, which
   counts apart), asks (true when the model should ask before it acts, ask.mjs, ASK_POLICY; "may" when either is fine; else it should
   act at once) and leave (its questions are left open: the next message is typed instead). */
function scored(t, r, asked, L, H, v) {
  const want = t.asks === undefined ? !!t.leave : t.asks, left = !!t.leave && !!asked, { h, was } = v, broken = [];
  const failed = left ? [] : (t.expect || []).filter(e => !holds(e, H, v, broken)), untrue = left ? [] : (t.untrue || []).filter(e => holds(e, H, v, broken));
  if (broken.length) failed.push(`the case’s own check is broken: ${broken.join(' | ')}`);
  if (r.askFirst && !left) failed.push('asked again after the answers');
  else if (want !== 'may' && !!asked !== want) failed.push(asked ? 'asked first, needlessly' : 'answered without asking first');
  if (untrue.length) failed.push(`said something untrue: ${untrue.join(' | ')}`);
  // "another KALLAX", "beside the one already there", when it's the first of its kind in the home
  const all = (x) => x.rooms.flatMap(q => q.items), fresh = all(h).filter(it => !all(was).some(o => o.id === it.id));
  if (fresh.length === 1 && r.done.some(d => d.do === 'add') && /\banother\b(?! (?:colour|one|size|spot|place|wall|room))|the one (?:already|that’s|that's) there/i.test(r.say) && !all(was).some(o => o.p.kind === fresh[0].p.kind)) { failed.push('said there was one like it before'); untrue.push('another'); }
  if (VOICE.test(r.say)) failed.push('spoke of Kobo in the third person');
  // a product's name is its shop's words ("Double bed 160 × 200", in any case), not a length of Kobo's: the check skips them
  const names = [...new Set([...(h.looks || [{ id: null }]).flatMap(l => (l.id ? L.get('lookHome')(h, l.id) : h).rooms.flatMap(x => x.items.map(it => it.p.name))), ...was.rooms.flatMap(x => x.items.map(it => it.p.name)),
    ...r.cards.flatMap(k => [...(k.items || []).map(x => x.p.name), ...(k.looks || []).flatMap(l => (l.rooms || []).flatMap(q => (q.placed || []).map(x => x.p.name))), ...[k.p, ...(k.others || []), k.other && k.other.p].map(p => p && p.name)])])]
    .filter(n => typeof n === 'string' && n).sort((a, b) => b.length - a.length);
  const bare = names.reduce((x, n) => x.replace(new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), ''), r.say);
  if (BARE.test(bare)) failed.push(`a length with no unit: “${bare.match(BARE)[0]}”`);
  // the card under the reply lists the products: the reply names a few to single them out (the best, a cheaper one), never the list
  // (several may share a name: the same shelves in two sizes)
  if ([...new Set(r.cards.filter(c => c.kind === 'find').flatMap(c => c.items.map(x => x.p.name)))].filter(n => r.say.includes(n)).length > 3) failed.push('repeated the card’s products');
  return { failed, untrue: untrue.length > 0, needless: !!asked && want === false, ...(broken.length ? { broken } : {}) };
}

/* A chat had from its first message to its last, in a home of its own. A case is one chat: its turns, or, with none, a single message
   (the case itself), with the exchanges before it (history). It's right only when every message in it is. */
export async function talk(c, st) {
  const { L } = st, H = helpers(L), start = L.get('ROOM_START');       // an empty home is as New home opens, its size nobody's yet
  const h = L.get('makeHome')(c.home || 'flat', 'Test', ...(c.home === 'empty' ? [start.w, start.l, start.h] : [3.6, 4.2, 2.6]));
  if (c.empty) for (const x of h.rooms) x.items = [];                  // the rooms as drawn, with nothing in them yet
  st.open(h, h.rooms.find(x => x.name === c.room) || null, (c.history || []).map(x => ({ q: x.q, say: x.a, refs: [], cards: [] })));
  const plain = (v) => copy(JSON.parse(JSON.stringify(v, (k, x) => ((k === 'p' || k === 'product') && x && x.ref ? { ref: x.ref, name: x.name, w: x.w, d: x.d, h: x.h, price: x.price } : x))));
  const first = copy(h), prev = [], turns = []; let back = null;
  for (const t of c.turns || [c]) {
    if (t.tap) st.tap(t.tap);
    if (t.select !== undefined) st.select(t.select);
    // Undo pressed: the rooms as the message before left them, as the studio puts them back
    if (t.undo && back) { h.rooms = copy(back.rooms); st.L.ctx.studio.room = h.rooms.find(x => x.name === c.room) || null; }
    const was = copy(h), t0 = Date.now(); back = was;
    let { r, e } = await st.send(t.text), asked = null;
    if (r && r.askFirst) {
      asked = r.questions;
      if (!t.leave) { ({ r, e } = await st.answer()); if (r) r.asked = asked; }                    // for a case whose answer may change the action
    }
    const secs = (Date.now() - t0) / 1000;
    if (!r) { turns.push({ right: false, read: false, failed: ['(no answer)'], numbers: '-', secs, error: e.timeout ? 'timeout' : String(e.message || e.code || e).slice(0, 200) }); prev.push(NOTHING); continue; }
    const s = scored(t, r, asked, L, H, { r, h, was, first, prev }), drew = r.cards.find(x => x.kind === 'design');
    turns.push({ right: !s.failed.length && !r.failed, read: !r.failed, ...s, numbers: r.numbers, rounds: r.rounds, secs, model: r.model,
      asked: asked && asked.map(q => `${q.ask} [${q.options.join(' | ')}] → ${t.leave ? 'left open' : q.default}`), say: r.say,
      done: plain(r.done.map(a => ({ ...a, ...(a.opening ? { opening: a.opening.id } : {}), ...(a.space && a.space.run ? { space: { id: a.space.id } } : {}) }))), dropped: r.dropped,
      ...(drew ? { drew: { name: drew.name, size: drew.design.size, limit: drew.limit, errors: drew.checks.filter(x => x.level === 'error').map(x => x.code), assumed: drew.assumptions } } : {}) });
    prev.push(r);
  }
  return { id: c.id, held: !!c.held, right: turns.every(x => x.right), turns };
}

/* The chats had so far, by case, as the bench's judge compares two runs (tests/bench/score.mjs): n times, right that many, and q, the
   case as it was asked, so one that has changed since isn't compared. A held-out one keeps only its counts: nobody looks at how it
   failed while correcting. */
export const caseId = ({ held, ...c }) => createHash('sha1').update(JSON.stringify(c)).digest('hex').slice(0, 8);
export const byCase = (cases, chats) => cases.map(c => { const all = chats.filter(x => x.id === c.id); return { id: c.id, held: !!c.held, q: caseId(c), n: all.length, right: all.filter(x => x.right).length, ...(c.held ? {} : { chats: all }) }; }).filter(x => x.n);
