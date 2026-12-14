/* Search's evals: what people type (tests/search-cases.json) against the built-in catalogues, three ways: the keywords alone
   (keywordSearch, src/fits.js), the meaning alone (infra/lambda/search.mjs's ranking, for each model and size), and the two as one
   list, at each floor: as the app blends them (searchBlend), and by reciprocal rank fusion (the alternative searchBlend's TODO
   names). Scored per case on where the first right answer comes (in the first 1, 5 or 10, and its reciprocal rank, 0 past 10);
   for the cases nothing answers ("none"), on how near the nearest product scored, which SEARCH_FLOOR must stay above for a search
   that finds nothing to show nothing.
   Not part of npm test: it calls Amazon Bedrock with your own AWS credentials (eu-west-1 unless AWS_REGION says otherwise), each
   product's text once for each model and size, and prints the tokens used and what they cost at the prices below. Run it before
   changing the model, its size, SEARCH_FLOOR, searchDoc or the blend.
   Cohere's model is sold through AWS Marketplace: its first call subscribes the AWS account to it (the account's owner's decision),
   so it runs only when named in --models.
   Usage: node tests/search-evals.mjs [--models titan:256,titan:512,titan:1024,cohere,fake] [--only id,id] [--jobs 8] [--out report.json]
   (--models left out: Titan at SEARCH_DIMS, the one in use; a run costs under a tenth of a cent a model, about a minute each)
   (fake: the dev server's stand-in, which costs nothing and knows no meaning: to check this script itself) */
import { readFileSync, writeFileSync } from 'node:fs';
import { searchDoc, searchNorm, bedrockEmbed, bedrockClient, fakeEmbed, TITAN, SEARCH_DIMS } from '../infra/lambda/search.mjs';
import { BUILTIN_SHOPS, catalogueItems } from '../infra/lambda/catalogue.mjs';
import { logic } from '../infra/test/logic-vm.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const only = arg('--only', '') ? arg('--only').split(',') : null, jobs = Number(arg('--jobs', 8)), outFile = arg('--out', '');
/* Dollars per 1,000 input tokens in eu-west-1, from the AWS Price List (Titan: AmazonBedrock; Cohere: AmazonBedrockFoundationModels),
   as read on 14 December 2026; for the estimate printed at the end only. */
const MODELS = {
  'titan:256': { model: TITAN, dims: 256, per1k: 0.000026004 },
  'titan:512': { model: TITAN, dims: 512, per1k: 0.000026004 },
  'titan:1024': { model: TITAN, dims: 1024, per1k: 0.000026004 },
  cohere: { model: 'cohere.embed-multilingual-v3', dims: 1024, per1k: 0.0001 },
  fake: { model: 'fake', dims: 512, per1k: 0 },        // the dev server's stand-in (shared words, no meaning): free, to check this script
};
const picked = arg('--models', `titan:${SEARCH_DIMS}`).split(',');            // by default the model and size in use
for (const m of picked) if (!MODELS[m]) { console.error(`No model ${m}: one of ${Object.keys(MODELS).join(', ')}`); process.exit(1); }
const FLOORS = Array.from({ length: 27 }, (_, i) => Math.round((0.05 + i * 0.025) * 1000) / 1000);   // 0.05 to 0.70

/* ---------- The catalogue, as the index and the app have it ---------- */
const L = logic();
L.shops();
const items = catalogueItems(BUILTIN_SHOPS), inIndex = new Set(items.map(i => i.ref));
const pool = [...L.get('allProducts')()].filter(p => inIndex.has(p.ref)), byRef = new Map(pool.map(p => [p.ref, p]));
const [keywordSearch, searchBlend, meaningHits, pieceRole, furnFam, paintFam, KINDS] =
  ['keywordSearch', 'searchBlend', 'meaningHits', 'pieceRole', 'furnFam', 'paintFam', 'KINDS'].map(L.get);
if (pool.length !== items.length) { console.error(`The app lists ${pool.length} of the index's ${items.length} products: catalogue.mjs and the app disagree`); process.exit(1); }

/* ---------- What counts as right (search-cases.json's about) ---------- */
const HEX = /^#[0-9a-f]{6}$/i, rx = new Map(), re = (s) => rx.get(s) || rx.set(s, new RegExp(s, 'i')).get(s);
const fams = (p) => KINDS[p.kind]
  ? [furnFam(p), ...(Array.isArray(p.variants) ? p.variants : []).filter(v => v && HEX.test(v.color || '')).map(v => furnFam({ color: v.color }))]
  : [paintFam(p)];
const isRight = (p, r) => (!r.kind || p.kind === r.kind) && (!r.role || pieceRole(p) === r.role) && (!r.name || re(r.name).test(p.name))
  && (!r.fam || fams(p).includes(r.fam)) && (!r.any || r.any.some(x => isRight(p, x)));
