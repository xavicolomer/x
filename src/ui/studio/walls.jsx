/* =====================================================================
   The Room tab's wall pages: a wall (one part, or split in two at a height, with what's on it), one part of a split wall, a
   moulding (alone or linked with copies), the rail, and the finishes they share: paint, a pattern, panelling or wallpaper, the
   paint under wallpaper, and how much of each the whole home needs. Edits go straight to the room, then changed(true).
   studio.wall and studio.part (set by setNode, room.jsx) say which wall and which part of it the page is about.
   ===================================================================== */
/* A colour typed as #rrggbb, #rgb or rgb(r, g, b), as #rrggbb; null when it isn't one. */
function wallParseHex(v) {
  v = String(v || '').trim().toLowerCase();
  let m = v.match(/^#?([0-9a-f]{6})$/); if (m) return '#' + m[1];
  m = v.match(/^#?([0-9a-f]{3})$/); if (m) return '#' + [...m[1]].map(c => c + c).join('');
  m = v.match(/^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})/);
  if (m) return '#' + [m[1], m[2], m[3]].map(n => Math.min(255, +n).toString(16).padStart(2, '0')).join('');
  return null;
}
/* Ink for a mark on a colour: dark on light colours, white on dark ones. */
const wallInk = (hex) => { const n = parseInt(String(hex).slice(1), 16); return (0.299 * (n >> 16 & 255) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) > 160 ? '#141414' : '#ffffff'; };
/* The part of the open wall the page is about: the wall's only one, or the top or bottom of a split wall. */
function wallZone() { const cfg = studio.room.walls[studio.wall]; return cfg[cfg.layout === 'split' ? studio.part : 'lo']; }

/* ---------- Colours ---------- */
/* A colour typed in: a swatch of what it reads as, and the model follows as soon as it reads as a colour. onEmpty (when given) is
   called when the field is left empty. */
function WallHex({ label = 'Or type any colour', value, onSet, onEmpty, ga }) {
  const [v, setV] = useState(value || ''), [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setV(value || ''); }, [value, focused]);
  const shown = wallParseHex(v) || value || 'transparent';
  return (
    <TextField label={label} value={v} placeholder="#rrggbb" onFocus={() => setFocused(true)}
      onChange={(e) => { setV(e.target.value); const h = wallParseHex(e.target.value); if (h) onSet(h); }}
      onBlur={() => { if (onEmpty && !v.trim()) onEmpty(); setFocused(false); }}
      slotProps={{ htmlInput: { maxLength: 20, spellCheck: false, 'data-ga': ga },
        input: { startAdornment: <InputAdornment position="start"><Box component="span" aria-hidden="true" sx={{ width: 18, height: 18, borderRadius: '50%', border: 1, borderColor: 'divider', bgcolor: shown }} /></InputAdornment> } }} />
  );
}
/* The ten colours Kobo offers, an Auto when the colour can be left to the wall's, and any colour typed. onSet(hex, or null for Auto). */
function WallSwatches({ current, onSet, auto, ga }) {
  const cur = (current || '').toLowerCase();
  return (
    <Stack spacing={3}>
      <Box role="group" aria-label="Colours" sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
        {auto && <Chip label="Auto" clickable onClick={() => onSet(null)} color={!current ? 'primary' : 'default'} variant={!current ? 'filled' : 'outlined'} aria-pressed={!current} data-ga={ga} />}
        {PRESETS.map(([n, c]) => {
          const on = cur === c;
          return (
            <ButtonBase key={c} title={n} aria-label={n} aria-pressed={on} onClick={() => onSet(c)} data-ga={ga}
              sx={{ width: 36, height: 36, borderRadius: '50%', bgcolor: c, border: 1, borderColor: 'divider', color: wallInk(c), outline: on ? '2px solid' : 'none', outlineColor: 'primary.main', outlineOffset: 2 }}>
              {on && <CheckIcon size={16} />}
            </ButtonBase>
          );
        })}
      </Box>
      <WallHex label="Colour code" value={current || ''} onSet={onSet} onEmpty={auto ? () => onSet(null) : undefined} ga={ga} />
    </Stack>
  );
}

/* ---------- A finish: a wall's, a part's, the inside of a moulding ---------- */
/* Any colour drops a shop's ready-made paint; a mixed one keeps its base and code. */
function wallSetColor(f, h) {
  f.color = h;
  if (f.paint && f.paint.mix) f.paint.color = h; else f.paint = null;
  changed(true);
}
/* The shops' papers and the images you uploaded. */
function wallPapers() {
  const shopWp = allProducts().filter(p => p.kind === 'wallpaper' && p.wallpaper && p.wallpaper.tile);
  const mine = new Map();
  for (const r of [studio.home, ...S.drafts.values()].flatMap(h => h.rooms)) for (const f of roomFinishes(r)) if (f.img && !f.img.ref) mine.set(f.img.src, f.img);
  return { shopWp, mine: [...mine.values()] };
}
const wallMyPapers = () => wallPapers().mine.map(m => ({ ref: 'mine:' + m.src, kind: 'wallpaper', mine: m, name: m.name, shop: 'Your image', price: null, url: null,
  wallpaper: { tile: m.src.slice(7), mural: m.mural, width: m.width } }));
