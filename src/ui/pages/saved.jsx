/* =====================================================================
   Saved: your lists of saved projects (#saved), one of them (#saved/<id>), or a list someone shared with a link (#list=<token>,
   read-only, with Copy to my lists). Names and notes from storage go in as React text.
   ===================================================================== */
const SAVED_INTRO = 'Homes, rooms and furniture you saved from Explore, in lists of your own. Only you see a list until you share it with a link.';

function SavedPage({ route }) {
  useKobo();
  const token = route && route.token, listId = route && route.list;
  useEffect(() => {
    if (listsOn() && S.uid) loadLists();
    if (piecesOn()) loadPieces();
  }, [S.uid, S.connected]);
  useEffect(() => {                       // a list opened by its link: ask for it once per link
    if (!token) { sharedList = null; return; }
    if (!sharedList || sharedList.token !== token || sharedList.state === 'wait') {
      if (listsOn()) openSharedList(token); else { sharedList = { token, state: 'web' }; render(); }
    }
  }, [token, S.connected]);

  if (token) return <PageBody area="saved"><SavedShared token={token} /></PageBody>;
  const head = (action) => <PageHeader title="Saved" intro={SAVED_INTRO} action={action} />;
  if (!S.connected) return <PageBody area="saved">{head()}<Loading /></PageBody>;
  if (!listsOn()) return <PageBody area="saved">{head()}<EmptyState title="Lists are on Kobo on the web">Open Kobo at app.kobo.design to save homes and furniture in lists.</EmptyState></PageBody>;
  if (!S.uid) {
    return (
      <PageBody area="saved">{head()}
        <EmptyState title="Sign in to save" action={<Button variant="contained" onClick={() => S.cloud.signIn()} data-ga="sign-in">Sign in</Button>}>
          Save homes, rooms and furniture from Explore in lists, and share a list with a link.
        </EmptyState>
      </PageBody>
    );
  }
  if (!S.ready.lists) return <PageBody area="saved">{head()}<Loading>Loading your lists…</Loading></PageBody>;
  if (listId) {
    const l = S.lists.get(listId);
    return (
      <PageBody area="saved">
        {l ? <SavedListPage l={l} /> : (
          <>{head()}<EmptyState title="This list isn’t here" action={<Button variant="outlined" href="#saved">All lists</Button>}>It may have been deleted.</EmptyState></>
        )}
      </PageBody>
    );
  }
  const lists = listsByDate();
  return (
    <PageBody area="saved">
      {head(<Button variant="contained" startIcon={<PlusIcon size={18} />} onClick={() => savedEditDialog(null)} data-ga="list-new">New list</Button>)}
      {lists.length ? <CardGrid>{lists.map(l => <SavedListCard key={l.id} l={l} />)}</CardGrid>
        : <EmptyState title="No lists yet">Tap the bookmark on anything in Explore to save it in a list, or start one with New list.</EmptyState>}
    </PageBody>
  );
}

/* ---------- Your lists ---------- */
/* One picture of a list's mosaic: the cover, else a plan or an icon. */
function SavedCell({ x }) {
  const [failed, setFailed] = useState(false);
  return (
    <Box sx={{ display: 'grid', placeItems: 'center', overflow: 'hidden', bgcolor: 'grey.50', color: 'text.secondary', minWidth: 0, minHeight: 0 }}>
      {x.r.cover && !failed ? <Box component="img" src={assetSrc(x.r.cover)} alt="" loading="lazy" onError={() => setFailed(true)} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        : x.type === 'piece' ? <HammerIcon size={28} strokeWidth={1.5} /> : <Box sx={{ width: '100%', height: '100%', p: 1 }}><PlanSvg h={x.r} /></Box>}
    </Box>
  );
}
function SavedListCard({ l }) {
  const cov = listCover(resolveItems(l).found).slice(0, 4), href = `#saved/${l.id}`;
  return (
    <Card component="article" sx={{ display: 'flex', flexDirection: 'column' }}>
      <CardActionArea href={href} tabIndex={-1} aria-hidden="true" data-ga="open-list"
        sx={{ aspectRatio: '16 / 10', bgcolor: 'grey.50', color: 'text.secondary', overflow: 'hidden', borderBottom: 1, borderColor: 'divider', display: 'grid', placeItems: 'center' }}>
        {cov.length ? (
          <Box sx={{ width: '100%', height: '100%', display: 'grid', gap: '2px', gridTemplateColumns: cov.length === 1 ? '1fr' : '1fr 1fr', gridTemplateRows: cov.length > 2 ? '1fr 1fr' : '1fr' }}>
            {cov.map((x, i) => <SavedCell key={`${x.type}|${x.owner}|${x.id}`} x={x} />)}
          </Box>
        ) : <BookmarkIcon size={40} strokeWidth={1.5} />}
      </CardActionArea>
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, p: 4, '&:last-child': { pb: 4 } }}>
        <CardTitle href={href} ga="open-list">{l.name}</CardTitle>
        <MetaRow>
          <span>{l.items.length} saved</span>
          {l.token ? <Chip size="small" color="primary" label="Shared with a link" /> : <Chip size="small" variant="outlined" label="Only you" />}
        </MetaRow>
      </CardContent>
    </Card>
  );
}

