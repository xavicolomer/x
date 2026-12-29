// kobo.design's hardware guides (the owner, 29 December 2026: "different articles, technical ones, avoiding AI slop"): static pages
// in English and Spanish, written from tools/guides/*.mjs in the shell the tool comparisons use (tools/compare-pages.mjs).
//   landing/guides/index.html, landing/guides/<slug>/index.html    English
//   landing/es/guias/index.html, landing/es/guias/<slug>/index.html Spanish
// and, between their <!-- guides --> markers, the entries in landing/sitemap.xml and landing/llms.txt. Both folders are wholly this
// script's. Each drawing is drawn here by the functions in landing/guides.js, which move the same drawings on the page.
// build.mjs runs it after comparePages; it deploys with the landing, never with the app.
import { writeFileSync, mkdirSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { LANDING, SITE, page, esc, org, crumbsLd, crumbsHtml, between, siteUrl } from './compare-pages.mjs';
import { FIGS, startOf, valueSaid, numberIn, wordsIn } from '../landing/guides.js';
import hinges from './guides/hinges.mjs';
import runners from './guides/runners.mjs';

const LANGS = ['en', 'es'], DIR = { en: 'guides', es: 'es/guias' }, VAT = 1.21;
const W = {
  en: { home: '/', index: 'Hardware guides', title: 'Furniture hardware, explained with drawings', lede: 'How hinges and drawer runners work, what they carry and what they cost, from their makers’ own figures.', short: 'In short', contents: 'On this page', more: 'Read next', how: 'How this was written', questions: 'Questions', alt: 'A technical drawing', sources: 'Sources', read: 'Read on', play: 'Play', updated: 'Checked',
    amazon: 'Amazon', maker: 'Maker', shop: 'Esteba', buy: 'See it on Amazon', buyMaker: 'See it at its maker', buyShop: 'See it at Esteba', load: 'load', price: 'a pair',
    close: ['Let Kobo pick the hardware', 'Draw a cabinet in Kobo and it chooses the hinges and runners that fit, marks every hole and lists what to buy.'], drill: ['/tools/drill-drivers/', 'Drill-drivers for making furniture', 'Ten compared, for pilot holes and 35 mm hinge cups.'] },
  es: { home: '/es/', index: 'Guías de herrajes', title: 'Herrajes para muebles, explicados con dibujos', lede: 'Cómo funcionan las bisagras y las guías de cajón, qué aguantan y qué cuestan, con los datos de sus fabricantes.', short: 'En breve', contents: 'En esta página', more: 'Sigue leyendo', how: 'Cómo está hecho', questions: 'Preguntas', alt: 'Un dibujo técnico', sources: 'Fuentes', read: 'Leído el', play: 'Reproducir', updated: 'Revisado',
    amazon: 'Amazon', maker: 'Fabricante', shop: 'Esteba', buy: 'Ver en Amazon', buyMaker: 'Ver en el fabricante', buyShop: 'Ver en Esteba', load: 'carga', price: 'el par',
    close: ['Deja que Kobo elija los herrajes', 'Dibuja un mueble en Kobo y elige las bisagras y guías que le van, marca cada agujero y hace la lista de la compra.'], drill: ['/es/herramientas/taladros-atornilladores/', 'Taladros atornilladores para hacer muebles', 'Diez comparados, para agujeros guía y cazoletas de 35 mm.'] },
};

/* The guides, with the hardware library's own links and numbers in them, so a part changed there changes here. */
export function guidesFrom(library) {
  const all = [...library.parts, ...(library.more || [])], hw = (id) => { const p = all.find(q => q.id === id); if (!p) throw new Error(`Guides: no part ${id} in hardware.json`); return p; };
  const link = (kind) => (url, name = null) => { if (!url) throw new Error(`Guides: a ${kind} link with no address`); return { kind, url, name }; }, amazon = link('amazon'), maker = link('maker'), shop = link('shop');
  const lengths = (id) => { const p = hw(id); return p.lengths.flatMap((L, i) => (p.amazon[i] ? [amazon(p.amazon[i], `${Math.round(L * 100)} cm`)] : [])); };
  const at500 = (id) => { const p = hw(id), i = p.lengths.indexOf(0.5), j = p.lengths.indexOf(0.45); return { amazon: p.amazon[i], near: p.amazon[j], holes: p.cabinetHoles[i].map(x => Math.round(x * 1000)) }; };
  const eur = (ex) => LANGS.map(lang => euros(ex, lang));
  return [hinges, runners].map(f => f({ hw, amazon, maker, shop, lengths, at500, eur }));
}
/* A price read without VAT, with it. */
const euros = (ex, lang) => { const s = (Math.round(ex * VAT * 100) / 100).toFixed(2); return lang === 'es' ? `${s.replace('.', ',')} €` : `€${s}`; };

const pathOf = (a, lang) => `/${DIR[lang]}/${a[lang].slug}/`, indexOf = (lang) => `/${DIR[lang]}/`;
/* The picture a link to the page shows when it's shared: one of its own drawings, made by tools/guide-cards.mjs. */
export const CARD = { w: 1200, h: 630, hinges: ['cup', { opt: 'full', t: 0.62 }, ['a door on a cup hinge, seen from above', 'una puerta con bisagra de cazoleta, vista desde arriba']], runners: ['extend', { opt: 'full', t: 0.8 }, ['a drawer pulled out on its runners, seen from the side', 'un cajón abierto sobre sus guías, visto de lado']] };
const cardOf = (a, lang) => ({ src: `/img/guides/${a[lang].slug}.png`, w: CARD.w, h: CARD.h, alt: `${W[lang].alt}: ${say(CARD[a.id][2], lang)}.` });
const isPair = (v) => Array.isArray(v) && v.length === 2 && v.every(x => typeof x === 'string');
const say = (v, lang) => (isPair(v) ? v[lang === 'es' ? 1 : 0] : v);
const sayAll = (v, lang) => (isPair(v) ? say(v, lang) : Array.isArray(v) ? v.map(x => sayAll(x, lang)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, sayAll(x, lang)])) : v);
const out = 'target="_blank" rel="noopener"';
/* [words](address) and **bold**, on escaped text. */
const rich = (s) => esc(s).replace(/\[([^\]]+)\]\((https:[^)\s]+)\)/g, `<a href="$2" ${out}>$1</a>`).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');

