/* =====================================================================
   The Room tab: the room as a tree, and each line's page. The tree shows the room, its floor, its four walls with what's on each
   (windows, doors, radiators, mouldings, the rail, the two parts of a split wall) and its furniture. Each line opens its own page
   (studio.node): 'room', 'floor', 'furniture', 'wall:<wid>', 'part:<wid>:<hi|lo>', 'frame:<id>' (a moulding), 'rail:<wid>',
   'op:<id>'; null is the tree. Wall pages (and a moulding's) set studio.wall and studio.part, which the wall editors read
   (walls.jsx). Furniture opens its own panel, as when it's tapped in the room (props.jsx). The material picker is in pickers.jsx.
   Every edit goes through changed(rebuild) (studio.jsx): it saves, records undo and redraws.
   ===================================================================== */
const ROOM_PART_NAMES = { hi: 'Top part', lo: 'Bottom part' };
const ROOM_OP_ICONS = { window: AppWindowIcon, door: DoorOpenIcon, radiator: HeaterIcon };

/* ---------- Which page is open ---------- */
const curFrame = () => { const n = studio && studio.node; return n && n.startsWith('frame:') && studio.room ? studio.room.frames.find(f => f.id === n.slice(6)) || null : null; };
/* The room the studio works on, ready for the engine's wall helpers. */
function roomCtx() { const r = studio && studio.room; if (r) ctx(r); return r; }
/* A page's way back: an opening or a moulding to its wall (or part), a part or the rail to its wall, the rest to the tree. */
function roomParent(n) {
  const [k, a] = n.split(':'), r = studio.room;
  if (k === 'op') { const o = r.openings.find(x => x.id === a); return o ? 'wall:' + o.wall : null; }
  if (k === 'frame') { const f = r.frames.find(x => x.id === a); return f ? (r.walls[f.wall].layout === 'split' ? `part:${f.wall}:${roomPartOf(r, f)}` : 'wall:' + f.wall) : null; }
  if (k === 'part' || k === 'rail') return 'wall:' + a;
  return null;
}
function nodeName(n) {
  const [k, a, b] = n.split(':'), r = studio.room;
  if (k === 'room') return 'Name and size';     // the crumb above it already says the room's name
  if (k === 'wall') return WALL_NAMES[a];
  if (k === 'part') return `${ROOM_PART_NAMES[b]} of the ${WALL_NAMES[a].toLowerCase()}`;
  if (k === 'frame') { const f = r.frames.find(x => x.id === a); return f ? roomFrameName(f) : ''; }
  if (k === 'op') { const o = r.openings.find(x => x.id === a); return o ? OP_KINDS[o.kind] : ''; }
  return { floor: 'Floor', furniture: 'Furniture', rail: 'Rail' }[k] || '';
}
/* A node that no longer exists (a window removed, a wall no longer split) falls back to the nearest one that does. */
function roomValidNode(n) {
  if (!n) return null;
  const [k, a] = n.split(':'), r = studio.room;
  if (k === 'op') return r.openings.some(o => o.id === a) ? n : null;
  if (k === 'frame') return r.frames.some(f => f.id === a) ? n : null;
  if (!['part', 'rail', 'wall'].includes(k)) return ['room', 'floor', 'furniture'].includes(k) ? n : null;
  if (!r.walls[a]) return null;
  const split = r.walls[a].layout === 'split';
  if (k === 'part') return split ? n : 'wall:' + a;
  if (k === 'rail') return split && r.walls[a].rail ? n : 'wall:' + a;
  return n;
}
/* Opens a page (studio.jsx calls it on every draw, and the engine's taps on a wall, window or moulding too). */
function setNode(n) {
  const st = studio; if (!st) return;
  const r = st.room;
  n = r ? roomValidNode(n) : null;
  st.node = n;
  if (!n) return;
  const [k, a, b] = n.split(':'), fr = k === 'frame' && r.frames.find(f => f.id === a);
  const wid = k === 'op' ? r.openings.find(o => o.id === a).wall : fr ? fr.wall : r.walls[a] ? a : null;
  if (wid) { st.wall = wid; st.part = r.walls[wid].layout !== 'split' ? 'lo' : fr ? roomPartOf(r, fr) : b === 'hi' || b === 'lo' ? b : st.part || 'hi'; }
}
/* Goes to a page (null: the tree), and shows it from its top. */
function roomGo(n) { setNode(n); studio.tab = 'room'; studio.paneTop = (studio.paneTop || 0) + 1; render(); }

/* Tint the wall (or the part of it) whose page is open: a wall, one of its parts, its rail, or a window on it; or just the moulding
   whose page it is. Nothing on the tree, the other pages, or with Measure or Paint on. */
function syncWallMark() {
  const st = studio, r = st && st.room, k = st && st.node ? st.node.split(':')[0] : '';
  if (!r || st.mode !== 'edit' || st.tab !== 'room' || !['wall', 'part', 'frame', 'rail', 'op'].includes(k) || tool !== 'select') { showWall(null); return; }
  const fr = curFrame();
  if (fr) { showWall({ r, wid: fr.wall, z0: fr.v, z1: fr.v + fr.h, u0: fr.u, u1: fr.u + fr.w }); return; }
  const cfg = r.walls[st.wall], sp = Math.min(cfg.split, r.h);
  const [z0, z1] = k === 'part' && cfg.layout === 'split' ? (st.part === 'hi' ? [sp, r.h] : [0, sp]) : [0, r.h];
  showWall({ r, wid: st.wall, z0, z1 });
}

