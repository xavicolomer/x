/* =====================================================================
   A piece in the room in another colour or material, where it stands (Ask Kobo's restyle; the owner, 25 December 2026: "Can users
   change material, colors, etc?"). Someone says "paint it green", "make it black" or "in walnut film"; what that means depends on the
   piece, and is worked out here, on plain data (nothing is drawn or saved):
   - one of Kobo's generic pieces takes any colour, as its panel does, or furniture paint or a film when that's what they said;
   - a Kobo cabinet is painted, oiled, varnished, wrapped in film or left bare (its work stacks, processes.js), all of it or only its
     fronts, or cut from another board;
   - a shop's piece is the same piece in another colour its shop sells (withVariant, catalog.js) when there's one near enough
     (soldFirst), else painted or wrapped where it's hard, or re-covered in a fabric from the catalogue where it's soft.
   ===================================================================== */
/* The furniture the room draws with legs or a plinth of its own (trimM, engine.js). */
const RESTYLE_LEGS = new Set(['sofa', 'wardrobe', 'dresser', 'table', 'chair']);
const RESTYLE_WITH = ['option', 'paint', 'film', 'fabric', 'oil', 'varnish', 'board', 'none'], RESTYLE_PARTS = ['all', 'body', 'legs', 'fronts', 'top'];

/* A part's colour as the room shows it: what its work leaves (workLook), else the product's own. part: main, trim or front. */
function pieceColour(p, part = 'main') {
  const cab = isCabinet(p), look = workLook(p, { role: cab ? (part === 'front' ? 'front' : 'carcass') : part });
  if (look && look.color) return look.color;
  if (part === 'trim' && p.trim && p.trim.color) return p.trim.color;
  // legs of no colour of their own are drawn in the body's on a table, a chair and a chest, in Kobo's on the rest (trimM, engine.js)
  if (part === 'trim' && !['table', 'chair', 'dresser'].includes(p.kind)) return null;
  return HEX.test(p.color || '') ? p.color : null;
}
/* What has been done to a piece, in words ("painted in Leaf green"), or '' when it's as it came. */
function pieceWork(p) {
  if (!p.make || (!p.make.stacks && !p.make.finish)) return '';
  const cab = isCabinet(p), stacks = cab ? kitStacks(p.make).stacks : cleanStacks(p.make.stacks) || [];
  return stacks.map(st => {
    const s = stackCoats(st.steps).filter(x => x.kind !== 'sand' && x.kind !== 'primer').slice(-1)[0];
    if (!s) return '';
    const on = cab ? (st.on.includes('all') ? '' : st.on.includes('top') ? 'its top ' : st.on.some(t => t.includes(':')) ? 'one of its fronts ' : 'its fronts ') : productSlots(p).length && st.on.includes('trim') ? 'its legs or frame ' : '';
    return on + (s.kind === 'paint' ? `painted${s.paint ? ` in ${s.paint.name}` : ''}` : s.kind === 'film' ? `in ${s.film.name} film` : s.kind === 'fabric' ? `re-covered in ${s.fabric.name}` : s.kind === 'oil' ? 'oiled' : 'varnished');
  }).filter(Boolean).join(', ');
}
/* What a piece's part has on it, for another to match (restylePiece's cover): its last coat, film or fabric, else its colour and the
   variant of its product that it is. */
function pieceCover(p, part = 'main') {
  const cab = isCabinet(p), stacks = p.make ? (cab ? kitStacks(p.make).stacks : cleanStacks(p.make.stacks) || []) : [], i = stacks.length ? stackFor(stacks, { role: cab ? 'carcass' : part }) : -1;
  const s = i >= 0 ? stackCoats(stacks[i].steps).filter(x => x.kind !== 'sand' && x.kind !== 'primer').slice(-1)[0] : null, color = pieceColour(p, part);
  if (s && s.kind === 'paint') return { color: s.color, paint: s.paint || null, how: 'paint' };
  if (s && (s.kind === 'film' || s.kind === 'fabric')) return { color, [s.kind]: s[s.kind], how: s.kind };
  if (s) return { color, how: s.kind };
  return { color, ref: p.ref, variant: p.variant || (restyleProduct(p) || {}).id || null };
}
/* The colours, covers or finishes a placed piece's shop sells it in, by its shop's names ([] when it comes in one). */
const restyleProduct = (p) => (p && p.ref && allProducts().find(x => x.ref === p.ref && Array.isArray(x.variants))) || null;
const soldIn = (p) => { const q = restyleProduct(p); return q ? [...new Set(q.variants.map(v => v.pick[0]))] : []; };

