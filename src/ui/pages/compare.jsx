/* =====================================================================
   Compare before you buy: Kobo's articles comparing the tools its guides use and the machines makers use (src/data/compare,
   docs/CATALOG.md "Comparisons"). The Catalogue lists them under Wood and tools (CompareList, from COMPARE_INDEX, which the build
   puts in the page), a tool's card links to its own (cmpForTool), and each opens at #compare=<id> (ComparePage), the article
   loaded the first time one is opened (compare/articles.js, import()). The app shows them in English; kobo.design has them in
   English and Spanish, built from the same files (tools/compare-pages.mjs).
   What's compared is what makers publish, never our own tests; no prices. Every product links to its Amazon listing (cmpBuy):
   through Settings' programme for amazon.es when there is one, else with Kobo's own tag (AMAZON_TAG) on kobo.design's sites only,
   and the page says so before the links.
   ===================================================================== */
/* The articles' icons (each article names one): the Catalogue's tool icons, and the machines'. */
const CMP_ICONS = { printer: PrinterIcon, 'flask-conical': FlaskConicalIcon, zap: ZapIcon };
const cmpIcon = (name) => CMP_ICONS[name] || CAT_TOOL_ICONS[name] || ToolboxIcon;
/* A tool's comparison, by its TOOLS key (kits.js): a tool card's link to it. */
const cmpForTool = (key) => COMPARE_INDEX.find(a => a.tool === key) || null;

/* The articles, loaded once: null until they've come, false if they couldn't. */
let cmpMod = null, cmpP = null;
function useCompare() {
  const [m, setM] = useState(cmpMod);
  useEffect(() => {
    if (cmpMod) return;
    let on = true;
    if (!cmpP) cmpP = import('./compare/articles.js').then(x => (cmpMod = x)).catch(() => { cmpP = null; return false; });
    cmpP.then(x => { if (on) setM(x); });
    return () => { on = false; };
  }, []);
  return m;
}

/* ---------- The Catalogue's list ---------- */
/* One card per article: its icon, title, line and how many it compares. except: the article open, under which the others are listed. */
function CompareList({ except }) {
  const list = COMPARE_INDEX.filter(a => a.id !== except);
  if (!list.length) return null;
  return (
    <Box component="section" aria-labelledby="cmp-list-t">
      <Typography id="cmp-list-t" variant="h2" sx={{ mb: 1 }}>Compare before you buy</Typography>
      <Typography color="text.secondary" sx={{ mb: 4, maxWidth: 680 }}>The tools Kobo’s guides use, and the machines makers use, compared from what each maker publishes: who each one suits and what to watch for.</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(240px, 100%), 1fr))', gap: 3 }}>
        {list.map(a => {
          const Ic = cmpIcon(a.icon);
          return (
            <Card key={a.id} variant="outlined" sx={{ display: 'flex' }}>
              <CardActionArea href={'#compare=' + a.id} data-ga="compare-open" data-compare={a.id} sx={{ display: 'flex', alignItems: 'flex-start', gap: 3, p: 4 }}>
                <Box sx={{ color: 'primary.main', bgcolor: 'primary.light', borderRadius: 2, width: 40, height: 40, display: 'grid', placeItems: 'center', flexShrink: 0 }}><Ic size={22} /></Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="subtitle1" component="h3">{a.en.title}</Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{a.en.short}</Typography>
                  <Num sx={{ display: 'block', mt: 1.5, color: 'text.secondary', fontSize: 13 }}>{plural(a.n, 'compared', 'compared')}</Num>
                </Box>
              </CardActionArea>
            </Card>
          );
        })}
      </Box>
    </Box>
  );
}

/* ---------- An article ---------- */
/* Its Amazon link: Settings' programme for amazon.es when it tags it, else Kobo's own tag where Amazon pays for it (tagsHere:
   app.kobo.design; the offline file and claude.ai get the plain listing). */
