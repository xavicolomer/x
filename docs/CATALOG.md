# The catalogue: vendors, products, offers

Everything Kobo can put in a room, on a floor or on a wall comes from a **vendor**: a shop, a brand or a marketplace (Servei Estació, Bruguer, Titanlux, PROA, IKEA, Amazon). Code: `src/catalog.js`.

## The three records

**Vendor**: who sells.
`name`, `url` (website), `about`, `logo`, `locations[]` (`name`, `address`, `map`: a link to the shop on a map), `curated` (added by Kobo, not by the vendor itself), and optionally `ranges[]`, a brand's colour chart kept compact (below).

**Product**: what is sold, described without a price list in mind.

| Field | Meaning |
|---|---|
| `type` | A key of `TYPES`: `moulding`, `paint`, `wallpaper`, `flooring`, `sofa`, `bed`… |
| `name`, `about`, `material`, `color` | Text, and a colour for when there's no picture |
| `image`, `model` | A photo (or a wallpaper's repeat) and an optional 3D model, as `/_blob/<id>` |
| `unit` | What it is sold by: `strip`, `m`, `tin`, `L`, `roll`, `m2`, `pack`, `piece` |
| `price`, `currency` | Default price for one `unit` |
| `specs[]` | Rows of `key`, `label`, `value`, `unit`, and an optional `price` and `currency` for one of that unit |

**Offer** (the vendor's product): `productId`, `url` (where to buy it), `sku`, and optionally its own `price`, `currency` and `unit`.

Each vendor keeps its own copies of its products, so the records live together in one document per vendor: `shops/<vendorId>` with `products[]` and `offers[]`. A vendor's own shop is `shops/<their user id>`. Kobo's admins can write any `shops/<id>`, for vendors that aren't on Kobo themselves.

## Prices: the most specific one wins

1. the offer's `price` (this vendor, this listing)
2. the product's `price`
3. the first spec row with a `price`: always for one of the product's `unit` (a strip, a metre), whatever unit the row's own value is in

The app then converts the price to what it needs. A moulding sold at 2.96 € a metre in 2.4 m strips is 7.10 € a strip. Paint sold by the litre in 4 L tins is priced per tin. Flooring sold by the m² in packs of 2.2 m² is priced per pack.

## Affiliate links

Kobo's affiliate tracking is kept apart from the catalogue, in **Settings** (admins only: the profile menu, or the Settings button on For shops), saved as `settings/affiliates`: a list of **programmes**, one per shop website.

- `hosts`: the website's domain (`amazon.es`), which covers its subdomains (`www.amazon.es`). Every link to it gets the programme's tracking, whichever vendor's product it is: Bruguer's ready-made colours, PROA's RAL enamels, the fixings and tools, the hardware library's parts and Kobo Paint's searches all take the one Amazon tag.
- `mode: 'param'`, `param`, `value`: a parameter added to each link (Amazon's `tag=yourtag-21`).
- `mode: 'wrap'`, `template`: each link goes through a network's deep link, the product's link URL-encoded where the template says `{url}` (Awin, CJ, Impact, Tradedoubler).
- `mode: ''`: no tracking yet (a programme can still keep prices on the site).
- `disclosure`: the wording shown with those links (a network may require its own, as Amazon does).
- `priceOnSite`: the shop's rules keep prices on its own site (Amazon allows prices only from its own API). Products linking there show no price, say so, and stay out of shopping totals. A vendor can also say it of itself (`priceOnSite` on the vendor: Kobo Paint, Bruguer, Titanlux and PROA do, as none of them has prices to show).

Rooms keep plain links. The tracking is added when a link is drawn (`buyLink` in `src/catalog.js`, `CatShopLink` in `src/ui/pages/catalogue.jsx`), so changing an ID in Settings reaches every room already made. Tracked links are marked `rel="sponsored"`, and the disclosure is shown wherever one is on screen: under the Catalogue, Add furniture and the Shopping list, and under a single link in a piece's panel or a wall's paint, paper or moulding.

Before Settings, a vendor carried its own tracking (`affiliate: { mode, template | param, value, disclosure }` in its document). That still works for links to a website no programme covers; where a programme covers it, the programme wins. The vendor form no longer edits it.

On the API: `GET /api/settings/{id}` (anyone) and `PUT /api/settings/{id}` (admins), for the ids in `SETTINGS` (`infra/lambda/api.mjs`).

## Types: how a product becomes something the app can use

`TYPES` in `src/catalog.js` is the only place that knows what a moulding or a tin of paint is. Each entry has:

- `label` and `group` (`furniture` goes in rooms; `floor` is laid in a room; `wall` goes on walls)
- `sold`: the units it can be sold by, the first being the default
- `specs`: the rows the editor starts with (`key`, `label`, `unit`, `need`, `options` for a choice)
- `view(product, price)`: turns specs into the shape the 3D and the sums use (`w`, `d`, `h` for furniture, `moulding: { face, depth, len, shape }`, `paint: { tinL, coverage, coats, wood, recoat, solvent }`, `flooring: { tile, width, pack, surface }`…)

The rest of the app never reads specs directly: it asks `allProducts()`, which goes through each type's `view`. To add a type (boards, tools, tiles), add an entry to `TYPES`, and only add 3D or sums if the type needs them.

## How a product opens (its structure)

A piece of furniture (a dresser, bookcase, wardrobe or box: `SPEC_KINDS` in `src/design.js`) can carry the structure Kobo's own cabinets are built from: `make: { spec, runners?, hinges? }` on the product, where `spec` is a cabinet's design (its base, pulls and rows from the top; CLAUDE.md, "Describe it"). Nothing else of a Kobo cabinet's `make` is kept on a product: no boards, finish or maker's holes (`productMake`, `cleanCatalogProduct` in `src/catalog.js`). With one, its 3D view (How it's made, look only) opens its drawers and doors and the room draws it from the same structure; with none, it's shown in 3D only. Nothing is guessed from a product's name or size.

- **A vendor's own product**: set in For shops, the product's "How it opens" section, and saved with the product.
- **A catalogue Kobo copied in (IKEA's)**: set by an admin from the product's 3D view ("Set how it opens"), saved in `settings/structures` by the product's ref, at most 500 (`cleanStructures`, `saveStructure`). It's kept apart from the product because those catalogues are bundled: a copy saved through For shops would hide every later refresh of the bundled file. A product's own structure wins over the setting. Offline the setting is empty, so IKEA's products show in 3D only there. Set them from the shop's photos and assembly booklets, best sellers first.

A row can be split into columns side by side (`fill: 'cells'`, 2 to 4: a chest with two drawers a row, drawers over doors, a wardrobe's two door bays), and an open or door row or column can have a hanging rail. For now only products' structures have either: Kobo can't give a split row's or a rail's screws, holes and parts on its own cabinets yet (the check `split-cut`).

### IKEA's structures

`tools/ikea-structures.json` holds 50 (9 December 2026), in the setting's own shape (`{ products: { "shop:ikea-es:<id>": { spec } } }`, already through `cleanStructures`), ready to go into `settings/structures`. The first 25 are IKEA's 15 most popular chests of drawers (Cómodas) and its 10 most popular wardrobes with hinged doors (Armarios independientes, then PAX), in IKEA's own "Más popular" order (`fetch_ikea.py --popular dresser wardrobe`, 9 December 2026). Each was read by eye from IKEA's own pictures (the main photo for the fronts; an open-door photo where IKEA has one, for what's inside) and its product page (the rails and shelves it lists), by the rules any admin setting one by hand follows:

- **Rows and columns** as the photo shows them: how many drawers or doors, side by side or across, and where the doors meet (the knobs say which doors make a bay).
- **Heights** as shares (`"0.75fr"`), read off the photo against each other: the photo isn't a drawing. Metres only where IKEA's page or drawing gives the measure (GULLABERG's bedside table's 23 cm between its shelves, BYÅS's 51 cm open middle). A base is metres, read off the photo against the piece's listed height, to about a centimetre: legs, or the 5 cm plinth the flat-fronted ones stand on; IKEA's own "Altura: espacio bajo el mueble" where the page gives it (SUNDVIK, GULLABERG, GRÅFJÄLLET, TONSTAD, IDANÄS).
- **Pulls**: knob, handle, or none where the fronts have a grip cut in them (STORKLINTA, LILLBERGET, ANKARUDDEN) or IKEA sells the handles apart (PAX/FORSAND).
- **Inside**: a rail where the page says it has one, shelves beside it where the photo shows them (three at most, the structure's limit). A shelf over a rail behind the same doors can't be said yet (a rail takes its row's height), so it's left out; so are ANKARUDDEN's two inside drawers and PAX's baskets.
- **Runners and hinges** are left at Kobo's default, since IKEA doesn't say which most of them have, except where the page says: soft-close drawers (STORKLINTA 3, TONSTAD, VIKHAMMER), soft-close hinges (the PAX / FORSAND 170's KOMPLEMENT hinges, HEMNES's glass-door cabinet) and push to open (EKET). The first 25 were all left at the default.

The other 25 came the same evening. First the PAX / FORSAND 170 × 60 × 236 (s89606915), on the owner's report that its doors didn't open. Its bays come from IKEA's own list of what's in it, on its page: a 100 cm PAX frame behind two FORSAND doors with the 100 cm rail, a 50 cm frame behind one door with five shelves (three drawn, the structure's limit), and a 20 cm PAX end unit, so its columns are 10, 5 and 2 shares. The single door hangs on its left, as IKEA's open-door photos show. The end unit's shelves face the side and its front is a plain panel, so from the front it's a closed column; it's drawn in the piece's one colour, not its oak effect. The 100 cm bay's two shelves, drawer and two baskets are left out, as PAX's baskets are above.

Then every other IKEA piece with a drawer or a door the structure can say (the owner: "The rest of IKEA's"): SUNDVIK's changing chest, STORKLINTA's dark 6-drawer chest (the white one's rows) and its 3-drawer one, the bedside tables FÅGELFJÄLLET, BRIMNES, GULLABERG, GRÅFJÄLLET, NORDKISA, TONSTAD, IDANÄS, VIKHAMMER and HAUGA, the TV units BRIMNES, HEMNES, BYÅS and FJÄLLBO, ALEX, LASTARE, EKET, IVAR, both TROFAST, HEMNES's glass-door cabinet with drawers and the BRIMNES bookcase. What the structure can't say, each is drawn without:

- SUNDVIK's changing top. Its listed height includes the top folded up, so its rows are drawn taller than they are.
- The open frames of the bedside tables on legs, and FJÄLLBO's metal frame: drawn with side panels.
- HAUGA's raised-edge top: drawn as an open shelf with a top over it.
- Glass and mesh doors and TROFAST's plastic boxes: drawn in the piece's own boards.
- BYÅS's shelf in its open middle (an open column has none), and NORDKISA's drawer opening from both sides (Kobo opens it to the front).
- VIKHAMMER's drawer row is 11 cm: IKEA's 7 cm inside, and the 4 cm Kobo's drawer check allows for a drawer's box and runners.

Left out because nothing on them opens: the changing tables SNIGLAR and GULLIVER, KNARREVIK, the LACK and BESTÅ TV units (BESTÅ's doors are sold apart), and the open bookcases. Left out because their compartments tilt out part of the way, not down to level as a flap does: the shoe cabinets BISSA, STÄLL and BRUSALI.

A door hung on the board between two columns opens only square to the front when the column beside it has doors or drawers (`DOOR_BESIDE` in kits.js), as the doors of a real one do: past square it leans over that column's front and meets the door or drawer coming out of it. It's Kobo's own rule from the geometry, not a maker's number; it stops the PAX / FORSAND pairs' doors passing through each other (the owner's report, 9 December 2026), and the 3-door BRIMNES, RAKKESTAD and KLEPPSTAD and FJÄLLBO's middle door from swinging into their neighbours. Live since 9 December 2026 (82dd523, built as cb0d9af).

Left out until the structure can say them: the shoe cabinets above, the four wardrobes with sliding doors (KLEPPSTAD, RAKKESTAD, HAUGA, ANKARUDDEN), and VILHATTEN and VISTHUS, whose tall door stands beside a stack of drawers (rows go across the whole piece). Every one passes the editor's checks (`STR_CHECKS`) and opens as many drawers and doors as its photo shows.

### Hanging rails

A rail is drawn as a round bar across its row or column, in the middle of its depth: its centre `RAIL_DROP` (5 cm) under the board above and `RAIL_DIA` (25 mm) across (`src/design.js`). Both are Kobo's own drawing, from no maker's sheet: no rail in the hardware library yet, so nothing is bought, linked or screwed for it. What hangs under one is `hangFits`, from the bar's centre to the floor of its row or column, by IKEA's PAX & KOMPLEMENT buying guide (IKEA Chile, "Guía de compra PAX & KOMPLEMENT", page 3, "Es bueno saber las medidas", each measured from the rail down: about 80 cm for blouses, 100 cm for coats, 120 cm for short dresses, up to 190 cm for very long clothes, 60 to 70 cm for trousers on a hanger; https://www.ikea.com/cl/es/files/pdf/1e/9a/1e9abca1/pax__komplement_ok.pdf, read 9 December 2026): too low under 80 cm (`HANG_SHORT`), shirts, blouses and jackets under 1.2 m (`HANG_LONG`), coats and dresses from there.

## Cots

A cot is drawn from its official measures only (`cotLayout` in `src/engine.js`; the owner, 9 December 2026: "Use the official dimensions only"). A cot product carries them as `cot` (`cleanCot` in app-data.js, kept on a placed copy too), and as spec rows on the product (`COT_SPECS` in catalog.js: mattress width and length, the clear height under it, the gap between its bars, the mattress's thickness, a drawer's inside), so a vendor gives them in For shops.

- **IKEA's six cots**: from each one's own page (www.ikea.com/es/es/p/…, the Medidas tab and "Complétalo con"; read 9 December 2026 by `tools/fetch_ikea.py`, `cot_measures`, on every refresh and add):

  | Cot | Size (length × width × height) | Bed | Clear under it | Gap between bars | Mattress IKEA pairs it with |
  |---|---|---|---|---|---|
  | SNIGLAR 30248537 | 124 × 66 × 80 cm | 60 × 120 | 14 cm | not given | PLUTTIG, 5 cm |
  | SUNDVIK 00248567 | 125 × 67 × 85 cm | 60 × 120 | 18 cm | not given | SKÖNAST, 8 cm |
  | GULLIVER 10248519 | 124 × 66 × 80 cm | 60 × 120 | 13 cm | not given | PELLEPLUTT, 6 cm |
  | ÄLSKVÄRD 50314809 | 126 × 65 × 93 cm | 60 × 120 | 16 cm | not given | SKÖNAST, 8 cm |
  | MYLLRA 90483584 | 124 × 70 × 97 cm | 60 × 120 | 7 cm | 52 mm | SKÖNAST, 8 cm; drawer inside 95 × 51 cm |
  | SMÅGÖRA 50461230 | 124 × 66 × 79 cm | 60 × 120 | 9 cm | 55 mm (the page says "55 cm"; read as mm, as MYLLRA's is) | PELLEPLUTT, 6 cm |

- **EN 716-1:2017**, which every one of them says it meets, clause 4.4.8.2 as CATAS's note on the 2017 revision gives it ("Children cots. News from the standardisation world", catas.com/uploads/media/lettinieng.pdf): with the base in its lowest position, at least 500 mm from the mattress base to the top of the sides and ends, measured from the top of the thickest mattress the cot takes when the mattress is sold apart (`COT_DEPTH`); 200 mm with the base high. The standard's text is sold, not published, so its gap between bars isn't read here: NCT and Which? say it allows no more than 6.5 cm (`COT_GAP_MAX`), used only where a cot's own page gives no gap.
- **Kobo's own cot** ("Cot 60 × 120") has the size SNIGLAR and GULLIVER share, 124 × 66 × 80 cm, and the bed in its name. Nothing else is known, so it's drawn with no mattress and with its bottom rail right under its base.
- **Worked out from those, not published by anyone**: the frame round the bed is the size less the bed, halved, at the ends and the sides; the posts are that section, the rails as tall as the thicker side and the bars and the base as thick as the thinner (a 2 cm by 3 cm frame on SNIGLAR: 3 cm rails, 2 cm bars). The bars are the fewest whose gaps aren't wider than the cot's own, or 6.5 cm. The base is in its lowest position, with the mattress topping out exactly 500 mm under the top, the most EN 716 allows. A real cot's lowest position can be lower; IKEA doesn't say where it is. `COT_FRAME_MIN` (1 cm) is only a floor so a shop's wrong sizes still draw.

## Colour charts (ranges)

A brand's whole colour chart would be thousands of products, too many to send as products: a vendor document keeps it as `ranges[]`, and the app turns each colour into a paint product and its offer when it reads the vendor (`cleanVendor`, `rangeProducts` in `src/catalog.js`). A range is colours that share everything but the colour:

- `id` (lowercase, up to 16 characters), `line` (shown after the brand: "Bruguer Dux enamel, gloss"), `about`, `finish`, `tin` (L), `coverage` (m²/L), `coats`.
- `link`: where each colour's link goes, a pattern with `{id}`, `{code}`, `{slug}` (the name as a page address: "Rojo Inglés" is `rojo-ingles`) and `{q}` (the name as search words).
- `links` (optional): a colour's own link, by colour id, the page of that very product (Bruguer's ready-made colours: their Amazon listings). It wins over `link`, which is then the fallback for the colours without one.
- `colours`: rows of `[id, name, code, hex]`, and a tin size (L) fifth when that colour comes in another (Acrylic's white in 4 L).
- For a piece's finish (optional): `wood: true` when its maker sells it for wood (an enamel; How it's made's paint picker offers only these), `recoat`, the hours before the next coat from the maker's own page, and `solvent: true` for a synthetic enamel, which goes on a week after the water-based primer. A shop's own paint says the same with its specs For (walls and ceilings, or wood and furniture), Next coat after (h) and Base (water, or solvent).

A colour's product is `shop:<vendor>:<range id>-<colour id>` (`shop:bruguer:mix-1659923`, `shop:titanlux:tp-18`). Saving the vendor writes its ranges back, not the products. At most 30 ranges and 4,000 colours a vendor. The paint pickers and the Catalogue sort paints into colour families from their colours (`paintFamily` in `src/fits.js`), so every brand's chart filters the same way, and draw them 48 at a time.

## Flooring

A flooring product (parquet, laminate, tiles, stone, vinyl, linoleum, cork, microcement, carpet) has a picture taken straight down and cut so it tiles, the width of floor that picture shows (`repeat`), how much one pack covers (`pack`, optional) and its surface (`FLOOR_SURFACES`). The surface sets how the floor takes the light in 3D (glazed tiles shine, carpet is matte) and whether the room's note suggests more extra for diagonal or herringbone laying (only for floors laid in pieces: wood, tiles, vinyl). A room keeps a copy in `room.flooring`, with its own extra for cuts (10 % to start); the built-in floors (`room.floor`) are what a room has without one. The shopping list adds up every room laid with the same flooring: floor area plus each room's extra, in whole packs, or in m² to a tenth when there's no pack size.

## Boards

A board (type `board`) is wood to make things from: a sheet's `length`, `width` and `thickness` (mm), its `material` (pine, birch plywood, MDF, melamine-faced board, OSB, hardboard) and whether the shop `cut`s it to size. It's sold by the sheet, or by the m² (a sheet is then its area at that price). Wood shops list their boards like any other product, under "To build with" in the product form. Until one does, Kobo's basic boards stand in (`BASIC_BOARDS` in `app-data.js`: pine, birch plywood and MDF at 18 mm, hardboard at 3 mm, 2440 × 1220 mm), with no price and no link, like the basic furniture. How it's made cuts its cabinets from the boards chosen in it (`assembly.js`), which stay with the piece (`p.make`): the board's thickness sets the parts' sizes, its sheet the cut plan, and its price the cost.

## Hardware

The parts Kobo's own cabinets are built with (drawer runners, legs, castors, handles and knobs, door hinges, centre hinges for folding doors, flap and lid stays, a piano hinge and its screws, push latches, and LED strips with their profile, driver and switch) come from a small library, `src/data/hardware.json`, read by the app (`build.mjs` inlines it as `HARDWARE`) and by the API (`infra/lambda/design.mjs` writes it into Describe it's prompt as HARDWARE). It isn't a shop: nobody lists products in it, and its parts aren't in the Catalogue. `src/hardware.js` picks from it (`hwRunner`, `hwLeg`, `hwCastor`, `hwPull`, `hwHinge`, `hwLed`): the model never names a part, and How it's made names the one picked by its maker and ref and links to that exact part, never to a search (a similar part from someone else can be a few millimetres off what the boards were cut for): its own listing on Amazon where there is one, tagged like Kobo's other Amazon links, else its maker's page (the owner, 3 December 2026). A line says how many come in what its link sells when that's more than the piece needs ("sold in packs of 10"): Hettich's and Emuca's own sites sell to the trade, and some Amazon listings are lots. No prices are kept: Amazon's rules keep them on Amazon, and neither maker shows them to the public.

On 3 December 2026 the library was chosen so that Kobo's basic pieces can be bought on amazon.es part by part:

- **Runners, Hettich's** (its Spanish eShop): six kinds, one for each of Kobo's, every length each is sold in. The soft-close ones are the KA 4532 Silent System, because Amazon sells it by its own ref from 30 to 60 cm (the KA 5632 Silent isn't on Amazon). Amazon also has the ball-bearing runners from 25 to 60 cm, the push-to-open at 45 and 50 cm and the rollers at 30, 45 and 55 cm; the hidden runners aren't there (only other Quadro versions are), so they link to Hettich.
- **Castors, handles and the knob, Emuca's** (emuca.com/es), as Hettich sells none of these on Amazon: the Slip castors (kits of four, two with brakes, 50, 60 and 75 mm), the Orlando handles (holes 96, 128 and 160 mm apart) and the Uppsala knob, each on Amazon by its own ref. Emuca's 40 mm Slip isn't on Amazon, so it isn't in the library.
- **No legs**: Hettich's are plinth feet, behind a plinth panel.

On 4 December 2026 doors and lights joined it, all Emuca's:

- **Hinges**: Kobo's doors sit inside the box, so they're inset ("supercodo") concealed hinges on a 35 mm cup, opening 105°: the X91 soft-close (1011507) and the X91N (1011207), each with its screw-on plate and each on Amazon by its own ref in a box of 20, and the X91N without a spring (1044207) for push to open, which links to Emuca with its plate (1041507) sold apart. How many a door gets is `hingeCount` (the owner's rule to write; Emuca's chart by height and weight until then). The cup's depth isn't published, so it stays `null`.
- **Push latch**: the Push Lite, magnetic, screwed on, 80 mm (1900521), at Emuca in tens.

Later the same night, flaps and folding doors:

- **Flap stays**: Emuca's NSDX stays with soft fall (1275707, a left 1234407 and a right 1234507), on Amazon as the pair. Emuca's sheet gives the load as the flap's height in cm times its weight in kg, halved: one stay holds 20 to 70 kg·cm, a pair 40 to 140, for flaps 16 to 22 mm thick and at least 30 cm high (`load.one`, `load.two`, `door`, `minHeight`). The flap itself hangs on the row's own X91 hinges along its bottom edge, their plates on the board below. Emuca's secretary hinge (1000107), which would sit the flap flush with the desk, isn't used: it needs the board below set back, and it isn't on amazon.es by its ref.
- **Centre hinge for folding doors**: Hettich's 46787, 180°, screwed on, a cup in each leaf (`cups: 2`, no plate), 35 mm and 12 mm deep, its edge 5 mm from the leaf's edge, for leaves 15 mm and up; on Amazon by its own ref, one a listing (Hettich's page sells tens).
- **Lights**: the Lynx Premium 24 V strip, 9.6 W a metre (5205420 warm white, 2700 K; 5205320 neutral; Emuca has no cool white in it, so a cool strip is any maker's, with no link), cut every 5 cm, in reels of 10 m; the Lynx surface profile with an opal diffuser (5148762, bars of 2.35 m, end caps 5143421); the Smart plug-in converters, 24 V (30, 60, 90 and 150 W: 5152520, 5152620, 5152720, 5233020); and the Smart switch (5153125), up to 72 W each. None is on Amazon by its own ref, so they link to Emuca. The cables joining strip, switch and converter (Emuca's own connectors) aren't in the library or on the Shopping list yet.

On 6 December 2026, lids, for the owner's sofa console (a lid is the top lifting up and back; `hwLid`, `lidStays` in `src/hardware.js`):

- **Lid stay**: Emuca's Elbow (1259707, `type: "lid"`), read off its sheet (`12597.IM.pdf`, page 1) at 300 dpi: the side bracket's two holes 117 and 149 mm back from the hinge line and 59 mm under the lid (`sideHoles`, `sideDown`; its pivot 32 mm under, `pivotDown`), the lid bracket's two holes 119 and 151 mm from the hinge line and 12 mm in from the side's inner face (`lidHoles`, `lidIn`), lids 16 to 22 mm thick, opening 90°. Its round middle has a screw marked − and +, which the step says to turn until the lid stays where it's left. How many a lid needs comes from the sheet's "90° lift-up lid" chart, digitized from the same page: the lid's height in cm each weight in kg (1 to 10) one stay holds, and two (`chart`). Its screws come with it, so they're marks. Emuca sells it in twenties, and no amazon.es listing names its ref, so it links to Emuca.
- **Piano hinge**: AMIG's Mod. 2, 1020 × 32 mm, steel (18419), from AMIG's page and drawing: leaves 0.7 mm, knuckle 3.5 mm, holes 60 mm apart and 7 mm in from each leaf's outer edge (`pitch`, `holeIn`). It's cut to the lid's width between two holes, so the step says where. Its amazon.es listing (B01N2ZZDPU) was matched from search results naming 18419: amazon.es turned the automated reads away, so open it in a browser before trusting it. AMIG gives no screw or hole size.
- **Its screws**: Hettich's screws for piano hinges, 2.5 × 16 mm (9169523, supply `screwsPiano`), by the name and size in Hettich's own product address. That address opened another part on 6 December 2026 (a Sensys hinge, 9110696), and neither Hettich's German nor its Spanish eShop finds the ref, so the line has no link and no pack (BACKLOG).
- **Kobo's own**: the strip at the back of the top that stays is 5 cm deep (`LID_STRIP` in `src/design.js`, the same in the API's prompt): room for two screws a side into the sides and the hinge's leaf, and it keeps the lid off the wall when open. The least depth over a closed top row is the strip, the stay's longest reach forward (151 mm plus its 10 mm plate) and the front's board: 22.9 cm in 18 mm boards (`lid-fit`).

Emuca's site reads fine in a browser (its search takes a ref: `emuca.com/es/search?SearchTerm=<ref>`), but its documents download as files; Häfele's turns automated readers away.

To add a part:

1. Read it on the maker's own page, never from memory or a reseller. Every number is as the page or its family's table publishes it, in metres and kg (mm ÷ 1000); a number the page doesn't give stays `null`, and the rule that needs it falls back to Kobo's own.
2. Give it an `id` (`<maker>-<ref>`), its `kind`, `maker`, `ref`, a short `name`, its `url` (the page you read it on), `pack` (how many come in what the maker's page sells: its line says so when it links there) and `checked` (the date you read it). Where Amazon sells that exact part, add `amazon`, its listing as `https://www.amazon.es/dp/<ASIN>` (one a length for runners, `null` for a length it hasn't got), `amazonPack` (how many come in that listing: pairs for runners; leave it out where the listing doesn't say) and `amazonChecked`, the date. Only a listing whose page names the same ref (its title, model number, part number or item type) counts: a listing under a shop's own code (Hettich France's CUA…) or a colour the ref doesn't say isn't exact. Check them again now and then: listings come and go.
3. Its numbers by kind:
   - **runner**: `type` (a key of `RUNNERS` in `app-data.js`: one part per kind), `lengths` (each it's sold in), with `refs`, `urls` and `amazon` in the same order when each length has its own (a pair sold as a left and a right: `"<left> + <right>"`); `gap` (the room each side between the drawer and the cabinet), `railH`, `load`; `minInside` (the depth inside the cabinet each length needs, behind the fronts) where the maker gives it; for runners under the drawer, `sides` ([thinnest, thickest] drawer side) and `shorter` (how much shorter than the runner the drawer is; 1 cm when not given).
   - **leg**: `h`, or `adjust: [lowest, highest]`; `load`.
   - **castor**: `wheel` (its diameter), `h` (the height it adds), `load` (each), `brake`, `swivel`. A kit of four sold as one, some with brakes, has `brakes` (how many) and `pack: 4` instead of `brake`: Kobo buys one kit and puts the braked ones at the front.
   - **handle**: `centres` (between its holes), `len`, `proj` (how far it stands out). **knob**: `dia`, `proj`.
   - **hinge**: `type` (a key of `HINGES` in `app-data.js`: soft, plain or push; one part per kind), `cup` (the cup's diameter), `cupDepth`, `boring` ([least, most] from the cup's edge to the door's), `door` ([thinnest, thickest] door it takes), `angle` (how far it opens, in degrees), `plate` (true when its plate comes with it; else `plateRef` and `plateUrl`); a centre hinge for folding doors is `type: "fold"` with `cups: 2` (a cup in each leaf, no plate). **latch**: `type: "push"`, `len`, `adjust`, `magnet`. **stay** (a flap's, one part): `load` (`one` and `two`: [least, most] kg·cm one stay and a pair hold, the flap's height in cm times its kg, halved), `door` ([thinnest, thickest] flap), `minHeight`, and `refs` (`left`, `right`) when sold as a pair; a lid's (`type: "lid"`, one part): `angle`, `door` ([thinnest, thickest] lid), `lidHoles` and `lidIn`, `sideHoles`, `sideDown`, `pivotDown` and `plate` (from the hinge line and the lid, as its sheet draws them), and `chart` (`kg`, and the lid's height in cm `one` stay and `two` hold at each). **piano** (one part): `len` (as sold), `width` (open), `leaf`, `knuckle`, `pitch`, `holeIn`, `cut: true` when it's cut to length; its screws are a part of kind `screw` with supply `screwsPiano`.
   - **led**, one part per `type`: a `strip` has `volts`, `wPerM`, `lmPerM`, `kelvin`, `tones` (its maker's ref for each of warm, neutral and cool it comes in), `cutEvery`, `reel` (metres), `dimmable`; a `profile` `w`, `h`, `len` (a bar) and `endCapsRef`; a `driver` `volts` and `byWatts` (each size's ref, by its watts); a `switch` `volts` and `maxW`.
4. Run `npm test`: `infra/test/hardware.test.mjs` checks the library's shape. A kind with no part in it keeps Kobo's old generic rule (runners every 5 cm from 20 to 60, legs any height, castors 6 cm, any knob, hinges for doors 16 mm and up, any maker's centre hinges, a flap's stays by Emuca's numbers (one up to 70 kg·cm, a pair up to 140, flaps 30 cm high and up), a 24 V strip of 9.6 W a metre cut every 5 cm, and no limit on the watts without a driver to check against).

The typical sizes in the same prompt (TYPICAL SIZES: bedside tables, chests of drawers, bookcases and TV benches) come from IKEA España's catalogue, `src/data/ikea-es.json`, worked out when the API starts: what IKEA sells, as facts, never its booklets.

Specs are converted between units of the same kind (`mm`, `cm`, `m`; `ml`, `L`), so a vendor can type a width in cm or mm. Rows with a name and unit the type doesn't know are kept and shown, but nothing reads them.

## What it can carry

How it's made's Load look and two of `designChecks`' checks (`sag`, `drawer-load`) sum what each part of Kobo's cabinets carries, as woodworkers' shelf calculators do: no finite elements, and nothing about the joints (nobody publishes how stiff a screw in chipboard is, so a stress map of them would look precise and be wrong). Only Kobo's own cabinets, whose every board, thickness, span and runner it knows, and the KALLAX, by IKEA's own numbers. Any other shop's piece is a box with a size: it isn't tested.

- **A shelf** (`shelfSag` in `src/hardware.js`) is a board resting on its two ends, the sides, under what goes on it and its own weight: sag = 5wL⁴/384EI, with I = bt³/12. Span counts most: twice as wide sags 16 times as much. Left loaded for months it creeps: the sag times (1 + k_def). The top, the shelves, the shelves behind doors and the bottom of a piece on legs or castors carry; a board under a drawer carries nothing (the drawer hangs on its runners), and a bottom on a plinth or the floor is held all along.
- **The boards' numbers** (`BOARD_BEND`, beside their density `BOARD_KG_M3`): E, the mean bending stiffness, and k_def indoors in a heated room (Eurocode 5's service class 1).
  - E: pine 8000 MPa, C16 in EN 338 (the low end of graded softwood; C24 is 11000, but furniture pine isn't graded); birch plywood 10000, UPM's WISA birch 18 mm along the face grain (10048); MDF 3000, MDF.LA 12–19 mm in EN 12369-1; melamine-faced chipboard 1600, the least EN 312 allows a P2 board at 13–20 mm (Kastamonu's P2 sheet; P4 is 2900 in EN 12369-1, so most boards are stiffer); OSB 4930, OSB/3 in EN 12369-1; hardboard 5000, HB.HLA2 3.5 mm or less in EN 12369-1.
  - k_def (Swedish Wood, "Design of timber structures", volume 2, table 9.1, from Eurocode 5): solid timber 0.6, plywood 0.8, OSB/3 1.5, particleboard (P4, P5), MDF.LA and hardboard 2.25. Melamine-faced board takes P4's.
- **When a sag is too much** (`sagVerdict`, the owner's rule to write): until then, the shelf calculators' line (the Sagulator's 0.02″ a foot, 1/600 of the span) is about where people start to see a sag. Up to it months on is green, up to twice it amber, more red, and `sag` names the longest shelf that isn't red.
- **What goes in it** (`LOAD_USES`, the Load card's chips): books 30 kg a metre of shelf and 0.6 kg a litre of drawer (a metre of hardbacks 24 cm tall and 22 cm deep is about 50 litres of book), plates and glasses 25 kg and 0.5, clothes 8 kg and 0.25, light things 5 kg and 0.1. Kobo's estimates, the owner's to change. A piece with drawers opens on clothes, any other on books, until someone picks one.
- **A drawer** (`drawerHolds`): the litres inside its box full of what goes in it, plus its box and front, against its runners' `load` (`hardware.json`, from Hettich's pages). Up to 80% of it is green, up to all of it amber, more red (`carryVerdict`) and the `drawer-load` warning; runners whose maker gives no load aren't judged. It replaced the 40 cm limit on a drawer's height, which had no source (5 December 2026).
- **The KALLAX** (`KALLAX_CARRY` in `src/kits.js`): IKEA says 13 kg a shelf (a cube's floor) and 25 kg on its top (its product pages, "Max. load/shelf", and its support article on KALLAX). Kobo puts what goes in it across a cube's width and the top's, against those.

## Fixings, supplies and tools

What How it's made says to buy besides boards and the hardware library's parts (`SUPPLIES` and `TOOLS` in `src/kits.js`): the screws, pins, glue, filler, sandpaper, finish, wall screws and plugs, and the tools. Each is one product, its own amazon.es listing (`/dp/<ASIN>`), never a search (the owner, 3 December 2026): a search for wood screws 4 × 40 shows whatever Amazon pushes, 4.5 × 40 among them. Each entry holds the listing and what that product is ("fischer Power-Fast II wood screws, 4 × 40 mm, 200 in a box"): How it's made shows it under the line's own name ("Wood screws, 4 × 40 mm · about 24 · fischer…"), and the Catalogue (Wood and tools) names its card after it. Knobs, handles and castors are the library's own parts and listings (`hwBuy`). The legs have none yet (BACKLOG, "Legs"), so their line has no link and the Catalogue no card; a runner of a kind the library lacks has no link either.

To pick one: on amazon.es, a product whose own details (Size, Number of Pieces) say the size the line asks for, in stock, well reviewed, sold or sent by Amazon where there's a choice, read on its own page rather than in the search results. All were read so on 3 December 2026. Recheck them now and then, as listings come and go (the 3.5 × 25 mm screws were down to their last five that day), and change the ASIN and the description together.

Added on 4 December 2026, with the screws and holes each part is drilled with:

| Line | Product | Amazon | Why |
| --- | --- | --- | --- |
| Anti-tip kit (`antitip`) | TOX Kipp-Stopp 01160130: 2 brackets, 2 plugs, 2 wall screws 5 × 60, 4 screws 4 × 16, 2 washers; sold by Amazon, about €2.60 | B0C37HP687 | A piece more than three times as tall as it's deep and over 90 cm (`tipsOver`) is fixed to the wall, one kit up to 1.2 m wide (`WALL_ONE`), two over. TOX gives no measurements of the bracket, so the 3D draws it roughly |
| Wood screws 3.5 × 30 (`screws30`) | fischer Power-Fast II, 3.5 × 30 mm, 90 in a pack | B08GM2S1NT | A drawer's front screwed through an 18 mm box front: a 25 mm screw would bite only 7 mm. Boards under 17 mm keep the 3.5 × 25 |
| 8 mm masonry bit (`TOOLS.masonry`) | none yet | — | For the anti-tip kit's plugs. No one listing checked, so the line has no link (BACKLOG) |

### Where the fittings are screwed (5 December 2026)

Every fitting on Kobo's cabinets is screwed where its maker's own drawing puts it, read into `hardware.json` (`holesChecked`, and the fields its `about` names) and drawn on each part's drawing as a blind pilot (kind `fit`, its bit from the screw: "The screws' holes" below; letter Z, Z1/Z2/Z3 when there are more sizes) or, where the screws come with the part, as a mark. No number is Kobo's own except where this says so.

- **Runners** (Hettich): each length's holes on the box side (`cabinetHoles`) and on the drawer side (`drawerHoles`), from Hettich's 2025 catalogue tables and each runner's own assembly sheet, measured from the front edge for a front laid on. Kobo's fronts sit inside the box, so Kobo adds the front's thickness to the box side's holes; the drawer side's are measured from the drawer box's front, which doesn't move. The wood screw goes 9 mm in front of each of Hettich's system holes (`screwBefore`), along the line the sheet gives (`screwLine`): the KA runners on the rail's centre, 23 mm above its lower edge, the rollers 11 mm above the drawer side's lower edge, the Quadro (hidden) 9.5 mm above the bottom's underside; the rail's front 2 mm behind the front edge (`railFront`). Where the catalogue and a sheet disagree, the sheet wins: the KA 4532 Silent at 30 cm (drawer: 37 and 229 mm on the sheet, 208 in the catalogue) and the push-to-open at 70 cm (box: 517 mm on the sheet, 581 in the catalogue). The rollers' drawer part isn't dimensioned anywhere, so its screws go in its own holes and Shopping says "about".
- **Hidden runners** (Quadro): no drawer part; a 6 mm hole 10 mm deep in the bottom's back edge for each runner's rear pin, 7 mm in from the side's inside face and 11 mm up from the bottom's underside (`rearPin`), and Hettich's front locking devices (9144597, a left 9144830 and a right 9144841, five pairs a pack), each with two 3.5 × 20 mm screws 26 and 74 mm from the side's inside face, 7.5 mm behind the box's front. Hettich's sheet also cuts a notch in the drawer's back for a back that reaches below the bottom; Kobo's drawer back stands on the bottom, so Kobo reads it as not needed. That's Kobo's reading of the drawing, not Hettich's word.
- **Hinges** (Emuca's technical drawings, `10115.PT01` for the X91 family): two screws 48 mm apart, 6 mm from the cup's centre away from the hinged edge (`screws`), on the soft-close X91 (1011507) and the push X91N (1044207); their plates two holes 32 mm apart on a line 37 mm from the box's front edge (`plateHoles`; the push hinge's plate is 1041507). The X91N with a spring (1011207) has the same cup, but its plate's drawing wasn't read, so its plate keeps a mark. Hettich's centre hinge (46787): two screws 52 mm apart, 5.5 mm from each cup's centre.
- **Push latch** (Emuca 1900521): its holes 12, 37, 44 and 64 mm back from the box's front edge, with a 2 mm gap to the door; its screws come with it, so they're marks.
- **Castors** (Emuca): the plate's four holes on a square, 32 mm a side with 4.5 mm holes on the 50 mm kit (2036221), 45 mm with 6.5 mm holes on the 60 and 75 mm kits (2041721, 2036321); their screws come with them, so they're marks. A castor height no kit has keeps one mark at the plate's centre.
- **LED profile** (Emuca 5148762): drilled through its base with a 5 mm bit (`drill`); Emuca gives no spacing, so the screws are spaced like the box's (`screwSpots`, Kobo's rule).
- **Legs and stays**: the library has no legs (BACKLOG, "Legs"), so the bottom has a mark where each plate's centre goes, 5 cm in from the edges; the stays go on with their own template, so their screws aren't drawn.
- **The screws**: one size, 3.5 × 16 mm countersunk, for all of them. The rollers' sheet asks for exactly that; the KA and Quadro sheets ask for 4 mm screws, and a 3.5 holds in their holes with less grip. Into an 18 mm side 16 mm leaves 2 mm of board. The pilot (`fitPilot` in kits.js): its bit from the screw (`pilotBit`, below); how deep is the owner's rule to write (TODO(owner)): until then as deep as the screw goes less the fitting's 2 mm, stopping at least 4 mm short of the far face (14 mm in an 18 mm board), as no fitting's page Kobo links gives its thickness under the screw.

| Line | Product | Amazon | Why |
| --- | --- | --- | --- |
| Wood screws 3.5 × 20 (`screws20`) | none yet | — | The hidden runners' locking devices. No one listing checked, so the line has no link (BACKLOG) |
| The screws' bits (`TOOLS.bits`) | none yet | — | Named by the sizes the piece's holes take ("Wood drill bits of 2, 2.5, 4 and 4.5 mm, and a countersink" for the bedside table), the ones without a listing of their own (`BIT_DIA`: 6, 8 and 35 mm have). It replaced Bosch's 3 mm bit with a countersink (B004WO6E5K) on 6 December 2026, when the holes stopped being 3 mm. No one listing with those sizes checked yet (BACKLOG) |

### The screws' holes (6 December 2026)

The owner: "holes will always depend on the screw. there should not be ANY number hardcoded, all will depend on the elements used." Every hole's size comes from the screw or the part that goes through it, read into `hardware.json`:

- **The screws** (kind `screw`, one per `SUPPLIES` key): the Power-Fast II 4 × 40, 3.5 × 30 and 3.5 × 25 from fischer's European Technical Assessment ETA-19/0175 (2025-09-22, [PDF](https://fiproductmedia.azureedge.net/media/Certification%20Documents/ETA%20European%20Technical%20Assessment/fischer/ZD_ETAB_19-0175_EN_V5.pdf)): Table A1.1 (thread d, core d1, countersunk head dh and its height), Table B3.1 (the pre-drilling bit: 2.5 mm for a 4, 2 mm for a 3.5, the same in softwood and hardwood, for wood up to 730 kg/m³). The 3.5 × 16 (its listing doesn't name the line) and the 3.5 × 20 (no listing) have only their size: drawn with the head of the library's 3.5, drilled by Fabory's table.
- **Fabory's table** (`woodScrewHoles`, [Basic mechanics](https://www.fabory.com/group/basic_mechanics), last updated July 2026): for each wood screw's d, the pilot in softwood and hardwood and the **clearance hole**.
- **Through the first part** (kind `clear`, `clearHole`): Fabory's clearance hole for the screw's d (4.5 mm for a 4, 4 mm for a 3.5), so the thread doesn't grip that part and the screw pulls the two tight; countersunk to the head's diameter (8 mm, 7 mm), drawn as a ring. Until 6 December these were 3 mm pilots, which a 4 mm thread grips.
- **Into the next part** (kind `joint`, `jointPilot`) and **the fittings' screws** (kind `fit`, `fitPilot`): the bit is `pilotBit` (the owner's rule to write, TODO(owner); until then the maker's pilot, else Fabory's softwood column for pine and OSB and its hardwood column for the rest), as deep as the screw goes in.
- **A knob's or a handle's screw** (kind `pull`): ISO 273's medium clearance for the part's `screw` (M4: 4.5 mm; `boltHoles`, read in [IS 1821:1987](https://law.resource.org/pub/in/bis/S01/is.1821.1987.pdf), identical to ISO 273).
- **A light's cable** (kind `cable`): the smallest listed bit the plug at the cable's converter end goes through, across its corners: Emuca's MINILED cable (52049; [sheet 52049.PT01](https://d7rh5s3nxmpy4.cloudfront.net/CMP1941/files/52049.PT01.pdf)), male plug 5.1 × 5.5 mm, 7.5 mm across, so the 8 mm bit. The sheet also shows the strip needs that cable and a converter, neither included: Shopping lists the converter but not the cable yet (BACKLOG).

A screw thinner than Fabory's first row (the piano hinge's 2.5 mm; the table starts at 3) takes that row's softwood pilot, 2 mm, in every board: its hardwood one, 2.5 mm, is as wide as the screw. No source gives a pilot for it; Kobo's stand-in, in `pilotBit` (TODO(owner)).

Still Kobo's own numbers, said so in the code: how deep the fittings' pilots go (`fitPilot`, above); the X91 hinges' cup depth, 12.5 mm on the drawings, as Emuca's pages give the cup and where it's bored but not its depth; and where holes go, not how big: the screws 5 cm from each end and at most 15 cm apart (`screwSpots`), the fronts' screws 3 cm in from the corners, the cable's hole 15 mm below the board and 30 mm from the side, which screw the fronts take (`screwZ`'s 17 and 14 mm).

What the ETA doesn't cover (read again on 6 December 2026). It's written for timber construction, and none of a Kobo cabinet's box joints falls inside it, whatever the screw:

- **Into a panel's edge** (Annex D13): pre-drilled, centred in a panel at least 5 × d thick, the thread at least 6 × d in. Its table (D13.1) has values only for d of 4, 4.5, 5 and 6 mm, and only for OSB (EN 300), particleboard (EN 312), hardboard (EN 622-2) and LVL: no 3.5 mm screw, no MDF, no plywood. A 4 × 40 into an 18 mm edge fails the thickness (18 < 20 mm). Until 6 December this page said a 3.5 × 40 would pass: it fits the 5 × d and 6 × d, but the table has no value for it.
- **Into solid wood's end grain** (a pine shelf's ends, a side's top end; Annex D2 and D9): within 15° of the grain the thread must go at least min(4d / sin α, 20d) in, 80 mm for a 4 mm screw along the grain, and it holds 30 % of what it holds across the grain (kax = 0.3 at 0°). Kobo's go 22 mm in.
- **Into a panel's face** (a drawer front, from behind; Annex D12): the table's values need the thread at least 6 × d in, 21 mm for a 3.5; in solid wood across the grain, at least 4 × d (14 mm; Annex D9). A 3.5 × 30 through an 18 mm box front goes 12 mm in.

Kobo's steps glue the box's joints as well as screwing them. Kobo takes the screws' sizes and pilot bits from the ETA, which hold whatever the joint; how much a screwed joint in 18 mm boards carries isn't something it can take from it. The owner's call (6 December 2026): the box keeps the 4 × 40 in every material; a sourced furniture joint (dowels or confirmat screws) is in BACKLOG.

## Finishes

A cabinet's finish (How it's made, Parts: sanding, primer, paint, oil, varnish) buys its paint from the charts (above: a line marked `wood`) and everything else from `SUPPLIES` and `TOOLS`, with the numbers Shopping counts by in `FINISH_STUFF` (`src/kits.js`). Each was read on its own amazon.es listing and its maker's page on 4 December 2026; where a maker gives a range, Kobo counts the low end of the coverage and waits the long end, so nobody runs short or paints too soon.

| Line | Product | Amazon | Numbers (maker's page) |
| --- | --- | --- | --- |
| Primer | Bruguer Preparación Universal Acrylic, white, 750 ml (water-based) | B010VHYW1O | 12-14 m²/L; the next coat 2-5 h after with Bruguer's Acrylic enamels, at least 7 days before a synthetic one; one or two coats on sanded wood. MDF isn't named ("all porous surfaces") |
| Oil | PROA Aceite para Teca, clear, 750 ml (solvent; indoors and out, hard woods too) | B01F8YI4BY | 7-12 m²/L a coat; dry in 2 h, the next coat in 24 h. When to wipe it off is only in its data sheet |
| Varnish | Xylazel Barniz Interior al Agua, satin, clear, 750 ml (water-based polyurethane, for furniture) | B0CBVHN4SV | Dry in under 30 min, the next coat in about 1 h. Its page's coverage is broken ("\|23\| m²/L") and its coats field says 1; Kobo counts 12 m²/L and 3 coats |
| Cloths | Furniture Clinic lint-free cloths, 30 × 30 cm, 6 in a pack | B0DGGGTWK1 | For an oil |
| Roller | ProDec PRRT016: five 10 cm foam rollers, a frame and a tray | B07B4RPG3H | For primer, paint and varnish, water- or solvent-based |

The sandpaper is the pack Kobo already links (STEBRUAM, B085QCYMRY): 3 sheets of each of 14 grits, 120 to 3000, so `FINISH_GRITS` are 120, 180 and 240 and Shopping counts packs (`SAND_EACH`). It has no 80 grit.

The enamels for wood, from their makers' pages: Bruguer Dux gloss, satin and matt (synthetic, so `solvent`; no time between coats on the page), Bruguer Acrylic Multisuperficie gloss, satin and matt (water-based; none either), PROA Proalux satin, gloss and matt (water-based, the next coat in 4 h; satin and matt name furniture), PROA's synthetic enamel (24 h) and Proarapid (synthetic, "industrial naval", for iron and wood on an undercoat; 24 h). Bruguer's Acrylic pages name Preparación Universal Acrylic as the primer for new wood; Dux and PROA say only "on a suitable primer", and none names MDF.

Still only in the makers' data sheets (PDFs, not opened): the oil's wipe-off (pinturasproa.com/es/documento/1423), the varnish's coverage and coats (msp.images.akzonobel.com, `ficha_tecnica_xylazel_barniz_interior_agua.pdf`), and the Dux and Acrylic lines' time between coats (Bruguer's `ft_bruguer_dux_brillante_2023.pdf`, `i313_esmalte_dux_satinado_es_2023.pdf`, `i314_esmalte_dux_mate_es_2023.pdf` and the Acrylic ones beside them). Alternatives read the same day: Titanlux Selladora al Agua (B0DQTQFL8P, names MDF, numbers only in its PDF), Xylazel Selladora para Madera (B00NIX4YNA, solvent, the next coat in 12-24 h: no week's wait under a synthetic enamel), Rustins Danish Oil 1 L (B0B64WF6W7, made for indoor furniture, numbers only in its PDF).

## Built-in catalogues

Six vendors ship with the app, in `src/data/`: IKEA España, Servei Estació, **Kobo Paint**, **Bruguer**, **Titanlux** and **PROA**. IKEA's has the KALLAX 77 × 77 alone (`ikea-20275814`) and on its underframe (`ikea-s89442641`), which How it's made takes apart from IKEA's booklets; the room draws every KALLAX by its product id (`KALLAX` in engine.js), so those ids must stay as they are. `tools/fetch_ikea.py` keeps IKEA's up to date: run on its own it rechecks every product on the product's own page (prices updated, sizes that differ only listed unless `--sizes`) and never drops one, listing those it couldn't check for a person to decide; `--search` and `--add <kind> <ids>` grow it, sized by the same rules as the rest (its docstring has them). The offline app seeds them (`SHOP_SEEDS`, written by `build.mjs`) and the API serves them (`BUILTIN_SHOPS` in `infra/lambda/api.mjs`). An admin's own `shops/<id>` with the same id replaces one, which is how its affiliate tag is set.

Kobo Paint is **provisional**: a stand-in brand for wall paint until a paint shop's own catalogue is in Kobo. Its ten colours are the app's preset colours, matt, in 4 L tins (the paints a moulding, a painted panel or a rail can be painted with too: any shop's ready-made colours are, and their tins are counted with the walls', from the strips' front and edges); each links to a search for paints like it on Amazon (`amazon.es`), so every Kobo Paint link can earn a commission once an admin adds Amazon's tag and its disclosure in Settings. It keeps `priceOnSite`, as Amazon's rules require, so it shows no prices. The How it's made view's fixings, supplies and tools are one Amazon listing each ("Fixings, supplies and tools", above; and its tools and its fixings and supplies are also in the Catalogue, under Wood and tools: `toolProducts` and `fixingProducts`, with refs `shop:kobo-paint:tool-<key>` and `shop:kobo-paint:fixing-<key>`) (its boards come from the catalogue; its runners, castors, handles and knobs are the hardware library's parts, each linking to its own Amazon listing, or to its maker's page where Amazon has none), under Kobo Paint's vendor (`shop:kobo-paint:workshop`) so they show no prices; Amazon's programme in Settings tags them by their website, whatever their vendor, so they can move when a workshop vendor exists. Now that Bruguer's and Titanlux's charts are in, Kobo Paint can go once nothing needs its ten colours: remove it from `src/data/`, `build.mjs` (`SHOPS`) and `BUILTIN_SHOPS` (homes keep their copies of its paints).

**Bruguer** (`bruguer.json`, 525 colours) and **Titanlux** (`titanlux.json`, 852) are the brands' own charts, copied on 27 November 2026 from what they publish: names, codes and screen colours as the brands give them, so a colour on a screen is only close (each `about` says to check a tester).

- Bruguer's colour chart, the 384 colours of its Máquina Mix colour wall (`bruguer.es/es/carta-de-colores`), mixed in the shop: each links to the colour's page on Bruguer's site (its products in that colour, where to buy). No code: shops find them by name.
- Bruguer Elegance (28 colours, extra matt, 12 m²/L, one coat, 4 L counted; from `bruguer.es/es/elegance`). Each links to its own 4 L tin on Amazon.
- Bruguer's colour cards (the PDFs its chart page links): Dux synthetic enamel (gloss 27, satin 13, matt 2), Acrylic Multisuperficie (gloss 16, satin 24, matt 16; 750 ml, white and satin black in 4 L) and tile paint (15; gloss, 8 m²/L, one coat, from Bruguer's page for it, `bruguer.es/es/productos/pintura-azulejos`, read on 3 December 2026). Their colours are the cards' swatches; Kobo counts 750 ml tins for Dux and tile paint, which the cards don't give. Each links to its own tin on Amazon, else to Bruguer's page for the range.
- Titanlux's Carta Premier (852 colours, codes TP-1 to TP-…; from its colour finder, `titanlux.es/es/encuentratucolor`), mixed in the shop and asked for by code, named by the finder's family ("Piedra TP-18"). The link opens the colour finder.

Which link a colour gets, never a search (the owner, 3 December 2026: "only specific items"; `infra/test/catalog.test.mjs` checks it):

- Ready-made (Elegance, the enamels, tile paint: 141 colours): that colour's own listing on amazon.es (`links`, `/dp/<ASIN>`), which earns with Amazon's programme in Settings. 130 have one, in the tin size Kobo counts where Amazon has it, else in the size Amazon sells (Acrylic's satin Avellana and gloss Bermellón and Dux's gloss Verde Mayo, Gamuza and Gamuza Oscuro only in 250 ml; Acrylic's gloss white in 2.5 L, not 4). The other 11, all Dux (gloss Azul Luminoso, Azul Cobalto, Verde Carruajes and Pardo; satin Blanco Hueso, Rojo Amapola, Burdeos, Marrón Tenerife, Verde Carruajes, Azul Cobalto and Negro), weren't found on Amazon, so they link to Bruguer's page for the enamel (the range's `link`: `bruguer.es/es/productos/esmalte-dux-brillante` and `…/esmalte-dux-santinado`, Bruguer's own spelling).
- Mixed in the shop (Bruguer's chart and Titanlux's Carta Premier: 1,236): the brand's own page, which shows where to have it mixed; no shop online sells them ready-made. Where a RAL colour Amazon sells is close enough, the card also offers that tin in its place ("RAL", below).

How the listings were found, on 3 December 2026, so they can be checked again: Elegance and the Acrylic enamels are one family each on Amazon, and one listing's page holds the whole list of colours and sizes (`dimensionValuesDisplayData` in its HTML: ASIN → colour, size, finish), with each colour's price for the size on show in its colour picker ("N options from €…" when only other sellers have it). Dux and tile paint are one listing per colour, found by their Spanish names ("Esmalte Sint Br Verde Mayo B.Dux", "Dux Sat.Laca …"); Amazon's own search misses some it has, so a colour not found isn't proof it isn't there. Amazon shows the names machine-translated to English: the Model Name in the product's details settles which is which ("SAT.WHITE ROTO" is Blanco Roto, "SAT.WHITE BONE" Blanco Hueso, both called off-white), and its size "1 ml" is a broken label for 750 or 250 ml, so read the page. Listings come and go: recheck them now and then, and replace a dead one with the same colour's other size before falling back to Bruguer's page.

Bruguer's other ready-made ranges (Colores del Mundo, Ultra Resist, Chalky Finish) and Titanlux's ready-made enamels aren't in yet: their colours are only on the brands' internal pages or files their sites ask robots to leave alone.

**PROA** (`proa.json`, 50 tins in 37 RAL colours, read on 4 December 2026) is the Spanish maker's enamels that Amazon sells ready-mixed to a RAL code, one listing per colour and size: Proalux, water-based (satin 10 colours, gloss 4, matt 1), the synthetic gloss enamel (22) and Proarapid, a quick-drying gloss for industry and boats (13). They are enamels for furniture, doors, radiators and metal, not wall paints, and each range's `about` says so. A colour's name and screen colour are RAL's (`ral.json`, below), its code "RAL nnnn", and its link its own listing: the 750 ml tin, else the 4 L one where Amazon sells only that (a fifth `4` on the row). Coverage is the low end of PROA's own pages (`pinturasproa.com/es/p/proalux-satinado`, `…/proalux-brillo`, `…/proalux-mate`, `…/esmalte-sintetico-proa`, `…/esmalte-proarapid`: Proalux 10 to 12 m²/L a coat, the synthetic enamel 14 to 18, Proarapid 9 to 13); the pages give no number of coats, so Kobo counts its usual 2. Each range's `link` is PROA's page, a fallback no colour uses today. Left out: PROA's white and Grey Pearl (not RAL codes), and Proarapid listings sized "1 ml" (RAL 1023, 3001, 6001, 6005, 6009 and 9005; Amazon's broken label for 750 or 250 ml) until a page says which. `amazonChecked` on each range is the day its listings were read; recheck them as Bruguer's.

## RAL

RAL Classic is a colour standard most paint shops can mix, and many enamels are sold by it. `src/data/ral.json` holds its 194 flat colours (code, English name, a screen colour), read on 4 December 2026 from Wikipedia's "List of RAL colours" (CC BY-SA 4.0, its `source` and `licence` say so); its pearl, luminous and aluminium colours are left out, as one screen colour can't stand for an effect. RAL's own cards are the reference: a screen only comes close. `build.mjs` inlines it as `RAL`, and `ralMark` (`src/catalog.js`) marks every paint in the catalogue each time it's built (`allProducts`):

- A paint whose colour code is a RAL ("RAL 7016", PROA's) is that RAL (`ral.exact`), shown on its picture.
- Any other paint, any vendor's, a shop's own too, gets the nearest RAL when it is within `RAL_NEAR` (ΔE00 5, below): the Catalogue's card says "≈ RAL 7035 Light grey", and search finds it by "RAL 7035" or "RAL7035" (the Catalogue and the paint pickers). A search that names a RAL lists the paints that are it first. On 4 December 2026: 202 of Bruguer's 384 mixed colours, 293 of Titanlux's 852 and 100 of the 141 ready-made.
- A paint whose link isn't on Amazon (Bruguer's and Titanlux's mixed colours, eleven Dux colours) also gets `standIn`: the nearest RAL colour Amazon sells, when it is within `RAL_STAND_IN` (3). Amazon sells a RAL when a paint's code is that RAL and its link is an Amazon listing; where several lines sell it, the first listed wins (PROA's water-based Proalux before its solvent enamels). The Catalogue's card, the shopping list and the wall's paint show it under the paint's own link: "Not on Amazon. The nearest RAL there: RAL 3003 Ruby red, PROA synthetic enamel, gloss ↗" (`RalStandIn`, ui/pages/catalogue.jsx), and its disclosure when the link earns. On 4 December 2026: 17 of Bruguer's mixed colours, 15 of Titanlux's and one Dux colour. The owner's call (4 December 2026: "Use RAL until we find the equivalent in Amazon"); when a colour's own tin turns up on Amazon, its own link wins and the stand-in goes.
- Close is CIEDE2000 (ΔE00) between the two screen colours in CIELAB: about 1 is seen only side by side and by a trained eye, 2 to 3 side by side, over 5 it's another colour. `RAL_STAND_IN` is the owner's: strict, 3, so a stand-in is close side by side (4 December 2026, "Keep it strict (3)"; 5 would have given 159 stand-ins, many visibly another colour). `RAL_NEAR` is a default (BACKLOG.md, "Choices with a default in place"). CIEDE2000 is slow, so `ralNearest` weighs only the 12 RAL colours nearest by plain Lab distance; for every built-in colour within `RAL_NEAR` that is the same answer as weighing all 194 (`infra/test/catalog.test.mjs` checks it), in a tenth of the time (about 1,400 paints in tens of milliseconds).

## Old shop documents

Shops saved before this (products with `kind`, `w`, `d`, `h`, `paint`, `wallpaper` or `moulding`, and their own `price` and `url`) are read as products plus one offer each. The built-in IKEA and Servei Estació catalogues are still in that format. A product keeps the reference `shop:<vendorId>:<productId>`, so rooms that already use it still find it.
