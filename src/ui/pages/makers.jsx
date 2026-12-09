/* =====================================================================
   Makers: workshops and people who make or fit what Kobo's projects need. On the web only (S.cloud.makers).
   - #makers: everyone an admin has checked, by service and town, and "List your services" (your application).
   - #maker=<id>: one maker's page: what they do, their work, their links, Report.
   The API (infra/lambda/api.mjs) keeps a maker's own version apart from the checked one, sends the emails, and hides a profile that
   two people report. A check says their links are theirs and that we've seen their work, never how good they are, and the pages
   say so. Everything a maker wrote goes into the page as React text, never as HTML. Admin is in admin.jsx.
   ===================================================================== */
const makersOn = () => !!(S.cloud && S.cloud.makers);
let makerList = null, makerListAt = 0, makerServices = null, makerRev = 0;
let makerFilter = { service: 'all', city: '' };
let makerRouteSeen = null;                               // the #makers=<service> address last applied to the filter, so the chips still change it
const MAKER_ID = /^[\w-]{1,60}$/, MAKER_PHOTO = /^[0-9a-f]{32}$/, MAKER_SERVICE_RE = /^[a-z0-9][a-z0-9-]{0,29}$/;
const MAKER_GROUP_NAMES = { make: 'Making furniture', rooms: 'Decorating rooms' };
/* Why a service isn't listed (the API's MAKER_REASONS, as the admin picks them and the maker reads them). */
const MAKER_REASON_TEXT = { code: 'We couldn’t find your code on your links', work: 'Your links don’t show past work like this', photos: 'Some of the photos seem to be someone else’s',
  area: 'We couldn’t tell where you work', other: 'Something else: see the note' };
const MAKER_CHECK_TEXT = { code: 'Their code is on one of their links', work: 'Their links show past work like this, from before this week',
  photos: 'The photos are theirs: I searched each one', area: 'Where they work is real, and their links reach them' };
const MAKER_REPORT_TEXT = { details: 'Its details are wrong', notthem: 'These aren’t their photos or links', work: 'Bad or unfinished work', other: 'Something else' };