/* ---------- What a line says ---------- */
/* What a finish is, in a few words. */
function roomFinishText(f) {
  if (f.type === 'image') return f.img ? `Wallpaper · ${f.img.name}` : 'Wallpaper, none chosen';
  if (f.type === 'film') return f.film ? `Adhesive film · ${f.film.name}` : 'Adhesive film, none chosen';
  if (f.type === 'pattern') return `Pattern · ${PATTERNS[f.pattern]}`;
  const what = f.type === 'panel' ? 'Panelling' : 'Paint', pre = PRESETS.find(([, c]) => c === String(f.color).toLowerCase());
  return `${what} · ${f.paint ? f.paint.name + (f.paint.mix && f.paint.code ? ' ' + f.paint.code : '') : pre ? pre[0] : f.color}`;
}
/* Its picture, as a thumb's sx: the wallpaper or the colour. */
const roomFinishPic = (f) => ({ sx: f.type === 'image' && f.img ? pickImg(blobSrc(f.img.src))
  : f.type === 'film' && f.film ? (f.film.src ? pickImg(blobSrc(f.film.src)) : catSwatch(f.film.surface, f.film.color)) : pickBg(f.color) });
const roomPartOf = (r, f) => (r.walls[f.wall].layout === 'split' && f.v + f.h / 2 > Math.min(r.walls[f.wall].split, r.h) ? 'hi' : 'lo');
/* The mouldings on a wall, or on one part of a split wall (key), left to right. */
function roomFramesOn(r, wid, key) {
  const split = r.walls[wid].layout === 'split';
  return r.frames.filter(f => f.wall === wid && (!split || !key || roomPartOf(r, f) === key)).sort((a, b) => a.u - b.u || a.v - b.v);
}
const roomLinkCount = (f) => studio.home.rooms.reduce((t, r) => t + r.frames.filter(g => g.link === f.link).length, 0);
/* "Frame 2": its kind, and its place among the wall's mouldings from the left. */
const roomFrameName = (f, r = studio.room) => `${FRAME_NAMES[f.style]} ${roomFramesOn(r, f.wall).indexOf(f) + 1}`;
const roomFrameSub = (f) => { const n = roomLinkCount(f); return `${uDims(f.w, f.h)}${n > 1 ? ` · ${n} linked` : ''}`; };
/* Its linked copies, in every room of the home, take its kind, size, moulding, colour and inside (their places stay their own). */
function syncLinked(f) {
  for (const r of studio.home.rooms) for (const g of r.frames) if (g !== f && g.link === f.link) copyLinked(f, g, r);
}
const roomRailText = (cfg) => (RAIL_STYLES.find(([k]) => k === cfg.railStyle) || ['', 'Rail'])[1] + (cfg.railStyle === 'straight' && cfg.railM ? ` · ${cfg.railM.name}` : '');
const roomOpText = (o) => `${uDims(o.w, o.h)}, ${uLen(o.off)} from the left`;
/* A wall's finish: once when both parts of a split wall have the same one. */
function roomWallText(cfg) {
  if (cfg.layout !== 'split') return roomFinishText(cfg.lo.f);
  const hi = roomFinishText(cfg.hi.f), lo = roomFinishText(cfg.lo.f);
  return hi === lo ? hi : `${hi}, over ${lo.toLowerCase()}`;
}
const roomPieces = (r) => plural(pieceCount(r), 'piece');
/* A page's gist, as its line in the tree says it (the sheet's line shows it when the sheet rests low). */
function nodeSummary(n) {
  const [k, a, b] = n.split(':'), r = studio.room, cfg = r.walls[a];
  if (k === 'room') return `${sizeText(r)} · ${uLen(r.h)} high`;
  if (k === 'floor') return r.flooring ? r.flooring.name : FLOORS[r.floor][0];
  if (k === 'furniture') return pieceCount(r) ? roomPieces(r) : 'None yet';
  if (k === 'op') { const o = r.openings.find(x => x.id === a); return o ? roomOpText(o) : ''; }
  if (k === 'wall') return cfg ? roomWallText(cfg) : '';
  if (k === 'frame') { const f = curFrame(); return f ? roomFrameSub(f) : ''; }
  if (!cfg) return '';
  if (k === 'part') return cfg[b] ? roomFinishText(cfg[b].f) : '';
  if (k === 'rail') return roomRailText(cfg);
  return '';
}

