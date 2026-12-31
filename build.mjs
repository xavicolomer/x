// Builds three pages from src/:
//   dist/kobo.html         the offline app: one self-contained file (three.js, React, MUI, fonts and the catalogues inside, no network)
//   dist/web/index.html    the same app, deployed to AWS by infra/ (with a config.json it uses the API and Cognito). What it uses only
//                          now and then (the shop list's PDF maker, the board photos) is split out into dist/web/assets/, fetched the
//                          first time it's used
//   dist/kobo-claude.html  the same app for claude.ai artifacts (the page content only; fonts from Google Fonts)
// Usage: npm run build
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkArticle, uncheckedListings, COMPARE_ORDER, photoPath } from './src/compare/format.js';
import { comparePages } from './tools/compare-pages.mjs';
import { guidePages } from './tools/guide-pages.mjs';

// fileURLToPath, not URL.pathname: on Windows .pathname gives "/D:/..." and the build writes to "D:\D:\...".
// KOBO_DIST builds somewhere else than dist/ (a folder under this one), so two builds at once don't write over each other.
const SRC = fileURLToPath(new URL('./src/', import.meta.url)), DIST = fileURLToPath(new URL(`./${process.env.KOBO_DIST || 'dist'}/`, import.meta.url));
// Normalise line endings: with git's autocrlf on Windows the sources arrive as CRLF, and the "\n" matches below would miss.
const read = (f) => readFileSync(join(SRC, f), 'utf8').replace(/\r\n/g, '\n');
mkdirSync(DIST, { recursive: true });

// The app is one shared scope, as it always was: the logic first (the 3D engine with the finish engine inside it, the runtimes,
// the data layer, the catalogue, the plans and kits, analytics), then the screens, React components in src/ui, which use the
// logic's names directly. The data layer calls render() and toast(), which the screens define (src/ui/store.jsx).
const LOGIC = ['runtime-local.js', 'runtime-aws.js', 'app-data.js', 'hardware.js', 'frame.js', 'weld.js', 'design.js', 'catalog.js', 'plans.js', 'kits.js', 'frame-kit.js', 'hw-guide.js', 'processes.js', 'fits.js', 'furnish.js', 'restyle.js', 'ask.js', 'social.js', 'analytics.js'];
// The screens, in order: a file may use the names of the ones before it at load, and any of them at run time.
const UI = ['store.jsx', 'theme.jsx', 'router.jsx', 'parts.jsx', 'dialogs.jsx', 'cards.jsx', 'account.jsx', 'pages/explore.jsx', 'pages/homes.jsx',
  'pages/saved.jsx', 'pages/catalogue.jsx', 'pages/compare.jsx', 'pages/hardware.jsx', 'pages/shop.jsx', 'pages/makers.jsx', 'pages/admin.jsx', 'studio/studio.jsx', 'studio/room.jsx', 'studio/walls.jsx', 'studio/pickers.jsx', 'studio/list.jsx', 'studio/design.jsx', 'studio/ask.jsx', 'studio/spaces.jsx', 'studio/props.jsx', 'studio/structure.jsx', 'studio/stacks.jsx', 'studio/dialogs.jsx', 'guide/assembly.jsx', 'guide/drawing.jsx', 'guide/projector.jsx',
  'shell.jsx', 'boot.jsx'];
const imports = `import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
${read('ui/imports.js')}
`;
// The tool comparisons (src/data/compare, docs/CATALOG.md "Comparisons"): each checked (compare/format.js); one that fails stops the
// build. Every product links to its Amazon listing; those a person hasn't opened yet (the gallery's check) are counted here.
const ARTICLES = COMPARE_ORDER.map(id => JSON.parse(read(`data/compare/${id}.json`)));
const compareProblems = ARTICLES.flatMap(checkArticle);
if (compareProblems.length) { console.error('Comparisons:\n  ' + compareProblems.join('\n  ')); process.exit(1); }
const unchecked = ARTICLES.flatMap(uncheckedListings);
if (unchecked.length) console.warn(`Comparisons: ${unchecked.length} Amazon listings linked but not yet checked by a person.`);
// the makers' photos live only where tools/compare_photos.py ran (never in the repo): a page leaves out one that's missing
const noPhoto = ARTICLES.flatMap(a => a.products).filter(p => !existsSync(new URL(`landing${photoPath(p)}`, import.meta.url)));
if (noPhoto.length) console.warn(`Comparisons: ${noPhoto.length} photo${noPhoto.length === 1 ? '' : 's'} not in landing/img/compare (${noPhoto.map(p => p.id).join(', ')}), built without them: python -I tools/compare_photos.py`);
// kobo.design's pages of them, EN and ES, written into landing/ (tools/compare-pages.mjs) and deployed with it
comparePages(ARTICLES);
// and its hardware guides, whose links and numbers come from the hardware library (tools/guide-pages.mjs)
guidePages(JSON.parse(read('data/hardware.json')));