function cmpBuy(a, p, M) {
  const url = M.amazonUrl(p.asin), b = buyLink(url, `compare:${a.id}:${p.id}`);
  if (b.sponsored) return { href: b.href, rel: 'sponsored noopener', sponsored: true };
  const ours = M.tagsHere(location.hostname);
  return { href: ours ? M.amazonUrl(p.asin, M.AMAZON_TAG) : url, rel: ours ? 'sponsored noopener' : 'noopener', sponsored: ours };
}
const CmpH2 = ({ id, children }) => <Typography id={id} variant="h2" sx={{ mb: 4 }}>{children}</Typography>;
function CmpLines({ title, lines, good }) {
  return (
    <Box>
      <Typography variant="subtitle2" component="h4" sx={{ mb: 1 }}>{title}</Typography>
      <Box component="ul" sx={{ m: 0, pl: 0, listStyle: 'none', display: 'grid', gap: 1 }}>
        {lines.map(s => (
          <Typography key={s} component="li" variant="body2" sx={{ display: 'flex', gap: 2 }}>
            <Box component="span" aria-hidden="true" sx={{ color: good ? 'primary.main' : 'secondary.main', display: 'flex', mt: '2px', flexShrink: 0 }}>{good ? <CheckIcon size={16} /> : <MinusIcon size={16} />}</Box>
            <span>{s}</span>
          </Typography>
        ))}
      </Box>
    </Box>
  );
}
/* The makers' photos are on kobo.design, never in the app's files or the repo (tools/compare_photos.py). A check build on this
   computer reads them from the landing's local server (the kobo-landing preview, port 8090). One that isn't there yet (not
   fetched, or not deployed) leaves its card with no photo rather than a broken one. */
