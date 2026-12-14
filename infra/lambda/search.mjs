/* Searching by what the words mean (the owner, 14 December 2026: "search should not require ai but embeddings and maybe keyword
   search"; "AWS as a function, we will need a way to keep them updated and fast, maybe some caching to make it faster").
   Kobo's keywords run in the browser (keywordSearch, src/fits.js). This finds the shops' products by meaning, with no call to the AI
   model behind Ask Kobo: each product (catalogue.mjs, as the app lists it) is turned once into numbers, an embedding, by Amazon's
   own embeddings model on Bedrock in the stack's region, and a search is the products whose numbers are nearest the words'.
   Two Lambdas share this file (infra/lib/kobo-stack.mjs, on the `search` switch):
   - SearchFn (handler), GET /api/search?q=: the index in memory while warm, current.json read again at most once a minute; the
     words' numbers from memory (the last MEM_VECTORS), else the table (QVEC#, QVEC_DAYS), else the model; the best SEARCH_HITS at
     or above SEARCH_FLOOR. CloudFront keeps each answer 10 minutes for anyone asking the same words (CACHE_CONTROL).
   - IndexFn (indexHandler): lists the shops as GET /api/shops does, embeds only the texts not in the current index, and writes a
     new version to the uploads bucket's private search/ (the vectors, then their refs and hashes) before pointing current.json at
     it, keeping the last INDEX_KEEP. It runs on a deploy that changes the catalogues or this code, after a shop is saved, and
     once a day; with nothing changed it embeds and writes nothing.
   Nothing here logs the words: only how long a search took, where its numbers came from and how many hits it found. */
