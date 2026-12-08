/* =====================================================================
   For shops: a vendor (its name, website, logo and the shops to visit), its products and each product's offer (catalog.js,
   docs/CATALOG.md). A product's editor is productDialog(pid, vendorId): its type, what it's sold by, price, words, pictures, 3D model
   and spec rows (the type's own, TYPES[type].specs, then any the vendor adds). Product forms stay metric: products are entered as
   their shop lists them. Signed out, or not a vendor on the web, the page explains how to get listed.
   ===================================================================== */
const SHOP_TYPE_GROUPS = [['furniture', 'In rooms'], ['floor', 'On floors'], ['wall', 'On walls'], ['wood', 'To build with']];
const SHOP_GRID = { xs: 'minmax(0,1fr) minmax(0,1fr)', sm: 'minmax(0,1.3fr) minmax(0,1fr) minmax(0,.8fr) minmax(0,.8fr) 40px' };

const shopSlug = (s, max) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, max);
/* The vendor being edited: null is your own shop. */
const shopVendor = (vendorId) => (vendorId ? S.shops.get(vendorId) || null : myShop());
const shopDraft = (vendorId) => JSON.parse(JSON.stringify(shopVendor(vendorId) || { id: vendorId || S.uid, name: '', url: null, about: '', logo: null, curated: false, locations: [], products: [], offers: [] }));
const shopOfferOf = (v, p) => v.offers.find(o => o.productId === p.id) || null;
/* A product's specs in a line: "33 mm · 5 mm · 2.4 m · Flat strip", a choice by its name. */
function shopSpecLine(p) {
  return p.specs.filter(s => s.value !== '').slice(0, 4).map(s => {
    const pre = TYPES[p.type].specs.find(x => x.key === s.key), name = pre && pre.options && pre.options[s.value];
    return name || `${typeof s.value === 'number' ? s.value.toLocaleString() : s.value}${s.unit ? ' ' + unitLabel(s.unit) : ''}`;
  }).join(' · ');
}
/* The rows a type starts with, filled from the specs a product has; specs of another type stay as the vendor's own rows. Values and
   prices are kept as the text typed. */
function shopSpecRows(type, specs) {
  const T = TYPES[type], have = (k) => specs.find(s => s.key === k);
  const show = (v) => (v === null || v === undefined ? '' : String(v));
  const pre = T.specs.map(s => { const h = have(s.key); return { key: s.key, label: s.label, value: h ? show(h.value) : s.options ? Object.keys(s.options)[0] : '', unit: h && h.unit ? h.unit : s.unit, price: h ? show(h.price) : '', own: false }; });
  const own = specs.filter(s => !T.specs.some(x => x.key === s.key) && s.value !== '').map(s => ({ key: s.key, label: s.label, value: show(s.value), unit: s.unit || '', price: show(s.price), own: true }));
  return [...pre, ...own].map((r, i) => ({ ...r, rid: 'r' + i + Math.random().toString(36).slice(2, 6) }));
}
/* What's typed in the spec rows: a vendor's row gets its key from its label; numbers are kept as numbers. */
function shopReadSpecRows(rows) {
  return rows.map((r) => {
    const label = r.label.trim().slice(0, 40), raw = String(r.value).trim().replace(',', '.');
    const key = r.key || shopSlug(label, 30).replace(/^(\d)/, 's$1');
    const value = raw === '' ? '' : /^-?\d+(\.\d+)?$/.test(raw) ? +raw : raw.slice(0, 60);
    return { key, label, value, unit: String(r.unit).trim().slice(0, 12), price: r.price === '' ? null : Math.max(0, +r.price), own: r.own };
  });
}

