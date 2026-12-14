/* =====================================================================
   Spaces to fill: "I have room between the wall and the bed: what fits there?"
   "Find what fits a space" adds an item whose p.kind is SPACE_KIND (engine.js): a see-through box you drag into the gap. "Fill the
   gap" stretches it to the walls and furniture around it (gapAround, fits.js), keeping clear of a door's swing (the neighbours' doors
   through its walls too) and a radiator, and
   stops under a window's sill. "Find what fits" opens Add furniture (list.jsx) showing only what fits in it, turned either way,
   and "Put it here" puts the piece in its place, its back to the wall it stands against (placeInSpace, fits.js).
   A space isn't bought, published or counted: the shopping list, publish() and roomSummary() leave it out.
   ===================================================================== */
function addSpace() {
  if (!studio || studio.mode !== 'edit') return;
  if (!studio.room) { toast('Pick a room first, then measure a space in it.'); return; }
  const r = studio.room, it = { id: newId('i'), x: 0, z: 0, rot: 0,
    p: cleanProduct({ kind: SPACE_KIND, name: 'Space to fill', w: 0.4, d: 0.4, h: Math.min(0.75, r.h), color: '#2c6b58', ref: 'space:', editable: true }) };
  ctx(r);
  const c = freeSpot(r, it); it.x = c.x; it.z = c.z;
  r.items.push(it);
  syncItems(); selectItem(it.id); changed(false);
  toast('Drag the green box into the gap, then Fill the gap.');
}
function spaceFillGap(r, it) {
  const g = gapAround(r, it, studio && studio.home);
  if (!g) { toast('It’s on furniture or in a door’s way. Drag it into the empty gap first.'); return; }
  Object.assign(it, { x: g.x, z: g.z }); Object.assign(it.p, { w: g.w, d: g.d, h: g.h });
  ctx(r); buildItem(it); showSelection(); changed(false);
  toast(`Filled: ${uDims(g.w, g.d, g.h)}${g.sill ? ', up to the window sill' : ''}. Lower it if something hangs above.`);
}
/* The piece picked in "Find what fits" takes the space's place (placeInSpace), then the space goes. */
// piece: one Kobo drew for it (Describe it's Make one to fit, Ask Kobo's draft), which no catalogue holds; else the catalogue's by ref
function spacePut(ref, spaceId, piece = null) {
  const f = findItem(spaceId), p = piece || allProducts().find(x => x.ref === ref);
  if (!f || !p || !studio || studio.mode !== 'edit') return;
  const r = f.r, s = f.it, it = { id: newId('i'), ...placeInSpace(r, s, cleanProduct(p)) };
  track('add_to_room', { item_id: gaRef(p.ref), item_category: p.kind });
  r.items = r.items.filter(i => i !== s); r.items.push(it);
  ctx(r); syncItems(); selectItem(it.id); changed(false);
  toast('It’s in. Undo brings the space back.');
}
function spaceRemove(id) {
  const f = findItem(id); if (!f) return;
  f.r.items = f.r.items.filter(i => i !== f.it);
  syncItems(); selectItem(null); changed(false);
}
/* A space's panel (the selection panel's helper hands it over): its size, Fill the gap, Find what fits. The header, with the
   name and the close button, is the helper's. */
function SpaceProps({ it, edit }) {
  const p = it.p, f = findItem(it.id);
  const size = (k) => (m) => { p[k] = m; if (f) ctx(f.r); buildItem(it); showSelection(); changed(false); };
  return (
    <Stack spacing={4}>
      <Typography variant="body2" color="text.secondary">
        {edit ? 'Drag it into a gap, like the one between the bed and the wall. Fill the gap stretches it to the walls and furniture around it; lower it if something hangs above.' : 'A space measured to fill.'}
      </Typography>
      <Box><Typography variant="subtitle2" component="span" color="text.secondary">Size </Typography><Num>{uDims(p.w, p.d, p.h)}</Num></Box>
      {edit && (
        <>
          <Stack direction="row" spacing={3}>
            <LenField label="Width" value={p.w} onChange={size('w')} min={0.05} max={8} style="in" ga="space-w" />
            <LenField label="Depth" value={p.d} onChange={size('d')} min={0.05} max={8} style="in" ga="space-d" />
            <LenField label="Height" value={p.h} onChange={size('h')} min={0.01} max={4} style="in" ga="space-h" />
          </Stack>
          <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <Button size="small" variant="outlined" onClick={() => f && spaceFillGap(f.r, it)} data-ga="fill">Fill the gap</Button>
            <Button size="small" variant="contained" onClick={() => pickFurnitureDialog({ space: it.id })} data-ga="fits">Find what fits</Button>
            <Button size="small" color="error" variant="outlined" onClick={() => spaceRemove(it.id)} data-ga="del">Remove</Button>
          </Stack>
        </>
      )}
      <Typography variant="body2" color="text.secondary">It isn’t furniture: the shopping list and what you publish leave it out.</Typography>
    </Stack>
  );
}
