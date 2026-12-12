/* =====================================================================
   The studio's dialogs: naming a look, comparing looks, sharing a home, its versions, and publishing a piece as a project. Each is a
   KoboDialog opened with showDialog (store.jsx). Names and notes from storage go in as React text only.
   ===================================================================== */

/* ---------- Looks (app-data.js): naming one, and comparing them ---------- */
/* Naming a look: a new one (a copy of the look open, which it then opens), or the one open. */
function lookNameDialog(l) {
  const h = studio.home, fresh = !l;
  if (fresh && h.looks && h.looks.length >= MAX_LOOKS) { toast(`A home can have ${MAX_LOOKS} looks. Delete one to make another.`); return; }
  showDialog(({ close }) => <SdLookName home={h} look={l} close={close} />);
}
function SdLookName({ home: h, look: l, close }) {
  const fresh = !l;
  const [name, setName] = useState(fresh ? `Look ${(h.looks ? h.looks.length : 1) + 1}` : l.name);
  const go = () => {
    const n = name.trim().slice(0, 40); if (!n) return;
    close();
    if (!studio || studio.home !== h) return;
    if (fresh) { if (addLook(h, n)) { lookChanged(); toast(`You’re in ${n}, a copy to change. ${studioPhone() ? 'Switch looks from ⋯.' : 'Switch looks from the Look menu at the top left.'}`); } }
    else { l.name = n; changed(); render(); }
  };
  return (
    <KoboDialog title={fresh ? 'New look' : 'Rename the look'} onClose={close} area="look-name" primary={<Button variant="contained" onClick={go} disabled={!name.trim()} data-ga="look-go">{fresh ? 'Make the look' : 'Rename'}</Button>}>
      {fresh && <Typography variant="body2" color="text.secondary">A copy of the look you’re in, to change its paint, wallpaper, mouldings, floor and furniture. The rooms’ sizes, windows and doors stay the same in every look.</Typography>}
      <TextField label="Name" value={name} placeholder="Warm oak" autoFocus onChange={(e) => setName(e.target.value)} onFocus={(e) => e.target.select()}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } }} slotProps={{ htmlInput: { maxLength: 40, 'data-ga': 'lk-name' } }} />
    </KoboDialog>
  );
}
/* Compare looks: the same view of the home in each look (drawn in turn behind the dialog, then the look you're in again), what
   each costs at the shops' listed prices, how much more or less than the one you're in, and Work on this look. */
