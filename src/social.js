/* =====================================================================
   Explore, ratings, lists and sharing, without the screens: what the gallery lists and how it ranks, loading the furniture
   projects, your stars, your lists and the homes shared with you, a list opened by its link, a home as a file, and uploads.
   Each loader changes S and calls render() (store.jsx); the screens read S.
   ===================================================================== */
const piecesOn = () => !!(S.cloud && S.cloud.pieces);
const ratingsOn = () => !!(S.cloud && S.cloud.ratings);
const listsOn = () => !!(S.cloud && S.cloud.lists);

const sizeText = (r) => uFloor(r.w, r.l);
const homeText = (h) => (h.rooms > 1 ? `${h.rooms} rooms · ${uArea(h.area, 0)}` : uFloor(h.w, h.l));
const homeSize = (r) => (r.rooms.length > 1 ? `${r.rooms.length} rooms · ${uArea(homeArea(r), 0)}` : `${sizeText(r.rooms[0])} · ${uLen(r.rooms[0].h)} high`);
const assetSrc = (id) => blobSrc('/_blob/' + id);
const ago = (t) => { if (!t) return ''; const s = (Date.now() - t) / 1000; return s < 90 ? 'just now' : s < 5400 ? `${Math.round(s / 60)} min ago` : s < 129600 ? `${Math.round(s / 3600)} h ago` : `${Math.round(s / 86400)} days ago`; };
const money = (v, cur) => v.toLocaleString(undefined, { style: 'currency', currency: CURRENCIES[cur] ? cur : 'EUR' });
const pieceCount = (r) => r.items.filter(i => i.p.kind !== SPACE_KIND).length;
const cleanSummary = (x, owner) => ({ id: str(x.id, 60), owner, name: str(x.name, 60, 'Room'), w: num(x.w, 1, 15, 3), l: num(x.l, 1, 15, 3), h: num(x.h, 2, 5, 2.5),
  cover: ASSET.test(x.cover || '') ? x.cover : null, items: num(x.items, 0, 9999, 0), rooms: num(x.rooms, 1, 99, 1), area: num(x.area, 0, 10000, num(x.w, 1, 15, 3) * num(x.l, 1, 15, 3)), shops: Array.isArray(x.shops) ? x.shops.slice(0, 6).map(s => str(s, 60)) : [],
  total: num(x.total, 0, 1e8, 0), updatedAt: num(x.updatedAt, 0, 1e14, 0), rating: cleanRating(x.rating), saves: saveCount(x.saves), house: x.house === true && piecesOn() });     // house: the server's mark, on the web only

/* ---------- Explore ---------- */
/* How Top ranks a project from its ratings ({ sum, count }: everyone's stars added up, and how many people rated it). Higher first.
   TODO (yours): this decides what Explore shows first. As it is, a project nobody rated counts as three ratings of 3.5 stars, so
   one 5-star rating doesn't put a project above one that 40 people gave 4.6. Things to weigh: how many ratings it takes to trust
   an average (WEIGHT), what an unrated project is worth (PRIOR: lower keeps new ones down, higher gives them a chance), and
   whether a newer project should get a lift (x.at is when it was last published; it isn't passed in yet). */
