/* =====================================================================
   Catalogue: every product Kobo knows (furniture, lights, decoration, paint, wallpaper, flooring, and the wood and tools to make
   and fit things) with its real size and price. Search, pick a group and a kind (paint: a colour family), and for what goes in
   rooms filter by "Fits in" a size, colour, price and shop (fits.js). Cards draw a page of 48 at a time. Pictures of what the 3D can
   draw are made by it (productPreview), lazily; Place in a room opens a list of your homes. Shop links carry Kobo's affiliate
   tracking and its disclosure (buyLink, catalog.js).
   ===================================================================== */
const CAT_PAGE = 48;
/* What was chosen, kept between visits to the page (as the old page kept it). */
const catSel = { group: 'all', kind: 'all', fam: 'all', q: '', limit: 0, filt: newFurnFilter() };
const catSet = (patch) => { Object.assign(catSel, { limit: 0 }, patch); render(); };

/* The Lucide icons of the groups and of the tools, fixings and supplies (kits.js names them). */
const CAT_GROUP_ICONS = { sofa: SofaIcon, 'lamp-floor': LampFloorIcon, 'flower-2': Flower2Icon, 'paint-roller': PaintRollerIcon, wallpaper: WallpaperIcon, 'grid-2x2': Grid2x2Icon, scissors: ScissorsIcon, hammer: HammerIcon };
const CAT_TOOL_ICONS = {
  'test-tube': TestTubeIcon, pin: PinIcon, cylinder: CylinderIcon, 'sticky-note': StickyNoteIcon, droplet: DropletIcon, bolt: BoltIcon, 'circle-dot': CircleDotIcon,
  package: PackageIcon, paintbrush: PaintbrushIcon, ruler: RulerIcon, pencil: PencilIcon, 'ruler-dimension-line': RulerDimensionLineIcon, slice: SliceIcon,
  syringe: SyringeIcon, hammer: HammerIcon, eraser: EraserIcon, 'triangle-right': TriangleRightIcon, drill: DrillIcon, toolbox: ToolboxIcon,
  'grip-horizontal': GripHorizontalIcon, lightbulb: LightbulbIcon, plug: PlugIcon, 'toggle-right': ToggleRightIcon,
  'paint-roller': PaintRollerIcon, sparkles: SparklesIcon, scissors: ScissorsIcon,
};
const catLenHint = 'Type it in inches, or in feet and inches: 141, 11′ 9″ or 11 ft 9 in.';
const CAT_VIEW_NAMES = { photo: 'Photo', '3q': '3D', side: 'Side', top: 'Top', front: 'Front' };

/* ---------- Drawings of boards and mouldings ---------- */
/* The board photos (boardPhotos, finish.js) once they've come: null until then, and for good where they can't be fetched ({}). */
function useBoardPhotos() {
  const [P, setP] = useState(null);
  useEffect(() => { let on = true; boardPhotos().then(x => { if (on) setP(x); }); return () => { on = false; }; }, []);
  return P;
}
/* A sheet seen from the front, to its proportions, its edge below it as thick as it is (drawn thicker, so a 3 mm one shows): its
   board's photo at the photo's own size (BOARD_LOOK's photo, in metres), so a sheet of OSB shows one scan and one of pine two
   and a half across, as the guide lays them; its colour, with a hint of grain, until the photo comes. Each drawing has its own pattern id, as
   SVG ids are shared by the whole page. */
let catBoardN = 0;
function BoardSvg({ b }) {
  const id = useRef('cat-board-' + (++catBoardN)).current, P = useBoardPhotos();
  const k = Math.min(96 / b.len, 52 / b.wid), w = b.len * k, h = b.wid * k, x = 60 - w / 2, y = 35 - h / 2, t = Math.max(2.5, Math.min(7, b.thick * 330));
  const L = BOARD_LOOK[b.material] || BOARD_LOOK.pine, col = '#' + L.color.toString(16).padStart(6, '0');
  const pic = P && L.photo && P[b.material], tile = (L.photo || 0.5) * k, fill = pic ? `url(#${id})` : col;
  const grain = !pic && (b.material === 'pine' || b.material === 'plywood' || b.material === 'osb');
  return (
    <svg viewBox="0 0 120 75" width="80%" height="80%" aria-hidden="true">
      {pic && <defs><pattern id={id} patternUnits="userSpaceOnUse" x={x} y={y} width={tile} height={tile}><image href={pic} width={tile} height={tile} preserveAspectRatio="none" /></pattern></defs>}
      <rect x={x} y={y + h} width={w} height={t} fill={fill} stroke={K.line} />
      <rect x={x} y={y + h} width={w} height={t} fill="#000" opacity=".14" />
      <rect x={x} y={y} width={w} height={h} fill={fill} stroke={K.line} />
      {grain && [0.28, 0.52, 0.76].map(f => <path key={f} d={`M${x + 4} ${y + h * f} q${w * 0.3} -3 ${w * 0.55} 0 t${w * 0.4} 0`} fill="none" stroke="#000" strokeOpacity=".1" />)}
    </svg>
  );
}
/* A moulding's cross-section, to scale: a half round is drawn as one, a corner as an L (its legs the face and the thickness, as the
   shop's label gives them). */
