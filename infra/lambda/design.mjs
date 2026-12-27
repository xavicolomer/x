/* Describe it: what the API sends DeepSeek and what it takes back (POST /api/me/design, api.mjs). The app sends a person's words and
   the design of the piece as it is (src/design.js: a Kobo cabinet's size, base, boards, rows, runners, hinges, knobs and holes); DeepSeek
   answers with a patch to that design and what it assumed, asks and couldn't do. It never works out a part, a cut or a hole's
   place: Kobo's own code builds the piece from the design and checks it, and sends the checks that fail back here (errors) for
   DeepSeek to fix. The prompt is built here, not in the app, so the route can't be used to ask DeepSeek anything else.
   Besides the rules it holds the hardware Kobo buys (src/data/hardware.json: HARDWARE), the sizes IKEA España sells each kind of
   piece in (src/data/ikea-es.json: TYPICAL SIZES, for the sizes it assumes and the options it offers), and Kobo's own numbers for
   the design as it is (the app's designFit, checked here: KOBO'S NUMBERS), so its sizes are right the first time. */
import hardware from '../../src/data/hardware.json' with { type: 'json' };
import ikea from '../../src/data/ikea-es.json' with { type: 'json' };

/* The design's paths a patch may touch: the same as DESIGN_PATHS in src/design.js. */
const PATHS = [/^\/size(\/(w|d|h))?$/, /^\/base(\/(type|h))?$/, /^\/board(\/(main|back))?$/, /^\/rows(\/(\d+|-)(\/(h|fill|opens|doors|hinge|shelves|rail|led|seat|knee|tray|cells(\/(\d+|-)(\/(w|fill|doors|hinge|shelves|drawers|rail|knee|tray))?)?))?)?$/,
  /^\/(runners|hinges|pull|drawerLen|ledTone|lid|under)$/, /^\/fixed(\/(\d+|-)(\/(what|on|v|n))?)?$/, /^\/frame(\/(type|tube|join|legs|angle|size|tone|boards|heights|top|rail|brace))?$/, /^\/holes(\/(\d+|-)(\/(on|u|v|dia))?)?$/];
export const RUNNER_KEYS = ['ball', 'soft', 'push', 'hidden', 'hiddenPush', 'rollers'];
const RUNNER_WORDS = { ball: 'ball-bearing', soft: 'soft-close', push: 'push to open, no knobs', hidden: 'hidden under the drawer, soft-close',
  hiddenPush: 'hidden under the drawer, push to open, no knobs', rollers: 'rollers, the cheapest' };
/* The hinges a door row hangs on (HINGES in src/app-data.js): inset, concealed. */
export const HINGE_KEYS = ['soft', 'plain', 'push'];
const HINGE_WORDS = { soft: 'soft-close, the door shuts gently', plain: 'standard, a spring pulls the door shut', push: 'push to open, no knobs: a latch pushes the door open' };
const clip = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, n);
const cm = (m) => `${Math.round(m * 1000) / 10} cm`, mm = (m) => `${Math.round(m * 1000)} mm`;
export const LID_STRIP = 0.05;            // how deep a lid's fixed strip is: the same as LID_STRIP in src/design.js

/* HARDWARE: the parts Kobo picks from, as the model needs them: each kind of runner with its lengths and how much narrower the drawer
   is than its opening, each kind of hinge with how far it opens and the doors it takes, the legs' heights, the castors' heights and
   loads, the handles' centres, the knobs and the LED strips (how many watts a metre, the tones, how much one driver takes). Kobo
   picks the part (and how many hinges a door needs, and the driver); the model only chooses the kind, and the legs' height. With no
   part of a kind, what Kobo does without one. */
export function hardwareText(parts = []) {
  const of = (k) => parts.filter(p => p.kind === k), run = (t) => of('runner').find(p => p.type === t);
  const range = (a) => (a.length > 1 && a.every((v, i) => !i || Math.abs(v - a[i - 1] - (a[1] - a[0])) < 1e-6) ? `${cm(a[0])} to ${cm(a[a.length - 1])}, every ${cm(a[1] - a[0])}` : a.map(cm).join(', '));
  const lines = RUNNER_KEYS.map(k => {
    const p = run(k);
    if (!p) return `- runners ${k}: any maker's, lengths 20 cm to 60 cm, every 5 cm`;
    const bits = [`lengths ${range(p.lengths)}`];
    if (typeof p.gap === 'number') bits.push(`the drawer ${mm(2 * p.gap)} narrower than its opening`);
    if (typeof p.load === 'number') bits.push(`carry ${p.load} kg`);
    const [lo, hi] = Array.isArray(p.sides) ? p.sides : [null, null];
    if (lo !== null || hi !== null) bits.push(`need drawer sides ${lo === hi ? mm(lo) : lo !== null && hi !== null ? `${mm(lo)} to ${mm(hi)}` : lo !== null ? `at least ${mm(lo)}` : `at most ${mm(hi)}`} thick`);
    return `- runners ${k}: ${bits.join('; ')}`;
  });
  for (const k of HINGE_KEYS) {
    const p = of('hinge').find(x => x.type === k), [lo, hi] = p && Array.isArray(p.door) ? p.door : [0.016, null];
    lines.push(`- hinges ${k}: ${p ? `open ${p.angle}°; ` : "any maker's; "}take doors ${lo !== null && hi !== null ? `${mm(lo)} to ${mm(hi)}` : `at least ${mm(lo)}`} thick (the doors are cut from board.main); Kobo sets how many a door needs`);
  }
  // a flap (opens: down) hangs on the row's hinges and stays hold it level; a folding door's leaves are joined by centre hinges (hwFlap,
  // hwFold in src/hardware.js)
  const stay = of('stay').find(x => x.type !== 'lid'), fold = of('hinge').find(x => x.type === 'fold');
  const [slo, shi] = stay && Array.isArray(stay.door) ? stay.door : [null, null], minH = stay && typeof stay.minHeight === 'number' ? stay.minHeight : 0.3;
  lines.push(`- flaps ("opens": "down"): on the row's hinges along the bottom edge, held level by stays for flaps ${slo !== null && shi !== null ? `${mm(slo)} to ${mm(shi)} thick and ` : ''}at least ${cm(minH)} high; Kobo sets how many stays and checks they hold it`);
  lines.push(`- folding doors ("opens": "fold"): the first leaf on the row's hinges, the second on ${fold && typeof fold.angle === 'number' ? `centre hinges that fold ${fold.angle}°` : "any maker's centre hinges"}${fold && Array.isArray(fold.door) && typeof fold.door[0] === 'number' ? `, leaves at least ${mm(fold.door[0])} thick` : ''}; Kobo sets how many`);
  // a lid (lid: true): a strip fixed at the back of the top, the lid on a piano hinge cut to the piece's width, stays from the hinge
  // line to the sides (hwLid; LID_STRIP in src/design.js, which hardware.test.mjs compares with this one)
  const lidStay = of('stay').find(x => x.type === 'lid'), piano = of('piano')[0], num = (v) => typeof v === 'number';
  if (lidStay && piano && num(piano.len)) {
    const reach = Array.isArray(lidStay.lidHoles) && Array.isArray(lidStay.sideHoles) && num(lidStay.plate) ? Math.max(lidStay.lidHoles[1], lidStay.sideHoles[1]) + lidStay.plate : null;
    const down = num(lidStay.sideDown) && num(lidStay.plate) ? lidStay.sideDown + lidStay.plate : null, [llo, lhi] = Array.isArray(lidStay.door) ? lidStay.door : [null, null];
    lines.push(`- lids ("lid": true): a strip ${cm(LID_STRIP)} deep stays fixed at the back of the top and the rest lifts on a piano hinge that comes ${cm(piano.len)} long, so the piece is at most that wide; stays hold it up${llo !== null && lhi !== null ? ` (lids ${mm(llo)} to ${mm(lhi)} thick)` : ''}${reach !== null ? `, reaching ${cm(reach)} forward of the hinge, so over a "closed" top row the piece is at least ${cm(LID_STRIP + reach + 0.018)} deep in 18 mm boards` : ''}${down !== null ? `; they screw to the sides ${cm(down)} below the top, so the top row is at least that high` : ''}; Kobo sets how many stays and checks they hold it`);
  } else lines.push('- lids: Kobo has none yet; leave "lid" out and put a lid in unsupported');
  const legs = of('leg').map(p => (p.adjust ? `${cm(p.adjust[0])} to ${cm(p.adjust[1])} (adjustable)` : cm(p.h)));
  lines.push(`- legs: ${legs.length ? `${legs.join(', ')} tall; base.h for legs is one of these` : 'any height from 3 cm to 40 cm'}`);
  const cas = of('castor').filter(p => typeof p.h === 'number');
  const hs = [...new Set(cas.map(p => p.h))].sort((a, b) => a - b).map(h => { const c = cas.filter(p => p.h === h), load = Math.min(...c.map(p => p.load ?? Infinity));
    return `${cm(h)} high${isFinite(load) ? ` carrying ${load} kg each` : ''}`; });
  lines.push(`- castors: ${hs.length ? hs.join('; ') : 'any maker\'s, 6 cm high'}; Kobo picks the ones that carry the piece and sets base.h`);
  const hd = [...new Set(of('handle').map(p => p.centres).filter(v => typeof v === 'number'))].sort((a, b) => a - b);
  lines.push(`- handles: ${hd.length ? `${hd.map(mm).join(', ')} between their two screws` : 'any maker\'s'}; Kobo picks the longest that leaves 2 cm of front each side`);
  const kn = of('knob')[0];
  lines.push(`- knobs: ${kn && typeof kn.dia === 'number' ? `${mm(kn.dia)} across` : 'any maker\'s'}`);
  // the lights: all on one plug-in driver, which takes its strips' watts with a fifth to spare (LED_SPARE in src/hardware.js)
  const strip = of('led').find(p => p.type === 'strip'), drv = of('led').find(p => p.type === 'driver');
  const wpm = strip && typeof strip.wPerM === 'number' ? strip.wPerM : 9.6, tones = strip && strip.tones ? Object.keys(strip.tones) : [];
  const most = drv && drv.byWatts ? Math.max(...Object.keys(drv.byWatts).map(Number).filter(isFinite)) : null;
  lines.push(`- LED strips: 24 V, ${wpm} W a metre${tones.length ? `, ${tones.join(' and ')} white from their maker (any other tone from any maker)` : ''}; one under the board above each lit row, cut to its width, all on one driver${most ? ` of at most ${most} W, so at most about ${Math.floor(most / 1.2 / wpm)} m of strip in all` : ''}; Kobo cuts them and picks the driver`);
  return lines.join('\n');
}

