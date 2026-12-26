/* =====================================================================
   The account menu's dialogs and Feedback (DESIGN.md, Dialogs): Feedback, Privacy and cookies, Units, and for admins Settings
   (affiliate programmes), Explore's hero and ads, Feature on Explore, and the feedback people sent.
   Everything people wrote, and every name from storage, goes in as React text, never as HTML.
   ===================================================================== */

/* ---------- shared bits ---------- */
/* A text field with the limits and the plain-input habits set in one place. */
function AcctField({ label, value, onChange, max, type, select, plain, help, children, ...rest }) {
  const html = { ...(max ? { maxLength: max } : {}), ...(plain ? { spellCheck: false, autoCapitalize: 'off' } : {}) };
  return (
    <TextField label={label} value={value} onChange={(e) => onChange(e.target.value)} type={type} select={select} helperText={help}
      slotProps={{ htmlInput: html, inputLabel: type === 'date' || select ? { shrink: true } : undefined, select: select ? { displayEmpty: true } : undefined }} {...rest}>{children}</TextField>
  );
}
/* Two fields side by side, one above the other on phones. */
function AcctRow({ children }) { return <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3}>{children}</Stack>; }
/* A message under the form: a validation, an upload's progress. */
function AcctStatus({ msg }) { return msg ? <Notice><span role="status">{msg}</span></Notice> : null; }
const acctHidden = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' };
const acctFocus = (id) => { const el = document.getElementById(id); if (el) el.focus(); };
const acctClone = (x) => JSON.parse(JSON.stringify(x));
const acctSaveFailed = 'Couldn’t save. Check that you’re signed in as an admin and try again.';

/* ---------- Feedback: from anywhere on the web, kept in Kobo's database for its admins ----------
   What someone writes goes with its kind and where they are: the page's kind, never a home's name. Signed in, with their account,
   so Kobo can answer; signed out, without a name. */
const FB_KINDS = { idea: 'An idea', problem: 'Something’s wrong', praise: 'Something I like', privacy: 'My data' };
/* Kobo's Instagram (a Business account since 13 December 2026, open to messages): in Feedback's way to reach us and the account
   menu here, and in kobo.design's footers (landing/, tools/compare-pages.mjs). */
const KOBO_INSTAGRAM = 'https://www.instagram.com/app.kobo.design/';
function fbWhere() {
  const r = parseRoute(location.hash);
  return '/' + r.page + (r.guide ? ' · How it’s made' : r.studio ? ' · a home open' : '');
}
function feedbackDialog(start = 'idea') {             // start: the kind it opens on (a refused picture's "tell us": problem)
  if (!S.cloud || !S.cloud.feedback) { toast('Feedback is sent from Kobo on the web.'); return; }
  showDialog(({ close }) => <FeedbackForm close={close} start={Object.hasOwn(FB_KINDS, start) ? start : 'idea'} />);
}
function FeedbackForm({ close, start = 'idea' }) {
  useKobo();
  const [kind, setKind] = useState(start), [text, setText] = useState(''), [sending, setSending] = useState(false);
  const send = async () => {
    const t = text.trim();
    if (!t) { acctFocus('fb-text'); return; }
    setSending(true);
    try { await S.cloud.feedback.send({ kind, text: t, where: fbWhere() }); close(); track('feedback_sent', { kind }); toast('Thanks: it’s with us now.'); }
    catch (er) { setSending(false); toast('Couldn’t send it just now. Try again in a moment.'); }
  };
  const contact = S.cloud.contact;
  return (
    <KoboDialog title="Send feedback" area="feedback" onClose={close} width={580}
      primary={<Button variant="contained" id="fb-send" data-ga="feedback-send" disabled={sending} onClick={send}>Send</Button>}>
      <Stack direction="row" role="group" aria-label="What it's about" sx={{ flexWrap: 'wrap', gap: 2 }}>
        {Object.entries(FB_KINDS).map(([k, n]) => (
          <Chip key={k} label={n} data-fb-kind={k} clickable aria-pressed={k === kind} variant={k === kind ? 'filled' : 'outlined'} color={k === kind ? 'primary' : 'default'} onClick={() => setKind(k)} />
        ))}
      </Stack>
      <TextField id="fb-text" label="What would you tell us?" multiline minRows={5} value={text} onChange={(e) => setText(e.target.value)} autoFocus required
        placeholder="What you were doing, what you expected, what would make Kobo better" slotProps={{ htmlInput: { maxLength: 2000 } }} />
      <Typography variant="body2" color="text.secondary">
        {S.uid ? 'Sent with your account, so we can answer you.' : 'Sent without your name. Sign in first if you’d like an answer.'} It says which page you’re on, never what’s in your homes.
        {' '}Or {contact && <>write to <Link href={`mailto:${contact}`}>{contact}</Link>, or </>}message <Link href={KOBO_INSTAGRAM} target="_blank" rel="noopener" data-ga="feedback-instagram">Kobo on Instagram ↗</Link>.
        {analyticsAsks() && <> <Link component="button" type="button" variant="body2" data-fb-privacy data-ga="feedback-privacy" onClick={() => privacyDialog()} sx={{ verticalAlign: 'baseline' }}>Privacy and cookies</Link></>}
      </Typography>
    </KoboDialog>
  );
}

