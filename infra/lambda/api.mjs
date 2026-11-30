/* Kobo API: one Lambda behind an HTTP API, one DynamoDB table (on-demand), uploads straight to S3.

   Table layout (PK, SK):
     USER#<sub>      DRAFT#<id>              a person's home: theirs, and the people they share it with   doc, rev, savedBy, savedByName, lastVer
     USER#<sub>      HOME#<id>               a published home; GSI1 = PUBLISHED / time     doc, summary, owner, ownerName
     USER#<sub>      PIECE#<id>              a piece of furniture published as a project; GSI1 = PIECES / time   doc, summary, owner, ownerName, house
     USER#<member>   SHARED#<owner>#<id>     a home shared with someone (their side)       owner, id, role, ownerName, addedAt
     USER#<owner>    MEMBER#<id>#<member>    the same share (the owner's side)             member, name, role, addedAt
     USER#<owner>    PENDING#<id>#<hash>     an invite not used yet (the owner's side)     hash, role, createdAt, expiresAt
     INVITE#<hash>   INVITE                  the invite, found by its link's hash          owner, id, role, ownerName, createdAt, expiresAt
     USER#<owner>    VERS#<id>#<time>        a version of a home: when, and who saved it   at, byName, expiresAt
     VERDOC#<owner>#<id>#<time>  DOC         that version's doc                            doc, expiresAt
     SHOP#<id>       SHOP                    a shop and its products; GSI1 = SHOPS / id    doc
     SETTING#<id>    SETTING                 one of Kobo's settings (SETTINGS), admins'    doc, editedBy
     USER#<sub>      RATED#<kind>#<owner>#<id>   someone's rating of a published home or piece   kind, owner, id, stars, at
     RATING#<kind>#<owner>#<id>  TOTAL       its ratings added up; GSI1 = RATINGS#<kind> / owner#id   sum, count, ver
     USER#<sub>      LIST#<id>               a list of projects someone saved              doc, token (while shared), updatedAt
     LISTLINK#<token>  LINK                  a list's share link: whoever has it reads the list   owner, id, ownerName, createdAt
     FEEDBACK        FB#<id>                 what someone told Kobo from the app; only admins read it   at, kind, text, where, owner and ownerName (signed in), done
   Documents are stored as JSON strings: the app validates and cleans everything it reads.
   expiresAt (seconds) is the table's time to live: DynamoDB deletes invites and versions some time after it passes, so the API
   checks it too. An invite's link holds a random token; the table keeps only its SHA-256, so the table alone opens nothing.
   Roles: the owner does everything; 'edit' opens, saves, and sees and restores versions; 'view' opens. Only the owner shares.
   Vendors (the Cognito group vendors, and admins): only they list products (For shops) and sell a piece, with links to where
   they sell it made or as a kit. Anyone signed in publishes homes and pieces; admins can publish a piece as Kobo (HOUSE).
   Ratings: 1 to 5 stars, one per person per home or piece, changed or taken back at any time; nobody rates their own. A rating and
   its project's total change together (one transaction, conditional on the total as it was read), and the lists of homes and
   pieces carry each total, set here and never from the owner's summary. Totals outlive unpublishing, so publishing again keeps them.
   Lists: each person's own (at most MAX_LISTS), private until they share one with a link. The link is a random token that opens
   the list read-only; turning sharing off deletes it, and turning it on again makes a new one, so an old link opens nothing. */
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, DeleteCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { S3Client } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { randomBytes, createHash } from 'node:crypto';
import ikea from '../../src/data/ikea-es.json' with { type: 'json' };
import serveiEstacio from '../../src/data/servei-estacio.json' with { type: 'json' };
import koboPaint from '../../src/data/kobo-paint.json' with { type: 'json' };
import bruguer from '../../src/data/bruguer.json' with { type: 'json' };
import titanlux from '../../src/data/titanlux.json' with { type: 'json' };

const MAX_DOC = 350 * 1024;              // DynamoDB items are at most 400 KB
const MAX_SUMMARY = 4 * 1024;
export const MAX_UPLOAD = 10 * 1024 * 1024;
export const UPLOAD_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/json']);
const ID = /^[\w-]{1,60}$/, OWNER = /^[\w-]{1,80}$/, AT = /^\d{1,15}$/, HASH = /^[0-9a-f]{64}$/, TOKEN = /^[\w-]{20,100}$/;
const DAY = 864e5;
export const INVITE_DAYS = 7, VERSION_DAYS = 30, VERSION_GAP = 15 * 60e3, MAX_MEMBERS = 50, MAX_PENDING = 20, MAX_LISTS = 100;
const MAX_LIST = 64 * 1024;
const ROLES = new Set(['view', 'edit']);

/* Catalogues that ship with the app (read-only, so they cost nothing to store). Kobo Paint is provisional: a stand-in
   brand for wall paint, linking to Amazon. Bruguer and Titanlux are the brands' colour charts, kept compact as ranges of
   colours (docs/CATALOG.md); the app turns each colour into a product. */
export const BUILTIN_SHOPS = [['ikea-es', ikea], ['servei-estacio', serveiEstacio], ['kobo-paint', koboPaint], ['bruguer', bruguer], ['titanlux', titanlux]]
  .map(([id, doc]) => ({ id, doc: JSON.stringify(doc) }));
/* Kobo's own settings, one document each, which everyone reads and only admins write. affiliates: the affiliate programmes
   whose tracking the app adds to links to each shop's website (Settings, in the app). */