const { cases: allCases } = JSON.parse(readFileSync(new URL('./search-cases.json', import.meta.url), 'utf8'));
const cases = allCases.filter(c => !only || only.includes(c.id));
const unanswerable = cases.filter(c => !c.none && !pool.some(p => isRight(p, c.right)));
if (unanswerable.length) { console.error(`No product is right for: ${unanswerable.map(c => c.id).join(', ')}`); process.exit(1); }
const scored = cases.filter(c => !c.none), none = cases.filter(c => c.none);

/* ---------- Rankings ---------- */
const rankOf = (list, c) => { const i = list.findIndex(p => isRight(p, c.right)); return i < 0 ? null : i + 1; };
const marks = (rank) => ({ at1: rank === 1, at5: rank !== null && rank <= 5, at10: rank !== null && rank <= 10, rr: rank !== null && rank <= 10 ? 1 / rank : 0 });
const sum = (rows) => {
  const n = rows.length || 1, t = (k) => rows.filter(r => r[k]).length;
  return { n: rows.length, at1: t('at1'), at5: t('at5'), at10: t('at10'), mrr: Math.round(rows.reduce((s, r) => s + r.rr, 0) / n * 1000) / 1000 };
};
const rrf = (words, near) => {            // Cormack, Clarke and Büttcher (SIGIR 2009), k = 60; ties keep the keywords' order
  const score = new Map(), first = new Map();
  [...words].forEach((p, i) => { score.set(p, 1 / (61 + i)); first.set(p, i); });
  near.forEach(([p], i) => { score.set(p, (score.get(p) || 0) + 1 / (61 + i)); if (!first.has(p)) first.set(p, words.length + i); });
  return [...score.keys()].sort((a, b) => score.get(b) - score.get(a) || first.get(a) - first.get(b));
};
const words = new Map(cases.map(c => [c.id, [...keywordSearch(pool, c.q)]]));

/* ---------- The models ---------- */
const client = bedrockClient({ region: process.env.AWS_REGION || 'eu-west-1', maxAttempts: 8, retryMode: 'adaptive' }), tokens = {};
const counted = (name) => ({ send: async (cmd) => {
  const r = await client.send(cmd);
  try { const b = JSON.parse(new TextDecoder().decode(r.body)); tokens[name] = (tokens[name] || 0) + (b.inputTextTokenCount || (b.meta && b.meta.billed_units && b.meta.billed_units.input_tokens) || 0); } catch (e) {}
  return r;
} });
const dot = (a, o, b, dims) => { let s = 0; for (let j = 0; j < dims; j++) s += a[o + j] * b[j]; return s; };
async function runModel(name) {
  const { model, dims } = MODELS[name], embed = model === 'fake' ? fakeEmbed({ dims }) : bedrockEmbed({ client: counted(name), model, dims, atOnce: jobs });
  const texts = items.map(searchDoc), uniq = [...new Set(texts)];
  process.stdout.write(`${name}: ${uniq.length} texts… `);
  const t0 = Date.now(), got = await embed(uniq, 'document'), at = new Map(uniq.map((t, i) => [t, got[i]]));
  const vecs = new Float32Array(items.length * dims);
  texts.forEach((t, i) => vecs.set(at.get(t), i * dims));
  const qv = await embed(cases.map(c => searchNorm(c.q)), 'query');
  console.log(`${((Date.now() - t0) / 1000).toFixed(1)} s, ${tokens[name] || 0} tokens`);
  const out = {};
  cases.forEach((c, k) => {
    const all = items.map((it, i) => [i, dot(vecs, i * dims, qv[k], dims)]).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
    out[c.id] = all.slice(0, 100).map(([i, s]) => [byRef.get(items[i].ref), s]);
  });
  return out;
}

