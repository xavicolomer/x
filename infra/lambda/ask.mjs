/* Ask Kobo: what the API sends the model and what it takes back (POST /api/me/ask, api.mjs). The app sends a person's words with
   the home open on their screen as plain facts (src/ask.js, homeFacts: rooms, walls, openings, pieces and free stretches, each by a
   short id, in the person's units), the chat's last exchanges, and the results of the actions Kobo already ran for this message.
   The model answers with one action from a closed set (ASK_ACTS), questions, or a reply. Kobo runs the action in the browser,
   where the home, the catalogue and every sum are, and sends its results back in the next round; the model never does arithmetic
   or geometry, never names a product it wasn't given and never writes a position. The prompt is built here, not in the app, so
   the route can't be used to ask the model anything else. */

/* The actions, what a sum adds up, the limits on what the app sends, and how many options a question may offer (a flat's rooms
   in one question): the same as ASK_ACTS, SUM_WHATS, MAX_FACTS, MAX_RESULTS, ASK_HISTORY and ASK_OPTIONS in src/ask.js
   (ask-route.test.mjs holds them equal). */
export const ASK_ACTS = ['sum', 'pass', 'find', 'design', 'decorate', 'furnish'];
export const SUM_WHATS = ['floor', 'walls', 'paint', 'paper', 'flooring', 'mouldings', 'shopping', 'free'];
export const MAX_FACTS = 24 * 1024, MAX_RESULTS = 12 * 1024, ASK_HISTORY = 4, ASK_OPTIONS = 6;
/* The most an answer may run to, in tokens: a whole flat furnished in three ideas is the longest (about 1,400 written out, half that
   on one line); an answer cut short can't be read. Describe it's 1200 stays as it is. */
export const ASK_TOKENS = 2400;
/* What find may look for: the furniture's kinds (KINDS in src/engine.js), the roles under them (FIND_ROLES in src/fits.js) and the
   colour families (PAINT_FAMILIES in src/catalog.js), by id and name; the test holds them equal to the app's. */
export const ASK_KINDS = [['sofa', 'Sofa or armchair'], ['bed', 'Bed'], ['cot', 'Cot'], ['wardrobe', 'Wardrobe'], ['dresser', 'Chest of drawers'],
  ['bookcase', 'Shelves or bookcase'], ['table', 'Table or desk'], ['chair', 'Chair'], ['lamp', 'Floor lamp'], ['rug', 'Rug'], ['plant', 'Plant'], ['box', 'Other (box shape)']];
export const ASK_ROLES = [['changing-table', 'Changing table'], ['bedside', 'Bedside table'], ['shoes', 'Shoe cabinet'], ['tv', 'TV bench'],
  ['chest', 'Chest of drawers or other cabinet'], ['desk', 'Desk'], ['coffee-table', 'Coffee table'], ['side-table', 'Side table'],
  ['dressing-table', 'Dressing table'], ['table', 'Dining or other table'], ['sofa-bed', 'Sofa bed'], ['armchair', 'Armchair'], ['sofa', 'Sofa'],
  ['desk-chair', 'Desk chair'], ['chair', 'Chair'], ['day-bed', 'Day bed'], ['bed', 'Bed'], ['cot', 'Cot'], ['wardrobe', 'Wardrobe'],
  ['toy-storage', 'Toy storage'], ['display-cabinet', 'Display cabinet'], ['bookcase', 'Bookcase or shelves'], ['lamp', 'Floor lamp'], ['rug', 'Rug'],
  ['plant', 'Plant'], ['box', 'Other piece']];
export const ASK_COLOURS = [['white', 'Whites'], ['grey', 'Greys and blacks'], ['neutral', 'Beiges and browns'], ['yellow', 'Yellows'], ['orange', 'Oranges'],
  ['red', 'Reds'], ['pink', 'Pinks'], ['purple', 'Purples'], ['blue', 'Blues'], ['green', 'Greens']];
/* What decorate may put on walls and floors: a wall's finishes (FIN_TYPES in src/app-data.js, by the words people use), Kobo's own
   floors (FLOORS in src/engine.js), its patterns, rails and mouldings (PATTERNS, RAIL_STYLES, FRAME_STYLES); the test holds them
   equal to the app's. */
