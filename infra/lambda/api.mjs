/* Kobo API: one Lambda behind an HTTP API, one DynamoDB table (on-demand), uploads straight to S3.

   Table layout (PK, SK):
     USER#<sub>      DRAFT#<id>              a person's home: theirs, and the people they share it with   doc, rev, savedBy, savedByName, lastVer
     USER#<sub>      HOME#<id>               a published home; GSI1 = PUBLISHED / time     doc, summary, owner, ownerName
     USER#<sub>      PIECE#<id>              a piece of furniture published as a project; GSI1 = PIECES / time   doc, summary, owner, ownerName, house
     USER#<owner>    PICS#<id>               that piece's pictures, its maker's, each checked before it's shown (pictures.mjs)   owner, id, pictures [{ id, at }], rev
     USER#<sub>      PICDAY#<yyyy-mm-dd>     how many pictures they had checked that day   n, expiresAt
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
     USER#<sub>      SAVED#<kind>#<owner>#<id>  that someone has a published home or piece in one of their lists   kind, owner, id, at
     SAVES#<kind>#<owner>#<id>  TOTAL        how many people saved it; GSI1 = SAVES#<kind> / owner#id   count, ver
     USER#<sub>      SAVESYNC                when their lists were first counted (lists saved before saves were)
     MAKER#<id>      MAKER                   a maker (id: their account): their version (doc), the checked copy (pub); GSI1 = MAKERS / id while listed
                                             doc, pub, svc (each service's last decision), code, email, account, queued, hidden, checks, note, rev
     MAKER#<id>      REPORT#<sub>            someone's report of a listed maker, kept until an admin has looked   kind, text, by, byName, at
     MAKERQ          MAKER#<id>              a maker waiting for an admin's check              id, at, why (new, changed, reports)
     USER#<sub>      DESIGN#<yyyy-mm-dd>     how many times they asked DeepSeek for a design that day (Describe it)   n, expiresAt
     USER#<sub>      WALLET                  their AI credits: this month's free ones and the ones they bought   month, free, bought, rev, updatedAt
     USER#<sub>      LEDGER#<time>#<rand>    one move of credits: the month's allowance, a Send, a refund   at, kind, n, what, from, ask, month, expiresAt
     USER#<sub>      ASK#<id>                a Send that took a credit: its fix rounds are free   h (the text's SHA-256), rounds, expiresAt
     CHAT#<yyyy-mm>  <dd>#<chat>#<ms or made>  what someone asked Kobo's AI, its answers and what was made of them, never whose (chats.mjs)
     USER#<sub>      CHAT#<chat>             whose chat that is, for 90 days; GSI1 = CHATWHO#<yyyy-mm> / chat; and NOCHATS, theirs not to be kept
   Documents are stored as JSON strings: the app validates and cleans everything it reads.
   expiresAt (seconds) is the table's time to live: DynamoDB deletes invites and versions some time after it passes, so the API
   checks it too. An invite's link holds a random token; the table keeps only its SHA-256, so the table alone opens nothing.
   Roles: the owner does everything; 'edit' opens, saves, and sees and restores versions; 'view' opens. Only the owner shares.
   Vendors (the Cognito group vendors, and admins): only they list products (For shops) and sell a piece, with links to where
   they sell it made or as a kit. Anyone signed in publishes homes and pieces; admins can publish either as Kobo (HOUSE).
   Ratings: 1 to 5 stars, one per person per home or piece, changed or taken back at any time; nobody rates their own. A rating and
   its project's total change together (one transaction, conditional on the total as it was read), and the lists of homes and
   pieces carry each total, set here and never from the owner's summary. Totals outlive unpublishing, so publishing again keeps them.
   Lists: each person's own (at most MAX_LISTS), private until they share one with a link. The link is a random token that opens
   the list read-only; turning sharing off deletes it, and turning it on again makes a new one, so an old link opens nothing. */
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, DeleteCommand, QueryCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import { S3Client, CopyObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { createPresignedPost } from '@aws-sdk/s3-presigned-post';
import { randomBytes, createHash } from 'node:crypto';
import { designPrompt, nameShown, readDesign, readFit, readSpace, chatLlm } from './design.mjs';
import { askPrompt, readAsk, MAX_FACTS, MAX_RESULTS, ASK_HISTORY, ASK_TOKENS } from './ask.mjs';
import { MAX_PIECE_PICTURES, PICTURE_DAY, PICTURE_BYTES, pictureVerdict, readCheck, refusalFor } from './pictures.mjs';
import { BUILTIN_SHOPS, listShops } from './catalogue.mjs';
import { chatRow, madeRow, chatPage, chatLink, chatId, newChat, linkKey as chatKey, noChats } from './chats.mjs';
export { BUILTIN_SHOPS };           // the catalogues that ship with the app (catalogue.mjs), which GET /api/shops lists

const MAX_DOC = 350 * 1024;              // DynamoDB items are at most 400 KB
const MAX_SUMMARY = 4 * 1024;
export const MAX_UPLOAD = 10 * 1024 * 1024;
export const UPLOAD_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/json']);
const ID = /^[\w-]{1,60}$/, OWNER = /^[\w-]{1,80}$/, AT = /^\d{1,15}$/, HASH = /^[0-9a-f]{64}$/, TOKEN = /^[\w-]{20,100}$/;
const DAY = 864e5;
export const INVITE_DAYS = 7, VERSION_DAYS = 30, VERSION_GAP = 15 * 60e3, MAX_MEMBERS = 50, MAX_PENDING = 20, MAX_LISTS = 100;
const MAX_LIST = 64 * 1024;
const ROLES = new Set(['view', 'edit']);
export const DESIGN_DAY = 30;            // Describe it and Ask Kobo: Sends and messages a person may make a day, together (each takes a credit; their later rounds are free and not counted; admins: no limit)
const MAX_DESIGN = 8 * 1024;
/* The AI wallet: credits on each account, one per Send of Describe it or message to Ask Kobo, its later rounds free: the answers to
   what the model asked first, the fixes of what didn't fit and Ask Kobo's actions' results (at most ASK_ROUNDS answers in all,
   within ASK_MINUTES, for the same words: asking, the answer, and two more). FREE_MONTH free credits a calendar month (UTC), refilled on the first move of a new month and not
   carried over; bought credits (none yet: payments come later) never run out by date, and are spent after the free ones. Credits
   only buy Kobo's own AI: never cash, never passed on. A failed answer gives its credit back. Admins have no wallet and no limit. */
export const FREE_MONTH = 50, ASK_ROUNDS = 4;
// a piece drawn again with columns once its first answer said it couldn't (src/design.js, columnsSaid): one round more, twice at most
export const DESIGN_ROUNDS = ASK_ROUNDS + 2;
const ASK_MINUTES = 30, LEDGER_DAYS = 400, ASK_ID = /^[0-9a-f]{16}$/;
/* Pictures with a Send (a piece they like, a sketch with sizes, the space): the app shrinks each to 1024 px and re-encodes it as a
   JPEG, which also drops its location; they go to the model inline, once, and are never stored or logged. MAX_PICTURE: characters
   of one data URL (about 525 KB of picture). */
export const DESIGN_PICTURES = 3, MAX_PICTURE = 700 * 1024;
const PICTURE_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;

/* Kobo's own settings, one document each, which everyone reads and only admins write. affiliates: the affiliate programmes
   whose tracking the app adds to links to each shop's website (Settings, in the app). structures: how the products of catalogues
   Kobo copied in (IKEA's) open, by product ref (src/catalog.js, cleanStructures), set from a product's 3D view. */
export const SETTINGS = new Set(['affiliates', 'explore', 'services', 'structures']);
/* Feedback: what people tell Kobo from the app, signed in (with their account) or not; only admins read it and mark it done. */
const FEEDBACK_KINDS = new Set(['idea', 'problem', 'praise', 'privacy', 'other']), MAX_FEEDBACK = 2000, MAX_FEEDBACK_LIST = 500;
/* Kobo's own projects: an admin can publish a piece or a home as Kobo (asKobo), shown by HOUSE instead of their name and marked house;
   it stays theirs to update or take out. Nobody else is ever shown by that name: a person whose name is it shows as Someone. */
const HOUSE = 'Kobo', HOUSE_NAME = /^[\s\p{P}\p{S}]*kobo[\s\p{P}\p{S}]*$/iu;
/* What can be rated, and the sort key of its published item. */
const KINDS = { home: 'HOME', piece: 'PIECE' };

/* Makers: workshops and people who make or fit what Kobo's projects need. Anyone signed in applies, with services from Kobo's
   list (DEFAULT_SERVICES until admins save their own in the setting services; a service is retired, never removed, so nobody loses
   one under them). Nothing shows on the Makers page until an admin has checked it, and the maker's own version (doc) is kept apart
   from the checked copy (pub): a change waits for a check while the checked profile stays listed. A check proves who they are (their
   code on one of their links) and that they've done this work (past work on their links, their own photos, a real area): all four
   MAKER_CHECKS ticked before any service is approved. It says nothing about how good they are, and the app says so. */
export const DEFAULT_SERVICES = [
  { id: 'cut', group: 'make', name: 'Cut boards to size', about: 'Cuts boards from a Kobo cut plan' },
  { id: 'edge', group: 'make', name: 'Edge banding', about: 'Edges boards that are cut to size' },
  { id: 'cnc', group: 'make', name: 'CNC cutting', about: 'Cuts parts on a CNC router' },
  { id: 'laser', group: 'make', name: 'Laser cutting', about: 'Wood and acrylic' },
  { id: 'print3d', group: 'make', name: '3D printing', about: 'Parts, handles and fittings' },
  { id: 'finish', group: 'make', name: 'Painting and finishing furniture', about: 'Paint, lacquer and oil' },
  { id: 'film', group: 'make', name: 'Adhesive film and wrapping', about: 'Wraps furniture, doors and walls in a vinyl film' },
  { id: 'upholstery', group: 'make', name: 'Upholstery and covers', about: 'Re-covers sofas, chairs and cushions in a fabric you choose' },
  { id: 'weld', group: 'make', name: 'Welding and metalwork', about: 'Cuts and welds steel tube: frames, legs and shelves' },
  { id: 'build', group: 'make', name: 'Build to order', about: 'Builds a whole piece from a Kobo project' },
  { id: 'assemble', group: 'make', name: 'Assemble flat-pack', about: 'IKEA and others, fixing to the wall included' },
  { id: 'paint-walls', group: 'rooms', name: 'Painting walls', about: 'Walls and ceilings' },
  { id: 'wall-finish', group: 'rooms', name: 'Wallpaper, panelling and mouldings', about: 'Hangs and fits what Kobo plans on a wall' },
];
export const MAKER_CHECKS = ['code', 'work', 'photos', 'area'];
/* Why a service isn't listed, as the maker reads it in the email. */
export const MAKER_REASONS = {
  code: 'We couldn’t find your code on your links.',
  work: 'Your links don’t show past work like this.',
  photos: 'Some of the photos seem to be someone else’s.',
  area: 'We couldn’t tell where you work.',
  other: 'See the note below.',
};
export const REPORT_KINDS = new Set(['details', 'notthem', 'work', 'other']);
export const REPORTS_TO_HIDE = 2, RECHECK_DAYS = 365;
const MAX_MAKER_LINKS = 3, MAX_MAKER_PHOTOS = 6, MAX_ABOUT = 600, MAX_REPORT = 500, MAX_NOTE = 1000;
const SERVICE_ID = /^[a-z0-9][a-z0-9-]{0,29}$/, SERVICE_GROUPS = new Set(['make', 'rooms']), BLOB_ID = /^[0-9a-f]{32}$/, HTTPS_URL = /^https:\/\/[^\s"'<>]{3,290}$/i;
const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';         // no 0, o, 1, i or l: read off a screen and typed into a bio
const line = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\s]+/g, ' ').trim().slice(0, max) : '');
const para = (v, max) => (typeof v === 'string' ? v.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max) : '');
/* The list of services as admins saved it: each an id (never changed), a group, a name and a line about it, maybe retired. */
export function cleanServices(doc) {
  const list = doc && Array.isArray(doc.services) ? doc.services : null;
  if (!list || !list.length || list.length > 60) return null;
  const out = [], seen = new Set();
  for (const s of list) {
    const name = s && line(s.name, 60);
    if (!s || typeof s.id !== 'string' || !SERVICE_ID.test(s.id) || seen.has(s.id) || !name) return null;
    seen.add(s.id);
    out.push({ id: s.id, group: SERVICE_GROUPS.has(s.group) ? s.group : 'make', name, about: line(s.about, 120), ...(s.retired === true ? { retired: true } : {}) });
  }
  return out;
}
/* A maker's profile as they send it, kept to what Kobo shows: allowed, the services they may pick. missing: what stops it being sent
   for a check, in the order the form asks. */
