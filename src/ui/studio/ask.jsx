/* =====================================================================
   Ask Kobo: the studio panel's third tab, a chat that knows the open home (src/ask.js, askKobo). Someone asks how much paint a
   room needs, whether a sofa goes through a door, or what from the catalogue fits a wall; the model picks one of Kobo's actions,
   Kobo runs it and works out every figure, and the reply comes back with what the action made: its sums as rows, whether it goes
   through, the products that fit with Place it and See it in 3D, a cabinet drawn to fit with Put it here and How it's made, new
   looks for a room with what went on each wall and Open it and Delete it (or the look open changed, for Undo), and rooms
   furnished in new looks with what went where, what didn't and why, and Open it and Delete it. The ids
   the reply names are chips that open that room, wall, door or piece. Web only, signed in and in edit mode, when Describe it is on (designOn: one switch and one key for both). The
   chat lives only as long as the studio (studio.ask): never saved, logged or sent anywhere but the AI service; analytics counts
   the action's kind and how many rounds, never the words.
   ===================================================================== */
// draft: the words in the field; made: the last piece the chat drew ({ design, name, limit, space, short }), for a message that changes it
const chatState = () => (studio.ask || (studio.ask = { log: [], busy: null, err: '', asking: null, picks: [], wallet: null, draft: '', pending: null, made: null }));
const chatOn = () => !!studio && studio.mode === 'edit' && !studio.version && designOn();
// what to try first, sent on a tap (the sofa in the person's units)
/* What to try, for the room open or the whole home (each is a case in tests/ask-cases.json, chip-…: change them together). */
const chatExamples = (room) => (room
  ? ['How much paint would this room need?', `Will a ${uLen(2.2, 'in')} sofa go through the door?`, 'Which wall has room for a bookcase?', 'Two ideas to make this room calmer', 'Furnish this room']
  : ['How much paint would the whole home need?', 'How big is each room?', `Will a ${uLen(2.2, 'in')} sofa get through the front door?`, 'Furnish every room']);

/* One message, or the answers to the questions Kobo asked first (answers, with the same words and its ask id: free; used: the rounds
   that ask id has had). Returns true when an answer came. */
async function chatSend(text, { answers = [], ask = null, used = 0 } = {}) {
  const A = chatState();
  if (A.busy || !text.trim()) return false;
  const st = studio, t = text.trim();
  A.busy = 'asking'; A.err = ''; A.pending = t;
  if (!answers.length) A.asking = null;
  raiseSheet(); render();
  // the chat's last exchanges, each question with the answers it was given
  const history = A.log.filter(x => x.say && !x.failed).slice(-ASK_HISTORY)
    .map(x => ({ q: x.answers && x.answers.length ? `${x.q} (${x.answers.map(a => a.answer).join('; ')})` : x.q, a: x.say }));
  const paintTool = st.paint ? { coats: st.paint.coats, coverage: st.paint.coverage, tinL: st.paint.tinL } : null;
  try {
    const r = await askKobo({ home: st.home, room: st.room && st.room.id, selected: selId, text: t, history, answers, ask, used, paintTool, draft: A.made,
      step: (s) => { if (studio === st) { A.busy = s; render(); } },
      // decorate changed the home: another look open (drawn and saved, Undo starts again) or the one open (a step to undo)
      apply: (k) => { if (studio === st) { if (k === 'look') lookChanged(); else changed(true); } } });
    track('ask', { kind: r.acts[0] || (r.askFirst ? 'ask_first' : 'reply'), rounds: r.rounds, ok: r.failed ? 0 : 1, asked: r.askFirst ? 1 : 0, answered: answers.length ? 1 : 0 });
    if (r.credits) A.wallet = { ...(A.wallet || {}), ...r.credits };
    if (studio !== st) return false;
    if (r.askFirst) { A.asking = { questions: r.questions, ask: r.ask, text: t, used: used + r.rounds }; A.picks = askPicks(r.questions, ASK_OPTIONS); }
    else {
      A.asking = null; A.log.push({ q: t, answers, say: r.say, refs: r.refs, cards: r.cards, failed: r.failed });
      const d = r.cards.find(c => c.kind === 'design');                 // the next message may change it
      if (d) A.made = { design: d.design, name: d.name, limit: d.limit, space: d.space, short: d.short };
    }
    return true;
  } catch (e) {
    if (e && e.body && e.body.credits) A.wallet = { ...(A.wallet || {}), ...e.body.credits };
    // no credits: the credits line says when more come; anything else says why, and the words go back in the field
    if (!(e && e.code === 'no_credits' && e.body && e.body.credits)) A.err = (e && e.body && e.body.error) || (e && e.code === 'timeout' ? 'That took too long; try again' : 'Kobo couldn’t answer just now. Try again in a moment');
    if (!answers.length) A.draft = t;
    return false;
  } finally { A.busy = null; A.pending = null; render(); }
}