/* ---------- Run and report ---------- */
const report = { when: new Date().toISOString(), items: items.length, cases: cases.length, models: {} };
const pct = (x, n) => `${String(x).padStart(3)}/${n}`;
const line = (label, s) => console.log(`  ${label.padEnd(30)} ${pct(s.at1, s.n)}  ${pct(s.at5, s.n)}  ${pct(s.at10, s.n)}   ${s.mrr.toFixed(3)}`);
const kwRows = scored.map(c => ({ c, ...marks(rankOf(words.get(c.id), c)) }));
console.log(`\n${items.length} products, ${scored.length} cases with a right answer, ${none.length} with none.\n`);
console.log(`  ${''.padEnd(30)} first  top 5  top 10   MRR@10`);
line('keywords alone', sum(kwRows));
const tags = [...new Set(scored.map(c => c.tag))];
const byTag = { keywords: Object.fromEntries(tags.map(t => [t, sum(kwRows.filter(r => r.c.tag === t)).at10])) };
for (const name of picked) {
  let ranked;
  try { ranked = await runModel(name); }
  catch (e) { console.error(`\n${name} failed: ${e.name}: ${String(e.message).slice(0, 300)}`); continue; }
  const meanRows = scored.map(c => ({ c, ...marks(rankOf(ranked[c.id].map(x => x[0]), c)) }));
  const firstScores = scored.map(c => { const h = ranked[c.id].find(([p]) => isRight(p, c.right)); return h ? h[1] : null; }).filter(x => x !== null).sort((a, b) => a - b);
  const noneTop = none.map(c => [c.id, ranked[c.id][0][1]]);
  const blendAt = (f, how) => scored.map(c => {
    const near = meaningHits(pool, ranked[c.id].filter(([, s]) => s >= f).map(([p, s]) => [p.ref, s]));
    const list = how === 'rrf' ? rrf(words.get(c.id), near) : [...searchBlend(words.get(c.id), near)];
    return { c, ...marks(rankOf(list, c)) };
  });
  const sweep = FLOORS.map(f => ({ f, shipped: sum(blendAt(f, 'shipped')), rrf: sum(blendAt(f, 'rrf')), noneShown: noneTop.filter(([, s]) => s >= f).length }));
  // the floor: the lowest at which no "none" case shows anything, so a search with no answer shows nothing
  const quiet = sweep.find(x => x.noneShown === 0) || sweep[sweep.length - 1];
  console.log(`\n  ${name}`);
  const meanAt = sum(scored.map(c => ({ c, ...marks(rankOf(ranked[c.id].filter(([, s]) => s >= quiet.f).map(x => x[0]), c)) })));
  line('meaning alone', sum(meanRows));
  line(`meaning alone, floor ${quiet.f}`, meanAt);
  line(`blended as shipped, floor ${quiet.f}`, quiet.shipped);
  line(`reciprocal rank fusion, ${quiet.f}`, quiet.rrf);
  const q = (k) => firstScores.length ? firstScores[Math.min(firstScores.length - 1, Math.floor(k * firstScores.length))].toFixed(3) : '-';
  console.log(`  first right answer's score: lowest ${q(0)}, 10% ${q(0.1)}, median ${q(0.5)}; nearest for the "none" cases: ${noneTop.map(([id, s]) => `${id.replace('none-', '')} ${s.toFixed(3)}`).join(', ')}`);
  console.log(`  floor  shipped@10  rrf@10  rrf MRR  "none" shown`);
  for (const x of sweep.filter((x, i) => i % 2 === 0 || x === quiet)) console.log(`  ${x.f.toFixed(3)}  ${pct(x.shipped.at10, x.shipped.n)}      ${pct(x.rrf.at10, x.rrf.n)}  ${x.rrf.mrr.toFixed(3)}    ${x.noneShown}${x === quiet ? '   <- the lowest that shows nothing for them' : ''}`);
  byTag[name] = Object.fromEntries(tags.map(t => [t, sum(meanRows.filter(r => r.c.tag === t)).at10]));
  byTag[`${name} blended`] = Object.fromEntries(tags.map(t => [t, sum(quiet.shipped.n ? blendAt(quiet.f, 'shipped').filter(r => r.c.tag === t) : []).at10]));
  report.models[name] = {
    ...MODELS[name], tokens: tokens[name] || 0, cost: Math.round((tokens[name] || 0) / 1000 * MODELS[name].per1k * 1e6) / 1e6,
    meaning: sum(meanRows), meaningAtFloor: meanAt, floor: quiet.f, shipped: quiet.shipped, rrf: quiet.rrf, sweep, firstScores, noneTop,
    cases: Object.fromEntries(cases.map(c => [c.id, { q: c.q, words: c.none ? words.get(c.id).length : rankOf(words.get(c.id), c), meaning: c.none ? null : rankOf(ranked[c.id].map(x => x[0]), c),
      firstScore: c.none ? null : ((ranked[c.id].find(([p]) => isRight(p, c.right)) || [])[1] ?? null),
      top: ranked[c.id].slice(0, 5).map(([p, s]) => [p.name, Math.round(s * 1000) / 1000, c.none ? false : isRight(p, c.right)]) }])),
  };
}
console.log(`\n  in the top 10, by tag (of ${tags.map(t => `${t} ${scored.filter(c => c.tag === t).length}`).join(', ')})`);
console.log(`  ${''.padEnd(22)}${tags.map(t => t.padStart(9)).join('')}`);
for (const [k, v] of Object.entries(byTag)) console.log(`  ${k.padEnd(22)}${tags.map(t => String(v[t]).padStart(9)).join('')}`);
const spent = Object.entries(report.models).map(([k, m]) => `${k} ${m.tokens} tokens ($${m.cost.toFixed(6)})`);
console.log(`\nSpent: ${spent.join(', ') || 'nothing'}.`);
const missed = scored.filter(c => !kwRows.find(r => r.c === c).at10 && Object.values(report.models).every(m => !(m.cases[c.id].meaning && m.cases[c.id].meaning <= 10)));
if (missed.length) console.log(`Not in the top 10 by any way: ${missed.map(c => `${c.id} ("${c.q}")`).join(', ')}`);
report.keywords = sum(kwRows);
report.byTag = byTag;
if (outFile) { writeFileSync(outFile, JSON.stringify(report, null, 1)); console.log(`Report: ${outFile}`); }