function compareLooks() {
  const st = studio, h = st && st.home; if (!h || !h.looks) return;
  if (st.mode === 'edit') flushSave();
  selectItem(null);
  showDialog(({ close }) => <SdCompare home={h} close={close} />);
}
function SdCompare({ home: h, close }) {
  const looks = useMemo(() => h.looks.slice(), []);
  const cost = useMemo(() => looks.map(l => { const s = shopping(lookHome(h, l.id)); return { total: s.total, pieces: s.groups.reduce((t, g) => t + g.n, 0), unpriced: s.missing + s.onSite }; }), []);
  const here = cost[Math.max(0, looks.findIndex(l => l.id === h.look))];
  const [pics, setPics] = useState({});
  useEffect(() => {
    let alive = true; const urls = [];
    lookPictures(h, looks.map(l => l.id), (i, url) => { if (!alive) { URL.revokeObjectURL(url); return; } urls.push(url); setPics(p => ({ ...p, [i]: url })); }, () => alive);
    return () => { alive = false; urls.forEach(u => URL.revokeObjectURL(u)); };
  }, []);
  return (
    <KoboDialog title="Compare looks" onClose={close} full area="compare-looks">
      <Typography variant="body2" color="text.secondary">The same view of the home in each look, and what each costs at the shops’ listed prices.</Typography>
      <Box sx={{ display: 'grid', gap: 4, gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
        {looks.map((l, i) => {
          const on = l.id === h.look, d = cost[i].total - here.total;
          return (
            <Card key={l.id} component="article" sx={on ? { borderColor: 'primary.main' } : undefined}>
              <Box sx={{ aspectRatio: '4 / 3', bgcolor: K.surface2, display: 'grid', placeItems: 'center', color: 'text.secondary', overflow: 'hidden' }}>
                {pics[i] ? <Box component="img" alt="" src={pics[i]} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <LayoutGridIcon size={32} strokeWidth={1.5} />}
              </Box>
              <Stack spacing={2} sx={{ p: 4 }}>
                <Typography variant="subtitle1" component="h3" sx={{ overflowWrap: 'anywhere' }}>{l.name}</Typography>
                <Stack direction="row" spacing={3} sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <Num sx={{ fontWeight: 700 }}>{euro(cost[i].total)}</Num>
                  <Typography variant="body2" color="text.secondary">{plural(cost[i].pieces, 'piece')}</Typography>
                </Stack>
                {on ? <Chip size="small" color="primary" label="The look you’re in" sx={{ alignSelf: 'flex-start' }} />
                  : <Typography variant="body2" sx={{ color: Math.abs(d) < 0.5 ? 'text.secondary' : d > 0 ? K.clayInk : 'primary.main', fontWeight: 600 }}>
                    {Math.abs(d) < 0.5 ? 'Costs the same' : `${euro(Math.abs(d))} ${d > 0 ? 'more' : 'less'}`}</Typography>}
                {!on && <Box><Button variant="outlined" size="small" onClick={() => { close(); useLook(l.id); }} data-ga="cmp-use">Work on this look</Button></Box>}
              </Stack>
            </Card>
          );
        })}
      </Box>
      {cost.some(c => c.unpriced) && <Typography variant="body2" color="text.secondary">Totals leave out what has no listed price, or shows it only on the shop’s site.</Typography>}
    </KoboDialog>
  );
}
/* Each look's picture of the view on screen: the engine draws the home as that look has it (HOME), once the pictures it uses have
   loaded, then the look you're in again. alive(): stop when the dialog closes. The room can't be touched meanwhile. */
async function lookPictures(h, ids, each, alive) {
  const keep = HOME;
  stage.style.pointerEvents = 'none';
  try {
    for (const [i, id] of ids.entries()) {
      if (!alive()) break;
      HOME = id === h.look ? keep : lookHome(h, id);
      buildRoom(); await texturesSettled(1500);
      if (!alive()) break;
      each(i, URL.createObjectURL(await captureCover()));
    }
  } finally { HOME = keep; buildRoom(); showSelection(); stage.style.pointerEvents = ''; }
}

/* ---------- Sharing and versions (on the web, signed in: S.cloud.sharing) ---------- */
/* Sharing one of your homes. Invite someone: a link that works once, for 7 days, to look at the home or to change it too. Then who
   has access (what each can do, or remove them) and the invites not used yet (cancel one and its link opens nothing). Only the owner
   shares; publishing is something else (a copy in Explore for everyone). */
function shareDialog(st) {
  flushSave();
  showDialog(({ close }) => <SdShare st={st} close={close} />);
}
const SD_WHAT = { view: 'They can walk around it, see what’s in it and what it costs, and copy it to their own homes.',
  edit: 'They can also change it, and look at and restore its versions. Only you can share it, publish it or delete it.' };
function SdShare({ st, close }) {
  const sh = S.cloud.sharing, id = st.id, alive = useRef(true), urlRef = useRef(null);
  const [role, setRole] = useState('view'), [access, setAccess] = useState(undefined), [link, setLink] = useState(null), [armed, setArmed] = useState(null), [busy, setBusy] = useState(false);
  useEffect(() => () => { alive.current = false; }, []);
  const load = async () => {
    let a = null; try { a = await sh.access(id); } catch (er) {}
    if (alive.current) setAccess(a);
  };
  useEffect(() => { load(); }, []);
  const invite = async () => {
    setBusy(true);
    try { const r = await sh.invite(id, role); if (alive.current) setLink({ url: `${location.origin}${location.pathname}#join=${r.token}`, role: r.role, until: r.expiresAt }); load(); }
    catch (er) { toast(er && er.status === 409 ? 'Too many invites are waiting: cancel some first.' : 'Couldn’t make an invite just now. Try again.'); }
    if (alive.current) setBusy(false);
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link.url); toast('Link copied. Send it to one person: it works once.'); }
    catch (er) { if (urlRef.current) { urlRef.current.focus(); urlRef.current.select(); } toast('Select the link and copy it.'); }
  };
  const remove = async (m) => {
    if (armed !== m) { setArmed(m); return; }       // asks again, like Delete
    setArmed(null);
    try { await sh.remove(id, m); toast('Removed: they can’t open it any more.'); } catch (er) { toast('Couldn’t remove them just now.'); }
    load();
  };
  const cancel = async (inv) => {
    try { await sh.cancel(id, inv); toast('Cancelled: that link opens nothing now.'); } catch (er) { toast('Couldn’t cancel it just now.'); }
    load();
  };
  const setMember = async (m, v) => {
    setAccess(a => a && { ...a, members: (a.members || []).map(x => x.member === m ? { ...x, role: v } : x) });
    try { await sh.setRole(id, m, v); toast(v === 'edit' ? 'They can edit it now.' : 'They can look at it now, not change it.'); }
    catch (er) { toast('Couldn’t change that just now.'); load(); }
  };
  const ms = (access && access.members) || [], ivs = (access && access.invites) || [];
  return (
    <KoboDialog title="Share this home" onClose={close} area="share">
      <Typography variant="body2" color="text.secondary">Only the people you invite can open it, for as long as you let them. Publishing is something else: it puts a copy in Explore for everyone.</Typography>
      <Stack spacing={3} component="section" aria-labelledby="sh-h">
        <Typography variant="subtitle2" color="text.secondary" id="sh-h">Invite someone</Typography>
        <Stack direction="row" role="group" aria-labelledby="sh-h" sx={{ gap: 2 }}>
          {[['view', 'Can look'], ['edit', 'Can edit']].map(([k, n]) => (
            <Chip key={k} label={n} clickable aria-pressed={role === k} color={role === k ? 'primary' : 'default'} variant={role === k ? 'filled' : 'outlined'} onClick={() => setRole(k)} data-ga={`role:${k}`} />
          ))}
        </Stack>
        <Typography variant="body2" color="text.secondary">{SD_WHAT[role]}</Typography>
        <Box><Button variant="contained" onClick={invite} disabled={busy} data-ga="invite">Create an invite link</Button></Box>
        {link && (
          <Stack spacing={2}>
            <TextField label={`Invite link, to ${link.role === 'edit' ? 'edit' : 'look'}`} value={link.url} inputRef={urlRef} onFocus={(e) => e.target.select()} slotProps={{ input: { readOnly: true } }} />
            <Stack direction="row" spacing={2}>
              <Button variant="outlined" size="small" startIcon={<CopyIcon size={16} />} onClick={copy} data-ga="copy">Copy</Button>
              {navigator.share && <Button variant="outlined" size="small" startIcon={<SendIcon size={16} />} onClick={async () => { try { await navigator.share({ title: st.home.name, url: link.url }); } catch (er) {} }} data-ga="send">Send…</Button>}
            </Stack>
            <Typography variant="body2" color="text.secondary">It works once, until {dateText(link.until)}: whoever opens it first signs in and gets in. Make one link for each person.</Typography>
          </Stack>
        )}
      </Stack>
      <Stack spacing={2} component="section" aria-labelledby="sh-ppl">
        <Typography variant="subtitle2" color="text.secondary" id="sh-ppl">People with access</Typography>
        {access === undefined ? <Typography variant="body2" color="text.secondary">Loading…</Typography>
          : !access ? <Typography variant="body2" color="text.secondary">Couldn’t load who has access. Close this and try again.</Typography> : (
            <Stack divider={<Divider flexItem />} spacing={2}>
              <Box><Typography sx={{ fontWeight: 600 }}>You</Typography><Typography variant="caption" color="text.secondary">Owner</Typography></Box>
              {ms.map(m => {
                const who = str(m.name, 60) || 'Someone';
                return (
                  <Stack key={m.member} direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{who}</Typography>
                      <Typography variant="caption" color="text.secondary">Since {dateText(m.addedAt)}</Typography>
                    </Box>
                    <Select size="small" value={m.role === 'edit' ? 'edit' : 'view'} onChange={(e) => setMember(m.member, e.target.value)} inputProps={{ 'aria-label': `What ${who} can do` }} sx={{ minWidth: 120 }}>
                      <MenuItem value="view">Can look</MenuItem><MenuItem value="edit">Can edit</MenuItem>
                    </Select>
                    <Button size="small" color="error" onClick={() => remove(m.member)} data-ga="remove">{armed === m.member ? 'Click again to remove' : 'Remove'}</Button>
                  </Stack>
                );
              })}
            </Stack>
          )}
      </Stack>
      {ivs.length > 0 && (
        <Stack spacing={2} component="section" aria-labelledby="sh-wait">
          <Typography variant="subtitle2" color="text.secondary" id="sh-wait">Invites not used yet</Typography>
          <Stack divider={<Divider flexItem />} spacing={2}>
            {ivs.map(x => (
              <Stack key={x.invite} direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 600 }}>To {x.role === 'edit' ? 'edit' : 'look'}</Typography>
                  <Typography variant="caption" color="text.secondary">Works until {dateText(x.expiresAt)}</Typography>
                </Box>
                <Button size="small" variant="outlined" onClick={() => cancel(x.invite)} data-ga="cancel">Cancel</Button>
              </Stack>
            ))}
          </Stack>
        </Stack>
      )}
    </KoboDialog>
  );
}
/* A home's versions, newest first, for its owner and the people who can edit it: look at one, or restore it (the home as it is now
   is kept as a version first, so a restore can be undone). */