/* A chip's room, wall, door or piece, opened: its room focused, then the wall's or door's page, or the piece selected. */
function chatOpenRef(x) {
  if (!studio) return;
  const r = studio.home.rooms.find(q => q.id === x.room);
  if (!r) { toast('That room isn’t in the home any more.'); return; }
  if (!studio.room || studio.room.id !== r.id) focusRoom(r.id);
  if (x.type === 'wall' || x.type === 'stretch') roomGo('wall:' + (x.wall || x.run.wall));
  else if (x.type === 'opening') { if (r.openings.some(o => o.id === x.o.id)) roomGo('op:' + x.o.id); else toast('That isn’t there any more.'); }
  else if (x.type === 'item') { if (r.items.some(i => i.id === x.item)) selectItem(x.item); else toast('That piece isn’t there any more.'); }
}

/* Place it: into the space it was found for (spacePut), against the free stretch it was found for (the part of it the piece was
   measured in, run), centred on it and its back to the wall, or, found for no place, into the open room like Add furniture. */
function chatPlace(c, p, part) {
  if (!studio || studio.mode !== 'edit') return;
  const sp = c.space;
  if (sp && sp.item && findItem(sp.item)) { spacePut(p.ref, sp.item, p); return; }
  const r = sp && sp.run && studio.home.rooms.find(x => x.id === sp.room);
  if (!r) { addProduct(p.ref, p); if (studio.room) toast('Added to the room. Drag it into place.'); return; }
  const run = part || sp.run, q = cleanProduct(p), mid = (run.u0 + run.u1) / 2, b = fromWall(r, run.wall, mid - q.w / 2, mid + q.w / 2, 0, q.d);
  const it = { id: newId('i'), x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2, rot: ASK_BACKS.indexOf(run.wall), p: q };
  if (!studio.room || studio.room.id !== r.id) focusRoom(r.id);
  track('add_to_room', { item_id: gaRef(p.ref), item_category: p.kind });
  ctx(r); r.items.push(it);
  syncItems(); selectItem(it.id); changed(false);
  toast('It’s in, against the wall. Undo takes it back.');
}

