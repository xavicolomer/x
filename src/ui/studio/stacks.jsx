/* =====================================================================
   Work (src/processes.js): what's done to a piece, step by step, on the parts each stack is on.
   WorkStacks is How it's made's Work section (the Parts tab): one card a stack, saying where it goes (chips of the piece's parts), its
   steps in the order they're done (each a row: what it is, how much it takes and who does it, its coats, and a menu to move it, give it
   to a maker or take it out), what's wrong with the order (its checks; a stop isn't saved), the presets that fill it, and Add a step.
   Each change goes through kit.choose, like the runners, and rebuilds the guide: the steps, Shopping and the looks follow. The
   cutting, drilling and putting it together are in every stack and done once: moving one moves it in every stack, so the stacks never
   disagree on their order (mergeStacks' stop), and who does one does it for all.
   The room's bought furniture has the same editor in a dialog (workDialog, from its panel), on a stand-in kit (productWorkKit): a
   stack on each of its two parts (processes.js productSlots), no cutting, drilling or putting together, and a fabric for a soft part.
   ===================================================================== */
const WORK_TARGET_NAMES = { all: 'All of it', carcass: 'Box and shelves', front: 'Drawer fronts', door: 'Doors', back: 'Back', box: 'Drawers’ boxes', main: 'The piece', trim: 'Frame and legs' };
const workTargetName = (t) => WORK_TARGET_NAMES[t] || t;
/* The presets a stack can start from: the finishes' (FINISH_PRESETS) and a film on the parts, laid flat before it's put together. */
const WORK_PRESETS = {
  ...Object.fromEntries(Object.entries(FINISH_PRESETS).map(([k, P]) => [k, { chip: P.chip, about: P.about, layers: P.layers }])),
  film: { chip: 'Wrapped in film', about: 'Covered in an adhesive film, a wood, a stone or a plain colour, on the parts laid flat: no paint, nothing to dry.', film: true },
  fabric: { chip: 'Re-covered in fabric', about: 'Its cover made again in a fabric you choose, by an upholsterer: they measure it and tell you how many metres to buy.', fabric: true },
};
/* The presets a stack can take: a soft part only a fabric, a hard one the finishes and a film. */
const workPresetsFor = (soft) => Object.keys(WORK_PRESETS).filter(k => (soft ? k === 'fabric' : k !== 'fabric'));
/* Which preset a stack's own steps are, if any (the shared steps left out). */
function workPresetOf(steps) {
  const own = steps.filter(s => !WORK_SHARED.includes(s.kind)), sig = (xs) => xs.map(s => s.kind + (s.grit || '')).join(',');
  if (own.length === 1 && (own[0].kind === 'film' || own[0].kind === 'fabric')) return own[0].kind;
  return Object.keys(FINISH_PRESETS).find(k => sig(FINISH_PRESETS[k].layers) === sig(own)) || null;
}
/* A stack with its own steps replaced by a preset's: the coats after it's put together, a film before (flat; on a piece that comes
   made, its only step), a fabric by an upholsterer. cover: the film or the fabric. */
function workWithPreset(st, key, color, cover) {
  const shared = st.steps.filter(s => WORK_SHARED.includes(s.kind));
  if (key === 'film') {
    const at = shared.findIndex(s => s.kind === 'assemble');
    return { ...st, steps: at < 0 ? [...shared, { kind: 'film', film: cover }] : [...shared.slice(0, at), { kind: 'film', film: cover }, ...shared.slice(at)] };
  }
  if (key === 'fabric') return { ...st, steps: [...shared, { kind: 'fabric', fabric: cover, by: { who: 'maker', maker: null } }] };
  const layers = FINISH_PRESETS[key].layers.map(l => (l.kind === 'paint' ? { ...l, paint: null, color } : { ...l }));
  return { ...st, steps: [...shared, ...layers] };
}
/* The shared steps' order in one stack, given to every other: each keeps its own steps where they are, and its shared ones take the
   new order in the places they had. */