function ProfileSvg({ m, color }) {
  const k = 60 / Math.max(m.face, m.depth * 2), w = m.face * k, d = m.depth * k, x = 60 - w / 2, y = 38 + d / 2, t = Math.min(d * 0.6, Math.max(3, Math.min(w, d) * 0.35));
  const shape = m.shape === 'half' ? <path d={`M${x} ${y} A${w / 2} ${d} 0 0 1 ${x + w} ${y} Z`} />
    : m.shape === 'corner' ? <path d={`M${x} ${y} h${w} v${-t} h${-(w - t)} v${-(d - t)} h${-t} Z`} />
    : m.shape === 'profiled' ? <path d={`M${x} ${y} h${w} v${-d * 0.45} q${-w * 0.2} 0 ${-w * 0.3} ${-d * 0.55} h${-w * 0.7} Z`} />
    : <rect x={x} y={y - d} width={w} height={d} />;
  return (
    <svg viewBox="0 0 120 75" width="70%" height="70%" aria-hidden="true">
      <g fill={color} stroke={K.line}>{shape}</g>
      <line x1={x - 6} y1={y + 0.5} x2={x + w + 6} y2={y + 0.5} stroke={K.muted} strokeDasharray="2 2" />
    </svg>
  );
}
/* The same cross-section as a technical drawing, for the pickers' cards: in ink, hatched as a cut, scaled to fill the card, its
   width (the face) and thickness measured in mm, the measuring lines outside it with a slash at each end. The flat side, at the
   bottom, goes on the wall. Each drawing has its own hatch pattern, as SVG ids are shared by the whole page. */
let catTechN = 0;
function ProfileTech({ m }) {
  const id = useRef('cat-tech-' + (++catTechN)).current, k = Math.min(92 / m.face, 42 / m.depth), w = m.face * k, d = m.depth * k;
  const x0 = Math.round((160 - w - 46) / 2) + 0.5, x1 = x0 + w, yb = Math.round((100 - d - 25) / 2 + d) + 0.5, yt = yb - d;
  const t = Math.min(d * 0.6, Math.max(2, Math.min(w, d) * 0.35));
  const [shape, topX] = m.shape === 'half' ? [`M${x0} ${yb}A${w / 2} ${d} 0 0 1 ${x1} ${yb}Z`, x0 + w / 2]          // topX: where its top is highest
    : m.shape === 'corner' ? [`M${x0} ${yb}H${x1}V${yb - t}H${x0 + t}V${yt}H${x0}Z`, x0 + t]
    : m.shape === 'profiled' ? [`M${x0} ${yb}H${x1}V${yb - d * 0.45}Q${x0 + w * 0.8} ${yb - d * 0.45} ${x0 + w * 0.7} ${yt}H${x0}Z`, x0 + w * 0.7]
    : [`M${x0} ${yb}H${x1}V${yt}H${x0}Z`, x1];
  const xd = x1 + 11, yd = yb + 11, tick = (x, y) => `M${x - 2.5} ${y + 2.5}l5 -5`;      // the two measuring lines, and their slashes
  return (
    <svg viewBox="0 0 160 100" width="100%" height="100%" aria-hidden="true">
      <defs><pattern id={id} width="3.5" height="3.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V3.5" stroke={K.fg} strokeOpacity=".3" /></pattern></defs>
      <path d={shape} fill={K.surface} />
      <path d={shape} fill={`url(#${id})`} stroke={K.fg} strokeWidth="1.2" strokeLinejoin="round" />
      <path d={`M${x0} ${yb + 3}V${yd + 3}M${x1} ${yb + 3}V${yd + 3}M${x0} ${yd}H${x1}${tick(x0, yd)}${tick(x1, yd)}M${topX + 3} ${yt}H${xd + 3}M${x1 + 3} ${yb}H${xd + 3}M${xd} ${yt}V${yb}${tick(xd, yt)}${tick(xd, yb)}`} fill="none" stroke={K.fg} strokeWidth=".8" />
      <g fill={K.fg} style={{ font: `600 9.5px ${K.mono}` }}><text x={(x0 + x1) / 2} y={yd + 12} textAnchor="middle">{mm(m.face)} mm</text><text x={xd + 5} y={(yt + yb) / 2 + 3.5}>{mm(m.depth)} mm</text></g>
    </svg>
  );
}

/* ---------- A product's picture, size line and price ---------- */
const catFill = (sx) => ({ position: 'absolute', inset: 0, ...sx });
/* A fabric's or a film's swatch with no photo: its colour, and over it a light drawing of its surface (SURFACES' look in a few CSS
   gradients: a weave's threads, linen's slubs, bouclé's loops, velvet's sheen, leather's pebble, a printed grain, a gloss's and a
   metal's shine). The stack editor's rows use it too. */
