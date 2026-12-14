/* =====================================================================
   Picking a material: flooring, paint, wallpaper, moulding (and boards, from How it's made).
   pickMaterial(o) opens the picker over the studio: search, filters, "In this home" first, then everything; a tap chooses one and
   the dialog closes. pickField(...) is the field in a panel that shows the chosen one and opens it.
   o: { kind, title, cur: the chosen ref, list: the products (default: all of that kind), none: [label, note] for "not from a shop",
        upload(file): offers a card to upload your own, onPick(product, or null for none) }
   ===================================================================== */
const PICK_PAGE = 48;
/* What tells one material's products apart, for the dialog's one row of filters (shown when there are two kinds or more). */
const PICK_FACETS = {
  flooring: (p) => [p.flooring.surface, FLOOR_SURFACES[p.flooring.surface]],
  paint: (p) => { const k = paintFam(p); return [k, k === 'any' ? 'Any colour, mixed in the shop' : FAMILY_NAME[k]]; },
  wallpaper: (p) => (p.mine ? ['mine', 'Your images'] : p.wallpaper.mural ? ['mural', 'Murals'] : ['roll', 'By the roll']),
  moulding: (p) => [p.moulding.shape, MOULD_SHAPES[p.moulding.shape]],
  board: (p) => [p.board.material, BOARD_MATERIALS[p.board.material]],
  fabric: (p) => [p.fabric.surface, FABRIC_SURFACES[p.fabric.surface]],
  film: (p) => [p.film.surface, FILM_SURFACES[p.film.surface]],
};
/* The order a material's filter chips come in, where it matters. */
const PICK_FACET_ORDER = { paint: [...PAINT_FAMILIES.map(([k]) => k), 'any'] };
const PICK_PLURAL = { wallpaper: 'wallpapers', paint: 'paints', moulding: 'mouldings', flooring: 'floors', board: 'boards', fabric: 'fabrics', film: 'films' };

/* ---------- Choices that aren't a shop's ---------- */
/* The floors Kobo draws, and the wallpaper images you uploaded, sit in the same pickers as the shops' products. */
const pickFloorPics = new Map();
function pickFloorPic(k) {                    // a small picture of a built-in floor, cut from the texture the 3D uses
  if (!pickFloorPics.has(k)) {
    const c = document.createElement('canvas'); c.width = c.height = 192;
    c.getContext('2d').drawImage(floorTexture(k).image, 0, 0, 1024, 1024, 0, 0, 192, 192);
    pickFloorPics.set(k, c.toDataURL('image/jpeg', 0.82));
  }
  return pickFloorPics.get(k);
}
const pickKoboFloors = () => Object.entries(FLOORS).map(([k, [name]]) => ({ ref: 'kobo:floor:' + k, kind: 'flooring', kobo: k, name, shop: 'Kobo basics', color: '#c8b49a', price: null, url: null,
  flooring: { pic: pickFloorPic(k), surface: k === 'tile' ? 'tile' : k === 'carpet' ? 'carpet' : 'wood' } }));

/* ---------- What this home uses ---------- */
/* The refs a home uses of one material, room by room, for the pickers' "In this home". */
function pickUsedRefs(h, kind) {
  const out = [], finish = (f) => {
    if (kind === 'paint') out.push(f.type === 'image' ? f.base && f.base.ref : (f.type === 'paint' || f.type === 'panel') && f.paint && f.paint.ref);
    if (kind === 'wallpaper' && f.type === 'image' && f.img) out.push(f.img.ref || 'mine:' + f.img.src);
    if (kind === 'film' && f.type === 'film' && f.film) out.push(f.film.ref);
  };
  for (const r of h.rooms) {
    if (kind === 'flooring') out.push(r.flooring ? r.flooring.ref : 'kobo:floor:' + r.floor);
    for (const wid of WALL_IDS) {
      const cfg = r.walls[wid], split = cfg.layout === 'split';
      finish(cfg.lo.f); if (split) finish(cfg.hi.f);
      if (split && cfg.rail && kind === 'paint' && cfg.trimPaint) out.push(cfg.trimPaint.ref);
      if (split && cfg.rail && kind === 'moulding' && cfg.railStyle === 'straight' && cfg.railM) out.push(cfg.railM.ref);
    }
    for (const fr of r.frames) {
      if (kind === 'moulding' && frameMould(fr)) out.push(fr.moulding.ref);
      if (kind === 'paint' && fr.style !== 'soft' && fr.paint) out.push(fr.paint.ref);
      if (fr.style !== 'soft' && fr.inner) finish(fr.inner);
    }
    if (kind === 'board') for (const it of r.items) if (it.p.make) out.push(it.p.make.main, it.p.make.back);
  }
  return out.filter(Boolean);
}
/* First what was picked for the home lately, newest first (home.recent, kept by pickNoteUsed), then the rest of what it uses. Only
   products in the picker's own list, at most eight. */