function workShareOrder(stacks, from) {
  const order = stacks[from].steps.filter(s => WORK_SHARED.includes(s.kind)).map(s => s.kind);
  return stacks.map((st, i) => {
    if (i === from) return st;
    const mine = Object.fromEntries(st.steps.filter(s => WORK_SHARED.includes(s.kind)).map(s => [s.kind, s]));
    let k = 0;
    return { ...st, steps: st.steps.map(s => (WORK_SHARED.includes(s.kind) ? mine[order[k++]] || { kind: order[k - 1] } : s)) };
  });
}
/* The line under a step's row (its title is workTitle, processes.js): how much it takes (the coats' tins for the stack's area) and who does it. */
function workStepSmall(s, area, mat) {
  const who = s.by ? WHO[s.by.who] : 'You';
  if (WORK_KINDS[s.kind].coats && area > 0) return `${who} · ${finishAmount(s, area)}`;
  if (s.kind === 'sand') return `${who} · on the sanding block${mat === 'pine' || mat === 'plywood' || mat === 'osb' ? ', along the grain' : ''}`;
  if (s.kind === 'film') return `${who} · ${[s.film.shop, s.film.code].filter(Boolean).join(' · ') || 'its shop'} · roll ${uLen(s.film.rollW)} × ${uRun(s.film.rollL)}`;
  if (s.kind === 'fabric') return `${who} · ${[s.fabric.shop, s.fabric.code].filter(Boolean).join(' · ') || 'its shop'} · ${s.metres ? `${s.metres} m` : 'ask your upholsterer how many metres'}`;
  return who;
}
function WorkThumb({ s }) {
  const c = s.film || s.fabric;
  if (c) return <Box aria-hidden="true" sx={{ ...ASM_THUMB, ...(c.src ? pickImg(blobSrc(c.src)) : catSwatch(c.surface, c.color)) }} />;
  return <AsmThumb pic={s.kind === 'paint' ? { swatch: s.color } : { icon: WORK_KINDS[s.kind].icon }} />;
}
/* Save the stacks, unless one of them has a stop (what can't work at all): then say why, and keep what there was. */
function asmWorkSet(kit, stacks) {
  if (kit.product) { kit.save(stacks); return; }
  if (!kit.choose || !asmNow || asmNow.kit !== kit) return;
  const base = { kit: true, soft: false, material: kit.work.material };
  for (const st of stacks) {
    const stop = stackState(base, kitStacks({ stacks: [st] }).stacks[0].steps).checks.find(c => c.level === 'stop');
    if (stop) { toast(stop.text); return; }
  }
  kit.choose({ stacks: stacks.map(st => ({ id: st.id, on: st.on, steps: st.steps })) });
  openAssembly(kit.source(), true);
}
function asmPickFilm(cur, onPick) {
  pickMaterial({ kind: 'film', title: 'Adhesive film', cur, onPick: (p) => { const film = p && coverFromProduct(p, 'film'); if (film) onPick(film); } });
}
function asmPickFabric(cur, onPick) {
  pickMaterial({ kind: 'fabric', title: 'Fabric', cur, onPick: (p) => { const fabric = p && coverFromProduct(p, 'fabric'); if (fabric) onPick(fabric); } });
}
function asmPickWorkPaint(cur, onPick) {
  pickMaterial({ kind: 'paint', title: 'Paint for the piece', list: readyPaints().filter(p => p.paint.wood), cur,
    none: ['Any furniture paint', 'An enamel for wood in the colour you choose: Kobo counts the tins, any brand'], onPick: (p) => onPick(asmFinishPaint(p)) });
}

/* Who does a maker's step: up to WORK_MAKERS_SHOWN of the makers Kobo checked who offer its service (Makers, pages/makers.jsx,
   whose list is kept a minute), each to their page, then the Makers page showing only that service. Off the web there are none. */
