/* Ask Kobo's evals: what people ask about a home (tests/ask-cases.json), one message or a whole chat, through the studio's own chat
   (tests/ask-chat.mjs) and the prompt and reader the API uses (infra/lambda/ask.mjs), against a real model. Each case is scored on: the
   model's answers could be read, it did what was asked (the case's expect: the actions Kobo ran and their parameters, the cards, the
   home, the reply), it asked first only when it should (asks), it said nothing untrue (untrue), its reply's numbers held (numbers:
   Kobo's check passed at once, passed on the second try, or the reply was replaced by Kobo's own lines), how long it took and what it
   cost. A chat is right only when every message in it is. The same words get different answers, so ask each more than once (--times)
   before believing a difference: right on average, and right every time, which is what people meet.
   Not part of npm test: it costs money and takes minutes. Run it before changing the prompt, ASK_POLICY or the model.

   The model is the dev server's (infra/dev/server.mjs, devLlm), from your shell: DEEPSEEK_API_KEY for DeepSeek's API, or
   LLM_BASE_URL + LLM_MODEL (+ LLM_API_KEY, LLM_THINKING=on) for another OpenAI-style endpoint.
   Usage: node tests/ask-evals.mjs [--only id,id] [--times 3] [--jobs 3] [--most 0.5] [--out report.json] [--against before.json] [--cases others.json]
   --most: the dollars it may spend: nothing more is asked once it has, and a chat cut short isn't counted.
   --cases: another file of cases, such as messages written after a correction, which it can't have been made to fit.
   --against: whether what changed since that report is kept, by the bench's rule (tests/bench/score.mjs, judge): more right than chance
   gives, nothing that always worked now never does, and the held-out cases no worse. Those are counted, never shown: don't look at how
   they fail while correcting. */
import { readFileSync, writeFileSync } from 'node:fs';
import { devLlm } from '../infra/dev/server.mjs';
import { byCase, openStudio, talk } from './ask-chat.mjs';
import { judge } from './bench/score.mjs';
import { meter, paidBy, purse } from './meter.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, stop = (why) => { console.error(why); process.exit(1); };
const only = arg('--only', '') ? arg('--only').split(',') : null, jobs = Number(arg('--jobs', 3)), times = Number(arg('--times', 1)), most = Number(arg('--most', Infinity)), outFile = arg('--out', ''), against = arg('--against', '');
const all = JSON.parse(readFileSync(arg('--cases', new URL('./ask-cases.json', import.meta.url)), 'utf8')).cases, cases = all.filter(c => !only || only.includes(c.id));
const unknown = (only || []).filter(id => !all.some(c => c.id === id)); if (unknown.length) stop(`No such case: ${unknown.join(', ')}`);
if (!(times >= 1) || !(jobs >= 1) || !(most > 0)) stop('--times and --jobs take a number from 1, and --most dollars');
const before = against ? JSON.parse(readFileSync(against, 'utf8')) : null;
const llm = devLlm(); if (!llm) stop('No model: set DEEPSEEK_API_KEY, or LLM_BASE_URL and LLM_MODEL (infra/README.md, "Develop without AWS").');

const spent = purse(), lost = {}, chats = [], started = Date.now(), cents = (d) => `${(d * 100).toFixed(2)}¢`, mark = (b) => (b ? 'yes' : 'NO ');
meter(spent);
/* A round that failed, counted by kind for the summary: one that fails after the first only shows as an answer not read. */
const unread = [];
const hear = (e) => { if (e.raw !== undefined) unread.push(e.raw); const k = e.timeout ? 'timeout' : e.status ? `model ${e.status}` : e instanceof SyntaxError ? 'JSON not read' : String(e.message || e).slice(0, 40); lost[k] = (lost[k] || 0) + 1; };
function tell(c, x) {
  if (c.held) { console.log(`${'(held out)'.padEnd(18)} ${mark(x.right)}`); return; }
  const many = x.turns.length > 1;
  console.log(`${c.id.padEnd(18)} ${mark(x.right)} ${many ? ` messages ${x.turns.map((t, i) => `${i + 1} ${mark(t.right).trim()}`).join(', ')} ` : ''} numbers ${x.turns.map(t => t.numbers).join(' ')}  rounds ${x.turns.map(t => t.rounds || '-').join('+')}`
    + `  ${x.turns.reduce((n, t) => n + t.secs, 0).toFixed(1)} s  ${cents(x.dollars)}${x.turns.some(t => t.asked) ? '  asked' : ''}`);
  x.turns.forEach((t, i) => { if (t.failed.length || t.error || !t.read) console.log(`${' '.repeat(20)}${many ? `${i + 1}: ` : ''}${[...t.failed, ...(t.read || t.error ? [] : ['a round was lost'])].join(' | ')}${t.error ? `  ${t.error}` : ''}`); });
}
// each case once, then each again: a run stopped early has asked them all
const queue = Array.from({ length: times }, () => cases).flat(), wanted = queue.length;
await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => {
  const studios = {};                                                   // each side by side has a studio of its own: one chat at a time in it
  let cut = false;                                                      // the limit came in the middle of its chat
  const capped = async (...a) => { if (spent.dollars >= most) { cut = true; throw new Error('the limit'); } return llm(...a); };
  for (let c; spent.dollars < most && (c = queue.shift());) {
    const units = c.units || 'metric', st = (studios[units] = studios[units] || openStudio({ units, llm: capped, lost: (e) => { if (!cut) hear(e); } })), p = purse();
    const x = { ...await paidBy(p, () => talk(c, st)), dollars: p.dollars };
    if (cut) return;
    chats.push(x); tell(c, x);
  }
}));

