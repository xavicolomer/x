/* =====================================================================
   AWS runtime: used when the page is served with a config.json that names an API (see infra/).
   Provides the same calls as the claude.ai platform and the offline runtime (db, user, assets, downloads),
   backed by the Kobo API (Lambda + DynamoDB), S3 uploads and Cognito sign-in.
   To keep costs per use, nothing polls fast: shared lists refresh on load, after your own changes,
   when you come back to the tab, and every five minutes while it's open.
   ===================================================================== */
/* How someone came back from signing in, for analytics (login, or sign_up for a new account): the way they signed in (google, or
   email for a Kobo password) and whether the account is new. A Google account's token says when it was first linked to Kobo (its
   identities claim's dateCreated, which stays the same on every later sign-in); one with an email and a password says nothing of
   the kind, so it always counts as a login. */
const SIGN_UP_WINDOW = 10 * 60e3;
function signInKind(claims, now = Date.now()) {
  const id = claims && Array.isArray(claims.identities) ? claims.identities[0] : null;
  const prov = String((id && id.providerName) || '');
  const made = id ? Number(id.dateCreated) : NaN, at = claims && claims.auth_time > 0 ? claims.auth_time * 1000 : now;
  return { method: /^[A-Za-z0-9_-]{1,20}$/.test(prov) ? prov.toLowerCase() : 'email', fresh: made > 0 && Math.abs(at - made) < SIGN_UP_WINDOW };
}
function awsRuntime(cfg) {
  const base = cfg.apiBase || '/api';
  const AUTH_KEY = 'kobo-auth', PKCE_KEY = 'kobo-pkce';
  const store = { get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set: (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const decode = (jwt) => { try { const p = jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'); return JSON.parse(decodeURIComponent(escape(atob(p + '==='.slice((p.length + 3) % 4))))); } catch (e) { return null; } };
  let auth = store.get(AUTH_KEY);        // { id, refresh, exp, claims }

  /* ----- sign-in: Cognito's hosted page, authorization code with PKCE (no client secret in the browser) ----- */
  const redirectUri = location.origin + location.pathname;
  const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const tokenCall = async (params) => {
    const r = await fetch(cfg.authDomain + '/oauth2/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: cfg.clientId, ...params }) });
    if (!r.ok) throw new Error('token ' + r.status);
    return r.json();
  };
  const keep = (t, refresh) => {
    const claims = decode(t.id_token);
    auth = { id: t.id_token, refresh: t.refresh_token || refresh, exp: claims && claims.exp ? claims.exp * 1000 : Date.now() + 3e6, claims };
    store.set(AUTH_KEY, auth);
  };
  async function signIn() {
    if (cfg.dev) {                       // local development: no Cognito, just a name
      const name = (window.prompt ? window.prompt('Your name (local test sign-in)', 'Tester') : null) || 'Tester';
      const sub = 'dev-' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40);
      const now = Date.now();               // as a new account each time: what a Google sign-up's token says (signInKind)
      auth = { id: `dev:${sub}:${encodeURIComponent(name)}`, refresh: null, exp: now + 864e5 * 30,
        claims: { sub, name, auth_time: Math.floor(now / 1000), identities: [{ providerName: 'dev', dateCreated: String(now) }] } };
      store.set(AUTH_KEY, auth); sessionStorage.setItem(PKCE_KEY, 'dev'); location.reload(); return;
    }
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(48))), state = b64url(crypto.getRandomValues(new Uint8Array(16)));
    const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    sessionStorage.setItem(PKCE_KEY, JSON.stringify({ verifier, state, hash: location.hash }));
    location.assign(`${cfg.authDomain}/oauth2/authorize?` + new URLSearchParams({ response_type: 'code', client_id: cfg.clientId, redirect_uri: redirectUri,
      scope: 'openid email profile', code_challenge_method: 'S256', code_challenge: challenge, state }));
  }
  function signOut() {
    auth = null; store.set(AUTH_KEY, null);
    if (cfg.dev) { location.reload(); return; }
    location.assign(`${cfg.authDomain}/logout?` + new URLSearchParams({ client_id: cfg.clientId, logout_uri: redirectUri }));
  }
  // back from the sign-in page with ?code=…&state=…; gives how they signed in (signInKind), for analytics, or null
  async function finishSignIn() {
    if (cfg.dev) {                       // the local test sign-in leaves a mark before it reloads
      const d = sessionStorage.getItem(PKCE_KEY); sessionStorage.removeItem(PKCE_KEY);
      return d === 'dev' && auth ? signInKind(auth.claims) : null;
    }
    const q = new URLSearchParams(location.search);
    if (!q.get('code')) return null;
    let saved = null, back = null; try { saved = JSON.parse(sessionStorage.getItem(PKCE_KEY)); } catch (e) {}
    sessionStorage.removeItem(PKCE_KEY);
    if (saved && saved.state === q.get('state')) {
      try { keep(await tokenCall({ grant_type: 'authorization_code', code: q.get('code'), redirect_uri: redirectUri, code_verifier: saved.verifier })); back = signInKind(auth.claims); } catch (e) {}
    }
    history.replaceState(null, '', location.pathname + ((saved && saved.hash) || location.hash));
    return back;
  }
  async function token() {
    if (!auth) return null;
    if (cfg.dev || Date.now() < auth.exp - 60000) return auth.id;
    if (!auth.refresh) { auth = null; store.set(AUTH_KEY, null); return null; }
    try { keep(await tokenCall({ grant_type: 'refresh_token', refresh_token: auth.refresh }), auth.refresh); return auth.id; }
    catch (e) { auth = null; store.set(AUTH_KEY, null); return null; }
  }

  /* ----- API ----- */
  async function api(method, path, body) {
    const headers = {}, t = await token();
    if (t) headers.authorization = 'Bearer ' + t;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const r = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    if (!r.ok) {                         // 409: someone saved first (its body holds their home); 404: gone; 403: not yours to do
      const err = { code: r.status === 409 ? 'conflict' : r.status === 404 ? 'not_found' : r.status === 400 || r.status === 401 || r.status === 403 ? 'invalid_argument' : r.status === 413 ? 'too_large' : r.status === 429 ? 'too_many' : r.status === 402 ? 'no_credits' : r.status === 422 ? 'unseen' : r.status === 504 ? 'timeout' : 'unavailable', status: r.status };
      // 400: what to fix, in words; 402, 422, 429, 502, 503, 504: Describe it's and Ask Kobo's reasons (no credits left, the pictures
      // weren't seen, the day's count, the model's answer, off, too slow)
      if ([409, 404, 403, 400, 402, 422, 429, 502, 503, 504].includes(r.status)) { try { err.body = await r.json(); } catch (e) {} }
      throw err;
    }
    return r.json();
  }

  /* ----- the store calls the app makes, mapped onto the API ----- */
  const names = new Map();               // owner id -> display name, from the published list
  const listeners = { homes: new Set(), shops: new Set(), drafts: new Set() };
  const cache = { homes: null, shops: null, drafts: null };
  const snap = (id, data) => ({ id, exists: data !== undefined, data: () => (data === undefined ? undefined : JSON.parse(JSON.stringify(data))), metadata: { fromCache: false, hasPendingWrites: false } });
  const qsnap = (entries, prev) => {
    const docs = entries.map(([id, d]) => snap(id, d)), changes = docs.map(d => ({ type: prev && prev.has(d.id) ? 'modified' : 'added', doc: d }));
    if (prev) for (const id of prev.keys()) if (!entries.some(([i]) => i === id)) changes.push({ type: 'removed', doc: snap(id, prev.get(id)) });
    return { docs, size: docs.length, empty: !docs.length, docChanges: () => changes, metadata: { fromCache: false, hasPendingWrites: false } };
  };
  const emit = (kind, prev) => { const entries = [...cache[kind]]; for (const l of listeners[kind]) l(qsnap(entries, prev)); };
  const parse = (s) => { try { return JSON.parse(s); } catch (e) { return null; } };
  /* Each of your homes' revision as this page has it. A save sends it, so one made from an older copy (another tab or device) is
     refused rather than overwriting newer work. It changes only with this page's own saves, a reload of the newer home or a restore. */
  const revs = new Map();
  const setDraft = (id, data) => { const prev = cache.drafts && new Map(cache.drafts); (cache.drafts || (cache.drafts = new Map())).set(id, data); emit('drafts', prev); };
  async function refresh(kind) {
    try {
      const prev = cache[kind];
      if (kind === 'homes') {
        const r = await api('GET', '/homes'), by = new Map();
        for (const h of r.homes || []) {
          if (h.ownerName && !h.house) names.set(h.owner, h.ownerName);      // one published as Kobo doesn't name its admin
          if (!by.has(h.owner)) by.set(h.owner, { rooms: [] });
          by.get(h.owner).rooms.push({ ...(h.summary || {}), id: h.id, rating: h.rating || null, saves: h.saves || 0, house: !!h.house });     // the server's total and mark, never the owner's
        }
        cache.homes = by;
      } else if (kind === 'shops') {
        cache.shops = new Map((await api('GET', '/shops')).shops.map(s => [s.id, parse(s.doc)]).filter(([, d]) => d));
      } else {
        const list = (await api('GET', '/me/drafts')).drafts;
        for (const s of list) if (!revs.has(s.id)) revs.set(s.id, s.rev || 0);
        cache.drafts = new Map(list.map(s => [s.id, parse(s.doc)]).filter(([, d]) => d));
      }
      emit(kind, prev);
    } catch (e) { /* keep what's on screen; the next refresh tries again */ }
  }
  const watch = (kind) => (next) => { listeners[kind].add(next); if (cache[kind]) next(qsnap([...cache[kind]], null)); else refresh(kind); return () => listeners[kind].delete(next); };
  let last = Date.now();
  const tick = () => { if (document.visibilityState !== 'visible') return; last = Date.now(); if (listeners.homes.size) refresh('homes'); if (listeners.shops.size) refresh('shops'); };
  document.addEventListener('visibilitychange', () => { if (Date.now() - last > 30000) tick(); });
  setInterval(tick, 5 * 60 * 1000);

  const me = () => (auth && auth.claims ? auth.claims.sub : null);
  const route = (path) => {
    const s = path.split('/');
    if (s[0] === 'data' && s[1] === 'users' && s[2] === me()) return { kind: 'draft', id: s[3] };
    if (s[0] === 'homes' && s.length === 4 && s[2] === 'rooms') return { kind: 'home', owner: s[1], id: s[3] };
    if (s[0] === 'homes' && s.length === 2) return { kind: 'homeList', owner: s[1] };
    if (s[0] === 'shops' && s.length === 2) return { kind: 'shop', id: s[1] };
    if (s[0] === 'settings' && s.length === 2) return { kind: 'setting', id: s[1] };          // Kobo's settings: everyone reads, admins write
    return { kind: 'unknown' };
  };
  const docRef = (path) => {
    const r = route(path);
    return {
      id: path.split('/').pop(), path,
      async get() {
        if (r.kind === 'home') { try { const x = await api('GET', `/homes/${encodeURIComponent(r.owner)}/${encodeURIComponent(r.id)}`); if (x.ownerName && !x.house) names.set(r.owner, x.ownerName); return snap(r.id, parse(x.doc) || undefined); } catch (e) { if (e.status === 404) return snap(r.id, undefined); throw e; } }
        if (r.kind === 'draft') return snap(r.id, cache.drafts && cache.drafts.get(r.id));
        if (r.kind === 'shop') return snap(r.id, cache.shops && cache.shops.get(r.id));
        if (r.kind === 'setting') { const x = await api('GET', `/settings/${encodeURIComponent(r.id)}`); return snap(r.id, (x.doc && parse(x.doc)) || undefined); }
        return snap(r.id, undefined);
      },
      async set(data) {
        if (r.kind === 'draft') {             // a 409 (someone saved first) reaches the app as { code: 'conflict', body }
          setDraft(r.id, data);
          const res = await api('PUT', `/me/drafts/${encodeURIComponent(r.id)}`, { doc: data, baseRev: revs.get(r.id) || 0 });
          revs.set(r.id, res.rev); return;
        }
        if (r.kind === 'home') { await api('PUT', `/homes/${encodeURIComponent(r.id)}`, { home: data, summary: roomSummary(cleanHome(data), r.id), asKobo: data.asKobo === true }); refresh('homes'); return; }
        if (r.kind === 'homeList') { refresh('homes'); return; }           // the server keeps the published list
        if (r.kind === 'shop') { await api('PUT', r.id === me() ? '/shops/me' : `/shops/${encodeURIComponent(r.id)}`, { doc: data }); refresh('shops'); return; }
        if (r.kind === 'setting') { await api('PUT', `/settings/${encodeURIComponent(r.id)}`, { doc: data }); return; }
        throw { code: 'invalid_argument', message: 'not available' };
      },
      async update(data) { const cur = await this.get(); return this.set({ ...(cur.data() || {}), ...data }); },
      async delete() {
        if (r.kind === 'draft') { const prev = cache.drafts && new Map(cache.drafts); cache.drafts && cache.drafts.delete(r.id); revs.delete(r.id); emit('drafts', prev); await api('DELETE', `/me/drafts/${encodeURIComponent(r.id)}`); return; }
        if (r.kind === 'home') { await api('DELETE', `/homes/${encodeURIComponent(r.owner)}/${encodeURIComponent(r.id)}`); refresh('homes'); return; }
      },
      onSnapshot(next) { this.get().then(next, () => {}); return () => {}; },
      collection: (c) => colRef(path + '/' + c),
    };
  };
  const colRef = (path) => ({
    path,
    doc: (id) => docRef(path + '/' + (id || Math.random().toString(36).slice(2))),
    onSnapshot: path === 'homes' ? watch('homes') : path === 'shops' ? watch('shops') : path === 'data/users/' + me() ? watch('drafts') : (next) => { next(qsnap([], null)); return () => {}; },
    async get() { return qsnap([], null); },
  });
  const db = { doc: docRef, collection: colRef };

  const initials = (n) => { const c = (n || '?').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase(); return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#2c6b58"/><text x="12" y="16" text-anchor="middle" font-family="sans-serif" font-size="10" font-weight="700" fill="#fff">${c.replace(/[<&>]/g, '')}</text></svg>`); };
  const myName = () => (auth && auth.claims ? String(auth.claims.name || (auth.claims.email || '').split('@')[0] || 'You') : '');
  /* The photo of a Google account, when Cognito passes it on (the Google provider maps its picture): only Google's own picture
     addresses, so a token can't point the page anywhere else. */
  const myPicture = () => {
    const p = auth && auth.claims && auth.claims.picture;
    try { const u = new URL(String(p)); return u.protocol === 'https:' && /(^|\.)googleusercontent\.com$/.test(u.hostname) ? u.href : null; } catch (e) { return null; }
  };
  const user = {
    me: async () => ({ id: me(), name: myName(), avatarUrl: myPicture() || initials(myName()), initialsUrl: initials(myName()), color: '#2c6b58', email: auth && auth.claims ? auth.claims.email || null : null, isOwner: false,
      canEdit: !!(auth && auth.claims && String(auth.claims['cognito:groups'] || '').includes('admins')) || (cfg.dev && me() === 'dev-admin'),
      vendor: !!(auth && auth.claims && /(^|[\s,[\]"])(vendors|admins)([\s,[\]"]|$)/.test(String(auth.claims['cognito:groups'] || ''))) || (cfg.dev && me() === 'dev-admin') }),
    id: async () => me(), can: async () => !!me(), isOwner: async () => false, canEdit: async () => false,
    profiles: async (ids) => Object.fromEntries([].concat(ids).map(i => { const n = i === me() ? myName() : names.get(i) || ''; return [i, { id: i, name: n, avatarUrl: initials(n), color: '#9aa69f', email: null, isMe: i === me(), guest: false }]; })),
    search: async () => [],
  };
  // a file posted straight to the uploads bucket, with the signed policy the API gave (p: { id, url, fields })
  const postFile = async (p, blob) => {
    const form = new FormData();
    for (const [k, v] of Object.entries(p.fields || {})) form.append(k, v);
    form.append('file', blob);
    const r = await fetch(p.url, { method: 'POST', body: form });
    if (!r.ok) throw { code: 'upstream_error', status: r.status };
  };
  const assets = {
    async upload(blob, opts) {
      const type = (opts && opts.type) || blob.type;
      const p = await api('POST', '/uploads', { type, size: blob.size });
      await postFile(p, blob);
      return { id: p.id, url: '/_blob/' + p.id, sizeBytes: blob.size, contentType: type };
    },
    list: async () => ({ assets: [], usage: {} }), delete: async () => ({ deleted: false }),
  };
  const downloads = {
    save: async ({ filename, data }) => {
      const b = data instanceof Blob ? data : new Blob([data], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = filename;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      return { status: 'saved' };
    },
  };
  /* ----- sharing a home, homes shared with you, and versions (only here: the offline and claude.ai runtimes have no shared
     server). Docs arrive parsed; the app cleans them like everything else it reads. owner: whose home it is (you, for yours). ----- */
  const enc = encodeURIComponent, at = (owner, id) => `/drafts/${enc(owner)}/${enc(id)}`;
  const sharing = {
    rev: (id) => revs.get(id) || 0,
    /* one of your homes as the server has it now (after a conflict, or a restore): this page continues from it */
    adopt(id, data, rev) { revs.set(id, rev); setDraft(id, data); },
    async shared() { return ((await api('GET', '/me/shared')).shared || []).map(s => ({ ...s, doc: parse(s.doc) })).filter(s => s.doc); },
    leave: (owner, id) => api('DELETE', `/me/shared/${enc(owner)}/${enc(id)}`),
    async open(owner, id) { const r = await api('GET', at(owner, id)); return { ...r, doc: parse(r.doc) }; },
    /* a save of anyone's home you can edit: baseRev the revision you have; force keeps yours over a newer one (which becomes a version) */
    async save(owner, id, data, baseRev, force = false) {
      const r = await api('PUT', at(owner, id), { doc: data, baseRev, force });
      if (owner === me()) { revs.set(id, r.rev); setDraft(id, data); }
      return r;
    },
    invite: (id, role) => api('POST', `/me/drafts/${enc(id)}/invites`, { role }),
    access: (id) => api('GET', `/me/drafts/${enc(id)}/access`),
    setRole: (id, member, role) => api('PUT', `/me/drafts/${enc(id)}/members/${enc(member)}`, { role }),
    remove: (id, member) => api('DELETE', `/me/drafts/${enc(id)}/members/${enc(member)}`),
    cancel: (id, invite) => api('DELETE', `/me/drafts/${enc(id)}/invites/${enc(invite)}`),
    peek: (token) => api('POST', '/invites/peek', { token }),
    accept: (token) => api('POST', '/invites/accept', { token }),
    async versions(owner, id) { return (await api('GET', at(owner, id) + '/versions')).versions || []; },
    async version(owner, id, when) { const r = await api('GET', `${at(owner, id)}/versions/${enc(when)}`); return { ...r, doc: parse(r.doc) }; },
    async restore(owner, id, when) {
      const r = await api('POST', `${at(owner, id)}/versions/${enc(when)}/restore`), doc = parse(r.doc);
      if (owner === me() && doc) { revs.set(id, r.rev); setDraft(id, doc); }
      return { ...r, doc };
    },
  };
  /* ----- pieces of furniture published as projects (only here, like sharing). Anyone reads them; signed in, you publish yours
     and take them out. Docs arrive parsed; the app cleans them. ----- */
  const pieces = {
    async list() { return (await api('GET', '/pieces')).pieces || []; },
    async open(owner, id) { const r = await api('GET', `/pieces/${enc(owner)}/${enc(id)}`); return { ...r, doc: parse(r.doc) }; },
    publish: (id, piece, summary, asKobo = false) => api('PUT', `/pieces/${enc(id)}`, { piece, summary, ...(asKobo ? { asKobo: true } : {}) }),   // as Kobo: admins only
    remove: (owner, id) => api('DELETE', `/pieces/${enc(owner)}/${enc(id)}`),
    /* its maker's pictures (infra/lambda/pictures.mjs): a JPEG goes up where nobody sees it, then the API checks it and adds it to
       the piece, or refuses it (422, with body.refused). Both give the piece's pictures as they are now, [{ id, at }]. */
    async addPicture(owner, id, jpeg) {
      const p = await api('POST', '/uploads', { type: 'image/jpeg', size: jpeg.size, purpose: 'picture' });
      await postFile(p, jpeg);
      return (await api('POST', `/pieces/${enc(owner)}/${enc(id)}/pictures`, { blob: p.id })).pictures || [];
    },
    async removePicture(owner, id, blob) { return (await api('DELETE', `/pieces/${enc(owner)}/${enc(id)}/pictures/${enc(blob)}`)).pictures || []; },
  };
  /* ----- ratings (only here): the lists of homes and pieces carry each one's total; signed in, you rate others' ----- */
  const ratings = {
    async mine() { return (await api('GET', '/me/ratings')).ratings || []; },
    rate: (kind, owner, id, stars) => api('PUT', `/me/ratings/${enc(kind)}/${enc(owner)}/${enc(id)}`, { stars }),
  };
  /* ----- lists of saved projects (only here): yours, and sharing one with a link that opens it read-only ----- */
  const lists = {
    async mine() { return ((await api('GET', '/me/lists')).lists || []).map(l => ({ ...l, doc: parse(l.doc) })); },
    save: (id, doc) => api('PUT', `/me/lists/${enc(id)}`, { doc }),
    remove: (id) => api('DELETE', `/me/lists/${enc(id)}`),
    async share(id) { return (await api('POST', `/me/lists/${enc(id)}/link`)).token; },
    unshare: (id) => api('DELETE', `/me/lists/${enc(id)}/link`),
    async open(token) { const r = await api('GET', `/lists/${enc(token)}`); return { ...r, doc: parse(r.doc) }; },
  };
  /* ----- feedback (only here): anyone sends it, signed in with their account; admins read it all and mark it done ----- */
  const feedback = {
    send: (f) => api('POST', me() ? '/me/feedback' : '/feedback', { kind: f.kind, text: f.text, where: f.where }),
    async list() { return (await api('GET', '/feedback')).feedback || []; },
    done: (id, done) => api('PUT', `/feedback/${enc(id)}`, { done: !!done }),
  };
  /* ----- makers (only here): the services they offer, the ones an admin has checked, your own application, reports, and for
     admins the makers waiting for a check and the list of services. Profiles arrive parsed; the app cleans them (makers.js). ----- */
  const makers = {
    async services() { return (await api('GET', '/services')).services || []; },
    async list() { return ((await api('GET', '/makers')).makers || []).map(m => ({ ...m, profile: parse(m.profile) })); },
    async one(id) { const r = await api('GET', `/makers/${enc(id)}`); return { ...r, profile: parse(r.profile) }; },
    mine: () => api('GET', '/me/maker'),
    save: (doc, submit) => api('PUT', '/me/maker', { doc, submit: !!submit }),
    remove: () => api('DELETE', '/me/maker'),
    report: (id, kind, text) => api('POST', `/makers/${enc(id)}/report`, { kind, text }),
    async queue() { const r = await api('GET', '/admin/makers'); return { listed: r.listed || 0, makers: (r.makers || []).map(m => ({ ...m, doc: parse(m.doc), pub: m.pub ? parse(m.pub) : null })) }; },
    review: (id, body) => api('PUT', `/admin/makers/${enc(id)}`, body),
    saveServices: (services) => api('PUT', '/settings/services', { doc: { services } }),
  };
  /* A message to the AI, kept to put right what Kobo gets wrong (infra/lambda/chats.mjs): its rounds, which carry the same words, go
     under the id the first one came back with (chat), and made() adds what the message came to, once (make: worked out only when the
     message is kept; { say, name, design, checks, picture }). list(): Kobo's admins read them, a page at a time. */
  let talk = null;
  const round = async (path, body) => {
    const r = await api('POST', path, talk && talk.text === body.text ? { ...body, chat: talk.id } : body);
    talk = r.chat ? { text: body.text, id: r.chat } : null;
    return r;
  };
  const chats = {
    async made(make) { const t = talk; talk = null; if (t) await api('POST', `/me/chats/${enc(t.id)}`, await make()); },
    list: (before = '') => api('GET', `/chats${before ? `?before=${enc(before)}` : ''}`),
  };
  return {
    use: async (name) => ({ db, user, assets, downloads }[name] || null),
    ready: finishSignIn, signIn, signOut, sharing, pieces, ratings, lists, feedback, makers, contact: typeof cfg.contact === 'string' ? cfg.contact : '',
    // Describe it (src/design.js, designAsk) and Ask Kobo (src/ask.js, askKobo, chat): one round with the model through the API,
    // signed in, paid from the AI wallet (wallet: what's left this month and the last moves); only when the site has it on
    design: cfg.design === true ? { ask: (body) => round('/me/design', body), chat: (body) => round('/me/ask', body), chats, wallet: () => api('GET', '/me/wallet') } : null,
    // Search by meaning (infra/lambda/search.mjs; meaningSearch in fits.js): the products nearest the words, { v, hits: [[ref,
    // score]] }. The same for everyone, so it goes without the account, and CloudFront keeps each answer; only when the site has it on
    search: cfg.search === true ? async (words) => {
      const r = await fetch(`${base}/search?q=${encodeURIComponent(words)}`);
      if (!r.ok) throw { code: 'unavailable', status: r.status };
      return r.json();
    } : null,
    get signedIn() { return !!me(); },
  };
}
