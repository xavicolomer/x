import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeHandler, DEFAULT_SERVICES, RECHECK_DAYS } from '../lambda/api.mjs';
import { FakeDb } from '../dev/fake-db.mjs';

const setup = () => {          // h.mails: every email the API sent; h.clock.t moves time on
  const clock = { t: 1000 }, mails = [];
  const h = makeHandler({ db: new FakeDb(), table: 't', now: () => ++clock.t, presign: async () => ({}), site: 'https://app.test', adminEmail: 'hello@kobo.test',
    mail: async (m) => { mails.push(m); } });
  Object.assign(h, { clock, mails });
  return h;
};
const as = (sub, name = sub, groups = '', email = `${sub}@mail.test`) => ({ authorizer: { jwt: { claims: { sub, name, email, email_verified: 'true', 'cognito:groups': groups } } } });
const admin = as('mod', 'Mod', '[admins]');
const call = async (h, routeKey, { params = {}, body, user } = {}) => {
  const r = await h({ routeKey, pathParameters: params, body: body && JSON.stringify(body), requestContext: user || {} });
  return { status: r.statusCode, body: JSON.parse(r.body || '{}') };
};
const PHOTO = 'a'.repeat(32);
const profile = (over = {}) => ({ name: 'Taller Fusta', city: 'Girona', about: 'Furniture in solid wood.\nSince 2009.', ships: true,
  links: ['https://instagram.com/tallerfusta', 'javascript:alert(1)'], photos: [PHOTO, 'not-a-blob'], services: ['laser', 'cnc', 'made-up'], ...over });
const ALL_CHECKS = { code: true, work: true, photos: true, area: true };
const apply = async (h, sub = 'ana', over) => {
  await call(h, 'GET /api/me/maker', { user: as(sub) });
  return call(h, 'PUT /api/me/maker', { body: { doc: profile(over), submit: true }, user: as(sub) });
};
const queue = async (h) => (await call(h, 'GET /api/admin/makers', { user: admin })).body.makers;
const review = (h, id, body) => call(h, 'PUT /api/admin/makers/{id}', { params: { id }, body, user: admin });

test('services: Kobo’s list to start with; admins add and retire, never remove', async () => {
  const h = setup();
  assert.deepEqual((await call(h, 'GET /api/services')).body.services.map(s => s.id), DEFAULT_SERVICES.map(s => s.id));
  const next = [...DEFAULT_SERVICES.map(s => (s.id === 'cnc' ? { ...s, retired: true } : s)), { id: 'glass', group: 'make', name: 'Glass and mirrors' }];
  assert.equal((await call(h, 'PUT /api/settings/{id}', { params: { id: 'services' }, body: { doc: { services: next } }, user: as('ana') })).status, 403);
  assert.equal((await call(h, 'PUT /api/settings/{id}', { params: { id: 'services' }, body: { doc: { services: next } }, user: admin })).status, 200);
  const now = (await call(h, 'GET /api/services')).body.services;
  assert.equal(now.find(s => s.id === 'cnc').retired, true);
  assert.equal(now.at(-1).name, 'Glass and mirrors');
  const without = next.filter(s => s.id !== 'laser');
  const r = await call(h, 'PUT /api/settings/{id}', { params: { id: 'services' }, body: { doc: { services: without } }, user: admin });
  assert.equal(r.status, 400); assert.match(r.body.error, /Retire Laser cutting/);
  assert.equal((await call(h, 'PUT /api/settings/{id}', { params: { id: 'services' }, body: { doc: { services: [...next, { id: 'Bad Id', name: 'x' }] } }, user: admin })).status, 400);
  // a retired service can't be asked for any more
  await apply(h);
  assert.deepEqual(JSON.parse((await queue(h))[0].doc).services, ['laser']);
});