/* ---------- Privacy and cookies: the one choice Kobo asks for (analytics.js), changed at any time, and its page ---------- */
function privacyDialog() { showDialog(({ close }) => <PrivacyPanel close={close} />); }
function PrivacyPanel({ close }) {
  const [on, setOn] = useState(() => consentRead() === 'granted');
  const change = (e) => {
    const yes = e.target.checked;
    setConsent(yes ? 'granted' : 'denied'); setOn(yes);
    toast(yes ? 'Thanks: Kobo counts your visits now.' : 'Off: nothing more goes to Google, and its cookies are gone.');
  };
  return (
    <KoboDialog title="Privacy and cookies" area="privacy" onClose={close} width={480}>
      {internalDevice() ? (
        /* an admin has signed in on this device: it's never counted (analytics.js), so there's nothing to switch */
        <Typography variant="body2">
          Kobo doesn’t count visits from this device: someone from Kobo has signed in on it, and nothing from Google loads here. Clear this site’s data in your browser to have it counted again.
        </Typography>
      ) : (<>
        <FormControlLabel control={<Switch id="pv-ga" checked={on} onChange={change} />} label="Count my visits and clicks with Google Analytics" sx={{ mx: 0, gap: 3 }} />
        <Typography variant="body2" color="text.secondary">
          It shows us what people use, so we know what to make better: the kinds of page you open and the controls you click, never your homes, your name or what you type. Off, nothing from Google loads, and its cookies are deleted.
        </Typography>
      </>)}
      <Typography variant="body2"><Link href="privacy.html" target="_blank" rel="noopener" data-ga="privacy-page">What Kobo keeps, and why ↗</Link></Typography>
    </KoboDialog>
  );
}

/* ---------- What people sent, for Kobo's admins: open first, newest first, each with its kind, where it came from, who (when signed in) ---------- */
async function feedbackList() {
  let list = [];
  try { list = await S.cloud.feedback.list(); } catch (e) { toast('Couldn’t load the feedback just now.'); return; }
  showDialog(({ close }) => <FeedbackSent close={close} first={list} />);
}
function FeedbackSent({ close, first }) {
  const [list, setList] = useState(first), [busy, setBusy] = useState(null);
  const rows = useMemo(() => [...list].sort((a, b) => (a.done - b.done) || (b.at - a.at)), [list]);
  const mark = async (x, done) => {
    setBusy(x.id);
    try { await S.cloud.feedback.done(x.id, done); setList(l => l.map(y => y.id === x.id ? { ...y, done } : y)); }
    catch (er) { toast('Couldn’t change that just now.'); }
    setBusy(null);
  };
  const open = list.filter(x => !x.done).length;
  return (
    <KoboDialog title="Feedback people sent" area="feedback-list" onClose={close} width={640}>
      <Typography variant="body2" color="text.secondary">{open} open, {list.length - open} done.</Typography>
      {rows.length ? (
        <Stack spacing={3}>
          {rows.map(x => (
            <Paper key={x.id} variant="outlined" sx={{ p: 4, opacity: x.done ? 0.6 : 1 }}>
              <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 2 }}>
                <Chip size="small" label={FB_KINDS[x.kind] || 'Other'} />
                <Typography variant="caption" color="text.secondary">
                  {new Date(x.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {x.signedIn ? x.ownerName || 'Signed in' : 'Signed out'} · {x.where || '—'}
                </Typography>
              </Stack>
              <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{x.text}</Typography>
              <FormControlLabel sx={{ mt: 2, mx: 0, gap: 2 }} label="Done"
                control={<Switch size="small" checked={!!x.done} disabled={busy === x.id} data-ga="feedback-done" onChange={(e) => mark(x, e.target.checked)} />} />
            </Paper>
          ))}
        </Stack>
      ) : <Typography color="text.secondary">Nothing yet.</Typography>}
    </KoboDialog>
  );
}

