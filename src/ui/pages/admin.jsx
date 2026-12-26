/* =====================================================================
   Admin (#admin), for Kobo's admins: makers waiting for a check (a checklist, then a decision for each service, a note that goes in
   the email), the ones reported, hidden or due again after a year, and the list of services makers pick from (extended and
   retired, never removed). Chats: what people asked Kobo's AI, what it answered and what it made (AdminChats). The other admin tools are in
   the account menu. What's shared with the Makers page (makerClean,
   makerServiceName, the reason texts) is in makers.jsx.
   ===================================================================== */
let adminTab = 'makers', adminQueue = null, adminRev = 0;
const ADMIN_WHY_TEXT = { new: 'New', changed: 'Changed', reports: 'Reported', recheck: 'Yearly check', hidden: 'Hidden' };
const adminSetTab = (t) => { adminTab = t; render(); };

function AdminPage() {
  useKobo();
  const [err, setErr] = useState(false);
  const allowed = S.connected && S.isAdmin && makersOn();
  useEffect(() => {
    if (!allowed || adminQueue) return;
    let live = true; setErr(false);
    Promise.all([S.cloud.makers.queue(), makerLoadServices(true)]).then(([q]) => { if (live) { adminQueue = q; render(); } }).catch(() => { if (live) setErr(true); });
    return () => { live = false; };
  }, [allowed, adminRev]);
  if (!S.connected) return <PageBody area="admin"><Loading /></PageBody>;
  if (!allowed) {
    return (
      <PageBody area="admin">
        <EmptyState title="Only Kobo’s admins see this page" action={<Button variant="outlined" href="#explore">Go to Explore</Button>} />
      </PageBody>
    );
  }
  const head = <PageHeader title="Admin" intro="Makers wait here for a check before they’re on the Makers page, and Chats shows what people asked Kobo’s AI and what it made. Feedback, Explore’s hero and ads, and Settings are in your account’s menu." />;
  if (err) return <PageBody area="admin">{head}<EmptyState title="Couldn’t load Admin">Check that you’re signed in as an admin, and try again.</EmptyState></PageBody>;
  if (!adminQueue) return <PageBody area="admin">{head}<Loading /></PageBody>;
  const waiting = adminQueue.makers.filter(x => x.why !== 'hidden' && x.why !== 'recheck').length;
  return (
    <PageBody area="admin">
      {head}
      <Tabs value={adminTab} onChange={(e, v) => adminSetTab(v)} aria-label="Admin" sx={{ mb: 5, borderBottom: 1, borderColor: 'divider' }}>
        <Tab value="makers" label={`Makers${waiting ? ` (${waiting})` : ''}`} data-ga="adm-tab:makers" />
        <Tab value="services" label="Services" data-ga="adm-tab:services" />
        {designOn() && S.cloud.design.chats && <Tab value="chats" label="Chats" data-ga="adm-tab:chats" />}
      </Tabs>
      {adminTab === 'makers' ? <AdminMakers /> : adminTab === 'chats' ? <AdminChats /> : <AdminServices />}
    </PageBody>
  );
}

