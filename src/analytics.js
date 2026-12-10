/* =====================================================================
   Analytics: Google Analytics 4, only with a yes.
   On the web, when config.json names a measurement id (gaId, from the stack's cdk.json), Kobo asks once, with a bar at the bottom,
   whether it may count visits and clicks. Nothing from Google loads before a yes (basic consent mode); on a no, or a yes taken back
   (Privacy and cookies, in the account menu and in the feedback dialog), sending stops at once (Google's ga-disable switch) and the
   _ga cookies are deleted. A choice counts for 12 months and for this version of the privacy page (PRIVACY_VERSION), then the bar
   asks again. The offline app and claude.ai never load it.
   What's sent is how the app is used, never who or what's theirs: pages by their kind (/explore, /piece/<id>, /make/<shop>/<product>,
   /studio/edit; invites, shared lists and your own lists without their tokens or ids), clicks by the control's own name in the code
   (a data-* attribute, with its value only when it's a plain word or a small number; an id without digits), never its text, so no
   home's or person's name goes out, and no account id. Advertising features are off.
   ===================================================================== */
const CONSENT_KEY = 'kobo-consent', PRIVACY_VERSION = '2026-12-04', CONSENT_MONTHS = 12;
let gaId = null, gtagFn = null;
function consentRead() {
  try {
    const c = JSON.parse(localStorage.getItem(CONSENT_KEY) || 'null');
    if (!c || (c.analytics !== 'granted' && c.analytics !== 'denied') || c.version !== PRIVACY_VERSION) return null;
    const until = new Date(Date.parse(c.at)); if (isNaN(until)) return null;
    until.setUTCMonth(until.getUTCMonth() + CONSENT_MONTHS);
    return Date.now() < until.getTime() ? c.analytics : null;
  } catch (e) { return null; }
}
function consentWrite(v) { try { localStorage.setItem(CONSENT_KEY, JSON.stringify({ analytics: v, at: new Date().toISOString(), version: PRIVACY_VERSION })); } catch (e) { /* this visit only */ } }
const analyticsOn = () => !!gtagFn && !!gaId && !window['ga-disable-' + gaId];
const analyticsAsks = () => !!gaId;                                  // on the web with a measurement id: there's a choice to make
/* Start, once the app knows whether it's on the web with a measurement id: after an earlier yes, load Google's script; with no choice
   yet (or one too old, or for another version of the privacy page), ask. */
