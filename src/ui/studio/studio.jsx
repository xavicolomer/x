/* =====================================================================
   The studio: the 3D room, editable (your draft or one shared with you to edit) or read-only (someone's published home, one shared
   to look at, a version). The engine draws into #stage (index.html), shown full screen while a home is open; React lays the studio's
   chrome over it: the top bar, the view toggles, the panel (at the left on wide screens, a bottom sheet on phones) and the piece's or
   tool's panel.
   studio is the open home's state, kept as it always was (a mutable object; render() redraws): home, room (the room worked on, or
   null for the whole home), mode ('edit' | 'view'), tab, node, wall, part, measure, paint, and share / version / rev when they apply.
   The panels live in their own files: room.jsx (the Room tab), list.jsx (Shopping), props.jsx (a piece, Measure, Paint) and
   dialogs.jsx (looks, sharing, versions, publishing a piece).
   ===================================================================== */
let studio = null, saveTimer = 0;
const renderStudio = () => render(), renderPane = () => render(), renderProps = () => render();
const studioPhone = () => window.innerWidth <= 760;
const studioStage = () => document.getElementById('stage-host');

/* ---------- Opening and closing ---------- */
function openStudio(st) {
  const wasVersion = !!(studio && studio.version);
  studio = st;
  histReset();
  studioGo(st);                         // its address (router.jsx), which counts the page too
  if (st.version) trackPage('/studio/version'); else if (wasVersion) trackPage();     // a version has its home's address
  st.under = studioFrom;
  const one = st.home.rooms.length === 1;
  studio.room = st.focus ? st.home.rooms.find(r => r.id === st.focus) || null : one ? st.home.rooms[0] : null;
  studio.saveText = null;
  closeAllDialogs();
  gaScreenNow = 'studio';                // analytics: clicks here count as the studio's (a guide over it saves and restores this)
  studioStage().hidden = false;
  document.body.style.overflow = 'hidden';
  sheet.at = 'low';                     // the room first: the sheet waits low and the camera frames what's left
  showHome(st.home, { editable: st.mode === 'edit', focus: studio.room && studio.room.id });
  if (!studio.room) studio.tab = st.mode === 'edit' ? 'flat' : 'list';
  render();
  nameTools();
}
function openEditor(id, roomId) {
  const h = S.drafts.get(id); if (!h) { toast('That home isn’t here any more.'); return; }
  openStudio({ mode: 'edit', id, home: h, focus: roomId || null, tab: 'room', node: null, wall: 'back', part: 'lo' });
}
function focusRoom(id) {
  if (!studio) return;
  studio.room = id ? studio.home.rooms.find(r => r.id === id) || null : null;
  studio.node = null;                  // another room opens on its tree
  // the chat stays open: it may be what drew the room, and Undo what takes it out
  if (!studio.room && studio.tab !== 'ask') studio.tab = studio.mode === 'edit' ? 'flat' : 'list';
  else if (studio.mode === 'edit' && studio.tab === 'flat') studio.tab = 'room';
  selectItem(null);
  setFocus(studio.room && studio.room.id);
  render();
}
/* at: opened by its address (StudioHost), which may have changed by the time the home comes. */
async function openViewer(owner, id, at = null) {
  if (!S.db) { if (at) studioMissing('Couldn’t open that home here.'); return; }
  toast('Opening…');
  let r = null, failed = false;
  try { r = await fetchPublished(owner, id); } catch (e) { failed = true; }
  if (at && hashNow() !== at) return;
  if (!r) { const msg = failed ? 'Couldn’t open it. Try again.' : 'That home isn’t in Explore any more.'; if (at) studioMissing(msg); else toast(msg); return; }
  toast('');
  nameHints.set(`home|${owner}|${id}`, r.name);
  openStudio({ mode: 'view', owner, id, home: r, tab: 'list' });
}
/* A home someone shared with you, as it is now on the server: to change, or to look at (as a published one). studio.share says
   whose it is and what you can do; studio.rev is the revision your saves start from. */
async function openShared(owner, id, at = null) {
  const sh = S.cloud && S.cloud.sharing; if (!sh || (at && !S.uid)) { if (at) studioMissing('Sign in to open a home someone shared with you.'); return; }
  toast('Opening…');
  let r = null;
  try { r = await sh.open(owner, id); }
  catch (e) {
    if (at && hashNow() !== at) return;
    const gone = e && (e.status === 403 || e.status === 404);
    toast(e && e.status === 404 ? 'Its owner deleted this home.' : e && e.status === 403 ? 'This home isn’t shared with you any more.' : 'Couldn’t open it. Try again.');
    if (gone) { S.shared.delete(`${owner}/${id}`); if (studio && studio.share && studio.id === id) closeStudio(); else render(); }
    if (at) studioMissing();
    return;
  }
  if (at && hashNow() !== at) return;
  toast('');
  if (!r || !r.doc) { if (at) studioMissing('Couldn’t open it. Try again.'); return; }
  if (r.role === 'owner') { openEditor(id); return; }             // your own home, from one of your own invites
  const share = { owner, role: r.role === 'edit' ? 'edit' : 'view', ownerName: str(r.ownerName, 60) || 'Someone' }, home = cleanHome(r.doc), rev = num(r.rev, 0, 1e12, 0);
  S.shared.set(`${owner}/${id}`, { ...share, id, home, rev });
  const keep = studio && studio.share && studio.id === id ? studio : null;      // reopened after a change of access: same room
  openStudio({ mode: share.role === 'edit' ? 'edit' : 'view', id, owner, share, rev, home, focus: keep && keep.room ? keep.room.id : null,
    tab: share.role === 'edit' ? 'room' : 'list', node: null, wall: 'back', part: 'lo' });
}
/* An address whose home can't open: say why, and show the page under it. */
function studioMissing(msg) { if (msg) toast(msg); if (!studio) studioLeave(); }
/* fromRoute: the address has changed already (Back, a link to another page), so it's left as it is. */
function closeStudio(fromRoute = false) {
  if (studio && studio.version && fromRoute !== true) { const back = studio.version.back; setTool('select'); openStudio(back); return; }      // a version: back to the home
  if (studio && studio.mode === 'edit') flushSave();
  setTool('select');
  hideRoom(); studio = null; histReset();
  gaScreenNow = '';
  studioStage().hidden = true;
  document.body.style.overflow = '';
  endNames();
  closeAllDialogs();
  render();
  if (fromRoute !== true) studioLeave();                // back to the page it opened from
}

/* ---------- Changes, saving and undo ---------- */
function changed(rebuild) {
  if (!studio || studio.mode !== 'edit') return;
  const fr = curFrame(); if (fr) syncLinked(fr);       // a moulding's page is open: its linked copies follow it
  if (rebuild) { buildRoom(); showSelection(); }
  studio.saveText = 'Saving…';
  studio.dirty = true;
  clearTimeout(saveTimer); saveTimer = setTimeout(() => flushSave(true), 700);
  if (hist && hist.st === studio) { hist.dirty = true; clearTimeout(histTimer); histTimer = setTimeout(histCommit, UNDO_SETTLE); }
  render();
}
/* The steps are the home's rooms and name as each change left them. Changes close together (a drag, typing a size, a slider) settle
   into one step. Kept out: whether it's published, its cover, the evening light and the recent materials, which aren't edits to undo. */