/* TYPICAL SIZES: the kinds of piece Kobo can make, with the sizes IKEA España sells them in (src/data/ikea-es.json, the products'
   own sizes): the 10th to the 90th percentile of each of width, depth and height, and the middle one, by the kind word in the
   products' names. Facts about what's sold, for the sizes the model assumes and the options it offers; nothing from IKEA's
   booklets. A kind with fewer than 5 products is left out. */
const TYPICAL_KINDS = [['bedside table', /mesita de noche/], ['chest of drawers', /c[óo]moda|cajonera/],
  ['bookcase', /estanter[ií]a(?! de pared)|librer[ií]a/], ['TV bench', /mueble tv/]];
export function typicalSizes(products = []) {
  const q = (a, f) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.round(f * (s.length - 1))))]; };
  const n = (m) => Math.round(m * 100);
  return TYPICAL_KINDS.map(([kind, re]) => {
    const g = products.filter(p => typeof p.name === 'string' && re.test(p.name.toLowerCase()) && [p.w, p.d, p.h].every(v => typeof v === 'number' && v > 0));
    if (g.length < 5) return null;
    const [w, d, h] = ['w', 'd', 'h'].map(k => g.map(p => p[k]));
    return `- ${kind} (${g.length} products): usually ${n(q(w, 0.5))} × ${n(q(d, 0.5))} × ${n(q(h, 0.5))} cm; from ${n(q(w, 0.1))}–${n(q(w, 0.9))} wide, ${n(q(d, 0.1))}–${n(q(d, 0.9))} deep, ${n(q(h, 0.1))}–${n(q(h, 0.9))} high`;
  }).filter(Boolean).join('\n');
}
const HARDWARE_TEXT = hardwareText(Array.isArray(hardware.parts) ? hardware.parts : []);
const TYPICAL_TEXT = typicalSizes(Array.isArray(ikea.products) ? ikea.products : []);

/* KOBO'S NUMBERS: what the app worked out for the design as it is (src/hardware.js, designFit), kept only as numbers in range. */
const FIT = { runnerLen: [0.1, 1.5], reach: [0, 1.5], behind: [0, 1.5], legH: [0, 0.5], castorH: [0, 0.3], pullCentres: [0.01, 1], kg: [0, 500] };
/* The space a piece must fit, as the API takes it: { w, d, h } in metres, each 5 cm to 20 m, only the sizes given; null for none.
   drawers: the least depth Kobo's runners let drawers have (src/design.js, drawersNeed), kept only with a d it's more than. */
export function readSpace(sp) {
  if (!sp || typeof sp !== 'object' || Array.isArray(sp)) return null;
  const num = (v, lo, hi) => typeof v === 'number' && isFinite(v) && v >= lo && v <= hi;
  const out = Object.fromEntries(['w', 'd', 'h'].filter(k => num(sp[k], 0.05, 20)).map(k => [k, sp[k]]));
  if (out.d !== undefined && num(sp.drawers, 0.05, 2) && sp.drawers > out.d) out.drawers = sp.drawers;
  return Object.keys(out).length ? out : null;
}
export function readFit(f) {
  if (!f || typeof f !== 'object' || Array.isArray(f)) return {};
  return Object.fromEntries(Object.entries(FIT).filter(([k, [lo, hi]]) => typeof f[k] === 'number' && isFinite(f[k]) && f[k] >= lo && f[k] <= hi).map(([k]) => [k, f[k]]));
}
function fitText(f) {
  const out = [];
  if (f.runnerLen !== undefined) out.push(`- the drawers' runners are ${cm(f.runnerLen)} long${f.reach !== undefined ? `: the drawers reach ${cm(f.reach)} back from the front` : ''}${f.behind !== undefined ? `, leaving ${cm(f.behind)} behind them` : ''}`);
  if (f.legH !== undefined) out.push(`- legs ${cm(f.legH)} tall`);
  if (f.castorH !== undefined) out.push(`- castors ${cm(f.castorH)} high`);
  if (f.pullCentres !== undefined) out.push(`- handles ${mm(f.pullCentres)} between their screws`);
  if (f.kg !== undefined) out.push(`- it weighs about ${Math.round(f.kg)} kg empty`);
  return out.join('\n');
}

/* When the model asks before it draws anything (the owner, 2026-12-03: "ask for missing information before starting, like the depth, to
   get it right the first time"). Asking costs the person nothing (their answers go back as a free round of the same Send) but it
   costs them a step, so it is kept for what a wrong guess would waste: sizes, and changes that would undo something they set.
   Everything with a sensible default (boards, runners, knobs, legs) is chosen and said in assumptions instead. This list is the
   policy: tune it here, and run the evals after (tests/design-evals.mjs has cases that should ask and cases that shouldn't). */
export const ASK_FIRST = `ASK FIRST, drawing nothing, only when a wrong guess would waste the person's time: set "ask_first": true, leave the patch empty, and ask (at most 3 questions, each with 2 to 4 short options and the one you'd pick as its default):
- a NEW piece whose width, depth or height they didn't write or show on a picture: one question for the missing sizes, with typical sizes for that kind of piece as options. A new piece's starting design is only Kobo's placeholder: its sizes are never theirs;
- a change that can only be made by changing something they didn't ask to change (the piece's size, the other rows, the base): the ways it can be done, as options ("Make it 5 cm taller", "Make the top drawers shorter");
- a request you can't tell how to read ("make it nicer"): what they mean, with a few likely readings;
- what they asked for that THE SPACE can't take (drawers, when it says it's too shallow for them): what to have instead, as options, with any other questions in the same round.
Never ask about what has a sensible default (the board, the runners, the hinges, the knobs, the legs, the lights' white): choose it and say so in assumptions. When ANSWERS are given, never ask first again: draw it with them.`;