const CAT_SURFACE_ART = {
  weave: ['repeating-linear-gradient(0deg, rgba(0,0,0,.07) 0 1px, transparent 1px 3px), repeating-linear-gradient(90deg, rgba(255,255,255,.08) 0 1px, transparent 1px 3px)'],
  linen: ['repeating-linear-gradient(0deg, rgba(0,0,0,.09) 0 1px, transparent 1px 4px, rgba(255,255,255,.06) 4px 5px, transparent 5px 7px)'],
  textured: ['radial-gradient(circle at 3px 3px, rgba(0,0,0,.14) 1.4px, transparent 2.2px), radial-gradient(circle at 6px 7px, rgba(255,255,255,.12) 1.2px, transparent 2px)', '8px 8px'],
  velvet: ['linear-gradient(135deg, rgba(255,255,255,.24), transparent 45%, rgba(0,0,0,.2))'],
  leather: ['radial-gradient(circle at 2px 2px, rgba(0,0,0,.09) 1px, transparent 1.6px), linear-gradient(160deg, rgba(255,255,255,.16), transparent 50%)', '5px 5px, 100% 100%'],
  print: ['repeating-linear-gradient(2deg, rgba(90,60,30,.13) 0 1px, transparent 1px 7px, rgba(90,60,30,.07) 7px 9px, transparent 9px 13px)'],
  foil: ['linear-gradient(160deg, rgba(255,255,255,.12), transparent 60%)'],
  matte: [],
  gloss: ['linear-gradient(160deg, rgba(255,255,255,.5), transparent 38%)'],
  metal: ['linear-gradient(120deg, rgba(255,255,255,.55), rgba(0,0,0,.16) 50%, rgba(255,255,255,.38))'],
};
const catSwatch = (surface, color) => { const a = CAT_SURFACE_ART[surface] || []; return { backgroundColor: color, ...(a[0] ? { backgroundImage: a[0] } : {}), ...(a[1] ? { backgroundSize: a[1] } : {}) }; };
const catCover = (p) => (p.kind === 'fabric' ? p.fabric : p.kind === 'film' ? p.film : null);
const catPill = (label) => <Chip size="small" label={label} sx={{ position: 'absolute', left: 10, bottom: 10, bgcolor: 'rgba(255,255,255,.92)', maxWidth: 'calc(100% - 20px)' }} />;
/* The picture a product has without the 3D: a shop's photo, its colour, its pattern, its icon, or a plan of its footprint. */
function CatArt({ p }) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const flooringPic = p.flooring && typeof p.flooring.pic === 'string' && /^data:image\//.test(p.flooring.pic) ? p.flooring.pic : null;
  if (p.kind === 'paint' && p.paint && p.paint.mix) {
    return <><Box sx={catFill({ background: 'linear-gradient(90deg,#ece6d8 0 20%,#c9d6cf 20% 40%,#e3b9a8 40% 60%,#b4c3d3 60% 80%,#efe0b0 80%)' })} />{catPill('Any colour, mixed in the shop')}</>;
  }
  if (p.kind === 'paint') return <><Box sx={catFill({ background: p.color })} />{catPill((p.paint && p.paint.code) || p.color)}</>;
  if (p.kind === 'wallpaper' && p.wallpaper && p.wallpaper.tile) {
    return <Box sx={catFill({ backgroundImage: `url("${assetSrc(p.wallpaper.tile)}")`, backgroundSize: p.wallpaper.mural ? 'cover' : '33%', backgroundRepeat: 'repeat' })} />;
  }
  if (catCover(p)) {
    const c = catCover(p);
    return <><Box sx={catFill(c.tile ? { backgroundImage: `url("${assetSrc(c.tile)}")`, backgroundSize: '50%', backgroundRepeat: 'repeat' } : catSwatch(c.surface, p.color))} />{c.code ? catPill(c.code) : null}</>;
  }
  if (p.kind === 'flooring') {
    return <Box sx={catFill(flooringPic ? { backgroundImage: `url(${flooringPic})`, backgroundSize: 'cover', backgroundPosition: 'center' }
      : p.flooring && p.flooring.tile ? { backgroundImage: `url("${assetSrc(p.flooring.tile)}")`, backgroundSize: '50%', backgroundRepeat: 'repeat' } : { background: p.color })} />;
  }
  if (BOUGHT.has(p.kind)) { const Ic = CAT_TOOL_ICONS[p.icon] || ToolboxIcon; return <Ic size={56} strokeWidth={1.5} />; }   // a tool or a fixing: its Lucide icon
  if (p.photo && !photoFailed) return <Box component="img" alt="" loading="lazy" src={assetSrc(p.photo)} onError={() => setPhotoFailed(true)} sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />;
  if (p.kind === 'moulding' && p.moulding) return <ProfileSvg m={p.moulding} color={p.color} />;
  if (p.kind === 'board' && p.board) return <BoardSvg b={p.board} />;
  const big = Math.max(p.w, p.d) || 1;
  return (
    <svg viewBox="0 0 120 75" width="70%" height="70%" aria-hidden="true">
      <rect x={60 - p.w / big * 40} y={38 - p.d / big * 28} width={p.w / big * 80} height={p.d / big * 56} rx="4" fill={p.color} stroke={K.line} />
    </svg>
  );
}
/* One IntersectionObserver for every picture waiting to be seen, so a long list asks the 3D for what's on screen only. */
let catSeen = null;
const catWatchers = new Map();
function catWatch(el, fn) {
  if (!('IntersectionObserver' in window)) { fn(); return () => {}; }
  if (!catSeen) catSeen = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { catSeen.unobserve(e.target); const f = catWatchers.get(e.target); catWatchers.delete(e.target); if (f) f(); } }, { rootMargin: '300px' });
  catWatchers.set(el, fn); catSeen.observe(el);
  return () => { catWatchers.delete(el); catSeen.unobserve(el); };
}
/* The picture at the top of a card. Products the 3D can draw get pictures made by it (engine.js, productPreview): a three-quarter
   view, then side, top and front while the pointer is on the picture, or a tap at a time on a phone. A shop's photo, when there
   is one, comes first. */