/* ---------- The cards: what each action made, drawn from Kobo's own data ---------- */
function ChatBox({ title, children }) {
  return (
    <Stack spacing={2} sx={{ border: 1, borderColor: 'divider', borderRadius: 2, p: 3 }}>
      {title && <Typography variant="subtitle2" component="h4" color="text.secondary">{title}</Typography>}
      {children}
    </Stack>
  );
}
function ChatSum({ c }) {
  return (
    <ChatBox title={c.title}>
      {c.rows.map(([k, v], i) => (v ? <PropsRow key={i} label={k}><Num>{v}</Num></PropsRow> : <Typography key={i} variant="body2" color="text.secondary">{k}</Typography>))}
      {c.note && <Typography variant="caption" color="text.secondary">{c.note}</Typography>}
    </ChatBox>
  );
}
function ChatPass({ c }) {
  const Ic = c.ok ? CheckIcon : XIcon;
  return (
    <ChatBox>
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <Box component="span" sx={{ display: 'grid', color: c.ok ? 'success.main' : 'error.main' }}><Ic size={18} /></Box>
        <Typography variant="body2" component="h4" sx={{ fontWeight: 600 }}>{c.ok ? 'It goes through' : 'It doesn’t go through'}</Typography>
      </Stack>
      <PropsRow label={c.piece.name}><Num>{uDims(c.piece.w, c.piece.d, c.piece.h)}</Num></PropsRow>
      <PropsRow label={c.opening.label}><Num>{uDims(c.opening.w, c.opening.h)}</Num></PropsRow>
      <Typography variant="body2">{c.ok ? 'Carried' : 'Even the best way round'} {c.way}: {c.room}.</Typography>
      <Typography variant="caption" color="text.secondary">{c.note}</Typography>
    </ChatBox>
  );
}
function ChatProduct({ n, p, c, run, sub, view, how }) {
  const edit = studio && studio.mode === 'edit';
  return (
    <ListItem disableGutters sx={{ gap: 3, alignItems: 'flex-start', py: 2, borderBottom: 1, borderColor: 'divider', '&:last-of-type': { borderBottom: 0 } }}>
      <Box aria-hidden="true" sx={{ width: 48, height: 48, borderRadius: 1.5, flexShrink: 0, bgcolor: 'grey.100', border: 1, borderColor: 'divider', backgroundSize: 'cover', backgroundPosition: 'center',
        ...(p.photo ? { backgroundImage: `url("${assetSrc(p.photo)}")` } : { bgcolor: p.color }) }} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="body2" component="p" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{n ? `${n}. ` : ''}{p.name}</Typography>
        <MetaRow sx={{ fontSize: 13 }}><span>{shopName(p)}</span><Num>{uDims(p.w, p.d, p.h)}</Num><CatPrice p={p} /></MetaRow>
        {sub && <Typography variant="caption" color="text.secondary" component="p">{sub}</Typography>}
        {(c || view || how) && (
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', mt: 1, ml: -1 }}>
            {c && edit && placeable(p) && <Button size="small" onClick={() => chatPlace(c, p, run)} data-ga="ask-place">Place it</Button>}
            {how ? <Button size="small" startIcon={<Rotate3dIcon size={14} />} onClick={() => chatHow(p)} data-ga="ask-furnish-how">How it’s made</Button>
              : KINDS[p.kind] && <Button size="small" startIcon={<Rotate3dIcon size={14} />} onClick={() => propsView({ p })} data-ga="ask-view3d">See it in 3D</Button>}
          </Stack>
        )}
      </Box>
    </ListItem>
  );
}
function ChatFind({ c }) {
  const L = (m) => uLen(m, 'in'), spare = (s) => (s ? ['w', 'd', 'h'].filter(k => isFinite(s[k])).map(k => `${L(Math.max(0, s[k]))} ${{ w: 'across', d: 'deep', h: 'up' }[k]}`).join(', ') : '');
  const over = (o) => ['w', 'd', 'h'].filter(k => o[k] > FIT_E).map(k => `${L(o[k])} too ${{ w: 'wide', d: 'deep', h: 'tall' }[k]}`).join(' and ');
  return (
    <ChatBox title={c.items.length ? (c.total > c.items.length ? `${c.items.length} of ${c.total} that fit` : `${plural(c.items.length, 'that fits', 'that fit')}`) : 'Nothing fits'}>
      {c.meaning && <Typography variant="caption" color="text.secondary">No product has those words: these are the nearest by what they mean</Typography>}
      {c.items.length > 0 && (
        <List disablePadding>
          {c.items.map((x, i) => <ChatProduct key={x.p.ref} n={c.base + i + 1} p={x.p} c={c} run={x.run} sub={x.spare && (c.space ? `Room to spare: ${spare(x.spare)}${x.turned ? ', turned' : ''}` : '')} />)}
        </List>
      )}
      {c.near.length > 0 && (
        <>
          <Typography variant="caption" color="text.secondary">The nearest, and by how much they miss</Typography>
          <List disablePadding>{c.near.map(x => <ChatProduct key={x.p.ref} p={x.p} sub={over(x.over)} />)}</List>
        </>
      )}
    </ChatBox>
  );
}
/* A draft Kobo drew (askDesign): its picture, what it's made of, what it fails or assumed, and Put it here (where it was drawn for: a
   marked space, or the stretch it was measured on; else into the open room, as Describe it adds one) once it passes the checks. */
