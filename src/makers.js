/* =====================================================================
   Makers: workshops and people who make or fit what Kobo's projects need. On the web only (S.cloud.makers).
   - #makers: everyone an admin has checked, by service and town, and "List your services" (your application).
   - #maker=<id>: one maker's page: what they do, their work, their links, Report.
   - #admin: for Kobo's admins: makers waiting for a check (a checklist, then a decision for each service), and the list of services.
   The API (infra/lambda/api.mjs) keeps a maker's own version apart from the checked one, sends the emails, and hides a profile that
   two people report. A check says their links are theirs and that we've seen their work, never how good they are, and the pages
   say so. Everything a maker wrote goes into the page as text (the fill pattern), never as HTML.
   ===================================================================== */
function makersOn() { return !!(S.cloud && S.cloud.makers); }
let makerOpen = null, makerList = null, makerListAt = 0, makerServices = null, makersBusy = false;
let makerFilter = { service: 'all', city: '' }, makerCities = [];
let adminTab = 'makers', adminQueue = null, adminBusy = false;
const MAKER_ID = /^[\w-]{1,60}$/, MAKER_PHOTO = /^[0-9a-f]{32}$/, SERVICE_RE = /^[a-z0-9][a-z0-9-]{0,29}$/;
const SERVICE_GROUP_NAMES = { make: 'Making furniture', rooms: 'Decorating rooms' };
/* Why a service isn't listed (the API's MAKER_REASONS, as the admin picks them and the maker reads them). */
const MAKER_REASON_TEXT = { code: 'We couldn’t find your code on your links', work: 'Your links don’t show past work like this', photos: 'Some of the photos seem to be someone else’s',
  area: 'We couldn’t tell where you work', other: 'Something else: see the note' };
const MAKER_CHECK_TEXT = { code: 'Their code is on one of their links', work: 'Their links show past work like this, from before this week',
  photos: 'The photos are theirs: I searched each one', area: 'Where they work is real, and their links reach them' };
const REPORT_TEXT = { details: 'Its details are wrong', notthem: 'These aren’t their photos or links', work: 'Bad or unfinished work', other: 'Something else' };
const WHY_TEXT = { new: 'New', changed: 'Changed', reports: 'Reported', recheck: 'Yearly check', hidden: 'Hidden' };