const short = chats.length < wanted, results = byCase(cases, chats), turns = chats.flatMap(x => x.turns), count = (list, f) => list.filter(f).length, sum = (list, k) => list.reduce((n, x) => n + x[k], 0), pc = (n, of) => `${n} of ${of}${of ? ` (${Math.round(100 * n / of)}%)` : ''}`;
const open = results.filter(x => !x.held), held = results.filter(x => x.held), secs = turns.map(t => t.secs).sort((a, b) => a - b), model = (turns.find(t => t.model) || {}).model || 'the model';
const always = count(open, x => x.right === x.n), never = count(open, x => !x.right);
console.log(`\n${cases.length} cases, ${count(cases, c => c.turns)} of them chats, asked ${times === 1 ? 'once' : `${times} times each`} on ${model} in ${Math.round((Date.now() - started) / 1000)} s.${short ? ` Stopped at its limit, $${most}: ${chats.length} of ${wanted} asked.` : ''}`);
console.log(`Right: ${pc(sum(open, 'right'), sum(open, 'n'))}${times > 1 ? `; ${always} right every time, ${open.length - always - never} sometimes, ${never} never` : ''}.${held.length ? ` Held out: ${pc(sum(held, 'right'), sum(held, 'n'))}.` : ''}`);
console.log(`Messages: ${pc(count(turns, t => t.right), turns.length)} right; ${count(turns, t => t.untrue)} said something untrue, ${count(turns, t => t.needless)} asked needlessly, ${count(turns, t => !t.read)} had an answer not read.`);
console.log(`Numbers: held in ${count(turns, t => t.numbers === 'ok')}, fixed on the second try in ${count(turns, t => t.numbers === 'fixed')}, replaced by Kobo’s own lines in ${count(turns, t => t.numbers === 'replaced')}.${Object.keys(lost).length ? ` Rounds that failed: ${Object.entries(lost).map(([k, v]) => `${k} × ${v}`).join(', ')}.` : ''}`);
console.log(`A message takes ${(secs[Math.floor(secs.length / 2)] || 0).toFixed(1)} s (median), the slowest ${(secs[secs.length - 1] || 0).toFixed(1)} s.${spent.calls ? ` A case costs ${cents(spent.dollars / chats.length)}, all of it $${spent.dollars.toFixed(3)} by DeepSeek’s prices: ${spent.calls} calls, ${spent.hit} tokens it had seen, ${spent.miss} new, ${spent.out} written.` : ''}`);
for (let k = 1; k < times; k++) { const some = open.filter(x => x.right === k).map(x => x.id); if (some.length) console.log(`Right ${k} of ${times}: ${some.join(', ')}`); }
if (times > 1 && never) console.log(`Never right: ${open.filter(x => !x.right).map(x => x.id).join(', ')}`);
if (before && short) console.log('Not judged: it stopped before each case was asked as often as it should be.');
else if (before) { const v = judge(before.results || [], results); console.log(`Against ${against}: ${{ keep: 'keep it', back: 'put it back', unsure: 'can’t tell' }[v.verdict]}, ${v.why}.${v.won.length ? ` Now always right: ${v.won.join(', ')}.` : ''}`); }
if (outFile) writeFileSync(outFile, JSON.stringify({ at: new Date().toISOString(), model, times, lost, ...(unread.length ? { unread } : {}), ...(spent.calls ? { spent } : {}), results: results.sort((a, b) => a.id.localeCompare(b.id)) }, null, 1));