function topScore(rating) {
  const PRIOR = 3.5, WEIGHT = 3;
  return (rating.sum + PRIOR * WEIGHT) / (rating.count + WEIGHT);
}
/* Every published project as the gallery lists it: which and whose, its kind, when, its ratings and its summary (r). */
function exploreList() {
  const out = [];
  for (const [owner, list] of S.homes) for (const x of list) {
    const r = cleanSummary(x, owner);
    out.push({ type: 'home', kind: r.rooms > 1 ? 'homes' : 'rooms', owner, id: r.id, at: r.updatedAt, rating: r.rating, r });
  }
  if (piecesOn()) for (const x of S.pieces) out.push({ type: 'piece', kind: 'furniture', owner: x.owner, id: x.id, at: x.updatedAt, rating: x.rating, r: x });
  return out;
}
const sortExplore = (list, sort) => [...list].sort(sort === 'top' ? (a, b) => topScore(b.rating) - topScore(a.rating) || b.at - a.at : (a, b) => b.at - a.at);
/* The ads of the day between the gallery's cards: the first after six cards, then one every twelve; a shorter gallery ends with one. */
const AD_FIRST = 6, AD_EVERY = 12, adTurn = Math.floor(Math.random() * 1000);
function withAds(list) {
  const ads = S.explore.ads.filter(a => onToday(a));
  if (!ads.length || !list.length) return list;
  const out = []; let n = adTurn;
  list.forEach((x, i) => { out.push(x); if (i + 1 >= AD_FIRST && (i + 1 - AD_FIRST) % AD_EVERY === 0) out.push({ type: 'ad', ad: ads[n++ % ads.length] }); });
  if (list.length < AD_FIRST) out.push({ type: 'ad', ad: ads[n % ads.length] });
  return out;
}
/* The hero: the season showing today (when two overlap, the one that started last) with its picks still in Explore. */
function heroToday(all) {
  const season = S.explore.seasons.filter(s => onToday(s)).sort((a, b) => b.from.localeCompare(a.from))[0];
  const picks = season ? season.picks.map(p => all.find(x => x.type === p.kind && x.owner === p.owner && x.id === p.id)).filter(Boolean) : [];
  return picks.length ? { season, picks } : null;
}
/* The access note above Explore: what this browser can and can't do. */
function accessNote() {
  if (S.cloud) return S.uid ? '' : 'Sign in to keep your homes in your account and publish them. You can look around everything without one.';
  if (S.offline) return localRuntime.persistent ? '' : 'This browser isn’t letting Kobo keep data (a private window, or storage turned off). Download your homes before closing it.';
  if (!S.db) return 'You’re trying Kobo without a connection to the shared gallery. Rooms you make stay in this browser.';
  if (!S.uid) return 'Sign in to save rooms and publish them. You can still look around every room here.';
  if (S.canWrite === false) return 'You can look around and copy rooms into this browser. To publish rooms or list products, ask the owner of this page for Contributor access.';
  if (S.slow && !S.ready.homes) return 'The gallery is taking a while to load. It will appear here when it does.';
  return '';
}
/* An author's page (#by=<owner>, or kobo for Kobo's own): their projects, newest first, and their numbers together. A person's page
   leaves out the pieces and homes they published as Kobo, as Explore shows those by Kobo. */
function authorProjects(owner) {
  const kobo = owner === 'kobo';
  const mine = exploreList().filter(x => (kobo ? !!x.r.house : x.owner === owner && !x.r.house)).sort((a, b) => b.at - a.at);
  const rated = mine.filter(x => x.rating && x.rating.count);
  return { list: mine, votes: rated.reduce((t, x) => t + x.rating.count, 0), stars: rated.reduce((t, x) => t + x.rating.sum, 0), saves: mine.reduce((t, x) => t + (x.r.saves || 0), 0) };
}

/* ---------- Furniture projects (on the web) ---------- */
let piecesAt = 0;
async function loadPieces(force) {
  if (!piecesOn() || (!force && Date.now() - piecesAt < 30000)) return;      // at most every 30 seconds: nothing polls
  piecesAt = Date.now();
  try { S.pieces = (await S.cloud.pieces.list()).map(cleanPieceSummary).filter(Boolean); } catch (e) { /* keep the list there is */ }
  S.ready.pieces = true;
  render();
}

/* ---------- Ratings (on the web): 1 to 5 stars for someone else's home or piece ----------
   One each, changed at any time; your stars tapped again take the rating back. The totals come with Explore's lists; yours load
   once, after signing in. */
const starsText = (rt) => (rt.sum / rt.count).toFixed(1);
const rateBusy = new Set(), rateSeen = new Map();     // totals your own ratings brought back, for projects not in the lists yet
async function loadMyRatings() {
  if (!ratingsOn() || !S.uid || S.ratedAt) return;
  S.ratedAt = Date.now();
  try {
    const list = await S.cloud.ratings.mine();
    S.myRatings = new Map(list.filter(x => x && (x.kind === 'home' || x.kind === 'piece') && /^[\w-]{1,80}$/.test(x.owner || '') && /^[\w-]{1,60}$/.test(x.id || '') && Number.isInteger(x.stars) && x.stars >= 1 && x.stars <= 5)
      .map(x => [`${x.kind}|${x.owner}|${x.id}`, x.stars]));
  } catch (e) { S.ratedAt = 0; }
  render();
}
const projectOf = (type, owner, id) => (type === 'piece' ? S.pieces.find(p => p.owner === owner && p.id === id) : (S.homes.get(owner) || []).find(h => h.id === id));
function ratingOf(type, owner, id) {
  const x = projectOf(type, owner, id);
  return x ? cleanRating(x.rating) : rateSeen.get(`${type}|${owner}|${id}`) || { sum: 0, count: 0 };
}
function setRatingTotal(type, owner, id, r) {
  const x = projectOf(type, owner, id);
  if (x) x.rating = r;
  rateSeen.set(`${type}|${owner}|${id}`, r);
}
/* Rate a project n stars; the same number again takes your rating back. */
async function rateProject(type, owner, id, n) {
  if (!S.uid) { toast('Sign in to rate it.'); return; }
  const key = `${type}|${owner}|${id}`;
  if (rateBusy.has(key)) return;
  const stars = (S.myRatings.get(key) || 0) === n ? 0 : n;
  rateBusy.add(key);
  try {
    const r = await S.cloud.ratings.rate(type, owner, id, stars);
    if (stars) S.myRatings.set(key, stars); else S.myRatings.delete(key);
    setRatingTotal(type, owner, id, cleanRating(r));
  } catch (er) { toast(er && er.status === 404 ? 'This isn’t in Explore any more.' : 'Couldn’t keep your rating. Try again.'); }
  rateBusy.delete(key);
  render();
}