function AdminMakers() {
  const q = adminQueue.makers;
  const sections = [['To check', q.filter(x => x.why === 'new' || x.why === 'changed')], ['Reported', q.filter(x => x.why === 'reports')],
    ['Due for their yearly check', q.filter(x => x.why === 'recheck')], ['Hidden', q.filter(x => x.why === 'hidden')]].filter(([, l]) => l.length);
  return (
    <Stack spacing={6}>
      <Typography variant="body2" color="text.secondary">{adminQueue.listed} on the Makers page now.</Typography>
      {sections.map(([title, list]) => (
        <Box key={title}>
          <Typography variant="h2" sx={{ mb: 3 }}>{title}</Typography>
          <Stack spacing={2}>
            {list.map(x => {
              const d = makerClean(x.doc, true);
              const sub = `${d.city || 'No town'} · ${d.services.map(makerServiceName).join(', ') || 'No services'} · sent ${makerShortDate(x.submittedAt || x.at)}${x.account ? ` · account: ${x.account}` : ''}`;
              return (
                <Paper key={x.id} variant="outlined" sx={{ p: 4, display: 'flex', alignItems: 'center', gap: 3, flexWrap: { xs: 'wrap', sm: 'nowrap' } }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="subtitle1" sx={{ overflowWrap: 'anywhere' }}>{d.name || 'No name'}</Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{sub}</Typography>
                  </Box>
                  <Chip size="small" label={ADMIN_WHY_TEXT[x.why] || 'To check'} color={x.why === 'reports' ? 'default' : 'primary'} variant="outlined" />
                  <Button size="small" variant="outlined" onClick={() => showDialog(({ close }) => <AdminCheckDialog x={x} close={close} />)} data-ga="adm-check">Check</Button>
                </Paper>
              );
            })}
          </Stack>
        </Box>
      ))}
      {!sections.length && <EmptyState title="Nobody to check">New applications, reported makers and yearly checks show up here, and you get an email.</EmptyState>}
    </Stack>
  );
}

/* ---------- Chats: what people asked Kobo's AI, what it answered and what it made of it (infra/lambda/chats.mjs) ----------
   The newest first, a page at a time. A person is a short code while their account is still linked (90 days), then only the day is left.
   What's shown comes from people and from the model: words go on as text, a design through cleanDesign, a picture only as a JPEG's data. */
const CHAT_PIC = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;
const chatWords = (v) => (typeof v === 'string' ? v : v === undefined || v === null ? '' : JSON.stringify(v));
/* An action's result in lines: Kobo's own words and figures, a list's things on a line each. */
function chatResultLines(x) {
  const one = (v) => (Array.isArray(v) ? v.map(one).join(', ') : v && typeof v === 'object' ? Object.entries(v).filter(([, w]) => w !== null && w !== '').map(([k, w]) => `${k}: ${one(w)}`).join('; ') : String(v));
  return Object.entries(x || {}).filter(([k, v]) => k !== 'act' && v !== null && v !== '' && !(Array.isArray(v) && !v.length))
    .flatMap(([k, v]) => (Array.isArray(v) && v.some(w => w && typeof w === 'object') ? [`${k}:`, ...v.map(w => `· ${one(w)}`)] : [`${k}: ${one(v)}`]));
}
function chatMadePiece(made) {
  if (!made || !made.design) return null;
  try {
    const base = cleanProduct(allProducts().find(p => p.ref === DESIGN_START)), design = cleanDesign(made.design);
    return { piece: designToPiece({ ...base, name: str(made.name, 80, base.name) }, design), design };
  } catch (e) { return null; }
}

function AdminChats() {
  const [chats, setChats] = useState([]), [next, setNext] = useState(''), [busy, setBusy] = useState(false), [err, setErr] = useState(false), [wrong, setWrong] = useState(false);
  const live = useRef(true);
  const more = async (before) => {
    setBusy(true); setErr(false);
    try { const r = await S.cloud.design.chats.list(before); if (live.current) { setChats(c => (before ? [...c, ...(r.chats || [])] : r.chats || [])); setNext(r.next || null); } }
    catch (e) { if (live.current) setErr(true); } finally { if (live.current) setBusy(false); }
  };
  useEffect(() => { live.current = true; more(''); return () => { live.current = false; }; }, []);
  const shown = wrong ? chats.filter(c => c.wrong) : chats;
  return (
    <Stack spacing={4} sx={{ maxWidth: 760 }}>
      <Stack direction="row" spacing={3} useFlexGap sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
        <Typography variant="body2" color="text.secondary">People’s own words: don’t share them or put them in the code.</Typography>
        <FormControlLabel label="Only ones to look at" sx={{ ml: 0 }} control={<Switch size="small" checked={wrong} onChange={(e) => setWrong(e.target.checked)} data-ga="adm-chats-wrong" />} />
      </Stack>
      {shown.map(c => <AdminChat key={c.chat} c={c} />)}
      {busy && <Loading />}
      {err && <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => more(next || '')} data-ga="adm-chats-again">Try again</Button>}>Couldn’t load the chats just now.</Alert>}
      {!busy && !err && !shown.length && <EmptyState title={wrong && chats.length ? 'None of these went wrong' : 'No chats yet'}>{wrong && chats.length ? 'Load older ones, or show them all.' : 'What people ask Kobo, and what it makes, shows up here.'}</EmptyState>}
      {!busy && !err && next && <Box><Button variant="outlined" onClick={() => more(next)} data-ga="adm-chats-more">Show older</Button></Box>}
    </Stack>
  );
}