/* ---------- Units: metric or imperial, for this device (app-data.js) ----------
   Choosing only sets the preference and draws the screens again. The studio, which drew its panels itself, has to redraw its
   lengths when render() announces the change (see the report). */
function unitsDialog() { showDialog(({ close }) => <UnitsPanel close={close} />); }
function UnitsPanel({ close }) {
  useKobo();
  const region = useMemo(() => {
    const code = browserRegion();
    try { return code ? new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code : ''; } catch (e) { return code; }
  }, []);
  const sys = unitSys();
  const opt = (u, name, about) => (
    <ToggleButton value={u} data-units={u} data-ga={`units-${u}`} sx={{ flex: 1, flexDirection: 'column', alignItems: 'flex-start', gap: 1, p: 4, textAlign: 'left', '&.Mui-selected': { bgcolor: 'primary.light', color: 'text.primary', outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -2 } }}>
      <Typography variant="subtitle1" component="span">{name}</Typography>
      <Typography variant="body2" component="span" color="text.secondary" sx={{ fontWeight: 400 }}>{about}</Typography>
    </ToggleButton>
  );
  return (
    <KoboDialog title="Units" area="units" onClose={close} width={520}>
      <ToggleButtonGroup exclusive fullWidth value={sys} aria-label="Units" onChange={(e, u) => { if (u) { pickUnits(u); render(); } }} sx={{ gap: 3, '& .MuiToggleButtonGroup-grouped': { border: 1, borderColor: 'divider', borderRadius: '10px !important', ml: '0 !important' } }}>
        {opt('metric', 'Metric', 'Centimetres and metres, m², litres')}
        {opt('imperial', 'Imperial', 'Feet and inches, square feet, US gallons')}
      </ToggleButtonGroup>
      <Typography variant="body2" color="text.secondary">
        {unitsPicked() ? 'Your choice, on this device.' : `Chosen from your browser’s country${region ? `, ${region}` : ''}.`} Your measurements stay as they are; only how they’re shown and typed changes.
      </Typography>
    </KoboDialog>
  );
}

/* ---------- Settings, for Kobo's admins: the affiliate programmes (catalog.js, docs/CATALOG.md) ----------
   One programme per shop website: its tracking reaches every link to that website, whichever vendor's product it is. Homes keep
   plain links and the tracking is added when a link is drawn, so a change here reaches every home at once. */