function chatHow(p) {
  const kit = pieceKit(JSON.parse(JSON.stringify(p)));
  if (kit) openAssembly(kit); else toast('Kobo can’t show that one yet.');
}
function ChatDesign({ c }) {
  const p = c.piece, edit = studio && studio.mode === 'edit', facts = useMemo(() => designFacts(p, c.design), [c]);
  const errors = c.checks.filter(x => x.level === 'error'), warns = c.checks.filter(x => x.level === 'warn');
  const here = c.space && ((c.space.item && findItem(c.space.item)) || c.space.run);
  return (
    <ChatBox>
      <Box sx={{ maxWidth: 280 }}><DesignPreview p={p} /></Box>
      <Typography variant="body2" component="h4" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{p.name}</Typography>
      <Stack spacing={1}>{facts.map(([k, v]) => <PropsRow key={k} label={k}>{k === 'Size' || k === 'To make' ? <Num>{v}</Num> : v}</PropsRow>)}</Stack>
      {errors.length > 0 && <Alert severity="error"><AlertTitle>It doesn’t fit yet</AlertTitle><DesignList items={errors.map(x => x.msg)} /></Alert>}
      {c.fixLost && <Typography variant="caption" color="text.secondary">My last fix didn’t come back, so this is the draft before it.</Typography>}
      {c.skipped > 0 && <Alert severity="warning">{c.skipped === 1 ? 'One change' : `${c.skipped} changes`} couldn’t be made, so it may not be all you asked for.</Alert>}
      {c.unsupported.length > 0 && <Alert severity="info"><AlertTitle>What I can’t make yet</AlertTitle><DesignList items={c.unsupported} /></Alert>}
      {warns.length > 0 && <Alert severity="warning"><AlertTitle>Worth knowing</AlertTitle><DesignList items={warns.map(x => x.msg)} /></Alert>}
      {c.assumptions.length > 0 && <Stack spacing={1}><Typography variant="caption" color="text.secondary">What I assumed</Typography><DesignList items={c.assumptions} /></Stack>}
      <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', ml: -1 }}>
        {edit && <Button size="small" onClick={() => chatPlace(c, p)} disabled={errors.length > 0} data-ga="ask-design-place">{here ? 'Put it here' : 'Add to the room'}</Button>}
        <Button size="small" startIcon={<Rotate3dIcon size={14} />} onClick={() => chatHow(p)} data-ga="ask-design-how">How it’s made</Button>
      </Stack>
      <Typography variant="caption" color="text.secondary">To change it, say what to change in your next message.</Typography>
    </ChatBox>
  );
}
/* Looks Kobo made, or the look open changed (askDecorate): what went on each wall and floor, by its paint's own name, with the colour
   asked for beside the one it became when Kobo sells nothing close to it (close, they'd look the same), what its shopping comes to when Kobo has the prices, and Open it and Delete it while the look is
   there (Delete asks twice, as the studio's menu does; keeping it is doing nothing). */
function ChatSwatches({ g }) {
  const sq = (hex, label) => <Box component="span" role="img" aria-label={label} title={label} sx={{ width: 18, height: 18, borderRadius: 0.75, border: 1, borderColor: 'divider', bgcolor: hex, flexShrink: 0 }} />;
  const what = g.missing ? 'No wallpaper in Kobo yet: left as it was' : g.is === 'frames' ? plural(g.n, g.name.toLowerCase(), nounMany(g.name.toLowerCase()))
    : g.is === 'panelling' ? `Panelling, ${g.name}` : g.is === 'film' ? `Adhesive film, ${g.name}` : g.is === 'pattern' ? `${g.name} pattern` : g.name || 'Paint';
  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
      <Stack direction="row" spacing={0.5} sx={{ width: 40, flexShrink: 0 }}>
        {g.asked && g.close === false && sq(g.asked, 'The colour asked for')}
        {g.got && sq(g.got, g.is === 'pattern' ? 'Its colour' : 'Its colour, as sold')}
        {g.got2 && sq(g.got2, 'Its second colour')}
      </Stack>
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{what}{g.shop ? <Box component="span" sx={{ color: 'text.secondary' }}> · {g.shop}</Box> : null}</Typography>
        <Typography variant="caption" color="text.secondary" component="p">
          {g.where}{g.close === false ? ': the nearest Kobo sells' : ''}{g.unknown ? `: no paint called “${g.unknown}” in Kobo, so the colour asked for` : ''}
        </Typography>
      </Box>
    </Stack>
  );
}
/* Open it and Delete it for a look the chat made, while it's there (Delete asks twice, as the studio's menu does; keeping it is doing
   nothing). */
