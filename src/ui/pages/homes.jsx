/* =====================================================================
   My homes: your drafts (open, duplicate, delete), the homes shared with you (open, leave), New home, Open a file, and the
   invite a #join=<token> link brings. Text from storage (names) goes in as React text, never as HTML.
   ===================================================================== */
const HOMES_LEN_HINT = 'Type it in inches, or in feet and inches: 141, 11′ 9″ or 11 ft 9 in.';
let homesJoinSeen = null;

/* A button that asks again before it does something that can't be undone: the first click arms it for 4 seconds, the second one
   does it ("Click again to delete"). */
function HomesArmButton({ label, armedLabel, onConfirm, ga, startIcon, size = 'small' }) {
  const [armed, setArmed] = useState(false), [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!armed) return undefined;
    const t = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(t);
  }, [armed]);
  const click = async () => {
    if (!armed) { setArmed(true); return; }
    setArmed(false); setBusy(true);
    try { await onConfirm(); } finally { setBusy(false); }
  };
  return (
    <Button size={size} variant="outlined" onClick={click} disabled={busy} startIcon={armed ? undefined : startIcon} data-ga={ga}
      sx={{ color: 'error.main', ...(armed ? { bgcolor: 'error.light', borderColor: 'error.main', '&:hover': { bgcolor: 'error.light', borderColor: 'error.main' } } : {}) }}>
      {armed ? armedLabel : label}
    </Button>
  );
}

/* A card in the same look as the gallery's: the picture (its cover, else its plan), the name, facts, and buttons at the foot. */
function HomesCard({ r, onOpen, ga, meta, actions }) {
  return (
    <Card component="article" sx={{ position: 'relative', display: 'flex', flexDirection: 'column' }}>
      <CardPic cover={r.cover} onClick={onOpen} ga={ga}><PlanSvg h={r} /></CardPic>
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, p: 4, '&:last-child': { pb: 4 }, flex: 1 }}>
        <CardTitle onClick={onOpen} ga={ga}>{r.name}</CardTitle>
        {meta}
        <Stack direction="row" spacing={2} sx={{ mt: 'auto', pt: 1 }}>{actions}</Stack>
      </CardContent>
    </Card>
  );
}

async function homesDuplicate(id) {
  const src = S.drafts.get(id); if (!src) return;
  const copy = cleanHome(JSON.parse(JSON.stringify(src)));       // a private copy: pictures are shared, they never change
  copy.name = copyName(src.name, [...S.drafts.values()].map(h => h.name)); copy.published = false; copy.cover = null; delete copy.coverPicked; unlinkPieces(copy);
  if (copy.rooms.length === 1) copy.rooms[0].name = copy.name;
  await saveDraft(newId('r'), copy); track('home_start', { method: 'duplicate' });
  render();
  toast(`Made ${copy.name}. The original is unchanged.`);
}
async function homesDelete(id) {
  try { await deleteDraft(id); toast('Room deleted.'); } catch (er) { toast('Couldn’t delete it. Try again.'); }
  render();
}
async function homesLeave(s) {
  try { await S.cloud.sharing.leave(s.owner, s.id); S.shared.delete(`${s.owner}/${s.id}`); toast('You’ve left it. Its owner can invite you again.'); }
  catch (er) { toast('Couldn’t leave it just now. Try again.'); }
  render();
}
async function homesOpenFile(e) {
  const file = e.target.files && e.target.files[0]; e.target.value = '';
  if (!file) return;
  try { const id = await openHomeFile(file); if (id) openEditor(id); } catch (er) { toast(`Couldn’t open ${file.name}.`); }
}