/* One figure: its drawing as it starts, its controls (shown once the script has them working), its numbers and its caption. */
function figure(name, { opt = null, with: given = {} } = {}, caption, lang) {
  const F = FIGS[name], w = W[lang], T = wordsIn(lang), n = numberIn(lang), d = sayAll(given, lang), v = startOf(name, opt), id = `f-${name}${opt ? `-${opt}` : ''}`;
  const seg = F.seg && !opt ? `<div class="gd-seg" role="group" aria-label="${T('What it shows', 'Qué muestra')}">${F.seg.map(([k, en, es], i) => `<button type="button" value="${k}" aria-pressed="${i === 0}">${T(en, es)}</button>`).join('')}</div>` : '';
  const bar = F.slide ? `<div class="gd-ctl">${F.play ? `<button type="button" class="gd-play" aria-pressed="false" aria-label="${w.play}"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path class="p" d="M7 4.5v15l12-7.5z"/><path class="s" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg></button>` : ''}<input class="gd-t" type="range" min="0" max="1000" value="0" aria-label="${T(...F.slide)}"></div>` : '';
  const own = (F.inputs || []).map(([k, lo, hi, step, first, en, es]) => { const said = valueSaid(name, k, first, lang); return `<label><span>${T(en, es)}</span><input type="range" name="${k}" min="${lo}" max="${hi}" step="${step}" value="${first}" aria-valuetext="${said}"><output>${said}</output></label>`; }).join('');
  const lines = F.out ? `<dl class="gd-out">${F.out(v, T, n, d).map(([a, b]) => `<div><dt>${esc(a)}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>` : '';
  const data = Object.keys(d).length ? ` data-with="${esc(JSON.stringify(d))}"` : '';
  return `<figure class="gd-fig" id="${id}" data-fig="${name}"${opt ? ` data-opt="${opt}"` : ''}${data}>${seg}<div class="gd-draw">${F.draw(v, T, n, d)}</div>${bar}${own ? `<div class="gd-in">${own}</div>` : ''}${lines}${caption ? `<figcaption>${rich(caption)}</figcaption>` : ''}</figure>`;
}
const cell = (c, lang) => (c && c.url ? `<td><a href="${esc(c.url)}" ${out}>${esc(W[lang][c.kind])}${c.name ? `, ${esc(c.name)}` : ''} ↗</a></td>` : `<td>${esc(say(c, lang))}</td>`);
function table({ head, rows, wide }, lang, title) {
  return `<div class="cmp-table-wrap${wide ? '' : ' gd-small'}" tabindex="0" role="region" aria-label="${esc(title)}"><table class="cmp-table gd-table"><thead><tr>${head.map(h => `<th scope="col">${esc(say(h, lang))}</th>`).join('')}</tr></thead><tbody>${rows.map(([a, ...r]) => `<tr><th scope="row">${esc(say(a, lang))}</th>${r.map(c => cell(c, lang)).join('')}</tr>`).join('')}</tbody></table></div>`;
}
/* Prices as bars, dearest longest: one shop, one day, so they can be set side by side. */
function bars(list, lang) {
  const most = Math.max(...list.map(b => b.ex)), w = W[lang];
  return `<ul class="gd-bars">${[...list].sort((a, b) => a.ex - b.ex).map(b => `<li><span class="gd-bk"><b><a href="${esc(b.url)}" ${out}>${esc(b.name)}</a></b> ${esc(say(b.kind, lang))}, ${b.kg} kg</span><span class="gd-bl"><i style="width:${Math.round(b.ex / most * 1000) / 10}%"></i><em class="num">${euros(b.ex, lang)}</em></span></li>`).join('')}</ul>`;
}
function buy(list, lang) {
  const w = W[lang], label = { amazon: w.buy, maker: w.buyMaker, shop: w.buyShop };
  return `<div class="cmp-cards gd-buy">${list.map(p => {
    const one = p.links.length === 1 && !p.links[0].name;
    return `<article class="cmp-card"><h3>${esc(p.name)}</h3><p class="cmp-for">${esc(say(p.why, lang))}</p>${one ? `<p class="cmp-links"><a class="btn${p.links[0].kind === 'amazon' ? ' primary' : ''}" href="${esc(p.links[0].url)}" ${out}>${esc(label[p.links[0].kind])} ↗</a></p>`
      : `<div class="gd-lens"><p>${esc(w.buy)}:</p><p>${p.links.map(k => `<a class="btn" href="${esc(k.url)}" ${out}>${esc(k.name)}</a>`).join('')}</p></div>`}</article>`;
  }).join('')}</div>`;
}
function blocks(a, lang) {
  const i = lang === 'es' ? 1 : 0; let last = a[lang].title;
  return a.body.map(([kind, ...b]) => {
    if (kind === 'h') { last = b[1 + i]; return `<h2 class="cmp-h" id="${b[0]}">${esc(last)}</h2>`; }
    if (kind === 'h3') return `<h3 class="gd-h3">${esc(b[i])}</h3>`;
    if (kind === 'p') return `<p>${rich(b[i])}</p>`;
    if (kind === 'fine') return `<p class="fine">${esc(b[i])}</p>`;
    if (kind === 'ul') return `<ul class="gd-list">${b[0].map(x => `<li>${rich(x[i])}</li>`).join('')}</ul>`;
    if (kind === 'fig') return figure(b[0], b[1], b[2 + i], lang);
    if (kind === 'kinds') return `<div class="gd-kinds">${b[0].map(([opt, en, es, sayEn, sayEs]) => `<section><h3>${esc(i ? es : en)}</h3>${figure('kind', { opt }, null, lang)}<p>${esc(i ? sayEs : sayEn)}</p></section>`).join('')}</div>`;
    if (kind === 'table') return table(b[0], lang, last);
    if (kind === 'bars') return bars(b[0], lang);
    if (kind === 'buy') return buy(b[0], lang);
    throw new Error(`Guides: no such block, ${kind}`);
  }).join('\n    ');
}
const when = (day, lang) => new Intl.DateTimeFormat(lang === 'es' ? 'es-ES' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`));
function guidePage(a, all, lang) {
  const w = W[lang], t = a[lang], path = pathOf(a, lang), items = [['Kobo', w.home], [w.index, indexOf(lang)], [t.title, path]], next = all.find(x => x.id === a.more), i = lang === 'es' ? 1 : 0;
  const body = `  <div class="wrap cmp gd">
    ${crumbsHtml(lang, items)}
    <div class="cmp-head">
      <h1 class="h-xl">${esc(t.title)}</h1>
      <p class="lede">${esc(t.intro)}</p>
      <p class="fine">${w.updated}: <time datetime="${a.checked}">${when(a.checked, lang)}</time></p>
    </div>
    <section class="cmp-verdict" aria-labelledby="short-t">
      <h2 id="short-t">${w.short}</h2>
      <dl class="gd-short">${a.short.map(([k, v]) => `<div><dt>${esc(k[i])}</dt><dd>${esc(v[i])}</dd></div>`).join('')}</dl>
    </section>
    <nav class="gd-toc" aria-label="${w.contents}">${a.body.filter(b => b[0] === 'h').map(b => `<a href="#${b[1]}">${esc(b[2 + i])}</a>`).join('')}<a href="#questions">${w.questions}</a></nav>
    <div class="gd-body">
    ${blocks(a, lang)}
    <h2 class="cmp-h" id="questions">${w.questions}</h2>
    <div class="gd-qs">${a.questions.map(([q, s]) => `<h3>${esc(q[i])}</h3><p>${esc(s[i])}</p>`).join('')}</div>
    <h2 class="cmp-h" id="how">${w.how}</h2>
    <p>${esc(a.how[i])}</p>
    <h3 class="gd-h3">${w.sources}</h3>
    <ul class="gd-src">${a.sources.map(([name, url, en, es]) => `<li><a href="${esc(url)}" ${out}>${esc(name)}</a>: ${esc(i ? es : en)}.</li>`).join('')}</ul>
    <h2 class="cmp-h" id="more">${w.more}</h2>
    <div class="cmp-more"><a href="${pathOf(next, lang)}"><b>${esc(next[lang].title)}</b><span>${esc(next[lang].short)}</span></a><a href="${w.drill[0]}"><b>${esc(w.drill[1])}</b><span>${esc(w.drill[2])}</span></a></div>
    </div>
  </div>`;
  const ld = { '@context': 'https://schema.org', '@graph': [org, { '@type': 'TechArticle', headline: t.title, description: t.short, image: { '@type': 'ImageObject', url: SITE + cardOf(a, lang).src, width: CARD.w, height: CARD.h, caption: cardOf(a, lang).alt }, inLanguage: lang, datePublished: a.checked, dateModified: a.checked, author: { '@id': org['@id'] }, publisher: { '@id': org['@id'] }, mainEntityOfPage: SITE + path, citation: a.sources.map(s => s[1]) }, crumbsLd(items)] };
  return page({ lang, path, other: pathOf(a, lang === 'en' ? 'es' : 'en'), title: `${t.seo} | Kobo`, description: t.short, ld, body, lastmod: a.checked, close: w.close, image: cardOf(a, lang), script: '/guides.js' });
}
function indexPage(all, lang) {
  const w = W[lang], path = indexOf(lang), items = [['Kobo', w.home], [w.index, path]];
  const body = `  <div class="wrap cmp">
    ${crumbsHtml(lang, items)}
    <div class="cmp-head"><h1 class="h-xl">${esc(w.title)}</h1><p class="lede">${esc(w.lede)}</p></div>
    <div class="cmp-more">${all.map(x => `<a href="${pathOf(x, lang)}"><b>${esc(x[lang].title)}</b><span>${esc(x[lang].short)}</span></a>`).join('')}</div>
  </div>`;
  const ld = { '@context': 'https://schema.org', '@graph': [org, { '@type': 'CollectionPage', name: w.title, description: w.lede, inLanguage: lang, url: SITE + path, hasPart: all.map(x => ({ '@type': 'TechArticle', headline: x[lang].title, url: SITE + pathOf(x, lang) })) }, crumbsLd(items)] };
  return page({ lang, path, other: indexOf(lang === 'en' ? 'es' : 'en'), title: `${w.title} | Kobo`, description: w.lede, ld, body, lastmod: all.map(x => x.checked).sort().pop(), close: w.close, image: cardOf(all[0], lang) });
}

