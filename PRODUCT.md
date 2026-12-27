# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

The app is plain JavaScript for its logic and React + MUI for its screens, joined into one bundle by `build.mjs` (see CLAUDE.md); it still ships as one HTML file that runs offline. The landing page is delegated: a static page in `landing/`, no framework, no build step beyond copying, because it must stay cheap to host and easy to keep beside the app.

## Users

Three kinds of people, who need one another:

- **Clients:** someone who wants a piece for their own home. "I want a nightstand for my bedroom." They have a room with real measurements and want to see the piece in it before paying.
- **Crafters:** someone who makes furniture. "I'm a carpenter and I make furniture." They want their designs seen, and to earn from them.
- **Providers:** shops that sell wood, tools and materials. They want to sell more, either by being in Kobo's catalogue or by putting Kobo on their own website.

## Product Purpose

Kobo is a 3D home planner. People draw their home from its measurements, to the centimetre, and keep it in the cloud. Anything that goes in a home (a piece of furniture, a paint, a board) can then be tried in that home before it is bought or built.

The direction (the owner's, 2026-11-29): projects come at four scales, roughly in this order: buildings, floors, rooms, furniture. Crafters upload their designs and earn three ways: the finished piece, a kit to assemble, or affiliate links to the parts. Providers connect their catalogue, or add a widget to their own site so their buyers preview a product in their own home.

## Positioning

The home is the constant. Because a person's home is already measured and kept in the cloud, previewing anything in it is only a matter of importing the item into the scene. A shop's 3D viewer shows a product in an empty box; Kobo shows it between that person's own walls.

## Operating Context

- A client plans on a phone or a laptop, often in the room itself with a tape measure.
- A crafter works from a cut list: boards, runners, fixings, tools. Kobo's "How it's made" view is a flat-pack booklet with parts, a cut plan and a cost.
- A provider has a catalogue with prices and a shop website where people buy.

## Capabilities and Constraints

Live on 2026-11-29 (app.kobo.design):

- Homes of one or several rooms, drawn from measurements; walls, floors, mouldings, furniture; a shopping list with rolls and tins worked out.
- Homes saved in the cloud, shared with others (look or edit), with versions; published homes in Explore.
- A catalogue: generic pieces, IKEA España, the Bruguer and Titanlux colour charts, Servei Estació. Shops list their own products with a 3D model, a price and the link where people buy ("For shops").
- "How it's made" for Kobo's own basic bedside table, chest of drawers and bookcase: steps, parts, cut plan, boards, runners, tools, cost.
- Affiliate programmes per shop website.
- Pieces published as projects (in the code on 2026-11-29): a piece Kobo can take apart, published from the studio to Explore's Furniture with its maker's name and notes, opened as How it's made with "Place in a room". A vendor account sells it "Made" or "As a kit", each with a price and a link out to the maker's own shop. Kobo takes no part in the sale. Vendor accounts are given by hand until billing exists.

Live since 2026-12-04 (deployed with Describe it switched off, below):

- How it's made names the real runners, castors, handles and knob by maker and ref, each linked to that exact part (`src/data/hardware.json`); the legs are still generic.
- How it's made's fixings, supplies and tools, and the same in the Catalogue (Wood and tools), each link to one product's own Amazon listing, named on the line ("Wood screws, 4 × 40 mm · fischer Power-Fast II…"), never a search (3 December 2026). So do Bruguer's ready-made paints (Elegance, the Dux and Acrylic enamels, tile paint): 130 of their 141 colours link to that colour's own tin on Amazon, and the other 11 (Dux colours Amazon doesn't sell) to Bruguer's page for the enamel. The legs have no link yet, and Kobo Paint's ten provisional colours still link to searches.
- RAL (4 December 2026): PROA's enamels in 37 RAL colours, each linked to its own tin on Amazon, are in the catalogue, and every other paint shows its nearest RAL when it's close ("≈ RAL 7035 Light grey", found by searching "RAL 7035"). A mixed colour Amazon doesn't sell (Bruguer's chart, Titanlux's) also offers the nearest RAL tin Amazon does, when it's close enough: 33 colours of 1,236 today, as PROA's RAL colours are mostly industrial ones. Those tins are enamels for furniture, doors and metal, not wall paint, and the card says which line it is.

