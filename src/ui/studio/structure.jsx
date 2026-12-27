/* =====================================================================
   How a piece opens: its structure (design.js, make.spec), set by hand. A vendor sets it on their own product in For shops; an admin
   on a product of a catalogue Kobo copied in (IKEA's) from its 3D view (settings/structures, saveStructure in catalog.js). It is the
   same structure Kobo's own cabinets are built from, so the room draws it (buildCabinet) and its 3D view opens its drawers and doors
   the way a Kobo cabinet's open (kits.js, productKit). UI_CONTROLS: what it has are inputs (selects and switches); each row's actions
   are icon buttons named in their tooltips; the dialog's Save is the one filled button.
   ===================================================================== */
const STR_FILLS = { drawer: 'A drawer', open: 'Open', door: 'Doors', closed: 'A closed front' };
const STR_OPENS = { side: 'To the side', down: 'Drops down (a flap)', fold: 'Folding', slide: 'They slide' };
const STR_BASES = { legs: 'Legs', plinth: 'A plinth', castors: 'Castors', none: 'The floor' };
const STR_PULLS = { knob: 'Knobs', handle: 'Handles', none: 'Neither' };
/* The checks that matter on a piece Kobo doesn't cut: what would draw wrong, not what Kobo would have made another way (its sheets,
   screws, hinges and runners are Kobo's, not the shop's). Rows that don't fit stop it being saved; the rest are said. */
const STR_CHECKS = new Set(['rows-fit', 'cells-fit', 'drawer-opening', 'drawer-width', 'door-short', 'door-narrow', 'door-shelves', 'lid-row', 'rail-short', 'slide-narrow', 'slide-short', 'slide-depth']);
const STR_STOPS = new Set(['rows-fit', 'cells-fit']);
// a split row's columns, from the left (CELL_AT in kits.js names them in the 3D view)
const STR_COLS = [[1, 'One across'], [2, 'Two'], [3, 'Three'], [4, 'Four']];
// what hangs on a rail, from hangFits (design.js)
const STR_HANG = { long: 'Coats and dresses hang here.', short: 'Shirts, blouses and jackets hang here; coats would reach the bottom.' };
const strHang = (c) => (c ? STR_HANG[hangFits(railSpace(c))] || 'Too low to hang clothes.' : '');
/* A row split into n columns, or back into one: the columns it had keep what they are, new ones are what the last was; one column
   back is the row it was, with the first column's fill. */
function strSplit(r, n) {
  const keep = (c) => ({ fill: c.fill, ...(c.fill === 'door' && c.doors ? { doors: c.doors } : {}), ...(c.fill === 'door' && c.hinge ? { hinge: c.hinge } : {}),
    ...(c.shelves ? { shelves: c.shelves } : {}), ...(c.drawers ? { drawers: c.drawers } : {}), ...(c.rail ? { rail: true } : {}) });
  const head = { h: r.h, ...(r.id ? { id: r.id } : {}), ...(r.led ? { led: true } : {}) };
  // doors that slide go across the whole row, whatever it's split into behind them
  const slid = r.opens === 'slide' ? { opens: 'slide', ...(r.doors ? { doors: r.doors } : {}) } : null;
  const now = r.fill === 'cells' ? r.cells : [{ w: '1fr', ...keep(r), ...(slid ? { fill: 'open', doors: undefined } : {}) }];
  if (n === 1) return { ...head, ...keep(now[0]), ...(slid ? { fill: 'door', ...slid } : {}) };
  return { ...head, fill: 'cells', ...(slid || {}), cells: Array.from({ length: n }, (_, i) => (now[i] ? { ...now[i] } : { w: '1fr', ...keep(now[now.length - 1]) })) };
}

/* A structure to start from, for a piece of this kind and height: a chest's drawers about every 25 cm, a bookcase's shelves about
   every 36 cm, a wardrobe's doors over two shelves. Only a start: whoever sets it says what the piece really has. */