function pickRecent(kind, all) {
  const h = studio && studio.home; if (!h) return [];
  const byRef = new Map(all.map(p => [p.ref, p]));
  return [...new Set([...(h.recent || []), ...pickUsedRefs(h, kind)])].map(ref => byRef.get(ref)).filter(Boolean).slice(0, 8);
}
/* A material picked for the person's own home goes to the front of its recent list; the change that follows the pick saves it. */
function pickNoteUsed(ref) {
  const h = studio && studio.mode === 'edit' && studio.home;
  if (h && ref) h.recent = cleanRecent([ref, ...(h.recent || [])]);
}

/* ---------- Small helpers for the lines under a chosen material ---------- */
const pickSub = (...parts) => parts.filter(Boolean).join(' · ');
const pickEach = (price, per) => (price !== null && price !== undefined ? `${euro(price)} ${per}` : '');
const pickIn = (n, what) => `${n} ${what} in the shops`;
/* A thumb's look, as sx: a colour, or a picture (a blob or an asset address). */
const pickBg = (color) => ({ backgroundColor: color });
const pickImg = (src) => ({ backgroundImage: `url("${src}")`, backgroundSize: 'cover', backgroundPosition: 'center' });

/* ---------- The field in a panel ---------- */
/* The chosen material as one field (its picture, name, shop and price) that opens the picker.
   cur: { thumb: sx of the thumb (pickBg, pickImg), node: shown inside it, name, sub } (names are untrusted: React text), or null and
   then empty: [line, small line]. */
function PickField({ label, onClick, cur, empty, ga }) {
  const thumb = cur && cur.thumb || {};
  return (
    <Stack spacing={1}>
      {label && <Typography variant="caption" sx={{ fontWeight: 600, color: 'text.secondary' }}>{label}</Typography>}
      <ButtonBase onClick={onClick} aria-haspopup="dialog" data-ga={ga}
        sx={{ display: 'flex', width: '100%', justifyContent: 'flex-start', gap: 3, p: 2, textAlign: 'left', border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'background.paper', '&:hover': { bgcolor: 'grey.100' } }}>
        <Box aria-hidden="true" sx={{ width: 44, height: 44, borderRadius: '6px', flexShrink: 0, border: 1, borderColor: 'divider', display: 'grid', placeItems: 'center', overflow: 'hidden', bgcolor: 'grey.100', ...thumb }}>{cur && cur.node}</Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography noWrap sx={{ fontWeight: 700 }}>{cur ? cur.name : empty && empty[0]}</Typography>
          <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block' }}>{cur ? cur.sub : empty && empty[1]}</Typography>
        </Box>
        <ChevronRightIcon size={18} />
      </ButtonBase>
    </Stack>
  );
}
const pickField = (label, onClick, cur, empty, ga) => <PickField label={label} onClick={onClick} cur={cur} empty={empty} ga={ga} />;

/* ---------- The dialog ---------- */
function pickMaterial(o) { showDialog(({ close }) => <PickMaterialDialog o={o} close={close} />); }

