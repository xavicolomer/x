/* =====================================================================
   The cards of every gallery (Explore, an author's page, Saved, a list) and what goes on them: a small plan when there's no
   picture, the author chip, stars and saves, the bookmark that saves to a list, a maker's offers, and the stars to rate with.
   ===================================================================== */

/* A small floor plan for cards without a picture: every room, its openings and furniture. h: a home, or a published summary. */
function PlanSvg({ h }) {
  if (!h.rooms || !Array.isArray(h.rooms)) {
    const s = Math.min(150 / h.w, 90 / h.l);
    return <svg viewBox="0 0 200 124" width="100%" height="100%" aria-hidden="true"><PlanRoom r={{ w: h.w, l: h.l, openings: [], items: [] }} s={s} ox={100 - h.w * s / 2} oy={62 - h.l * s / 2} label /></svg>;
  }
  const b = homeBox(h), s = Math.min(170 / b.w, 104 / b.l), gx = 100 - b.w * s / 2, gy = 62 - b.l * s / 2;
  return <svg viewBox="0 0 200 124" width="100%" height="100%" aria-hidden="true">{h.rooms.map((r, i) => <PlanRoom key={r.id || i} r={r} s={s} ox={gx + (r.x - r.w / 2 - b.x0) * s} oy={gy + (r.z - r.l / 2 - b.z0) * s} />)}</svg>;
}
function PlanRoom({ r, s, ox, oy, label }) {
  const w = r.w * s, l = r.l * s;
  return (
    <g>
      <rect x={ox} y={oy} width={w} height={l} fill="var(--surface)" stroke="var(--fg)" strokeWidth={Math.max(1.2, Math.min(2.5, s / 20))} />
      {(r.openings || []).map((o, i) => {
        const len = o.off * s, ww = o.w * s, col = o.kind === 'window' ? '#5b8fcf' : o.kind === 'door' ? 'var(--surface)' : 'var(--muted)', sw = o.kind === 'radiator' ? 2 : 4;
        const seg = { back: [ox + len, oy, ox + len + ww, oy], front: [ox + w - len, oy + l, ox + w - len - ww, oy + l], left: [ox, oy + l - len, ox, oy + l - len - ww], right: [ox + w, oy + len, ox + w, oy + len + ww] }[o.wall];
        const dy = o.kind === 'radiator' && o.wall === 'back' ? 4 : 0;
        return seg ? <line key={i} x1={seg[0]} y1={seg[1] + dy} x2={seg[2]} y2={seg[3] + dy} stroke={col} strokeWidth={sw} /> : null;
      })}
      {(r.items || []).map((it, i) => {
        const f = it.rot % 2 ? [it.p.d, it.p.w] : [it.p.w, it.p.d], rug = it.p.kind === 'rug';
        return <rect key={i} x={ox + (it.x + r.w / 2 - f[0] / 2) * s} y={oy + (it.z + r.l / 2 - f[1] / 2) * s} width={f[0] * s} height={f[1] * s} rx="1.5"
          fill={rug ? 'none' : 'var(--accent-soft)'} stroke="var(--accent)" strokeWidth="1" strokeDasharray={rug ? '3 2' : undefined} />;
      })}
      {label && <text x="100" y={Math.min(122, oy + l + 11)} textAnchor="middle" fontSize="9" fill="var(--muted)" fontFamily="Geist Mono, monospace">{imperial() ? uFloor(r.w, r.l) : `${cm(r.w)} × ${cm(r.l)}`}</text>}
    </g>
  );
}

/* ---------- Authors ----------
   Names come from the people the lists name (profilesFor), asked for together: every chip drawn in the same moment adds its owner,
   and one request goes out. A piece carries its author's name; Kobo's own show Kobo's mark. Yours says You. */