/* A product's picture: its photo (not for paint), else its colour. */
function ShopThumb({ p, size = 44, children }) {
  const photo = p.image && p.type !== 'paint';
  return (
    <Box aria-hidden="true" sx={{ width: size, height: size, flex: 'none', borderRadius: 2, border: 1, borderColor: 'divider', bgcolor: p.color || 'grey.100', display: 'grid', placeItems: 'center',
      ...(photo ? { backgroundImage: `url(${assetSrc(p.image)})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}) }}>{children}</Box>
  );
}

/* =====================================================================
   The page
   ===================================================================== */
function ShopPage({ route }) {
  useKobo();
  const [vendorId, setVendorId] = useState(null);        // the vendor being edited; null is your own shop
  const [newName, setNewName] = useState('');           // a new vendor's name, until it's saved
  const [status, setStatus] = useState('');
  const [armed, setArmed] = useState(null);             // a product waiting for a second click to be removed
  useEffect(() => {
    if (!armed) return undefined;
    const t = setTimeout(() => setArmed(null), 4000);
    return () => clearTimeout(t);
  }, [armed]);

  const needsVendor = !!S.cloud && !!S.uid && !S.isVendor;       // on the web, listing products is a vendor account's
  const signedOut = !!S.cloud && !S.uid;
  const can = !S.local && !!S.db && !needsVendor;
  const v = shopVendor(vendorId), own = !vendorId || vendorId === S.uid;
  const intro = S.offline ? 'Add products with their real sizes, price and link, then place them in your homes. Wallpaper and paint work out how many rolls or tins you need.'
    : 'List your products with their specs, a photo, a price and a link to buy. Furniture goes into people’s rooms at its real size; flooring goes on their floors and wallpaper, paint and mouldings on their walls, with the packs, rolls, tins or strips they need worked out for them.';

  if (signedOut || needsVendor) return <ShopHowTo intro={intro} signedOut={signedOut} />;

  const list = v ? v.products.filter(p => !p.range) : [];
  const note = can ? (v ? `Live in the catalogue · ${plural(v.products.length, 'product')}` : own ? 'Save your shop, then add products.' : 'Save this vendor, then add its products.') : '';
  const addProduct = () => {
    if (!v) { setStatus('Save the vendor first, then add products.'); return; }
    productDialog(null, vendorId);
  };
  const removeProduct = async (p) => {
    if (armed !== p.id) { setArmed(p.id); return; }
    setArmed(null);
    const next = shopDraft(vendorId); next.id = vendorId || S.uid;
    next.products = next.products.filter(x => x.id !== p.id); next.offers = next.offers.filter(o => o.productId !== p.id);
    try { await saveVendor(next); toast('Product removed from the catalogue.'); } catch (er) { toast('Couldn’t remove it. Try again.'); }
  };
  const pickVendor = (value) => {
    if (value !== '+') { setVendorId(value || null); setNewName(''); setStatus(''); return; }
    showDialog(({ close }) => <ShopNewVendorDialog close={close} onName={(id, name) => { setVendorId(id); setNewName(name); setStatus(''); }} />);
  };
  const sig = v ? `${v.id}:${v.updatedAt}` : `new:${vendorId}`;

  return (
    <PageBody area="shop">
      <PageHeader title="For shops" intro={intro} />
      {!can && <Notice sx={{ mb: 6 }}>{accessNote() || 'Listing products needs Contributor access.'}</Notice>}
      <Box sx={{ display: 'grid', gap: 6, gridTemplateColumns: { xs: 'minmax(0,1fr)', lg: 'minmax(0,5fr) minmax(0,7fr)' }, alignItems: 'start' }}>
        <Paper variant="outlined" sx={{ p: { xs: 5, sm: 6 } }}>
          <Stack direction="row" spacing={3} sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 4, flexWrap: 'wrap', rowGap: 3 }}>
            <Typography variant="h2" component="h2">{own ? 'Your shop' : 'Vendor'}</Typography>
            {S.isAdmin && <ShopVendorPick vendorId={vendorId} own={own} v={v} onPick={pickVendor} />}
          </Stack>
          <ShopForm key={sig} v={v} vendorId={vendorId} newName={newName} can={can} status={status} setStatus={setStatus} note={note} />
        </Paper>
        <Paper variant="outlined" sx={{ p: { xs: 5, sm: 6 } }}>
          <Stack direction="row" spacing={3} sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 4, flexWrap: 'wrap', rowGap: 3 }}>
            <Typography variant="h2" component="h2">Products</Typography>
            <Button variant="outlined" startIcon={<PlusIcon size={18} />} disabled={!can} onClick={addProduct} data-ga="add-product">Add a product</Button>
          </Stack>
          {v && v.ranges && v.ranges.length > 0 && (
            <Typography variant="body2" color="text.secondary" sx={{ mb: 4 }}>
              Colour charts: {v.ranges.map(r => `${r.line || r.id} (${r.colours.length.toLocaleString()})`).join(' · ')}. Each colour is a paint in the catalogue, listed here by chart.
            </Typography>
          )}
          {list.length ? <ShopProductTable v={v} list={list} can={can} armed={armed} onEdit={(p) => productDialog(p.id, vendorId)} onRemove={removeProduct} />
            : !(v && v.ranges && v.ranges.length) && <EmptyState title="No products yet">Add a product with its specs, a photo, its price and the link where people buy it.</EmptyState>}
        </Paper>
      </Box>
    </PageBody>
  );
}

/* What this page is for, and how to get on it: shown signed out, and to an account that isn't a vendor's. */
function ShopHowTo({ intro, signedOut }) {
  return (
    <PageBody area="shop">
      <PageHeader title="For shops" intro={intro}
        action={signedOut ? <Button variant="contained" onClick={() => S.cloud.signIn()} data-ga="sign-in">Sign in</Button> : null} />
      <Notice sx={{ mb: 6 }}>
        {signedOut ? 'Sign in to list your products. Listing products in Kobo needs a vendor account, and they aren’t open to everyone yet.'
          : 'Listing products in Kobo needs a vendor account. They aren’t open to everyone yet.'}
      </Notice>
      <Paper variant="outlined" sx={{ p: { xs: 5, sm: 6 } }}>
        <Typography variant="h2" component="h2" sx={{ mb: 3 }}>What a shop can list</Typography>
        <Stack spacing={2} component="ul" sx={{ m: 0, pl: 5 }}>
          {SHOP_TYPE_GROUPS.map(([g, name]) => (
            <Typography component="li" key={g}><b>{name}.</b> {Object.values(TYPES).filter(T => T.group === g).map(T => T.label).join(', ')}.</Typography>
          ))}
        </Stack>
      </Paper>
    </PageBody>
  );
}

/* Admins keep vendors that aren't on Kobo themselves: a select of them, and a new one. */
function ShopVendorPick({ vendorId, own, v, onPick }) {
  const others = [...S.shops.values()].filter(x => x.id !== S.uid);
  return (
    <FormControl size="small" sx={{ minWidth: 200 }}>
      <InputLabel id="vendor-pick-l" shrink>Vendor</InputLabel>
      <Select labelId="vendor-pick-l" label="Vendor" displayEmpty notched value={own ? '' : vendorId} onChange={(e) => onPick(e.target.value)} data-ga="vendor-pick"
        renderValue={(val) => { const x = S.shops.get(val); return !val ? 'Your shop' : x ? x.name : 'New vendor (not saved yet)'; }}>
        <MenuItem value="">Your shop</MenuItem>
        {others.map(x => <MenuItem key={x.id} value={x.id}>{x.name}{x.curated ? ' · added by Kobo' : ''}</MenuItem>)}
        {vendorId && !v && <MenuItem value={vendorId}>New vendor (not saved yet)</MenuItem>}
        <MenuItem value="+">New vendor…</MenuItem>
      </Select>
    </FormControl>
  );
}

function ShopNewVendorDialog({ close, onName }) {
  const [name, setName] = useState('');
  const go = (e) => {
    e.preventDefault();
    const n = name.trim(); if (!n) return;
    let id = shopSlug(n, 40) || 'vendor', k = 2;
    while (S.shops.has(id)) id = id.replace(/-\d+$/, '') + '-' + k++;
    onName(id, n.slice(0, 60)); close();
  };
  return (
    <KoboDialog title="New vendor" onClose={close} primary={<Button type="submit" form="shop-nv" variant="contained" data-ga="nv-continue">Continue</Button>}>
      <Box component="form" id="shop-nv" onSubmit={go} sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <TextField label="Vendor name" value={name} onChange={(e) => setName(e.target.value)} required autoFocus placeholder="Bruguer" slotProps={{ htmlInput: { maxLength: 60, id: 'nv-name' } }} />
        <Typography variant="body2" color="text.secondary">A shop, a brand or a marketplace that isn't on Kobo itself. It shows in the catalogue as added by Kobo.</Typography>
      </Box>
    </KoboDialog>
  );
}

/* The vendor's own words, logo and the shops to visit. It starts again from the saved vendor on each save or switch (its key). */
function ShopForm({ v, vendorId, newName, can, status, setStatus, note }) {
  const [name, setName] = useState(v ? v.name : newName);
  const [url, setUrl] = useState((v && v.url) || '');
  const [about, setAbout] = useState(v ? v.about : '');
  const [logo, setLogo] = useState(null);                // an uploaded logo, kept once saved
  const [locs, setLocs] = useState(() => (v ? v.locations : []).map((l, i) => ({ k: 'l' + i, name: l.name || '', address: l.address || '', map: l.map || '' })));
  const [bad, setBad] = useState({});                    // fields with a problem: url, or a location's map by key
  const shown = logo || (v && v.logo);
  const setLoc = (k, field, value) => setLocs(ls => ls.map(l => (l.k === k ? { ...l, [field]: value } : l)));

  const upload = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try { const up = await uploadFile(f); setLogo(up.id); setStatus('Logo uploaded. Save to keep it.'); }
    catch (er) { setStatus(uploadError(er)); }
  };
  const save = async (e) => {
    e.preventDefault();
    const d = shopDraft(vendorId);
    d.id = vendorId || S.uid; d.curated = d.id !== S.uid;
    d.name = name.trim().slice(0, 60); d.url = safeUrl(url.trim()); d.about = about.trim().slice(0, 400);
    d.logo = logo || d.logo || null;
    if (url.trim() && !d.url) { setBad({ url: true }); setStatus('The website needs to start with https://'); return; }
    const badMap = locs.find(l => l.map.trim() && !safeUrl(l.map.trim()));
    if (badMap) { setBad({ [badMap.k]: true }); setStatus('Map links need to start with https://'); return; }
    setBad({});
    d.locations = locs.map(l => cleanLocation({ name: l.name.trim(), address: l.address.trim(), map: l.map.trim() })).filter(Boolean);
    try { await saveVendor(d); setStatus(d.curated ? 'Saved. This vendor is in the catalogue.' : 'Saved. Your shop is in the catalogue.'); }
    catch (er) { setStatus('Couldn’t save. Check your access and try again.'); }
  };
  return (
    <Box component="form" onSubmit={save} autoComplete="off" sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} required disabled={!can} slotProps={{ htmlInput: { maxLength: 60 } }} />
      <TextField label="Website" type="url" value={url} onChange={(e) => setUrl(e.target.value)} disabled={!can} placeholder="https://" error={!!bad.url} slotProps={{ htmlInput: { maxLength: 200 } }} />
      <TextField label="About" value={about} onChange={(e) => setAbout(e.target.value)} disabled={!can} multiline minRows={3} placeholder="What you make or sell, where you ship" slotProps={{ htmlInput: { maxLength: 400 } }} />
      <Stack direction="row" spacing={3} sx={{ alignItems: 'center' }}>
        <ShopThumb p={{ image: shown, color: undefined, type: 'logo' }} size={56}>{!shown && <StoreIcon size={22} />}</ShopThumb>
        <Button component="label" variant="outlined" size="small" startIcon={<UploadIcon size={16} />} disabled={!can} data-ga="shop-logo">
          Upload logo<input hidden type="file" accept="image/*" onChange={upload} />
        </Button>
      </Stack>
      <Typography variant="subtitle2" component="h3">Shops to visit</Typography>
      {locs.map((l) => (
        <Stack key={l.k} direction="row" spacing={2} sx={{ alignItems: 'flex-start' }}>
          <Stack spacing={3} sx={{ flex: 1, minWidth: 0 }}>
            <TextField size="small" label="Name" value={l.name} onChange={(e) => setLoc(l.k, 'name', e.target.value)} disabled={!can} placeholder="Gràcia shop" slotProps={{ htmlInput: { maxLength: 60 } }} />
            <TextField size="small" label="Address" value={l.address} onChange={(e) => setLoc(l.k, 'address', e.target.value)} disabled={!can} slotProps={{ htmlInput: { maxLength: 160 } }} />
            <TextField size="small" label="Map link" type="url" value={l.map} onChange={(e) => setLoc(l.k, 'map', e.target.value)} disabled={!can} placeholder="https://" error={!!bad[l.k]} slotProps={{ htmlInput: { maxLength: 300 } }} />
          </Stack>
          <IconButton aria-label="Remove this shop" disabled={!can} onClick={() => setLocs(ls => ls.filter(x => x.k !== l.k))} data-ga="loc-del"><TrashIcon size={18} /></IconButton>
        </Stack>
      ))}
      <Box><Button size="small" variant="outlined" startIcon={<PlusIcon size={16} />} disabled={!can} onClick={() => setLocs(ls => [...ls, { k: 'l' + Math.random().toString(36).slice(2, 8), name: '', address: '', map: '' }])} data-ga="loc-add">Add a shop to visit</Button></Box>
      {S.isAdmin && (
        <Stack direction="row" spacing={3} sx={{ alignItems: 'center', justifyContent: 'space-between', bgcolor: 'grey.100', borderRadius: 2, p: 3 }}>
          <Typography variant="body2" color="text.secondary">Affiliate links are set for each shop’s website in Settings, for every vendor at once.</Typography>
          <Button size="small" variant="outlined" onClick={() => settingsDialog()} data-ga="settings">Settings</Button>
        </Stack>
      )}
      <Stack direction="row" spacing={3} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 2 }}>
        <Button type="submit" variant="contained" disabled={!can} data-ga="shop-save">Save</Button>
        <Typography variant="body2" color="text.secondary" aria-live="polite">{status || note}</Typography>
      </Stack>
    </Box>
  );
}

function ShopProductTable({ v, list, can, armed, onEdit, onRemove }) {
  return (
    <TableContainer>
      <Table size="small" aria-label="Products">
        <TableHead>
          <TableRow><TableCell sx={{ width: 60 }} /><TableCell>Product</TableCell><TableCell>Specs</TableCell><TableCell align="right">Price</TableCell><TableCell /></TableRow>
        </TableHead>
        <TableBody>
          {list.map((p) => {
            const o = shopOfferOf(v, p), pr = priceOf(p, o, p.unit);
            return (
              <TableRow key={p.id}>
                <TableCell><ShopThumb p={p} /></TableCell>
                <TableCell>
                  <Typography variant="subtitle1" component="div">{p.name}</Typography>
                  <Typography variant="caption" color="text.secondary">{TYPES[p.type].label}{p.material ? ' · ' + p.material : ''}{p.model ? ' · 3D model' : ''}</Typography>
                </TableCell>
                <TableCell sx={{ minWidth: 150 }}><Num>{shopSpecLine(p)}</Num></TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>{pr !== null ? <Num>{money(pr, (o && o.currency) || p.currency)} /{unitLabel(p.unit)}</Num> : '—'}</TableCell>
                <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                  <Button size="small" variant="outlined" disabled={!can} onClick={() => onEdit(p)} startIcon={<PencilIcon size={14} />} data-ga="pedit" sx={{ mr: 2 }}>Edit</Button>
                  <Button size="small" variant="outlined" color="error" disabled={!can} onClick={() => onRemove(p)} data-ga="pdel">{armed === p.id ? 'Click again' : 'Remove'}</Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

/* =====================================================================
   The product editor. A product is its type, what it's sold by and its price, words and pictures, and spec rows: the type's own first,
   then any the vendor adds. The listing is this vendor's link, price and reference.
   ===================================================================== */
function productDialog(pid, vendorId = null) {
  const v0 = shopVendor(vendorId);
  if (!v0) { toast('Save the vendor first, then add products.'); return; }
  showDialog(({ close }) => <ShopProductDialog close={close} pid={pid} vendorId={vendorId} />);
}

function ShopProductDialog({ close, pid, vendorId }) {
  const v0 = shopVendor(vendorId);
  const [init] = useState(() => {
    const cur = pid ? v0.products.find(x => x.id === pid) : null, curOffer = cur ? shopOfferOf(v0, cur) : null;
    const p = cur ? JSON.parse(JSON.stringify(cur)) : cleanCatalogProduct({ type: 'moulding' });
    const o = curOffer ? { ...curOffer } : cleanOffer({ productId: p.id });
    return { cur, p, o };
  });
  const { cur, o } = init;
  const [p, setP] = useState(init.p);                    // the product: its pictures and model are set by their uploads
  const [type, setType] = useState(init.p.type);
  const [name, setName] = useState(cur ? init.p.name : '');
  const [unit, setUnit] = useState(init.p.unit);
  const [price, setPrice] = useState(init.p.price ?? '');
  const [currency, setCurrency] = useState(init.p.currency);
  const [material, setMaterial] = useState(init.p.material);
  const [color, setColor] = useState(init.p.color);
  const [about, setAbout] = useState(init.p.about);
  const [rows, setRows] = useState(() => shopSpecRows(init.p.type, init.p.specs));
  const [url, setUrl] = useState(o.url || '');
  const [oprice, setOprice] = useState(o.price ?? '');
  const [sku, setSku] = useState(o.sku || '');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  // how it opens (structure.jsx): a box of furniture's drawers and doors, inside the size its spec rows give, in metres
  const [make, setMake] = useState(() => init.p.make || null);
  const T = TYPES[type], opens = SPEC_KINDS.has(type);
  const size = useMemo(() => {
    const sp = shopReadSpecRows(rows), m = (k) => { const r = sp.find(x => x.key === k); const v = r && typeof r.value === 'number' && r.value > 0 ? convert(r.value, r.unit || 'cm', 'm') : null; return v > 0 ? v : null; };
    const w = m('width'), d = m('depth'), h = m('height');
    return w && d && h ? { w, d, h } : null;
  }, [rows]);
  const wp = type === 'wallpaper', pt = type === 'paint', fl = type === 'flooring', furniture = T.group === 'furniture';

  const changeType = (next) => {
    setType(next);
    // what's filled in follows to the new type; empty rows don't (nor their unit: a moulding's width is in mm, a sofa's in cm), nor the
    // old type's choices still on their first option, never picked (a sofa with "Shape: flat")
    setRows(r => shopSpecRows(next, shopReadSpecRows(r).filter((x) => {
      const s = !x.own && T.specs.find(y => y.key === x.key && y.options);
      return x.value !== '' && !(s && String(x.value) === Object.keys(s.options)[0]);
    })));
    const N = TYPES[next];
    setUnit(u => (N.sold.includes(u) ? u : N.sold.includes(init.p.unit) ? init.p.unit : N.sold[0]));
  };
  const unitNow = T.sold.includes(unit) ? unit : T.sold[0];
  const setRow = (rid, field, value) => setRows(rs => rs.map(r => (r.rid === rid ? { ...r, [field]: value } : r)));

  const upPhoto = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    setStatus('Uploading…');
    try { const up = await uploadFile(f); const aspect = await imageAspect(f); setP(x => ({ ...x, image: up.id, imageAspect: aspect })); setStatus('Uploaded.'); }
    catch (er) { setStatus(uploadError(er)); }
  };
  const upModel = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    setStatus('Preparing the model…');
    try {
      const text = /\.gltf$/i.test(f.name) ? selfContainedGltf(await f.text()) : await glbToGltfText(await f.arrayBuffer());
      const up = await uploadFile(new Blob([text], { type: 'application/json' }), 'application/json');
      setP(x => ({ ...x, model: up.id })); setStatus('3D model uploaded.');
    } catch (er) { setStatus(er && er.message === 'external' ? 'This .gltf points to other files. Export it as a single .glb instead.' : er && er.message === 'not-glb' ? 'That isn’t a .glb file.' : uploadError(er)); }
  };

  const submit = async (e) => {
    e.preventDefault();
    const specs = shopReadSpecRows(rows);
    const next = { ...p, type, name: name.trim().slice(0, 80) || 'Product', unit: unitNow, currency, price: price === '' ? null : Math.max(0, +price),
      material: material.trim().slice(0, 60), color, about: about.trim().slice(0, 600) };
    const missing = T.specs.find(s => s.need && !specs.find(r => r.key === s.key && typeof r.value === 'number' && r.value > 0));
    if (missing) { setStatus(`Fill in the ${missing.label.toLowerCase()}.`); return; }
    if (type === 'wallpaper' && !next.image) { setStatus('Upload the pattern first: one repeat, cut so it tiles.'); return; }
    if (type === 'flooring' && unitNow === 'pack' && !specs.find(r => r.key === 'pack' && typeof r.value === 'number' && r.value > 0)) { setStatus('Fill in how much one pack covers, or sell it by the m².'); return; }
    if (opens && make && size && strBlocked(strPiece(size, type, color, make))) { setStatus('Its rows don’t fit in it: make one shorter, or take one out.'); return; }
    if (opens && make) next.make = make; else delete next.make;
    next.specs = specs.filter(r => r.value !== '' && r.key).map(({ key, label, value, unit: u, price: pr }) => ({ key, label, value, unit: u, price: pr, currency }));
    if (T.group !== 'furniture') next.model = null;
    const offer = { ...o, url: safeUrl(url.trim()), sku: sku.trim().slice(0, 40), price: oprice === '' ? null : Math.max(0, +oprice) };
    if (url.trim() && !offer.url) { setStatus('The link needs to start with https://'); return; }
    const d = shopDraft(vendorId), clean = cleanCatalogProduct(next);
    d.id = vendorId || S.uid;
    d.products = [...d.products.filter(x => x.id !== clean.id), clean];
    d.offers = [...d.offers.filter(x => x.productId !== clean.id), cleanOffer({ ...offer, productId: clean.id })];
    setStatus('Saving…'); setBusy(true);
    try { await saveVendor(d); close(); toast(`${clean.name} is in the catalogue.`); }
    catch (er) { setBusy(false); setStatus('Couldn’t save. Check your access and try again.'); }
  };

  return (
    <KoboDialog title={cur ? 'Edit product' : 'Add a product'} onClose={close} width={720}
      primary={<Button type="submit" form="shop-pf" variant="contained" disabled={busy} data-ga="pf-save">{cur ? 'Save product' : 'Add product'}</Button>}>
      <Box component="form" id="shop-pf" onSubmit={submit} autoComplete="off" sx={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(2, minmax(0,1fr))' } }}>
          <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} required slotProps={{ htmlInput: { maxLength: 80 } }} />
          <TextField select label="What it is" value={type} onChange={(e) => changeType(e.target.value)} data-ga="pf-type">
            {SHOP_TYPE_GROUPS.flatMap(([g, n]) => [
              <ListSubheader key={'h-' + g}>{n}</ListSubheader>,
              ...Object.entries(TYPES).filter(([, X]) => X.group === g).map(([k, X]) => <MenuItem key={k} value={k}>{X.label}</MenuItem>),
            ])}
          </TextField>
        </Box>
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(3, minmax(0,1fr))' } }}>
          <TextField select label="Sold by" value={unitNow} onChange={(e) => setUnit(e.target.value)} data-ga="pf-unit">
            {T.sold.map(x => <MenuItem key={x} value={x}>{unitLabel(x)}</MenuItem>)}
          </TextField>
          <TextField label={`Price per ${unitLabel(unitNow)}`} type="number" value={price} onChange={(e) => setPrice(e.target.value)} slotProps={{ htmlInput: { min: 0, step: 0.01, inputMode: 'decimal' } }} />
          <TextField select label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)} data-ga="pf-cur">
            {Object.keys(CURRENCIES).map(c => <MenuItem key={c} value={c}>{c}</MenuItem>)}
          </TextField>
        </Box>
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(2, minmax(0,1fr))' } }}>
          <TextField label="Material" value={material} onChange={(e) => setMaterial(e.target.value)} placeholder="Pine, beech, MDF…" slotProps={{ htmlInput: { maxLength: 60 } }} />
          <TextField label={pt ? 'Colour, as close as a screen can show it' : furniture ? 'Main colour (when there’s no 3D model)' : fl ? 'Colour (when there’s no picture)' : 'Colour'}
            type="color" value={color} onChange={(e) => setColor(e.target.value)} slotProps={{ htmlInput: { style: { height: 24, padding: 0, cursor: 'pointer' } }, inputLabel: { shrink: true } }} />
        </Box>
        <TextField label="Description" value={about} onChange={(e) => setAbout(e.target.value)} multiline minRows={2} slotProps={{ htmlInput: { maxLength: 600 } }} />

        <Typography variant="subtitle2" component="h3">Technical specs</Typography>
        <Stack spacing={2}>
          <Box sx={{ display: { xs: 'none', sm: 'grid' }, gridTemplateColumns: SHOP_GRID, gap: 2, color: 'text.secondary', typography: 'caption', fontWeight: 700 }}>
            <span>Spec</span><span>Value</span><span>Unit</span><span>Price</span><span />
          </Box>
          {rows.map((r) => <ShopSpecRow key={r.rid} r={r} T={T} onChange={(field, value) => setRow(r.rid, field, value)} onRemove={() => setRows(rs => rs.filter(x => x.rid !== r.rid))} />)}
        </Stack>
        <Box><Button size="small" variant="outlined" startIcon={<PlusIcon size={16} />} data-ga="spec-add"
          onClick={() => setRows(rs => [...rs, { rid: 'r' + Math.random().toString(36).slice(2, 8), key: '', label: '', value: '', unit: '', price: '', own: true }])}>Add a spec</Button></Box>
        <Typography variant="body2" color="text.secondary">A price on a spec is for one of what the product is sold by. The product’s price comes before it, and your listing’s price before both.</Typography>

        {opens && (
          <Stack spacing={3}>
            <Typography variant="subtitle2" component="h3">How it opens</Typography>
            <Typography variant="body2" color="text.secondary">Its drawers and doors, from the top. People open them in its 3D view, from the Catalogue.</Typography>
            {size ? <StructureEditor size={size} kind={type} color={color} make={make} onChange={setMake} />
              : <Typography variant="body2" color="text.secondary">Fill in its width, depth and height first: its drawers and doors go inside them.</Typography>}
          </Stack>
        )}

        <Stack direction="row" spacing={3} sx={{ alignItems: 'center' }}>
          <ShopThumb p={{ image: p.image, color: color, type: 'photo' }} size={56} />
          <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
            <Button component="label" variant="outlined" size="small" startIcon={<UploadIcon size={16} />} data-ga="pf-photo">
              {wp ? 'Upload the pattern' : fl ? 'Upload the floor' : 'Upload a photo'}<input hidden type="file" accept="image/*" onChange={upPhoto} />
            </Button>
            <Typography variant="caption" color="text.secondary">
              {wp ? 'One repeat of the pattern, cut so it tiles seamlessly (a mural: the whole picture).'
                : fl ? 'A photo straight down at the floor, cut so it tiles seamlessly. Give the width of floor it shows in the specs.' : 'A photo for the catalogue.'}
            </Typography>
          </Stack>
        </Stack>
        {furniture && (
          <Stack direction="row" spacing={3} sx={{ alignItems: 'center' }}>
            <ShopThumb p={{ image: null, color: undefined, type: 'model' }} size={56}><BoxIcon size={22} /></ShopThumb>
            <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
              <Button component="label" variant="outlined" size="small" startIcon={<UploadIcon size={16} />} data-ga="pf-model">
                Upload a 3D model<input hidden type="file" accept=".glb,.gltf,model/gltf-binary,model/gltf+json" onChange={upModel} />
              </Button>
              <Typography variant="caption" color="text.secondary">{p.model ? '3D model uploaded. Upload another to replace it.' : 'Optional: a .glb file, scaled to the width, depth and height.'}</Typography>
            </Stack>
          </Stack>
        )}

        <Typography variant="subtitle2" component="h3">Your listing</Typography>
        <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(3, minmax(0,1fr))' } }}>
          <TextField label="Link to buy it" type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" slotProps={{ htmlInput: { maxLength: 300 } }} />
          <TextField label="Your price" type="number" value={oprice} onChange={(e) => setOprice(e.target.value)} placeholder="The product’s" slotProps={{ htmlInput: { min: 0, step: 0.01, inputMode: 'decimal' } }} />
          <TextField label="Reference" value={sku} onChange={(e) => setSku(e.target.value)} placeholder="Ref. 10131" slotProps={{ htmlInput: { maxLength: 40 } }} />
        </Box>
        <Typography variant="body2" color="text.secondary" aria-live="polite" sx={{ minHeight: 21 }}>{status}</Typography>
      </Box>
    </KoboDialog>
  );
}

/* A spec row: the type's own (its label fixed, its unit among those that convert) or the vendor's (everything typed). */
function ShopSpecRow({ r, T, onChange, onRemove }) {
  const pre = T.specs.find(s => s.key === r.key && !r.own), dim = pre && UNITS[pre.unit] && UNITS[pre.unit].dim;
  const units = dim ? Object.keys(UNITS).filter(u => UNITS[u].dim === dim) : null;
  const numeric = pre && pre.unit !== '' && !pre.options && pre.key !== 'code' && pre.key !== 'finish';
  const label = (s) => ({ htmlInput: { 'aria-label': s } });
  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: SHOP_GRID, gap: 2, alignItems: 'center' }}>
      <TextField size="small" value={r.label} disabled={!!pre} onChange={(e) => onChange('label', e.target.value)} placeholder="Radius, finish…"
        sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }} slotProps={{ htmlInput: { 'aria-label': 'Spec', maxLength: 40 } }} />
      {pre && pre.options
        ? <TextField select size="small" value={r.value} onChange={(e) => onChange('value', e.target.value)} slotProps={{ select: { inputProps: { 'aria-label': 'Value' } } }}>
          {Object.entries(pre.options).map(([k, n]) => <MenuItem key={k} value={k}>{n}</MenuItem>)}
        </TextField>
        : <TextField size="small" value={r.value} onChange={(e) => onChange('value', e.target.value)} placeholder="Value" slotProps={{ htmlInput: { 'aria-label': 'Value', maxLength: 60, inputMode: numeric ? 'decimal' : undefined } }} />}
      {units
        ? <TextField select size="small" value={units.includes(r.unit) ? r.unit : units[0]} onChange={(e) => onChange('unit', e.target.value)} slotProps={{ select: { inputProps: { 'aria-label': 'Unit' } } }}>
          {units.map(u => <MenuItem key={u} value={u}>{UNITS[u].label}</MenuItem>)}
        </TextField>
        : <TextField size="small" value={pre ? '' : r.unit} disabled={!!pre} onChange={(e) => onChange('unit', e.target.value)} placeholder={pre ? '' : 'mm, kg, %'} slotProps={{ htmlInput: { 'aria-label': 'Unit', maxLength: 12 } }} />}
      <TextField size="small" type="number" value={r.price} onChange={(e) => onChange('price', e.target.value)} placeholder="—" slotProps={{ htmlInput: { ...label('Price').htmlInput, min: 0, step: 0.01, inputMode: 'decimal' } }} />
      {pre && pre.need ? <span /> : <IconButton aria-label="Remove this spec" onClick={onRemove} size="small" sx={{ justifySelf: 'end' }}><XIcon size={16} /></IconButton>}
    </Box>
  );
}