/* ---------- Small parts the Room tab's pages share ---------- */
const RoomNote = ({ children, sx }) => <Typography variant="body2" color="text.secondary" sx={sx}>{children}</Typography>;
/* A group of a page: a line above it and its name in small capitals; no title: the line alone (a closing row of buttons). */
function RoomSec({ title, children }) {
  return (
    <Stack spacing={3} sx={{ pt: 4, borderTop: 1, borderColor: 'divider' }}>
      {title && <Typography variant="subtitle2" color="text.secondary">{title}</Typography>}
      {children}
    </Stack>
  );
}
/* A boxed result: what a choice means for the shopping list. */
function RoomBox({ title, children }) {
  return (
    <Stack spacing={2} sx={{ p: 3, border: 1, borderColor: 'divider', borderRadius: 2.5 }}>
      {title && <Typography variant="subtitle1" sx={{ fontSize: 14 }}>{title}</Typography>}
      {children}
    </Stack>
  );
}
const RoomPrice = ({ v }) => <Num sx={{ color: 'secondary.main', fontWeight: 700 }}>{euro(v)}</Num>;
/* One or more buttons side by side, wrapping. */
const RoomButtons = ({ children }) => <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>{children}</Box>;
/* Icons Lucide doesn't have, drawn its way (24 × 24, a 2 px round stroke): an arch, and the four shapes of a rail. */
const roomLineIcon = (d) => function LineIcon({ size = 24, style }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={style}><path d={d} /></svg>;
};
const ArchShapeIcon = roomLineIcon('M6 21V10a6 6 0 0 1 12 0v11M4 21h16');
const RAIL_ICONS = { straight: roomLineIcon('M3 10h18M3 14h18'), scallop: roomLineIcon('M3 16v-3a3 3 0 0 1 6 0a3 3 0 0 1 6 0a3 3 0 0 1 6 0v3z'),
  'scallop-down': roomLineIcon('M3 8v3a3 3 0 0 0 6 0a3 3 0 0 0 6 0a3 3 0 0 0 6 0V8z'), wave: roomLineIcon('M2 12q2.5-4 5 0t5 0t5 0t5 0') };
/* One icon, one meaning, across the studio: an icon here is never also a tool, a section or another choice (the sofa is furniture,
   the square a moulding, the paint roller a paint finish, the grid the plan view). */
const FRAME_ICONS = { mould: SquareIcon, arch: ArchShapeIcon, soft: SquircleIcon, tops: PaintbrushIcon };
const FIN_ICONS = { paint: PaintRollerIcon, pattern: ShapesIcon, panel: Columns4Icon, image: WallpaperIcon, film: StickyNoteIcon };
const roomWithIcons = (list, icons) => list.map(([k, n]) => [k, n, icons[k]]);
/* A choice among a few, as a row of icons named by their tooltips (UI_CONTROLS.md, inputs). A phone has no hover, so the chosen
   one's name stays beside the label. options: [key, name, Icon]. */
function RoomIconChoice({ label, value, options, onChange, ga }) {
  const cur = options.find(o => o[0] === value);
  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">{label}: <Box component="span" sx={{ color: 'text.primary', fontWeight: 700 }}>{cur ? cur[1] : ''}</Box></Typography>
      <Box role="group" aria-label={label} sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
        {options.map(([k, n, Ic]) => {
          const on = k === value;
          return (
            <Tooltip key={k} title={n}>
              <ButtonBase aria-label={n} aria-pressed={on} onClick={() => { if (!on) onChange(k); }} data-ga={ga}
                sx={{ width: 46, height: 44, borderRadius: '10px', border: 1, borderColor: on ? 'primary.main' : 'divider', boxShadow: on ? `inset 0 0 0 1px ${K.accent}` : 'none',
                  bgcolor: on ? 'primary.light' : 'background.paper', color: on ? 'primary.main' : 'text.primary', '&:hover': { bgcolor: on ? 'primary.light' : K.surface2 } }}>
                <Ic size={20} />
              </ButtonBase>
            </Tooltip>
          );
        })}
      </Box>
    </Stack>
  );
}
/* What an "add" button adds, with a small plus at its corner. */
const RoomAddIcon = ({ Ic }) => (
  <Box component="span" sx={{ position: 'relative', display: 'inline-flex' }}>
    <Ic size={18} />
    <Box component="span" sx={{ position: 'absolute', right: -6, bottom: -5, width: 12, height: 12, borderRadius: '50%', bgcolor: 'background.paper', display: 'grid', placeItems: 'center' }}>
      <PlusIcon size={10} strokeWidth={3} />
    </Box>
  </Box>
);
/* Several actions side by side, as icons named by their tooltips and aria-labels. lead: a text button before them (the page's
   main one), set apart by a line; tail: one that draws itself (a remove that asks twice). acts: [label, Icon, onClick, ga, danger,
   add], falsy ones left out; add puts a plus on the icon of what it adds. */
function RoomActs({ acts = [], lead, tail }) {
  const list = acts.filter(Boolean);
  if (!list.length && !lead && !tail) return null;
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
      {lead}
      {lead && (list.length > 0 || tail) && <Divider orientation="vertical" flexItem sx={{ my: 2, mx: 1 }} />}
      {list.map(([label, Ic, onClick, ga, danger, add]) => (
        <Tooltip key={label} title={label}>
          <IconButton aria-label={label} onClick={onClick} data-ga={ga} sx={{ width: 44, height: 44, color: danger ? 'error.main' : 'text.primary' }}>
            {add ? <RoomAddIcon Ic={Ic} /> : <Ic size={18} />}
          </IconButton>
        </Tooltip>
      ))}
      {tail}
    </Box>
  );
}
/* Two fields side by side. */
const RoomPair = ({ children }) => <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 3 }}>{children}</Box>;
/* A small lock beside the name of what's locked. */
const RoomLock = ({ on }) => (on ? <LockIcon size={12} role="img" aria-label="Locked" style={{ marginRight: 4, verticalAlign: -1 }} /> : null);
/* A link to the shop, with Kobo's affiliate tracking for its website (buyLink, catalog.js); marked sponsored when it has some. */
function RoomShopLink({ url, itemRef, label = 'See it in the shop ↗' }) {
  if (!url) return null;
  const { href, sponsored } = buyLink(url, itemRef);
  return <Link href={href} target="_blank" rel={sponsored ? 'sponsored noopener' : 'noopener'} data-ga="shop-link">{label}</Link>;
}
/* Under a single shop link: its disclosure, when it earns a commission. */
function RoomDisclosure({ url, itemRef }) {
  const b = url && buyLink(url, itemRef);
  return b && b.sponsored ? <RoomNote>{b.disclosure || 'Some shop links earn Kobo a commission, at no extra cost to you.'}</RoomNote> : null;
}
/* A length: a number of cm, or in imperial text (readLen). Live: the model follows as you type, each time it reads as a length
   between min and max (LenField, studio.jsx). blur: only when you leave the field or press Enter, for changes that move things
   about (a room's size clamps the furniture, which typing "1200" would do at "120"). disabled: shown, not changeable. */
