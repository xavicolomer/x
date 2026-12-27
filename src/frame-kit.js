/* =====================================================================
   A metal frame's guide (frame.js works the frame out; the owner, 27 December 2026): its tubes, each cut to a length, its connectors, its
   boards with their holes, the steps, and what to buy. The same kit cabinetKit returns, so How it's made, the PDF, the Load look and the
   work stacks read it as any other piece; its boards take the stacks' work, its tubes only their paint.
   ===================================================================== */
/* What each corner's connector is called: on square tube by how many ways along how many axes, on round tube by its kind. */
const JOINT_NAMES = { '1A-2W': 'Straight connector', '2A-2W': 'Corner connector, 2 tubes', '2A-3W': 'T connector, 3 tubes', '2A-4W': 'Cross connector, 4 tubes', '3A-3W': 'Corner connector, 3 tubes', '3A-4W': 'Connector, 4 tubes', '3A-5W': 'Connector, 5 tubes', '3A-6W': 'Connector, 6 tubes',
  tee: 'Tee, a rail onto a tube', elbow: 'Elbow, 2 tubes', corner: 'Corner fitting, 3 tubes', through: 'Side tee, a post through it and two rails', flange: 'Flange, a board onto a tube’s end' };
/* The screw that holds a board on a tube from below: the longest Kobo buys that goes `thru` metres of metal, bites at least 8 mm of a
   board t thick and stops 2 mm short of its top. Null when none does (a thick tube): then the upper wall alone is screwed through,
   from a hole in the lower one wide enough for the screw's head. */
function tubeScrew(thru, t) {
  return ['screws40', 'screws30', 'screws25', 'screws20', 'screws16'].filter(k => hwScrew(k)).map(screwOf).find(S => S.len - thru >= 0.008 - 1e-9 && S.len - thru <= t - 0.002 + 1e-9) || null;
}
/* The enamel a coloured steel frame is painted with: PROA's Proalux, which grips metal by its page, in the tone (black RAL 9005, grey
   RAL 7042); none of its whites is on sale, so a white frame's is any maker's. */