/* The finish Describe it was asked for (design.mjs, "finish"), put on the piece it drew as work: paint in the nearest furniture paint, a
   wood's look in the nearest film, oil or varnish. Gives { p, said: what's on it, in words, not: what couldn't be put on, and why }. */
function designFinish(p, finish) {
  const said = [], not = [], woods = decorLists().film.filter(x => /wood/i.test(x.p.line || ''));
  // all of it first, then its fronts, then one part alone: each goes over the ones before
  const order = (f) => (f.on === 'all' ? 0 : f.on === 'fronts' ? 1 : 2);
  for (const f of [...(finish || [])].sort((a, b) => order(a) - order(b))) {
    const one = f.on !== 'all' && f.on !== 'fronts' && f.on, keys = one ? finishKeys(p, one) : null, said1 = keys && (one === 'top' ? 'its top' : finishOnSaid(p, one));
    if (keys && !keys.length) { not.push(`${f.name || f.is}: only the top, the drawers and the doors can have a colour or wood of their own for now.`.replace(/^./, c => c.toUpperCase())); continue; }
    const on = one ? `${said1} ` : f.on === 'fronts' ? 'its fronts ' : '', w = { part: one ? 'keys' : f.on === 'fronts' ? 'fronts' : 'all', ...(one ? { keys } : {}), with: f.is === 'wood' ? 'film' : f.is, hex: f.hex }, ral = ralSaid(f.name);
    // a colour goes by how it looks: by its word, "azul" was a paint called Azul grisáceo, a grey. A RAL code is that colour, and a paint
    // for wood by its whole name that paint
    if (f.is === 'paint') { const p = !ral && /\s/.test(f.name || '') ? paintNamed(f.name) : null; if (ral) w.hex = ral.hex; else if (p && p.paint.wood) w.named = p.name; }
    // a wood by its kind ("light oak": an oak, the nearest of them); with no kind, the nearest of the woods
    if (f.is === 'wood') { const kinds = filmWords(f.name || '').split(/\s+/).filter(x => hasKey(FILM_WOODS, x)), near = !kinds.length && woods.length && f.hex ? decorNearest(woods, f.hex) : null; w.named = kinds.join(' ') || (near && near.p.name) || undefined; }
    const x = restylePiece(p, w);
    if (x.no) { if (f.is !== 'none') not.push(`${f.name || f.is}: ${x.no}.`.replace(/^./, c => c.toUpperCase())); continue; }
    p = x.p; if (one && f.is === 'none') said.push(`${on}left as the board`); if (f.is !== 'none') said.push(`${on}${restyleWords(x)}${x.close === false ? ', the nearest there is' : ''}`);
  }
  return { p, said: said.join('; ').replace(/^./, c => c.toUpperCase()), not };
}

/* One front, in words: "row 2's door on the left". */
function finishOnSaid(p, on) {
  const [, r, c, side] = /^rows\/(\d+)(?:\/cells\/(\d))?(?:\/(left|right))?$/.exec(on), row = pieceDesign(p).rows[Number(r)], x = row && (row.cells ? row.cells[Number(c || 0)] : row), what = x && x.fill === 'drawer' ? 'drawer' : x && x.fill === 'closed' ? 'front' : 'door';
  return `the ${side ? `${side} ` : ''}${what}${row && row.cells && c === undefined ? 's' : ''} in row ${Number(r) + 1}${c !== undefined ? `, column ${Number(c) + 1}` : ''}`;
}
/* How far apart two colours look (ΔE00). Blacks sold are never black: a black-brown or a charcoal is what someone means by black, however
   far ΔE00 puts them, so two near-blacks count as close. */
