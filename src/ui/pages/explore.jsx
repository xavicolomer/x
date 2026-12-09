/* =====================================================================
   Explore: every published project in one gallery: homes (several rooms), rooms (one), and on the web pieces of furniture, picked
   with the chips. Top ranks them by their ratings (topScore, social.js), New by when they were last published; ratings are on the
   web only, and without them it's New. Above the gallery, the hero shows the season of the day and its picks; between its cards,
   the ads of the day.
   And an author's page (#by=<owner>), from any author chip.
   ===================================================================== */
const EXPLORE_KINDS = [['all', 'All'], ['homes', 'Homes'], ['rooms', 'Rooms'], ['furniture', 'Furniture']];
let exploreKind = 'all', exploreSort = 'top';
const setExploreKind = (k) => { exploreKind = k; render(); };
const setExploreSort = (s) => { exploreSort = s === 'new' ? 'new' : 'top'; render(); };
/* Loading what Explore lists: the furniture, and once signed in your stars and your lists (each loader runs at most when due). */
function useExploreData() {
  const v = useKobo();
  useEffect(() => {
    if (!S.connected) return;
    if (piecesOn()) loadPieces();
    if (ratingsOn() && S.uid && !S.ratedAt) loadMyRatings();
    if (listsOn() && S.uid && !S.listsAt) loadLists();
  }, [v]);
}

function ExplorePage({ route }) {
  useExploreData();
  if (exploreKind === 'furniture' && !piecesOn()) exploreKind = 'all';
  const sort = ratingsOn() ? exploreSort : 'new', note = accessNote(), all = exploreList(), hero = heroToday(all);
  const kinds = EXPLORE_KINDS.filter(([k]) => k !== 'furniture' || piecesOn());
  const wait = !S.ready.homes || (exploreKind === 'furniture' && !S.ready.pieces);
  const list = sortExplore(all.filter(x => exploreKind === 'all' || x.kind === exploreKind), sort);
  return (
    <PageBody area="explore">
      <PageHeader title="Real homes, measured to the centimetre"
        intro="Rooms and whole flats people have drawn from their own tape measure, furnished with products from real shops. Open one to walk around it, see what’s in it and what it costs, or copy it as a start for yours."
        action={<Button variant="contained" startIcon={<PlusIcon size={18} />} onClick={() => newHomeDialog()} data-ga="new-room">New home</Button>} />
      {hero && <Hero season={hero.season} picks={hero.picks} />}
      {note && <Notice sx={{ mb: 6 }}>{note}</Notice>}
      <Stack direction={{ xs: 'column-reverse', sm: 'row' }} spacing={3} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 5 }}>
        <Stack direction="row" spacing={2} role="group" aria-label="What to show" sx={{ flexWrap: 'wrap', rowGap: 2 }}>
          {kinds.map(([k, name]) => <Chip key={k} label={name} clickable onClick={() => setExploreKind(k)} color={exploreKind === k ? 'primary' : 'default'}
            variant={exploreKind === k ? 'filled' : 'outlined'} aria-pressed={exploreKind === k} data-ek={k} />)}
        </Stack>
        {ratingsOn() && (
          <Tabs value={sort} onChange={(e, v) => setExploreSort(v)} aria-label="Order" sx={{ minHeight: 0 }}>
            <Tab value="top" label="Top" data-es="top" />
            <Tab value="new" label="New" data-es="new" />
          </Tabs>
        )}
      </Stack>
      {wait ? <Loading /> : list.length ? <CardGrid>{withAds(list).map((x, i) => <ProjectCard key={x.type === 'ad' ? 'ad' + i : `${x.type}|${x.owner}|${x.id}`} x={x} />)}</CardGrid> : <ExploreEmpty />}
    </PageBody>
  );
}
function ExploreEmpty() {
  if (exploreKind === 'furniture') return <EmptyState title="No furniture yet">The pieces Kobo can make (a bedside table, a chest of drawers, a bookcase) are published from the studio: select one, then Publish as a project.</EmptyState>;
  const what = exploreKind === 'homes' ? 'No homes' : exploreKind === 'rooms' ? 'No rooms' : 'Nothing';
  const how = S.offline ? 'Draw a room or a whole flat from its measurements, furnish it, then press Publish to keep it here. Homes opened from files appear in My homes.'
    : S.cloud ? 'Draw a room or a whole flat from its measurements, furnish it, then press Publish. Everyone who opens Kobo will see it here.'
      : 'Draw a room or a whole flat from its measurements, furnish it, then press Publish. It will appear here for everyone with access to this page.';
  return <EmptyState title={`${what} published yet`} action={<Button variant="outlined" onClick={() => newHomeDialog()} data-ga="new-room">Draw your first room</Button>}>{how}</EmptyState>;
}
/* The hero: the season of the day and its picks, in a row that scrolls sideways. */
function Hero({ season, picks }) {
  return (
    <Paper component="section" aria-labelledby="hero-t" sx={{ bgcolor: 'primary.light', p: { xs: 5, sm: 7 }, mb: 8, borderRadius: 4 }}>
      <Stack direction="row" spacing={4} sx={{ justifyContent: 'space-between', alignItems: 'flex-start', mb: 5 }}>
        <Box>
          <Typography id="hero-t" variant="h1" component="h2">{season.title}</Typography>
          {season.text && <Typography color="text.secondary" sx={{ mt: 1.5, maxWidth: 640 }}>{season.text}</Typography>}
        </Box>
        {S.isAdmin && <Button size="small" variant="outlined" onClick={() => exploreDialog('seasons')} data-ga="explore-edit" sx={{ bgcolor: 'background.paper', flexShrink: 0 }}>Edit</Button>}
      </Stack>
      <Box sx={{ display: 'grid', gridAutoFlow: 'column', gridAutoColumns: 'min(300px, 80%)', gap: 5, overflowX: 'auto', pb: 2, scrollSnapType: 'x mandatory', '& > *': { scrollSnapAlign: 'start' } }}>
        {picks.map(x => <ProjectCard key={`${x.type}|${x.owner}|${x.id}`} x={x} />)}
      </Box>
    </Paper>
  );
}