const FRAME_ENAMEL = { black: ['9005', 'black, RAL 9005'], grey: ['7042', 'grey, RAL 7042'], white: [null, 'white'] };
function frameEnamel(tone, area) {
  const [code, said] = FRAME_ENAMEL[tone] || [], sh = S.shops.get('proa'), rg = sh && sh.ranges && sh.ranges.find(x => x.id === 'lux-s'), url = code && rg && rg.links && rg.links[code];
  const tin = (rg && rg.tin) || 0.75, { tins } = tinsFor(area, 2, (rg && rg.coverage) || 10, tin);
  return { recoat: rg && url ? rg.recoat : null, line: url ? [[`Enamel for metal, satin, ${said}`, null, 'paintbrush'], plural(tins, 'tin'), { url, amazon: true, item: `PROA Proalux, ${tin * 1000} ml`, group: 'Frame' }]
    : [[`Enamel for metal, ${said}`, null, 'paintbrush'], `for ${uArea(area * 2)}, two coats counted`, { url: null, amazon: false, group: 'Frame' }] };
}
/* A tube's own shape, drawn along its axis: a box, a cylinder, or the slotted profile (a box with a groove along each face). */
function tubeGeo(b, tube) {
  const [x, y, z] = b.s, a = 'xyz'.indexOf(b.axis);
  if (tube === 'round') { const g = new THREE.CylinderGeometry(b.sec.a / 2, b.sec.a / 2, b.len, 28); return a === 0 ? g.rotateZ(Math.PI / 2) : a === 2 ? g.rotateX(Math.PI / 2) : g; }
  if (tube !== 'slotted') return new THREE.BoxGeometry(x, y, z);
  const sl = 0.005, dp = 0.0055, s = [x, y, z], [i, j] = [0, 1, 2].filter(k => k !== a), out = [];
  // across the section: the solid between the grooves, one groove down the middle of each 20 mm of a face
  const cuts = (L) => { const n = Math.round(L / 0.02), at = [-L / 2]; for (let k = 0; k < n; k++) { const c = -L / 2 + 0.02 * k + 0.01; at.push(c - sl / 2, c + sl / 2); } at.push(L / 2); return at; };
  const put1 = (i0, i1, j0, j1) => { const c = [0, 0, 0], d = s.slice(); c[i] = (i0 + i1) / 2; d[i] = i1 - i0; c[j] = (j0 + j1) / 2; d[j] = j1 - j0; out.push([0, ...c, ...d]); };
  put1(-s[i] / 2 + dp, s[i] / 2 - dp, -s[j] / 2 + dp, s[j] / 2 - dp);
  const ci = cuts(s[i]), cj = cuts(s[j]);
  for (let k = 0; k < ci.length; k += 2) { put1(ci[k], ci[k + 1], -s[j] / 2, -s[j] / 2 + dp); put1(ci[k], ci[k + 1], s[j] / 2 - dp, s[j] / 2); }
  for (let k = 0; k < cj.length; k += 2) { put1(-s[i] / 2, -s[i] / 2 + dp, Math.max(cj[k], -s[j] / 2 + dp), Math.min(cj[k + 1], s[j] / 2 - dp)); put1(s[i] / 2 - dp, s[i] / 2, Math.max(cj[k], -s[j] / 2 + dp), Math.min(cj[k + 1], s[j] / 2 - dp)); }
  return mergedBoxes(out.filter(q => q[4] > 1e-5 && q[5] > 1e-5 && q[6] > 1e-5));
}
/* A connector: the cube and its plugs, or the sockets of a clamp fitting round their tubes, one towards each bar. */
function jointGeo(n, st, tube) {
  const L = st.link, dir = (x) => { const v = [0, 0, 0]; v['xyz'.indexOf(x[1])] = x[0] === '+' ? 1 : -1; return v; };
  if (tube === 'square') return mergedBoxes([[0, 0, 0, 0, L.body, L.body, L.body], ...n.dirs.map(x => { const v = dir(x), c = L.body / 2 + L.arm / 2 - 0.0005; return [0, v[0] * c, v[1] * c, v[2] * c, ...v.map(q => (q ? L.arm : L.plug)) ]; })]);
  return mergedMeshes(n.dirs.map(x => {
    const v = dir(x), run = v[1] ? L.deep / 2 : L.reach, r = L.tube[0] / 2 + 0.005, g = new THREE.CylinderGeometry(r, r, run, 28);
    if (v[0]) g.rotateZ(Math.PI / 2); else if (v[2]) g.rotateX(Math.PI / 2);
    return { geo: g.translate(v[0] * run / 2, v[1] * run / 2, v[2] * run / 2), m: new THREE.Matrix4() };
  }));
}
/* An angle bracket in the corner two faces make: one leg on each. a, b: the ways its legs run from the corner (unit axes). */
function angleGeo(L, a, b) {
  const leg = (along, off) => { const w = [0, 1, 2].map(i => (along[i] ? L.legs[0] : off[i] ? L.thick : L.wide)), c = [0, 1, 2].map(i => along[i] * L.legs[0] / 2 + off[i] * L.thick / 2); return [0, ...c, ...w]; };
  return mergedBoxes([leg(a, b), leg(b, a)]);
}
/* A tube's two ends for its drawing, the same for tubes that are the same part turned round or over, so they share one. */
function endsOf(b) {
  const r = (v) => Math.round(v * 1e4) / 1e4 + 0, [i, j] = [0, 1], ways = [[i, j, 1], [i, j, -1], [j, i, 1], [j, i, -1]].map(([p, q, s]) => ({ k: [r(b.k[p] * s), r(b.k[q] * s)], mid: r(b.mid), cope: [p, q].map(e => b.cuts[e].how === 'cope'), deg: [p, q].map(e => b.cuts[e].deg) }));
  return { ...ways.sort((x, y) => (JSON.stringify(x) < JSON.stringify(y) ? -1 : 1))[0], said: cutSaid(b) };
}
function tubeFrameKit(p, choose = null) {
  const make = p.make || {}, s = pieceDesign(p), f = s.frame, ctx = designCtx(s), main = boardOf('main', make.main), t = ctx.t, { w, d, h } = p;
  // weld: cut and welded (weld.js), so no connectors; sq and rd are the tube's shape, push and clamp how the connectors hold it
  const F = frameWork(s, ctx), { L, st } = F, link = st.link, mat = ctx.material, weld = !!L.weld, rd = f.tube === 'round', sq = f.tube === 'square' && !weld, slot = f.tube === 'slotted', tone = st.tone;
  const W = kitWork(make), fin = W.fin, painted = tone !== 'bare' && !slot, metal = FRAME_HEX[tone], k = Math.max(w, h, d);
  const pieces = [], parts = new Map(), every = [], byKey = new Map(), wallFix = tipsOver(w, d, h), strap = wallFix && (f.top !== 'board' || f.legs === 'splay'), wallKits = w > WALL_ONE + 1e-9 ? 2 : 1;
  const row = (letter, name, size, note, n = 1) => { const key = [letter, name, size, note].join('|'), r = parts.get(key) || { letter, name, size, note, count: 0, key }; r.count += n; parts.set(key, r); return key; };
  // ---------- the parts' letters: posts A, diagonals X, long rails C, side bars D, the low back bar E, floor bars G, the hanging rail H; those of a
  // letter with several lengths, or cut at other angles, are numbered, the longest first
  const base = (b) => (b.part === 'post' ? 'A' : b.part === 'rail' ? 'H' : b.part === 'cross' ? 'X' : b.name === 'low back bar' ? 'E' : b.name.endsWith('floor bar') ? 'G' : b.part === 'long' ? 'C' : 'D');
  const legs = weld && L.floor, sig = (b) => (b.weld ? `${b.cuts.map(c => c.how + c.deg).sort().join()}${Math.sign(b.k[0] * b.k[1])}` : ''), alike = (q, b) => Math.abs(q.len - b.len) < 5e-5 && q.sig === sig(b);
  const names = { A: legs ? 'Leg' : 'Post', X: 'Diagonal', C: 'Long rail', D: 'Side bar', E: 'Low back bar', G: 'Floor bar', H: 'Hanging rail' }, lens = {};
  for (const b of L.bars) { const q = lens[base(b)] = lens[base(b)] || []; if (!q.some(v => alike(v, b))) q.push({ len: b.len, sig: sig(b) }); }
  for (const q of Object.values(lens)) q.sort((x, y) => y.len - x.len);
  const letterOf = (b) => { const q = lens[base(b)]; return base(b) + (q.length > 1 ? q.findIndex(v => alike(v, b)) + 1 : ''); };
  const all = (x) => { const q = lens[x]; return !q ? '' : q.length > 1 ? andList(q.map((_, i) => x + (i + 1))) : x; };
  const secSaid = (sec) => (rd ? `Ø ${mmd(sec.a)} mm` : `${mmd(sec.a)} × ${mmd(sec.b)} mm`), tubeSaid = slot ? 'slotted profile' : `${secSaid(st.post)}${st.post.wall ? `, ${mmd(st.post.wall)} mm wall` : ''}`;
  // ---------- how the boards are held: screws up through the rails, brackets bolted to them, or flanges on the posts' ends
  const thru = slot ? link.thick : L.flat ? link.flange[3] : st.rail.b, S1 = tubeScrew(thru, t), access = !S1, S = S1 || SCREW_FIT, clear = clearHole(S), wide = Math.round((S.head + 0.001) * 1000) / 1000;
  const bite = access ? S.len - (st.rail.wall || 0) : S.len - thru, pilot = { dia: pilotBit(S, mat), depth: Math.round(bite * 1000) / 1000 };
  const along = (len) => (slot ? screwSpots(len, 0.5, 0.12) : screwSpots(len, 0.4, 0.1));
  // ---------- the steps first, so each piece knows the one it goes on in
  const nameAt = (b) => (b.key === 'top' ? 'B' : 'S'), tops = L.boards.filter(b => b.key === 'top').length, shelves = L.boards.length - tops, boardsSaid = [tops && 'the top B', shelves && `the shel${shelves > 1 ? 'ves' : 'f'} S`].filter(Boolean).join(' and ');
  const jointAt = new Map(), order1 = ['through', 'corner', 'elbow', 'tee', '3A-6W', '3A-5W', '3A-4W', '3A-3W', '2A-4W', '2A-3W', '2A-2W'];
  if (!slot) [...new Set(L.nodes.map(n => n.how))].sort((a, b) => order1.indexOf(a) - order1.indexOf(b)).forEach((how, i, q) => jointAt.set(how, q.length > 1 ? `K${i + 1}` : 'K'));
  const Ks = [...jointAt.values()].length > 1 ? (jointAt.size === 2 ? 'K1 and K2' : `K1 to K${jointAt.size}`) : 'K';
  const area = L.bars.reduce((sum, b) => sum + b.len * (rd ? Math.PI * b.sec.a : 2 * (b.sec.a + b.sec.b)), 0), enamel = painted ? frameEnamel(tone, area) : null;
  const coat = painted ? `Wipe ${rd || weld ? 'the frame' : 'the tubes'} clean of grease, rub ${rd || weld ? 'it' : 'them'} down with fine sandpaper so the enamel grips, and give ${rd || weld ? 'it' : 'them'} two coats of the enamel${enamel.recoat ? `, ${enamel.recoat} hours apart` : ', as far apart as its tin says'}.${sq ? ' Keep it out of the ends: the connectors push in there.' : ''} Let it dry.` : weld ? 'Rub the frame down, wipe it clean of grease, and give it a clear varnish for metal, as its tin says: bare steel rusts, even indoors.' : '';
  const railsN = L.boards.length ? along(L.boards[0].x1 - L.boards[0].x0).length : 0, screwLet = 'W', nTubes = L.bars.length;
  const byCut = sharedBy(W.stacks, 'cut'), byDrill = sharedBy(W.stacks, 'drill'), byBuild = sharedBy(W.stacks, 'assemble');
  const sloped = L.bars.some(b => b.weld && b.cuts.some(c => c.how === 'slant' || c.how === 'mitre')), coped = L.bars.some(b => b.weld && b.cuts.some(c => c.how === 'cope'));
  const cutStep = weld ? { text: `${byCut ? `Have ${byCut.who === 'shop' ? 'the shops' : 'a maker'} cut the tubes and the boards as the Parts list says: ` : 'Cut the tubes and the boards as the Parts list says: '}${plural(nTubes, 'tube')}${L.boards.length ? ` and ${plural(L.boards.length, 'board')}` : ''}. Use a chop saw or a band saw for metal${sloped ? ', with its fence or its blade turned to the angle: the angles are off a square cut, as a saw’s scale has them, and the lengths are along the tube’s longest side. When both ends slope, keep the same side of the tube up for both cuts' : ''}.${coped ? ' Where a round tube meets another, hollow its end to sit round it, with a hole saw of the tube’s own size or a round file: its length is to the tip of the hollow.' : ''} Tubes with the same letter must be the same length to half a millimetre, or the frame twists. File the burrs off.`, all: true, boards: true }
    : { text: `${byCut ? `Have ${byCut.who === 'shop' ? 'the shops' : 'a maker'} cut the tubes and the boards to the sizes in the Parts list: ` : 'Cut the tubes and the boards to the sizes in the Parts list, or have them cut where you buy them: '}${plural(nTubes, 'tube')}${L.boards.length ? ` and ${plural(L.boards.length, 'board')}` : ''}. Saw each tube square, with a hacksaw or a chop saw for metal, and file the burrs off, inside and out. Tubes with the same letter must be the same length to half a millimetre, or the frame twists.`, all: true, boards: true };
  const drillText = slot ? `Drill the pilot holes in the undersides of the boards: ${mmd(pilot.dia)} mm, ${uMm(pilot.depth)} deep, as each drawing gives. The profile needs no holes: its brackets bolt into its slots.`
    : weld && !L.boards.length ? ''
    : L.flat ? `Drill the pilot holes in the underside of the top: ${mmd(pilot.dia)} mm, ${uMm(pilot.depth)} deep, where its drawing gives. The tubes need no holes.`
    : `${weld ? 'Before anything is welded, drill' : 'Drill'} the rails that hold the boards (${all('C')}), each as its drawing shows: ${access ? `a ${mmd(clear.dia)} mm hole through the upper wall for the screw, and under it ${/^(8|11|18)/.test(mmd(wide)) ? 'an' : 'a'} ${mmd(wide)} mm hole through the lower wall for its head and the screwdriver` : `${mmd(clear.dia)} mm holes right through, top to bottom`}, with a bit for metal. Punch each mark first so the bit doesn’t wander. Then the pilot holes in the undersides of the boards: ${mmd(pilot.dia)} mm, ${uMm(pilot.depth)} deep.`;
  const drillStep = { text: `${byDrill ? 'Have a maker drill the parts, from their drawings. ' : ''}${L.boards.length ? drillText : 'Nothing to drill.'}`, all: true, boards: true };
  const lead = byBuild ? 'Have a maker put it together: these steps are theirs. ' : '', sides = [all('D') && `the side bars ${all('D')}`, all('G') && `the floor bars ${all('G')}`].filter(Boolean), side = sides.join(' and ');
  const diag = all('X') && `the diagonal${L.bars.filter(b => b.part === 'cross').length > 1 ? 's' : ''} ${all('X')}`, longs = [all('C') && `the long rails ${all('C')}`, all('E') && 'the low back bar E', all('H') && 'the hanging rail H', diag].filter(Boolean), square = 'Check it’s square: its two diagonals are the same.';
  const legsSaid = `the ${legs ? 'legs' : 'posts'} ${all('A')}`;
  const endStep = { at: 'ends', text: lead + (weld ? `Lay the two end frames out flat, on steel or on anything that won’t burn: ${andList([legsSaid, ...sides])}, as in the picture${f.legs === 'x' ? '. On each, the long leg goes down first and the two halves against it, in one line' : L.mitre ? '. The corners are cut at 45°, so their long sides go outwards' : ''}. Clamp each one and check it: ${L.deg ? 'the angles against the drawings, and both sides the same height' : 'its two diagonals are the same'}. Then tack every joint, a spot of weld on each side, and lay the second end frame out on top of the first, so they match.`
    : sq ? `Put the two end frames together flat on the floor. Lay the posts ${all('A')} and ${side} out as in the picture, turn each connector ${Ks} so its free plug faces the other end frame, and tap everything home with a rubber mallet until each tube meets its cube. They hold by force and don’t come out again, so check the way each one faces before you hit it.`
    : rd ? `Put the two end frames together flat on the floor. Slide the fittings ${Ks} onto the posts ${all('A')}, set each at its height from the post’s foot (the picture shows the order), push ${side} into their sockets and tighten the grub screws with the hex key, just enough to hold.`
      : `Put the two end frames together flat on the floor: ${side} between the posts ${all('A')}, tall side up and flush outside, with a bracket N in the corner under each end${f.type === 'ends' ? ' (over it at the floor)' : ''}. Roll a slot nut into each slot, and bolt the bracket to the post and to the bar with an M4 screw each. Leave them a little loose.`) };
  const longStep = weld ? { at: 'long', text: `Stand the end frames up and join them with ${andList(longs)}, flush with the outside, as in the picture. Clamp, check, and tack each end on two sides. ${square}${diag ? ' The diagonals go in last, once it is square: they hold it there.' : ''}` }
    : { at: 'long', text: `Stand the end frames up and join them with ${andList(longs)}${sq ? `: push all of them into one end frame first, then lower the other onto them and tap it home, a little at each corner in turn` : rd ? `, each into its socket${f.rail ? '; the tees on the side bars hold the hanging rail' : ''}` : `, tall side up, with a bracket N under each end, and bolt them as before${f.rail ? '. The hanging rail goes in the middle of the side bars, a bracket under each end' : ''}`}. ${square}${sq ? '' : rd ? ' Then tighten every grub screw to 39 Nm, the maker’s figure: hard, with a long key.' : ' Then tighten every screw.'}` };
  // the safety gear is HSE's list (docs/CATALOG.md, "Welded frames"); a maker has their own
  // before the first spot of weld, not only the last: a tack burns eyes and gives off fumes like any other
  const readyStep = { at: 'ready', all: true, boards: false, text: 'Get ready to weld. It takes training: without it, take the cut tubes and the drawings to a welder, for this step to the last weld. If you do it, wear a welding helmet, gloves, clothes that cover your skin and an FFP3 mask, for the first spot of weld as for the last. Work outdoors or with the fumes drawn off, and screen it from anyone else’s eyes. Keep anything that burns away: the boards stay out of the room.' };
  const weldSteps = !weld ? [] : [{ at: 'weld', all: true, boards: false, text: `Weld all round every joint, a short run at a time, going from one corner to the one across from it so the heat doesn’t pull it out of true. Check it again as you go.${L.tight ? ' Where two bars meet at a sharp angle the torch hardly gets into the narrow side: the other three sides have to hold it, so make those good.' : ''}` },
    { at: 'grind', all: true, boards: false, text: `Let it cool, then chip and brush the welds clean. Grind flat the ones the boards lie on${L.floor ? ' and the ones that touch the floor' : ''}, no more than that: the metal you grind away was holding it. Wear goggles.` }];
  const flangeStep = L.flat ? [{ at: 'flange', text: 'Slide a flange J onto the top of each post, its face level with the post’s end, and tighten it. The four faces must lie flat together: lay a straight board across them to see.' }] : [];
  const openTop = f.top !== 'board' && !(f.type === 'ends');
  const footStep = { at: 'feet', text: weld ? `Push a plastic ${rd ? 'plug' : 'end cap'} P into each open end: ${andList([L.floor && !L.mitre && 'the floor bars’', !L.floor && 'the feet of the posts', f.type === 'ends' && !L.mitre && 'the top side bars’', openTop && 'the tops of the posts'].filter(Boolean))}.` : rd ? `Push a plastic plug P into each open end of the posts${f.top === 'board' && !L.flat ? ', top and bottom' : ''}.` : `Push a plastic end cap P into the foot of each post${slot ? ' (made for the profile)' : ''}, so it doesn’t mark the floor.` };
  const feet = weld ? (L.mitre ? 0 : 4 + (f.type === 'ends' || openTop ? 4 : 0)) : rd ? (f.type === 'ends' ? (f.top === 'board' && !L.flat ? 4 : 0) : (f.top === 'board' && !L.flat ? 8 : 4)) : f.type === 'ends' && sq ? 0 : 4;
  const onStep = L.boards.length ? [{ at: 'boards', text: slot ? `Bolt the brackets N that hold the boards inside the front and back rails, level with their tops: ${plural(railsN, 'bracket')} a rail. Lay ${boardsSaid} on the rails${shelves ? ' (a shelf goes in tilted, from the front)' : ''} and screw up through each bracket: one screw ${screwLet} each.`
    : L.flat ? `Lay the top B on the flanges, the same overhang all round, and screw up through each flange: 4 screws ${screwLet} each.`
      : `Lay ${boardsSaid} on the rails${shelves ? ' (a shelf goes in tilted, from the front)' : ''} and screw up through the rails from below: ${plural(railsN, 'screw')} ${screwLet} a rail${access ? ', each up through the wide hole' : ''}.` }] : [];
  const wallText = !wallFix ? [] : strap ? [{ at: 'wall', text: 'Fix it to the wall, so it can’t tip over: put an anti-tip strap round the top back rail and screw its other end to the wall, into a plug made for your wall.' }]
    : [{ at: 'wall', text: `Fix it to the wall, so it can’t tip over: screw the ${wallKits === 1 ? 'two' : 'four'} anti-tip brackets Y onto the top B at the back, ${wallKits === 1 ? `${uLen(0.05, 'in')} in from each side` : `one ${uLen(0.05, 'in')} in from each side and the others evenly between`}, each with two of the kit’s short screws (4 × 16 mm), its upright leg against the wall. Mark the wall through each bracket’s slot, drill there with an ${mm(0.008)} mm masonry bit, ${uLen(0.07, 'cut')} deep, tap in the kit’s plugs, and screw the brackets to the wall with the kit’s long screws and their washers. On plasterboard, use fixings made for it instead of the kit’s plugs.` }];
  // the guide's order: its work's (W.order), with the frame where the piece is put together. Its boards are finished off it, whether
  // that was asked for before or after it's put together, and go on last
  const orderAt = []; let orderN = 0;
  const said = (i) => { const x = stackSaid(W.stacks, i, ['carcass'], byKey); return !x || x.includes(ROLE_SAID.carcass) ? 'the boards' : x; };
  const steps = [...W.order.flatMap(e => {
    const out = e.kind === 'cut' ? [cutStep] : e.kind === 'drill' ? [drillStep] : e.kind === 'assemble' ? [...(painted && sq ? [{ text: coat, all: true, boards: true }] : []), ...(weld && !byBuild ? [readyStep] : []), endStep, longStep, ...weldSteps, ...(weld ? [{ text: coat, at: 'coat' }] : []), ...flangeStep, ...(feet ? [footStep] : []), ...(painted && rd && !weld ? [{ text: coat, at: 'coat' }] : [])]
      : L.boards.length ? runSteps({ ...e, at: e.at === 'built' ? 'flat' : e.at }, { mat, drawers: 0, leaves: 0, leafW: 'door', knobs: false, handles: false, it: said(e.stack), fill: false, glued: false }) : [];
    orderAt.push(out.length ? orderN + 1 : null); orderN += out.length;
    return out;
  }), ...(W.generic && L.boards.length ? [{ text: 'Sand the boards, and paint or oil them, before they go on.', all: true, boards: true }] : []), ...onStep, ...wallText];
  const at = (x) => { const i = steps.findIndex(q => q.at === x); return i < 0 ? steps.length : i + 1; }, SE = at('ends'), SL = at('long'), SB = at('boards'), SF = at('feet'), SW = at('wall');
  // ---------- the pieces: everything goes apart from the middle of the floor outwards, so tubes and corners part evenly
  const slopes = (b) => b.weld && b.cuts.some(c => c.how !== 'square');
  const apart = (x, y, z, up = 0) => new THREE.Vector3(x * 0.45, y * 0.35 + up, z * 0.6);
  const piece = (q) => { pieces.push(q); return q; };
  for (const b of L.bars) {
    const letter = letterOf(b), long = b.part !== 'post', sec = b.sec, name = names[letter[0]];
    const pc = piece({ letter, name, geo: () => (weld ? weldGeo(b, rd) : tubeGeo(b, f.tube)), mat: new THREE.Matrix4().makeTranslation(...b.c), move: apart(...b.c), step: b.part === 'post' || b.part === 'side' ? SE : SL, key: `tube:${b.key}`, group: `tube:${b.key}`, role: 'tube', tint: metal, tube: true,
      frame: { thin: 'y', len: Math.round(b.len * 1e4) / 1e4, wid: long && !slopes(b) ? sec.a : sec.b, t: long && !slopes(b) ? sec.b : sec.a, ...(slopes(b) ? { ends: endsOf(b) } : {}), c: b.c, s: b.s, faces: long && !slopes(b) ? ['underside', 'top'] : ['one face', 'the other face'], edges: [b.part === 'long' || b.part === 'rail' ? 'left' : b.part === 'post' ? 'bottom' : 'back', long ? 'front' : 'front'] }, holes: [], marks: [], cut: [] });
    pc.row = row(letter, name, `${uLen(b.len, 'cut')} long`, `${secSaid(sec)} ${TUBES[f.tube].name}${b.turn && !slot && b.part !== 'cross' ? ', tall side up' : ''}${slopes(b) ? `. ${cutSaid(b)}` : ''}`);
    byKey.set(pc.key, pc);
  }
  const inn = (v) => (v < 0 ? 1 : -1);
  if (!slot) for (const n of L.nodes) {
    const letter = jointAt.get(n.how);
    piece({ letter, geo: () => jointGeo(n, st, f.tube), mat: new THREE.Matrix4().makeTranslation(...n.at), move: apart(...n.at), step: SE, role: 'joint', tint: rd ? metal : tone === 'grey' ? FRAME_HEX.grey : FRAME_HEX.black });
    row(letter, JOINT_NAMES[n.how], rd ? `Type ${n.ref}` : `STC.${F.mm}-${n.how}`, 'bought');
  }
  // the brackets on slotted profile: under each bar's end on its post (over it at the floor), and inside the rails under the boards
  let brackets = 0, onBoard = 0;
  const bracket = (at1, a, b, step, mv) => { piece({ letter: 'N', geo: () => angleGeo(link, a, b), mat: new THREE.Matrix4().makeTranslation(...at1), move: mv, step, role: 'bracket' }); row('N', 'Angle bracket', '18 × 18 × 18 mm', 'bought'); brackets++; };
  if (slot) for (const b of L.bars) if (b.part !== 'post') {
    const i = 'xyz'.indexOf(b.axis), floor = b.level === 'f', y = b.c[1] + (floor ? 1 : -1) * b.s[1] / 2, onPost = b.part !== 'rail';
    for (const e of [-1, 1]) { const q = b.c.slice(); q[1] = y; q[i] += e * b.len / 2; const a = [0, 0, 0]; a[i] = -e; bracket(q, a, [0, floor ? 1 : -1, 0], onPost && b.part === 'side' ? SE : SL, apart(q[0], q[1], q[2], floor ? 0.04 : -0.05)); }
  }
  // flanges on the posts' ends
  if (L.flat) for (const x of [-L.cx, L.cx]) for (const z of [-L.cz, L.cz]) {
    const [fd, fh, , ft] = link.flange, y = h - t;
    piece({ letter: 'J', geo: () => mergedMeshes([[new THREE.CylinderGeometry(fd / 2, fd / 2, ft, 32), -ft / 2], [new THREE.CylinderGeometry(link.tube[0] / 2 + 0.005, link.tube[0] / 2 + 0.005, fh - ft, 28), -ft - (fh - ft) / 2]].map(([g, y1]) => ({ geo: g.translate(0, y1, 0), m: new THREE.Matrix4() }))),
      mat: new THREE.Matrix4().makeTranslation(x, y, z), move: apart(x, y, z, k * 0.06), step: at('flange'), role: 'joint', tint: metal });
    row('J', JOINT_NAMES.flange, `Type ${link.refs.flange}`, 'bought');
  }
  if (feet) row('P', rd ? 'Plastic plug' : 'Plastic end cap', rd && !weld ? `Type 77-${F.mm > 30 ? 7 : 6}` : secSaid(st.post), 'bought', feet);
  // ---------- the boards, each on the rails, and what holds it
  let screws = 0;
  const drive = (x, y, z, pc, all1) => { screws++; piece({ letter: screwLet, geo: () => screwGeo(S.len, S.head, S.shaft), mat: screwMat(x, y, z, [0, 1, 0]), move: new THREE.Vector3(0, -k * 0.12, 0), all: all1, from: all1, step: SB, group: pc.key, screw: true, role: 'screw' }); };
  for (const b of L.boards) {
    const sx = b.x1 - b.x0, sz = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, cy = b.y - t / 2, letter = nameAt(b), cut = [], up = apart(cx, cy, cz, k * 0.1);
    const pc = piece({ letter, name: b.name, geo: () => (cut.length ? holedBox(sx, t, sz, { x: cx, y: cy, z: cz }, cut.map(q => q.at)) : new THREE.BoxGeometry(sx, t, sz)), mat: new THREE.Matrix4().makeTranslation(cx, cy, cz), move: up, step: SB, key: b.key, group: b.key, role: 'carcass',
      frame: boardFrame(sx, t, sz, cx, cy, cz), holes: [], marks: [], cut });
    const [a1, b1] = [sx, sz].sort((p1, q) => q - p1);
    pc.row = row(letter, b.name, `${uLen(a1, 'cut')} × ${uLen(b1, 'cut')}`, `${mm(t)} mm board`);
    byKey.set(b.key, pc); every.push({ letter, a: a1, b: b1, t, key: b.key, i: every.length });
    const pilotAt = (x, z) => pc.holes.push({ ...toPart(pc.frame, x, cy - t / 2 - 1e-4, z), dia: pilot.dia, depth: pilot.depth, kind: 'fit', screw: screwLet, label: `For a screw ${screwLet}, up from the frame` });
    if (b.held === 'flanges') {
      for (const x of [-L.cx, L.cx]) for (const z of [-L.cz, L.cz]) for (let q = 0; q < link.flangeHoles; q++) {
        const g = Math.PI / 4 + q * 2 * Math.PI / link.flangeHoles, X = x + Math.cos(g) * link.flange[2] / 2, Z = z + Math.sin(g) * link.flange[2] / 2; pilotAt(X, Z); drive(X, cy - t / 2 - link.flange[3], Z, pc, up); }
      continue;
    }
    for (const which of ['front', 'back']) {
      const bar = byKey.get(`tube:${which}:${b.level}`), rail = L.bars.find(q => q.key === `${which}:${b.level}`), zr = rail.c[2];
      for (const u of along(sx)) {
        const X = b.x0 + u, under = cy - t / 2;
        if (slot) {
          // the bracket inside the rail, one leg down its face, the other under the board
          const zi = zr + inn(zr) * st.rail.a / 2, Z = zi + inn(zr) * link.legs[0] / 2; onBoard++;
          bracket([X, under, zi], [0, 0, inn(zr)], [0, -1, 0], SB, apart(X, under, zi, k * 0.03)); pilotAt(X, Z); drive(X, under - link.thick, Z, pc, up);
        } else {
          const U = X - (rail.c[0] - rail.len / 2); pilotAt(X, zr);
          bar.holes.push({ u: Math.round(U * 1e4) / 1e4, v: st.rail.a / 2, face: access ? 'top' : 'underside', dia: clear.dia, depth: access ? st.rail.wall : null, kind: 'clear', screw: screwLet, label: access ? `For a screw ${screwLet}, through the upper wall only` : `For a screw ${screwLet}, right through` });
          if (access) bar.holes.push({ u: Math.round(U * 1e4) / 1e4, v: st.rail.a / 2, face: 'underside', dia: wide, depth: st.rail.wall, kind: 'clear', screw: screwLet, label: 'For the screw’s head, through the lower wall only' });
          drive(X, access ? under - st.rail.wall : under - st.rail.b, zr, pc, up);
        }
      }
    }
  }
  if (screws) row(screwLet, 'Wood screws', S.name, 'bought', screws);
  const top = byKey.get('top'), nY = wallFix && !strap ? 2 * wallKits : 0;
  for (let i = 0; i < nY; i++) {
    const x = -(w / 2 - 0.05) + (w - 0.1) * i / (nY - 1);
    piece({ letter: 'Y', geo: wallBracketGeo, mat: new THREE.Matrix4().makeTranslation(x, h, -d / 2), move: new THREE.Vector3(0, k * 0.2, -k * 0.15), step: SW, role: 'bracket' });
    for (const dx of [-0.006, 0.006]) top.marks.push({ ...toPart(top.frame, x + dx, h, -d / 2 + 0.025), label: 'An anti-tip bracket’s screw (4 × 16 mm, from the kit)' });
    row('Y', 'Anti-tip brackets, TOX Kipp-Stopp', 'from the kit', 'bought');
  }
  const partChecks = mineHoles(make, byKey, pieces);
  // ---------- what to cut from what
  const mb = main ? main.board : { len: 2.44, wid: 1.22 }, sheets = every.length ? sheetPlan(every, mb.len, mb.wid, 0.004, keepGrain(mb)) : [];
  const groups = [...new Map(L.bars.map(b => [b.sec === st.post || b.sec.part === st.post.part ? 'post' : 'rail', null])).keys()].map(which => {
    const sec = which === 'post' ? st.post : st.rail, bars = L.bars.filter(b => (b.sec === st.post || b.sec.part === st.post.part ? 'post' : 'rail') === which), run = bars.reduce((q, b) => q + b.len, 0);
    const list = sec.part ? stripPlan(bars.map(b => ({ letter: letterOf(b), len: b.len })), sec.part.len) : null;
    return { sec, run, bars, name: sec.part ? `${sec.part.maker} ${sec.part.ref}` : `${tubeSaid} ${{ round: 'round', rect: 'rectangular' }[f.tube] || 'square'} steel tube`, len: sec.part ? sec.part.len : null, list };
  });
  const partLine = (part, icon, amount, { ref = part.ref } = {}) => [[`${part.maker} ${ref}, ${part.name.charAt(0).toLowerCase() + part.name.slice(1)}`, '', icon], amount, { url: part.url, amazon: false, maker: part.maker, group: 'Frame' }];
  const count = (key, val) => { const q = new Map(); for (const n of L.nodes) q.set(n[key], (q.get(n[key]) || 0) + 1); return [...q]; };
  const nut = hwParts('connector').find(q => q.type === 'nut'), bolts = 2 * brackets - onBoard;
  const stackArea = W.stacks.map((_, i) => every.reduce((sum, b) => sum + (stackFor(W.stacks, { key: b.key, role: 'carcass' }) === i ? finishFaces({ ...b, role: 'carcass' }) : 0), 0)), farea = stackArea.reduce((a, b) => a + b, 0);
  const filmParts = W.stacks.map((_, i) => every.filter(b => stackFor(W.stacks, { key: b.key, role: 'carcass' }) === i).flatMap(b => filmFaces({ ...b, role: 'carcass' })));
  const supplies = [
    ...groups.map(g => (g.sec.part ? partLine(g.sec.part, 'ruler', `${plural(g.list.length, 'length')} of ${uRun(g.len)}`)
      : [[`${{ round: 'Round', rect: 'Rectangular' }[f.tube] || 'Square'} steel tube, ${rd ? `${mmd(g.sec.a)} mm outside` : secSaid(g.sec)}, ${mmd(g.sec.wall)} mm wall${weld ? ', S235, black: not galvanised, whose zinc fumes when it’s welded' : rd ? ', galvanised (EN 10255)' : ''}`, null, 'ruler'], `${uRun(Math.ceil(g.run * 10) / 10)} in all, cut to the lengths in Parts`, { url: null, amazon: false, group: 'Frame' }])),
    ...(sq ? count('how').map(([how, n]) => partLine(link, 'package', String(n), { ref: `STC.${F.mm}-${how}-R, article ${link.refs[how][tone === 'grey' ? 'grey' : 'black']}` })) : []),
    ...(rd && !weld ? [...count('ref'), ...(L.flat ? [[link.refs.flange, 4]] : [])].map(([ref, n]) => partLine(link, 'package', String(n), { ref: `type ${ref}` })) : []),
    ...(slot ? [partLine(link, 'package', String(brackets)), partLine(nut, 'bolt', `${bolts}, sold in packs of ${nut.pack}`),
      [['M4 socket screws, 8 mm long', null, 'bolt'], String(bolts), { url: null, amazon: false, group: 'Frame' }]] : []),
    ...(weld && !byBuild ? [[['Welding wire or rods for mild steel, to suit the welder', null, 'package'], 'a small pack', { url: null, amazon: false, group: 'Frame' }]] : []),
    ...(weld && !painted ? [[['Clear varnish for metal', null, 'paintbrush'], `for ${uArea(area)}`, { url: null, amazon: false, group: 'Frame' }]] : []),
    ...(feet ? [rd && !weld ? [[`Kee Safety type 77-${F.mm > 30 ? 7 : 6}, plastic plugs for the tube’s ends`, '', 'circle-dot'], String(feet), { url: link.url, amazon: false, maker: link.maker, group: 'Frame' }]
      : [[`Plastic ${rd ? 'plugs' : 'end caps'} for ${secSaid(st.post)} ${slot ? 'slotted profile' : 'tube'}`, null, 'circle-dot'], String(feet), { url: null, amazon: false, group: 'Frame' }]] : []),
    ...(enamel ? [enamel.line] : []),
    ...(screws ? [[SUPPLIES[S.key], `${screws}, for the boards`]] : []),
    ...(strap ? [[['An anti-tip strap, with its plug and screw', null, 'package'], '1']] : wallFix ? [[SUPPLIES.antitip, wallKits === 1 ? '1 kit, 2 brackets' : '2 kits, 4 brackets']] : []),
    ...(!every.length ? [] : W.generic ? [[SUPPLIES.sand, 'a sheet or two'], [SUPPLIES.finish, `enough for about ${uArea(every.reduce((q, b) => q + b.a * b.b, 0) * 2)}`]]
      : workLines(W.stacks.map((q, i) => ({ layers: stackCoats(q.steps).filter(x => x.kind !== 'film' && x.kind !== 'fabric'), area: stackArea[i] })))),
    ...(every.length ? filmLines(W.stacks.map((q, i) => ({ steps: q.steps, parts: filmParts[i], sheets: [] }))) : []),
  ];
  const bits = [...new Set(pieces.flatMap(q => (q.holes || []).filter(o => o.kind !== 'mine').map(o => o.dia)))].sort((a, b) => a - b), metalBits = [...new Set(pieces.filter(q => q.tube).flatMap(q => q.holes.map(o => o.dia)))].sort((a, b) => a - b), woodBits = [...new Set(pieces.filter(q => !q.tube).flatMap(q => (q.holes || []).filter(o => o.kind !== 'mine').map(o => o.dia)))].sort((a, b) => a - b);
  const yours = W.stacks.flatMap(q => q.steps).filter(x => !(x.by && x.by.who === 'maker')), rolls = yours.some(l => ['primer', 'paint', 'varnish'].includes(l.kind));
  const tools = [TOOLS.tape, TOOLS.pencil, TOOLS.square, ...(every.length && !byCut ? [TOOLS.saw] : []), ...(byCut ? [] : [weld ? [`A chop saw or a band saw for metal${sloped ? ', that turns to 45°' : ''}`, null, 'slice'] : ['A hacksaw, or a chop saw with a blade for metal', null, 'slice'], ['A metal file', null, 'slice']]),
    ...(bits.length ? [TOOLS.drill] : []), ...(metalBits.length ? [[`${metalBits.length > 1 ? 'Drill bits' : 'A drill bit'} for metal, ${andList(metalBits.map(mmd))} mm, and a centre punch`, null, 'drill']] : []), ...(woodBits.length ? [[`${woodBits.length > 1 ? 'Wood drill bits' : 'A wood drill bit'} of ${andList(woodBits.map(mmd))} mm`, null, 'drill']] : []),
    ...(weld ? (byBuild ? [] : [['A welder, and clamps that take the heat', null, 'toolbox'], ['A welding helmet, gloves, goggles and an FFP3 mask', null, 'toolbox'], ['An angle grinder with a flap disc, and a wire brush', null, 'toolbox']])
      : [sq ? ['A rubber mallet', null, 'hammer'] : rd ? ['A long 6 mm hex key, or a socket wrench with one', null, 'toolbox'] : ['A 3 mm hex key, for the M4 screws', null, 'toolbox']]),
    ...(yours.length || W.generic ? [TOOLS.sander] : []), ...(rolls ? [TOOLS.roller] : []), ...(painted || weld || rolls || W.generic ? [TOOLS.brush] : []), ...(nY ? [TOOLS.masonry] : [])];
  const partList = pieces.filter(q => q.key).map(q => ({ key: q.key, letter: q.letter, name: q.name, row: q.row, thin: false, ...(q.tube ? { tube: f.tube, ...(weld ? { weld: true } : {}) } : {}),
    frame: { ...(q.frame.ends ? { ends: q.frame.ends } : {}), len: q.frame.len, wid: q.frame.wid, t: q.frame.t, faces: q.frame.faces, edges: q.frame.edges },
    holes: q.holes.map(({ u, v, dia, depth, face, kind, label, id, screw }) => ({ u, v, dia, depth, face, kind, label, ...(id ? { id } : {}), ...(screw ? { screw } : {}) })).sort((a, b) => a.v - b.v || a.u - b.u), marks: q.marks.slice().sort((a, b) => a.v - b.v || a.u - b.u) }));
  const roles = every.length ? ['carcass'] : [];
  return {
    title: p.name, sub: `${uDims(w, d, h)}, ${frameSaid(F)}${every.length ? ` and ${mm(t)} mm boards` : ''}`, dims: uDims(w, d, h),
    source: () => tubeFrameKit(p, choose), choose, runners: null, hinges: null, ledTone: null, finish: p.color || null, moves: [], design: s, t, partList, partHoles: make.parts || {}, partChecks, tubes: { kind: f.tube, F },
    finishing: { layers: fin, area: farea, rows: fin ? fin.layers.map(l => finishRow(l, farea, mat)) : [], notes: finishNotes(fin, mat), material: mat, look: finishLook(fin), preset: finishPresetOf(fin), when: fin && fin.when === 'before' ? 'before' : 'after' },
    work: every.length ? { stacks: W.stacks, legacy: W.legacy, order: W.order, orderAt, stop: W.stop, areas: stackArea, material: mat, targets: ['all'], roles,
      ends: W.stacks.map((q, i) => { const end = stackState({ kit: true, soft: false, material: mat }, q.steps); return end.look ? end : { ...end, look: kitLook(W.stacks, i, mat) }; }) } : null,
    boards: every.length ? { main, back: null, labels: { main: tops && shelves ? 'Top and shelves' : tops ? 'Top' : 'Shelves' } } : null,
    view: new THREE.Vector3(1.1, 0.75, 1.6), pieces, parts: [...parts.values()].sort((a, b) => a.letter.localeCompare(b.letter)), steps,
    stock: { kind: 'sheets', main: mb, back: mb, list: sheets, thin: [], tubes: groups.filter(g => g.list).map(g => ({ name: g.name, len: g.len, list: g.list })),
      text: [groups.map(g => (g.list ? `${plural(g.list.length, 'length')} of ${uRun(g.len)} of ${g.sec.part.maker} ${g.sec.part.ref}` : `${uRun(Math.ceil(g.run * 10) / 10)} of ${g.name}`)).join(', '), sheets.length && `${plural(sheets.length, 'sheet')} of ${main ? main.name : 'board'}`].filter(Boolean).join(' and ') + (sheets.length ? ' · 4 mm lost a cut in the board' : '') },
    supplies, tools, cost: sheets.length && main && main.price !== null ? [{ text: `${plural(sheets.length, 'sheet')} of ${main.name}`, amount: sheets.length * main.price, url: main.url, ref: main.ref }] : [],
    unpriced: [...(main && every.length && main.price === null ? [`${main.name} (${main.shop}, no price)`] : []), `the tube, ${weld ? 'the welding' : 'the connectors'}, the fixings and the finish (${weld ? 'a welder and the shops give' : 'their shops show'} the prices)`],
  };
}
/* What a frame carries with useKey on each board, for the Load look: each board front to back between its rails, each pair of rails end
   to end, and a push-in connector's arm; a clamp's or a bracket's own limit is said when its maker gives one, else that it doesn't. */