// The catalogues that ship with the app (src/data, docs/CATALOG.md); the API serves the same files (BUILTIN_SHOPS in infra/lambda/api.mjs).
const SHOPS = ['ikea-es', 'servei-estacio', 'kobo-paint', 'bruguer', 'titanlux', 'proa', 'dc-fix', 'venilia'];
const seed = `const SHOP_SEEDS = { ${SHOPS.map(id => `'${id}': ${read(`data/${id}.json`).trim()}`).join(', ')} };\n`
  // the hardware library (hardware.js, docs/CATALOG.md): the runners, legs, castors, handles and knobs Kobo's cabinets are made with
  + `const HARDWARE = ${read('data/hardware.json').trim()};\n`
  // RAL Classic's flat colours (catalog.js, "RAL"): every paint's nearest RAL, and the RAL tins Amazon sells in their place
  + `const RAL = ${read('data/ral.json').trim()};\n`
  // the tool comparisons' titles, for the Catalogue's list (pages/compare.jsx); the articles themselves come with import()
  + `const COMPARE_INDEX = ${JSON.stringify(ARTICLES.map(a => ({ id: a.id, tool: a.tool, icon: a.icon, n: a.products.length,
    en: { slug: a.en.slug, title: a.en.title, short: a.en.short }, es: { slug: a.es.slug, title: a.es.title, short: a.es.short } })))};\n`;
const logic = read('engine.js').replace('/*@@FINISH@@*/', read('finish.js')) + '\n' + LOGIC.filter(f => existsSync(join(SRC, f))).map(read).join('\n');
const screens = UI.filter(f => existsSync(join(SRC, 'ui', f))).map(f => `// ---- src/ui/${f}\n` + read(`ui/${f}`)).join('\n');
const source = imports + seed + logic + '\n' + screens;