const RULES = `You turn what a person writes about a piece of furniture into changes to a DESIGN for Kobo, a home planner that makes furniture from boards. Kobo, not you, works out every part, cut, hole position, drawer box and price from the design. Never compute those.

THE DESIGN (lengths in metres):
{
  "size": {"w": across the front, "d": front to back, "h": floor to top},
  "base": {"type": "legs" | "plinth" | "castors" | "none", "h": its height},   (legs: a height from HARDWARE; plinth 0.04 to 0.2; castors: Kobo sets h; none 0)
  "board": {"main": a ref from BOARDS for the box and drawers, "back": a ref from BOARDS for the back and drawer bottoms},   (null: Kobo's default, 18 mm pine and 3 mm hardboard)
  "rows": [{"h": "1fr" or metres, "fill": "drawer" | "open" | "door" | "closed"}],   (the body from the TOP down, at most 8; "2fr" is twice a "1fr"; rows in metres keep their height and the fr rows share the rest)
      a "door" row may also have "opens": "down" or "fold" (left out: doors hung on their side), "doors": 1 or 2 (left out: one door up to 60 cm across inside, a pair over), "hinge": "left" or "right" (the side a single door hangs on; left out: left), "shelves": 1 to 3 (shelves behind the doors)
      "opens": "down": one flap across the whole row, hinged along its bottom edge, that falls open until it's level and rests on stays (a drop-down desk, a bar); no "doors" or "hinge"
      "opens": "fold": folding doors, each two leaves that fold flat against each other as it opens, so it swings out half as far; "doors" is how many folding doors (left out: one up to 120 cm across inside, a pair over)
      an "open" or "door" row may have "led": true (an LED strip under the board above it, lighting the row; never on a drawer row)
      a "closed" row is shut by a fixed board across its front that never opens; it takes only "h"
  "runners": a key of RUNNERS,
  "hinges": a key of HINGES,   (the doors' hinges)
  "ledTone": "warm" | "neutral" | "cool",   (the LED strips' white; warm unless they say)
  "drawerLen": null or metres,   (how long the drawers are, front to back; null: as long as the piece's depth allows)
  "pull": "knob" | "handle" | "none",   (on the drawers, doors and lid; none only when the drawers' runners and the doors' hinges push to open and there's no lid)
  "lid": true or left out,   (the top lifts up and back: a strip at the back stays fixed and the rest is a lid on a piano hinge, held open by stays; HARDWARE says what it needs)
  "holes": [{"on": "top" | "bottom" | "back" | "left" | "right", "u": metres or "center", "v": metres or "center", "dia": metres}]   (at most 6)
}
Where a hole is: on the top and the bottom, u from the left side and v from the FRONT edge; on the back, u from the left side as you face the piece and v up from the FLOOR; on the left and right sides, u from the front edge and v up from the floor. "center" is the middle of that board.

ANSWER WITH ONE JSON OBJECT AND NOTHING ELSE:
{
  "patch": [RFC 6902 operations on the design, only "add", "replace" and "remove"],
  "ask_first": false, or true when you ask before drawing (see ASK FIRST),
  "name": a short name for the piece in the person's language when it's a new piece, else null,
  "assumptions": [each choice you made that the person didn't state, one short sentence each],
  "questions": [{"ask": a question, "options": [2 to 4 short answers], "default": the answer the patch already uses, or with ask_first the option you'd pick}],   (only what changes the piece a lot and can't be inferred; at most 3)
  "unsupported": [what they asked for that the design can't express, one short sentence each],   (sliding, rolling, lifting or glass doors, doors that cover the box's front, columns, curves, a material not in BOARDS, legs of a shape, coloured or sensor lights, lamps...)
  "seen": how many of the PICTURES you could actually see (0 if none came through), or null when none were sent
}

RULES
- Change only what the person asked for; leave the rest of the design as it is. What they asked for that the design can't express goes in unsupported and changes nothing else: never stand something else in for it.
- Three sizes given without saying which is which are width × depth × height; say so in assumptions.
- "Top" is the top face of the piece, "back" the back panel, "middle" across a face is "center".
- "Wood" with no kind: keep the board as it is and say so. A wood or material not in BOARDS: the nearest board in BOARDS, and say in unsupported what you couldn't do.
- Drawers need openings at least 9 cm high, boxes at least 15 cm wide (with side runners, a piece about 21 cm wide or more: the checks say exactly), and runners as long as HARDWARE has. A low piece suits short legs or a plinth.
- A new piece's sizes they didn't give: TYPICAL SIZES for its kind ("usually"), and their ranges for the options you offer.
- THE SPACE, when it's given, is where the piece goes: keep size.w, size.d and size.h within it, whatever else changes (Kobo's checks refuse a piece that sticks out). It's the most the piece may be, not a size to fill: make it as wide, deep or high as the space only when the words ask for that ("the alcove", "wall to wall", "the whole wall", "fill it", "as wide as"); for the other sizes they didn't give, TYPICAL SIZES for its kind that fit in it. When it says it's too shallow for drawers, draw none (doors, open or closed rows instead), and if they asked for drawers say so in unsupported.
- "No legs" or "on the floor": base type "none", unless they ask for a plinth. "On wheels", "castors", "rolling": base type "castors".
- "Handles" or "a bar": pull "handle"; "knobs": "knob".
- "Doors", "a cupboard", "closed storage", "behind doors": a row with fill "door"; it needs at least 20 cm of height. Kobo's doors sit inside the box's front on concealed hinges. Doors that close gently: hinges "soft"; doors with no knobs that open with a push: hinges "push" (and pull "none" when nothing else needs a knob).
- "A desk that folds down", "drop-down", "a flap", "a bar that opens": "opens": "down" on that door row (HARDWARE says what a flap needs). "Folding", "bi-fold", "zig-zag" or "concertina" doors, or doors that mustn't swing out far: "opens": "fold". Doors that lift up, slide or roll go in unsupported.
- "A lid", "opens from the top", a chest, a blanket box, a storage bench, a box behind a sofa: "lid": true, its top row "closed" (or "open" when they want to see in from the front, never drawers, doors or a light) and a knob or handle to lift it by. A lid is the whole top, never a front: a front that lifts up is still unsupported. A closed top row under a lid is reached only from above, so keep it shallow enough for a hand to reach its bottom through the lid: on a tall or thin piece (a console behind a sofa) end it partway down, with a closed or open row under it.
- A front that never opens (fixed, blank, a side nobody can reach): fill "closed".
- A piece that opens from one of its ends, not its long side (the ends of a console between a sofa and a wall): make that end its front, so "w" is the end's width and "d" its length, and say in assumptions that it stands turned in the room.
- Several pieces or modules at once: draw the one they're changing (the first, if it's new) and say in unsupported that each other one is made as its own piece.
- "Lit", "lights", "LED", "a light inside": "led": true on the open or door rows they mean (all of them when they don't say which). "Warm" or "cosy" light: ledTone "warm"; "neutral": "neutral"; "cold", "cool" or "daylight": "cool". Kobo lights a row with a 24 V strip under the board above it, all on one plug-in driver and a switch; coloured (RGB) lights, lights a door or a sensor switches on, and lamps or spotlights go in unsupported.
- A hole in the back behind a drawer would catch the cable: put cable holes in the top near the back, or in the back behind an open row.
- A hole in the top of a piece whose top row is drawers must clear the drawers, or a cable through it drops in: set drawerLen to at most the hole's v minus its radius minus 0.03 (KOBO'S NUMBERS say how far back the drawers reach now), and say so in assumptions.
- KOBO'S NUMBERS are worked out by Kobo for the design as it is: use them, never your own sums.
- Inches and feet: convert to metres.
- PICTURES may come with the words: a piece they like, a sketch or drawing with its sizes, the space it goes in. Use sizes written on them. Never take a size from a photo alone: keep the size they wrote or the design's, and say so. Say in assumptions what you took from each picture ("From the picture: three drawers with round knobs"). What a picture shows that the design can't express (sliding or glass doors, curves, carving, a colour or finish) goes in unsupported. Say in "seen" how many you could actually see; never guess what is on a picture you can't see.
- Write assumptions, questions, options and unsupported in the language of WHAT THE PERSON WROTE (English words: English), never in the language of a shop or maker named here.
- If ERRORS are given, your last change broke Kobo's checks: answer with a patch on the design as it is now that fixes them and still does what was asked, and with the assumptions of the whole request as the piece will now be (they replace your last ones). If the only fixes change something they didn't ask to change, ask first instead.

${ASK_FIRST}`;

/* A new piece from a picture is measured before it's drawn (tests/bench, 25 December 2026). The model writes its answer from the start to
   the end: with the patch first, 75 of 87 answers left every row as high as the next, and Kobo's own legs and knobs came back whenever
   it didn't say there were none. So what it reads comes first, as "look", which readDesign passes over, and the patch is made from it.
   What the picture shows comes before that: told only to draw what it read, it drew the gap a bookcase goes in, and the drawers of a
   chest whose handles were all they wanted. It says where each line is, not how much of the height a row takes: asked for percentages,
   it guesses round ones that suit the kind of piece. A change to a piece, and words with no picture, are asked without it. Run the
   bench before changing it. */
const LOOK_FIRST = `LOOK FIRST. Before you write the patch, say what the picture shows, and measure it there when it's the piece to make. Start your JSON with that, as "look":
{
  "look": {
    "shows": "piece" | "place" | "example",   (piece: the one to make, as it is or with changes; place: where it goes, a gap, a wall, a window; example: something else they own or like, to match or to take one thing from: its handles, its legs)
    "stands_on": "legs" | "plinth" | "castors" | "floor",   (floor: its sides go straight down to the floor)
    "rows": ["drawer" | "door" | "open" | "closed", ...],   (from the top down)
    "lines": [the piece's top, where each row ends and the next begins, where the last row ends, the floor],   (how far down the picture each one is, in thousandths: 0 is the picture's top edge and 1000 its bottom edge; all read down the same upright edge of the front, the one nearest to you)
    "pulls": "knob" | "handle" | "none"   (none: nothing on the fronts to pull)
  },
  "patch": ...
}
A "place" or an "example" has "shows" and nothing else: the words say what to make, as they would with no picture, and you take from it only its written sizes or the one thing they point at.
For a "piece", one row is one line of fronts, or one open space, however high it is: a pair of doors side by side is one row, and so is a door as high as the piece. So "lines" has two more numbers than "rows" has rows. Read each line where it is in the picture, one by one: rows are often not the same height. A bar across the top of a front is a drawer's handle; an upright bar by a front's edge is a door's.
Then its patch makes the design say exactly what you read, with the changes the words ask for, and leaves nothing to what the design starts with:
- "/rows", always: every row you read, its "h" the difference between the two lines it lies between, divided by a hundred: from 212 to 430 is "2.2fr";
- "/base", always: its type, and its h in metres: size.h times the last difference, divided by the difference between the first line and the last; {"type": "none", "h": 0} for floor;
- "/pull", always; when it's "none", "/runners" and "/hinges" are both "push".
In assumptions give heights in cm (in inches when they wrote inches), never in fr, lines or thousandths.`;

