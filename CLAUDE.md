# Kobo

A 3D home planner: draw rooms or a whole flat from measurements, decorate walls (paint, patterns, panelling, wallpaper, rails, mouldings), furnish with generic pieces, IKEA España products or shops' own products, and work out the shopping list, wallpaper rolls and paint tins. Proofs of concept: keep costs and complexity low.

## Commands

```bash
npm install && npm run build        # builds dist/kobo.html (offline), dist/web/index.html (AWS), dist/kobo-claude.html (claude.ai)
npm test                            # API unit tests (infra/test)
npm run test:e2e                    # browser tests; first run: npx playwright install chromium
cd infra && npm install && npm run dev   # local server with the real API code, on 8080 or the next free port
cd infra && npx cdk deploy --all    # AWS; see infra/README.md
```

Always run `npm run build` after editing `src/`: `dist/` is committed and is what people open.

## How it fits together

- `src/*.js` are not ES modules. `build.mjs` concatenates them into one scope in this order: `engine.js` (with `finish.js` inserted at `/*@@FINISH@@*/`), `runtime-local.js`, `runtime-aws.js`, `app-data.js`, `catalog.js`, `app-ui.js`, `assembly.js` (the How it's made view), `projector.js` (Project this wall: a guide and the finished wall as pictures for a projector, true size because the picture is the patch of light measured on the wall, dragged on the wall's map to the part to show; `wallPlan` and `renderWallParts` in engine.js). Then it bundles three.js with esbuild and inlines fonts and the built-in catalogues in `src/data/` (IKEA España, Servei Estació, the provisional Kobo Paint, and the colour charts of Bruguer and Titanlux, kept as compact ranges of colours; see `docs/CATALOG.md`). Top-level names are shared across files, so check for clashes when adding them.
- The app talks to storage only through a "runtime" with the calls `db`, `user`, `assets`, `downloads` (shaped like the claude.ai artifact platform). `connect()` in `app-data.js` picks one:
  - inside claude.ai: `window.claude`;
  - served with a `config.json` naming an API: `awsRuntime(cfg)` (Cognito sign-in, the Lambda API, S3 uploads);
  - otherwise (opened from disk): `localRuntime` (IndexedDB).
- Data paths the app uses: `data/users/<id>/<homeId>` (drafts), `homes/<owner>/rooms/<homeId>` (published), `homes/<owner>` (published list), `shops/<id>`, `settings/affiliates` (Kobo's affiliate programmes, one per shop website: everyone reads it, admins write it from Settings), `settings/explore` (Explore's hero and ads: seasons, each with its days and the projects it features, and ads, each a sponsor, a title, a picture, an https link and its days; `cleanExplore` in app-data.js; admins write it from "Explore's hero and ads" in the account menu). `runtime-aws.js` maps these onto API routes.
- On the web only, the AWS runtime also has `pieces` (`S.cloud.pieces`): pieces of furniture published as projects (a piece Kobo can make, with its boards and runners, its name, notes and picture; `cleanPiece` in app-data.js), listed under Explore's Furniture, each opening as How it's made with Place in a room. Only vendor accounts (the Cognito group `vendors`; admins count) list products in For shops or sell a piece, and a piece is sold through links out to its maker's own shop ("Buy it made", "Buy the kit"), never in Kobo. Vendor accounts are given by hand until billing exists.
- On the web only, the AWS runtime also has `ratings` (`S.cloud.ratings`): 1 to 5 stars for someone else's published home or piece, one per person, changed or taken back (0). The server keeps each project's total and adds it to the lists of homes and pieces as `rating` (`cleanRating`), never from the owner's summary. Explore's Top ranks by `topScore` in app-ui.js; without ratings (offline, claude.ai) Explore is New only.
- On the web only, the AWS runtime also has `lists` (`S.cloud.lists`): each person's lists of saved projects (published homes and pieces by kind, owner and id; `cleanList` in app-data.js), at most 100, shown in Saved (`#saved`, one list at `#saved/<id>`). A list is private until its owner shares it with a link (`#list=<token>`), which opens it read-only for anyone; turning sharing off deletes the link for good.
- On the web only, the AWS runtime also has `sharing` (`S.cloud.sharing`): homes shared with you, invites and who has access, versions, and saves of anyone's home you can edit. Every draft save carries the revision it started from; one made from an older copy fails with `code: 'conflict'` and the newer home, and `saveDraft` (app-data.js) then sends nothing more for that home until the studio's dialog settles it. Roles, invites, versions and the table layout: `infra/README.md` and `infra/lambda/api.mjs`, whose `ROUTES` the stack and the dev server both use.
- Pictures and models are stored as `/_blob/<32-hex id>`. On AWS, CloudFront serves them from S3; offline, `blobSrc()` maps them to object URLs.
- Model: a home has `rooms[]`, `cover` (its picture, an uploaded view; `coverPicked` when its owner chose it with "Use this view as its picture", so publishing keeps it instead of taking the view of the moment) and `recent` (the refs of the catalogue's materials picked for it lately, newest first, for the pickers' "In this home"; left out of the published copy). Each room has `x`, `z` (its centre in the home's plan), `w`, `l`, `h`, `lockMeasures` (when true, its size, place and openings can't be dragged or changed), `openings[]` (window, door, radiator on a wall, `off` measured from the left facing the wall), `walls{back,front,left,right}` (layout whole or split, `lo`/`hi` zones with their finish, the rail: `trim` its colour and `trimPaint` the library's paint it comes from), `frames[]` (mouldings: a wall, `u` from its left end, `v` from the floor; and, shared with the copies that have the same `link`, the kind, size, shop's moulding, colour (`mould`, with `paint` when it's a paint from the library) and inside finish), and `items[]` (`x`, `z` in room coordinates, `rot` in quarter turns, `locked` when it's locked in place, `piece` the id of the project it was published as (dropped on copies), `light` on a lamp whose light isn't the usual warm, normal one (`tone` neutral or cool, `level` dim or bright; LAMP_TONES and LAMP_LEVELS in engine.js), `p` a copy of the product; on a piece Kobo takes apart, `p.make` holds what was chosen in How it's made: its drawers' runners, a key of `RUNNERS` in `app-data.js`, and its boards' refs).
- Engine: `buildRoom()` rebuilds the whole home. Doors in a shared wall cut through both rooms (`passOps`). The wall helpers work on the room set by `ctx(room)`.

## Rules

- Everything read from storage is untrusted (other people's homes and shops): pass it through the cleaners (`cleanHome`, `cleanShop`, `cleanProduct`, `cleanImg`, `cleanPaint`) and put names into the page with `textContent` (see the `fills` / `data-fill` pattern), never as HTML.
- AWS: pay per use only. No VPC, NAT, provisioned capacity, OpenSearch, WAF or other custom domain without asking (app.kobo.design, `domain` in `infra/cdk.json`, was asked for; kobo.design itself is for a landing page). Keep the API throttle and the budget alert.
- The repository is public: no personal names, keys or third-party photos in it.
- Kobo was called Nido until 2026-11-29. What people kept from then still opens through `FROM_NIDO` (app-data.js) and the offline database move in runtime-local.js: the word nido is in the code only there, on purpose. Keep them.
- UI copy: plain, active voice, written from the user's side; British/Spanish units (cm, m², €).