/* ---------- An author's page ----------
   Their avatar and name, how many projects, their stars all together and how many times their projects were saved, then the
   projects, newest first. #by=kobo is Kobo's own (pieces and homes published as Kobo). */
function AuthorPage({ route }) {
  useExploreData();
  const owner = route.owner, kobo = owner === 'kobo';
  if (!S.ready.homes || (piecesOn() && !S.ready.pieces)) return <PageBody area="by"><Loading /></PageBody>;
  const { list, votes, stars, saves } = authorProjects(owner);
  const first = list[0] || { type: kobo ? 'piece' : 'home', owner, r: { house: kobo } }, a = authorOf(first);
  const facts = [plural(list.length, 'project'), ratingsOn() && votes ? `★ ${(stars / votes).toFixed(1)} from ${plural(votes, 'rating')}` : '', listsOn() && saves ? `saved ${plural(saves, 'time')}` : ''].filter(Boolean).join(' · ');
  return (
    <PageBody area="by">
      <Link href="#explore" underline="hover" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, mb: 5, fontWeight: 600 }}><ChevronLeftIcon size={18} />Explore</Link>
      <Stack direction="row" spacing={5} sx={{ alignItems: 'center', mb: 8 }}>
        <AuthorAvatar owner={owner} house={kobo} name={a.name} size={72} />
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="display" sx={{ fontSize: { xs: 30, sm: 38 } }}>{a.name || ' '}</Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>{facts}</Typography>
          {kobo && <Typography color="text.secondary" sx={{ mt: 1, maxWidth: 620 }}>Kobo’s own designs and example rooms. Nobody has built the designs yet: each comes with its parts, its cut plan and what it costs to make.</Typography>}
        </Box>
      </Stack>
      {list.length ? <CardGrid>{list.map(x => <ProjectCard key={`${x.type}|${x.owner}|${x.id}`} x={x} />)}</CardGrid>
        : <EmptyState title="Nothing published">They may have taken their projects out of Explore.</EmptyState>}
    </PageBody>
  );
}