/* A maker's profile as Kobo shows it, from anything (it's someone else's words). draft: their own, unfinished, may have no name. */
function makerClean(x, draft = false) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return draft ? makerClean({}, true) : null;
  const p = { name: str(x.name, 60).trim(), about: str(x.about, 600), city: str(x.city, 60).trim(), ships: x.ships === true,
    links: (Array.isArray(x.links) ? x.links : []).map(l => safeUrl(l)).filter(l => l && /^https:\/\//i.test(l)).slice(0, 3),
    photos: (Array.isArray(x.photos) ? x.photos : []).filter(i => typeof i === 'string' && MAKER_PHOTO.test(i)).slice(0, 6),
    services: (Array.isArray(x.services) ? x.services : []).filter(s => typeof s === 'string' && MAKER_SERVICE_RE.test(s)).slice(0, 40) };
  return p.name || draft ? p : null;
}
const makerCleanService = (s) => (s && MAKER_SERVICE_RE.test(s.id) ? { id: s.id, group: s.group === 'rooms' ? 'rooms' : 'make', name: str(s.name, 60) || s.id, about: str(s.about, 120), ...(s.retired === true ? { retired: true } : {}) } : null);
async function makerLoadServices(force = false) {
  if (makerServices && !force) return makerServices;
  try { makerServices = (await S.cloud.makers.services()).map(makerCleanService).filter(Boolean); } catch (e) { makerServices = makerServices || []; }
  return makerServices;
}
const makerServiceName = (id) => { const s = (makerServices || []).find(x => x.id === id); return s ? s.name : id; };
async function makerLoadList(force = false) {
  if (makerList && !force && Date.now() - makerListAt < 60000) return makerList;
  makerList = (await S.cloud.makers.list()).filter(m => m && MAKER_ID.test(m.id)).map(m => ({ id: m.id, checkedAt: num(m.checkedAt, 0, 1e14, 0), p: makerClean(m.profile) })).filter(m => m.p);
  makerListAt = Date.now();
  return makerList;
}
/* Something changed (a profile sent, taken off, hidden, a check saved): what both pages hold is stale, so load it again. */
function makerReset() { makerList = null; makerRev++; adminQueue = null; adminRev++; render(); }
const makerMonthYear = (t) => new Date(t).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
const makerShortDate = (t) => (t ? new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const makerErr = (er, d) => (er && er.body && typeof er.body.error === 'string' ? er.body.error : d);
const makerHost = (u) => `${hostOf(u).replace(/^www\./, '')} ↗`;
const makerLinkProps = { target: '_blank', rel: 'noopener nofollow ugc' };

/* The services and the checked makers, loaded when the page opens (and again after makerReset). */
function useMakerData() {
  useKobo();
  const [err, setErr] = useState(false);
  useEffect(() => {
    if (!S.connected || !makersOn()) return;
    if (makerList && makerServices && Date.now() - makerListAt < 60000) return;
    let live = true; setErr(false);
    Promise.all([makerLoadServices(), makerLoadList()]).then(() => { if (live) render(); }).catch(() => { if (live) setErr(true); });
    return () => { live = false; };
  }, [S.connected, makerRev]);
  return { ready: !!(makerList && makerServices), err };
}

/* ---------- The Makers page, and one maker's page ---------- */
function MakersPage({ route }) {
  useKobo();
  if (!S.connected) return <PageBody area="makers"><Loading /></PageBody>;
  if (!makersOn()) {
    return (
      <PageBody area="makers">
        <PageHeader title="Makers" />
        <EmptyState title="Makers are on Kobo on the web">Open Kobo at app.kobo.design to find people who cut, print, build and fit things.</EmptyState>
      </PageBody>
    );
  }
  if (route && route.service && makerRouteSeen !== route.hash) { makerRouteSeen = route.hash; makerFilter = { ...makerFilter, service: route.service }; }
  else if (!(route && route.service)) makerRouteSeen = null;
  return route && route.maker ? <MakerPage id={route.maker} /> : <MakerListPage />;
}

const makerSetService = (s) => { makerFilter = { ...makerFilter, service: s }; render(); };
const makerSetCity = (c) => { makerFilter = { ...makerFilter, city: c }; render(); };

function MakerListPage() {
  const { ready, err } = useMakerData();
  const head = (
    <PageHeader title="Makers" action={<Button variant="contained" onClick={() => makerApply()} data-ga="mk-apply">List your services</Button>}
      intro="Workshops and people who cut, print, build and fit what Kobo’s projects need. Kobo checked everyone here: their links are theirs, and we’ve seen their work. We don’t vouch for how good it is, so ask them for photos of similar jobs and a quote." />
  );
  if (err) return <PageBody area="makers">{head}<EmptyState title="Couldn’t load the makers">Try again in a moment.</EmptyState></PageBody>;
  if (!ready) return <PageBody area="makers">{head}<Loading /></PageBody>;
  const all = makerList;
  const svcs = makerServices.filter(s => !s.retired || all.some(m => m.p.services.includes(s.id)));
  const cities = [...new Set(all.map(m => m.p.city))].sort((a, b) => a.localeCompare(b));
  const city = cities.includes(makerFilter.city) ? makerFilter.city : '';
  const service = makerFilter.service === 'all' || svcs.some(s => s.id === makerFilter.service) ? makerFilter.service : 'all';
  // in a town: the makers there first, then the ones who send their work across Spain
  const shown = all.filter(m => (service === 'all' || m.p.services.includes(service)) && (!city || m.p.city === city || m.p.ships))
    .sort((a, b) => (city ? (b.p.city === city) - (a.p.city === city) : 0) || b.checkedAt - a.checkedAt);
  return (
    <PageBody area="makers">
      {head}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 5 }}>
        <Stack direction="row" spacing={2} role="group" aria-label="Service" sx={{ flexWrap: 'wrap', rowGap: 2 }}>
          {[{ id: 'all', name: 'All' }, ...svcs].map(s => (
            <Chip key={s.id} label={s.name} clickable onClick={() => makerSetService(s.id)} color={service === s.id ? 'primary' : 'default'}
              variant={service === s.id ? 'filled' : 'outlined'} aria-pressed={service === s.id} data-ga={`mk-svc:${s.id}`} />
          ))}
        </Stack>
        {cities.length > 1 && (
          <TextField select id="mk-city" label="Where" size="small" fullWidth={false} value={city} onChange={(e) => makerSetCity(e.target.value)}
            sx={{ minWidth: { sm: 200 } }} slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
            <MenuItem value="">Anywhere</MenuItem>
            {cities.map(c => <MenuItem key={c} value={c}>{c}</MenuItem>)}
          </TextField>
        )}
      </Stack>
      <CardGrid>
        {shown.map(m => <MakerCard key={m.id} m={m} />)}
        {!shown.length && (all.length
          ? <EmptyState title="Nobody here does that yet">Try another service, or anywhere.</EmptyState>
          : <EmptyState title="No makers yet">If you cut, print, build or fit things, be the first.</EmptyState>)}
      </CardGrid>
    </PageBody>
  );
}

