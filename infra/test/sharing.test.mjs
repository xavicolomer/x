/* Revisions, versions and sharing: who can open, save, restore and share a home, and that nothing is lost when two copies save. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeHandler } from '../lambda/api.mjs';
import { FakeDb } from '../dev/fake-db.mjs';

const setup = () => {          // h.clock.t moves time on (every call to now() also adds a millisecond)
  const clock = { t: 1000 };
  const h = makeHandler({ db: new FakeDb(), table: 't', now: () => ++clock.t, presign: async ({ key, type }) => ({ url: 'https://upload', fields: { key, 'Content-Type': type } }) });
  h.clock = clock;
  return h;
};
const as = (sub, name = sub) => ({ authorizer: { jwt: { claims: { sub, name } } } });
const call = async (h, routeKey, { params = {}, body, user } = {}) => {
  const r = await h({ routeKey, pathParameters: params, body: body && JSON.stringify(body), requestContext: user || {} });
  return { status: r.statusCode, body: JSON.parse(r.body || '{}') };
};
const home = { name: 'Piso', rooms: [{ id: 'room-1', name: 'Salón', w: 4, l: 5, h: 2.6, items: [] }] };
const save = (h, user, id, doc, extra = {}) => call(h, 'PUT /api/me/drafts/{id}', { params: { id }, body: { doc, ...extra }, user: as(user) });
const saveAs = (h, user, owner, id, doc, extra = {}) => call(h, 'PUT /api/drafts/{owner}/{id}', { params: { owner, id }, body: { doc, ...extra }, user: as(user) });
const open = (h, user, owner, id) => call(h, 'GET /api/drafts/{owner}/{id}', { params: { owner, id }, user: as(user) });
const versions = (h, user, owner, id) => call(h, 'GET /api/drafts/{owner}/{id}/versions', { params: { owner, id }, user: as(user) });
const version = (h, user, owner, id, at) => call(h, 'GET /api/drafts/{owner}/{id}/versions/{at}', { params: { owner, id, at: String(at) }, user: as(user) });
const invite = (h, user, id, role) => call(h, 'POST /api/me/drafts/{id}/invites', { params: { id }, body: { role }, user: as(user) });
const accept = (h, user, token) => call(h, 'POST /api/invites/accept', { body: { token }, user: as(user) });
const access = (h, user, id) => call(h, 'GET /api/me/drafts/{id}/access', { params: { id }, user: as(user) });
const join = async (h, owner, id, role, user) => accept(h, user, (await invite(h, owner, id, role)).body.token);
const nameOf = (r) => JSON.parse(r.body.doc).name;

test('revisions: a save from an older copy is refused with the newer home; keeping yours makes the newer one a version', async () => {
  const h = setup();
  let r = await save(h, 'ana', 'r-1', home, { baseRev: 0 });
  assert.deepEqual([r.status, r.body.rev], [200, 1]);
  r = await save(h, 'ana', 'r-1', { ...home, name: 'Phone' }, { baseRev: 1 });             // her phone
  assert.equal(r.body.rev, 2);
  r = await save(h, 'ana', 'r-1', { ...home, name: 'Laptop' }, { baseRev: 1 });            // her laptop, opened before that
  assert.deepEqual([r.status, r.body.rev, nameOf(r), r.body.savedByName], [409, 2, 'Phone', 'ana']);
  r = await save(h, 'ana', 'r-1', { ...home, name: 'Laptop' }, { baseRev: 1, force: true });
  assert.deepEqual([r.status, r.body.rev], [200, 3]);
  const vs = (await versions(h, 'ana', 'ana', 'r-1')).body.versions;
  assert.equal(nameOf(await version(h, 'ana', 'ana', 'r-1', vs[0].at)), 'Phone');           // what "keep mine" replaced
  assert.equal(nameOf(await open(h, 'ana', 'ana', 'r-1')), 'Laptop');
  assert.equal((await save(h, 'ana', 'r-1', { ...home, name: 'Old page' })).status, 200);   // a page from before revisions still saves
  assert.equal((await call(h, 'GET /api/me/drafts', { user: as('ana') })).body.drafts[0].rev, 4);
});

test('versions: at most one every 15 minutes, newest first; a restore keeps the current home as a version; 30 days', async () => {
  const h = setup();
  for (let i = 1; i <= 5; i++) await save(h, 'ana', 'r-1', { ...home, name: 'v' + i });       // one sitting
  let vs = (await versions(h, 'ana', 'ana', 'r-1')).body.versions;
  assert.equal(vs.length, 1);                                // the home as it was when the sitting began
  assert.equal(nameOf(await version(h, 'ana', 'ana', 'r-1', vs[0].at)), 'v1');
  h.clock.t += 16 * 60e3;
  await save(h, 'ana', 'r-1', { ...home, name: 'v6' });
  vs = (await versions(h, 'ana', 'ana', 'r-1')).body.versions;
  assert.equal(vs.length, 2);
  assert.equal(nameOf(await version(h, 'ana', 'ana', 'r-1', vs[0].at)), 'v5');
  const r = await call(h, 'POST /api/drafts/{owner}/{id}/versions/{at}/restore', { params: { owner: 'ana', id: 'r-1', at: String(vs[1].at) }, user: as('ana') });
  assert.equal(r.status, 200); assert.equal(nameOf(r), 'v1');
  const now = await open(h, 'ana', 'ana', 'r-1');
  assert.deepEqual([nameOf(now), now.body.rev], ['v1', r.body.rev]);
  vs = (await versions(h, 'ana', 'ana', 'r-1')).body.versions;
  assert.equal(vs.length, 3);
  assert.equal(nameOf(await version(h, 'ana', 'ana', 'r-1', vs[0].at)), 'v6');               // the restore can be undone from here
  h.clock.t += 31 * 864e5;
  assert.equal((await versions(h, 'ana', 'ana', 'r-1')).body.versions.length, 0);
  assert.equal((await version(h, 'ana', 'ana', 'r-1', vs[0].at)).status, 404);
});

test('invites: only for your own home; a link works once and for 7 days, never for its owner', async () => {
  const h = setup();
  await save(h, 'ana', 'r-1', home);
  assert.equal((await invite(h, 'bea', 'r-1', 'edit')).status, 404);                       // bea has no home r-1
  assert.equal((await invite(h, 'ana', 'r-1', 'admin')).status, 400);
  const inv = (await invite(h, 'ana', 'r-1', 'edit')).body;
  assert.match(inv.token, /^[\w-]{32}$/);
  const peek = await call(h, 'POST /api/invites/peek', { body: { token: inv.token }, user: as('bea', 'Bea') });
  assert.deepEqual([peek.body.ownerName, peek.body.homeName, peek.body.role, peek.body.current], ['ana', 'Piso', 'edit', null]);
  assert.equal((await accept(h, 'ana', inv.token)).status, 409);                           // not for its owner, and not used up
  assert.equal((await call(h, 'POST /api/invites/accept', { body: { token: inv.token } })).status, 401);
  assert.equal((await accept(h, 'bea', inv.token)).status, 200);
  assert.equal((await accept(h, 'cai', inv.token)).status, 404);                           // used
  const shared = (await call(h, 'GET /api/me/shared', { user: as('bea') })).body.shared;
  assert.deepEqual(shared.map(s => [s.owner, s.id, s.role, s.ownerName, JSON.parse(s.doc).name]), [['ana', 'r-1', 'edit', 'ana', 'Piso']]);
  const late = (await invite(h, 'ana', 'r-1', 'view')).body;
  h.clock.t += 8 * 864e5;
  assert.equal((await accept(h, 'cai', late.token)).status, 404);                          // expired
  assert.equal((await call(h, 'POST /api/invites/peek', { body: { token: 'x'.repeat(32) }, user: as('cai') })).status, 404);
  assert.equal((await call(h, 'POST /api/invites/accept', { body: { token: '../x' }, user: as('cai') })).status, 404);
  const again = await join(h, 'ana', 'r-1', 'view', 'bea');                                // an invite never takes editing away
  assert.equal(again.body.role, 'edit');
});

test("roles: a viewer opens but can't save or see versions; an editor saves; only the owner sees and changes who has access", async () => {
  const h = setup();
  await save(h, 'ana', 'r-1', home);
  await join(h, 'ana', 'r-1', 'view', 'val'); await join(h, 'ana', 'r-1', 'edit', 'eli');
  assert.equal((await open(h, 'val', 'ana', 'r-1')).body.role, 'view');
  assert.equal((await open(h, 'eli', 'ana', 'r-1')).body.role, 'edit');
  assert.equal((await open(h, 'zed', 'ana', 'r-1')).status, 403);
  const rev = (await open(h, 'eli', 'ana', 'r-1')).body.rev;
  assert.equal((await saveAs(h, 'val', 'ana', 'r-1', home, { baseRev: rev })).status, 403);
  assert.equal((await saveAs(h, 'zed', 'ana', 'r-1', home, { baseRev: rev })).status, 403);
  assert.equal((await saveAs(h, 'eli', 'ana', 'r-1', { ...home, name: 'By Eli' }, { baseRev: rev })).status, 200);
  assert.equal(nameOf(await open(h, 'ana', 'ana', 'r-1')), 'By Eli');
  assert.equal((await versions(h, 'val', 'ana', 'r-1')).status, 403);
  assert.equal((await versions(h, 'eli', 'ana', 'r-1')).status, 200);
  assert.equal((await access(h, 'eli', 'r-1')).body.members.length, 0);                   // "your own home" routes only ever see yours
  assert.deepEqual((await access(h, 'ana', 'r-1')).body.members.map(m => [m.member, m.role]).sort(), [['eli', 'edit'], ['val', 'view']]);
  await call(h, 'PUT /api/me/drafts/{id}/members/{member}', { params: { id: 'r-1', member: 'val' }, body: { role: 'edit' }, user: as('eli') });
  assert.equal((await open(h, 'val', 'ana', 'r-1')).body.role, 'view');
  await call(h, 'PUT /api/me/drafts/{id}/members/{member}', { params: { id: 'r-1', member: 'val' }, body: { role: 'edit' }, user: as('ana') });
  assert.equal((await open(h, 'val', 'ana', 'r-1')).body.role, 'edit');
  assert.equal((await call(h, 'DELETE /api/me/drafts/{id}', { params: { id: 'r-1' }, user: as('eli') })).status, 200);   // deletes nothing of ana's
  assert.equal((await open(h, 'eli', 'ana', 'r-1')).status, 200);
});

test('access ends: the owner removes someone, someone leaves, an invite is cancelled, or the home is deleted', async () => {
  const h = setup();
  await save(h, 'ana', 'r-1', home);
  await join(h, 'ana', 'r-1', 'edit', 'eli'); await join(h, 'ana', 'r-1', 'view', 'val');
  const pending = (await invite(h, 'ana', 'r-1', 'view')).body;
  await call(h, 'DELETE /api/me/drafts/{id}/members/{member}', { params: { id: 'r-1', member: 'eli' }, user: as('ana') });
  assert.equal((await open(h, 'eli', 'ana', 'r-1')).status, 403);
  await call(h, 'DELETE /api/me/shared/{owner}/{id}', { params: { owner: 'ana', id: 'r-1' }, user: as('val') });
  assert.equal((await call(h, 'GET /api/me/shared', { user: as('val') })).body.shared.length, 0);
  const acc = (await access(h, 'ana', 'r-1')).body;
  assert.deepEqual([acc.members.length, acc.invites.length, acc.invites[0].role], [0, 1, 'view']);
  await call(h, 'DELETE /api/me/drafts/{id}/invites/{invite}', { params: { id: 'r-1', invite: acc.invites[0].invite }, user: as('ana') });
  assert.equal((await accept(h, 'cai', pending.token)).status, 404);
  await join(h, 'ana', 'r-1', 'edit', 'eli');
  const left = (await invite(h, 'ana', 'r-1', 'edit')).body;
  await call(h, 'DELETE /api/me/drafts/{id}', { params: { id: 'r-1' }, user: as('ana') });
  assert.equal((await call(h, 'GET /api/me/shared', { user: as('eli') })).body.shared.length, 0);
  assert.equal((await open(h, 'eli', 'ana', 'r-1')).status, 403);
  assert.equal((await accept(h, 'cai', left.token)).status, 404);
});

test('sharing limits: bad people, versions and invites in the path', async () => {
  const h = setup();
  assert.equal((await call(h, 'PUT /api/me/drafts/{id}/members/{member}', { params: { id: 'r-1', member: '../x' }, body: { role: 'edit' }, user: as('ana') })).status, 400);
  assert.equal((await call(h, 'GET /api/drafts/{owner}/{id}/versions/{at}', { params: { owner: 'ana', id: 'r-1', at: '1e9' }, user: as('ana') })).status, 400);
  assert.equal((await call(h, 'DELETE /api/me/drafts/{id}/invites/{invite}', { params: { id: 'r-1', invite: 'abc' }, user: as('ana') })).status, 400);
});
