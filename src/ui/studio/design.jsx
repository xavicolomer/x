/* ---------- Describe it: a Kobo cabinet drafted or changed from what someone writes (design.js, designAsk) ----------
   New: from Add furniture, a piece drafted from words, then added to the room. Change: from a Kobo cabinet's panel, the piece changed
   where it stands (Undo takes it back). The model only writes the design; Kobo builds the piece from it and checks it, and the dialog
   shows the piece, what the model assumed, asked and couldn't do, and anything that still doesn't fit. Writing again changes the
   draft, which is also how a question gets answered. Web only and signed in (S.cloud.design); never sent to analytics: the text.
   The model is never named to people (the owner, 2026-12-03): the screens say Kobo, and "an AI service" where it's about their data. */
const DESIGN_FACE_WORDS = { top: 'the top', bottom: 'the bottom', back: 'the back', left: 'the left side', right: 'the right side' };
const designOn = () => !!(S.cloud && S.cloud.design);

/* target: { it, room } to change a piece in the studio, or null for a new one. done(): also closes what opened it (Add furniture). */
/* space: a marked space's item id (Spaces' Make one to fit): the piece is drawn inside it and Put it here takes its place. */
function describeDialog(target = null, done = null, space = null) {
  if (!designOn()) return;
  if (!S.uid) { toast('Sign in to describe a piece.'); return; }
  showDialog(({ close }) => <DescribeDialog target={target} close={close} done={done} space={space} />);
}

/* A design onto the piece in the room, as a size change is (props.jsx, propsSetSize). */
function designApply(it, room, design, finish = []) {
  if (it.locked) return;
  ctx(room);
  const stood = !hangsAt(it.p), on = againstWall(room, it);
  it.p = designFinish(designToPiece(it.p, design), finish).p;
  // one that stood and now hangs: to the free wall nearest where it was
  const up = stood && hangsAt(it.p) && hangSpot(studio.home, room, it.p, on ? { wall: on.wall, u: (on.u0 + on.u1) / 2 } : {}, it);
  if (up) Object.assign(it, { x: up.x, z: up.z, rot: up.rot });
  const c = clampItem(room, it); it.x = c.x; it.z = c.z;
  buildItem(it); syncLamps(); showSelection(); changed(false);
}

/* What the piece is, in a few rows: its size, the rows from the top (each opening's height), the base, the boards, the runners, the
   hinges and what's on the fronts (a real part by its maker and ref, from the hardware library), the holes and what it costs to make when its
   boards have prices. */
