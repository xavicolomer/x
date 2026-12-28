/* =====================================================================
   The panel of what's selected (a piece of furniture, a space) or of the tool that's on (Measure, Paint). studio.jsx draws it in a
   floating panel at the right on wide screens and in the sheet on phones, whenever propsShown() is true.
   A piece: its name, what it costs and where it's from, its size and colour, a lamp's light, lock, rotate, duplicate, remove, How it's
   made and Publish as a project. Measure: two faces and the distance between them. Paint: the surfaces tapped, the coats, the
   coverage and the tin, and how many tins that makes. A selected space is SpaceProps (spaces.jsx).
   Controls follow UI_CONTROLS.md: a switch for the lock, chips for the colour and the lamp's light, fields for the size, one filled
   button (How it's made), the rest outlined; × closes the panel.
   ===================================================================== */
const propsShown = () => !!studio && (tool === 'measure' || tool === 'paint' || !!(selId && findItem(selId)));

function StudioProps() {
  useKobo();
  if (!studio) return null;
  if (tool === 'measure' || tool === 'paint') return tool === 'measure' ? <PropsMeasure /> : <PropsPaint />;
  const f = selId && findItem(selId); if (!f) return null;
  if (f.it.p.kind === SPACE_KIND) return (               // a space: its own panel (spaces.jsx) under the same header as a piece's
    <>
      <PropsHead title={f.it.p.name || 'Space to fill'} closeLabel="Close" onClose={() => selectItem(null)} ga="pr:close" />
      <Box sx={propsBody}><SpaceProps it={f.it} edit={studio.mode === 'edit'} /></Box>
    </>
  );
  return <PropsPiece key={f.it.id} it={f.it} room={f.r} />;
}

/* ---------- Parts of the panel ---------- */
/* The header: a name, an × and, under them, whatever the panel leads with. */
function PropsHead({ title, closeLabel, onClose, ga, children }) {
  return (
    <Stack spacing={3} sx={{ px: 5, pt: 4, pb: 3 }}>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
        <Typography variant="h3" component="h2" sx={{ overflowWrap: 'anywhere', pt: 1 }}>{title}</Typography>
        <IconButton size="small" aria-label={closeLabel} onClick={onClose} data-ga={ga} sx={{ color: 'text.secondary', mr: -1 }}><XIcon size={20} /></IconButton>
      </Stack>
      {children}
    </Stack>
  );
}
const propsBody = { px: 5, pb: 5 };
function PropsSection({ title, children }) {
  return (
    <Stack spacing={2}>
      <Typography variant="subtitle2" color="text.secondary">{title}</Typography>
      {children}
    </Stack>
  );
}
/* A name and its value, as a row of a list. The value is text from storage: React text only. */
function PropsRow({ label, children }) {
  return (
    <Stack direction="row" spacing={3} sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
      <Typography variant="body2" color="text.secondary" sx={{ flexShrink: 0 }}>{label}</Typography>
      <Typography variant="body2" sx={{ textAlign: 'right', overflowWrap: 'anywhere', fontWeight: 600 }}>{children}</Typography>
    </Stack>
  );
}
/* A link to the shop, with Kobo's affiliate tracking and, when it earns a commission, its disclosure (buyLink, catalog.js). */
function PropsShopLink({ p }) {
  if (!p.url) return null;
  const { href, sponsored, disclosure } = buyLink(p.url, p.ref);
  return (
    <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
      <Button component="a" size="small" variant="outlined" href={href} target="_blank" rel={sponsored ? 'sponsored noopener' : 'noopener'} data-ga="shop-link">See it in the shop ↗</Button>
      {sponsored && <Typography variant="caption" color="text.secondary">{disclosure || 'Some shop links earn Kobo a commission, at no extra cost to you.'}</Typography>}
    </Stack>
  );
}
/* A number field that takes what's typed when you leave it (or press Enter), so a half-typed number never changes anything. */
function PropsNum({ label, value, onCommit, min, max, step, unit, ga }) {
  const [v, setV] = useState(String(value)), [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setV(String(value)); }, [value, focused]);
  return (
    <TextField label={label} type="number" value={v} onChange={(e) => setV(e.target.value)} onFocus={() => setFocused(true)}
      onBlur={() => { setFocused(false); onCommit(v); }} onKeyDown={(e) => { if (e.key === 'Enter') { onCommit(v); e.target.blur(); } }}
      slotProps={{ htmlInput: { min, max, step, inputMode: 'decimal', 'data-ga': ga }, input: unit ? { endAdornment: <InputAdornment position="end">{unit}</InputAdornment> } : undefined }} />
  );
}