function MakerCard({ m }) {
  const names = m.p.services.map(makerServiceName), href = `#maker=${m.id}`;
  return (
    <Card component="article" sx={{ display: 'flex', flexDirection: 'column' }}>
      <CardPic cover={m.p.photos[0]} href={href} ga="open-maker"><HammerIcon size={40} strokeWidth={1.5} /></CardPic>
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, p: 4, '&:last-child': { pb: 4 }, flex: 1 }}>
        <CardTitle href={href} ga="open-maker">{m.p.name}</CardTitle>
        <MetaRow><span>{m.p.city}</span>{m.p.ships && <span>Sends across Spain</span>}</MetaRow>
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1.5 }}>
          {names.slice(0, 3).map((n, i) => <Chip key={i} size="small" variant="outlined" label={n} />)}
          {names.length > 3 && <Chip size="small" variant="outlined" label={`+${names.length - 3}`} />}
        </Stack>
        <MakerChecked sx={{ mt: 'auto', pt: 1 }} />
      </CardContent>
    </Card>
  );
}
const MakerChecked = ({ sx }) => (
  <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', color: 'primary.main', fontSize: 13.5, fontWeight: 600, ...sx }}>
    <BadgeCheckIcon size={16} /><span>Checked by Kobo</span>
  </Stack>
);