function designFacts(p, s, finish = '') {
  if (s.frame) return tubeFrameFacts(p, s, finish);
  const c = designCtx(s), lay = solveRows(s, c.t), rows = lay.rows, cells = layCells(lay), drawers = cells.some(r => r.fill === 'drawer'), allDoors = doorCells(lay), doorRow = allDoors.find(r => r.opens !== 'slide'), slides = allDoors.filter(r => r.opens === 'slide').map(r => slideOf(s, r, c.t)).filter(Boolean);
  // every door row hangs on the design's hinges (a flap along its bottom edge); a flap's stays and a folding door's centre hinges too
  const fh = rows.some(r => r.opens === 'down') && hwFlap(), fo = rows.some(r => r.opens === 'fold') && hwFold();
  const main = boardOf('main', s.board.main), back = boardOf('back', s.board.back);
  const kit = cabinetKit(p), cost = kit.cost.reduce((t, x) => t + x.amount, 0);
  const ref = (part, r) => (part ? ` · ${part.maker} ${r || part.ref}` : '');
  const run = drawers && hwRunner(s, c.t, c.tb), hg = doorRow && hwHinge(s), led = s.base.type !== 'wall' && s.rows.some(r => r.led) ? hwLed(s, c.t) : null;
  const seat = rows.find((r, i) => s.rows[i].seat);
  const rail = cells.filter(r => r.rail), RL = rail.length ? hwRail(rail[0].x1 - rail[0].x0) : null, out = fixedSpots(s, lay, c.t).filter(f => f.at.length), stick = s.base.type === 'wall' && (s.under || s.rows.some(r => r.led)) ? hwStick(s.size.w - (s.under ? 0 : 2 * c.t) - 0.02) : null;
  // what's on the fronts: sized for the drawers' fronts, else up a door (across a flap)
  const lf = doorRow && doorLeaves(s, doorRow, c.t)[0];
  const pull = (drawers || doorRow || s.lid) && hwPull(s.pull, drawers || s.pull !== 'handle' ? s.size.w - 2 * c.t - 0.004 : doorRow ? (lf.opens === 'down' ? lf.w : lf.h) : s.size.w);
  // a lid: its piano hinge and its stays, by their maker and ref
  const lidHw = s.lid && hwLid();
  const fill = (r) => {
    if (r.opens === 'slide') { const S = slideOf(s, allDoors[allDoors.findIndex(x => x.ri === rows.indexOf(r))], c.t), n = S ? S.n : 2; return `${n} sliding doors${r.fill === 'cells' ? ` over ${r.cells.filter(x => !x.k).length} columns` : r.rail ? ' over a hanging rail' : ''}`; }
    if (r.fill === 'cells') return `${r.cells.filter(x => !x.k).map(x => (x.of ? `${x.of} drawers` : fill({ ...x, cells: null }))).join(' | ')},`;       // its columns, from the left
    if (r.rail) return r.fill === 'door' ? `${doorLeaves(s, r, c.t).length > 1 ? 'doors' : 'door'} over a hanging rail` : 'hanging rail';
    if (r.fill !== 'door') return r.fill === 'drawer' ? 'drawer' : r.fill === 'closed' ? 'closed' : 'open';
    const n = doorLeaves(s, r, c.t).length;
    return r.opens === 'down' ? 'flap' : r.opens === 'fold' ? (n > 2 ? 'folding doors' : 'folding door') : n > 1 ? 'doors' : 'door';
  };
  const base = { none: () => 'On the floor', wall: () => `On the wall, its underside ${uLen(s.base.h, 'in')} above the floor`, plinth: () => `A plinth, ${uLen(s.base.h, 'in')}`,
    // bought parts to the millimetre, as How it's made lists them ("7.5 cm", not "8 cm")
    legs: () => { const l = hwLeg(s.base.h); return `Legs, ${uLen(l.h, 'cut')}${ref(l.part)}`; },
    castors: () => { const k = hwCastorAt(s.base.h); return `Castors, ${uLen(s.base.h, 'cut')}${ref(k.plain)}`; } }[s.base.type];
  return [
    ['Size', uDims(s.size.w, s.size.d, s.size.h)],
    !isShelfBox(s) && ['From the top', rows.map(r => `${fill(r)}${r.led ? ', lit' : ''} ${uLen(r.h, 'in')}`).join(', ')],
    ['Base', base()],
    seat && ['Seat', `${uLen(seat.y0, 'in')} above the floor`],
    RL && ['Hanging rail', `${uLen(RL.len, 'cut')}${rail.length > 1 ? ` × ${rail.length}` : ''} · ${RL.part.maker} ${RL.part.ref}, ${RL.part.loadPerM} kg a metre`],
    ...out.map(f => [f.o.what === 'hooks' ? (f.at.length > 1 ? 'Coat hooks' : 'Coat hook') : 'Towel rail', `${f.at.length > 1 ? `${f.at.length} ` : ''}on the ${f.o.on === 'front' ? 'front' : `${f.o.on} side`}, ${uLen(f.y + (s.base.type === 'wall' ? s.base.h : 0), 'in')} above the floor · ${f.part.maker} ${f.part.ref}`]),
    stick && ['Light', `${[s.rows.some(r => r.led) && 'inside', s.under && 'underneath'].filter(Boolean).join(' and ')}, no cable, charged by USB · ${stick.part.maker} ${stick.ref}`],
    ['Boards', [main && main.name, !isShelfBox(s) && back && back.name].filter(Boolean).join(' and ')],
    finish && ['Finish', finish],
    drawers && ['Runners', `${RUNNERS[s.runners].chip}, ${uLen(run.len, 'in')}${ref(run.part, run.ref)}`],
    hg && ['Hinges', `${HINGES[hg.key].chip}, ${hg.angle}°${ref(hg.part)}`],
    ...[...new Map(slides.map(S => [`${S.part.id}|${S.at}`, S])).values()].map(S => ['Sliding doors', `${S.part.maker} ${S.part.refs[S.at] || S.part.ref}, up to ${S.part.load} kg a door, with recessed pulls`]),
    fo && ['Centre hinges', `${fo.angle}°${ref(fo.part)}`],
    fh && ['Flap stays', fh.stay ? ref(fh.stay).slice(3) : 'any'],
    lidHw && ['Lid', `Lifts up on a piano hinge${ref(lidHw.piano)}, held by stays${ref(lidHw.stay)}`],
    pull && (s.pull === 'handle' ? ['Handles', `holes ${uMm(pull.centres)} apart${ref(pull.part)}`]
      : s.pull === 'knob' ? ['Knobs', pull.part ? ref(pull.part).slice(3) : 'any'] : ['Fronts', 'No knobs']),
    led && ['Lights', `${led.n === 1 ? 'An LED strip' : `${led.n} LED strips`}, ${LAMP_TONES[led.tone][0].toLowerCase()} white${ref(led.stripRef ? led.strip : null, led.stripRef)}`],
    s.holes.length > 0 && ['Holes', s.holes.map(h => `${uMm(h.dia)} in ${DESIGN_FACE_WORDS[h.on]}`).join(', ')],
    cost > 0 && ['To make', euro(cost)],
  ].filter(Boolean);
}