function CatPic({ p, opens = false }) {
  const preview = canPreview(p);
  const views = useMemo(() => (p.photo ? ['photo', '3q', 'side', 'top'] : ['3q', 'side', 'top', 'front']), [p.photo]);
  const [at, setAt] = useState(0), [urls, setUrls] = useState({});
  const box = useRef(null), now = useRef(0), timer = useRef(0), gone = useRef(false);
  const want = useCallback((v) => { if (v === 'photo') return; productPreview(p, v).then(url => { if (!gone.current) setUrls(u => (u[v] === url ? u : { ...u, [v]: url })); }).catch(() => {}); }, [p]);
  const show = useCallback((i) => { now.current = i; setAt(i); want(views[i]); if (i > 0 && views[i + 1]) want(views[i + 1]); }, [views, want]);   // while pointed at: the next view, ready before it's needed
  useEffect(() => { gone.current = false; return () => { gone.current = true; clearInterval(timer.current); }; }, []);
  useEffect(() => { if (preview && !p.photo && box.current) return catWatch(box.current, () => want('3q')); }, [preview, p, want]);
  const mouse = (e) => e.pointerType === 'mouse';
  const view = views[at];
  return (
    <Box ref={box} title={preview ? 'Point at it to see it from other sides' : undefined}
      onPointerEnter={preview ? (e) => { if (!mouse(e)) return; clearInterval(timer.current); show(1); timer.current = setInterval(() => show(now.current + 1 < views.length ? now.current + 1 : 1), 1100); } : undefined}
      onPointerLeave={preview ? (e) => { if (!mouse(e)) return; clearInterval(timer.current); show(0); } : undefined}
      onClick={preview && !opens ? (e) => { if (e.pointerType === 'mouse' || e.detail === 0) return; show((now.current + 1) % views.length); } : undefined}
      sx={{ position: 'relative', aspectRatio: '16 / 10', bgcolor: 'grey.50', display: 'grid', placeItems: 'center', color: 'text.secondary', overflow: 'hidden', borderBottom: 1, borderColor: 'divider', cursor: preview ? 'pointer' : 'default' }}>
      <CatArt p={p} />
      {preview && view !== 'photo' && urls[view] && <Box component="img" alt="" src={urls[view]} sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', bgcolor: 'grey.50' }} />}
      {preview && at > 0 && <Chip size="small" label={CAT_VIEW_NAMES[view]} sx={{ position: 'absolute', left: 10, bottom: 10, bgcolor: 'rgba(255,255,255,.92)' }} />}
    </Box>
  );
}
function catDims(p) {
  if (p.kobo) return `${FLOOR_SURFACES[p.flooring.surface]} · drawn by Kobo`;
  if (p.mine) return p.mine.mural ? 'Your image, as a mural' : `Your image · repeat ${uLen(p.mine.width / 100, 'in')}`;
  if (BOUGHT.has(p.kind)) return p.use || '';
  if (p.kind === 'paint') return p.paint ? `${uVol(p.paint.tinL)} tin · ${uCover(p.paint.coverage)}${p.paint.finish ? ' · ' + p.paint.finish : ''}` : '';
  if (p.kind === 'wallpaper') return p.wallpaper ? (p.wallpaper.mural ? 'Mural, made to measure' : `Repeat ${uLen(p.wallpaper.width / 100, 'in')} · roll ${uLen(p.wallpaper.rollW / 100, 'in')} × ${uRun(p.wallpaper.rollL / 100, 2)}`) : '';
  if (p.kind === 'moulding') return p.moulding ? mouldText(p.moulding) : '';
  if (p.kind === 'board') return p.board ? boardText(p.board) : '';
  if (p.kind === 'fabric') return p.fabric ? `${FABRIC_SURFACES[p.fabric.surface]} · ${uLen(p.fabric.width)} wide${p.fabric.rubs ? ` · ${p.fabric.rubs.toLocaleString('en-GB')} rubs` : ''}` : '';
  if (p.kind === 'film') return p.film ? `${FILM_SURFACES[p.film.surface]} · roll ${uLen(p.film.rollW)} × ${uRun(p.film.rollL)}` : '';
  if (p.kind === 'flooring') return p.flooring ? `${FLOOR_SURFACES[p.flooring.surface]} · ${p.flooring.pack ? `${uArea(p.flooring.pack, 2)} a pack` : 'by the m²'}` : '';
  return uDims(p.w, p.d, p.h);
}
function CatPrice({ p }) {
  if (p.price === null) return p.priceOnSite ? <Typography variant="caption" color="text.secondary">Price on the shop’s site</Typography> : null;
  const byArea = (p.kind === 'wallpaper' && p.wallpaper && p.wallpaper.unit === 'm2') || (p.kind === 'flooring' && !(p.flooring && p.flooring.unit === 'pack'));
  const per = p.kind === 'wallpaper' ? (byArea ? ' /' + uAreaUnit() : ' /roll') : p.kind === 'paint' ? ' /tin' : p.kind === 'moulding' ? ' /strip' : p.kind === 'board' ? ' /sheet'
    : p.kind === 'flooring' ? (byArea ? ' /' + uAreaUnit() : ' /pack') : p.kind === 'fabric' ? ' /m' : p.kind === 'film' ? ' /roll' : '';
  return <Num sx={{ color: 'text.primary', fontWeight: 600 }}>{euro(byArea ? uAreaPrice(p.price) : p.price)}{per}</Num>;
}
/* A link to buy something, with Kobo's affiliate tracking for its website (buyLink, catalog.js); marked sponsored when it has some. */
/* `round` on a card: the tooltip names the site the link opens (amazon.es, ikea.com), not the brand, since a brand's paint can be sold on Amazon. */
function CatShopLink({ p, label = 'Shop ↗', round }) {
  if (!p.url) return null;
  const { href, sponsored } = buyLink(p.url, p.ref), rel = sponsored ? 'sponsored noopener' : 'noopener';
  if (round) {
    let site = p.shop;
    try { site = new URL(p.url).hostname.replace(/^www\./, ''); } catch {}
    return <RoundAction label={`See it on ${site}`} href={href} target="_blank" rel={rel} data-ga="shop-link"><ExternalLinkIcon size={20} /></RoundAction>;
  }
  return <Button component="a" size="small" href={href} target="_blank" rel={rel} data-ga="shop-link">{label}</Button>;
}
/* The disclosure for a list of products, when any of their links earn Kobo a commission: each programme's own wording, or Kobo's. */
function catDisclosure(list) {
  const out = new Set();
  for (const p of list) for (const x of [p, p.standIn]) { const b = x && x.url && buyLink(x.url, x.ref); if (b && b.sponsored) out.add(b.disclosure || 'Some shop links earn Kobo a commission, at no extra cost to you.'); }
  return [...out].join(' ');
}
/* A paint's RAL (catalog.js, "RAL"): "≈ RAL 7035 Light grey" when it's only the nearest on screen (a paint whose code is a RAL shows
   it on its picture), and for a paint Amazon doesn't sell, the nearest RAL colour Amazon does (RalStandIn). */
function CatRal({ p }) {
  const near = p.ral && !p.ral.exact;
  if (!near && !p.standIn) return null;
  return (
    <Stack spacing={1}>
      {near && <Tooltip title="The nearest RAL colour on screen: close, not the same. Most paint shops can mix a RAL code; check a RAL card before you buy.">
        <Typography variant="body2" color="text.secondary" sx={{ alignSelf: 'flex-start' }}>≈ RAL {p.ral.code} {p.ral.name}</Typography>
      </Tooltip>}
      {p.standIn && <RalStandIn s={p.standIn} same={near && p.standIn.code === p.ral.code} />}
    </Stack>
  );
}
/* The nearest RAL colour Amazon sells, for a paint it doesn't: on the Catalogue's cards and the shopping list. same: the card's
   "≈ RAL" line above already names that RAL. */
function RalStandIn({ s, same = false }) {
  const { href, sponsored } = buyLink(s.url, s.ref), rel = sponsored ? 'sponsored noopener' : 'noopener';
  return (
    <Typography variant="body2" color="text.secondary">
      {same ? `Not on Amazon. On Amazon in RAL ${s.code}: ` : 'Not on Amazon. The nearest RAL there: '}
      <Link href={href} target="_blank" rel={rel} data-ga="ral-stand-in">{same ? s.shop : `RAL ${s.code} ${s.name}, ${s.shop}`} ↗</Link>
    </Typography>
  );
}
/* A product's 3D view address (#make=…: GuideHost, guide/assembly.jsx): basic:<id> is basic/<id>, shop:<shop>:<id> is <shop>/<id>. Every
   piece of furniture has one: How it's made for the ones Kobo takes apart, a view to look at (and open) for the others. */
const catMakeRoute = (p) => (p.ref.startsWith('basic:') ? 'basic/' + p.ref.slice(6) : p.ref.startsWith('shop:') ? p.ref.slice(5).replace(':', '/') : '');
const catViewRoute = (p) => (KINDS[p.kind] ? catMakeRoute(p) : '');

function CatCard({ p }) {
  // a piece of furniture opens in 3D from its picture (the mouse's: the name is the one in the tab order) and its name, as Explore's
  // cards open a project; materials keep their picture's views
  const can = placeable(p), route = catViewRoute(p), open = route ? () => { trackSelect('catalogue', gaItem(p)); go(`make=${route}`); } : null;
  const cmp = p.kind === 'tool' ? cmpForTool(p.id.slice(5)) : null;      // a tool with a comparison of its own (pages/compare.jsx)
  return (
    <Card component="article" sx={{ display: 'flex', flexDirection: 'column' }}>
      {open ? (
        <CardActionArea onClick={open} tabIndex={-1} aria-hidden="true" data-ga="cat-3d" sx={{ display: 'block' }}><CatPic p={p} opens /></CardActionArea>
      ) : <CatPic p={p} />}
      <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, p: 4, '&:last-child': { pb: 4 }, flex: 1 }}>
        <Typography variant="subtitle1" component="h3" sx={{ overflowWrap: 'anywhere' }}>
          {open ? <Link component="button" type="button" onClick={open} underline="hover" color="text.primary" data-ga="cat-3d"
            sx={{ font: 'inherit', textAlign: 'left', border: 0, p: 0, bgcolor: 'transparent', cursor: 'pointer', overflowWrap: 'anywhere' }}>{p.name}</Link> : p.name}
        </Typography>
        {p.variants && <CatSwatches p={p} />}
        <MetaRow>
          <span>{shopName(p)}</span>
          {p.curated && <Tooltip title="Copied from the shop’s website by Kobo, not listed by the shop itself"><Chip size="small" variant="outlined" label="Added by Kobo" /></Tooltip>}
          {p.model && <Chip size="small" color="primary" variant="outlined" label="3D model" />}
        </MetaRow>
        <MetaRow sx={{ justifyContent: 'space-between' }}>
          {BOUGHT.has(p.kind) ? <span>{catDims(p)}</span> : <Num>{catDims(p)}</Num>}
          <CatPrice p={p} />
        </MetaRow>
        {p.kind === 'paint' && <CatRal p={p} />}
        {/* round icon buttons, each named in its tooltip (DESIGN.md, "Round actions"); the picture and the name open it in 3D */}
        <Box sx={{ mt: 'auto', pt: 1, display: 'flex', gap: 2, alignItems: 'center' }}>
          {can && <RoundAction label="Place in a room" onClick={() => placeDialog(p)} data-place={p.ref} data-ga="place"><HousePlusIcon size={20} /></RoundAction>}
          <CatShopLink p={p} round />
          {cmp && <RoundAction label={`Compare ${cmp.en.title.split(' for ')[0].toLowerCase()}`} href={'#compare=' + cmp.id} data-ga="compare-open" data-compare={cmp.id}><ScaleIcon size={20} /></RoundAction>}
        </Box>
      </CardContent>
    </Card>
  );
}