function analyticsStart(id) {
  gaId = typeof id === 'string' && /^G-[A-Z0-9]{4,16}$/.test(id) ? id : null;
  if (!gaId) return;
  const c = consentRead();
  if (c === 'granted') gaLoad(); else if (!c) consentBar(true);
}
function gaLoad() {
  if (!gaId) return;
  window['ga-disable-' + gaId] = false;
  if (!gtagFn) {
    window.dataLayer = window.dataLayer || [];
    gtagFn = function () { window.dataLayer.push(arguments); };      // gtag.js reads these arguments objects as they are
    gtagFn('js', new Date());
    gtagFn('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
    gaSetPage(pagePath());
    gtagFn('config', gaId, { send_page_view: false, cookie_expires: 34128000, allow_google_signals: false, allow_ad_personalization_signals: false });
    const s = document.createElement('script'); s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(gaId);
    document.head.appendChild(s);
  } else gtagFn('consent', 'update', { analytics_storage: 'granted' });
  trackPage();
}
/* A no, or a yes taken back: nothing more is sent, and the _ga and _ga_<id> cookies go, on every domain they can carry. */
function gaStop() {
  if (!gaId) return;
  window['ga-disable-' + gaId] = true;
  if (gtagFn) gtagFn('consent', 'update', { analytics_storage: 'denied' });
  const names = [...new Set(document.cookie.split(';').map(p => p.split('=')[0].trim()).filter(n => n === '_ga' || n.startsWith('_ga_')))];
  const labels = location.hostname.split('.'), domains = [null];
  for (let i = 0; i < labels.length - 1; i++) { const d = labels.slice(i).join('.'); domains.push(d, '.' + d); }
  for (const n of names) for (const d of domains) document.cookie = `${n}=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/${d ? '; Domain=' + d : ''}`;
}
function setConsent(v) { consentWrite(v); consentBar(false); if (v === 'granted') gaLoad(); else gaStop(); }
/* The consent bar is the UI's (ConsentBar, src/ui): it shows while consentAsk is true. */
let consentAsk = false;
function consentBar(show) { consentAsk = !!show; render(); }
document.addEventListener('click', (e) => { const b = e.target.closest('[data-consent]'); if (b) setConsent(b.dataset.consent === 'granted' ? 'granted' : 'denied'); });

/* The page as analytics sees it: its kind, and only ids that are public anyway (a published piece's, a catalogue product's). */
function pagePath(hash = location.hash) {
  const h = String(hash).replace(/^#/, '');
  let m;
  if ((m = /^piece=[\w-]+\/([\w-]+)$/.exec(h))) return '/piece/' + m[1];
  if ((m = /^make=([\w-]+)\/([\w-]+)$/.exec(h))) return `/make/${m[1]}/${m[2]}`;
  if (/^join=/.test(h)) return '/join';
  if (/^list=/.test(h)) return '/shared-list';
  if (/^saved\//.test(h)) return '/saved/list';
  if (/^maker=/.test(h)) return '/maker';                 // a maker's id is their account's: never sent
  if ((m = /^makers=([a-z][\w-]{0,39})$/.exec(h))) return '/makers/' + m[1];     // Makers by a service: Kobo's own ids
  if (/^by=/.test(h)) return h === 'by=kobo' ? '/by/kobo' : '/by';       // an author's page: the same
  if ((m = /^compare=([a-z0-9-]{1,40})$/.exec(h))) return '/compare/' + m[1];  // a tool comparison: Kobo's own ids
  return '/' + (/^[a-z]{1,20}$/.test(h) ? h : 'explore');
}
/* A visit's campaign tags, kept on the address GA4 is given so it credits the visit to them: the shop list's QR code opens
   ?utm_source=shop-list&utm_medium=print (pdf/shop-pdf.js, shopSheet). Only these three, and only plain words. */
function gaCampaign() {
  const q = new URLSearchParams(location.search), out = new URLSearchParams();
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign']) { const v = q.get(k); if (v && /^[a-z0-9_-]{1,40}$/i.test(v)) out.set(k, v); }
  const s = out.toString();
  return s ? '?' + s : '';
}
/* Every later event (Kobo's and gtag.js's own) takes this address and title, not the address bar's. */
function gaSetPage(path) { if (gtagFn) gtagFn('set', { page_location: location.origin + path + gaCampaign(), page_title: 'Kobo ' + path }); }
function trackPage(path = pagePath()) {
  if (!analyticsOn()) return;
  gaSetPage(path); gtagFn('event', 'page_view', { page_location: location.origin + path + gaCampaign(), page_title: 'Kobo ' + path });
}
// before gtag.js's own history listener (added when it loads): a Back or Forward sets the page first
window.addEventListener('popstate', () => gaSetPage(pagePath()));
/* Parameters that could carry a person's words or who they are: never sent, whatever a caller passes. */
const GA_BLOCKED = new Set(['name', 'text', 'title', 'email', 'owner', 'owner_name', 'note', 'notes', 'uid', 'user_id', 'sub']);
function track(name, params = {}) {
  if (!analyticsOn() || !/^[a-z][a-z0-9_]{0,39}$/.test(name)) return;
  const out = {};
  for (const [k, v] of Object.entries(params)) {
    if (v === null || v === undefined || GA_BLOCKED.has(k)) continue;
    out[k] = typeof v === 'string' ? v.trim().slice(0, 100) : v;
  }
  gtagFn('event', name, out);
}
/* A catalogue product's ref, when it's public (a built-in shop's, or Kobo's basics); a vendor's shop is keyed by its account. */
const gaRef = (ref) => (/^(basic:|shop:(ikea-es|servei-estacio|kobo-paint|bruguer|titanlux|proa):)/.test(String(ref || '')) ? String(ref).slice(0, 100) : 'vendor');

/* Every click on something that does something: what it is by its name in the code, where it is, and which screen. */
const GA_PLAIN = /^[a-z][a-z-]{0,24}$/i, GA_SKIP = new Set(['af', 'fill', 'tex', 'pv', 'id', 'owner', 'key', 'rateKey']);
function gaControl(el) {
  if (el.dataset.ga) return el.dataset.ga;
  for (const [k, v] of Object.entries(el.dataset)) {
    if (GA_SKIP.has(k)) continue;
    const key = k.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
    return GA_PLAIN.test(v) || /^\d{1,2}$/.test(v) ? `${key}:${v}` : key;
  }
  if (el.id && /^[a-z][a-z-]{0,24}$/.test(el.id)) return el.id;
  const href = el.tagName === 'A' ? el.getAttribute('href') || '' : '';
  if (href.startsWith('#')) return 'link:' + pagePath(href).split('/')[1];
  return (el.getAttribute('role') || el.tagName).toLowerCase();
}
/* Where a click was: the nearest data-area the UI's layout puts on its parts (header, dialog, menu, guide, piece-panel, studio,
   consent, or the page's kind); and which screen is up: gaScreenNow, 'studio' or 'guide' while one covers the page (the UI sets it). */
function gaArea(el) { const a = el.closest('[data-area]'); return a ? a.dataset.area : 'page'; }
let gaScreenNow = '';
function gaScreen() { return gaScreenNow || pagePath().split('/')[1]; }
document.addEventListener('click', (e) => {
  if (!analyticsOn()) return;
  const el = e.target.closest('button, a[href], [role="button"], [role="menuitem"], [role="tab"], input[type="checkbox"], input[type="radio"], select, summary');
  if (!el) return;
  let out = null;
  if (el.tagName === 'A') { try { const u = new URL(el.href, location.href); if (u.origin !== location.origin) out = u.hostname; } catch (er) { /* not a link */ } }
  track(out ? 'click_out' : 'ui_click', { control: gaControl(el), area: gaArea(el), screen: gaScreen(), ...(out ? { link_domain: out } : {}) });
}, true);