const WORK_MAKERS_SHOWN = 3;
function WorkMakers({ kind }) {
  useKobo();
  const ids = (WORK_KINDS[kind] && WORK_KINDS[kind].service) || [];
  useEffect(() => {
    if (!makersOn() || (makerList && Date.now() - makerListAt < 60000)) return;
    makerLoadList().then(render, () => {});
  }, []);
  const near = makersOn() && makerList ? makerList.filter(m => m.p.services.some(x => ids.includes(x))) : [];
  const all = ids.length ? `#makers=${ids[0]}` : '#makers';
  return (
    <>
      {near.slice(0, WORK_MAKERS_SHOWN).map((m, j) => (
        <Fragment key={m.id}>{j > 0 && ', '}<Link href={`#maker=${m.id}`} target="_blank" rel="noopener" data-ga="work-maker">{m.p.name}</Link></Fragment>
      ))}
      {near.length > 0 && ' · '}
      <Link href={all} target="_blank" rel="noopener" data-ga="work-makers">{near.length > WORK_MAKERS_SHOWN ? `${near.length - WORK_MAKERS_SHOWN} more on Makers` : near.length ? 'All on Makers' : 'Find one on Makers'}</Link>
    </>
  );
}

/* One step's row: what it is, how much and who, its coats, and its menu. */
function WorkStepRow({ kit, stacks, si, i, can }) {
  const st = stacks[si], s = st.steps[i], K = WORK_KINDS[s.kind], shared = WORK_SHARED.includes(s.kind), [menu, setMenu] = useState(null), timer = useRef(0);
  const area = kit.work.areas[si], mat = kit.work.material;
  const put = (steps) => { const next = stacks.map((x, j) => (j === si ? { ...x, steps } : x)); asmWorkSet(kit, shared ? workShareOrder(next, si) : next); };
  const change = (x) => put(st.steps.map((y, j) => (j === i ? x : y)));
  const move = (d) => { const steps = st.steps.slice(), j = i + d; [steps[i], steps[j]] = [steps[j], steps[i]]; put(steps); };
  // who does a shared step does it for every stack
  const by = (who) => {
    const set = (x) => { const y = { ...x }; if (who === 'you') delete y.by; else y.by = who === 'shop' ? { who: 'shop' } : { who: 'maker', maker: null }; return y; };
    if (shared) asmWorkSet(kit, stacks.map(x => ({ ...x, steps: x.steps.map(y => (y.kind === s.kind ? set(y) : y)) })));
    else change(set(s));
  };
  const colour = (c) => { clearTimeout(timer.current); timer.current = setTimeout(() => change({ ...s, paint: null, color: c }), 300); };
  const close = (fn) => () => { setMenu(null); fn(); };
  const who = s.by ? s.by.who : 'you', name = workTitle(s);
  return (
    <AsmRow lead={<WorkThumb s={s} />} title={name}
      small={<>{workStepSmall(s, area, mat)}{who === 'maker' && <> · <WorkMakers kind={s.kind} /></>}</>}
      end={<>
        {can && s.kind === 'paint' && !s.paint && (
          <Box component="input" type="color" aria-label="The paint’s colour" defaultValue={s.color} onChange={(e) => colour(e.target.value)} data-ga="work-colour"
            sx={{ width: 40, height: 40, p: 0.5, flex: 'none', border: 1, borderColor: 'divider', borderRadius: 2, bgcolor: 'background.paper', cursor: 'pointer' }} />
        )}
        {can && s.kind === 'fabric' && (
          <TextField size="small" type="number" label="Metres" defaultValue={s.metres || ''} data-ga="work-metres" sx={{ width: 84, flex: 'none' }}
            slotProps={{ htmlInput: { min: 0.1, max: 100, step: 0.1, 'aria-label': 'Metres of fabric to buy' } }}
            onBlur={(e) => { const m = Number(e.target.value); if ((m || null) !== (s.metres || null)) change({ ...s, metres: m > 0 ? m : null }); }} />
        )}
        {K.coats && (can
          ? <TextField select size="small" value={s.coats} onChange={(e) => change({ ...s, coats: Number(e.target.value) })}
            slotProps={{ htmlInput: { 'aria-label': `Coats of ${K.name.toLowerCase()}`, 'data-ga': 'work-coats' } }} sx={{ width: 104, flex: 'none' }}>
            {Array.from({ length: K.coats[1] - K.coats[0] + 1 }, (_, j) => K.coats[0] + j).map(c => <MenuItem key={c} value={c}>{plural(c, 'coat')}</MenuItem>)}
          </TextField>
          : <Num sx={{ flex: 'none' }}>{plural(s.coats, 'coat')}</Num>)}
        {can && (
          <>
            <Tooltip title="More">
              <IconButton aria-label={`More: ${name}`} aria-haspopup="menu" onClick={(e) => setMenu(e.currentTarget)} data-ga="work-step-menu" sx={{ width: 44, height: 44, flex: 'none' }}>
                <MoreHorizontalIcon size={18} />
              </IconButton>
            </Tooltip>
            <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
              <MenuItem disabled={i === 0} onClick={close(() => move(-1))} sx={{ gap: 3, minHeight: 44 }}><ChevronUpIcon size={18} />Move up</MenuItem>
              <MenuItem disabled={i === st.steps.length - 1} onClick={close(() => move(1))} sx={{ gap: 3, minHeight: 44 }}><ChevronDownIcon size={18} />Move down</MenuItem>
              <Divider />
              {[['you', 'Done by you', UserIcon], ['maker', 'Done by a maker', WrenchIcon], ...(s.kind === 'cut' ? [['shop', 'Cut by the shop', StoreIcon]] : [])].map(([k, label, Ic]) => (
                <MenuItem key={k} selected={who === k} onClick={close(() => by(k))} sx={{ gap: 3, minHeight: 44 }}><Ic size={18} />{label}</MenuItem>
              ))}
              {(s.kind === 'paint' || s.kind === 'film' || s.kind === 'fabric') && <Divider />}
              {s.kind === 'fabric' && <MenuItem onClick={close(() => asmPickFabric(s.fabric.ref, (fabric) => change({ ...s, fabric })))} sx={{ gap: 3, minHeight: 44 }}><ScissorsIcon size={18} />Change the fabric</MenuItem>}
              {s.kind === 'paint' && <MenuItem onClick={close(() => asmPickWorkPaint(s.paint ? s.paint.ref : null, (paint) => change({ ...s, paint, color: (paint && paint.color) || s.color })))} sx={{ gap: 3, minHeight: 44 }}><PaintbrushIcon size={18} />Change the paint</MenuItem>}
              {s.kind === 'film' && <MenuItem onClick={close(() => asmPickFilm(s.film.ref, (film) => change({ ...s, film })))} sx={{ gap: 3, minHeight: 44 }}><StickyNoteIcon size={18} />Change the film</MenuItem>}
              {!shared && <Divider />}
              {!shared && <MenuItem onClick={close(() => put(st.steps.filter((_, j) => j !== i)))} sx={{ gap: 3, minHeight: 44, color: 'error.main' }}><TrashIcon size={18} />Take it out</MenuItem>}
            </Menu>
          </>
        )}
      </>} />
  );
}