test('applying: a code first, then a complete profile goes to the admins and stays off the Makers page', async () => {
  const h = setup();
  assert.equal((await call(h, 'GET /api/me/maker')).status, 401);
  const first = (await call(h, 'GET /api/me/maker', { user: as('ana') })).body;
  assert.match(first.maker.code, /^kobo-[a-z2-9]{6}$/);
  assert.equal(first.maker.status, 'draft');
  assert.equal((await call(h, 'GET /api/me/maker', { user: as('ana') })).body.maker.code, first.maker.code);     // the same code every time
  const partial = await call(h, 'PUT /api/me/maker', { body: { doc: profile({ city: ' ' }), submit: true }, user: as('ana') });
  assert.equal(partial.status, 400); assert.match(partial.body.error, /town or city/);
  assert.equal((await call(h, 'PUT /api/me/maker', { body: { doc: profile({ city: '' }) }, user: as('ana') })).status, 200);   // a draft can be unfinished
  assert.equal(h.mails.length, 0);
  const r = await call(h, 'PUT /api/me/maker', { body: { doc: profile(), submit: true }, user: as('ana') });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.maker.doc, { name: 'Taller Fusta', about: 'Furniture in solid wood.\nSince 2009.', city: 'Girona', ships: true,
    links: ['https://instagram.com/tallerfusta'], photos: [PHOTO], services: ['laser', 'cnc'] });
  assert.equal(r.body.maker.status, 'pending');
  assert.deepEqual(h.mails.map(m => m.to), ['ana@mail.test', 'hello@kobo.test']);
  assert.ok(h.mails[0].text.includes(first.maker.code));
  assert.match(h.mails[1].subject, /Maker to check: Taller Fusta/);
  assert.equal((await call(h, 'GET /api/makers')).body.makers.length, 0);
  assert.equal((await call(h, 'GET /api/makers/{id}', { params: { id: 'ana' } })).status, 404);
  const q = await queue(h);
  assert.equal(q.length, 1); assert.equal(q[0].why, 'new'); assert.equal(q[0].code, first.maker.code);
  assert.equal(q[0].email, undefined);                     // admins see whether an email can reach them, never the address
  assert.equal(q[0].canEmail, true);
  await call(h, 'PUT /api/me/maker', { body: { doc: profile({ about: 'More' }), submit: true }, user: as('ana') });
  assert.equal(h.mails.length, 2);                         // sending it again while it waits tells nobody twice
});

test('checking: only admins; every service decided, the four checks before approving, a reason for each one turned down', async () => {
  const h = setup();
  await apply(h);
  const [m] = await queue(h);
  assert.equal((await call(h, 'GET /api/admin/makers', { user: as('bea') })).status, 403);
  assert.equal((await call(h, 'PUT /api/admin/makers/{id}', { params: { id: 'ana' }, body: { rev: m.rev, decisions: { laser: 'approved', cnc: 'approved' }, checks: ALL_CHECKS }, user: as('bea') })).status, 403);
  assert.equal((await review(h, 'ana', { rev: m.rev, decisions: { laser: 'approved' }, checks: ALL_CHECKS })).status, 400);
  assert.match((await review(h, 'ana', { rev: m.rev, decisions: { laser: 'approved', cnc: 'rejected' }, reasons: { cnc: 'work' }, checks: { ...ALL_CHECKS, photos: false } })).body.error, /four checks/);
  assert.match((await review(h, 'ana', { rev: m.rev, decisions: { laser: 'approved', cnc: 'rejected' }, checks: ALL_CHECKS })).body.error, /reason/);
  assert.match((await review(h, 'ana', { rev: m.rev, decisions: { laser: 'approved', cnc: 'rejected' }, reasons: { cnc: 'other' }, checks: ALL_CHECKS })).body.error, /note/);
  assert.equal((await review(h, 'ana', { rev: m.rev - 1, decisions: { laser: 'approved', cnc: 'rejected' }, reasons: { cnc: 'work' }, checks: ALL_CHECKS })).status, 409);
  h.mails.length = 0;
  const ok = await review(h, 'ana', { rev: m.rev, decisions: { laser: 'approved', cnc: 'rejected' }, reasons: { cnc: 'work' }, checks: ALL_CHECKS, note: 'Show us some CNC work and apply again.' });
  assert.equal(ok.status, 200); assert.equal(ok.body.status, 'listed');
  const list = (await call(h, 'GET /api/makers')).body.makers;
  assert.equal(list.length, 1);
  assert.deepEqual(JSON.parse(list[0].profile).services, ['laser']);
  assert.equal(list[0].profile.includes('mail.test'), false);
  assert.equal((await queue(h)).length, 0);
  const [mail] = h.mails;
  assert.equal(mail.to, 'ana@mail.test'); assert.equal(mail.subject, 'You’re on Kobo’s Makers page');
  assert.ok(mail.text.includes('  - Laser cutting') && mail.text.includes('CNC cutting: Your links don’t show past work like this.') && mail.text.includes('Show us some CNC work'));
  assert.ok(mail.text.includes('https://app.test/#maker=ana'));
  const mine = (await call(h, 'GET /api/me/maker', { user: as('ana') })).body.maker;
  assert.deepEqual(mine.svc.cnc.s, 'rejected'); assert.equal(mine.svc.cnc.reason, 'work');
});