Deployed on 2026-12-04 switched off, and switched on on 2026-12-19 (the owner stored Kobo's own DeepSeek key in Parameter Store and said "deploy"; `design` on, now in `cdk.json` too, model `deepseek-flash`, which DeepSeek's own docs list; no other change went out with it). Tried the same day on the live app, from the owner's admin account (admins have no wallet), on a throwaway flat deleted after: the landing's five Ask Kobo messages and its nightstand, each answered in 0.8 to 3.7 s by `deepseek-flash`, and a sketch read right (below). The landing page followed the same day (the owner: "landing"; the landing's stack only): Ask Kobo and Describe it under what works today in both languages, and Describe it's five chats recorded again in the live app, the fifth from the sketch:

- Describe it: someone signed in describes a piece in words ("a nightstand 80 × 30 × 40 cm with three drawers", "bottom drawer twice as tall, push to open, a cable hole in the top") and Kobo drafts or changes one of its own cabinets: size, legs, plinth, castors or none, boards, rows of drawers and open shelves of any heights, runners and how deep the drawers go, knobs or handles, and round holes. DeepSeek reads the words; Kobo works out the parts, cuts, holes, cut plan and cost, and checks the piece. The runners, castors, handles and knob are real parts, Hettich's runners and Emuca's castors, handles and knob (sizes from their own pages, 3 December 2026), and the model is told their sizes, what IKEA's pieces of the same kind usually measure, and how far the drawers reach, so a cable hole at the back clears them; How it's made names each part by its ref and links to that exact part: its Amazon listing where there is one (every part of Kobo's basic pieces, and most others), else the maker's own shop, which sells to the trade, in packs. Legs are still generic. When something that matters is missing (a new piece's sizes, say), Kobo asks first, with a few options to pick from, and answering is free. People can add up to three pictures; the live model sees them (19 December 2026: a pencil sketch of a cabinet, with its sizes and layout only in the picture, came back 72 × 28 × 110 cm with three open shelves over two doors, logged `pictures: 1, seen: 1`; it made the four rows equal where the sketch's doors were taller, and Kobo's leg rule added 14 cm legs the sketch doesn't have), and a picture a model can't see is still refused with the credit given back. The landing page shows four examples recorded in the app (again on 15 December 2026), marked "Coming". What people write goes to DeepSeek, in China; the app never names the model (an AI service, possibly outside the EU, in the privacy page and the terms). 30 a day each, and each Send costs one AI credit (fix rounds free): 50 free credits a month on every account, shown in the dialog and under "AI credits…" in the account menu. Buying more isn't built.

Live since 2026-12-04:

- How it's made in three looks: Drawing (the booklet, as before), Textured (each part in the board it's cut from, photographed: pine glued up in strips, birch plywood, MDF, hardboard, OSB or melamine, the grain along its length, the runners and handles metal) and Real (the finished piece in its colour, under soft light with a shadow, like a product photo; no letters). Together and Apart work in all three. A piece with drawers has "Open the drawers", and a tap on one drawer opens or shuts just that one: each slides out as far as its runners reach, the runners' inner rails sliding with it.
- A published piece's maker adds up to six photos of it, shown under Photos on its page and in its About tab. Each is checked automatically (Amazon Rekognition) before anyone sees it, and refused with nudity, violence or other things Kobo won't show, or with a person in it. The check is strict for now, by the owner's choice, and a refused picture is deleted and its maker told, beside its thumbnail, what the check saw and how to take it again.

Live since 2026-12-04 evening (d9b4801):

- How it's made: every drawer, door and light moves on its own. A tap on it on the model, or its button in a row under the slider (an icon each, named in its tooltip), opens or shuts it the way its hardware does: soft-close runners and hinges glide the last stretch shut, push to open dips in and springs out, a light fades on. "Open it all" opens the drawers and doors at once (not the lights). Choosing another board, runner or hinge keeps them open.
- Doors in Kobo's cabinets: a row can be one door or a pair, with up to three shelves inside, hung inside the box on concealed hinges with a 35 mm cup (soft-close, standard, or push to open with a latch; chosen in How it's made beside the runners; Emuca's, the soft-close and standard ones on their own Amazon listings, in packs of 20, the push-to-open hinge and its latch on Emuca's page). How many hinges a door gets follows Emuca's chart by its height and weight. The room draws the doors and their knobs or handles; nothing opens in the room. Describe it can add doors once it is switched on.
- LED strips: an open or door row can have a 24 V strip under the board above it, in an aluminium profile, in warm, neutral or cool white. Kobo cuts each to the row's width at its cut marks, picks one plug-in driver with a fifth to spare and a switch, adds an 8 mm hole in the back for each cable, and fits them in the last step. Low voltage all through: the guide never wires the mains. In How it's made, a light on turns Real to evening; in the room, the strips glow and light the shelves in the evening. Describe it, once switched on, can add them, and says it can't do coloured or sensor-switched lights, or lamps.