const UNDO_MAX = 60, UNDO_SETTLE = 450;
let hist = null, histTimer = 0;
const histSnap = (h) => JSON.stringify({ name: h.name, rooms: h.rooms });
function histReset() {
  clearTimeout(histTimer);
  hist = studio && studio.mode === 'edit' && !studio.version ? { st: studio, past: [], future: [], cur: histSnap(studio.home), dirty: false } : null;
}
function histCommit() {
  clearTimeout(histTimer);
  if (!hist || hist.st !== studio) return;
  hist.dirty = false;
  const s = histSnap(studio.home);
  if (s !== hist.cur) { hist.past.push(hist.cur); if (hist.past.length > UNDO_MAX) hist.past.shift(); hist.cur = s; hist.future = []; }
  render();
}
function histStep(back) {
  if (!hist || hist.st !== studio || studio.mode !== 'edit') return;
  histCommit();                                   // a change still settling is a step of its own
  const from = back ? hist.past : hist.future;
  if (!from.length) return;
  (back ? hist.future : hist.past).push(hist.cur);
  hist.cur = from.pop();
  const doc = JSON.parse(hist.cur), h = studio.home, roomId = studio.room && studio.room.id;
  h.name = doc.name; h.rooms = doc.rooms;         // the same home object: the drafts list and the engine see the change
  studio.room = roomId ? h.rooms.find(r => r.id === roomId) || null : null;
  if (selId && !findItem(selId)) selectItem(null);
  changed(true);
  if (roomId && !studio.room) focusRoom(null);   // the room you were in was the step: back to the whole home
  clearTimeout(histTimer); hist.cur = histSnap(h); hist.dirty = false;  // as the step left it (linked mouldings tidied)
  render();
}
const canUndo = () => !!hist && hist.st === studio && !!(hist.past.length || hist.dirty);
const canRedo = () => !!hist && hist.st === studio && !!hist.future.length && !hist.dirty;
/* Ctrl+Z (⌘Z on a Mac) undoes; Ctrl+Shift+Z or Ctrl+Y redoes. Not in a field (it has its own) or with a dialog open. */
document.addEventListener('keydown', (e) => {
  if (!studio || studio.mode !== 'edit' || !(e.ctrlKey || e.metaKey) || e.altKey || dialogStack.length) return;
  if (e.target && e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
  const k = (e.key || '').toLowerCase();
  if (k === 'z' || k === 'y') { e.preventDefault(); histStep(k === 'z' && !e.shiftKey); }
});
/* Saves what changed since the last save, if anything did (opening Share or Versions, closing or downloading save first, and a home
   merely behind the server mustn't be sent back, or it would be refused for nothing). edited: called by a change (after a refused
   save, a change asks again). */
function flushSave(edited) {
  clearTimeout(saveTimer);
  if (!studio || studio.mode !== 'edit' || studio.version || !studio.dirty) return;
  const st = studio;
  st.dirty = false;
  if (st.share) { saveShared(st, edited); return; }
  if (conflicted.has(st.id)) { notSaved(st); if (edited) showConflict(st, conflicted.get(st.id)); return; }
  saveDraft(st.id, st.home).then(() => {
    if (studio !== st) return;
    if (conflicted.has(st.id)) { notSaved(st); return; }
    st.saveText = S.local ? 'Saved in this browser' : (st.home.published ? 'Saved · press Update to refresh Explore' : 'Saved');
    render();
  });
}
const notSaved = (st) => { if (studio === st) { st.saveText = 'Not saved: it changed somewhere else'; render(); } };
/* A home shared with you that you can edit: one save at a time, each from the revision the last one left; changes made meanwhile go
   in the next. A refused save (someone saved first) stops saving until you choose (showConflict). */
function saveShared(st, edited) {
  if (st.lost) return;
  if (st.conflict) { notSaved(st); if (edited) showConflict(st, st.conflict); return; }
  if (st.saving) { st.again = true; return; }
  st.saving = true; st.again = false;
  st.home.updatedAt = Date.now();
  const doc = JSON.parse(JSON.stringify(st.home)), key = `${st.share.owner}/${st.id}`;
  S.cloud.sharing.save(st.share.owner, st.id, doc, st.rev).then((r) => {
    st.rev = r.rev;
    const e = S.shared.get(key); if (e) { e.home = doc; e.rev = r.rev; }
    if (studio === st && !st.again) { st.saveText = 'Saved'; render(); }
  }, (e) => {
    if (e && e.code === 'conflict') { trackFail('save_conflict'); st.conflict = e.body || {}; notSaved(st); if (studio === st) showConflict(st, st.conflict); return; }
    if (e && (e.status === 403 || e.status === 404)) { lostAccess(st, e.status); return; }
    trackFail('save_failed');
    if (studio === st) { st.saveText = 'Not saved yet'; render(); }
    toast('Couldn’t save just now. Your changes are kept on this page; they’ll save with the next change.');
  }).finally(() => { st.saving = false; if (st.again && !st.conflict && !st.lost) saveShared(st); });
}
/* Its owner took away your editing (you can still look at it, or not even that) or deleted it while you were changing it. */
function lostAccess(st, status) {
  st.lost = true;
  toast(status === 404 ? 'Its owner deleted this home.' : 'Its owner changed what you can do here: your last changes weren’t saved.');
  if (studio !== st) return;
  if (status === 404) { S.shared.delete(`${st.share.owner}/${st.id}`); closeStudio(); } else openShared(st.share.owner, st.id);
}
/* Someone saved this home after this page opened it: another of your devices or tabs, or someone you share it with. Nothing more is
   saved until the person chooses: open the newer one, or keep theirs (the newer one becomes a version, so nothing is lost). */
function showConflict(st, newer) {
  if (studio !== st || dialogStack.length) return;
  // two choices and no third: closing it any other way (Escape) keeps yours, as Keep mine does
  showDialog(({ close }) => (
    <KoboDialog title="This home changed somewhere else" onClose={() => { close(); keepMine(st); }} cancel="Keep mine" area="conflict"
      primary={<Button variant="contained" onClick={() => { close(); takeTheirs(st, newer); }}>Open the newer one</Button>}>
      <Typography>{`${str(newer.savedByName, 60) || 'Someone'} saved it ${newer.updatedAt ? ago(newer.updatedAt) : 'just now'}, after this page opened it.`}</Typography>
      <Typography color="text.secondary">Your changes since then aren’t saved. If you keep yours, the other one stays in Versions, so nothing is lost.</Typography>
    </KoboDialog>
  ));
}
function takeTheirs(st, newer) {
  let doc = null; try { doc = JSON.parse(newer.doc); } catch (e) {}
  if (!doc) { toast('Couldn’t open the newer one. Reload the page.'); return; }
  const roomId = st.room && st.room.id, rev = num(newer.rev, 0, 1e12, 0);
  if (st.share) {
    st.conflict = null; st.rev = rev; st.home = cleanHome(doc); st.focus = roomId;
    const e = S.shared.get(`${st.share.owner}/${st.id}`); if (e) { e.home = st.home; e.rev = rev; }
    if (studio === st) openStudio(st);
  } else {
    conflicted.delete(st.id);
    S.cloud.sharing.adopt(st.id, doc, rev);                       // S.drafts follows, through the drafts listener
    if (studio === st) openEditor(st.id, roomId);
  }
  toast('This is the newer one.');
}
async function keepMine(st) {
  const owner = st.share ? st.share.owner : S.uid, base = st.share ? st.rev : S.cloud.sharing.rev(st.id);
  st.home.updatedAt = Date.now();
  try {
    const r = await S.cloud.sharing.save(owner, st.id, JSON.parse(JSON.stringify(st.home)), base, true);
    if (st.share) { st.conflict = null; st.rev = r.rev; } else conflicted.delete(st.id);
    if (studio === st) { st.saveText = 'Saved'; render(); }
    toast('Kept yours. The other one is in Versions.');
  } catch (e) {
    if (e && e.code === 'conflict') { if (st.share) st.conflict = e.body || {}; else conflicted.set(st.id, e.body || {}); showConflict(st, e.body || {}); return; }
    trackFail('save_failed'); toast('Couldn’t save just now. Try again.');
  }
}
/* An own home's refused save (saveDraft, app-data.js): ask, if it's the one open; otherwise its newer version simply wins. */
onSaveConflict = (id, newer) => {
  if (studio && !studio.share && !studio.version && studio.id === id) { notSaved(studio); showConflict(studio, newer); return; }
  let doc = null; try { doc = JSON.parse(newer.doc); } catch (e) {}
  if (doc) { conflicted.delete(id); S.cloud.sharing.adopt(id, doc, num(newer.rev, 0, 1e12, 0)); }
};

/* ---------- What the room tells the studio (engine.js, engineHooks) ---------- */
engineHooks.onChange = () => { changed(false); };
engineHooks.onRoomTap = (id) => { if (studio) focusRoom(id); };
engineHooks.onRoomMoved = (id, done) => { if (done) changed(false); };
/* A piece selected (on the way down, in the tree): its panel opens, and the tree marks it. */
engineHooks.onSelect = () => { render(); };
/* A tap, not a drag, on a piece raises the sheet to show its panel; dragging it leaves the sheet where it is, so the room doesn't
   slide under the finger. */
engineHooks.onItemTap = () => { if (studio && selId) raiseSheet(); };
engineHooks.onLocked = (what) => toast(what === 'piece' ? 'It’s locked in place. Untick Lock in place in its panel to move it.'
  : 'This room’s measurements are locked. Untick Lock the measurements on its Name and size page to move it.');
/* A wall, a window, door or radiator, or a moulding tapped in the room opens its page (and raises the sheet on phones). */
function openNodeFromRoom(roomId, node) {
  if (!studio || studio.mode !== 'edit') return;
  if (!studio.room || studio.room.id !== roomId) focusRoom(roomId);
  if (selId) selectItem(null);           // its page, not the piece's panel
  setNode(node); studio.tab = 'room'; studio.paneTop = (studio.paneTop || 0) + 1;
  render(); raiseSheet();
}
engineHooks.onWall = (roomId, wid) => openNodeFromRoom(roomId, 'wall:' + wid);
engineHooks.onOpening = (roomId, id) => openNodeFromRoom(roomId, 'op:' + id);
engineHooks.onFrame = (roomId, id) => openNodeFromRoom(roomId, 'frame:' + id);
/* One dragged along the walls and let go: saved, and its page shows where it is now. The sheet stays where it was. */
engineHooks.onOpMoved = (roomId, id) => { if (!studio || !studio.room || studio.room.id !== roomId) return; setNode('op:' + id); studio.tab = 'room'; changed(false); };
engineHooks.onFrameMoved = (roomId, id) => { if (!studio || !studio.room || studio.room.id !== roomId) return; setNode('frame:' + id); studio.tab = 'room'; changed(false); };
/* Empty floor tapped on a phone: whatever was picked is let go (a piece, a wall's page) and the sheet goes back down. */
engineHooks.onBlankTap = () => {
  if (!studio || !studioPhone()) return;
  const k = studio.node ? studio.node.split(':')[0] : '';
  if (['wall', 'part', 'frames', 'rail', 'op'].includes(k)) studio.node = null;
  sheetTo('low');
};
engineHooks.onMode = () => render();

/* ---------- Tools ---------- */
/* Measure and Paint are toggles: tapping the one that's on goes back to selecting (as does its panel's ×), and so is the chat's pin
   (Spot, ask.jsx), which a tap in the room ends. */
function useTool(t) {
  studio.measure = [];                // before setTool: it clears the selection, which redraws the panel
  if (!studio.paint) studio.paint = { surfaces: [], ...PAINT_GUESS };
  setTool(t);
  if (t !== 'select' && studioPhone() && sheet.at !== 'low') sheetTo('low');      // the room free to tap; the sheet's line keeps the result
  render();
}
function studioHint() {
  const r = studio.room, edit = studio.mode === 'edit', h = studio.home;
  return tool === 'spot' ? 'Tap the place: the floor, a wall or a piece · drag to look around'
    : tool === 'measure' ? 'Tap a face, then a second one · drag to look around'
    : tool === 'paint' ? 'Tap walls or furniture to add them · tap again to take one off'
      : !r ? (edit && h.rooms.length > 1 ? 'Tap a room to work on it on its own · in Plan view, drag rooms to arrange them' : 'Tap a room to see it on its own · drag to look around')
        : edit ? 'Drag furniture, windows and doors to move them · tap a wall to change its finish · drag empty space to look around' : 'Drag to look around · tap a piece of furniture to see what it is';
}
/* The round buttons have their names beside them on the first visit, until one is tapped or a few seconds pass. */
let namesTimer = 0, studioNamed = false;
function nameTools() {
  try { if (localStorage.getItem('kobo-tools-named') === '1' || localStorage.getItem('nido-tools-named') === '1') return; } catch (e) { return; }      // FROM_NIDO
  studioNamed = true; render();
  clearTimeout(namesTimer); namesTimer = setTimeout(endNames, 6000);
}
function endNames() {
  clearTimeout(namesTimer);
  if (!studioNamed) return;
  studioNamed = false; render();
  try { localStorage.setItem('kobo-tools-named', '1'); } catch (e) {}
}

/* ---------- The panel's tabs and the sheet's line ---------- */
function studioTabs() {
  const r = studio.room, edit = studio.mode === 'edit';
  const tabs = !edit ? [['list', r ? 'In this room' : 'In this home']] : r ? [['room', 'Room'], ['list', 'Shopping']] : [['flat', 'Rooms'], ['list', 'Shopping']];
  if (chatOn()) tabs.push(['ask', 'Ask Kobo']);                 // ask.jsx: in edit mode, when the AI is on
  if (!tabs.some(([k]) => k === studio.tab)) studio.tab = tabs[0][0];
  return tabs;
}
/* The sheet's line when it rests low: what's open and its gist. */
function peekInfo() {
  const st = studio, h = st.home, r = st.room;
  if (tool === 'spot') return ['Pick a place', 'Tap the floor, a wall or a piece'];
  if (tool === 'measure') { const [a, b] = st.measure || []; return ['Measure', !a ? 'Tap a face, then a second one' : !b ? 'Now tap the second face' : uLen(measureBetween(a, b).d)]; }
  if (tool === 'paint') {
    const p = paintSums(), n = p.rows.length;
    return ['Paint', n ? `${plural(n, 'surface')} · ${plural(p.tins, 'tin')} of ${uVol(st.paint.tinL)}` : 'Tap walls or furniture to add them'];
  }
  const f = selId && findItem(selId);
  if (f) return [f.it.p.name, uDims(f.it.p.w, f.it.p.d, f.it.p.h)];
  if (st.tab === 'list') return [st.mode === 'edit' ? 'Shopping' : r ? 'In this room' : 'In this home', `${euro(shopping(h).total)} in all`];
  if (st.tab === 'ask') { const A = chatState(), last = A.log[A.log.length - 1]; return ['Ask Kobo', A.busy ? 'Working it out…' : last ? last.say : 'Ask about this home']; }
  if (st.tab === 'flat' || !r) return ['Rooms', `${plural(h.rooms.length, 'room')} · ${uArea(homeArea(h), 0)}`];
  if (!st.node) return ['Room', `${sizeText(r)} · ${uLen(r.h)} high · ${plural(pieceCount(r), 'piece')}`];
  return [nodeName(st.node), nodeSummary(st.node)];
}

/* ---------- Layout: the part of the room the panels leave clear, and the sheet ----------
   The camera keeps the room clear of the top bar, and of the side panel or the sheet (setPads, engine.js). how: 'instant' (opening,
   a resize), 'live' (the sheet following a finger), or nothing (it glides). A sheet higher than half covers the room anyway, so the
   room stays framed for half. */
const studioEls = { bar: null, side: null };
const sheet = { at: 'low', px: null };
function sheetHeights() {
  const H = window.innerHeight, top = studioEls.bar ? studioEls.bar.getBoundingClientRect().bottom : 64;
  const low = 96, half = Math.max(low + 120, Math.round(H * 0.46));
  return { low, half, full: Math.max(half, Math.round(H - top - 8)) };
}
function syncPads(how, sheetPx) {
  if (!studio) return;
  const top = Math.round((studioEls.bar ? studioEls.bar.getBoundingClientRect().bottom : 64) + 8);
  if (!studioPhone()) { setPads(studioEls.side ? Math.round(studioEls.side.getBoundingClientRect().right + 12) : 0, top, 0, how); return; }
  const hs = sheetHeights();
  setPads(0, top, Math.min(sheetPx ?? hs[sheet.at], hs.half), how);
}
function sheetTo(s, how) {
  sheet.at = s; sheet.px = null;
  render();
  requestAnimationFrame(() => syncPads(how));
}
const raiseSheet = () => { if (studioPhone() && sheet.at === 'low') sheetTo('half'); };

/* ---------- The studio's chrome ---------- */
/* The studio follows the address: a home's opens it (a link, Forward, the page loaded again), and any other closes it, but for a
   guide's, which opens over it (a KALLAX's, from a project made with one). Back with a dialog or a guide open over the home closes only that, and the home keeps its place. */
function StudioHost({ route }) {
  const on = useKobo() >= 0 && S.connected, a = route.studio, wait = !!a && a.kind === 'edit' && !S.ready.drafts;
  useEffect(() => {
    const now = parseRoute().studio, h = hashNow();        // as it is, which may be ahead of route
    if (!now) {
      studioLeft = null;
      if (!studio || parseRoute().guide) return;
      const guide = asmNow && !asmNow.kit.route;
      if ((h || 'explore') === studio.under && (guide || dialogStack.length)) { if (dialogStack.length) closeAllDialogs(); else closeAssembly(); studioGo(studio); return; }
      if (guide) asmNow = null;
      closeStudio(true);
      return;
    }
    if ((studio && studioHash(studio) === h) || !on || wait || studioLeft === h) return;
    if (studio && studio.mode === 'edit') flushSave();
    if (now.kind === 'home') openViewer(now.owner, now.id, h);
    else if (now.kind === 'shared') openShared(now.owner, now.id, h);
    else if (S.drafts.has(now.id)) openEditor(now.id);
    else studioMissing(S.cloud && !S.uid ? 'Sign in to open your home.' : 'That home isn’t in My homes.');
  }, [route, on, wait]);
  return studio ? <Studio /> : null;
}
/* A round button over the room: white, with a shadow; a toggle when pressed is given. */
function RoundButton({ label, onClick, pressed, primary, disabled, children, named, tipSide = 'left', ga }) {
  const btn = (
    <IconButton aria-label={label} aria-pressed={pressed === undefined ? undefined : !!pressed} onClick={(e) => { endNames(); onClick && onClick(e); }} disabled={disabled} data-ga={ga}
      sx={{ width: 44, height: 44, bgcolor: primary ? 'primary.main' : pressed ? 'primary.light' : 'background.paper', color: primary ? 'primary.contrastText' : pressed ? 'primary.main' : 'text.primary',
        boxShadow: K.elev, '&:hover': { bgcolor: primary ? 'primary.dark' : pressed ? 'primary.light' : K.surface2 }, '&.Mui-disabled': { bgcolor: 'background.paper', opacity: 0.5 } }}>
      {children}
    </IconButton>
  );
  return (
    <Box sx={{ position: 'relative', display: 'flex', alignItems: 'center', flexDirection: tipSide === 'left' ? 'row-reverse' : 'row', gap: 2 }}>
      {disabled ? btn : <Tooltip title={named ? '' : label} placement={tipSide}>{btn}</Tooltip>}
      {named && <Paper sx={{ px: 2.5, py: 1, borderRadius: 999, boxShadow: K.elev, fontSize: 13, fontWeight: 700, whiteSpace: 'nowrap' }}>{label}</Paper>}
    </Box>
  );
}
function Studio() {
  useKobo();
  const st = studio, phone = useMediaQuery('(max-width:760px)');
  useEffect(() => {                            // the room keeps clear of the panels; a resize frames it again
    const on = () => syncPads('instant');
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  useLayoutEffect(() => { syncPads(st.padsDone ? undefined : 'instant'); st.padsDone = true; });
  useEffect(() => { syncWallMark(); });
  if (st.room) { ctx(st.room); setNode(st.node); }
  const tabs = studioTabs(), props = propsShown();
  return (
    <Box data-area="studio" sx={{ position: 'fixed', inset: 0, zIndex: 1250, pointerEvents: 'none', '& > *': { pointerEvents: 'auto' } }}>
      <StudioBar />
      <StudioView />
      {phone ? <StudioSheet tabs={tabs} props={props} /> : (
        <>
          <Paper ref={(el) => { studioEls.side = el; }} component="aside" aria-label="Room panel"
            sx={{ position: 'absolute', left: 12, top: 76, bottom: 12, width: 360, borderRadius: '14px', boxShadow: K.elev, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <StudioTabs tabs={tabs} />
            <StudioPane />
          </Paper>
          {props && (
            <Paper component="section" aria-label="Selected" sx={{ position: 'absolute', right: 68, top: 76, width: 340, maxHeight: 'calc(100% - 88px)', overflow: 'auto', borderRadius: '14px', boxShadow: K.elev }}>
              <StudioProps />
            </Paper>
          )}
          <Typography variant="body2" sx={{ position: 'absolute', left: 384, right: 68, bottom: 16, textAlign: 'center', color: 'text.secondary', pointerEvents: 'none', textShadow: '0 1px 0 rgba(255,255,255,.8)' }}>{studioHint()}</Typography>
        </>
      )}
    </Box>
  );
}
/* The top bar: back and the looks at the left, the name (a menu of the home's rooms when it has several) with what's saved or whose
   it is under it in the middle of the window, its text centred, and at the right the actions: undo and redo while you edit, ⋯, and
   the one main action (Publish, Copy to my homes, Restore).
   Three columns: the two outer ones share what's left equally, so the name stays centred until one side needs more room, then gives
   way to the other side and shortens with an ellipsis. On a phone, while you edit, undo and redo sit at the bottom left over the room
   (StudioView), so the name fits on the top row between back and ⋯ (the owner, 2026-12-03); looking at someone's home or a version, the
   buttons at the right leave no room for it, so it takes a second row of its own, centred on the window (the round buttons at the
   right start below it: StudioView). */
const studioNameOnTop = (phone) => !phone || (studio.mode === 'edit' && !studio.version);
function StudioBar() {
  const st = studio, h = st.home, r = st.room, edit = st.mode === 'edit', phone = useMediaQuery('(max-width:760px)'), row2 = !studioNameOnTop(phone);
  const stale = st.share ? !!st.conflict : conflicted.has(st.id);
  const sub = st.version ? `As it was ${whenText(st.version.at)}`
    : edit ? `${st.share ? `${st.share.ownerName}’s · ` : ''}${st.saveText || (stale ? 'Not saved: it changed somewhere else' : S.local ? 'Saved in this browser' : 'Saved')}`
      : st.share ? `${st.share.ownerName}’s · you can look` : null;
  const chip = { display: 'flex', alignItems: 'center', borderRadius: 999, boxShadow: K.elev, bgcolor: 'background.paper', minWidth: 0 };
  const nameSelect = (value, onChange, options, label, title, line, centred) => (
    <Box sx={{ ...chip, position: 'relative', px: 4, py: 1, minHeight: 44, flexDirection: 'column', alignItems: centred ? 'center' : 'flex-start', justifyContent: 'center', textAlign: centred ? 'center' : 'left',
      maxWidth: phone ? 'min(280px, 100%)' : 'min(320px, 100%)', ...(centred && { gridColumn: row2 ? '1 / -1' : 2, gridRow: row2 ? 2 : 1, justifySelf: 'center' }) }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0, maxWidth: '100%' }}>
        <Typography sx={{ fontWeight: 700, fontSize: 15, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</Typography>
        {options && <ChevronDownIcon size={16} style={{ flexShrink: 0 }} />}
      </Stack>
      {line}
      {options && (
        <Box component="select" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}
          sx={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer', width: '100%', font: 'inherit' }}>
          {options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </Box>
      )}
    </Box>
  );
  const line = sub ? <Typography variant="caption" color="text.secondary" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '100%' }}>{sub}</Typography>
    : !edit && !st.share && !st.version ? <Box sx={{ fontSize: 12, '& a': { fontSize: 12 } }}><StudioOwner /></Box> : null;
  return (
    <Box ref={(el) => { studioEls.bar = el; }} sx={{ position: 'absolute', top: 12, left: 12, right: 12, display: 'grid', alignItems: 'center', columnGap: 2, rowGap: 2,
      gridTemplateColumns: '1fr minmax(0, auto) 1fr', pointerEvents: 'none', '& > *': { pointerEvents: 'auto' } }}>
      <Stack direction="row" spacing={2} sx={{ gridColumn: 1, justifySelf: 'start', alignItems: 'center', maxWidth: '100%' }}>
        <RoundButton label="Back" onClick={closeStudio} tipSide="bottom" ga="st-back"><ArrowLeftIcon size={20} /></RoundButton>
        {h.looks && !phone && nameSelect(h.look, (v) => useLook(v), h.looks.map(l => [l.id, l.name]), 'Look to show', (h.looks.find(l => l.id === h.look) || h.looks[0]).name,
          <Typography variant="caption" color="text.secondary">Look</Typography>)}
      </Stack>
      {nameSelect(r ? r.id : '', (v) => focusRoom(v || null), h.rooms.length > 1 ? [['', 'Whole home'], ...h.rooms.map(x => [x.id, x.name])] : null, 'Room to show', r ? r.name : h.name, line, true)}
      <Box sx={{ gridColumn: 3, justifySelf: 'end' }}><StudioActions /></Box>
    </Box>
  );
}
/* Whose published home it is: their chip, linking to their page. */
function StudioOwner() {
  const sum = (S.homes.get(studio.owner) || []).find(s => s.id === studio.id);      // the published list says when it's Kobo's
  const x = { type: 'home', owner: studio.owner, id: studio.id, r: { house: !!(sum && sum.house) && piecesOn() } };
  return <AuthorChip x={x} />;
}
const whenText = (t) => new Date(t).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const dateText = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
function StudioActions() {
  const st = studio, h = st.home, edit = st.mode === 'edit', phone = useMediaQuery('(max-width:760px)');
  const [anchor, setAnchor] = useState(null), [armed, setArmed] = useState(null), [busy, setBusy] = useState(false);
  const cloud = !!(S.cloud && S.cloud.sharing && S.uid && !S.local), canPub = !S.local && S.db;
  const more = [];
  const add = (id, label, act, danger) => more.push({ id, label, act, danger });
  if (S.cloud && !st.share && !st.version && (edit ? h.published && S.uid : true)) add('st-link', 'Copy its link', () => copyHomeLink(edit ? S.uid : st.owner, st.id));
  if (st.version) add('st-copy2', 'Copy to my homes', copyToMine);
  else if (edit && cloud && !st.share) { add('st-share', 'Share…', () => shareDialog(st)); add('st-vers', 'Versions', () => versionsDialog(st)); }
  else if (edit && st.share) { add('st-vers', 'Versions', () => versionsDialog(st)); add('st-copy2', 'Copy to my homes', copyToMine); }
  if (edit && !st.share && !st.version && S.assets) add('st-cover', 'Use this view as its picture', useViewAsCover);
  if (edit && !st.version) {
    add('st-look-new', 'New look…', () => lookNameDialog(null));
    if (h.looks) {
      add('st-look-cmp', 'Compare looks', compareLooks);
      add('st-look-ren', 'Rename this look…', () => lookNameDialog(h.looks.find(l => l.id === h.look)));
      add('st-look-del', 'Delete this look', deleteLook, true);
    }
  } else if (h.looks) add('st-look-cmp', 'Compare looks', compareLooks);
  if (h.looks && phone) for (const l of h.looks) if (l.id !== h.look) add('st-look-' + l.id, `Open the look ${l.name}`, () => useLook(l.id));
  if (S.downloads) add('st-dl', 'Download', () => { flushSave(); exportHome(h); });
  add('st-units', 'Units…', () => unitsDialog());
  if (S.cloud && S.cloud.feedback) add('st-feedback', 'Send feedback…', () => feedbackDialog());
  if (edit && !st.share && !st.version) {
    if (h.published && S.isAdmin) add('st-feature', 'Feature on Explore…', () => featureDialog({ kind: 'home', owner: S.uid, id: st.id, name: h.name }));
    // an admin's home can go out as Kobo's own (an example room): kept with the home, it shows from its next publish
    if (S.isAdmin && piecesOn()) add('st-kobo', h.asKobo ? 'Publish under my name' : 'Publish as Kobo', () => {
      if (h.asKobo) delete h.asKobo; else h.asKobo = true;
      changed();
      toast(h.asKobo ? `It shows as Kobo’s ${h.published ? 'from its next update in Explore' : 'when you publish it'}.` : `It shows under your name ${h.published ? 'from its next update in Explore' : 'when you publish it'}.`);
    });
    if (h.published) add('st-unpub', 'Take out of Explore', async () => { try { await unpublish(st.id); toast('Taken out of Explore. It’s still in My homes.'); } catch (er) { toast('Couldn’t unpublish. Try again.'); } render(); });
  }
  if (!edit && !st.version && !st.share && S.isAdmin) {
    add('st-feature', 'Feature on Explore…', () => featureDialog({ kind: 'home', owner: st.owner, id: st.id, name: h.name }));
    if (st.owner !== S.uid) add('st-remove', 'Remove from Explore', async () => { try { await unpublish(st.id, st.owner); toast('Removed from Explore.'); closeStudio(); } catch (er) { toast('Couldn’t remove it.'); } }, true);
  }
  const pick = (m) => {
    if (m.danger && armed !== m.id) { setArmed(m.id); return; }       // these ask again, so the menu stays open
    setAnchor(null); setArmed(null); m.act();
  };
  const publishIt = async () => {
    setBusy(true); st.saveText = 'Publishing…'; selectItem(null); render();
    try {
      const picked = !!h.coverPicked;
      await publish(st.id, h, picked ? null : await captureCover());
      track('publish', { content_type: 'home', rooms: h.rooms.length });
      const lk = h.looks && h.looks.find(l => l.id === h.look);        // one look goes to Explore: the one you're in
      toast(`${lk ? `Published as the look ${lk.name}; the others stay with you.` : 'Published.'} ${picked ? 'It’s in Explore with the picture you chose.' : 'It’s in Explore with a picture of this view.'}${S.cloud ? ' Copy its link from the menu.' : ''}`);
    } catch (er) { trackFail('publish_failed'); toast('Couldn’t publish. Check your access and try again.'); }
    st.saveText = null; setBusy(false); render();
  };
  const pub = h.published ? 'Update in Explore' : 'Publish';
  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flexShrink: 0 }}>
      {edit && !st.version && !phone && <UndoRedo />}
      {!edit && !st.share && !st.version && <SaveButton kind="home" owner={st.owner} id={st.id} sx={{ width: 44, height: 44, boxShadow: K.elev }} />}
      {more.length > 0 && (
        <>
          <RoundButton label="More" onClick={(e) => { setAnchor(e.currentTarget); setArmed(null); }} tipSide="bottom" ga="st-more"><MoreHorizontalIcon size={20} /></RoundButton>
          <Menu anchorEl={anchor} open={!!anchor} onClose={() => { setAnchor(null); setArmed(null); }} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }} sx={{ zIndex: 1300 }} slotProps={{ paper: { 'data-area': 'studio-menu' } }}>
            {more.map(m => <MenuItem key={m.id} data-ga={m.id} onClick={() => pick(m)} sx={m.danger ? { color: 'error.main' } : undefined}>
              {m.danger && armed === m.id ? (m.id === 'st-look-del' ? 'Click again to delete it' : 'Click again to remove') : m.label}</MenuItem>)}
          </Menu>
        </>
      )}
      {st.version ? <Button variant="contained" onClick={() => { setBusy(true); restoreVersion(st.version.back, st.version.at).finally(() => setBusy(false)); }} disabled={busy} data-ga="st-restore">{phone ? 'Restore' : 'Restore this version'}</Button>
        : edit && st.share ? null
          : edit ? <RoundButton label={canPub ? pub : S.cloud && !S.uid ? 'Sign in to publish' : 'Publishing needs Contributor access'} primary disabled={!canPub || busy} onClick={publishIt} tipSide="bottom" ga="st-pub"><ArrowUpIcon size={20} /></RoundButton>
            : <Button variant="contained" onClick={copyToMine} data-ga="st-copy" sx={{ boxShadow: K.elev }}>{phone ? 'Copy' : 'Copy to my homes'}</Button>}
    </Stack>
  );
}
/* Undo and redo, one pill: in the top bar on a computer, at the bottom left over the room on a phone (StudioView). */
function UndoRedo() {
  return (
    <Stack direction="row" role="group" aria-label="Undo and redo" sx={{ borderRadius: 999, boxShadow: K.elev, bgcolor: 'background.paper', p: 0.5 }}>
      <Tooltip title="Undo"><span><IconButton aria-label="Undo" disabled={!canUndo()} onClick={() => histStep(true)} data-ga="st-undo"><Undo2Icon size={20} /></IconButton></span></Tooltip>
      <Tooltip title="Redo"><span><IconButton aria-label="Redo" disabled={!canRedo()} onClick={() => histStep(false)} data-ga="st-redo"><Redo2Icon size={20} /></IconButton></span></Tooltip>
    </Stack>
  );
}
/* A published home's address, to send to someone: it opens for anyone, signed in or not. */
function copyHomeLink(owner, id) {
  const url = `${location.origin}${location.pathname}#home=${owner}/${id}`;
  navigator.clipboard.writeText(url).then(() => toast('Link copied. Anyone can open it.'), () => toast(url));
}
/* Someone's published home, one shared with you, or a version, as a home of your own to change. */
async function copyToMine() {
  const st = studio; if (!st) return;
  if (st.mode === 'edit') flushSave();
  const id = newId('r'), copy = cleanHome(JSON.parse(JSON.stringify(st.home)));
  copy.name = ('Copy of ' + st.home.name).slice(0, 60); copy.published = false; copy.cover = null; delete copy.coverPicked; delete copy.asKobo; unlinkPieces(copy); copy.recent = [];
  copy.from = { owner: st.owner || S.uid, id: st.id, name: st.home.name };
  await saveDraft(id, copy); track('home_start', { method: 'copy' }); toast('Copied to My homes. Change the sizes to match yours.'); openEditor(id);
}
/* This view, as the home's picture: in My homes now, in Explore from its next publish. */
async function useViewAsCover() {
  const st = studio; selectItem(null);
  try {
    const up = await S.assets.upload(await captureCover(), { type: 'image/jpeg' });
    if (studio !== st || st.mode !== 'edit') return;
    st.home.cover = up.id; st.home.coverPicked = true; changed();
    toast(st.home.published ? 'This view is its picture now. Update it in Explore to show it there too.' : 'This view is its picture now, in My homes and when you publish it.');
  } catch (er) { toast('Couldn’t keep the picture. Try again.'); }
}
/* ---------- Looks (app-data.js): switching, and deleting the one open ---------- */
/* After the look changes (another opened, a new one, one deleted): the room is drawn again, the panel goes back to the room (a
   moulding or a piece open there belonged to the other look), undo starts again (its steps were the other look's) and the home is
   saved. A home only looked at (shared to look at, a version) changes here only. */
