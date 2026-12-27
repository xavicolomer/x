/* =====================================================================
   The app's frame: the header (Kobo, the sections, Feedback, your account), the page the address names, the consent bar, the
   message at the bottom and the dialogs.
   ===================================================================== */
const SECTIONS = [
  ['explore', 'Explore', () => true], ['rooms', 'My homes', () => true], ['saved', 'Saved', () => !!(S.cloud && S.cloud.lists)],
  ['catalogue', 'Catalogue', () => true], ['makers', 'Makers', () => !!(S.cloud && S.cloud.makers)], ['shop', 'For shops', () => true],
];
/* In a narrow window (wider than a phone, whose sections are a menu: NavDrawer) the sections may not all fit, so their row scrolls sideways. A fade and a chevron at each end that has more beyond it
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
/* On a phone the sections are a menu: the button at the start of the header opens them in a drawer from the left, each with its
   icon (one meaning each: the bookmark is what you saved, the hammer stays How it's made, so Makers have the wrench). */
const NAV_ICONS = { explore: CompassIcon, rooms: HouseIcon, saved: BookmarkIcon, catalogue: BookOpenIcon, makers: WrenchIcon, shop: StoreIcon };
function NavDrawer({ open, onClose, shown, current }) {
  return (
    <Drawer anchor="left" open={open} onClose={onClose} slotProps={{ paper: { id: 'nav-drawer', 'data-area': 'nav', sx: { width: 'min(300px, 85vw)' } } }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 2, pl: 4, pr: 2, minHeight: 57, borderBottom: 1, borderColor: 'divider' }}>
        <KoboMark size={28} color={K.accent} />
        <Typography sx={{ flex: 1, fontWeight: 800, fontSize: 22, letterSpacing: '-.02em' }}>Kobo</Typography>
        <IconButton aria-label="Close the menu" onClick={onClose} data-ga="nav-close"><XIcon size={20} /></IconButton>
      </Stack>
      <List component="nav" aria-label="Sections" sx={{ p: 2 }}>
        {shown.map(([k, name]) => {
          const Ic = NAV_ICONS[k] || CompassIcon, on = k === current;
          return (
            <ListItemButton key={k} component="a" href={`#${k}`} selected={on} aria-current={on ? 'page' : undefined} data-nav={k} onClick={onClose}
              sx={{ borderRadius: 1, minHeight: 48, gap: 4, mb: 1, color: on ? 'primary.main' : 'text.primary' }}>
              <Ic size={20} aria-hidden="true" />
              <ListItemText primary={name} slotProps={{ primary: { sx: { fontWeight: on ? 800 : 600 } } }} />
            </ListItemButton>
          );
        })}
      </List>
    </Drawer>
  );
}
function AppHeader({ route }) {
  useKobo();
  const phone = useMediaQuery('(max-width:760px)'), [menu, setMenu] = useState(false);
  const shown = SECTIONS.filter(([, , on]) => on());
  const current = shown.some(([k]) => k === route.page) ? route.page : false;
  const tabsKey = shown.map(([k]) => k).join() + (phone ? ':phone' : ''), [tabsRef, fade] = useTabFade(tabsKey);
  const here = current && shown.find(([k]) => k === current)[1];
  return (
    <AppBar position="sticky" data-area="header">
      <Toolbar sx={{ gap: { xs: 2, sm: 4 }, minHeight: { xs: 56, sm: 64 }, px: { xs: 3, sm: 6 } }}>
        {phone && <IconButton edge="start" aria-label="Menu" aria-expanded={menu} aria-controls="nav-drawer" onClick={() => setMenu(true)} data-ga="nav-menu"><MenuIcon size={22} /></IconButton>}
        <Link href="#explore" aria-label="Kobo home" underline="none" sx={{ display: 'flex', alignItems: 'center', gap: 2, color: 'text.primary', flexShrink: 0 }}>
          <KoboMark size={28} color={K.accent} />
          {!phone && <Typography sx={{ fontWeight: 800, fontSize: 22, letterSpacing: '-.02em' }}>Kobo</Typography>}
        </Link>
        {phone ? (
          // where you are, since the sections are in the menu
          <Typography component="span" noWrap sx={{ flex: 1, minWidth: 0, fontWeight: 800, fontSize: 18 }}>{here || ''}</Typography>
        ) : (
          <Box sx={{ position: 'relative', flex: 1, minWidth: 0, display: 'flex' }}>
            <Tabs key={tabsKey} ref={tabsRef} value={current} variant="scrollable" scrollButtons={false} aria-label="Sections"
              sx={{ flex: 1, minWidth: 0, '& .MuiTabs-scroller': { maskImage: tabFadeMask(fade), WebkitMaskImage: tabFadeMask(fade) }, '& .MuiTab-root': { px: { xs: 2, sm: 3 } } }}>
              {shown.map(([k, name]) => <Tab key={k} value={k} label={name} href={`#${k}`} component="a" data-nav={k} />)}
            </Tabs>
            {fade.includes('s') && <TabMore tabs={tabsRef} />}
            {fade.includes('e') && <TabMore tabs={tabsRef} end />}
          </Box>
        )}
        {S.cloud && S.cloud.feedback && (phone
          ? <IconButton aria-label="Send feedback" data-ga="feedback" onClick={() => feedbackDialog()}><MessageSquareTextIcon size={20} /></IconButton>
          : <Button variant="outlined" size="small" startIcon={<MessageSquareTextIcon size={16} />} data-ga="feedback" onClick={() => feedbackDialog()}>Feedback</Button>)}
        <Account />
      </Toolbar>
      {phone && <NavDrawer open={menu} onClose={() => setMenu(false)} shown={shown} current={current} />}
    </AppBar>
  );
}
/* Signed in: your avatar, opening your menu. Signed out on the web: Sign in. Offline or on claude.ai: where your homes are kept. */
function Account() {
  useKobo();
  const [anchor, setAnchor] = useState(null), [wallet, setWallet] = useState(null);
  const open = !!anchor;
  useEffect(() => {                                 // asked for each time the menu opens: a message may have used one since
    if (!open || !S.uid || !designOn()) return undefined;
    let gone = false;
    S.cloud.design.wallet().then(w => { if (!gone) setWallet(w); }).catch(() => { if (!gone) setWallet(null); });
    return () => { gone = true; };
  }, [open, S.uid]);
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
        {designOn() && item('open-credits', <><Box component="span" sx={{ flex: 1, mr: 4 }}>AI credits…</Box><Typography component="span" variant="body2" color="text.secondary">{creditsSaid(wallet)}</Typography></>, () => creditsDialog())}
        {analyticsAsks() && item('open-privacy', 'Privacy and cookies…', () => privacyDialog())}
        <MenuItem component="a" href={KOBO_INSTAGRAM} target="_blank" rel="noopener" data-ga="open-instagram" onClick={close}>Kobo on Instagram ↗</MenuItem>
        {item('sign-out', 'Sign out', () => S.cloud.signOut())}
      </Menu>
    </>
  );
}
/* What's left in the AI wallet, free and bought together; admins have no wallet and no limit. Nothing until it's known. */
const creditsSaid = (w) => (!w ? '' : w.unlimited ? 'Unlimited' : isFinite(w.free + w.bought) ? `${w.free + w.bought} left` : '');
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

/* The page the address names; under a guide or a home, the page it was opened from (routeShown, router.jsx). */
function PageFor({ route: addr }) {
  useKobo();
  const route = routeShown(addr);
  if (!S.connected) return <PageBody><LinearProgress aria-label="Loading" sx={{ maxWidth: 240, mx: 'auto', mt: 20 }} /></PageBody>;
  switch (route.page) {
    case 'rooms': return <HomesPage route={route} />;
    case 'saved': return <SavedPage route={route} />;
    case 'catalogue': return route.compare ? <ComparePage route={route} /> : route.hardware ? <HardwarePage route={route} /> : <CataloguePage route={route} />;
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
      <StudioHost route={route} />
      <ConsentBar />
      <Toaster />
      <DialogHost />
    </ThemeProvider>
  );
}