const nearBlack = ([L, a, b]) => L < 25 && Math.hypot(a, b) < 10;
function restyleGap(a, b) {
  const x = hexLab(a), y = hexLab(b), gap = deltaE00(x, y);
  return nearBlack(x) && nearBlack(y) ? Math.min(gap, RAL_NEAR) : gap;
}
const restyleFam = (hex) => furnFam({ color: hex });
/* A RAL code in words ("RAL 5010"), as its colour on screen; null when there's none, or it isn't one of RAL Classic's flat colours. */
function ralSaid(t) {
  const m = /\bral\s*-?\s*(\d{4})\b/i.exec(t || ''), x = m && ralTable().find(q => q.code === m[1]);
  return x ? { code: `RAL ${x.code}`, hex: x.hex } : null;
}
/* What a Kobo cabinet's finish needs bought, as productBuys gives a bought piece's: the lines of its shopping list that it wouldn't have
   left bare, the tools aside. */
function restyleBuys(p) {
  if (!isCabinet(p)) return canWork(p) ? productBuys(p) : [];
  const lines = (q) => shopLines(pieceKit(q)), bare = JSON.parse(JSON.stringify(p)); if (bare.make) { delete bare.make.stacks; delete bare.make.finish; }
  const had = new Set(lines(cleanProduct(bare)).map(x => x.id));
  return lines(p).filter(x => !had.has(x.id) && x.group !== 'Tools').map(x => ({ key: x.id, name: x.title, sub: x.small || '', url: x.url }));
}
/* Darker or lighter than a colour: enough to be seen as another (SHADE_STEP of CIELAB's lightness, 0 to 100). */
const SHADE_STEP = 4, SHADE_AIM = 14;
const shadeOk = (hex, now, shade) => { const d = hexLab(hex)[0] - hexLab(now)[0]; return shade === 'darker' ? d <= -SHADE_STEP : d >= SHADE_STEP; };
function shadeOf(now, shade) {
  const c = [1, 3, 5].map(i => parseInt(now.slice(i, i + 2), 16)), L = hexLab(now)[0];
  for (let k = 0.04; k <= 1; k += 0.04) {
    const x = '#' + c.map(v => Math.round(shade === 'darker' ? v * (1 - k) : v + (255 - v) * k).toString(16).padStart(2, '0')).join('');
    if (Math.abs(hexLab(x)[0] - L) >= SHADE_AIM) return x;
  }
  return shade === 'darker' ? '#000000' : '#ffffff';
}
/* Whether a colour the shop sells a piece in stands for the one asked for, before Kobo thinks of painting it. gap: how far apart they
   look (ΔE00: under 5 is the same colour to most eyes, over 20 another colour); family: both are greens, both blues…; soft: a cover,
   which can't be painted, so the shop's nearest is the only way unless the catalogue has a fabric.
   TODO(owner): how near is near enough? A looser rule buys the piece ready made more often, in a colour that's a little off; a
   stricter one sends people to paint a new piece of furniture to get their colour. */
function soldFirst({ gap, family, soft }) {
  return gap <= 12 || (family && gap <= (soft ? 30 : 20));
}
/* The variant to change to: by the shop's words (named), else the nearest to a colour that keeps its other choices where it can (a
   chair's frame when its cover changes), darker or lighter than now when that's what they asked. part: main (its cover or colour) or
   trim (its frame). Null when it comes in one, or in none that would do. */