/* ---------- Lists (on the web, signed in): saving projects ---------- */
const sameItem = (i, kind, owner, id) => i.kind === kind && i.owner === owner && i.id === id;
const listsWith = (kind, owner, id) => [...S.lists.values()].filter(l => l.items.some(i => sameItem(i, kind, owner, id)));
const listsByDate = () => [...S.lists.values()].sort((a, b) => b.updatedAt - a.updatedAt);
const listUrl = (token) => `${location.origin}${location.pathname}#list=${token}`;
const saveSay = (n) => (n ? `Saved in ${plural(n, 'list')}` : 'Save to a list');
async function loadLists(force) {
  if (!listsOn() || !S.uid || (!force && S.listsAt)) return;
  S.listsAt = Date.now();
  try {
    const got = await S.cloud.lists.mine();
    S.lists = new Map(got.filter(x => x && /^[\w-]{1,60}$/.test(x.id || '')).map(x => [x.id, { ...cleanList(x.doc), id: x.id, token: LINK_TOKEN.test(x.token || '') ? x.token : null }]));
    S.ready.lists = true;
  } catch (e) { S.listsAt = 0; }
  render();
}
/* Saves one list as it is now; its link stays as the server has it. */
async function saveList(l) {
  const doc = cleanList({ ...l, updatedAt: Date.now() }), r = await S.cloud.lists.save(l.id, doc);
  const now = { ...doc, id: l.id, token: r && LINK_TOKEN.test(r.token || '') ? r.token : null };
  S.lists.set(l.id, now);
  render();
  return now;
}
/* A project's name for the save dialog: from Explore, else from what's open (the studio or a guide sets nameHints). */
const nameHints = new Map();
function nameFor(kind, owner, id) {
  const x = exploreList().find(y => y.type === kind && y.owner === owner && y.id === id);
  return x ? x.r.name : nameHints.get(`${kind}|${owner}|${id}`) || '';
}
function resolveItems(l) {
  const all = exploreList(), found = [], gone = [];
  for (const i of l.items) { const x = all.find(y => y.type === i.kind && y.owner === i.owner && y.id === i.id); if (x) found.push(x); else gone.push(i); }
  return { found, gone };
}
/* The pictures on a list's card: up to four of what's in it (found: its projects still in Explore, newest saved first).
   TODO (yours): which four say most about a list? As it is, the four saved last, so the card follows what you're into lately.
   Others: the first four ever saved (the card never changes), the best rated, or one of each kind (a home, a room, a piece). */
function listCover(found) {
  return found.slice(0, 4);
}
const listsLoading = () => !S.ready.homes || (piecesOn() && !S.ready.pieces);
/* A list opened by its link (#list=<token>): { token, state: wait | loading | web | ok | gone | error, owner, ownerName, list }. */
let sharedList = null;
async function openSharedList(token) {
  if (!S.connected) { sharedList = { token, state: 'wait' }; return; }
  if (!listsOn()) { sharedList = { token, state: 'web' }; render(); return; }
  sharedList = { token, state: 'loading' }; render();
  if (piecesOn()) loadPieces();
  try {
    const r = await S.cloud.lists.open(token);
    if (!sharedList || sharedList.token !== token) return;
    if (S.uid && r.owner === S.uid && /^[\w-]{1,60}$/.test(r.id || '')) { sharedList = null; location.replace(`#saved/${r.id}`); return; }   // your own
    sharedList = { token, state: 'ok', owner: str(r.owner, 80), ownerName: str(r.ownerName, 60), list: cleanList(r.doc) };
  } catch (e) { if (!sharedList || sharedList.token !== token) return; sharedList = { token, state: e && e.status === 404 ? 'gone' : 'error' }; }
  render();
}

/* ---------- Homes shared with you (on the web, signed in) ----------
   From the server at the start, after joining or leaving one, and when My homes opens (at most every 30 seconds: nothing polls). */