function frameLoads(kit, key) {
  const { F } = kit.tubes, s = kit.design, use = LOAD_USES[key], lines = [], of = {}, bend = {}, sagT = (m) => (m < 0.0008 ? 'hardly at all' : uSag(m));
  const add = (letter, name, keys, verdict, text) => { const same = lines.find(x => x.letter === letter && x.text === text); if (same) { same.count++; same.keys.push(...keys); } else lines.push({ letter, name, count: 1, keys: keys.slice(), verdict, text }); };
  for (const x of frameHolds(s.frame, F.L, designCtx(s), use.perM)) {
    const b = x.board, pc = kit.partList.find(q => q.key === b.key), rails = ['front', 'back'].map(k => `tube:${k}:${b.level}`);
    of[b.key] = x.flatVerdict; bend[b.key] = x.flat.later;
    add(pc.letter, pc.name, [b.key], x.flatVerdict, `Bends ${sagT(x.flat.now)} the day it’s loaded, ${sagT(x.flat.later)} months on, between ${b.held === 'flanges' ? 'the flanges' : 'its rails'}.`);
    if (!x.rail) continue;
    const v = worseOf(x.rail.verdict, x.arm || 'ok'), letter = kit.partList.find(q => q.key === rails[0]).letter;
    for (const k of rails) of[k] = v;
    add(letter, 'Pair of long rails', rails, v, `Bend ${sagT(x.rail.sag)} over ${uLen(x.long, 'cut')} with about ${Math.round(use.perM * (b.x1 - b.x0))} kg on the board.${x.cap ? ` About ${Math.round(x.rail.end)} kg on each corner: Kobo allows ${Math.floor(x.cap)}, a quarter of what breaks the connector.` : ''}${F.L.weld ? ' Its welds, all round and as thick as the tube’s wall, are counted too.' : ''}`);
  }
  if (F.L.weld) {
    const g = weldLegs(s.frame, F.L, designCtx(s), use.perM), posts = kit.partList.filter(q => q.key.startsWith('tube:post:'));
    for (const q of posts) of[q.key] = g.verdict;
    lines.push({ letter: posts[0].letter, name: F.L.floor ? 'Legs' : 'Posts', count: 1, keys: posts.map(q => q.key), verdict: g.verdict, text: `About ${Math.round(g.kg)} kg down the hardest worked one${F.L.deg ? `, which leans ${degSaid(F.L.deg)}` : ''}, with every board full.` });
  }
  const hang = frameHang(s.frame, F.L), hung = hang && kit.partList.find(q => q.key === `tube:${F.L.bars.find(b => b.part === 'rail').key}`);
  if (hung) { of[hung.key] = hang.verdict; add(hung.letter, hung.name, [hung.key], hang.verdict, `Bends ${sagT(hang.sag)} over ${uLen(hang.long, 'cut')} with ${Math.round(hang.perM * hang.long)} kg of clothes along it, what a bought wardrobe rail is rated for.`); }
  if (s.frame.tube === 'slotted') lines.push({ letter: 'N', name: 'Angle bracket', count: 1, keys: [], verdict: 'unknown', text: 'Its maker gives no load: don’t stand heavy things on it before you’ve tried it.' });
  if (s.frame.tube === 'round' && !F.L.weld) lines.push({ letter: 'K', name: 'Clamp fitting', count: 1, keys: [], verdict: 'ok', text: 'Its maker gives 900 kg before a fitting slips on its tube, each grub screw tightened to 39 Nm.' });
  return { lines, of, bend };
}
/* A tube's outline from its side, its ends as they're cut, for its drawing and the PDF: at most W wide and H tall, to scale, with its
   middle left out when it's too long for that. Turned so its longest side, the one its length is marked along, is at the top. parts:
   polygons, y down; top: where that side starts and ends. */