export const SETTINGS = new Set(['affiliates', 'explore']);
/* Feedback: what people tell Kobo from the app, signed in (with their account) or not; only admins read it and mark it done. */
const FEEDBACK_KINDS = new Set(['idea', 'problem', 'praise', 'privacy', 'other']), MAX_FEEDBACK = 2000, MAX_FEEDBACK_LIST = 500;
/* Kobo's own projects: an admin can publish a piece as Kobo (asKobo), shown by HOUSE instead of their name and marked house; it stays
   theirs to update or take out. Nobody else is ever shown by that name: a person whose name is it shows as Someone. */
const HOUSE = 'Kobo', HOUSE_NAME = /^[\s\p{P}\p{S}]*kobo[\s\p{P}\p{S}]*$/iu;
/* What can be rated, and the sort key of its published item. */
const KINDS = { home: 'HOME', piece: 'PIECE' };

/* db: a DynamoDB document client (anything with send(command)); presign({ key, type }) -> { url, fields }. */
export function makeHandler({ db, presign, table, now = () => Date.now(), builtinShops = BUILTIN_SHOPS }) {
  const json = (statusCode, body) => ({ statusCode, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(body) });
  const fail = (statusCode, message) => json(statusCode, { error: message });
  const who = (ev) => {
    const c = ev.requestContext && ev.requestContext.authorizer && ev.requestContext.authorizer.jwt && ev.requestContext.authorizer.jwt.claims;
    if (!c || !c.sub || !OWNER.test(c.sub)) return null;
    let name = String(c.name || c.given_name || (c.email ? String(c.email).split('@')[0] : '') || 'Someone').slice(0, 60);
    if (HOUSE_NAME.test(name)) name = 'Someone';      // only what Kobo's admins publish as Kobo is shown by Kobo
    const groups = String(c['cognito:groups'] || ''), admin = /(^|[\s,[\]"])admins([\s,[\]"]|$)/.test(groups);
    return { sub: c.sub, name, admin, vendor: admin || /(^|[\s,[\]"])vendors([\s,[\]"]|$)/.test(groups) };
  };
  const readBody = (ev) => {
    try { return JSON.parse(ev.isBase64Encoded ? Buffer.from(ev.body || '', 'base64').toString('utf8') : ev.body || '{}'); } catch (e) { return null; }
  };
  const docString = (v) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const s = JSON.stringify(v);
    return Buffer.byteLength(s) <= MAX_DOC ? s : null;
  };
  const queryAll = async (input, max = 300) => {
    const out = [];
    let start;
    do {
      const r = await db.send(new QueryCommand({ TableName: table, ...input, ExclusiveStartKey: start }));
      out.push(...(r.Items || []));
      start = r.LastEvaluatedKey;
    } while (start && out.length < max);
    return out.slice(0, max);
  };
  const time = () => String(now()).padStart(15, '0');
  const get = async (Key) => (await db.send(new GetCommand({ TableName: table, Key }))).Item || null;
  const put = (Item, cond) => db.send(new PutCommand({ TableName: table, Item, ...cond }));
  const del = (Key) => db.send(new DeleteCommand({ TableName: table, Key }));
  const under = (pk, prefix, max = 300) => queryAll({ KeyConditionExpression: 'PK = :p AND begins_with(SK, :s)', ExpressionAttributeValues: { ':p': pk, ':s': prefix } }, max);
  const secs = (ms) => Math.floor(ms / 1000);
  const live = (item) => !!item && !(item.expiresAt && item.expiresAt * 1000 <= now());
  const refused = (e) => e && (e.name === 'ConditionalCheckFailedException' || e.name === 'TransactionCanceledException');
  const draftKey = (owner, id) => ({ PK: `USER#${owner}`, SK: `DRAFT#${id}` });
  const sharedKey = (member, owner, id) => ({ PK: `USER#${member}`, SK: `SHARED#${owner}#${id}` });
  const memberKey = (owner, id, member) => ({ PK: `USER#${owner}`, SK: `MEMBER#${id}#${member}` });
  const pendingKey = (owner, id, hash) => ({ PK: `USER#${owner}`, SK: `PENDING#${id}#${hash}` });
  const inviteKey = (hash) => ({ PK: `INVITE#${hash}`, SK: 'INVITE' });
  const sha = (token) => createHash('sha256').update(token).digest('hex');
  const homeName = (doc) => { try { return String(JSON.parse(doc).name || '').slice(0, 60); } catch (e) { return ''; } };
  const ratedKey = (sub, kind, owner, id) => ({ PK: `USER#${sub}`, SK: `RATED#${kind}#${owner}#${id}` });
  const totalKey = (kind, owner, id) => ({ PK: `RATING#${kind}#${owner}#${id}`, SK: 'TOTAL' });
  const listKey = (owner, id) => ({ PK: `USER#${owner}`, SK: `LIST#${id}` });
  const linkKey = (token) => ({ PK: `LISTLINK#${token}`, SK: 'LINK' });
  /* Every total of one kind, by owner#id: small items, one query, joined to the list that's asked for. */
  const totals = async (kind) => new Map((await queryAll({ IndexName: 'GSI1', KeyConditionExpression: 'GSI1PK = :p', ExpressionAttributeValues: { ':p': `RATINGS#${kind}` } }, 5000))
    .map(t => [`${t.owner}#${t.id}`, { sum: t.sum || 0, count: t.count || 0 }]));

  /* Who a signed-in person is to someone's home: 'owner', 'edit', 'view', or null; and their side of the share. */
  const access = async (u, owner, id) => {
    if (u.sub === owner) return { role: 'owner', share: null };
    const share = await get(sharedKey(u.sub, owner, id));
    return { role: share && ROLES.has(share.role) ? share.role : null, share };
  };

  /* A version: the home as it was before a change, kept 30 days; its doc first, so a listed version always opens. */
  const keepVersion = async (owner, id, item) => {
    const at = Number(item.updatedAt) || now(), key = String(at).padStart(15, '0'), expiresAt = secs(now() + VERSION_DAYS * DAY);
    await put({ PK: `VERDOC#${owner}#${id}#${key}`, SK: 'DOC', doc: item.doc, expiresAt });
    await put({ PK: `USER#${owner}`, SK: `VERS#${id}#${key}`, at, byName: item.savedByName || '', expiresAt });
  };
  /* The home someone's save would replace, for them to reload (409) instead of losing it. */
  const conflict = (cur) => json(409, { error: 'This home changed since you opened it', rev: cur ? cur.rev || 0 : 0, doc: cur ? cur.doc : null,
    savedByName: cur ? cur.savedByName || '' : '', updatedAt: cur ? cur.updatedAt || 0 : 0 });
  /* A save, the owner's or an editor's. baseRev: the revision their copy started from. A save from an older one is refused with
     the newer home (409) unless force keeps theirs, and then the newer one becomes a version first. Saves without baseRev (pages
     opened before revisions existed) replace the home, as they always did. Every 15 minutes or more, the home before the save is
     kept as a version. The write itself is conditional, so two saves at the same moment can't both win. */
  const saveHome = async (u, owner, id, b) => {
    const doc = b && docString(b.doc);
    if (!doc) return fail(400, 'The home is missing or too big');
    const key = draftKey(owner, id), prev = await get(key), rev = prev ? prev.rev || 0 : 0, base = b.baseRev;
    if (typeof base === 'number' && b.force !== true && prev && base !== rev) return conflict(prev);
    const snap = !!prev && ((b.force === true && typeof base === 'number' && base !== rev) || !prev.lastVer || now() - prev.lastVer >= VERSION_GAP);
    if (snap) await keepVersion(owner, id, prev);
    const item = { ...key, id, doc, rev: rev + 1, updatedAt: now(), savedBy: u.sub, savedByName: u.name, lastVer: snap ? now() : (prev && prev.lastVer) || 0 };
    const cond = !prev ? { ConditionExpression: 'attribute_not_exists(PK)' }
      : prev.rev === undefined ? { ConditionExpression: 'attribute_not_exists(#rev)', ExpressionAttributeNames: { '#rev': 'rev' } }
      : { ConditionExpression: '#rev = :rev', ExpressionAttributeNames: { '#rev': 'rev' }, ExpressionAttributeValues: { ':rev': prev.rev } };
    try { await put(item, cond); } catch (e) { if (refused(e)) return conflict(await get(key)); throw e; }
    return json(200, { ok: true, rev: item.rev });
  };
  /* A home's shares and invites, gone with it (its versions expire on their own). */
  const unshareAll = async (owner, id) => {
    for (const m of await under(`USER#${owner}`, `MEMBER#${id}#`)) { await del(sharedKey(m.member, owner, id)); await del({ PK: m.PK, SK: m.SK }); }
    for (const x of await under(`USER#${owner}`, `PENDING#${id}#`)) { await del(inviteKey(x.hash)); await del({ PK: x.PK, SK: x.SK }); }
  };

  /* Keep what someone sent: its text (trimmed, at most MAX_FEEDBACK characters), its kind, where in the app they were (a page and a
     guide, as the app puts it: never their homes' names), and who, when signed in. */
  const saveFeedback = async (b, u) => {
    const text = b && typeof b.text === 'string' ? b.text.trim() : '';
    if (!text || text.length > MAX_FEEDBACK) return fail(400, 'Feedback is 1 to 2,000 characters');
    const kind = FEEDBACK_KINDS.has(b.kind) ? b.kind : 'other';
    const where = typeof b.where === 'string' ? b.where.replace(/[^ -~ -ɏ]/g, '').slice(0, 200) : '';
    const id = 'fb-' + randomBytes(9).toString('base64url');
    await put({ PK: 'FEEDBACK', SK: `FB#${id}`, id, at: now(), kind, text, where, ...(u ? { owner: u.sub, ownerName: u.name } : {}), done: false });
    return json(200, { ok: true, id });
  };

  return async (ev) => {
    const route = ev.routeKey, p = ev.pathParameters || {}, u = who(ev);
    if (p.id !== undefined && !ID.test(p.id)) return fail(400, 'Bad id');
    if (p.owner !== undefined && !OWNER.test(p.owner)) return fail(400, 'Bad owner');
    if (p.member !== undefined && !OWNER.test(p.member)) return fail(400, 'Bad person');
    if (p.at !== undefined && !AT.test(p.at)) return fail(400, 'Bad version');
    if (p.invite !== undefined && !HASH.test(p.invite)) return fail(400, 'Bad invite');
    if (p.kind !== undefined && !Object.hasOwn(KINDS, p.kind)) return fail(400, 'Bad kind');
    if (p.token !== undefined && !TOKEN.test(p.token)) return fail(400, 'Bad link');
    try {
      switch (route) {
        // ----- public reads -----
        case 'GET /api/homes': {
          const [items, t] = await Promise.all([queryAll({ IndexName: 'GSI1', KeyConditionExpression: 'GSI1PK = :p', ExpressionAttributeValues: { ':p': 'PUBLISHED' }, ScanIndexForward: false }), totals('home')]);
          return json(200, { homes: items.map(i => ({ owner: i.owner, id: i.id, ownerName: i.ownerName, summary: i.summary, rating: t.get(`${i.owner}#${i.id}`) || null })) });
        }
        case 'GET /api/homes/{owner}/{id}': {
          const r = await db.send(new GetCommand({ TableName: table, Key: { PK: `USER#${p.owner}`, SK: `HOME#${p.id}` } }));
          return r.Item ? json(200, { doc: r.Item.doc, ownerName: r.Item.ownerName }) : fail(404, 'Not published');
        }
        case 'GET /api/pieces': {
          const [items, t] = await Promise.all([queryAll({ IndexName: 'GSI1', KeyConditionExpression: 'GSI1PK = :p', ExpressionAttributeValues: { ':p': 'PIECES' }, ScanIndexForward: false }), totals('piece')]);
          return json(200, { pieces: items.map(i => ({ owner: i.owner, id: i.id, ownerName: i.ownerName, house: !!i.house, summary: i.summary, updatedAt: i.updatedAt, rating: t.get(`${i.owner}#${i.id}`) || null })) });
        }
        case 'GET /api/pieces/{owner}/{id}': {
          const it = await get({ PK: `USER#${p.owner}`, SK: `PIECE#${p.id}` });
          return it ? json(200, { doc: it.doc, ownerName: it.ownerName, house: !!it.house }) : fail(404, 'Not published');
        }
        case 'GET /api/shops': {
          const items = await queryAll({ IndexName: 'GSI1', KeyConditionExpression: 'GSI1PK = :p', ExpressionAttributeValues: { ':p': 'SHOPS' } });
          const shops = items.map(i => ({ id: i.id, doc: i.doc }));
          return json(200, { shops: [...builtinShops.filter(b => !shops.some(x => x.id === b.id)), ...shops] });
        }
        case 'GET /api/lists/{token}': {          // a shared list, by its link
          const l = await get(linkKey(p.token)), it = l && await get(listKey(l.owner, l.id));
          if (!it || it.token !== p.token) return fail(404, 'This list isn’t shared any more');
          return json(200, { owner: l.owner, id: l.id, ownerName: l.ownerName, doc: it.doc, updatedAt: it.updatedAt });
        }
        case 'POST /api/feedback': return saveFeedback(readBody(ev), null);         // signed out: no name with it
        case 'GET /api/settings/{id}': {
          if (!SETTINGS.has(p.id)) return fail(404, 'No such setting');
          const it = await get({ PK: `SETTING#${p.id}`, SK: 'SETTING' });
          return json(200, { doc: it ? it.doc : null });
        }
      }
      // ----- everything else needs a signed-in person -----
      if (!u) return fail(401, 'Sign in first');
      switch (route) {
        case 'PUT /api/homes/{id}': {
          const b = readBody(ev), doc = b && docString(b.home);
          const summary = b && b.summary && typeof b.summary === 'object' && !Array.isArray(b.summary) && Buffer.byteLength(JSON.stringify(b.summary)) <= MAX_SUMMARY ? b.summary : null;
          if (!doc || !summary) return fail(400, 'The home is missing or too big');
          await db.send(new PutCommand({ TableName: table, Item: {
            PK: `USER#${u.sub}`, SK: `HOME#${p.id}`, GSI1PK: 'PUBLISHED', GSI1SK: `${time()}#${u.sub}#${p.id}`,
            owner: u.sub, id: p.id, ownerName: u.name, summary: { ...summary, id: p.id }, doc, updatedAt: now() } }));
          return json(200, { ok: true });
        }
        case 'DELETE /api/homes/{owner}/{id}': {
          if (p.owner !== u.sub && !u.admin) return fail(403, 'Only its owner can unpublish this home');
          await db.send(new DeleteCommand({ TableName: table, Key: { PK: `USER#${p.owner}`, SK: `HOME#${p.id}` } }));
          return json(200, { ok: true });
        }
        // ----- pieces of furniture, published as projects -----
        case 'PUT /api/pieces/{id}': {
          const b = readBody(ev), doc = b && docString(b.piece);
          const summary = b && b.summary && typeof b.summary === 'object' && !Array.isArray(b.summary) && Buffer.byteLength(JSON.stringify(b.summary)) <= MAX_SUMMARY ? b.summary : null;
          if (!doc || !summary) return fail(400, 'The piece is missing or too big');
          const sells = (Array.isArray(b.piece.offers) && b.piece.offers.length > 0) || (Array.isArray(summary.offers) && summary.offers.length > 0);
          if (sells && !u.vendor) return fail(403, 'Selling a piece needs a vendor account');
          const house = b.asKobo === true;
          if (house && !u.admin) return fail(403, 'Only Kobo’s admins publish as Kobo');
          await put({ PK: `USER#${u.sub}`, SK: `PIECE#${p.id}`, GSI1PK: 'PIECES', GSI1SK: `${time()}#${u.sub}#${p.id}`,
            owner: u.sub, id: p.id, ownerName: house ? HOUSE : u.name, house, summary: { ...summary, id: p.id }, doc, updatedAt: now() });
          return json(200, { ok: true });
        }
        case 'DELETE /api/pieces/{owner}/{id}': {
          if (p.owner !== u.sub && !u.admin) return fail(403, 'Only its owner can take this piece out of Explore');
          await del({ PK: `USER#${p.owner}`, SK: `PIECE#${p.id}` });
          return json(200, { ok: true });
        }
        // ----- ratings: yours, and rating someone's home or piece -----
        case 'GET /api/me/ratings': {
          const items = await under(`USER#${u.sub}`, 'RATED#', 5000);
          return json(200, { ratings: items.map(i => ({ kind: i.kind, owner: i.owner, id: i.id, stars: i.stars })) });
        }
        case 'PUT /api/me/ratings/{kind}/{owner}/{id}': {
          const b = readBody(ev), stars = b && b.stars;
          if (!(Number.isInteger(stars) && stars >= 0 && stars <= 5)) return fail(400, 'A rating is 1 to 5 stars, or 0 to take it back');
          if (p.owner === u.sub) return fail(403, 'You can’t rate your own');
          if (stars && !(await get({ PK: `USER#${p.owner}`, SK: `${KINDS[p.kind]}#${p.id}` }))) return fail(404, 'Not published');
          const rk = ratedKey(u.sub, p.kind, p.owner, p.id), tk = totalKey(p.kind, p.owner, p.id);
          for (let tries = 0; tries < 4; tries++) {              // someone else's rating landing in between: read again, try again
            const mine = await get(rk), tot = await get(tk), old = mine ? mine.stars : 0;
            if (!mine && !stars) return json(200, { sum: tot ? tot.sum : 0, count: tot ? tot.count : 0, stars: 0 });
            const sum = (tot ? tot.sum : 0) - old + stars, count = (tot ? tot.count : 0) - (old ? 1 : 0) + (stars ? 1 : 0);
            const was = mine ? { ConditionExpression: '#s = :s', ExpressionAttributeNames: { '#s': 'stars' }, ExpressionAttributeValues: { ':s': old } } : { ConditionExpression: 'attribute_not_exists(PK)' };
            try {
              await db.send(new TransactWriteCommand({ TransactItems: [
                stars ? { Put: { TableName: table, Item: { ...rk, kind: p.kind, owner: p.owner, id: p.id, stars, at: now() }, ...was } } : { Delete: { TableName: table, Key: rk, ...was } },
                { Put: { TableName: table, Item: { ...tk, GSI1PK: `RATINGS#${p.kind}`, GSI1SK: `${p.owner}#${p.id}`, kind: p.kind, owner: p.owner, id: p.id, sum, count, ver: (tot ? tot.ver || 0 : 0) + 1 },
                  ...(tot ? { ConditionExpression: '#v = :v', ExpressionAttributeNames: { '#v': 'ver' }, ExpressionAttributeValues: { ':v': tot.ver || 0 } } : { ConditionExpression: 'attribute_not_exists(PK)' }) } }] }));
              return json(200, { sum, count, stars });
            } catch (e) { if (!refused(e)) throw e; }
          }
          return fail(409, 'Many ratings at once. Try again.');
        }
        // ----- your lists, and sharing one with a link -----
        case 'GET /api/me/lists': {
          const items = await under(`USER#${u.sub}`, 'LIST#', MAX_LISTS);
          return json(200, { lists: items.map(i => ({ id: i.id, doc: i.doc, token: i.token || null, updatedAt: i.updatedAt })) });
        }
        case 'PUT /api/me/lists/{id}': {
          const b = readBody(ev), doc = b && b.doc && typeof b.doc === 'object' && !Array.isArray(b.doc) ? JSON.stringify(b.doc) : null;
          if (!doc || Buffer.byteLength(doc) > MAX_LIST) return fail(400, 'The list is missing or too big');
          const key = listKey(u.sub, p.id), prev = await get(key);
          if (!prev && (await under(`USER#${u.sub}`, 'LIST#', MAX_LISTS)).length >= MAX_LISTS) return fail(409, `You can have at most ${MAX_LISTS} lists`);
          const cond = !prev ? { ConditionExpression: 'attribute_not_exists(PK)' }          // its link, made or deleted meanwhile, stays as it is
            : prev.token ? { ConditionExpression: '#t = :t', ExpressionAttributeNames: { '#t': 'token' }, ExpressionAttributeValues: { ':t': prev.token } }
            : { ConditionExpression: 'attribute_not_exists(#t)', ExpressionAttributeNames: { '#t': 'token' } };
          try { await put({ ...key, id: p.id, doc, ...(prev && prev.token ? { token: prev.token } : {}), updatedAt: now() }, cond); }
          catch (e) { if (refused(e)) return fail(409, 'The list changed meanwhile. Try again.'); throw e; }
          return json(200, { ok: true, token: (prev && prev.token) || null });
        }
        case 'DELETE /api/me/lists/{id}': {
          const it = await get(listKey(u.sub, p.id));
          if (it && it.token) await del(linkKey(it.token));
          await del(listKey(u.sub, p.id));
          return json(200, { ok: true });
        }
        case 'POST /api/me/lists/{id}/link': {
          const it = await get(listKey(u.sub, p.id));
          if (!it) return fail(404, 'Save the list first');
          if (it.token) return json(200, { token: it.token });
          const token = randomBytes(18).toString('base64url');
          try {
            await db.send(new TransactWriteCommand({ TransactItems: [
              { Put: { TableName: table, Item: { ...linkKey(token), owner: u.sub, id: p.id, ownerName: u.name, createdAt: now() }, ConditionExpression: 'attribute_not_exists(PK)' } },
              { Put: { TableName: table, Item: { ...it, token }, ConditionExpression: 'attribute_not_exists(#t) AND #u = :u', ExpressionAttributeNames: { '#t': 'token', '#u': 'updatedAt' }, ExpressionAttributeValues: { ':u': it.updatedAt } } }] }));
          } catch (e) { if (refused(e)) return fail(409, 'The list changed meanwhile. Try again.'); throw e; }
          return json(200, { token });
        }
        case 'DELETE /api/me/lists/{id}/link': {
          const it = await get(listKey(u.sub, p.id));
          if (!it || !it.token) return json(200, { ok: true });
          const { token, ...rest } = it;
          try {
            await db.send(new TransactWriteCommand({ TransactItems: [
              { Delete: { TableName: table, Key: linkKey(token) } },
              { Put: { TableName: table, Item: rest, ConditionExpression: '#t = :t', ExpressionAttributeNames: { '#t': 'token' }, ExpressionAttributeValues: { ':t': token } } }] }));
          } catch (e) { if (refused(e)) return fail(409, 'The list changed meanwhile. Try again.'); throw e; }
          return json(200, { ok: true });
        }
        // ----- your own homes -----
        case 'GET /api/me/drafts': {
          const items = await under(`USER#${u.sub}`, 'DRAFT#', 200);
          return json(200, { drafts: items.map(i => ({ id: i.id, doc: i.doc, rev: i.rev || 0 })) });
        }
        case 'PUT /api/me/drafts/{id}': return saveHome(u, u.sub, p.id, readBody(ev));
        case 'DELETE /api/me/drafts/{id}': {
          await del(draftKey(u.sub, p.id));
          await unshareAll(u.sub, p.id);
          return json(200, { ok: true });
        }
        // ----- sharing one of your homes (only its owner) -----
        case 'POST /api/me/drafts/{id}/invites': {
          const b = readBody(ev), role = b && b.role;
          if (!ROLES.has(role)) return fail(400, 'An invite is to view or to edit');
          if (!(await get(draftKey(u.sub, p.id)))) return fail(404, 'Save the home first');
          if ((await under(`USER#${u.sub}`, `PENDING#${p.id}#`)).filter(live).length >= MAX_PENDING) return fail(409, `At most ${MAX_PENDING} invites can wait at once`);
          const token = randomBytes(24).toString('base64url'), hash = sha(token), createdAt = now(), expiresAt = secs(createdAt + INVITE_DAYS * DAY);
          await put({ ...inviteKey(hash), owner: u.sub, id: p.id, role, ownerName: u.name, createdAt, expiresAt });
          await put({ ...pendingKey(u.sub, p.id, hash), hash, role, createdAt, expiresAt });
          return json(200, { token, role, expiresAt: expiresAt * 1000 });
        }
        case 'GET /api/me/drafts/{id}/access': {
          const members = await under(`USER#${u.sub}`, `MEMBER#${p.id}#`);
          const pending = (await under(`USER#${u.sub}`, `PENDING#${p.id}#`)).filter(live);
          return json(200, { members: members.map(m => ({ member: m.member, name: m.name, role: m.role, addedAt: m.addedAt })),
            invites: pending.map(x => ({ invite: x.hash, role: x.role, createdAt: x.createdAt, expiresAt: x.expiresAt * 1000 })) });
        }
        case 'PUT /api/me/drafts/{id}/members/{member}': {
          const b = readBody(ev), role = b && b.role;
          if (!ROLES.has(role)) return fail(400, 'Someone can view or edit');
          const m = await get(memberKey(u.sub, p.id, p.member));
          if (!m) return fail(404, 'That person has no access to this home');
          const share = await get(sharedKey(p.member, u.sub, p.id));
          await db.send(new TransactWriteCommand({ TransactItems: [
            { Put: { TableName: table, Item: { ...m, role } } },
            { Put: { TableName: table, Item: { ...(share || { ...sharedKey(p.member, u.sub, p.id), owner: u.sub, id: p.id, ownerName: u.name, addedAt: m.addedAt }), role } } }] }));
          return json(200, { ok: true });
        }
        case 'DELETE /api/me/drafts/{id}/members/{member}': {
          await del(sharedKey(p.member, u.sub, p.id)); await del(memberKey(u.sub, p.id, p.member));
          return json(200, { ok: true });
        }
        case 'DELETE /api/me/drafts/{id}/invites/{invite}': {
          const inv = await get(inviteKey(p.invite));
          if (inv && inv.owner === u.sub && inv.id === p.id) await del(inviteKey(p.invite));
          await del(pendingKey(u.sub, p.id, p.invite));
          return json(200, { ok: true });
        }
        // ----- an invite's link: what it opens, then taking it (once) -----
        case 'POST /api/invites/peek':
        case 'POST /api/invites/accept': {
          const b = readBody(ev), token = b && typeof b.token === 'string' && TOKEN.test(b.token) ? b.token : null;
          const inv = token && await get(inviteKey(sha(token)));
          if (!live(inv)) return fail(404, 'This invite has been used or has expired');
          const home = await get(draftKey(inv.owner, inv.id));
          if (!home) return fail(404, 'This home was deleted');
          const mine = inv.owner === u.sub, cur = mine ? null : await get(sharedKey(u.sub, inv.owner, inv.id));
          const role = cur && cur.role === 'edit' ? 'edit' : inv.role;          // an invite never takes editing away
          if (route === 'POST /api/invites/peek') {
            return json(200, { owner: inv.owner, id: inv.id, ownerName: inv.ownerName, homeName: homeName(home.doc), role: inv.role, current: mine ? 'owner' : cur ? cur.role : null, expiresAt: inv.expiresAt * 1000 });
          }
          if (mine) return fail(409, 'This home is already yours');
          if (!cur && (await under(`USER#${inv.owner}`, `MEMBER#${inv.id}#`)).length >= MAX_MEMBERS) return fail(409, `A home can be shared with at most ${MAX_MEMBERS} people`);
          const addedAt = cur ? cur.addedAt : now(), hash = sha(token);
          try {
            await db.send(new TransactWriteCommand({ TransactItems: [
              { Delete: { TableName: table, Key: inviteKey(hash), ConditionExpression: 'attribute_exists(PK) AND #e > :now', ExpressionAttributeNames: { '#e': 'expiresAt' }, ExpressionAttributeValues: { ':now': secs(now()) } } },
              { Delete: { TableName: table, Key: pendingKey(inv.owner, inv.id, hash) } },
              { Put: { TableName: table, Item: { ...sharedKey(u.sub, inv.owner, inv.id), owner: inv.owner, id: inv.id, role, ownerName: inv.ownerName, addedAt } } },
              { Put: { TableName: table, Item: { ...memberKey(inv.owner, inv.id, u.sub), member: u.sub, name: u.name, role, addedAt } } }] }));
          } catch (e) { if (refused(e)) return fail(404, 'This invite has been used or has expired'); throw e; }
          return json(200, { owner: inv.owner, id: inv.id, role });
        }
        // ----- homes shared with you -----
        case 'GET /api/me/shared': {
          const mine = await under(`USER#${u.sub}`, 'SHARED#', 100);
          const homes = await Promise.all(mine.map(m => get(draftKey(m.owner, m.id))));
          return json(200, { shared: mine.map((m, i) => homes[i] && { owner: m.owner, id: m.id, role: m.role, ownerName: m.ownerName, doc: homes[i].doc, rev: homes[i].rev || 0 }).filter(Boolean) });
        }
        case 'DELETE /api/me/shared/{owner}/{id}': {
          await del(sharedKey(u.sub, p.owner, p.id)); await del(memberKey(p.owner, p.id, u.sub));
          return json(200, { ok: true });
        }
        // ----- a home, yours or shared with you: open it, save it, its versions -----
        case 'GET /api/drafts/{owner}/{id}': {
          const a = await access(u, p.owner, p.id);
          if (!a.role) return fail(403, 'This home isn’t shared with you');
          const h = await get(draftKey(p.owner, p.id));
          if (!h) return fail(404, 'This home was deleted');
          return json(200, { doc: h.doc, rev: h.rev || 0, role: a.role, ownerName: a.share ? a.share.ownerName : u.name });
        }
        case 'PUT /api/drafts/{owner}/{id}': {
          const a = await access(u, p.owner, p.id);
          if (a.role !== 'owner' && a.role !== 'edit') return fail(403, a.role ? 'You can view this home, not change it' : 'This home isn’t shared with you');
          if (a.role === 'edit' && !(await get(draftKey(p.owner, p.id)))) return fail(404, 'This home was deleted');
          return saveHome(u, p.owner, p.id, readBody(ev));
        }
        case 'GET /api/drafts/{owner}/{id}/versions':
        case 'GET /api/drafts/{owner}/{id}/versions/{at}':
        case 'POST /api/drafts/{owner}/{id}/versions/{at}/restore': {
          const a = await access(u, p.owner, p.id);
          if (a.role !== 'owner' && a.role !== 'edit') return fail(403, 'Only the owner and the people who can edit see the versions');
          if (route === 'GET /api/drafts/{owner}/{id}/versions') {
            const vs = (await under(`USER#${p.owner}`, `VERS#${p.id}#`, 1000)).filter(live).reverse().slice(0, 300);
            return json(200, { versions: vs.map(v => ({ at: v.at, byName: v.byName })) });
          }
          const v = await get({ PK: `VERDOC#${p.owner}#${p.id}#${p.at.padStart(15, '0')}`, SK: 'DOC' });
          if (!live(v)) return fail(404, 'That version has expired');
          if (route === 'GET /api/drafts/{owner}/{id}/versions/{at}') return json(200, { doc: v.doc, at: Number(p.at) });
          const key = draftKey(p.owner, p.id), prev = await get(key);
          if (!prev) return fail(404, 'This home was deleted');
          await keepVersion(p.owner, p.id, prev);                      // the home as it is now, so a restore can be undone
          const item = { ...prev, doc: v.doc, rev: (prev.rev || 0) + 1, updatedAt: now(), savedBy: u.sub, savedByName: u.name, lastVer: now() };
          try { await put(item, prev.rev === undefined ? { ConditionExpression: 'attribute_not_exists(#rev)', ExpressionAttributeNames: { '#rev': 'rev' } }
            : { ConditionExpression: '#rev = :rev', ExpressionAttributeNames: { '#rev': 'rev' }, ExpressionAttributeValues: { ':rev': prev.rev } }); }
          catch (e) { if (refused(e)) return conflict(await get(key)); throw e; }
          return json(200, { ok: true, rev: item.rev, doc: v.doc });
        }
        case 'PUT /api/shops/me':
        case 'PUT /api/shops/{id}': {             // your own shop; admins can also keep a vendor that isn't on Kobo itself
          const id = route === 'PUT /api/shops/me' ? u.sub : p.id;
          if (id !== u.sub && !u.admin) return fail(403, 'Only Kobo’s admins can edit another vendor');
          if (!u.vendor) return fail(403, 'Listing products needs a vendor account');
          const b = readBody(ev), doc = b && docString(b.doc);
          if (!doc) return fail(400, 'The shop is missing or too big');
          await db.send(new PutCommand({ TableName: table, Item: { PK: `SHOP#${id}`, SK: 'SHOP', GSI1PK: 'SHOPS', GSI1SK: id, id, owner: id === u.sub ? u.sub : 'kobo', editedBy: u.sub, doc, updatedAt: now() } }));
          return json(200, { ok: true });
        }
        case 'PUT /api/settings/{id}': {
          if (!SETTINGS.has(p.id)) return fail(404, 'No such setting');
          if (!u.admin) return fail(403, 'Only Kobo’s admins can change its settings');
          const b = readBody(ev), doc = b && docString(b.doc);
          if (!doc) return fail(400, 'The settings are missing or too big');
          await put({ PK: `SETTING#${p.id}`, SK: 'SETTING', doc, editedBy: u.sub, updatedAt: now() });
          return json(200, { ok: true });
        }
        // ----- feedback: send it with your account; admins read it all and mark it done -----
        case 'POST /api/me/feedback': return saveFeedback(readBody(ev), u);
        case 'GET /api/feedback': {
          if (!u.admin) return fail(403, 'Only Kobo’s admins read feedback');
          const items = (await under('FEEDBACK', 'FB#', MAX_FEEDBACK_LIST)).sort((a, b) => b.at - a.at);
          return json(200, { feedback: items.map(i => ({ id: i.id, at: i.at, kind: i.kind, text: i.text, where: i.where || '', ownerName: i.ownerName || '', signedIn: !!i.owner, done: !!i.done })) });
        }
        case 'PUT /api/feedback/{id}': {
          if (!u.admin) return fail(403, 'Only Kobo’s admins mark feedback done');
          const it = await get({ PK: 'FEEDBACK', SK: `FB#${p.id}` }); if (!it) return fail(404, 'No such feedback');
          const b = readBody(ev), done = !!(b && b.done === true);
          await put({ ...it, done, ...(done ? { doneBy: u.sub, doneAt: now() } : { doneBy: null, doneAt: null }) });
          return json(200, { ok: true, done });
        }
        case 'POST /api/uploads': {
          const b = readBody(ev);
          if (!b || !UPLOAD_TYPES.has(b.type)) return fail(400, 'That file type isn’t supported');
          if (!(b.size > 0 && b.size <= MAX_UPLOAD)) return fail(413, 'Files can be at most 10 MB');
          const id = randomBytes(16).toString('hex');
          const post = await presign({ key: `_blob/${id}`, type: b.type });
          return json(200, { id, ...post });
        }
      }
      return fail(404, 'No such route');
    } catch (e) {
      console.error(route, e);
      return fail(500, 'Something went wrong');
    }
  };
}

