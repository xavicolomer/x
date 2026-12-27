/* Describe it's evals: what people write (tests/design-cases.json) through the same prompt, reader and checks the app uses
   (infra/lambda/design.mjs, src/design.js's designAsk), against a real model, scored on four things per case: the model's answer
   could be read, the piece passes Kobo's checks, it does what was asked (the case's expect), and how long it took. A case with a
   space (metres, any of w, d, h) is drawn inside it as Spaces' Make one to fit and Ask Kobo draw (its checks include space-fit),
   and one with a brief as Ask Kobo sends it (what its chat says to make).
   Not part of npm test: it costs money and takes minutes. Run it before changing the prompt or the model.

   The model is the dev server's (infra/dev/server.mjs, devLlm), from your shell: DEEPSEEK_API_KEY for DeepSeek's API, or
   LLM_BASE_URL + LLM_MODEL (+ LLM_API_KEY, LLM_THINKING=on) for another OpenAI-style endpoint.
   Usage: node tests/design-evals.mjs [--only id,id] [--jobs 3] [--out report.json] */
import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
import { designPrompt, readDesign } from '../infra/lambda/design.mjs';
import { devLlm } from '../infra/dev/server.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const only = arg('--only', '') ? arg('--only').split(',') : null, jobs = Number(arg('--jobs', 3)), outFile = arg('--out', '');
const llm = devLlm();
if (!llm) { console.error('No model: set DEEPSEEK_API_KEY, or LLM_BASE_URL and LLM_MODEL (infra/README.md, "Develop without AWS").'); process.exit(1); }

/* src/design.js in a context of its own, with Kobo's four basic boards, its runners and its hardware (the rest of the app isn't needed). */
const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const appData = src('app-data.js'), runnersSrc = appData.slice(appData.indexOf('const RUNNERS = {'), appData.indexOf('const runnerOf'));
const BOARDS = [['board-pine18', 'Pine board, 18 mm', 0.018, 'pine'], ['board-ply18', 'Birch plywood, 18 mm', 0.018, 'plywood'],
  ['board-mdf18', 'MDF, 18 mm', 0.018, 'mdf'], ['board-hdf3', 'Hardboard, 3 mm', 0.003, 'hardboard']]
  .map(([id, name, thick, material]) => ({ ref: 'basic:' + id, kind: 'board', name, board: { len: 2.44, wid: 1.22, thick, material } }));
const DEFAULT = { main: 'basic:board-pine18', back: 'basic:board-hdf3' };
const boardList = (which) => BOARDS.filter(b => (which === 'back' ? b.board.thick < 0.008 : b.board.thick >= 0.012));
const ctx = vm.createContext({ INCH: 0.0254, hasKey: (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k), cleanMake: (m) => m, uLen: (m) => `${(m * 100).toFixed(1)} cm`, uMm: (m) => `${Math.round(m * 1000)} mm`, uSag: (m) => `${(m * 1000).toFixed(1)} mm`, uDims: (...v) => `${v.map(m => +(m * 100).toFixed(1)).join(' × ')} cm`, boardList,
  boardOf: (which, ref) => boardList(which).find(b => b.ref === ref) || boardList(which).find(b => b.ref === DEFAULT[which]) });
// with the hardware library (src/hardware.js, src/data/hardware.json): the parts and numbers the app uses
vm.runInContext(`${runnersSrc}\nconst HARDWARE = ${src('data/hardware.json')};\n${src('hardware.js')}\n${src('frame.js')}\n${src('weld.js')}\n${src('design.js')}`, ctx);
const fn = (name) => vm.runInContext(name, ctx), copy = (v) => JSON.parse(JSON.stringify(v));
// the app's call to the API, without the API: the same prompt and the same reading of the answer
ctx.S = { cloud: { design: { ask: async (body) => { const out = await llm(designPrompt(body)); return { ...readDesign(out.text), model: out.model }; } } } };