const AVATAR_TINTS = ['#dfe8e2', '#efe0d6', '#e3e0ee', '#efe6cc', '#dbe6ee', '#eedadf', '#e4e9d6'];
const avatarTint = (id) => AVATAR_TINTS[[...String(id)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % AVATAR_TINTS.length];
const profileAsked = new Set();
let profileWant = null;
function wantProfile(id) {
  if (!id || profileAsked.has(id) || S.profiles[id]) return;
  profileAsked.add(id);
  if (!profileWant) { profileWant = new Set(); setTimeout(() => { const ids = [...profileWant]; profileWant = null; profilesFor(ids).then(() => render()); }, 0); }
  profileWant.add(id);
}
/* Who a project is by: { house, to (the page it links to), name } (name null while it loads). */
function authorOf(x) {
  const house = !!x.r.house;
  if (house) return { house, to: 'kobo', name: 'Kobo' };
  if (x.owner === S.uid) return { house, to: x.owner, name: 'You' };
  if (x.type === 'piece' && x.r.ownerName) return { house, to: x.owner, name: x.r.ownerName };
  const p = S.profiles[x.owner];
  if (!p) wantProfile(x.owner);
  return { house, to: x.owner, name: p ? (p.isMe ? 'You' : p.name || 'Someone') : null };
}
function AuthorAvatar({ owner, house, name, size = 24 }) {
  return (
    <Avatar aria-hidden="true" sx={{ width: size, height: size, fontSize: size * 0.42, fontWeight: 800, color: 'text.primary', bgcolor: house ? 'primary.light' : avatarTint(owner) }}>
      {house ? <KoboMark size={size * 0.7} color={K.accent} /> : initialsOf(name || '')}
    </Avatar>
  );
}
/* The chip on a card: the avatar and the name, a link to their page (#by=<owner>, #by=kobo for Kobo's own). */
function AuthorChip({ x }) {
  useKobo();
  const a = authorOf(x);
  return (
    <Link href={`#by=${a.to}`} underline="hover" color="text.primary" data-ga="author" aria-label={`By ${a.name || 'someone'}: see their projects`}
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.5, minWidth: 0, fontSize: 13.5, fontWeight: 600 }}>
      <AuthorAvatar owner={x.owner} house={a.house} name={a.name} />
      <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.name || ' '}</Box>
    </Link>
  );
}

/* ---------- Stars and saves ---------- */
function Stars({ rating, size = 14 }) {
  if (!ratingsOn() || !rating || !rating.count) return null;
  return (
    <Box component="span" role="img" aria-label={`Rated ${starsText(rating)} out of 5 by ${plural(rating.count, 'person', 'people')}`}
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, color: K.star, fontWeight: 700, fontSize: 13.5 }}>
      <StarIcon size={size} fill="currentColor" strokeWidth={0} />
      <Num>{starsText(rating)}</Num>
      <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>({rating.count})</Box>
    </Box>
  );
}
function Saves({ n, size = 14 }) {
  if (!listsOn() || !n) return null;
  return (
    <Box component="span" role="img" aria-label={`Saved by ${plural(n, 'person', 'people')}`} sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, color: 'text.secondary', fontSize: 13.5 }}>
      <BookmarkIcon size={size} /><Num>{n}</Num>
    </Box>
  );
}
/* A maker's offers on a card ("Made · 420 €", "Kit · 180 €").
   TODO (yours): this is a choice about what makes people open a piece. It shows each offer with its price; it could show only the
   lowest ("From 180 €"), or just "For sale" and keep prices for the piece's page. */
function OfferPills({ offers }) {
  return offers.map((o, i) => <Chip key={i} size="small" color="primary" variant="outlined" label={`${o.type === 'made' ? 'Made' : 'Kit'}${o.price !== null ? ` · ${money(o.price, o.currency)}` : ''}`} />);
}

/* ---------- Saving to a list ---------- */
/* The bookmark: filled when it's in one of your lists. On cards it's an icon on the picture; word: a button with its word. */
function SaveButton({ kind, owner, id, word = false, sx }) {
  useKobo();
  if (!listsOn()) return null;
  const n = listsWith(kind, owner, id).length, say = saveSay(n), open = (e) => { e.stopPropagation(); openSaveDialog(kind, owner, id); };
  const mark = <BookmarkIcon size={word ? 16 : 18} fill={n ? 'currentColor' : 'none'} />;
  if (word) return <Button variant="outlined" startIcon={mark} onClick={open} data-ga="save" aria-label={say} sx={sx}>{n ? 'Saved' : 'Save'}</Button>;
  return (
    <Tooltip title={say}>
      <IconButton onClick={open} data-ga="save" aria-label={say}
        sx={{ bgcolor: 'rgba(255,255,255,.92)', color: n ? 'primary.main' : 'text.primary', boxShadow: '0 1px 4px rgba(0,0,0,.12)', '&:hover': { bgcolor: '#fff' }, ...sx }}>{mark}</IconButton>
    </Tooltip>
  );
}
async function openSaveDialog(kind, owner, id) {
  if (!S.uid) { toast('Sign in to save it in a list.'); return; }
  if (!S.ready.lists) { await loadLists(true); if (!S.ready.lists) { toast('Couldn’t get your lists. Try again.'); return; } }
  showDialog(({ close }) => <SaveDialog kind={kind} owner={owner} id={id} close={close} />);
}
/* Save to a list: each of your lists with a box, ticked where it is already, and a new list made right there; Done saves only the
   lists whose box changed. */
