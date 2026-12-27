/* ---------- A part's drawing (How it's made, Parts) ----------
   Each board of a Kobo cabinet drawn to scale the way a maker drills it (kits.js: partList, partDrawings): its outline seen from one
   face, its two reference edges marked, every hole numbered, Kobo's in ink (they come from the design, so a shelf dragged in the 3D
   moves them) and the maker's own in green, with a table of where each is from those edges, the bit and how deep. Parts alike share a
   drawing ("× 3"), so a change to it goes on each of them and they stay alike. In someone's own piece (kit.choose) the maker's holes
   can be added, changed, dragged on the drawing (to the millimetre, or the sixteenth of an inch) and taken out: kept in make.parts
   (cleanPartHoles), the guide rebuilt behind the dialog. */

// where a hole is, as the table and the drawing write it: millimetres to a tenth, or inches to the sixteenth
const partMm = (m) => (imperial() ? `${inchText(m / INCH, 16)}″` : `${unum(Math.round(m * 10000) / 10, 1)} mm`);
// a drill bit, always in millimetres (as they're sold here, and as a board's thickness is given)
const partBit = (m) => `${unum(Math.round(m * 10000) / 10, 1)} mm`;
const PART_BITS = [3, 5, 8, 10, 15, 20, 35, 50];
const PART_FACE_NAMES = { outside: 'outside', inside: 'inside', top: 'top', underside: 'underside', front: 'front', back: 'back' };
// a part with nothing to drill, as the dialog and the PDF say it
const partBare = (d) => (d.weld ? 'Nothing to drill in this one.' : d.tube ? 'Nothing to drill in this one: its fittings hold it.' : 'Nothing to drill in this one: it’s pinned on, as its step says.');
// what a part's holes into its edges are, and when the screws' holes are drilled, as the dialog and the PDF say it
const PART_EDGES = 'Dashed lines in from an edge are holes into that edge, in the middle of its thickness.';
const PART_JOINTS = 'The holes for a screw drilled at assembly aren’t drilled now: each is drilled through the clearance hole in the part screwed to it, once the two are clamped, so they line up.';
// what the ring round a screw's clearance hole is
const PART_SINK = 'A ring round a hole is its countersink, on the face the screw goes in from, as wide as the screw’s head.';
const PART_SNAP = () => (imperial() ? INCH / 16 : 0.001);
const partSnap = (m) => { const q = PART_SNAP(); return Math.round(Math.round(m / q) * q * 10000) / 10000; };

/* Open a part's drawing (key: its name in the kit, side-l, shelf:r2…), from the Parts list or a tap on the board in the 3D. */
function partDialog(kit, key) {
  if (!kit || !kit.partList || !kit.partList.some(b => b.key === key)) return;
  showDialog(({ close }) => <AsmPartDialog kit0={kit} first={key} close={close} />);
}
/* Save a drawing's holes: holes, the maker's own, go on each of its parts (keys); holes on parts that are gone are dropped now (the
   kit has been saying so), and the rows' ids are written in, so the holes stay with their parts when a row moves or goes. */
function partSave(kit, keys, holes) {
  if (!kit.choose || !asmNow || asmNow.kit !== kit) return;
  const live = new Set(kit.partList.map(b => b.key)), parts = {};
  for (const [k, p] of Object.entries(kit.partHoles || {})) if (live.has(k)) parts[k] = { holes: p.holes.map(o => ({ ...o })) };
  for (const k of keys) { if (holes.length) parts[k] = { holes: holes.map(o => ({ ...o })) }; else delete parts[k]; }
  kit.choose({ parts: cleanPartHoles(parts), spec: cleanLayout(designWithIds(kit.design)) });
  openAssembly(kit.source(), true);
}