/* A product's variants on its card: its first choice's colours, six at most, and how many more (display only: the card opens the 3D
   view, where they're chosen). */
function CatSwatches({ p }) {
  const vals = styleValues(p, 0), more = vals.length - 6, word = STYLE_NAMES[p.styles[0]].toLowerCase();
  return (
    <Stack direction="row" role="img" aria-label={plural(vals.length, word, word === 'finish' ? 'finishes' : word + 's')} sx={{ alignItems: 'center', gap: 1, mt: -1 }}>
      {vals.slice(0, 6).map(x => <Box key={x.value} component="span" title={x.value} sx={{ width: 14, height: 14, borderRadius: '50%', bgcolor: x.color, boxShadow: 'inset 0 0 0 1px rgba(17,17,17,.18)' }} />)}
      {more > 0 && <Typography component="span" variant="caption" color="text.secondary">+{more}</Typography>}
    </Stack>
  );
}

/* ---------- Place in a room ---------- */
function placeDialog(product) { showDialog(({ close }) => <CatPlaceDialog product={product} close={close} />); }
function CatPlaceDialog({ product, close }) {
  useKobo();
  const homes = [...S.drafts.entries()].sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  return (
    <KoboDialog title="Place in which home?" onClose={close} width={480} area="place">
      <Typography color="text.secondary">{product.name}</Typography>
      {homes.length ? (
        <List disablePadding sx={{ border: 1, borderColor: 'divider', borderRadius: 2.5, overflow: 'hidden' }}>
          {homes.map(([id, h], i) => (
            <ListItemButton key={id} divider={i < homes.length - 1} data-ga="place-into" onClick={() => { close(); placeInRoom(id, product); }}>
              <ListItemText primary={h.name || 'Untitled home'} secondary={h.rooms.map(r => r.name).join(', ')} slotProps={{ primary: { sx: { fontWeight: 600 } }, secondary: { noWrap: true } }} />
              <Num sx={{ color: 'text.secondary', ml: 3, flexShrink: 0 }}>{plural(h.rooms.length, 'room')}</Num>
            </ListItemButton>
          ))}
        </List>
      ) : <Typography color="text.secondary">You have no homes yet. Start one and it goes straight in.</Typography>}
      {/* a new home gets the piece too: once it's made and open, it's placed as in any other home */}
      <Box><Button variant="outlined" startIcon={<PlusIcon size={18} />} onClick={() => { close(); newHomeDialog((id) => placeInRoom(id, product)); }} data-ga="place-new">New home</Button></Box>
    </KoboDialog>
  );
}