function wallApplyShopPaper(f, p) {
  const wp = p.wallpaper;
  f.img = cleanImg({ src: '/_blob/' + wp.tile, aspect: wp.aspect, width: wp.width, mural: wp.mural, name: p.name, ref: p.ref, shop: p.shop, url: p.url, price: p.price, unit: wp.unit, rollW: wp.rollW, rollL: wp.rollL });
  f.imgW = wp.width;
}
function wallSetType(f, t) {
  if (t === 'film' && !f.film) { wallPickFilm(f); return; }        // a film is chosen first: there's no plain one to start from
  f.type = t;
  if (t === 'image' && !f.img) {
    const { shopWp, mine } = wallPapers();
    if (shopWp[0]) wallApplyShopPaper(f, shopWp[0]); else if (mine[0]) f.img = { ...mine[0] };
  }
  changed(true);
}
/* An adhesive film for the wall, from the shops' films (catalog.js). The wall keeps its own colour, for when it's painted again. */
function wallPickFilm(f) {
  pickMaterial({ kind: 'film', title: 'Adhesive film', cur: f.film && f.film.ref,
    onPick: (p) => { const film = p && coverFromProduct(p, 'film'); if (!film) return; f.film = film; f.type = 'film'; changed(true); } });
}
/* A ready-made colour sets the wall's colour; one mixed in the shop keeps it and asks for the code. */
function wallPickPaint(f) {
  pickMaterial({ kind: 'paint', title: 'Paint', cur: f.paint && f.paint.ref, none: ['Your own colour', 'Not from a shop: type any colour code in the panel'],
    onPick: (p) => {
      if (!p) f.paint = null;
      else if (p.paint.mix) f.paint = cleanPaint({ ref: p.ref, name: p.name, shop: shopName(p), url: p.url, price: p.price, ...p.paint, mix: true, color: f.color, code: f.paint && f.paint.mix ? f.paint.code : '' });
      else { f.color = p.color; f.paint = cleanPaint({ ref: p.ref, name: p.name, shop: shopName(p), url: p.url, price: p.price, color: p.color, ...p.paint }); }
      changed(true);
      if (p && p.paint.mix) requestAnimationFrame(() => requestAnimationFrame(() => { const c = document.querySelector('input[data-ga="fcode"]'); if (c && !c.value) c.focus(); }));
    } });
}
/* The shops' papers, the images you uploaded, or a new upload. */
function wallPickPaper(f) {
  pickMaterial({ kind: 'wallpaper', title: 'Wallpaper', list: [...wallPapers().shopWp, ...wallMyPapers()], cur: f.img && (f.img.ref || 'mine:' + f.img.src),
    onPick: (p) => {
      if (p.mine) { f.img = { ...p.mine }; f.imgW = p.mine.width; } else wallApplyShopPaper(f, p);
      f.type = 'image'; changed(true);
    },
    upload: async (file) => {
      toast('Uploading…');
      try {
        const up = await uploadFile(file), aspect = await imageAspect(file);
        f.img = cleanImg({ src: '/_blob/' + up.id, aspect, width: 60, name: file.name.slice(0, 80) }); f.imgW = 60; f.type = 'image';
        toast(''); changed(true);
      } catch (er) { toast(uploadError(er)); }
    } });
}
function wallPickBase(f) {
  pickMaterial({ kind: 'paint', title: 'Paint under the wallpaper', list: allProducts().filter(p => p.kind === 'paint' && p.paint && !p.paint.mix),
    cur: f.base.ref !== 'base:any' ? f.base.ref : null, none: ['Any paint', `${uCover(10)} and ${uVol(4)} tins assumed`],
    onPick: (p) => { f.base = p ? cleanPaint({ ref: p.ref, name: p.name, shop: shopName(p), url: p.url, price: p.price, color: p.color, ...p.paint, coats: f.base.coats }) : anyBase(f.base.coats); changed(true); } });
}
/* A length kept in cm in the model (a pattern's size, a board's width, a repeat), shown through the units helpers. */
function WallCmField({ label, f, field, min, max }) {
  return <RoomLen label={label} value={f[field] / 100} min={min / 100} max={max / 100} onChange={(m) => { f[field] = Math.round(m * 1000) / 10; changed(true); }} ga="fsize" />;
}
/* Where the strips of paper meet, drawn on every papered wall of the home (HOME.seams, finish.js). It's kept with the home like the
   evening light, and isn't an edit to undo. */