function versionsDialog(st) {
  flushSave();
  showDialog(({ close }) => <SdVersions st={st} close={close} />);
}
function SdVersions({ st, close }) {
  const owner = st.share ? st.share.owner : S.uid, alive = useRef(true);
  const [list, setList] = useState(undefined), [busy, setBusy] = useState(null);
  useEffect(() => {
    S.cloud.sharing.versions(owner, st.id).then((l) => { if (alive.current) setList(l); }, () => { if (alive.current) setList(null); });
    return () => { alive.current = false; };
  }, []);
  return (
    <KoboDialog title="Versions" onClose={close} area="versions">
      <Typography variant="body2" color="text.secondary">Kobo keeps this home as it was before each sitting of changes (at most one every 15 minutes), before a restore, and before a save that replaced someone else’s. Each is kept for 30 days.</Typography>
      {list === undefined ? <Typography variant="body2" color="text.secondary">Loading…</Typography>
        : !list ? <Typography variant="body2" color="text.secondary">Couldn’t load the versions. Close this and try again.</Typography>
          : !list.length ? <Typography variant="body2" color="text.secondary">None yet. The first is kept when someone starts changing it.</Typography> : (
            <Stack divider={<Divider flexItem />} spacing={2}>
              {list.map(v => {
                const by = str(v.byName, 60);
                return (
                  <Stack key={v.at} direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 600 }}>{whenText(v.at)}</Typography>
                      {by && <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>Saved by {by}</Typography>}
                    </Box>
                    <Button size="small" variant="outlined" onClick={() => lookAtVersion(st, v.at)} data-ga="ver-look">Look</Button>
                    <Button size="small" variant="outlined" disabled={busy !== null} data-ga="ver-restore"
                      onClick={() => { setBusy(v.at); restoreVersion(st, v.at).finally(() => { if (alive.current) setBusy(null); }); }}>Restore</Button>
                  </Stack>
                );
              })}
            </Stack>
          )}
    </KoboDialog>
  );
}
/* A version, read-only in the studio: back (the top bar's arrow) returns to the home; Restore makes it the home. */
async function lookAtVersion(st, at) {
  const owner = st.share ? st.share.owner : S.uid;
  let v = null; try { v = await S.cloud.sharing.version(owner, st.id, at); } catch (e) { toast(e && e.status === 404 ? 'That version has expired.' : 'Couldn’t open it. Try again.'); return; }
  if (!v || !v.doc) return;
  openStudio({ mode: 'view', id: st.id, owner, home: cleanHome(v.doc), tab: 'list', version: { at: num(+at, 0, 1e14, 0), back: st } });      // closes the dialogs
}
/* Makes the version the home (openStudio and openEditor close the dialogs). The bar's Restore awaits this. */
async function restoreVersion(st, at) {
  const owner = st.share ? st.share.owner : S.uid;
  try {
    const r = await S.cloud.sharing.restore(owner, st.id, at);
    if (!r.doc) throw {};
    const roomId = st.room && st.room.id;
    if (st.share) {
      st.home = cleanHome(r.doc); st.rev = num(r.rev, 0, 1e12, 0); st.conflict = null; st.focus = roomId;
      const e = S.shared.get(`${owner}/${st.id}`); if (e) { e.home = st.home; e.rev = st.rev; }
      openStudio(st);
    } else { conflicted.delete(st.id); S.drafts.set(st.id, cleanHome(r.doc)); openEditor(st.id, roomId); }     // the runtime has its revision
    toast('Restored. The home as it was before is in Versions too.');
  } catch (e) {
    toast(e && e.code === 'conflict' ? 'Someone saved it just now. Open Versions again to restore.' : e && e.status === 404 ? 'That version has expired.' : 'Couldn’t restore it. Try again.');
  }
}

