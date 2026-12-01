# The catalogue: vendors, products, offers

Everything Kobo can put in a room, on a floor or on a wall comes from a **vendor**: a shop, a brand or a marketplace (Servei Estació, Bruguer, Titanlux, IKEA, Amazon). Code: `src/catalog.js`.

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

- `hosts`: the website's domain (`amazon.es`), which covers its subdomains (`www.amazon.es`). Every link to it gets the programme's tracking, whichever vendor's product it is: Kobo Paint's, the tools', Bruguer's enamels' Amazon searches all take the one Amazon tag.
- `mode: 'param'`, `param`, `value`: a parameter added to each link (Amazon's `tag=yourtag-21`).
- `mode: 'wrap'`, `template`: each link goes through a network's deep link, the product's link URL-encoded where the template says `{url}` (Awin, CJ, Impact, Tradedoubler).
- `mode: ''`: no tracking yet (a programme can still keep prices on the site).
- `disclosure`: the wording shown with those links (a network may require its own, as Amazon does).
- `priceOnSite`: the shop's rules keep prices on its own site (Amazon allows prices only from its own API). Products linking there show no price, say so, and stay out of shopping totals. A vendor can also say it of itself (`priceOnSite` on the vendor: Kobo Paint, Bruguer and Titanlux do, as none of them has prices to show).

Rooms keep plain links. The tracking is added when a link is drawn (`buyLink` in `src/catalog.js`, `CatShopLink` in `src/ui/pages/catalogue.jsx`), so changing an ID in Settings reaches every room already made. Tracked links are marked `rel="sponsored"`, and the disclosure is shown wherever one is on screen: under the Catalogue, Add furniture and the Shopping list, and under a single link in a piece's panel or a wall's paint, paper or moulding.

Before Settings, a vendor carried its own tracking (`affiliate: { mode, template | param, value, disclosure }` in its document). That still works for links to a website no programme covers; where a programme covers it, the programme wins. The vendor form no longer edits it.

On the API: `GET /api/settings/{id}` (anyone) and `PUT /api/settings/{id}` (admins), for the ids in `SETTINGS` (`infra/lambda/api.mjs`).

## Types: how a product becomes something the app can use

`TYPES` in `src/catalog.js` is the only place that knows what a moulding or a tin of paint is. Each entry has:

- `label` and `group` (`furniture` goes in rooms; `floor` is laid in a room; `wall` goes on walls)
- `sold`: the units it can be sold by, the first being the default
- `specs`: the rows the editor starts with (`key`, `label`, `unit`, `need`, `options` for a choice)
- `view(product, price)`: turns specs into the shape the 3D and the sums use (`w`, `d`, `h` for furniture, `moulding: { face, depth, len, shape }`, `paint: { tinL, coverage, coats }`, `flooring: { tile, width, pack, surface }`…)

The rest of the app never reads specs directly: it asks `allProducts()`, which goes through each type's `view`. To add a type (boards, tools, tiles), add an entry to `TYPES`, and only add 3D or sums if the type needs them.

## Colour charts (ranges)

A brand's whole colour chart would be thousands of products, too many to send as products: a vendor document keeps it as `ranges[]`, and the app turns each colour into a paint product and its offer when it reads the vendor (`cleanVendor`, `rangeProducts` in `src/catalog.js`). A range is colours that share everything but the colour:

- `id` (lowercase, up to 16 characters), `line` (shown after the brand: "Bruguer Dux enamel, gloss"), `about`, `finish`, `tin` (L), `coverage` (m²/L), `coats`.
- `link`: where each colour's link goes, a pattern with `{id}`, `{code}`, `{slug}` (the name as a page address: "Rojo Inglés" is `rojo-ingles`) and `{q}` (the name as search words).
- `colours`: rows of `[id, name, code, hex]`, and a tin size (L) fifth when that colour comes in another (Acrylic's white in 4 L).

A colour's product is `shop:<vendor>:<range id>-<colour id>` (`shop:bruguer:mix-1659923`, `shop:titanlux:tp-18`). Saving the vendor writes its ranges back, not the products. At most 30 ranges and 4,000 colours a vendor. The paint pickers and the Catalogue sort paints into colour families from their colours (`paintFamily` in `src/fits.js`), so every brand's chart filters the same way, and draw them 48 at a time.

## Flooring

A flooring product (parquet, laminate, tiles, stone, vinyl, linoleum, cork, microcement, carpet) has a picture taken straight down and cut so it tiles, the width of floor that picture shows (`repeat`), how much one pack covers (`pack`, optional) and its surface (`FLOOR_SURFACES`). The surface sets how the floor takes the light in 3D (glazed tiles shine, carpet is matte) and whether the room's note suggests more extra for diagonal or herringbone laying (only for floors laid in pieces: wood, tiles, vinyl). A room keeps a copy in `room.flooring`, with its own extra for cuts (10 % to start); the built-in floors (`room.floor`) are what a room has without one. The shopping list adds up every room laid with the same flooring: floor area plus each room's extra, in whole packs, or in m² to a tenth when there's no pack size.

## Boards

A board (type `board`) is wood to make things from: a sheet's `length`, `width` and `thickness` (mm), its `material` (pine, birch plywood, MDF, melamine-faced board, OSB, hardboard) and whether the shop `cut`s it to size. It's sold by the sheet, or by the m² (a sheet is then its area at that price). Wood shops list their boards like any other product, under "To build with" in the product form. Until one does, Kobo's basic boards stand in (`BASIC_BOARDS` in `app-data.js`: pine, birch plywood and MDF at 18 mm, hardboard at 3 mm, 2440 × 1220 mm), with no price and no link, like the basic furniture. How it's made cuts its cabinets from the boards chosen in it (`assembly.js`), which stay with the piece (`p.make`): the board's thickness sets the parts' sizes, its sheet the cut plan, and its price the cost.

Specs are converted between units of the same kind (`mm`, `cm`, `m`; `ml`, `L`), so a vendor can type a width in cm or mm. Rows with a name and unit the type doesn't know are kept and shown, but nothing reads them.

## Built-in catalogues

Five vendors ship with the app, in `src/data/`: IKEA España, Servei Estació, **Kobo Paint**, **Bruguer** and **Titanlux**. IKEA's has the KALLAX 77 × 77 alone (`ikea-20275814`) and on its underframe (`ikea-s89442641`), which How it's made takes apart from IKEA's booklets; the room draws every KALLAX by its product id (`KALLAX` in engine.js), so those ids must stay as they are. The offline app seeds them (`SHOP_SEEDS`, written by `build.mjs`) and the API serves them (`BUILTIN_SHOPS` in `infra/lambda/api.mjs`). An admin's own `shops/<id>` with the same id replaces one, which is how its affiliate tag is set.

Kobo Paint is **provisional**: a stand-in brand for wall paint until a paint shop's own catalogue is in Kobo. Its ten colours are the app's preset colours, matt, in 4 L tins (the paints a moulding, a painted panel or a rail can be painted with too: any shop's ready-made colours are, and their tins are counted with the walls', from the strips' front and edges); each links to a search for paints like it on Amazon (`amazon.es`), so every Kobo Paint link can earn a commission once an admin adds Amazon's tag and its disclosure in Settings. It keeps `priceOnSite`, as Amazon's rules require, so it shows no prices. The How it's made view's fixings and tools (assembly.js) are Amazon searches too (and its tools and its fixings and supplies are also in the Catalogue, under Wood and tools: `toolProducts` and `fixingProducts`, with refs `shop:kobo-paint:tool-<key>` and `shop:kobo-paint:fixing-<key>`) (its boards come from the catalogue; its drawer runners search for the chosen kind at their length, such as soft-close runners of 550 mm), under Kobo Paint's vendor (`shop:kobo-paint:workshop`) so they show no prices; Amazon's programme in Settings tags them by their website, whatever their vendor, so they can move when a workshop vendor exists. Now that Bruguer's and Titanlux's charts are in, Kobo Paint can go once nothing needs its ten colours: remove it from `src/data/`, `build.mjs` (`SHOPS`) and `BUILTIN_SHOPS` (homes keep their copies of its paints).

**Bruguer** (`bruguer.json`, 525 colours) and **Titanlux** (`titanlux.json`, 852) are the brands' own charts, copied on 27 November 2026 from what they publish: names, codes and screen colours as the brands give them, so a colour on a screen is only close (each `about` says to check a tester).

- Bruguer's colour chart, the 384 colours of its Máquina Mix colour wall (`bruguer.es/es/carta-de-colores`), mixed in the shop: each links to the colour's page on Bruguer's site (its products in that colour, where to buy). No code: shops find them by name.
- Bruguer Elegance (28 colours, extra matt, 12 m²/L, one coat, 4 L counted; from `bruguer.es/es/elegance`). Each searches Amazon for it.
- Bruguer's colour cards (the PDFs its chart page links): Dux synthetic enamel (gloss 27, satin 13, matt 2), Acrylic Multisuperficie (gloss 16, satin 24, matt 16; 750 ml, white and satin black in 4 L) and tile paint (15). Their colours are the cards' swatches; Kobo counts 750 ml tins for Dux and tile paint, which the cards don't give. Each searches Amazon for it.
- Titanlux's Carta Premier (852 colours, codes TP-1 to TP-…; from its colour finder, `titanlux.es/es/encuentratucolor`), mixed in the shop and asked for by code, named by the finder's family ("Piedra TP-18"). The link opens the colour finder.

Which link a colour gets: where Amazon sells it ready-made (Elegance, the enamels, tile paint: 141 colours), an Amazon search, which earns with Amazon's programme in Settings; where it's mixed in the shop (Bruguer's chart and Titanlux's Carta Premier: 1,236), the brand's own page, which shows where to have it mixed, as an Amazon search would only show other paints. Each range's `link` pattern decides it for all its colours.

Bruguer's other ready-made ranges (Colores del Mundo, Ultra Resist, Chalky Finish) and Titanlux's ready-made enamels aren't in yet: their colours are only on the brands' internal pages or files their sites ask robots to leave alone.

## Old shop documents

Shops saved before this (products with `kind`, `w`, `d`, `h`, `paint`, `wallpaper` or `moulding`, and their own `price` and `url`) are read as products plus one offer each. The built-in IKEA and Servei Estació catalogues are still in that format. A product keeps the reference `shop:<vendorId>:<productId>`, so rooms that already use it still find it.