/* A picture with no size came back at the size Kobo starts a new piece with, every time. The rules ask first about a size nobody gave
   (ASK_FIRST), but the one about pictures says to keep the design's. So the sizes are written down first, each only if somebody wrote it,
   and one that's missing is asked for. Not said where asking is no use: with the answers there, for a space the app has measured, or
   from Ask Kobo's chat, which has asked already. Nor when the words give all three sizes (sized): said to every picture, it made the
   pieces that had theirs come out worse (94 of 126 right in the bench, from 103, their heights further off). */
const NUM = '\\d+(?:[.,]\\d+)?(?:\\s*(?:mm|cm|m|in|inch(?:es)?|ft|["”″\'’]))?', BY = '\\s*(?:[×x*]|by|por)\\s*';
const THREE = new RegExp(NUM + BY + NUM + BY + '\\d', 'i'), EACH = ['wide|width|across|ancho|anchura', 'deep|depth|fondo|profundo|profundidad', 'high|height|tall|alto|altura']
  .map(w => new RegExp(`${NUM}\\s*(?:\\w+\\s+)?(?:${w})\\b|\\b(?:${w})\\b\\D{0,12}\\d`, 'i'));
/* Whether the words give width, depth and height: three numbers joined ("80 × 45 × 90 cm", "80 por 45 por 90"), or a number by each one's
   own word ("30 inches wide, 18 deep and 40 tall", "ancho 80, fondo 45, alto 90"). */
export const sized = (text) => THREE.test(text) || EACH.every(re => re.test(text));
const withSizes = (look) => look.replace("\n  },\n  \"patch\": ...\n}\n", () => `
  },
  "sizes": {"w": metres or null, "d": metres or null, "h": metres or null},   (how big to make the piece: what the words say, else what's written on the picture, on the piece or on the place it goes in. When both say, the words win, with no question. When the words leave it to you ("you choose", "any size"), the size that kind of piece usually is, and say so in your assumptions. Else null: never a size you judge by eye, and never the starting design's, or one worked out from it ("twice as wide"): that's only Kobo's placeholder)
  "patch": ...
}
When any of "sizes" is null, draw nothing and ask first: "patch": [], "ask_first": true, and a single question that covers all the sizes that are null. Its options are sizes that kind of piece usually comes in, shaped like the one in the picture (tall and narrow, if that's what it is), never the starting design's. For a place, ask how big the place is, with "options": [] and "default": "": only they can measure it.
`);

/* What a piece on the wall needs said, and only when the words or the design may be about one (WALL_SAID): everything else is asked
   just as it was before Kobo hung anything. Sent with every piece, "leave its height out, Kobo has a usual one" taught the model to
   guess the other sizes too (it asked for a missing size 6 times in 20 where it had asked 12), and "wall" among the bases, or only in
   LOOK_FIRST, made it read pictures worse (the bench, 26 December 2026: 135, 134 and 140 of 177 right, where 149 were without it the
   same hour). So a picture of a wall shelf with no such words is still drawn standing.
   The plugs' own loads are in it (hwWall in src/hardware.js): Kobo counts the plugs. */
const WALL_SAID = /wall|float|hang|hung|mount|above|over |pared|paret|flot|volad|colg|penj|susp|encima|sobre|damunt|mur\b|wand/i;
export function wallText(parts) {
  const plug = parts.find(p => p.kind === 'plug'), L = plug && plug.loads, kg = (k) => (L && typeof L[k] === 'number' ? L[k] : null);
  return `ON THE WALL\n- "base" may also be {"type": "wall", "h": how high its underside is above the floor, 0.05 to 2.4}: it hangs on the wall, with nothing under it. Its size.h is then the piece's own height, not from the floor, and a hole's v is up from its own bottom. When a picture shows it, its "stands_on" is "wall", and its "/base" {"type": "wall"} with no h worked out.\n- "Floating", "wall-hung", "wall-mounted", "on the wall", "hangs", "over the desk", "above the sofa", "colgado", "flotante", "de pared", "penjat": base type "wall". Its h: what they say; for a shelf or a wall cupboard with no height said, leave h out of the patch, Kobo hangs it at its usual height; for a piece that usually stands (a bedside table, a TV unit, a desk, a chest), the height of its top when it stands less its own height (a bedside table's top is at about 0.5: one 0.25 high hangs at "h": 0.25). A piece that hangs never has legs, a lid or a drawer deeper than its box; say in unsupported that Kobo can't put a lid on it yet. Its lights have no cable: they charge by USB and hold on by magnets. "led": true on an open or door row lights it, and "under": true at the top of the design ("/under") puts one under the piece, shining down ("luz debajo", "a light underneath").
- A floating shelf (one board to put things on, no fronts, nothing under it): base "wall", size.h 0.07 to 0.1 (its thickness), size.d 0.15 to 0.25, and one row, {"h": "1fr", "fill": "closed"}: Kobo makes it hollow and hides what holds it. Two or three floating shelves are as many pieces: draw one. A wall shelf with compartments, or a wall cupboard, is base "wall" with its rows ("open", "door", "drawer"), size.d 0.2 to 0.35, its top row never "closed".`
    + (kg('concrete') ? `\n- What holds it: wall plugs that each hold ${kg('concrete')} kg in concrete, ${kg('brick')} kg in solid brick, ${kg('hollow')} kg in hollow brick and ${kg('plasterboard')} kg in plasterboard; a deep piece pulls several times its weight on them, so keep one that hangs shallow; Kobo counts them, places them and says what each wall takes` : '');
}
const WALL_TEXT = wallText(Array.isArray(hardware.parts) ? hardware.parts : []);

/* The same for words with no picture (the owner, 26 December 2026): told only by ASK_FIRST, the model drew a new piece with no sizes at
   the placeholder's in 109 of 126 tries. Said when a new piece's words don't give all three and nothing else does, so every request
   that has its sizes goes word for word as it did. */
const WORDS_SIZES = `SIZES FIRST. Start your JSON with "sizes": {"w": metres or null, "d": metres or null, "h": metres or null}: how big to make the piece, each only when the words say it. "Narrow", "low" or "big" isn't a size. When the words leave it to you ("you choose", "any size"), or it's a floating shelf's thickness, the size that kind of piece usually is, and say so in assumptions. Else null: never TYPICAL SIZES' and never the starting design's, which are only Kobo's placeholder.
When any of "sizes" is null, draw nothing: "patch": [], "ask_first": true, and one question for all the sizes that are null, in the language of the words. Its options are 2 to 4 whole sizes, width × depth × height in cm (or in inches, if they write inches), each with the sizes they gave kept as they gave them, high enough for every drawer, door and shelf they asked for, and of the kind of piece they describe: its usual size first, as the default.`;

/* What goes side by side (the owner, 27 December 2026: "Ok do all", on what the fourteen real pieces were missing). Said only when the
   app asks for it (columns: src/design.js, columnsSaid: their words, a piece that has some, or an answer that said it couldn't), so
   every other request goes word for word as it did. columns: true. */
