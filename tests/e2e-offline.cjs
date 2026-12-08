/* Browser test: Kobo as one file opened from disk (dist/kobo.html), with every network request blocked.
   A: make a home from the example flat, work on its Nursery (add an IKEA product from Add furniture, Undo and Redo, open a wall's
   page, change the room's size and undo it), publish it, download it, reload, find it in Explore (its card, the kinds, the author's
   page, opening it to look), then the Catalogue (search, filters) and How it's made. B, a fresh browser profile, opens the downloaded
   file. Any console error, page error or network request fails it. Run: node tests/e2e-offline.cjs (after npm run build). */
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');

const file = 'file://' + path.resolve(__dirname, '..', process.env.KOBO_DIST || 'dist', 'kobo.html').replace(/\\/g, '/');
const out = path.join(__dirname, 'output'); fs.mkdirSync(out, { recursive: true });

/* ---------- Checks: one line per check that passes; the first one that fails stops the run with exit code 1 ---------- */
const problems = [];               // console errors, page errors and network requests, from every page: any of them fails the next check
let passed = 0, current = null;
class Failed extends Error {}
function fail(msg) { throw new Failed(msg); }
function quiet() { if (problems.length) fail(problems.join('\n       ')); }
let lastOk = Date.now();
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
/* Waits until fn() (in Node) returns something truthy, then checks it. */
async function until(fn, msg, timeout = 15000) {
  const end = Date.now() + timeout; let v;
  for (;;) { v = await fn(); if (v) break; if (Date.now() > end) { quiet(); fail(`${msg}: not after ${timeout / 1000} s`); } await new Promise(r => setTimeout(r, 150)); }
  ok(msg);
  return v;
}

/* Chromium with WebGL in software (the 3D). When the Chromium this Playwright wants isn't installed (npx playwright install chromium),
   the newest one in Playwright's folder is used instead. */