function SaveDialog({ kind, owner, id, close }) {
  const [rows, setRows] = useState(() => listsByDate().map(l => { const on = l.items.some(i => sameItem(i, kind, owner, id)); return { id: l.id, name: l.name, on, was: on }; }));
  const [fresh, setFresh] = useState(''), [status, setStatus] = useState(''), [busy, setBusy] = useState(false);
  const add = (list = rows) => {
    const name = fresh.trim().slice(0, 60);
    if (!name) return list;
    if (S.lists.size + list.filter(r => !S.lists.has(r.id)).length >= 100) { setStatus('You have 100 lists, the most there can be. Delete one in Saved first.'); return list; }
    const next = [{ id: newId('l'), name, on: true, was: false }, ...list];
    setRows(next); setFresh('');
    return next;
  };
  const done = async () => {
    const all = add();
    const changed = all.filter(r => r.on !== r.was);
    if (!changed.length) { close(); return; }
    setBusy(true);
    try {
      for (const r of changed) {
        const l = S.lists.get(r.id) || { id: r.id, name: r.name, note: '', items: [], token: null };
        await saveList({ ...l, items: r.on ? [{ kind, owner, id, at: Date.now() }, ...l.items] : l.items.filter(i => !sameItem(i, kind, owner, id)) });
        r.was = r.on;
      }
      close();
      const added = changed.filter(r => r.on), out = changed.filter(r => !r.on);
      toast(added.length ? `Saved in ${added.map(r => r.name).join(', ')}.` : `Taken out of ${out.map(r => r.name).join(', ')}.`);
    } catch (er) { setBusy(false); setStatus(er && er.status === 409 ? 'It didn’t save: you may have 100 lists already, or a list changed meanwhile. Try again.' : 'Couldn’t save it. Try again.'); }
  };
  return (
    <KoboDialog title="Save to a list" onClose={close} width={480} area="save" primary={<Button variant="contained" onClick={done} disabled={busy}>Done</Button>}>
      <Typography color="text.secondary">{nameFor(kind, owner, id)}</Typography>
      {rows.length ? (
        <FormGroup>
          {rows.map((r, i) => <FormControlLabel key={r.id} control={<Checkbox checked={r.on} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} />} label={r.name} />)}
        </FormGroup>
      ) : <Typography color="text.secondary">No lists yet. Name your first one below.</Typography>}
      <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-end' }}>
        <TextField label="A new list" placeholder="Bedroom ideas" value={fresh} onChange={(e) => setFresh(e.target.value)} fullWidth
          slotProps={{ htmlInput: { maxLength: 60, enterKeyHint: 'done' } }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <Button variant="outlined" onClick={() => add()} sx={{ flexShrink: 0, mb: 0.5 }}>Add</Button>
      </Stack>
      {status && <Typography role="status" color="error" variant="body2">{status}</Typography>}
    </KoboDialog>
  );
}

/* ---------- Rating ---------- */
/* Your stars for someone else's project (a radio group: the arrow keys move, Enter or Space rates), or, on your own, what others
   gave it. */
function RateBox({ type, owner, id }) {
  useKobo();
  if (!ratingsOn()) return null;
  const key = `${type}|${owner}|${id}`, rt = ratingOf(type, owner, id), mine = S.myRatings.get(key) || 0;
  const avg = rt.count ? `${starsText(rt)} from ${plural(rt.count, 'rating')}` : 'No ratings yet';
  if (owner === S.uid) return <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', color: K.star }}><StarIcon size={16} fill="currentColor" strokeWidth={0} /><Typography variant="body2" color="text.secondary">{avg}</Typography></Stack>;
  return (
    <Stack spacing={1}>
      <Rating value={mine} onChange={(e, v) => rateProject(type, owner, id, v === null ? mine : v)} size="large" aria-label="Your rating"
        icon={<StarIcon size={26} fill="currentColor" strokeWidth={0} />} emptyIcon={<StarIcon size={26} />} sx={{ color: K.star }} />
      <Typography variant="body2" color="text.secondary">{!S.uid ? 'Sign in to rate it' : mine ? 'Your rating: tap it again to take it back' : 'Rate it'} · {avg}</Typography>
    </Stack>
  );
}

/* ---------- Cards ---------- */
/* Opening a project from its card: a piece's page, or a published home in the studio, looking. */
function openProject(x) {
  trackSelect(gaScreen(), gaProject(x));                // which list it was picked from: Explore, an author's page, Saved
  if (x.type === 'piece') go(`piece=${x.owner}/${x.id}`);
  else openViewer(x.owner, x.id);
}
/* The picture at the top of a card: the cover, else a plan or an icon. Clicking it does what the title does (for the mouse only:
   the title is the one in the tab order). */