const RAIL_SAID = /wardrobe|cloth(?:es|ing)|\bcoats?\b|jacket|hanger|hanging (?:rail|space|clothes)|\bdress(?:es)?\b|armario|ropero|\bropa\b|percha|perchero|abrigo|chaqueta|camisa|vestido|colgar|armari\b|\broba\b|penjar/i;
const RAIL_TEXT = `A HANGING RAIL
- An "open" or a "door" row may also have "rail": true (and so may a column, where there are columns): a bar across it just under the board above, for clothes on hangers. A row with a rail has no "shelves": shelves for the same piece go in a row above or below it.
- Give one when clothes hang in it: a wardrobe for clothes, "armario ropero", "for coats", "to hang shirts", "barra para colgar". A cupboard for anything else, or a chest of drawers, gets none, and "a wardrobe with shelves" only its shelves.
- A rail spans at most 1.15 inside: in a wider piece, split the row into columns, each with its rail.
- It needs size.d at least 0.5 (a hanger is 0.43 wide). When they give less, keep their size and no rail, and ask or say so.
- The row's height, in metres: at least 0.9 for shirts and jackets, 1.3 for coats and dresses. The rest of the height is drawers or shelves.`;
// a seat in a taller piece, "narrow" and "the bottom half": each said only with the words that call for it, like the rest above
const SEAT_SAID = /\bseats?\b|\bsit\b|\bsitting\b|\bbench\b|hall ?(?:stand|tree)|asiento|sentarse|\bbanco\b|\bbanqueta\b|\bseient\b|\bseure\b|\bbanc\b/i;
const SEAT_TEXT = `A SEAT IN A TALLER PIECE
- A hall stand or a cupboard with a bench in it: the board you sit on is the one UNDER an "open" row, and that row has "seat": true. It is never a "closed" row, which would be a sealed box.
- The seat is as high as the rows under it and the base together: for a seat at 0.45 on legs of 0.1, the rows under it add up to 0.35. When they give no height, 0.45.
- The open row over the seat is at least 0.9 high, to sit in. Hooks go above it, on a "closed" row (see COAT HOOKS, when it's there).
- What's under the seat is open rows, doors or drawers, as they say. A seat more than 0.45 or so wide needs a board under its middle: split the row under it into columns.
- A low bench that is only a seat (0.6 high or less) needs none of this: its top is the seat.`;
const NARROW_SAID = /\bnarrow\b|\bslim\b|\bshallow\b|estrech[oa]|poco fondo|\bestret[ae]?\b/i;
const NARROW_TEXT = `"NARROW", "SLIM", "ESTRECHO": of a sideboard, a console, a shoe cabinet, a chest or a hall piece it's the depth, so size.d is 0.35 at most (0.3 for a console or a shoe cabinet) unless they give it; of a column, a bookcase or a tall cupboard it's the width, 0.45 at most.`;
const HALF_SAID = /\bhalf\b|\bthird\b|\bmitad\b|\btercio\b|\bmeitat\b|\bterç\b/i;
const HALF_TEXT = `"THE BOTTOM HALF", "LA MITAD DE ABAJO", "the top third": that share of the body's height, whatever else is in it. With four shelves over a door on the bottom half: four open rows of "1fr" and the door "4fr".`;
const DESK_SAID = /\bdesks?\b|workstation|writing table|dressing table|\bvanity\b|escritorio|tocador|mesa de (?:trabajo|estudio|ordenador)|\bescriptori\b|\bknees?\b|rodillas|genolls/i;
const DESK_TEXT = `DESKS
- Kobo makes a desk with room for your knees: the last row is split into columns, and the one people sit at is {"w": "2fr", "fill": "open", "knee": true}: nothing in it, no board under it, open down to the floor. What stands beside it (drawers, a door, open shelves) is the other column or columns. With nothing beside it, the last row itself is "open" with "knee": true.
- Knee space is at least 0.6 high and 0.5 wide, 0.6 or more when the size allows it. A desk is 0.72 to 0.76 high and stands on its boards: "base" {"type": "none"}, never legs, castors or a plinth.
- "Three drawers on the right": one row, {"fill": "cells", "cells": [{"w": "2fr", "fill": "open", "knee": true}, {"w": 0.35, "fill": "drawer", "drawers": 3}]}. "On both sides", "drawers on one side and a door on the other", "cajones a un lado y una puerta al otro": the knee space is in the middle, [{drawer column}, {knee}, {door column}]. A shallow drawer over your knees leaves less than 0.6 of height, so only when they ask for it: a row of its own above, 0.1 high.
- A tray that slides out for a keyboard, when they ask for one: "tray": true beside "knee": true. It hangs under the desk's top. A drop-down desk is a flap ("opens": "down"), with no knee space.`;
// doors that slide, in English, Spanish and Catalan; a tray, a shelf or a drawer that slides out isn't one
export const SLIDE_SAID = /\bsliding\b(?! (?:out|tray|shel|drawer|keyboard))|\bdoors?\b[^.;]{0,40}\bslid(?:e|es)\b|\bslid(?:e|es)\b[^.;]{0,20}\bdoors?\b|\bbypass doors?\b|corredera|corrediza|deslizante|puertas? que se desli[sz]an?|corredis+[ae]|lliscant/i;
const SLIDE_TEXT = `SLIDING DOORS
Kobo makes doors that slide, whatever the rules above say about sliding doors being unsupported. Never put them in unsupported.
- On a door row: {"h": "1fr", "fill": "door", "opens": "slide", "shelves": 1}. Two doors, one passing in front of the other, across the whole width; "doors": 3 for three, else leave "doors" out. Never "hinge".
- With something different behind each door, split the row and slide the doors over all of it: {"h": "1fr", "fill": "cells", "opens": "slide", "cells": [{"w": "1fr", "fill": "open", "rail": true}, {"w": "1fr", "fill": "open", "shelves": 3}]}. Every column behind them is "open", and each has its own "shelves": 1 to 3 or "rail": true: a rail in one and shelves in the next can stand behind the same doors, so never say they can’t. One wider than 1.2 is better split like this: the board in the middle holds up the top.
- No drawers behind them yet: put drawers in a row of their own above or below, and say so in unsupported only when they asked for them behind the doors.
- The two doors take 0.05 to 0.07 of the depth, so size.d is at least 0.3, and 0.6 or more when clothes hang behind them. A row with them is at least 0.28 high, and the piece at least 0.55 wide.
- They go across a whole row, never over one column of a split row: when they ask for them beside something else, draw that column as doors and say so in unsupported.
- They open with a round pull sunk into each door, which Kobo adds: leave "pull" as it is, and never say they have knobs or handles. They can't have push-to-open or soft close.
- To change doors that are there into sliding ones, set "opens" to "slide" and take "hinge" and "doors" away.`;
const FIXED_SAID = /\bhooks?\b|towel|\bpegs?\b|coat (?:rack|stand)|hall ?(?:stand|tree)|percha|perchero|gancho|colgador|toall|penja-?robes|penjador|ganxo|tovall/i;
const FIXED_TEXT = `COAT HOOKS AND TOWEL RAILS
- The design may also have "fixed": [{"what": "hooks" | "towel", "on": "left" | "right" | "front", "v": metres up from the floor or null for the usual height, "n": how many hooks}] (at most 4): bought ones, screwed to the outside. Add one with {"op": "add", "path": "/fixed", "value": [...]}.
- "front" needs a row or a column with "fill": "closed" at that height: its board is what they're screwed to. A coat rack or a hall stand has a closed row 0.3 or more high for its hooks, at about 1.6 to 1.7 from the floor, over what else it has. On "left" or "right" they need no row.
- Hooks are at least 0.1 apart: a line of them on a front takes 0.1 of its width each, on a side 0.1 of size.d each. A towel rail is 0.45 long, or 0.28 where 0.45 doesn't fit (size.d on a side).
- Only when they ask for hooks, pegs or a towel rail. Never say they're unsupported.`;
const COLUMN_TEXT = `COLUMNS
Kobo can put things side by side, whatever the rules above say about columns being unsupported: a row can be split into 2 to 4 columns, with an upright board between each two.
{"h": "1fr" or metres, "fill": "cells", "cells": [{"w": "1fr" or metres, "fill": "drawer" | "open" | "door" | "closed"}, ...]}   (from left to right as you face it; "2fr" is twice as wide as "1fr")
      a "drawer" column may have "drawers": 2 to 5 (that many, one above the other, of the same height; left out: one)
      a "door" column may have "doors": 1 or 2, "hinge": "left" or "right" and "shelves": 1 to 3, as a door row
      an "open" column may have "shelves": 1 to 3
      a split row takes no "led", "opens", "doors" or "shelves" of its own: they're its columns'. Flaps and folding doors take a whole row
- Everything side by side over the same height is ONE row: "three drawers on the left and a door on the right" is one row of two columns, {"fill": "drawer", "drawers": 3} and {"fill": "door"}. "Two drawers over two doors" is a row with two drawer columns, then a row with two door columns (or one door row with "doors": 2, when nothing says there's a board between them).
- "Six drawers in two columns", "a 3 × 2 chest": three rows of two drawer columns. "Four cubes, 2 × 2": two rows of two open columns.
- Three or four doors side by side: columns, a door or a pair in each ("four doors": two columns with "doors": 2).
- Columns that hold a different number of things still share their rows. Several open spaces one above the other are one "open" with "shelves" (two spaces: 1, three: 2), several drawers one "drawer" with "drawers", so that every column has as many parts as the others: "two open spaces over a door on the left, a tall door over three drawers on the right" is two rows, [open with "shelves": 1, door] and [door, drawer with "drawers": 3]. Never add a door, a drawer or a space they didn’t ask for to fill a row.
- Columns that say nothing about their width are the same width. A drawer's column is at least 0.22 wide, a door's at most 0.6 for one door.
- Only what they ask for beside something is in columns; the rest of the rows go right across. Never write in unsupported that columns, or things side by side, can't be made.`;
/* The same for a picture, measured before it's drawn (LOOK_FIRST): how it says what stands beside what. */
const COLUMN_LOOK = `In "rows", what stands side by side over the same height, with an upright board between, is a list from left to right: ["door", "drawer"]; a drawer column of several is "3 drawers" in it. A pair of doors that meet with no board between is one "door". For each such row give "across" too: {"across": [[the piece's left edge, each upright between two columns, its right edge], ...]}, in thousandths of the picture's width, one list for each row that has columns, from the top. In the patch each column's "w" is the difference between the two it lies between, divided by a hundred ("3.1fr").`;