const ACCT_NEW_PROGRAMME = { name: '', hosts: [], mode: 'param', param: '', value: '', template: '', disclosure: '', priceOnSite: false };
function settingsDialog() {
  if (!S.db) { toast('Settings need a connection to Kobo.'); return; }
  showDialog(({ close }) => <SettingsForm close={close} />);
}
const acctHosts = (text) => String(text || '').split(/[\s,]+/).map(cleanHost).filter(Boolean);
function SettingsForm({ close }) {
  const [rows, setRows] = useState(() => {
    const list = S.affiliates.programmes.length ? acctClone(S.affiliates.programmes) : [{ ...ACCT_NEW_PROGRAMME, name: 'Amazon', hosts: ['amazon.es'], param: 'tag', priceOnSite: true }];
    return list.map(p => ({ ...p, _k: newId('pg'), hostsText: (p.hosts || []).join(', ') }));
  });
  const [status, setStatus] = useState(''), [saving, setSaving] = useState(false);
  const links = useMemo(() => allProducts().map(p => p.url).filter(Boolean), []);
  const own = useMemo(() => [...S.shops.values()].filter(v => v.affiliate).map(v => v.name), []);
  const reachText = (text) => {
    const hosts = acctHosts(text).filter(h => HOST.test(h));
    if (!hosts.length) return 'Type the shop’s website, like amazon.es';
    const n = links.filter(u => { const h = hostOf(u); return hosts.some(x => h === x || h.endsWith('.' + x)); }).length;
    return `Reaches ${n.toLocaleString()} link${n === 1 ? '' : 's'} in the catalogue`;
  };
  const set = (i, k, v) => setRows(rs => rs.map((r, j) => j === i ? { ...r, [k]: v } : r));
  const add = () => { setRows(rs => [...rs, { ...ACCT_NEW_PROGRAMME, _k: newId('pg'), hostsText: '' }]); setTimeout(() => acctFocus(`pg${rows.length}-name`), 50); };
  const remove = (i) => setRows(rs => rs.filter((r, j) => j !== i));
  const save = async () => {
    const list = rows.map(r => ({ id: r.id, name: r.name.trim(), hosts: acctHosts(r.hostsText), mode: r.mode, param: r.param.trim(), value: r.value.trim(), template: r.template.trim(), disclosure: r.disclosure.trim(), priceOnSite: !!r.priceOnSite }));
    const seen = new Set();
    for (const [i, p] of list.entries()) {
      const who = p.name || p.hosts[0] || 'A programme';
      if (!p.hosts.length || !p.hosts.every(h => HOST.test(h))) { setStatus(`${who}: type the shop’s website as its domain, like amazon.es.`); acctFocus(`pg${i}-hosts`); return; }
      for (const h of p.hosts) { if (seen.has(h)) { setStatus(`${h} is in two programmes. Keep it in one.`); acctFocus(`pg${i}-hosts`); return; } seen.add(h); }
      if (p.mode === 'param' && !(/^[\w-]{1,30}$/.test(p.param) && /^[\w.-]{1,60}$/.test(p.value))) { setStatus(`${who}: the parameter and its value can only use letters, numbers, dots and dashes.`); acctFocus(`pg${i}-param`); return; }
      if (p.mode === 'wrap' && !(LINK.test(p.template) && p.template.includes('{url}'))) { setStatus(`${who}: the deep link needs to start with https:// and contain {url}.`); acctFocus(`pg${i}-template`); return; }
    }
    setSaving(true); setStatus('');
    try { await saveAffiliates(list); close(); toast('Saved. Shop links use this tracking from now on.'); render(); }
    catch (er) { setSaving(false); setStatus(acctSaveFailed); }
  };
  return (
    <KoboDialog title="Settings" area="settings" onClose={close} width={680}
      primary={<Button variant="contained" data-ga="settings-save" disabled={saving} onClick={save}>Save</Button>}>
      <Box>
        <Typography variant="subtitle2" component="h3">Affiliate links</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Kobo adds each programme’s tracking to every link to its shop’s website, whichever vendor’s product it is. Homes keep plain links, so a change here reaches every home.
          {own.length > 0 && ` ${own.join(', ')} still ${own.length === 1 ? 'has its' : 'have their'} own tracking from before; a programme here wins for its website.`}
        </Typography>
      </Box>
      {rows.length ? rows.map((p, i) => (
        <Paper key={p._k} variant="outlined" component="fieldset" sx={{ p: 4, m: 0, minWidth: 0 }} data-prog={i}>
          <Box component="legend" sx={acctHidden}>Programme {i + 1}</Box>
          <Stack spacing={4}>
            <AcctRow>
              <AcctField id={`pg${i}-name`} label="Name" value={p.name} onChange={(v) => set(i, 'name', v)} max={60} placeholder="Amazon" />
              <AcctField id={`pg${i}-hosts`} label="Shop’s website" value={p.hostsText} onChange={(v) => set(i, 'hostsText', v)} max={160} plain placeholder="amazon.es" />
            </AcctRow>
            <AcctField id={`pg${i}-mode`} select label="Tracking" value={p.mode} onChange={(v) => set(i, 'mode', v)}>
              <MenuItem value="">None yet</MenuItem>
              <MenuItem value="param">Add a parameter to each link (Amazon)</MenuItem>
              <MenuItem value="wrap">Send each link through a network’s deep link (Awin, CJ, Impact, Tradedoubler)</MenuItem>
            </AcctField>
            {p.mode === 'param' && (
              <AcctRow>
                <AcctField id={`pg${i}-param`} label="Parameter" value={p.param} onChange={(v) => set(i, 'param', v)} max={30} plain placeholder="tag" />
                <AcctField id={`pg${i}-value`} label="Value" value={p.value} onChange={(v) => set(i, 'value', v)} max={60} plain placeholder="yourtag-21" />
              </AcctRow>
            )}
            {p.mode === 'wrap' && (
              <AcctField id={`pg${i}-template`} label="Deep link, with {url} where the product’s link goes" value={p.template} onChange={(v) => set(i, 'template', v)} max={400} plain
                placeholder="https://www.awin1.com/cread.php?awinmid=…&awinaffid=…&ued={url}" />
            )}
            <AcctField id={`pg${i}-disclosure`} label="Disclosure shown with these links" value={p.disclosure} onChange={(v) => set(i, 'disclosure', v)} max={300}
              placeholder="Some shop links earn Kobo a commission, at no extra cost to you." />
            <FormControlLabel sx={{ mx: 0, gap: 2, alignItems: 'flex-start' }} label="Prices stay on the shop’s site (Amazon’s rule): Kobo shows none and leaves them out of totals"
              control={<Switch size="small" checked={!!p.priceOnSite} onChange={(e) => set(i, 'priceOnSite', e.target.checked)} />} />
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 3 }}>
              <Typography variant="body2" color="text.secondary" data-reach>{reachText(p.hostsText)}</Typography>
              <Button size="small" color="error" data-ga="settings-remove" startIcon={<TrashIcon size={16} />} onClick={() => remove(i)}>Remove</Button>
            </Stack>
          </Stack>
        </Paper>
      )) : <Typography color="text.secondary">No programmes: shop links go out with no tracking.</Typography>}
      <Box><Button variant="outlined" size="small" data-ga="settings-add" startIcon={<PlusIcon size={16} />} onClick={add}>Add a shop’s website</Button></Box>
      <AcctStatus msg={status} />
    </KoboDialog>
  );
}