/* A maker's profile as Kobo shows it, from anything (it's someone else's words). draft: their own, unfinished, may have no name. */
function cleanMakerProfile(x, draft = false) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return draft ? cleanMakerProfile({}, true) : null;
  const p = { name: str(x.name, 60).trim(), about: str(x.about, 600), city: str(x.city, 60).trim(), ships: x.ships === true,
    links: (Array.isArray(x.links) ? x.links : []).map(l => safeUrl(l)).filter(l => l && /^https:\/\//i.test(l)).slice(0, 3),
    photos: (Array.isArray(x.photos) ? x.photos : []).filter(i => typeof i === 'string' && MAKER_PHOTO.test(i)).slice(0, 6),
    services: (Array.isArray(x.services) ? x.services : []).filter(s => typeof s === 'string' && SERVICE_RE.test(s)).slice(0, 40) };
  return p.name || draft ? p : null;
}
const cleanService = (s) => (s && SERVICE_RE.test(s.id) ? { id: s.id, group: s.group === 'rooms' ? 'rooms' : 'make', name: str(s.name, 60) || s.id, about: str(s.about, 120), ...(s.retired === true ? { retired: true } : {}) } : null);
async function loadServices(force = false) {
  if (makerServices && !force) return makerServices;
  try { makerServices = (await S.cloud.makers.services()).map(cleanService).filter(Boolean); } catch (e) { makerServices = makerServices || []; }
  return makerServices;
}
const serviceName = (id) => { const s = (makerServices || []).find(x => x.id === id); return s ? s.name : id; };
async function loadMakers(force = false) {
  if (makerList && !force && Date.now() - makerListAt < 60000) return makerList;
  makerList = (await S.cloud.makers.list()).filter(m => m && MAKER_ID.test(m.id)).map(m => ({ id: m.id, checkedAt: num(m.checkedAt, 0, 1e14, 0), p: cleanMakerProfile(m.profile) })).filter(m => m.p);
  makerListAt = Date.now();
  return makerList;
}
const monthYear = (t) => new Date(t).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
const shortDate = (t) => (t ? new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
/* Words into the page as text: f(text) marks an element, put(el) fills every marked one. */
function filler() {
  const list = [], f = (t) => `data-mkf="${list.push(String(t ?? '')) - 1}"`;
  f.put = (el) => { for (const n of el.querySelectorAll('[data-mkf]')) { n.textContent = list[+n.dataset.mkf]; n.removeAttribute('data-mkf'); } };
  return f;
}
const errText = (er, d) => (er && er.body && typeof er.body.error === 'string' ? er.body.error : d);

/* ---------- The Makers page, and one maker's page ---------- */
async function renderMakers() {
  const el = $('makers-body'); if (!el) return;
  if (!S.connected) { el.innerHTML = '<p class="note">Loading…</p>'; return; }
  if (!makersOn()) { el.innerHTML = '<div class="empty"><b>Makers are on Kobo on the web</b><span>Open Kobo at app.kobo.design to find people who cut, print, build and fit things.</span></div>'; return; }
  if (makersBusy) return;
  makersBusy = true;
  try { await Promise.all([loadServices(), loadMakers()]); }
  catch (e) { el.innerHTML = '<div class="empty"><b>Couldn’t load the makers</b><span>Try again in a moment.</span></div>'; return; }
  finally { makersBusy = false; }
  if (view !== 'makers') return;
  if (makerOpen) drawMakerPage(el, makerOpen); else drawMakerList(el);
}
function drawMakerList(el) {
  const all = makerList, f = filler();
  const svcs = (makerServices || []).filter(s => !s.retired || all.some(m => m.p.services.includes(s.id)));
  makerCities = [...new Set(all.map(m => m.p.city))].sort((a, b) => a.localeCompare(b));
  if (makerFilter.city && !makerCities.includes(makerFilter.city)) makerFilter.city = '';
  if (makerFilter.service !== 'all' && !svcs.some(s => s.id === makerFilter.service)) makerFilter.service = 'all';
  // in a town: the makers there first, then the ones who send their work across Spain
  const shown = all.filter(m => (makerFilter.service === 'all' || m.p.services.includes(makerFilter.service)) && (!makerFilter.city || m.p.city === makerFilter.city || m.p.ships))
    .sort((a, b) => (makerFilter.city ? (b.p.city === makerFilter.city) - (a.p.city === makerFilter.city) : 0) || b.checkedAt - a.checkedAt);
  el.innerHTML = `<div class="head"><div><h1>Makers</h1>
      <p>Workshops and people who cut, print, build and fit what Kobo’s projects need. Kobo checked everyone here: their links are theirs, and we’ve seen their work. We don’t vouch for how good it is, so ask them for photos of similar jobs and a quote.</p></div>
      <button type="button" class="btn primary" data-mk-apply>List your services</button></div>
    <div class="mk-bar">
      <div class="chips" role="group" aria-label="Service"><button type="button" class="chip" data-mk-svc="all" aria-pressed="${makerFilter.service === 'all'}">All</button>${svcs.map(s => `<button type="button" class="chip" data-mk-svc="${esc(s.id)}" aria-pressed="${makerFilter.service === s.id}" ${f(s.name)}></button>`).join('')}</div>
      ${makerCities.length > 1 ? `<label class="field" for="mk-city"><span>Where</span><span class="in"><select id="mk-city"><option value="">Anywhere</option>${makerCities.map((c, i) => `<option value="${i}"${c === makerFilter.city ? ' selected' : ''} ${f(c)}></option>`).join('')}</select></span></label>` : ''}
    </div>
    <div class="grid">${shown.map(m => makerCard(m, f)).join('') || `<div class="empty"><b>${all.length ? 'Nobody here does that yet' : 'No makers yet'}</b><span>${all.length ? 'Try another service, or anywhere.' : 'If you cut, print, build or fit things, be the first.'}</span></div>`}</div>`;
  f.put(el);
}
function makerCard(m, f) {
  const names = m.p.services.map(serviceName), href = `#maker=${esc(m.id)}`;
  return `<article class="card"><a class="pic" href="${href}" tabindex="-1" aria-hidden="true"><span class="plan">${icon('hammer', 40, 1.5)}</span>${m.p.photos[0] ? `<img alt="" loading="lazy" src="${assetSrc(m.p.photos[0])}" onerror="this.remove()">` : ''}</a>
    <div class="body"><a class="t" href="${href}" ${f(m.p.name)}></a>
      <div class="meta"><span ${f(m.p.city)}></span>${m.p.ships ? '<span>Sends across Spain</span>' : ''}</div>
      <div class="chips">${names.slice(0, 3).map(n => `<span class="pill" ${f(n)}></span>`).join('')}${names.length > 3 ? `<span class="pill">+${names.length - 3}</span>` : ''}</div>
      <span class="mk-checked">${icon('badge-check', 14)}Checked by Kobo</span></div></article>`;
}
async function drawMakerPage(el, id) {
  let m = makerList.find(x => x.id === id);
  if (!m) { try { const r = await S.cloud.makers.one(id); m = { id, checkedAt: num(r.checkedAt, 0, 1e14, 0), p: cleanMakerProfile(r.profile) }; } catch (e) { m = null; } }
  if (makerOpen !== id || view !== 'makers') return;
  if (!m || !m.p) { el.innerHTML = '<div class="empty"><b>This maker isn’t listed</b><span>They may have taken their profile off Kobo, or it’s waiting for a check.</span><a class="btn" href="#makers">All makers</a></div>'; return; }
  const p = m.p, f = filler(), mine = id === S.uid;
  el.innerHTML = `<div class="mk-page"><p style="margin:0"><a href="#makers">← All makers</a></p>
    <div class="head"><div><h1 ${f(p.name)}></h1><p class="meta"><span ${f(p.city)}></span>${p.ships ? ' · Sends across Spain' : ''}</p></div>
      <div class="mk-actions">${p.links.map((u, i) => `<a class="btn${i === 0 ? ' primary' : ''}" href="${esc(u)}" target="_blank" rel="noopener nofollow ugc" data-ga="maker_link" ${f(`${hostOf(u).replace(/^www\./, '')} ↗`)}></a>`).join('')}</div></div>
    <div class="mk-trust">${icon('badge-check', 20)}<p><b>Checked by Kobo${m.checkedAt ? ` in ${esc(monthYear(m.checkedAt))}` : ''}.</b> Their links are theirs, and we’ve seen their work. Kobo doesn’t vouch for how good it is or take part in what you agree: ask for photos of similar jobs and a written quote.</p></div>
    ${p.about ? `<p class="mk-about" ${f(p.about)}></p>` : ''}
    <div class="sec-h">What they do</div><div class="chips">${p.services.map(s => `<span class="pill live" ${f(serviceName(s))}></span>`).join('')}</div>
    <div class="sec-h">Their work</div><div class="mk-photos">${p.photos.map(ph => `<a class="ph" href="${assetSrc(ph)}" target="_blank" rel="noopener"><img alt="${esc('Work by ' + p.name)}" loading="lazy" src="${assetSrc(ph)}"></a>`).join('')}</div>
    <div class="mk-foot">${mine ? '<button type="button" class="asm-buy link" data-mk-apply>Change your profile</button>' : `<button type="button" class="asm-buy link" data-mk-report="${esc(id)}">${icon('flag', 14)} Report this profile</button>`}
      ${S.isAdmin && !mine ? `<button type="button" class="asm-buy link" data-mk-hide="${esc(id)}">Hide from Makers</button>` : ''}</div></div>`;
  f.put(el);
}
$('makers-body').addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.hasAttribute('data-mk-apply')) { makerApplyDialog(); return; }
  if (t.dataset.mkSvc) { makerFilter.service = t.dataset.mkSvc; drawMakerList($('makers-body')); return; }
  if (t.dataset.mkReport) { makerReportDialog(t.dataset.mkReport); return; }
  if (t.dataset.mkHide) { makerHideDialog(t.dataset.mkHide); return; }
});
$('makers-body').addEventListener('change', (e) => {
  if (e.target.id === 'mk-city') { makerFilter.city = e.target.value === '' ? '' : makerCities[+e.target.value] || ''; drawMakerList($('makers-body')); }
});

