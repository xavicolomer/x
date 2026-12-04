/* A piece's pictures (lambda/pictures.mjs and their routes in api.mjs): uploaded where nobody sees them, checked, and only then
   shown; only the piece's maker adds them; at most six on a piece and twenty checks a day; publishing again keeps them, taking the
   piece out of Explore deletes them. Rekognition and S3 are fakes here: `seen` is what the check answers. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeHandler } from '../lambda/api.mjs';
import { readCheck, pictureVerdict, refusalFor, MAX_PIECE_PICTURES, PICTURE_DAY, PICTURE_BYTES } from '../lambda/pictures.mjs';
import { FakeDb } from '../dev/fake-db.mjs';

const CLEAN = { labels: [], faces: [] };
const setup = ({ on = true } = {}) => {
  const clock = { t: 1000 }, objects = new Set(), checked = [], presigned = [];
  const w = { seen: CLEAN, fail: null };
  const h = makeHandler({ db: new FakeDb(), table: 't', now: () => ++clock.t,
    presign: async (x) => { presigned.push(x); return { url: 'https://upload', fields: { key: x.key } }; },
    moderate: on ? async (key) => { checked.push(key); if (w.fail) throw w.fail; if (!objects.has(key)) throw Object.assign(new Error('none'), { name: 'InvalidS3ObjectException' }); return w.seen; } : null,
    store: on ? { copy: async (from, to) => { assert.ok(objects.has(from)); objects.add(to); }, del: async (key) => { objects.delete(key); } } : null });
  return Object.assign(h, { clock, objects, checked, presigned, w });
};
const as = (sub, groups = '') => ({ authorizer: { jwt: { claims: { sub, name: sub, 'cognito:groups': groups } } } });
const ADMIN = '[admins]';
const call = async (h, routeKey, { params = {}, body, user } = {}) => {
  const r = await h({ routeKey, pathParameters: params, body: body && JSON.stringify(body), requestContext: user || {} });
  return { status: r.statusCode, body: JSON.parse(r.body || '{}') };
};
const publish = (h, sub, id = 'pc-1', extra = {}) => call(h, 'PUT /api/pieces/{id}', { params: { id }, body: { piece: { name: 'Stool' }, summary: { name: 'Stool' }, ...extra }, user: as(sub, extra.asKobo ? ADMIN : '') });
// the browser's side: ask where to post the picture, post it (here: it lands), then ask for it to be added
const upload = async (h, sub, groups = '') => {
  const r = await call(h, 'POST /api/uploads', { body: { type: 'image/jpeg', size: 300000, purpose: 'picture' }, user: as(sub, groups) });
  assert.equal(r.status, 200);
  h.objects.add(`_pending/${r.body.id}`);
  return r.body.id;
};
const add = (h, sub, blob, { owner = sub, id = 'pc-1', groups = '' } = {}) =>
  call(h, 'POST /api/pieces/{owner}/{id}/pictures', { params: { owner, id }, body: { blob }, user: as(sub, groups) });
const pictures = async (h, owner = 'ana', id = 'pc-1') => (await call(h, 'GET /api/pieces/{owner}/{id}', { params: { owner, id } })).body.pictures;

test('pictures: Rekognition\'s answers read as each label\'s top category and each face\'s share of the picture', () => {
  const seen = readCheck({ ModerationLabels: [
    { Name: 'Exposed Buttocks or Anus', ParentName: 'Explicit Nudity', Confidence: 91.2, TaxonomyLevel: 3 },
    { Name: 'Explicit Nudity', ParentName: 'Explicit', Confidence: 91.2, TaxonomyLevel: 2 },
    { Name: 'Explicit', ParentName: '', Confidence: 91.2, TaxonomyLevel: 1 },
    { Name: 'Beer', ParentName: 'Alcoholic Beverages', Confidence: 40 },          // its parents aren't in the answer: as far as it goes
  ] }, { FaceDetails: [{ Confidence: 99.9, BoundingBox: { Width: 0.2, Height: 0.25, Left: 0.1, Top: 0.1 } }] });
  assert.deepEqual(seen.labels.map(l => [l.name, l.top, l.confidence]), [['Exposed Buttocks or Anus', 'Explicit', 91.2], ['Explicit Nudity', 'Explicit', 91.2],
    ['Explicit', 'Explicit', 91.2], ['Beer', 'Alcoholic Beverages', 40]]);
  assert.equal(seen.faces.length, 1);
  assert.ok(Math.abs(seen.faces[0].area - 0.05) < 1e-9);
  assert.deepEqual(readCheck(null, undefined), CLEAN);
});

test('pictures: whatever the policy, a clean picture passes, and explicit ones and a person beside the piece are refused', () => {
  assert.equal(pictureVerdict(CLEAN).ok, true);
  assert.equal(pictureVerdict({ labels: [{ name: 'Explicit', top: 'Explicit', confidence: 98 }], faces: [] }).ok, false);
  assert.equal(pictureVerdict({ labels: [], faces: [{ confidence: 99.8, area: 0.12 }] }).ok, false);
});

test('pictures: a refusal says what the check saw, in plain words, and how to take the picture again', () => {
  const seen = (top) => refusalFor(pictureVerdict({ labels: [{ name: top, top, confidence: 99 }], faces: [] }).why).reason;
  // Rekognition's top-level categories (version 7), each to its own words
  assert.deepEqual(['Explicit', 'Non-Explicit Nudity of Intimate parts and Kissing', 'Swimwear or Underwear', 'Violence', 'Visually Disturbing',
    'Drugs & Tobacco', 'Alcohol', 'Rude Gestures', 'Gambling', 'Hate Symbols'].map(seen),
    ['nudity', 'nudity', 'underwear', 'violence', 'disturbing', 'tobacco', 'alcohol', 'gesture', 'gambling', 'hate']);
  const face = refusalFor(pictureVerdict({ labels: [], faces: [{ confidence: 99, area: 0.1 }] }).why);
  assert.equal(face.reason, 'face');
  assert.match(face.headline, /person/);
  assert.match(face.tip, /crop/);
  assert.equal(refusalFor('label:Something new').reason, 'other');      // a category Rekognition adds later still reads well
  assert.equal(refusalFor(undefined).reason, 'other');
  for (const r of [face, refusalFor('label:Alcohol'), refusalFor('')]) assert.ok(r.headline.endsWith('.') && r.tip.endsWith('.'));
});

test('pictures: they go up as JPEGs to _pending/, where nobody sees them, and no bigger than the limit', async () => {
  const h = setup();
  const r = await call(h, 'POST /api/uploads', { body: { type: 'image/jpeg', size: 1000, purpose: 'picture' }, user: as('ana') });
  assert.equal(r.status, 200);
  assert.match(r.body.id, /^[0-9a-f]{32}$/);
  assert.deepEqual(h.presigned.at(-1), { key: `_pending/${r.body.id}`, type: 'image/jpeg', max: PICTURE_BYTES });
  assert.equal((await call(h, 'POST /api/uploads', { body: { type: 'image/png', size: 1000, purpose: 'picture' }, user: as('ana') })).status, 400);
  assert.equal((await call(h, 'POST /api/uploads', { body: { type: 'image/jpeg', size: PICTURE_BYTES + 1, purpose: 'picture' }, user: as('ana') })).status, 413);
  assert.equal((await call(h, 'POST /api/uploads', { body: { type: 'image/jpeg', size: 1000, purpose: 'picture' } })).status, 401);
  const other = await call(h, 'POST /api/uploads', { body: { type: 'image/png', size: 1000 }, user: as('ana') });   // everything else as before
  assert.equal(h.presigned.at(-1).key, `_blob/${other.body.id}`);
});

test('pictures: a picture that passes moves to _blob/ and shows on the piece; a refused one is deleted and never shown', async () => {
  const h = setup();
  await publish(h, 'ana');
  const a = await upload(h, 'ana');
  const r = await add(h, 'ana', a);
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.pictures.map(x => x.id), [a]);
  assert.ok(h.objects.has(`_blob/${a}`) && !h.objects.has(`_pending/${a}`));
  assert.deepEqual((await pictures(h)).map(x => x.id), [a]);

  h.w.seen = { labels: [{ name: 'Graphic Violence', top: 'Violence', confidence: 97 }], faces: [] };
  const b = await upload(h, 'ana');
  const no = await add(h, 'ana', b);
  assert.equal(no.status, 422);
  assert.equal(no.body.refused, true);
  assert.equal(no.body.reason, 'violence');                  // what the maker reads: what was seen, and what to do
  assert.match(no.body.headline, /violence or a weapon/);
  assert.ok(no.body.tip && no.body.error === `${no.body.headline} ${no.body.tip}`);
  assert.doesNotMatch(JSON.stringify(no.body), /97/, 'never how sure the check was');
  assert.ok(!h.objects.has(`_pending/${b}`) && !h.objects.has(`_blob/${b}`));
  assert.deepEqual((await pictures(h)).map(x => x.id), [a]);
});

test('pictures: only the piece\'s maker adds them; any admin, on Kobo\'s own pieces', async () => {
  const h = setup();
  await publish(h, 'ana');
  const a = await upload(h, 'bea');
  assert.equal((await add(h, 'bea', a, { owner: 'ana' })).status, 403);
  assert.equal((await add(h, 'mod', a, { owner: 'ana', groups: ADMIN })).status, 403);     // an admin, but it's Ana's piece
  assert.equal(h.checked.length, 0, 'nothing was checked for them');
  assert.equal((await call(h, 'POST /api/pieces/{owner}/{id}/pictures', { params: { owner: 'ana', id: 'pc-1' }, body: { blob: a } })).status, 401);
  assert.equal((await add(h, 'ana', a, { id: 'pc-404' })).status, 404);
  assert.equal((await add(h, 'ana', 'not-a-blob')).status, 400);

  await publish(h, 'boss', 'pc-k', { asKobo: true });
  const k = await upload(h, 'mod', ADMIN);
  assert.equal((await add(h, 'mod', k, { owner: 'boss', id: 'pc-k', groups: ADMIN })).status, 200);
  assert.equal((await add(h, 'bea', await upload(h, 'bea'), { owner: 'boss', id: 'pc-k' })).status, 403);
});

test('pictures: six on a piece at most, twenty checks a day each (admins: no limit)', async () => {
  const h = setup();
  await publish(h, 'ana');
  for (let i = 0; i < MAX_PIECE_PICTURES; i++) assert.equal((await add(h, 'ana', await upload(h, 'ana'))).status, 200);
  const checks = h.checked.length;
  assert.equal((await add(h, 'ana', await upload(h, 'ana'))).status, 409);
  assert.equal(h.checked.length, checks, 'a full piece checks nothing');

  const d = setup();
  await publish(d, 'ana');
  d.w.seen = { labels: [{ name: 'Explicit', top: 'Explicit', confidence: 99 }], faces: [] };      // refused ones count too
  for (let i = 0; i < PICTURE_DAY; i++) assert.equal((await add(d, 'ana', await upload(d, 'ana'))).status, 422);
  assert.equal((await add(d, 'ana', await upload(d, 'ana'))).status, 429);
  d.clock.t += 864e5;                                                                              // tomorrow
  assert.equal((await add(d, 'ana', await upload(d, 'ana'))).status, 422);
  await publish(d, 'boss', 'pc-k', { asKobo: true });
  for (let i = 0; i < PICTURE_DAY + 1; i++) assert.equal((await add(d, 'boss', await upload(d, 'boss', ADMIN), { id: 'pc-k', groups: ADMIN })).status, 422);
});

test('pictures: publishing the piece again keeps them; removing one deletes it; taking the piece out deletes them all', async () => {
  const h = setup();
  await publish(h, 'ana');
  const a = await upload(h, 'ana'), b = await upload(h, 'ana');
  await add(h, 'ana', a); await add(h, 'ana', b);
  await publish(h, 'ana');
  assert.deepEqual((await pictures(h)).map(x => x.id), [a, b]);

  const del = (sub, blob, groups = '') => call(h, 'DELETE /api/pieces/{owner}/{id}/pictures/{blob}', { params: { owner: 'ana', id: 'pc-1', blob }, user: as(sub, groups) });
  assert.equal((await del('bea', a)).status, 403);
  const r = await del('ana', a);
  assert.deepEqual(r.body.pictures.map(x => x.id), [b]);
  assert.ok(!h.objects.has(`_blob/${a}`) && h.objects.has(`_blob/${b}`));
  assert.equal((await del('ana', 'f'.repeat(31))).status, 400);
  assert.deepEqual((await del('ana', 'f'.repeat(32))).body.pictures.map(x => x.id), [b]);   // not one of them: nothing changes

  assert.equal((await call(h, 'DELETE /api/pieces/{owner}/{id}', { params: { owner: 'ana', id: 'pc-1' }, user: as('ana') })).status, 200);
  assert.ok(!h.objects.has(`_blob/${b}`));
  await publish(h, 'ana');
  assert.deepEqual(await pictures(h), []);
});

test('pictures: with no check here it says so; an upload the check can\'t find or read is dropped', async () => {
  const off = setup({ on: false });
  await publish(off, 'ana');
  assert.equal((await add(off, 'ana', await upload(off, 'ana'))).status, 503);

  const h = setup();
  await publish(h, 'ana');
  assert.equal((await add(h, 'ana', 'a'.repeat(32))).status, 400);              // never uploaded
  h.w.fail = Object.assign(new Error('bad'), { name: 'InvalidImageFormatException' });
  const a = await upload(h, 'ana');
  assert.equal((await add(h, 'ana', a)).status, 400);
  assert.ok(!h.objects.has(`_pending/${a}`));
  h.w.fail = Object.assign(new Error('down'), { name: 'ServiceUnavailableException' });
  assert.equal((await add(h, 'ana', await upload(h, 'ana'))).status, 500);
  assert.deepEqual(await pictures(h), []);
});
