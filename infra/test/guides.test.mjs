// The hardware guides on kobo.design (tools/guide-pages.mjs, landing/guides.js): their sums agree with the app's, every drawing draws
// at every setting in both languages, and the pages only link and price what they can stand behind.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, cpSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as G from '../../landing/guides.js';
import { guidePages, guidesFrom } from '../../tools/guide-pages.mjs';
import { logic } from './logic-vm.mjs';

const here = (f) => fileURLToPath(new URL(`../../${f}`, import.meta.url)), read = (f) => readFileSync(f, 'utf8');
const HW = JSON.parse(read(here('src/data/hardware.json'))), LANGS = ['en', 'es'], GUIDES = guidesFrom(HW), { get } = logic();
const figs = GUIDES.flatMap(a => a.body.flatMap(b => (b[0] === 'fig' ? [[b[1], b[2]]] : b[0] === 'kinds' ? b[1].map(k => ['kind', { opt: k[0] }]) : [])));

test('a door gets as many hinges as Kobo’s own cabinets give it', () => {
  const count = get('hingeCount');
  for (let h = 0.4; h <= 2.4; h += 0.1) for (const w of [0.25, 0.4, 0.6]) {
    const kg = h * w * G.BOARD_KG;
    assert.equal(G.hingesFor(h, kg), count(h, kg), `${h.toFixed(1)} m, ${kg.toFixed(1)} kg`);
  }
});
test('a door’s pull on its top hinge is its moment over the hinges’ distance', () => {
  assert.equal(G.topPull(0.5, 2, 12).pull.toFixed(3), (12 * 0.25 / 1.8).toFixed(3));
  assert.ok(G.topPull(0.6, 0.6, 8).pull > G.topPull(0.3, 1.2, 8).pull, 'low and wide pulls harder than tall and narrow');
});
test('stays come from their maker’s charts', () => {
  const flap = HW.parts.find(p => p.id === 'emuca-1275707').load, lid = HW.parts.find(p => p.id === 'emuca-1259707').chart;
  assert.equal(G.flapStaysFor(40, 3, flap), 1);
  assert.equal(G.flapStaysFor(50, 5, flap), 2);
  assert.equal(G.lidStaysFor(40, 3, lid), 1);
  assert.equal(G.lidStaysFor(77, 3, lid), 2);
  assert.ok(![1, 2].includes(G.lidStaysFor(30, 10, lid)), '10 kg, 30 cm is past two');
});
test('a pair of struts holds a level door’s moment from the points drawn', () => {
  // the strut's line passes 72.6 mm from the hinge: from (80, 0) on the door to (−40, 260) in the cabinet
  const arm = 80 * 260 / Math.hypot(120, 260) / 1000, each = G.moment(0.4, 3) / arm / 2, said = JSON.stringify(G.FIGS.level.out({ ...G.startOf('level', 'lift'), t: 1 }, G.wordsIn('en'), G.numberIn('en'), {}));
  assert.ok(Math.abs(each - 40.5) < 0.2);
  assert.match(said, new RegExp(`\\b(${Math.round(each)}|${Math.round(each * 10) / 10}) N`), said);
});
test('every drawing draws, at every setting, in both languages', () => {
  for (const [name, { opt = null, with: given = {} } = {}] of figs) {
    const F = G.FIGS[name]; assert.ok(F, name);
    const plain = (x, i) => (Array.isArray(x) && x.length === 2 && x.every(s => typeof s === 'string') ? x[i] : Array.isArray(x) ? x.map(y => plain(y, i)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, y]) => [k, plain(y, i)])) : x);
    for (const [i, lang] of LANGS.entries()) for (const o of opt ? [opt] : F.seg ? F.seg.map(s => s[0]) : [null]) for (const t of [0, 0.3, 0.5, 0.77, 1]) for (const end of [null, 1, 2]) {
      const v = { ...G.startOf(name, o), t }; if (end) for (const q of F.inputs || []) v[q[0]] = q[end];
      const said = F.draw(v, G.wordsIn(lang), G.numberIn(lang), plain(given, i)) + JSON.stringify(F.out ? F.out(v, G.wordsIn(lang), G.numberIn(lang), plain(given, i)) : '');
      assert.doesNotMatch(said, /NaN|undefined|Infinity|null|\[object/, `${name} ${o} ${lang} ${t}`);
      assert.match(said, /^<svg [^>]*role="img" aria-label="[^"]{20,}"/, name);
    }
  }
});
test('the pages: both languages, the drawings in them, links and prices that hold', () => {
  const root = mkdtempSync(join(tmpdir(), 'kb-guides-'));
  try {
    for (const f of ['sitemap.xml', 'llms.txt']) cpSync(here(`landing/${f}`), join(root, f));
    const all = guidePages(HW, root), known = new Set([...HW.parts, ...HW.more].flatMap(p => [p.amazon].flat().filter(Boolean)));
    const once = read(join(root, 'sitemap.xml')) + read(join(root, 'llms.txt'));
    for (const a of all) for (const [i, lang] of LANGS.entries()) {
      const html = read(join(root, ...(lang === 'es' ? ['es', 'guias'] : ['guides']), a[lang].slug, 'index.html'));
      assert.equal((html.match(/data-fig=/g) || []).length, a.body.reduce((s, b) => s + (b[0] === 'fig' ? 1 : b[0] === 'kinds' ? b[1].length : 0), 0));
      for (const [, url] of html.matchAll(/href="(https:\/\/www\.amazon[^"]+)"/g)) assert.ok(known.has(url) && /^https:\/\/www\.amazon\.es\/dp\/[A-Z0-9]{10}$/.test(url), url);
      assert.match(html, /href="https:\/\/www\.amazon\.es/);
      assert.match(html, lang === 'es' ? /no ha probado ningun[ao] / : /hasn’t tested any/);
      assert.match(html, /<script type="module" src="\/guides\.js"><\/script>/);
      assert.doesNotMatch(html, /—(?!<\/td>)|undefined|NaN|DeepSeek/, 'no stray dashes but a table’s empty cells');
      for (const b of a.body) if (b[0] === 'p' || b[0] === 'fine') assert.ok(b[1] && b[2] && b[1] !== b[2]);
      assert.ok(a[lang].short.length < 170, 'a description a search page can show');
      assert.ok(html.includes(['Kobo hasn’t', 'Kobo no ha'][i]));
      for (const m of html.matchAll(/href="#([a-z]+)"/g)) assert.ok(html.includes(`id="${m[1]}"`), m[1]);
    }
    guidePages(HW, root);
    assert.equal(read(join(root, 'sitemap.xml')) + read(join(root, 'llms.txt')), once, 'writing them again changes nothing');
    for (const a of all) for (const lang of LANGS) assert.ok(once.includes(`<loc>https://kobo.design/${lang === 'es' ? 'es/guias' : 'guides'}/${a[lang].slug}/</loc>`));
  } finally { rmSync(root, { recursive: true, force: true }); }
});
test('what search engines, AI assistants and shared links read', () => {
  const llms = read(here('landing/llms.txt')), titles = new Set();
  for (const a of GUIDES) for (const [i, lang] of LANGS.entries()) {
    const path = `${lang === 'es' ? 'es/guias' : 'guides'}/${a[lang].slug}`, html = read(here(`landing/${path}/index.html`)), one = (re) => { const all = [...html.matchAll(re)]; assert.equal(all.length, 1, `${path} ${re}`); return all[0][1]; };
    const title = one(/<title>([^<]*)<\/title>/g); assert.ok(title.length <= 60 && !titles.has(title), title); titles.add(title);
    const desc = one(/<meta name="description" content="([^"]*)">/g); assert.ok(desc.length >= 110 && desc.length <= 160, `${desc.length}: ${desc}`);
    assert.equal(one(/<link rel="canonical" href="([^"]*)">/g), `https://kobo.design/${path}/`);
    assert.equal((html.match(/<link rel="alternate" hreflang=/g) || []).length, 3);
    const pic = one(/<meta property="og:image" content="https:\/\/kobo\.design(\/img\/guides\/[^"]*)">/g), png = readFileSync(here(`landing${pic}`));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630], 'the picture is there, at the size the page says');
    const [, art] = JSON.parse(one(/<script type="application\/ld\+json">\n([\s\S]*?)\n<\/script>/g))['@graph'];
    assert.equal(art['@type'], 'TechArticle'); assert.equal(art.image.url, `https://kobo.design${pic}`); assert.equal(art.inLanguage, lang);
    assert.equal((html.match(/<h1\b/g) || []).length, 1);
    for (const [q, s] of a.questions) { assert.ok(html.includes(`<h3>${q[i]}</h3><p>${s[i]}</p>`), q[i]); assert.ok(q[i].endsWith('?')); }
    // a price said in an answer is one the page's own bars show
    for (const [, s] of a.questions) for (const m of s[i].match(/€\d+\.\d\d|\d+,\d\d €/g) || []) assert.ok(html.includes(`<em class="num">${m}</em>`), m);
  }
  for (const a of GUIDES) for (const [k, v] of a.short) assert.ok(llms.includes(`  - ${k[0]}: ${v[0]}`), k[0]);
});
test('the answers agree with the drawings’ sums and the parts', () => {
  const q = (id, n, i = 0) => GUIDES.find(a => a.id === id).questions[n][1][i], kg = 2 * 0.5 * G.BOARD_KG;
  assert.ok(q('hinges', 0).includes(`weighs ${kg.toFixed(1)} kg and takes four`)); assert.equal(G.hingesFor(2, kg), 4);
  const ka = HW.parts.find(p => /KA 4532/.test(p.name) && p.minInside), i = ka.lengths.indexOf(0.5);
  assert.equal(Math.round(([].concat(ka.minInside)[i] ?? ka.minInside) * 1000), 504, 'KA 4532: 4 mm more than its length');
});