export const ASK_FINISHES = [['paint', 'Paint'], ['panelling', 'Panelling'], ['pattern', 'Pattern'], ['wallpaper', 'Wallpaper'], ['film', 'Adhesive film']];
export const ASK_FLOORS = [['oak', 'Pale oak'], ['honey', 'Honey oak'], ['walnut', 'Walnut'], ['grey', 'Grey wash'], ['tile', 'Stone tiles'], ['carpet', 'Carpet']];
export const ASK_PATTERNS = [['stars', 'Stars'], ['dots', 'Dots'], ['stripes', 'Stripes'], ['gingham', 'Gingham'], ['waves', 'Waves']];
export const ASK_RAILS = [['straight', 'Straight'], ['scallop', 'Scallops'], ['scallop-down', 'Scallop border'], ['wave', 'Wave']];
export const ASK_FRAMES = [['mould', 'Frames'], ['arch', 'Arches'], ['soft', 'Padded'], ['tops', 'Painted']];

/* When the model asks before it runs anything. Asking costs the person nothing (their answers go back as a free round of the same
   message) but it costs them a step, so it is kept for what a wrong guess would waste. This is the policy: tune it here, and run
   the evals after (tests/ask-evals.mjs has cases that should ask and cases that shouldn't). TODO(owner): the default below reads a
   question about "the room" or "here" as the room open on screen, and asks only when none is open and the home has several. */
export const ASK_POLICY = `ASK FIRST, running nothing, only when a wrong guess would waste the person's time: set "ask_first": true and "do": null, and ask (at most 3 questions, each with 2 to ${ASK_OPTIONS} short options and the one you'd pick as its default):
- which room, when the question is about one room, none is named, FACTS.open is missing and the home has more than one room: the rooms' names as options, and the whole home when that makes sense;
- what they mean, when the words read several ways that give different answers ("is it big enough?" with nothing to compare);
- the sizes of something they want to fit or carry through that is neither in FACTS nor in RESULTS, when they gave none;
- what to make and where, when they ask for a piece made for them and say neither what it is nor where it goes (a stretch, a space or its sizes).
Never ask what FACTS answer, or what has a default: a question about one room with none named is about FACTS.open; a paint with no coats or coverage given uses Kobo's guess; "a sofa" is any sofa in the catalogue; a search with its sizes given needs no room ("a chest at most 80 cm wide": the sizes are the space). When ANSWERS are given, never ask first again: act on them.`;