function RoomLen({ blur, disabled, ...p }) {
  if (blur || disabled) return <RoomLenField disabled={disabled} {...p} />;
  return <LenField {...p} />;
}
function RoomLenField({ label, value, onChange, min, max, style, ga, disabled }) {
  const shown = imperial() ? uLen(value, style) : String(cm(value));
  const [v, setV] = useState(shown), [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setV(shown); }, [shown, focused]);
  const commit = () => {
    const m = readLen(v);
    if (Number.isFinite(m) && (min === undefined || m >= min - 1e-9) && (max === undefined || m <= max + 1e-9) && Math.abs(m - value) > 1e-6) onChange(m);
  };
  return (
    <TextField label={label} value={v} disabled={disabled} onChange={(e) => setV(e.target.value)} onFocus={() => setFocused(true)}
      onBlur={() => { commit(); setFocused(false); }} onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }} title={imperial() ? LEN_TIP : undefined}
      slotProps={{ htmlInput: imperial() ? { inputMode: 'text', autoComplete: 'off', spellCheck: false, 'data-ga': ga } : { inputMode: 'decimal', type: 'number', 'data-ga': ga },
        input: imperial() ? undefined : { endAdornment: <InputAdornment position="end">cm</InputAdornment> } }} />
  );
}
/* A plain number (coats, a percentage), as you type, between min and max. */
function RoomNum({ label, value, onChange, min, max, unit, int, ga }) {
  const [v, setV] = useState(String(value)), [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setV(String(value)); }, [value, focused]);
  const take = (t) => {
    setV(t);
    const n = Number(t);
    if (t.trim() !== '' && Number.isFinite(n) && n >= min && n <= max && (!int || Number.isInteger(n))) onChange(n);
  };
  return (
    <TextField label={label} value={v} onChange={(e) => take(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      slotProps={{ htmlInput: { inputMode: 'decimal', type: 'number', min, max, 'data-ga': ga }, input: unit ? { endAdornment: <InputAdornment position="end">{unit}</InputAdornment> } : undefined }} />
  );
}

/* ---------- The Room tab ---------- */
function RoomPane() {
  const r = studio && studio.room;
  if (!r) return null;
  return studio.node ? <RoomNodePage n={studio.node} /> : <RoomTree />;
}
/* A picture on a line: a Lucide icon, or a finish's or a piece's own picture (pic.sx). */
function RoomThumb({ pic, size = 36 }) {
  const Ic = pic.icon;
  return (
    <Box aria-hidden="true" sx={{ width: size, height: size, borderRadius: '6px', flexShrink: 0, display: 'grid', placeItems: 'center', bgcolor: 'grey.100', color: 'text.secondary', border: 1, borderColor: 'divider', ...pic.sx }}>
      {Ic && <Ic size={18} />}
    </Box>
  );
}
/* One line of the tree: a picture, a name and a summary; it opens its page. Names come from storage: React text. */
function RoomNodeRow({ node, pic, name, sub }) {
  return (
    <ListItemButton onClick={() => roomGo(node)} data-ga="node" sx={{ borderRadius: 2, gap: 3, py: 1, minHeight: 52 }}>
      <RoomThumb pic={pic} />
      <ListItemText primary={name} secondary={sub} sx={{ minWidth: 0, my: 0 }} slotProps={{ primary: { noWrap: true, sx: { fontWeight: 700 } }, secondary: { noWrap: true } }} />
      <ChevronRightIcon size={16} />
    </ListItemButton>
  );
}
const RoomGroup = ({ children }) => <Box sx={{ ml: 6, pl: 1, borderLeft: 1, borderColor: 'divider' }}>{children}</Box>;
/* What hangs on a wall, as lines: its windows, doors and radiators, then its parts and their mouldings (each its own line), then the rail. */
function roomWallKidsList(r, wid) {
  const cfg = r.walls[wid], split = cfg.layout === 'split', out = [];
  const frames = (key) => roomFramesOn(r, wid, key).map(f => <RoomNodeRow key={f.id} node={'frame:' + f.id} pic={{ icon: FrameIcon }} name={roomFrameName(f, r)} sub={roomFrameSub(f)} />);
  for (const o of r.openings.filter(x => x.wall === wid)) out.push(<RoomNodeRow key={o.id} node={'op:' + o.id} pic={{ icon: ROOM_OP_ICONS[o.kind] }} name={OP_KINDS[o.kind]} sub={roomOpText(o)} />);
  if (split) for (const key of ['hi', 'lo']) {
    out.push(<RoomNodeRow key={'p' + key} node={`part:${wid}:${key}`} pic={roomFinishPic(cfg[key].f)} name={ROOM_PART_NAMES[key]} sub={roomFinishText(cfg[key].f)} />);
    const f = frames(key); if (f.length) out.push(<RoomGroup key={'g' + key}>{f}</RoomGroup>);
  } else out.push(...frames());
  if (split && cfg.rail) out.push(<RoomNodeRow key="rail" node={'rail:' + wid} pic={{ icon: SeparatorHorizontalIcon }} name="Rail" sub={roomRailText(cfg)} />);
  return out;
}
/* A piece of furniture as a line: its picture, name and size; it selects it (its panel is props.jsx's). */
function RoomItemRow({ it }) {
  return (
    <ListItemButton onClick={() => selectItem(it.id)} selected={selId === it.id} aria-pressed={selId === it.id} data-ga="sel" sx={{ borderRadius: 2, gap: 3, py: 1, minHeight: 52 }}>
      <RoomThumb pic={{ sx: it.p.photo ? pickImg(assetSrc(it.p.photo)) : pickBg(it.p.color) }} />
      <ListItemText primary={it.p.name} sx={{ minWidth: 0, my: 0 }} slotProps={{ primary: { noWrap: true, sx: { fontWeight: 700 } }, secondary: { noWrap: true } }}
        secondary={<Num><RoomLock on={it.locked} />{uDims(it.p.w, it.p.d, it.p.h)}</Num>} />
    </ListItemButton>
  );
}
function RoomTree() {
  const r = studio.room, fl = r.flooring;
  return (
    <Stack spacing={3}>
      <List disablePadding sx={{ mx: -4 }}>
        <RoomNodeRow node="room" pic={{ icon: HouseIcon }} name={r.name} sub={`${sizeText(r)} · ${uLen(r.h)} high${r.lockMeasures ? ' · measurements locked' : ''}`} />
        <RoomNodeRow node="floor" pic={{ sx: fl ? (fl.src ? pickImg(blobSrc(fl.src)) : pickBg(fl.color)) : pickImg(pickFloorPic(r.floor)) }} name="Floor" sub={fl ? fl.name : FLOORS[r.floor][0]} />
        {WALL_IDS.map(wid => {
          const cfg = r.walls[wid], split = cfg.layout === 'split', kids = roomWallKidsList(r, wid);
          return (
            <Box key={wid}>
              <RoomNodeRow node={'wall:' + wid} pic={roomFinishPic(cfg[split ? 'hi' : 'lo'].f)} name={WALL_NAMES[wid]} sub={roomWallText(cfg)} />
              {kids.length > 0 && <RoomGroup>{kids}</RoomGroup>}
            </Box>
          );
        })}
        <RoomNodeRow node="furniture" pic={{ icon: SofaIcon }} name="Furniture" sub={pieceCount(r) ? roomPieces(r) : 'None yet'} />
        <RoomGroup>
          {r.items.map(it => <RoomItemRow key={it.id} it={it} />)}
          <Stack alignItems="flex-start" sx={{ pt: 1 }}>
            <Button size="small" startIcon={<PlusIcon size={16} />} onClick={() => pickFurnitureDialog()} data-ga="addfurn">Add furniture</Button>
            <Button size="small" startIcon={<PlusIcon size={16} />} onClick={() => addSpace()} data-ga="addspace">Find what fits a space</Button>
          </Stack>
        </RoomGroup>
      </List>
      <RoomNote>Tap a line to change it, or tap a wall or a piece of furniture in the room.</RoomNote>
    </Stack>
  );
}
/* A line's page, drawn by its editor through RoomPage. */
function RoomNodePage({ n }) {
  const [k, a, b] = n.split(':');
  return k === 'room' ? <RoomEditor /> : k === 'floor' ? <RoomFloor /> : k === 'furniture' ? <RoomFurniture /> : k === 'wall' ? <WallEditor wid={a} />
    : k === 'part' ? <WallPartEditor wid={a} part={b} /> : k === 'frame' ? <WallFrameEditor id={a} /> : k === 'rail' ? <WallRailEditor wid={a} /> : k === 'op' ? <RoomOpEditor id={a} /> : null;
}
/* A page of the Room tab: a way back, its name (aside at its right: a moulding's cost), a line about where it is, a note, its
   actions (RoomActs), then its sections. With more than one, a rail of them runs down the left (navigation, UI_CONTROLS.md) and
   only the one picked shows; each kind of page remembers its own while the studio is open (studio.sec), so going from one frame
   to the next keeps the section. sections: [key, label, Icon, body, title (the label when left out)], falsy ones left out. */
function RoomPage({ kind, aside, note, lead, acts, tail, sections }) {
  const st = studio, n = st.node, [k, a] = n.split(':'), r = st.room, par = roomParent(n);
  const sub = k === 'op' ? `On the ${WALL_NAMES[st.wall].toLowerCase()}`
    : k === 'frame' ? `On the ${WALL_NAMES[st.wall].toLowerCase()}${r.walls[st.wall].layout === 'split' ? ', ' + ROOM_PART_NAMES[st.part].toLowerCase() : ''}`
    : k === 'wall' ? `${uLen(wallLen(a))} long` : k === 'rail' ? `Along the ${WALL_NAMES[a].toLowerCase()}, ${uLen(Math.min(r.walls[a].split, r.h))} up` : '';
  const list = sections.filter(Boolean), sec = st.sec || (st.sec = {}), cur = list.find(s => s[0] === sec[kind]) || list[0];
  return (
    <Box sx={{ m: -5, flex: 1, display: 'flex', flexDirection: 'column' }}>
      <Stack spacing={1} sx={{ p: 5, pb: 4 }}>
        <Button size="small" startIcon={<ChevronLeftIcon size={16} />} onClick={() => roomGo(par)} data-ga="nodeback" sx={{ alignSelf: 'flex-start', ml: -2, color: 'text.secondary' }}>
          {par ? nodeName(par) : r.name}
        </Button>
        <Stack direction="row" spacing={3} sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <Typography variant="h3" component="h2" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{nodeName(n)}</Typography>
          {aside}
        </Stack>
        {sub && <RoomNote>{sub}</RoomNote>}
        {note && <RoomNote>{note}</RoomNote>}
        <Box sx={{ pt: 1, '&:empty': { display: 'none' } }}><RoomActs acts={acts} lead={lead} tail={tail} /></Box>
      </Stack>
      {list.length > 1 ? (
        <Box sx={{ flex: 1, display: 'flex', borderTop: 1, borderColor: 'divider' }}>
          <Box sx={{ width: 68, flexShrink: 0, borderRight: 1, borderColor: 'divider' }}>
            <Stack component="nav" aria-label="Parts of this page" spacing={1} sx={{ position: 'sticky', top: 0, py: 3, alignItems: 'center' }}>
              {list.map(([key, label, Ic]) => {
                const on = key === cur[0];
                return (
                  <ButtonBase key={key} onClick={() => { sec[kind] = key; render(); }} aria-current={on ? 'true' : undefined} data-ga={'sec-' + key}
                    sx={{ flexDirection: 'column', gap: 0.75, width: 64, py: 1, borderRadius: '10px', color: on ? 'primary.main' : 'text.secondary', fontSize: 11, fontWeight: on ? 700 : 600, lineHeight: 1.2, textAlign: 'center' }}>
                    <Box component="span" sx={{ width: 44, height: 28, borderRadius: 999, display: 'grid', placeItems: 'center', bgcolor: on ? 'primary.light' : 'transparent' }}><Ic size={19} /></Box>
                    {label}
                  </ButtonBase>
                );
              })}
            </Stack>
          </Box>
          <Stack spacing={3} sx={{ flex: 1, minWidth: 0, p: 4, pb: 5 }}>
            <Typography variant="subtitle2" component="h3" color="text.secondary">{cur[4] || cur[1]}</Typography>
            {cur[3]}
          </Stack>
        </Box>
      ) : cur ? <Stack spacing={3} sx={{ flex: 1, px: 5, pt: 4, pb: 5, borderTop: 1, borderColor: 'divider' }}>{cur[3]}</Stack> : null}
    </Box>
  );
}

/* ---------- The room: its name and size, and the lock on its measurements ---------- */
/* Locked, its size, its place in the home's plan and its windows, doors and radiators can't be dragged or changed (nor the room
   removed), so nothing measured moves by accident. Its finishes, mouldings and furniture stay free; each piece has a lock of its own. */
function roomSetName(v) {
  const r = studio.room; if (!v.trim()) return;
  r.name = v.slice(0, 60);
  if (studio.home.rooms.length === 1) studio.home.name = r.name;
  changed(false);
}
function roomSetDim(k, v) {
  const r = roomCtx();
  r[k] = v;
  Object.assign(r, cleanRoom(r), { items: r.items });
  for (const it of r.items) { const c = clampItem(r, it); it.x = c.x; it.z = c.z; }
  changed(true); resetView();
}
function roomSetLock(on) { const r = studio.room; if (on) r.lockMeasures = true; else delete r.lockMeasures; changed(false); }
/* Same size, walls, windows and furniture; new ids so nothing is shared with the original. */
function roomDuplicate() {
  const r = studio.room;
  if (studio.home.rooms.length >= 24) { toast('A home can have at most 24 rooms.'); return; }
  const copy = JSON.parse(JSON.stringify(r));
  copy.id = newId('room'); copy.name = copyName(r.name, studio.home.rooms.map(x => x.name)); delete copy.lockMeasures;     // the copy is to be moved
  for (const o of copy.openings) o.id = newId('o');
  for (const it of copy.items) it.id = newId('i');
  const links = new Map();              // its mouldings stay linked among themselves, not to the original's
  for (const f of copy.frames) { f.id = newId('f'); if (!links.has(f.link)) links.set(f.link, newId('k')); f.link = links.get(f.link); }
  placeCopy(studio.home, r, copy);
  studio.home.rooms.push(copy);
  changed(true); resetView(); focusRoom(copy.id);
  toast(`${copy.name} added. Drag it in Plan view to move it.`);
}
/* Asks twice: the first press arms it for a few seconds, and then says so in words (a phone has no tooltip to read). */
function RoomRemoveButton() {
  const [armed, setArmed] = useState(false);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);
  const remove = () => {
    if (!armed) { setArmed(true); return; }
    const r = studio.room;
    studio.home.rooms = studio.home.rooms.filter(x => x !== r); studio.room = null; changed(true); focusRoom(null); toast(`${r.name} removed.`);
  };
  if (armed) return <Button size="small" variant="outlined" color="error" startIcon={<TrashIcon size={16} />} onClick={remove} data-ga="rdel">Click again to remove</Button>;
  return (
    <Tooltip title="Remove this room">
      <IconButton aria-label="Remove this room" onClick={remove} data-ga="rdel" sx={{ width: 44, height: 44, color: 'error.main' }}><TrashIcon size={18} /></IconButton>
    </Tooltip>
  );
}
function RoomEditor() {
  const r = studio.room, lk = !!r.lockMeasures;
  return (
    <RoomPage kind="room" tail={studio.home.rooms.length > 1 && !lk ? <RoomRemoveButton /> : null}
      acts={[['Add another room', HouseIcon, addRoomDialog, 'addroom', false, true], ['Duplicate this room', CopyPlusIcon, roomDuplicate, 'rdup']]}
      sections={[['size', 'Name and size', RulerDimensionLineIcon, <RoomSize key="size" />]]} />
  );
}
function RoomSize() {
  const r = studio.room, lk = !!r.lockMeasures;
  return (
    <>
      <Stack spacing={3}>
        <StudioText label="Room name" value={r.name} maxLength={60} onChange={roomSetName} ga="rname" />
        <RoomPair>
          <RoomLen blur disabled={lk} label="Width" value={r.w} min={1} max={15} onChange={(v) => roomSetDim('w', v)} ga="dim" />
          <RoomLen blur disabled={lk} label="Length" value={r.l} min={1} max={15} onChange={(v) => roomSetDim('l', v)} ga="dim" />
          <RoomLen blur disabled={lk} label="Ceiling" value={r.h} min={2} max={5} onChange={(v) => roomSetDim('h', v)} ga="dim" />
        </RoomPair>
        {imperial() && !lk && <RoomNote>{LEN_TIP}</RoomNote>}
        <RoomNote>Width runs along the back and front walls, length along the left and right walls. “From the left” is measured facing the wall.</RoomNote>
      </Stack>
      <RoomSec>
        <FormControlLabel label={<Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>{lk ? <LockIcon size={16} /> : <LockOpenIcon size={16} />}<span>Lock the measurements</span></Stack>}
          control={<Switch checked={lk} onChange={(e) => roomSetLock(e.target.checked)} slotProps={{ input: { 'data-ga': 'rlock' } }} />} sx={{ ml: 0 }} />
        <RoomNote>{lk ? 'Locked: the room’s size, its place in the plan, and its windows, doors and radiators can’t be dragged or changed. Untick to change them.'
          : 'Once they match the real room, lock them, so nothing measured gets dragged or changed by accident: the room’s size, its place in the plan, and its windows, doors and radiators.'}</RoomNote>
      </RoomSec>
    </>
  );
}