test('turning everything down keeps them off the Makers page', async () => {
  const h = setup();
  await apply(h);
  const [m] = await queue(h);
  const r = await review(h, 'ana', { rev: m.rev, decisions: { laser: 'rejected', cnc: 'rejected' }, reasons: { laser: 'code', cnc: 'code' } });
  assert.equal(r.body.status, 'not-listed');
  assert.equal((await call(h, 'GET /api/makers')).body.makers.length, 0);
  assert.equal(h.mails.at(-1).subject, 'Your Kobo profile isn’t listed yet');
});

test('a change waits for a check while the checked profile stays listed; a service dropped leaves at once', async () => {
  const h = setup();
  await apply(h);
  let [m] = await queue(h);
  await review(h, 'ana', { rev: m.rev, decisions: { laser: 'approved', cnc: 'approved' }, checks: ALL_CHECKS });
  await call(h, 'PUT /api/me/maker', { body: { doc: profile({ name: 'Fusta & Co', services: ['laser', 'cnc', 'print3d'] }), submit: true }, user: as('ana') });
  let pub = JSON.parse((await call(h, 'GET /api/makers/{id}', { params: { id: 'ana' } })).body.profile);
  assert.equal(pub.name, 'Taller Fusta'); assert.deepEqual(pub.services, ['laser', 'cnc']);
  [m] = await queue(h);
  assert.equal(m.why, 'changed');
  await review(h, 'ana', { rev: m.rev, decisions: { laser: 'approved', cnc: 'approved', print3d: 'approved' }, checks: ALL_CHECKS });
  pub = JSON.parse((await call(h, 'GET /api/makers/{id}', { params: { id: 'ana' } })).body.profile);
  assert.equal(pub.name, 'Fusta & Co'); assert.deepEqual(pub.services, ['laser', 'cnc', 'print3d']);
  await call(h, 'PUT /api/me/maker', { body: { doc: profile({ name: 'Fusta & Co', services: ['print3d'] }) }, user: as('ana') });   // saved, not sent
  assert.deepEqual(JSON.parse((await call(h, 'GET /api/makers/{id}', { params: { id: 'ana' } })).body.profile).services, ['print3d']);
  await call(h, 'PUT /api/me/maker', { body: { doc: profile({ services: [] }) }, user: as('ana') });
  assert.equal((await call(h, 'GET /api/makers')).body.makers.length, 0);
});