/* One stack's card. */
function WorkStackCard({ kit, stacks, si, can }) {
  const st = stacks[si], end = kit.work.ends[si], [addAt, setAddAt] = useState(null), [menu, setMenu] = useState(null), preset = workPresetOf(st.steps);
  // what it covers: all of it, the rest (on all of it, with other stacks on some parts), or the parts it names
  const nm = (t) => (kit.work.names && kit.work.names[t]) || workTargetName(t);
  const covers = stackCovers(stacks, si, kit.work.roles), names = (ts) => andList(ts.map(t => nm(t).toLowerCase()));
  const color = kit.finish || '#f6f5f1', title = !covers ? 'On all of it' : st.on.includes('all') ? (covers.length ? `On the rest: ${names(covers)}` : 'On nothing: other stacks have every part') : `On ${names(covers)}`;
  // a bought piece's stack is on one of its parts, soft (a fabric) or hard; a kit's are hard
  const soft = !!(kit.product && kit.work.slotOf(st).soft), taken = kit.product ? new Set(stacks.flatMap((x, j) => (j === si ? [] : x.on))) : null;
  const set = (x) => asmWorkSet(kit, stacks.map((y, j) => (j === si ? x : y)));
  const toggle = (t) => {
    if (kit.product) { if (!st.on.includes(t) && !taken.has(t)) set({ ...st, on: [t] }); return; }
    const on = st.on.includes(t) ? st.on.filter(x => x !== t) : [...st.on, t]; if (on.length) set({ ...st, on });
  };
  const choosePreset = (key) => {
    if (key === 'film') asmPickFilm(null, (film) => set(workWithPreset(st, 'film', color, film)));
    else if (key === 'fabric') asmPickFabric(null, (fabric) => set(workWithPreset(st, 'fabric', color, fabric)));
    else set(workWithPreset(st, key, color));
  };
  // a step to add: at the end, or a film before it's put together (on the parts, flat; at the end on a piece that comes made)
  const add = (x) => {
    setAddAt(null);
    const at = st.steps.findIndex(s => s.kind === 'assemble');
    const push = (s) => set({ ...st, steps: s.kind === 'film' && at >= 0 ? [...st.steps.slice(0, at), s, ...st.steps.slice(at)] : [...st.steps, s] });
    if (x.kind === 'film') asmPickFilm(null, (film) => push({ kind: 'film', film }));
    else if (x.kind === 'fabric') asmPickFabric(null, (fabric) => push({ kind: 'fabric', fabric, by: { who: 'maker', maker: null } }));
    else push(x.kind === 'paint' ? { kind: 'paint', coats: 2, paint: null, color } : x.kind === 'sand' ? { kind: 'sand', grit: x.grit } : { kind: x.kind, coats: WORK_KINDS[x.kind].coats[2] });
  };
  const more = soft ? [{ kind: 'fabric', label: WORK_KINDS.fabric.name }]
    : [...FINISH_GRITS.map(grit => ({ kind: 'sand', grit, label: `Sanding, ${grit} grit` })), ...['primer', 'paint', 'oil', 'varnish', 'film'].map(kind => ({ kind, label: WORK_KINDS[kind].name }))];
  return (
    <Paper variant="outlined" data-stack={st.id} sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 2 }}>
        <Typography variant="body2" component="h4" sx={{ fontWeight: 700, flex: 1, minWidth: 0, m: 0, overflowWrap: 'anywhere' }}>{title}</Typography>
        {can && (stacks.length > 1 || kit.product) && (
          <>
            <Tooltip title="More">
              <IconButton aria-label={`More: ${title}`} aria-haspopup="menu" onClick={(e) => setMenu(e.currentTarget)} data-ga="work-stack-menu" sx={{ width: 44, height: 44, flex: 'none' }}><MoreHorizontalIcon size={18} /></IconButton>
            </Tooltip>
            <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
              <MenuItem onClick={() => { setMenu(null); asmWorkSet(kit, stacks.filter((_, j) => j !== si)); }} sx={{ gap: 3, minHeight: 44, color: 'error.main' }}><TrashIcon size={18} />{kit.product ? 'Leave it as it comes' : 'Take this stack out'}</MenuItem>
            </Menu>
          </>
        )}
      </Stack>
      {(can || st.on.length > 1) && (
        <Stack direction="row" role="group" aria-label={`Where: ${title}`} sx={{ flexWrap: 'wrap', gap: 1.5 }}>
          {(can ? kit.work.targets : st.on).map(t => {
            const on = st.on.includes(t);
            const off = !!(taken && taken.has(t) && !on);
            return <Chip key={t} size="small" label={nm(t)} clickable={can && !off} disabled={off} aria-pressed={on} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'}
              onClick={can && !off ? () => toggle(t) : undefined} data-target={t} data-ga="work-target" />;
          })}
        </Stack>
      )}
      {can && (
        <Stack direction="row" role="group" aria-label={`Start from: ${title}`} sx={{ flexWrap: 'wrap', gap: 1.5 }}>
          {workPresetsFor(soft).map(key => [key, WORK_PRESETS[key]]).map(([key, P]) => (
            <Chip key={key} size="small" label={P.chip} clickable aria-pressed={key === preset} color={key === preset ? 'primary' : 'default'} variant={key === preset ? 'filled' : 'outlined'}
              onClick={() => { if (key !== preset) choosePreset(key); }} data-preset={key} data-ga="work-preset" />
          ))}
        </Stack>
      )}
      {preset && <AsmNote>{WORK_PRESETS[preset].about}</AsmNote>}
      <AsmList>
        {st.steps.map((s, i) => <WorkStepRow key={`${i}-${s.kind}${s.grit || ''}`} kit={kit} stacks={stacks} si={si} i={i} can={can} />)}
      </AsmList>
      {end.checks.map((c, i) => (
        <Stack key={i} direction="row" spacing={1.5} sx={{ alignItems: 'flex-start', color: c.level === 'stop' ? 'error.main' : 'text.secondary' }}>
          <TriangleAlertIcon size={16} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
          <AsmNote sx={{ color: 'inherit' }}>{c.text}</AsmNote>
        </Stack>
      ))}
      {can && (
        <Box>
          <Button variant="outlined" size="small" startIcon={<PlusIcon size={16} />} aria-haspopup="menu" aria-expanded={addAt ? 'true' : 'false'} onClick={(e) => setAddAt(e.currentTarget)} data-ga="work-add">Add a step</Button>
          <Menu anchorEl={addAt} open={!!addAt} onClose={() => setAddAt(null)}>
            {more.map(x => <MenuItem key={x.label} onClick={() => add(x)} sx={{ gap: 3, minHeight: 44 }}><AsmIcon name={WORK_KINDS[x.kind].icon} />{x.label}</MenuItem>)}
          </Menu>
        </Box>
      )}
    </Paper>
  );
}

