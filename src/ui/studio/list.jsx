/* =====================================================================
   The Shopping tab (In this room / In this home when only looking): the pieces in the home with their prices and shop links, then
   its flooring, wallpaper, paint and mouldings, as plans.js (shopping) works them out; the total; Add furniture (pickFurnitureDialog,
   and "Find what fits" for a space, spaces.jsx); and adding a product to a room (addProduct, placeInRoom from the Catalogue).
   Shop links carry Kobo's affiliate tracking, marked sponsored, with the disclosure under the list (buyLink, catalog.js).
   ===================================================================== */

/* ---------- The list ---------- */
const listSub = (...parts) => parts.filter(Boolean).join(' · ');
/* One row: a thumbnail (a picture, a colour or a drawing), a name and a line under it, then the price and the shop's link. */
function ListRow({ thumb, name, sub, cost, url, refId, extra }) {
  const onSite = cost === null && priceOnSite(refId, url);
  return (
    <ListItem disableGutters sx={{ gap: 3, alignItems: 'flex-start', py: 2.5, borderBottom: 1, borderColor: 'divider', '&:last-of-type': { borderBottom: 0 } }}>
      <Box aria-hidden="true" sx={{ width: 44, height: 44, borderRadius: 1.5, flexShrink: 0, bgcolor: 'grey.100', border: 1, borderColor: 'divider', display: 'grid', placeItems: 'center', overflow: 'hidden', backgroundSize: 'cover', backgroundPosition: 'center', ...thumb.sx }}>
        {thumb.node}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="subtitle1" component="p" sx={{ overflowWrap: 'anywhere' }}>{name}</Typography>
        {sub && <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{sub}</Typography>}
        {extra}
      </Box>
      <Stack sx={{ alignItems: 'flex-end', flexShrink: 0, gap: 0.5 }}>
        {cost !== null ? <Num sx={{ fontWeight: 600 }}>{euro(cost)}</Num>
          : onSite ? <Typography variant="caption" color="text.secondary">Price at the shop</Typography>
          : <Typography variant="caption" color="text.secondary">—</Typography>}
        {url && <CatShopLink p={{ url, ref: refId }} />}
      </Stack>
    </ListItem>
  );
}
function ListSection({ title, children }) {
  return (
    <Box component="section">
      <Typography variant="subtitle2" component="h3" color="text.secondary" sx={{ mb: 1 }}>{title}</Typography>
      <List disablePadding>{children}</List>
    </Box>
  );
}
const listPhoto = (src) => ({ sx: { backgroundImage: `url("${blobSrc(src)}")` } });
const listColour = (c) => ({ sx: { bgcolor: c } });
function ListPane() {
  useKobo();
  const h = studio.home, s = shopping(h), view = studio.mode === 'view';
  const lk = h.looks && (h.looks.find(l => l.id === h.look) || h.looks[0]);
  const rate = view && !studio.share && !studio.version && studio.owner;
  const disclosure = catDisclosure([...s.groups.map(g => g.p), ...s.floorRows.map(x => x.fl), ...s.paperRows.map(x => x.img), ...s.filmRows.map(x => x.film), ...s.paintRows.map(x => x.paint), ...s.mouldRows.map(x => x.m),
    ...s.workRows.filter(x => x.url).map(x => ({ url: x.url, ref: x.ref })),
    ...s.paintRows.map(x => x.paint.ref && paintStandIn(x.paint.ref)).filter(Boolean)]);
  return (
    <>
      {rate && <RateBox type="home" owner={studio.owner} id={studio.id} />}
      {lk && (
        <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="body2" color="text.secondary">For the look <b>{lk.name}</b>.</Typography>
          <Button size="small" variant="outlined" onClick={() => compareLooks()} data-ga="look-cmp">Compare looks</Button>
        </Stack>
      )}
      {view ? <Typography variant="body2" color="text.secondary">Everything in this {h.rooms.length > 1 ? 'home' : 'room'}, with the prices the shops listed when it was furnished. Tap a piece to see it.</Typography>
        : h.rooms.length > 1 && <Typography variant="body2" color="text.secondary">Everything in every room of this home.</Typography>}
      <ListSection title="Furniture">
        {s.groups.length ? s.groups.map(g => {
          const p = g.p;
          return <ListRow key={p.ref || p.name} thumb={p.photo ? { sx: { backgroundImage: `url("${assetSrc(p.photo)}")` } } : listColour(p.color)} name={p.name}
            sub={listSub(p.shop, g.n > 1 && `${g.n} ×`)} cost={p.price !== null ? p.price * g.n : null} url={p.url} refId={p.ref} />;
        }) : <Typography variant="body2" color="text.secondary">No furniture yet.</Typography>}
      </ListSection>
      {s.floorRows.length > 0 && (
        <ListSection title="Flooring">
          {s.floorRows.map(x => <ListRow key={x.fl.ref} thumb={x.fl.src ? listPhoto(x.fl.src) : listColour(x.fl.color)} name={listSub(x.fl.name, x.fl.shop)} sub={x.plan.text}
            cost={x.plan.cost} url={x.fl.url} refId={x.fl.ref} />)}
        </ListSection>
      )}
      {s.paperRows.length > 0 && (
        <ListSection title="Wallpaper">
          {s.paperRows.map(x => <ListRow key={x.img.ref} thumb={listPhoto(x.img.src)} name={listSub(x.img.name, x.img.shop)} sub={x.plan.text}
            cost={x.plan.cost} url={x.img.url} refId={x.img.ref} />)}
        </ListSection>
      )}
      {s.filmRows.length > 0 && (
        <ListSection title="Adhesive film">
          {s.filmRows.map(x => <ListRow key={x.film.ref} thumb={x.film.src ? listPhoto(x.film.src) : { sx: catSwatch(x.film.surface, x.film.color) }} name={listSub(x.film.name, x.film.shop)} sub={x.plan.text}
            cost={x.plan.cost} url={x.film.url} refId={x.film.ref} />)}
        </ListSection>
      )}
      {s.workRows.length > 0 && (
        <ListSection title="Work on the furniture">
          {s.workRows.map(x => <ListRow key={x.key} thumb={listColour(x.color || '#e6e1d8')} name={x.name} sub={x.sub} cost={x.cost} url={x.url} refId={x.ref} />)}
        </ListSection>
      )}
      {s.paintRows.length > 0 && (
        <ListSection title="Paint">
          {s.paintRows.map(x => <ListRow key={x.paint.ref || x.paint.name + x.paint.color} thumb={listColour(x.paint.color || '#ddd')}
            name={listSub(x.paint.name, x.paint.code, x.paint.shop)} sub={x.plan.text} cost={x.plan.cost} url={x.paint.url} refId={x.paint.ref}
            extra={x.paint.ref && paintStandIn(x.paint.ref) && <RalStandIn s={paintStandIn(x.paint.ref)} />} />)}
        </ListSection>
      )}
      {s.mouldRows.length > 0 && (
        <ListSection title="Mouldings">
          {s.mouldRows.map(x => <ListRow key={x.m.ref} thumb={{ sx: {}, node: <ProfileSvg m={x.m} color="#d8c3a0" /> }} name={listSub(x.m.name, x.m.shop)}
            sub={`${mm(x.m.face)} × ${mm(x.m.depth)} mm · ${x.plan.text}`} cost={x.plan.cost} url={x.m.url} refId={x.m.ref} />)}
        </ListSection>
      )}
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', pt: 3, borderTop: 1, borderColor: 'divider' }}>
        <Typography variant="subtitle1" component="span">Total</Typography>
        <Num sx={{ fontSize: 18, fontWeight: 700 }}>{euro(s.total)}</Num>
      </Stack>
      <Typography variant="body2" color="text.secondary">
        {s.missing ? `${s.missing} product${s.missing === 1 ? ' has' : 's have'} no price listed. ` : ''}Generic pieces from Kobo basics have no price.
        {s.onSite ? ` ${s.onSite} product${s.onSite === 1 ? ' shows its' : 's show their'} price only on the shop’s site, so the total leaves ${s.onSite === 1 ? 'it' : 'them'} out.` : ''}
        {s.paperRows.length ? ` Wallpaper includes ${uLen(0.1)} per strip to trim, rounded up to the pattern repeat.` : ''}
      </Typography>
      {disclosure && <Typography variant="caption" color="text.secondary">{disclosure}</Typography>}
      {studio.mode === 'edit' && studio.room && (
        <Box><Button variant="outlined" startIcon={<PlusIcon size={18} />} onClick={() => pickFurnitureDialog()} data-ga="add-furniture">Add furniture</Button></Box>
      )}
    </>
  );
}