function WallSeams({ img }) {
  const h = studio.home;
  return (
    <>
      <FormControlLabel label="Show the seams" sx={{ ml: 0 }}
        control={<Switch checked={!!h.seams} onChange={(e) => { h.seams = e.target.checked; changed(true); }} slotProps={{ input: { 'data-ga': 'seams' } }} />} />
      <RoomNote>Where the strips meet: every {uLen(img.rollW / 100, 'in')}, the roll’s width, from the left corner of each wall, on every papered wall of this home.</RoomNote>
    </>
  );
}
/* A finish: its kind, then what that kind needs, and what the whole home needs of it. wall: a wall's or a part's finish, which
   has the seams switch (the inside of a moulding has none). */
function WallFinish({ f, wall }) {
  let body = null;
  if (f.type === 'paint' || f.type === 'panel') {
    const mixed = !!(f.paint && f.paint.mix), cur = f.paint;
    body = (
      <>
        <PickField label="Paint" onClick={() => wallPickPaint(f)} ga="pickpaint"
          cur={cur ? { thumb: pickBg(f.color), name: cur.name, sub: pickSub(cur.shop, mixed ? 'mixed in the shop' : cur.code, pickEach(cur.price, `a ${uVol(cur.tinL)} tin`)) }
            : { thumb: pickBg(f.color), name: 'Your own colour', sub: `${f.color} · not from a shop` }} />
        {mixed && <StudioText label="Colour code" value={cur.code} maxLength={40} placeholder="NCS S 1005-Y20R, RAL 9010, or the tin’s code" ga="fcode"
          onChange={(v) => { if (f.paint && f.paint.mix) { f.paint.code = v.trim().slice(0, 40); changed(false); } }} />}
        {(mixed || (cur && cur.url)) && (
          <>
            <RoomNote>{mixed ? 'Copy the code from the fan deck or the tin; the shop mixes it. Pick below how it looks on screen.' : ''}{mixed && cur.url ? ' ' : ''}<RoomShopLink url={cur.url} itemRef={cur.ref} /></RoomNote>
            {!mixed && cur.ref && paintStandIn(cur.ref) && <><RalStandIn s={paintStandIn(cur.ref)} /><RoomDisclosure url={paintStandIn(cur.ref).url} itemRef={paintStandIn(cur.ref).ref} /></>}
            <RoomDisclosure url={cur.url} itemRef={cur.ref} />
          </>
        )}
        {mixed ? <><RoomNote>How it looks on screen</RoomNote><WallSwatches current={f.color} onSet={(h) => wallSetColor(f, h)} ga="fcolor" /></>
          : <WallHex value={f.color} onSet={(h) => wallSetColor(f, h)} ga="fcolor" />}
        {f.type === 'panel' && <WallCmField label="Board width" f={f} field="board" min={3} max={60} />}
      </>
    );
  }
  if (f.type === 'pattern') {
    body = (
      <>
        <RoomNote>Background</RoomNote>
        <WallSwatches current={f.color} onSet={(h) => { f.color = h; changed(true); }} ga="fcolor" />
        <RoomPair>
          <TextField select label="Pattern" value={f.pattern} onChange={(e) => { f.pattern = e.target.value; changed(true); }} slotProps={{ htmlInput: { 'data-ga': 'fpattern' } }}>
            {Object.entries(PATTERNS).map(([k, n]) => <MenuItem key={k} value={k}>{n}</MenuItem>)}
          </TextField>
          <TextField label="Pattern colour" type="color" value={f.color2} onChange={(e) => { f.color2 = e.target.value; changed(true); }}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { 'data-ga': 'fcolor2', style: { height: 24, padding: 0, cursor: 'pointer' } } }} />
        </RoomPair>
        <WallCmField label="Pattern size" f={f} field="tile" min={5} max={300} />
      </>
    );
  }
  if (f.type === 'image') {
    const cur = f.img;
    body = (
      <>
        <PickField label="Wallpaper" onClick={() => wallPickPaper(f)} ga="pickpaper" empty={['None yet', 'Pick a shop’s paper, or upload a photo of a sample']}
          cur={cur && { thumb: pickImg(blobSrc(cur.src)), name: cur.name,
            sub: cur.ref ? pickSub(cur.shop, pickEach(cur.unit === 'm2' ? uAreaPrice(cur.price) : cur.price, cur.unit === 'm2' ? `a ${uAreaUnit()}` : 'a roll')) : 'Your image, not from a shop' }} />
        {cur ? (
          <>
            <RoomNote>{cur.mural ? 'A mural: one picture stretched to cover this part of the wall.' : `One repeat is ${uLen(cur.width / 100, 'in')} wide.`}{cur.url ? ' ' : ''}<RoomShopLink url={cur.url} itemRef={cur.ref} /></RoomNote>
            <RoomDisclosure url={cur.url} itemRef={cur.ref} />
          </>
        ) : <RoomNote>Pick a paper, or upload a photo of a sample.</RoomNote>}
        {cur && !cur.mural && !cur.ref && <WallCmField label="Repeat width" f={f} field="imgW" min={5} max={400} />}
      </>
    );
  }
  if (f.type === 'film' && f.film) {
    const cur = f.film;
    body = (
      <>
        <PickField label="Adhesive film" onClick={() => wallPickFilm(f)} ga="pickfilm"
          cur={{ thumb: cur.src ? pickImg(blobSrc(cur.src)) : catSwatch(cur.surface, cur.color), name: cur.name,
            sub: pickSub(cur.shop, cur.price !== null ? pickEach(cur.price, 'a roll') : null) }} />
        <RoomNote>{`Rolls of ${uLen(cur.rollW)} × ${uRun(cur.rollL)}, ${FILM_SURFACES[cur.surface].toLowerCase()}. It goes on a smooth, clean, dry wall: let fresh paint cure first, as long as its tin says.`}{cur.url ? ' ' : ''}<RoomShopLink url={cur.url} itemRef={cur.ref} /></RoomNote>
        <RoomDisclosure url={cur.url} itemRef={cur.ref} />
      </>
    );
  }
  return (
    <Stack spacing={3}>
      <RoomIconChoice label="Finish" value={f.type} options={roomWithIcons(FIN_TYPES, FIN_ICONS)} onChange={(t) => wallSetType(f, t)} ga="ftype" />
      {body}
      {wall && f.type === 'image' && f.img && <WallSeams img={f.img} />}
      <WallPaperNote f={f} />
      <WallFilmNote f={f} />
      <WallBaseNote f={f} />
      <WallPaintNote f={f} />
    </Stack>
  );
}