function AdminChat({ c }) {
  const made = c.made, got = useMemo(() => chatMadePiece(made), [made]), facts = useMemo(() => (got ? designFacts(got.piece, got.design) : []), [got]);
  const last = c.rounds[c.rounds.length - 1] || {}, say = (made && made.say) || last.say || '';
  const when = c.at ? new Date(c.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : new Date(`${c.day}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const answers = (c.rounds.find(r => r.answers.length) || { answers: [] }).answers, pictures = Math.max(0, ...c.rounds.map(r => r.pictures));
  const asks = !made ? last.questions || [] : [], uniq = (k) => [...new Set(c.rounds.flatMap(r => r[k]))];
  const errors = [...c.rounds.map(r => r.error).filter(Boolean), ...((made && made.checks) || [])], cant = uniq('unsupported'), assumed = uniq('assumptions');
  // each round's results repeat the ones before: the last round's are them all
  const results = c.rounds.reduce((a, r) => (r.results.length >= a.length ? r.results : a), []);
  return (
    <Paper variant="outlined" component="article" sx={{ p: 4 }}>
      <Stack spacing={3}>
        <Typography variant="caption" color="text.secondary">
          {`${when} · ${c.who ? `person ${c.who}` : 'no longer linked to anyone'} · ${c.rounds.some(r => r.what === 'ask') ? 'Ask Kobo' : 'Describe it'}${pictures ? ` · ${pictures === 1 ? 'a picture' : `${pictures} pictures`} sent, not kept` : ''}`}
        </Typography>
        <Box sx={{ alignSelf: 'flex-end', maxWidth: '88%', bgcolor: K.surface2, borderRadius: 2.5, px: 3, py: 2 }}>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{c.text}</Typography>
          {answers.map((a, i) => <Typography key={i} variant="body2" color="text.secondary" sx={{ mt: 1, overflowWrap: 'anywhere' }}>{`${chatWords(a && a.ask)} ${chatWords(a && a.answer)}`}</Typography>)}
        </Box>
        {say && <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{say}</Typography>}
        {asks.length > 0 && <Stack spacing={1}><Typography variant="caption" color="text.secondary">Kobo asked first, and got no answer</Typography><DesignList items={asks.map(q => chatWords(q && q.ask))} /></Stack>}
        {made && strIs(CHAT_PIC, made.picture) && <Box component="img" src={made.picture} alt={got ? `The piece Kobo drew: ${got.piece.name}` : 'The room as Kobo left it'} sx={{ width: '100%', maxWidth: 480, borderRadius: 2.5, display: 'block', bgcolor: K.surface2 }} />}
        {got && (
          <Stack spacing={1}>
            <Typography variant="body2" component="h3" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{got.piece.name}</Typography>
            {facts.map(([k, v]) => <PropsRow key={k} label={k}>{k === 'Size' || k === 'To make' ? <Num>{v}</Num> : v}</PropsRow>)}
            <Box sx={{ ml: -1 }}><Button size="small" startIcon={<Rotate3dIcon size={14} />} onClick={() => chatHow(got.piece)} data-ga="adm-chat-how">See it in 3D</Button></Box>
          </Stack>
        )}
        {errors.length > 0 && <Alert severity="error"><AlertTitle>What went wrong</AlertTitle><DesignList items={errors.map(chatWords)} /></Alert>}
        {cant.length > 0 && <Alert severity="info"><AlertTitle>What Kobo said it can’t make</AlertTitle><DesignList items={cant} /></Alert>}
        {(results.length > 0 || assumed.length > 0) && (
          <Accordion disableGutters elevation={0} sx={{ bgcolor: 'transparent', '&::before': { display: 'none' } }}>
            <AccordionSummary expandIcon={<ChevronDownIcon size={16} />} sx={{ px: 0 }} data-ga="adm-chat-worked"><Typography variant="body2">What Kobo worked out</Typography></AccordionSummary>
            <AccordionDetails sx={{ px: 0 }}>
              <Stack spacing={3}>
                {results.map((x, i) => (
                  <Box key={i}>
                    {x && x.act && <Typography variant="caption" color="text.secondary">{chatWords(x.act)}</Typography>}
                    {chatResultLines(x).map((l, j) => <Typography key={j} variant="body2" sx={{ overflowWrap: 'anywhere' }}>{l}</Typography>)}
                  </Box>
                ))}
                {assumed.length > 0 && <Stack spacing={1}><Typography variant="caption" color="text.secondary">What it assumed</Typography><DesignList items={assumed} /></Stack>}
              </Stack>
            </AccordionDetails>
          </Accordion>
        )}
        <Typography variant="caption" color="text.secondary">{`${(c.ms / 1000).toFixed(1)} s · ${c.tokens.toLocaleString('en-GB')} tokens · $${c.dollars.toFixed(4)}`}</Typography>
      </Stack>
    </Paper>
  );
}

/* The check: what they sent next to the checklist, a decision for each service, a note that goes in the email. Approving any
   service needs the four checks ticked; turning one down needs a reason, and "Something else" a note. */
function AdminCheckDialog({ x, close }) {
  const d = useMemo(() => makerClean(x.doc, true), [x.doc]), pub = useMemo(() => (x.pub ? makerClean(x.pub) : null), [x.pub]);
  const changed = pub ? ['name', 'city', 'ships', 'about', 'links', 'photos', 'services'].filter(k => JSON.stringify(d[k]) !== JSON.stringify(pub[k])) : [];
  const was = (s) => (x.svc && x.svc[s] ? x.svc[s].s : '');
  const [checks, setChecks] = useState({}), [decide, setDecide] = useState(() => Object.fromEntries(d.services.map(s => [s, was(s) === 'approved' ? 'approved' : ''])));
  const [note, setNote] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const lens = (id) => `https://lens.google.com/uploadbyurl?url=${encodeURIComponent(new URL(assetSrc(id), location.href).href)}`;
  const save = async () => {
    const decisions = {}, reasons = {};
    for (const s of d.services) {
      const v = decide[s];
      if (!v) { setMsg(`Decide ${makerServiceName(s)} first.`); return; }
      if (v === 'approved') decisions[s] = 'approved'; else { decisions[s] = 'rejected'; reasons[s] = v.slice(2); }
    }
    setBusy(true); setMsg('Saving…');
    try {
      const r = await S.cloud.makers.review(x.id, { rev: x.rev, decisions, reasons, checks: Object.fromEntries(Object.keys(MAKER_CHECK_TEXT).map(k => [k, !!checks[k]])), note });
      close(); toast(r.status === 'listed' ? 'Saved: it’s on the Makers page, and they get an email.' : 'Saved: it’s not listed, and they get an email saying why.'); makerReset();
    } catch (er) { setBusy(false); setMsg(makerErr(er, 'Couldn’t save the check just now.')); }
  };
  const facts = `${ADMIN_WHY_TEXT[x.why] || 'To check'} · sent ${makerShortDate(x.submittedAt)} · account: ${x.account || '—'} · ${x.canEmail ? 'gets an email' : 'no email to tell them'}${x.checkedAt ? ` · last checked ${makerShortDate(x.checkedAt)}` : ''}`;
  return (
    <KoboDialog title={`Check ${d.name || 'this maker'}`} onClose={close} width={680} cancel="Close"
      actions={pub && !x.hidden ? <Button color="inherit" onClick={() => { close(); makerHide(x.id); }} data-ga="adm-hide" sx={{ color: 'text.secondary' }}>Hide from Makers</Button> : null}
      primary={<Button variant="contained" onClick={save} disabled={busy} data-ga="adm-save">Save the check</Button>}>
      <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{facts}</Typography>
      {changed.length > 0 && <Notice>{`Changed since its last check: ${changed.join(', ')}. The Makers page shows the old version until you save this check.`}</Notice>}
      {x.reports && x.reports.length > 0 && (
        <Box>
          <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 2 }}>Reports</Typography>
          <Box component="ul" sx={{ m: 0, pl: 4 }}>
            {x.reports.map((r, i) => <Typography key={i} component="li" variant="body2" sx={{ overflowWrap: 'anywhere' }}>{`${MAKER_REPORT_TEXT[r.kind] || 'Something else'} — ${r.byName || 'Someone'}, ${makerShortDate(r.at)}${r.text ? `: “${r.text}”` : ''}`}</Typography>)}
          </Box>
        </Box>
      )}
      <Box>
        <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 2 }}>Who they are</Typography>
        <Typography sx={{ overflowWrap: 'anywhere' }}><b>{d.name}</b> · {d.city}{d.ships ? ' · sends across Spain' : ''}</Typography>
        {d.about && <Typography variant="body2" sx={{ mt: 2, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{d.about}</Typography>}
      </Box>
      <Paper variant="outlined" sx={{ p: 4 }}>
        <Typography variant="caption" color="text.secondary">Look for this code on their links</Typography>
        <Typography variant="num" component="div" sx={{ fontSize: 20, fontWeight: 600, overflowWrap: 'anywhere' }}>{x.code}</Typography>
        <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2, mt: 3 }}>
          {d.links.map(u => <Button key={u} size="small" variant="outlined" href={u} target="_blank" rel="noopener noreferrer nofollow" endIcon={<ExternalLinkIcon size={14} />} data-ga="adm-link">{hostOf(u).replace(/^www\./, '')}</Button>)}
          {!d.links.length && <Typography variant="body2" color="text.secondary">No links.</Typography>}
        </Stack>
      </Paper>
      <Box>
        <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 2 }}>Their photos</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(140px, 100%), 1fr))', gap: 3 }}>
          {d.photos.map((id, i) => (
            <Stack key={id} spacing={1}>
              <Box component="a" href={assetSrc(id)} target="_blank" rel="noopener" sx={{ display: 'block', aspectRatio: '4 / 3', borderRadius: 2, overflow: 'hidden', border: 1, borderColor: 'divider' }}>
                <Box component="img" alt={`Their photo ${i + 1}`} src={assetSrc(id)} sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
              </Box>
              <Link href={lens(id)} target="_blank" rel="noopener noreferrer" variant="body2" data-ga="adm-lens">Search this image ↗</Link>
            </Stack>
          ))}
          {!d.photos.length && <Typography variant="body2" color="text.secondary">No photos.</Typography>}
        </Box>
      </Box>
      <Box>
        <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>The checklist</Typography>
        <FormGroup>
          {Object.entries(MAKER_CHECK_TEXT).map(([k, n]) => (
            <FormControlLabel key={k} label={n} control={<Checkbox checked={!!checks[k]} onChange={(e) => setChecks(c => ({ ...c, [k]: e.target.checked }))} />} />
          ))}
        </FormGroup>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>These say their links are theirs and they’ve done this work, never how good it is. Approving any service needs all four.</Typography>
      </Box>
      <Box>
        <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 3 }}>Each service</Typography>
        <Stack spacing={3}>
          {d.services.map(s => (
            <TextField key={s} select size="small" label={makerServiceName(s)} value={decide[s] || ''} onChange={(e) => setDecide(v => ({ ...v, [s]: e.target.value }))}
              slotProps={{ select: { displayEmpty: true }, inputLabel: { shrink: true } }}>
              <MenuItem value="">Decide…</MenuItem>
              <MenuItem value="approved">List it</MenuItem>
              {Object.entries(MAKER_REASON_TEXT).map(([k, n]) => <MenuItem key={k} value={`r:${k}`} sx={{ whiteSpace: 'normal' }}>{`Not yet: ${n}`}</MenuItem>)}
            </TextField>
          ))}
        </Stack>
      </Box>
      <TextField label="A note for them (goes in the email)" multiline minRows={3} value={note} onChange={(e) => setNote(e.target.value)} slotProps={{ htmlInput: { maxLength: 1000 } }} />
      <Typography variant="body2" role="status" color={msg && !busy ? 'error' : 'text.secondary'} sx={{ minHeight: 20 }}>{msg}</Typography>
    </KoboDialog>
  );
}