// index.html: everything before <!--BODY--> belongs in <head>; the body is what's between <!--BODY--> and <!--/BODY-->.
const page = read('index.html');
const head = page.slice(0, page.indexOf('<!--BODY-->')), body = page.slice(page.indexOf('<!--BODY-->') + 11, page.indexOf('<!--/BODY-->'));
const safe = (js) => js.replace(/<\/script/gi, '<\\/script');
const shell = (headExtra, bodyEnd) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
${headExtra}
</head>
<body>
${body}${bodyEnd}
</body>
</html>
`;

// three.js, React and MUI inside, JSX compiled, React's production build. Fonts imported by code (the PDF's) come in as base64 text,
// pictures (the board photos, src/textures) as data URLs.
// jsPDF loads html2canvas, DOMPurify and canvg only for HTML and SVG pages, which Kobo never asks it for: they stay out.
const options = { bundle: true, format: 'esm', minify: true, write: false, target: 'es2020', legalComments: 'eof', jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.ttf': 'base64', '.jpg': 'dataurl' }, external: ['html2canvas', 'dompurify', 'canvg'], logLevel: 'warning' };
// One file for the offline app and claude.ai: what the code imports only when it's needed (import()) is folded into it.
const out = await build({ ...options, stdin: { contents: source, resolveDir: SRC, loader: 'jsx', sourcefile: 'kobo.jsx' } });
const bundle = safe(out.outputFiles[0].text);
// The web's: the same code, with each import() split into a file of its own under assets/, named by its content so browsers can
// keep it for good. The rest stays in the page. (Code splitting needs a real entry point, so the joined source is given as one.)
const entry = { name: 'kobo-entry', setup(b) {
  b.onResolve({ filter: /^kobo-app$/ }, () => ({ path: 'kobo-app', namespace: 'kobo' }));
  b.onLoad({ filter: /.*/, namespace: 'kobo' }, () => ({ contents: source, loader: 'jsx', resolveDir: SRC }));
} };
const web = await build({ ...options, entryPoints: ['kobo-app'], plugins: [entry], splitting: true, outdir: join(DIST, 'web'), entryNames: '[name]', chunkNames: 'assets/[name]-[hash]' });

// 1. Offline: the fonts inlined as data URIs, nothing from the internet.
let fonts = read('fonts/fonts.css');
for (const f of readdirSync(join(SRC, 'fonts')).filter(f => f.endsWith('.woff2'))) fonts = fonts.split(`url(${f})`).join(`url(data:font/woff2;base64,${readFileSync(join(SRC, 'fonts', f)).toString('base64')})`);
const offlineHead = head.replace(/<link [^>]*fonts\.(googleapis|gstatic)\.com[^>]*>\n?/g, '').replace('<meta name="claude:viewport-fit-sides" content="cover">\n', '') + `<style>\n${fonts}</style>`;
writeFileSync(join(DIST, 'kobo.html'), shell(offlineHead, `<script type="module">\n${bundle}</script>`));
// The website for AWS: served with a config.json, it uses the API instead of this browser's storage. The page holds the entry, as
// the offline file does; its import() calls fetch ./assets/…, which resolve against the page's own address. Old assets are cleared
// here, but stay on S3 (infra: DeployAssets keeps them), so a tab still running an older page can still fetch its own.
const ASSETS = join(DIST, 'web', 'assets');
rmSync(ASSETS, { recursive: true, force: true });
mkdirSync(ASSETS, { recursive: true });
// What a link to the app shows when it's shared, and what a search result says (the artifact and the offline file need neither).
const webHead = offlineHead.replace('<title>Kobo</title>', `<title>Kobo: draw your home in 3D and try furniture in it</title>
<meta name="description" content="Draw a room or a whole flat from its measurements, to the centimetre, and try furniture, paint and flooring in it before you buy or build. Free, no account needed.">
<link rel="canonical" href="https://app.kobo.design/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Kobo">
<meta property="og:title" content="Kobo: draw your home in 3D and try furniture in it">
<meta property="og:description" content="Draw a room or a whole flat from its measurements and try furniture, paint and flooring in it before you buy or build.">
<meta property="og:url" content="https://app.kobo.design/">
<meta property="og:image" content="https://kobo.design/img/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="A bedroom drawn in 3D in Kobo, with a bed, two wooden bedside tables, sage panelling and an oak floor.">
<meta name="twitter:card" content="summary_large_image">`);
let webEntry = '';
for (const f of web.outputFiles) {
  const rel = f.path.slice(join(DIST, 'web').length + 1).replace(/\\/g, '/');
  if (rel === 'kobo-app.js') webEntry = safe(f.text); else writeFileSync(join(DIST, 'web', rel), f.contents);
}
writeFileSync(join(DIST, 'web', 'index.html'), shell(webHead, `<script type="module">\n${webEntry}</script>`));
// its privacy page, served beside it: the consent bar, the feedback dialog and Google's sign-in screen link to it
writeFileSync(join(DIST, 'web', 'privacy.html'), read('privacy.html'));

// 2. claude.ai artifact: the page content only (the platform adds the document shell), the same bundle.
writeFileSync(join(DIST, 'kobo-claude.html'), head + body + `<script type="module">\n${bundle}</script>\n`);
const kb = (f) => Math.round(readFileSync(join(DIST, f)).length / 1024);
console.log(`dist/kobo.html ${kb('kobo.html')} KB · dist/kobo-claude.html ${kb('kobo-claude.html')} KB · dist/web/index.html ${kb('web/index.html')} KB`
  + readdirSync(ASSETS).map(f => ` + ${f} ${kb('web/assets/' + f)} KB`).join(''));