/* A colour or a wood's look: Kobo puts it on the finished piece as work (src/restyle.js, designFinish), so the model says only which,
   and only when the words name one. */
const COLOUR_SAID = /\b(?:colou?r(?:s|ed)?|white|black|gr[ea]y|blue|navy|green|sage|mint|olive|red|yellow|mustard|pink|orange|terracotta|purple|lilac|brown|cream|beige|ivory|paint(?:ed)?|lacquer(?:ed)?|oak|walnut|beech|ash|maple|cherry|teak|rustic|dark wood|light wood|ral|color(?:es)?|blanc[oa]s?|negr[oa]s?|gris(?:es)?|azul(?:es)?|verdes?|roj[oa]s?|amarill[oa]s?|rosa|naranja|morad[oa]s?|marr[oó]n(?:es)?|crema|pint(?:ad[oa]s?|ar|alo|ala)|lacad[oa]s?|roble|nogal|haya|fresno|arce|cerezo|teca|r[uú]stic[oa]?|blancs?|blanques?|negres?|blau|blava|verda?|vermella?|groga?|taronja|roure|noguera|faig|freixe)(?![\p{L}\d])/iu;
const FINISH_ON = /^(?:all|fronts|top|rows\/\d{1,2}(?:\/cells\/\d)?(?:\/(?:left|right))?)$/;
const COLOUR_TEXT = `COLOUR
Kobo can finish the piece, whatever the rules above say about a colour being unsupported. Add to your JSON:
"finish": [{"on": "all", "fronts" (its drawers and doors), "top" (its top board) or one front by its place in the design ("rows/1", "rows/1/cells/0", and "/left" or "/right" after it for one of a pair of doors), "is": "paint" | "wood" | "oil" | "varnish" | "none", "colour": "#rrggbb", as it looks, "name": the colour or wood in their words, without what it's on ("black", "sage green", "walnut")}]
At most four: "all" first, then only the parts the words give a colour or a wood of their own. "White with an oak top": "all" paint white, "top" wood oak. "White with a wooden top", "blanca con la tapa de madera", no kind of wood: "all" paint white and {"on": "top", "is": "none"}, the board left bare; without it the top would be painted too. "One blue door", "the bottom drawer in green": that front by its place. "With oak fronts": "fronts". "wood": the look of a wood that isn't in BOARDS (oak, walnut, rustic brown wood), which Kobo wraps on; "wood" or "natural wood" with no kind is the board as it is, with no finish; a wood in BOARDS is board.main and no finish. Leave board.main as it is for paint. Never write a colour or a wood that's in "finish" in assumptions or unsupported. A colour or wood said only of a part that can't have its own (a frame, legs, handles: "wood and black metal", "a black steel frame") is never "all": it isn't in "finish". What "finish" can't do goes in unsupported: legs, a frame, shelves or an inside of another colour or wood than the rest (the rest still gets its own), metal, glass, patterns, and, only when they wrote "solid", a solid wood that isn't in BOARDS (say it's only the look of it).`;

/* A metal frame (src/frame.js, the owner, 27 December 2026): only when the words speak of metal or of a frame. Last of the extra texts,
   as it has the last word on metal and on what "finish" is on a frame. */
const FRAME_SAID = /\b(?:metal|metallic|steel|iron|alumin\w*|tubes?|tubing|tubular|pipes?|industrial|frame|framed|clothes (?:rack|stand)|garment rack)\b|hierro|acero|met[aáà]lic|alumini|\btubos?\b|estructura|\bmarco\b|\bburro\b|\bferro\b|\bacer\b|\bweld|\bsoldad|\bsoldar/i;
const FRAME_TEXT = `A METAL FRAME
Kobo makes two kinds, whatever the rules above say about metal: four posts with boards between them, and a top on a closed leg frame at each end. When the piece they want stands on a metal frame (metal and wood shelving, an industrial bookcase, a desk or a table on metal legs, a clothes rack), add one operation, with only the fields they said or that aren't what's written here as the usual one:
{"op": "add", "path": "/frame", "value": {
  "type": "posts" (shelves, a rack, a plant stand, a bedside or side table with a shelf) | "ends" (a desk, a table, a bench, a coffee table, a console: a top on a closed frame at each end),
  "tube": "square" (the usual one) | "round" (pipe, a scaffold or plumbing look, heavy loads) | "slotted" (aluminium profile with slots, or shelves they want to move later) | "rect" (rectangular tube, as 40 x 20 mm: always welded),
  "join": "weld" when they say it's welded, or for tube of 40 mm or more; else left out: bought connectors join it, with no welding,
  "legs": "splay" (they lean in as they rise, front and back: A-shaped, splayed, slanted, tapering legs) | "lean" (only the front ones lean back: a ladder shelf, shelves deeper at the bottom) | "x" (crossed legs, only on "ends" with one board); left out for straight ones. Any of the three is welded,
  "angle": how far the legs are from upright, in degrees, only when they give an angle ("legs at 15 degrees": 15; "80 degrees to the floor": 10); else left out,
  "size": 20, 25, 30 or 40 for square, 27 or 34 for round (25, 34 or 42 when it's welded), the taller side for "rect" (30, 40, 50 or 60), only when they give the tube's size in mm; else left out: Kobo picks what holds,
  "tone": "black" (the usual one) | "white" | "grey" | "bare" (steel, silver, unpainted),
  "boards": how many boards in all, the top one included ("four shelves": 4; a desk: 1; a table with a shelf under it: 2),
  "heights": how high each board under the top is, in metres from the floor, from the highest down, only the ones they say (Kobo spaces the others); else left out: evenly spaced,
  "top": "open" only for a clothes rack, or when they say there's no board on top; then "boards" counts only the shelves they ask for, or 0,
  "rail": true for a hanging rail across the middle. A clothes rack ("burro", "perchero") is "posts", "top": "open", "rail": true, unless they ask for a shelf over the clothes,
  "brace": "cross" for diagonals across the back (a cross brace, an X at the back: welded) | "none" only when they don't want the low bar at the back
}}
Write "/size" with it, all three. Leave rows, base, pull, runners, hinges and holes alone: a frame has none of them. A change to a frame there already is to its own fields ("/frame/tone", "/frame/boards").
Never say in assumptions or unsupported how the bars run, which connectors it has, whether it's welded or at what angle its legs are: Kobo works that out and tells them. The frame's colour is "tone", never "finish"; on a frame "finish" with "on": "all" is its boards ("oak shelves on a black frame": tone "black", and "all" wood oak).
Other shapes of leg (hairpin, trestle, a single column, curved): add the nearest of the two kinds all the same (a table or a bench on hairpin legs: "ends"), and say in unsupported which shape can't be made.
No "frame" when the metal is only the handles, the knobs or the short legs of a cabinet; and none when they want drawers or doors in it: write the rows of the cabinet they need and say in unsupported that a metal frame can't have drawers or doors yet.`;

/* WHAT A PICTURE SHOWS, named before anything is drawn (the bench's pieces.mjs, 27 December 2026: the same 18 pieces came out right 34 times
   in 36 from words and 0 in 72 from a picture). The rules for metal, walls, desks and rails are sent only when the words speak of them,
   and "make this" speaks of nothing; sent every time, they made it read plain cabinets worse. So a short question of its own asks what
   kind of piece the picture shows, in a closed set of words, and the rules for that kind go with the real one (named in designPrompt). A plain
   cabinet is named as one, and is then asked for word for word as before. */