function structureStart(kind, h) {
  if (kind === 'dresser') return { base: { type: 'none' }, rows: Array.from({ length: Math.max(1, Math.min(6, Math.round(h / 0.25))) }, () => ({ h: '1fr', fill: 'drawer' })) };
  if (kind === 'bookcase') return { base: { type: 'none' }, rows: Array.from({ length: Math.max(1, Math.min(DESIGN_ROWS, Math.round(h / 0.36))) }, () => ({ h: '1fr', fill: 'open' })) };
  return { base: { type: 'none' }, rows: [{ h: '1fr', fill: 'door', shelves: 2 }] };
}
/* The piece as the room and its preview draw it, with this structure. */
const strPiece = (size, kind, color, make) => ({ ref: 'draft:structure', kind, name: 'Draft', w: size.w, d: size.d, h: size.h, color: color || '#f3f2ed', price: null, ...(make ? { make } : {}) });
/* Where its rows go (solveRows), and the checks that matter here, worded for people (the model's own hints, "(doors: 1)", left out). */
function strSolve(piece) {
  if (!piece.make) return { lay: null, checks: [] };
  try {
    const s = pieceDesign(piece), ctx = designCtx(s);
    return { lay: solveRows(s, ctx.t), checks: designChecks(s, ctx).filter(c => STR_CHECKS.has(c.code)).map(c => ({ ...c, msg: c.msg.replace(/ \((?:doors|shelves|opens|fill|hinge)[^)]*\)/g, '') })) };
  } catch (e) { return { lay: null, checks: [] }; }
}
const strBlocked = (piece) => { const { lay, checks } = strSolve(piece); return !!piece.make && (!lay || !lay.ok || checks.some(c => STR_STOPS.has(c.code))); };

/* The editor: on its own (For shops' product form) or in the admin's dialog. make: productMake's shape, or null (3D only); onChange
   gets the next one, cleaned. */
function StructureEditor({ size, kind, color, make, onChange }) {
  const spec = make ? make.spec : null, rows = spec ? spec.rows : [], piece = strPiece(size, kind, color, make);
  const { lay, checks } = useMemo(() => strSolve(piece), [JSON.stringify(make), size.w, size.d, size.h]);
  const set = (next, more = {}) => onChange(productMake({ ...(make || {}), ...more, spec: next }));
  const setRow = (i, patch) => set({ ...spec, rows: rows.map((r, j) => (j === i ? (typeof patch === 'function' ? patch(r) : { ...r, ...patch }) : r)) });
  const moveRow = (i, by) => { const rs = rows.slice(); [rs[i], rs[i + by]] = [rs[i + by], rs[i]]; set({ ...spec, rows: rs }); };
  const dropRow = (i) => { if (rows.length > 1) set({ ...spec, rows: rows.filter((_, j) => j !== i) }); };
  const addRow = () => { if (rows.length < DESIGN_ROWS) set({ ...spec, rows: [...rows, { h: '1fr', fill: rows.length ? rows[rows.length - 1].fill : 'drawer' }] }); };
  const has = (fill) => rows.some(r => r.fill === fill || (r.fill === 'cells' && r.cells.some(c => c.fill === fill)));
  const drawers = has('drawer'), doors = has('door'), base = spec ? spec.base : null;
  return (
    <Stack spacing={4}>
      <FormControlLabel label="It has drawers or doors that open" sx={{ m: 0 }}
        control={<Switch checked={!!spec} data-ga="str-on" onChange={(e, on) => onChange(on ? productMake({ spec: structureStart(kind, size.h) }) : null)} />} />
      {!spec ? <Typography variant="body2" color="text.secondary">It’s shown in 3D only, as the room draws it.</Typography> : (
        <>
          <StrPreview piece={piece} />
          <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(3, minmax(0,1fr))' } }}>
            <TextField select label="It stands on" value={base.type} data-ga="str-base" onChange={(e) => set({ ...spec, base: { type: e.target.value, h: e.target.value === 'plinth' ? 0.07 : 0.1 } })}>
              {Object.entries(STR_BASES).map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}
            </TextField>
            {(base.type === 'legs' || base.type === 'plinth') && (
              <LenField label={base.type === 'legs' ? 'The legs’ height' : 'The plinth’s height'} value={base.h} min={0.03} max={base.type === 'legs' ? 0.4 : 0.2} ga="str-base-h"
                onChange={(v) => set({ ...spec, base: { ...base, h: v } })} />
            )}
            <TextField select label="Knobs or handles" value={spec.pull} data-ga="str-pull" onChange={(e) => set({ ...spec, pull: e.target.value })}>
              {Object.entries(STR_PULLS).map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}
            </TextField>
            {drawers && (
              <TextField select label="The drawers run" value={make.runners || 'soft'} data-ga="str-runners" onChange={(e) => set(spec, { runners: e.target.value })}>
                {Object.entries(RUNNERS).map(([k, r]) => <MenuItem key={k} value={k}>{r.chip}</MenuItem>)}
              </TextField>
            )}
            {doors && (
              <TextField select label="The doors close" value={make.hinges || 'soft'} data-ga="str-hinges" onChange={(e) => set(spec, { hinges: e.target.value })}>
                {Object.entries(HINGES).map(([k, r]) => <MenuItem key={k} value={k}>{r.chip}</MenuItem>)}
              </TextField>
            )}
          </Box>
          <Typography variant="subtitle2" component="h3">From the top</Typography>
          <Stack spacing={3}>
            {rows.map((r, i) => <StrRow key={r.id || i} r={r} i={i} n={rows.length} solved={lay && lay.rows[i] ? lay.rows[i] : null}
              onSet={(patch) => setRow(i, patch)} onMove={(by) => moveRow(i, by)} onDrop={() => dropRow(i)} />)}
          </Stack>
          {rows.length < DESIGN_ROWS && <Box><Button variant="outlined" size="small" startIcon={<PlusIcon size={16} />} onClick={addRow} data-ga="str-add">Add a row</Button></Box>}
          {checks.map((c, i) => <Alert key={i} severity={STR_STOPS.has(c.code) ? 'error' : 'warning'}>{c.msg}</Alert>)}
        </>
      )}
    </Stack>
  );
}
const strPick = (label, value, opts, onPick, ga) => (
  <TextField select label={label} value={value} data-ga={ga} onChange={(e) => onPick(e.target.value)}>
    {opts.map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}
  </TextField>
);
/* One row: how many columns it has; one across: what it is, its height (a share of what's left, or set), and only what that fill
   has; split: its height and each column (StrCell). solved: the row as solveRows places it (its height, its columns). */