/* ---------- How much of it the whole home needs ---------- */
function WallPaintBox({ paint }) {
  const plan = paintPlan(studio.home.rooms, paint);
  return (
    <RoomBox title="How much paint">
      <Typography>{plan.text}</Typography>
      {plan.cost !== null && <RoomPrice v={plan.cost} />}
      <RoomNote>Across the whole home: every wall, moulding and rail painted with it, windows and doors left out. Coverage and tin size from the shop.</RoomNote>
    </RoomBox>
  );
}
function WallPaintNote({ f }) {
  const paint = f && (f.type === 'paint' || f.type === 'panel') && f.paint;
  return paint ? <WallPaintBox paint={paint} /> : null;
}
function WallPaperNote({ f }) {
  const img = f && f.type === 'image' && f.img;
  if (!img) return null;
  const plan = paperPlan(studio.home.rooms, img);
  return (
    <RoomBox title="How much paper">
      <Typography>{plan.text}</Typography>
      {plan.cost !== null && <RoomPrice v={plan.cost} />}
      <RoomNote>Across the whole home. {img.ref ? 'Roll size from the shop.' : `For your own image, rolls of ${uLen(0.53, 'in')} × ${uRun(10.05, 2)} are assumed.`}</RoomNote>
    </RoomBox>
  );
}
function WallFilmNote({ f }) {
  const film = f && f.type === 'film' && f.film;
  if (!film) return null;
  const plan = filmPlan(studio.home.rooms, film);
  return (
    <RoomBox title="How much film">
      <Typography>{plan.text}</Typography>
      {plan.cost !== null && <RoomPrice v={plan.cost} />}
      <RoomNote>Across the whole home, in strips the height of the wall with {uLen(0.1)} to trim, joined where a strip is longer than a roll. Roll size from the shop.</RoomNote>
    </RoomBox>
  );
}
/* Paint on the wall before the paper goes up. Any paint unless a shop's is picked: one coat, 10 m² a litre, 4 L tins. Walls papered
   over the same base paint add up, like any other paint. */
function WallBaseNote({ f }) {
  if (!f || f.type !== 'image') return null;
  const b = f.base, on = !!b;
  const sw = <FormControlLabel label="Paint the wall before papering" sx={{ ml: 0 }}
    control={<Switch checked={on} onChange={(e) => { f.base = e.target.checked ? anyBase() : null; changed(true); }} slotProps={{ input: { 'data-ga': 'fbase' } }} />} />;
  if (!b) return <RoomBox>{sw}</RoomBox>;
  const paints = allProducts().filter(p => p.kind === 'paint' && !(p.paint && p.paint.mix)), plan = paintPlan(studio.home.rooms, b), own = b.ref !== 'base:any';
  return (
    <RoomBox>
      {sw}
      <PickField label="Paint" onClick={() => wallPickBase(f)} ga="pickbase" empty={['Any paint', pickIn(paints.length, paints.length === 1 ? 'paint' : 'paints')]}
        cur={own && { thumb: pickBg(b.color || '#e6e3dc'), name: b.name, sub: pickSub(b.shop, b.code, pickEach(b.price, `a ${uVol(b.tinL)} tin`)) }} />
      {own && b.url && <><RoomNote><RoomShopLink url={b.url} itemRef={b.ref} /></RoomNote><RoomDisclosure url={b.url} itemRef={b.ref} /></>}
      <RoomNum label="Coats" min={1} max={4} int value={b.coats} onChange={(n) => { f.base.coats = n; changed(true); }} ga="fbasecoats" />
      <Typography>{plan.text}</Typography>
      {plan.cost !== null && <RoomPrice v={plan.cost} />}
      <RoomNote>Across the whole home, on every wall papered with this base, windows and doors left out. {own ? 'Coverage and tin size from the shop.' : `Any paint: ${uCover(10)} and ${uVol(4)} tins assumed${paints.length ? '; pick a shop’s paint for its own coverage and price' : ''}.`}</RoomNote>
    </RoomBox>
  );
}