function lookChanged() {
  const st = studio; if (!st) return;
  selectItem(null); st.node = null;
  if (st.mode === 'edit') changed(true); else buildRoom();
  histReset();
  render();
}
function useLook(id) { if (studio && switchLook(studio.home, id)) lookChanged(); }
function deleteLook() {
  const h = studio.home, gone = h.looks.find(l => l.id === h.look);
  dropLook(h, h.look); lookChanged();
  toast(h.looks ? `Deleted the look ${gone.name}.` : `Deleted the look ${gone.name}. The home has one look again.`);
}
/* Over the room, at the right: Plan view (3D when it's off), the evening light and the tools; Fit at the bottom right, and on a
   phone while you edit, undo and redo at the bottom left, above the sheet as Fit is. */
function StudioView() {
  const st = studio, named = studioNamed, phone = useMediaQuery('(max-width:760px)');
  const above = { position: 'absolute', bottom: { xs: 'calc(var(--sheet-h, 96px) + 12px)', sm: 12 } };
  return (
    <>
      {/* Below the top bar, which ends at about 61 and, on a phone with the name on a row of its own, at about 113 */}
      <Stack spacing={2} sx={{ position: 'absolute', right: 12, top: studioNameOnTop(phone) ? 76 : 128, alignItems: 'flex-end' }}>
        <RoundButton label="Plan view" pressed={mode === 'plan'} onClick={() => setMode(mode === 'plan' ? '3d' : 'plan')} named={named} ga="v-plan"><Grid2x2Icon size={20} /></RoundButton>
        <RoundButton label="Evening light" pressed={!!st.home.evening} onClick={() => { st.home.evening = !st.home.evening; syncLamps(); changed(false); render(); }} named={named} ga="t-eve">
          <MoonIcon size={20} fill={st.home.evening ? 'currentColor' : 'none'} /></RoundButton>
        <Stack spacing={2} role="group" aria-label="Tools" sx={{ alignItems: 'flex-end' }}>
          <RoundButton label="Measure" pressed={tool === 'measure'} onClick={() => useTool(tool === 'measure' ? 'select' : 'measure')} named={named} ga="measure"><RulerIcon size={20} /></RoundButton>
          <RoundButton label="Paint" pressed={tool === 'paint'} onClick={() => useTool(tool === 'paint' ? 'select' : 'paint')} named={named} ga="paint"><PaintBucketIcon size={20} /></RoundButton>
        </Stack>
      </Stack>
      {phone && st.mode === 'edit' && !st.version && <Box sx={{ ...above, left: 12 }}><UndoRedo /></Box>}
      <Box sx={{ ...above, right: 12 }}>
        <RoundButton label="Fit the room in view" onClick={() => resetView(true)} ga="st-fit"><FocusIcon size={20} /></RoundButton>
      </Box>
    </>
  );
}
function StudioTabs({ tabs, onPointerDown }) {
  const st = studio;
  return (
    <Tabs value={st.tab} onChange={(e, v) => { if (v === 'room' && st.tab === 'room') st.node = null; st.tab = v; render(); }} variant="fullWidth"
      onPointerDown={onPointerDown} sx={{ borderBottom: 1, borderColor: 'divider', flexShrink: 0, px: 2 }}>
      {tabs.map(([k, n]) => <Tab key={k} value={k} label={n} data-tab={k}
        onClick={() => { if (k === 'room' && st.tab === 'room' && st.node) { st.node = null; render(); } }} />)}
    </Tabs>
  );
}
/* The panel's page: the home's rooms, the room (room.jsx), the shopping list (list.jsx) or Ask Kobo (ask.jsx). */
function StudioPane() {
  const st = studio, ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.scrollTop = 0; if (st.tab === 'ask') chatToEnd(); }, [st.tab, st.node, st.paneTop, st.room && st.room.id]);
  return (
    <Box ref={ref} sx={{ flex: 1, minHeight: 0, overflowY: 'auto', p: 5, display: 'flex', flexDirection: 'column', gap: 4 }}>
      {st.tab === 'flat' ? <FlatPane /> : st.tab === 'room' ? <RoomPane /> : st.tab === 'ask' ? <ChatPane /> : <ListPane />}
    </Box>
  );
}
/* On phones the panel is a sheet at the bottom that rests low (its handle and one line), half or full. Tapping the handle steps it
   up (low, half, full, then low again); the line opens it to half. Dragging the handle, the line or the tabs moves it with the
   finger; let go and it rests at the nearest height, or the next one along after a quick flick. A piece's or a tool's panel takes
   the place of the tabs. */