/* ---------- Adding to a room ---------- */
function addProduct(ref, product = null) {
  if (!studio || studio.mode !== 'edit') return;
  const p = product || allProducts().find(x => x.ref === ref); if (!p) return;
  if (!studio.room) { toast('Pick a room first, then add furniture to it.'); return; }
  const r = studio.room, it = { id: newId('i'), x: 0, z: 0, rot: 0, p: cleanProduct(p) };
  track('add_to_room', { item_id: gaRef(p.ref), item_category: p.kind });
  ctx(r);
  const c = freeSpot(r, it); it.x = c.x; it.z = c.z;
  r.items.push(it);
  syncItems(); selectItem(it.id); changed(false);
}
/* The free spot nearest the middle of the room, so a new piece doesn't land inside another one. Rugs go anywhere. */
function freeSpot(r, it) {
  const f = (i) => (i.rot % 2 ? { w: i.p.d, d: i.p.w } : { w: i.p.w, d: i.p.d }), me = f(it);
  const rects = r.items.filter(o => o !== it && o.p.kind !== 'rug').map(o => { const g = f(o); return [o.x - g.w / 2, o.x + g.w / 2, o.z - g.d / 2, o.z + g.d / 2]; });
  if (it.p.kind === 'rug') return clampItem(r, it);
  if (hangsAt(it.p)) { const at = hangSpot(studio.home, r, it.p); if (at) it.rot = at.rot; return at || clampItem(r, it); }      // on a wall, at its height
  let best = null;
  for (let x = -r.w / 2 + me.w / 2; x <= r.w / 2 - me.w / 2 + 1e-6; x += 0.05) for (let z = -r.l / 2 + me.d / 2; z <= r.l / 2 - me.d / 2 + 1e-6; z += 0.05) {
    if (rects.some(([a, b, c, d]) => x - me.w / 2 < b - 0.01 && x + me.w / 2 > a + 0.01 && z - me.d / 2 < d - 0.01 && z + me.d / 2 > c + 0.01)) continue;
    const dd = x * x + z * z; if (!best || dd < best.d) best = { x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, d: dd };
  }
  return best || clampItem(r, it);
}
/* The Catalogue's Place in a room, after a home is picked or a new one made: open it in the studio and put the product in. A home
   of several rooms (a new two-bedroom flat too) asks which room first. */