function restyleOption(p, w, part, want) {
  const q = restyleProduct(p); if (!q) return null;
  const now = q.variants.find(v => v.id === p.variant) || variantNow(q), of = (v) => (part === 'trim' ? v.trim && v.trim.color : v.color), i = q.styles.indexOf('frame');
  if (part === 'trim' && i < 0) return null;
  const others = (v) => v.pick.filter((x, j) => (part === 'trim' ? j !== i : j === i) && x !== now.pick[j]).length;
  let list = q.variants.filter(v => HEX.test(of(v) || ''));
  // to match another of the same product: the very one
  const twin = w.cover && w.cover.ref === p.ref && w.cover.variant && list.find(v => v.id === w.cover.variant);
  if (twin) return { q, v: twin, gap: 0, family: true, same: twin.id === now.id };
  // (a wood by its English name too: IKEA España's are "efecto roble"; the plainest of several, "oak" not "black oak")
  const words = w.named ? filmWords(w.named).split(/\s+/).filter(x => x.length > 2) : [];
  if (words.length) {
    const far = (v) => (want ? restyleGap(of(v), want) : v.pick.join(' ').length), hit = list.filter(v => { const t = filmWords([...v.pick, v.design || ''].join(' ')); return words.every(x => t.includes(x)); }).sort((a, b) => others(a) - others(b) || far(a) - far(b))[0];
    if (hit) return { q, v: hit, gap: 0, family: true, same: hit.id === now.id };
  }
  if (!want) return null;
  if (w.shade) list = list.filter(v => of(now) && shadeOk(of(v), of(now), w.shade));
  const best = list.map(v => ({ v, gap: restyleGap(of(v), want), n: others(v) })).sort((a, b) => (a.gap + 4 * a.n) - (b.gap + 4 * b.n))[0];
  return best ? { q, v: best.v, gap: best.gap, family: restyleFam(of(best.v)) === restyleFam(want), same: best.v.id === now.id } : null;
}
/* A placed product as another of its variants: its size, its ref and how it opens stay (catalog.js, withVariant). */
function placedVariant(p, product, id) {
  const next = withVariant(product, id);
  return next ? cleanProduct({ ...next, ref: p.ref, w: p.w, d: p.d, h: p.h, ...(p.make ? { make: p.make } : {}) }) : null;
}
/* The furniture paint for a colour: the one named, else the nearest for sale when it's near enough to pass for it, else any furniture
   paint mixed to that colour (paint: null), which Shopping counts in tins like the rest. */
function restylePaint(w, want, now) {
  const wood = decorLists().wood, named = w.named ? paintNamed(w.named) : null;
  if (named && named.paint.wood) return { paint: named, color: named.color, close: true };
  const hex = (named && named.color) || want; if (!hex) return null;
  const n = decorNearest(w.shade && now ? wood.filter(x => shadeOk(x.p.color, now, w.shade)) : wood, hex);
  if (n && n.d <= RAL_NEAR) return { paint: n.p, color: n.p.color, close: true, ...(named ? { wall: named.name } : {}) };
  return { paint: null, color: hex, close: true, mixed: true, ...(named ? { wall: named.name } : {}) };
}
/* The film or the fabric: by its words, else the nearest in colour (close: within what passes for the same colour). */
function restyleCover(kind, w, want, now) {
  const all = decorLists()[kind], list = w.shade && now ? all.filter(x => shadeOk(x.p.color, now, w.shade)) : all;
  const words = w.named ? filmWords(w.named).split(/\s+/).filter(x => x.length > 2 && !/^(film|vinyl|vinilo|adhesive|fabric|tela|roba)$/.test(x)) : [];
  // by its own name first: "marble" is in the name of d-c-fix's range "Stone and marble", which has a concrete grey
  const by = (f) => all.filter(x => { const s = searchText(f(x.p)); return words.every(t => s.includes(t)); }), own = (p) => (p.line && p.name.includes(p.line) ? p.name.split(p.line).pop() : p.name);
  const mine = words.length ? by(own) : [], hits = mine.length || !words.length ? mine : by(p => `${p.name} ${p.shop || ''} ${p.line || ''}`), n = want ? decorNearest(hits.length ? hits : list, want) : hits[0] ? { p: hits[0].p, d: 0 } : null;
  return n ? { p: n.p, cover: coverFromProduct(n.p, kind), named: hits.length > 0, close: hits.length > 0 || n.d <= 12 } : null;
}

/* A piece restyled. w: what they asked for ({ part, with, hex, named, shade }, or cover: the paint, film or fabric of the piece it's to
   match). Gives { p, is, name, shop, got, asked, close, mixed, part, note, sold }: the piece as it is then, what it became and how near
   that is; or { no, sold }: why it can't be, in words that finish "I left it as it was: …", with what its shop does sell it in. */
/* What a name alone means ("in oak", "in Leaf green", "in pine"), when they didn't say what does it: one the shop sells it in, a
   furniture paint, a film of that wood, or one of the boards a Kobo cabinet is cut from. Woods in Spanish and Catalan by their films' names. */