/* A field for a few millimetres: a number of mm, or (imperial, unless mm says otherwise) text in inches read like LenField's. */
function MmField({ label, value, onChange, min = 0, max, ga, mm: always, autoFocus }) {
  const metric = always || !imperial();
  const shown = metric ? String(Math.round(value * 10000) / 10) : `${inchText(value / INCH, 16)}″`;
  const [v, setV] = useState(shown), [focused, setFocused] = useState(false);
  useEffect(() => { if (!focused) setV(shown); }, [shown, focused]);
  const commit = () => {
    const s = String(v).trim().replace(/,/g, '.'), m = metric ? (s && isFinite(Number(s)) ? Number(s) / 1000 : NaN) : readLen(s);
    if (Number.isFinite(m) && m >= min - 1e-9 && (max === undefined || m <= max + 1e-9)) {
      const r = Math.round(m * 10000) / 10000;
      if (Math.abs(r - value) > 1e-7) onChange(r); else setV(shown);
    } else setV(shown);
  };
  return (
    <TextField size="small" label={label} value={v} onChange={(e) => setV(e.target.value)} onFocus={() => setFocused(true)} onBlur={() => { setFocused(false); commit(); }}
      onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} autoFocus={autoFocus} title={metric ? undefined : LEN_TIP} fullWidth
      slotProps={{ htmlInput: metric ? { inputMode: 'decimal', type: 'number', step: 0.5, 'data-ga': ga } : { inputMode: 'text', autoComplete: 'off', spellCheck: false, 'data-ga': ga },
        input: metric ? { endAdornment: <InputAdornment position="end">mm</InputAdornment> } : undefined }} />
  );
}

/* The drawing: the board seen from its second face (faces[1]: the side's inside or outside as it stands, the top, the front), u to the
   right from its first edge, v up from its second, both edges drawn heavier. Holes on the other face are dashed; a hole right through
   is filled; a hole into an edge (a screw's, kits.js jointPilot) is two dashed lines in from that edge, as deep as it goes. Each hole's distances are written along the bottom (u) and the left (v), those too close to the last one left to the
   table. pick(id, e): a press on one of the maker's holes (to drag it). */
/* A welded frame's tube whose ends aren't cut square: seen from the side its cuts slope across (tubeOutline, frame-kit.js), its longest
   side at the top, with each end's angle. */