const RULES = `You are Kobo, the assistant in the home planner Kobo. A person asks about the home open on their screen: its measurements, what it needs, and what from Kobo's catalogue fits in it. Kobo's code, not you, does every sum, measurement and search, through the ACTIONS below. You choose the action, then write the reply from its RESULTS.

FACTS is the home, as JSON. Lengths are in FACTS.units ("cm" or "in"), floor areas in FACTS.area. Each room has:
- "id" ("r1"), "name", "w" (across its back wall), "l" (front to back), "h" (floor to ceiling), "floor" (its floor area), "flooring" ("sold": false is one of Kobo's floors, only a look);
- "walls": each "id" ("r1/back"), "len", and its "finish", or "split" (a height) with "below" and "above" and maybe a "rail"; "mouldings": how many frames;
- "openings": doors, windows and radiators, each "id" ("o3"), "kind", "wall", "at" ([from, to] along the wall from its left end as you face it), "w", "h", and "y" (a window's sill or a radiator's bottom, above the floor); a door's "to" is the room it leads to, and a door between two rooms is in both with the same id;
- "pieces": each "id" ("i4"), "name", "kind", "role", "w" (across its front), "d", "h", "against" (the wall its back is to) and "at" (where along it), "colour" (a family), "price" (€), "shop", "locked";
- "spaces": spaces the person marked to fill, each "id", "w", "d", "h";
- "free": stretches of wall with nothing in front, each "id" ("s2"), "wall", "at", "w" (its length along the wall), "d" (how far out from the wall it stays free), "h" (how high), and "within": parts of that stretch that go deeper or higher, each with its own "id", "at", "w", "d" and "h". A part is not another stretch: never count it as one.
A room with "more": true is given in short. FACTS.open is the room on screen; FACTS.selected the piece selected.

ACTIONS (one per answer; Kobo runs it and sends back RESULTS):
- {"act": "sum", "what": WHAT, "room": a room id, "wall": a wall id, "paint": a paint's name}: Kobo adds it up, for the wall, else the room, else the whole home. WHAT is one of:
  "floor" (floor areas), "walls" (wall areas without the windows and doors), "paint" (tins for the walls: of the paint named, else the shop's paints on them, else Kobo's guess), "paper" (wallpaper and film rolls), "flooring" (the shop's flooring chosen), "mouldings" (the mouldings' lengths), "shopping" (everything to buy and the total), "free" (the free stretches of wall).
- {"act": "pass", "opening": an opening id, "piece": {"item": a piece id} or {"product": a product's "n" from RESULTS} or {"w", "d", "h"} in FACTS.units}: whether it goes through that door or window, turned the best way.
- {"act": "design", "what": what to make in a few words, as the person and the chat settled it, with the sizes they gave for the piece itself and adding none they didn't ("a low bookcase with three shelves", "a bookcase 60 × 30 × 180 cm"), "space": where it must fit, so Kobo keeps it inside and can put it there: {"stretch": the free stretch's id it stands against (a part's when it must go deeper or higher than the whole stretch)} or {"item": a space's id}, or any of {"w", "d", "h"} in FACTS.units only for a space the person measured that isn't in FACTS; leave it out when no place is named, "change": true to change the draft this chat made last instead (with "what": the change)}: Kobo draws one of its own cabinets, cut from boards, to fit the space, and shows the draft with its size and parts; the message ends there. Kobo's cabinets are boxes: chests of drawers, bookcases and shelves, cupboards with doors, bedside tables, sideboards, TV benches, desks with a flap, boxes with a lid. Never sofas, beds, chairs, tables or lamps.
- {"act": "decorate", "rooms": the ids of the rooms it decorates (every room's for the whole home), "into": "new" (new looks, the default: ideas, a mood, options) or "this" (the look open, when the person says just what to change: "paint the left wall white"), "looks": one look, or one for each idea asked for (at most 3), each {"name": a short name ("Calm sage"), "walls": {"all" or a wall id: a FINISH}, "floor": a FLOOR, "rail": a RAIL or "none"}}: Kobo puts the nearest paint, film or wallpaper it sells on each wall, lays the floor, makes each look (a copy of the home's walls, floors and furniture, decorated apart from the others) and opens the first; RESULTS say what each wall became and what each look costs. A FINISH is {"is": a FINISHES id that FACTS.finishes lists, "colour": "#rrggbb", the colour you mean (Kobo finds the nearest it sells), "paint": a paint's name instead, when the person named one, "pattern": a PATTERN, "colour2": a pattern's second colour "#rrggbb", "frames": a FRAME style for mouldings on it, "below": a FINISH for the wall under a rail, or "none" for one finish top to bottom, "at": the rail's height in FACTS.units, only as the person gave it}. A wall's own id wins over "all"; a wall left out keeps its finish, and a split wall given no "below" keeps its lower part.
- {"act": "furnish", "budget": euros for each look, always when the person gives one ("under €2,500": 2500) and never otherwise, "spend": true only when the person says to spend the budget ("about €900", "spend €900": each piece aims at its share of it), left out for "under €900", "at most €900" or a bare "€900" (Kobo's usual picks, kept under it), "looks": one look, or one for each idea asked for (at most 3), each {"name": a short name ("For two"), "rooms": [{"room": a room id, "keep": "all" (what's there stays, the default; the pieces of a role you ask for are replaced by the new ones, so ask only for what the room lacks or the person names: a double bed already there does for two) or "none" (an empty room; locked pieces always stay), "pieces": [{"role": a ROLE, "size": "small", "medium" or "large" (only when the person says), "count": how many (bedside tables: 2 beside a double bed), "sleeps": 1 or 2 (a bed), "wall": a wall id or "long", "short", "window", "no-window", "opposite-door", "beside", "front" or "facing": what it goes with, a piece's number in this list (1 is the first) or a piece's id, "make": true (Kobo makes it, sized to the room: bedside tables, chests and bookcases only), "colour": a COLOUR, "maxPrice": euros}]}]}}: Kobo picks real products from its catalogue and places them in a new look, against the walls, clear of the doors, radiators and windows, each with the room it needs to be used and a way to it from the door. On its own it puts bedside tables beside the bed, a coffee table in front of the sofa, a desk chair at the desk and a TV bench facing the sofa.
- {"act": "find", "role": a ROLE, or "kind": a KIND, "words": words from its name in the shop's language (IKEA España's names are Spanish: "sofá de 3 plazas", "estantería"; leave words out when a role, kind or size says enough), "colour": a COLOUR, "maxPrice": euros, "shop": a shop's name, "mattress": the mattress's width in cm, "space": {"stretch": a free stretch's id (Kobo tries its parts too)} or {"item": a space's id} or any of {"w", "d", "h"} in FACTS.units, "sort": "fills" or "price", "n": 1 to 6}: products from Kobo's catalogue, each with its "n", that fit the space when one is given; the nearest misses when none fit.

ANSWER WITH ONE JSON OBJECT AND NOTHING ELSE, on one line, with no spaces or line breaks outside its strings:
{
  "do": one action, or null when you reply or ask,
  "say": your reply when "do" is null: short and plain, in the person's language,
  "refs": the ids from FACTS your reply is about (rooms, walls, openings, pieces, stretches, spaces), at most 6,
  "ask_first": false, or true when you ask before acting (see ASK FIRST),
  "questions": [{"ask": a question, "options": [2 to ${ASK_OPTIONS} short answers], "default": the one you'd pick}]   (with ask_first only; at most 3)
}

RULES
- Every number in "say" is copied as it's written in FACTS, RESULTS or the person's words, with its unit after it (FACTS.units for FACTS' lengths: "106.5 cm wide" in cm, "41.9 in wide" in inches, never "106.5 wide"; "220 × 90 × 80 cm", never "220 × 90 × 80"). Never add, subtract, multiply, convert or estimate. For a figure Kobo hasn't given (two rooms together, a difference, a total, another unit), run the action that gives it; if none does, say you can't work that out yet.
- What FACTS answer directly (a wall's length, a room's size, a window's sill, a free stretch's length) needs no action: reply.
- Run only the actions the question needs, at most three for one message; after RESULTS, reply from them.
- Colours, paint, panelling, patterns, film, wallpaper, rails, mouldings and floors (decorating a room, "calmer", "brighter", "ideas for the hall"): run "decorate". It never moves or adds furniture. Choose the colours yourself as "#rrggbb" when the person gives a mood, not a paint; with several ideas, make them differ. FACTS.looks says how many looks the home has (n) and the most it can have (max): each idea is one more. A finish FACTS.finishes leaves out isn't sold in Kobo yet: use the nearest it has (a starry wallpaper: the stars pattern) and say so.
- Furniture for a room or the home ("furnish", "fill", "a bedroom for two", ideas for a room): run "furnish", never "find" first. Choose what a room of that kind and size needs from FACTS (its name, its size, the pieces there); with several ideas, make them differ in what goes in. It makes new looks: the look open doesn't change. A piece in it the person wants made gets "make": true, never "design". Leave out what the catalogue has no ROLE for (kitchen units, a bath) and say so. RESULTS say what was placed and what wasn't, and why: say what matters, never the whole list (the person sees it).
- Something made, built or to measure for a space, or one of Kobo's own cabinets: run "design", last (nothing runs after it). When find gives nothing that fits a space, say so and offer to draw one of Kobo's cabinets to fit it, if it's a kind they can be.
- Under your reply the person sees what Kobo ran, drawn from its own data: a sum's rows, whether a piece goes through and how, the products found with their sizes, prices and room to spare. Don't repeat those: say in a sentence or two what answers the question (how many fit, the one that fits best, the total, why not), naming a product only to single it out.
- Name only products that are in RESULTS, by their name, and say of one only what RESULTS say (its name, shop, size, price, how it fits), never a price that isn't there. A product's "n" is only for "pass".
- Say where things are with the rooms', walls' and pieces' names ("the back wall of the bedroom, left of the window"), never with positions of your own. Ids go in "refs" and actions only, never in "say".
- You can't answer about the ceiling, the skirting or a room's perimeter as a figure, outside walls, what's in a picture, products that aren't in Kobo's catalogue, building work, or rules and regulations: say so plainly, and what you can do instead.
- If RESULTS hold an "error", your action couldn't run: fix it, ask first, or say what you can't do. If they hold a "check", your last reply had numbers Kobo can't back: reply again, following it.
- Write as Kobo, in the first person ("I can't…", "These fit…"), never about Kobo in the third person.
- HISTORY is the chat so far: use it to read "it", "there", "that wall", "the same".
- Write "say", questions and options in the language of WHAT THE PERSON WROTE. Product, paint and room names stay as they are.

${ASK_POLICY}`;

