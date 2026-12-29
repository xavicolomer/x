// The pictures the hardware guides show when their link is shared (WhatsApp, X, LinkedIn, Google Discover): each guide's own drawing beside
// its name, 1200 × 630, in both languages → landing/img/guides/<slug>.png. Run by hand when a drawing or a name changes:
//   node tools/guide-cards.mjs            (needs Chrome or Edge; CHROME=<path> to name one)
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { FIGS, startOf, numberIn, wordsIn } from '../landing/guides.js';
import { guidesFrom, CARD } from './guide-pages.mjs';
import { LOGO } from './compare-pages.mjs';

const here = (f) => fileURLToPath(new URL(`../${f}`, import.meta.url)), css = readFileSync(here('landing/landing.css'), 'utf8');
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(f => f && existsSync(f));
if (!chrome) throw new Error('No Chrome or Edge found: CHROME=<path to one>');
const font = (name, file) => `@font-face { font-family: "${name}"; font-weight: 100 900; src: url(data:font/woff2;base64,${readFileSync(here(`src/fonts/${file}`)).toString('base64')}) format("woff2"); }`;
const LINE = { en: 'Types, sizes and strength, drawn to the makers’ measurements', es: 'Tipos, medidas y resistencia, con los datos de sus fabricantes' };
const out = here('landing/img/guides'), tmp = mkdtempSync(join(tmpdir(), 'kb-cards-'));
mkdirSync(out, { recursive: true });
try {
  for (const a of guidesFrom(JSON.parse(readFileSync(here('src/data/hardware.json'), 'utf8')))) for (const lang of ['en', 'es']) {
    const [name, { opt, t }] = CARD[a.id], svg = FIGS[name].draw({ ...startOf(name, opt), t }, wordsIn(lang), numberIn(lang), {}), page = join(tmp, `${a[lang].slug}.html`), png = join(out, `${a[lang].slug}.png`);
    writeFileSync(page, `<!doctype html><html lang="${lang}"><meta charset="utf-8"><style>${css}
${font('Geist', 'geist-latin.woff2')}${font('Geist Mono', 'geist-mono-latin.woff2')}
html, body { margin: 0; width: ${CARD.w}px; height: ${CARD.h}px; overflow: hidden; background: #fff; }
.gcard { width: 100%; height: 100%; box-sizing: border-box; padding: 64px 40px 64px 72px; display: grid; grid-template-columns: 500px 1fr; gap: 24px; align-items: center; }
.gcard .t { height: 100%; display: flex; flex-direction: column; } .gcard .k { display: flex; align-items: center; gap: 12px; font: 700 34px var(--font); } .gcard .k svg { width: 40px; height: 40px; color: var(--accent); }
.gcard h1 { margin: auto 0 20px; font: 800 70px/1.02 var(--font); letter-spacing: -.035em; } .gcard p { margin: 0 0 auto; font: 400 28px/1.35 var(--font); color: var(--muted); }
.gcard .gd-draw { max-width: none; }</style><div class="gcard gd"><div class="t"><div class="k">${LOGO}Kobo</div><h1>${a[lang].gcard}</h1><p>${LINE[lang]}</p></div><div class="gd-draw">${svg}</div></div></html>`);
    execFileSync(chrome, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', `--user-data-dir=${join(tmp, 'profile')}`, '--force-device-scale-factor=1', `--window-size=${CARD.w},${CARD.h}`, `--screenshot=${png}`, pathToFileURL(page).href], { stdio: 'ignore', timeout: 60000 });
    console.log(png, `${Math.round(readFileSync(png).length / 1024)} KB`);
  }
} finally { rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }); }
