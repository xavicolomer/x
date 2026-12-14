/* Local development: the built app, the real API handler, an in-memory table (saved to dev/.data.json) and local uploads.
   Sign-in is simulated: the app shows a name prompt instead of Cognito. Usage: npm run dev, then open http://localhost:8080 */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { makeHandler, ROUTES as API_ROUTES } from '../lambda/api.mjs';
import { chatLlm } from '../lambda/design.mjs';
import { BUILTIN_SHOPS, listShops, catalogueItems } from '../lambda/catalogue.mjs';
import { makeSearch, makeIndexer, fakeEmbed, bedrockEmbed, memoryStore, shopQuery, TITAN, SEARCH_DIMS } from '../lambda/search.mjs';
import { FakeDb } from './fake-db.mjs';

const here = dirname(fileURLToPath(import.meta.url));
// KOBO_DIST serves a build made with the same KOBO_DIST (build.mjs); KOBO_DATA keeps its homes in another file than dev/.data.json.
const WEB = join(here, '..', '..', process.env.KOBO_DIST || 'dist', 'web');
const ROUTES = API_ROUTES.map(([method, path, , other]) => ({ key: `${method} ${path}`, other }));

/* Search by meaning here (search.mjs): 'fake' hashes words into vectors on this PC (it knows no meaning, only shared words), 'bedrock'
   asks Amazon's model with your own AWS credentials (KOBO_EMBED_MODEL, KOBO_EMBED_DIMS; a few cents of the account's money at most).
   The index is in memory, made when the server starts and again after a shop is saved; current.json is read at once, not each minute.
   Only 'bedrock' keeps the words' numbers in the data file, to spare the model on a restart. */
export function devSearch({ kind, db, log = () => {} }) {
  const model = kind === 'bedrock' ? process.env.KOBO_EMBED_MODEL || TITAN : 'fake', dims = Number(process.env.KOBO_EMBED_DIMS) || SEARCH_DIMS;
  const embed = kind === 'bedrock' ? bedrockEmbed({ client: new BedrockRuntimeClient({ region: process.env.AWS_REGION || 'eu-west-1' }), model, dims }) : fakeEmbed({ dims });
  const store = memoryStore(), table = 'dev';
  const run = makeIndexer({ store, embed, model, dims, log, items: async () => catalogueItems(await listShops(shopQuery(db, table), BUILTIN_SHOPS)) });
  let running = null, again = false;
  // one run at a time, and a save during one runs it once more after; started, not waited for, as on AWS (ready() waits)
  const reindex = () => {
    if (running) { again = true; return; }
    running = (async () => { do { again = false; await run(); } while (again); })().catch((e) => log({ index: { error: e.name } })).finally(() => { running = null; });
  };
  reindex();
  return { reindex, ready: () => running || Promise.resolve(), search: makeSearch({ store, db: kind === 'bedrock' ? db : null, table, embed, model, dims, log, checkMs: 0 }) };
}

/* Describe it's model here, from your own shell's environment (never a file in the repository): DEEPSEEK_API_KEY asks DeepSeek's
   API as the live site does (DEEPSEEK_MODEL, default deepseek-flash); LLM_BASE_URL with LLM_API_KEY and LLM_MODEL asks any other
   OpenAI-style endpoint, such as a gateway on this PC, with no time limit (LLM_THINKING=on leaves its thinking on). Neither: off. */
export function devLlm(env = process.env) {
  if (env.DEEPSEEK_API_KEY) return chatLlm({ key: env.DEEPSEEK_API_KEY, model: env.DEEPSEEK_MODEL || 'deepseek-flash' });
  if (env.LLM_BASE_URL && env.LLM_MODEL) {
    const thinking = env.LLM_THINKING === 'on';     // thinking spends the answer's budget too: give it room
    return chatLlm({ base: env.LLM_BASE_URL, key: env.LLM_API_KEY || '', model: env.LLM_MODEL, timeoutMs: 0, thinkingOff: !thinking, maxTokens: thinking ? 16000 : 1200 });
  }
  return null;
}

/* A piece's pictures here: every picture passes its check, or, with refuse (KOBO_MODERATE), every one is refused, to try how the
   page says so: 'face' as if there were a person in it, a category of Rekognition's ('Alcohol', 'Swimwear or Underwear', 'Explicit',
   'Violence'…) as if it saw that, anything else as something unnamed. No picture leaves this PC. */