function CardPic({ cover, children, onClick, href, ga }) {
  const [failed, setFailed] = useState(false);
  return (
    <CardActionArea onClick={onClick} href={href} tabIndex={-1} aria-hidden="true" data-ga={ga}
      sx={{ aspectRatio: '16 / 10', bgcolor: 'grey.50', display: 'grid', placeItems: 'center', color: 'text.secondary', overflow: 'hidden', borderBottom: 1, borderColor: 'divider' }}>
      {cover && !failed ? <Box component="img" src={assetSrc(cover)} alt="" loading="lazy" onError={() => setFailed(true)} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        : <Box sx={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', p: 3 }}>{children}</Box>}
    </CardActionArea>
  );
}
function CardTitle({ children, onClick, href, ga }) {
  return (
    <Link component={href ? 'a' : 'button'} href={href} onClick={onClick} underline="hover" color="text.primary" data-ga={ga}
      sx={{ display: 'block', textAlign: 'left', font: 'inherit', fontSize: 16, fontWeight: 700, lineHeight: 1.3, border: 0, p: 0, bgcolor: 'transparent', cursor: 'pointer',
        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', width: '100%' }}>{children}</Link>
  );
}
const MetaRow = ({ children, sx }) => <Stack direction="row" sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 3, rowGap: 1, color: 'text.secondary', fontSize: 13.5, minWidth: 0, ...sx }}>{children}</Stack>;
/* A card of the gallery or the hero: a home or a room, a piece, or an ad. actions: buttons at its foot (Take out, in a list). */
function ProjectCard({ x, actions }) {
  if (x.type === 'ad') return <AdCard ad={x.ad} />;
  const r = x.r, open = () => openProject(x), piece = x.type === 'piece', ga = piece ? 'open-piece' : 'open-home';
  return (
    <Card component="article" sx={{ position: 'relative', display: 'flex', flexDirection: 'column' }}>
      <SaveButton kind={x.type} owner={x.owner} id={x.id} sx={{ position: 'absolute', top: 8, right: 8, zIndex: 1 }} />
      <CardPic cover={r.cover} onClick={open} ga={ga}>{piece ? <HammerIcon size={40} strokeWidth={1.5} /> : <PlanSvg h={r} />}</CardPic>
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, p: 4, '&:last-child': { pb: 4 }, flex: 1 }}>
        <CardTitle onClick={open} ga={ga}>{r.name}</CardTitle>
        <MetaRow sx={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
          <AuthorChip x={x} />
          <Num sx={{ flexShrink: 0 }}>{piece ? uDims(r.w, r.d, r.h) : homeText(r)}</Num>
        </MetaRow>
        {piece ? (
          <>
            {((ratingsOn() && x.rating.count) || (listsOn() && r.saves)) ? <MetaRow><Stars rating={x.rating} /><Saves n={r.saves} /></MetaRow> : null}
            {r.offers.length > 0 && <MetaRow><OfferPills offers={r.offers} /></MetaRow>}
          </>
        ) : (
          <MetaRow>
            <Stars rating={x.rating} /><Saves n={r.saves} />
            <span>{plural(r.items, 'piece')}</span>
            {r.total > 0 && <Num sx={{ color: 'text.primary', fontWeight: 600 }}>{euro(r.total)}</Num>}
            {r.shops.length > 0 && <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>From {r.shops.join(', ')}</Box>}
          </MetaRow>
        )}
        {actions && <Stack direction="row" spacing={2} sx={{ mt: 'auto', pt: 1 }}>{actions}</Stack>}
      </CardContent>
    </Card>
  );
}
/* An ad between the gallery's cards: marked Sponsored with its sponsor, opening its link in a new tab. */
function AdCard({ ad }) {
  return (
    <Card component="article" sx={{ display: 'flex', flexDirection: 'column' }}>
      <CardPic cover={ad.image} href={ad.url} ga="ad"><MegaphoneIcon size={40} strokeWidth={1.5} /></CardPic>
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, p: 4, '&:last-child': { pb: 4 } }}>
        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>Sponsored · {ad.sponsor}</Typography>
        <Link href={ad.url} target="_blank" rel="sponsored noopener" underline="hover" color="text.primary" data-ga="ad" sx={{ fontSize: 16, fontWeight: 700 }}>{ad.title} ↗</Link>
        {ad.text && <Typography variant="body2" color="text.secondary">{ad.text}</Typography>}
        {S.isAdmin && <Box><Button size="small" variant="outlined" onClick={() => exploreDialog('ads')} data-ga="explore-edit">Edit the ads</Button></Box>}
      </CardContent>
    </Card>
  );
}
/* The gallery grid: as many columns as fit, 280 px at least, one on phones. */
function CardGrid({ children, sx }) {
  return <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))', gap: 5, ...sx }}>{children}</Box>;
}
const Loading = ({ children = 'Loading…' }) => <Typography color="text.secondary" sx={{ py: 6 }}>{children}</Typography>;