/* How it's made's Work section: a kit's stacks, and Add a stack. Someone else's piece shows its work as it is. */
function WorkStacks({ kit }) {
  const W = kit.work, can = !!kit.choose, stacks = W.stacks;
  const plainKit = !can && W.legacy && !(kit.finishing && kit.finishing.layers);
  if (plainKit) return null;
  // a new stack: on a part no stack names yet (or the one asked for), with the shared steps in the order the first has them
  const named = new Set(stacks.flatMap(st => st.on));
  const addStack = (want) => {
    const id = Array.from({ length: WORK_STACKS }, (_, i) => `s${i + 1}`).find(x => !stacks.some(st => st.id === x));
    const on = want || W.roles.find(t => !named.has(t)) || W.roles[0] || 'all';
    asmWorkSet(kit, [...stacks, { id, on: [on], steps: stacks.length ? stacks[0].steps.filter(s => WORK_SHARED.includes(s.kind)).map(s => ({ ...s })) : [] }]);
  };
  const free = kit.product ? W.slots.filter(s => !named.has(s.id)) : [];
  return (
    <>
      <AsmH id="asm-work-h">Work</AsmH>
      <AsmNote>{kit.product ? 'What’s done to it, step by step, on each of its parts: painted, oiled, wrapped in a film, or re-covered in a fabric. The room and Shopping follow.'
        : can ? 'What’s done to it, step by step, in the order it’s done: one stack for each part that’s worked differently (the fronts in a film, the box painted). The steps, Shopping and the looks follow.'
          : 'What its maker does to it, step by step.'}</AsmNote>
      {W.stop && (
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start', color: 'error.main' }}>
          <TriangleAlertIcon size={16} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} /><AsmNote sx={{ color: 'inherit' }}>{W.stop}</AsmNote>
        </Stack>
      )}
      <Stack spacing={2} aria-labelledby="asm-work-h">
        {stacks.map((st, si) => <WorkStackCard key={st.id} kit={kit} stacks={stacks} si={si} can={can} />)}
      </Stack>
      {can && !kit.product && stacks.length < WORK_STACKS && (
        <Box><Button variant="outlined" size="small" startIcon={<LayersIcon size={16} />} onClick={() => addStack()} data-ga="work-add-stack">Add a stack</Button></Box>
      )}
      {can && free.length > 0 && (
        <Stack direction="row" sx={{ gap: 2, flexWrap: 'wrap' }}>
          {free.map(s => <Button key={s.id} variant="outlined" size="small" startIcon={<LayersIcon size={16} />} onClick={() => addStack(s.id)} data-slot={s.id} data-ga="work-add-stack">{`Work on ${s.name.toLowerCase()}`}</Button>)}
        </Stack>
      )}
      {W.legacy && kit.finishing && kit.finishing.notes.map((t, i) => <AsmNote key={i}>{t}</AsmNote>)}
    </>
  );
}