/* What a case's expect can use: d the design at the end, r the result, s the start. */
const H = {
  near: (a, b, e = 0.006) => typeof a === 'number' && Math.abs(a - b) <= e,
  num: (v) => (typeof v === 'number' ? v : NaN),
  drawers: (d) => d.rows.filter(x => x.fill === 'drawer').length,
  opens: (d) => d.rows.filter(x => x.fill === 'open').length,
  // the doors across all door rows: a flap is one; else a row's doors, or one up to 60 cm across inside (18 mm boards; a folding
  // door up to 1.2 m) and two over (design.js, doorLeaves). A folding door counts once, not by its two leaves.
  leaves: (d) => d.rows.filter(x => x.fill === 'door').reduce((a, x) => a + (x.opens === 'down' ? 1 : x.doors || (d.size.w - 0.036 > (x.opens === 'fold' ? 1.2 : 0.6) ? 2 : 1)), 0),
  fills: (d) => d.rows.map(x => x.fill).join(','),
  same: (a, b) => JSON.stringify(a) === JSON.stringify(b),
  says: (list, re) => (list || []).some(x => re.test(x)),
  spanish: (r) => [...r.assumptions, ...r.unsupported, ...r.questions.map(q => q.ask)].some(x => /\b(el|la|los|las|de|que|con|una?)\b/i.test(x) && !/\b(the|and|with)\b/i.test(x)),
  noErrors: (r) => !r.checks.some(c => c.level === 'error'),
  opening: (d, i) => fn('solveRows')(d, 0.018).rows[i].h,
  ratio: (d, i, j) => H.opening(d, i) / H.opening(d, j),
};
const check = (expr, d, r, s) => { try { return !!new Function('d', 'r', 's', ...Object.keys(H), `return (${expr});`)(d, r, s, ...Object.values(H)); } catch (e) { return false; } };

const spec = JSON.parse(readFileSync(new URL('./design-cases.json', import.meta.url), 'utf8'));
const chest = copy(fn('pieceDesign')({ kind: 'dresser', w: 0.96, d: 0.5, h: 0.9 }));
const cases = spec.cases.filter(c => !only || only.includes(c.id));

/* A case's asks: true when the model should ask before it draws (design.mjs, ASK_FIRST), "may" when either is fine, else (the
   default) it should draw at once: asking needlessly costs people a step, so it fails a case as much as guessing does. When it
   asks, the evals answer each question with its default, as someone pressing Draw it would, and check the piece it then draws;
   r.asked holds the questions (null: it drew at once). */
async function run(c) {
  const s = c.start ? copy(fn('cleanDesign')(spec.starts[c.start])) : chest, t0 = Date.now();
  try {
    const opts = { mode: c.mode, limit: c.space || null, brief: c.brief || '' };
    let r = copy(await fn('designAsk')(c.text, s, opts)), asked = null;
    if (r.askFirst) {
      asked = r.questions;
      const answers = asked.map(q => ({ ask: q.ask, answer: (q.default || q.options[0] || 'whatever you think best').slice(0, 120) }));
      r = copy(await fn('designAsk')(c.text, s, { ...opts, answers }));
    }
    r.asked = asked;
    const want = c.asks === undefined ? false : c.asks;
    const failed = c.expect.filter(e => !check(e, r.design, r, s));
    if (r.askFirst) failed.push('asked again after the answers');
    else if (want !== 'may' && !!asked !== want) failed.push(asked ? 'asked first, needlessly' : 'drew without asking first');
    return { id: c.id, read: true, checks: H.noErrors(r), intent: !failed.length, failed, rounds: r.rounds, secs: (Date.now() - t0) / 1000, model: r.model,
      asked: asked && asked.map(q => `${q.ask} [${q.options.join(' | ')}] → ${q.default}`),
      notes: { assumptions: r.assumptions, questions: r.questions, unsupported: r.unsupported }, design: r.design, problems: r.checks.map(x => `${x.level}: ${x.code}`) };
  } catch (e) {
    return { id: c.id, read: false, checks: false, intent: false, failed: ['(no answer)'], error: e.timeout ? 'timeout' : String(e.message || e).slice(0, 200), secs: (Date.now() - t0) / 1000 };
  }
}

const results = [], queue = [...cases];
const mark = (b) => (b ? 'yes' : 'NO ');
await Promise.all(Array.from({ length: Math.max(1, jobs) }, async () => {
  for (let c; (c = queue.shift());) {
    const x = await run(c); results.push(x);
    console.log(`${x.id.padEnd(12)} read ${mark(x.read)} checks ${mark(x.checks)} intent ${mark(x.intent)} ${x.asked ? 'asked' : '     '} ${String(x.rounds || '-').padStart(1)} rounds ${x.secs.toFixed(1).padStart(6)} s`
      + (x.failed.length ? `  failed: ${x.failed.join(' | ')}` : '') + (x.error ? `  ${x.error}` : ''));
  }
}));
const n = results.length, pct = (k) => `${results.filter(x => x[k]).length}/${n}`;
const secs = results.map(x => x.secs).sort((a, b) => a - b), median = secs[Math.floor(n / 2)] || 0;
console.log(`\n${n} cases on ${results.find(x => x.model)?.model || 'the model'}: answers read ${pct('read')}, checks passed ${pct('checks')}, intent right ${pct('intent')}; median ${median.toFixed(1)} s, slowest ${(secs[n - 1] || 0).toFixed(1)} s`);
if (outFile) writeFileSync(outFile, JSON.stringify({ at: new Date().toISOString(), results: results.sort((a, b) => a.id.localeCompare(b.id)) }, null, 1));
