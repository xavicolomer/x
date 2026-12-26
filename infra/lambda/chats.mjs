/* What people ask Kobo's AI, what it answered and what came of it (Ask Kobo and Describe it), kept so what it gets wrong can be found
   and put right (the owner, 26 December 2026: "you should be able [to read] the conversations in the server with any user to improve the
   engine", "why 90 days, we need that data", "we need to see the results, so chat and what it was generated").
   A message has a random id (chat), its rounds with the model and what Kobo made of them, in the API's table:
     CHAT#<yyyy-mm>   <dd>#<chat>#<ms since it started>   a round: what (ask or design), round, text, sent, got, error, model, ms, tokens, peak
     CHAT#<yyyy-mm>   <dd>#<chat>#made                    what they were shown: say, name, design, checks, picture (one Kobo drew)
     USER#<sub>       CHAT#<chat>                         whose it is and when, for LINK_DAYS; GSI1 = CHATWHO#<yyyy-mm> / <chat>
     USER#<sub>       NOCHATS                             they asked for theirs not to be kept
   The chats stay. Only the link names the account, and it deletes itself after LINK_DAYS: nothing else in a chat's rows says whose it was,
   so they hold the day, never the time, and never the wallet's ask id (the credits' history keeps both for 13 months). What people write
   can still say who they are. Never kept: their pictures (only how many), a name or an email. Kobo's admins read them (GET /api/chats,
   Admin's Chats) and so does tools/chats.mjs. src/privacy.html ("Asking Kobo and describing a piece") says all this: change both together.
   The words never go in the log, in the code or in a test: this repository is public. */
import { createHash, randomBytes } from 'node:crypto';

export const LINK_DAYS = 90, CHAT_FROM = '2026-12';                          // CHAT_FROM: the first month with any
const MAX_PART = 120 * 1024, MAX_PAGE = 60, SHOWN = 20;                      // characters of sent and of got, each; messages a page
const CHAT_ID = /^[0-9a-f]{16}$/, PICTURE = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/, MAX_MADE_PICTURE = 160 * 1024, MAX_MADE = 24 * 1024;
const cut = (s) => (s.length > MAX_PART ? s.slice(0, MAX_PART) : s);
const day = (t) => new Date(t).toISOString().slice(0, 10);
const secs = (ms) => Math.floor(ms / 1000);

export const chatId = (v) => (typeof v === 'string' && CHAT_ID.test(v) ? v : null);
export const newChat = () => randomBytes(8).toString('hex');
export const chatPk = (t) => `CHAT#${day(t).slice(0, 7)}`;
export const chatSk = (t, chat, tail = '') => `${day(t).slice(8)}#${chat}#${tail}`;
export const linkKey = (sub, chat) => ({ PK: `USER#${sub}`, SK: `CHAT#${chat}` });
export const noChats = (sub) => ({ PK: `USER#${sub}`, SK: 'NOCHATS' });
export const chatLink = (sub, chat, at) => ({ ...linkKey(sub, chat), GSI1PK: `CHATWHO#${day(at).slice(0, 7)}`, GSI1SK: chat, sub, chat, at, expiresAt: secs(at + LINK_DAYS * 864e5) });

/* A round as it's kept. at: when its message started (its day is all that stays of it); now: when this answer came; body: the request's,
   already checked by its route; out: llm's answer ({ text, model, tokens }), when one came; error: why there's none, or why it wasn't shown. */
export function chatRow({ chat, at, now, what, ms, body, out, error = '' }) {
  const { text, ask, chat: id, images, boards, ...sent } = body;             // boards: the catalogue's, the same for everyone
  const d = new Date(now), h = d.getUTCHours(), week = d.getUTCDay() > 0 && d.getUTCDay() < 6;
  return {
    PK: chatPk(at), SK: chatSk(at, chat, String(Math.max(0, now - at)).padStart(9, '0')),
    what, ms, text: String(text).trim(), round: Array.isArray(body.results) ? body.results.length : 0,
    pictures: Array.isArray(images) ? images.length : 0,
    sent: cut(JSON.stringify(sent)), got: cut(String((out && out.text) || '')), model: (out && out.model) || '',
    ...(out && out.tokens ? { tokens: out.tokens } : {}), ...(error ? { error } : {}),
    ...(week && ((h >= 1 && h < 4) || (h >= 6 && h < 10)) ? { peak: true } : {}),      // DeepSeek's busy hours: twice the price (chatCost)
  };
}
/* What the app says it showed, as it's kept, or null when it isn't what the app sends. */
export function madeRow({ chat, at, body }) {
  const b = body || {}, plain = (v) => !!v && typeof v === 'object' && !Array.isArray(v), str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const picture = b.picture === undefined ? '' : b.picture;
  if (typeof picture !== 'string' || picture.length > MAX_MADE_PICTURE || (picture && !PICTURE.test(picture))) return null;
  if (b.design !== undefined && !plain(b.design)) return null;
  const row = { say: str(b.say, 4000), name: str(b.name, 120), ...(b.design ? { design: b.design } : {}), checks: (Array.isArray(b.checks) ? b.checks : []).filter(x => typeof x === 'string').slice(0, 12).map(x => x.slice(0, 400)) };
  if (Buffer.byteLength(JSON.stringify(row)) > MAX_MADE) return null;
  return { PK: chatPk(at), SK: chatSk(at, chat, 'made'), ...row, ...(picture ? { picture } : {}) };
}