/* ---------- Filters ---------- */
function CatChip({ label, on, onClick, icon, ...rest }) {
  return <Chip label={label} icon={icon} clickable onClick={onClick} color={on ? 'primary' : 'default'} variant={on ? 'filled' : 'outlined'} aria-pressed={on} {...rest} />;
}
const CatDot = ({ k }) => <Box component="span" aria-hidden="true" sx={{ width: 12, height: 12, borderRadius: '50%', ml: '8px !important', flexShrink: 0, border: 1, borderColor: 'divider',
  background: FAMILY_DOTS[k] || 'linear-gradient(90deg,#ece6d8,#c9d6cf,#e3b9a8,#b4c3d3)' }} />;
/* Two rows of chips: the groups, then the chosen group's kinds when it has several (with "All" first); paint adds its colour families. */
function CatChips() {
  const g = GROUPS.find(([id]) => id === catSel.group);
  return (
    <Stack spacing={2}>
      <Box role="group" aria-label="Show" sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
        <CatChip label="Everything" icon={<LayoutGridIcon size={16} />} on={catSel.group === 'all'} onClick={() => catSet({ group: 'all', kind: 'all' })} data-cat-group="all" />
        {GROUPS.map(([id, name, , ic]) => {
          const Ic = CAT_GROUP_ICONS[ic] || LayoutGridIcon;
          return <CatChip key={id} label={name} icon={<Ic size={16} />} on={catSel.group === id} onClick={() => catSet({ group: id, kind: 'all' })} data-cat-group={id} />;
        })}
        {/* not products: how hinges, runners and the rest work (pages/hardware.jsx) */}
        <CatChip label="Hardware" icon={<DoorOpenIcon size={16} />} on={catSel.group === 'hardware'} onClick={() => catSet({ group: 'hardware', kind: 'all' })} data-cat-group="hardware" />
      </Box>
      {g && g[2].length > 1 && (
        <Box role="group" aria-label={g[1]} sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
          <CatChip label={'All ' + g[1].toLowerCase()} on={catSel.kind === 'all'} onClick={() => catSet({ kind: 'all' })} data-cat-kind="all" />
          {g[2].map(k => <CatChip key={k} label={kindName(k)} on={catSel.kind === k} onClick={() => catSet({ kind: k })} data-cat-kind={k} />)}
        </Box>
      )}
      {catSel.group === 'paint' && (
        <Box role="group" aria-label="Colours" sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
          {[['all', 'All colours'], ...PAINT_FAMILIES].map(([k, n]) =>
            <CatChip key={k} label={n} icon={k === 'all' ? undefined : <CatDot k={k} />} on={catSel.fam === k} onClick={() => catSet({ fam: k })} data-cat-fam={k} />)}
        </Box>
      )}
    </Stack>
  );
}
/* A "Fits in" length: typed, and taken when it is left (cm on metric; inches, or feet and inches, on imperial). */
function CatFitField({ k, label }) {
  const v = catSel.filt.fit[k], shown = v ? (imperial() ? uLen(v, 'in') : String(cm(v))) : '';
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const commit = () => {
    const s = text.trim(), m = s ? readLen(s) : 0, ok = m > 0 && m <= 8;
    catSel.filt.fit[k] = ok ? m : 0;
    if (s && !ok) setText('');
    catSet({});
  };
  return (
    <TextField fullWidth={false} label={label} size="small" value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }}
      placeholder="Any" title={imperial() ? catLenHint : undefined} sx={{ width: imperial() ? 120 : 110 }} autoComplete="off"
      slotProps={{ htmlInput: { 'data-cf': k, inputMode: imperial() ? 'text' : 'decimal', 'aria-label': label + ' to fit in' },
        input: imperial() ? undefined : { endAdornment: <InputAdornment position="end">cm</InputAdornment> } }} />
  );
}
/* Colour, price and shop: only the colours and shops that the list has are offered. */
function CatSelect({ label, k, value, onChange, children, width = 170 }) {
  return (
    <TextField select fullWidth={false} label={label} size="small" value={value} onChange={onChange} sx={{ minWidth: width }} slotProps={{ select: { SelectDisplayProps: { 'data-ff': k }, displayEmpty: true }, inputLabel: { shrink: true } }}>{children}</TextField>
  );
}
const CAT_EURO = (v) => v.toLocaleString(undefined, { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
function CatFilters({ pool }) {
  const f = catSel.filt, { families, shops } = furnOptions(pool);
  const set = (patch) => { Object.assign(f, patch); catSet({}); };
  return (
    <Box role="group" aria-label="Filters" sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 3 }}>
      {/* a yes or no, so a chip: on, only what How it's made takes apart. Its hammer is How it's made's own, as on See how it's made */}
      <CatChip label="How it’s made" icon={<HammerIcon size={16} />} on={f.make} onClick={() => set({ make: !f.make })} data-ga="cat-make" />
      <Typography variant="subtitle2" component="span" color="text.secondary">Fits in</Typography>
      <CatFitField key={'w' + unitSys()} k="w" label="Width" />
      <CatFitField key={'d' + unitSys()} k="d" label="Depth" />
      <CatFitField key={'h' + unitSys()} k="h" label="Height" />
      <CatSelect label="Colour" k="colour" value={f.colour} onChange={(e) => set({ colour: e.target.value })}>
        <MenuItem value="all">Any colour</MenuItem>
        {families.map(([k, n]) => <MenuItem key={k} value={k}>{n}</MenuItem>)}
      </CatSelect>
      <CatSelect label="Price" k="price" value={f.price} onChange={(e) => set({ price: +e.target.value || 0 })} width={150}>
        <MenuItem value={0}>Any price</MenuItem>
        {PRICE_STEPS.map(v => <MenuItem key={v} value={v}>Up to {CAT_EURO(v)}</MenuItem>)}
      </CatSelect>
      {shops.length > 1 && (
        <CatSelect label="Shop" k="shop" value={shops.includes(f.shop) ? f.shop : ''} onChange={(e) => set({ shop: e.target.value })}>
          <MenuItem value="">Any shop</MenuItem>
          {shops.map(s => <MenuItem key={s} value={s}>{s}</MenuItem>)}
        </CatSelect>
      )}
    </Box>
  );
}

