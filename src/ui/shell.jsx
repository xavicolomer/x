/* =====================================================================
   The app's frame: the header (Kobo, the sections, Feedback, your account), the page the address names, the consent bar, the
   message at the bottom and the dialogs.
   ===================================================================== */
const SECTIONS = [
  ['explore', 'Explore', () => true], ['rooms', 'My homes', () => true], ['saved', 'Saved', () => !!(S.cloud && S.cloud.lists)],
  ['catalogue', 'Catalogue', () => true], ['makers', 'Makers', () => !!(S.cloud && S.cloud.makers)], ['shop', 'For shops', () => true],
];
function AppHeader({ route }) {
  useKobo();
  const phone = useMediaQuery('(max-width:760px)');
  const shown = SECTIONS.filter(([, , on]) => on());
  const current = shown.some(([k]) => k === route.page) ? route.page : false;
  return (
    <AppBar position="sticky" data-area="header">
      <Toolbar sx={{ gap: { xs: 2, sm: 4 }, minHeight: { xs: 56, sm: 64 }, px: { xs: 3, sm: 6 } }}>
        <Link href="#explore" aria-label="Kobo home" underline="none" sx={{ display: 'flex', alignItems: 'center', gap: 2, color: 'text.primary', flexShrink: 0 }}>
          <KoboMark size={28} color="#2c6b58" />
          {!phone && <Typography sx={{ fontWeight: 800, fontSize: 22, letterSpacing: '-.02em' }}>Kobo</Typography>}
        </Link>
        <Tabs key={shown.map(([k]) => k).join()} value={current} variant="scrollable" scrollButtons={false} aria-label="Sections" sx={{ flex: 1, minWidth: 0 }}>
          {shown.map(([k, name]) => <Tab key={k} value={k} label={name} href={`#${k}`} component="a" data-nav={k} />)}
        </Tabs>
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