/* ---------- A piece of furniture ---------- */
/* Each of these is also what a key does (R, Delete) and the panel's buttons call. They leave a locked piece alone. */
function propsRotate(it, room) {
  if (it.locked) return;
  ctx(room);
  it.rot = (it.rot + 1) % 4;
  const c = clampItem(room, it); it.x = c.x; it.z = c.z;
  placeItem(it); showSelection(); changed(false);
}
function propsDuplicate(it, room) {
  ctx(room);
  const c2 = JSON.parse(JSON.stringify(it)); delete c2.locked; delete c2.piece;
  c2.id = newId('i'); c2.x += 0.3; c2.z += 0.3;
  const c = clampItem(room, c2); c2.x = c.x; c2.z = c.z;
  room.items.push(c2); syncItems(); selectItem(c2.id); changed(false);
}
function propsRemove(it, room) {
  if (it.locked) return;
  room.items = room.items.filter(i => i !== it);
  syncItems(); selectItem(null); changed(false);
}
function propsSetSize(it, room, k, v) {
  if (it.locked || !(v >= 0.01 && v <= 8)) return;
  ctx(room);
  it.p[k] = v;
  const c = clampItem(room, it); it.x = c.x; it.z = c.z;
  buildItem(it); syncLamps(); showSelection(); changed(false);
}
/* How high a piece that hangs on the wall hangs: its underside above the floor. */
function propsSetUp(it, room, v) {
  if (it.locked || !hangsAt(it.p) || !(v >= 0 && v <= room.h - it.p.h + 1e-6)) return;
  it.p.make.spec.base.h = Math.round(v * 1000) / 1000;
  placeItem(it); syncLampPositions(); showSelection(); changed(false);
}
/* A placed product as another of its variants (catalog.js, withVariant): its name, price, link, colour and surface change, so the room
   draws it so and Shopping buys that article; where it stands and how it's turned stay, and so does its size (every variant is it). */
function propsSetVariant(it, room, product, id) {
  if (it.locked) return;
  const next = withVariant(product, id);
  if (!next) return;
  it.p = cleanProduct({ ...next, ref: it.p.ref, w: it.p.w, d: it.p.d, h: it.p.h, ...(it.p.make ? { make: it.p.make } : {}) });
  ctx(room); buildItem(it); syncLamps(); showSelection(); changed(false);
}
function propsSetColor(it, color) {
  if (it.locked) return;
  it.p.color = color;
  // a cabinet painted in How it's made: a colour picked here makes its paint any furniture paint in that colour
  const f = it.p.make && it.p.make.finish;
  if (f && f.layers.some(l => l.kind === 'paint')) it.p.make = cleanMake({ ...it.p.make, finish: { layers: f.layers.map(l => (l.kind === 'paint' ? { ...l, paint: null, color } : l)) } });
  // its work's paint, on the box and its shelves (the stack the room's colour is): any furniture paint in the colour chosen
  const W = it.p.make && it.p.make.stacks;
  if (W && isCabinet(it.p)) {
    const i = stackFor(W, { role: 'carcass' });
    if (i >= 0 && W[i].steps.some(s => s.kind === 'paint')) it.p.make = cleanMake({ ...it.p.make, stacks: W.map((st, j) => (j !== i ? st : { ...st, steps: st.steps.map(s => (s.kind === 'paint' ? { ...s, paint: null, color } : s)) })) });
  }
  buildItem(it); syncLamps(); changed(false);
}
function propsSetLight(it, change) {
  if (it.locked) return;
  const c = cleanLight({ ...it.light, ...change });
  if (c.light) it.light = c.light; else delete it.light;
  syncLamps(); changed(false);
}
/* How it's made (guide/assembly.jsx). A locked piece's choices there aren't kept. A finish chosen there gives the piece its colour
   (its paint's, or its board's own: finishColor), so the room shows it as it'll be. */