Live since 2026-12-04, late evening:

- The Catalogue's "How it’s made" filter: a chip in its filter row that shows only what Kobo can take apart (its basic chest of drawers, bedside table and bookcase, and the two KALLAX 77 × 77, alone and on its underframe).
- The Catalogue's cards: Place in a room, How it's made and the shop's page are round icon buttons, each named in its tooltip.

Live since 2026-12-04, night (84fa7a9):

- Lids, fixed fronts and pieces that open from their end (built 6 December 2026, live since 8 December): `lid: true` makes the top's back 5 cm a strip that stays and the rest a lid lifting on a piano hinge cut to the piece's width (AMIG 18419), held up by Emuca's Elbow stays (one or two, from Emuca's 90° chart), with its knob or handle on top; only over a top row that's closed or open. A closed row is a fixed board across its front that never opens. A piece reached only from one end is drawn with that end as its front and turned in the room. Made for the owner's sofa console (three 80 cm modules between a sofa and a wall: the ends with pull-out drawers, the middle with a lid); Describe it knows all three, and says a set of pieces is made one piece at a time.
- Flaps and folding doors in Kobo's cabinets, as choices on a door row (not a free joint editor). A flap is one board across the row, hinged along its bottom edge on the row's own concealed hinges and held level by Emuca's NSDX soft-fall stays (one or a pair, from Emuca's load rule: the flap's height in cm times its weight, halved); it makes a drop-down desk or a bar, and must be 16–22 mm thick and at least 30 cm high. A folding door is two leaves, the first hung on the row's hinges and the second on Hettich's 180° centre hinges, so it swings out half as far; one up to 1.2 m across inside, a pair over that. How it's made draws, moves and lists them (the stays and the centre hinges on their own Amazon listings), the room draws them shut with their knobs or handles, and Describe it can ask for them once it is switched on.

Live since 2026-12-04, late night:

- How it's made's Shopping list reads like the Room tree: each line's tick box, then its picture (a board drawn to its proportions in a photo of its material, a moulding to its proportions, the shop's photo of a piece, else its icon), and a cart at the end. With one place to buy it the cart opens it; with several (a part on Amazon and on its maker's own page) it opens a menu of them, each saying how it's sold there.

Live since 2026-12-04, late night (a617c1d):

- A cabinet's finish in How it's made: Painted, Oiled, Varnished or Bare, or layers of its own (sanding at 120, 180 and 240 grit, primer, paint, oil, varnish, each with its coats). The paint is one of the library's enamels for wood (Bruguer Dux and Acrylic Multisuperficie, PROA Proalux, synthetic and Proarapid) or any furniture paint in a colour. It becomes steps after the piece is made (the drawers out and the doors unclipped first, each coat's drying time from its maker), the tins in Shopping from the parts' faces (the primer, oil, varnish, cloths and roller each on its own Amazon listing; the paint on its own listing where Amazon sells that colour), plain advice for the board (MDF oiled, a synthetic enamel's week over the primer), and the look in Real and the room. Pieces with no finish chosen are as they were.