/* A metal frame's facts: its tube, what it's joined with, its boards and their heights. */
function tubeFrameFacts(p, s, finish) {
  const ctx = designCtx(s), F = frameWork(s, ctx), { f, st, L } = F, main = boardOf('main', s.board.main), under = L.boards.filter(b => b.key !== 'top').map(b => uLen(b.y, 'in'));
  const cost = tubeFrameKit(p).cost.reduce((t, x) => t + x.amount, 0);
  return [
    ['Size', uDims(s.size.w, s.size.d, s.size.h)],
    ['Frame', L.weld && weldShape(F) ? `${f.type === 'ends' ? 'Two end frames' : 'Four posts'}, with ${weldShape(F)}` : `${f.type === 'ends' ? 'Two closed end frames' : 'Four posts'}${L.brace ? ', with a low bar along the back' : ''}`],
    ['Tube', `${frameSaid(F)}, ${FRAME_TONES[st.tone]}${st.post.part ? ` · ${st.post.part.maker} ${st.post.part.ref}` : ''}`],
    L.weld ? ['Joined', 'Cut and welded'] : ['Joined with', `${{ square: 'Push-in connectors', round: 'Clamp fittings', slotted: 'Angle brackets' }[f.tube]} · ${st.link.maker}`],
    under.length > 0 && [under.length > 1 ? 'Shelves' : 'Shelf', `${andList(under)} above the floor`],
    L.railY && ['Hanging rail', `${uLen(L.railY, 'in')} above the floor`],
    L.boards.length > 0 && main && ['Boards', main.name],
    finish && ['Finish', finish],
    cost > 0 && ['Boards cost', euro(cost)],
  ].filter(Boolean);
}
function DesignPreview({ p }) {
  const [url, setUrl] = useState(null);
  useEffect(() => {
    let gone = false; setUrl(null);
    productPreview(p, '3q').then(u => { if (!gone) setUrl(u); }).catch(() => {});
    return () => { gone = true; };
  }, [p]);
  return (
    <Box sx={{ aspectRatio: '4 / 3', bgcolor: K.surface2, borderRadius: 2.5, overflow: 'hidden', display: 'grid', placeItems: 'center' }}>
      {url ? <Box component="img" src={url} alt={`The piece as drafted: ${p.name}`} sx={{ width: '100%', height: '100%', objectFit: 'contain' }} />
        : <CircularProgress size={24} aria-label="Drawing it" />}
    </Box>
  );
}

/* ---------- The AI wallet (api.mjs, FREE_MONTH): credits on the account, one per Send or message, its later rounds free ---------- */
const creditDay = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const creditWhen = (t) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const creditsOut = (w) => !!w && !w.unlimited && w.free + w.bought < 1;
const CREDIT_KINDS = { allowance: 'This month’s free credits', spend: 'Describe it', refund: 'Given back: no answer came' };
// a move in the history: a spend names what it paid for (Describe it or Ask Kobo)
const creditKind = (x) => (x.kind === 'spend' && x.what === 'ask' ? 'Ask Kobo' : CREDIT_KINDS[x.kind] || 'Credits');
function creditsDialog() { if (designOn()) showDialog(({ close }) => <CreditsDialog close={close} />); }