function propsHow(it) {
  const mine = studio.mode === 'edit' && !it.locked, piece = mine ? it.p : JSON.parse(JSON.stringify(it.p));
  openAssembly(pieceKit(piece, (change) => {
    const make = cleanMake({ ...piece.make, ...change });
    if (make) piece.make = make; else delete piece.make;
    if ('finish' in change || 'stacks' in change) { const c = finishColor(piece); if (c) piece.color = c; }
    if (mine) { buildItem(it); changed(false); }
  }));
}
/* Any other piece of furniture in 3D (viewKit, kits.js): to look at, its drawers and doors opening when it has a structure. It's in the
   room already, so its view has no Place in a room or link (inRoom). */
async function propsView(it) {
  const p = JSON.parse(JSON.stringify(it.p));
  let kit = null;
  try { kit = await viewKit(p); } catch (e) { kit = null; }
  if (!kit) { toast('Kobo can’t show that one in 3D.'); return; }
  kit.piece = { pc: { p, name: p.name }, url: null, made: [], inRoom: true };
  openAssembly(kit); trackView(gaItem(p));
}

function PropsPiece({ it, room }) {
  const p = it.p, edit = studio.mode === 'edit', locked = !!it.locked, canSize = edit && p.editable && !locked;
  const product = useMemo(() => (p.ref.startsWith('shop:') ? allProducts().find(x => x.ref === p.ref) || null : null), [p.ref]);
  const curated = !!(product && product.curated), variants = product && product.variants ? product : null;
  /* What it costs, under the name: to make it (How it's made's total, when its boards have prices), or the shop's price (a shop's
     flat-pack Kobo takes apart, like IKEA's KALLAX, too). */
  const kit = canTakeApart(p) ? pieceKit(p) : null, how = !!kit, made = kit && !kit.bought ? kit.cost.reduce((t, c) => t + c.amount, 0) : 0;
  const cost = made > 0 ? <><Num sx={{ fontWeight: 700 }}>{euro(made)}</Num> <Typography component="span" variant="body2" color="text.secondary">to make</Typography></>
    : (!kit || kit.bought) && p.price !== null ? <Num sx={{ fontWeight: 700 }}>{euro(p.price)}</Num> : null;
  const canPublish = how && edit && !studio.share && !studio.version && piecesOn() && !!S.uid, look = !how && !!KINDS[p.kind];
  const l = it.light || {};
  return (
    <Box data-area="piece-props">
      <PropsHead title={p.name} closeLabel="Close" onClose={() => selectItem(null)} ga="pr:close">
        {(cost || how || look) && (
          <Stack direction="row" spacing={3} sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            {cost && <Typography>{cost}</Typography>}
            {how && <Button variant="contained" size="small" startIcon={<HammerIcon size={16} />} onClick={() => propsHow(it)} data-ga="pr:how">See how it’s made</Button>}
            {look && <Button variant="contained" size="small" startIcon={<Rotate3dIcon size={16} />} onClick={() => propsView(it)} data-ga="pr:view3d">See it in 3D</Button>}
          </Stack>
        )}
      </PropsHead>
      <Stack spacing={4} sx={propsBody}>
        {p.photo && <Box component="img" alt="" src={assetSrc(p.photo)} onError={(e) => e.currentTarget.remove()} sx={{ borderRadius: 2.5, aspectRatio: '4 / 3', objectFit: 'cover', width: '100%', bgcolor: K.surface2 }} />}
        {curated && <Typography variant="body2" color="text.secondary">Copied from the shop’s website by Kobo. Check the link for today’s price.</Typography>}
        {variants && (
          <PropsSection title="Options">
            <Stack spacing={2}>
              {variants.styles.map((st, i) => {
                const now = variants.variants.find(v => v.id === p.variant) || variants.variants.find(v => v.id === variants.id) || variants.variants[0];
                return (
                  <TextField key={st} select label={STYLE_NAMES[st]} value={now.pick[i]} disabled={!edit || locked} slotProps={{ htmlInput: { 'data-ga': 'pr:variant' } }}
                    onChange={(e) => { const v = pickVariant(variants, i, e.target.value, now.id); if (v) propsSetVariant(it, room, variants, v.id); }}>
                    {styleValues(variants, i, now.id).map(x => (
                      <MenuItem key={x.value} value={x.value}>
                        <Box component="span" aria-hidden="true" sx={{ display: 'inline-block', width: 14, height: 14, mr: 2, borderRadius: '50%', bgcolor: x.color, verticalAlign: '-2px', boxShadow: 'inset 0 0 0 1px rgba(17,17,17,.18)' }} />
                        {x.value}
                      </MenuItem>
                    ))}
                  </TextField>
                );
              })}
            </Stack>
          </PropsSection>
        )}
        <Stack spacing={1.5}>
          <PropsRow label="Shop">{p.shop || '—'}</PropsRow>
          <PropsRow label="Size"><Num>{uDims(p.w, p.d, p.h)}</Num></PropsRow>
        </Stack>
        <PropsShopLink p={p} />
        {edit && !locked && isCabinet(p) && designOn() && (
          <Box><Button variant="outlined" size="small" startIcon={<MessageSquareTextIcon size={16} />} onClick={() => describeDialog({ it, room })} data-ga="pr:describe">Change it by describing</Button></Box>
        )}
        {canPublish && <Box><Button variant="outlined" size="small" onClick={() => pieceDialog(it)} data-ga="pr:publish">{it.piece ? 'Update the project' : 'Publish as a project'}</Button></Box>}
        {canWork(p) && (edit || (p.make && p.make.stacks)) && (
          <PropsSection title="Work">
            <Typography variant="body2" color="text.secondary">{productWorkSaid(p)}</Typography>
            <Box><Button variant="outlined" size="small" startIcon={<LayersIcon size={16} />} onClick={() => workDialog(it)} data-ga="pr:work">{edit && !locked ? 'Paint, wrap or re-cover it' : 'See the work'}</Button></Box>
          </PropsSection>
        )}
        {canSize && (
          <PropsSection title="Size and colour">
            <Stack direction="row" spacing={2}>
              <LenField label="Width" value={p.w} onChange={(v) => propsSetSize(it, room, 'w', v)} min={0.01} max={8} ga="pw" />
              <LenField label="Depth" value={p.d} onChange={(v) => propsSetSize(it, room, 'd', v)} min={0.01} max={8} ga="pw" />
              <LenField label="Height" value={p.h} onChange={(v) => propsSetSize(it, room, 'h', v)} min={0.01} max={8} ga="pw" />
            </Stack>
            {((kit && kit.cannot) || []).map(m => <Alert key={m} severity="warning">{`It can’t be made at this size. ${m}`}</Alert>)}
            {hangsAt(p) > 0 && <LenField label="Height above the floor" value={itemUp(it, room)} onChange={(v) => propsSetUp(it, room, v)} min={0.05} max={Math.max(0.05, Math.min(WALL_MOST, room.h - p.h))} ga="pr:up" />}
            <Stack direction="row" role="group" aria-label="Colour" sx={{ flexWrap: 'wrap', gap: 2, alignItems: 'center', pt: 1 }}>
              {PRESETS.map(([n, c]) => (
                <Tooltip key={c} title={n}>
                  <ButtonBase aria-label={n} aria-pressed={p.color === c} onClick={() => propsSetColor(it, c)} data-ga="pr:color"
                    sx={{ width: 28, height: 28, borderRadius: '50%', bgcolor: c, border: `1px solid ${K.line}`, outlineOffset: 2, '&[aria-pressed="true"]': { outline: `2px solid ${K.accent}` } }} />
                </Tooltip>
              ))}
              <Box component="input" type="color" aria-label="Any colour" value={p.color} onChange={(e) => propsSetColor(it, e.target.value)} data-ga="pr:colorpick"
                sx={{ width: 36, height: 28, p: 0.5, border: `1px solid ${K.line}`, borderRadius: 2, bgcolor: 'background.paper', cursor: 'pointer' }} />
            </Stack>
          </PropsSection>
        )}
        {edit && !locked && p.kind === 'lamp' && (
          <PropsSection title="Light">
            <Stack direction="row" role="group" aria-label="Light colour" sx={{ gap: 2, flexWrap: 'wrap' }}>
              {Object.entries(LAMP_TONES).map(([k, o]) => (
                <Chip key={k} label={o[0]} title={`${o[1]} K`} clickable aria-pressed={k === (l.tone || 'warm')} color={k === (l.tone || 'warm') ? 'primary' : 'default'}
                  variant={k === (l.tone || 'warm') ? 'filled' : 'outlined'} onClick={() => propsSetLight(it, { tone: k })} data-ga="pr:light" />
              ))}
            </Stack>
            <Stack direction="row" role="group" aria-label="Brightness" sx={{ gap: 2, flexWrap: 'wrap' }}>
              {Object.entries(LAMP_LEVELS).map(([k, o]) => (
                <Chip key={k} label={o[0]} clickable aria-pressed={k === (l.level || 'normal')} color={k === (l.level || 'normal') ? 'primary' : 'default'}
                  variant={k === (l.level || 'normal') ? 'filled' : 'outlined'} onClick={() => propsSetLight(it, { level: k })} data-ga="pr:light" />
              ))}
            </Stack>
            {!studio.home.evening && <Typography variant="body2" color="text.secondary">It shines in the evening view: the moon button.</Typography>}
          </PropsSection>
        )}
        {edit && (
          <Stack spacing={3}>
            <Box>
              <FormControlLabel label={<Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>{locked ? <LockIcon size={16} /> : <LockOpenIcon size={16} />}<span>Lock in place</span></Stack>}
                control={<Switch checked={locked} onChange={(e) => { if (e.target.checked) it.locked = true; else delete it.locked; changed(false); }} inputProps={{ 'data-ga': 'pr:lock' }} />} />
              {locked && <Typography variant="body2" color="text.secondary">Locked: it can’t be dragged, rotated, resized, recoloured or removed. Untick to change it.</Typography>}
            </Box>
            <Stack direction="row" sx={{ gap: 2, flexWrap: 'wrap' }}>
              {!locked && <Button variant="outlined" size="small" startIcon={<RotateCwIcon size={16} />} onClick={() => propsRotate(it, room)} data-ga="pr:rot">Rotate 90°</Button>}
              <Button variant="outlined" size="small" startIcon={<CopyPlusIcon size={16} />} onClick={() => propsDuplicate(it, room)} data-ga="pr:dup">Duplicate</Button>
              {!locked && <Button variant="outlined" size="small" color="error" startIcon={<TrashIcon size={16} />} onClick={() => propsRemove(it, room)} data-ga="pr:del">Remove</Button>}
            </Stack>
          </Stack>
        )}
      </Stack>
    </Box>
  );
}