/* ---------- The floor ---------- */
/* One field that opens the picker (Kobo's floors and the shops'), and for a shop's, what the whole home needs. */
function roomPickFloor() {
  const r = studio.room;
  pickMaterial({ kind: 'flooring', title: 'Floor', list: [...pickKoboFloors(), ...allProducts().filter(p => p.kind === 'flooring')], cur: r.flooring ? r.flooring.ref : 'kobo:floor:' + r.floor,
    onPick: (p) => { if (p.kobo) { r.floor = p.kobo; r.flooring = null; } else r.flooring = shopFlooring(p, r.flooring); ctx(r); changed(true); } });
}
function RoomFloor() {
  const r = studio.room, fl = r.flooring, rooms = studio.home.rooms, many = rooms.length > 1;
  const cur = fl ? { thumb: fl.src ? pickImg(blobSrc(fl.src)) : pickBg(fl.color), name: fl.name,
    sub: pickSub(fl.shop, pickEach(fl.pack ? fl.price : uAreaPrice(fl.price), fl.pack ? `a pack of ${uArea(fl.pack, 2)}` : `a ${uAreaUnit()}`)) }
    : { thumb: pickImg(pickFloorPic(r.floor)), name: FLOORS[r.floor][0], sub: 'Kobo basics · drawn by Kobo, no shop' };
  const plan = fl && floorPlan(rooms, fl);
  return <RoomPage kind="floor" sections={[['floor', 'Floor', PanelBottomIcon, (
    <>
      <PickField onClick={roomPickFloor} cur={cur} ga="pickfloor" />
      {fl && (
        <RoomBox title="How much flooring">
          {fl.url && <RoomNote><RoomShopLink url={fl.url} itemRef={fl.ref} /></RoomNote>}
          <RoomDisclosure url={fl.url} itemRef={fl.ref} />
          <RoomNum label="Extra for cuts" unit="%" min={0} max={50} value={fl.extra} onChange={(v) => { r.flooring.extra = v; changed(true); }} ga="floorextra" />
          <Typography>{plan.text}</Typography>
          {plan.cost !== null && <RoomPrice v={plan.cost} />}
          <RoomNote>Across the whole home{many ? ', in every room with this floor' : ''}. {fl.pack ? 'Pack size from the shop.' : 'Sold by the m².'}{SURFACE_LOOK[fl.surface][2] ? ' Laying it diagonally or in herringbone? Add 15% or more.' : ''}</RoomNote>
          {many && <Box><Button variant="outlined" size="small" onClick={() => { for (const x of rooms) x.flooring = { ...r.flooring }; changed(true); toast('Every room has this floor now.'); }} data-ga="floorall">Use this floor in every room</Button></Box>}
        </RoomBox>
      )}
    </>
  )]]} />;
}