/* Report a maker: once each; two reports hide the profile until an admin looks (the API). */
function makerReportDialog(id) {
  if (!S.uid) { toast('Sign in to report a profile.'); S.cloud.signIn(); return; }
  let kind = 'details';
  const box = openDialog(`<form class="mk-form"><div class="dlg-h"><h2 id="dlg-title">Report this profile</h2><button type="button" class="btn small" data-close>Cancel</button></div>
    <div class="chips" role="group" aria-label="What’s wrong">${Object.entries(REPORT_TEXT).map(([k, n]) => `<button type="button" class="chip" data-rk="${k}" aria-pressed="${k === kind}">${n}</button>`).join('')}</div>
    <label class="field"><span>What happened? (optional)</span><span class="in"><textarea id="rp-text" maxlength="500" rows="4"></textarea></span></label>
    <p class="note">An admin reads it, with your account’s name. When two people report a profile, it’s hidden until an admin has looked.</p>
    <div class="mk-actions"><span class="grow"></span><button type="submit" class="btn primary" id="rp-send">Send the report</button></div></form>`,
  (e) => { const k = e.target.closest('[data-rk]'); if (!k) return; kind = k.dataset.rk; for (const c of box.querySelectorAll('[data-rk]')) c.setAttribute('aria-pressed', c === k); },
  async () => {
    $('rp-send').disabled = true;
    try { await S.cloud.makers.report(id, kind, $('rp-text').value); closeDialog(); toast('Thanks. An admin will look at it.'); makerList = null; }
    catch (er) { $('rp-send').disabled = false; toast(errText(er, 'Couldn’t send it just now. Try again in a moment.')); }
  });
  box.style.width = 'min(520px, 100%)';
}
/* Admins: take a maker off the Makers page from their page; they stay in Admin, under Hidden, until a check lists them again. */
function makerHideDialog(id) {
  const box = openDialog(`<form class="mk-form"><div class="dlg-h"><h2 id="dlg-title">Hide from Makers</h2><button type="button" class="btn small" data-close>Cancel</button></div>
    <p class="note" style="color:var(--fg)">The profile leaves the Makers page now, and its maker gets an email saying so, with your note. It waits in Admin, under Hidden, until you check it again.</p>
    <label class="field"><span>A note for them (goes in the email)</span><span class="in"><textarea id="hd-note" maxlength="1000" rows="3"></textarea></span></label>
    <div class="mk-actions"><span class="grow"></span><button type="submit" class="btn primary" id="hd-go">Hide it</button></div></form>`, null,
  async () => {
    $('hd-go').disabled = true;
    try { await S.cloud.makers.review(id, { action: 'hide', note: $('hd-note').value }); closeDialog(); toast('Hidden. It’s in Admin, under Hidden.'); makerList = null; adminQueue = null;
      if (location.hash === '#makers') render(); else location.hash = '#makers'; }
    catch (er) { $('hd-go').disabled = false; toast(errText(er, 'Couldn’t hide it just now.')); }
  });
  box.style.width = 'min(480px, 100%)';
}