/* ---------- Measure and Paint (the round buttons at the right) ---------- */
engineHooks.onToolTap = (t, hit) => {
  if (!studio) return;
  if (t === 'spot') { chatSpotTap(hit); return; }
  if (t === 'measure') {
    if (!hit) return;
    if (studio.measure.length >= 2) studio.measure = [];          // a third tap starts a new measurement
    studio.measure.push({ point: hit.point, normal: hit.normal, name: faceName(hit) });
    const [a, b] = studio.measure;
    if (!b) drawMeasure([a.point], null, '');
    else { const m = measureBetween(a, b); drawMeasure([a.point, b.point], [m.from, m.to], uLen(m.d)); }
    render(); return;
  }
  if (t === 'paint') {
    const s = hit && surfaceOf(hit), f = s && s.item && findItem(s.item);
    if (!s || (f && f.it.p.kind === SPACE_KIND)) { toast('Tap a wall or a piece of furniture.'); return; }
    const P = studio.paint, i = P.surfaces.findIndex(x => sameSurface(x, s));
    if (i >= 0) P.surfaces.splice(i, 1); else P.surfaces.push(s);
    render();
  }
};
/* Escape turns the tool off; R and Delete rotate and remove the piece selected (not while typing, with a dialog open or when it's locked). */
document.addEventListener('keydown', (e) => {
  if (!studio || dialogStack.length) return;
  if (tool !== 'select' && e.key === 'Escape') { useTool('select'); return; }
  if (studio.mode !== 'edit' || !selId || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target && e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
  const f = findItem(selId); if (!f || f.it.p.kind === SPACE_KIND || f.it.locked) return;
  if (e.key === 'r' || e.key === 'R') propsRotate(f.it, f.r);
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); propsRemove(f.it, f.r); }
});
function faceName(hit) {
  if (hit.item) { const f = findItem(hit.item); return f ? f.it.p.name : 'Furniture'; }
  if (hit.wall) return WALL_NAMES[hit.wall];
  return hit.floor ? 'Floor' : 'Surface';
}
/* What a paint tap chose: a whole wall, or the part tapped when the wall is split, or a piece of furniture. */
function surfaceOf(hit) {
  if (hit.item) return { item: hit.item };
  if (!hit.wall) return null;
  const r = roomById(hit.room), cfg = r && r.walls[hit.wall]; if (!cfg) return null;
  return { room: r.id, wid: hit.wall, part: cfg.layout !== 'split' ? 'all' : hit.point.y < Math.min(cfg.split, r.h) ? 'lo' : 'hi' };
}
const sameSurface = (a, b) => a.item ? a.item === b.item : a.room === b.room && a.wid === b.wid && a.part === b.part;
/* Name, room and area of a chosen surface as the home is now; null when it has been removed. */
function surfaceInfo(s) {
  if (s.item) { const f = findItem(s.item); return f && { name: f.it.p.name, where: f.r.name, area: furnitureArea(f.it, f.r), mark: { r: f.r, it: f.it } }; }
  const r = roomById(s.room); if (!r) return null;
  const cfg = r.walls[s.wid], sp = Math.min(cfg.split, r.h), part = cfg.layout === 'split' ? s.part : 'all';
  const [z0, z1] = part === 'lo' ? [0, sp] : part === 'hi' ? [sp, r.h] : [0, r.h];
  return { name: WALL_NAMES[s.wid] + (part === 'hi' ? ', top part' : part === 'lo' ? ', bottom part' : ''), where: r.name, area: wallPartArea(r, s.wid, z0, z1, studio && studio.home.rooms), mark: { r, wid: s.wid, z0, z1 } };
}
/* How much of a piece of furniture you'd paint, in m². The model is the piece's box: p.w and p.d across, p.h high, in metres.
   TODO: this counts the top and all four sides. A back pushed against a wall never gets painted, and open shelves have
   insides that do. Decide which faces count: check whether the piece touches a wall (fp(it) gives its footprint after
   rotation, room.w and room.l the room; it.x and it.z are its centre), and whether p.kind (for example 'shelf') adds more. */
