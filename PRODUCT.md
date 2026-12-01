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

Not built on 2026-11-29, and never to be described as working:

- The building scale.
- Crafters' own designs drawn from scratch (only Kobo's basic bedside table, chest of drawers and bookcase can be taken apart).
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
