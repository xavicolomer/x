/* Analytics (src/analytics.js) and how a sign-in is told apart (signInKind, src/runtime-aws.js): what each event carries, that
   nothing private goes in a product's or a project's item, that what happens before Google's script may load waits for it (or a
   no), and that failures are counted by kind at most GA_FAILS a page. The two files run in a vm with a stand-in page: gtag's calls
   land in window.dataLayer, as they do in the browser before gtag.js reads them. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = (f) => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');

function page({ admin = false, consent = null } = {}) {
  const store = new Map(), handlers = {};
  if (consent) store.set('kobo-consent', JSON.stringify({ analytics: consent, at: new Date().toISOString(), version: /PRIVACY_VERSION = '([\d-]+)'/.exec(src('analytics.js'))[1] }));
  const window = { addEventListener: (k, f) => { handlers[k] = f; } };
  const ctx = vm.createContext({
    window, S: { isAdmin: admin }, render() {}, console, URL, URLSearchParams,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    location: { hash: '#explore', origin: 'https://app.kobo.design', search: '', hostname: 'app.kobo.design' },
    document: { addEventListener() {}, createElement: () => ({}), head: { appendChild() {} }, cookie: '' },
  });
  vm.runInContext(`${src('runtime-aws.js')}\n${src('analytics.js')}
this.__a = { signInKind, SIGN_UP_WINDOW, analyticsStart, setConsent, trackSoon, track, gaItem, gaProject, trackView, trackSelect, trackFail, GA_FAILS };`, ctx);
  // the events gtag was given, as [name, params], copied out of the vm's realm so deepEqual compares values
  const sent = () => [...(window.dataLayer || [])].map(a => [...a]).filter(a => a[0] === 'event').map(a => [a[1], a[2]]);
  return { a: ctx.__a, window, handlers, store, sent };
}

test('signInKind: a Google account linked just now is a sign-up, one linked before a login, a password one always a login', () => {
  const { a } = page();
  const now = Date.UTC(2026, 11, 12, 20), auth = Math.floor(now / 1000);
  const g = (made) => ({ auth_time: auth, identities: [{ providerName: 'Google', dateCreated: String(made) }] });
  assert.deepEqual({ ...a.signInKind(g(now - 3000), now) }, { method: 'google', fresh: true });
  assert.deepEqual({ ...a.signInKind(g(now - 86400e3 * 13), now) }, { method: 'google', fresh: false });
  assert.equal(a.signInKind(g(now - a.SIGN_UP_WINDOW - 1000), now).fresh, false);
  assert.deepEqual({ ...a.signInKind({ auth_time: auth, email: 'x@y.z' }, now) }, { method: 'email', fresh: false });
  assert.equal(a.signInKind({ identities: [{ providerName: 'a b <c>' }] }, now).method, 'email', 'an odd provider name never goes out');
  assert.deepEqual({ ...a.signInKind(null, now) }, { method: 'email', fresh: false });
});

test('gaItem: a built-in shop\'s product by its ref, name, shop and price; a vendor\'s only as vendor and its kind', () => {
  const { a } = page();
  const ikea = a.gaItem({ ref: 'shop:ikea-es:s29275907', name: 'KALLAX', kind: 'bookcase', price: 59.99, variant: 'v-white' });
  assert.deepEqual({ ...ikea }, { item_id: 'shop:ikea-es:s29275907', item_category: 'bookcase', item_name: 'KALLAX', item_brand: 'ikea-es', item_variant: 'v-white', price: 59.99 });
  assert.equal(a.gaItem({ ref: 'basic:dresser', name: 'Chest of drawers', kind: 'dresser' }).item_brand, 'kobo');
  const v = a.gaItem({ ref: 'shop:abc123def:p9', name: 'Ana’s table', kind: 'table', price: 300 });
  assert.deepEqual({ ...v }, { item_id: 'vendor', item_category: 'table' }, 'a vendor\'s shop is its account: no name, no price');
});

test('gaProject: a piece by its id, a home only when it\'s Kobo\'s own, never a name', () => {
  const { a } = page();
  assert.deepEqual({ ...a.gaProject({ type: 'piece', id: 'pc-mx95z0', name: 'Mine', house: false }) }, { item_id: 'piece:pc-mx95z0', item_category: 'piece', item_brand: 'people' });
  assert.equal(a.gaProject({ type: 'home', id: 'r-abc', house: true }).item_id, 'home:r-abc');
  assert.equal(a.gaProject({ type: 'home', id: 'r-abc', house: false }).item_id, 'home');
  assert.equal(a.gaProject({ type: 'piece', id: 'x/../y' }).item_id, 'piece', 'an id that isn\'t a plain one stays out');
  assert.ok(!JSON.stringify(a.gaProject({ type: 'piece', id: 'pc-1', name: 'Mine' })).includes('Mine'));
});

test('a sign-in before Google\'s script can load waits for it, and goes out after a yes', () => {
  const { a, sent } = page();
  a.trackSoon('sign_up', { method: 'google' });
  a.analyticsStart('G-TEST12345');                       // no answer yet: the bar asks, nothing loads
  assert.deepEqual(sent(), []);
  a.setConsent('granted');
  const names = sent().map(e => e[0]);
  assert.deepEqual(names, ['page_view', 'sign_up']);
  assert.deepEqual({ ...sent()[1][1] }, { method: 'google' });
  a.setConsent('granted');                              // a second yes (two handlers on one click) sends nothing more
  assert.deepEqual(sent().map(e => e[0]), ['page_view', 'sign_up']);
});

test('a no drops what was waiting, and Kobo\'s own devices never send it', () => {
  const no = page();
  no.a.trackSoon('login', { method: 'email' });
  no.a.analyticsStart('G-TEST12345');
  no.a.setConsent('denied');
  no.a.setConsent('granted');                           // a yes later on the same page: the login was already dropped
  assert.deepEqual(no.sent().map(e => e[0]), ['page_view']);
  const own = page({ admin: true, consent: 'granted' });
  own.a.trackSoon('login', { method: 'google' });
  own.a.analyticsStart('G-TEST12345');
  assert.deepEqual(own.sent(), []);
  assert.equal(own.store.get('kobo-internal'), '1');
});

test('view_item and select_item carry the item in GA4\'s ecommerce shape', () => {
  const { a, sent } = page({ consent: 'granted' });
  a.analyticsStart('G-TEST12345');
  const it = a.gaItem({ ref: 'shop:ikea-es:s1', name: 'KALLAX', kind: 'bookcase', price: 59.99 });
  a.trackView(it); a.trackSelect('catalogue', it);
  const [, view, sel] = sent();
  assert.equal(view[0], 'view_item'); assert.equal(view[1].currency, 'EUR'); assert.equal(view[1].value, 59.99); assert.equal(view[1].items[0].item_name, 'KALLAX');
  assert.equal(sel[0], 'select_item'); assert.equal(sel[1].item_list_id, 'catalogue'); assert.equal(sel[1].items[0].item_list_id, 'catalogue');
  a.trackView(a.gaItem({ ref: 'shop:abc:p', kind: 'table' }));
  assert.equal('value' in sent()[3][1], false, 'no price, no value');
});

test('failures count by kind, Kobo\'s own scripts only, at most GA_FAILS a page', () => {
  const { a, sent, handlers } = page({ consent: 'granted' });
  a.analyticsStart('G-TEST12345');
  handlers.error({ filename: 'chrome-extension://abc/x.js' });
  handlers.error({ filename: 'https://app.kobo.design.evil.test/x.js' });
  handlers.error({ filename: 'https://app.kobo.design/assets/index.js', message: 'what someone typed' });
  handlers.unhandledrejection({});
  for (let i = 0; i < 10; i++) a.trackFail('save_failed');
  const fails = sent().filter(e => e[0] === 'app_error');
  assert.equal(fails.length, a.GA_FAILS);
  assert.deepEqual(fails.slice(0, 2).map(e => e[1].kind), ['script', 'promise']);
  assert.ok(fails.every(e => Object.keys(e[1]).join() === 'kind'), 'only the kind, never a message');
});