const FILM_WOODS = { oak: /roble|roure/g, walnut: /nogal|noguera|nogueral/g, beech: /haya|faig/g, birch: /abedul|bedoll/g, ash: /fresno|freixe/g, maple: /arce|auro/g, pine: /pino|\bpi\b/g, marble: /marmol|marbre/g, concrete: /hormigon|formigo/g };
const filmWords = (t) => Object.entries(FILM_WOODS).reduce((x, [en, re]) => x.replace(re, en), searchText(t));
function restyleBy(p, w) {
  const cab = isCabinet(p), hard = cab || w.part === 'legs' || !productSlots(p)[0].soft; if (w.with || !w.named || !(cab || canWork(p))) return w;
  const paint = paintNamed(w.named), o = restyleOption(p, w, w.part === 'legs' ? 'trim' : 'main', null); if (o || !hard) return w;
  if (paint && paint.paint.wood) return { ...w, with: 'paint' };
  const film = restyleCover('film', w, w.hex); if (film && film.named) return { ...w, with: 'film' };
  return cab && boardNamed(w.named) ? { ...w, with: 'board' } : w;
}
const boardNamed = (t) => { const ws = filmWords(t || '').split(/\s+/).filter(x => x.length > 2); return (ws.length && boardList('main').find(q => { const n = searchText(`${q.name} ${q.board.material}`); return ws.some(x => n.includes(x)); })) || null; };
function restylePiece(p, w) {
  w = restyleBy(p, w);
  if (w.cover && !w.with && ['oil', 'varnish', 'film', 'fabric', 'paint'].includes(w.cover.how)) w = { ...w, with: w.cover.how };
  const out = restyleOne(p, w);
  // the same as it was: nothing to undo, so nothing is said to have changed
  return !out.no && JSON.stringify(cleanProduct(out.p)) === JSON.stringify(cleanProduct(p)) ? { no: 'it’s that already', ...(out.sold ? { sold: out.sold } : {}) } : out;
}
function restyleOne(p, w) {
  const cab = isCabinet(p), sold = soldIn(p), generic = !!p.editable && !cab, slots = canWork(p) ? productSlots(p) : null, soft = !!slots && slots[0].soft;
  const no = (text, more = {}) => ({ no: text, ...(sold.length ? { sold } : {}), ...more });
  if (w.part === 'fronts' && !(cab && pieceDesign(p).rows.some(r => (r.cells || [r]).some(c => c.fill === 'drawer' || c.fill === 'door')))) return no(cab ? 'it has no drawers or doors' : 'I can’t change only its fronts, just the whole of its body');
  if (w.part === 'legs' && !(slots && !cab && RESTYLE_LEGS.has(p.kind))) return no(cab ? 'its legs come as they are' : 'it has no legs I can change');
  if (w.part === 'top' && !(cab || (p.kind === 'table' && slots))) return no('I can’t change only its top, just the whole of its body');
  const keys = cab ? w.keys || (w.part === 'top' ? finishKeys(p, 'top') : null) : null;
  const part = cab ? (w.part === 'fronts' ? 'front' : 'main') : w.part === 'legs' ? 'trim' : 'main', own1 = keys && workLook(p, { key: keys[0], role: keys[0].startsWith('door') || keys[0].startsWith('front') ? 'door' : keys[0].startsWith('drawer') ? 'front' : 'carcass' }), now = (own1 && own1.color) || pieceColour(p, part), want = w.hex || (w.cover && w.cover.color) || (w.shade && now ? shadeOf(now, w.shade) : null);
  if (w.shade && now && Math.abs(hexLab(now)[0] - (w.shade === 'darker' ? 0 : 100)) < SHADE_STEP) return no(`it’s as ${w.shade === 'darker' ? 'dark' : 'light'} as it gets`);
  const next = JSON.parse(JSON.stringify(p)), gives = (o) => ({ p: next, asked: want, close: true, part: w.part || null, ...(sold.length ? { sold } : {}), ...o });
  const stacksOn = (stacks) => { const m = cleanMake({ ...(next.make || {}), stacks }); if (m) next.make = m; else delete next.make; };
  // the finish itself, as a stack takes it: a preset and what it needs
  const finish = (how) => {
    if (how === 'paint') { const x = w.cover && w.cover.paint ? { paint: w.cover.paint, color: w.cover.color, close: true, kept: true } : restylePaint(w, want, now); return x && { key: 'painted', color: x.color, paint: x.kept ? x.paint : furniturePaint(x.paint), say: { is: 'paint', name: x.paint ? x.paint.name : null, shop: x.paint ? (x.kept ? x.paint.shop : shopName(x.paint)) : null, got: x.color, mixed: !x.paint, ...(x.wall ? { note: `${x.wall} is a wall paint, so this is a furniture paint in its colour` } : {}) } }; }
    if (how === 'film' || how === 'fabric') { const x = w.cover && w.cover[how] ? { cover: w.cover[how], close: true, p: { name: w.cover[how].name, shop: w.cover[how].shop, color: w.cover[how].color } } : restyleCover(how, w, want, now); return x && { key: how, color: x.p.color, cover: x.cover, say: { is: how, name: x.p.name, shop: x.p.shop || null, got: x.p.color, close: x.close } }; }
    return { key: { oil: 'oiled', varnish: 'varnished', none: 'bare' }[how], color: now || '#f6f5f1', say: { is: how, name: null, got: now } };
  };
  const dress = (st, f) => { const x = workWithPreset(st, f.key, f.color, f.cover); return f.paint ? { ...x, steps: x.steps.map(s => (s.kind === 'paint' ? { ...s, paint: f.paint } : s)) } : x; };

  if (cab) {
    let how = w.with && w.with !== 'option' ? w.with : w.cover && w.cover.film ? 'film' : 'paint';
    if (how === 'fabric') return no('fabric goes on a cover, not on wood');
    if (how === 'board') {
      const b = boardNamed(w.named);
      if (!b) return no(`the boards I can cut it from are ${andList(boardList('main').slice(0, 6).map(q => q.name))}`);
      const covered = !!workLook(p, { role: 'carcass' });
      next.make = cleanMake({ ...(next.make || {}), main: b.ref });
      next.color = finishColor(next) || '#' + (BOARD_LOOK[b.board.material] || BOARD_LOOK.pine).color.toString(16).padStart(6, '0');
      return gives({ is: 'board', name: b.name, shop: shopName(b), got: next.color, ...(covered ? { note: 'its finish stays as it was, over the new board' } : {}) });
    }
    const board = boardOf('main', p.make && p.make.main);
    if ((how === 'oil' || how === 'varnish') && board && ['mdf', 'melamine'].includes(board.board.material)) return no(`${how === 'oil' ? 'an oil' : 'a clear varnish'} is for pine or plywood, and it’s made of ${board.name}`);
    const f = finish(how); if (!f) return no('I need a colour, or a name');
    const cur = kitStacks(p.make).stacks, shared = { steps: cur[0].steps.filter(s => WORK_SHARED.includes(s.kind)) };
    if (keys || part === 'front') {
      // one part alone, by its boards' keys: its row keeps its id from now on, so the colour stays with it when rows move
      if (keys && next.make && next.make.spec && keys.some(t => t.includes(':'))) next.make.spec.rows = designWithIds({ rows: next.make.spec.rows }).rows;
      const gone = keys ? (t) => keys.includes(t) : (t) => t === 'front' || t === 'door' || /^(door|front):|^drawer:.*:face$/.test(t);
      const rest = cur.map(st => ({ ...st, on: st.on.filter(t => !gone(t)) })).filter(st => st.on.length), id = 's' + (1 + Math.max(0, ...rest.map(st => Number(st.id.slice(1)))));
      stacksOn([...rest, dress({ id, on: keys || ['front', 'door'], ...shared }, f)]);
    } else {
      stacksOn([dress({ id: 's1', on: ['all'], ...shared }, f)]);
      next.color = finishColor(next) || next.color;
    }
    return gives({ ...f.say, ...(f.say.got && f.say.is !== 'paint' && f.say.is !== 'film' ? { got: next.color } : {}) });
  }

  // without its work on one part, or with one more stack on it
  const without = (id) => ((next.make && cleanStacks(next.make.stacks)) || []).filter(st => !st.on.includes(id));
  // Kobo's generic piece in any colour: what its panel's colour picker does, and all a lamp, a rug, a plant or a cot can take
  if (generic && part === 'main' && (!slots || !w.with || w.with === 'option' || (soft && w.with === 'paint'))) {
    if (w.with === 'none') return no('nothing has been done to it');
    if (!want) return no('I need a colour');
    if (w.cover && slots && !soft && !w.with) return restyleOne(p, { ...w, with: w.cover.film ? 'film' : 'paint' });
    next.color = want; if (slots) stacksOn(without('main'));
    return gives({ is: 'colour', name: null, got: want, ...(p.kind === 'cot' ? { note: 'a real cot needs a paint made for toys, as a baby chews the rails' } : {}) });
  }
  const trimSoft = part === 'main' ? soft : false, asked = w.with, tryOption = !asked || asked === 'option' || (trimSoft && asked === 'paint');
  if (asked === 'none') {
    if (!pieceWork(p)) return no('nothing has been done to it: it’s as it came');
    stacksOn([]); return gives({ is: 'none', name: null, got: pieceColour(next, part) });
  }
  if (asked === 'board') return no('it comes made: only my own cabinets are cut from a board you choose');
  if (tryOption) {
    const o = restyleOption(p, w, part, want), ok = o && (soldFirst({ gap: o.gap, family: o.family, soft: trimSoft }));
    if (ok && o.same && !without(part).length && !pieceWork(p)) return no('it’s that colour already, or as near as its shop sells it');
    if (ok) {
      const q = placedVariant(p, o.q, o.v.id);
      for (const k of Object.keys(next)) delete next[k];
      Object.assign(next, q); stacksOn(without(part));
      return gives({ is: 'option', name: variantName(o.v), shop: shopName(o.q), got: part === 'trim' ? o.v.trim.color : o.v.color, close: o.gap <= 12, price: o.v.price, ...(asked === 'paint' ? { note: 'a cover can’t be painted, so it’s in one its shop sells' } : {}) });
    }
    if (asked === 'option' || (trimSoft && !decorLists().fabric.length)) return no(sold.length ? 'its shop doesn’t sell it in that' : trimSoft ? 'it comes in one cover, and there are no fabrics in the catalogue yet to re-cover it in' : 'its shop sells it in one colour');
  }
  if (!slots) return no(p.kind === 'cot' ? 'a cot’s paint has to be one made for what a child chews, so I leave cots as they come' : sold.length ? 'its shop doesn’t sell it in that' : 'it comes as it is: I can’t paint or cover one');
  const how = trimSoft ? 'fabric' : asked && asked !== 'option' ? asked : w.cover && w.cover.film ? 'film' : 'paint';
  if (trimSoft && asked && asked !== 'fabric' && asked !== 'paint') return no('paint, oil and film go on wood or a hard surface, not on a fabric cover');
  if (!trimSoft && how === 'fabric') return no('fabric goes on a cover, not on wood or a hard surface');
  if ((how === 'oil' || how === 'varnish') && !generic && !['wood', 'veneer'].includes(part === 'trim' ? (p.trim || {}).surface : p.surface)) return no(`${how === 'oil' ? 'an oil' : 'a clear varnish'} is for bare wood, and I can’t tell that this is`);
  const f = finish(how); if (!f) return no(how === 'fabric' && !decorLists().fabric.length ? 'there are no fabrics in the catalogue yet' : 'I need a colour, or a name');
  // a table or a chair is painted legs and all; anything else, its body
  const on = part === 'trim' ? ['trim'] : w.part === 'all' || (!w.part && (p.kind === 'table' || p.kind === 'chair')) ? (soft ? ['main'] : ['main', 'trim']) : ['main'];
  let stacks = ((next.make && cleanStacks(next.make.stacks)) || []).filter(st => !on.some(id => st.on.includes(id)));
  for (const id of on) { const used = stacks.map(st => Number(st.id.slice(1))); stacks = [...stacks, dress({ id: 's' + (1 + Math.max(0, ...used)), on: [id], steps: [] }, f)]; }
  stacksOn(stacks);
  const o = !trimSoft && asked === 'paint' ? restyleOption(p, w, part, want) : null;
  return gives({ ...f.say, ...(o && !o.same && soldFirst({ gap: o.gap, family: o.family, soft: false }) ? { ready: variantName(o.v) } : {}), ...(p.model ? { note: 'the room still draws it from its shop’s own 3D model, in its own colours' } : {}) });
}