function HomesPage({ route }) {
  useKobo();
  useEffect(() => { loadShared(); }, [S.uid]);
  useEffect(() => { if (route && route.join) homesOfferJoin(route.join); }, [route && route.join, S.uid]);
  const intro = S.offline ? 'A single room or a whole flat, kept in this browser. Download a home to keep a copy or send it to someone; open their files with “Open a file”.'
    : S.cloud ? 'A single room or a whole flat. Only you, and the people you share one with, see these. Publishing puts a copy in Explore, with a picture of the view you’re looking at.'
      : 'A single room or a whole flat. Only you see these until you publish one. Publishing puts a copy in Explore, with a picture of the view you’re looking at.';
  const drafts = [...S.drafts.entries()].sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  const shared = [...S.shared.values()].sort((a, b) => b.home.updatedAt - a.home.updatedAt);
  return (
    <PageBody area="rooms">
      <PageHeader title="My homes" intro={intro} action={
        <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap', rowGap: 2 }}>
          <Button component="label" variant="outlined" startIcon={<FolderOpenIcon size={18} />} data-ga="import">
            Open a file<input type="file" hidden accept=".json,application/json" onChange={homesOpenFile} />
          </Button>
          <Button variant="contained" startIcon={<PlusIcon size={18} />} onClick={() => newHomeDialog()} data-ga="new-room">New home</Button>
        </Stack>} />
      {!S.ready.drafts ? <Loading>Loading your homes…</Loading> : drafts.length ? (
        <CardGrid>
          {drafts.map(([id, r]) => (
            <HomesCard key={id} r={r} ga="edit" onOpen={() => openEditor(id)}
              meta={<>
                <MetaRow sx={{ justifyContent: 'space-between' }}>
                  <Num>{homeSize(r)}</Num>
                  {r.published ? <Chip size="small" color="primary" label="In Explore" /> : <Chip size="small" variant="outlined" label="Draft" />}
                </MetaRow>
                <MetaRow>
                  <span>{plural(r.rooms.reduce((t, x) => t + pieceCount(x), 0), 'piece')}</span>
                  {r.looks && <span>{r.looks.length} looks</span>}
                  <span>Saved {ago(r.updatedAt)}</span>
                </MetaRow>
              </>}
              actions={<>
                <Button size="small" variant="outlined" startIcon={<CopyPlusIcon size={16} />} onClick={() => homesDuplicate(id)} data-ga="dup">Duplicate</Button>
                <HomesArmButton label="Delete" armedLabel="Click again to delete" ga="del" onConfirm={() => homesDelete(id)} />
              </>} />
          ))}
        </CardGrid>
      ) : (
        <CardGrid>
          <EmptyState title="Nothing here yet">
            Start with New home: one room from your measurements, or an example flat you can rearrange.
          </EmptyState>
        </CardGrid>
      )}
      {shared.length > 0 && (
        <Box component="section" aria-labelledby="homes-shared-t" sx={{ mt: 10 }}>
          <Typography id="homes-shared-t" variant="h2" component="h2" sx={{ mb: 5 }}>Shared with you</Typography>
          <CardGrid>
            {shared.map(s => (
              <HomesCard key={`${s.owner}/${s.id}`} r={s.home} ga="open-shared" onOpen={() => openShared(s.owner, s.id)}
                meta={<>
                  <MetaRow sx={{ justifyContent: 'space-between' }}>
                    <Num>{homeSize(s.home)}</Num>
                    <Chip size="small" color={s.role === 'edit' ? 'primary' : 'default'} variant={s.role === 'edit' ? 'filled' : 'outlined'} label={s.role === 'edit' ? 'You can edit' : 'You can look'} />
                  </MetaRow>
                  <MetaRow><span>Shared by {s.ownerName}</span><span>Saved {ago(s.home.updatedAt)}</span></MetaRow>
                </>}
                actions={<HomesArmButton label="Leave" armedLabel="Click again to leave" ga="leave" onConfirm={() => homesLeave(s)} />} />
            ))}
          </CardGrid>
        </Box>
      )}
    </PageBody>
  );
}