function MakerPage({ id }) {
  const { ready, err } = useMakerData();
  const inList = ready ? makerList.find(x => x.id === id) : null;
  const [one, setOne] = useState({ id: null, m: undefined });
  useEffect(() => {
    if (!ready || inList) return;
    let live = true;
    S.cloud.makers.one(id).then(r => { if (live) setOne({ id, m: { id, checkedAt: num(r.checkedAt, 0, 1e14, 0), p: makerClean(r.profile) } }); })
      .catch(() => { if (live) setOne({ id, m: null }); });
    return () => { live = false; };
  }, [ready, id, !!inList]);
  const back = <Link href="#makers" underline="hover" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, mb: 5, fontWeight: 600 }}><ChevronLeftIcon size={18} />All makers</Link>;
  if (err) return <PageBody area="makers">{back}<EmptyState title="Couldn’t load the makers">Try again in a moment.</EmptyState></PageBody>;
  const m = inList || (one.id === id ? one.m : undefined);
  if (!ready || m === undefined) return <PageBody area="makers">{back}<Loading /></PageBody>;
  if (!m || !m.p) {
    return (
      <PageBody area="makers">
        {back}
        <EmptyState title="This maker isn’t listed" action={<Button variant="outlined" href="#makers">All makers</Button>}>They may have taken their profile off Kobo, or it’s waiting for a check.</EmptyState>
      </PageBody>
    );
  }
  const p = m.p, mine = id === S.uid;
  return (
    <PageBody area="makers">
      {back}
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={4} sx={{ justifyContent: 'space-between', alignItems: { sm: 'flex-end' }, mb: 5 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="display" sx={{ fontSize: { xs: 30, sm: 38 }, overflowWrap: 'anywhere' }}>{p.name}</Typography>
          <MetaRow sx={{ mt: 1 }}><span>{p.city}</span>{p.ships && <span>Sends across Spain</span>}</MetaRow>
        </Box>
        <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap', rowGap: 2, flexShrink: 0 }}>
          {p.links.map((u, i) => <Button key={u} href={u} {...makerLinkProps} variant={i === 0 ? 'contained' : 'outlined'} data-ga="maker_link">{makerHost(u)}</Button>)}
        </Stack>
      </Stack>
      <Paper variant="outlined" sx={{ display: 'flex', gap: 3, p: 4, mb: 6, bgcolor: 'primary.light', borderColor: 'transparent', alignItems: 'flex-start' }}>
        <Box sx={{ color: 'primary.main', display: 'flex', mt: 0.5 }}><BadgeCheckIcon size={20} /></Box>
        <Typography variant="body2">
          <b>Checked by Kobo{m.checkedAt ? ` in ${makerMonthYear(m.checkedAt)}` : ''}.</b> Their links are theirs, and we’ve seen their work. Kobo doesn’t vouch for how good it is or take part in what you agree: ask for photos of similar jobs and a written quote.
        </Typography>
      </Paper>
      {p.about && <Typography sx={{ maxWidth: 680, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', mb: 6 }}>{p.about}</Typography>}
      <Typography variant="h2" sx={{ mb: 3 }}>What they do</Typography>
      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2, mb: 6 }}>
        {p.services.map(s => <Chip key={s} label={makerServiceName(s)} color="primary" variant="outlined" />)}
      </Stack>
      {p.photos.length > 0 && (
        <>
          <Typography variant="h2" sx={{ mb: 3 }}>Their work</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(200px, 100%), 1fr))', gap: 3, mb: 6 }}>
            {p.photos.map(ph => (
              <Box key={ph} component="a" href={assetSrc(ph)} target="_blank" rel="noopener" sx={{ display: 'block', borderRadius: 2, overflow: 'hidden', border: 1, borderColor: 'divider', aspectRatio: '4 / 3', bgcolor: 'grey.50' }}>
                <Box component="img" alt={`Work by ${p.name}`} loading="lazy" src={assetSrc(ph)} sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              </Box>
            ))}
          </Box>
        </>
      )}
      <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap', rowGap: 2, pt: 2, borderTop: 1, borderColor: 'divider' }}>
        {mine
          ? <Button size="small" startIcon={<PencilIcon size={16} />} onClick={() => makerApply()} data-ga="mk-apply">Change your profile</Button>
          : <Button size="small" color="inherit" startIcon={<FlagIcon size={16} />} onClick={() => makerReport(id)} data-ga="mk-report" sx={{ color: 'text.secondary' }}>Report this profile</Button>}
        {S.isAdmin && !mine && <Button size="small" color="inherit" onClick={() => makerHide(id)} data-ga="mk-hide" sx={{ color: 'text.secondary' }}>Hide from Makers</Button>}
      </Stack>
    </PageBody>
  );
}

/* ---------- Report a maker ----------
   Once each; two reports hide the profile until an admin looks (the API). */