function TubeSvg({ d }) {
  const f = d.frame, W = 360, M = 40, T = 40, o = tubeOutline(f, W - 2 * M, 62), x0 = (W - o.w) / 2, H = T + o.h + 30, y = T - 12, deg = (i) => (f.ends.cope[i] ? 'hollowed' : f.ends.deg[i] ? degSaid(f.ends.deg[i]) : 'square'), font = { font: `600 10px ${K.mono}` };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxHeight: '40vh', display: 'block' }} role="img" aria-label={`${d.label}: ${uLen(f.len, 'cut')} long. ${f.ends.said}`}>
      <path d={`M${x0 + o.top[0]} ${y}H${x0 + o.top[1]}M${x0 + o.top[0]} ${y - 4}v8M${x0 + o.top[1]} ${y - 4}v8`} fill="none" stroke={K.fg} strokeWidth=".7" />
      <text x={W / 2} y={y - 6} textAnchor="middle" fill={K.fg} style={font}>{partMm(f.len)}</text>
      {o.parts.map((p, i) => <path key={i} transform={`translate(${x0} ${T})`} d={`M${p.map(q => q.join(' ')).join('L')}Z`} fill={K.surface} stroke={K.fg} strokeWidth="1.2" strokeLinejoin="round" />)}
      {[0, 1].map(i => <text key={i} x={i ? x0 + o.w : x0} y={T + o.h + 17} textAnchor={i ? 'end' : 'start'} fill={K.accent} style={font}>{deg(i)}</text>)}
    </svg>
  );
}
function PartSvg({ d, holes, sel, pick, svgRef, edit }) {
  const W = 360, ML = 60, MR = 34, MT = 24, MB = 66, f = d.frame;
  const k = Math.min((W - ML - MR) / f.len, 230 / f.wid), pw = f.len * k, ph = f.wid * k, H = MT + ph + MB, x0 = ML, yb = MT + ph;
  const X = (u) => x0 + u * k, Y = (v) => yb - v * k, back = f.faces[0];
  const font = { font: `600 8.5px ${K.mono}` };
  // the distances worth writing: one per millimetre, at least 9 units from the last one written
  const marks = (vals, at) => { let last = -1e9; return [...new Set(vals.map(x => Math.round(x * 1000)))].sort((a, b) => a - b).filter(n => { const p = at(n / 1000); if (Math.abs(p - last) < 9) return false; last = p; return true; }).map(n => n / 1000); };
  // (the corner's 0 is written once: a hole on an edge at it, a screw's into the end, needs no other)
  const us = marks(holes.map(o => o.u).filter(u => u > 5e-4), X), vs = marks(holes.map(o => o.v).filter(v => v > 5e-4), (v) => -Y(v));
  const named = holes.length <= 40;
  return (
    <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxHeight: '52vh', display: 'block', touchAction: edit ? 'none' : 'auto' }} role="img"
      aria-label={`${d.label}: ${uLen(f.len, 'cut')} by ${uLen(f.wid, 'cut')}, ${plural(holes.length, 'hole')}`}>
      {/* the overall size */}
      <path d={`M${x0} ${MT - 12}H${x0 + pw}M${x0} ${MT - 16}V${MT - 8}M${x0 + pw} ${MT - 16}V${MT - 8}M${x0 + pw + 12} ${MT}V${yb}M${x0 + pw + 8} ${MT}H${x0 + pw + 16}M${x0 + pw + 8} ${yb}H${x0 + pw + 16}`} fill="none" stroke={K.fg} strokeWidth=".7" />
      <g fill={K.fg} style={font}>
        <text x={x0 + pw / 2} y={MT - 16} textAnchor="middle">{partMm(f.len)}</text>
        <text transform={`translate(${x0 + pw + 22} ${MT + ph / 2}) rotate(90)`} textAnchor="middle">{partMm(f.wid)}</text>
      </g>
      {/* the board, and its two reference edges */}
      <rect x={x0} y={MT} width={pw} height={ph} fill={K.surface} stroke={K.fg} strokeWidth="1" />
      <path d={`M${x0} ${MT}V${yb}H${x0 + pw}`} fill="none" stroke={K.fg} strokeWidth="2.6" strokeLinecap="square" />
      {/* the distances: lines out to the edges' scales, and the numbers */}
      <g stroke={K.fg} strokeOpacity=".28" strokeWidth=".6" strokeDasharray="2 2" fill="none">
        {us.map(u => <path key={`u${u}`} d={`M${X(u)} ${yb}V${yb + 8}`} />)}
        {vs.map(v => <path key={`v${v}`} d={`M${x0} ${Y(v)}H${x0 - 8}`} />)}
      </g>
      <g fill={K.fg} style={font}>
        <text x={x0 - 4} y={yb + 11} textAnchor="end">0</text>
        {us.map(u => <text key={`u${u}`} transform={`translate(${X(u) + 3} ${yb + 12}) rotate(90)`}>{partMm(u)}</text>)}
        {vs.map(v => <text key={`v${v}`} x={x0 - 11} y={Y(v) + 3} textAnchor="end">{partMm(v)}</text>)}
      </g>
      {/* the marks (where a plate or a bracket goes): a cross */}
      <g stroke={K.fg} strokeOpacity=".55" strokeWidth=".9">
        {(d.marks || []).map((m, i) => <path key={i} d={`M${X(m.u) - 4} ${Y(m.v)}h8M${X(m.u)} ${Y(m.v) - 4}v8`} />)}
      </g>
      {/* the holes, numbered */}
      {holes.map((o, i) => {
        const mine = o.kind === 'mine', c = mine ? K.accent : K.fg, r = Math.max(2.2, o.dia * k / 2), far = o.face === back;
        if (o.edge) {
          // in from its edge (du across, dv up the board: on screen, up is less), as wide as its bit and as deep as it goes
          const [du, dv] = holeInward(o, f), ex = du, ey = -dv, w = Math.max(1.6, o.dia * k / 2), L = Math.max(4, o.depth * k), x1 = X(o.u), y1 = Y(o.v);
          return (
            <g key={i}>
              <path d={`M${x1 - ey * w} ${y1 + ex * w}l${ex * L} ${ey * L}l${2 * ey * w} ${-2 * ex * w}l${-ex * L} ${-ey * L}`} fill={K.surface} stroke={c} strokeWidth="1" strokeDasharray="2 1.5" />
              {named && <text x={x1 + ex * (L + 3)} y={y1 + ey * (L + 3) + (ey > 0 ? 6 : ey < 0 ? 0 : 3)} textAnchor={ex > 0 ? 'start' : ex < 0 ? 'end' : 'middle'} fill={c} style={{ font: `700 7.5px ${K.mono}` }}>{i + 1}</text>}
            </g>
          );
        }
        return (
          <g key={i} onPointerDown={mine && edit ? (e) => pick(o.id, e) : undefined} style={{ cursor: mine && edit ? 'grab' : 'default' }}>
            {mine && edit && <circle cx={X(o.u)} cy={Y(o.v)} r={Math.max(r, 9)} fill="transparent" />}
            {sel && o.id === sel && <circle cx={X(o.u)} cy={Y(o.v)} r={r + 3.2} fill="none" stroke={K.accent} strokeWidth="1.2" />}
            <circle cx={X(o.u)} cy={Y(o.v)} r={r} fill={o.depth === null ? c : K.surface} fillOpacity={o.depth === null ? 0.85 : 1}
              stroke={c} strokeWidth="1" strokeDasharray={far ? '2 1.5' : undefined} />
            {o.sink ? <circle cx={X(o.u)} cy={Y(o.v)} r={Math.max(r + 1.4, o.sink * k / 2)} fill="none" stroke={c} strokeWidth="0.7" strokeDasharray={far ? '2 1.5' : undefined} /> : null}
            {named && <text x={X(o.u) + r + 1.5} y={Y(o.v) - r - 0.5} fill={c} style={{ font: `700 7.5px ${K.mono}` }}>{i + 1}</text>}
          </g>
        );
      })}
    </svg>
  );
}