function furnitureArea(it, room) {
  const { w, d, h } = it.p;
  return w * d + 2 * (w + d) * h;
}
/* The surfaces chosen with Paint that still exist, their area in m², the litres for the coats asked and the tins to buy. */
function paintSums() {
  const P = studio.paint, rows = P.surfaces.map(s => ({ s, i: surfaceInfo(s) })).filter(x => x.i);
  const area = rows.reduce((t, x) => t + x.i.area, 0), litres = area * P.coats / P.coverage;
  return { rows, area, litres, tins: area > 0.01 ? Math.ceil(litres / P.tinL - 1e-6) : 0 };
}

function PropsMeasure() {
  const [a, b] = studio.measure || [], m = b && measureBetween(a, b);
  return (
    <Box data-area="tool-props">
      <PropsHead title="Measure" closeLabel="Back to Select" onClose={() => useTool('select')} ga="tl:close" />
      <Stack spacing={4} sx={propsBody}>
        {!a ? <Typography variant="body2" color="text.secondary">Tap a face: a wall, the side of a piece of furniture, the floor. Then tap a second face.</Typography> : (
          <>
            {m && <Typography variant="display" component="p" sx={{ fontFamily: K.mono, fontSize: 34 }} aria-live="polite">{uLen(m.d)}</Typography>}
            <Stack spacing={1.5}>
              <PropsRow label="From">{a.name}</PropsRow>
              {b && <PropsRow label="To">{b.name}</PropsRow>}
            </Stack>
            <Typography variant="body2" color="text.secondary">
              {!b ? 'Now tap the second face.' : m.along ? 'Both points are on the same face, so this is the straight line between them.'
                : 'Measured straight out from the first face, so for two faces that look at each other it doesn’t matter where on the second you tap.'}
            </Typography>
            {b && <Typography variant="body2" color="text.secondary">Tap again to start a new measurement.</Typography>}
          </>
        )}
      </Stack>
    </Box>
  );
}