/* One list, yours (#saved/<id>), to change, share or delete. What's no longer in Explore isn't shown: a line says how many, and a
   button takes them out. */
function SavedListPage({ l }) {
  const { found, gone } = resolveItems(l), wait = listsLoading();
  const del = async () => {
    try { await S.cloud.lists.remove(l.id); S.lists.delete(l.id); toast('List deleted.'); render(); go('saved'); }
    catch (er) { toast('Couldn’t delete it. Try again.'); }
  };
  return (
    <>
      <Link href="#saved" underline="hover" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, mb: 5, fontWeight: 600 }}><ChevronLeftIcon size={18} />All lists</Link>
      <PageHeader title={l.name} intro={l.note || undefined}
        action={
          <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap', rowGap: 2 }}>
            <Button variant="outlined" startIcon={<Share2Icon size={18} />} onClick={() => savedShareDialog(l.id)} data-ga="list-share">Share…</Button>
            <Button variant="outlined" startIcon={<PencilIcon size={18} />} onClick={() => savedEditDialog(l)} data-ga="list-edit">Edit name and note</Button>
            <HomesArmButton size="medium" label="Delete" armedLabel="Click again to delete it" ga="list-del" onConfirm={del} />
          </Stack>}>
        <Typography color="text.secondary" variant="body2" sx={{ mt: 2 }}>{`${l.items.length} saved · ${l.token ? 'Shared with a link' : 'Only you see it'}`}</Typography>
      </PageHeader>
      <SavedItems l={l} found={found} gone={gone} wait={wait} mine />
    </>
  );
}
async function savedTakeOut(l, keys) {
  try { await saveList({ ...l, items: l.items.filter(i => !keys.includes(`${i.kind}|${i.owner}|${i.id}`)) }); }
  catch (er) { toast('Couldn’t take it out. Try again.'); }
}
function SavedItems({ l, found, gone, wait, mine }) {
  const [busy, setBusy] = useState(false);
  const clean = async () => { setBusy(true); await savedTakeOut(l, gone.map(i => `${i.kind}|${i.owner}|${i.id}`)); setBusy(false); };
  return (
    <>
      {wait && l.items.length > 0 && <Loading>Loading what’s in it…</Loading>}
      {gone.length > 0 && !wait && (
        <Notice sx={{ mb: 5 }} action={mine ? <Button size="small" color="inherit" disabled={busy} onClick={clean} data-ga="list-clean">Take {gone.length === 1 ? 'it' : 'them'} out</Button> : undefined}>
          {gone.length} of the things saved here {gone.length === 1 ? 'isn’t' : 'aren’t'} in Explore any more.
        </Notice>
      )}
      {!wait && found.length > 0 && (
        <CardGrid>
          {found.map(x => {
            const key = `${x.type}|${x.owner}|${x.id}`;
            return <ProjectCard key={key} x={x} actions={mine ? <Button size="small" variant="outlined" onClick={() => savedTakeOut(l, [key])} data-ga="list-rm">Take out</Button> : undefined} />;
          })}
        </CardGrid>
      )}
      {!l.items.length && (
        <EmptyState title="Nothing saved here yet" action={mine ? <Button variant="outlined" href="#explore">Go to Explore</Button> : undefined}>
          {mine ? 'Tap the bookmark on anything in Explore to save it here.' : 'Its owner hasn’t saved anything in it yet.'}
        </EmptyState>
      )}
    </>
  );
}

/* ---------- A list shared by its link ---------- */
function SavedShared({ token }) {
  const [copying, setCopying] = useState(false);
  const s = sharedList && sharedList.token === token ? sharedList : null;
  if (!s || s.state === 'wait' || s.state === 'loading') return <Loading>Opening the list…</Loading>;
  if (s.state === 'web') return <EmptyState title="Shared lists open in Kobo on the web">Open this link at app.kobo.design.</EmptyState>;
  if (s.state === 'gone') return <EmptyState title="This list isn’t shared any more" action={<Button variant="outlined" href="#explore">Go to Explore</Button>}>Its owner stopped sharing it or deleted it. Ask them for a new link.</EmptyState>;
  if (s.state === 'error') return <EmptyState title="Couldn’t open the list" action={<Button variant="outlined" onClick={() => openSharedList(token)} data-ga="list-retry">Try again</Button>}>Check your connection and try again.</EmptyState>;
  const l = s.list, { found, gone } = resolveItems(l);
  const copy = async () => {
    setCopying(true);
    if (!S.ready.lists) await loadLists(true);
    if (S.lists.size >= 100) { setCopying(false); toast('You have 100 lists, the most there can be. Delete one first.'); return; }
    try { const id = newId('l'); await saveList({ id, name: l.name, note: l.note, items: l.items, token: null }); toast('Copied to your lists. Only you see the copy.'); go(`saved/${id}`); }
    catch (er) { setCopying(false); toast('Couldn’t copy it. Try again.'); }
  };
  return (
    <>
      <PageHeader title={l.name} intro={l.note || undefined}
        action={S.uid && listsOn() ? <Button variant="contained" onClick={copy} disabled={copying} data-ga="list-copy">Copy to my lists</Button> : undefined}>
        <Typography color="text.secondary" variant="body2" sx={{ mt: 2 }}>{`A list by ${s.ownerName || 'someone'} · ${l.items.length} saved`}</Typography>
      </PageHeader>
      <SavedItems l={l} found={found} gone={gone} wait={listsLoading()} mine={false} />
    </>
  );
}