/* ---------- Your application: the code first, then the profile, sent for a check ----------
   Saving keeps it as yours; "Send for checking" puts it in Admin's queue. While it's listed, what you send waits for a check and the
   Makers page keeps the checked copy, except that a service you stop offering leaves it at once. */
async function makerApplyDialog() {
  if (!makersOn()) return;
  if (!S.uid) { toast('Sign in to list your services.'); S.cloud.signIn(); return; }
  let r;
  try { r = await S.cloud.makers.mine(); } catch (e) { toast('Couldn’t open your profile just now. Try again in a moment.'); return; }
  makerServices = (r.services || []).map(cleanService).filter(Boolean);
  const me = r.maker || {}, svc = me.svc && typeof me.svc === 'object' ? me.svc : {};
  const d = cleanMakerProfile(me.doc, true), picked = new Set(d.services), photos = [...d.photos], code = /^kobo-[a-z2-9]{6}$/.test(me.code) ? me.code : '';
  let armedDelete = false;
  const f = filler(), status = me.status;
  const statusText = status === 'pending' ? (me.pub ? 'Listed. Your changes wait for an admin’s check; until then the Makers page shows your profile as it was checked.' : 'Waiting for an admin’s check. We’ll email you when it’s done.')
    : status === 'listed' ? `On the Makers page since ${shortDate(me.checkedAt)}. What you send now is checked before it shows.`
    : status === 'not-listed' ? 'Not listed yet. See why below, change what’s needed, and send it again.'
    : status === 'hidden' ? 'Hidden from the Makers page while an admin looks at it. We’ll email you when they have.'
    : 'Not sent yet. Fill this in, put your code on one of your links, then send it for checking.';
  const turned = Object.entries(svc).filter(([id, v]) => v && v.s === 'rejected' && picked.has(id));      // the last check's "not yet", and why
  const groups = Object.entries(SERVICE_GROUP_NAMES).map(([g, gname]) => {
    const list = makerServices.filter(s => s.group === g && (!s.retired || picked.has(s.id)));
    return list.length ? `<div class="mk-group"><span>${gname}</span><div class="chips" role="group" aria-label="${gname}">${list.map(s => `<button type="button" class="chip" data-mk-pick="${esc(s.id)}" aria-pressed="${picked.has(s.id)}" title="${esc(s.about)}">${svc[s.id] && svc[s.id].s === 'approved' ? icon('badge-check', 13) : ''}<span ${f(s.name)}></span></button>`).join('')}</div></div>` : '';
  }).join('');
  const box = openDialog(`<form class="mk-form" novalidate><div class="dlg-h"><h2 id="dlg-title">Your maker’s profile</h2><button type="button" class="btn small" data-close>Close</button></div>
    <div class="banner" ${f(statusText)}></div>
    ${turned.length ? `<ul class="mk-said">${turned.map(([id, v]) => `<li ${f(`${serviceName(id)}: ${MAKER_REASON_TEXT[v.reason] || 'Not listed'}`)}></li>`).join('')}</ul>` : ''}
    ${me.note ? `<p class="note" style="color:var(--fg)" ${f(`From the admin: ${me.note}`)}></p>` : ''}
    <div class="mk-code"><span>Your code</span><b ${f(code)}></b><button type="button" class="btn small" data-mk-copy>Copy</button>
      <p class="note">Put it on one of your links before you send this: on your website, or in your Instagram or Etsy bio. It’s how we know the links are yours. You can take it off once you’re listed.</p></div>
    <label class="field" for="mk-name"><span>Workshop or business name</span><span class="in"><input id="mk-name" maxlength="60" autocomplete="organization"></span></label>
    <label class="field" for="mk-town"><span>Town or city you work from</span><span class="in"><input id="mk-town" maxlength="60" placeholder="Girona" autocomplete="address-level2"></span></label>
    <label class="switch" for="mk-ships"><input type="checkbox" role="switch" id="mk-ships"${d.ships ? ' checked' : ''}><span class="sw" aria-hidden="true"></span><span>I send my work across Spain</span></label>
    <label class="field" for="mk-about"><span>About your work</span><span class="in"><textarea id="mk-about" maxlength="600" rows="4" placeholder="What you make, what with, how long a job usually takes"></textarea></span></label>
    <div class="sec-h">What you offer</div>
    <p class="note">Pick from Kobo’s list. Is something missing? Tell us with Feedback, at the top of the page.</p>
    ${groups}
    <div class="sec-h">Links to your work</div>
    <p class="note">Your website, Instagram, Etsy, a Google Maps listing: pages that show work you’ve done before.</p>
    ${[0, 1, 2].map(i => `<label class="field" for="mk-link-${i}"><span>Link ${i + 1}${i ? ' (optional)' : ''}</span><span class="in"><input id="mk-link-${i}" type="url" maxlength="300" placeholder="https://" inputmode="url"></span></label>`).join('')}
    <div class="sec-h">Photos of things you made</div>
    <div class="mk-photos" id="mk-photos"></div>
    <div class="mk-actions"><label class="btn small" for="mk-photo-in">Add photos</label><input type="file" id="mk-photo-in" class="vh" accept="image/*" multiple><span class="note">Up to 6, of your own work. Kobo makes them smaller and removes their location before they go up.</span></div>
    <p class="note">The answer goes to your account’s email, which is never shown. The Makers page shows your name, town, words, links and photos once they’re checked.</p>
    <div class="mk-actions">${me.doc ? '<button type="button" class="btn danger" data-mk-delete>Take my profile off Kobo</button>' : ''}<span class="grow"></span>
      <button type="button" class="btn" data-mk-save>Save</button><button type="submit" class="btn primary" id="mk-send">Send for checking</button></div>
    <p class="note" id="mk-msg" role="status"></p></form>`,
  async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.mkPick) { const id = t.dataset.mkPick; if (picked.has(id)) picked.delete(id); else picked.add(id); t.setAttribute('aria-pressed', picked.has(id)); return; }
    if (t.hasAttribute('data-mk-copy')) { try { await navigator.clipboard.writeText(code); toast('Copied your code.'); } catch (er) { toast(`Your code: ${code}`); } return; }
    if (t.dataset.mkUnphoto) { photos.splice(+t.dataset.mkUnphoto, 1); drawPhotos(); return; }
    if (t.hasAttribute('data-mk-save')) { send(false); return; }
    if (t.hasAttribute('data-mk-delete')) {
      if (!armedDelete) { armedDelete = true; t.textContent = 'Click again: it can’t be undone'; setTimeout(() => { armedDelete = false; if (t.isConnected) t.textContent = 'Take my profile off Kobo'; }, 4000); return; }
      t.disabled = true;
      try { await S.cloud.makers.remove(); closeDialog(); toast('Your profile is off Kobo.'); makerList = null; render(); }
      catch (er) { t.disabled = false; msg('Couldn’t take it off just now. Try again in a moment.'); }
    }
  },
  () => send(true));
  box.style.width = 'min(620px, 100%)';
  f.put(box);
  $('mk-name').value = d.name; $('mk-town').value = d.city; $('mk-about').value = d.about;
  d.links.forEach((u, i) => { $('mk-link-' + i).value = u; });
  function msg(t) { $('mk-msg').textContent = t; }
  function drawPhotos() {
    $('mk-photos').innerHTML = photos.map((id, i) => `<div class="ph"><img alt="Your photo ${i + 1}" src="${assetSrc(id)}"><button type="button" class="btn small" data-mk-unphoto="${i}" aria-label="Remove photo ${i + 1}">Remove</button></div>`).join('');
  }
  drawPhotos();
  box.onchange = async (e) => {
    if (e.target.id !== 'mk-photo-in') return;
    const files = [...e.target.files].slice(0, 6 - photos.length); e.target.value = '';
    if (!files.length) { msg('That’s 6 photos already. Remove one first.'); return; }
    for (const [i, file] of files.entries()) {
      msg(`Uploading photo ${i + 1} of ${files.length}…`);
      try { photos.push((await uploadFile(await smallerPhoto(file), 'image/jpeg')).id); drawPhotos(); }
      catch (er) { msg(uploadError(er)); return; }
    }
    msg('Photos uploaded. Save or send to keep them.');
  };
  function read() {
    const links = [0, 1, 2].map(i => $('mk-link-' + i).value.trim()).filter(Boolean);
    return { name: $('mk-name').value.trim(), city: $('mk-town').value.trim(), ships: $('mk-ships').checked, about: $('mk-about').value.trim(),
      links: links.map(u => (/^https?:\/\//i.test(u) ? u : 'https://' + u).replace(/^http:/i, 'https:')), photos: [...photos], services: [...picked] };
  }
  async function send(submit) {
    const doc = read(), go = $('mk-send');
    const bad = doc.links.find(u => !safeUrl(u));
    if (bad) { msg('Check your links: each one is a web address, like https://instagram.com/yourname.'); return; }
    go.disabled = true; msg(submit ? 'Sending…' : 'Saving…');
    try {
      await S.cloud.makers.save(doc, submit);
      makerList = null; adminQueue = null;
      if (submit) { closeDialog(); toast('Sent. An admin will check it and email you.'); render(); } else msg('Saved. Send it for checking when it’s ready.');
    } catch (er) { msg(errText(er, 'Couldn’t save it just now. Try again in a moment.')); }
    go.disabled = false;
  }
}
/* A photo for the web: at most 1600 pixels across, as a JPEG. Drawing it again also leaves its metadata behind, the place it was
   taken included, which a photo from a workshop at home would otherwise give away. */
async function smallerPhoto(file, max = 1600) {
  try {
    const img = await createImageBitmap(file), s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); if (img.close) img.close();
    return await new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('jpeg'))), 'image/jpeg', 0.85));
  } catch (e) { throw { code: 'unsupported_type' }; }
}