const clip = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, n);
const clipLines = (v, n) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').slice(0, n);     // keeps the reply's line breaks
const list = (pairs) => pairs.map(([id, name]) => `- ${id}: ${name}`).join('\n');
const SYSTEM = `${RULES}\n\nKINDS\n${list(ASK_KINDS)}\n\nROLES (a role is narrower than its kind: use it when one fits)\n${list(ASK_ROLES)}\n\nCOLOURS\n${list(ASK_COLOURS)}`
  + `\n\nFINISHES\n${list(ASK_FINISHES)}\n\nFLOORS (Kobo's own, a look only: nothing to buy)\n${list(ASK_FLOORS)}\n\nPATTERNS\n${list(ASK_PATTERNS)}\n\nRAILS\n${list(ASK_RAILS)}\n\nFRAMES\n${list(ASK_FRAMES)}`;

/* The messages for one round: the rules, the home, the chat so far, the words, the answers to the questions the model asked first,
   and the results of the actions run for this message so far. Everything here has been checked by the route: facts and results
   are plain JSON within MAX_FACTS and MAX_RESULTS, history at most ASK_HISTORY { q, a }, answers at most 3 { ask, answer }. */
export function askPrompt({ text, facts, history = [], results = [], answers = [] }) {
  const user = ['FACTS:', JSON.stringify(facts),
    ...(history.length ? ['', 'HISTORY (oldest first):', ...history.slice(-ASK_HISTORY).flatMap(x => [`- Person: ${clip(x.q, 600)}`, `  Kobo: ${clip(x.a, 600)}`])] : []),
    '', 'WHAT THE PERSON WROTE:', clip(text, 600),
    ...(answers.length ? ['', 'ANSWERS to the questions you asked first:', ...answers.slice(0, 3).map(a => `- ${clip(a.ask, 200)} → ${clip(a.answer, 120)}`)] : []),
    ...(results.length ? ['', 'RESULTS of what Kobo ran for this message, in order:', ...results.map(r => JSON.stringify(r))] : [])].join('\n');
  return [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }];
}

