/* Ask Kobo's evals: what people ask (tests/ask-cases.json) about a home, through the same facts, loop and checks the app uses
   (src/ask.js, askKobo) and the same prompt and reader the API uses (infra/lambda/ask.mjs), against a real model, scored per case
   on: the model's answers could be read, it did what was asked (the case's expect: the actions Kobo ran and their parameters, the
   cards, the reply), it asked first only when it should (asks), its reply's numbers held (numbers: Kobo's check passed at once,
   passed on the second try, or the reply was replaced by Kobo's own lines), and how long it took.
   Not part of npm test: it costs money and takes minutes. Run it before changing the prompt, ASK_POLICY or the model.

   The model is the dev server's (infra/dev/server.mjs, devLlm), from your shell: DEEPSEEK_API_KEY for DeepSeek's API, or
   LLM_BASE_URL + LLM_MODEL (+ LLM_API_KEY, LLM_THINKING=on) for another OpenAI-style endpoint.
   Usage: node tests/ask-evals.mjs [--only id,id] [--jobs 3] [--out report.json] */
import { readFileSync, writeFileSync } from 'node:fs';
import { askPrompt, readAsk, ASK_TOKENS } from '../infra/lambda/ask.mjs';
import { designPrompt, readDesign } from '../infra/lambda/design.mjs';
import { devLlm } from '../infra/dev/server.mjs';
import { logic } from '../infra/test/logic-vm.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const only = arg('--only', '') ? arg('--only').split(',') : null, jobs = Number(arg('--jobs', 3)), outFile = arg('--out', '');
const llm = devLlm();
if (!llm) { console.error('No model: set DEEPSEEK_API_KEY, or LLM_BASE_URL and LLM_MODEL (infra/README.md, "Develop without AWS").'); process.exit(1); }

/* The app's logic, one for each system of units, with the API's round in place of the API: the same prompt, and the same reading of
   the answer (an answer with nothing in it is a failed round, as the route makes it). */
const vms = {}, roundErrors = {};
function vmFor(units) {
  if (vms[units]) return vms[units];
  const L = logic({ units });
  L.shops();
  L.S.cloud = { design: {
    chat: async (body) => {
      try {
        const out = await llm(askPrompt(body), { maxTokens: ASK_TOKENS }), r = readAsk(out.text);
        if (!r.do && !r.say && !r.askFirst) throw Object.assign(new Error('an empty answer'), { code: 'unavailable' });
        return { ...r, model: out.model };
      } catch (e) {        // counted by kind, for the summary: a round that fails after the first only shows as an answer not read
        const k = e.timeout ? 'timeout' : e.status ? `model ${e.status}` : e instanceof SyntaxError ? 'JSON not read' : String(e.message || e).slice(0, 40);
        roundErrors[k] = (roundErrors[k] || 0) + 1;
        throw e;
      }
    },
    // a design action's rounds: Describe it's prompt and reader, as /api/me/design runs them
    ask: async (body) => { const out = await llm(designPrompt(body)); return { ...readDesign(out.text), model: out.model }; },
  } };
  return (vms[units] = L);
}