function StrRow({ r, i, n, solved, onSet, onMove, onDrop }) {
  const fixed = typeof r.h === 'number', opens = r.opens || 'side', door = r.fill === 'door', split = r.fill === 'cells', pick = strPick;
  const name = n === 1 ? 'The row' : i === 0 ? 'Row 1, at the top' : i === n - 1 ? `Row ${i + 1}, at the bottom` : `Row ${i + 1}`;
  const setCell = (j, patch) => onSet((row) => ({ ...row, cells: row.cells.map((c, k) => (k === j ? { ...c, ...patch } : c)) }));
  return (
    <Box component="section" aria-label={name} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 3, display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
        <Typography variant="subtitle2" component="h4">{name}</Typography>
        <Stack direction="row">
          <Tooltip title="Move it up"><span><IconButton aria-label="Move it up" size="small" disabled={i === 0} onClick={() => onMove(-1)} data-ga="str-up"><ChevronUpIcon size={18} /></IconButton></span></Tooltip>
          <Tooltip title="Move it down"><span><IconButton aria-label="Move it down" size="small" disabled={i === n - 1} onClick={() => onMove(1)} data-ga="str-down"><ChevronDownIcon size={18} /></IconButton></span></Tooltip>
          <Tooltip title="Take it out"><span><IconButton aria-label="Take it out" size="small" disabled={n === 1} onClick={onDrop} data-ga="str-drop"><TrashIcon size={18} /></IconButton></span></Tooltip>
        </Stack>
      </Stack>
      <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(3, minmax(0,1fr))' } }}>
        {pick('Columns', split ? r.cells.length : 1, STR_COLS, (v) => onSet((row) => strSplit(row, Number(v))), 'str-cols')}
        {!split && pick('What it is', r.fill, Object.entries(STR_FILLS), (v) => onSet({ fill: v }), 'str-fill')}
        {pick('Its height', fixed ? 'set' : 'share', [['share', 'Shares what’s left'], ['set', 'Set']], (v) => onSet({ h: v === 'set' ? Math.round((solved ? solved.h : 0.2) * 1000) / 1000 : '1fr' }), 'str-h')}
        {fixed && <LenField label="Height" value={r.h} min={0.03} max={2.5} onChange={(v) => onSet({ h: v })} ga="str-h-set" />}
        {door && pick('They open', opens, Object.entries(STR_OPENS), (v) => onSet({ opens: v === 'side' ? undefined : v, ...((v === 'slide') !== (opens === 'slide') ? { doors: undefined } : {}) }), 'str-opens')}
        {split && pick('In front of it all', opens === 'slide' ? 'slide' : 'none', [['none', 'Nothing'], ['slide', 'Sliding doors']], (v) => onSet((row) => ({ ...row, opens: v === 'slide' ? v : undefined, doors: undefined, ...(v === 'slide' ? { cells: row.cells.map(c => ({ ...c, fill: 'open' })) } : {}) })), 'str-slide')}
        {opens === 'slide' && pick('Sliding doors', r.doors || 'auto', [['auto', 'By its width'], [2, 'Two'], [3, 'Three']], (v) => onSet({ doors: v === 'auto' ? undefined : v }), 'str-doors')}
        {door && opens !== 'down' && opens !== 'slide' && pick(opens === 'fold' ? 'Folding doors' : 'Doors', r.doors || 'auto', [['auto', 'By its width'], [1, 'One'], [2, 'Two']], (v) => onSet({ doors: v === 'auto' ? undefined : v }), 'str-doors')}
        {door && opens !== 'down' && opens !== 'slide' && r.doors === 1 && pick('It hangs on the', r.hinge || 'left', [['left', 'Left'], ['right', 'Right']], (v) => onSet({ hinge: v }), 'str-hinge')}
        {door && !r.rail && pick('Shelves inside', r.shelves || 0, [[0, 'None'], [1, 'One'], [2, 'Two'], [3, 'Three']], (v) => onSet({ shelves: v || undefined, shelfAt: undefined }), 'str-shelves')}
      </Box>
      {split && (
        <Stack spacing={2}>
          {r.cells.map((c, j) => <StrCell key={j} c={c} j={j} slid={opens === 'slide'} n={r.cells.length} solved={solved && solved.cells.find(x => x.i === j)} onSet={(patch) => setCell(j, patch)} />)}
        </Stack>
      )}
      {(r.fill === 'open' || door) && (
        <StrRail on={!!r.rail} line={r.rail ? strHang(solved && solved.cells[0]) : ''} onSet={(on) => onSet({ rail: on || undefined, ...(on ? { shelves: undefined, shelfAt: undefined } : {}) })} />
      )}
      {(r.fill === 'open' || door || split) && (
        <FormControlLabel label="A light under the board above" sx={{ m: 0 }} control={<Switch size="small" checked={!!r.led} data-ga="str-led" onChange={(e, on) => onSet({ led: on || undefined })} />} />
      )}
    </Box>
  );
}
/* One column of a split row: what it is, its width (a share of what the boards between leave, or set), and what that fill has. */
const STR_COL_AT = { 2: ['On the left', 'On the right'], 3: ['On the left', 'In the middle', 'On the right'], 4: ['Far left', 'Centre left', 'Centre right', 'Far right'] };
function StrCell({ c, j, n, solved, slid, onSet }) {
  const fixed = typeof c.w === 'number', door = c.fill === 'door', pick = strPick;
  return (
    <Box component="section" aria-label={STR_COL_AT[n][j]} sx={{ bgcolor: 'grey.50', borderRadius: 2, p: 3, display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Typography variant="body2" component="h5" sx={{ fontWeight: 600 }}>{STR_COL_AT[n][j]}</Typography>
      <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(3, minmax(0,1fr))' } }}>
        {!slid && pick('What it is', c.fill, Object.entries(STR_FILLS), (v) => onSet({ fill: v }), 'str-cell-fill')}
        {pick('Its width', fixed ? 'set' : 'share', [['share', 'Shares what’s left'], ['set', 'Set']], (v) => onSet({ w: v === 'set' ? Math.round((solved ? solved.x1 - solved.x0 : 0.3) * 1000) / 1000 : '1fr' }), 'str-cell-w')}
        {fixed && <LenField label="Width" value={c.w} min={0.1} max={3} onChange={(v) => onSet({ w: v })} ga="str-cell-w-set" />}
        {door && pick('Doors', c.doors || 'auto', [['auto', 'By its width'], [1, 'One'], [2, 'Two']], (v) => onSet({ doors: v === 'auto' ? undefined : v }), 'str-cell-doors')}
        {door && c.doors === 1 && pick('It hangs on the', c.hinge || 'left', [['left', 'Left'], ['right', 'Right']], (v) => onSet({ hinge: v }), 'str-cell-hinge')}
        {c.fill === 'drawer' && pick('Drawers', c.drawers || 1, [[1, 'One'], [2, 'Two'], [3, 'Three'], [4, 'Four'], [5, 'Five']], (v) => onSet({ drawers: v > 1 ? v : undefined }), 'str-cell-drawers')}
        {(door || c.fill === 'open') && !c.rail && pick('Shelves inside', c.shelves || 0, [[0, 'None'], [1, 'One'], [2, 'Two'], [3, 'Three']], (v) => onSet({ shelves: v || undefined }), 'str-cell-shelves')}
      </Box>
      {(c.fill === 'open' || door) && <StrRail on={!!c.rail} line={c.rail ? strHang(solved) : ''} onSet={(on) => onSet({ rail: on || undefined, ...(on ? { shelves: undefined } : {}) })} />}
    </Box>
  );
}
/* A hanging rail's switch, and what hangs on it (hangFits). */
function StrRail({ on, line, onSet }) {
  return (
    <Box>
      <FormControlLabel label="A hanging rail" sx={{ m: 0 }} control={<Switch size="small" checked={on} data-ga="str-rail" onChange={(e, v) => onSet(v)} />} />
      {line && <Typography variant="body2" color="text.secondary" sx={{ m: 0 }}>{line}</Typography>}
    </Box>
  );
}
/* The piece as the room draws it with this structure, from the front and from three quarters (productPreview), drawn again a moment
   after a change. */
function StrPreview({ piece }) {
  const key = JSON.stringify([piece.w, piece.d, piece.h, piece.color, piece.make]), [urls, setUrls] = useState({});
  useEffect(() => {
    let dead = false;
    const t = setTimeout(() => { for (const v of ['front', '3q']) productPreview(piece, v).then(u => { if (!dead) setUrls(x => ({ ...x, [v]: u })); }).catch(() => {}); }, 400);
    return () => { dead = true; clearTimeout(t); };
  }, [key]);
  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(2, minmax(0,1fr))' }}>
      {[['front', 'From the front'], ['3q', 'From the side']].map(([v, alt]) => (
        <Box key={v} sx={{ aspectRatio: '4 / 3', bgcolor: 'grey.50', borderRadius: 2, overflow: 'hidden', display: 'grid', placeItems: 'center' }}>
          {urls[v] ? <Box component="img" src={urls[v]} alt={alt} sx={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <CircularProgress size={20} aria-label="Drawing it" />}
        </Box>
      ))}
    </Box>
  );
}

/* An admin's dialog for how a product of a catalogue Kobo copied in opens (settings/structures). onSaved: what follows (the 3D view
   built again). */
function structureDialog(p, onSaved) {
  showDialog(({ close }) => <StructureDialog p={p} close={close} onSaved={onSaved} />);
}
function StructureDialog({ p, close, onSaved }) {
  const [make, setMake] = useState(() => (p.make ? JSON.parse(JSON.stringify(p.make)) : null)), [busy, setBusy] = useState(false), [line, setLine] = useState('');
  const blocked = strBlocked(strPiece(p, p.kind, p.color, make));
  const save = async () => {
    setBusy(true); setLine('Saving…');
    try { await saveStructure(p.ref, make); close(); toast(make ? `${p.name} opens in 3D now.` : `${p.name} is shown in 3D only.`); if (onSaved) onSaved(); }
    catch (e) { setBusy(false); setLine('Couldn’t save it. Check your access and try again.'); }
  };
  return (
    <KoboDialog title="How it opens" onClose={close} width={760} area="structure"
      primary={<Button variant="contained" disabled={busy || blocked} onClick={save} data-ga="str-save">Save</Button>}>
      <Typography variant="body2" color="text.secondary">{p.name}, {uDims(p.w, p.d, p.h)}. Set what it really has, from the shop’s photos and its assembly instructions. Everyone sees it in its 3D view and in their rooms when they place it.</Typography>
      <StructureEditor size={{ w: p.w, d: p.d, h: p.h }} kind={p.kind} color={p.color} make={make} onChange={setMake} />
      {line && <Typography role="status" variant="body2" color="text.secondary">{line}</Typography>}
    </KoboDialog>
  );
}