const CMP_PHOTO_HOST = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'http://localhost:8090' : 'https://kobo.design';
function CmpPhoto({ p, M }) {
  const [gone, setGone] = useState(false);
  if (gone) return null;
  return (
    <Box component="figure" sx={{ m: 0 }}>
      <Box sx={{ position: 'relative', aspectRatio: '4 / 3', bgcolor: 'background.paper' }}>
        <Box component="img" src={CMP_PHOTO_HOST + M.photoPath(p)} alt={p.name} loading="lazy" decoding="async" onError={() => setGone(true)}
          sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
      </Box>
      <Typography component="figcaption" variant="caption" color="text.secondary">{M.WORDS.en.photo}: {p.photo.credit}</Typography>
    </Box>
  );
}
function CmpProduct({ a, p, M }) {
  const t = p.en, W = M.WORDS.en, buy = cmpBuy(a, p, M), lead = p.role === 'pick';
  return (
    <Card component="article" variant="outlined" sx={{ display: 'flex', flexDirection: 'column', borderColor: lead ? 'primary.main' : 'divider', borderWidth: lead ? 2 : 1 }}>
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 3, p: 5, '&:last-child': { pb: 5 }, flex: 1 }}>
        <CmpPhoto p={p} M={M} />
        <Box>
          <Chip size="small" label={M.roleText(p, 'en')} color={lead ? 'primary' : 'default'} variant={lead ? 'filled' : 'outlined'} />
          <Typography variant="h3" component="h3" sx={{ mt: 2 }}>{p.name}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{t.for}</Typography>
        </Box>
        <MetaRow><span><b>{W.kit}:</b> {t.kit || W.kitUnknown}</span></MetaRow>
        <CmpLines title={W.good} lines={t.good} good />
        <CmpLines title={W.bad} lines={t.bad} />
        <Stack direction="row" sx={{ mt: 'auto', pt: 2, gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
          <Button component="a" variant={lead ? 'contained' : 'outlined'} size="small" href={buy.href} target="_blank" rel={buy.rel} data-ga="compare-buy" data-compare={a.id}>{W.amazon} ↗</Button>
          <Link href={p.source} target="_blank" rel="noopener" variant="body2" underline="hover" data-ga="compare-maker">{W.maker} ↗</Link>
        </Stack>
      </CardContent>
    </Card>
  );
}
/* Side by side: a row per spec, a column per product, the first column kept in view when the table scrolls sideways on a phone. */
function CmpTable({ a, M, list }) {
  const first = { position: 'sticky', left: 0, bgcolor: 'background.paper', zIndex: 1, borderRight: 1, borderColor: 'divider' };
  return (
    <TableContainer component={Paper} variant="outlined" sx={{ maxWidth: '100%' }}>
      <Table size="small" aria-labelledby="cmp-side-t" sx={{ minWidth: 160 + list.length * 150 }}>
        <TableHead>
          <TableRow>
            <TableCell sx={{ ...first, minWidth: 140 }} />
            {list.map(p => <TableCell key={p.id} scope="col" sx={{ verticalAlign: 'bottom' }}>
              <Typography variant="caption" color={p.role === 'pick' ? 'primary.main' : 'text.secondary'} sx={{ display: 'block', fontWeight: 600 }}>{M.roleText(p, 'en')}</Typography>
              <Typography variant="subtitle2" component="span">{p.name}</Typography>
            </TableCell>)}
          </TableRow>
        </TableHead>
        <TableBody>
          {a.rows.map(r => (
            <TableRow key={r.key}>
              <TableCell component="th" scope="row" sx={{ ...first, color: 'text.secondary', fontWeight: 500 }}>{M.rowLabel(r, 'en')}</TableCell>
              {list.map(p => { const v = p.specs[r.key], t = M.specText(v, 'en'); return <TableCell key={p.id}>{typeof v === 'number' || typeof v === 'string' ? <Num>{t}</Num> : t}</TableCell>; })}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
function ComparePage({ route }) {
  const M = useCompare(), a = M && M.ARTICLES.find(x => x.id === route.compare);
  const back = <Link href="#catalogue" underline="hover" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, mb: 5, fontWeight: 600 }} data-ga="compare-back"><ChevronLeftIcon size={18} />Catalogue</Link>;
  if (M === null) return <PageBody area="compare">{back}<Loading /></PageBody>;
  if (!M || !a) {
    return <PageBody area="compare">{back}<EmptyState title={M ? 'There’s no such comparison' : 'Couldn’t load the comparison'}>{M ? 'It may have been renamed. The Catalogue lists them all.' : 'Check your connection and try again.'}</EmptyState></PageBody>;
  }
  // Amazon's own sentence whenever a link is tagged (never a programme's wording: every link here is Amazon's), before the links
  const W = M.WORDS.en, list = M.ordered(a), tagged = list.some(p => cmpBuy(a, p, M).sponsored);
  return (
    <PageBody area="compare">
      {back}
      <PageHeader title={a.en.title} intro={a.en.intro} />
      <Paper variant="outlined" component="section" aria-labelledby="cmp-verdict-t" sx={{ p: { xs: 4, sm: 5 }, mb: 8, bgcolor: 'primary.light', borderColor: 'transparent', maxWidth: 820 }}>
        <Typography id="cmp-verdict-t" variant="subtitle1" component="h2" sx={{ mb: 1.5 }}>{W.verdict}</Typography>
        <Typography>{a.en.verdict}</Typography>
      </Paper>
      <Box component="section" aria-labelledby="cmp-tools-t" sx={{ mb: 8 }}>
        <CmpH2 id="cmp-tools-t">{W.products}</CmpH2>
        {tagged && <Typography variant="body2" color="text.secondary" sx={{ mt: -2, mb: 4, maxWidth: 820 }}>{W.disclosure}</Typography>}
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))', gap: 4 }}>
          {list.map(p => <CmpProduct key={p.id} a={a} p={p} M={M} />)}
        </Box>
      </Box>
      <Box component="section" aria-labelledby="cmp-side-t" sx={{ mb: 8 }}>
        <CmpH2 id="cmp-side-t">{W.side}</CmpH2>
        <CmpTable a={a} M={M} list={list} />
      </Box>
      <Box component="section" aria-labelledby="cmp-matters-t" sx={{ mb: 8, maxWidth: 820 }}>
        <CmpH2 id="cmp-matters-t">{W.matters}</CmpH2>
        <Box component="ol" sx={{ m: 0, pl: 5, display: 'grid', gap: 3 }}>
          {a.matters.map(m => <Typography key={m.en} component="li">{m.en}</Typography>)}
        </Box>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 820 }}>{W.how} {W.checked} <Num>{a.checked}</Num>.</Typography>
      <Divider sx={{ my: 8 }} />
      <CompareList except={a.id} />
    </PageBody>
  );
}