/* What a case's expect can use: r the result (askKobo's: say, done, cards, refs…), h the home, and these. */
const H = {
  did: (r, act, what) => r.done.some(a => a.do === act && (!what || a.what === what)),
  act: (r, act) => r.done.find(a => a.do === act) || {},
  card: (r, kind) => r.cards.find(c => c.kind === kind) || null,
  doors: (r) => r.cards.filter(c => c.kind === 'pass' && c.opening.kind === 'door'),     // every door it checked (in the flat all are 82 cm)
  says: (r, re) => re.test(r.say),
  roomId: (h, name) => (h.rooms.find(x => x.name === name) || {}).id,
  near: (a, b, e = 0.006) => typeof a === 'number' && Math.abs(a - b) <= e,
  spanish: (t) => /\b(el|la|los|las|de|que|con|una?|para|necesitas)\b/i.test(t) && !/\b(the|and|with|you)\b/i.test(t),
  // a design's draft: inside its space, with no errors from Kobo's checks
  inside: (c) => !!c && !!c.design && ['w', 'd', 'h'].every(k => !c.limit || c.limit[k] === undefined || c.design.size[k] <= c.limit[k] + 0.0005),
  clean: (c) => !!c && !!c.checks && !c.checks.some(x => x.level === 'error'),
  // decorate's: a wall of a room as the look open has it, a colour's family (PAINT_FAMILIES), every finish a look's action gave
  wall: (h, room, wid) => h.rooms.find(x => x.name === room).walls[wid],
  fam: (hex) => vmFor('metric').get('paintFamily')(hex),
  finishes: (l) => [...Object.values(l.walls || {}), ...(l.all ? [l.all] : [])],
  // furnish's: a room as the last furnish asked for it (its pieces), and as its card shows it (what was placed and what wasn't), in look i
  fRoom: (r, h, name, i = 0) => ((([...r.done].reverse().find(a => a.do === 'furnish') || {}).looks || [])[i] || { rooms: [] }).rooms.find(x => x.room === H.roomId(h, name)) || null,
  fCard: (r, name, i = 0) => { const c = H.card(r, 'furnish'), l = c && c.looks[i]; return (l && l.rooms.find(x => x.name === name)) || null; },
};
// the replies speak as Kobo ("I can't…"), never about it (ask.mjs, RULES)
// a length with no unit: "440 wide", "220 × 90 × 80" with nothing after it, "48 de ancho"
const BARE = /\b\d+(?:[.,]\d+)?\s+(?:wide|deep|high|long|tall)\b|\b\d+(?:[.,]\d+)?(?:\s*×\s*\d+(?:[.,]\d+)?)+(?!\d|[.,]\d|\s*(?:×|cm|mm|m\b|in\b|ft\b|″|′|"|'))|\b\d+(?:[.,]\d+)?\s+de\s+(?:ancho|fondo|alto|largo)\b/i;
const VOICE = /\bKobo (can|can’t|can't|cannot|doesn’t|doesn't|does|works|worked|notes|uses|used|has|will|says|found|thinks)\b/;
const check = (expr, r, h) => { try { return !!new Function('r', 'h', ...Object.keys(H), `return (${expr});`)(r, h, ...Object.values(H)); } catch (e) { return false; } };

const spec = JSON.parse(readFileSync(new URL('./ask-cases.json', import.meta.url), 'utf8'));
const cases = spec.cases.filter(c => !only || only.includes(c.id));

/* A case's asks: true when the model should ask before it acts (ask.mjs, ASK_POLICY), "may" when either is fine, else (the default)
   it should act at once. When it asks, the evals answer each question with its default, as someone pressing Answer would. */
async function run(c) {
  const L = vmFor(c.units || 'metric'), h = L.get('makeHome')(c.home || 'flat', 'Test', 3.6, 4.2, 2.6);
  if (c.empty) for (const x of h.rooms) x.items = [];                  // the rooms as drawn, with nothing in them yet
  const room = c.room ? (h.rooms.find(x => x.name === c.room) || {}).id || null : null, t0 = Date.now(), askKobo = L.get('askKobo');
  const plain = (v) => JSON.parse(JSON.stringify(v, (k, x) => ((k === 'p' || k === 'product') && x && x.ref ? { ref: x.ref, name: x.name, w: x.w, d: x.d, h: x.h, price: x.price } : x)));
  try {
    let r = await askKobo({ home: h, room, text: c.text, history: c.history || [] }), asked = null;
    if (r.askFirst) {
      asked = r.questions;
      const answers = asked.map(q => ({ ask: q.ask, answer: (q.default || q.options[0] || 'whatever you think best').slice(0, 120) }));
      r = await askKobo({ home: h, room, text: c.text, history: c.history || [], answers, ask: r.ask, used: r.rounds });
      r.asked = asked;                                                // what it asked, for a case whose answer may change the action
    }
    const want = c.asks === undefined ? false : c.asks;
    const failed = c.expect.filter(e => !check(e, r, h));
    if (r.askFirst) failed.push('asked again after the answers');
    else if (want !== 'may' && !!asked !== want) failed.push(asked ? 'asked first, needlessly' : 'answered without asking first');
    if (VOICE.test(r.say)) failed.push('spoke of Kobo in the third person');
    // a product's name is its shop's words ("Double bed 160 × 200", in any case), not a length of Kobo's: the check skips them
    const names = [...new Set([...(h.looks || [{ id: null }]).flatMap(l => (l.id ? L.get('lookHome')(h, l.id) : h).rooms.flatMap(x => x.items.map(it => it.p.name))),
      ...r.cards.flatMap(k => [...(k.items || []).map(x => x.p.name), ...(k.looks || []).flatMap(l => (l.rooms || []).flatMap(q => (q.placed || []).map(x => x.p.name)))])])]
      .filter(n => typeof n === 'string' && n).sort((a, b) => b.length - a.length);
    const bare = names.reduce((t, n) => t.replace(new RegExp(n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), ''), r.say);
    if (BARE.test(bare)) failed.push(`a length with no unit: “${bare.match(BARE)[0]}”`);
    // the card under the reply lists the products: the reply names a few to single them out (the best, a cheaper one), never the list
    const shown = r.cards.filter(c => c.kind === 'find').flatMap(c => c.items.map(x => x.p.name));
    if (shown.filter(n => r.say.includes(n)).length > 3) failed.push('repeated the card’s products');
    const drew = r.cards.find(x => x.kind === 'design');
    return { id: c.id, read: !r.failed, intent: !failed.length, numbers: r.numbers, failed, rounds: r.rounds, secs: (Date.now() - t0) / 1000, model: r.model,
      asked: asked && asked.map(q => `${q.ask} [${q.options.join(' | ')}] → ${q.default}`), say: r.say,
      done: plain(r.done.map(a => ({ ...a, ...(a.opening ? { opening: a.opening.id } : {}), ...(a.space && a.space.run ? { space: { id: a.space.id } } : {}) }))),
      dropped: r.dropped, ...(drew ? { drew: { name: drew.name, size: drew.design.size, limit: drew.limit, errors: drew.checks.filter(x => x.level === 'error').map(x => x.code), assumed: drew.assumptions } } : {}) };
  } catch (e) {
    return { id: c.id, read: false, intent: false, numbers: '-', failed: ['(no answer)'], error: e.timeout ? 'timeout' : String(e.message || e.code || e).slice(0, 200), secs: (Date.now() - t0) / 1000 };
  }
}

const results = [], queue = [...cases];
const mark = (b) => (b ? 'yes' : 'NO ');
await Promise.all(Array.from({ length: Math.max(1, jobs) }, async () => {
  for (let c; (c = queue.shift());) {
    const x = await run(c); results.push(x);
    console.log(`${x.id.padEnd(16)} read ${mark(x.read)} intent ${mark(x.intent)} numbers ${String(x.numbers).padEnd(8)} ${x.asked ? 'asked' : '     '} ${String(x.rounds || '-')} rounds ${x.secs.toFixed(1).padStart(6)} s`
      + (x.failed.length ? `  failed: ${x.failed.join(' | ')}` : '') + (x.error ? `  ${x.error}` : ''));
  }
}));
const n = results.length, count = (f) => results.filter(f).length;
const secs = results.map(x => x.secs).sort((a, b) => a - b), median = secs[Math.floor(n / 2)] || 0;
console.log(`\n${n} cases on ${results.find(x => x.model)?.model || 'the model'}: answers read ${count(x => x.read)}/${n}, intent right ${count(x => x.intent)}/${n}, `
  + `numbers held ${count(x => x.numbers === 'ok')}/${n} (fixed on the second try ${count(x => x.numbers === 'fixed')}, replaced ${count(x => x.numbers === 'replaced')}); median ${median.toFixed(1)} s, slowest ${(secs[n - 1] || 0).toFixed(1)} s`);
if (Object.keys(roundErrors).length) console.log(`Rounds that failed: ${Object.entries(roundErrors).map(([k, v]) => `${k} × ${v}`).join(', ')}.`);
if (outFile) writeFileSync(outFile, JSON.stringify({ at: new Date().toISOString(), roundErrors, results: results.sort((a, b) => a.id.localeCompare(b.id)) }, null, 1));
