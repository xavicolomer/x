/* Browser test: Kobo on the web, against the real API code (devApp from infra/dev/server.mjs, in memory, on port 8099), with the
   dev sign-in (a name prompt). Four people:
   - Admin (a vendor) lists a sofa with a photo in For shops;
   - Ana makes a room signed out, signs in (it moves into her account), furnishes it with that sofa, publishes it and makes an invite
     link to edit it;
   - Bea finds it in Explore (its card, cover, author), rates it, saves it to a new list, copies it, opens Ana's invite, sees the
     stars and saves on the card and on Ana's author page, filters the Catalogue by shop, and shares her list with a link;
   - Ana opens Bea's list from the link and copies it;
   - Cai, signed out, opens a KALLAX's How it's made from its address on a fresh load.
   Any console error, page error or request to another host fails it. Run: node tests/e2e-aws.mjs (after npm run build). */
import { createServer } from 'node:http';
import { devApp } from '../infra/dev/server.mjs';
import { fileURLToPath } from 'node:url';
import { join, dirname, resolve } from 'node:path';
import { mkdirSync, readdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const here = dirname(fileURLToPath(import.meta.url)), out = join(here, 'output'); mkdirSync(out, { recursive: true });
const PORT = 8099, URL0 = `http://localhost:${PORT}/`;

/* ---------- Checks: one line per check that passes; the first one that fails stops the run with exit code 1 ---------- */
const problems = [];               // console errors, page errors and requests elsewhere, from every page: any of them fails the next check
let passed = 0, current = null, lastOk = Date.now();
class Failed extends Error {}
const fail = (msg) => { throw new Failed(msg); };
const quiet = () => { if (problems.length) fail(problems.join('\n       ')); };
function ok(msg) {
  quiet(); passed++;
  const s = (Date.now() - lastOk) / 1000; lastOk = Date.now();
  console.log('  ok   ' + msg + (s >= 3 ? ` (${s.toFixed(1)} s)` : ''));
}
function check(cond, msg, got) { if (!cond) fail(msg + (got !== undefined ? ` (got ${JSON.stringify(got)})` : '')); ok(msg); }
async function see(loc, msg, timeout = 15000) {
  try { await loc.first().waitFor({ state: 'visible', timeout }); } catch (e) { quiet(); fail(`${msg}: not on the page after ${timeout / 1000} s`); }
  ok(msg);
}
async function gone(loc, msg, timeout = 15000) {
  try { await loc.first().waitFor({ state: 'hidden', timeout }); } catch (e) { quiet(); fail(`${msg}: still on the page after ${timeout / 1000} s`); }
  ok(msg);
}
async function until(fn, msg, timeout = 15000) {
  const end = Date.now() + timeout; let v;
  for (;;) { v = await fn(); if (v) break; if (Date.now() > end) { quiet(); fail(`${msg}: not after ${timeout / 1000} s`); } await new Promise(r => setTimeout(r, 150)); }
  ok(msg);
  return v;
}
const imgLoaded = (loc) => loc.evaluate(i => i.complete && i.naturalWidth > 0);

/* Chromium with WebGL in software (the 3D). When the Chromium this Playwright wants isn't installed (npx playwright install chromium),
   the newest one in Playwright's folder is used instead. */
async function launch() {
  const args = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'];
  try { return await chromium.launch({ args }); } catch (e) {
    if (!/Executable doesn't exist/.test(e.message)) throw e;
    const root = resolve(chromium.executablePath(), '..', '..', '..');
    const found = readdirSync(root).map(d => /^chromium_headless_shell-(\d+)$/.exec(d)).filter(Boolean).sort((a, b) => b[1] - a[1]).map((m) => {
      const dir = join(root, m[0]), sub = readdirSync(dir).find(x => x.startsWith('chrome-headless-shell'));
      return sub && join(dir, sub, process.platform === 'win32' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell');
    }).find(x => x && existsSync(x));
    if (!found) throw e;
    console.log(`note: Playwright's own Chromium isn't installed (npx playwright install chromium); using ${found}`);
    return chromium.launch({ args, executablePath: found });
  }
}

const server = createServer(devApp({ dataFile: null }));
await new Promise((res, rej) => { server.once('error', rej); server.listen(PORT, res); });
const browser = await launch();
/* A person in their own browser profile. The dev sign-in asks for a name (answered with theirs); auth signs them in from the start. */
async function person(name, auth) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 }, locale: 'en-GB' });
  if (auth) await ctx.addInitScript((a) => { if (!localStorage.getItem('kobo-auth')) localStorage.setItem('kobo-auth', JSON.stringify(a)); }, auth);
  await ctx.route('**/*', (r) => {
    const u = r.request().url();
    if (u.startsWith(URL0) || /^(blob|data):/.test(u)) return r.continue();
    problems.push(`${name}: request to another host (blocked): ${u}`);
    return r.abort();
  });
  const page = await ctx.newPage();
  page.on('dialog', (d) => { if (d.type() === 'prompt') d.accept(name); else { problems.push(`${name}: unexpected ${d.type()} dialog: ${d.message()}`); d.dismiss(); } });
  page.on('pageerror', e => problems.push(`${name} page error: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error') problems.push(`${name} console error: ${m.text()}${m.location().url ? ' at ' + m.location().url : ''}`); });
  current = page;
  return page;
}
const panelOf = (page) => page.getByRole('complementary', { name: 'Room panel' });
const studioOf = (page) => page.locator('[data-area="studio"]');      // the studio, over the page it was opened from
async function signIn(page, name) {
  await page.getByRole('button', { name: 'Sign in' }).first().click();
  await see(page.getByRole('button', { name: `Your account: ${name}` }), `${name} signs in (the dev sign-in asks for a name)`);
}
/* Add furniture in the studio's Room tab: search, then Add on the first card of that shop. Returns the product's name. */
async function addFurniture(page, q, shop) {
  const panel = panelOf(page);
  await panel.getByRole('button', { name: 'Add furniture' }).click();
  const af = page.getByRole('dialog', { name: 'Add furniture' });
  await af.getByRole('searchbox', { name: 'Search products or shops' }).fill(q);
  const card = af.locator('article').filter({ hasText: shop }).first();
  await see(card, `Add furniture finds “${q}” from ${shop}`);
  const name = (await card.locator('h3').textContent()).trim();
  await card.getByRole('button', { name: 'Add', exact: true }).click();
  await see(page.getByText('Added to the room. Drag it into place.'), `${name} goes in the room`);
  await af.getByRole('button', { name: 'Done' }).click();
  await gone(af, 'Done closes Add furniture');
  return { name, card };
}

let code = 0;
try {
  /* ================= Admin, a vendor: a shop and a product with a photo ================= */
  console.log('Admin: a shop with a product');
  const admin = await person('Admin', { id: 'dev:dev-admin:Admin', refresh: null, exp: Date.now() + 864e5, claims: { sub: 'dev-admin', name: 'Admin' } });
  await admin.goto(URL0 + '#shop');
  await see(admin.getByRole('heading', { name: 'Your shop' }), 'For shops opens to a vendor');
  await admin.getByRole('textbox', { name: 'Name', exact: true }).fill('Casa Lino');
  await admin.getByRole('button', { name: 'Save', exact: true }).click();
  await see(admin.getByText('Saved. Your shop is in the catalogue.'), 'the shop saves');
  await admin.getByRole('button', { name: 'Add a product' }).click();
  const pf = admin.getByRole('dialog', { name: 'Add a product' });
  await see(pf, 'Add a product opens its form');
  await pf.getByRole('textbox', { name: 'Name', exact: true }).fill('Lino sofa');
  await pf.getByRole('combobox', { name: /^What it is/ }).click();
  await admin.getByRole('option', { name: 'Sofa or armchair' }).click();
  await pf.getByRole('spinbutton', { name: /^Price per/ }).fill('1290');
  const specs = pf.locator('input[aria-label="Spec"]'), values = pf.locator('input[aria-label="Value"]');
  const labels = await specs.evaluateAll(xs => xs.map(x => x.value));
  check(JSON.stringify(labels) === JSON.stringify(['Width', 'Depth', 'Height']), 'a sofa asks for its width, depth and height', labels);
  for (const [i, v] of ['214', '92', '80'].entries()) await values.nth(i).fill(v);
  await pf.locator('input[type=file][accept="image/*"]').setInputFiles(join(here, 'fixtures', 'pattern.jpg'));
  await see(pf.getByText('Uploaded.', { exact: true }), 'its photo uploads');
  await pf.getByRole('button', { name: 'Add product' }).click();
  await see(admin.getByText('Lino sofa is in the catalogue.'), 'Add product lists it');
  const row = admin.getByRole('table', { name: 'Products' }).getByRole('row').filter({ hasText: 'Lino sofa' });
  await see(row, 'the products table has it');
  check(/1,290\.00/.test(await row.innerText()) && /214 cm · 92 cm · 80 cm/.test(await row.innerText()), 'with its price and size in cm', await row.innerText());

  /* ================= Ana: a room made signed out, signed in, furnished, published, shared ================= */
  console.log('Ana: a room, signed in, furnished, published');
  const ana = await person('Ana');
  await ana.goto(URL0 + '#rooms');
  await see(ana.getByRole('heading', { name: 'My homes' }), 'My homes opens on the web');
  await see(ana.getByRole('button', { name: 'Sign in' }), 'signed out, the header offers Sign in');
  check(await ana.getByRole('tab', { name: 'Saved', exact: true }).count() === 1, 'the web has Saved in the header');
  await ana.getByRole('button', { name: 'New home' }).click();
  const nh = ana.getByRole('dialog', { name: 'New home' });
  await nh.getByRole('radio', { name: /^Nursery/ }).click();
  await nh.getByLabel('Name').fill('Habitación infantil');
  await nh.getByRole('button', { name: 'Create room' }).click();
  await see(panelOf(ana).getByRole('tab', { name: 'Room', selected: true }), 'a one-room home opens on its Room tab');
  await ana.getByRole('button', { name: 'Back', exact: true }).click();
  const anaCard = ana.locator('article').filter({ hasText: 'Habitación infantil' });
  await see(anaCard, 'the room is in My homes, signed out');
  await signIn(ana, 'Ana');
  await see(anaCard, 'signing in keeps it: it moves into her account');
  await ana.getByRole('tab', { name: 'For shops' }).click();
  await see(ana.getByText('Listing products in Kobo needs a vendor account.', { exact: false }), 'For shops tells a non-vendor how to get listed');
  await ana.getByRole('tab', { name: 'My homes' }).click();
  await anaCard.getByRole('button', { name: 'Habitación infantil' }).click();
  await see(panelOf(ana).getByRole('tab', { name: 'Room', selected: true }), 'her room opens in the studio');
  const pieces = panelOf(ana).locator('[data-ga="sel"]'), n0 = await pieces.count();
  const { name: sofa } = await addFurniture(ana, 'lino', 'Casa Lino');
  check(sofa === 'Lino sofa', 'it is the shop’s sofa', sofa);
  await until(async () => (await pieces.count()) === n0 + 1, 'the tree lists it');
  await ana.getByRole('button', { name: 'Publish' }).click();
  await see(ana.getByRole('button', { name: 'Update in Explore' }), 'Publish puts it in Explore', 60000);
  // an invite link to edit it
  await ana.getByRole('button', { name: 'More' }).click();
  await ana.getByRole('menuitem', { name: 'Share…' }).click();
  const sh = ana.getByRole('dialog', { name: 'Share this home' });
  await see(sh, 'Share… opens');
  await sh.getByRole('button', { name: 'Can edit' }).click();
  await sh.getByRole('button', { name: 'Create an invite link' }).click();
  const invite = sh.getByRole('textbox', { name: 'Invite link, to edit' });
  await see(invite, 'it makes an invite link to edit');
  const joinUrl = await invite.inputValue();
  check(/#join=[\w-]{20,}$/.test(joinUrl), 'the link is a #join address', joinUrl);
  await see(sh.getByText('Invites not used yet'), 'the invite waits in the list');
  await sh.getByRole('button', { name: 'Close' }).click();
  await ana.getByRole('button', { name: 'Back', exact: true }).click();
  await see(anaCard.getByText('In Explore'), 'her card says it is in Explore');

  /* ================= Bea: Explore, rating, a list, a copy, the invite ================= */
  console.log('Bea: Explore, rate, save, copy, join');
  const bea = await person('Bea');
  await bea.goto(URL0 + '#explore');
  await signIn(bea, 'Bea');
  const pub = bea.locator('article').filter({ hasText: 'Habitación infantil' });
  await see(pub, 'Explore shows Ana’s room');
  await see(pub.getByRole('link', { name: 'By Ana: see their projects' }), 'its author chip names Ana');
  check(await imgLoaded(pub.locator('img')), 'its picture loads from the server');
  check(/1,290\.00/.test(await pub.innerText()) && /Casa Lino/.test(await pub.innerText()), 'its card adds up the sofa and names its shop', await pub.innerText());
  await bea.screenshot({ path: join(out, 'a1-bea-explore.png') });
  await bea.getByRole('button', { name: 'Furniture', exact: true }).click();
  await see(bea.getByText('No furniture yet'), 'Explore’s Furniture is empty (no pieces published)');
  await bea.getByRole('button', { name: 'All', exact: true }).click();
  await bea.getByRole('tab', { name: 'New', exact: true }).click();
  await see(pub, 'New lists it too');

  // looking at it, rating it, saving it
  await pub.getByRole('button', { name: 'Habitación infantil' }).click();
  const bPanel = panelOf(bea);
  await see(bPanel.getByRole('tab', { name: 'In this room' }), 'opening the card shows the room to look at');
  await see(bPanel.getByText('Lino sofa'), 'its list has the sofa');
  await see(studioOf(bea).getByRole('link', { name: 'By Ana: see their projects' }), 'the studio’s bar says whose it is');
  await bPanel.locator('label').filter({ hasText: '4 Stars' }).click();
  await see(bPanel.getByText(/Your rating: tap it again to take it back · 4\.0 from 1 rating/), 'Bea rates it 4 stars');
  await studioOf(bea).getByRole('button', { name: 'Save to a list' }).click();
  const sv = bea.getByRole('dialog', { name: 'Save to a list' });
  await see(sv.getByText('No lists yet.', { exact: false }), 'Save to a list opens, with no lists yet');
  await sv.getByRole('textbox', { name: 'A new list' }).fill('Bedroom ideas');
  await sv.getByRole('button', { name: 'Add', exact: true }).click();
  check(await sv.getByRole('checkbox', { name: 'Bedroom ideas' }).isChecked(), 'a new list is made there, ticked');
  await sv.getByRole('button', { name: 'Done' }).click();
  await see(bea.getByText('Saved in Bedroom ideas.'), 'Done saves it in the list');
  await see(studioOf(bea).getByRole('button', { name: 'Saved in 1 list' }), 'the bookmark says it is saved');
  await studioOf(bea).getByRole('button', { name: 'Copy to my homes' }).click();
  await see(bea.getByText('Copied to My homes.', { exact: false }), 'Copy to my homes copies it');
  await see(bPanel.getByRole('tab', { name: 'Room', selected: true }), 'and opens the copy to change');
  await bea.getByRole('button', { name: 'Back', exact: true }).click();
  await bea.getByRole('tab', { name: 'My homes' }).click();
  await see(bea.locator('article').filter({ hasText: 'Copy of Habitación infantil' }), 'the copy is in Bea’s homes');

  // Ana's invite
  await bea.goto(joinUrl);
  const joinDlg = bea.getByRole('dialog', { name: 'Open this home?' });
  await see(joinDlg, 'the invite link asks Bea to open the home');
  check(/Ana invites you to look at and change “Habitación infantil”/.test(await joinDlg.innerText()), 'it says who invites her, to what', await joinDlg.innerText());
  await joinDlg.getByRole('button', { name: 'Open it' }).click();
  await see(bea.getByText(/^Ana’s · /), 'it opens Ana’s home for Bea to edit');
  await see(bPanel.getByRole('tab', { name: 'Room', selected: true }), 'on its Room tab');
  await bea.getByRole('button', { name: 'Back', exact: true }).click();
  const shared = bea.getByRole('region', { name: 'Shared with you' }).locator('article').filter({ hasText: 'Habitación infantil' });
  await see(shared, 'My homes lists it under Shared with you');
  await see(shared.getByText('You can edit'), 'which says she can edit it');

  // Explore after a reload: the stars and the save on the card; the author's page
  await bea.goto(URL0 + '#explore');
  await bea.reload();
  await see(pub.getByRole('img', { name: 'Rated 4.0 out of 5 by 1 person' }), 'the card shows the stars');
  await see(pub.getByRole('img', { name: 'Saved by 1 person' }), 'and how many saved it');
  await see(pub.getByRole('button', { name: 'Saved in 1 list' }), 'and its bookmark is filled for Bea');
  await pub.getByRole('link', { name: 'By Ana: see their projects' }).click();
  await see(bea.getByRole('heading', { name: 'Ana', exact: true }), 'the author chip opens Ana’s page');
  check(await bea.evaluate(() => location.hash) === '#by=dev-ana', 'at her address', await bea.evaluate(() => location.hash));
  await see(bea.getByText('1 project · ★ 4.0 from 1 rating · saved 1 time'), 'her page adds up her projects, stars and saves');
  check(await bea.locator('main article').count() === 1, 'and shows her project', await bea.locator('main article').count());

  // the Catalogue, by shop
  await bea.getByRole('tab', { name: 'Catalogue' }).click();
  await bea.getByRole('combobox', { name: /^Shop/ }).click();
  await bea.getByRole('option', { name: 'Casa Lino' }).click();
  await until(async () => (await bea.locator('main article').count()) === 1, 'the Catalogue’s shop filter shows only Casa Lino’s product');
  const lino = bea.locator('main article').first();
  check(/Lino sofa/.test(await lino.innerText()), 'it is the sofa', await lino.innerText());
  check(await imgLoaded(lino.locator('img')), 'with its photo');

  // Saved: the list, shared with a link
  await bea.getByRole('tab', { name: 'Saved' }).click();
  const listCard = bea.locator('main article').filter({ hasText: 'Bedroom ideas' });
  await see(listCard, 'Saved shows the new list');
  check(/1 saved/.test(await listCard.innerText()) && /Only you/.test(await listCard.innerText()), 'with 1 thing in it, private', await listCard.innerText());
  await listCard.getByRole('link', { name: 'Bedroom ideas' }).click();
  await see(bea.getByRole('heading', { name: 'Bedroom ideas' }), 'the list opens');
  await see(bea.locator('main article').filter({ hasText: 'Habitación infantil' }), 'with Ana’s room in it');
  await bea.getByRole('button', { name: 'Share…' }).click();
  const ls = bea.getByRole('dialog', { name: 'Share the list' });
  await ls.getByRole('switch', { name: 'Anyone with the link can see it' }).click();
  const linkBox = ls.getByRole('textbox', { name: 'The list’s link' });
  await see(linkBox, 'sharing it makes a link');
  const listUrl = await linkBox.inputValue();
  check(/#list=[\w-]{20,}$/.test(listUrl), 'the link is a #list address', listUrl);
  await ls.getByRole('button', { name: 'Close' }).click();
  await see(bea.getByText('1 saved · Shared with a link'), 'the list says it is shared');
  await bea.screenshot({ path: join(out, 'a2-bea-list.png') });

  /* ================= Ana: Bea's list from its link ================= */
  console.log('Ana: a list shared with a link');
  current = ana;
  await ana.goto(listUrl);
  await see(ana.getByRole('heading', { name: 'Bedroom ideas' }), 'the link opens Bea’s list for Ana');
  await see(ana.getByText('A list by Bea · 1 saved'), 'it says whose it is');
  await see(ana.locator('main article').filter({ hasText: 'Habitación infantil' }), 'with what is in it');
  check(!(await ana.getByRole('button', { name: 'Take out' }).count()), 'read-only: nothing to take out');
  await ana.getByRole('button', { name: 'Copy to my lists' }).click();
  await see(ana.getByText('Copied to your lists.', { exact: false }), 'Copy to my lists copies it');
  await until(() => ana.evaluate(() => /^#saved\/[\w-]+$/.test(location.hash)), 'and opens Ana’s copy');
  await see(ana.getByRole('button', { name: 'Take out' }), 'which is hers to change');
  await ana.getByRole('tab', { name: 'My homes' }).click();
  await see(anaCard, 'Ana’s homes still have her room');
  check(await ana.locator('main article').count() === 1, 'and only that: Bea’s copy is Bea’s', await ana.locator('main article').count());

  /* ================= Cai: a KALLAX's How it's made from its link, on a fresh load ================= */
  // The shops' catalogue comes after Kobo connects: the guide waited for neither and went back to Explore (Kobo's basics are built in).
  console.log('Cai: a shop product’s guide from its address');
  const cai = await person('Cai');
  await cai.goto(URL0 + '#make=ikea-es/ikea-20275814');
  const looks = cai.getByRole('group', { name: 'Look' });
  await see(looks.getByRole('button', { name: 'Load' }), 'a KALLAX’s guide opens from its address, with its Load look');
  check(await cai.evaluate(() => location.hash) === '#make=ikea-es/ikea-20275814', 'and stays at it', await cai.evaluate(() => location.hash));
  await looks.getByRole('button', { name: 'Load' }).click();
  await see(cai.getByText('What it can carry, full of'), 'Load says what it can carry');
  current = null;
  quiet();
  console.log(`PASS e2e-aws: ${passed} checks`);
} catch (e) {
  console.log(`FAIL e2e-aws after ${passed} checks: ${e instanceof Failed ? e.message : e.stack || e}`);
  if (current) await current.screenshot({ path: join(out, 'a-fail.png') }).then(() => console.log('     screenshot: tests/output/a-fail.png'), () => {});
  code = 1;
}
await browser.close();
server.close();
process.exit(code);