/* ---------- The room's bought furniture ---------- */
/* A bought piece's work as the editor reads a kit's (processes.js productWork): its parts as the targets, each stack's end and area,
   and save, which keeps the stacks on the piece (unless one has a stop) and redraws it in the room. */
function productWorkKit(it) {
  const p = it.p, W = productWork(p), mine = studio.mode === 'edit' && !it.locked;
  return {
    product: true, finish: p.color, choose: mine ? () => {} : null,
    work: { stacks: W.stacks, ends: W.ends, areas: W.areas, slots: W.slots, slotOf: W.slotOf, roles: W.slots.map(s => s.id), targets: W.slots.map(s => s.id),
      names: Object.fromEntries(W.slots.map(s => [s.id, s.name])), material: null, legacy: false, stop: null },
    save: (stacks) => {
      if (!mine) return;
      for (const st of stacks) {
        const stop = stackState({ kit: false, soft: W.slotOf(st).soft }, st.steps).checks.find(c => c.level === 'stop');
        if (stop) { toast(stop.text); return; }
      }
      const make = cleanMake({ ...(p.make || {}), stacks: stacks.map(st => ({ id: st.id, on: st.on, steps: st.steps })) });
      if (make) p.make = make; else delete p.make;
      buildItem(it); syncLamps(); changed(false);
    },
  };
}
/* What a bought piece's work comes to, in a line for its panel: each part and what's done to it last. */
function productWorkSaid(p) {
  const W = productWork(p);
  if (!W.stacks.length) return 'Nothing yet: it stays as it comes.';
  return W.stacks.map((st, i) => {
    const last = st.steps.filter(s => s.kind !== 'sand').slice(-1)[0], look = W.ends[i].look;
    const what = !last ? 'nothing yet' : last.kind === 'paint' ? 'painted' : last.kind === 'film' ? `in ${last.film.name}` : last.kind === 'fabric' ? `re-covered in ${last.fabric.name}`
      : look && look.kind === 'oil' ? 'oiled' : last.kind === 'varnish' ? 'varnished' : WORK_KINDS[last.kind].name.toLowerCase();
    return `${W.slotOf(st).name}: ${what}`;
  }).join('. ') + '.';
}
/* The Work dialog for a piece in the room: the editor on its stand-in kit, made again each time the studio changes. */
function workDialog(it) {
  showDialog(({ close }) => <WorkDialog it={it} close={close} />);
}
function WorkDialog({ it, close }) {
  useKobo();
  const kit = productWorkKit(it);
  return (
    <KoboDialog title={`Work on the ${it.p.name.toLowerCase()}`} onClose={close} cancel={null} area="work">
      <WorkStacks kit={kit} />
    </KoboDialog>
  );
}