/* ---------- Publishing a piece as a project ---------- */
/* Publishing a piece from the studio: one Kobo can make, in your own home. The project keeps its id on the piece, so publishing
   again updates it. Its picture is the piece alone, as the catalogue draws it. Selling it needs a vendor account. An admin can
   publish it as Kobo: shown by Kobo instead of their name (Kobo's own projects), still theirs to update or take out. */
async function pieceDialog(it) {
  let was = null, house = false, pics = 0;
  if (it.piece) { try { const r = await S.cloud.pieces.open(S.uid, it.piece); was = r && r.doc ? cleanPiece(r.doc) : null; house = !!(was && r.house === true); pics = asmPics(r.pictures).length; } catch (e) { was = null; } }
  showDialog(({ close }) => <SdPiece it={it} was={was} house={house} pics={pics} close={close} />);
}
function SdPiece({ it, was, house, pics, close }) {
  const vendor = !!S.isVendor, offer = (type) => (was && was.offers.find(o => o.type === type)) || null;
  const [f, setF] = useState(() => ({ name: was ? was.name : it.p.name, notes: was ? was.notes : '', kobo: house,
    'made-price': offer('made') && offer('made').price !== null ? String(offer('made').price) : '', 'made-url': offer('made') ? offer('made').url : '',
    'kit-price': offer('kit') && offer('kit').price !== null ? String(offer('kit').price) : '', 'kit-url': offer('kit') ? offer('kit').url : '' }));
  const [busy, setBusy] = useState(false), [armed, setArmed] = useState(false), [bad, setBad] = useState(null);
  const set = (k) => (e) => setF(x => ({ ...x, [k]: e.target.value }));
  const go = async () => {
    const url = (t) => f[t + '-url'].trim(), wrong = vendor && ['made', 'kit'].find(t => url(t) && !safeUrl(url(t)));
    if (wrong) { setBad(wrong); toast('A link starts with https://, like the address of your shop’s page.'); return; }
    setBad(null);
    const offers = vendor ? ['made', 'kit'].filter(t => url(t)).map(t => ({ type: t, url: url(t), price: f[t + '-price'].trim() === '' ? null : +f[t + '-price'], currency: 'EUR' })) : [];
    setBusy(true);
    try { await publishPiece(it, { name: f.name.trim(), notes: f.notes, offers, asKobo: !!S.isAdmin && f.kobo }); close(); toast(was ? 'Updated in Explore.' : 'Published. It’s in Explore under Furniture.'); }
    catch (er) { setBusy(false); if (!er || er.code !== 'invalid_argument') trackFail('publish_failed'); toast(er && er.code === 'invalid_argument' ? 'Selling it needs a vendor account.' : 'Couldn’t publish it. Try again.'); }
  };
  const takeOut = async () => {
    if (!armed) { setArmed(true); return; }
    setBusy(true);
    try { await S.cloud.pieces.remove(S.uid, it.piece); close(); toast('Taken out of Explore. The piece stays in your room.'); loadPieces(true); }
    catch (er) { setBusy(false); toast('Couldn’t take it out just now. Try again.'); }
  };
  const row = (type, label) => (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3}>
      <TextField label={`${label}: price`} type="number" value={f[type + '-price']} onChange={set(type + '-price')} sx={{ flex: '0 0 40%' }}
        slotProps={{ htmlInput: { min: 0, step: 1, inputMode: 'decimal', 'data-ga': `pf-${type}-price` }, input: { endAdornment: <InputAdornment position="end">€</InputAdornment> } }} />
      <TextField label="Link to where you sell it" type="url" value={f[type + '-url']} onChange={set(type + '-url')} placeholder="https://" error={bad === type}
        slotProps={{ htmlInput: { 'data-ga': `pf-${type}-url` } }} />
    </Stack>
  );
  return (
    <KoboDialog title={was ? 'Update the project' : 'Publish as a project'} onClose={close} area="publish-piece"
      actions={was ? <Button color="error" onClick={takeOut} disabled={busy} data-ga="pf-off">{armed ? (pics ? 'Click again: its pictures go too' : 'Click again to take it out') : 'Take out of Explore'}</Button> : undefined}
      primary={<Button variant="contained" onClick={go} disabled={busy || !f.name.trim()} data-ga="pf-go">{was ? 'Update' : 'Publish'}</Button>}>
      <Typography variant="body2" color="text.secondary">It goes in Explore under Furniture with its parts, steps, fixings and cost, as How it’s made shows them. Anyone can place it in their rooms.</Typography>
      <TextField label="Name" value={f.name} onChange={set('name')} slotProps={{ htmlInput: { maxLength: 60, 'data-ga': 'pf-name' } }} />
      <TextField label="What to know" value={f.notes} onChange={set('notes')} multiline minRows={3} placeholder="The wood you used, what you’d change, how long it took"
        slotProps={{ htmlInput: { maxLength: 1200, 'data-ga': 'pf-notes' } }} />
      {S.isAdmin && (
        <Stack spacing={1}>
          <Typography variant="subtitle2" color="text.secondary">Who it’s by</Typography>
          <FormControlLabel label="Publish as Kobo" control={<Switch checked={f.kobo} onChange={(e) => setF(x => ({ ...x, kobo: e.target.checked }))} inputProps={{ 'data-ga': 'pf-kobo' }} />} />
          <Typography variant="body2" color="text.secondary">Explore shows it by Kobo instead of your name: for Kobo’s own projects. It stays yours to update or take out.</Typography>
        </Stack>
      )}
      <Stack spacing={3}>
        <Typography variant="subtitle2" color="text.secondary">Sell it</Typography>
        {vendor ? (
          <>
            {row('made', 'Made')}{row('kit', 'As a kit')}
            <Typography variant="body2" color="text.secondary">Buyers go to your link: Kobo takes no part in the sale. Leave a link empty to not offer it that way.</Typography>
          </>
        ) : <Typography variant="body2" color="text.secondary">Selling it made or as a kit, with links to your own shop, needs a vendor account.</Typography>}
      </Stack>
    </KoboDialog>
  );
}
/* Publishes the piece (or updates its project), with its picture, and keeps the project's id on the piece. */
async function publishPiece(it, f) {
  const id = it.piece || newId('pc');
  let cover = null;
  try { const png = await (await fetch(await productPreview(it.p))).blob(); cover = (await S.assets.upload(png, { type: 'image/png' })).id; } catch (e) { /* published without a picture */ }
  const doc = cleanPiece({ name: f.name, notes: f.notes, p: it.p, cover, offers: f.offers, updatedAt: Date.now() });
  const kit = pieceKit(doc.p), uses = kit && kit.uses ? kit.uses : [];        // what it's made from, so a product's guide lists it
  const summary = { name: doc.name, cover: doc.cover, w: doc.p.w, d: doc.p.d, h: doc.p.h, uses, offers: doc.offers.map(o => ({ type: o.type, price: o.price, currency: o.currency })) };
  await S.cloud.pieces.publish(id, doc, summary, !!f.asKobo);
  track('publish', { content_type: 'piece', as_kobo: !!f.asKobo });
  if (studio && studio.mode === 'edit' && it.piece !== id) { it.piece = id; changed(false); }
  loadPieces(true);
}