/* ---------- The page ---------- */
function CatEmpty({ filtered }) {
  const one = GROUPS.find(([id]) => id === catSel.group), k = catSel.kind !== 'all' ? catSel.kind : one && one[2].length === 1 ? one[2][0] : null;
  if (filtered) return <EmptyState title="Nothing matches">{catSel.filt.make ? 'How it’s made takes apart only Kobo’s own cabinets and the KALLAX so far. Try Furniture, or turn it off.' : 'Try a bigger size, or fewer filters.'}</EmptyState>;
  if (catSel.q.trim() || (catSel.group === 'paint' && catSel.fam !== 'all')) return <EmptyState title="Nothing matches">Try another word or colour.</EmptyState>;
  return <EmptyState title="Nothing here yet">{MATERIALS[k] ? `No shop has listed ${MATERIALS[k].toLowerCase()} yet.` : 'No products match.'} Shops can list theirs under For shops.</EmptyState>;
}
function CataloguePage({ route }) {
  const v = useKobo(), hw = catSel.group === 'hardware';
  // #hardware opens the page on Hardware; the choice is then the page's own, like any other chip's
  useEffect(() => { if (route.hardware === '') { history.replaceState(history.state, '', '#catalogue'); catSet({ group: 'hardware', kind: 'all', q: '' }); } }, [route]);
  const sel = { group: catSel.group, kind: catSel.kind }, f = catSel.filt, q = searchText(catSel.q.trim());
  const filtersOn = furnFilterOn(catSel.group), filtSet = filtersOn && furnFilterSet(f);
  const everything = useMemo(() => allProducts(), [v]);
  const pool = useMemo(() => everything.filter(p => placeable(p) && inGroup(p, sel)), [everything, catSel.group, catSel.kind]);
  const filtered = useMemo(() => everything.filter(p => inGroup(p, sel) && (catSel.group !== 'paint' || catSel.fam === 'all' || (p.kind === 'paint' && paintFam(p) === catSel.fam))
    && furnFilterOk(p, catSel.group, f)), [everything, catSel.group, catSel.kind, catSel.fam, catSel.filt.make, catSel.filt.colour, catSel.filt.price, catSel.filt.shop, catSel.filt.fit.w, catSel.filt.fit.d, catSel.filt.fit.h]);
  /* The search, best first: its words, then what's near their meaning (useSearch). One that names a RAL code ("ral 7016") lists the
     paints that are that RAL first, then the ones only near it. */
  const found = useSearch(filtered, catSel.q).list;
  const all = useMemo(() => {
    const code = (q.match(/\bral\s*(\d{4})\b/) || [])[1], is = (p) => (p.ral && p.ral.exact && p.ral.code === code ? 1 : 0);
    return code ? [...found].sort((x, y) => is(y) - is(x)) : found;
  }, [found, q]);
  const shown = all.slice(0, catSel.limit || CAT_PAGE), rest = all.length - shown.length, disclosure = useMemo(() => catDisclosure(shown), [shown]);
  // the tool comparisons, above the products, where tools are shown and nothing is searched for
  const compare = !q && (catSel.group === 'all' || (catSel.group === 'wood' && (catSel.kind === 'all' || catSel.kind === 'tool')));
  return (
    <PageBody area="catalogue">
      <PageHeader title="Catalogue" intro="Furniture, lights, decoration, flooring, wallpaper and paint from shops on Kobo, with their real sizes, and the wood, tools and hardware to make and fit things. Place them in your rooms; the shopping list adds up the prices and links back to the shop." />
      <Stack spacing={4} sx={{ mb: 6 }}>
        <TextField type="search" value={catSel.q} onChange={(e) => catSet({ q: e.target.value })} placeholder="Search products, shops or colour codes" fullWidth sx={{ maxWidth: 520 }}
          slotProps={{ htmlInput: { 'aria-label': 'Search products, shops or colour codes', 'data-ga': 'cat-search' }, input: { startAdornment: <InputAdornment position="start"><SearchIcon size={18} /></InputAdornment> } }} />
        <CatChips />
        {filtersOn && <CatFilters pool={pool} />}
      </Stack>
      {compare && <Stack spacing={8} sx={{ mb: 8 }}><HardwareTeaser /><CompareList /></Stack>}
      {hw ? <HardwareList q={catSel.q} /> : all.length ? (
        <>
          <CardGrid>
            {shown.map(p => <CatCard key={p.ref} p={p} />)}
            {rest > 0 && (
              <Stack direction="row" spacing={3} sx={{ gridColumn: '1 / -1', alignItems: 'center', justifyContent: 'center' }}>
                <Button variant="outlined" onClick={() => { catSel.limit = shown.length + CAT_PAGE; render(); }} data-cat-more="" data-ga="cat-more">Show more</Button>
                <Typography variant="body2" color="text.secondary">{rest.toLocaleString()} more</Typography>
              </Stack>
            )}
          </CardGrid>
          {disclosure && <Typography variant="caption" color="text.secondary" component="p" sx={{ mt: 5 }}>{disclosure}</Typography>}
        </>
      ) : <CardGrid><CatEmpty filtered={filtSet} /></CardGrid>}
    </PageBody>
  );
}