function ChatLookButtons({ id }) {
  const h = studio && studio.home, here = h && h.looks && h.looks.find(x => x.id === id), open = !!here && h.look === id;
  const [armed, setArmed] = useState(false);
  if (!here) return <Typography variant="caption" color="text.secondary">This look has been deleted.</Typography>;
  const del = () => {
    if (!armed) { setArmed(true); return; }
    setArmed(false);
    if (open) { deleteLook(); return; }
    dropLook(h, id); changed(false); toast(h.looks ? `Deleted the look ${here.name}.` : `Deleted the look ${here.name}. The home has one look again.`);
  };
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', ml: -1 }}>
      {!open && <Button size="small" onClick={() => useLook(id)} data-ga="ask-look-open">Open it</Button>}
      <Button size="small" color={armed ? 'error' : 'primary'} onClick={del} onBlur={() => setArmed(false)} data-ga="ask-look-delete">{armed ? 'Delete it for good' : 'Delete it'}</Button>
    </Stack>
  );
}
function ChatLookOne({ l, into }) {
  const h = studio && studio.home, here = into === 'new' && h && h.looks && h.looks.find(x => x.id === l.id), open = !!here && h.look === l.id;
  const groups = useMemo(() => decorGroups(l.rows), [l]);
  return (
    <Stack spacing={2} component="section" aria-label={into === 'new' ? (here ? here.name : l.name) : 'This look'}>
      {into === 'new' && <Typography variant="body2" component="h5" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{here ? here.name : l.name}{open ? ' (open)' : ''}</Typography>}
      <Stack spacing={1.5}>{groups.map((g, i) => <ChatSwatches key={i} g={g} />)}</Stack>
      {l.priced
        ? <Stack spacing={1}><PropsRow label="Its shopping, all in"><Num>{euro(l.total)}</Num></PropsRow><PropsRow label={into === 'new' ? 'Against the look it came from' : 'Against before'}><Num>{decorChange(l.change)}</Num></PropsRow></Stack>
        : <Typography variant="caption" color="text.secondary">Kobo has no prices for these yet: Shopping lists the tins and rolls.</Typography>}
      {into === 'this' && <Typography variant="caption" color="text.secondary">Changed in the look open. Undo takes it back.</Typography>}
      {into === 'new' && <ChatLookButtons id={l.id} />}
    </Stack>
  );
}
function ChatLook({ c }) {
  return (
    <ChatBox title={c.into === 'this' ? 'What changed' : c.looks.length > 1 ? `${c.looks.length} new looks` : 'A new look'}>
      {c.looks.map((l, i) => <ChatLookOne key={l.id || i} l={l} into={c.into} />)}
    </ChatBox>
  );
}
/* Rooms Kobo furnished in new looks (askFurnish): each look's rooms with what went in and where (the product's picture, shop, size
   and price, and See it in 3D, or How it's made for a piece Kobo made to fit), what didn't and why in Kobo's words, what the
   furniture comes to where Kobo has the prices, against the budget, and Open it and Delete it while the look is there. */