/* ---------- Reading them (GET /api/chats, tools/chats.mjs) ---------- */
export const personCode = (sub) => createHash('sha256').update(String(sub)).digest('hex').slice(0, 6);
/* Dollars, by DeepSeek's prices per million tokens off peak (its pricing page, 25 December 2026; tests/bench): twice that at 01:00 to
   04:00 and 06:00 to 10:00 UTC, Monday to Friday. */
export const chatCost = (t, peak = false) => (t ? ((t.cached || 0) * 0.003 + ((t.in || 0) - (t.cached || 0)) * 0.15 + (t.out || 0) * 0.6) / 1e6 * (peak ? 2 : 1) : 0);
const read = (s) => { try { const v = JSON.parse(s); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } };
const list = (v) => (Array.isArray(v) ? v : []), words = (v) => list(v).filter(x => typeof x === 'string');
/* The rows as messages, newest first, each with its rounds in order and what was made of it. links: the ones still there, by chat. */
export function chatMessages(rows, links = new Map()) {
  const by = new Map();
  for (const r of [...rows].sort((a, b) => (a.SK < b.SK ? -1 : 1))) {
    const [dd, chat, tail] = r.SK.split('#');
    if (!by.has(chat)) by.set(chat, { chat, day: `${r.PK.slice(5)}-${dd}`, text: '', rounds: [], made: null, ms: 0, tokens: 0, dollars: 0, wrong: false });
    const m = by.get(chat);
    if (tail === 'made') { const { PK, SK, ...made } = r; m.made = made; m.wrong = m.wrong || list(r.checks).length > 0; continue; }
    const got = read(r.got), sent = read(r.sent), results = list(sent.results), unsupported = words(got.unsupported);
    m.text = m.text || r.text; m.ms += r.ms || 0; m.dollars += chatCost(r.tokens, r.peak); m.tokens += r.tokens ? (r.tokens.in || 0) + (r.tokens.out || 0) : 0;
    m.wrong = m.wrong || !!r.error || unsupported.length > 0 || list(sent.errors).length > 0 || results.some(x => x && x.error);
    m.rounds.push({ what: r.what, pictures: r.pictures || 0, error: r.error || '', answers: list(sent.answers), errors: words(sent.errors), results, do: got.do || null, say: typeof got.say === 'string' ? got.say : '',
      name: typeof got.name === 'string' ? got.name : '', patch: list(got.patch), questions: list(got.questions), assumptions: words(got.assumptions), unsupported });
  }
  const out = [...by.values()].map(m => { const l = links.get(m.chat); return { ...m, ...(l ? { at: l.at, who: personCode(l.sub) } : {}) }; });
  return out.sort((a, b) => (a.day === b.day ? (b.at || 0) - (a.at || 0) : a.day < b.day ? 1 : -1));
}
const monthBefore = (m) => { const [y, n] = m.split('-').map(Number); return new Date(Date.UTC(y, n - 2, 1)).toISOString().slice(0, 7); };
/* A page of messages, whole days at a time (SHOWN at least when there are that many, MAX_PAGE at most), going back from before (a row's
   'yyyy-mm|SK', the last page's next). page({ ... }): one DynamoDB query, { Items, LastEvaluatedKey }. */
export async function chatPage({ page, now, before = '' }) {
  const m = /^(20\d\d-(?:0[1-9]|1[0-2]))\|(\d\d#[0-9a-f]{16}#[0-9a-z]{1,12})$/.exec(before);
  let month = m ? m[1] : day(now).slice(0, 7), start = m ? { PK: `CHAT#${month}`, SK: m[2] } : undefined;
  const rows = [], seen = new Set(), links = new Map();
  let next = null, last = null;
  outer: for (; month >= CHAT_FROM; month = monthBefore(month), start = undefined) {
    const mine = rows.length;
    do {
      const r = await page({ KeyConditionExpression: 'PK = :p', ExpressionAttributeValues: { ':p': `CHAT#${month}` }, ScanIndexForward: false, ExclusiveStartKey: start });
      for (const x of r.Items || []) {
        if (start && x.SK >= start.SK) continue;                     // the local stand-in ignores ExclusiveStartKey
        const [dd, chat] = x.SK.split('#'), here = `${month}-${dd}`;
        if (!seen.has(chat) && ((seen.size >= SHOWN && here !== last) || seen.size >= MAX_PAGE)) { const p = rows[rows.length - 1]; next = `${p.PK.slice(5)}|${p.SK}`; break; }
        seen.add(chat); last = here; rows.push(x);
      }
      start = r.LastEvaluatedKey;
    } while (start && !next);
    if (rows.length > mine) {
      let from;
      do {
        const r = await page({ IndexName: 'GSI1', KeyConditionExpression: 'GSI1PK = :p', ExpressionAttributeValues: { ':p': `CHATWHO#${month}` }, ExclusiveStartKey: from });
        for (const l of r.Items || []) if (l.expiresAt * 1000 > now) links.set(l.chat, l);      // DynamoDB deletes some time after it runs out
        from = r.LastEvaluatedKey;
      } while (from);
    }
    if (next) break outer;
  }
  return { chats: chatMessages(rows, links), next };
}