/* The three numbers behind the tins. Kept in metric (m²/L and L); imperial shows and reads sq ft/gal and gal. */
function propsSetPaint(k, text) {
  const P = studio.paint, lim = { coats: [1, 4, 2], coverage: [2, 25, 10], tinL: [0.1, 30, 4] }[k];
  const per = imperial() ? { coverage: SQFT / GALLON, tinL: GALLON }[k] || 1 : 1;
  P[k] = clamp(+text * per || lim[2], lim[0], lim[1]);
  if (k === 'coats') P.coats = Math.round(P.coats);
  render();
}
function PropsPaint() {
  const P = studio.paint, { rows, area, litres, tins } = paintSums(), imp = imperial();
  useEffect(() => {                      // the chosen surfaces that are gone are dropped, and the rest are tinted in the room
    P.surfaces = rows.map(x => x.s);
    markSurfaces(rows.map(x => x.i.mark));
  });
  return (
    <Box data-area="tool-props">
      <PropsHead title="Paint" closeLabel="Back to Select" onClose={() => useTool('select')} ga="tl:close" />
      <Stack spacing={4} sx={propsBody}>
        {!rows.length ? <Typography variant="body2" color="text.secondary">Tap walls or furniture to add them. Tap one again to take it off.</Typography> : (
          <Stack component="ul" aria-label="Surfaces to paint" spacing={2} sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {rows.map((x, n) => (
              <Stack component="li" key={n} direction="row" spacing={2} sx={{ alignItems: 'center' }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{x.i.name}</Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{x.i.where}</Typography>
                </Box>
                <Num sx={{ fontSize: 13.5 }}>{uArea(x.i.area)}</Num>
                <IconButton size="small" aria-label={`Take off ${x.i.name}`} onClick={() => { P.surfaces.splice(n, 1); render(); }} data-ga="tl:off" sx={{ color: 'text.secondary' }}><XIcon size={18} /></IconButton>
              </Stack>
            ))}
          </Stack>
        )}
        <Stack spacing={3}>
          <Stack direction="row" spacing={2}>
            <PropsNum label="Coats" value={P.coats} onCommit={(t) => propsSetPaint('coats', t)} min={1} max={4} step={1} ga="tl:coats" />
            {imp ? <PropsNum label="Tin size" value={+(P.tinL / GALLON).toFixed(2)} onCommit={(t) => propsSetPaint('tinL', t)} min={0.03} max={8} step={0.05} unit="gal" ga="tl:tinL" />
              : <PropsNum label="Tin size" value={P.tinL} onCommit={(t) => propsSetPaint('tinL', t)} min={0.1} max={30} step={0.25} unit="L" ga="tl:tinL" />}
          </Stack>
          {imp ? <PropsNum label="Covers" value={Math.round(P.coverage * GALLON / SQFT)} onCommit={(t) => propsSetPaint('coverage', t)} min={80} max={1000} step={5} unit="sq ft/gal" ga="tl:coverage" />
            : <PropsNum label="Covers" value={P.coverage} onCommit={(t) => propsSetPaint('coverage', t)} min={2} max={25} step={0.5} unit="m²/L" ga="tl:coverage" />}
        </Stack>
        {rows.length > 0 && (
          <>
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline', borderTop: 1, borderColor: 'divider', pt: 3 }} aria-live="polite">
              <Typography sx={{ fontWeight: 700 }}>{plural(tins, 'tin')} of {uVol(P.tinL)}</Typography>
              <Num sx={{ fontWeight: 700 }}>{uVol(litres, 1)}</Num>
            </Stack>
            <Typography variant="body2" color="text.secondary">
              {uArea(area)} × {plural(P.coats, 'coat')} ÷ {uCover(P.coverage)}. Windows and doors left out. The tin says how much it covers: wall paint is often {imp ? '400 to 500 sq ft/gal' : '10–12 m²/L'}, furniture paint more.
            </Typography>
          </>
        )}
      </Stack>
    </Box>
  );
}
