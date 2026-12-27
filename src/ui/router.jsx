/* =====================================================================
   Where the app is: the address after #, Kobo's addresses as they were before the rewrite, so every link people kept still opens.
     #explore #rooms #saved #catalogue #shop #makers #admin   the pages
     #saved/<id>        one of your lists           #list=<token>   a list shared with a link
     #by=<owner|kobo>   an author's page            #maker=<id>     a maker's page
     #compare=<id>      a tool comparison (pages/compare.jsx), under the Catalogue
     #hardware          the Catalogue's Hardware, how hinges, runners and the rest work; #hardware=<id> one of them (pages/hardware.jsx)
     #piece=<owner>/<id>, #make=<shop>/<product>    a guide (How it's made), over the page it was opened from (Explore when opened
                                                    from a link): that's its page, for the header's sections and the page drawn under it
     #join=<token>      an invite to a home, over My homes
     #home=<owner>/<id>, #edit=<id>, #shared=<owner>/<id>   the home open in the studio, over the page it was opened from (studioFrom):
                                                    a published one, which anyone can open; your own; one shared with you
   ===================================================================== */
const PAGES = ['explore', 'rooms', 'saved', 'catalogue', 'shop', 'makers', 'admin'];
/* The page a home was opened from: where closing it goes back to, and the page drawn under it. The home's own entry in the history
   keeps it too (under), so it's still known when the page is loaded again with the home open. */
let studioFrom = 'explore';
function parseRoute(hash = location.hash) {
  const h = String(hash).replace(/^#/, '');
  let m;
  if ((m = /^piece=([\w-]{1,80})\/([\w-]{1,60})$/.exec(h))) return { page: routeUnderGuide(), guide: { kind: 'piece', owner: m[1], id: m[2] }, hash: h };
  if ((m = /^make=([\w-]{1,60})\/([\w-]{1,80})$/.exec(h))) return { page: routeUnderGuide(), guide: { kind: 'make', shop: m[1], product: m[2] }, hash: h };
  if ((m = /^home=([\w-]{1,80})\/([\w-]{1,60})$/.exec(h))) return { page: parseRoute('#' + studioFrom).page, studio: { kind: 'home', owner: m[1], id: m[2] }, hash: h };
  if ((m = /^shared=([\w-]{1,80})\/([\w-]{1,60})$/.exec(h))) return { page: parseRoute('#' + studioFrom).page, studio: { kind: 'shared', owner: m[1], id: m[2] }, hash: h };
  if ((m = /^edit=([\w-]{1,60})$/.exec(h))) return { page: parseRoute('#' + studioFrom).page, studio: { kind: 'edit', id: m[1] }, hash: h };
  if ((m = /^compare=([a-z0-9-]{1,40})$/.exec(h))) return { page: 'catalogue', compare: m[1], hash: h };      // a tool comparison, under the Catalogue
  if ((m = /^hardware(?:=([a-z-]{1,40}))?$/.exec(h))) return { page: 'catalogue', hardware: m[1] || '', hash: h };      // how the hardware works: '' is the list
  if ((m = /^by=([\w-]{1,80})$/.exec(h))) return { page: 'by', owner: m[1], hash: h };
  if ((m = /^maker=([\w-]{1,60})$/.exec(h))) return { page: 'makers', maker: m[1], hash: h };
  if ((m = /^makers=([a-z][\w-]{0,39})$/.exec(h))) return { page: 'makers', service: m[1], hash: h };      // Makers showing one service
  if ((m = /^saved\/([\w-]{1,60})$/.exec(h))) return { page: 'saved', list: m[1], hash: h };
  if ((m = /^list=([\w-]{20,100})$/.exec(h))) return { page: 'saved', token: m[1], hash: h };
  if ((m = /^join=([\w-]{20,100})$/.exec(h))) return { page: 'rooms', join: m[1], hash: h };
  return { page: PAGES.includes(h) ? h : 'explore', hash: h };
}
/* The page under a guide: the one it was opened from (guideFrom, guide/assembly.jsx, which is never a guide's address). Only read once
   the app runs: guideFrom is declared further on. */
function routeUnderGuide() { return parseRoute('#' + guideFrom).page; }
/* The route of the page on screen, under a guide, a home or both. */
function routeShown(r) {
  if (r.guide) r = parseRoute('#' + guideFrom);
  return r.studio ? parseRoute('#' + studioFrom) : r;
}
const hashNow = () => location.hash.replace(/^#/, '');
/* An address drawn over a page: a guide's or a home's. Told by its start, not by parseRoute: this runs as the page loads, before
   guideFrom is declared (guide/assembly.jsx). */
const OVER_PAGE = /^(piece|make|home|edit|shared)=/;
function studioTrack() {
  const s = history.state, h = OVER_PAGE.test(hashNow()) && s && typeof s.under === 'string' ? s.under : hashNow();
  if (!OVER_PAGE.test(h)) studioFrom = h || 'explore';
}
studioTrack();
window.addEventListener('hashchange', studioTrack);
/* The address of the home open in the studio (a version's is its home's). */
const studioHash = (st) => (st.version ? studioHash(st.version.back) : st.share ? `shared=${st.share.owner}/${st.id}` : st.mode === 'edit' ? `edit=${st.id}` : `home=${st.owner}/${st.id}`);
/* A home opens: its address goes on top of the page's (kobo: 'home'), so Back closes it; one opened from another takes its place, and
   one opened by its address is on the history already ('link'). */
function studioGo(st) {
  const h = studioHash(st);
  if (hashNow() === h) {
    if (!history.state || typeof history.state.under !== 'string') { try { history.replaceState({ kobo: 'link', under: studioFrom }, '', '#' + h); } catch (e) { /* not kept: a sandboxed frame */ } }
    return;
  }
  studioTrack();                            // a page the app has just gone to may not have been told yet
  const over = !!parseRoute().studio;
  try { history[over ? 'replaceState' : 'pushState'](over ? history.state : { kobo: 'home', under: studioFrom }, '', '#' + h); }
  catch (e) { location.hash = h; return; }
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
/* It's closed (the studio's arrow): back to the page under it. One opened from a link has none in the history, so its address gives
   way to the page's, and Back leaves Kobo as it would have. studioLeft: the address being left, not to be opened again meanwhile. */
let studioLeft = null;
function studioLeave() {
  if (!parseRoute().studio) return;
  if (history.state && history.state.kobo === 'home') { studioLeft = hashNow(); history.back(); return; }
  history.replaceState(null, '', '#' + studioFrom);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
/* The address as React state: it follows Back and Forward and links, and each new page is counted (analytics.js: only with a yes). */
function useRoute() {
  const [route, setRoute] = useState(() => parseRoute());
  useEffect(() => {
    let was = parseRoute(), page = routeShown(was).hash || 'explore';
    const on = () => {
      const r = parseRoute(), under = routeShown(r).hash || 'explore';
      setRoute(r); trackPage();
      if (!r.studio && !(was.studio && under === page)) window.scrollTo(0, 0);      // a home opens over the page and closes to where it was
      was = r; page = under;
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
const go = (hash) => { location.hash = hash.startsWith('#') ? hash : '#' + hash; };
