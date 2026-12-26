/* The addresses (src/ui/router.jsx) and what analytics sends for them: a home open in the studio has one, over the page it was opened
   from, so Back closes it and a link to a published home opens it. The file runs in a vm with a stand-in for the browser's history. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const src = (f) => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const PATH = src('analytics.js').match(/function pagePath\([\s\S]*?\n}\n/)[0];

/* entries: the history the page is loaded with, the last one open. Back and a link's hashchange come at once here. */
function open(...entries) {
  const list = entries.map(e => (typeof e === 'string' ? { hash: e, state: null } : e)), on = [];
  let at = list.length - 1;
  const fire = () => on.forEach(f => f()), url = (u) => u.slice(u.indexOf('#') + 1);
  const location = { get hash() { return list[at].hash ? '#' + list[at].hash : ''; }, set hash(h) { list.splice(++at, 99, { hash: h.replace(/^#/, ''), state: null }); fire(); } };
  const history = { get state() { return list[at].state; }, pushState(state, t, u) { list.splice(++at, 99, { hash: url(u), state }); }, replaceState(state, t, u) { list[at] = { hash: url(u), state }; },
    back() { if (at) at--; fire(); }, forward() { if (at < list.length - 1) at++; fire(); } };
  const ctx = vm.createContext({ location, history, console, window: { addEventListener: (k, f) => { if (k === 'hashchange') on.push(f); }, dispatchEvent: fire }, HashChangeEvent: class {} });
  // guideFrom comes later in the app's one scope (guide/assembly.jsx): reading it as the page loads stops the whole app
  vm.runInContext(`${src('ui/router.jsx')}\nlet guideFrom = 'explore';\n${PATH}\nthis.r = { parseRoute, routeShown, studioGo, studioLeave, studioHash, pagePath, from: () => studioFrom };`, ctx);
  return { ...ctx.r, history, hash: () => location.hash, go: (h) => { location.hash = h; }, list, page: () => ctx.r.routeShown(ctx.r.parseRoute()).page };
}
const plain = (v) => JSON.parse(JSON.stringify(v));

test('router: a home has an address of its own, and only a well-made one', () => {
  const a = open('explore');
  assert.deepEqual(plain(a.parseRoute('#home=kobo-1/h_2').studio), { kind: 'home', owner: 'kobo-1', id: 'h_2' });
  assert.deepEqual(plain(a.parseRoute('#shared=u1/h2').studio), { kind: 'shared', owner: 'u1', id: 'h2' });
  assert.deepEqual(plain(a.parseRoute('#edit=h2').studio), { kind: 'edit', id: 'h2' });
  for (const h of ['#home=u1', '#home=u1/h2/x', '#home=u 1/h2', '#edit=', '#edit=<b>', `#home=${'a'.repeat(81)}/x`]) assert.equal(a.parseRoute(h).studio, undefined, h);
  assert.deepEqual([{ mode: 'edit', id: 'h' }, { mode: 'view', owner: 'u', id: 'h' }, { mode: 'edit', id: 'h', share: { owner: 'u' } }, { mode: 'view', id: 'h', version: { back: { mode: 'edit', id: 'h' } } }].map(a.studioHash),
    ['edit=h', 'home=u/h', 'shared=u/h', 'edit=h']);
});
test('router: the page loads at any address, a guide’s or a home’s included', () => {
  for (const h of ['', 'explore', 'piece=u/p', 'make=basic/dresser', 'home=u/h', 'edit=h', 'shared=u/h', 'nonsense']) { const a = open(h); assert.equal(a.from(), h === 'nonsense' ? h : 'explore', h); assert.equal(a.page(), 'explore', h); }
});
test('router: a home opens over its page, and closing it or Back goes back there', () => {
  const a = open('explore', 'catalogue');
  a.studioGo({ mode: 'view', owner: 'u', id: 'h' });
  assert.deepEqual([a.hash(), a.page(), a.list.length], ['#home=u/h', 'catalogue', 3]);
  a.studioGo({ mode: 'edit', id: 'mine' });                       // a copy of it made: the same entry
  assert.deepEqual([a.hash(), a.page(), a.list.length], ['#edit=mine', 'catalogue', 3]);
  a.studioLeave(); assert.equal(a.hash(), '#catalogue');
  a.history.forward(); assert.deepEqual([a.hash(), a.page()], ['#edit=mine', 'catalogue']);
  a.history.back(); a.history.back(); assert.equal(a.hash(), '#explore');
  const again = open('explore', 'catalogue', { hash: 'home=u/h', state: { kobo: 'home', under: 'catalogue' } });      // the page loaded again with it open
  assert.equal(again.page(), 'catalogue'); again.studioLeave(); assert.equal(again.hash(), '#catalogue');
});
test('router: a home left for its author and come back to still closes to the page it was opened from', () => {
  for (const link of [false, true]) {
    const a = open('catalogue'), st = { mode: 'view', owner: 'u', id: 'h' };
    if (link) a.go('home=u/h');
    a.studioGo(st); a.go('by=u'); assert.equal(a.page(), 'by');
    a.history.back(); assert.deepEqual([a.hash(), a.page()], ['#home=u/h', 'catalogue']);
    a.studioLeave(); assert.equal(a.hash(), '#catalogue');
  }
});
test('router: a home opened from a link closes to Explore, and doesn’t leave Kobo', () => {
  const a = open('home=u/h');
  a.studioLeave(); assert.deepEqual([a.hash(), a.list.length], ['#explore', 1]);
  a.studioLeave(); assert.equal(a.hash(), '#explore', 'nothing open: nothing to leave');
});
test('router: analytics hears that a home is open, never whose or which', () => {
  const a = open('explore');
  assert.deepEqual(['#home=owner-1/home-2', '#edit=home-2', '#shared=owner-1/home-2', '#home=', '#piece=owner-1/p2', '#explore'].map(h => a.pagePath(h)), ['/studio/view', '/studio/edit', '/studio/shared', '/studio/view', '/piece/p2', '/explore']);
});