function PickMaterialDialog({ o, close }) {
  const all = useMemo(() => (o.list || allProducts().filter(p => p.kind === o.kind)).filter(p => p[o.kind]), [o]);
  const facetOf = PICK_FACETS[o.kind];
  const facets = useMemo(() => {
    const order = PICK_FACET_ORDER[o.kind];
    return [...new Map(all.map(facetOf))].sort((a, b) => (order ? order.indexOf(a[0]) - order.indexOf(b[0]) : 0));
  }, [all]);
  const here = useMemo(() => pickRecent(o.kind, all), [all]);
  const fromShops = all.some(p => p.ref.startsWith('shop:'));
  const wood = o.kind === 'moulding' && window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  const [facet, setFacet] = useState('all'), [q, setQ] = useState(''), [limit, setLimit] = useState(PICK_PAGE), fileRef = useRef(null);
  const query = searchText(q.trim());
  // by meaning too only for paint, the one list too long to scroll (every brand's chart); the others hold a few dozen
  const inFacet = useMemo(() => all.filter(p => facet === 'all' || facetOf(p)[0] === facet), [all, facet]);
  const found = useSearch(inFacet, q, { meaning: o.kind === 'paint' }).list;
  const list = found.slice(0, limit), recent = facet === 'all' && !query ? here : [];
  const pick = (p) => { close(); if (p) pickNoteUsed(p.ref); o.onPick(p); };
  const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 3 };
  const wide = { gridColumn: '1 / -1' };
  const top = (
    <Stack spacing={3}>
      <TextField type="search" size="small" placeholder={`Search by name or shop${o.kind === 'paint' ? ', or a colour code' : ''}`} value={q} onChange={(e) => { setQ(e.target.value); setLimit(PICK_PAGE); }}
        slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon size={18} /></InputAdornment> }, htmlInput: { 'aria-label': `Search ${o.title.toLowerCase()}`, 'data-ga': 'pick-search' } }} />
      {facets.length > 1 && (
        <Box role="group" aria-label="Filter" sx={{ display: 'flex', gap: 2, flexWrap: { xs: 'nowrap', sm: 'wrap' }, overflowX: { xs: 'auto', sm: 'visible' }, scrollbarWidth: 'none', '&::-webkit-scrollbar': { display: 'none' } }}>
          {[['all', 'All'], ...facets].map(([k, n]) => (
            <Chip key={k} label={n} clickable onClick={() => { setFacet(k); setLimit(PICK_PAGE); }} color={facet === k ? 'primary' : 'default'} variant={facet === k ? 'filled' : 'outlined'}
              aria-pressed={facet === k} data-ga="pick-facet" icon={o.kind === 'paint' && k !== 'all' ? <PickDot k={k} /> : undefined} sx={{ flexShrink: 0 }} />
          ))}
        </Box>
      )}
    </Stack>
  );
  return (
    <KoboDialog full title={o.title} onClose={close} area="picker" top={top}>
      <Box sx={grid}>
        {recent.length > 0 && <Typography variant="subtitle2" color="text.secondary" sx={wide}>In this home</Typography>}
        {recent.map(p => <PickCard key={'r:' + p.ref} p={p} on={p.ref === o.cur} wood={wood} onPick={() => pick(p)} />)}
        {recent.length > 0 && <Typography variant="subtitle2" color="text.secondary" sx={wide}>All {PICK_PLURAL[o.kind] || 'of them'}</Typography>}
        {o.upload && (facet === 'all' || facet === 'mine') && !query && (
          <>
            <PickExtra on={false} symbol={<PlusIcon size={36} strokeWidth={1.5} />} label="Upload a photo of a sample" note="One repeat, cut so it tiles, or a whole mural" onClick={() => fileRef.current && fileRef.current.click()} ga="pick-upload" />
            <input ref={fileRef} type="file" accept="image/*" hidden aria-label="Upload a photo of a sample"
              onChange={(e) => { const file = e.target.files && e.target.files[0]; if (file) { close(); o.upload(file); } }} />
          </>
        )}
        {o.none && facet === 'all' && !query && <PickExtra on={!o.cur} symbol={<MinusIcon size={36} strokeWidth={1.5} />} label={o.none[0]} note={o.none[1]} onClick={() => pick(null)} ga="pick-none" />}
        {list.map(p => <PickCard key={p.ref} p={p} on={p.ref === o.cur} wood={wood} onPick={() => pick(p)} />)}
        {found.length > list.length && (
          <Box sx={{ ...wide, display: 'flex', alignItems: 'center', gap: 3 }}>
            <Button variant="outlined" onClick={() => setLimit(l => l + PICK_PAGE)} data-ga="pick-more">Show more</Button>
            <Typography variant="body2" color="text.secondary">{(found.length - list.length).toLocaleString()} more</Typography>
          </Box>
        )}
        {!found.length && (facet !== 'all' || query) && <Typography variant="body2" color="text.secondary" sx={wide}>Nothing matches. Try another word or filter.</Typography>}
        {!fromShops && facet === 'all' && !query && <Typography variant="body2" color="text.secondary" sx={wide}>No shop has listed {MATERIALS[o.kind].toLowerCase()} yet. Shops can list theirs under For shops.</Typography>}
      </Box>
    </KoboDialog>
  );
}
/* A colour family's dot, in the chips of the paint picker. */
const PickDot = ({ k }) => <Box component="span" aria-hidden="true" sx={{ width: 12, height: 12, borderRadius: '50%', ml: '8px !important', flexShrink: 0, border: 1, borderColor: 'divider',
  background: FAMILY_DOTS[k] || 'linear-gradient(90deg,#ece6d8,#c9d6cf,#e3b9a8,#b4c3d3)' }} />;