async function launch() {
  const args = ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'];
  try { return await chromium.launch({ args }); } catch (e) {
    if (!/Executable doesn't exist/.test(e.message)) throw e;
    const root = path.resolve(chromium.executablePath(), '..', '..', '..');
    const found = fs.readdirSync(root).map(d => /^chromium_headless_shell-(\d+)$/.exec(d)).filter(Boolean).sort((a, b) => b[1] - a[1]).map((m) => {
      const dir = path.join(root, m[0]), sub = fs.readdirSync(dir).find(x => x.startsWith('chrome-headless-shell'));
      return sub && path.join(dir, sub, process.platform === 'win32' ? 'chrome-headless-shell.exe' : 'chrome-headless-shell');
    }).find(x => x && fs.existsSync(x));
    if (!found) throw e;
    console.log(`note: Playwright's own Chromium isn't installed (npx playwright install chromium); using ${found}`);
    return chromium.launch({ args, executablePath: found });
  }
}

(async () => {
  const browser = await launch();
  const person = async (who) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 }, acceptDownloads: true, locale: 'en-GB' });
    await ctx.route('**/*', (r) => {
      const u = r.request().url();
      if (/^(file|blob|data):/.test(u)) return r.continue();
      problems.push(`${who} network request (blocked): ${u}`);
      return r.abort();
    });
    const page = await ctx.newPage();
    page.on('pageerror', e => problems.push(`${who} page error: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') problems.push(`${who} console error: ${m.text()}`); });
    page.on('dialog', d => { problems.push(`${who} unexpected ${d.type()} dialog: ${d.message()}`); d.dismiss(); });
    current = page;
    return { ctx, page };
  };
  let saved;
  try {
    /* ================= A: a home made, furnished, published and downloaded ================= */
    console.log('A: make, furnish, publish, download');
    const { page } = await person('A');
    await page.goto(file + '#rooms');
    await see(page.getByRole('heading', { name: 'My homes' }), 'My homes opens from the file');
    await see(page.getByText('Offline · saved in this browser'), 'the header says homes are kept in this browser');
    check(await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].some(f => f.family.replace(/"/g, '') === 'Geist' && f.status === 'loaded'); }),
      'the Geist font is inlined and loaded');
    await see(page.getByText('Nothing here yet'), 'My homes is empty at first');

    // New home from the example flat
    await page.getByRole('button', { name: 'New home' }).click();
    const nh = page.getByRole('dialog', { name: 'New home' });
    await see(nh, 'New home opens its dialog');
    await nh.getByRole('radio', { name: /Two-bedroom flat/ }).click();
    check(await nh.getByRole('radio', { name: /Two-bedroom flat/ }).getAttribute('aria-checked') === 'true', 'the example flat is picked');
    await nh.getByLabel('Name').fill('Piso offline');
    await nh.getByRole('button', { name: 'Create room' }).click();
    await gone(nh, 'the dialog closes on Create room');

    // The studio: the whole flat first, then its Nursery
    const panel = page.getByRole('complementary', { name: 'Room panel' });
    await see(panel, 'the studio opens with its panel');
    await until(() => page.evaluate(() => { const c = document.querySelector('#stage canvas'); return !!c && !document.getElementById('stage-host').hidden && c.width > 0; }), 'the 3D stage draws');
    await see(panel.getByText(/^Rooms · 5 ·/), 'the Rooms tab lists the flat’s 5 rooms');
    const roomSel = page.getByLabel('Room to show');
    check(JSON.stringify(await roomSel.locator('option').allTextContents()) === JSON.stringify(['Whole home', 'Hall', 'Living room', 'Kitchen', 'Bedroom', 'Nursery']),
      'the room menu lists the whole home and its rooms', await roomSel.locator('option').allTextContents());
    await roomSel.selectOption({ label: 'Nursery' });
    await see(panel.getByRole('tab', { name: 'Room', selected: true }), 'choosing the Nursery opens its Room tab');
    await see(panel.getByRole('button', { name: /^Back wall/ }), 'the Room tab shows the room as a tree');

    // Add furniture: an IKEA product, found by searching
    const pieces = panel.locator('[data-ga="sel"]');
    const before = await pieces.count();
    check(before > 0, 'the Nursery comes furnished', before);
    await panel.getByRole('button', { name: 'Add furniture' }).click();
    const af = page.getByRole('dialog', { name: 'Add furniture' });
    await see(af, 'Add furniture opens');
    await af.getByRole('searchbox', { name: 'Search products or shops' }).fill('gulliver');
    const ikea = af.locator('article').filter({ hasText: 'IKEA' }).first();
    await see(ikea, 'searching “gulliver” finds an IKEA product');
    const product = (await ikea.locator('h3').textContent()).trim();
    check(/gulliver/i.test(product), 'the product found is a GULLIVER', product);
    await ikea.getByRole('button', { name: 'Add', exact: true }).click();
    await see(page.getByText('Added to the room. Drag it into place.'), 'Add puts it in the room');
    await af.getByRole('button', { name: 'Done' }).click();
    await gone(af, 'Done closes Add furniture');
    await until(async () => (await pieces.count()) === before + 1, `the tree lists ${before + 1} pieces`);
    await see(page.getByRole('region', { name: 'Selected' }).getByRole('heading', { name: product }), 'the new piece is selected and its panel shows its name');
    await page.screenshot({ path: path.join(out, 'o1-editor.png') });

    // Undo and Redo
    const undo = page.getByRole('button', { name: 'Undo' }), redo = page.getByRole('button', { name: 'Redo' });
    check(await undo.isEnabled() && !(await redo.isEnabled()), 'Undo is on and Redo off after a change');
    await undo.click();
    await until(async () => (await pieces.count()) === before, 'Undo takes the piece out again');
    await gone(page.getByRole('region', { name: 'Selected' }), 'its panel closes with it');
    check(await redo.isEnabled(), 'Redo is on after Undo');
    await redo.click();
    await until(async () => (await pieces.count()) === before + 1, 'Redo puts it back');

    // A wall's page
    await panel.getByRole('button', { name: /^Back wall/ }).click();
    await see(panel.getByRole('heading', { name: 'Back wall' }), 'a wall’s line opens its page');
    await see(panel.getByText(/^[\d.,]+ ?(cm|m) long$/), 'the wall’s page says how long it is');
    await panel.getByRole('button', { name: 'Nursery', exact: true }).click();
    await see(panel.getByRole('button', { name: /^Back wall/ }), 'its way back returns to the tree');

    // The room's size, changed and undone
    const roomRow = panel.getByRole('button', { name: /^Nursery/ });
    const size0 = (await roomRow.innerText()).replace(/\s+/g, ' ');
    await roomRow.click();
    await see(panel.getByRole('heading', { name: 'Name and size' }), 'the room’s line opens Name and size');
    const width = panel.getByRole('spinbutton', { name: 'Width' });
    check(await width.inputValue() === '300', 'its width reads 300 cm', await width.inputValue());
    await width.fill('320'); await width.press('Enter');
    await panel.getByRole('button', { name: 'Nursery', exact: true }).click();
    const size1 = await until(async () => { const t = (await roomRow.innerText()).replace(/\s+/g, ' '); return t !== size0 && t; }, 'typing a new width resizes the room');
    check(/3[.,]2|320/.test(size1), 'the tree shows the new width', size1);
    await undo.click();
    await until(async () => (await roomRow.innerText()).replace(/\s+/g, ' ') === size0, 'Undo puts the old size back');

    // Publish, then download
    await page.getByRole('button', { name: 'Publish' }).click();
    await see(page.getByRole('button', { name: 'Update in Explore' }), 'Publish puts it in Explore (the button turns to Update)', 60000);
    await page.getByRole('button', { name: 'More' }).click();
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.getByRole('menuitem', { name: 'Download' }).click()]);
    saved = path.join(out, dl.suggestedFilename());
    await dl.saveAs(saved);
    check(dl.suggestedFilename() === 'piso-offline.kobo.json', 'Download saves the home as a file', dl.suggestedFilename());
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    const card = page.locator('article').filter({ hasText: 'Piso offline' });
    await see(card, 'Back goes to My homes, with the home’s card');
    await see(card.getByText('In Explore'), 'the card says it is in Explore');

    // Reload: still there, and in Explore
    await page.reload();
    await see(page.getByRole('heading', { name: 'My homes' }), 'the page reloads');
    await see(card, 'the home is still in My homes after a reload');
    await page.getByRole('tab', { name: 'Explore' }).click();
    const pub = page.locator('article').filter({ hasText: 'Piso offline' });
    await see(pub, 'Explore shows the published home');
    check(await pub.locator('img').evaluate(i => i.src.startsWith('blob:') && i.complete && i.naturalWidth > 0), 'its card shows the picture taken when publishing');
    check(/5 rooms/.test(await pub.innerText()), 'its card says it has 5 rooms', await pub.innerText());
    await page.screenshot({ path: path.join(out, 'o2-explore.png') });
    await page.getByRole('button', { name: 'Rooms', exact: true }).click();
    await see(page.getByText('No rooms published yet'), 'Rooms (single rooms) leaves the flat out');
    await page.getByRole('button', { name: 'Homes', exact: true }).click();
    await see(pub, 'Homes shows it');
    await page.getByRole('button', { name: 'All', exact: true }).click();

    // The author's page, from the chip on the card
    const chip = pub.getByRole('link', { name: /^By / });
    const href = await chip.getAttribute('href');
    check(/^#by=[\w-]+$/.test(href), 'the card’s author chip links to an author page', href);
    await chip.click();
    await until(() => page.evaluate(() => location.hash.startsWith('#by=')), 'the chip opens the author page');
    await see(page.getByText(/^1 project/), 'the author page counts 1 project');
    check(await page.locator('article').count() === 1, 'and shows its card', await page.locator('article').count());
    await page.getByRole('link', { name: 'Explore' }).first().click();

    // Looking at the published copy
    await pub.getByRole('button', { name: 'Piso offline' }).click();
    await see(page.getByRole('tab', { name: 'In this home' }), 'opening the card shows the published home, to look at');
    await see(panel.getByText(product).first(), 'its list has the IKEA product');
    await see(page.getByRole('button', { name: 'Copy to my homes' }), 'it offers Copy to my homes');
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await gone(panel, 'Back closes it');

    // The Catalogue: search and filters
    await page.getByRole('tab', { name: 'Catalogue' }).click();
    await see(page.getByRole('heading', { name: 'Catalogue' }), 'the Catalogue opens');
    const catTotal = () => page.evaluate(() => {
      const main = document.querySelector('main'), n = main.querySelectorAll('article').length;
      const m = /([\d,.]+) more/.exec(main.innerText); return n + (m ? +m[1].replace(/[,.]/g, '') : 0);
    });
    const all = await catTotal();
    check(all > 500, 'it lists the built-in catalogues', all);
    await page.getByRole('button', { name: 'Furniture', exact: true }).click();
    const furn = await catTotal();
    check(furn > 0 && furn < all, 'Furniture narrows it', furn);
    await page.getByRole('combobox', { name: /^Price/ }).click();
    await page.getByRole('option').nth(1).click();          // the lowest price step
    const cheap = await until(async () => { const n = await catTotal(); return n < furn && n; }, 'a price filter narrows it again');
    check(cheap > 0, 'something is under the lowest price', cheap);
    await page.getByRole('combobox', { name: /^Price/ }).click();
    await page.getByRole('option', { name: 'Any price' }).click();
    const fitW = page.getByRole('textbox', { name: 'Width to fit in' });
    await fitW.fill('50'); await fitW.press('Enter');
    await until(async () => { const n = await catTotal(); return n > 0 && n < furn; }, 'Fits in: a width of 50 cm leaves only narrower pieces');
    await fitW.fill(''); await fitW.press('Enter');
    await until(async () => (await catTotal()) === furn, 'clearing it shows all the furniture again');
    await page.getByRole('searchbox', { name: 'Search products, shops or colour codes' }).fill('chest of drawers');
    const chest = page.locator('article').filter({ hasText: 'Kobo basics' }).filter({ has: page.getByRole('heading', { name: 'Chest of drawers', exact: true }) });
    await see(chest, 'searching finds Kobo’s chest of drawers');

    // How it's made, from its card's name (its picture too: the hammer is gone)
    check(await chest.getByRole('button', { name: /How it.s made/ }).count() === 0, 'the card has no hammer: its name and picture open it');
    await chest.getByRole('heading', { name: 'Chest of drawers', exact: true }).getByRole('button').click();
    await until(() => page.evaluate(() => location.hash === '#make=basic/dresser'), 'How it’s made has its own address');
    const guide = page.getByRole('region', { name: 'Chest of drawers' });   // a guide at its own address is a page (a region), not a dialog
    await see(guide, 'How it’s made opens for the chest of drawers');
    await guide.getByRole('button', { name: 'Step 1', exact: true }).click();
    check(await guide.getByRole('button', { name: 'Step 1', exact: true }).getAttribute('aria-pressed') === 'true', 'its steps can be stepped through');
    await guide.getByRole('button', { name: 'Close' }).click();
    await gone(guide, 'Close closes it');
    check(await page.evaluate(() => location.hash) === '#catalogue', 'and goes back to the Catalogue', await page.evaluate(() => location.hash));

    // a product you buy opens in the same 3D view, to look at: no steps, only About
    await page.getByRole('searchbox', { name: 'Search products, shops or colour codes' }).fill('MALM');
    const malm = page.locator('article').filter({ hasText: 'IKEA' }).first(), malmName = (await malm.getByRole('heading').innerText()).trim();
    await malm.getByRole('heading').getByRole('button').click();
    await until(() => page.evaluate(() => location.hash.startsWith('#make=ikea-es/')), 'an IKEA product has its 3D view at its own address');
    const look = page.getByRole('region', { name: malmName });
    await see(look, 'it opens in 3D');
    check(await look.getByRole('button', { name: 'Step 1', exact: true }).count() === 0, 'with no steps: Kobo doesn’t make it');
    check(await look.getByRole('tab', { name: 'About' }).count() === 1 && await look.getByRole('tab', { name: 'Parts' }).count() === 0, 'and only its About tab');
    await look.getByRole('button', { name: 'Close' }).click();
    await gone(look, 'Close closes it');

    // the file
    const j = JSON.parse(fs.readFileSync(saved, 'utf8'));
    check(j.app === 'kobo-home' && j.home.rooms.length === 5, 'the file holds the home and its 5 rooms', { app: j.app, rooms: j.home.rooms.length });
    check(Object.keys(j.assets).length >= 1, 'the file carries its picture', Object.keys(j.assets).length);
    check(j.home.rooms.find(r => r.name === 'Nursery').items.some(it => it.p.name === product), 'the file has the IKEA product in the Nursery');
    console.log(`     file: ${Math.round(fs.statSync(saved).size / 1024)} KB`);

    /* ================= B: another browser profile opens the file ================= */
    console.log('B: open the downloaded file');
    const b = await person('B');
    await b.page.goto(file + '#rooms');
    await see(b.page.getByText('Nothing here yet'), 'B starts with no homes');
    await b.page.locator('input[type=file]').setInputFiles(saved);
    const bPanel = b.page.getByRole('complementary', { name: 'Room panel' });
    await see(bPanel, 'Open a file opens the home in the studio');
    check(await bPanel.getByLabel('Home name').inputValue() === 'Piso offline', 'it is the home from the file', await bPanel.getByLabel('Home name').inputValue());
    await see(bPanel.getByText(/^Rooms · 5 ·/), 'with its 5 rooms');
    await b.page.getByRole('button', { name: 'Back', exact: true }).click();
    const bCard = b.page.locator('article').filter({ hasText: 'Piso offline' });
    await see(bCard, 'it is in B’s homes');
    check(await bCard.locator('img').evaluate(i => i.src.startsWith('blob:') && i.complete && i.naturalWidth > 0), 'its card shows the picture the file carried');
    await b.page.screenshot({ path: path.join(out, 'o3-imported.png') });
    current = null;
    quiet();
    console.log(`PASS e2e-offline: ${passed} checks`);
  } catch (e) {
    console.log(`FAIL e2e-offline after ${passed} checks: ${e instanceof Failed ? e.message : e.stack || e}`);
    if (current) await current.screenshot({ path: path.join(out, 'o-fail.png') }).then(() => console.log('     screenshot: tests/output/o-fail.png'), () => {});
    process.exitCode = 1;
  }
  await browser.close();
  process.exit(process.exitCode || 0);
})();