/* ---------- Explore's hero and ads, for admins (the setting explore; cleanExplore in app-data.js) ----------
   Seasons: the hero's title and line, the days it shows and its picks (added from a project's own page with Feature on Explore,
   taken out here). Ads: who it's for (shown with Sponsored), a title, a line, a picture and an https link, and the days it runs.
   Everything is saved together. */
const acctDayText = (d) => new Date(d + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
function acctSlotWhen(x) {
  const t = todayKey();
  if (x.to && x.to < t) return `Ended on ${acctDayText(x.to)}`;
  if (x.from && x.from > t) return `Shows from ${acctDayText(x.from)}`;
  return x.to ? `On Explore now, until ${acctDayText(x.to)}` : 'On Explore now';
}
function exploreDialog(focus) {
  if (!S.db) { toast('This needs a connection to Kobo.'); return; }
  showDialog(({ close }) => <ExploreForm close={close} focus={focus} />);
}
function ExploreForm({ close, focus }) {
  const [seasons, setSeasons] = useState(() => acctClone(S.explore.seasons).map(s => ({ ...s, _k: newId('s') })));
  const [ads, setAds] = useState(() => acctClone(S.explore.ads).map(a => ({ ...a, _k: newId('a') })));
  const [armed, setArmed] = useState(null), [status, setStatus] = useState(''), [saving, setSaving] = useState(false);
  const adsHead = useRef(null);
  useEffect(() => { if (focus === 'ads' && adsHead.current) adsHead.current.scrollIntoView({ block: 'start' }); }, []);
  const all = useMemo(() => exploreList(), []);
  const nameOf = (p) => { const x = all.find(y => y.type === p.kind && y.owner === p.owner && y.id === p.id); return x ? x.r.name : 'Not in Explore any more'; };
  const setS = (i, k, v) => setSeasons(l => l.map((s, j) => j === i ? { ...s, [k]: v } : s));
  const setA = (i, k, v) => setAds(l => l.map((a, j) => j === i ? { ...a, [k]: v } : a));
  const addSeason = () => { setArmed(null); setSeasons(l => [...l, { id: newId('season'), _k: newId('s'), title: '', text: '', from: todayKey(), to: '', picks: [] }]); setTimeout(() => acctFocus(`se${seasons.length}-title`), 50); };
  const addAd = () => { setArmed(null); setAds(l => [...l, { id: newId('ad'), _k: newId('a'), sponsor: '', title: '', text: '', image: null, url: '', from: todayKey(), to: '' }]); setTimeout(() => acctFocus(`ad${ads.length}-sponsor`), 50); };
  const takeOut = (i, j) => setSeasons(l => l.map((s, k) => k === i ? { ...s, picks: s.picks.filter((p, n) => n !== j) } : s));
  /* Two clicks to remove: the first asks. */
  const remove = (key, run) => { if (armed !== key) { setArmed(key); return; } setArmed(null); run(); };
  const upload = async (i, file) => {
    if (!file) return;
    setStatus('Uploading the picture…');
    try { const up = await uploadFile(file); setA(i, 'image', up.id); setStatus('Picture added. Save to keep it.'); }
    catch (er) { setStatus(uploadError(er)); }
  };
  const save = async () => {
    const ss = seasons.map(({ _k, ...s }) => ({ ...s, title: s.title.trim(), text: (s.text || '').trim(), from: s.from || '', to: s.to || '' }));
    const aa = ads.map(({ _k, ...a }) => ({ ...a, sponsor: a.sponsor.trim(), title: a.title.trim(), text: (a.text || '').trim(), url: (a.url || '').trim(), from: a.from || '', to: a.to || '' }));
    for (const [i, s] of ss.entries()) {
      if (!s.title) { setStatus('Every season needs a title for the hero.'); acctFocus(`se${i}-title`); return; }
      if (s.from && s.to && s.to < s.from) { setStatus(`${s.title}: it ends before it starts.`); acctFocus(`se${i}-to`); return; }
    }
    for (const [i, a] of aa.entries()) {
      const who = a.title || a.sponsor || `Ad ${i + 1}`;
      if (!a.sponsor) { setStatus(`${who}: say who it’s for. It shows with Sponsored.`); acctFocus(`ad${i}-sponsor`); return; }
      if (!a.title) { setStatus(`${who}: give it a title.`); acctFocus(`ad${i}-title`); return; }
      if (!LINK.test(a.url)) { setStatus(`${who}: the link needs to start with https://`); acctFocus(`ad${i}-url`); return; }
      if (a.from && a.to && a.to < a.from) { setStatus(`${who}: it ends before it starts.`); acctFocus(`ad${i}-to`); return; }
    }
    setSaving(true); setStatus('');
    try { await saveExplore({ seasons: ss, ads: aa }); close(); toast('Saved. Explore shows the change now.'); render(); }
    catch (er) { setSaving(false); setStatus(acctSaveFailed); }
  };
  const dates = (id, x, set) => (
    <AcctRow>
      <AcctField id={`${id}-from`} type="date" label="From" value={x.from || ''} onChange={(v) => set('from', v)} />
      <AcctField id={`${id}-to`} type="date" label="To" value={x.to || ''} onChange={(v) => set('to', v)} />
    </AcctRow>
  );
  const foot = (x, key, label, run) => (
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 3 }}>
      <Typography variant="body2" color="text.secondary">{acctSlotWhen(x)}</Typography>
      <Button size="small" color="error" data-ga={`explore-remove-${label}`} startIcon={<TrashIcon size={16} />} onClick={() => remove(key, run)} onBlur={() => armed === key && setArmed(null)}>
        {armed === key ? 'Click again to remove it' : `Remove the ${label}`}
      </Button>
    </Stack>
  );
  return (
    <KoboDialog title="Explore’s hero and ads" area="explore-admin" onClose={close} width={720}
      primary={<Button variant="contained" data-ga="explore-save" disabled={saving} onClick={save}>Save</Button>}>
      <Box>
        <Typography variant="subtitle2" component="h3">Seasons on the hero</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>The hero shows the season of the day with the projects it features; when two overlap, the one that started last.</Typography>
      </Box>
      {seasons.length ? seasons.map((s, i) => (
        <Paper key={s._k} variant="outlined" component="fieldset" sx={{ p: 4, m: 0, minWidth: 0 }} data-season={i}>
          <Box component="legend" sx={acctHidden}>Season {i + 1}</Box>
          <Stack spacing={4}>
            <AcctRow>
              <AcctField id={`se${i}-title`} label="Title on the hero" value={s.title} onChange={(v) => setS(i, 'title', v)} max={60} placeholder="Christmas at home" />
              <AcctField id={`se${i}-text`} label="A line under it" value={s.text || ''} onChange={(v) => setS(i, 'text', v)} max={200} />
            </AcctRow>
            {dates(`se${i}`, s, (k, v) => setS(i, k, v))}
            {s.picks.length ? (
              <Stack spacing={2}>
                {s.picks.map((p, j) => (
                  <Stack key={`${p.kind}/${p.owner}/${p.id}`} direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 3 }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="subtitle1" sx={{ overflowWrap: 'anywhere' }}>{nameOf(p)}</Typography>
                      <Typography variant="caption" color="text.secondary">{p.kind === 'piece' ? 'Furniture' : 'Home'}</Typography>
                    </Box>
                    <Button size="small" variant="outlined" data-ga="explore-pick-out" onClick={() => takeOut(i, j)}>Take out</Button>
                  </Stack>
                ))}
              </Stack>
            ) : <Typography variant="body2" color="text.secondary">Nothing featured yet: open a home or a piece in Explore, then Feature on Explore (in ⋯ on a home).</Typography>}
            {foot(s, `s${s._k}`, 'season', () => setSeasons(l => l.filter((x, j) => j !== i)))}
          </Stack>
        </Paper>
      )) : <Typography color="text.secondary">No seasons: Explore shows no hero.</Typography>}
      <Box><Button variant="outlined" size="small" data-ga="explore-season-add" startIcon={<PlusIcon size={16} />} onClick={addSeason}>Add a season</Button></Box>

      <Box ref={adsHead}>
        <Typography variant="subtitle2" component="h3">Ads</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>Blocks between Explore’s cards, each marked Sponsored with who it’s for. An ad is a picture and a link: nothing tracks who sees it.</Typography>
      </Box>
      {ads.length ? ads.map((a, i) => (
        <Paper key={a._k} variant="outlined" component="fieldset" sx={{ p: 4, m: 0, minWidth: 0 }} data-ad={i}>
          <Box component="legend" sx={acctHidden}>Ad {i + 1}</Box>
          <Stack spacing={4}>
            <AcctRow>
              <AcctField id={`ad${i}-sponsor`} label="Who it’s for, shown with Sponsored" value={a.sponsor} onChange={(v) => setA(i, 'sponsor', v)} max={60} />
              <AcctField id={`ad${i}-title`} label="Title" value={a.title} onChange={(v) => setA(i, 'title', v)} max={60} />
            </AcctRow>
            <AcctField id={`ad${i}-text`} label="A line under it" value={a.text || ''} onChange={(v) => setA(i, 'text', v)} max={140} />
            <AcctField id={`ad${i}-url`} type="url" label="Link" value={a.url || ''} onChange={(v) => setA(i, 'url', v)} max={300} plain placeholder="https://" />
            {dates(`ad${i}`, a, (k, v) => setA(i, k, v))}
            <Stack direction="row" spacing={3} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
              <Box sx={{ width: 96, height: 60, flex: 'none', borderRadius: 2, bgcolor: 'grey.100', overflow: 'hidden', display: 'grid', placeItems: 'center', color: 'text.secondary' }}>
                {a.image ? <Box component="img" src={assetSrc(a.image)} alt="" sx={{ width: 1, height: 1, objectFit: 'cover' }} /> : <MegaphoneIcon size={24} strokeWidth={1.5} />}
              </Box>
              <Button component="label" size="small" variant="outlined" data-ga="explore-ad-picture" startIcon={<UploadIcon size={16} />}>
                {a.image ? 'Change the picture' : 'Add a picture'}
                <input type="file" accept="image/jpeg,image/png,image/webp" hidden data-ad-pic={i} onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; upload(i, f); }} />
              </Button>
            </Stack>
            {foot(a, `a${a._k}`, 'ad', () => setAds(l => l.filter((x, j) => j !== i)))}
          </Stack>
        </Paper>
      )) : <Typography color="text.secondary">No ads: Explore shows none.</Typography>}
      <Box><Button variant="outlined" size="small" data-ga="explore-ad-add" startIcon={<PlusIcon size={16} />} onClick={addAd}>Add an ad</Button></Box>
      <AcctStatus msg={status} />
    </KoboDialog>
  );
}