/* Under Send: what's left, and when there's none, when more come. Admins have no wallet and no limit. */
function CreditsLine({ wallet, note = 'A Send uses one; answering Kobo’s questions and fixing what didn’t fit are free.' }) {
  if (wallet && wallet.unlimited) return <Typography variant="body2" color="text.secondary">Unlimited credits: you’re one of Kobo’s admins.</Typography>;
  if (!wallet || wallet.free === undefined) return null;
  const bought = wallet.bought > 0 ? `, and ${wallet.bought} bought` : '';
  return (
    <Typography variant="body2" color={creditsOut(wallet) ? 'error' : 'text.secondary'}>
      {creditsOut(wallet) ? `You’ve used this month’s free credits; more come on ${creditDay(wallet.renews)}. ` : `${wallet.free} of ${wallet.allowance} free credits left this month${bought}. ${note} `}
      <Link component="button" type="button" onClick={creditsDialog} data-ga="design-credits" sx={{ verticalAlign: 'baseline' }}>Your credits</Link>
    </Typography>
  );
}

function CreditsDialog({ close }) {
  const [w, setW] = useState(null), [err, setErr] = useState('');
  useEffect(() => {
    let gone = false;
    S.cloud.design.wallet().then(x => { if (!gone) setW(x); }).catch(() => { if (!gone) setErr('Couldn’t load your credits. Try again in a moment.'); });
    return () => { gone = true; };
  }, []);
  return (
    <KoboDialog title="AI credits" area="credits" onClose={close} width={520}>
      {err && <Alert severity="error">{err}</Alert>}
      {!w && !err && <CircularProgress size={24} aria-label="Loading your credits" />}
      {w && w.unlimited && <Typography variant="body2">As one of Kobo’s admins, you use the AI without credits.</Typography>}
      {w && !w.unlimited && (
        <>
          <Stack spacing={1.5}>
            <PropsRow label="Free this month"><Num>{`${w.free} of ${w.allowance}`}</Num></PropsRow>
            {w.bought > 0 && <PropsRow label="Bought"><Num>{w.bought}</Num></PropsRow>}
            <PropsRow label="Free credits again on">{creditDay(w.renews)}</PropsRow>
          </Stack>
          <Typography variant="body2" color="text.secondary">
            One credit is one Send in Describe it or one message to Ask Kobo; answering Kobo’s questions, fixing what didn’t fit
            and the sums Kobo runs for a message are free. When no answer comes, or the AI service can’t see your pictures, the
            credit goes back.
            Free credits don’t carry over to the next month.
          </Typography>
          {w.history.length > 0 && (
            <Stack spacing={1}>
              <Typography variant="subtitle2" component="h3">History</Typography>
              {w.history.map((x, i) => <PropsRow key={i} label={`${creditWhen(x.at)} · ${creditKind(x)}`}><Num>{x.n > 0 ? `+${x.n}` : `−${Math.abs(x.n)}`}</Num></PropsRow>)}
            </Stack>
          )}
        </>
      )}
    </KoboDialog>
  );
}

/* ---------- Pictures with a Send: a piece they like, a sketch with its sizes, the space it goes in ---------- */
const DESIGN_PICS = 3;                          // a message's pictures (api.mjs: DESIGN_PICTURES)
/* A picture as the API takes it: at most 1024 px on its longest side, a JPEG under about 500 KB. Drawing it on a canvas and encoding
   it again also leaves its location and the rest of its EXIF behind. Throws when the browser can't read the file. */
async function designPicture(file, side = 1024, most = 680 * 1024) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, side / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * k)); c.height = Math.max(1, Math.round(bmp.height * k));
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  for (const q of [0.82, 0.7, 0.55]) { const url = c.toDataURL('image/jpeg', q); if (url.length <= most) return url; }
  throw new Error('too big');
}
/* What a message came to, kept with it (runtime-aws.js, chats): the reply, the piece with the checks it failed, and a picture of what
   Kobo drew (shot: a promise of one, as a blob; a picture that can't be made is left out). Never waited for, and never said when it fails. */