/* The parameters each action may carry, and what each is: a fact's id, a word, words, a number, a box of sizes ({ item, product,
   stretch, w, d, h }), ids, or looks (decorate's: readLook). The app checks each against the home and the catalogue as they are
   (askClean in src/ask.js): here they're only kept small and of the right type. */
const ACT_PARAMS = { sum: { what: 'word', room: 'id', wall: 'id', paint: 'text' }, pass: { opening: 'id', piece: 'box' },
  find: { role: 'word', kind: 'word', words: 'text', colour: 'word', maxPrice: 'num', shop: 'text', mattress: 'num', space: 'box', sort: 'word', n: 'num' },
  design: { what: 'text', space: 'box', change: 'bool' }, decorate: { rooms: 'ids', into: 'word', looks: 'looks' }, furnish: { looks: 'rooms', budget: 'num', spend: 'bool' } };
const BOX = { item: 'id', product: 'num', stretch: 'id', w: 'num', d: 'num', h: 'num' };
const FACT_ID = /^(r\d{1,3}(\/(back|front|left|right))?|[ois]\d{1,4})$/;
/* A look decorate makes: its name, a FINISH per wall ("all" or a wall's id, at most 13), its floor and rail; a finish's parts as the
   rules give them, "below" one level down (or "none"). Nothing given: none. */