/* Every route the API answers: the stack adds them to the HTTP API (signed-in ones behind Cognito), and the dev server matches them. */
export const ROUTES = [
  ['GET', '/api/homes'], ['GET', '/api/homes/{owner}/{id}'], ['GET', '/api/shops'], ['GET', '/api/settings/{id}'],
  ['GET', '/api/pieces'], ['GET', '/api/pieces/{owner}/{id}'],
  ['PUT', '/api/homes/{id}', true], ['DELETE', '/api/homes/{owner}/{id}', true],
  ['PUT', '/api/pieces/{id}', true], ['DELETE', '/api/pieces/{owner}/{id}', true],
  ['GET', '/api/me/ratings', true], ['PUT', '/api/me/ratings/{kind}/{owner}/{id}', true],
  ['GET', '/api/lists/{token}'], ['GET', '/api/me/lists', true], ['PUT', '/api/me/lists/{id}', true], ['DELETE', '/api/me/lists/{id}', true],
  ['POST', '/api/me/lists/{id}/link', true], ['DELETE', '/api/me/lists/{id}/link', true],
  ['GET', '/api/me/drafts', true], ['PUT', '/api/me/drafts/{id}', true], ['DELETE', '/api/me/drafts/{id}', true],
  ['POST', '/api/me/drafts/{id}/invites', true], ['GET', '/api/me/drafts/{id}/access', true],
  ['PUT', '/api/me/drafts/{id}/members/{member}', true], ['DELETE', '/api/me/drafts/{id}/members/{member}', true], ['DELETE', '/api/me/drafts/{id}/invites/{invite}', true],
  ['POST', '/api/invites/peek', true], ['POST', '/api/invites/accept', true],
  ['GET', '/api/me/shared', true], ['DELETE', '/api/me/shared/{owner}/{id}', true],
  ['GET', '/api/drafts/{owner}/{id}', true], ['PUT', '/api/drafts/{owner}/{id}', true],
  ['GET', '/api/drafts/{owner}/{id}/versions', true], ['GET', '/api/drafts/{owner}/{id}/versions/{at}', true], ['POST', '/api/drafts/{owner}/{id}/versions/{at}/restore', true],
  ['PUT', '/api/shops/me', true], ['PUT', '/api/shops/{id}', true], ['PUT', '/api/settings/{id}', true], ['POST', '/api/uploads', true],
  ['POST', '/api/feedback'], ['POST', '/api/me/feedback', true], ['GET', '/api/feedback', true], ['PUT', '/api/feedback/{id}', true],
];

/* In Lambda: the real clients, configured from the environment. */
let real = null;
export const handler = async (ev) => {
  if (!real) {
    const s3 = new S3Client({});
    real = makeHandler({
      db: DynamoDBDocumentClient.from(new DynamoDBClient({})),
      table: process.env.TABLE,
      presign: ({ key, type }) => createPresignedPost(s3, {
        Bucket: process.env.BUCKET, Key: key, Expires: 300, Fields: { 'Content-Type': type },
        Conditions: [['content-length-range', 1, MAX_UPLOAD], ['eq', '$Content-Type', type]],
      }),
    });
  }
  return real(ev);
};
