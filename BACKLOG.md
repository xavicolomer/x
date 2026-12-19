# Backlog

Everything left to do on Kobo, in one list, checked against the code on 2 December 2026. It replaces HANDOFF.md (21 November).
PRODUCT.md stays the record of what's live and what isn't built; this file is the order of work. When something is done, delete
its line here in the same commit.

## 1. Bugs

- A home has no address (found on the live site, 11 December 2026): opening Kobo's example baby's room from Explore left the address
  at `#explore`, and going to `#compare=drill-drivers` left the room open on top of the comparison. On a phone, Back can't close
  a home, and nobody can send a link to one. The studio is state, not a route (`router.jsx` has none for it): a published home
  needs its own address, as a guide has `#piece=`.
- The homes' cleaners (app-data.js: `cleanProduct` and the others under `cleanHome`) still test 29 patterns as `re.test(v || '')`, and
  `cleanProduct` looks a kind up as `KINDS[p.kind] || MATERIALS[p.kind]`: a published or shared home whose piece is `kind: "toString"`,
  or has its colour in an array, keeps it, and opening that home may break. It breaks one home, not everyone's catalogue, as the same
  mistake in the shops' cleaners did until 15 December 2026. The fix is the shops' (CLAUDE.md, Rules): `strIs` and `hasKey`, with a test
  that feeds a home those values.

New home's starters are checked for pieces in a door's swing, against a radiator or on each other (`infra/test/starters.test.mjs`).

## 2. Housekeeping

The `kobo-mui` worktree is gone (4 December 2026); its branch, `mui-rewrite`, is merged (76762e6) and kept locally.

## 3. Choices with a default in place

Each works today. The comment above each function sets out the options.

| What it decides | Where | What it does now |
| --- | --- | --- |
| Which IKEA fabric is a velvet, a bouclé or a linen (none yet: every IKEA sofa but one draws as a plain weave) | `FABRICS`, `tools/fetch_ikea.py` (then `--fabrics`) | Empty |
| How an IKEA variant's surface reads (velvet, bouclé, foil with a grain or without) | `surface_of`, `tools/fetch_ikea.py` | The first of IKEA's words that matches: piel → leather, terciopelo → velvet, bouclé/chenilla/pana → textured, lino → linen, else a weave; alto brillo → gloss, chapa → veneer, efecto → print, lámina → foil, madera maciza → wood, pintura → matte, acero → metal |
| Explore's ranking (Top) | `topScore`, `src/social.js` | An unrated project counts as three ratings of 3.5 stars; newer projects get no lift |
| Which countries start in imperial | `countryUnits`, `src/app-data.js` | The US, Liberia and Myanmar; the UK is the hard case |
| A room added while another look is open | `unseenRoom`, `src/app-data.js` | Bare in the other looks: white walls, oak floor |
| A list's cover pictures | `listCover`, `src/social.js` | The four saved last |
| A maker's offers on a card | `OfferPills`, `src/ui/cards.jsx` | Each offer with its price |
| Tools on the shopping list | `shopStartsOff`, `src/ui/guide/assembly.jsx` | Every line starts ticked |
| Where a projected light settles | `pjSnap`, `src/ui/guide/projector.jsx` | Whole centimetres, no snapping to edges |
| How much of a piece gets painted | `furnitureArea`, `src/ui/studio/props.jsx` | The top and four sides, even a back against a wall |
| How close a paint is to a RAL to say "≈ RAL" | `RAL_NEAR`, `src/catalog.js` | Up to ΔE00 5 (the Amazon stand-in is the owner's: 3; docs/CATALOG.md, "RAL") |
| How many hinges a door gets | `hingeCount`, `src/hardware.js` | Emuca's chart: 2 up to 90 cm and 8 kg, 3 to 1.6 m and 13 kg, 4 to 2 m and 17 kg, 5 to 2.4 m and 20 kg, the more of the two; past that, the door can't be hung (`hinge-count`). The owner's rule to write |
| How many stays a flap gets | `flapStays`, `src/hardware.js` | Emuca's sheet alone: one stay up to 70 kg·cm (the flap's height in cm times its kg, halved), a pair up to 140; past that the flap is too heavy (`flap-heavy`). The sheet says nothing on width (one stay holds a flap from one side, so a wide one can twist as it falls) or below 20 kg·cm (`flap-light` only warns). The owner's rule to write |
| Which faces of a cabinet its finish covers | `finishFaces`, `src/kits.js` | Both faces of the box's boards and their front edge, both faces and every edge of the fronts and doors, the back's front face, the drawers' boxes bare. It sets every tin Shopping counts, and Real draws a back or a box finished only when it counts. The owner's rule to write |
| How small a row can be dragged | `rowMin`, `src/design.js` | The checks' own limits: an open row 10 cm, a drawer 9 cm, a door row 21 cm or 10 cm round each shelf behind it, whichever is more. The owner's rule to write (should an open row keep room for something taller, a drawer its runners' rail?) |
| When a shelf's sag is too much | `sagVerdict`, `src/hardware.js` | The shelf calculators' line: up to 1/600 of the span months on is fine (green), up to 1/300 worth watching (amber), more red, and the `sag` check. The owner's rule to write (judge the day it's loaded or months on? a floor for short shelves, where a millimetre is hard to see?) |
| The bit a screw's thread goes into | `pilotBit`, `src/kits.js` | The screw maker's pilot where it gives one (fischer's ETA-19/0175: 2.5 mm for the 4 × 40, 2 mm for the 3.5s, for wood up to 730 kg/m³), else Fabory's softwood column for pine and OSB and its hardwood column for the rest (2.5 mm for the 3.5 × 16 in pine). Sets the box screws' receiving holes (`jointPilot`: as deep as the screw goes in, 22 mm for a W) and the fittings' (`fitPilot`). The owner's rule to write (the ETA's pilot in MDF, which is denser than its 730 kg/m³? Fabory's hardwood column, wider than the screw's core? mdf-info.eu's 85–95 % of the core?) A screw thinner than Fabory's first row (the piano hinge's 2.5 mm; the table starts at 3) takes that row's softwood pilot, 2 mm, in every board, since its hardwood one is as wide as the screw: Kobo's stand-in, no source |
| How many stays a lid gets | `lidStays`, `src/hardware.js` | Emuca's 90° chart for the Elbow alone: one stay up to its line for the lid's weight (110 cm high at 1 kg down to 11 cm at 10 kg; under 1 kg read as 1 kg), two up to theirs, none past them or past 10 kg (`lid-stays`). The chart says nothing on width: an 80 cm lid gets one stay, on its right side. The owner's rule to write |
| How deep a closed compartment under a lid may go | `lidWell`, `src/design.js` | Kobo's stand-in, from no source: twice the lid's opening at its narrowest (front to back, from the strip to the fixed front, or the inside width when less), at most 60 cm, about a grown-up's arm. Past it `lid-deep` warns and says how high row 1 may be, with a row under it; Describe it's prompt asks for a floor partway on a tall or thin piece, in words, with no number, so it doesn't go stale when the rule changes. A 45 cm blanket box passes; a 75 cm console 25 cm deep in one compartment (64 cm down through 18 cm) doesn't. The owner's rule to write (a chest you lean into against a slot only an arm fits in; a child at a toy chest; a piece behind a sofa you can't lean over) |
| How deep the fittings' screws are pre-drilled | `fitPilot`, `src/kits.js` | As deep as the screw goes less the fitting's 2 mm, stopping at least 4 mm short of the far face: 14 mm in an 18 mm board, blind; the bit is `pilotBit`'s. No fitting's page Kobo links gives its thickness under the screw. The owner's rule to write (one depth for all? the screw's full length, as MDF wants?) |
| The projector's spotlight | `pjSpotDraw`, `src/ui/guide/projector.jsx` | A round light, 60 cm across to start with (the wheel and the bar change it), its outer tenth fading to black. The owner's choice to make (the light's own shape, a rectangle, shows a frame or panel whole; a hard edge lines up better but looks less like a lamp) |
| What goes over what in a work stack (paint over oil, film over varnish, anything over film) | `overOk`, `src/processes.js` | The advice How it's made gave before stacks (paint or primer over oil, varnish over oil), and three about film: it needs a smooth, sealed, dry face; nothing grips it; sanding goes through it. All warnings, no stops. Each should come from a maker's own instructions |
| How much bigger a film is cut than the face it covers | `FILM_WRAP`, `src/processes.js` | 2 cm all round, from no source. It sets the rolls Shopping counts. The film maker's own instructions should give it |
| Which faces of a bought piece its paint or film covers | `productFaces`, `src/processes.js` | From the shop's width, depth and height only: a cupboard's front, sides and top; open shelves' sides and top; a table's top. Nothing for a chair, a cover or legs (Shopping says to ask) |
| Whether a board's parts keep its grain along their length | `keepGrain`, `src/kits.js` | Never: the cut plan lays parts along or across the sheet, whichever takes fewer sheets (the plans Kobo always made). Pine and plywood have a grain that shows and that a shelf's stiffness follows; MDF and hardboard have none; a melamine printed with a wood has one that only shows. Keeping it can cost a sheet. The owner's rule to write |
| Which pictures of a piece are refused | `pictureVerdict`, `infra/lambda/pictures.mjs` | Strict: any moderation label at 50% or more, any face Rekognition is 90% sure of covering over 1% of the picture. The owner's call (4 December 2026): ship it strict, then tune it from the `picture check` log lines and the Feedback about wrong refusals |
| How much room a piece needs to be used, and how wide the way to it must be | `clearFor`, `WALKWAY`, `src/furnish.js` | Approved Document M, M4(2): a 750 mm way from the door, 750 mm beside and at the foot of a double bed and beside a single one; 45 cm in front of a sofa or an armchair (IKEA's sofa guide); docs/CATALOG.md, "Clearances" |
| What may stand in front of a window or a radiator | `mayFront`, `src/furnish.js` | Under a window only when it's no taller than the sill; never in front of a radiator or of a window down to the floor |
| When Ask Kobo asks before it acts | `ASK_POLICY`, `infra/lambda/ask.mjs` | Which room, when none is named or open in a home of several; what words that read several ways mean; the sizes of something to fit or carry when nobody gave them; what to make and where, when neither is said. Never what the home's facts answer, or what has a default (a search with its sizes given needs no room) |
| How a comparison's prices are rounded | `roundPrice`, `src/compare/format.js` | Whole euros under 100, the nearest 5 under 1,000, the nearest 10 above ("about €240", "about €1,350"), from no source. Rounding says the price is a guide; too coarse and two machines €30 apart read the same. The owner's rule to write |

## 4. Built, not yet checked for real

Gone over on the live site on 11 December 2026 (the owner's "Check what's built"), signed out, at 375 px in the browser pane's
phone emulation, not on a real phone: what each item below no longer lists was checked then. Two things were fixed the same day,
checked on a `dist-check` build, and are live since that evening as d573e84, built as 37f66c4 (pushed and deployed, the owner's
"Yes"): the Load look on a phone (What it can carry) and a part drawing's note for someone else's piece (Parts, holes, screws and
dragging).

- **Tool comparisons** (built 10 December 2026 on the owner's "allow another part of the page with articles so we can compare the
  best tools", his answers (the app and kobo.design, in the repo, drill-drivers, saws for boards, sanders, clamps, 3D printers,
  resin printers and laser cutters, English and Spanish), "we need the images of each items and links to each with affiliate", the
  makers' own photos ("Yes, download them") and "10 each"; committed as c75ee8a with its build e4142e9, pushed and deployed on 11 December 2026 on his "Yes" (app and kobo.design, checked live: tagged links, Amazon's sentence, 69 photos); docs/CATALOG.md,
  "Comparisons"). Seven articles of ten products, 70 in all, from the makers' own pages. `npm test` 220 of 220 (`infra/test/compare.test.mjs`:
  every article passes `checkArticle`, which refuses an eleventh product). kobo.design's pages written into `landing/` on 10 December
  with 69 of the 70 photos (BLACK+DECKER's site refuses scripts: save its BES602 photo from its page and run `compare_photos.py --file`),
  the Spanish laser cutters' page checked at 375 px (ten photos, the table scrolling in its own box). The text was gone over the same
  evening for AI-writing tells (92 edits in both languages; docs/CATALOG.md, "How they're written"), and the app's seven comparisons
  checked on a `dist-check` build at 1280 and 375 px (ten products and an 11-column table each, the photos from the local landing
  server, BLACK+DECKER's left out rather than broken). On 11 December the owner asked for approximate prices ("We need to add
  approximate prices"), and chose them over the Associates tag (Amazon lets a site that tags its links show prices only from its
  product API): every product now links to its plain listing, and carries the price a named seller's page asked that day (docs/CATALOG.md,
  "Prices"). 62 of the 70 have one, each read on its seller's page in the browser on 11 December (the printers and lasers on
  their makers' stores, the tools mostly on Leroy Merlin's marketplace); kobo.design's pages regenerated and looked at, English
  and Spanish, at 1280 and 375 px, and the app's on a `dist-check` build the same day (prices in the body font, links plain, no
  console errors). Live in the app at 375 px on 11 December: drill-drivers, its ten photos, no sideways scroll, the table scrolling
  in its own box. Not checked: **every Amazon listing**: all 70 are linked, none confirmed to be the right product. The owner checks them in a private gallery (a claude.ai artifact that saves his
  answers for Claude to read), with eight doubts to settle (docs/CATALOG.md, "Comparisons"); each one right gets `listing: {date,
  title}` and its `kit` in both languages. The photos aren't in the repo: run `python -I tools/compare_photos.py` on the machine
  that deploys the landing, or the pages go out without them.