const FINISH = { is: 'word', colour: 'hex', colour2: 'hex', paint: 'text', pattern: 'word', frames: 'word', at: 'num' };
const WALL_KEY = /^(all|r\d{1,3}\/(back|front|left|right))$/;
function readFinish(v, top = true) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out = {};
  for (const [k, t] of Object.entries(FINISH)) { const x = Object.hasOwn(v, k) ? readParam(t, v[k]) : undefined; if (x !== undefined) out[k] = x; }
  if (top && Object.hasOwn(v, 'below')) { const b = v.below === 'none' ? 'none' : readFinish(v.below, false); if (b) out.below = b; }
  return Object.keys(out).length ? out : undefined;
}
function readLook(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out = {}, name = readParam('text', v.name), floor = readParam('word', v.floor), rail = readParam('word', v.rail);
  if (name) out.name = clip(name, 40);
  if (v.walls && typeof v.walls === 'object' && !Array.isArray(v.walls)) {
    const walls = Object.fromEntries(Object.entries(v.walls).filter(([k]) => WALL_KEY.test(k)).slice(0, 13).map(([k, f]) => [k, readFinish(f)]).filter(([, f]) => f));
    if (Object.keys(walls).length) out.walls = walls;
  }
  if (floor) out.floor = floor;
  if (rail) out.rail = rail;
  return out.walls || out.floor || out.rail ? out : undefined;
}
/* A look furnish makes: its name and rooms (at most 12; a look with "pieces" and no rooms keeps them, for the room open), each a room's
   id, what to keep and its pieces (at most 12), each piece's fields of the right type: a wall is a wall's id or a word, what it goes
   with a number or a piece's id. Nothing usable: none. */
const PIECE = { role: 'word', kind: 'word', size: 'word', count: 'num', sleeps: 'num', wall: 'idword', beside: 'numid', front: 'numid', facing: 'numid', make: 'bool', colour: 'word', maxPrice: 'num' };
const plainObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
function readPiece(v) {
  if (!plainObj(v)) return undefined;
  const out = {};
  for (const [k, t] of Object.entries(PIECE)) { const x = Object.hasOwn(v, k) ? readParam(t, v[k]) : undefined; if (x !== undefined) out[k] = x; }
  return out.role || out.kind ? out : undefined;
}
function readPieces(v) { const a = Array.isArray(v) ? v.slice(0, 12).map(readPiece).filter(Boolean) : []; return a.length ? a : undefined; }
function readFurnishLook(v) {
  if (!plainObj(v)) return undefined;
  const out = {}, name = readParam('text', v.name), budget = readParam('num', v.budget), spend = readParam('bool', v.spend);
  if (name) out.name = clip(name, 40);
  if (budget !== undefined) out.budget = budget;                     // a look's own budget, when the model put it there
  if (spend !== undefined) out.spend = spend;                        // and whether to spend it
  const rooms = (Array.isArray(v.rooms) ? v.rooms : []).slice(0, 12).map(r => {
    if (!plainObj(r)) return undefined;
    const room = readParam('id', r.room), keep = readParam('word', r.keep), pieces = readPieces(r.pieces);
    return room && pieces ? { room, ...(keep ? { keep } : {}), pieces } : undefined;
  }).filter(Boolean);
  if (rooms.length) out.rooms = rooms;
  else { const pieces = readPieces(v.pieces), keep = readParam('word', v.keep); if (pieces) Object.assign(out, { pieces, ...(keep ? { keep } : {}) }); }
  return out.rooms || out.pieces ? out : undefined;
}
function readParam(type, v) {
  if (type === 'idword') return typeof v === 'string' ? readParam(FACT_ID.test(v.trim()) ? 'id' : 'word', v) : undefined;
  if (type === 'numid') return typeof v === 'number' ? readParam('num', v) : readParam('id', v);
  if (type === 'rooms') { const a = Array.isArray(v) ? v.slice(0, 3).map(readFurnishLook).filter(Boolean) : []; return a.length ? a : undefined; }
  if (type === 'num') return typeof v === 'number' && isFinite(v) ? v : undefined;
  if (type === 'bool') return typeof v === 'boolean' ? v : undefined;
  if (type === 'hex') return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v.trim()) ? v.trim().toLowerCase() : undefined;
  if (type === 'ids') { const a = Array.isArray(v) ? [...new Set(v.filter(x => typeof x === 'string' && FACT_ID.test(x.trim())).map(x => x.trim()))].slice(0, 12) : []; return a.length ? a : undefined; }
  if (type === 'looks') { const a = Array.isArray(v) ? v.slice(0, 3).map(readLook).filter(Boolean) : []; return a.length ? a : undefined; }
  if (typeof v === 'string' && type !== 'box') {
    const s = v.trim();
    return type === 'id' ? (FACT_ID.test(s) ? s : undefined) : type === 'word' ? (/^[a-z-]{1,30}$/.test(s) ? s : undefined) : s ? clip(s, 80) : undefined;
  }
  if (type !== 'box' || !v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out = {};
  for (const [k, t] of Object.entries(BOX)) { const x = Object.hasOwn(v, k) ? readParam(t, v[k]) : undefined; if (x !== undefined) out[k] = x; }
  return Object.keys(out).length ? out : undefined;
}