function placeInRoom(homeId, product) {
  const h = S.drafts.get(homeId); if (!h) { toast('That home isn’t here any more.'); return; }
  if (h.rooms.length === 1) { openEditor(homeId, h.rooms[0].id); addProduct(product.ref, product); return; }
  showDialog(({ close }) => <ListRoomDialog home={h} product={product} close={close} onPick={(rid) => { close(); openEditor(homeId, rid); addProduct(product.ref, product); }} />);
}
function ListRoomDialog({ home, product, close, onPick }) {
  return (
    <KoboDialog title="Place in which room?" onClose={close} width={480} area="place-room">
      <Typography color="text.secondary">{product.name}</Typography>
      <List disablePadding sx={{ border: 1, borderColor: 'divider', borderRadius: 2.5, overflow: 'hidden' }}>
        {home.rooms.map((r, i) => (
          <ListItemButton key={r.id} divider={i < home.rooms.length - 1} onClick={() => onPick(r.id)} data-ga="place-room">
            <ListItemText primary={r.name} slotProps={{ primary: { sx: { fontWeight: 600 } } }} />
            <Num sx={{ color: 'text.secondary', ml: 3 }}>{sizeText(r)}</Num>
          </ListItemButton>
        ))}
      </List>
    </KoboDialog>
  );
}