/* ---------- Mouldings from shops ---------- */
/* A shop's moulding for the panel frames or the rail, and how many strips of it the whole home needs. which: 'fmould' | 'railmould'. */
function wallPickMould(which) {
  const r = studio.room, cfg = r.walls[studio.wall], fr = curFrame(), was = which === 'fmould' ? fr && fr.moulding : cfg.railM;     // a moulding no longer listed stays until another is picked
  pickMaterial({ kind: 'moulding', title: which === 'fmould' ? (fr && fr.style === 'arch' ? 'Moulding for the arch' : 'Moulding for the frame') : 'Rail moulding', cur: was && was.ref,
    none: ['Any moulding, not from a shop', 'Kobo draws a plain one and leaves it out of the shopping list'],
    onPick: (p) => {
      const m = p ? cleanMoulding({ ref: p.ref, name: p.name, shop: p.shop, url: p.url, price: p.price, ...p.moulding }) : null;
      if (which === 'fmould') { if (fr) fr.moulding = m; } else cfg.railM = m;
      changed(true);
    } });
}
function WallMouldPick({ which, cur }) {
  const list = allProducts().filter(p => p.kind === 'moulding' && p.moulding);
  const listed = cur && list.some(p => p.ref === cur.ref);
  const plan = cur && mouldingPlan(studio.home.rooms, cur);
  return (
    <>
      <PickField onClick={() => wallPickMould(which)} ga="pickmould" empty={['Any moulding, not from a shop', pickIn(list.length, list.length === 1 ? 'moulding' : 'mouldings')]}
        cur={cur && { node: <ProfileSvg m={cur} color="#d8c3a0" />, name: cur.name + (listed ? '' : ' (no longer listed)'),
          sub: pickSub(cur.shop, `${mm(cur.face)} × ${mm(cur.depth)} mm`, pickEach(cur.price, 'a strip')) }} />
      {plan && (
        <RoomBox>
          <Typography>{plan.text}</Typography>
          {plan.cost !== null && <RoomPrice v={plan.cost} />}
          <RoomNote>Across the whole home: each side of a frame or an arch, and each rail stretch, cut from {uRun(cur.len, 2)} strips, corners mitred, {uMm(0.005)} lost a cut.{cur.url ? ' ' : ''}<RoomShopLink url={cur.url} itemRef={cur.ref} label="Shop ↗" /></RoomNote>
          <RoomDisclosure url={cur.url} itemRef={cur.ref} />
        </RoomBox>
      )}
    </>
  );
}
/* A moulding's or a rail's colour: a paint from the library (Kobo's or a shop's ready-made colours; its tins go on the shopping list),
   the colour it takes with none (auto: { color, name, sub }), or any colour typed in. The hex field is empty for the first two.
   onHex(hex, or null when emptied: allowEmpty); onPick opens the library. */
function WallTrimPaint({ paint, color, auto, onPick, onHex, allowEmpty, ga }) {
  const cur = paint ? { thumb: pickBg(color || paint.color), name: paint.name, sub: pickSub(paint.shop, paint.code, pickEach(paint.price, `a ${uVol(paint.tinL)} tin`)) }
    : color ? { thumb: pickBg(color), name: 'Your own colour', sub: `${color} · not from a shop` }
      : { thumb: pickBg(auto.color), name: auto.name, sub: auto.sub };
  return (
    <>
      <PickField onClick={onPick} cur={cur} ga={ga} />
      {paint && paint.url && <><RoomNote><RoomShopLink url={paint.url} itemRef={paint.ref} /></RoomNote><RoomDisclosure url={paint.url} itemRef={paint.ref} /></>}
      <WallHex value={paint ? '' : color || ''} onSet={(h) => onHex(h)} onEmpty={allowEmpty ? () => onHex(null) : undefined} ga={ga + '-hex'} />
      {paint && <WallPaintBox paint={paint} />}
    </>
  );
}