/* ---------- An invite's link: #join=<token> ----------
   What the invite opens, then, with a yes, the home: the invite is used then, not before. Signed out, sign in first (the sign-in
   page brings the link back). Once read, the link leaves the address bar, so a reload doesn't ask again. Someone it's already
   shared with just opens the home, unless the invite lets them do more. */
async function homesOfferJoin(token) {
  const sh = S.cloud && S.cloud.sharing;
  if (!sh) { if (homesJoinSeen !== token) { homesJoinSeen = token; toast('Invites open in Kobo on the web.'); } return; }
  if (!S.uid) {
    showDialog(({ close }) => (
      <KoboDialog title="You’re invited to a home" onClose={close} cancel="Not now" area="join"
        primary={<Button variant="contained" onClick={() => S.cloud.signIn()} data-ga="signin">Sign in</Button>}>
        <Typography>Sign in, or make an account, to open it. The invite works once: it’s yours when you open it.</Typography>
      </KoboDialog>));
    return;
  }
  if (homesJoinSeen === token) return;
  homesJoinSeen = token;
  history.replaceState(null, '', location.pathname + '#rooms');
  let info = null; try { info = await sh.peek(token); } catch (e) { /* the invite can't be read: said below */ }
  if (!info) {
    showDialog(({ close }) => (
      <KoboDialog title="This invite can’t be used" onClose={close} area="join">
        <Typography>It has been used already, it has expired (invites last 7 days), or its home was deleted. Ask for a new one.</Typography>
      </KoboDialog>));
    return;
  }
  if (info.current === 'owner') { openEditor(info.id); return; }
  if (info.current === 'edit' || info.current === info.role) { openShared(info.owner, info.id); return; }
  showDialog(({ close }) => <HomesJoinDialog token={token} info={info} close={close} />);
}
function HomesJoinDialog({ token, info, close }) {
  const [busy, setBusy] = useState(false);
  const accept = async () => {
    setBusy(true);
    try { const r = await S.cloud.sharing.accept(token); close(); await loadShared(true); openShared(r.owner, r.id); }
    catch (er) { close(); toast(er && er.status === 404 ? 'This invite has been used or has expired. Ask for a new one.' : 'Couldn’t open it just now. Try the link again.'); }
  };
  return (
    <KoboDialog title="Open this home?" onClose={close} cancel="Not now" area="join"
      primary={<Button variant="contained" onClick={accept} disabled={busy} data-ga="accept">Open it</Button>}>
      <Typography>{`${str(info.ownerName, 60) || 'Someone'} invites you to ${info.role === 'edit' ? 'look at and change' : 'look at'} “${str(info.homeName, 60) || 'a home'}”.`}</Typography>
      <Typography variant="body2" color="text.secondary">The invite is used when you open it, so it won’t work for anyone else.</Typography>
    </KoboDialog>
  );
}