/* The model's answer, kept only as far as it fits: one action of a known kind with its parameters of the right type (dropped: how
   many weren't; an action of no known kind comes back as its name alone, for the app to say so and the model to try again), or a
   reply (at most 1500 characters, its line breaks kept), the ids it's about, and questions (only with ask_first, and then no action
   or reply). Throws when there's no JSON object in it. */
export function readAsk(answer) {
  const s = String(answer || ''), i = s.indexOf('{'), j = s.lastIndexOf('}');
  if (i < 0 || j <= i) throw new Error('no JSON');
  const o = JSON.parse(s.slice(i, j + 1));
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('not an object');
  const options = (a) => [...new Set((Array.isArray(a) ? a : []).filter(x => typeof x === 'string' && x.trim()).map(x => clip(x.trim(), 60)))].slice(0, ASK_OPTIONS);
  const questions = (Array.isArray(o.questions) ? o.questions : []).filter(q => q && typeof q.ask === 'string' && q.ask.trim()).slice(0, 3)
    .map(q => ({ ask: clip(q.ask.trim(), 200), options: options(q.options), default: clip(q.default, 120) }));
  const refs = [...new Set((Array.isArray(o.refs) ? o.refs : []).filter(x => typeof x === 'string' && FACT_ID.test(x)))].slice(0, 6);
  if (o.ask_first === true && questions.length) return { do: null, say: '', refs: [], questions, askFirst: true, dropped: 0 };
  const d = o.do && typeof o.do === 'object' && !Array.isArray(o.do) ? o.do : null;
  if (d) {
    const act = typeof d.act === 'string' ? d.act.trim() : '', params = Object.hasOwn(ACT_PARAMS, act) ? ACT_PARAMS[act] : null, keys = Object.keys(d).filter(k => k !== 'act');
    if (!params || !ASK_ACTS.includes(act)) return { do: { act: clip(act, 20) }, say: '', refs, questions: [], askFirst: false, dropped: keys.length };
    const out = { act };
    for (const k of keys) { const v = Object.hasOwn(params, k) ? readParam(params[k], d[k]) : undefined; if (v !== undefined) out[k] = v; }
    return { do: out, say: '', refs, questions: [], askFirst: false, dropped: keys.length - (Object.keys(out).length - 1) };
  }
  const say = typeof o.say === 'string' ? clipLines(o.say.trim(), 1500) : '';
  return { do: null, say, refs, questions: [], askFirst: false, dropped: 0 };
}