/* ---------- Admin: makers to check, and the list of services ---------- */
async function renderAdmin() {
  const el = $('admin-body'); if (!el) return;
  if (!S.connected) { el.innerHTML = '<p class="note">Loading…</p>'; return; }
  if (!S.isAdmin || !makersOn()) { el.innerHTML = '<div class="empty"><b>Only Kobo’s admins see this page</b><a class="btn" href="#explore">Go to Explore</a></div>'; return; }
  if (adminBusy) return;
  if (!adminQueue) {
    adminBusy = true;
    try { [adminQueue] = await Promise.all([S.cloud.makers.queue(), loadServices(true)]); }
    catch (e) { el.innerHTML = '<div class="empty"><b>Couldn’t load Admin</b><span>Check that you’re signed in as an admin, and try again.</span></div>'; return; }
    finally { adminBusy = false; }
    if (view !== 'admin') return;
  }
  const q = adminQueue.makers, waiting = q.filter(x => x.why !== 'hidden' && x.why !== 'recheck').length;
  el.innerHTML = `<div class="head"><div><h1>Admin</h1><p>Makers wait here for a check before they’re on the Makers page. Feedback, Explore’s hero and ads, and Settings are in your account’s menu.</p></div></div>
    <div class="ptabs" role="tablist" aria-label="Admin"><button type="button" role="tab" data-adm-tab="makers" aria-selected="${adminTab === 'makers'}">Makers${waiting ? ` (${waiting})` : ''}</button><button type="button" role="tab" data-adm-tab="services" aria-selected="${adminTab === 'services'}">Services</button></div>
    <div id="adm-pane"></div>`;
  if (adminTab === 'makers') drawAdminMakers($('adm-pane')); else drawAdminServices($('adm-pane'));
}
function drawAdminMakers(el) {
  const q = adminQueue.makers, f = filler();
  const sections = [['To check', q.filter(x => x.why === 'new' || x.why === 'changed')], ['Reported', q.filter(x => x.why === 'reports')],
    ['Due for their yearly check', q.filter(x => x.why === 'recheck')], ['Hidden', q.filter(x => x.why === 'hidden')]].filter(([, l]) => l.length);
  el.innerHTML = `<p class="note">${adminQueue.listed} on the Makers page now.</p>${sections.map(([title, list]) => `<h2>${title}</h2><div class="adm-list">${list.map(x => {
    const d = cleanMakerProfile(x.doc, true);
    return `<div class="adm-row"><div class="who"><b ${f(d.name || 'No name')}></b><small ${f(`${d.city || 'No town'} · ${d.services.map(serviceName).join(', ') || 'No services'} · sent ${shortDate(x.submittedAt || x.at)}${x.account ? ` · account: ${x.account}` : ''}`)}></small></div>
      <span class="pill${x.why === 'reports' ? '' : ' live'}">${WHY_TEXT[x.why] || 'To check'}</span><button type="button" class="btn small" data-adm-check="${esc(x.id)}">Check</button></div>`;
  }).join('')}</div>`).join('') || '<div class="empty"><b>Nobody to check</b><span>New applications, reported makers and yearly checks show up here, and you get an email.</span></div>'}`;
  f.put(el);
}
$('admin-body').addEventListener('click', (e) => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.admTab) { adminTab = t.dataset.admTab; renderAdmin(); return; }
  if (t.dataset.admCheck) { const x = adminQueue && adminQueue.makers.find(m => m.id === t.dataset.admCheck); if (x) adminCheckDialog(x); return; }
});