/* library: src/data/hardware.json; root: where the landing is (the tests write a copy elsewhere). */
export function guidePages(library, root = LANDING) {
  const all = guidesFrom(library);
  for (const lang of LANGS) {
    const dir = join(root, ...DIR[lang].split('/'));
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.html'), indexPage(all, lang));
    for (const a of all) { mkdirSync(join(dir, a[lang].slug), { recursive: true }); writeFileSync(join(dir, a[lang].slug, 'index.html'), guidePage(a, all, lang)); }
  }
  const by = 'tools/guide-pages.mjs', last = all.map(x => x.checked).sort().pop();
  if (existsSync(join(root, 'sitemap.xml'))) between(root, 'sitemap.xml', siteUrl(indexOf('en'), indexOf('es'), last) + all.map(a => siteUrl(pathOf(a, 'en'), pathOf(a, 'es'), a.checked)).join(''), '</urlset>', 'guides', by);
  if (existsSync(join(root, 'llms.txt'))) between(root, 'llms.txt', `## Hardware guides

How furniture hardware works, with drawings to the makers' measurements, load and cycle figures from makers and test standards, and dated prices from one shop. Kobo hasn't tested the hardware itself.

${all.map(a => `- [${a.en.title}](${SITE}${pathOf(a, 'en')}): ${a.en.short} [En español](${SITE}${pathOf(a, 'es')}).\n${a.short.map(([k, v]) => `  - ${k[0]}: ${v[0]}`).join('\n')}`).join('\n')}

`, '## Pages', 'guides', by);
  return all;
}
