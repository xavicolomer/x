// Builds three pages from src/:
//   dist/kobo.html         the offline app: one self-contained file (three.js, React, MUI, fonts and the catalogues inside, no network)
//   dist/web/index.html    the same file, deployed to AWS by infra/ (with a config.json it uses the API and Cognito)
//   dist/kobo-claude.html  the same app for claude.ai artifacts (the page content only; fonts from Google Fonts)
// Usage: npm run build
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// fileURLToPath, not URL.pathname: on Windows .pathname gives "/D:/..." and the build writes to "D:\D:\...".
// KOBO_DIST builds somewhere else than dist/ (a folder under this one), so two builds at once don't write over each other.
const SRC = fileURLToPath(new URL('./src/', import.meta.url)), DIST = fileURLToPath(new URL(`./${process.env.KOBO_DIST || 'dist'}/`, import.meta.url));
// Normalise line endings: with git's autocrlf on Windows the sources arrive as CRLF, and the "\n" matches below would miss.
const read = (f) => readFileSync(join(SRC, f), 'utf8').replace(/\r\n/g, '\n');
mkdirSync(DIST, { recursive: true });

// The app is one shared scope, as it always was: the logic first (the 3D engine with the finish engine inside it, the runtimes,
// the data layer, the catalogue, the plans and kits, analytics), then the screens, React components in src/ui, which use the
// logic's names directly. The data layer calls render() and toast(), which the screens define (src/ui/store.jsx).
const LOGIC = ['runtime-local.js', 'runtime-aws.js', 'app-data.js', 'catalog.js', 'plans.js', 'kits.js', 'fits.js', 'social.js', 'analytics.js'];
// The screens, in order: a file may use the names of the ones before it at load, and any of them at run time.
const UI = ['store.jsx', 'theme.jsx', 'router.jsx', 'parts.jsx', 'dialogs.jsx', 'cards.jsx', 'account.jsx', 'pages/explore.jsx', 'pages/homes.jsx',
  'pages/saved.jsx', 'pages/catalogue.jsx', 'pages/shop.jsx', 'pages/makers.jsx', 'pages/admin.jsx', 'studio/studio.jsx', 'studio/room.jsx', 'studio/walls.jsx', 'studio/pickers.jsx', 'studio/list.jsx', 'studio/spaces.jsx', 'studio/props.jsx', 'studio/dialogs.jsx', 'guide/assembly.jsx', 'guide/projector.jsx',
  'shell.jsx', 'boot.jsx'];
const imports = `import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
${read('ui/imports.js')}
`;
// The catalogues that ship with the app (src/data, docs/CATALOG.md); the API serves the same files (BUILTIN_SHOPS in infra/lambda/api.mjs).
const SHOPS = ['ikea-es', 'servei-estacio', 'kobo-paint', 'bruguer', 'titanlux'];
const seed = `const SHOP_SEEDS = { ${SHOPS.map(id => `'${id}': ${read(`data/${id}.json`).trim()}`).join(', ')} };\n`;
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

// One bundle for all three: three.js, React and MUI inside, JSX compiled, React's production build.
const out = await build({ stdin: { contents: source, resolveDir: SRC, loader: 'jsx', sourcefile: 'kobo.jsx' }, bundle: true, format: 'esm', minify: true,
  write: false, target: 'es2020', legalComments: 'eof', jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'warning' });
const bundle = safe(out.outputFiles[0].text);

// 1. Offline: the fonts inlined as data URIs, nothing from the internet.
let fonts = read('fonts/fonts.css');
for (const f of readdirSync(join(SRC, 'fonts')).filter(f => f.endsWith('.woff2'))) fonts = fonts.split(`url(${f})`).join(`url(data:font/woff2;base64,${readFileSync(join(SRC, 'fonts', f)).toString('base64')})`);
const offlineHead = head.replace(/<link [^>]*fonts\.(googleapis|gstatic)\.com[^>]*>\n?/g, '').replace('<meta name="claude:viewport-fit-sides" content="cover">\n', '') + `<style>\n${fonts}</style>`;
writeFileSync(join(DIST, 'kobo.html'), shell(offlineHead, `<script type="module">\n${bundle}</script>`));
// The same file is the website for AWS: served with a config.json, it uses the API instead of this browser's storage.
mkdirSync(join(DIST, 'web'), { recursive: true });
writeFileSync(join(DIST, 'web', 'index.html'), readFileSync(join(DIST, 'kobo.html')));
// its privacy page, served beside it: the consent bar, the feedback dialog and Google's sign-in screen link to it
writeFileSync(join(DIST, 'web', 'privacy.html'), read('privacy.html'));

// 2. claude.ai artifact: the page content only (the platform adds the document shell), the same bundle.
writeFileSync(join(DIST, 'kobo-claude.html'), head + body + `<script type="module">\n${bundle}</script>\n`);
const kb = (f) => Math.round(readFileSync(join(DIST, f)).length / 1024);
console.log(`dist/kobo.html ${kb('kobo.html')} KB · dist/kobo-claude.html ${kb('kobo-claude.html')} KB`);