/* The check: what they sent next to the checklist, a decision for each service, a note that goes in the email. Approving any
   service needs the four checks ticked; turning one down needs a reason, and "Something else" a note. */
function adminCheckDialog(x) {
  const d = cleanMakerProfile(x.doc, true), pub = x.pub ? cleanMakerProfile(x.pub) : null, f = filler();
  const changed = pub ? ['name', 'city', 'ships', 'about', 'links', 'photos', 'services'].filter(k => JSON.stringify(d[k]) !== JSON.stringify(pub[k])) : [];
  const lens = (id) => `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(new URL(assetSrc(id), location.href).href)}`;
  const was = (s) => (x.svc && x.svc[s] ? x.svc[s].s : '');
  const option = (s) => `<option value="">Decide…</option><option value="approved"${was(s) === 'approved' ? ' selected' : ''}>List it</option>${Object.entries(MAKER_REASON_TEXT).map(([k, n]) => `<option value="r:${k}">Not yet: ${n}</option>`).join('')}`;
  const box = openDialog(`<form class="mk-form" novalidate><div class="dlg-h"><h2 id="dlg-title" ${f(`Check ${d.name || 'this maker'}`)}></h2><button type="button" class="btn small" data-close>Close</button></div>
    <p class="note" ${f(`${WHY_TEXT[x.why] || 'To check'} · sent ${shortDate(x.submittedAt)} · account: ${x.account || '—'} · ${x.canEmail ? 'gets an email' : 'no email to tell them'}${x.checkedAt ? ` · last checked ${shortDate(x.checkedAt)}` : ''}`)}></p>
    ${changed.length ? `<div class="banner" ${f(`Changed since its last check: ${changed.join(', ')}. The Makers page shows the old version until you save this check.`)}></div>` : ''}
    ${x.reports && x.reports.length ? `<div class="sec-h">Reports</div><ul class="adm-reports">${x.reports.map(r => `<li ${f(`${REPORT_TEXT[r.kind] || 'Something else'} — ${r.byName || 'Someone'}, ${shortDate(r.at)}${r.text ? `: “${r.text}”` : ''}`)}></li>`).join('')}</ul>` : ''}
    <div class="sec-h">Who they are</div>
    <p style="margin:0"><b ${f(d.name)}></b> · <span ${f(d.city)}></span>${d.ships ? ' · sends across Spain' : ''}</p>
    ${d.about ? `<p class="mk-about" ${f(d.about)}></p>` : ''}
    <div class="mk-code"><span>Look for this code on their links</span><b ${f(x.code)}></b></div>
    <div class="mk-actions">${d.links.map(u => `<a class="btn small" href="${esc(u)}" target="_blank" rel="noopener noreferrer nofollow" ${f(`${hostOf(u).replace(/^www\./, '')} ↗`)}></a>`).join('') || '<span class="note">No links.</span>'}</div>
    <div class="sec-h">Their photos</div>
    <div class="mk-photos">${d.photos.map((id, i) => `<div class="ph"><a href="${assetSrc(id)}" target="_blank" rel="noopener"><img alt="Their photo ${i + 1}" src="${assetSrc(id)}"></a><a class="note" href="${esc(lens(id))}" target="_blank" rel="noopener noreferrer">Search this image ↗</a></div>`).join('')}</div>
    <div class="sec-h">The checklist</div>
    <div class="adm-checks">${Object.entries(MAKER_CHECK_TEXT).map(([k, n]) => `<label class="check"><input type="checkbox" data-adm-ck="${k}"><span>${n}</span></label>`).join('')}</div>
    <p class="note">These say their links are theirs and they’ve done this work, never how good it is. Approving any service needs all four.</p>
    <div class="sec-h">Each service</div>
    <div class="adm-svc">${d.services.map(s => `<label for="adm-s-${esc(s)}" ${f(serviceName(s))}></label><span class="in"><select id="adm-s-${esc(s)}" data-adm-svc="${esc(s)}">${option(s)}</select></span>`).join('')}</div>
    <label class="field" for="adm-note"><span>A note for them (goes in the email)</span><span class="in"><textarea id="adm-note" maxlength="1000" rows="3"></textarea></span></label>
    <div class="mk-actions">${pub && !x.hidden ? '<button type="button" class="btn" data-adm-hide>Hide from Makers</button>' : ''}<span class="grow"></span><button type="submit" class="btn primary" id="adm-save">Save the check</button></div>
    <p class="note" id="adm-msg" role="status"></p></form>`,
  async (e) => {
    if (!e.target.closest('[data-adm-hide]')) return;
    closeDialog(); makerHideDialog(x.id);
  },
  async () => {
    const decisions = {}, reasons = {}, checks = {};
    for (const sel of box.querySelectorAll('[data-adm-svc]')) {
      const v = sel.value, s = sel.dataset.admSvc;
      if (!v) { $('adm-msg').textContent = `Decide ${serviceName(s)} first.`; sel.focus(); return; }
      if (v === 'approved') decisions[s] = 'approved'; else { decisions[s] = 'rejected'; reasons[s] = v.slice(2); }
    }
    for (const c of box.querySelectorAll('[data-adm-ck]')) checks[c.dataset.admCk] = c.checked;
    $('adm-save').disabled = true; $('adm-msg').textContent = 'Saving…';
    try {
      const r = await S.cloud.makers.review(x.id, { rev: x.rev, decisions, reasons, checks, note: $('adm-note').value });
      closeDialog(); toast(r.status === 'listed' ? 'Saved: it’s on the Makers page, and they get an email.' : 'Saved: it’s not listed, and they get an email saying why.');
      adminQueue = null; makerList = null; renderAdmin();
    } catch (er) { $('adm-save').disabled = false; $('adm-msg').textContent = errText(er, 'Couldn’t save the check just now.'); }
  });
  box.style.width = 'min(680px, 100%)';
  f.put(box);
}