const NAME_FIRST = `You look at a picture for Kobo, which makes furniture from boards and from metal tube. Say what kind of piece it shows. A photo, a drawing or a sketch on a napkin: read all of them the same way. Answer from the picture alone: the person's words may ask for something that isn't in it (a bookcase for the empty gap it shows). Answer with JSON only:
{
  "shows": "piece" | "place" | "example",   (piece: the one they want made; place: an empty gap, a room or a wall, whatever the words ask to put there; example: something the words only want to match or take one thing from)
  "fronts": true when you see a drawer or a door on it,
  "frame": "none" | "posts" | "ends",   (does it stand on a frame of thin bars you can see through, with nothing solid at its sides? "posts": four upright posts with boards between them: shelves, a rack, a small table with a shelf. "ends": a table, a desk or a bench whose legs are joined by a bar along the floor at each end, or cross. "none": its sides are boards, solid from front to back, or it's a box on short legs)
  "legs": "straight" | "splay" | "lean" | "x",   (of that frame, seen from the side: straight up; both lean in as they rise, an A; only the front ones lean back, a ladder; crossed, an X)
  "boards": how many boards that frame holds, the top one included when there is one; bars along the floor aren't a board,
  "open_top": true when that frame has only bars at its top and no board, as a clothes rack has,
  "diagonals": true when bars cross its back from corner to corner,
  "round": true only when it's plainly round pipe, with thicker round fittings where the pipes meet; square tube is the usual, so when you can't tell, leave it out,
  "hangs": true when it hangs on a wall, with free space under it and the floor further down; or when all it is is one thin shelf, a few centimetres high, with nothing under it,
  "knees": true for a desk of boards: an open space down to the floor to sit at, with no board under it, beside drawers or a door,
  "clothes_rail": true when a bar runs across inside it just under its top or a shelf, to hang clothes on
}
Leave out whatever is false, and everything about the frame when "frame" is "none".`;
export const namePrompt = ({ text, images = [] }) => [{ role: 'system', content: NAME_FIRST },
  { role: 'user', content: [{ type: 'text', text: `WHAT THE PERSON WROTE:\n${clip(text, 600)}` }, ...images.map(url => ({ type: 'image_url', image_url: { url } }))] }];
/* The name it gave, only as far as it's one of those words; null for a plain cabinet, a place or an example, and for no answer at all. */
export function readNamed(answer) {
  let o; try { const s = String(answer || ''); o = JSON.parse(s.slice(s.indexOf('{'), s.lastIndexOf('}') + 1)); } catch { return null; }
  if (!o || typeof o !== 'object' || o.shows !== 'piece') return null;
  const frame = o.fronts !== true && ['posts', 'ends'].includes(o.frame) ? o.frame : null,          // a frame has no drawers or doors (frameWrong)
    n = Math.round(Number(o.boards)), yes = (k) => o[k] === true;
  const named = frame ? { frame, legs: ['splay', 'lean', 'x'].includes(o.legs) ? o.legs : 'straight', ...(n >= 0 && n <= 7 ? { boards: n } : {}), ...Object.fromEntries(['open_top', 'diagonals', 'round', 'clothes_rail'].filter(yes).map(k => [k, true])) }
    : Object.fromEntries(['hangs', 'knees', 'clothes_rail'].filter(yes).map(k => [k, true]));
  return Object.keys(named).length ? named : null;
}
/* The step itself, for a new piece with a picture: what it was named, null for a plain cabinet, and what it took. It has NAME_MS, as the
   drawing still has to come inside the API's 29 seconds; one that's late, fails or can't be read names nothing, and the piece is drawn as
   it was before there was a step. named: what the first round was told, sent back with the rounds after it (the app's, so cleaned again). */
export const NAME_MS = 3000;
export async function nameShown(llm, { text, images = [], mode, named }) {
  if (mode !== 'new') return { named: null };
  if (named !== undefined) return { named: named && typeof named === 'object' && !Array.isArray(named) ? readNamed(JSON.stringify({ ...named, shows: 'piece' })) : null };
  if (!images.length) return { named: null };
  try { const out = await llm(namePrompt({ text, images }), { timeoutMs: NAME_MS, naming: true }); return { named: readNamed(out && out.text), tokens: out && out.tokens }; } catch { return { named: null }; }
}
const NAMED_LEGS = { straight: 'straight legs', splay: 'legs that lean in as they rise, front and back', lean: 'front legs that lean back, a ladder', x: 'crossed legs' };
/* What was named, as a line for the real question. */
const namedSaid = (n) => (n.frame ? `a piece on a metal frame, ${n.frame === 'ends' ? 'a closed leg frame at each end' : 'four posts'}, ${NAMED_LEGS[n.legs]}${n.boards === undefined ? '' : `, ${n.boards} ${n.boards === 1 ? 'board' : 'boards'} in all`}${n.open_top ? ', open on top with no board there ("top": "open", and "rail": true when clothes would hang on it)' : ''}${n.diagonals ? ', diagonals across the back' : ''}${n.round ? ', round tube' : ''}${n.clothes_rail ? ', a hanging rail' : ''}`
  : [n.knees && 'a desk with room for your knees', n.hangs && 'a piece that hangs on the wall', n.clothes_rail && 'a hanging rail inside it'].filter(Boolean).join(', ')) + '. That was a first look: when you see it otherwise, go by what you see.';
/* What's measured in a picture of a metal frame, in place of LOOK_FIRST's rows and fronts, which it has none of. */
const LOOK_FRAME = `LOOK FIRST. The picture shows a piece on a metal frame. Before you write the patch, measure it there. Start your JSON with that, as "look":
{
  "look": {
    "shows": "piece",
    "legs": "straight" | "splay" | "lean" | "x",
    "lines": [the top of the top board (or of the top bar, when there's no board on top), the top of each board under it, from the top down, the floor]   (how far down the picture each one is, in thousandths: 0 is the picture's top edge and 1000 its bottom edge; all read down the same upright, the nearest to you)
  },
  "patch": ...
}
Then its patch makes the design say exactly what you read, with the changes the words ask for: "/frame", as A METAL FRAME says, and "/size", all three. "boards" counts every board. Give "heights" when the boards under the top aren't evenly spaced: each one's height is size.h times how far its line is above the floor's, divided by how far the first line is.
An "angle" written on the picture by a leg is "angle". A colour is "tone": in a photo or a coloured drawing, the one you see; in a sketch, leave it out.`;

/* The messages for one round: the rules, the boards and runners to choose from, the design now, the request, the answers to the
   questions the model asked first, and the errors of the last round if any. boards: at most 40 { ref, name, material, thick_mm, for }.
   answers: at most 3 { ask, answer } (the API has checked them). images: the person's pictures as data URLs (the API has checked
   them), sent as OpenAI-style image parts after the words; with the first round of a Send and of its answer, and for a new piece with
   LOOK_FIRST, or LOOK_SIZES when nobody has given its size. named: what the picture shows (readNamed), which brings its kind's rules. */
