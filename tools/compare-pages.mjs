// kobo.design's tool comparisons: static pages, in English and Spanish, written from src/data/compare/*.json (the same articles the
// app shows under the Catalogue, pages/compare.jsx) so Google can read them, which it can't in the app (its pages are # addresses).
//   landing/tools/index.html, landing/tools/<slug>/index.html                     English
//   landing/es/herramientas/index.html, landing/es/herramientas/<slug>/index.html Spanish
// and, between their <!-- compare --> markers, the entries in landing/sitemap.xml and landing/llms.txt. Both folders are wholly
// this script's: it empties them first, so a renamed article leaves nothing behind. build.mjs runs it after checking the articles
// (compare/format.js); it deploys with the landing (npm run deploy:landing in infra), never with the app.
import { writeFileSync, mkdirSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WORDS, LANGS, rowLabel, specText, roleText, ordered, amazonUrl, photoPath, priceText, priceMonth } from '../src/compare/format.js';

export const LANDING = fileURLToPath(new URL('../landing/', import.meta.url));
export const SITE = 'https://kobo.design';
// Kobo's Instagram, in every footer and the Organization's sameAs, as on kobo.design's own two pages.
const INSTAGRAM = 'https://www.instagram.com/app.kobo.design/';

// Each language's folder, words for the pages around the articles, and its header's switch to the other.
const L = {
  en: { dir: 'tools', home: '/', lang: 'en', locale: 'en_GB', other: 'es', homeName: 'Kobo, home', open: 'Open Kobo', switch: 'Español',
    tagline: 'Your home, measured to the centimetre.', index: 'Tool comparisons', indexTitle: 'Compare before you buy: tools and machines for making furniture',
    indexLede: 'The tools Kobo’s guides use to make furniture, and the machines makers use, compared from what each maker publishes: who each one suits and what to watch for.',
    close: 'Plan the piece before you buy the tools', closeLede: 'Draw your room in Kobo, make a cabinet to fit it, and get its cut plan, its parts and the list of what to buy.',
    crumbs: 'Breadcrumbs', guides: ['/guides/', 'Hardware guides'] },
  es: { dir: 'es/herramientas', home: '/es/', lang: 'es', locale: 'es_ES', other: 'en', homeName: 'Kobo, inicio', open: 'Abrir Kobo', switch: 'English',
    tagline: 'Tu casa, medida al centímetro.', index: 'Comparativas de herramientas', indexTitle: 'Compara antes de comprar: herramientas y máquinas para hacer muebles',
    indexLede: 'Las herramientas que usan las guías de Kobo para hacer muebles, y las máquinas que usan los artesanos, comparadas con lo que publica cada fabricante: para quién es cada una y qué vigilar.',
    close: 'Planea el mueble antes de comprar las herramientas', closeLede: 'Dibuja tu habitación en Kobo, haz un mueble a su medida y llévate su plan de corte, sus piezas y la lista de lo que hay que comprar.',
    crumbs: 'Ruta', guides: ['/es/guias/', 'Guías de herrajes'] },
};
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const pathOf = (a, lang) => `/${L[lang].dir}/${a[lang].slug}/`;
const indexOf = (lang) => `/${L[lang].dir}/`;
export const LOGO = '<svg width="26" height="26" viewBox="0 0 48 48" fill="currentColor" aria-hidden="true"><path d="M6 6H42V12H6ZM6 18H15.51L6 27.51ZM32.49 18H42V27.51ZM6 42V36L24 18 42 36V42Z"/></svg>';

/* A whole page in the landing's shell, shared with the hardware guides (tools/guide-pages.mjs), which give their own closing words and
   script: close, [title, line], left out for the comparisons' own; script, a module's address. */