test('reports: one each, never your own; two hide the profile until an admin checks it again', async () => {
  const h = setup();
  await apply(h);
  let [m] = await queue(h);
  await review(h, 'ana', { rev: m.rev, decisions: { laser: 'approved', cnc: 'approved' }, checks: ALL_CHECKS });
  assert.equal((await call(h, 'POST /api/makers/{id}/report', { params: { id: 'ana' }, body: { kind: 'work' } })).status, 401);
  assert.equal((await call(h, 'POST /api/makers/{id}/report', { params: { id: 'ana' }, body: { kind: 'work' }, user: as('ana') })).status, 403);
  assert.equal((await call(h, 'POST /api/makers/{id}/report', { params: { id: 'ana' }, body: { kind: 'notthem', text: 'Those are my photos' }, user: as('bea') })).status, 200);
  assert.equal((await call(h, 'POST /api/makers/{id}/report', { params: { id: 'ana' }, body: { kind: 'work' }, user: as('bea') })).status, 409);
  assert.equal((await call(h, 'GET /api/makers')).body.makers.length, 1);
  h.mails.length = 0;
  await call(h, 'POST /api/makers/{id}/report', { params: { id: 'ana' }, body: { kind: 'work' }, user: as('cai') });
  assert.equal((await call(h, 'GET /api/makers')).body.makers.length, 0);
  assert.deepEqual(h.mails.map(x => x.to), ['ana@mail.test', 'hello@kobo.test']);
  assert.equal((await call(h, 'GET /api/me/maker', { user: as('ana') })).body.maker.status, 'hidden');
  [m] = await queue(h);
  assert.equal(m.why, 'reports');
  assert.deepEqual(m.reports.map(r => [r.kind, r.byName]), [['notthem', 'bea'], ['work', 'cai']]);
  assert.equal(m.reports[0].text, 'Those are my photos');
  await review(h, 'ana', { rev: m.rev, decisions: { laser: 'approved', cnc: 'approved' }, checks: ALL_CHECKS });
  assert.equal((await call(h, 'GET /api/makers')).body.makers.length, 1);
  assert.equal((await call(h, 'POST /api/makers/{id}/report', { params: { id: 'ana' }, body: { kind: 'work' }, user: as('bea') })).status, 200);   // looked at: reports start again
});

test('admins can hide a listed maker; they stay in Admin, under Hidden', async () => {
  const h = setup();
  await apply(h);
  let [m] = await queue(h);
  await review(h, 'ana', { rev: m.rev, decisions: { laser: 'approved', cnc: 'approved' }, checks: ALL_CHECKS });
  const now = (await call(h, 'GET /api/me/maker', { user: as('ana') })).body.maker;
  assert.equal((await review(h, 'ana', { rev: now.rev, action: 'hide', note: 'Not a workshop.' })).body.status, 'hidden');
  assert.equal((await call(h, 'GET /api/makers')).body.makers.length, 0);
  [m] = await queue(h);
  assert.equal(m.why, 'hidden');
  assert.ok(h.mails.at(-1).text.includes('Not a workshop.'));
});

test('a year after its check, a listed maker comes back to Admin to be checked again', async () => {
  const h = setup();
  await apply(h);
  const [m] = await queue(h);
  await review(h, 'ana', { rev: m.rev, decisions: { laser: 'approved', cnc: 'approved' }, checks: ALL_CHECKS });
  assert.equal((await queue(h)).length, 0);
  h.clock.t += (RECHECK_DAYS + 1) * 864e5;
  const [due] = await queue(h);
  assert.equal(due.why, 'recheck');
  assert.equal((await call(h, 'GET /api/makers')).body.makers.length, 1);        // still listed meanwhile
});

test('a maker takes their profile off Kobo, reports and all', async () => {
  const h = setup();
  await apply(h);
  const [m] = await queue(h);
  await review(h, 'ana', { rev: m.rev, decisions: { laser: 'approved', cnc: 'approved' }, checks: ALL_CHECKS });
  await call(h, 'POST /api/makers/{id}/report', { params: { id: 'ana' }, body: { kind: 'work' }, user: as('bea') });
  assert.equal((await call(h, 'DELETE /api/me/maker', { user: as('ana') })).status, 200);
  assert.equal((await call(h, 'GET /api/makers')).body.makers.length, 0);
  assert.equal((await queue(h)).length, 0);
  assert.equal((await call(h, 'GET /api/me/maker', { user: as('ana') })).body.maker.status, 'draft');
});

test('without email set up, nothing is sent and everything else works', async () => {
  const h = makeHandler({ db: new FakeDb(), table: 't', presign: async () => ({}) });
  await call(h, 'GET /api/me/maker', { user: as('ana') });
  assert.equal((await call(h, 'PUT /api/me/maker', { body: { doc: profile(), submit: true }, user: as('ana') })).status, 200);
  const failing = makeHandler({ db: new FakeDb(), table: 't', presign: async () => ({}), adminEmail: 'a@b.test', mail: async () => { throw Object.assign(new Error('x'), { name: 'MessageRejected' }); } });
  await call(failing, 'GET /api/me/maker', { user: as('ana') });
  assert.equal((await call(failing, 'PUT /api/me/maker', { body: { doc: profile(), submit: true }, user: as('ana') })).status, 200);   // a refused email undoes nothing
});