/* ---------- Add furniture, and "Find what fits" for a space (opts.space: its item's id) ----------
   Both filter by category (the chips), colour, price and shop. For a space: only what fits in it, turned either way, the ones that
   fill it most first, and "Put it here" puts one in its place. */
const PICKF_PAGE = 48;
function pickFurnitureDialog(opts = {}) {
  showDialog(({ close }) => <PickFurnitureDialog opts={opts} close={close} />);
}
function PickFurnitureDialog({ opts, close }) {
  const space = useMemo(() => { const sp = opts.space ? findItem(opts.space) : null; return sp && sp.it.p.kind === SPACE_KIND ? sp.it.p : null; }, []);
  const [sel, setSel] = useState({ group: 'all', kind: 'all' }), [q, setQ] = useState(''), [filt, setFilt] = useState({ colour: 'all', price: 0, shop: '' }), [limit, setLimit] = useState(PICKF_PAGE);
  const placed = useMemo(() => GROUPS.filter(([, , ks]) => ks.every(k => KINDS[k])), []);       // what goes in a room: furniture, lights, decoration
  const pool = useMemo(() => allProducts().filter(p => placeable(p) && (!space || fitsIn(p, space))), [space]);
  const filtered = useMemo(() => pool.filter(p => inGroup(p, sel) && furnMatch(p, filt)), [pool, sel, filt]);
  const found = useSearch(filtered, q);
  // for a space: what the words found, then what's only near their meaning, each by how much of the space it fills
  const list = useMemo(() => {
    if (!space) return found.list;
    const said = new Set(found.words);
    return [...found.list].sort((a, b) => (said.has(b) - said.has(a)) || spaceUse(b, space) - spaceUse(a, space));
  }, [found, space]);
  const { families, shops } = useMemo(() => furnOptions(pool), [pool]);
  const shown = useMemo(() => list.slice(0, limit), [list, limit]), disclosure = useMemo(() => catDisclosure(shown), [shown]);
  const g = placed.find(([id]) => id === sel.group);
  const pick = (patch) => { setSel(s => ({ ...s, ...patch })); setLimit(PICKF_PAGE); };
  const setF = (patch) => { setFilt(f => ({ ...f, ...patch })); setLimit(PICKF_PAGE); };
  // for a space: one of Kobo's cabinets drawn to fit it (Describe it with the space as its limit), first when nothing does
  const make = space && designOn() && (
    <Stack direction="row" spacing={3} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <Button variant="outlined" startIcon={<MessageSquareTextIcon size={18} />} onClick={() => describeDialog(null, close, opts.space)} data-ga="make-to-fit">Make one to fit</Button>
      <Typography variant="body2" color="text.secondary">Describe it, and Kobo draws one of its cabinets inside this space.</Typography>
    </Stack>
  );
  const top = (
    <Stack spacing={3}>
      {!pool.length && make}
      <TextField type="search" value={q} onChange={(e) => { setQ(e.target.value); setLimit(PICKF_PAGE); }} placeholder="Search products or shops" fullWidth
        slotProps={{ htmlInput: { 'aria-label': 'Search products or shops', 'data-ga': 'pick-q' }, input: { startAdornment: <InputAdornment position="start"><SearchIcon size={18} /></InputAdornment> } }} />
      {!space && designOn() && (
        <Stack direction="row" spacing={3} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Button variant="outlined" startIcon={<MessageSquareTextIcon size={18} />} onClick={() => describeDialog(null, close)} data-ga="describe">Describe a piece to make</Button>
          <Typography variant="body2" color="text.secondary">Drawers, shelves and holes, cut from boards to your sizes.</Typography>
        </Stack>
      )}
      {pool.length > 0 && make}
      <Box role="group" aria-label="Show" sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
        <CatChip label="Everything" icon={<LayoutGridIcon size={16} />} on={sel.group === 'all'} onClick={() => pick({ group: 'all', kind: 'all' })} data-ga="pk-group" />
        {placed.map(([id, name, , ic]) => {
          const Ic = CAT_GROUP_ICONS[ic] || LayoutGridIcon;
          return <CatChip key={id} label={name} icon={<Ic size={16} />} on={sel.group === id} onClick={() => pick({ group: id, kind: 'all' })} data-ga="pk-group" />;
        })}
      </Box>
      {g && g[2].length > 1 && (
        <Box role="group" aria-label={g[1]} sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
          <CatChip label={'All ' + g[1].toLowerCase()} on={sel.kind === 'all'} onClick={() => pick({ kind: 'all' })} data-ga="pk-kind" />
          {g[2].map(k => <CatChip key={k} label={kindName(k)} on={sel.kind === k} onClick={() => pick({ kind: k })} data-ga="pk-kind" />)}
        </Box>
      )}
      <Box role="group" aria-label="Filters" sx={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
        <CatSelect label="Colour" k="colour" value={filt.colour} onChange={(e) => setF({ colour: e.target.value })}>
          <MenuItem value="all">Any colour</MenuItem>
          {families.map(([k, n]) => <MenuItem key={k} value={k}>{n}</MenuItem>)}
        </CatSelect>
        <CatSelect label="Price" k="price" value={filt.price} onChange={(e) => setF({ price: +e.target.value || 0 })} width={150}>
          <MenuItem value={0}>Any price</MenuItem>
          {PRICE_STEPS.map(v => <MenuItem key={v} value={v}>Up to {CAT_EURO(v)}</MenuItem>)}
        </CatSelect>
        {shops.length > 1 && (
          <CatSelect label="Shop" k="shop" value={shops.includes(filt.shop) ? filt.shop : ''} onChange={(e) => setF({ shop: e.target.value })}>
            <MenuItem value="">Any shop</MenuItem>
            {shops.map(s => <MenuItem key={s} value={s}>{s}</MenuItem>)}
          </CatSelect>
        )}
      </Box>
      {space && <Typography variant="body2" color="text.secondary" role="status">{list.length} of {pool.length} that fit{list.length === 1 ? 's' : ''}, turned either way, the ones that fill it most first.</Typography>}
    </Stack>
  );
  return (
    <KoboDialog title={space ? `What fits in ${uDims(space.w, space.d, space.h)}` : 'Add furniture'} onClose={close} full area="pick-furniture" top={top}>
      {list.length ? (
        <>
          <CardGrid sx={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(200px, 100%), 1fr))', gap: 4 }}>
            {shown.map(p => (
              <Card key={p.ref} component="article" sx={{ display: 'flex', flexDirection: 'column' }}>
                <CatPic p={p} />
                <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, p: 3, '&:last-child': { pb: 3 }, flex: 1 }}>
                  <Typography variant="subtitle1" component="h3" sx={{ overflowWrap: 'anywhere' }}>{p.name}</Typography>
                  <MetaRow><span>{shopName(p)}</span></MetaRow>
                  <MetaRow sx={{ justifyContent: 'space-between' }}><Num>{catDims(p)}</Num><CatPrice p={p} /></MetaRow>
                  <Box sx={{ mt: 'auto', pt: 1 }}>
                    {space
                      ? <Button size="small" variant="contained" onClick={() => { close(); spacePut(p.ref, opts.space); }} data-ga="put">Put it here</Button>
                      : <Button size="small" variant="contained" onClick={() => { addProduct(p.ref); toast('Added to the room. Drag it into place.'); }} data-ga="add">Add</Button>}
                  </Box>
                </CardContent>
              </Card>
            ))}
          </CardGrid>
          {list.length > shown.length && (
            <Stack direction="row" spacing={3} sx={{ alignItems: 'center', justifyContent: 'center' }}>
              <Button variant="outlined" onClick={() => setLimit(shown.length + PICKF_PAGE)} data-ga="pick-more">Show more</Button>
              <Typography variant="body2" color="text.secondary">{(list.length - shown.length).toLocaleString()} more</Typography>
            </Stack>
          )}
          {disclosure && <Typography variant="caption" color="text.secondary">{disclosure}</Typography>}
        </>
      ) : (
        <Typography color="text.secondary">{space ? (pool.length ? 'Nothing that fits matches these filters.' : `Nothing in the catalogue fits in this space. ${designOn() ? 'Make one to fit, make the space bigger,' : 'Make it bigger,'} or try Fill the gap.`) : 'No products match.'}</Typography>
      )}
    </KoboDialog>
  );
}