export function page({ lang, path, other, title, description, ld, body, lastmod, close, script, image }) {
  const l = L[lang], [shut, shutLede] = close || [L[lang].close, L[lang].closeLede], alt = { [lang]: path, [l.other]: other };
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${path}">
<link rel="alternate" hreflang="en" href="${SITE}${alt.en}">
<link rel="alternate" hreflang="es" href="${SITE}${alt.es}">
<link rel="alternate" hreflang="x-default" href="${SITE}${alt.en}">
<meta property="og:site_name" content="Kobo">
<meta property="og:type" content="article">
<meta property="og:url" content="${SITE}${path}">
<meta property="og:locale" content="${l.locale}">
<meta property="og:locale:alternate" content="${L[l.other].locale}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${SITE}${image ? image.src : '/img/og.jpg'}">${image ? `
<meta property="og:image:width" content="${image.w}">
<meta property="og:image:height" content="${image.h}">
<meta property="og:image:alt" content="${esc(image.alt)}">
<meta name="robots" content="max-image-preview:large">` : ''}
<meta name="twitter:card" content="summary_large_image">
${lastmod ? `<meta property="article:modified_time" content="${lastmod}">\n` : ''}<meta name="theme-color" content="#ffffff">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400..800&family=Geist+Mono:wght@400..600&display=swap">
<link rel="stylesheet" href="/landing.css">
<script type="application/ld+json">
${JSON.stringify(ld, null, 1).replace(/</g, '\\u003c')}
</script>
</head>
<body>
<a class="skip" href="#main">${lang === 'es' ? 'Ir al contenido' : 'Skip to the content'}</a>
<header class="top">
  <div class="wrap top-in">
    <a class="logo" href="${l.home}" aria-label="${esc(l.homeName)}">
      ${LOGO}
      <b>Kobo</b>
    </a>
    <a class="lang" href="${other}" hreflang="${l.other}" lang="${l.other}">${l.switch}</a>
    <a class="btn" href="https://app.kobo.design/">${esc(l.open)}</a>
  </div>
</header>
<main id="main">
${body}
  <section class="close">
    <div class="wrap">
      <h2 class="h-xl">${esc(shut)}</h2>
      <p class="lede narrow">${esc(shutLede)}</p>
      <p><a class="btn primary big" href="https://app.kobo.design/">${esc(l.open)}</a></p>
    </div>
  </section>
</main>
<footer class="foot">
  <div class="wrap foot-in">
    <a class="logo" href="${l.home}" aria-label="${esc(l.homeName)}">
      ${LOGO.replace(/26/g, '22')}
      <b>Kobo</b>
    </a>
    <p>${esc(l.tagline)}</p>
    <a href="${indexOf(lang)}">${esc(l.index)}</a>
    <a href="${l.guides[0]}">${esc(l.guides[1])}</a>
    <a href="${INSTAGRAM}" rel="me">Instagram</a>
    <a href="${other}" hreflang="${l.other}" lang="${l.other}">${l.switch}</a>
    <a href="https://app.kobo.design/">${esc(l.open)}</a>
  </div>
</footer>${script ? `\n<script type="module" src="${script}"></script>` : ''}
</body>
</html>
`;
}
export const org = { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'Kobo', url: `${SITE}/`, logo: `${SITE}/favicon.svg`, sameAs: [INSTAGRAM] };
export const crumbsLd = (items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + path })) });
export const crumbsHtml = (lang, items) => `<nav class="crumbs" aria-label="${L[lang].crumbs}">${items.map(([name, path], i) =>
  i < items.length - 1 ? `<a href="${path}">${esc(name)}</a><span aria-hidden="true">/</span>` : `<span aria-current="page">${esc(name)}</span>`).join('')}</nav>`;

// A product's photo, when tools/compare_photos.py has fetched it (the repo never holds them; a page never shows a broken one).
const hasPhoto = (root, p) => existsSync(join(root, ...photoPath(p).split('/').filter(Boolean)));
const photo = (p, lang, root) => !hasPhoto(root, p) ? '' : `
        <figure class="cmp-photo"><span><img src="${photoPath(p)}" alt="${esc(p.name)}" loading="lazy" decoding="async"></span><figcaption>${esc(WORDS[lang].photo)}: ${esc(p.photo.credit)}</figcaption></figure>`;
// A product's card: its photo, role, name, who it's for, what's in the box, its price, the good and the not so good, and
// its links.
function card(a, p, lang, root) {
  const W = WORDS[lang], t = p[lang], pick = p.role === 'pick';
  // every product's plain Amazon listing, never tagged while the pages show prices (format.js, at the top)
  const buy = `<a class="btn${pick ? ' primary' : ''}" href="${esc(amazonUrl(p.asin))}" target="_blank" rel="noopener">${esc(W.amazon)} ↗</a>`;
  // its price and who asked it, the month linked to the page it was read on
  const when = p.price ? `, <a href="${esc(p.price.url)}" target="_blank" rel="noopener"><time datetime="${p.price.date.slice(0, 7)}">${esc(priceMonth(p, lang))}</time></a>` : '';
  const lines = (k, cls) => `<div class="cmp-lines${cls}"><h4>${esc(W[k])}</h4><ul>${t[k].map(s => `<li>${esc(s)}</li>`).join('')}</ul></div>`;
  return `      <article class="cmp-card${pick ? ' pick' : ''}" id="${esc(p.id)}">${photo(p, lang, root)}
        <span class="cmp-role">${esc(roleText(p, lang))}</span>
        <h3>${esc(p.name)}</h3>
        <p class="cmp-for">${esc(t.for)}</p>
        <p class="cmp-kit"><b>${esc(W.kit)}:</b> ${esc(t.kit || W.kitUnknown)}</p>
        <p class="cmp-kit cmp-price"><b>${esc(W.price)}:</b> ${esc(priceText(p, lang, true))}${when}</p>
        ${lines('good', '')}
        ${lines('bad', ' bad')}
        <p class="cmp-links">${buy} <a class="maker" href="${esc(p.source)}" target="_blank" rel="noopener">${esc(W.maker)} ↗</a></p>
      </article>`;
}
function table(a, lang) {
  const list = ordered(a);
  const head = list.map(p => `<th scope="col"${p.role === 'pick' ? ' class="pick"' : ''}><small>${esc(roleText(p, lang))}</small>${esc(p.name)}</th>`).join('');
  const rows = a.rows.map(r => `        <tr><th scope="row">${esc(rowLabel(r, lang))}</th>${list.map(p => {
    const v = p.specs[r.key], n = typeof v === 'number' || typeof v === 'string';
    return `<td${n ? ' class="num"' : ''}>${esc(specText(v, lang))}</td>`;
  }).join('')}</tr>`).join('\n');
  return `    <div class="cmp-table-wrap" tabindex="0" role="region" aria-labelledby="side-t">
      <table class="cmp-table">
        <thead><tr><td></td>${head}</tr></thead>
        <tbody>
        <tr><th scope="row">${esc(WORDS[lang].price)}</th>${list.map(p => `<td>${esc(p.price ? priceText(p, lang) : WORDS[lang].none)}</td>`).join('')}</tr>
${rows}
        </tbody>
      </table>
    </div>`;
}
function articlePage(a, all, lang, root) {
  const W = WORDS[lang], l = L[lang], t = a[lang], path = pathOf(a, lang), list = ordered(a);
  const items = [['Kobo', l.home], [l.index, indexOf(lang)], [t.title, path]];
  const more = all.filter(x => x.id !== a.id);
  const body = `  <div class="wrap cmp">
    ${crumbsHtml(lang, items)}
    <div class="cmp-head">
      <h1 class="h-xl">${esc(t.title)}</h1>
      <p class="lede">${esc(t.intro)}</p>
    </div>
    <section class="cmp-verdict" aria-labelledby="verdict-t">
      <h2 id="verdict-t">${esc(W.verdict)}</h2>
      <p>${esc(t.verdict)}</p>
    </section>
    <section aria-labelledby="tools-t">
      <h2 class="cmp-h" id="tools-t">${esc(W.products)}</h2>
      <div class="cmp-cards">
${list.map(p => card(a, p, lang, root)).join('\n')}
      </div>
    </section>
    <section aria-labelledby="side-t">
      <h2 class="cmp-h" id="side-t">${esc(W.side)}</h2>
${table(a, lang)}
    </section>
    <section aria-labelledby="matters-t">
      <h2 class="cmp-h" id="matters-t">${esc(W.matters)}</h2>
      <ol class="cmp-matters">${a.matters.map(m => `<li>${esc(m[lang])}</li>`).join('')}</ol>
    </section>
    <p class="fine">${esc(W.how)} ${esc(W.checked)}: <time datetime="${a.checked}">${a.checked}</time>.</p>
    <section aria-labelledby="more-t">
      <h2 class="cmp-h" id="more-t">${esc(W.all)}</h2>
      <div class="cmp-more">${more.map(x => `<a href="${pathOf(x, lang)}"><b>${esc(x[lang].title)}</b><span>${esc(x[lang].short)}</span></a>`).join('')}</div>
    </section>
  </div>`;
  const ld = { '@context': 'https://schema.org', '@graph': [org, {
    '@type': 'Article', headline: t.title, description: t.short, inLanguage: lang, datePublished: a.checked, dateModified: a.checked,
    author: { '@id': org['@id'] }, publisher: { '@id': org['@id'] }, mainEntityOfPage: SITE + path,
    about: list.map(p => ({ '@type': 'Thing', name: p.name, ...(hasPhoto(root, p) ? { image: SITE + photoPath(p) } : {}) })),
  }, crumbsLd(items)] };
  return page({ lang, path, other: pathOf(a, l.other), title: `${t.title} | Kobo`, description: t.short, ld, body, lastmod: a.checked });
}
function indexPage(all, lang) {
  const W = WORDS[lang], l = L[lang], path = indexOf(lang), items = [['Kobo', l.home], [l.index, path]];
  const body = `  <div class="wrap cmp">
    ${crumbsHtml(lang, items)}
    <div class="cmp-head">
      <h1 class="h-xl">${esc(W.compare)}</h1>
      <p class="lede">${esc(l.indexLede)}</p>
    </div>
    <div class="cmp-more">${all.map(x => `<a href="${pathOf(x, lang)}"><b>${esc(x[lang].title)}</b><span>${esc(x[lang].short)}</span></a>`).join('')}</div>
    <p class="fine">${esc(W.how)}</p>
  </div>`;
  const ld = { '@context': 'https://schema.org', '@graph': [org, {
    '@type': 'CollectionPage', name: l.indexTitle, description: l.indexLede, inLanguage: lang, url: SITE + path,
    hasPart: all.map(x => ({ '@type': 'Article', headline: x[lang].title, url: SITE + pathOf(x, lang) })),
  }, crumbsLd(items)] };
  const last = all.map(x => x.checked).sort().pop();
  return page({ lang, path, other: indexOf(l.other), title: `${l.indexTitle} | Kobo`, description: l.indexLede, ld, body, lastmod: last });
}

/* Swap what's between <!-- compare --> and <!-- /compare --> in a file (added before `before` the first time). name and by: another
   script's own markers. */
export function between(root, file, block, before, name = 'compare', by = 'tools/compare-pages.mjs') {
  const f = join(root, file), s = readFileSync(f, 'utf8').replace(/\r\n/g, '\n');
  const open = `<!-- ${name}: written by ${by} -->`, close = `<!-- /${name} -->`, wrapped = `${open}\n${block}${close}\n`;
  const i = s.indexOf(open), j = s.indexOf(close);
  const out = i >= 0 && j > i ? s.slice(0, i) + wrapped + s.slice(j + close.length + 1) : s.replace(before, wrapped + before);
  if (out !== s) writeFileSync(f, out);
}

/* The sitemap's entries for a page and its other language. */
export const siteUrl = (en, es, mod) => LANGS.map(lang => `  <url>
    <loc>${SITE}${lang === 'en' ? en : es}</loc>
    <lastmod>${mod}</lastmod>
    <xhtml:link rel="alternate" hreflang="en" href="${SITE}${en}"/>
    <xhtml:link rel="alternate" hreflang="es" href="${SITE}${es}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${en}"/>
  </url>\n`).join('');

/* root: where the landing is (the tests write a copy elsewhere). */
export function comparePages(articles, root = LANDING) {
  for (const lang of LANGS) {
    const dir = join(root, L[lang].dir);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'index.html'), indexPage(articles, lang));
    for (const a of articles) {
      mkdirSync(join(dir, a[lang].slug), { recursive: true });
      writeFileSync(join(dir, a[lang].slug, 'index.html'), articlePage(a, articles, lang, root));
    }
  }
  // the sitemap: each page with its other language
  const last = articles.map(x => x.checked).sort().pop();
  if (existsSync(join(root, 'sitemap.xml'))) {
    between(root, 'sitemap.xml', siteUrl(indexOf('en'), indexOf('es'), last) + articles.map(a => siteUrl(pathOf(a, 'en'), pathOf(a, 'es'), a.checked)).join(''), '</urlset>');
  }
  // llms.txt: the comparisons, in both languages, before its list of pages
  if (existsSync(join(root, 'llms.txt'))) {
    between(root, 'llms.txt', `## Tool comparisons

Kobo compares the tools its guides use and the machines makers use, from what each maker publishes on its own page; it hasn't tested them itself. Prices are rounded, from the shop or maker named on each, as its site showed them in the month given.

- [Tool comparisons](${SITE}${indexOf('en')}): all of them, in English. [En español](${SITE}${indexOf('es')}).
${articles.map(a => `- [${a.en.title}](${SITE}${pathOf(a, 'en')}): ${a.en.short} [En español](${SITE}${pathOf(a, 'es')}).`).join('\n')}

`, '## Pages');
  }
}