function StudioSheet({ tabs, props }) {
  const el = useRef(null), drag = useRef(null);
  const hs = sheetHeights(), px = sheet.px ?? hs[sheet.at];
  useLayoutEffect(() => { document.documentElement.style.setProperty('--sheet-h', px + 'px'); });
  useEffect(() => () => document.documentElement.style.removeProperty('--sheet-h'), []);
  const down = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    drag.current = { id: e.pointerId, y0: e.clientY, h0: el.current.getBoundingClientRect().height, hs: sheetHeights(), moved: false, trail: [[e.timeStamp, e.clientY]], target: e.currentTarget };
  };
  useEffect(() => {
    const move = (e) => {
      const d = drag.current; if (!d || e.pointerId !== d.id) return;
      const dy = e.clientY - d.y0;
      if (!d.moved) { if (Math.abs(dy) < 6) return; d.moved = true; try { d.target.setPointerCapture(e.pointerId); } catch (er) {} }
      const h = clamp(d.h0 - dy, d.hs.low, d.hs.full);
      el.current.style.height = h + 'px'; el.current.style.transition = 'none';
      document.documentElement.style.setProperty('--sheet-h', h + 'px');
      d.trail.push([e.timeStamp, e.clientY]); if (d.trail.length > 5) d.trail.shift();
      syncPads('live', h);
    };
    const up = (e) => {
      const d = drag.current; if (!d || e.pointerId !== d.id) return;
      drag.current = null;
      if (!d.moved) return;                                  // a tap: the button's own click deals with it
      const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
      window.addEventListener('click', swallow, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
      const now = el.current.getBoundingClientRect().height, [t0, y0] = d.trail[0], v = (e.clientY - y0) / Math.max(1, e.timeStamp - t0);   // px per ms, down is +
      const order = ['low', 'half', 'full'], hs2 = d.hs;
      let s = order.reduce((a, b) => (Math.abs(hs2[b] - now) < Math.abs(hs2[a] - now) ? b : a));
      if (Math.abs(v) > 0.45) s = v < 0 ? order.find(k => hs2[k] > now + 1) || 'full' : [...order].reverse().find(k => hs2[k] < now - 1) || 'low';
      el.current.style.transition = ''; el.current.style.height = '';
      sheetTo(s);
    };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
  }, []);
  const [t, s] = peekInfo(), low = sheet.at === 'low';
  return (
    <Paper ref={(x) => { el.current = x; studioEls.side = x; }} component="aside" aria-label="Room panel"
      sx={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: px, transition: 'height .28s cubic-bezier(.2,.8,.2,1)', borderRadius: '16px 16px 0 0', boxShadow: '0 -4px 24px rgba(17,17,17,.10)',
        display: 'flex', flexDirection: 'column', overflow: 'hidden', pb: 'env(safe-area-inset-bottom)' }}>
      <ButtonBase onPointerDown={down} onClick={() => sheetTo(sheet.at === 'low' ? 'half' : sheet.at === 'half' ? 'full' : 'low')} data-ga="st-grab"
        aria-label={sheet.at === 'low' ? 'Open the panel' : sheet.at === 'half' ? 'Open the panel fully' : 'Lower the panel'} sx={{ height: 24, width: '100%', flexShrink: 0, touchAction: 'none' }}>
        <Box sx={{ width: 40, height: 5, borderRadius: 999, bgcolor: 'divider' }} />
      </ButtonBase>
      {low ? (
        <ButtonBase onPointerDown={down} onClick={() => sheetTo('half')} data-ga="st-peek" sx={{ px: 5, pb: 4, justifyContent: 'space-between', textAlign: 'left', touchAction: 'none', gap: 3 }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography sx={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s}</Typography>
          </Box>
          <ChevronUpIcon size={18} />
        </ButtonBase>
      ) : props ? <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}><StudioProps /></Box> : (
        <>
          <StudioTabs tabs={tabs} onPointerDown={down} />
          <StudioPane />
        </>
      )}
    </Paper>
  );
}