Live since 2026-12-05 (2b737de):

- How it's made goes as a maker works: cut the parts, drill them, finish them flat if the maker chooses to ("Finish the parts flat, before putting it together", else on the piece at the end, as before), then put it together.
- Every part of Kobo's cabinets has a drawing ("Its drawing" in Parts, or a tap on a board in the 3D): the part to scale, each hole numbered with its distances from two named edges, its bit, its depth or "through", and the face it's drilled from, so anyone can order the boards cut and drill them the same way. Metric in millimetres, imperial to the 16th of an inch. The same drawings follow the shopping list in the PDF ("Shopping list and parts").
- The holes come from the design: the screws (where each goes, 5 cm in from the ends and no more than 15 cm apart), the hinge cups, the knobs' and handles' holes and the lights' cable holes. The steps say how many screws go in each joint and where, the 3D draws them, and Shopping counts them from the same places.
- The four fixes from the owner's question about the tall plywood cabinet ("how is this supposed to hold?"): screws drawn and counted, the back glued as well as pinned, the drawer fronts on 3.5 × 30 mm screws on 18 mm boards, and a tall piece fixed to the wall with TOX's anti-tip kit (one up to 1.2 m wide, two over).
- In their own piece in the studio, makers add holes of their own to any part (up to 12 a part, 60 a piece): typed, or dragged on the drawing; alike parts change together, and Kobo warns when one is too near an edge, on one of its own holes, or on a part that's gone.
- In the same guide, a shelf, or a row of drawers or doors, can be dragged up or down in the 3D, and its screws and holes move with it.
- A drawer taller than 40 cm is no longer refused: the check says it can hold a lot and what its runners carry (the 40 cm had no source; Describe it's own instructions still say 9 to 40 cm until the evals are run again). Dialogs meant to fill a phone's screen (the pickers, a part's drawing) now do.

Live since 2026-12-05 (7632e95):

- What it can carry: a fourth look in How it's made, Load, on Kobo's cabinets and the KALLAX. Each part turns green, amber or red by how much of its limit it uses with what goes in it (books, plates and glasses, clothes or light things, chosen as chips on a card under the 3D), and the boards that carry are drawn bent ten times over. A shelf's sag comes from its board's stiffness, thickness and span, the day it's loaded and months on (boards creep); a drawer's weight full, from its litres, against what its runners carry; the KALLAX against IKEA's own 13 kg a shelf and 25 kg on top. No other shop's piece is tested: Kobo knows nothing inside it. Not a stress map of the joints.
- The checks say so too: shelves that bend under books (with the longest that wouldn't), and a drawer whose runners can't carry it full of clothes. That replaces the tall-drawer warning.
- Fixed the same day (89b352d): a shop product's How it's made opens from its own address on a fresh load, as a shared link or the shop list PDF's QR code opens it, with the projects made with it. Before, a KALLAX's link went back to Explore.

Live since 2026-12-05 (278d529, built as 2a6430c):

- Every fitting is screwed where its maker's drawing says: the drawer runners on Hettich's holes for each length (the hidden ones with their rear pins and front locking devices), the hinges beside their cups and their plates on their own holes, the push latch, the castors' plates and the lights' profiles; the legs' plates are marked. Each part's drawing shows those holes (2 mm, not right through), the steps say which screw goes where, and Shopping counts the screws from them, a size each.

Live since 2026-12-08 (2140c8e, built as 4b21d0e; the owner: "it should be the same engine. and the same structure for Ikea and made in the portal or any other client"):

- Every piece of furniture in the Catalogue opens in 3D from its picture and its name; the cards' How it's made button goes. In the studio, a piece's panel has "See it in 3D".
- One structure for every piece: Kobo's own, IKEA's and a vendor's are described the same way (a base, then rows from the top of drawers, shelves, doors or a fixed front) and built by the same engine. With one, the 3D view opens its drawers and doors one by one or all at once, and the room draws it from the same structure. With none, it's shown in 3D only, as the room draws it (its shop's 3D model, else Kobo's drawing of its kind). A bought piece's view has no steps, parts, cut plan, Shopping or Load: Kobo doesn't know where a shop drills its pieces, and never tested what they carry.
- "How it opens", the structure editor: in For shops a vendor sets it for each of their own pieces of furniture; for IKEA, an admin sets it from the product's 3D view ("Set how it opens"), kept apart from the bundled catalogue so refreshing IKEA's list doesn't lose it. Nothing is guessed from a name or a size: until someone sets it, a piece is 3D only. Offline there are none.
- Container and content: a row can be split into two to four columns side by side (a chest with two drawers a row, drawers over doors, a wardrobe's two bays), and an open or door row or column can have a hanging rail, with a line saying what hangs there (long coats and dresses, or shirts and jackets). Kobo's own cabinets have both since 27 December 2026, with their boards, screws, dowels and holes, and so does Describe it.
- Hall stands, desks and more from words (27 December 2026): coat hooks, a towel rail, a bench seat that holds an adult, knee room and a keyboard tray at a desk, a rechargeable light under a piece on the wall, and a colour or a wood of its own for the top, a drawer or a door. What Kobo can't make it says, with the nearest product in the catalogue.
- How the hardware works: the Catalogue's Hardware page explains hinges, runners, wheels, legs, shelf supports, rails and joints, each with a drawing that moves, what's drilled for it, what to check when buying, and its maker's numbers.
- Metal frames (27 December 2026): shelves on four posts, a clothes rack, or a table, desk or bench on two end frames, from words. Three kinds of tube to pick from in How it's made (square pushed together, round clamped, slotted aluminium bolted), with sizes and colours; Kobo works out each bar, its cut, its connectors, the steps, the shopping and what it carries. Or steel tube cut and welded (square, rectangular or round), with legs that lean or cross at an angle they choose and diagonals across the back; its cuts are drawn with their angles, and the welding can go to a maker. No drawers, doors or wheels, and nothing that only leans on the wall.

Live since the night of 2026-12-27 (the owner: "Build them", then "Put it live"):

- Sliding doors on Kobo's own cabinets, from words or in "How it opens": two or three across the whole width, for sideboards, TV benches, wall cupboards and wardrobes. How it's made slides them, cuts and drills for a bought kit, and lists it in Shopping. No drawers behind them and no soft close.

Live since 2026-12-28 (the owner: "Build them", then "Yes"):

- Cabinets wider and taller than a sheet of back board (122 cm both ways): the back is cut in pieces that meet on a board between columns or on a shelf, so a wardrobe can be as wide as the boards themselves allow (244 cm).

Live since 2026-12-09 (c83b9a3, built as ae6b657; the owner: "Yes, all of it"):

- IKEA's 15 most popular chests of drawers and 10 most popular wardrobes with hinged doors open their drawers and doors, each read from IKEA's own photos and product page. Wardrobes with sliding doors, and the ones with a tall door beside a stack of drawers, are still 3D only.
- Since the evening of 2026-12-09 (617d5d6; the owner: "Yes, make them live"), 25 more IKEA pieces open: the PAX / FORSAND 170, and every other IKEA piece with a drawer or a door the structure can describe (chests, nine bedside tables, four TV units, ALEX, LASTARE, EKET, IVAR, both TROFAST, HEMNES's glass-door cabinet and the BRIMNES bookcase), 50 in all. Still 3D only: shoe cabinets whose compartments tilt out, wardrobes with sliding doors, a tall door beside stacked drawers, and every bed, canapés included.
- Kobo's admins can publish a home as Kobo (8217a0d, built as df320c3; the owner: "all public", then "Yes, do all"), for Kobo's example rooms on Explore: shown by Kobo, never under the admin's name, and on Kobo's own page beside its pieces.
- Doors never pass through each other (82dd523, built as cb0d9af; the owner: "doors should not be able to cross", then "Yes do all"): a door hung on the board between two columns opens only square when the column beside it has doors or drawers, as on the PAX / FORSAND wardrobes, the 3-door BRIMNES, RAKKESTAD and KLEPPSTAD and FJÄLLBO; any other door opens as far as its hinges go.
- What hangs under a rail comes from IKEA's PAX buying guide: shirts, blouses and jackets from 80 cm, coats and dresses from 1.2 m.
- A piece shown in 3D only keeps the surfaces the room draws from both sides: a paper lamp's shade no longer vanishes from one side.
- Every cot is drawn from its official measures only (9951f5e, built as fe78685; the owner: "Use the official dimensions only"): IKEA's six from their own pages (the bed they take, the clear height under them, the mattress IKEA pairs each with, and the gap between the bars where IKEA gives it), the depth from the mattress to the top of the sides from the EN 716 safety standard, and the rails, bars and base worked out from those. They're rectangular, with bars on all four sides; MYLLRA stands on its drawer. Kobo's own cot is 124 × 66 × 80 cm, the size IKEA's SNIGLAR and GULLIVER share, with no mattress, since none is published for it. A shop gives its own cots' measures in For shops.

Deployed on 2026-12-14 (55dce59, built as 9573266; the owner: "we have to make our promise of building ai furniture or filling a room or flat true", then "Plan all five", then "Commit push deploy"), switched off with Describe it until Kobo had its key, and switched on with it on 2026-12-19:

- Ask Kobo, a chat in the studio's panel that knows the home open, with five skills. The model only chooses what to do; Kobo's code does every sum, search and placement, checks the result, and keeps any number in a reply that Kobo didn't give or the person didn't write from reaching them.
  - Ask about your home: a wall's length, a room's floor, walls net of their windows and doors, paint, paper, flooring and mouldings in tins and rolls, the shopping list, a wall's free stretches, and whether a sofa goes through a door (the leaf, the stops and a turn in a hall not counted, and said so). Not the ceiling, a perimeter or anything about a picture.
  - Find something that fits: by role (a bedside table, not "a dresser"), colour, price, shop, and a space, a free stretch or typed sizes; the nearest misses and by how much when nothing fits; Place it, See it in 3D, and Make one to fit.
  - Design a piece for a space: Describe it with the space as its limit, at no extra credit; Put it here.
  - Decorate: walls, rails, mouldings and floors from the catalogue, a colour as the nearest real wall paint, in a new look for each idea (up to three) or on the look open for one change.
  - Furnish a room or the whole flat: real products placed clear of the doors, radiators and windows, each with the room it needs to be used and a way to it from the door (Approved Document M's 750 mm), within a budget (spent only when they say so: "about €900"), in a new look for each idea; bedside tables, chests and bookcases made by Kobo to fit when asked.
- One AI credit a message, from the wallet Describe it uses; the chat is kept only while the studio is open.

Live for everyone since that deploy, switch or no switch:

- Searching without accents: "comoda" finds the cómodas, in the Catalogue, Add furniture and the pickers.
- Fill the gap stops at a neighbour's door in a shared wall, and its swing, as it does at the room's own.
- The privacy page says what Ask Kobo and Describe it send to the AI service; its new version asks the analytics question once more.

Deployed on 2026-12-15 (b5d4696, built as a26679b; the owner: "Yes, all of it"), with search switched on:

- Search by keywords (6bac303; the owner: "search should not require ai but embeddings and maybe keyword search"): each word on its own, in English or Spanish, with what Kobo knows a product is (what it's for, its colour family, its RAL, what else it comes in), the best matches first. "white chest of drawers" finds IKEA España's white chests. In the Catalogue, Add furniture and the pickers.
- Search by meaning (75f494d to 56eadfd, switched on in b5d4696): the products nearest what the words mean, joined under the keyword hits after a pause, with no AI credit and no account. Checked live: "somewhere to put my clothes" and "dónde guardar la ropa" find IKEA's armarios, and "a place for my books" its librerías. "somewhere to keep my shoes" finds nothing by meaning: in the evals its best zapatero scores under the floor. Ask Kobo's find turns to it when no product has the words it looks for.
- Furnish's spend (4aba463, 14 December 2026): a piece aims no higher than the dearest of its role, and a spend tries the products no budget would. Off with Ask Kobo until Kobo has its key.
- The privacy page's "Searching", in a new version (15 December 2026), so everyone is asked the analytics question once more.
- The landing page, kobo.design, in English and Spanish (7bdfe7b and 47d9dfc), deployed after the app: Ask Kobo's five skills and Describe it's four chats, recorded again in the app, marked Coming; search under what works today; the questions, the structured data, the sitemap and llms.txt brought up to date.

Also deployed on 25 December 2026, with the evening's deploy below:

- A vendor's shop that Kobo can't read no longer stops everyone's shops loading (15 December 2026; the owner: "Yes, fix it"). Values of the wrong type in a shop (a product typed "toString", a colour or an id in a list) are dropped as any bad value is, each shop is read on its own so one that still fails is left out, and the search index leaves out the same ones. Before this, one such shop left every visitor's Catalogue waiting for shops.

Deployed on 2026-12-25 (the owner: "Yes"), with Describe it switched on, from a copy without the change above (a second deploy the same evening is below):

- A new piece described with a picture is measured before it's drawn. The model first says whether the picture shows the piece, the place it goes in or an example to match; for the piece it then reads what it stands on, its rows, how far down the picture each line is and its knobs or handles, and makes the design from that. In the bench (`tests/bench`), which puts the app's own prompt to pictures of 38 pieces three times each, 91 of 114 answers are right, from 55. Those pictures are Kobo's own drawings and one sketch: no photo has been tried. Words alone, and changes to a piece, are asked as before.

Deployed on 2026-12-26 (the owner: "1 and 2", then "Put it live"):

- Every home has an address. A published one opens for anyone from its link ("Copy its link" in its ⋯ menu), and Back closes an open home and returns to the page under it. A link to a home that's no longer published says so and shows Explore.
- A home saved with odd values (a name every object has as a kind, a colour in a list) opens with those values dropped, as shops have since 15 December.
- A new piece described with a picture is asked for its size when neither the words nor the picture give it. In the bench it asks 33 times of 33 when a size is missing and never when none is (195 answers), and 149 of 177 answers are right, from 127. Not tried with a photo.
- A picture or a sketch of a metal frame, a desk, or a piece that hangs on the wall is drawn as one, with no words about it (27 December 2026). Kobo first asks what kind of piece the picture shows, which takes about 1.5 seconds more, and then sends that kind's rules. In the bench 90 answers of 144 are right, from 0 of 72; ordinary cabinets are asked as before. Still often wrong: splayed legs on a low table, round pipe read as square, a clothes rack's rail in a sketch. The sketches were drawn by the computer: nobody's own has been tried.

Deployed on the evening of 2026-12-26 (the owner: "you should be able the converations in the server with any user to improve the engine", then "Put it live"):

- Kobo keeps what people ask it, what it answers and what it makes of it (Ask Kobo and Describe it: the reply, the piece's design, a picture of the piece or the room), with the tokens, the time and any error, to find what it gets wrong. The chats stay; the link to the account is deleted after 90 days (the owner: "why 90 days, we need that data", then "Keep, without the name"). None of people's own pictures, names or emails. The notes under both boxes and the privacy page say so, and anyone can ask for theirs not to be kept; the page's new version asks the analytics question once more.
- Admins see them in Admin, under Chats: what someone wrote, the reply, the picture, the piece in 3D and what went wrong (the owner: "we need to see the results, so chat and what it was generated").
- What's left in the AI wallet shows in the account menu ("26 left"), and "Unlimited" for admins, there, in the chat and in Describe it.

Deployed on the evening of 2026-12-25 (the owner: "the ai should also be able to understand 'i have this room' or 'add a thing like xxx on this spot'", then "Put it live"):

- Ask Kobo draws a room from what people say of it ("I have this room, 12 ft by 15 ft, window on the left"), or puts one right: its size, windows, doors and radiators, and what they own in it. What they didn't say is Kobo's guess, and each guess is listed to check. Rooms are rectangles at least 1 m wide; it says it can't draw a fireplace, a column, stairs or a sloped ceiling.
- Deployed on 2026-12-26 (the owner: "Yes"): Ask Kobo changes the colour or material of a piece already there ("make the sofa green", "darker", "wrap the bookcase in walnut", "only the legs"), says what to buy for it, and knows what "it" and "this" are from what was done or pointed at last. A cover changes only to one its shop sells, and Kobo can't take a piece out from the chat.
- Ask Kobo puts one piece where people point or say: a pin beside the message box picks a place in the room. The piece can be like another piece or a product they name, their own at the sizes they give, or one already there, moved. When it can't stand there Kobo says why and how near it could, and "would a 2 m one fit?" is worked out without changing anything.
- The chat remembers the products it listed last ("the second one") and the place picked, and an answer typed to Kobo's question counts as one.
- Tested with the real model before going live: 357 of 360 answers right on the 120 messages and chats it was corrected against, and about 78% on 9 chats kept aside. A photo can't go in the chat yet. Not tried on a real phone.
- The privacy page says what the chat now sends; its new version asks the analytics question once more.

Deployed on the night of 2026-12-26 (the owner, on pieces that hang on the wall: "Build it", then "Put it live"):

- Kobo designs pieces that hang on the wall: floating shelves, wall cupboards, bedside tables and TV units. Ask Kobo hangs one over a piece, on a wall someone names or at a height they give; in the room it drags along the walls and round the corners, and its panel sets its height.
- How it's made gives the hanging rail, the wall screws and plugs, where to drill and how to hang it, and Load says what it holds in concrete, solid brick, hollow brick, plasterboard and aerated concrete, from the plug maker's own loads.
- Not offered on the wall yet: lights and lids. A picture of a wall shelf is enough since 27 December 2026 (below), though a drawing with no wall or floor in it can still be drawn standing. The plug and the wall screw link to their maker's pages: no amazon.es listing was checked. Nobody has hung one of these pieces yet.

Not built on 2026-11-29, and never to be described as working:

- The building scale.
- Crafters' own designs drawn from scratch (only Kobo's basic bedside table, chest of drawers and bookcase can be taken apart; Describe it changes those, and adds no curves).
- Lamps as pieces (wall lights, bedside lamps on a foot): the room has generic lamps, but none that How it's made takes apart.
- Selling inside Kobo: checkout, orders, shipping.
- Makers earning from affiliate links (the programmes are Kobo's own).
- The widget for providers' websites.

Pricing (the owner's decision, 2026-11-29): free for everyone, makers included, for one private home with all its rooms, and for unlimited published projects, because people who publish make the content Kobo lives on. More private homes will be a small paid plan; the price is not set (similar tools charge about €5 a month or €40–60 a year). Selling, by listing products or linking a piece to one's own shop, needs a seller account. A published home shows the floor plan of where someone lives, so publishing a home must never be pushed as the way to stay free. On 2026-11-29 the app enforces none of this and has no billing: nobody is charged.

Constraints: pay-per-use AWS only; the repository is public (no personal names, keys or third-party photos); UI copy is plain, active and from the user's side, with cm, m² and €.

## Brand Commitments

The name Kobo, its logo (the house with walls, in green), and the design system in DESIGN.md: white, Geist, one green accent, the rooms as the colour. The landing page speaks English first, with Spanish under `/es/`. Its one action is to open the app and try it.

## Evidence on Hand

The running app itself: real rooms, the example two-bedroom flat, the How it's made booklet of the bedside table, the catalogue. No customers, testimonials, sales figures or partner shops exist; none may be invented. Servei Estació, IKEA, Bruguer and Titanlux are in the catalogue because Kobo added them, not as partners.

## Product Principles

1. The home is real: measurements first, to the centimetre.
2. See it in your own home before you build or buy it.
3. Show how it's made; a piece is its parts, cuts and cost.
4. Say what works today and what is coming, in those words.
5. Cheap to run, simple to keep.