export function designPrompt({ text, spec, boards = [], errors = [], mode = 'change', images = [], answers = [], fit = {}, space = null, brief = '', columns: asked = false, named = null }) {
  const is = named || {};
  // a check that says to split a row into columns (a rail too long to buy) brings the columns' rules with it
  const columns = asked || is.knees || errors.some(e => /into columns/.test(typeof e === 'string' ? e : (e && e.msg) || ''));
  const list = boards.slice(0, 40).map(b => `- ${clip(b.ref, 140)}: ${clip(b.name, 80)} (${clip(b.material, 20)}, ${Number(b.thick_mm) || '?'} mm, for the ${b.for === 'back' ? 'back' : 'box'})`);
  const runners = RUNNER_KEYS.map(k => `- ${k}: ${RUNNER_WORDS[k]}`), hinges = HINGE_KEYS.map(k => `- ${k}: ${HINGE_WORDS[k]}`), numbers = fitText(readFit(fit));
  const wall = is.hangs || (spec && spec.base && spec.base.type === 'wall') || WALL_SAID.test([text, brief, ...answers.map(a => a.answer)].join(' '));
  const system = `${RULES}\n\nRUNNERS\n${runners.join('\n')}\n\nHINGES\n${hinges.join('\n')}\n\nHARDWARE (what Kobo buys; it picks the part, you choose only the kind)\n${HARDWARE_TEXT}`
    + `\n\nTYPICAL SIZES (width × depth × height, from what IKEA España sells)\n${TYPICAL_TEXT}`
    + `\n\nBOARDS\n${list.join('\n') || '- (only Kobo’s defaults: leave board.main and board.back null)'}`
    + (wall ? `\n\n${WALL_TEXT}` : '') + (columns ? `\n\n${COLUMN_TEXT}` : '') + (is.clothes_rail || RAIL_SAID.test([text, brief, ...answers.map(a => a.answer)].join(' ')) || (spec && JSON.stringify(spec).includes('"rail":true')) ? `\n\n${RAIL_TEXT}` : '') + (FIXED_SAID.test([text, brief, ...answers.map(a => a.answer)].join(' ')) || (spec && Array.isArray(spec.fixed) && spec.fixed.length) ? `\n\n${FIXED_TEXT}` : '') + [[DESK_SAID, DESK_TEXT, is.knees || (spec && JSON.stringify(spec).includes('"knee":true'))], [SEAT_SAID, SEAT_TEXT, spec && JSON.stringify(spec).includes('"seat":true')], [SLIDE_SAID, SLIDE_TEXT, spec && JSON.stringify(spec).includes('"opens":"slide"')], [NARROW_SAID, NARROW_TEXT], [HALF_SAID, HALF_TEXT]].map(([re, say, has]) => (has || re.test([text, brief, ...answers.map(a => a.answer)].join(' ')) ? `\n\n${say}` : '')).join('') + (COLOUR_SAID.test([text, brief, ...answers.map(a => a.answer)].join(' ')) ? `\n\n${COLOUR_TEXT}` : '')
    + (is.frame || (spec && spec.frame) || FRAME_SAID.test([text, brief, ...answers.map(a => a.answer)].join(' ')) ? `\n\n${FRAME_TEXT}` : '');
  const user = [`${mode === 'new' ? 'A NEW PIECE, starting from this design' : 'THE DESIGN NOW'}:`, JSON.stringify(spec),
    // a new piece's design is Kobo's placeholder until the model's first patch: its numbers go with the fix rounds only
    ...(numbers && (mode !== 'new' || errors.length) ? ['', "KOBO'S NUMBERS for it:", numbers] : []),
    // the space it goes in (Ask Kobo's free stretch or space, Spaces' Make one to fit), each size it has: the checks hold it to them
    ...(space ? ['', `THE SPACE it goes in: ${['w', 'd', 'h'].filter(k => space[k] !== undefined).map(k => `at most ${cm(space[k])} ${{ w: 'wide (size.w)', d: 'deep (size.d)', h: 'high (size.h)' }[k]}`).join(', ')}.`
      + (space.drawers ? ` Too shallow for drawers: Kobo's shortest runners need a piece at least ${cm(space.drawers)} deep.` : '')] : []),
    '', 'WHAT THE PERSON WROTE:', clip(text, 600),
    // from Ask Kobo: what its chat says to make, after asking what it needed, so this draws at once
    ...(brief ? ['', `FROM KOBO'S CHAT, what to make: ${clip(brief, 160)}. The chat has asked what it needed: draw it now, never ask first, and say in assumptions what you chose.`] : []),
    ...(images.length ? ['', `PICTURES: ${images.length}, after these words.`] : []),
    ...(named ? ['', `THE PICTURE SHOWS ${namedSaid(named)}`] : []),
    ...(answers.length ? ['', 'ANSWERS to the questions you asked first:', ...answers.slice(0, 3).map(a => `- ${clip(a.ask, 200)} → ${clip(a.answer, 120)}`)] : []),
    ...(errors.length ? ['', 'ERRORS from Kobo’s checks of your last change:', ...errors.slice(0, 2).map(e => `- ${clip(e, 300)}`)] : [])].join('\n');
  const all = answers.length || space || brief || sized(text), first = is.frame ? LOOK_FRAME : is.hangs ? LOOK_FIRST.replace('"floor",   (floor:', '"floor" | "wall",   (wall: it hangs, with nothing under it; floor:').replace('{"type": "none", "h": 0} for floor;', '{"type": "none", "h": 0} for floor, and for wall {"type": "wall", "h": how high its underside is, from the floor}: only a height written on the picture, else as ON THE WALL says;') : LOOK_FIRST, look = all ? first : withSizes(first);
  return [{ role: 'system', content: system },
    { role: 'user', content: images.length ? [{ type: 'text', text: mode === 'new' ? `${user}\n\n${look}${columns ? `\n\n${COLUMN_LOOK}` : ''}` : user }, ...images.map(url => ({ type: 'image_url', image_url: { url } }))] : !all && mode === 'new' && !errors.length ? `${user}\n\n${WORDS_SIZES}` : user }];
}

const FINISH_IS = ['paint', 'wood', 'oil', 'varnish', 'none'];
/* DeepSeek's answer, kept only as far as it fits: a patch on the design's own paths (at most 30 operations, values small), how many
   operations were dropped (dropped: the app tells the person), short lists of strings, whether it asks first (only with a question to
   ask, and then with no patch: nothing is drawn before the answers) and how many pictures it saw (null: it didn't say). Throws when
   there's no JSON object in it. */
export function readDesign(answer) {
  const s = String(answer || ''), i = s.indexOf('{'), j = s.lastIndexOf('}');
  if (i < 0 || j <= i) throw new Error('no JSON');
  const o = JSON.parse(s.slice(i, j + 1));
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new Error('not an object');
  const small = (v) => v === undefined || JSON.stringify(v).length <= 2000;
  const sent = Array.isArray(o.patch) ? o.patch : [];
  const patch = sent.filter(op => op && typeof op === 'object' && ['add', 'replace', 'remove'].includes(op.op)
    && typeof op.path === 'string' && PATHS.some(re => re.test(op.path)) && small(op.value))
    .slice(0, 30).map(op => (op.op === 'remove' ? { op: op.op, path: op.path } : { op: op.op, path: op.path, value: op.value }));
  const words = (a) => (Array.isArray(a) ? a : []).filter(x => typeof x === 'string' && x.trim()).slice(0, 8).map(x => clip(x.trim(), 200));
  const options = (a) => [...new Set((Array.isArray(a) ? a : []).filter(x => typeof x === 'string' && x.trim()).map(x => clip(x.trim(), 60)))].slice(0, 4);
  const questions = (Array.isArray(o.questions) ? o.questions : []).filter(q => q && typeof q.ask === 'string' && q.ask.trim()).slice(0, 3)
    .map(q => ({ ask: clip(q.ask.trim(), 200), options: options(q.options), default: clip(q.default, 120) }));
  // the colours or woods Kobo puts on it: one a part at most, the first (FINISH_ON, as in src/design.js)
  // a wood with no colour is found by its kind; with no kind either ("wood", "madera") it's the board as it is
  const finish = (Array.isArray(o.finish) ? o.finish : []).map(f => (f && f.is === 'wood' && /^\s*(?:natural |de )?(?:wood(?:en)?|madera|fusta)(?: natural)?\s*$/i.test(typeof f.name === 'string' ? f.name : '') ? { on: f.on, is: 'none' } : f)).filter(f => f && typeof f === 'object' && (f.on === undefined || (typeof f.on === 'string' && FINISH_ON.test(f.on))) && FINISH_IS.includes(f.is) && (f.is === 'none' || f.is === 'oil' || f.is === 'varnish' || (f.is === 'wood' && f.colour === undefined && typeof f.name === 'string' && f.name.trim() !== '') || (typeof f.colour === 'string' && /^#[0-9a-f]{6}$/i.test(f.colour))))
    .filter((f, i, a) => a.findIndex(x => (x.on || 'all') === (f.on || 'all')) === i).slice(0, 4).map(f => ({ on: f.on || 'all', is: f.is, ...(typeof f.colour === 'string' && /^#[0-9a-f]{6}$/i.test(f.colour) ? { hex: f.colour.toLowerCase() } : {}), ...(typeof f.name === 'string' && f.name.trim() ? { name: clip(f.name.trim(), 40) } : {}) }));
  const askFirst = o.ask_first === true && questions.length > 0;
  const seen = typeof o.seen === 'number' && isFinite(o.seen) ? Math.max(0, Math.min(9, Math.round(o.seen))) : null;
  return { patch: askFirst ? [] : patch, dropped: askFirst ? 0 : Math.min(30, sent.length) - patch.length,
    name: typeof o.name === 'string' && o.name.trim() ? clip(o.name.trim(), 60) : null,
    assumptions: words(o.assumptions), questions, unsupported: words(o.unsupported), askFirst, seen, ...(finish.length ? { finish } : {}) };
}

/* An OpenAI-style chat endpoint (DeepSeek's, or in development any gateway): llm(messages) -> { text, model,
   tokens: { in, cached, out } }. Thinking is off:
   reading a request needs none, and with it on DeepSeek took minutes. Gives up after timeoutMs (the HTTP API stops at 30 s; 0: never).
   maxTokens: the answer's budget, which a model that thinks spends on its thinking too; a call may ask for more ({ maxTokens }: Ask
   Kobo's ASK_TOKENS), never less. */
export function chatLlm({ base = 'https://api.deepseek.com', key, model, timeoutMs = 25000, thinkingOff = true, maxTokens = 1200 }) {
  return async (messages, opts = {}) => {
    const ms = opts.timeoutMs || timeoutMs, ctl = new AbortController(), timer = ms ? setTimeout(() => ctl.abort(), ms) : null;
    try {
      const r = await fetch(`${base.replace(/\/$/, '')}/chat/completions`, { method: 'POST', signal: ctl.signal,
        headers: { 'content-type': 'application/json', authorization: `Bearer ${await (typeof key === 'function' ? key() : key)}` },
        body: JSON.stringify({ model, messages, temperature: 0.1, max_tokens: Math.max(maxTokens, opts.maxTokens || 0), response_format: { type: 'json_object' },
          ...(thinkingOff ? { thinking: { type: 'disabled' } } : {}) }) });
      if (!r.ok) { const e = new Error(`model ${r.status}`); e.status = r.status; throw e; }
      const j = await r.json(), n = j.usage || {};
      return { text: j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content, model: j.model || model,
        tokens: { in: n.prompt_tokens || 0, cached: n.prompt_cache_hit_tokens || 0, out: n.completion_tokens || 0 } };
    } catch (e) {
      if (e.name === 'AbortError') { const t = new Error('timeout'); t.timeout = true; throw t; }
      throw e;
    } finally { if (timer) clearTimeout(timer); }
  };
}