import { createHash } from 'node:crypto';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import { S3Client, GetObjectCommand, PutObjectCommand, DeleteObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3';
import { BedrockRuntimeClient, InvokeModelCommand } from '@aws-sdk/client-bedrock-runtime';
import { BUILTIN_SHOPS, listShops, catalogueItems, KIND_NAMES, MATERIAL_NAMES, roleOf } from './catalogue.mjs';

/* Amazon Titan Text Embeddings V2: 256, 512 or 1,024 numbers, Spanish among its languages, no Marketplace subscription. Chosen by
   the evals (tests/search-evals.mjs, 15 December 2026: 98 queries with a right answer among the built-in catalogues' 1,714 products,
   17 with none), at 1,024: by meaning alone a right product came first for 85 queries and in the first 10 for 93 (at 512, 83 and
   91; 256 trailed both in an earlier run and wasn't run again), and the queries with no answer score lower, so the floor can be
   lower too. Every size costs the same per token; 1,024 numbers take 7 MB for the catalogue (4 bytes each). Cohere's multilingual
   model wasn't tried: its first call subscribes the AWS account through Marketplace, the owner's decision. */
export const TITAN = 'amazon.titan-embed-text-v2:0', SEARCH_DIMS = 1024;
export const SEARCH_HITS = 100;
/* How near counts (a cosine, -1 to 1): the lowest of the evals' steps (0.025 apart) at which none of the 17 queries Kobo has no
   answer for shows anything ("washing machine", "paella recipe", "asdfgh"; the nearest, "paella recipe" to the paint Papaya, 0.249).
   There, blended with the keywords, 88 of the 98 others find a right product in the first 10 (60 by keywords alone); at 0.2, 91,
   with 3 of the 17 showing a paint or two. */
export const SEARCH_FLOOR = 0.25;
export const QUERY_MIN = 2, QUERY_MAX = 100, DOC_MAX = 1000;
export const QVEC_DAYS = 30, MEM_VECTORS = 1000, INDEX_CHECK = 60e3, INDEX_KEEP = 3, EMBED_AT_ONCE = 8;
export const CACHE_CONTROL = 'public, max-age=300, s-maxage=600';
const PREFIX = 'search/', CURRENT = `${PREFIX}current.json`, VERSION = /^v[0-9a-z]{10}$/;

/* The words as they're searched for and cached (the browser sends them so, and CloudFront keys on them): lower case, composed,
   spaces collapsed. Accents stay: folding them would turn Spanish words into others (año into ano, peña into pena). */
export const searchNorm = (q) => String(q ?? '').normalize('NFC').toLowerCase().replace(/\s+/g, ' ').trim();

/* The text a product is embedded by: its name, its line, what it is in English (its role's name when it has one of its own, a shoe
   cabinet or a desk, else its kind's or material's, as the app calls them; a box says nothing), what it's made of, and what else it
   comes in (its other variants' names and picks). Not its shop (keywords find shops) and not IKEA's `about`, which is only its size.
   The role was added after the first evals (15 December 2026), when "somewhere to keep my shoes" didn't reach IKEA's zapateros. */
export function searchDoc(it) {
  const role = roleOf(it);
  const kind = role && role.re.source !== '.' ? role.name : it.kind === 'box' ? '' : KIND_NAMES[it.kind] || MATERIAL_NAMES[it.kind] || '';
  const own = it.variants ? it.variants.find(v => v.id === it.id) || it.variants[0] : null;
  const also = it.variants ? [...new Set(it.variants.filter(v => v !== own).flatMap(v => [v.design, ...v.pick]).filter(Boolean))] : [];
  return [it.name, it.line, kind, it.material, also.join(', ')].filter(Boolean).join('. ').slice(0, DOC_MAX);
}
const sha = (s) => createHash('sha256').update(s).digest('hex');
/* A product's text by the model and size it's embedded with: an unchanged text keeps its vector. */
export const docHash = (model, dims, text) => sha(`${model}\n${dims}\ndocument\n${text}`).slice(0, 32);
const queryKey = (model, dims, q) => sha(`${model}\n${dims}\nquery\n${q}`);

const unit = (v) => { let n = 0; for (const x of v) n += x * x; n = Math.sqrt(n); if (n > 0) for (let i = 0; i < v.length; i++) v[i] /= n; return v; };
const toB64 = (v) => Buffer.from(v.buffer, v.byteOffset, v.byteLength).toString('base64');
const fromBytes = (b) => { const u = Buffer.from(b); return new Float32Array(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)); };
const readJson = (b) => { try { return b ? JSON.parse(Buffer.from(b).toString('utf8')) : null; } catch (e) { return null; } };
const errName = (e) => String((e && e.name) || 'Error').slice(0, 60);

/* A Bedrock client, for the dev server and the evals (tests/search-evals.mjs), which live where the SDK isn't installed. */
export const bedrockClient = (opts = {}) => new BedrockRuntimeClient(opts);
/* The model, on Bedrock: embed(texts, 'query' | 'document') gives a unit vector for each. Titan takes one text a call (EMBED_AT_ONCE
   calls at a time); Cohere up to 96, and embeds a query and a document each its own way. A vector of another size is an error. */
export function bedrockEmbed({ client, model = TITAN, dims = SEARCH_DIMS, atOnce = EMBED_AT_ONCE }) {
  const call = async (body) => {
    const r = await client.send(new InvokeModelCommand({ modelId: model, contentType: 'application/json', accept: 'application/json', body: JSON.stringify(body) }));
    return JSON.parse(new TextDecoder().decode(r.body));
  };
  const sized = (e) => { if (!Array.isArray(e) || e.length !== dims) throw new Error(`The model gave ${Array.isArray(e) ? e.length : 'no'} numbers, not ${dims}`); return unit(Float32Array.from(e)); };
  return async (texts, kind = 'document') => {
    if (model.startsWith('cohere.')) {
      const out = [];
      for (let i = 0; i < texts.length; i += 96) {
        const r = await call({ texts: texts.slice(i, i + 96), input_type: kind === 'query' ? 'search_query' : 'search_document', truncate: 'END', embedding_types: ['float'] });
        out.push(...(Array.isArray(r.embeddings) ? r.embeddings : r.embeddings.float).map(sized));
      }
      return out;
    }
    const out = new Array(texts.length);
    let next = 0;
    const worker = async () => { while (next < texts.length) { const i = next++; out[i] = sized((await call({ inputText: texts[i], dimensions: dims, normalize: true })).embedding); } };
    await Promise.all(Array.from({ length: Math.min(atOnce, texts.length) }, worker));
    return out;
  };
}
/* A stand-in for the model, for the dev server and the tests: each word, accents folded, and its three-letter pieces hashed into
   the vector (FNV-1a), so texts that share words are near and others aren't. Nothing leaves the PC; it knows no meaning. */