const chatMade = (o, shot = null) => {
  if (!S.cloud.design.chats) return;
  S.cloud.design.chats.made(async () => {
    let picture; try { const b = shot && await shot(); if (b) picture = await designPicture(b, 720, 150 * 1024); } catch (e) { /* kept without it */ }
    return { ...o, ...(picture ? { picture } : {}) };
  }).catch(() => {});
};
const designShot = (piece) => async () => (await fetch(await productPreview(piece, '3q'))).blob();

function DesignPictures({ pics, setPics, busy }) {
  if (!pics.length) return null;
  return (
    <Stack direction="row" spacing={2} useFlexGap role="list" aria-label="Pictures to send" sx={{ flexWrap: 'wrap', mt: -2 }}>
      {pics.map((u, i) => (
        <Box key={u.slice(-24) + i} role="listitem" sx={{ position: 'relative', width: 72, height: 72, borderRadius: 2, overflow: 'hidden', bgcolor: K.surface2 }}>
          <Box component="img" src={u} alt={`Picture ${i + 1}`} sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
          <IconButton size="small" aria-label={`Take out picture ${i + 1}`} disabled={!!busy} onClick={() => setPics(p => p.filter((_, j) => j !== i))} data-ga="design-picture-out"
            sx={{ position: 'absolute', top: 2, right: 2, p: 0.5, bgcolor: 'background.paper', boxShadow: K.elev, '&:hover': { bgcolor: 'background.paper' } }}><XIcon size={14} /></IconButton>
        </Box>
      ))}
    </Stack>
  );
}

function DesignList({ items }) {
  return <Box component="ul" sx={{ m: 0, pl: 5, '& li + li': { mt: 1 } }}>{items.map((x, i) => <Typography key={i} component="li" variant="body2">{x}</Typography>)}</Box>;
}

/* ---------- Asking first: what the model needs before it draws (design.mjs, ASK_FIRST) or answers (Ask Kobo, ask.jsx) ----------
   Each question's options as chips (an input: UI_CONTROLS.md), its default picked, and Other for an answer in their own words. The
   answers go back with the same words and cost nothing. */
const DESIGN_OTHER = '\u0000other';
const askPicks = (qs, most = 4) => qs.map(q => {
  const opts = designOptions(q, most);
  return { choice: opts.length ? (opts.includes(q.default) ? q.default : opts[0]) : DESIGN_OTHER, other: '' };
});
// the model's options, with its default first when it isn't one of them; most: how many show (Describe it's 4, Ask Kobo's ASK_OPTIONS)
const designOptions = (q, most = 4) => (q.default && !q.options.includes(q.default) ? [q.default, ...q.options] : q.options).slice(0, most);
const askAnswer = (pick) => (pick.choice === DESIGN_OTHER ? pick.other.trim() : pick.choice);

function DesignQuestions({ asking, picks, setPicks, busy, title = 'Before Kobo draws it', note = 'A few things that change the piece a lot. Answering is free.', ga = 'design', most = 4 }) {
  const set = (i, v) => setPicks(ps => ps.map((p, j) => (j === i ? { ...p, ...v } : p)));
  return (
    <Stack spacing={4}>
      <Stack spacing={1}>
        <Typography variant="subtitle1" component="h3">{title}</Typography>
        <Typography variant="body2" color="text.secondary">{note}</Typography>
      </Stack>
      {asking.questions.map((q, i) => (
        <Stack key={i} spacing={1.5}>
          <Typography variant="body2" id={`dz-q${i}`} sx={{ fontWeight: 600 }}>{q.ask}</Typography>
          <Stack direction="row" spacing={1} useFlexGap role="radiogroup" aria-labelledby={`dz-q${i}`} sx={{ flexWrap: 'wrap' }}>
            {[...designOptions(q, most), DESIGN_OTHER].map(o => {
              const on = picks[i] && picks[i].choice === o;
              return <Chip key={o} label={o === DESIGN_OTHER ? 'Other…' : o} role="radio" aria-checked={on} disabled={!!busy}
                color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'} onClick={() => set(i, { choice: o })} data-ga={`${ga}-option`} />;
            })}
          </Stack>
          {picks[i] && picks[i].choice === DESIGN_OTHER && (
            <TextField size="small" label="Your answer" value={picks[i].other} onChange={(e) => set(i, { other: e.target.value })} disabled={!!busy}
              autoFocus slotProps={{ htmlInput: { maxLength: 120, 'aria-describedby': `dz-q${i}`, 'data-ga': `${ga}-answer` } }} />
          )}
        </Stack>
      ))}
      {asking.unsupported && asking.unsupported.length > 0 && <Alert severity="info"><AlertTitle>What Kobo can’t make yet</AlertTitle><DesignList items={asking.unsupported} /></Alert>}
    </Stack>
  );
}

