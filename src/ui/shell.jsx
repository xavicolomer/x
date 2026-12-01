/* =====================================================================
   The app's frame: the header (Kobo, the sections, Feedback, your account), the page the address names, the consent bar, the
   message at the bottom and the dialogs.
   ===================================================================== */
const SECTIONS = [
  ['explore', 'Explore', () => true], ['rooms', 'My homes', () => true], ['saved', 'Saved', () => !!(S.cloud && S.cloud.lists)],
  ['catalogue', 'Catalogue', () => true], ['makers', 'Makers', () => !!(S.cloud && S.cloud.makers)], ['shop', 'For shops', () => true],
];
/* On a phone the sections don't all fit, so their row scrolls sideways. A fade and a chevron at each end that has more beyond it
   show that it does ("s" at the start, "e" at the end, "" when everything fits): the fade alone shows nothing when the row happens
   to end between two sections. The chevron scrolls the row too; it's for a pointer, so keys and readers skip it (they move
   through the tabs themselves). */
const TAB_FADE = 24;
const tabScroller = (ref) => ref.current && ref.current.querySelector('.MuiTabs-scroller');
function useTabFade(key) {
  const ref = useRef(null), [fade, setFade] = useState('');
  useEffect(() => {
    const el = tabScroller(ref);
    if (!el) return undefined;
    const check = () => {
      const more = el.scrollWidth - el.clientWidth;
      setFade((el.scrollLeft > 2 ? 's' : '') + (el.scrollLeft < more - 2 ? 'e' : ''));
    };
    check();
    el.addEventListener('scroll', check, { passive: true });
    const ro = new ResizeObserver(check); ro.observe(el); if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => { el.removeEventListener('scroll', check); ro.disconnect(); };
  }, [key]);
  return [ref, fade];
}
const tabFadeMask = (f) => (f ? `linear-gradient(to right, ${f.includes('s') ? 'transparent' : '#000'} 0, #000 ${TAB_FADE}px, #000 calc(100% - ${TAB_FADE}px), ${f.includes('e') ? 'transparent' : '#000'} 100%)` : 'none');
function TabMore({ tabs, end }) {
  const nudge = () => { const el = tabScroller(tabs); if (el) el.scrollBy({ left: (end ? 1 : -1) * (el.clientWidth - 2 * TAB_FADE), behavior: 'smooth' }); };
  return (
    <ButtonBase aria-hidden="true" tabIndex={-1} onClick={nudge} data-ga={end ? 'tabs-more' : 'tabs-back'}
      sx={{ position: 'absolute', top: 0, bottom: 0, [end ? 'right' : 'left']: 0, width: TAB_FADE + 4, color: 'text.secondary',
        justifyContent: end ? 'flex-end' : 'flex-start', background: `linear-gradient(to ${end ? 'left' : 'right'}, ${K.bg} 16px, transparent)` }}>
      {end ? <ChevronRightIcon size={16} /> : <ChevronLeftIcon size={16} />}
    </ButtonBase>
  );
}
function AppHeader({ route }) {
  useKobo();
  const phone = useMediaQuery('(max-width:760px)');
  const shown = SECTIONS.filter(([, , on]) => on());
  const current = shown.some(([k]) => k === route.page) ? route.page : false;
  const tabsKey = shown.map(([k]) => k).join(), [tabsRef, fade] = useTabFade(tabsKey);
  return (
    <AppBar position="sticky" data-area="header">
      <Toolbar sx={{ gap: { xs: 2, sm: 4 }, minHeight: { xs: 56, sm: 64 }, px: { xs: 3, sm: 6 } }}>
        <Link href="#explore" aria-label="Kobo home" underline="none" sx={{ display: 'flex', alignItems: 'center', gap: 2, color: 'text.primary', flexShrink: 0 }}>
          <KoboMark size={28} color="#2c6b58" />
          {!phone && <Typography sx={{ fontWeight: 800, fontSize: 22, letterSpacing: '-.02em' }}>Kobo</Typography>}
        </Link>
        <Box sx={{ position: 'relative', flex: 1, minWidth: 0, display: 'flex' }}>
          <Tabs key={tabsKey} ref={tabsRef} value={current} variant="scrollable" scrollButtons={false} aria-label="Sections"
            sx={{ flex: 1, minWidth: 0, '& .MuiTabs-scroller': { maskImage: tabFadeMask(fade), WebkitMaskImage: tabFadeMask(fade) }, '& .MuiTab-root': { px: { xs: 2, sm: 3 } } }}>
            {shown.map(([k, name]) => <Tab key={k} value={k} label={name} href={`#${k}`} component="a" data-nav={k} />)}
          </Tabs>
          {fade.includes('s') && <TabMore tabs={tabsRef} />}
          {fade.includes('e') && <TabMore tabs={tabsRef} end />}
        </Box>
        {S.cloud && S.cloud.feedback && (phone
          ? <IconButton aria-label="Send feedback" data-ga="feedback" onClick={() => feedbackDialog()}><MessageSquareTextIcon size={20} /></IconButton>
          : <Button variant="outlined" size="small" startIcon={<MessageSquareTextIcon size={16} />} data-ga="feedback" onClick={() => feedbackDialog()}>Feedback</Button>)}
        <Account />
      </Toolbar>
    </AppBar>
  );
}
/* Signed in: your avatar, opening your menu. Signed out on the web: Sign in. Offline or on claude.ai: where your homes are kept. */
function Account() {
  useKobo();
  const [anchor, setAnchor] = useState(null);
  if (!S.connected) return null;
  if (S.cloud && !S.uid) return <Button variant="contained" size="small" onClick={() => S.cloud.signIn()} data-ga="sign-in">Sign in</Button>;
  if (!S.cloud) return <Typography variant="body2" color="text.secondary" sx={{ display: { xs: 'none', md: 'block' } }}>{S.offline ? 'Offline · saved in this browser' : (S.me && S.me.name) || ''}</Typography>;
  const me = S.me || {}, close = () => setAnchor(null);
  const item = (key, label, act) => <MenuItem key={key} data-ga={key} onClick={() => { close(); act(); }}>{label}</MenuItem>;
  return (
    <>
      <IconButton onClick={(e) => setAnchor(e.currentTarget)} aria-label={`Your account: ${me.name || 'you'}`} aria-haspopup="menu" sx={{ p: 0.5 }}>
        <Avatar src={me.avatarUrl || undefined} alt="" sx={{ width: 36, height: 36, bgcolor: 'primary.main', fontSize: 14, fontWeight: 800 }}>{initialsOf(me.name)}</Avatar>
      </IconButton>
      <Menu anchorEl={anchor} open={!!anchor} onClose={close} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { 'data-area': 'menu' } }}>
        <Box sx={{ px: 4, py: 2 }}>
          <Typography variant="subtitle1">{me.name || 'You'}</Typography>
          <Typography variant="body2" color="text.secondary">{me.email || 'Signed in'}</Typography>
        </Box>
        <Divider />
        {S.isAdmin && [item('open-admin', 'Admin', () => go('admin')), item('open-settings', 'Settings', () => settingsDialog()),
          item('open-explore', 'Explore’s hero and ads', () => exploreDialog()), item('open-feedback', 'Feedback people sent', () => feedbackList()), <Divider key="d" />]}
        {item('open-units', 'Units…', () => unitsDialog())}
        {analyticsAsks() && item('open-privacy', 'Privacy and cookies…', () => privacyDialog())}
        {item('sign-out', 'Sign out', () => S.cloud.signOut())}
      </Menu>
    </>
  );
}
/* Initials for an avatar: the first letters of the first two words of a name. */
const initialsOf = (name) => String(name || '?').trim().split(/\s+/).map(w => [...w][0] || '').join('').slice(0, 2).toUpperCase() || '?';