/* ---------- The furniture ---------- */
function RoomFurniture() {
  const r = studio.room;
  return <RoomPage kind="furniture" sections={[['furniture', 'Furniture', SofaIcon, (
    <>
      <RoomButtons>
        <Button variant="contained" startIcon={<PlusIcon size={18} />} onClick={() => pickFurnitureDialog()} data-ga="addfurn">Add furniture</Button>
        <Button variant="outlined" onClick={() => addSpace()} data-ga="addspace">Find what fits a space</Button>
      </RoomButtons>
      {r.items.length ? (
        <>
          <List disablePadding sx={{ mx: -4 }}>{r.items.map(it => <RoomItemRow key={it.id} it={it} />)}</List>
          <RoomNote>Tap a piece to rotate, copy or remove it, or drag it in the room.</RoomNote>
        </>
      ) : <RoomNote>Nothing yet. Add a sofa, a bed or anything from a shop.</RoomNote>}
    </>
  )]]} />;
}

/* ---------- Windows, doors and radiators ---------- */
const ROOM_OP_SIZES = { window: { w: 1.2, h: 1.3, y: 0.9 }, door: { w: 0.82, h: 2.03, y: 0 }, radiator: { w: 0.8, h: 0.6, y: 0.12 } };
/* Added to the wall whose page it was added from, then its own page. */
function roomAddOp(kind, wall) {
  const r = roomCtx(); if (r.lockMeasures) return;
  const wid = WALL_IDS.includes(wall) ? wall : kind === 'door' ? 'front' : 'back', len = frameLen(r, wid), d = ROOM_OP_SIZES[kind];
  const o = { id: newId('o'), kind, wall: wid, off: Math.max(0, (len - d.w) / 2), ...d };
  r.openings.push(o); changed(true); roomGo('op:' + o.id);
}
function roomDelOp(o) {
  const r = roomCtx(); if (r.lockMeasures) return;
  r.openings = r.openings.filter(x => x !== o); changed(true); roomGo('wall:' + o.wall);
}
/* A change to one of its measurements (or its wall): kept inside the wall and the room. */
function roomSetOp(o, k, v) {
  const r = roomCtx(); if (r.lockMeasures) return;
  o[k] = v;
  const len = frameLen(r, o.wall);
  o.w = clamp(o.w, 0.2, len); o.off = clamp(o.off, 0, len - o.w); o.h = clamp(o.h, 0.1, r.h - 0.02); o.y = o.kind === 'door' ? 0 : clamp(o.y, 0, r.h - o.h - 0.02);
  changed(true);
}
function RoomOpEditor({ id }) {
  const r = studio.room, o = r.openings.find(x => x.id === id), lk = !!r.lockMeasures;
  if (!o) return null;
  const len = frameLen(r, o.wall), name = OP_KINDS[o.kind].toLowerCase();
  const unlock = () => { delete r.lockMeasures; changed(false); toast('The measurements are unlocked.'); };
  return <RoomPage kind="op" acts={[lk ? ['Unlock the measurements', LockOpenIcon, unlock, 'runlock'] : [`Remove this ${name}`, TrashIcon, () => roomDelOp(o), 'opdel', true]]}
    sections={[['op', OP_KINDS[o.kind], ROOM_OP_ICONS[o.kind], (
    <>
      <TextField select label="Wall" value={o.wall} disabled={lk} onChange={(e) => roomSetOp(o, 'wall', e.target.value)} slotProps={{ htmlInput: { 'data-ga': 'op' } }}>
        {WALL_IDS.map(w => <MenuItem key={w} value={w}>{WALL_NAMES[w]}</MenuItem>)}
      </TextField>
      <RoomPair>
        <RoomLen disabled={lk} label="From the left" value={o.off} min={0} max={Math.max(0, len - o.w)} onChange={(v) => roomSetOp(o, 'off', v)} ga="op" />
        <RoomLen disabled={lk} label="Width" value={o.w} min={0.2} max={len} style="in" onChange={(v) => roomSetOp(o, 'w', v)} ga="op" />
        <RoomLen disabled={lk} label="Height" value={o.h} min={0.1} max={r.h - 0.02} style="in" onChange={(v) => roomSetOp(o, 'h', v)} ga="op" />
        {o.kind !== 'door' && <RoomLen disabled={lk} label={o.kind === 'window' ? 'Sill height' : 'From the floor'} value={o.y} min={0} max={Math.max(0, r.h - o.h - 0.02)} style="in" onChange={(v) => roomSetOp(o, 'y', v)} ga="op" />}
      </RoomPair>
      {imperial() && !lk && <RoomNote>{LEN_TIP}</RoomNote>}
      {lk ? <RoomNote><LockIcon size={12} style={{ marginRight: 4, verticalAlign: -1 }} aria-hidden="true" />The room’s measurements are locked, so this {name} stays where it is. Unlock them at the top to change it.</RoomNote>
        : <RoomNote>“From the left” is measured facing the wall. You can also drag it in the room, along this wall or onto another: its distances to the wall's ends, the floor and the ceiling show as it moves.</RoomNote>}
    </>
  )]]} />;
}