export function fakeEmbed({ dims = SEARCH_DIMS } = {}) {
  const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; };
  const one = (text) => {
    const v = new Float32Array(dims), add = (s, k) => { const h = fnv(s); v[h % dims] += h & 0x80000000 ? -k : k; };
    for (const w of String(text).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)) {
      add(`w:${w}`, 1);
      for (let i = 0; i + 3 <= w.length; i++) add(`t:${w.slice(i, i + 3)}`, 0.4);
    }
    return unit(v);
  };
  return async (texts) => texts.map(one);
}

/* Where the index is kept: get(key) gives the bytes or null, put(key, bytes, type), list(prefix) the keys, del(key). On AWS the uploads
   bucket's search/, which no CloudFront behaviour reaches; a key that isn't there reads as null whether S3 says it's missing or, to a
   role that may not list the bucket (SearchFn), forbidden. */
export function s3Store(s3, Bucket) {
  return {
    get: async (Key) => {
      try { return Buffer.from(await (await s3.send(new GetObjectCommand({ Bucket, Key }))).Body.transformToByteArray()); }
      catch (e) { if (['NoSuchKey', 'NotFound', 'AccessDenied'].includes(e.name)) return null; throw e; }
    },
    put: (Key, Body, ContentType) => s3.send(new PutObjectCommand({ Bucket, Key, Body, ContentType })),
    list: async (Prefix) => {
      const keys = [];
      let ContinuationToken;
      do {
        const r = await s3.send(new ListObjectsV2Command({ Bucket, Prefix, ContinuationToken }));
        keys.push(...(r.Contents || []).map(o => o.Key));
        ContinuationToken = r.IsTruncated ? r.NextContinuationToken : undefined;
      } while (ContinuationToken);
      return keys;
    },
    del: (Key) => s3.send(new DeleteObjectCommand({ Bucket, Key })),
  };
}
export function memoryStore() {
  const m = new Map();
  return { m, get: async (k) => m.get(k) ?? null, put: async (k, b) => { m.set(k, Buffer.from(b)); }, list: async (p) => [...m.keys()].filter(k => k.startsWith(p)), del: async (k) => { m.delete(k); } };
}
/* The shops' paged query, as the API's queryAll reads them (at most 300 stored shops). */
export const shopQuery = (db, table) => async (input, max = 300) => {
  const out = [];
  let start;
  do {
    const r = await db.send(new QueryCommand({ TableName: table, ...input, ExclusiveStartKey: start }));
    out.push(...(r.Items || []));
    start = r.LastEvaluatedKey;
  } while (start && out.length < max);
  return out.slice(0, max);
};

/* The index in use, when it was made with this model and size: { v, refs, hashes, vecs } (vecs: refs.length × dims numbers), else null. */
export async function readIndex(store, model, dims) {
  const cur = readJson(await store.get(CURRENT));
  if (!cur || !VERSION.test(cur.v || '')) return null;
  const [meta, bin] = await Promise.all([store.get(`${PREFIX}${cur.v}.json`), store.get(`${PREFIX}${cur.v}.bin`)]);
  const m = readJson(meta);
  if (!m || !bin || m.model !== model || m.dims !== dims || !Array.isArray(m.refs) || !Array.isArray(m.hashes) || m.refs.length !== m.hashes.length
    || bin.byteLength !== m.refs.length * dims * 4) return null;
  return { v: cur.v, refs: m.refs, hashes: m.hashes, vecs: fromBytes(bin) };
}

