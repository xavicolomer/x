# Backlog

Everything left to do on Kobo, in one list, checked against the code on 2 December 2026. It replaces HANDOFF.md (21 November).
PRODUCT.md stays the record of what's live and what isn't built; this file is the order of work. When something is done, delete
its line here in the same commit.

## 1. Bugs

- **Copy a room can land on another room.** `placeCopy` (`src/ui/studio/studio.jsx`) always puts the copy on the original's right,
  so in a flat it can overlap the room next door. Try the four sides in turn and keep the first where the copy overlaps nothing,
  or fall back to the far edge of the whole home.

## 2. Housekeeping

- Commit the landing page work still in the folder: comments in `landing/landing.css` and `src/ui/theme.jsx`, `K.accent` in
  `src/ui/shell.jsx`, and DESIGN.md's landing page and logo sections. The committed `dist/web/index.html` already has the shell.jsx
  edit, so the source catches up when it's committed.
- Delete the `kobo-mui` worktree next to this checkout (`git worktree remove ../kobo-mui`): the rewrite was merged as 76762e6.

## 3. Choices with a default in place

Each works today. The comment above each function sets out the options.

| What it decides | Where | What it does now |
| --- | --- | --- |
| Explore's ranking (Top) | `topScore`, `src/social.js` | An unrated project counts as three ratings of 3.5 stars; newer projects get no lift |
| Which countries start in imperial | `countryUnits`, `src/app-data.js` | The US, Liberia and Myanmar; the UK is the hard case |
| A room added while another look is open | `unseenRoom`, `src/app-data.js` | Bare in the other looks: white walls, oak floor |
| A list's cover pictures | `listCover`, `src/social.js` | The four saved last |
| A maker's offers on a card | `OfferPills`, `src/ui/cards.jsx` | Each offer with its price |
| Tools on the shopping list | `shopStartsOff`, `src/ui/guide/assembly.jsx` | Every line starts ticked |
| Where a projected light settles | `pjSnap`, `src/ui/guide/projector.jsx` | Whole centimetres, no snapping to edges |
| How much of a piece gets painted | `furnitureArea`, `src/ui/studio/props.jsx` | The top and four sides, even a back against a wall |

## 4. Built, not yet checked for real

- Scan a printed shopping list's QR code with a phone, and see the visit arrive in GA4 with `utm_source=shop-list`.
- Use Project this wall on a real wall with a real projector.
- The browser tests (`tests/`) don't cover phone layouts, 3D dragging, piece pages, Makers, Admin, Google sign-in or the consent
  bar. Those were checked by hand on 1 December 2026; tests would catch the next break.
- Kobo's amazon.es affiliate tag exists but isn't in Settings' affiliate programmes yet. First check that amazon.es SiteStripe offers
  it. (`src/catalog.js`'s example, `tag=yourtag-21`, is only an example.)

## 5. Content

- Explore needs homes and projects from people other than Kobo. At the last count (late November) it had no published homes, and
  its furniture projects were all Kobo's own.

## 6. Product, not built (PRODUCT.md)

Roughly in the order the product needs them:

- **Makers' own designs, drawn from scratch.** Only Kobo's basic bedside table, chest of drawers and bookcase can be taken apart,
  so makers can only publish those. This is the biggest gap between the product and its users.
- **Billing and the pricing in PRODUCT.md:** more private homes as a small paid plan (price not set), and seller accounts, which
  are given by hand today. Nothing is enforced, and nobody is charged.
- "Get it made" and "Offer to build this": a client asking makers, and a maker offering to build a project.
- The providers' widget for their own websites (the landing page shows it as a preview).
- Makers earning from affiliate links (the programmes are Kobo's own today).
- Looks, phase 3: published looks a viewer can switch between, "3 looks" on Explore's cards.
- The building scale.
- Ideas: salvaged parts, a project builder, search for "what's made from…".
- Selling inside Kobo (checkout, orders, shipping) isn't built: a maker's offer links out to their own shop, and Kobo takes no
  part in the sale.

## 7. The studio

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