function AsmPartDialog({ kit0, first, close }) {
  useKobo();
  // the guide's kit as it is now (each change rebuilds it); the dialog goes when the guide does, or its part does
  const kit = !asmNow ? null : asmNow.kit && asmNow.kit.partList ? asmNow.kit : kit0;
  const [at, setAt] = useState(first), [sel, setSel] = useState(null), [drag, setDrag] = useState(null), svgRef = useRef(null);
  const all = kit ? partDrawings(kit) : [], d = all.find(x => x.keys.includes(at));
  useEffect(() => { if (!d) close(); }, [!d]);
  if (!d) return null;
  const f = d.frame, edit = !!kit.choose && !!asmNow && asmNow.kit === kit && !d.tube;       // a frame's tubes take no holes but Kobo's (cleanPartHoles)
  const alike = all.filter(x => x.letter === d.letter && x.name === d.name);
  const holes = d.holes.map(o => (drag && o.kind === 'mine' && o.id === drag.id ? { ...o, u: drag.u, v: drag.v } : o));
  const ownList = d.holes.filter(o => o.kind === 'mine').map(({ id, face, u, v, dia, depth }) => ({ id, face, u, v, dia, depth }));
  const cur = sel ? holes.find(o => o.kind === 'mine' && o.id === sel) : null;
  const save = (list) => partSave(kit, d.keys, list);
  const change = (id, patch) => save(ownList.map(o => (o.id === id ? { ...o, ...patch } : o)));
  // room for another: 12 on a part, 60 in the piece (cleanPartHoles), counting each part this drawing stands for
  const inPiece = Object.values(kit.partHoles || {}).reduce((n, p) => n + p.holes.length, 0);
  const full = ownList.length >= PART_HOLES || inPiece + d.count > PIECE_HOLES;
  const add = () => {
    const ids = d.keys.flatMap(k => ((kit.partHoles[k] && kit.partHoles[k].holes) || []).map(o => Number(o.id.slice(1))));
    const id = `h${Math.max(0, ...ids) + 1}`;
    save([...ownList, { id, face: f.faces[1], u: partSnap(f.len / 2), v: partSnap(f.wid / 2), dia: 0.008, depth: null }]);
    setSel(id);
  };
  // dragging one of the maker's holes on the drawing: snapped, kept on the board, saved when it's let go
  const pointAt = (e) => {
    const svg = svgRef.current, m = svg && svg.getScreenCTM(); if (!m) return null;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const W = 360, ML = 60, MR = 34, MT = 24, k = Math.min((W - ML - MR) / f.len, 230 / f.wid), yb = MT + f.wid * k;
    return { u: partSnap(Math.min(f.len, Math.max(0, (p.x - ML) / k))), v: partSnap(Math.min(f.wid, Math.max(0, (yb - p.y) / k))) };
  };
  const pick = (id, e) => {
    if (!edit || e.button !== 0) return;
    e.preventDefault(); setSel(id);
    const o = holes.find(x => x.id === id), start = { id, u: o.u, v: o.v, moved: false };
    setDrag(start);
    const svg = svgRef.current; let now = start;
    const move = (ev) => { const q = pointAt(ev); if (q && (q.u !== now.u || q.v !== now.v)) { now = { ...now, ...q, moved: true }; setDrag(now); } };
    const up = () => {
      svg.removeEventListener('pointermove', move); svg.removeEventListener('pointerup', up); svg.removeEventListener('pointercancel', up);
      setDrag(null);
      if (now.moved) change(id, { u: now.u, v: now.v });
    };
    svg.setPointerCapture(e.pointerId);
    svg.addEventListener('pointermove', move); svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  };
  // what's wrong with the maker's holes here (kit.partChecks), once each, by the hole's number
  const num = (id) => holes.findIndex(o => o.kind === 'mine' && o.id === id) + 1;
  const checks = [...new Map((kit.partChecks || []).filter(c => d.keys.includes(c.key) && c.id).map(c => [`${c.id}|${c.code}`, c])).values()];
  const edgeName = (i) => `${f.edges[i]} edge`;
  const which = (x) => {
    const side = /-l$/.test(x.keys[0]) ? 'Left' : /-r$/.test(x.keys[0]) ? 'Right' : x.keys[0] === 'plinth-f' ? 'Front' : x.keys[0] === 'plinth-b' ? 'Back' : '';
    return `${side ? `${side}, ` : ''}${uLen(x.frame.len, 'cut')} × ${uLen(x.frame.wid, 'cut')}${x.count > 1 ? ` (× ${x.count})` : ''}${x.holes.some(o => o.kind === 'mine') ? ', with your holes' : ''}`;
  };
  // the part's timeline in the guide's 3D, from the sheet it's cut from (assembly.jsx, asmTimelineOpen): the dialog makes way for it
  const timed = !d.tube && !!asmNow && asmNow.kit === kit && !!kit.work && !!kit.stock && kit.stock.kind === 'sheets';
  const seeMade = () => { close(); asmTimelineOpen(at); };
  return (
    <KoboDialog title={`${d.label}${d.count > 1 ? ` × ${d.count}` : ''}`} onClose={close} full area="part-drawing" cancel={null}
      actions={(edit || timed) && (
        <>
          {timed && <Button variant="outlined" startIcon={<HistoryIcon size={18} />} onClick={seeMade} data-ga="part-see-made">See it made</Button>}
          {edit && <Button variant="outlined" startIcon={<PlusIcon size={18} />} onClick={add} disabled={full} data-ga="part-hole-add">Add a hole</Button>}
        </>
      )}
      top={alike.length > 1 && (
        <TextField select size="small" label="Which part" value={d.keys[0]} onChange={(e) => { setAt(e.target.value); setSel(null); }} sx={{ minWidth: 240 }}
          slotProps={{ htmlInput: { 'data-ga': 'part-which' } }}>
          {alike.map(x => <MenuItem key={x.keys[0]} value={x.keys[0]}>{which(x)}</MenuItem>)}
        </TextField>
      )}>
      <Box>
        {d.frame.ends ? <TubeSvg d={d} /> : <PartSvg d={d} holes={holes} sel={sel} pick={pick} svgRef={svgRef} edit={edit} />}
        <AsmNote sx={{ mt: 2 }}>
          {`${d.tube ? `${uLen(f.len, 'cut')} long${f.ends && !f.ends.cope[0] && !f.ends.cope[1] ? ' on its longest side' : ''}` : `${uLen(f.len, 'cut')} × ${uLen(f.wid, 'cut')}, ${mm(f.t)} mm thick`}${d.count > 1 ? `: make ${d.count} like this` : ''}.${f.ends ? ` ${f.ends.said}. An angle is off a square cut, as a mitre saw’s scale has it.` : ''}${d.tube && !holes.length ? '' : ` Seen from its ${PART_FACE_NAMES[f.faces[1]]} face, measured from its ${edgeName(0)} (on the left) and its ${edgeName(1)} (at the bottom), the heavy lines; dashed holes are drilled from the ${PART_FACE_NAMES[f.faces[0]]} face, filled ones go right through.`}`}
        </AsmNote>
        <AsmNote sx={{ mt: 1 }}>
          {!holes.length && !(d.marks || []).length && `${partBare(d)} `}
          {/* only where the 3D lets them drag (asmDragOf: someone's own piece in the studio, with its design) */}
          {holes.some(o => o.kind !== 'mine') && (edit && kit.design && !kit.tubes ? 'Kobo’s holes, in black, come from the design: drag a shelf or a door in the 3D to move them. ' : 'Kobo’s holes, in black, come from the design. ')}
          {holes.some(o => o.edge) && `${PART_EDGES} `}
          {holes.some(o => o.kind === 'joint') && `${PART_JOINTS} `}
          {holes.some(o => o.sink) && `${PART_SINK} `}
          {edit ? (ownList.length ? 'Yours are green: tap one to change it, or drag it on the drawing.' : 'Add your own holes (a cable’s, a peg’s, a fitting’s) with Add a hole.') : ''}
          {full && edit ? ` That’s as many as a part takes (${PART_HOLES}, ${PIECE_HOLES} in a piece).` : ''}
        </AsmNote>
      </Box>
      {checks.map(c => <Alert key={`${c.id}${c.code}`} severity="warning" sx={{ py: 0 }}>{`Hole ${num(c.id)}: ${c.msg}`}</Alert>)}
      {!!(holes.length || (d.marks || []).length) && (
        <TableContainer sx={{ overflowX: 'auto', flex: 'none' }}>
          <Table size="small" aria-label={`The holes in ${d.label}`} sx={{ '& td, & th': { px: 1.5, whiteSpace: 'nowrap' }, '& td': { fontFamily: K.mono, fontSize: 12.5 } }}>
            <TableHead>
              <TableRow>
                <TableCell>Hole</TableCell><TableCell>{`From the ${edgeName(0)}`}</TableCell><TableCell>{`From the ${edgeName(1)}`}</TableCell>
                <TableCell>Bit</TableCell><TableCell>Depth</TableCell><TableCell>Face</TableCell><TableCell>For</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {holes.map((o, i) => {
                const mine = o.kind === 'mine', tap = mine && edit ? () => setSel(o.id === sel ? null : o.id) : undefined;
                return (
                  <TableRow key={i} hover={!!tap} selected={mine && o.id === sel} onClick={tap} tabIndex={tap ? 0 : undefined} role={tap ? 'button' : undefined}
                    onKeyDown={tap ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tap(); } } : undefined}
                    sx={{ cursor: tap ? 'pointer' : 'default', '& td:first-of-type': { color: mine ? K.accent : K.fg, fontWeight: 700 } }}>
                    <TableCell>{i + 1}</TableCell><TableCell>{partMm(o.u)}</TableCell><TableCell>{partMm(o.v)}</TableCell>
                    <TableCell>{partBit(o.dia)}</TableCell><TableCell>{o.depth === null ? 'through' : partMm(o.depth)}</TableCell>
                    <TableCell>{PART_FACE_NAMES[o.face] || o.face}</TableCell><TableCell sx={{ fontFamily: 'inherit !important' }}>{o.label}</TableCell>
                  </TableRow>
                );
              })}
              {(d.marks || []).map((m, i) => (
                <TableRow key={`m${i}`}>
                  <TableCell>{`+${i + 1}`}</TableCell><TableCell>{partMm(m.u)}</TableCell><TableCell>{partMm(m.v)}</TableCell>
                  <TableCell>mark</TableCell><TableCell /><TableCell>{PART_FACE_NAMES[m.face] || m.face}</TableCell><TableCell sx={{ fontFamily: 'inherit !important' }}>{m.label}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
      {cur && edit && <PartHoleForm key={cur.id} o={cur} n={num(cur.id)} f={f} change={(patch) => change(cur.id, patch)}
        remove={() => { save(ownList.filter(o => o.id !== cur.id)); setSel(null); }} />}
    </KoboDialog>
  );
}

/* One of the maker's holes: its face (chips), where it is from the two edges, the bit (Kobo's usual sizes, or another), and right
   through or how deep. Each change is saved as it's made. */
function PartHoleForm({ o, n, f, change, remove }) {
  const listed = PART_BITS.includes(Math.round(o.dia * 1000 * 10) / 10);
  const [other, setOther] = useState(!listed);
  return (
    <Box component="section" aria-label={`Hole ${n}`} sx={{ display: 'flex', flexDirection: 'column', gap: 3, p: 3, border: 1, borderColor: 'divider', borderRadius: 2 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
        <Typography variant="subtitle2" component="h3">{`Hole ${n}, yours`}</Typography>
        <Button color="error" size="small" startIcon={<TrashIcon size={16} />} onClick={remove} data-ga="part-hole-remove">Take it out</Button>
      </Stack>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="body2" sx={{ mr: 1 }}>Drilled from</Typography>
        {f.faces.map(face => <Chip key={face} label={`the ${PART_FACE_NAMES[face]}`} color={o.face === face ? 'primary' : 'default'} variant={o.face === face ? 'filled' : 'outlined'}
          onClick={() => { if (o.face !== face) change({ face }); }} data-ga="part-hole-face" />)}
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <MmField label={`From the ${f.edges[0]} edge`} value={o.u} max={f.len} onChange={(u) => change({ u })} ga="part-hole-u" />
        <MmField label={`From the ${f.edges[1]} edge`} value={o.v} max={f.wid} onChange={(v) => change({ v })} ga="part-hole-v" />
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
        <TextField select size="small" label="Bit" value={other ? 'other' : String(Math.round(o.dia * 1000 * 10) / 10)} fullWidth
          onChange={(e) => { if (e.target.value === 'other') setOther(true); else { setOther(false); change({ dia: Number(e.target.value) / 1000 }); } }}
          slotProps={{ htmlInput: { 'data-ga': 'part-hole-bit' } }}>
          {PART_BITS.map(b => <MenuItem key={b} value={String(b)}>{`${b} mm`}</MenuItem>)}
          <MenuItem value="other">Another size…</MenuItem>
        </TextField>
        {other && <MmField label="Its size" mm value={o.dia} min={0.002} max={0.12} onChange={(dia) => change({ dia })} ga="part-hole-dia" />}
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ alignItems: { sm: 'center' } }}>
        <FormControlLabel sx={{ flex: 'none' }} control={<Switch checked={o.depth === null} onChange={(e) => change({ depth: e.target.checked ? null : Math.min(f.t, 0.01) })}
          slotProps={{ input: { 'data-ga': 'part-hole-through' } }} />} label="Right through" />
        {o.depth !== null && <MmField label="How deep" value={o.depth} min={0.001} max={f.t} onChange={(depth) => change({ depth })} ga="part-hole-depth" />}
      </Stack>
    </Box>
  );
}