- **Work stacks, fabric and film** (built 9 December 2026 on the owner's "each material should have like a stack of processes having
  the final state cached and recalculated when changed the order or added or removed steps", "Textile should be similar to paint, a
  gallery" and his answers: where, as a chart, metres typed, real films on amazon.es, choose where to apply, link to Makers, cut and
  drill movable; live 10 December 2026 as e6bf82a, build da4fddd, pushed and deployed). `npm test` 200 of 200. Checked on a `dist-check` build on the dev server as the
  dev admin, with two test charts in the dev data only (Test films, Test fabrics): a bookcase's two stacks and its guide's order;
  shared steps moving in every stack, their warnings and stops; the shop cutting and a maker oiling; Shopping; a chest of drawers
  with gloss-red film fronts and an off-white painted box (guide: cut, drill, film the fronts, put it together, prime and paint the
  rest) drawn so in the room; the dining table's top painted green, and a three-seat sofa re-covered in bottle-green velvet, 6.5 m
  at 22 €, with the room's Shopping rows; the back wall in oak film, drawn and counted (12 rolls, 14 strips, 114 €); the chart editor
  pasting rows (one with no colour skipped) and the colours reaching the film gallery; `#makers=upholstery`; 375 px. Since then
  the films are real: 35 rolls on amazon.es, each on its own `/dp/` listing (d-c-fix 28 and Vénilia 7, `src/data/dc-fix.json` and
  `src/data/venilia.json`, price on Amazon's site; their screen colours estimated from the colour's name, never a maker's swatch),
  shown in the Catalogue's Fabrics and films on `dist-check`. The live Makers page lists Adhesive film and wrapping and Upholstery
  and covers (11 December). Not checked: a step naming real makers (Makers has none yet, live or in the dev data), a colour's own
  photo uploaded in a chart, and the listings themselves after today (Amazon's come and go). None of Kobo's published pieces has
  a work stack (Content, below).

- **A part's timeline** (built 9 and 10 December 2026 on the owner's "a user buys a piece of wood, cuts it to shape, sands it, adds
  holes for screws, and finally paints it… double click to see a scrollable transformation timeline", "from the same piece of wood
  many parts could be cut, and that's an algorithm" and his answers: in the guide's own 3D, scroll the steps and it morphs, from the
  board as bought, bought pieces' parts too; live 10 December 2026 as e6bf82a, build da4fddd, pushed and deployed). `npm test` 212 of 212 (the cut plan's keys and
  saw order, film before the cut on sheets of its own, `keepGrain` off and on, `stackStages` from the cache, `partTimeline` on the
  bedside table plain, painted and filmed, `layFlat` on three pieces, a velvet sofa's `productTimeline`, bought pieces' parts in
  `productKit` and `modelKit`). Checked on a `dist-check` build on the dev server at 1280 and 375 px: the chest of drawers' side by
  double-click and by "See it made" (sheet, saw lines in order, lifting out, drilled flat, put together, the last stage matching
  Real; scrolling back; Escape and × putting the guide back as it was; a single click still opening the drawing after 300 ms); the
  dev home's bookcase (cut by the shop, three sandings and an oil, the back painted white by its own stack); its three-seat sofa's
  cover in See it in 3D (as bought, then bottle-green velvet, the camera backing off to fit and coming back on closing). Not
  checked: a real phone's double tap (only the browser's mobile emulation), a film put on before the cut in the 3D (tested in
  `partTimeline` only), a bought piece drawn by its shop's 3D model (it has no parts to tag, so no timeline: by design), and a
  trim the shop gives no colour for, whose "As bought" shows as the view draws it, work and all. Checked live: the chest of
  drawers' side from "See it made" on app.kobo.design, no console errors; the live API serves the 35 films. Live at 375 px on 11
  December: the tall plywood cabinet's left side from "See it made", its five stages to "In the piece's colour", the piece whole
  above the card, × putting the guide back. A double-click in the phone emulation didn't open it (it may have landed between the
  boards, under their letters), so the double tap still waits for a real phone.