let sharedAt = 0;
async function loadShared(force) {
  const sh = S.cloud && S.uid && S.cloud.sharing;
  if (!sh || (!force && Date.now() - sharedAt < 30000)) return;
  sharedAt = Date.now();
  try {
    const list = await sh.shared();
    S.shared = new Map(list.map(s => [`${s.owner}/${s.id}`, { owner: str(s.owner, 80), id: str(s.id, 60), role: s.role === 'edit' ? 'edit' : 'view', ownerName: str(s.ownerName, 60) || 'Someone', home: cleanHome(s.doc), rev: num(s.rev, 0, 1e12, 0) }]));
  } catch (e) { sharedAt = 0; }
  S.ready.shared = true;
  render();
}

/* ---------- Copies ---------- */
/* "Kids' room" → "Kids' room (copy)", then "(copy 2)", "(copy 3)"…, skipping names in use; never "(copy) (copy)". */
function copyName(name, taken) {
  const base = name.replace(/ \(copy(?: \d+)?\)$/, '').slice(0, 49);
  for (let n = 1; ; n++) { const c = `${base} (copy${n > 1 ? ' ' + n : ''})`; if (!taken.includes(c)) return c; }
}
/* A copied home's pieces aren't the projects they were published as: publishing one from the copy makes a new project. */
function unlinkPieces(h) { for (const r of [...h.rooms, ...(h.looks || []).flatMap(l => Object.values(l.rooms || {}))]) for (const i of r.items || []) delete i.piece; }

/* ---------- Files ---------- */
async function uploadFile(file, type) {
  if (!S.assets) throw { code: 'not_granted' };
  return S.assets.upload(file, type ? { type } : undefined);
}
// every failed upload's message comes from here, so it's also where they're counted (analytics.js, trackFail)
const uploadError = (e) => (trackFail('upload_failed'), e && e.code === 'too_large' ? 'That file is too big (20 MB at most).' : e && e.code === 'unsupported_type' ? 'That file type isn’t supported.'
  : e && e.code === 'not_granted' ? 'Uploading isn’t available for your account here.' : 'The upload didn’t work. Try again in a moment.');
function imageAspect(file) {
  return new Promise((res) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => { res(i.naturalHeight / i.naturalWidth); URL.revokeObjectURL(u); }; i.onerror = () => res(1); i.src = u; });
}
/* A home as a file: the home plus every picture and 3D model it uses, so it opens anywhere. */
const blobToDataUrl = (b) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(b); });
async function exportHome(home) {
  if (!S.downloads) { toast('Downloading files isn’t available here.'); return; }
  const assets = {};
  for (const id of new Set(JSON.stringify(home).match(/\b[0-9a-f]{32}\b/g) || [])) {
    try { const res = await fetch(assetSrc(id)); if (!res.ok) continue; const b = await res.blob(); if (b.size) assets[id] = await blobToDataUrl(b); } catch (er) {}
  }
  const name = (home.name || 'home').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'home';
  try { await S.downloads.save({ filename: `${name}.kobo.json`, data: JSON.stringify({ app: 'kobo-home', v: 2, exportedAt: new Date().toISOString(), home, assets }) }); toast('Downloaded. Open it in Kobo on any computer with “Open a file”.'); }
  catch (er) { if (!er || er.code !== 'declined') toast('Couldn’t download the file.'); }
}
/* Opening a file: a Kobo home (with its pictures), or a room from the old planner. Returns the new draft's id, or null. */
async function openHomeFile(file) {
  const text = await file.text();
  let j = null; try { j = JSON.parse(text); } catch (er) {}
  if (j && (j.app === 'kobo-home' || j.app === 'nido-home') && j.home) {      // nido-home: FROM_NIDO
    let s = JSON.stringify(j.home), missing = 0;
    for (const [old, data] of Object.entries(j.assets && typeof j.assets === 'object' ? j.assets : {})) {
      if (!ASSET.test(old) || typeof data !== 'string' || !/^data:[\w/+.-]+;base64,/.test(data)) continue;
      try { const b = await (await fetch(data)).blob(); const up = await uploadFile(b, b.type); s = s.split(old).join(up.id); } catch (er) { missing++; }
    }
    const h = cleanHome(JSON.parse(s));
    h.published = false;
    const id = newId('r'); await saveDraft(id, h); track('home_start', { method: 'file' });
    toast(missing ? `Opened ${h.name}. ${plural(missing, 'picture')} couldn’t be stored here.` : `Opened ${h.name} from ${file.name}.`);
    return id;
  }
  const r = fromPlannerFile(text);
  if (!r) { toast(`${file.name} isn’t a room file from the planner.`); return null; }
  r.name = file.name.replace(/\.json$/i, '').slice(0, 60) || r.name;
  const id = newId('r'); saveDraft(id, r); track('home_start', { method: 'planner' }); toast('Room imported. Wallpapers from the planner come in as paint.');
  return id;
}