/* The list of services makers pick from: rename one, say what it covers, move it, add one, or retire it (makers keep a retired
   service they have; nobody new can pick it). Ids never change and nothing is deleted: the API refuses it. */
function AdminServices() {
  const [list, setList] = useState(() => JSON.parse(JSON.stringify(makerServices || [])));
  const [fresh, setFresh] = useState(''), [msg, setMsg] = useState(''), [busy, setBusy] = useState(false);
  const edit = (i, k, v) => setList(l => l.map((s, j) => {
    if (j !== i) return s;
    if (k === 'retired') { const n = { ...s }; if (v) n.retired = true; else delete n.retired; return n; }
    return { ...s, [k]: v };
  }));
  const add = () => {
    const name = fresh.trim(); if (!name) return;
    let id = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 26) || 'service', n = 2;
    if (!/^[a-z0-9]/.test(id)) id = 's-' + id;
    while (list.some(s => s.id === id)) id = id.replace(/-\d+$/, '') + '-' + n++;
    setList(l => [...l, { id, group: 'make', name: name.slice(0, 60), about: '' }]); setFresh('');
  };
  const save = async () => {
    setBusy(true); setMsg('Saving…');
    try { await S.cloud.makers.saveServices(list.map(s => ({ ...s, name: s.name.trim() }))); makerServices = null; await makerLoadServices(true); setMsg('Saved. Makers see the new list now.'); }
    catch (er) { setMsg(makerErr(er, 'Couldn’t save the list just now.')); }
    setBusy(false);
  };
  return (
    <Stack spacing={5}>
      <Typography variant="body2" color="text.secondary">Makers pick their services from this list. Retire a service instead of removing it: makers who have it keep it, nobody new can pick it.</Typography>
      <Stack spacing={3}>
        {list.map((s, i) => (
          <Paper key={s.id} variant="outlined" sx={{ p: 4 }}>
            <Typography variant="num" component="div" color="text.secondary" sx={{ fontSize: 12.5, mb: 3, overflowWrap: 'anywhere' }}>{s.id}</Typography>
            <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '1fr 1.4fr 200px auto' }, alignItems: 'center' }}>
              <TextField size="small" label="Name" value={s.name} onChange={(e) => edit(i, 'name', e.target.value)} slotProps={{ htmlInput: { maxLength: 60 } }} />
              <TextField size="small" label="What it covers" value={s.about || ''} onChange={(e) => edit(i, 'about', e.target.value)} slotProps={{ htmlInput: { maxLength: 120 } }} />
              <TextField select size="small" label="Group" value={s.group} onChange={(e) => edit(i, 'group', e.target.value)}>
                {Object.entries(MAKER_GROUP_NAMES).map(([g, n]) => <MenuItem key={g} value={g}>{n}</MenuItem>)}
              </TextField>
              <FormControlLabel control={<Switch checked={!!s.retired} onChange={(e) => edit(i, 'retired', e.target.checked)} />} label="Retired" sx={{ mx: 0, gap: 2 }} />
            </Box>
          </Paper>
        ))}
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3} sx={{ alignItems: { sm: 'flex-end' } }}>
        <TextField size="small" label="A new service" placeholder="Upholstery" value={fresh} onChange={(e) => setFresh(e.target.value)} slotProps={{ htmlInput: { maxLength: 60 }, inputLabel: { shrink: true } }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} sx={{ flex: 1 }} />
        <Button variant="outlined" onClick={add} data-ga="svc-add">Add</Button>
        <Box sx={{ flex: { sm: 1 } }} />
        <Button variant="contained" onClick={save} disabled={busy} data-ga="svc-save">Save the list</Button>
      </Stack>
      <Typography variant="body2" color="text.secondary" role="status" sx={{ minHeight: 20 }}>{msg}</Typography>
    </Stack>
  );
}