const pickChosen = <Chip size="small" color="primary" icon={<CheckIcon size={14} />} label="Chosen" sx={{ position: 'absolute', left: 10, top: 10, zIndex: 1 }} />;
const pickCardSx = (on) => ({ display: 'flex', flexDirection: 'column', height: '100%', ...(on ? { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: -1 } : {}) });

/* One product as a card: its picture (a moulding's measured drawing, and with a mouse on it, the strip in wood as the 3D draws it),
   name, shop, size and price. */
function PickCard({ p, on, wood, onPick }) {
  const m = p.kind === 'moulding' && p.moulding;
  const [url, setUrl] = useState(null), [over, setOver] = useState(false);
  useEffect(() => {
    if (!wood || !m) return;
    let gone = false;
    productPreview(p, '3q').then(u => { if (!gone) setUrl(u); }).catch(() => {});
    return () => { gone = true; };
  }, [p, wood, m]);
  return (
    <Card sx={pickCardSx(on)}>
      <CardActionArea onClick={onPick} aria-pressed={on} data-ga="pick" onPointerEnter={(e) => { if (e.pointerType === 'mouse') setOver(true); }} onPointerLeave={() => setOver(false)}
        sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start' }}>
        <Box sx={{ position: 'relative', aspectRatio: '16 / 10', bgcolor: 'grey.50', display: 'grid', placeItems: 'center', color: 'text.secondary', overflow: 'hidden', borderBottom: 1, borderColor: 'divider' }}>
          {m ? <Box sx={{ position: 'absolute', inset: 0 }}><ProfileTech m={m} /></Box> : <CatArt p={p} />}
          {m && over && url && <Box component="img" alt="" src={url} sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', bgcolor: 'grey.50' }} />}
          {on && pickChosen}
        </Box>
        <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 1, flex: 1 }}>
          <Typography sx={{ fontWeight: 700, lineHeight: 1.3, overflowWrap: 'anywhere' }}>{p.name}</Typography>
          <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{shopName(p)}</Typography>
          <Stack spacing={0.5} sx={{ mt: 'auto', pt: 1 }}>
            <Typography variant="caption" color="text.secondary"><Num>{catDims(p)}</Num></Typography>
            <CatPrice p={p} />
          </Stack>
        </Box>
      </CardActionArea>
    </Card>
  );
}
/* A card that isn't a product: upload your own, or "not from a shop". */
function PickExtra({ on, symbol, label, note, onClick, ga }) {
  return (
    <Card sx={pickCardSx(on)}>
      <CardActionArea onClick={onClick} aria-pressed={on} data-ga={ga} sx={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start' }}>
        <Box sx={{ position: 'relative', aspectRatio: '16 / 10', bgcolor: 'grey.50', display: 'grid', placeItems: 'center', color: 'text.secondary', borderBottom: 1, borderColor: 'divider' }}>
          {symbol}{on && pickChosen}
        </Box>
        <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Typography sx={{ fontWeight: 700, lineHeight: 1.3 }}>{label}</Typography>
          <Typography variant="caption" color="text.secondary">{note}</Typography>
        </Box>
      </CardActionArea>
    </Card>
  );
}