- **Variants and surfaces** (built 9 December 2026 on the owner's "we need a way to add some options, on each furniture, like the
  finish or the cloth type… bump mapping… reflection mapping" and "Variants"; live 10 December 2026 as e6bf82a, build da4fddd, pushed and deployed). `npm test` 184 of
  185 (six new: the surfaces match the cleaners' keys, variants cleaned and capped, choosing one and back, two choices, Shopping
  a line per variant, three.js still has the line a gloss raises). Checked on a `dist-check` build (the owner's "Yes") on the dev
  server as the dev admin, with the run half done: the Catalogue cards' dots (six, then "+1"); KALLAX 77 × 77's colour chips in
  its guide and Real; KIVIK's 15 covers (Tallmyra verde oscuro at 579 €, title and price following); a KALLAX placed in
  black-brown, copied and changed to walnut from its panel, Shopping two lines at 29.99 € and 34.99 €; For shops' Options saved
  (a vendor's wardrobe in gloss with a matt option, a sofa in velvet with a bouclé option, both read back from the API); velvet's
  sheen and bouclé's loops in Real; 375 px. Found and fixed on the way: a gloss read matt (`reflective`), black-brown drew as
  walnut and dark green as sage (`colour()`), the chosen chip's dot vanished into its fill, For shops' empty choices showed
  blank. Live on 11 December: POÄNG keeps its cover (Vissle verde oscuro) when its frame changes (birch, black, oak), and each
  variant has its own link (`/p/-s29625016/`, which IKEA sends on to the black chair in Vissle verde oscuro). Seen and left: bouclé's loops stretch flatter on the seat
  cushions' tops than on the back; 15 chips push Place in a room below the fold on a phone.

- **Every piece opens in 3D, one structure for all, columns and rails** (built 8 December 2026 on the owner's "it should be the
  same engine. and the same structure for Ikea and made in the portal or any other client" and "could we allow to configure
  this somehow?"; live 8 December as 2140c8e, built as 4b21d0e). `npm test` 175 of 175; both browser suites on `dist-check`, 81 and 81 checks.
  Checked on the dev server as the dev admin: IKEA products with no structure open in 3D only; the HEMNES 8 drawers set as four
  rows, the top two split in two, open drawer by drawer ("Left drawer, top row"…) and all at once with no console errors; the
  BRIMNES 2-door wardrobe with a rail draws the bar under its top; For shops' editor saves a vendor's product; the editor fits
  375 px. Checked live on 8 December: the page is the build, `GET /api/settings/structures` answers (nothing set), a signed-out
  PUT is refused, a Catalogue card opens its 3D view, the HEMNES 8 opens 3D only with no console errors. Not checked yet: an
  admin's PUT for real (the first "Set how it opens" on the live site), a shop product with its own GLB model, opened in 3D.
  IKEA's first 25 structures went live 9 December (c83b9a3, written as the setting on the owner's yes): live, the HEMNES 8 opens
  8 drawers and the PAX 250 5 doors, with no console errors. Any other IKEA piece's 3D is still the room's old drawing.
- **Cots from their official measures** (live 9 December as 9951f5e, built as fe78685): `npm test` 177 of 177; checked on `dist-check` and
  live: SNIGLAR, MYLLRA (its drawer) and Kobo's own cot in 3D, no console errors; on 11 December, a cot placed in a room (Kobo's
  example baby's room, its bars drawn). Not checked yet: the cot's rows in For shops' product form, and the IKEA cots' bar gap where IKEA doesn't give one (6.5 cm, NCT's and Which?'s figure for EN 716).
- The guide's `asmReloadMake` rebuilds the view after a save; an item already placed keeps the copy of the product it was placed
  with, so a structure set later shows only in new placements. Say so if anyone asks why their room didn't change.

- **Project this wall, live and in modes** (built 6 December 2026 on the owner's "Lets create modes but initially the spotlight"
  and "Over the full screen"; live on 6 December 2026 as 4e4c3a8, built as 7f36628, the live page byte-identical to `dist/web`).
  The full screen has a bar (the wall, the light's size and place,
  the spotlight's width, the mode, Guide or Result) and three modes: Spotlight (only a round patch lit, dragged, tapped or sized
  with the wheel; the picture stays where the projector puts it), Line up (drag the whole picture onto the corners) and Measure.
  `npm test` 155/155 (the projector has no tests); e2e-offline 75, e2e-aws 81. Checked on the check build, in imperial, at 800 × 600 and 375 px: the spotlight
  dragged and sized on the guide and the result, Line up dragged, the left wall picked from the bar, Measure, M and Esc, no
  console errors. Not checked: with a real projector, on a second screen, and a touch screen's drag (the pane's clicks are a
  mouse's).

- **The screws' holes in the parts they go into** (built 5 December 2026 on the owner's "Yes, drill at assembly"; live on 6
  December 2026 as 8af84c1, built as 7f36628). Each box screw W and each drawer front's Z now leaves a hole in the part behind the one it goes through: the
  shelves' and the bottom's ends, the sides' top edges, the plinth's corners and top edges, the drawer boxes' fronts' and backs'
  ends, the fronts' backs. Drawn on each part's drawing (two dashed lines in from the edge, in the middle of its thickness), in the
  3D (hidden while the parts are cut, drilled or finished flat) and in the PDF, listed as "drilled at assembly through the hole in
  A"; the drill step says to leave them, the gluing step says how deep (22 mm for a W through 18 mm) and the fronts' step to drill
  through the box's holes into the front's back. `npm test` 155/155; e2e-offline 75, e2e-aws 81 on the check build. Checked on the
  check build, in imperial: the bookcase's shelves (six holes in their ends) and sides (three in the top edge), no console errors;
  the PDF by its drawing commands (18 edge holes, 15 holes from the far face), not by eye, since the pane can't show a PDF. At 375
  px live on 11 December: the tall plywood cabinet's left side (13 11/16 × 71 5/16 in), its drawing, notes and table; where holes
  are close on so tall a part, their numbers overlap. Not checked: on a real board (the 2.5 mm bit 22 mm into pine's end grain).

- **Every hole from its screw** (built 6 December 2026 on the owner's "Yes, fix it here" and "holes will always depend on the
  screw. there should not be ANY number hardcoded"; live on 6 December 2026 as 8af84c1, built as 7f36628). The screws are in `hardware.json` (kind
  `screw`, from fischer's ETA-19/0175) with Fabory's table and ISO 273's M4: the box screws go through a clearance hole (4.5 mm for
  W, 4 mm for the fronts' Z, kind `clear`, was a 3 mm pilot their thread gripped), countersunk to the head (8 mm, 7 mm, a ring on
  the drawings and the PDF); their receiving holes and the fittings' take `pilotBit` (2.5 mm for W, 2 mm for Z, 2.5 mm for the
  3.5 × 16 in pine); the knobs' and handles' holes ISO 273's 4.5 mm for M4 (was 5); the lights' cable the 8 mm bit, the smallest
  listed one Emuca's MINILED plug goes through. Shopping's bits line names the sizes ("Wood drill bits of 2, 2.5, 4 and 4.5 mm, and a
  countersink", no listing) in place of Bosch's 3 mm bit and the 2 mm bit. Sources and what's still Kobo's own: docs/CATALOG.md,
  "The screws' holes". `npm test` 155/155; e2e-offline 75, e2e-aws 81 on the check build; the bedside table's side and Shopping
  checked on the check build (rings drawn, the table's sizes, the bits line), the PDF built (11 pages, no console errors), not
  looked at by eye; 375 px live on 11 December (above). Not checked: a real board.

- **How it's made's looks, drawers and a piece's pictures** (live on 4 December 2026, 8d7e30d; the live page matches `dist/web`,
  and the Lambda has Rekognition's rights and the 1-day `_pending/` expiry). Checked on the dev server at 1280 and 375 px: the three looks with Apart, the drawers'
  switch and tapping one, adding pictures that pass and one refused (`KOBO_MODERATE=refuse`), Photos, removing one, someone
  else's piece. Not checked: Real on a real phone (it should still turn smoothly; the shadow map is 1024 px there), and the first
  real picture through Rekognition on the live site (its log line, `picture check`, and that Rekognition can read `_pending/` with
  the Lambda's permissions). The privacy page's new version asks everyone about analytics again.

- **Moves, doors and LED strips** (live on 4 December 2026, d9b4801; the live page matches `dist/web`, and live the charcoal
  sideboard's Top drawer toggle opened that drawer alone with no console errors). Checked on the dev
  server (a check build) at 1280 and 375 px: each drawer, door and light by tap and by toggle, "Open it all", soft-close and push
  to open, a door swinging on its side with Apart, a runner or hinge chip keeping them open, Real's evening with the warm pools and
  back to day, the room's doors and its glow in the evening, Shopping and the steps. `npm test` 116/116; the evals 43/44 on the
  PC gateway (the miss, `cable-top`, passed on a rerun: it sometimes asks a fair second question). Not checked: a real phone, and
  Describe it live (it's switched off). The dev data has three pieces to try them on (`pc-doors`, `pc-push`, `pc-lit`).
- **The sofa console: lids, closed rows and pieces that open from their end** (built 6 December 2026 on the owner's "Console";
  live since 8 December 2026). Checked: `npm test` 163/163; both browser suites on a check build (75 and
  81); the dev server on a check build with a scripted model (no cost): the middle module (80 × 23 × 75 cm, a lid over a closed
  compartment, an open shelf below) and an end module (22 × 80 × 75 cm, three drawers on 70 cm runners) drawn by Describe it,
  added to a room and the end one turned; the lid lifting on its toggle with its knob and its stay's lid bracket, at 1280 and
  375 px; its steps, the lid's drawing, Shopping, and the list-and-parts PDF built (11 pages, read in the page, not saved); the
  end module's drawer sliding 70 cm out of its end. Evals on deepseek-flash through the local gateway, 7 December 2026 (the owner's
  "Yes do all"): all 50 cases, answers read 50/50, checks passed 50/50, intent right 48/50 (`legs20` asked first needlessly and
  `door-shelves` answered a Spanish request in English; both passed 3 of 3 when run again: the model's noise, not the prompt);
  the four console cases (`console-centre`, `end-pullout`, `blanket-box`, `lift-up`) 16 of 16 over four runs. The middle module
  came back 23 or 25 cm deep, saying why (the stays need 22.9 cm), the end module turned with its end as its front, and lift-up
  fronts still unsupported. Not checked: a real phone, the three modules side by side to the centimetre, and the
  console built for real from its PDF. For the owner to measure first: the sofa's back height (the modules' height) and the gap
  between the sofa and the wall (all three share the middle's depth, at least 22.9 cm in 18 mm boards).
- **Flaps and folding doors** (live on 4 December 2026, night, 84fa7a9; the live page matches `dist/web`, and live the sage
  sideboard's Left door toggle still swung that door alone). Checked on the dev
  server (a check build): the flap desk falling slowly to level with its hinge cups and plates, its Shopping (two X91 hinges, one
  NSDX stay sold as a pair), the folding doors folding back to back seen from above, three toggles at 375 px, both pieces in a
  room with their knobs and handles where they belong, no console errors. `npm test` 122/122. Not checked: the new evals
  (`drop-desk`, `bi-fold`, `lift-up`; they cost money), a real phone. The dev data has `pc-flap` and `pc-fold`.
- **Finish layers** (live on 4 December 2026, late night, a617c1d; the live page matches `dist/web`, and the live API serves the
  charts' `wood`, `recoat` and `solvent` flags). Checked on the dev server (a check build) at 1280 and 375 px: the four presets on the MDF sideboard, the steps (14, the light still last), coats and removing a
  layer, the paint picker's wood enamels (Bruguer Dux, a synthetic one: the primer waits a week and the note says so; PROA
  Proalux: 4 hours between coats, no note), a room swatch turning the paint into any furniture paint, the room and Real following
  the paint, Shopping (the swatch, the primer, roller and cloth links, sandpaper in packs), no console errors. `npm test` 132/132.
  Not checked: the PDF opened (its lines come from `shopLines`, which the tests cover), a published piece that has a finish (the
  read-only chips and coats: there's none to open, Content below), a real phone, the Finish on a piece in a signed-in home on the live site. A chart change needs the API stack deployed too: it
  reads the charts once, at start-up (`BUILTIN_SHOPS` in `infra/lambda/api.mjs`), as the dev server does.
- **Parts, holes, screws and dragging** (live on 5 December 2026, 2b737de; the live page matches `dist/web`, and the tall plywood
  cabinet's guide on the live site has the cut and drill steps, the screws per joint, the wall fixing, and in Shopping 66 box
  screws, 4 front screws and the anti-tip kit). Checked on the
  dev server (a check build): at 1280 px, a part's drawing read-only on the catalogue's chest of drawers and editable in the
  studio, a 35 mm hole added, dragged and kept on reload, cut through the top in the 3D; a tap on a board opening its drawing;
  a shelf dragged on the bookcase (the others stay) and a drawer row moved, both saved; at 375 px, the drawing, its table
  scrolling sideways inside itself, the hole form, and the finish switch moving the oil before the assembly with the touch-up
  last. The PDF's parts pages rendered from the tall plywood cabinet in metric and imperial (20 drawings, 77 holes, 10 pages).
  Signed out on the live site on 11 December, Kobo's tall plywood cabinet is read-only: no Add a hole, and its drawing's note
  told people to "drag a shelf or a door in the 3D", which only works on your own piece in the studio; it says so only there
  now (drawing.jsx, the same test as `asmDragOf`). On `dist-check`, the catalogue's chest of drawers' side reads "Kobo’s holes,
  in black, come from the design." with no Add a hole.
  `npm test` 146/146. Again on the 5th, with the full-screen dialog fix and the `drawer-tall` warning (since replaced by `drawer-load`): both browser tests on the
  check build (`KOBO_DIST=dist-check`; e2e-offline 75 checks, after updating it for the guide's own page and its 10 steps;
  e2e-aws 78), the catalogue bookcase's eight steps (cut, drill 36 pilot holes, the screws per joint, the glued back, the wall
  fixing), a part's drawing full screen at 375 px and a card at 1024, Feedback still a card on a phone, and the studio's chest
  (finished flat: cut, drill, sand, oil, the assembly, the touch-up last); no console or server errors. Not checked: the PDF
  printed at 100% and a hole measured with a rule, a real phone, and a real mouse drag on a touch screen.
- **What it can carry** (live 5 December 2026 as 7632e95; both browser suites passed on it, 75 and 78 checks). Checked on the dev server (a check build): Load on
  the catalogue's bookcase (its top and shelves amber under books, 1.3 mm the day it's loaded and 2 mm months on; 0.05″ and
  0.08″ in imperial), the chest of drawers (clothes at first, all green; books turn its drawers red at 51 kg against 35), the
  KALLAX at 375 px (its top amber, 23 of 25 kg), and a shelf dragged in the studio's bookcase with Load on (it stays in Load,
  bent); no console errors. `npm test` 149/149. Not run: the browser tests (`tests/`). Live on 11 December, a piece with doors and
  shelves behind them, Kobo's tall plywood cabinet: all fine with clothes, its top B near its limit with books and two more
  amber or red. At 375 px its card and the open-and-shut row, under it, covered all but 40 to 70 px of the 3D: `asmResize` keeps
  at most half the stage for the controls, and they took about 330 px of its 430, so the piece sat behind the card. Fixed the
  same day: on a phone the Load look hides that row too, as it hides the steps and slider, and its chips sit on one row that
  scrolls sideways instead of wrapping onto two. On `dist-check` at 375 px, the catalogue's chest of drawers under books (three
  lines of text) leaves 216 px of its 408 clear above the card, the piece whole, and a tap on a drawer still opens it; at 1024 px
  the row stays and the chips wrap as before. Live the same evening (d573e84, build 37f66c4), at 375 px under books: the chest
  and the tall plywood cabinet each leave 216 of 408 px clear and show whole, no console errors; the cabinet's top letters crowd
  up against the look buttons. Not checked: a real phone, and the numbers
  against a real shelf: load one of Kobo's 80 cm pine shelves with books and measure it.
- **Every fitting's screws and holes** (live on 5 December 2026, 278d529, built as 2a6430c; the live page matches `dist/web`, and
  the live bedside table's guide drills 20 pilots for its runners' screws Z2 and screws its runners on Hettich's holes). The runners on
  Hettich's holes (box and drawer sides, every length), the hidden runners' rear pins and front locking devices (Hettich 9144597,
  their 3.5 × 20 screws), the hinges' screws beside their cups and their plates' holes, the push latch's holes, the castors' plate
  holes, the legs' plates and the lights' profile screws, each from its maker's drawing (docs/CATALOG.md, "Where the fittings are
  screwed"), drawn on the parts' drawings as 2 mm blind pilots (Z, Z1–Z3) or marks, counted in the drill step and Shopping. The
  hinge plates now come apart away from the board they're screwed to (they used to fly out through it). `npm test` 154/154; both
  browser tests on the check build (e2e-offline 75, e2e-aws 81). Checked on the dev server (a check build), in imperial: the
  bedside table's left side (its runners' holes at 46, 174 and 238 mm, the table's depths 9/16″), its drill and runner steps; a
  cupboard with lit doors on castors (steps 2, 8 and 11, the plates, the 26 screws Z in its parts); no console errors. Not
  checked: a real runner screwed on its holes (Hettich's sheet is for a front laid on; Kobo adds the front's thickness), the
  Quadro drawer without a notch in its back (Kobo's reading of Hettich's drawing: its back stands on the bottom), the 3.5 × 16
  screws in KA and Quadro runners, whose sheets ask for 4 mm, and the PDF's drawings with the new holes. At 375 px live on 11
  December: the tall plywood cabinet's left side with its runners' holes (The screws' holes in the parts they go into, above).
- **Ask Kobo** (14 December 2026; committed as 55dce59, built as 9573266, pushed and deployed the same day switched off: the live
  `config.json` has no `design`, and there was still no `/kobo/deepseek-key`): the studio's chat with its five skills (CLAUDE.md,
  "Ask Kobo"). It's on Describe it's switch, so it goes live with it: the owner's DeepSeek key in Parameter Store, then
  `design: true` at deploy (infra/README.md, "Describe it" and "Ask Kobo"). Then one real message for each skill on the live site,
  with its time and the model id DeepSeek gives back, and the landing page's "Coming" rewritten from answers recorded for real,
  never by hand. Before that, the owner's calls: the credits (one a message, the day's 30 shared with Describe it, 50 free a
  month), and whether Ask Kobo answers in someone else's published home (view mode; it doesn't).
  Tried on the dev server (a `dist-check` build, the PC gateway, deepseek-flash) on 14 December at 1280 and 375 px: "Furnish the
  bedroom for two, with a desk, €900" in the test flat's furnished bedroom (a new look, its card, €898.00 of €900.00; Delete it,
  then "Delete it for good", and the room as it was; one credit taken, 38 to 37) and "Furnish every room" (a new look; the
  nursery's changing table and toy storage not placed, each with Kobo's numbers; €492.96). No console errors of its own. Not
  tried in a browser: Open it on a furnish card, three ideas, a budget gone over, and the budget rule the owner chose later that
  day ("Their words decide": a ceiling unless the words say to spend it; the €898 above was the rule before it, which spent every
  budget). The deployed build on the dev server that evening: "Spend €900 on the bedroom: a bed for two and a desk" in the same
  furnished bedroom. The model kept its double bed (`keep: all`, a desk only, `spend: true`) and Kobo placed MICKE at €79.99,
  €820.01 unspent, cheaper than the desk it picks with no budget (ALEX, €99). TONSTAD (€169), the dearest of the four it tried,
  fits only on the right wall, where it cuts the way to the window (−1); of the three that fit the front wall the price barely
  counts when the share is far above them all (2 × 19/900, against MICKE's more typical size). Fixed the same night (the
  owner's "Yes"), committed, not deployed: a share above every price of its role aims at the dearest of them (`furnishList`);
  the few products a piece tries step down in size (`furnishPick`: the first, then each a step narrower or shallower than all
  before it, then the smallest; before, three big desks and then TORALD at €19.99); and a spend tries as well the few no budget
  would (`furnishSpendPick`), in the share's order. The same message on the dev server then placed IDANÄS (€699) and ALEX
  (€99), €798.00 of €900.00. Replayed against the deployed code with a scratch script: €5,000 spent on each of 20 roles alone in
  each room of the starter flat and of the test flat gave 75 priced pairs, dearer than with no budget in 20 before and 33 now,
  cheaper in 13 before and none now, and nothing placed with no budget left out; with no budget, 2 of 200 picks changed (the
  test flat's hall and living-room desks, TORALD at €19.99 to KALLAX and MICKE at €49.99); the budget cases kept their totals
  except the whole flat at €2,500 (€2,166.92 to €2,161.92: STJÄRNÖ at €179 for MALM at €184) and at €8,000 (€4,369.98 to
  €4,685.98: two PAX/FORSAND at €507 for two VISTHUS at €349). Two tests hold it (`furnish.test.mjs`).
  Evals (`tests/ask-evals.mjs`, 51 cases, the same day after the budget rule, deepseek-flash): answers read 50 of 51
  (paint-no-room's reply came back with no JSON and Kobo's own line stood in), all 51 did what was asked, every number held;
  median 4.6 s, slowest 29.6 s (three rounds). A bare "€900" kept under it (€536.98 for a bed, two bedside tables, a wardrobe
  and a desk), "Spend €900 on the bedroom" spent €868.00 on a bed and a desk, "por unos 900 €" €761.98. Known: Kobo's own lines
  (a design's, and any that stands in for a reply) are in English, the app's language, while the model answers in the person's;
  the model once asked for a chest of drawers for the kitchen, and once left the kitchen empty for want of kitchen units (Kobo
  has none; it has tables and chairs).
- **Describe it** (3 December 2026; deployed 4 December 2026, switched off: the live `config.json` has no `design`). Before it goes
  live: the owner creates a DeepSeek key for Kobo and stores it in Parameter Store from their own shell (`infra/README.md`,
  "Describe it"; on 4 December there was no `/kobo/deepseek-key`); then a look at the dialog on the dev server
  at 1280 and 375 px (describe the nightstand, add it, How it's made; change it; ask for doors), and `design: true` at deploy. Then
  one real request on the live site, with its time and the model id DeepSeek gives back, and the 429 after 30.
  On the dev server with the PC gateway (3 December 2026, a check build): asking first, the answers costing nothing, the credits
  line, the 422 for pictures it couldn't see with its credit given back, and the phone studio (name on top, undo bottom left).
  Not yet tried there: "AI credits…" in the account menu and a 402 with a wallet set to 0.
- **Can the live model see pictures?** Yes (19 December 2026, the day it went live): a pencil sketch of a cabinet, its sizes and
  layout only in the picture, came back 72 × 28 × 110 cm with three open shelves over two doors, logged `pictures: 1, seen: 1`,
  so "Add a picture" stays. It made the four rows equal where the sketch's doors were taller, and Kobo's leg rule added 14 cm legs
  the sketch doesn't have. No model on the PC gateway could (3 December 2026), so evals with pictures need DeepSeek's own API.
- **Live, 19 December 2026** (11:59 to 12:04 UTC, the owner's admin account, a throwaway flat deleted after): the landing's five Ask
  Kobo messages (sum, find, design, decorate, furnish) and its nightstand (asked first, then drawn), 13 calls, model
  `deepseek-flash` as DeepSeek gives it back, 0.8 to 3.7 s each, none refused or refunded. Not tried live: the 429 after 30 and a
  402 (admins have neither), a wallet's credits line, the dialog at phone width. Seen: "Legs, 10.0 cm" in a card whose other
  numbers use the browser's decimal comma, and the nightstand's model-written note that its 10 cm legs are "so the three drawers
  fit", which they would at Kobo's own 9.4 cm.
- **The landing page's AI** (done 19 December 2026, deployed the same day, the landing's stack only): Ask Kobo and Describe it
  under Today in both languages, the answer to "Does Kobo use AI?", llms.txt and the sitemap's `lastmod`, and Describe it's five
  chats recorded in the live app (the nightstand asked first, changed, made a cupboard; the chest of drawers; the cabinet from a
  pencil sketch), each replayed through `designAsk` and `cabinetKit` at the deployed commit and the sketch's parts checked
  against the live How it's made. Kobo's own lines (the legs, the warnings) are English in the app, so the Spanish page
  translates them, as its caption says. What the recording showed, none of it fixed yet:
  - It asks first about half the time (4 of 8 English starts, 1 of 2 Spanish), so the page says "often asks first".
  - A cable hole in the top failed Kobo's checks 3 times of 3 (over the top drawer, which runs 32 to 37 cm back, or within
    15 mm of an edge or a joint). The change box's own placeholder suggests "a 6 cm cable hole in the top at the back".
  - "Two doors at the front instead" gave four doors, two rows of pairs, 2 times of 2, once with a note saying the rows were
    merged. "One cupboard with two doors instead" gave one row, so the page asks that.
  - Notes name the prompt's own words: "2fr/1fr" (the rows' format) in English, and "BOARDS" (the prompt's heading for the
    boards) in both Spanish answers about solid oak. The Spanish page shows one as recorded ("no está disponible en BOARDS"):
    fixing it means a line in `infra/lambda/design.mjs`, an API deploy and that chat recorded again.
  The harness that recorded them is in the session's scratchpad, not the repo: record again through `designAsk` and
  `cabinetKit`, never write the answers by hand.

- Scan a printed shopping list's QR code with a phone, and see the visit arrive in GA4 with `utm_source=shop-list`.
- **Analytics' new events** (live 12 December 2026 as 5801cbc, build 75661ed): sign up with a new Google account on a device
  no admin has used and check GA4's Realtime shows `sign_up` with `method` google, not `login` (it trusts Cognito's `identities` claim's
  `dateCreated`, never seen on a real new account), then star `sign_up`, `home_start`, `add_to_room` and `publish` as key events
  (Admin → Events, Recent events: GA4 lets you star only what it has seen). A new account with an email and a password always
  counts as a `login`: if those matter, the API would have to say when it first saw an account.
- Use Project this wall on a real wall with a real projector.
- The browser tests (`tests/`) don't cover phone layouts, 3D dragging, piece pages, Makers, Admin, Google sign-in or the consent
  bar. Those were checked by hand on 1 December 2026; tests would catch the next break.
- Kobo's amazon.es affiliate tag exists and is unused: the owner chose prices on the comparisons over it (11 December 2026), and it
  isn't in Settings' affiliate programmes. Before putting it there for the app's other Amazon links, check that no price is shown
  beside a link it would tag (Amazon's agreement allows prices beside tagged links only from its product API) and that amazon.es
  SiteStripe offers it. (`src/catalog.js`'s example, `tag=yourtag-21`, is only an example.)
- IKEA España runs its own affiliate programme (up to 5% of the product, for publishers and creators, by application through a
  Tradedoubler portal; read 8 December 2026). The owner applies; once approved, an admin adds a programme for ikea.com in Settings
  with the deep-link template IKEA gives (`{url}`), and every IKEA Shop link goes through `buyLink`. No code. Its link format is
  known only after approval: don't guess it.

## 5. Content

- Explore needs homes and projects from people other than Kobo. At the last count (11 December 2026) it had Kobo's three example
  rooms and nine pieces of furniture, all Kobo's own.
- Kobo's nine published pieces were published before finishes and work stacks (the live API, 11 December 2026): none has a finish
  or a stack, so nothing on Explore shows either, or a paint stage in a part's timeline. "Tall pine bookcase, painted white" has
  no paint: its Shopping says "Paint for furniture, or a wood oil" and its steps don't paint it. Give it its white paint, and any
  other its finish, and publish them again as Kobo, from an admin's account.
- IKEA's structures: 50 are ready in `tools/ikea-structures.json` (9 December 2026), read from IKEA's own photos and pages
  (docs/CATALOG.md, "IKEA's structures"). The first 25 (the 15 most popular chests of drawers and 10 most popular wardrobes with
  hinged doors) are live since 9 December (c83b9a3), written as `settings/structures` on the owner's yes. The other 25, added the same
  evening (the PAX / FORSAND 170 on the owner's report, then "The rest of IKEA's"), are every other IKEA piece with a drawer or door
  the structure can say. They pass the editor's checks; four were opened on `dist-check` (HEMNES glass-door cabinet, BYÅS, TROFAST,
  EKET) and the PAX 170. Live since 9 December (617d5d6, the setting written again on the owner's yes, "Yes, make them live"):
  the API serves all 50, and the PAX 170 and HEMNES TV unit open live with no console errors; the other 23 opened live on 11
  December at 375 px, each with its own drawers or doors (one to six) and no console errors. Left out, until the structure can say them: the shoe
  cabinets whose compartments tilt out (BISSA, STÄLL, BRUSALI), the four wardrobes with sliding doors (KLEPPSTAD, RAKKESTAD, HAUGA,
  ANKARUDDEN), and VILHATTEN and VISTHUS, whose tall door stands beside stacked drawers. Beds (canapés, beds with drawers) can't have
  a structure at all yet. Never from the product's name or size.

## 6. Product, not built (PRODUCT.md)

Roughly in the order the product needs them:

- **Makers' own designs, drawn from scratch.** Only Kobo's basic bedside table, chest of drawers and bookcase can be taken apart,
  so makers can only publish those. This is the biggest gap between the product and its users.
- **Billing and the pricing in PRODUCT.md:** more private homes as a small paid plan (price not set), and seller accounts, which
  are given by hand today. Nothing is enforced, and nobody is charged.
- **Buying AI credits** (the owner, 3 December 2026: "Credits first"). The wallet is built (3 December 2026, live since 4 December, unused
  until Describe it has its key): 50 free credits a month on every account, one per Send with its fix rounds free, a ledger of every move, refunds on
  failed answers, and a `bought` count spent after the free ones (infra/README.md, "Describe it"). What's left is payments:
  - Top-ups through Stripe Checkout, its webhook adding `bought` credits once per payment (a conditional put on `PAY#<session id>`)
    with a ledger row that never expires (`kind: 'topup'`), its secret in Parameter Store as the model's key is. Credits buy Kobo's
    own AI only: never cash, never passed on, never paid to makers.
  - What a Send costs Kobo: the prompt is about 1,500 to 2,500 tokens and the answer under 1,200, so under a cent even with three
    rounds. A card payment's fixed fee (about €0.25) costs more than 50 Sends, so top-ups start at about €5.
  - To decide first: the price of a pack; whether 50 free a month is the right number (`FREE_MONTH`); refunds, VAT and who invoices.
  - Also open: whether "the room" means the AI changing walls, paint and layout (a second harness like Describe it's, with the
    room's own paths and checks).
- **Terms of use** (there are none): they must say the AI may work outside the EU, and once the wallet exists what credits are,
  that they only buy Kobo's AI, refunds and the 14-day right of withdrawal.
- "Get it made" and "Offer to build this": a client asking makers, and a maker offering to build a project.
- The providers' widget for their own websites (the landing page shows it as a preview).
- Makers earning from affiliate links (the programmes are Kobo's own today).
- Looks, phase 3: published looks a viewer can switch between, "3 looks" on Explore's cards.
- A piece's pictures, what's next: Explore's furniture cards showing the first photo instead of the drawing; "Report this picture"
  for what the automatic check lets through; photos from people who built a piece ("I made it"), checked the same way.
- The building scale.
- Ideas: salvaged parts, a project builder, search for "what's made from…".
- Selling inside Kobo (checkout, orders, shipping) isn't built: a maker's offer links out to their own shop, and Kobo takes no
  part in the sale.
- Ask Kobo's furnish stands every piece against a wall: a dining table in the middle of a room with chairs round it isn't done.
- Ceilings: a room has a height but no ceiling finish, so Ask Kobo can't sum a ceiling's paint and says so.
- Ask Kobo's own lines in the person's language: the model answers in theirs, Kobo's own lines in English (§4, "Ask Kobo").
- Ask Kobo's `find` and the meaning search: the prompt asks for `words` from a product's name in the shop's language
  (infra/lambda/ask.mjs, the find line), so the model leaves out words like "vintage" and corrects a misspelt name itself, and
  `askFind`'s fallback to the meaning search seldom runs (two tries on the dev server, 15 December 2026, neither reached it; its
  test is in infra/test/ask.test.mjs). Letting `words` carry how it looks or what it's for, in the person's words, is a prompt
  change, so the ask evals first. In the same tries the model said "these are the wardrobes I sell" and "I have two BRIMNES
  wardrobes": Kobo sells nothing, and the prompt could say the products are shops'.
- **Search without the AI** (the owner, 14 December 2026: "search should not require ai but embeddings and maybe keyword
  search"; the embeddings on AWS as a function, kept up to date and fast, with caching). Built on 15 December 2026 and live
  the same day (CLAUDE.md and infra/README.md, "Search", with its timings). Left: `searchBlend`, the owner's rule (TODO(owner) in
  fits.js). In the evals at the floor, the shipped default and reciprocal rank fusion both find a right product in the first 10
  for 88 of 98 queries; fusion puts one first for 79, the default for 76, the meaning alone for 81. Not checked live: that a
  shop's new product is found by meaning within the 11 minutes promised (it needs a shop saved on the live site), or on a real
  phone. The floor is the owner's to confirm: at 0.25 "somewhere to keep my
  shoes" and "carpet" find nothing (their zapatero and alfombra score 0.233 and 0.230); at 0.225 they would, but "paella
  recipe" would show the paint Papaya (0.249) and "lavavajillas" Lavanda floral (0.229). Nothing finds "crib", "settee", "a
  bed for the baby", "birch cot" or "chair rail"; Cohere's multilingual model might, but its first call subscribes the
  account through AWS Marketplace, the owner's call.

## 7. The studio

- **Work stacks, what's next** (left out of the 9 December plan): walls as full stacks (primer then paint, wallpaper over lining
  paper; a wall takes film as a finish only); cutting a bought piece down (an IKEA hack that changes a size); joining steps of the
  same kind across stacks into one guide step ("sand the doors and the sides together"); picking one maker for a step (`by.maker`
  is kept but nothing sets it); prices for a maker's work (Kobo takes no quotes).
- **Timelines, what's next** (left out of the 10 December plan): a packer that fills a strip's spare height (no sheet saved on
  Kobo's three pieces today: the chest of drawers takes 2 sheets, the least its area allows); timelines for the legs and the
  hardware (bought, not cut), and for a wall's finish; "See it change" from the room's Work dialog (the guide would have to wait for
  its build); a bought piece's "As bought" for a trim the shop gives no colour, which needs the room's builders to say what they
  draw it in before any work.
- **Hardware Amazon doesn't sell.** Each part links to that exact part: its Amazon listing, else its maker's page (the owner,
  3 December 2026; never a search, as a similar part can be a few millimetres off). Since then Kobo's basic pieces can be bought on
  Amazon part by part (docs/CATALOG.md, "Hardware"), but the hidden runners, the push-to-open ones other than 45 and 50 cm and the
  longest lengths (65 and 70 cm) still send people to Hettich's trade shop, in packs of 10. A hidden runner Amazon sells by its own
  ref, read from its maker's page, would close it. Recheck the listings now and then (`amazonChecked`): they come and go, and some
  were down to their last few.
- **Kobo Paint still links to Amazon searches.** Everything else links to one product since 3 December 2026 (the owner: "only
  specific items"): fixings, supplies and tools, and 130 of Bruguer's 141 ready-made colours, each to its own Amazon listing
  (docs/CATALOG.md, "Built-in catalogues"). Kobo Paint's ten colours are Kobo's own, so no product is them, and its vendor
  link is a search too: replace them with real colours (the nearest Bruguer Elegance, say) or retire Kobo Paint as CATALOG.md
  says (`infra/test/api.test.mjs` checks its links start with amazon.es). The owner's call.
- **A wall paint in RAL colours.** The RAL stand-ins for mixed colours (docs/CATALOG.md, "RAL") are PROA's enamels, for furniture,
  doors and metal, not walls: on 4 December 2026 amazon.es had no ready-made wall paint sold by RAL code, only one made to order in
  any RAL (left out for now). A wall paint sold by RAL code on Amazon, one listing per colour, would make the stand-in right for walls.
  Also unread: PROA's Proarapid listings sized "1 ml" (CATALOG.md, "Built-in catalogues").
- **Eleven Dux colours aren't on Amazon** (gloss Azul Luminoso, Azul Cobalto, Verde Carruajes, Pardo; satin Blanco Hueso,
  Rojo Amapola, Burdeos, Marrón Tenerife, Verde Carruajes, Azul Cobalto, Negro), so they link to Bruguer's page for the enamel.
  Amazon's search misses listings it has, so look again by their Spanish names now and then, and recheck the 130 listings:
  some were down to their last few, or sold only by other sellers, on 3 December 2026.
- **Legs.** Hettich's legs are plinth feet, hidden behind a plinth panel, so Kobo's legs are still any height from 3 to 40 cm,
  bought as "furniture legs", with no link (never a search) and no card in the Catalogue. Emuca's visible legs on amazon.es come
  at fixed heights (Alumix: 8, 10 and 12 cm; on 3 December 2026 only the 10 cm chrome one, 2039711, was in stock), and Kobo's
  basic pieces stand on 7.5 cm (bedside table) and 13.5 cm (chest of drawers). Either their legs snap to a leg Kobo can sell, or
  an adjustable visible leg covering those heights goes in the library like any other part. The drawings mark where each leg's plate
  goes (its centre 5 cm in from the bottom's edges), with no holes: a leg's own plate decides them.
- **What castors must carry** (`castorLoad` in `src/hardware.js`): today the piece's weight plus 30 kg, over three castors (one
  can be off an uneven floor). How full a toy chest gets, and how much margin, is a maker's call to make there; the Load look's `LOAD_USES` could be that rule's numbers.
- **Search by meaning, later.** The prompt carries the library whole (12 parts, under 1,000 characters, as each kind's range).
  It holds a few hundred parts that way; past that, a plain filter by kind and size first. Search by meaning (embeddings) only
  pays once people's words, not a design's fields, have to find a part among thousands.
- **Shapes Describe it can't make yet:** drawers side by side and hanging rails (a product's structure has them since 8 December
  2026, but Kobo can't cut them yet: "Structures, what's next"), curves (doors since 4 December 2026). It says so (`unsupported` in its answer); what
  people ask for most, once it's live, decides which comes first.

- **Doors and lights, what's next** (after 4 December 2026):
  - Lamps as pieces: wall lights, bedside lamps on a foot (the owner: "we will have wall lights or bed lights with a foot"), each
    a piece How it's made takes apart, on the same moves (a light move). Room items need a height first: today they all stand on
    the floor.
  - A `cupboard` kind, once there's a basic cupboard: a design with doors and no drawers is a bookcase today.
  - A light that follows its door: Emuca's Smart switch is also a door sensor, but the light and the door are separate moves.
  - Overlay doors (over the box's front edge, on cranked hinges): Kobo's doors are inset only.
  - Emuca's connector cables between strip, switch and converter: not in the library or on the Shopping list. Their refs and
    lengths from Emuca's own pages.
  - Push-to-open's hinge, the latch and the lights link to Emuca, not Amazon (none is on amazon.es by its own ref on 4 December
    2026). The 35 mm cup's depth isn't published; the 8 mm drill bit's listing was down to its last one.
  - Nothing opens in the room: only How it's made moves its parts.
- **The lid's parts' links.** Hettich's piano-hinge screws (9169523) have no link: the address their own product name gives
  opened another part on 6 December 2026, and neither of Hettich's eShops finds the ref. A 2.5 × 16 mm screw for piano hinges on
  its own amazon.es listing or its maker's page would close it, with its pilot (no source gives one under 3 mm: `pilotBit`'s
  stand-in, docs/CATALOG.md). AMIG's piano hinge's listing (B01N2ZZDPU) was matched from search results, not read: open it. The
  Elbow stay is sold in twenties at Emuca.
- **Lids, what's next** (after 6 December 2026):
  - How deep a lid's compartment may go: Describe it drew the console's middle module as one closed row the whole height under
    its lid in all four eval runs of 7 December 2026, a well about 60 cm deep and 20 cm wide behind a sofa. On the owner's "Yes"
    (set a rule) Kobo now warns past `lidWell` (`lid-deep`, a stand-in for the owner to write, §3) and the prompt asks for a
    floor partway on a tall or thin piece. Run again four times the same day (`console-centre`, `blanket-box`): 8 of 8, the
    middle module a closed row of 20 or 30 cm under the lid over a closed row in all four, the blanket box still one
    compartment with no `lid-deep` (its `sag` warning was there before the change too). The lower row is sealed: a fixed
    front with the compartment's floor over it, room nobody reaches behind a sofa. Whether it should be open, a plinth or
    left as it is, the owner hasn't said.
  - Sets of pieces: the console's three modules are three pieces, each with its own guide and Shopping. One project holding
    several, placed together with one list, isn't built.
  - Finishing doesn't take the lid off (doors and flaps come off to be finished flat).
  - The Load look judges the lid as a board on its two ends, though it rests on the closed front under it too: on the safe side.
  - Closed fronts share the doors' letter, numbered after the doors' sizes (Q2 beside a door Q): a letter of their own would read
    better, but every single letter but I and O is taken.
  - Häfele's hidden lid hinges, a lid on cup hinges along a rail, and soft-lowering lid stays.
- **Mechanisms, what's next** (after flaps and folding doors, 4 December 2026):
  - A flap flush with the desk on Emuca's secretary hinge (1000107): the board below must be set back by the flap's thickness
    plus 1 mm, and Kobo should check the flap's edge clears that board mid-swing (by its own geometry, with the pivot at the
    centre of the square, it cuts 2–3 mm into it; read the hinge's sheet first). Not on amazon.es by its ref.
  - The stays are drawn still: they don't fold with the flap as it falls, and a lid's stay has no arm between its brackets.
  - The room draws drawers, doors, flaps and lids shut: only How it's made moves them.
  - Doors that lift up (gas struts or lift systems), sliding and rolling doors: Describe it puts them in unsupported.
  - Makers' own mechanisms: a joint editor (a pivot or a hinge between any two parts, with its limits), once makers ask for
    one. Flaps and folding doors are choices on a door row until then.
- **Finishes, what's next** (after finish layers, 4 December 2026):
  - Two colours on one piece (fronts in one paint, the box in another) and stains. (Finishing the parts flat, before they're put
    together, is built: 5 December 2026.)
  - Describe it choosing a finish, and finishes for frames and the KALLAX.
  - Numbers only in the makers' data sheets (PDFs, not opened; URLs in docs/CATALOG.md, "Finishes"): when to wipe PROA's teak
    oil off (the step says "as long as its tin says"), the Xylazel varnish's coverage and coats (Kobo counts 12 m²/L and 3 coats),
    the Bruguer Dux and Acrylic Multisuperficie lines' time between coats, and whether Bruguer's primer suits MDF.
  - A primer that doesn't make a synthetic enamel wait a week: Xylazel Selladora para Madera (solvent, the next coat in 12-24 h)
    is the candidate, if people mostly choose Dux or PROA's synthetic enamel.
  - On a phone, a finish step's text covers most of the model (a long step always did; the finish steps are among the longest).
- **Parts and holes, what's next** (after 5 December 2026):
  - The room's 3D draws only a design's own round holes (`s.holes`), not the screws' or a maker's holes on a part.
  - The fittings whose holes no drawing gives yet: the X91N hinge's plate (1011207: its drawing wasn't read, so it keeps a mark),
    the roller runners' drawer part (Hettich doesn't dimension it: its screws go in its own holes, counted as "about"), the
    flap stays (screwed on their own template, not drawn) and legs (see "Legs").
  - Listings for the 3.5 × 20 mm screws (the hidden runners' locking devices) and for the screws' bits (`TOOLS.bits`: one set with
    2, 2.5, 4 and 4.5 mm and a countersink, or a line each): amazon.es couldn't be read on 5 December 2026, so both lines have no
    link. Which line the 3.5 × 16 screws (B084T5FZ6Q) are, so their core, head and pilot can be the maker's.
  - The lights' MINILED connection cable (Emuca 52049): the strip needs it and a converter, neither included (its sheet), and
    Shopping lists the converter but not the cable. Its length and listing to choose.
  - The X91 hinges' cup depth: Emuca's pages give the cup (35 mm) and where it's bored (3 to 7 mm) but not how deep, so the
    drawings show 12.5 mm, Kobo's number (`cupDeep`'s fallback), and the step says "as deep as the hinges' sheet says". Emuca's
    product sheet (Ficha de producto) not read yet.
  - fischer's ETA-19/0175 covers none of a cabinet's box joints (docs/CATALOG.md, "The screws' holes"): into an 18 mm panel's
    edge it needs the panel 5 × d thick and has no value for a 3.5 mm screw, nor for MDF or plywood; into pine's end grain it
    needs the thread 20 × d in; into a front's face 6 × d (panels) or 4 × d (solid wood). The joints are glued as well. The
    owner's call (6 December 2026): W stays the 4 × 40 in every material, since a thinner screw has no source either. Still
    open: a source that covers furniture joints (the dowels or confirmat screws below).
  - The anti-tip bracket's real size (TOX gives none; it's drawn roughly), and a listing for the 8 mm masonry bit (none checked:
    the line has no link).
  - Dowels or confirmat screws instead of wood screws; a DXF or CNC export of the drawings.
  - A published piece's owner editing its guide's holes and layout from the guide itself (today only in the studio).
  - Columns and drawers side by side on Kobo's own pieces: "Structures, what's next".
- **What it can carry, what's next** (after the Load look, 5 December 2026; the owner: stop adding features after it):
  - `LOAD_USES` are Kobo's estimates (books 30 kg a metre, clothes 0.25 kg a litre…): the owner's numbers, and `castorLoad`
    could take them instead of its 30 kg.
  - The KALLAX on its underframe isn't checked (its KALLAX is a whole grey block); nor are IKEA's other KALLAX sizes, whose
    guides Kobo doesn't have.
  - Describe it's prompt still says drawers open 9 to 40 cm (`infra/lambda/design.mjs`); change it with the evals run, which
    cost money.
  - Not a stress map of the joints: nobody publishes how stiff a screw in chipboard is, so it would look precise and be wrong.
- **Structures, what's next** (after every piece opening in 3D, 8 December 2026):
  - The maker's side of columns and rails on Kobo's own pieces: the boards between columns screwed and drilled, a rail's
    sockets and screws from a real part on its exact listing (no rail is in the hardware library), their drawings, loads and
    drag. Until then `split-cut` stops a Kobo cabinet with either, and the holes code assumes one column a row. Then Describe it
    can offer them (its `DESIGN_PATHS` and prompt).
  - Flaps, folding doors and lights in a column: a column's doors open to the side only, and a light runs the whole row.
  - Drawers inside a door row (PAX's KOMPLEMENT) and dividers inside drawers.
  - A shop's 3D model's textures in the 3D view (they show as their base colour; the room draws them).
  - Seeding IKEA's structures from its booklets, as the KALLAX was (§5 says how to set them by hand meanwhile).
  - A placed item takes a structure set later only when it's placed again.

Still open from the 21 November handoff:

- Wall names follow the plan (back, left, right, front; `src/ui/studio/props.jsx`), not the view, so after turning the camera
  the wall facing you can be called "the right wall". Either name it from the view as well ("the right wall, facing you") or
  mark the wall in 3D while its page is open.
- L-shaped rooms and angled walls (rooms are rectangles placed side by side).
- Moving furniture from one room to another (today: remove it and add it again).
- Doors drawn open with their swing, and a check that furniture clears them. "What fits" already keeps a door's swing clear
  (`src/fits.js`).
- Dragging single moulding panels (today: set the number of panels).
- How it's made for an arch. Arches take a shop's moulding and go on the shopping list (2 December 2026), but only Frames have
  See how it's made (`frameKit`, `src/kits.js`); an arch's would show its bottom and sides mitred, and its top bent from a
  flexible moulding or made of short pieces.
- A photo-quality render (the first single-room planner had a path-traced Photo mode).
- Search for a bigger catalogue: searching in the browser is fine for hundreds of products; avoid OpenSearch Serverless, which
  has a fixed monthly cost.

## Notes

- Cognito sends the sign-up emails itself, which covers a few dozen a day. Move them to Amazon SES if sign-ups grow.
- The first single-room planner (`room-planner/`, with shop wallpaper and rug photos) is kept out of this public repository on
  purpose; it's in the original session's zip. Open `room-planner/spare-room-planner.html` through a local server, for example
  `python3 -m http.server` in that folder.