function makerReport(id) {
  if (!S.uid) { toast('Sign in to report a profile.'); S.cloud.signIn(); return; }
  showDialog(({ close }) => <MakerReportDialog id={id} close={close} />);
}
function MakerReportDialog({ id, close }) {
  const [kind, setKind] = useState('details'), [text, setText] = useState(''), [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try { await S.cloud.makers.report(id, kind, text); close(); toast('Thanks. An admin will look at it.'); makerList = null; makerRev++; render(); }
    catch (er) { setBusy(false); toast(makerErr(er, 'Couldn’t send it just now. Try again in a moment.')); }
  };
  return (
    <KoboDialog title="Report this profile" onClose={close} width={520} area="dialog"
      primary={<Button variant="contained" onClick={send} disabled={busy} data-ga="mk-report-send">Send the report</Button>}>
      <Stack direction="row" role="group" aria-label="What’s wrong" sx={{ flexWrap: 'wrap', gap: 2 }}>
        {Object.entries(MAKER_REPORT_TEXT).map(([k, n]) => (
          <Chip key={k} label={n} clickable onClick={() => setKind(k)} color={kind === k ? 'primary' : 'default'} variant={kind === k ? 'filled' : 'outlined'} aria-pressed={kind === k} data-ga={`mk-rk:${k}`} />
        ))}
      </Stack>
      <TextField label="What happened? (optional)" multiline minRows={4} value={text} onChange={(e) => setText(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
      <Typography variant="body2" color="text.secondary">An admin reads it, with your account’s name. When two people report a profile, it’s hidden until an admin has looked.</Typography>
    </KoboDialog>
  );
}

/* ---------- Admins: take a maker off the Makers page ----------
   From their page or from the check; they stay in Admin, under Hidden, until a check lists them again. */
function makerHide(id) { showDialog(({ close }) => <MakerHideDialog id={id} close={close} />); }
function MakerHideDialog({ id, close }) {
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  const hide = async () => {
    setBusy(true);
    try {
      await S.cloud.makers.review(id, { action: 'hide', note });
      close(); toast('Hidden. It’s in Admin, under Hidden.'); makerReset();
      if (location.hash !== '#makers') go('makers');
    } catch (er) { setBusy(false); toast(makerErr(er, 'Couldn’t hide it just now.')); }
  };
  return (
    <KoboDialog title="Hide from Makers" onClose={close} width={480}
      primary={<Button variant="contained" onClick={hide} disabled={busy} data-ga="mk-hide-go">Hide it</Button>}>
      <Typography variant="body2">The profile leaves the Makers page now, and its maker gets an email saying so, with your note. It waits in Admin, under Hidden, until you check it again.</Typography>
      <TextField label="A note for them (goes in the email)" multiline minRows={3} value={note} onChange={(e) => setNote(e.target.value)} slotProps={{ htmlInput: { maxLength: 1000 } }} />
    </KoboDialog>
  );
}

/* ---------- Your application: the code first, then the profile, sent for a check ----------
   Saving keeps it as yours; "Send for checking" puts it in Admin's queue. While it's listed, what you send waits for a check and the
   Makers page keeps the checked copy, except that a service you stop offering leaves it at once. */
async function makerApply() {
  if (!makersOn()) return;
  if (!S.uid) { toast('Sign in to list your services.'); S.cloud.signIn(); return; }
  let r;
  try { r = await S.cloud.makers.mine(); } catch (e) { toast('Couldn’t open your profile just now. Try again in a moment.'); return; }
  makerServices = (r.services || []).map(makerCleanService).filter(Boolean);
  showDialog(({ close }) => <MakerApplyDialog r={r} close={close} />);
}
/* A photo for the web: at most 1600 pixels across, as a JPEG. Drawing it again also leaves its metadata behind, the place it was
   taken included, which a photo from a workshop at home would otherwise give away. */
async function makerSmallerPhoto(file, max = 1600) {
  try {
    const img = await createImageBitmap(file), s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
    c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); if (img.close) img.close();
    return await new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('jpeg'))), 'image/jpeg', 0.85));
  } catch (e) { throw { code: 'unsupported_type' }; }
}

/* What stops a profile being sent for a check, field by field: the server's own checks (cleanMaker, infra/lambda/api.mjs), asked
   here first so each one shows beside its field instead of one at a time at the bottom. */