export function devApp({ dataFile = join(here, '.data.json'), blobDir = dataFile ? join(here, '.blobs') : null, llm = null, refuse = '', search = null } = {}) {
  // Uploaded pictures and models: kept in dev/.blobs/ next to the saved homes, so a restart doesn't lose them.
  // With no data file (the browser tests), everything stays in memory.
  const mem = new Map();
  if (blobDir) mkdirSync(blobDir, { recursive: true });
  const blobs = {
    set: (id, b) => { mem.set(id, b); if (blobDir) { writeFileSync(join(blobDir, id), b.data); writeFileSync(join(blobDir, id + '.type'), b.type || 'application/octet-stream'); } },
    get: (id) => {
      if (mem.has(id) || !blobDir || !/^[0-9a-f]{32}$/.test(id) || !existsSync(join(blobDir, id))) return mem.get(id);
      const b = { data: readFileSync(join(blobDir, id)), type: readFileSync(join(blobDir, id + '.type'), 'utf8') };
      mem.set(id, b); return b;
    },
    del: (id) => { mem.delete(id); if (blobDir && /^[0-9a-f]{32}$/.test(id)) for (const f of [id, id + '.type']) rmSync(join(blobDir, f), { force: true }); },
  };
  const pending = new Map();                // pictures waiting for their check (_pending/ on AWS): in memory only
  const pendingId = (key) => (/^_pending\/([0-9a-f]{32})$/.exec(key) || [])[1];
  const blobId = (key) => (/^_blob\/([0-9a-f]{32})$/.exec(key) || [])[1];
  const moderate = async (key) => {
    if (!pending.has(pendingId(key))) throw Object.assign(new Error('not uploaded'), { name: 'InvalidS3ObjectException' });
    if (!refuse) return { labels: [], faces: [] };
    if (refuse === 'face') return { labels: [], faces: [{ confidence: 99.5, area: 0.08 }] };
    const top = refuse === 'refuse' ? 'Refused here' : refuse;
    return { labels: [{ name: top, top, confidence: 99 }], faces: [] };
  };
  const store = {
    copy: async (from, to) => { const b = pending.get(pendingId(from)); if (!b || !blobId(to)) throw new Error('nothing to copy'); blobs.set(blobId(to), b); },
    del: async (key) => { if (pendingId(key)) pending.delete(pendingId(key)); else if (blobId(key)) blobs.del(blobId(key)); },
  };
  const db = new FakeDb(dataFile), searching = search ? devSearch({ kind: search, db, log: (o) => console.log(JSON.stringify(o)) }) : null;
  const api = makeHandler({ db, table: 'dev', llm, moderate, store, reindex: searching && searching.reindex,
    presign: async ({ key, type }) => ({ url: '/dev-upload', fields: { key, 'Content-Type': type } }) });
  const match = (method, path) => {
    for (const r of ROUTES) {
      const [m, pattern] = r.key.split(' ');
      if (m !== method) continue;
      const names = [], re = new RegExp('^' + pattern.replace(/\{(\w+)\}/g, (_, n) => { names.push(n); return '([^/]+)'; }) + '$');
      const hit = path.match(re);
      if (hit) return { routeKey: r.key, other: r.other, pathParameters: Object.fromEntries(names.map((n, i) => [n, decodeURIComponent(hit[i + 1])])) };
    }
    return null;
  };
  // "Bearer dev:<id>:<name>" stands in for a Cognito token; the id dev-admin is in the admins group
  const claimsOf = (h) => {
    const m = /^Bearer dev:([\w-]{1,80}):(.{0,60})$/.exec(h || '');
    return m ? { sub: m[1], name: decodeURIComponent(m[2]), 'cognito:groups': m[1] === 'dev-admin' ? '[admins]' : '' } : null;
  };
  const body = (req) => new Promise((res) => { const c = []; req.on('data', d => c.push(d)); req.on('end', () => res(Buffer.concat(c))); });
  const multipart = (buf, type) => {
    const b = '--' + /boundary=(.+)$/.exec(type || '')[1], out = {};
    let i = buf.indexOf(b);
    while (i >= 0) {
      const next = buf.indexOf(b, i + b.length); if (next < 0) break;
      const part = buf.subarray(i + b.length + 2, next - 2), sep = part.indexOf('\r\n\r\n');
      const head = part.subarray(0, sep).toString(), name = /name="([^"]+)"/.exec(head);
      if (name) out[name[1]] = /filename=/.test(head) ? part.subarray(sep + 4) : part.subarray(sep + 4).toString();
      i = next;
    }
    return out;
  };
  return async (req, res) => {
    const url = new URL(req.url, 'http://local'), path = url.pathname;
    const send = (status, data, type = 'application/json', headers = {}) => { res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', ...headers }); res.end(data); };
    if (path.startsWith('/api/')) {
      const m = match(req.method, path);
      // a route another function answers is there only when that function is on, as on AWS (search)
      if (!m || (m.other && !(m.other === 'search' && searching))) return send(404, '{"error":"No such route"}');
      const claims = claimsOf(req.headers.authorization);
      const ev = { routeKey: m.routeKey, pathParameters: m.pathParameters, queryStringParameters: Object.fromEntries(url.searchParams), rawQueryString: url.search.slice(1),
        body: (await body(req)).toString(), isBase64Encoded: false, requestContext: { authorizer: claims ? { jwt: { claims } } : undefined } };
      const r = await (m.other === 'search' ? searching.search : api)(ev);
      return send(r.statusCode, r.body, 'application/json', r.headers || {});
    }
    if (path === '/dev-upload' && req.method === 'POST') {
      const f = multipart(await body(req), req.headers['content-type']);
      // only keys the API hands out: no paths from the browser
      const id = blobId(f.key || ''), wait = pendingId(f.key || '');
      if (!(id || wait) || !f.file) return send(400, '{}');
      if (wait) pending.set(wait, { data: f.file, type: f['Content-Type'] });
      else blobs.set(id, { data: f.file, type: f['Content-Type'] });
      return send(204, '');
    }
    if (path.startsWith('/_blob/')) { const b = blobs.get(path.slice(7)); return b ? send(200, b.data, b.type) : send(404, ''); }
    // KOBO_GA names a measurement id here, to try the consent bar and who's counted (analytics.js); use a made-up one, never the live
    // property's, or local tests count as visits
    const ga = /^G-[A-Z0-9]{4,16}$/.test(String(process.env.KOBO_GA || '')) ? { gaId: process.env.KOBO_GA } : {};
    if (path === '/config.json') return send(200, JSON.stringify({ apiBase: '/api', dev: true, ...(llm ? { design: true } : {}), ...(searching ? { search: true } : {}), ...ga }));
    // the parts the page fetches only when they're used (build.mjs: dist/web/assets): plain names only, nothing else from the folder
    const asset = /^\/assets\/([\w-]+\.js)$/.exec(path);
    if (asset) { try { return send(200, await readFile(join(WEB, 'assets', asset[1])), 'text/javascript; charset=utf-8'); } catch (e) { return send(404, ''); } }
    try { return send(200, await readFile(join(WEB, 'index.html')), 'text/html; charset=utf-8'); }
    catch (e) { return send(500, 'Run npm run build in the project folder first.', 'text/plain'); }
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // 8080 unless PORT says otherwise; if that port is taken by something else, try the next ones
  const first = Number(process.env.PORT || 8080);
  const data = process.env.KOBO_DATA ? join(here, process.env.KOBO_DATA) : undefined;
  const llm = devLlm();
  if (llm) console.log('Describe it and Ask Kobo are on (' + (process.env.DEEPSEEK_API_KEY ? 'DeepSeek’s API' : process.env.LLM_BASE_URL) + ')');
  const refuse = String(process.env.KOBO_MODERATE || '').slice(0, 80);
  if (refuse) console.log(`Every picture added to a piece is refused (KOBO_MODERATE=${refuse})`);
  // search by meaning: the stand-in unless KOBO_EMBED says bedrock (Amazon's model, your AWS credentials) or off
  const search = process.env.KOBO_EMBED === 'off' ? null : process.env.KOBO_EMBED === 'bedrock' ? 'bedrock' : 'fake';
  console.log(search ? `Search by meaning is on (${search === 'bedrock' ? 'Amazon’s model on Bedrock, your AWS credentials' : 'a stand-in that knows no meaning; KOBO_EMBED=bedrock or off'})` : 'Search by meaning is off');
  const handler = devApp({ ...(data ? { dataFile: data, blobDir: data + '.blobs' } : {}), llm, refuse, search });
  const listen = (port) => {
    const server = createServer(handler);
    server.once('error', (e) => {
      if (e.code === 'EADDRINUSE' && port < first + 20) { console.log(`Port ${port} is in use, trying ${port + 1}…`); listen(port + 1); }
      else { console.error(e.message); process.exit(1); }
    });
    server.listen(port, () => console.log(`Kobo dev server: http://localhost:${port}`));
  };
  listen(first);
}