/* ---------- The Rooms tab: the home's name and its rooms ---------- */
function FlatPane() {
  const h = studio.home;
  return (
    <>
      <StudioText label="Home name" value={h.name} maxLength={60} onChange={(v) => { h.name = v.slice(0, 60) || h.name; changed(); }} ga="hname" />
      <Typography variant="subtitle2" color="text.secondary">Rooms · {h.rooms.length} · {uArea(homeArea(h), 0)}</Typography>
      <List disablePadding sx={{ mx: -2 }}>
        {h.rooms.map(r => (
          <ListItemButton key={r.id} onClick={() => focusRoom(r.id)} data-ga="focus" sx={{ borderRadius: 2, gap: 3 }}>
            <Box aria-hidden="true" sx={{ width: 44, height: 44, borderRadius: 1.5, bgcolor: 'grey.100', display: 'grid', placeItems: 'center', textAlign: 'center', fontSize: 10, fontWeight: 800, color: 'text.secondary', lineHeight: 1.1, flexShrink: 0 }}>
              {uAreaNum(r.w * r.l, 0)}<br />{uAreaUnit()}
            </Box>
            <ListItemText primary={r.name} secondary={<>{r.lockMeasures && <LockIcon size={12} aria-label="Locked" style={{ marginRight: 4 }} />}<Num>{sizeText(r)}</Num> · {plural(pieceCount(r), 'piece')}</>}
              slotProps={{ primary: { sx: { fontWeight: 700 } } }} />
            <ChevronRightIcon size={16} />
          </ListItemButton>
        ))}
      </List>
      <Box><Button variant="contained" startIcon={<PlusIcon size={18} />} onClick={addRoomDialog} data-ga="addroom">Add a room</Button></Box>
      <Typography variant="body2" color="text.secondary">Tap a room, here or in the 3D view, to work on it on its own. In Plan view, drag rooms to arrange them: they snap together with a {uLen(0.1)} wall between, and doors cut through both sides.</Typography>
    </>
  );
}
/* A text field that changes the home as you type (the studio saves a moment later). */
function StudioText({ label, value, onChange, maxLength, multiline, ga, placeholder }) {
  const [v, setV] = useState(value);
  useEffect(() => { if (document.activeElement && document.activeElement.dataset && document.activeElement.dataset.ga === ga) return; setV(value); }, [value]);
  return <TextField label={label} value={v} placeholder={placeholder} multiline={multiline} minRows={multiline ? 3 : undefined} fullWidth
    slotProps={{ htmlInput: { maxLength, 'data-ga': ga } }} onChange={(e) => { setV(e.target.value); onChange(e.target.value); }} />;
}
/* A length's field: a number of cm, or in imperial text in inches or feet and inches (readLen). value in metres; onChange(m) when
   what's typed reads as a length (between min and max, in metres, when given). style as for uLen. */