/* ---------- A wall ---------- */
/* What can be added to a wall or a part of it, as icons under its lines (each with a plus), and taking its mouldings off. */
function WallAddRow({ wid, part }) {
  const r = studio.room, cfg = r.walls[wid], split = cfg.layout === 'split', lk = !!r.lockMeasures;
  const acts = [];
  if (!part && !lk) for (const [k, n] of Object.entries(OP_KINDS)) acts.push([`Add a ${n.toLowerCase()}`, ROOM_OP_ICONS[k], () => roomAddOp(k, wid), 'opadd', false, true]);
  if (part || !split) {
    const key = part || 'lo';
    acts.push(roomFramesOn(r, wid, part).length ? ['Remove the mouldings', TrashIcon, () => wallFramesDel(wid, key), 'framesdel', true]
      : ['Add mouldings or panels', FrameIcon, () => wallFramesAdd(wid, key), 'framesadd', false, true]);
  }
  if (!part && split && !cfg.rail) acts.push(['Add a rail', SeparatorHorizontalIcon, () => wallRailSet(wid, true), 'railadd', false, true]);
  return (
    <>
      {!part && lk && <RoomNote><LockIcon size={12} style={{ marginRight: 4, verticalAlign: -1 }} aria-hidden="true" />The room’s measurements are locked, so no windows, doors or radiators can be added.</RoomNote>}
      <RoomActs acts={acts} />
    </>
  );
}
/* A part filled with mouldings, linked to one another; or all of them taken off. */
function wallFramesAdd(wid, key) {
  const r = roomCtx(), cfg = r.walls[wid]; if (!cfg || !cfg[key]) return;
  const back = cfg.layout === 'split' ? `part:${wid}:${key}` : 'wall:' + wid;
  const added = fillFrames(r, wid, key, { style: 'mould' });
  if (!added.length) { toast('There’s no room for mouldings on this part of the wall.'); return; }
  r.frames.push(...added); roomGo(back); changed(true);
  toast(added.length > 1 ? `${added.length} mouldings added, linked: change one and they all change.` : 'A moulding added.');
}
function wallFramesDel(wid, key) {
  const r = roomCtx(), cfg = r.walls[wid]; if (!cfg || !cfg[key]) return;
  const split = cfg.layout === 'split', back = split ? `part:${wid}:${key}` : 'wall:' + wid;
  const gone = new Set(roomFramesOn(r, wid, split ? key : null));
  r.frames = r.frames.filter(f => !gone.has(f)); roomGo(back); changed(true);
}
function wallRailSet(wid, on) {
  const r = studio.room; if (!r.walls[wid]) return;
  r.walls[wid].rail = on; changed(true); roomGo(on ? 'rail:' + wid : 'wall:' + wid);
}
/* The other walls take this one's finish and its mouldings, linked to these. */
function wallToAll(wid) {
  const r = roomCtx(), cfg = r.walls[wid], mine = r.frames.filter(f => f.wall === wid);
  r.frames = mine.slice();
  for (const w of WALL_IDS) if (w !== wid) {
    r.walls[w] = JSON.parse(JSON.stringify(cfg));
    for (const f of mine) { const c = JSON.parse(JSON.stringify(f)); c.id = newId('f'); c.wall = w; copyLinked(f, c, r); r.frames.push(c); }
  }
  changed(true); toast('All four walls now match this one. Undo, at the top, puts them back.');
}
/* A wall: how it's laid out (one part, or split in two at a height), its finish when it's one part, and what's on it. */
function WallEditor({ wid }) {
  const r = studio.room, cfg = r.walls[wid], split = cfg.layout === 'split', kids = roomWallKidsList(r, wid);
  return (
    <RoomPage kind="wall" acts={[
      ['Zoom to this wall', ZoomInIcon, () => flyTo(wid), 'wallzoom'],
      ['Whole room', ZoomOutIcon, () => { setMode('3d'); resetView(true); }, 'wallroom'],
      ['Project this wall', ProjectorIcon, () => openProjector(r, wid), 'wallproject'],
      ['Use this wall on all four walls', RepeatIcon, () => wallToAll(wid), 'allwalls']]}
    sections={[
      ['layout', 'Layout', LayoutTemplateIcon, (
        <>
          <RoomIconChoice label="Layout" value={split ? 'split' : 'whole'} options={[['whole', 'One part', RectangleHorizontalIcon], ['split', 'Split in two', Rows2Icon]]} ga="layout"
            onChange={(v) => { cfg.layout = v; if (v === 'split') studio.part = 'hi'; changed(true); }} />
          {split && <RoomLen label="Split height" value={cfg.split} min={0.2} max={r.h - 0.1} onChange={(v) => { cfg.split = v; changed(true); }} ga="split" />}
          {split && <RoomNote>Each part has its own finish: open it under On this wall.</RoomNote>}
        </>
      )],
      !split && ['finish', 'Finish', LayersIcon, <WallFinish f={cfg.lo.f} wall />],
      ['on', 'On this wall', ListIcon, (
        <>
          {kids.length ? <List disablePadding sx={{ mx: -4 }}>{kids}</List> : <RoomNote>Nothing yet.</RoomNote>}
          <WallAddRow wid={wid} />
        </>
      )],
    ]} />
  );
}
/* One part of a split wall: its finish and its mouldings. */
function WallPartEditor({ wid, part }) {
  const r = studio.room, z = r.walls[wid][part], fr = roomFramesOn(r, wid, part).map(f => <RoomNodeRow key={f.id} node={'frame:' + f.id} pic={{ icon: FrameIcon }} name={roomFrameName(f, r)} sub={roomFrameSub(f)} />);
  return (
    <RoomPage kind="part" sections={[
      ['finish', 'Finish', LayersIcon, <WallFinish f={z.f} wall />],
      ['on', 'On this part', ListIcon, (
        <>
          {fr.length > 0 ? <List disablePadding sx={{ mx: -4 }}>{fr}</List> : <RoomNote>Nothing yet.</RoomNote>}
          <WallAddRow wid={wid} part={part} />
        </>
      )],
    ]} />
  );
}