export function cleanMaker(d, allowed) {
  const o = d && typeof d === 'object' && !Array.isArray(d) ? d : {}, uniq = (a) => [...new Set(a)];
  const doc = {
    name: line(o.name, 60), about: para(o.about, MAX_ABOUT), city: line(o.city, 60), ships: o.ships === true,
    links: uniq((Array.isArray(o.links) ? o.links : []).map(l => line(l, 300)).filter(l => HTTPS_URL.test(l))).slice(0, MAX_MAKER_LINKS),
    photos: uniq((Array.isArray(o.photos) ? o.photos : []).filter(x => typeof x === 'string' && BLOB_ID.test(x))).slice(0, MAX_MAKER_PHOTOS),
    services: uniq((Array.isArray(o.services) ? o.services : []).filter(x => typeof x === 'string' && allowed.has(x))),
  };
  const missing = [];
  if (!doc.name) missing.push('Give your workshop or business a name');
  if (!doc.city) missing.push('Say which town or city you work from');
  if (!doc.services.length) missing.push('Pick at least one service');
  if (!doc.links.length) missing.push('Add a link to your website, or to a page that shows your work');
  if (!doc.photos.length) missing.push('Add a photo of something you made');
  return { doc, missing };
}

/* db: a DynamoDB document client (anything with send(command)); presign({ key, type, max }) -> { url, fields } (max: bytes, else
   MAX_UPLOAD).
   mail({ to, subject, text }): sends one plain-text email (none: Kobo sends none); adminEmail: where admins are told a maker waits;
   site: the app's address, for the links in emails. llm(messages) -> { text, model }: asks the model behind Describe it (design.mjs;
   none: the route says it's off). A piece's pictures (pictures.mjs; either missing: adding one says it's off): moderate(key) ->
   { labels, faces } as readCheck gives them, for the upload at key; store: { copy(from, to), del(key) } on the uploads' keys.
   reindex(): starts the search index's run after a shop is saved (search.mjs; none: search is off), without waiting for it. */