/* ---------- New home ---------- */
/* A length field: a number of cm, or in imperial text in inches or feet and inches (read back with readLen). */
function HomesLenField({ label, value, onChange, min, max, id }) {
  const imp = imperial();
  return (
    <TextField id={id} label={label} value={value} onChange={(e) => onChange(e.target.value)}
      type={imp ? 'text' : 'number'} autoComplete="off"
      slotProps={{
        htmlInput: imp ? { inputMode: 'text', spellCheck: false, title: HOMES_LEN_HINT } : { inputMode: 'decimal', min, max, step: 1 },
        input: imp ? undefined : { endAdornment: <InputAdornment position="end">cm</InputAdornment> },
      }} />
  );
}
const homesRoomNote = 'Measure along the floor, wall to wall. You can add more rooms, and windows, doors and radiators, once it’s open.';
function newHomeDialog(after) {
  showDialog(({ close }) => <HomesNewDialog after={after} close={close} />);
}
function HomesNewDialog({ after, close }) {
  const [tpl, setTpl] = useState('empty'), [name, setName] = useState('My room');
  const [w, setW] = useState(() => String(lenValue(ROOM_START.w))), [l, setL] = useState(() => String(lenValue(ROOM_START.l))), [h, setH] = useState(() => String(lenValue(ROOM_START.h)));
  const [problem, setProblem] = useState('');
  const pick = (k) => {
    setTpl(k);
    const sz = TEMPLATES[k].size;
    if (sz) { setW(String(lenValue(sz[0]))); setL(String(lenValue(sz[1]))); setH(String(lenValue(sz[2]))); }
    if (name === 'My room' || Object.values(TEMPLATES).some(t => t.name === name)) setName(k === 'empty' ? 'My room' : TEMPLATES[k].name);
    setProblem('');
  };
  const submit = (e) => {
    e.preventDefault();
    const mw = readLen(w), ml = readLen(l), mh = readLen(h);
    if (!(mw >= 1 && mw <= 15 && ml >= 1 && ml <= 15 && mh >= 2 && mh <= 5)) {
      setProblem(`Walls are ${uLen(1)} to ${uLen(15)} long, and ceilings ${uLen(2)} to ${uLen(5)} high.${imperial() ? ' ' + HOMES_LEN_HINT : ''}`); return;
    }
    const id = newId('r'), r = makeHome(tpl, name.trim() || 'My room', mw, ml, mh);
    saveDraft(id, r); track('home_start', { method: tpl });      // a template's key: Kobo's own words
    close();
    openEditor(id);
    after && after(id);
  };
  const flat = tpl === 'flat';
  return (
    <KoboDialog title="New home" onClose={close} width={640} area="new-room"
      primary={<Button type="submit" form="homes-new" variant="contained" data-ga="create-room">Create room</Button>}>
      <Box component="form" id="homes-new" onSubmit={submit} sx={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
        <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} slotProps={{ htmlInput: { maxLength: 60 } }} />
        <Box>
          <Typography variant="subtitle2" component="div" sx={{ mb: 2, color: 'text.secondary' }} id="homes-tpl-t">Start from</Typography>
          <Box role="radiogroup" aria-labelledby="homes-tpl-t" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 3 }}>
            {Object.entries(TEMPLATES).map(([k, t]) => (
              <ButtonBase key={k} role="radio" aria-checked={tpl === k} onClick={() => pick(k)} data-tpl={k} data-ga="tpl"
                sx={{ display: 'block', textAlign: 'left', p: 3, borderRadius: '10px', border: 1, borderColor: tpl === k ? 'primary.main' : 'divider', bgcolor: tpl === k ? 'primary.light' : 'background.paper', outline: tpl === k ? '1px solid' : 'none', outlineColor: 'primary.main' }}>
                <Typography variant="subtitle1" component="span" sx={{ display: 'block' }}>{t.name}</Typography>
                <Typography variant="body2" color="text.secondary" component="span" sx={{ display: 'block' }}>{t.note}</Typography>
              </ButtonBase>
            ))}
          </Box>
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: flat ? '1fr' : 'repeat(3, 1fr)' }, gap: 3 }}>
          {!flat && <HomesLenField id="nr-w" label="Width (window wall)" value={w} onChange={setW} min={100} max={1500} />}
          {!flat && <HomesLenField id="nr-l" label="Length (side walls)" value={l} onChange={setL} min={100} max={1500} />}
          <HomesLenField id="nr-h" label="Ceiling height" value={h} onChange={setH} min={200} max={500} />
        </Box>
        <Typography variant="body2" color={problem ? 'error' : 'text.secondary'} role="status">
          {problem || (flat ? `An example flat of about ${uArea(75, 0)} with doors between the rooms. Resize rooms, move them in Plan view, add or remove rooms.` : homesRoomNote)}
        </Typography>
        {imperial() && !problem && <Typography variant="body2" color="text.secondary">{HOMES_LEN_HINT}</Typography>}
      </Box>
    </KoboDialog>
  );
}