/* ---------- Dialogs ---------- */
/* A list's name and note. A new list starts here too (Saved's New list) and opens once made. */
function savedEditDialog(l) { showDialog(({ close }) => <SavedEditDialog l={l} close={close} />); }
function SavedEditDialog({ l, close }) {
  const fresh = !l;
  const [name, setName] = useState(l ? l.name : ''), [note, setNote] = useState(l ? l.note : '');
  const [status, setStatus] = useState(''), [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    const nm = name.trim();
    if (!nm) { setStatus('Give the list a name.'); return; }
    if (fresh && S.lists.size >= 100) { setStatus('You have 100 lists, the most there can be. Delete one first.'); return; }
    setBusy(true);
    try {
      const saved = await saveList({ ...(l || { id: newId('l'), items: [], token: null }), name: nm, note });
      close();
      if (fresh) go(`saved/${saved.id}`);
    } catch (er) { setBusy(false); setStatus('Couldn’t save it. Try again.'); }
  };
  return (
    <KoboDialog title={fresh ? 'New list' : 'Edit the list'} onClose={close} width={480} area="list-edit"
      primary={<Button type="submit" form="saved-edit" variant="contained" disabled={busy}>{fresh ? 'Make the list' : 'Save'}</Button>}>
      <Box component="form" id="saved-edit" onSubmit={submit} sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <TextField label="Name" placeholder="Bedroom ideas" value={name} onChange={(e) => setName(e.target.value)} autoFocus slotProps={{ htmlInput: { maxLength: 60 } }} />
        <TextField label="Note" placeholder="What it’s for, what to look out for" value={note} onChange={(e) => setNote(e.target.value)} multiline minRows={3} slotProps={{ htmlInput: { maxLength: 300 } }} />
        {status && <Typography role="status" color="error" variant="body2">{status}</Typography>}
      </Box>
    </KoboDialog>
  );
}

/* Sharing a list: one switch, "Anyone with the link can see it". On, its link to copy or send; off, the link stops working for good,
   and turning it on again makes a new one. It works as you go, so it has no buttons: the × closes it. */
function savedShareDialog(id) { showDialog(({ close }) => <SavedShareDialog id={id} close={close} />); }
function SavedShareDialog({ id, close }) {
  useKobo();
  const cur = S.lists.get(id), [busy, setBusy] = useState(false), input = useRef(null);
  if (!cur) return null;
  const url = cur.token ? listUrl(cur.token) : '';
  const change = async (on) => {
    setBusy(true);
    try {
      if (on) { const t = await S.cloud.lists.share(id); cur.token = LINK_TOKEN.test(t || '') ? t : null; }
      else { await S.cloud.lists.unshare(id); cur.token = null; }
      toast(on ? 'Shared: anyone with the link can see it.' : 'Not shared any more: its link opens nothing now.');
    } catch (er) { toast('Couldn’t change that just now. Try again.'); }
    setBusy(false); render();
  };
  const copy = async () => { try { await navigator.clipboard.writeText(url); toast('Link copied.'); } catch (er) { input.current && input.current.select(); } };
  const send = async () => { try { await navigator.share({ title: cur.name, url }); } catch (er) { /* closed without sending */ } };
  return (
    <KoboDialog title="Share the list" onClose={close} width={520} area="list-share">
      <FormControlLabel control={<Switch checked={!!cur.token} disabled={busy} onChange={(e) => change(e.target.checked)} data-ga="ls-on" />} label="Anyone with the link can see it" />
      {cur.token ? (
        <>
          <TextField label="The list’s link" value={url} inputRef={input} slotProps={{ htmlInput: { readOnly: true, onFocus: (e) => e.target.select() } }} />
          <Stack direction="row" spacing={2}>
            <Button variant="outlined" size="small" startIcon={<CopyIcon size={16} />} onClick={copy} data-ga="copy">Copy</Button>
            {navigator.share && <Button variant="outlined" size="small" startIcon={<SendIcon size={16} />} onClick={send} data-ga="send">Send…</Button>}
          </Stack>
          <Typography variant="body2" color="text.secondary">Whoever has it sees the list’s name and note, what’s in it and your name, signed in or not. They can’t change it; they can copy it to their own lists.</Typography>
        </>
      ) : <Typography variant="body2" color="text.secondary">Only you see this list. Turn the switch on to get a link to it. Turning it off later stops that link for good.</Typography>}
    </KoboDialog>
  );
}