const chatCap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
function ChatFurnishLook({ l }) {
  const h = studio && studio.home, here = h && h.looks && h.looks.find(x => x.id === l.id), open = !!here && h.look === l.id;
  const unpriced = l.rooms.flatMap(r => r.placed).filter(x => typeof x.p.price !== 'number').length;
  return (
    <Stack spacing={2} component="section" aria-label={here ? here.name : l.name}>
      <Typography variant="body2" component="h5" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{here ? here.name : l.name}{open ? ' (open)' : ''}</Typography>
      {l.rooms.map(r => (
        <Stack key={r.id} spacing={1}>
          {l.rooms.length > 1 && <Typography variant="caption" color="text.secondary" component="h6">{r.name}</Typography>}
          {r.placed.length > 0 && (
            <List disablePadding>
              {r.placed.map(x => <ChatProduct key={x.item} p={x.p} view how={x.made} sub={x.made ? `${chatCap(x.where)}. Made to fit, from Kobo’s plans.` : chatCap(x.where)} />)}
            </List>
          )}
          {r.missed.length > 0 && (
            <Stack spacing={1}>
              <Typography variant="caption" color="text.secondary">Not placed</Typography>
              {r.missed.map((m, i) => <Typography key={i} variant="body2">{m.n > 1 ? `${m.n} × ` : ''}{m.what}: {m.why}.</Typography>)}
            </Stack>
          )}
        </Stack>
      ))}
      <Stack spacing={1}>
        {l.priced
          ? <PropsRow label={unpriced ? 'What has a price comes to' : 'Its furniture, all in'}><Num>{euro(l.total)}</Num></PropsRow>
          : <Typography variant="caption" color="text.secondary">Kobo has no prices for these yet.</Typography>}
        {l.budget > 0 && <PropsRow label="Your budget"><Num>{euro(l.budget)}</Num></PropsRow>}
        {l.over > 0 && <Typography variant="caption" color="warning.main">Over the budget by {euro(l.over)}: nothing cheaper that fits could take the dearest pieces’ place.</Typography>}
      </Stack>
      <ChatLookButtons id={l.id} />
    </Stack>
  );
}
function ChatFurnish({ c }) {
  return (
    <ChatBox title={c.looks.length > 1 ? `${c.looks.length} new looks` : 'A new look'}>
      {c.looks.map(l => <ChatFurnishLook key={l.id} l={l} />)}
    </ChatBox>
  );
}
function ChatCard({ c }) {
  return c.kind === 'sum' ? <ChatSum c={c} /> : c.kind === 'pass' ? <ChatPass c={c} /> : c.kind === 'find' ? <ChatFind c={c} /> : c.kind === 'design' ? <ChatDesign c={c} />
    : c.kind === 'look' ? <ChatLook c={c} /> : c.kind === 'furnish' ? <ChatFurnish c={c} /> : null;
}