/* GET /api/search?q=: { v, hits: [[ref, score]] }, nearest first, scores to three places; ties keep the catalogue's order.
   db and table: the vector cache (null: none). log: one line per search, never the words. */
export function makeSearch({ store, db = null, table = '', embed, model = TITAN, dims = SEARCH_DIMS, floor = SEARCH_FLOOR, checkMs = INDEX_CHECK,
  now = () => Date.now(), log = (o) => console.log(JSON.stringify(o)) }) {
  let index = null, checked = -Infinity, loading = null;
  const mem = new Map();
  // The index held answers at once, and a minute after it was read current.json is read again in the background (the next search
  // gets a new version). Only with none held does a search wait for it, and until there is one every search tries again.
  const current = async () => {
    if (!loading && now() - checked >= checkMs) {
      loading = readIndex(store, model, dims).then(x => { if (x) index = x; }, () => {})
        .finally(() => { checked = index ? now() : -Infinity; loading = null; });
    }
    if (!index && loading) await loading;
    return index;
  };
  const remember = (key, v) => { mem.delete(key); mem.set(key, v); if (mem.size > MEM_VECTORS) mem.delete(mem.keys().next().value); };
  const vectorOf = async (q) => {
    const key = queryKey(model, dims, q), Key = { PK: `QVEC#${key}`, SK: 'QVEC' };
    if (mem.has(key)) { const v = mem.get(key); remember(key, v); return [v, 'mem']; }
    if (db) {
      const it = await db.send(new GetCommand({ TableName: table, Key })).then(r => r.Item, () => null);
      const v = it && typeof it.v === 'string' ? fromBytes(Buffer.from(it.v, 'base64')) : null;
      if (v && v.length === dims) { remember(key, v); return [v, 'db']; }
    }
    const [v] = await embed([q], 'query');
    if (!v || v.length !== dims) throw new Error(`The model's vector isn't ${dims} numbers`);
    remember(key, v);
    if (db) await db.send(new PutCommand({ TableName: table, Item: { ...Key, v: toB64(v), expiresAt: Math.floor(now() / 1000) + QVEC_DAYS * 86400 } })).catch(() => {});
    return [v, 'model'];
  };
  const nearest = ({ refs, vecs }, v) => {
    const out = [];
    for (let i = 0; i < refs.length; i++) {
      let s = 0;
      for (let j = 0, o = i * dims; j < dims; j++) s += vecs[o + j] * v[j];
      if (s >= floor) out.push([refs[i], s]);
    }
    return out.sort((a, b) => b[1] - a[1]).slice(0, SEARCH_HITS).map(([r, s]) => [r, Math.round(s * 1000) / 1000]);
  };
  const reply = (statusCode, body, keep) => ({ statusCode, headers: { 'content-type': 'application/json', 'cache-control': keep ? CACHE_CONTROL : 'no-store' }, body: JSON.stringify(body) });
  return async (ev) => {
    const t0 = now(), q = searchNorm(ev && ev.queryStringParameters && ev.queryStringParameters.q);
    if (q.length < QUERY_MIN || q.length > QUERY_MAX) return reply(400, { error: `Search for ${QUERY_MIN} to ${QUERY_MAX} characters` }, false);
    try {
      const idx = await current();
      if (!idx) { log({ search: { ms: now() - t0, error: 'no-index' } }); return reply(503, { error: 'Search isn’t ready yet' }, false); }
      const [v, from] = await vectorOf(q), hits = nearest(idx, v);
      log({ search: { ms: now() - t0, from, n: hits.length } });
      return reply(200, { v: idx.v, hits }, true);
    } catch (e) {
      log({ search: { ms: now() - t0, error: errName(e) } });
      return reply(502, { error: 'Search failed' }, false);
    }
  };
}