/* Analytics asks once (analytics.js): both answers weigh the same, and nothing from Google loads before a yes. */
function ConsentBar() {
  useKobo();
  if (!consentAsk) return null;
  return (
    <Paper role="region" aria-label="Analytics" data-area="consent" sx={{ position: 'fixed', zIndex: 1400, left: 16, right: 16, bottom: 16, mx: 'auto', maxWidth: 760, p: { xs: 4, sm: 5 },
      boxShadow: '0 6px 24px rgba(17, 17, 17, .12)', display: 'flex', gap: 4, alignItems: { sm: 'center' }, flexDirection: { xs: 'column', sm: 'row' } }}>
      <Typography variant="body2" sx={{ flex: 1 }}>
        Can Kobo count your visits and clicks with Google Analytics? It shows us what people use, so we know what to make better. It never sends your homes, your name or what you type. <Link href="privacy.html" target="_blank" rel="noopener">Privacy</Link>
      </Typography>
      <Stack direction="row" spacing={2} sx={{ flexShrink: 0 }}>
        <Button variant="outlined" data-consent="denied" onClick={() => setConsent('denied')}>No, thanks</Button>
        <Button variant="outlined" data-consent="granted" onClick={() => setConsent('granted')}>Yes, count them</Button>
      </Stack>
    </Paper>
  );
}
/* toast(msg): one line at the bottom for a few seconds. */
function Toaster() {
  useKobo();
  const [open, setOpen] = useState(false), seen = useRef(0);
  useEffect(() => { if (toastNow.n !== seen.current) { seen.current = toastNow.n; setOpen(!!toastNow.msg); } });     // toast(''): take it away
  return <Snackbar open={open} onClose={(e, why) => { if (why !== 'clickaway') setOpen(false); }} autoHideDuration={4200} message={toastNow.msg} key={toastNow.n}
    anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} role="status" />;
}

/* The page the address names; under a guide, the page the guide was opened from (guideFrom, guide/assembly.jsx). */
function PageFor({ route: addr }) {
  useKobo();
  const route = addr.guide ? parseRoute('#' + guideFrom) : addr;
  if (!S.connected) return <PageBody><LinearProgress aria-label="Loading" sx={{ maxWidth: 240, mx: 'auto', mt: 20 }} /></PageBody>;
  switch (route.page) {
    case 'rooms': return <HomesPage route={route} />;
    case 'saved': return <SavedPage route={route} />;
    case 'catalogue': return <CataloguePage route={route} />;
    case 'shop': return <ShopPage route={route} />;
    case 'makers': return <MakersPage route={route} />;
    case 'admin': return <AdminPage route={route} />;
    case 'by': return <AuthorPage route={route} />;
    default: return <ExplorePage route={route} />;
  }
}
function App() {
  const route = useRoute();
  return (
    <ThemeProvider theme={koboTheme}>
      <CssBaseline />
      <AppHeader route={route} />
      <Box component="main"><PageFor route={route} /></Box>
      <GuideHost route={route} />
      <StudioHost />
      <ConsentBar />
      <Toaster />
      <DialogHost />
    </ThemeProvider>
  );
}