/* ---------- A moulding ---------- */
/* At the top right of a frame's or an arch's page: what its strips cost, for it and its linked copies, cut as How it's made cuts
   them, when the shop's moulding has a price. Painted and padded panels aren't made from strips. */
function WallFrameCost({ f }) {
  if (f.style !== 'mould' && f.style !== 'arch') return null;
  const n = roomLinkCount(f), total = frameStripCost(f, n);
  if (!(total > 0)) return null;
  return (
    <Stack spacing={0.5} sx={{ alignItems: 'flex-end', flexShrink: 0, pt: 1 }}>
      <RoomPrice v={total} />
      {n > 1 && <Typography variant="caption" color="text.secondary">{n === 2 ? 'for both' : `for all ${n}`}</Typography>}
    </Stack>
  );
}
const WALL_FRAME_NOTES = { mould: 'Strips of moulding, mitred at the corners.', arch: 'Strips of moulding around a round top.', soft: 'Padded panels, covered in fabric.',
  tops: 'Painted panels with a round top.' };
/* Its size and place: kept inside the wall and the room; its linked copies follow (changed syncs them). */
function wallSetFrame(f, k, v) {
  const r = roomCtx(), len = frameLen(r, f.wall);
  if (k === 'w') f.w = Math.min(v, len); else if (k === 'h') f.h = Math.min(v, r.h); else f[k] = v;
  f.u = clamp(f.u, 0, Math.max(0, len - f.w)); f.v = clamp(f.v, 0, Math.max(0, r.h - f.h));
  changed(true);
}
/* A copy of this moulding, linked to it or on its own, in the nearest free space on its wall. */
function wallCopyFrame(f, linked) {
  const r = roomCtx(), { c, fits } = copyFrame(r, f, linked);
  roomGo('frame:' + c.id); changed(true);
  toast(!fits ? 'No free room on this wall: the copy is on top of the original. Drag it where it goes.'
    : linked ? 'A linked copy, in the nearest free space: change one and they all change.' : 'A copy of its own, in the nearest free space.');
}
function wallPickFrameColour(f) {
  pickMaterial({ kind: 'paint', title: f.style === 'tops' ? 'Paint for the panel' : 'Paint for the moulding', list: readyPaints(), cur: f.paint ? f.paint.ref : f.mould ? 'own' : null,
    none: ['Same as the wall', 'It takes the colour of the wall around it; not on the shopping list'],
    onPick: (p) => { f.paint = p ? shopPaint(p) : null; f.mould = f.paint && f.paint.color; if (!f.mould) f.paint = f.mould = null; changed(true); } });
}
/* One moulding, in sections: its kind, the shop's moulding, its colour, its size and place (its own), and what's inside it; copying
   and removing it are at the top. All but its place it shares with the copies linked to it. A padded panel is fabric, so its colour
   is any colour rather than a paint; a painted panel is its own inside, so its paint sits with the switch for a finish of its own. */