const LEN_TIP = 'Type it in inches, or in feet and inches: 141, 11′ 9″ or 11 ft 9 in.';
/* What's typed counts when you leave the field or press Enter (as a number field's change did), so typing 120 doesn't make it 1 cm,
   then 12, on the way; a length that doesn't read, or is out of min..max, goes back to what it was. */
function LenField({ label, value, onChange, min, max, style, ga, autoFocus, error, helperText, disabled }) {
  const shown = imperial() ? uLen(value, style) : String(cm(value));
  const [v, setV] = useState(shown), [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setV(shown); }, [shown, focused]);
  const commit = () => {
    const m = readLen(v);
    if (Number.isFinite(m) && (min === undefined || m >= min) && (max === undefined || m <= max)) { if (Math.abs(m - value) > 1e-6) onChange(m); }
    else setV(shown);
  };
  return (
    <TextField label={label} value={v} onChange={(e) => setV(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => { setFocused(false); commit(); }}
      onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} autoFocus={autoFocus} disabled={disabled}
      error={error} helperText={helperText} title={imperial() ? LEN_TIP : undefined} fullWidth
      slotProps={{ htmlInput: imperial() ? { inputMode: 'text', autoComplete: 'off', spellCheck: false, 'data-ga': ga } : { inputMode: 'decimal', type: 'number', 'data-ga': ga },
        input: imperial() ? undefined : { endAdornment: <InputAdornment position="end">cm</InputAdornment> } }} />
  );
}
function addRoomDialog() {
  const h = studio.home;
  showDialog(({ close }) => <AddRoomDialog home={h} close={close} />);
}
function AddRoomDialog({ home: h, close }) {
  const last = h.rooms[h.rooms.length - 1];
  const [name, setName] = useState('Bedroom'), [w, setW] = useState(3), [l, setL] = useState(3.5), [hh, setH] = useState(last.h);
  const [next, setNext] = useState(h.rooms.length - 1), [side, setSide] = useState('right'), [door, setDoor] = useState(true), [bad, setBad] = useState(false);
  const add = () => {
    if (!(w >= 1 && w <= 15 && l >= 1 && l <= 15 && hh >= 2 && hh <= 5)) { setBad(true); return; }
    const o = h.rooms[next];
    const r = cleanRoom({ name: name.trim() || 'Room', w, l, h: hh, floor: o.floor, flooring: o.flooring });
    placeBeside(o, r, side);
    if (door) { const d = doorBetween(o, r, side); if (d) r.openings.push(d); }
    h.rooms.push(r);
    close(); changed(true); resetView(); focusRoom(r.id);
    toast(`${r.name} added. Arrange rooms by dragging them in Plan view.`);
  };
  return (
    <KoboDialog title="Add a room" onClose={close} area="add-room" primary={<Button variant="contained" onClick={add}>Add room</Button>}>
      <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} slotProps={{ htmlInput: { maxLength: 60 } }} fullWidth />
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3}>
        <LenField label="Width" value={w} onChange={setW} />
        <LenField label="Length" value={l} onChange={setL} />
        <LenField label="Ceiling" value={hh} onChange={setH} />
      </Stack>
      {(bad || imperial()) && <Typography variant="body2" color={bad ? 'error' : 'text.secondary'}>{bad ? `Walls are ${uLen(1)} to ${uLen(15)} long, and ceilings ${uLen(2)} to ${uLen(5)} high.${imperial() ? ' ' + LEN_TIP : ''}` : LEN_TIP}</Typography>}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3}>
        <TextField select label="Next to" value={next} onChange={(e) => setNext(+e.target.value)} fullWidth>
          {h.rooms.map((r, i) => <MenuItem key={r.id} value={i}>{r.name}</MenuItem>)}
        </TextField>
        <TextField select label="On its" value={side} onChange={(e) => setSide(e.target.value)} fullWidth>
          {[['right', 'right side'], ['left', 'left side'], ['back', 'back side'], ['front', 'front side']].map(([k, n]) => <MenuItem key={k} value={k}>{n}</MenuItem>)}
        </TextField>
      </Stack>
      <FormControlLabel control={<Checkbox checked={door} onChange={(e) => setDoor(e.target.checked)} />} label="Put a door between them" />
    </KoboDialog>
  );
}