function makerMissing({ name, city, services, links, photos }) {
  const m = {};
  if (!name.trim()) m.name = 'Give your workshop or business a name';
  if (!city.trim()) m.city = 'Say which town or city you work from';
  if (!services.size) m.services = 'Pick at least one service';
  if (!links.length) m.links = 'Add a link to your website, or to a page that shows your work';
  if (!photos.length) m.photos = 'Add a photo of something you made';
  return m;
}
const makerLinksOf = (links) => links.map(u => u.trim()).filter(Boolean).map(u => (/^https?:\/\//i.test(u) ? u : 'https://' + u).replace(/^http:/i, 'https:'));

function MakerApplyDialog({ r, close }) {
  const me = r.maker || {}, svc = me.svc && typeof me.svc === 'object' ? me.svc : {}, status = me.status;
  const d = useMemo(() => makerClean(me.doc, true), [me.doc]);
  const code = /^kobo-[a-z2-9]{6}$/.test(me.code) ? me.code : '';
  const [name, setName] = useState(d.name), [city, setCity] = useState(d.city), [ships, setShips] = useState(d.ships), [about, setAbout] = useState(d.about);
  const [links, setLinks] = useState(() => [0, 1, 2].map(i => d.links[i] || ''));
  const [picked, setPicked] = useState(() => new Set(d.services)), [photos, setPhotos] = useState(() => [...d.photos]);
  const [msg, setMsg] = useState(''), [msgErr, setMsgErr] = useState(false), [photoMsg, setPhotoMsg] = useState(null);
  const [tried, setTried] = useState(false), [busy, setBusy] = useState(false), [armed, setArmed] = useState(false);
  const say = (text, error = false) => { setMsg(text); setMsgErr(error); };
  const box = useRef({});                                   // the fields, to scroll to the first one that's missing
  const missing = makerMissing({ name, city, services: picked, links: makerLinksOf(links), photos });
  const miss = tried ? missing : {};                        // marked once you've tried to send it, and gone as each is filled in
  const missNote = Object.keys(miss).length ? 'Not sent yet: fill in what’s marked in red above.' : '';
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
  const statusText = status === 'pending' ? (me.pub ? 'Listed. Your changes wait for an admin’s check; until then the Makers page shows your profile as it was checked.' : 'Waiting for an admin’s check. We’ll email you when it’s done.')
    : status === 'listed' ? `On the Makers page since ${makerShortDate(me.checkedAt)}. What you send now is checked before it shows.`
    : status === 'not-listed' ? 'Not listed yet. See why below, change what’s needed, and send it again.'
    : status === 'hidden' ? 'Hidden from the Makers page while an admin looks at it. We’ll email you when they have.'
    : 'Not sent yet. Fill this in, put your code on one of your links, then send it for checking.';
  const turned = Object.entries(svc).filter(([id, v]) => v && v.s === 'rejected' && picked.has(id));      // the last check's "not yet", and why
  const pick = (id) => setPicked(p => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const copy = async () => { try { await navigator.clipboard.writeText(code); toast('Copied your code.'); } catch (er) { toast(`Your code: ${code}`); } };
  const addPhotos = async (e) => {
    const files = [...e.target.files].slice(0, 6 - photos.length); e.target.value = '';
    if (!files.length) { setPhotoMsg({ text: 'That’s 6 photos already. Remove one first.', error: true }); return; }
    let now = photos;
    for (const [i, file] of files.entries()) {
      setPhotoMsg({ text: `Uploading photo ${i + 1} of ${files.length}…` });
      try { now = [...now, (await uploadFile(await makerSmallerPhoto(file), 'image/jpeg')).id]; setPhotos(now); }
      catch (er) { setPhotoMsg({ text: uploadError(er), error: true }); return; }
    }
    setPhotoMsg({ text: 'Photos uploaded. Save or send to keep them.' });
  };
  const showField = (k) => { const el = box.current[k]; if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); if (el.tagName === 'INPUT') el.focus({ preventScroll: true }); } };
  const send = async (submit) => {
    const doc = { name: name.trim(), city: city.trim(), ships, about: about.trim(), photos: [...photos], services: [...picked], links: makerLinksOf(links) };
    if (doc.links.some(u => !safeUrl(u))) { say('Check your links: each one is a web address, like https://instagram.com/yourname.', true); showField('links'); return; }
    const gaps = Object.keys(missing);
    if (submit && gaps.length) { setTried(true); say(''); showField(gaps[0]); return; }
    setBusy(true); say(submit ? 'Sending…' : 'Saving…');
    try {
      await S.cloud.makers.save(doc, submit);
      if (submit) { close(); toast('Sent. An admin will check it and email you.'); makerReset(); }
      else { say('Saved. Send it for checking when it’s ready.'); makerList = null; makerRev++; adminQueue = null; adminRev++; }
    } catch (er) { say(makerErr(er, 'Couldn’t save it just now. Try again in a moment.'), true); }
    setBusy(false);
  };
  const remove = async () => {
    if (!armed) { setArmed(true); return; }
    setBusy(true);
    try { await S.cloud.makers.remove(); close(); toast('Your profile is off Kobo.'); makerReset(); }
    catch (er) { setBusy(false); say('Couldn’t take it off just now. Try again in a moment.', true); }
  };
  const photoLine = miss.photos && !(photoMsg && photoMsg.error) ? { text: miss.photos, error: true } : photoMsg;
  return (
    <KoboDialog title="Your maker’s profile" onClose={close} width={620} cancel={null}
      actions={me.doc ? <Button color="error" onClick={remove} disabled={busy} data-ga="mk-delete">{armed ? 'Click again: it can’t be undone' : 'Take my profile off Kobo'}</Button> : null}
      primary={<>
        <Button variant="outlined" onClick={() => send(false)} disabled={busy} data-ga="mk-save">Save</Button>
        <Button variant="contained" onClick={() => send(true)} disabled={busy} data-ga="mk-send">Send for checking</Button>
      </>}>
      <Notice>{statusText}</Notice>
      {turned.length > 0 && (
        <Alert severity="warning" icon={<TriangleAlertIcon size={20} />}>
          <Box component="ul" sx={{ m: 0, pl: 4 }}>{turned.map(([id, v]) => <li key={id}>{`${makerServiceName(id)}: ${MAKER_REASON_TEXT[v.reason] || 'Not listed'}`}</li>)}</Box>
        </Alert>
      )}
      {me.note && <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{`From the admin: ${me.note}`}</Typography>}
      <Paper variant="outlined" sx={{ p: 4 }}>
        <Stack direction="row" spacing={3} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <Box>
            <Typography variant="caption" color="text.secondary">Your code</Typography>
            <Typography variant="num" component="div" sx={{ fontSize: 20, fontWeight: 600 }}>{code}</Typography>
          </Box>
          <Button size="small" variant="outlined" startIcon={<CopyIcon size={16} />} onClick={copy} data-ga="mk-copy">Copy</Button>
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>Put it on one of your links before you send this: on your website, or in your Instagram or Etsy bio. It’s how we know the links are yours. You can take it off once you’re listed.</Typography>
      </Paper>
      <TextField label="Workshop or business name" value={name} onChange={(e) => setName(e.target.value)} error={!!miss.name} helperText={miss.name}
        inputRef={(e) => { box.current.name = e; }} slotProps={{ htmlInput: { maxLength: 60, autoComplete: 'organization' } }} />
      <TextField label="Town or city you work from" placeholder="Girona" value={city} onChange={(e) => setCity(e.target.value)} error={!!miss.city} helperText={miss.city}
        inputRef={(e) => { box.current.city = e; }} slotProps={{ htmlInput: { maxLength: 60, autoComplete: 'address-level2' } }} />
      <FormControlLabel control={<Switch checked={ships} onChange={(e) => setShips(e.target.checked)} />} label="I send my work across Spain" sx={{ mx: 0, gap: 2 }} />
      <TextField label="About your work" placeholder="What you make, what with, how long a job usually takes" multiline minRows={4} value={about} onChange={(e) => setAbout(e.target.value)} slotProps={{ htmlInput: { maxLength: 600 }, inputLabel: { shrink: true } }} />
      <Box ref={(e) => { box.current.services = e; }}>
        <Typography variant="h3">What you offer</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>Pick from Kobo’s list. Is something missing? Tell us with Feedback, at the top of the page.</Typography>
        <Stack spacing={3}>
          {Object.entries(MAKER_GROUP_NAMES).map(([g, gname]) => {
            const list = makerServices.filter(s => s.group === g && (!s.retired || picked.has(s.id)));
            return list.length ? (
              <Box key={g}>
                <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 2 }}>{gname}</Typography>
                <Stack direction="row" role="group" aria-label={gname} sx={{ flexWrap: 'wrap', gap: 2 }}>
                  {list.map(s => {
                    const on = picked.has(s.id), ok = svc[s.id] && svc[s.id].s === 'approved';
                    return (
                      <Tooltip key={s.id} title={s.about} placement="top">
                        <Chip label={s.name} clickable onClick={() => pick(s.id)} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'} aria-pressed={on}
                          icon={ok ? <BadgeCheckIcon size={16} /> : undefined} data-ga="mk-pick" />
                      </Tooltip>
                    );
                  })}
                </Stack>
              </Box>
            ) : null;
          })}
        </Stack>
        {miss.services && <Typography variant="body2" color="error" sx={{ mt: 2 }}>{miss.services}</Typography>}
      </Box>
      <Box>
        <Typography variant="h3">Links to your work</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>Your website, Instagram, Etsy, a Google Maps listing: pages that show work you’ve done before.</Typography>
        <Stack spacing={3}>
          {links.map((u, i) => (
            <TextField key={i} type="url" label={`Link ${i + 1}${i ? ' (optional)' : ''}`} placeholder="https://" value={u}
              error={!i && !!miss.links} helperText={i ? undefined : miss.links} inputRef={i ? undefined : (e) => { box.current.links = e; }}
              onChange={(e) => setLinks(l => l.map((x, j) => (j === i ? e.target.value : x)))} slotProps={{ htmlInput: { maxLength: 300, inputMode: 'url' }, inputLabel: { shrink: true } }} />
          ))}
        </Stack>
      </Box>
      <Box ref={(e) => { box.current.photos = e; }}>
        <Typography variant="h3" sx={{ mb: 3 }}>Photos of things you made</Typography>
        {photos.length > 0 && (
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(120px, 100%), 1fr))', gap: 3, mb: 3 }}>
            {photos.map((id, i) => (
              <Stack key={id} spacing={1}>
                <Box component="img" alt={`Your photo ${i + 1}`} src={assetSrc(id)} sx={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover', borderRadius: 2, border: 1, borderColor: 'divider' }} />
                <Button size="small" variant="outlined" onClick={() => { setPhotos(p => p.filter((_, j) => j !== i)); setPhotoMsg(null); }} aria-label={`Remove photo ${i + 1}`} data-ga="mk-unphoto">Remove</Button>
              </Stack>
            ))}
          </Box>
        )}
        <Stack direction="row" spacing={3} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 2 }}>
          <Button component="label" size="small" variant="outlined" startIcon={<ImageIcon size={16} />} disabled={busy} data-ga="mk-photo-add">
            Add photos<input type="file" hidden accept="image/*" multiple onChange={addPhotos} />
          </Button>
          <Typography variant="body2" color="text.secondary" sx={{ flex: 1, minWidth: 200 }}>Up to 6, of your own work. Kobo makes them smaller and removes their location before they go up.</Typography>
        </Stack>
        <Typography variant="body2" role="status" color={photoLine && photoLine.error ? 'error' : 'text.primary'} sx={{ mt: photoLine ? 2 : 0 }}>{photoLine ? photoLine.text : ''}</Typography>
      </Box>
      <Typography variant="body2" color="text.secondary">The answer goes to your account’s email, which is never shown. The Makers page shows your name, town, words, links and photos once they’re checked.</Typography>
      <Typography variant="body2" role="status" color={missNote || msgErr ? 'error' : 'text.primary'} sx={{ minHeight: 20 }}>{missNote || msg}</Typography>
    </KoboDialog>
  );
}