function WallFrameEditor({ id }) {
  const f = curFrame(); if (!f || f.id !== id) return null;
  const r = studio.room, n = roomLinkCount(f), soft = f.style === 'soft', tops = f.style === 'tops', part = r.walls[f.wall][roomPartOf(r, f)];
  const inside = (off) => (
    <>
      <FormControlLabel label="Its own finish" sx={{ ml: 0 }}
        control={<Switch checked={!!f.inner} onChange={(e) => { f.inner = e.target.checked ? defaultFinish({ color: '#d9a195' }) : null; changed(true); }} slotProps={{ input: { 'data-ga': 'kinner' } }} />} />
      {f.inner ? <WallFinish f={f.inner} /> : off && <RoomNote>{off}</RoomNote>}
    </>
  );
  const colour = (
    <WallTrimPaint paint={f.paint} color={f.mould} ga="pickkpaint" allowEmpty onPick={() => wallPickFrameColour(f)} onHex={(h) => { f.mould = h || null; f.paint = null; changed(true); }}
      auto={{ color: frameColor({ ...f, mould: null }, part), name: 'Same as the wall', sub: tops ? 'A shade darker than the wall around it' : 'The colour of the wall around it' }} />
  );
  const len = frameLen(r, f.wall), strips = f.style === 'mould' || f.style === 'arch';
  const how = f.style === 'mould' && <Button variant="outlined" size="small" startIcon={<HammerIcon size={15} />} onClick={() => openAssembly(frameKit(f, n, roomFrameName(f)))} data-ga="khow">See how it’s made</Button>;
  return (
    <RoomPage kind="frame" aside={<WallFrameCost f={f} />} lead={how}
      note={n > 1 && `Linked with ${n - 1} other${n === 2 ? '' : 's'}: its kind, moulding, colour, size and inside are theirs too, so a change here changes them all; its place is its own.`}
      acts={[
        ['Duplicate', CopyPlusIcon, () => wallCopyFrame(f, false), 'kdup'],
        ['Linked copy', LinkIcon, () => wallCopyFrame(f, true), 'klink'],
        n > 1 && ['Unlink', UnlinkIcon, () => { f.link = newId('k'); changed(false); toast('Unlinked: this one changes on its own now.'); }, 'kunlink'],
        ['Remove', TrashIcon, () => { const back = roomParent(studio.node); r.frames = r.frames.filter(x => x !== f); roomGo(back); changed(true); }, 'kdel', true]]}
      sections={[
        ['kind', 'Kind', FrameIcon, (
          <>
            <RoomIconChoice label="Kind" value={f.style} options={roomWithIcons(FRAME_STYLES, FRAME_ICONS)} ga="kstyle" onChange={(k) => { f.style = k; changed(true); }} />
            <RoomNote>{WALL_FRAME_NOTES[f.style]}</RoomNote>
          </>
        )],
        strips && ['moulding', 'Moulding', SwatchBookIcon, (
          <>
            <WallMouldPick which="fmould" cur={f.moulding} />
            {f.style === 'arch' && <RoomNote>The round top is counted as one piece, its length along the curve. A stiff moulding won’t bend that far: use a flexible one of the same profile, or make the top from short pieces.</RoomNote>}
          </>
        )],
        soft ? ['colour', 'Fabric', PaletteIcon, <WallSwatches current={f.mould} auto ga="kcolor" onSet={(h) => { f.mould = h || null; f.paint = null; changed(true); }} />, 'Fabric colour']
          : tops ? ['colour', 'Panel', PaletteIcon, <>{inside(null)}{!f.inner && colour}</>]
            : ['colour', 'Colour', PaletteIcon, colour],
        ['size', 'Size', MoveIcon, (
          <>
            <RoomPair>
              <RoomLen label="Width" value={f.w} min={0.05} max={15} style="in" onChange={(v) => wallSetFrame(f, 'w', v)} ga="kdim" />
              <RoomLen label="Height" value={f.h} min={0.05} max={5} style="in" onChange={(v) => wallSetFrame(f, 'h', v)} ga="kdim" />
              <RoomLen label="From the left" value={f.u} min={0} max={Math.max(len, 0)} onChange={(v) => wallSetFrame(f, 'u', v)} ga="kpos" />
              <RoomLen label="From the floor" value={f.v} min={0} max={r.h} onChange={(v) => wallSetFrame(f, 'v', v)} ga="kpos" />
            </RoomPair>
            <RoomNote>“From the left” is measured facing the wall. You can also drag it in the room, along this wall or onto another.</RoomNote>
          </>
        ), 'Size and place'],
        strips && ['inside', 'Inside', SquareSquareIcon, inside('Off, the wall shows inside it.')],
      ]} />
  );
}

/* ---------- The rail ---------- */
/* The rail where a split wall changes finish: its shape, then its moulding and its colour. */
function WallRailEditor({ wid }) {
  const cfg = studio.room.walls[wid];
  return (
    <RoomPage kind="rail" acts={[['Remove the rail', TrashIcon, () => wallRailSet(wid, false), 'raildel', true]]}
      sections={[
        ['shape', 'Shape', SplineIcon, <RoomIconChoice label="Shape" value={cfg.railStyle} options={roomWithIcons(RAIL_STYLES, RAIL_ICONS)} ga="railStyle" onChange={(k) => { cfg.railStyle = k; changed(true); }} />],
        cfg.railStyle === 'straight' && ['moulding', 'Moulding', SwatchBookIcon, <WallMouldPick which="railmould" cur={cfg.railM} />],
        ['colour', 'Colour', PaletteIcon, (
          <WallTrimPaint paint={cfg.trimPaint} color={cfg.trim} ga="picktrim" auto={{ color: '#fbfbf9', name: 'Like the skirting board', sub: 'White · not from a shop' }}
            onHex={(h) => { cfg.trim = h || null; cfg.trimPaint = null; changed(true); }}
            onPick={() => pickMaterial({ kind: 'paint', title: 'Paint for the rail', list: readyPaints(), cur: cfg.trimPaint ? cfg.trimPaint.ref : cfg.trim ? 'own' : null,
              none: ['Like the skirting board', 'White, as Kobo draws the skirting; not on the shopping list'],
              onPick: (p) => { cfg.trimPaint = p ? shopPaint(p) : null; cfg.trim = cfg.trimPaint && cfg.trimPaint.color; if (!cfg.trim) cfg.trimPaint = cfg.trim = null; changed(true); } })} />
        )],
      ]} />
  );
}