/* The index run: { changed, v, items, embedded }. items(): the catalogue's products (catalogueItems). */
export function makeIndexer({ store, items, embed, model = TITAN, dims = SEARCH_DIMS, keep = INDEX_KEEP, now = () => Date.now(),
  log = (o) => console.log(JSON.stringify(o)) }) {
  return async () => {
    const t0 = now(), list = await items();
    const refs = list.map(it => it.ref), texts = list.map(searchDoc), hashes = texts.map(t => docHash(model, dims, t));
    const cur = await readIndex(store, model, dims);
    const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
    if (cur && same(cur.refs, refs) && same(cur.hashes, hashes)) {
      log({ index: { items: refs.length, embedded: 0, changed: false, ms: now() - t0 } });
      return { changed: false, v: cur.v, items: refs.length, embedded: 0 };
    }
    const have = new Map();
    if (cur) cur.hashes.forEach((h, i) => { if (!have.has(h)) have.set(h, cur.vecs.subarray(i * dims, (i + 1) * dims)); });
    const textOf = new Map(hashes.map((h, i) => [h, texts[i]])), todo = [...textOf.keys()].filter(h => !have.has(h));
    const fresh = todo.length ? await embed(todo.map(h => textOf.get(h)), 'document') : [];
    if (fresh.length !== todo.length || fresh.some(x => !x || x.length !== dims)) throw new Error(`The model's vectors aren't ${dims} numbers each`);
    todo.forEach((h, i) => have.set(h, fresh[i]));
    const vecs = new Float32Array(refs.length * dims);
    hashes.forEach((h, i) => vecs.set(have.get(h), i * dims));
    const v = 'v' + now().toString(36).padStart(10, '0');
    await store.put(`${PREFIX}${v}.bin`, Buffer.from(vecs.buffer), 'application/octet-stream');
    await store.put(`${PREFIX}${v}.json`, JSON.stringify({ v, model, dims, refs, hashes }), 'application/json');
    await store.put(CURRENT, JSON.stringify({ v }), 'application/json');
    const versions = [...new Set((await store.list(PREFIX)).map(k => (/^search\/(v[0-9a-z]{10})\.(bin|json)$/.exec(k) || [])[1]).filter(Boolean))].sort();
    const drop = versions.filter(x => x !== v).slice(0, Math.max(0, versions.length - keep));
    for (const x of drop) await Promise.all([store.del(`${PREFIX}${x}.bin`), store.del(`${PREFIX}${x}.json`)]);
    log({ index: { items: refs.length, embedded: todo.length, changed: true, dropped: drop.length, ms: now() - t0 } });
    return { changed: true, v, items: refs.length, embedded: todo.length };
  };
}

/* In Lambda: the real clients, from the environment the stack sets (TABLE, BUCKET, SEARCH_MODEL, SEARCH_DIMS). The index run retries
   the model's throttling patiently (adaptive); a search doesn't wait as long. */
const parts = (retries) => {
  const model = process.env.SEARCH_MODEL || TITAN, dims = Number(process.env.SEARCH_DIMS) || SEARCH_DIMS;
  const db = DynamoDBDocumentClient.from(new DynamoDBClient({})), table = process.env.TABLE;
  const embed = bedrockEmbed({ client: new BedrockRuntimeClient(retries ? { maxAttempts: 8, retryMode: 'adaptive' } : {}), model, dims });
  return { model, dims, db, table, embed, store: s3Store(new S3Client({}), process.env.BUCKET) };
};
let searching = null, indexing = null;
export const handler = async (ev) => {
  if (!searching) searching = makeSearch(parts(false));
  return searching(ev);
};
export const indexHandler = async () => {
  if (!indexing) { const p = parts(true); indexing = makeIndexer({ ...p, items: async () => catalogueItems(await listShops(shopQuery(p.db, p.table), BUILTIN_SHOPS)) }); }
  return indexing();
};