/* ---------- The chat ---------- */
function ChatTurn({ x }) {
  return (
    <Stack spacing={2} component="article">
      <ChatMine text={x.q} answers={x.answers} />
      {x.say && <Typography variant="body2" sx={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{x.say}</Typography>}
      {x.refs.length > 0 && (
        <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1.5 }} aria-label="Open in the home">
          {x.refs.map(r => <Chip key={r.id} size="small" variant="outlined" label={r.label} onClick={() => chatOpenRef(r)} data-ga="ask-ref" />)}
        </Stack>
      )}
      {x.cards.map((c, i) => <ChatCard key={i} c={c} />)}
      {x.failed && <Typography variant="caption" color="text.secondary">Kobo’s last step didn’t come back, so this may be only part of the answer.</Typography>}
    </Stack>
  );
}
// what the person wrote, and the answers they gave to Kobo's questions
function ChatMine({ text, answers }) {
  return (
    <Box sx={{ alignSelf: 'flex-end', maxWidth: '85%', bgcolor: 'grey.100', borderRadius: 2, px: 3, py: 2 }}>
      <Typography variant="body2" sx={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{text}</Typography>
      {answers && answers.length > 0 && <Typography variant="caption" color="text.secondary" component="p">{answers.map(a => a.answer).join(' · ')}</Typography>}
    </Box>
  );
}
function ChatPane() {
  useKobo();
  const A = chatState(), [draft, setDraft] = useState(A.draft), end = useRef(null);
  const set = (v) => { A.draft = v; setDraft(v); };
  useEffect(() => { if (A.draft !== draft) setDraft(A.draft); });              // a failed message puts its words back
  useEffect(() => {                                                             // what's left this month, once a studio
    if (S.uid && !A.wallet && !A.walletAsked) { A.walletAsked = true; S.cloud.design.wallet().then(w => { A.wallet = w; render(); }).catch(() => {}); }
  }, [S.uid]);
  useEffect(() => { if (end.current && (A.log.length || A.busy)) end.current.scrollIntoView({ block: 'end' }); }, [A.log.length, A.busy, A.asking]);
  if (!S.uid) return (
    <Stack spacing={3}>
      <Typography variant="subtitle1" component="h3">Ask Kobo about this home</Typography>
      <Typography variant="body2" color="text.secondary">How much paint a room needs, whether a sofa goes through the door, what from the catalogue fits a wall, a cabinet drawn to fit it, new looks for a room in paints you can buy, and rooms furnished with pieces from the catalogue. Kobo works out every figure from your measurements.</Typography>
      <Button variant="outlined" onClick={() => S.cloud.signIn()} data-ga="ask-sign-in" sx={{ alignSelf: 'flex-start' }}>Sign in to ask</Button>
    </Stack>
  );
  const send = async (t = draft) => { if (!t.trim() || A.busy) return; set(''); await chatSend(t); };
  const answers = A.asking ? A.asking.questions.map((q, i) => ({ ask: q.ask, answer: askAnswer(A.picks[i] || { choice: '' }) })) : [];
  const answered = answers.length > 0 && answers.every(a => a.answer);
  const setPicks = (f) => { A.picks = typeof f === 'function' ? f(A.picks) : f; render(); };
  return (
    <Stack spacing={4}>
      {!A.log.length && !A.pending && !A.asking && (
        <Stack spacing={2}>
          <Typography variant="subtitle1" component="h3">Ask about this home</Typography>
          <Typography variant="body2" color="text.secondary">Kobo works out every figure from your measurements and its catalogue, then answers.</Typography>
          <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', gap: 1.5 }}>
            {chatExamples(studio.room).map(t => <Chip key={t} variant="outlined" label={t} onClick={() => send(t)} disabled={!!A.busy || creditsOut(A.wallet)} data-ga="ask-example" />)}
          </Stack>
        </Stack>
      )}
      {A.log.map((x, i) => <ChatTurn key={i} x={x} />)}
      {A.pending && <ChatMine text={A.pending} />}
      {A.asking && !A.busy && (
        <Stack spacing={3}>
          <ChatMine text={A.asking.text} />
          <DesignQuestions asking={A.asking} picks={A.picks} setPicks={setPicks} busy={A.busy} title="Before Kobo answers" note="Answering is free." ga="ask" most={ASK_OPTIONS} />
          <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <Button variant="outlined" onClick={() => chatSend(A.asking.text, { answers, ask: A.asking.ask, used: A.asking.used })} disabled={!answered} data-ga="ask-answer-send">Answer</Button>
            <Button onClick={() => { set(A.asking.text); A.asking = null; render(); }} data-ga="ask-rewrite">Ask it another way</Button>
          </Stack>
        </Stack>
      )}
      {A.busy && <Stack spacing={2} role="status"><LinearProgress /><Typography variant="body2" color="text.secondary">{{ working: 'Working it out…', drafting: 'Drafting the piece…', fixing: 'Fixing what didn’t fit…' }[A.busy] || 'Reading your question…'}</Typography></Stack>}
      {A.err && <Typography variant="body2" color="error" role="alert">{A.err.replace(/\.?$/, '.')}</Typography>}
      <Stack direction="row" spacing={2} sx={{ alignItems: 'flex-end' }} ref={end}>
        <TextField multiline maxRows={6} fullWidth size="small" placeholder="Ask about this home" value={draft} onChange={(e) => set(e.target.value)} disabled={!!A.busy}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
          slotProps={{ htmlInput: { maxLength: 600, 'aria-label': 'Ask Kobo about this home', 'data-ga': 'ask-text' } }} />
        <IconButton aria-label="Send" onClick={() => send()} disabled={!!A.busy || !draft.trim() || creditsOut(A.wallet)} data-ga="ask-send"
          sx={{ border: 1, borderColor: 'divider', flexShrink: 0, mb: 0.25 }}><ArrowUpIcon size={18} /></IconButton>
      </Stack>
      <CreditsLine wallet={A.wallet} note="A message uses one; answering Kobo’s questions is free." />
      <Typography variant="caption" color="text.secondary">
        An AI service reads what you write, the chat’s last few messages and this home’s measurements, with its rooms’, looks’ and pieces’ names
        and what’s on its walls; never your name, your account or the home’s name. Kobo works out every figure itself. <Link href="privacy.html" target="_blank" rel="noopener" data-ga="ask-privacy">Privacy ↗</Link>
      </Typography>
    </Stack>
  );
}
