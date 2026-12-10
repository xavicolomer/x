/* =====================================================================
   Where the app is: the address after #, Kobo's addresses as they were before the rewrite, so every link people kept still opens.
     #explore #rooms #saved #catalogue #shop #makers #admin   the pages
     #saved/<id>        one of your lists           #list=<token>   a list shared with a link
     #by=<owner|kobo>   an author's page            #maker=<id>     a maker's page
     #compare=<id>      a tool comparison (pages/compare.jsx), under the Catalogue
     #piece=<owner>/<id>, #make=<shop>/<product>    a guide (How it's made), over the page it was opened from (Explore when opened
                                                    from a link): that's its page, for the header's sections and the page drawn under it
     #join=<token>      an invite to a home, over My homes
   ===================================================================== */
const PAGES = ['explore', 'rooms', 'saved', 'catalogue', 'shop', 'makers', 'admin'];
function parseRoute(hash = location.hash) {
  const h = String(hash).replace(/^#/, '');
  let m;
  if ((m = /^piece=([\w-]{1,80})\/([\w-]{1,60})$/.exec(h))) return { page: routeUnderGuide(), guide: { kind: 'piece', owner: m[1], id: m[2] }, hash: h };
  if ((m = /^make=([\w-]{1,60})\/([\w-]{1,80})$/.exec(h))) return { page: routeUnderGuide(), guide: { kind: 'make', shop: m[1], product: m[2] }, hash: h };
  if ((m = /^compare=([a-z0-9-]{1,40})$/.exec(h))) return { page: 'catalogue', compare: m[1], hash: h };      // a tool comparison, under the Catalogue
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
/* The address as React state: it follows Back and Forward and links, and each new page is counted (analytics.js: only with a yes). */
function useRoute() {
  const [route, setRoute] = useState(() => parseRoute());
  useEffect(() => {
    const on = () => { setRoute(parseRoute()); trackPage(); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
const go = (hash) => { location.hash = hash.startsWith('#') ? hash : '#' + hash; };