function tubeOutline(f, W, H) {
  const e = f.ends, flip = e.k[1] < e.k[0] ? -1 : 1, k = e.k.map(v => v * flip), half = f.wid / 2, ext = e.mid + (Math.abs(k[0]) + Math.abs(k[1])) * half, z = Math.min(H / f.wid, W / (4 * f.wid)), w = Math.min(W, ext * z), cutOut = ext * z > W, h = f.wid * z;
  const n = 12, side = (i) => Array.from({ length: n + 1 }, (_, j) => { const q = (1 - 2 * j / n) * half, hollow = e.cope[i] ? Math.sqrt(Math.max(0, half * half - q * q)) : 0; return [i ? w - (Math.abs(k[1]) * half - k[1] * q + hollow) * z : (Math.abs(k[0]) * half + k[0] * q + hollow) * z, (half - q) * z]; });
  const L = side(0), R = side(1), g = h * 0.28;
  const parts = cutOut ? [[...L, [w * 0.47, h], [w * 0.47 + g, h * 0.6], [w * 0.47 - g, h * 0.4], [w * 0.47, 0]], [...R, [w * 0.53, h], [w * 0.53 + g, h * 0.6], [w * 0.53 - g, h * 0.4], [w * 0.53, 0]]] : [[...L, ...R.slice().reverse()]];
  return { parts, w, h, top: [L[0][0], R[0][0]], broken: cutOut };
}