/* The list of services makers pick from: rename one, say what it covers, move it, add one, or retire it (makers keep a retired
   service they have; nobody new can pick it). Ids never change and nothing is deleted: the API refuses it. */
function drawAdminServices(el) {
  const list = JSON.parse(JSON.stringify(makerServices || []));
  const draw = () => {
    const f = filler();
    el.innerHTML = `<p class="note">Makers pick their services from this list. Retire a service instead of removing it: makers who have it keep it, nobody new can pick it.</p>
      <div>${list.map((s, i) => `<div class="svc-edit"><code ${f(s.id)}></code>
        <label class="field"><span>Name</span><span class="in"><input data-se="${i}" data-k="name" maxlength="60"></span></label>
        <label class="field"><span>What it covers</span><span class="in"><input data-se="${i}" data-k="about" maxlength="120"></span></label>
        <label class="field"><span>Group</span><span class="in"><select data-se="${i}" data-k="group">${Object.entries(SERVICE_GROUP_NAMES).map(([g, n]) => `<option value="${g}"${s.group === g ? ' selected' : ''}>${n}</option>`).join('')}</select></span></label>
        <label class="switch"><input type="checkbox" role="switch" data-se="${i}" data-k="retired"${s.retired ? ' checked' : ''}><span class="sw" aria-hidden="true"></span><span>Retired</span></label></div>`).join('')}</div>
      <div class="mk-actions" style="margin-top:12px"><label class="field" for="se-new" style="flex:1;min-width:200px"><span>A new service</span><span class="in"><input id="se-new" maxlength="60" placeholder="Upholstery"></span></label>
        <button type="button" class="btn" data-se-add style="align-self:flex-end">Add</button><span class="grow"></span><button type="button" class="btn primary" data-se-save style="align-self:flex-end">Save the list</button></div>
      <p class="note" id="se-msg" role="status"></p>`;
    f.put(el);
    list.forEach((s, i) => { el.querySelector(`[data-se="${i}"][data-k="name"]`).value = s.name; el.querySelector(`[data-se="${i}"][data-k="about"]`).value = s.about || ''; });
  };
  draw();
  el.oninput = el.onchange = (e) => {
    const i = e.target.dataset.se; if (i === undefined) return;
    const s = list[+i], k = e.target.dataset.k;
    if (k === 'retired') { if (e.target.checked) s.retired = true; else delete s.retired; } else s[k] = e.target.value;
  };
  el.onclick = async (e) => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.hasAttribute('data-se-add')) {
      const name = $('se-new').value.trim(); if (!name) { $('se-new').focus(); return; }
      let id = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 26) || 'service', n = 2;
      if (!/^[a-z0-9]/.test(id)) id = 's-' + id;
      while (list.some(s => s.id === id)) id = id.replace(/-\d+$/, '') + '-' + n++;
      list.push({ id, group: 'make', name: name.slice(0, 60), about: '' }); draw(); return;
    }
    if (t.hasAttribute('data-se-save')) {
      t.disabled = true; $('se-msg').textContent = 'Saving…';
      try { await S.cloud.makers.saveServices(list.map(s => ({ ...s, name: s.name.trim() }))); makerServices = null; await loadServices(true); $('se-msg').textContent = 'Saved. Makers see the new list now.'; }
      catch (er) { $('se-msg').textContent = errText(er, 'Couldn’t save the list just now.'); }
      t.disabled = false;
    }
  };
}