export function makeHandler({ db, presign, table, now = () => Date.now(), builtinShops = BUILTIN_SHOPS, mail = null, adminEmail = '', site = '', llm = null,
  moderate = null, store = null, reindex = null }) {
  const json = (statusCode, body) => ({ statusCode, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }, body: JSON.stringify(body) });
  const fail = (statusCode, message) => json(statusCode, { error: message });
  const who = (ev) => {
    const c = ev.requestContext && ev.requestContext.authorizer && ev.requestContext.authorizer.jwt && ev.requestContext.authorizer.jwt.claims;
    if (!c || !c.sub || !OWNER.test(c.sub)) return null;
    let name = String(c.name || c.given_name || (c.email ? String(c.email).split('@')[0] : '') || 'Someone').slice(0, 60);
    if (HOUSE_NAME.test(name)) name = 'Someone';      // only what Kobo's admins publish as Kobo is shown by Kobo
    const groups = String(c['cognito:groups'] || ''), admin = /(^|[\s,[\]"])admins([\s,[\]"]|$)/.test(groups);
    // their address, when the sign-in vouches for it: only to email them about their own maker's profile, never shown
    const email = typeof c.email === 'string' && c.email_verified !== false && c.email_verified !== 'false' && /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}$/.test(c.email) ? c.email : '';
    return { sub: c.sub, name, email, admin, vendor: admin || /(^|[\s,[\]"])vendors([\s,[\]"]|$)/.test(groups) };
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
  // one more of something a person may do max times a day (DESIGN#: asking DeepSeek; PICDAY#: a picture's check), if they have one
  // left (the count can't be raced past: each write expects the count it read)
  const countDay = async (sub, prefix, max) => {
    const key = { PK: `USER#${sub}`, SK: `${prefix}${new Date(now()).toISOString().slice(0, 10)}` };
    for (let i = 0; i < 4; i++) {
      const it = await get(key), n = (it && it.n) || 0;
      if (n >= max) return false;
      try {
        await put({ ...key, n: n + 1, expiresAt: Math.floor(now() / 1000) + 2 * 86400 }, it
          ? { ConditionExpression: '#n = :n', ExpressionAttributeNames: { '#n': 'n' }, ExpressionAttributeValues: { ':n': n } }
          : { ConditionExpression: 'attribute_not_exists(PK)' });
        return true;
      } catch (e) { if (!refused(e)) throw e; }
    }
    return false;
  };
  // a round with the model, kept so what Kobo gets wrong can be put right (chats.mjs), unless they asked for theirs not to be; one that
  // can't be kept never stops the answer. Gives the message's id for its later rounds (the app sends it back as chat), or null
  const keepChat = async (u, row) => {
    try {
      if (await get(noChats(u.sub))) return null;
      const id = chatId(row.body.chat), had = id && await get(chatKey(u.sub, id));
      const link = live(had) ? had : chatLink(u.sub, newChat(), now());
      if (link !== had) await put(link);
      await put(chatRow({ chat: link.chat, at: link.at, now: now(), ...row }));
      return link.chat;
    } catch (e) { console.error('chat not kept', e && e.name); return null; }
  };
  const countDesign = (sub) => countDay(sub, 'DESIGN#', DESIGN_DAY);
  const refused = (e) => e && (e.name === 'ConditionalCheckFailedException' || e.name === 'TransactionCanceledException');
  /* ----- the AI wallet (FREE_MONTH) ----- */
  const walletKey = (sub) => ({ PK: `USER#${sub}`, SK: 'WALLET' });
  const askKey = (sub, id) => ({ PK: `USER#${sub}`, SK: `ASK#${id}` });
  const monthStart = (t, ahead = 0) => { const d = new Date(t); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + ahead, 1)); };
  const renewsOn = () => monthStart(now(), 1);
  const dayWords = (d) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(d);
  // the wallet as it stands now: a row from an earlier month (or none yet) has this month's free credits in full
  const walletNow = (it) => {
    const month = monthStart(now()).toISOString().slice(0, 7), refilled = !it || it.month !== month;
    return { month, refilled, free: refilled ? FREE_MONTH : Math.max(0, it.free || 0), bought: Math.max(0, (it && it.bought) || 0), rev: (it && it.rev) || 0 };
  };
  // one transaction's ledger rows, numbered in their order after a shared time, so the history lists them as they happened
  const ledgerRows = (sub, moves) => {
    const t = time(), at = now();
    return moves.map((m, i) => ({ PK: `USER#${sub}`, SK: `LEDGER#${t}#${i}${randomBytes(3).toString('hex')}`, at, ...m, expiresAt: secs(at + LEDGER_DAYS * DAY) }));
  };
  /* One move of credits: change(wallet) gives the new free and bought, the moves for the ledger and any other items to write with
     them, or false to refuse. The wallet, its ledger rows (the month's allowance first, when this is the month's first move) and the
     items are written in one transaction, conditional on the wallet as it was read, so two Sends at once can't spend one credit. */
  const walletMove = async (sub, change) => {
    for (let i = 0; i < 4; i++) {
      const it = await get(walletKey(sub)), w = walletNow(it), r = change(w);
      if (!r) return { refused: true, wallet: w };
      const wallet = { ...walletKey(sub), month: w.month, free: r.free, bought: r.bought, rev: w.rev + 1, updatedAt: now() };
      const rows = [...ledgerRows(sub, [...(w.refilled ? [{ kind: 'allowance', n: FREE_MONTH, month: w.month }] : []), ...r.moves]), ...(r.items || [])];
      try {
        await db.send(new TransactWriteCommand({ TransactItems: [
          { Put: { TableName: table, Item: wallet, ...(it ? { ConditionExpression: '#r = :r', ExpressionAttributeNames: { '#r': 'rev' }, ExpressionAttributeValues: { ':r': w.rev } } : { ConditionExpression: 'attribute_not_exists(PK)' }) } },
          ...rows.map(Item => ({ Put: { TableName: table, Item } })),
        ] }));
        return { ...r, wallet };
      } catch (e) { if (!refused(e)) throw e; }
    }
    return { busy: true };
  };
  // a Send's credit, the free ones first; the Send's id and its words' hash go in with it, for its later rounds. what: 'design'
  // (Describe it) or 'ask' (Ask Kobo), for the history
  const spendCredit = (sub, ask, h, what = 'design') => walletMove(sub, (w) => {
    if (w.free + w.bought < 1) return false;
    const from = w.free > 0 ? 'free' : 'bought';
    return { from, free: w.free - (from === 'free' ? 1 : 0), bought: w.bought - (from === 'bought' ? 1 : 0),
      moves: [{ kind: 'spend', n: -1, what, from, ask }],
      items: [{ ...askKey(sub, ask), h, rounds: 1, expiresAt: secs(now() + ASK_MINUTES * 60e3) }] };
  });
  // the credit back, to where it came from, when the answer never came or couldn't be read
  const refundCredit = (sub, from, ask, what = 'design') => walletMove(sub, (w) => ({ free: w.free + (from === 'free' ? 1 : 0), bought: w.bought + (from === 'bought' ? 1 : 0),
    moves: [{ kind: 'refund', n: 1, what, from, ask }] }));
  /* What a Send or a message costs: nothing for an admin; nothing for a later round of one that already took its credit (fixRound);
     else one of the day's DESIGN_DAY and a credit. Gives { ask, from } (from: where the credit came from, for giving it back), or
     { out } with the answer to send when there's none to take. */
  const takeCredit = async (u, b, h, what) => {
    if (u.admin) return { ask: null, from: null };
    if (typeof b.ask === 'string' && ASK_ID.test(b.ask) && await fixRound(u.sub, b.ask, h, what === 'design' ? DESIGN_ROUNDS : ASK_ROUNDS)) return { ask: b.ask, from: null };
    if (!(await countDesign(u.sub))) return { out: fail(429, `That’s today’s ${DESIGN_DAY}; try again tomorrow`) };
    const ask = randomBytes(8).toString('hex'), paid = await spendCredit(u.sub, ask, h, what);
    if (paid.refused) return { out: json(402, { error: `You’ve used this month’s ${FREE_MONTH} free credits; more come on ${dayWords(renewsOn())}`, credits: credits(paid.wallet) }) };
    if (paid.busy) return { out: fail(503, 'Couldn’t take a credit just now; try again') };
    return { ask, from: paid.from };
  };
  // a fix round of a Send that already took its credit: the same words, within ASK_MINUTES, at most ASK_ROUNDS answers in all
  const fixRound = async (sub, id, h, most = ASK_ROUNDS) => {
    const it = await get(askKey(sub, id));
    if (!live(it) || it.h !== h || !(it.rounds < most)) return false;
    try {
      await put({ ...it, rounds: it.rounds + 1 }, { ConditionExpression: '#n = :n', ExpressionAttributeNames: { '#n': 'rounds' }, ExpressionAttributeValues: { ':n': it.rounds } });
      return true;
    } catch (e) { if (refused(e)) return false; throw e; }
  };
  const credits = (w) => ({ free: w.free, bought: w.bought, allowance: FREE_MONTH, renews: renewsOn().toISOString().slice(0, 10) });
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

  /* ----- makers ----- */
  const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
  const makerKey = (id) => ({ PK: `MAKER#${id}`, SK: 'MAKER' });
  const queueKey = (id) => ({ PK: 'MAKERQ', SK: `MAKER#${id}` });
  const services = async () => { const it = await get({ PK: 'SETTING#services', SK: 'SETTING' }); return (it && cleanServices(parse(it.doc))) || DEFAULT_SERVICES; };
  const serviceNames = async () => new Map((await services()).map(s => [s.id, s.name]));
  const newCode = () => 'kobo-' + [...randomBytes(6)].map(b => CODE_CHARS[b % CODE_CHARS.length]).join('');
  const listed = (m) => !!m.pub && !m.hidden;
  const makerStatus = (m) => (m.hidden ? 'hidden' : m.queued ? 'pending' : m.pub ? 'listed' : m.reviewedAt ? 'not-listed' : 'draft');
  /* Saves a maker, on the Makers page (GSI1) only while listed. was: the revision it was read at (none: it's new); a save from an
     older one is refused, so a maker's change and an admin's check can't overwrite each other. */
  const storeMaker = (m, was) => {
    const { GSI1PK, GSI1SK, ...rest } = m;
    m.rev = rest.rev = was === undefined ? 0 : was + 1;
    return put(listed(m) ? { ...rest, GSI1PK: 'MAKERS', GSI1SK: m.id } : rest, was === undefined ? { ConditionExpression: 'attribute_not_exists(PK)' }
      : { ConditionExpression: '#r = :r', ExpressionAttributeNames: { '#r': 'rev' }, ExpressionAttributeValues: { ':r': was } });
  };
  /* Reads a maker, changes it (fn) and saves it, again from the top if it changed in between. */
  const changeMaker = async (id, fn) => {
    for (let tries = 0; tries < 4; tries++) {
      const m = await get(makerKey(id)); if (!m) return null;
      const was = m.rev || 0; fn(m);
      try { await storeMaker(m, was); return m; } catch (e) { if (!refused(e)) throw e; }
    }
    throw new Error('The maker kept changing');
  };
  const reportsOf = (id) => under(`MAKER#${id}`, 'REPORT#', 100);
  const ownView = (m) => ({ id: m.id, code: m.code, doc: parse(m.doc), pub: parse(m.pub), svc: m.svc || {}, status: makerStatus(m), queued: !!m.queued,
    note: m.note || '', submittedAt: m.submittedAt || 0, reviewedAt: m.reviewedAt || 0, checkedAt: m.checkedAt || 0, rev: m.rev || 0 });
  const adminView = (m, reports) => ({ id: m.id, rev: m.rev || 0, code: m.code, doc: m.doc || null, pub: m.pub || null, svc: m.svc || {}, account: m.account || '',
    hidden: m.hidden || null, status: makerStatus(m), submittedAt: m.submittedAt || 0, reviewedAt: m.reviewedAt || 0, checkedAt: m.checkedAt || 0,
    note: m.note || '', checks: m.checks || null, canEmail: !!m.email, reports: reports.map(r => ({ kind: r.kind, text: r.text, byName: r.byName, at: r.at })) });
  /* Emails go out in the background of a change: one that fails (a bad address, or SES still in its sandbox) is logged, never undoes it. */
  const link = (hash) => `${site}/#${hash}`;
  const send = async (to, subject, lines) => {
    if (!mail || !to) return;
    try { await mail({ to, subject: line(subject, 140), text: [...lines, '', 'Kobo'].join('\n') }); }
    catch (e) { console.error('email not sent:', subject.split(':')[0], e && (e.name || e.message)); }
  };
  const tellAdmins = (subject, lines) => send(adminEmail, subject, [...lines, '', `Check it in Kobo’s Admin: ${link('admin')}`]);

  /* ----- saves: how many people have a project in one of their lists ----- A person counts once, however many of their lists hold it,
     and never for their own. Each list change syncs that person's marks (SAVED#) with what their lists hold now, so the count follows
     whatever the lists say, and lists saved before saves were counted are counted the first time their owner's lists are read. */
  const savedKey = (sub, kind, owner, id) => ({ PK: `USER#${sub}`, SK: `SAVED#${kind}#${owner}#${id}` });
  const saveTotalKey = (kind, owner, id) => ({ PK: `SAVES#${kind}#${owner}#${id}`, SK: 'TOTAL' });
  const bumpSave = async (sub, p, on) => {        // the mark and the total change together, conditional on both as they were read
    const mk = savedKey(sub, p.kind, p.owner, p.id), tk = saveTotalKey(p.kind, p.owner, p.id);
    for (let tries = 0; tries < 4; tries++) {
      const tot = await get(tk), count = Math.max(0, (tot ? tot.count || 0 : 0) + (on ? 1 : -1));
      try {
        await db.send(new TransactWriteCommand({ TransactItems: [
          on ? { Put: { TableName: table, Item: { ...mk, kind: p.kind, owner: p.owner, id: p.id, at: now() }, ConditionExpression: 'attribute_not_exists(PK)' } }
            : { Delete: { TableName: table, Key: mk, ConditionExpression: 'attribute_exists(PK)' } },
          { Put: { TableName: table, Item: { ...tk, GSI1PK: `SAVES#${p.kind}`, GSI1SK: `${p.owner}#${p.id}`, kind: p.kind, owner: p.owner, id: p.id, count, ver: (tot ? tot.ver || 0 : 0) + 1 },
            ...(tot ? { ConditionExpression: '#v = :v', ExpressionAttributeNames: { '#v': 'ver' }, ExpressionAttributeValues: { ':v': tot.ver || 0 } } : { ConditionExpression: 'attribute_not_exists(PK)' }) } }] }));
        return;
      } catch (e) {
        if (!refused(e)) throw e;
        if (!!(await get(mk)) === on) return;      // done meanwhile (the same person, on another device): nothing left to do
      }
    }
  };
  const syncSaves = async (sub) => {
    const want = new Map();
    for (const l of await under(`USER#${sub}`, 'LIST#', MAX_LISTS)) {
      const d = parse(l.doc);
      for (const it of d && Array.isArray(d.items) ? d.items : []) {
        if (it && Object.hasOwn(KINDS, it.kind) && OWNER.test(it.owner || '') && ID.test(it.id || '') && it.owner !== sub) want.set(`${it.kind}#${it.owner}#${it.id}`, { kind: it.kind, owner: it.owner, id: it.id });
      }
    }
    const have = new Map((await under(`USER#${sub}`, 'SAVED#', 5000)).map(m => [`${m.kind}#${m.owner}#${m.id}`, m]));
    for (const [k, p] of want) if (!have.has(k)) await bumpSave(sub, p, true);
    for (const [k, m] of have) if (!want.has(k)) await bumpSave(sub, m, false);
  };
  /* Every save count of one kind, by owner#id, joined to the lists of homes and pieces like the ratings. */
  const saveTotals = async (kind) => new Map((await queryAll({ IndexName: 'GSI1', KeyConditionExpression: 'GSI1PK = :p', ExpressionAttributeValues: { ':p': `SAVES#${kind}` } }, 5000))
    .map(t => [`${t.owner}#${t.id}`, t.count || 0]));
  const nameList = (ids, names) => ids.map(s => names.get(s) || s).join(', ');

  /* ----- a piece's pictures (pictures.mjs): a row of their own, so publishing the piece again keeps them ----- */
  const pieceKey = (owner, id) => ({ PK: `USER#${owner}`, SK: `PIECE#${id}` });
  const picsKey = (owner, id) => ({ PK: `USER#${owner}`, SK: `PICS#${id}` });
  const picsOf = (it) => (it && Array.isArray(it.pictures) ? it.pictures : []).map(x => ({ id: x.id, at: x.at }));
  // change(pictures) -> the new list, or false to leave it as it is; written conditional on the row as it was read
  const changePics = async (owner, id, change) => {
    for (let i = 0; i < 4; i++) {
      const it = await get(picsKey(owner, id)), before = picsOf(it), after = change(before);
      if (after === false) return { pictures: before, changed: false };
      try {
        await put({ ...picsKey(owner, id), owner, id, pictures: after, rev: ((it && it.rev) || 0) + 1, updatedAt: now() }, it
          ? { ConditionExpression: '#r = :r', ExpressionAttributeNames: { '#r': 'rev' }, ExpressionAttributeValues: { ':r': it.rev || 0 } }
          : { ConditionExpression: 'attribute_not_exists(PK)' });
        return { pictures: after, changed: true };
      } catch (e) { if (!refused(e)) throw e; }
    }
    throw new Error('the pictures changed too often at once');
  };
  const dropObject = (key) => store.del(key).catch(e => console.error('upload not deleted:', key.split('/')[0], e && (e.name || e.message)));

  return async (ev) => {
    const route = ev.routeKey, p = ev.pathParameters || {}, u = who(ev);
    if (p.id !== undefined && !ID.test(p.id)) return fail(400, 'Bad id');
    if (p.owner !== undefined && !OWNER.test(p.owner)) return fail(400, 'Bad owner');
    if (p.member !== undefined && !OWNER.test(p.member)) return fail(400, 'Bad person');
    if (p.at !== undefined && !AT.test(p.at)) return fail(400, 'Bad version');
    if (p.invite !== undefined && !HASH.test(p.invite)) return fail(400, 'Bad invite');
    if (p.kind !== undefined && !Object.hasOwn(KINDS, p.kind)) return fail(400, 'Bad kind');
    if (p.token !== undefined && !TOKEN.test(p.token)) return fail(400, 'Bad link');
    if (p.blob !== undefined && !BLOB_ID.test(p.blob)) return fail(400, 'Bad picture');
    try {
      switch (route) {
        // ----- public reads -----
        case 'GET /api/homes': {
          const [items, t, sv] = await Promise.all([queryAll({ IndexName: 'GSI1', KeyConditionExpression: 'GSI1PK = :p', ExpressionAttributeValues: { ':p': 'PUBLISHED' }, ScanIndexForward: false }), totals('home'), saveTotals('home')]);
          return json(200, { homes: items.map(i => ({ owner: i.owner, id: i.id, ownerName: i.ownerName, house: !!i.house, summary: i.summary, rating: t.get(`${i.owner}#${i.id}`) || null, saves: sv.get(`${i.owner}#${i.id}`) || 0 })) });
        }
        case 'GET /api/homes/{owner}/{id}': {
          const r = await db.send(new GetCommand({ TableName: table, Key: { PK: `USER#${p.owner}`, SK: `HOME#${p.id}` } }));
          return r.Item ? json(200, { doc: r.Item.doc, ownerName: r.Item.ownerName, house: !!r.Item.house }) : fail(404, 'Not published');
        }
        case 'GET /api/pieces': {
          const [items, t, sv] = await Promise.all([queryAll({ IndexName: 'GSI1', KeyConditionExpression: 'GSI1PK = :p', ExpressionAttributeValues: { ':p': 'PIECES' }, ScanIndexForward: false }), totals('piece'), saveTotals('piece')]);
          return json(200, { pieces: items.map(i => ({ owner: i.owner, id: i.id, ownerName: i.ownerName, house: !!i.house, summary: i.summary, updatedAt: i.updatedAt, rating: t.get(`${i.owner}#${i.id}`) || null, saves: sv.get(`${i.owner}#${i.id}`) || 0 })) });
        }
        case 'GET /api/pieces/{owner}/{id}': {
          const [it, pics] = await Promise.all([get(pieceKey(p.owner, p.id)), get(picsKey(p.owner, p.id))]);
          return it ? json(200, { doc: it.doc, ownerName: it.ownerName, house: !!it.house, pictures: picsOf(pics) }) : fail(404, 'Not published');
        }
        case 'GET /api/shops':                    // the list the search index is made from too (catalogue.mjs)
          return json(200, { shops: await listShops(queryAll, builtinShops) });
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
        // ----- makers: the services they can offer, and the ones an admin has checked -----
        case 'GET /api/services': return json(200, { services: await services() });
        case 'GET /api/makers': {
          const items = await queryAll({ IndexName: 'GSI1', KeyConditionExpression: 'GSI1PK = :p', ExpressionAttributeValues: { ':p': 'MAKERS' } }, 2000);
          return json(200, { makers: items.filter(listed).map(m => ({ id: m.id, profile: m.pub, checkedAt: m.checkedAt || 0 })) });
        }
        case 'GET /api/makers/{id}': {
          const m = await get(makerKey(p.id));
          return m && listed(m) ? json(200, { id: m.id, profile: m.pub, checkedAt: m.checkedAt || 0 }) : fail(404, 'This maker isn’t listed');
        }
      }
      // ----- everything else needs a signed-in person -----
      if (!u) return fail(401, 'Sign in first');
      switch (route) {
        case 'PUT /api/homes/{id}': {
          const b = readBody(ev), doc = b && docString(b.home);
          const summary = b && b.summary && typeof b.summary === 'object' && !Array.isArray(b.summary) && Buffer.byteLength(JSON.stringify(b.summary)) <= MAX_SUMMARY ? b.summary : null;
          if (!doc || !summary) return fail(400, 'The home is missing or too big');
          const house = b.asKobo === true;
          if (house && !u.admin) return fail(403, 'Only Kobo’s admins publish as Kobo');
          await db.send(new PutCommand({ TableName: table, Item: {
            PK: `USER#${u.sub}`, SK: `HOME#${p.id}`, GSI1PK: 'PUBLISHED', GSI1SK: `${time()}#${u.sub}#${p.id}`,
            owner: u.sub, id: p.id, ownerName: house ? HOUSE : u.name, house, summary: { ...summary, id: p.id }, doc, updatedAt: now() } }));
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
          const pics = picsOf(await get(picsKey(p.owner, p.id)));
          await del(pieceKey(p.owner, p.id));
          if (pics.length) {                       // its pictures go with it (CloudFront's copies expire within a day)
            await del(picsKey(p.owner, p.id));
            if (store) for (const x of pics) await dropObject(`_blob/${x.id}`);
          }
          return json(200, { ok: true });
        }
        // ----- a piece's pictures: its maker adds them (any admin, on Kobo's own), each checked before anyone sees it -----
        case 'POST /api/pieces/{owner}/{id}/pictures': {
          const b = readBody(ev), blob = b && b.blob;
          if (typeof blob !== 'string' || !BLOB_ID.test(blob)) return fail(400, 'Bad picture');
          const piece = await get(pieceKey(p.owner, p.id));
          if (!piece) return fail(404, 'Not published');
          if (p.owner !== u.sub && !(piece.house && u.admin)) return fail(403, 'Only its maker adds pictures to this piece');
          if (!moderate || !store) return fail(503, 'Adding pictures isn’t switched on here');
          const full = `A piece has at most ${MAX_PIECE_PICTURES} pictures: remove one first`;
          if (picsOf(await get(picsKey(p.owner, p.id))).length >= MAX_PIECE_PICTURES) return fail(409, full);
          if (!u.admin && !(await countDay(u.sub, 'PICDAY#', PICTURE_DAY))) return fail(429, `That’s today’s ${PICTURE_DAY} pictures; try again tomorrow`);
          const pending = `_pending/${blob}`;
          let seen;
          try { seen = await moderate(pending); } catch (e) {
            await dropObject(pending);
            if (e && /InvalidS3Object|NoSuchKey|InvalidImageFormat|ImageTooLarge/.test(e.name || '')) return fail(400, 'Kobo couldn’t read that picture. Try a JPEG photo');
            throw e;
          }
          const v = pictureVerdict(seen);
          // what the check saw, never the picture or whose it is
          console.log('picture check', JSON.stringify({ ok: v.ok, why: v.why, labels: seen.labels.map(l => `${l.top}/${l.name} ${Math.round(l.confidence)}`), faces: seen.faces.length }));
          if (!v.ok) {                              // what was seen, and what to do: the maker reads it beside the picture
            await dropObject(pending);
            const r = refusalFor(v.why);
            return json(422, { error: `${r.headline} ${r.tip}`, refused: true, ...r });
          }
          await store.copy(pending, `_blob/${blob}`);
          await dropObject(pending);
          const r = await changePics(p.owner, p.id, (pics) => pics.some(x => x.id === blob) ? pics
            : pics.length >= MAX_PIECE_PICTURES ? false : [...pics, { id: blob, at: now() }]);
          if (!r.changed) { await dropObject(`_blob/${blob}`); return fail(409, full); }
          return json(200, { pictures: r.pictures });
        }
        case 'DELETE /api/pieces/{owner}/{id}/pictures/{blob}': {
          if (p.owner !== u.sub && !u.admin) return fail(403, 'Only its maker removes pictures from this piece');
          if (!store) return fail(503, 'Removing pictures isn’t switched on here');
          const r = await changePics(p.owner, p.id, (pics) => pics.some(x => x.id === p.blob) ? pics.filter(x => x.id !== p.blob) : false);
          if (r.changed) await dropObject(`_blob/${p.blob}`);
          return json(200, { pictures: r.pictures });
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
          if (!(await get({ PK: `USER#${u.sub}`, SK: 'SAVESYNC' }))) { await syncSaves(u.sub); await put({ PK: `USER#${u.sub}`, SK: 'SAVESYNC', at: now() }); }   // lists from before saves were counted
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
          await syncSaves(u.sub);
          return json(200, { ok: true, token: (prev && prev.token) || null });
        }
        case 'DELETE /api/me/lists/{id}': {
          const it = await get(listKey(u.sub, p.id));
          if (it && it.token) await del(linkKey(it.token));
          await del(listKey(u.sub, p.id));
          await syncSaves(u.sub);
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
          // the search index catches up on its own (search.mjs); if it can't be told, the daily run does
          if (reindex) await Promise.resolve().then(reindex).catch((e) => console.log(JSON.stringify({ reindex: { error: String((e && e.name) || 'Error').slice(0, 60) } })));
          return json(200, { ok: true });
        }
        case 'PUT /api/settings/{id}': {
          if (!SETTINGS.has(p.id)) return fail(404, 'No such setting');
          if (!u.admin) return fail(403, 'Only Kobo’s admins can change its settings');
          const b = readBody(ev);
          let doc = b && docString(b.doc);
          if (!doc) return fail(400, 'The settings are missing or too big');
          if (p.id === 'services') {             // makers' services: checked here, and none of them can go, only be retired
            const next = cleanServices(b.doc);
            if (!next) return fail(400, 'Each service needs a short id (letters, numbers and dashes) and a name');
            const gone = (await services()).find(c => !next.some(n => n.id === c.id));
            if (gone) return fail(400, `Retire ${gone.name} instead of removing it: makers may offer it`);
            doc = JSON.stringify({ services: next });
          }
          await put({ PK: `SETTING#${p.id}`, SK: 'SETTING', doc, editedBy: u.sub, updatedAt: now() });
          return json(200, { ok: true });
        }
        // ----- your maker's profile: applying, changing it, taking it off -----
        case 'GET /api/me/maker': {
          let m = await get(makerKey(u.sub));
          if (!m) {                              // the code exists before they apply, so it can be on their links when an admin looks
            m = { ...makerKey(u.sub), id: u.sub, code: newCode(), createdAt: now(), svc: {}, rev: 0, account: u.name, email: u.email };
            try { await put(m, { ConditionExpression: 'attribute_not_exists(PK)' }); } catch (e) { if (!refused(e)) throw e; m = await get(makerKey(u.sub)); }
          }
          return json(200, { maker: ownView(m), services: await services() });
        }
        case 'PUT /api/me/maker': {
          const b = readBody(ev) || {}, prev = await get(makerKey(u.sub)), list = await services();
          const had = prev ? Object.keys(prev.svc || {}).filter(k => prev.svc[k].s === 'approved') : [];     // a retired service stays theirs
          const { doc, missing } = cleanMaker(b.doc, new Set([...list.filter(s => !s.retired).map(s => s.id), ...had]));
          const submit = b.submit === true;
          if (submit && missing.length) return fail(400, missing[0]);
          const m = { ...(prev || { ...makerKey(u.sub), id: u.sub, code: newCode(), createdAt: now(), svc: {} }), doc: JSON.stringify(doc), account: u.name,
            email: u.email || (prev && prev.email) || '', updatedAt: now() };
          if (m.pub) {                           // a service they stop offering leaves the Makers page at once; with none left, so do they
            const pub = parse(m.pub) || {}, keep = (pub.services || []).filter(s => doc.services.includes(s));
            if (keep.length) m.pub = JSON.stringify({ ...pub, services: keep }); else delete m.pub;
          }
          const first = submit && !m.queued;
          if (submit) { m.queued = true; m.submittedAt = now(); }
          try { await storeMaker(m, prev ? prev.rev || 0 : undefined); }
          catch (e) { if (refused(e)) return fail(409, 'Your profile changed meanwhile. Open it again.'); throw e; }
          if (first) {
            if (!(await get(queueKey(u.sub)))) await put({ ...queueKey(u.sub), id: u.sub, at: m.submittedAt, why: prev && prev.pub ? 'changed' : 'new' });
            const names = await serviceNames();
            await send(m.email, 'We got your application', ['Hello,', '',
              `Thanks for applying to list ${doc.name} on Kobo’s Makers page, for ${nameList(doc.services, names)}.`, '',
              'An admin will check it and email you here. Before they do, put this code on one of the links you gave: on your website, or in your Instagram or Etsy bio.', '',
              `    ${m.code}`, '', 'It’s how we know the links are yours. You can take it off once you’re listed.', '',
              `Change your application at any time: ${link('makers')}`]);
            await tellAdmins(`Maker to check: ${doc.name}`, [`${doc.name} (${doc.city}) ${prev && prev.pub ? 'changed their profile' : 'applied'}, for ${nameList(doc.services, names)}.`]);
          }
          return json(200, { maker: ownView(m) });
        }
        case 'DELETE /api/me/maker': {
          for (const r of await reportsOf(u.sub)) await del({ PK: r.PK, SK: r.SK });
          await del(queueKey(u.sub)); await del(makerKey(u.sub));
          return json(200, { ok: true });
        }
        // ----- reporting a listed maker: one report each; enough of them hide the profile until an admin looks -----
        case 'POST /api/makers/{id}/report': {
          if (p.id === u.sub) return fail(403, 'You can’t report your own profile');
          const m = await get(makerKey(p.id));
          if (!m || !listed(m)) return fail(404, 'This maker isn’t listed');
          const b = readBody(ev) || {};
          try { await put({ PK: `MAKER#${p.id}`, SK: `REPORT#${u.sub}`, by: u.sub, byName: u.name, kind: REPORT_KINDS.has(b.kind) ? b.kind : 'other', text: para(b.text, MAX_REPORT), at: now() }, { ConditionExpression: 'attribute_not_exists(PK)' }); }
          catch (e) { if (refused(e)) return fail(409, 'You’ve reported this profile already. An admin will look at it.'); throw e; }
          const n = (await reportsOf(p.id)).length;
          if (n >= REPORTS_TO_HIDE) {
            let hid = false;
            const after = await changeMaker(p.id, (x) => { hid = !x.hidden; if (hid) { x.hidden = 'reports'; x.queued = true; } });
            if (after && hid) {
              await put({ ...queueKey(p.id), id: p.id, at: now(), why: 'reports' });
              const name = (parse(after.pub || after.doc) || {}).name || 'A maker';
              await send(after.email, 'Your Kobo profile is hidden for now', ['Hello,', '',
                `People reported ${name}, so it’s hidden from Kobo’s Makers page while an admin looks at it. We’ll email you when they have.`, '',
                `Your profile: ${link('makers')}`]);
              await tellAdmins(`Reported ${n} times: ${name}`, [`${name} was reported ${n} times, so it’s hidden from the Makers page until you check it.`]);
            }
          }
          return json(200, { ok: true });
        }
        // ----- admins: makers waiting for a check, and checking one -----
        case 'GET /api/admin/makers': {
          if (!u.admin) return fail(403, 'Only Kobo’s admins check makers');
          const queue = await under('MAKERQ', 'MAKER#', 500);
          const waiting = (await Promise.all(queue.map(async (q) => { const m = await get(makerKey(q.id)); return m && m.doc ? { ...adminView(m, await reportsOf(q.id)), why: q.why, at: q.at } : null; }))).filter(Boolean);
          const all = await queryAll({ IndexName: 'GSI1', KeyConditionExpression: 'GSI1PK = :p', ExpressionAttributeValues: { ':p': 'MAKERS' } }, 2000);
          const due = all.filter(m => !m.queued && now() - (m.checkedAt || 0) > RECHECK_DAYS * DAY).map(m => ({ ...adminView(m, []), why: 'recheck', at: m.checkedAt || 0 }));
          return json(200, { makers: [...waiting.sort((a, b) => a.at - b.at), ...due], listed: all.length });
        }
        case 'PUT /api/admin/makers/{id}': {
          if (!u.admin) return fail(403, 'Only Kobo’s admins check makers');
          const b = readBody(ev) || {}, m = await get(makerKey(p.id));
          if (!m || !m.doc) return fail(404, 'No such maker');
          // a check is of the profile as the admin saw it; hiding one isn't, so it needs no revision (from the maker's own page)
          if (b.action !== 'hide' && b.rev !== (m.rev || 0)) return fail(409, 'This profile changed while you were checking it. Open it again.');
          const doc = parse(m.doc) || {}, name = doc.name || 'Your profile', note = para(b.note, MAX_NOTE), names = await serviceNames();
          if (b.action === 'hide') {             // taken off the Makers page by an admin, until a check says otherwise
            Object.assign(m, { hidden: 'admin', queued: false, note, reviewedAt: now(), reviewedBy: u.sub });
            try { await storeMaker(m, m.rev || 0); } catch (e) { if (refused(e)) return fail(409, 'This profile changed while you were checking it. Open it again.'); throw e; }
            await put({ ...queueKey(p.id), id: p.id, at: now(), why: 'hidden' });    // stays in Admin's list, under Hidden, until a check lists it again
            await send(m.email, 'Your Kobo profile is hidden', ['Hello,', '', `An admin has hidden ${name} from Kobo’s Makers page.`, ...(note ? ['', note] : []), '',
              'Reply to this email if you think it’s a mistake.']);
            return json(200, { ok: true, status: makerStatus(m) });
          }
          const asked = Array.isArray(doc.services) ? doc.services : [], d = b.decisions || {}, why = b.reasons || {};
          if (!asked.length || asked.some(s => d[s] !== 'approved' && d[s] !== 'rejected')) return fail(400, 'Approve or turn down every service');
          const yes = asked.filter(s => d[s] === 'approved'), no = asked.filter(s => d[s] === 'rejected');
          if (no.some(s => !Object.hasOwn(MAKER_REASONS, why[s]))) return fail(400, 'Give a reason for every service you turn down');
          if (no.some(s => why[s] === 'other') && !note) return fail(400, 'Write a note to go with “Something else”');
          const checks = Object.fromEntries(MAKER_CHECKS.map(k => [k, !!(b.checks && b.checks[k] === true)]));
          if (yes.length && !MAKER_CHECKS.every(k => checks[k])) return fail(400, 'Tick the four checks before approving a service');
          m.svc = Object.fromEntries([...yes.map(s => [s, { s: 'approved', at: now() }]), ...no.map(s => [s, { s: 'rejected', reason: why[s], at: now() }])]);
          if (yes.length) { m.pub = JSON.stringify({ ...doc, services: yes }); m.checkedAt = now(); } else delete m.pub;
          delete m.hidden;
          Object.assign(m, { queued: false, reviewedAt: now(), reviewedBy: u.sub, checks, note });
          try { await storeMaker(m, b.rev); } catch (e) { if (refused(e)) return fail(409, 'This profile changed while you were checking it. Open it again.'); throw e; }
          await del(queueKey(p.id));
          for (const r of await reportsOf(p.id)) await del({ PK: r.PK, SK: r.SK });           // looked at
          await send(m.email, yes.length ? 'You’re on Kobo’s Makers page' : 'Your Kobo profile isn’t listed yet', ['Hello,', '',
            ...(yes.length ? [`An admin checked ${name}. These services are on Kobo’s Makers page now, marked “Checked by Kobo”:`, ...yes.map(s => `  - ${names.get(s) || s}`), '']
              : [`An admin checked ${name}, and it isn’t listed yet.`, '']),
            ...(no.length ? [yes.length ? 'These aren’t listed yet:' : 'What stopped it:', ...no.map(s => `  - ${names.get(s) || s}: ${MAKER_REASONS[why[s]]}`), ''] : []),
            ...(note ? ['A note from the admin:', note, ''] : []),
            ...(yes.length ? [`Your profile: ${link('maker=' + m.id)}`] : []),
            `Change your profile or apply again: ${link('makers')}`]);
          return json(200, { ok: true, status: makerStatus(m) });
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
        // ----- Describe it: one round with DeepSeek, counted (design.mjs); the app applies and checks what comes back -----
        case 'POST /api/me/design': {
          if (!llm) return fail(503, 'Describing a piece isn’t switched on here');
          const b = readBody(ev), text = b && typeof b.text === 'string' ? b.text.trim() : '';
          if (!text || text.length > 600) return fail(400, 'Write what you want in 1 to 600 characters');
          const spec = b.spec && typeof b.spec === 'object' && !Array.isArray(b.spec) && Buffer.byteLength(JSON.stringify(b.spec)) <= MAX_DESIGN ? b.spec : null;
          if (!spec) return fail(400, 'The piece’s design is missing or too big');
          const errors = (Array.isArray(b.errors) ? b.errors : []).filter(e => typeof e === 'string').slice(0, 2);
          const boards = (Array.isArray(b.boards) ? b.boards : []).filter(x => x && typeof x === 'object' && !Array.isArray(x)).slice(0, 40);
          const images = b.images === undefined ? [] : b.images;
          if (!Array.isArray(images) || images.length > DESIGN_PICTURES || images.some(x => typeof x !== 'string' || x.length > MAX_PICTURE || !PICTURE_URL.test(x)))
            return fail(400, `Add up to ${DESIGN_PICTURES} pictures, each a JPEG, PNG or WebP under 500 KB`);
          // the answers to what the model asked first: they go with the same words and ask id, so they cost nothing (fixRound)
          const answers = b.answers === undefined ? [] : b.answers;
          if (!Array.isArray(answers) || answers.length > 3 || answers.some(a => !a || typeof a.ask !== 'string' || a.ask.length > 200
            || typeof a.answer !== 'string' || !a.answer.trim() || a.answer.length > 120)) return fail(400, 'Answer up to 3 questions, each in up to 120 characters');
          // the space it must fit (each size 5 cm to 20 m), and what Ask Kobo's chat says to make (its message's ask id keeps it free)
          if (b.space !== undefined && !readSpace(b.space)) return fail(400, 'The space’s sizes must be numbers of metres');
          if (b.brief !== undefined && (typeof b.brief !== 'string' || !b.brief.trim() || b.brief.length > 160)) return fail(400, 'Say what to make in up to 160 characters');
          // a credit from their wallet and one of the day's, unless this is a fix round of a Send that already took one (admins: none)
          const h = sha(text), paid = await takeCredit(u, b, h, 'design');
          if (paid.out) return paid.out;
          const { ask, from } = paid;
          // the credit goes back when the answer never comes or can't be read (a failed refund is logged, never shown over the error)
          const giveBack = async () => { if (from) try { await refundCredit(u.sub, from, ask); } catch (e) { console.error('refund', e && e.message); } };
          const t0 = Date.now();
          let out;
          const mode = b.mode === 'new' ? 'new' : 'change', shown = await nameShown(llm, { text, images, mode, named: b.named });
          const looked = images.length && mode === 'new'; if (looked) b.named = shown.named;                      // kept with the round (keepChat)
          try { out = await llm(designPrompt({ text, spec, boards, errors, images, answers, named: shown.named, fit: readFit(b.fit), mode,
            space: readSpace(b.space), brief: typeof b.brief === 'string' ? b.brief.trim() : '', columns: b.columns === true }));
            if (out && out.tokens && shown.tokens) for (const k of Object.keys(out.tokens)) out.tokens[k] += shown.tokens[k] || 0;
          } catch (e) {
            await giveBack();
            await keepChat(u, { what: 'design', ms: Date.now() - t0, body: b, error: e && e.timeout ? 'timeout' : 'failed' });
            if (e && e.timeout) return fail(504, 'That took too long; try again');
            console.error('design', e && e.message);                  // never what the person wrote
            return fail(502, 'Couldn’t draft it just now; try again');
          }
          // the model is never named to people: its id goes to the log (with how long it took, never the text), not to the app
          let r;
          try { r = readDesign(out && out.text); } catch (e) {
            await giveBack(); await keepChat(u, { what: 'design', ms: Date.now() - t0, body: b, out, error: 'unreadable' });
            return fail(502, 'Couldn’t read the answer; try again');
          }
          const ms = Date.now() - t0;
          const chat = await keepChat(u, { what: 'design', ms, body: b, out, error: images.length && r.seen === 0 ? 'pictures not seen' : '' });
          console.log(JSON.stringify({ design: { model: out && out.model, ms, dropped: r.dropped, fix: !!ask && !from, pictures: images.length, named: shown.named ? Object.keys(shown.named).join() : '', seen: r.seen, askFirst: r.askFirst } }));
          // pictures sent and none seen: whatever came back was drawn from the words alone, so it isn't charged and isn't shown
          if (images.length && r.seen === 0) {
            await giveBack();
            return json(422, { error: 'The AI service couldn’t see your pictures. Write their sizes in words, or send it again without them', credits: u.admin ? null : credits(walletNow(await get(walletKey(u.sub)))) });
          }
          return json(200, { ...r, ...(looked ? { named: shown.named } : {}), ms, ask, chat, credits: u.admin ? null : credits(walletNow(await get(walletKey(u.sub)))) });
        }
        // ----- Ask Kobo: one round with the model, counted (ask.mjs); the app runs the action it picks and sends the results back -----
        case 'POST /api/me/ask': {
          if (!llm) return fail(503, 'Asking Kobo isn’t switched on here');
          const b = readBody(ev), text = b && typeof b.text === 'string' ? b.text.trim() : '';
          if (!text || text.length > 600) return fail(400, 'Write what you want to know in 1 to 600 characters');
          const plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
          const facts = plain(b.facts) && Buffer.byteLength(JSON.stringify(b.facts)) <= MAX_FACTS ? b.facts : null;
          if (!facts) return fail(400, 'The home’s measurements are missing or too big');
          const history = b.history === undefined ? [] : b.history;
          if (!Array.isArray(history) || history.length > ASK_HISTORY || history.some(x => !plain(x) || typeof x.q !== 'string' || typeof x.a !== 'string'))
            return fail(400, `Send at most the chat’s last ${ASK_HISTORY} exchanges`);
          const results = b.results === undefined ? [] : b.results;
          if (!Array.isArray(results) || results.some(x => !plain(x)) || Buffer.byteLength(JSON.stringify(results)) > MAX_RESULTS) return fail(400, 'What Kobo worked out is too big');
          const answers = b.answers === undefined ? [] : b.answers;
          if (!Array.isArray(answers) || answers.length > 3 || answers.some(a => !a || typeof a.ask !== 'string' || a.ask.length > 200
            || typeof a.answer !== 'string' || !a.answer.trim() || a.answer.length > 120)) return fail(400, 'Answer up to 3 questions, each in up to 120 characters');
          const paid = await takeCredit(u, b, sha(text), 'ask');
          if (paid.out) return paid.out;
          const { ask, from } = paid;
          const giveBack = async () => { if (from) try { await refundCredit(u.sub, from, ask, 'ask'); } catch (e) { console.error('refund', e && e.message); } };
          const t0 = Date.now();
          let out;
          try { out = await llm(askPrompt({ text, facts, history, results, answers }), { maxTokens: ASK_TOKENS }); } catch (e) {
            await giveBack();
            await keepChat(u, { what: 'ask', ms: Date.now() - t0, body: b, error: e && e.timeout ? 'timeout' : 'failed' });
            if (e && e.timeout) return fail(504, 'That took too long; try again');
            console.error('ask', e && e.message);                     // never what the person wrote or their home
            return fail(502, 'Couldn’t answer just now; try again');
          }
          let r;
          try { r = readAsk(out && out.text); } catch (e) { r = null; }
          const ms = Date.now() - t0, lost = !r || (!r.do && !r.say && !r.askFirst);
          const chat = await keepChat(u, { what: 'ask', ms, body: b, out, error: lost ? 'unreadable' : '' });
          if (lost) { await giveBack(); return fail(502, 'Couldn’t read the answer; try again'); }
          // the model's id, how long it took, the action's kind and what was dropped: never the words, the home or the reply
          console.log(JSON.stringify({ ask: { model: out && out.model, ms, act: r.do ? r.do.act : r.askFirst ? 'ask-first' : 'reply', dropped: r.dropped, fix: !!ask && !from, round: results.length } }));
          return json(200, { ...r, ms, ask, chat, credits: u.admin ? null : credits(walletNow(await get(walletKey(u.sub)))) });
        }
        // ----- what a kept message came to: the reply and the piece they were shown, and a picture Kobo drew of it (chats.mjs), once -----
        case 'POST /api/me/chats/{id}': {
          const id = chatId(p.id), link = id && await get(chatKey(u.sub, id));
          if (!live(link)) return fail(404, 'No such message');
          const row = madeRow({ chat: id, at: link.at, body: readBody(ev) });
          if (!row) return fail(400, 'That isn’t what a message comes to');
          try { await put(row, { ConditionExpression: 'attribute_not_exists(PK)' }); } catch (e) { if (!refused(e)) throw e; }
          return json(200, { ok: true });
        }
        case 'GET /api/chats': {
          if (!u.admin) return fail(403, 'Only Kobo’s admins read what people ask it');
          const q = ev.queryStringParameters || {};
          return json(200, await chatPage({ now: now(), before: typeof q.before === 'string' ? q.before : '', page: (input) => db.send(new QueryCommand({ TableName: table, ...input })) }));
        }
        // ----- the AI wallet: what's left this month, and the last moves -----
        case 'GET /api/me/wallet': {
          if (u.admin) return json(200, { unlimited: true, history: [] });
          const w = walletNow(await get(walletKey(u.sub)));
          const rows = await queryAll({ KeyConditionExpression: 'PK = :p AND begins_with(SK, :s)', ExpressionAttributeValues: { ':p': `USER#${u.sub}`, ':s': 'LEDGER#' }, ScanIndexForward: false, Limit: 30 }, 30);
          return json(200, { ...credits(w), history: rows.filter(live).map(x => ({ at: x.at, kind: x.kind, n: x.n, what: x.what || '', month: x.month || '' })) });
        }
        case 'POST /api/uploads': {
          const b = readBody(ev);
          if (b && b.purpose === 'picture') {       // a piece's picture: it waits in _pending/, unseen, for its check (pictures.mjs)
            if (b.type !== 'image/jpeg') return fail(400, 'Pictures go up as JPEG photos');
            if (!(b.size > 0 && b.size <= PICTURE_BYTES)) return fail(413, 'That picture is too big');
            const id = randomBytes(16).toString('hex');
            return json(200, { id, ...(await presign({ key: `_pending/${id}`, type: b.type, max: PICTURE_BYTES })) });
          }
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

/* Every route the API answers: the stack adds them to the HTTP API (signed-in ones behind Cognito), and the dev server matches them.
   A fourth field names another function that answers it (search: search.mjs, only on the `search` switch). */
export const ROUTES = [
  ['GET', '/api/homes'], ['GET', '/api/homes/{owner}/{id}'], ['GET', '/api/shops'], ['GET', '/api/settings/{id}'], ['GET', '/api/search', false, 'search'],
  ['GET', '/api/pieces'], ['GET', '/api/pieces/{owner}/{id}'],
  ['PUT', '/api/homes/{id}', true], ['DELETE', '/api/homes/{owner}/{id}', true],
  ['PUT', '/api/pieces/{id}', true], ['DELETE', '/api/pieces/{owner}/{id}', true],
  ['POST', '/api/pieces/{owner}/{id}/pictures', true], ['DELETE', '/api/pieces/{owner}/{id}/pictures/{blob}', true],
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
  ['GET', '/api/services'], ['GET', '/api/makers'], ['GET', '/api/makers/{id}'],
  ['GET', '/api/me/maker', true], ['PUT', '/api/me/maker', true], ['DELETE', '/api/me/maker', true], ['POST', '/api/makers/{id}/report', true],
  ['GET', '/api/admin/makers', true], ['PUT', '/api/admin/makers/{id}', true],
  ['POST', '/api/me/design', true], ['POST', '/api/me/ask', true], ['GET', '/api/me/wallet', true],
  ['POST', '/api/me/chats/{id}', true], ['GET', '/api/chats', true],
];

/* In Lambda: the real clients, configured from the environment. Email goes through SES when the stack set MAIL_FROM (infra/README.md,
   "Email"); its client is the Lambda runtime's own copy of the SDK, loaded on the first email (the bundle leaves it out). */
let real = null, sesv2 = null, designKey = null, rekognition = null, lambdaApi = null;
/* The search index's run (search.mjs, IndexFn, which the stack names in INDEX_FN when search is on), started and not waited for:
   Lambda queues the event and answers at once. Its client is the runtime's copy, like SES's, loaded on the first shop saved. The
   SDK sets no time limit, so this sets one, short: the shop is already saved, and the daily run catches up. */
const reindex = async () => {
  if (!lambdaApi) { const sdk = await import('@aws-sdk/client-lambda'); lambdaApi = { client: new sdk.LambdaClient({}), Invoke: sdk.InvokeCommand }; }
  await lambdaApi.client.send(new lambdaApi.Invoke({ FunctionName: process.env.INDEX_FN, InvocationType: 'Event', Payload: new TextEncoder().encode('{"source":"shop"}') }),
    { abortSignal: AbortSignal.timeout(3000) });
};
// Describe it's DeepSeek key, read once from Parameter Store (a SecureString the stack names; infra/README.md, "Describe it")
const ssmKey = async () => {
  if (!designKey) {
    const sdk = await import('@aws-sdk/client-ssm');
    designKey = (await new sdk.SSMClient({}).send(new sdk.GetParameterCommand({ Name: process.env.DESIGN_KEY_PARAM, WithDecryption: true }))).Parameter.Value;
  }
  return designKey;
};
const sendMail = async ({ to, subject, text }) => {
  if (!sesv2) { const sdk = await import('@aws-sdk/client-sesv2'); sesv2 = { client: new sdk.SESv2Client({}), Send: sdk.SendEmailCommand }; }
  await sesv2.client.send(new sesv2.Send({ FromEmailAddress: process.env.MAIL_FROM, Destination: { ToAddresses: [to] },
    Content: { Simple: { Subject: { Data: subject, Charset: 'UTF-8' }, Body: { Text: { Data: text, Charset: 'UTF-8' } } } } }));
};
/* A piece's picture where it waits for its check (pictures.mjs): Rekognition reads it from the bucket with the Lambda's own
   permissions, in the stack's region. Its client is the runtime's copy, like SES's, loaded on the first picture. MinConfidence 30:
   pictureVerdict sees everything from 30%, and decides. */
const moderate = async (key) => {
  if (!rekognition) { const sdk = await import('@aws-sdk/client-rekognition'); rekognition = { client: new sdk.RekognitionClient({}), Labels: sdk.DetectModerationLabelsCommand, Faces: sdk.DetectFacesCommand }; }
  const Image = { S3Object: { Bucket: process.env.BUCKET, Name: key } };
  const [labels, faces] = await Promise.all([rekognition.client.send(new rekognition.Labels({ Image, MinConfidence: 30 })), rekognition.client.send(new rekognition.Faces({ Image }))]);
  return readCheck(labels, faces);
};
export const handler = async (ev) => {
  if (!real) {
    const s3 = new S3Client({}), Bucket = process.env.BUCKET;
    real = makeHandler({
      moderate,
      store: {
        copy: (from, to) => s3.send(new CopyObjectCommand({ Bucket, CopySource: `${Bucket}/${from}`, Key: to })),
        del: (key) => s3.send(new DeleteObjectCommand({ Bucket, Key: key })),
      },
      mail: process.env.MAIL_FROM ? sendMail : null, adminEmail: process.env.ADMIN_EMAIL || '', site: process.env.SITE_URL || '',
      llm: process.env.DESIGN_KEY_PARAM ? chatLlm({ key: ssmKey, model: process.env.DESIGN_MODEL || 'deepseek-flash' }) : null,
      reindex: process.env.INDEX_FN ? reindex : null,
      db: DynamoDBDocumentClient.from(new DynamoDBClient({})),
      table: process.env.TABLE,
      presign: ({ key, type, max = MAX_UPLOAD }) => createPresignedPost(s3, {
        Bucket, Key: key, Expires: 300, Fields: { 'Content-Type': type },
        Conditions: [['content-length-range', 1, max], ['eq', '$Content-Type', type]],
      }),
    });
  }
  return real(ev);
};