/* ---------- Featuring a project on the hero (admins), from its own page: in a season there is, or in a new one ---------- */
function featureDialog(pick) {
  if (!S.db) return;
  showDialog(({ close }) => <FeatureForm close={close} pick={pick} />);
}
function FeatureForm({ close, pick }) {
  const seasons = S.explore.seasons;
  const [sid, setSid] = useState(seasons.length ? seasons[0].id : '');
  const [title, setTitle] = useState(''), [from, setFrom] = useState(todayKey()), [to, setTo] = useState('');
  const [status, setStatus] = useState(''), [saving, setSaving] = useState(false);
  const save = async () => {
    const doc = acctClone(S.explore);
    let s = sid && doc.seasons.find(x => x.id === sid);
    if (!s) {
      const t = title.trim();
      if (!t) { setStatus('Give the new season a title for the hero.'); acctFocus('ft-title'); return; }
      if (from && to && to < from) { setStatus('It ends before it starts.'); acctFocus('ft-to'); return; }
      s = { id: newId('season'), title: t, text: '', from, to, picks: [] }; doc.seasons.push(s);
    }
    if (s.picks.some(p => p.kind === pick.kind && p.owner === pick.owner && p.id === pick.id)) { setStatus(`It’s already in ${s.title}.`); return; }
    if (s.picks.length >= 8) { setStatus(`${s.title} features 8 projects already. Take one out in Explore’s hero and ads first.`); return; }
    s.picks.push({ kind: pick.kind, owner: pick.owner, id: pick.id });
    setSaving(true); setStatus('');
    try { await saveExplore(doc); close(); toast(`Featured in ${s.title}. ${acctSlotWhen(s)}.`); render(); }
    catch (er) { setSaving(false); setStatus(acctSaveFailed); }
  };
  return (
    <KoboDialog title="Feature on Explore" area="feature" onClose={close} width={520}
      primary={<Button variant="contained" data-ga="feature-save" disabled={saving} onClick={save}>Feature it</Button>}>
      <Typography variant="body2" color="text.secondary">{pick.name}, on Explore’s hero for the days of the season you choose.</Typography>
      <AcctField id="ft-season" select label="Season" value={sid} onChange={setSid}>
        {seasons.map(s => <MenuItem key={s.id} value={s.id}>{s.title} · {acctSlotWhen(s)}</MenuItem>)}
        <MenuItem value="">A new season…</MenuItem>
      </AcctField>
      {!sid && (
        <>
          <AcctField id="ft-title" label="Title on the hero" value={title} onChange={setTitle} max={60} placeholder="Christmas at home" />
          <AcctRow>
            <AcctField id="ft-from" type="date" label="From" value={from} onChange={setFrom} />
            <AcctField id="ft-to" type="date" label="To" value={to} onChange={setTo} />
          </AcctRow>
        </>
      )}
      <AcctStatus msg={status} />
    </KoboDialog>
  );
}