function DescribeDialog({ target, close, done, space = null }) {
  const base = useMemo(() => (target ? JSON.parse(JSON.stringify(target.it.p)) : cleanProduct(allProducts().find(p => p.ref === DESIGN_START))), []);
  // the space it's made for, as placeInSpace would stand it there (spaceLimit): the most it may be each way
  // (wall: whether it touches one, so its back goes there)
  const fit = useMemo(() => {
    const f = space && findItem(space);
    return f && f.it.p.kind === SPACE_KIND ? { id: space, limit: designLimit(spaceLimit(f.r, f.it)), wall: spaceSides(f.r, f.it).walls.length > 0 } : null;
  }, []);
  const [text, setText] = useState(''), [busy, setBusy] = useState(null), [res, setRes] = useState(null), [err, setErr] = useState('');
  const [wallet, setWallet] = useState(null), [pics, setPics] = useState([]), fileRef = useRef(null);
  // asking: the model's questions before it draws, with what to send again ({ questions, unsupported, ask, text, mode, from, pics })
  const [asking, setAsking] = useState(null), [picks, setPicks] = useState([]);
  const gone = useRef(false);
  useEffect(() => {
    S.cloud.design.wallet().then(w => { if (!gone.current) setWallet(w); }).catch(() => {});   // no line until it's known
    return () => { gone.current = true; };
  }, []);
  const credit = (c) => { if (c && !gone.current) setWallet(w => ({ ...(w || {}), ...c })); };
  // pictures chosen or pasted: shrunk here (designPicture), at most DESIGN_PICS a message
  const addPics = async (files) => {
    const list = [...(files || [])].filter(f => /^image\//.test(f.type));
    if (!list.length) return;
    if (pics.length + list.length > DESIGN_PICS) toast(`Up to ${DESIGN_PICS} pictures a message.`);
    const out = [];
    for (const f of list.slice(0, Math.max(0, DESIGN_PICS - pics.length))) {
      try { out.push(await designPicture(f)); } catch (e) { toast('Couldn’t read that picture. Try a JPEG or a PNG.'); }
    }
    if (!gone.current && out.length) setPics(p => [...p, ...out].slice(0, DESIGN_PICS));
  };
  const name = (res && res.name) || base.name;
  // the colour or wood they asked for goes on the piece as drawn (designFinish)
  const done1 = useMemo(() => (res ? designFinish(designToPiece({ ...base, ...(target ? {} : { name }) }, res.design), res.finish) : null), [res]), piece = done1 && done1.p;
  const facts = useMemo(() => (piece ? designFacts(piece, res.design, done1.said) : []), [piece]), cant = res ? [...res.unsupported, ...done1.not] : [];
  const errors = res ? res.checks.filter(c => c.level === 'error') : [], warns = res ? res.checks.filter(c => c.level === 'warn') : [];
  const step = (s) => { if (!gone.current) setBusy(s); };
  // one round trip of designAsk, shared by Send and by answering: a drawn piece, or questions first (nothing drawn yet)
  const run = async ({ t, mode, from, images, answers = [], ask = null, most = 3, tried = null }) => {
    setBusy('asking'); setErr('');
    try {
      const r = await designAsk(t, from, { mode, images, answers, ask, step, limit: fit && fit.limit, most, tried, finish: res ? res.finish : [], named: answers.length && res ? res.named : undefined });
      track('design', { mode, rounds: r.rounds, ok: !r.checks.some(c => c.level === 'error'), pictures: images.length, asked: r.askFirst ? 1 : 0, answered: answers.length ? 1 : 0 });
      credit(r.credits);
      if (!r.askFirst) { const nm = r.name || (res && res.name) || base.name; chatMade({ name: nm, design: r.design, checks: r.checks.filter(c => c.level === 'error').map(c => c.msg) }, designShot(designFinish(designToPiece({ ...base, name: nm }, r.design), r.finish).p)); }
      if (gone.current) return;
      setText('');
      if (r.askFirst) {                 // pictures wait with the questions: the answer sends them again
        setAsking({ questions: r.questions, unsupported: r.unsupported, ask: r.ask, text: t, mode, from, pics: images, most: r.most, tried: r.tried });
        setPicks(askPicks(r.questions)); setPics([]);
        return;
      }
      setAsking(null); setRes({ ...r, name: r.name || (res && res.name) || null }); setPics([]);
    } catch (e) {
      credit(e && e.body && e.body.credits);
      if (gone.current || (e && e.code === 'no_credits' && e.body && e.body.credits)) return;   // the credits line says it
      setErr((e && e.body && e.body.error) || (e && e.code === 'timeout' ? 'That took too long; try again' : 'Couldn’t draft it just now. Try again in a moment'));
    } finally { if (!gone.current) setBusy(null); }
  };
  const send = () => {
    const t = text.trim();
    if (!t) { document.getElementById('dz-text')?.focus(); return; }
    // a second message changes the draft, not the piece it started from
    run({ t, mode: target || res ? 'change' : 'new', from: res ? res.design : pieceDesign(base), images: pics });
  };
  const answers = asking ? asking.questions.map((q, i) => ({ ask: q.ask, answer: askAnswer(picks[i] || { choice: '' }) })) : [];
  const answered = answers.length > 0 && answers.every(a => a.answer);
  const answer = () => { if (asking && answered) run({ t: asking.text, mode: asking.mode, from: asking.from, images: asking.pics, answers, ask: asking.ask, most: asking.most, tried: asking.tried }); };
  // back to their words, to write them again (a new Send)
  const rewrite = () => { setText(asking.text); setPics(asking.pics); setAsking(null); setErr(''); };
  const use = () => {
    if (!piece || errors.length) return;
    close();
    if (target) { designApply(target.it, target.room, res.design, res.finish); toast('Changed. Undo takes it back.'); }
    else if (fit && findItem(fit.id)) { if (done) done(); spacePut(piece.ref, fit.id, piece); }
    else { if (done) done(); addProduct(piece.ref, piece); toast('Added to the room. Drag it into place.'); }
  };
  const working = busy && <Stack spacing={2} role="status"><LinearProgress /><Typography variant="body2" color="text.secondary">
    {busy === 'fixing' ? 'Fixing what didn’t fit…' : busy === 'checking' ? 'Checking what Kobo suggests…' : res ? 'Changing the draft…' : target ? 'Working out the change…' : 'Drafting it…'}</Typography></Stack>;
  return (
    <KoboDialog title={target ? `Change ${base.name} by describing it` : fit ? 'Make a piece to fit this space' : 'Describe a piece to make'} area="describe" onClose={close} width={760}
      primary={asking ? <Button variant="contained" onClick={answer} disabled={!!busy || !answered} data-ga="design-answer-send">Draw it</Button>
        : res && <Button variant="contained" onClick={use} disabled={!!busy || errors.length > 0} data-ga="design-use">{target ? 'Use this' : fit ? 'Put it here' : 'Add to the room'}</Button>}>
      {fit && !res && !asking && <Typography variant="body2" color="text.secondary">Kobo draws it inside the space you marked, at most {uDims(fit.limit.w, fit.limit.d, fit.limit.h)}{fit.wall ? ', with its back to the wall' : ''}.</Typography>}
      {asking && <DesignQuestions asking={asking} picks={picks} setPicks={setPicks} busy={busy} />}
      {asking && (
        <Stack direction="row" spacing={3} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Button onClick={rewrite} disabled={!!busy} data-ga="design-rewrite">Write it again</Button>
          {err && <Typography variant="body2" color="error" role="alert">{err.replace(/\.?$/, '.')}</Typography>}
        </Stack>
      )}
      {!asking && res && (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={5}>
          <Box sx={{ flex: '1 1 45%', minWidth: 0 }}><DesignPreview p={piece} /></Box>
          <Stack spacing={1.5} sx={{ flex: '1 1 55%', minWidth: 0 }}>
            <Typography variant="subtitle1" component="h3">{piece.name}</Typography>
            {facts.map(([k, v]) => <PropsRow key={k} label={k}>{k === 'Size' || k === 'To make' ? <Num>{v}</Num> : v}</PropsRow>)}
          </Stack>
        </Stack>
      )}
      {!asking && (<>
      {errors.length > 0 && (
        <Alert severity="error"><AlertTitle>It doesn’t fit yet</AlertTitle><DesignList items={errors.map(c => c.msg)} />
          <Typography variant="body2" sx={{ mt: 2 }}>Write what to change below, and send it again.</Typography></Alert>
      )}
      {res && res.skipped > 0 && (
        <Alert severity="warning">{res.skipped === 1 ? 'One change' : `${res.skipped} changes`} couldn’t be made, so the piece may not be all you asked for. Check it, and write what’s missing below.</Alert>
      )}
      {cant.length > 0 && <Alert severity="info"><AlertTitle>What Kobo can’t make yet</AlertTitle><DesignList items={cant} /></Alert>}
      {warns.length > 0 && <Alert severity="warning"><AlertTitle>Worth knowing</AlertTitle><DesignList items={warns.map(c => c.msg)} /></Alert>}
      {res && res.assumptions.length > 0 && <Stack spacing={1.5}><Typography variant="subtitle2" component="h3">What Kobo assumed</Typography><DesignList items={res.assumptions} /></Stack>}
      {res && res.questions.length > 0 && (
        <Stack spacing={1.5}>
          <Typography variant="subtitle2" component="h3">What it asks</Typography>
          <DesignList items={res.questions.map(q => `${q.ask}${q.default ? ` For now: ${q.default}.` : ''}`)} />
          <Typography variant="body2" color="text.secondary">Answer below if you’d rather have something else.</Typography>
        </Stack>
      )}
      <TextField id="dz-text" label={res ? 'Anything to change?' : target ? 'What should change?' : 'What would you like made?'} multiline minRows={res ? 2 : 4}
        value={text} onChange={(e) => setText(e.target.value)} autoFocus={!res} disabled={!!busy}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send(); }}
        onPaste={(e) => { const fs = [...((e.clipboardData && e.clipboardData.files) || [])].filter(f => /^image\//.test(f.type)); if (fs.length) { e.preventDefault(); addPics(fs); } }}
        placeholder={target || res ? 'Bottom drawer twice as tall, push to open with no knobs, and a 6 cm cable hole in the top at the back'
          : fit ? 'A cupboard with a door and two shelves inside, in birch plywood' : 'A bedside table 45 × 35 × 55 cm in birch plywood, with two drawers and a cable hole in the top'}
        helperText={text.length > 500 ? `${600 - text.length} characters left` : ' '} slotProps={{ htmlInput: { maxLength: 600, 'data-ga': 'design-text' } }} />
      <DesignPictures pics={pics} setPics={setPics} busy={busy} />
      <Stack direction="row" spacing={3} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mt: -3 }}>
        <Button variant={res ? 'outlined' : 'contained'} startIcon={<SendIcon size={16} />} onClick={send} disabled={!!busy || creditsOut(wallet)} data-ga={res ? 'design-again' : 'design-send'}>Send</Button>
        <Button startIcon={<ImagePlusIcon size={16} />} onClick={() => fileRef.current && fileRef.current.click()} disabled={!!busy || pics.length >= DESIGN_PICS} data-ga="design-picture">Add a picture</Button>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addPics(e.target.files); e.target.value = ''; }} />
        {err && <Typography variant="body2" color="error" role="alert">{err.replace(/\.?$/, '.')}</Typography>}
      </Stack>
      </>)}
      <CreditsLine wallet={wallet} />
      {working}
      <Typography variant="body2" color="text.secondary">
        An AI service reads what you write and the pictures you add (without their location), with the piece’s sizes and boards; never
        your name or your homes. Kobo keeps what you write and what it makes of it, to put right what it gets wrong, but not your pictures; after 90 days the link to your account is deleted. It works out every part, cut and hole itself. <Link href="privacy.html" target="_blank" rel="noopener" data-ga="design-privacy">Privacy ↗</Link>
      </Typography>
    </KoboDialog>
  );
}
