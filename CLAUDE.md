# Nido Rooms

A 3D home planner: draw rooms or a whole flat from measurements, decorate walls (paint, patterns, panelling, wallpaper, rails, mouldings), furnish with generic pieces, IKEA España products or shops' own products, and work out the shopping list, wallpaper rolls and paint tins. Proofs of concept: keep costs and complexity low.

## Commands

```bash
npm install && npm run build        # builds dist/nido.html (offline), dist/web/index.html (AWS), dist/nido-claude.html (claude.ai)
npm test                            # API unit tests (infra/test)
npm run test:e2e                    # browser tests; first run: npx playwright install chromium
cd infra && npm install && npm run dev   # local server with the real API code, on 8080 or the next free port
cd infra && npx cdk deploy          # AWS; see infra/README.md
```

Always run `npm run build` after editing `src/`: `dist/` is committed and is what people open.

## How it fits together

- `src/*.js` are not ES modules. `build.mjs` concatenates them into one scope in this order: `engine.js` (with `finish.js` inserted at `/*@@FINISH@@*/`), `runtime-local.js`, `runtime-aws.js`, `app-data.js`, `catalog.js`, `app-ui.js`, `assembly.js` (the How it's made view). Then it bundles three.js with esbuild and inlines fonts and the built-in catalogues in `src/data/` (IKEA España, Servei Estació, the provisional Nido Paint, and the colour charts of Bruguer and Titanlux, kept as compact ranges of colours; see `docs/CATALOG.md`). Top-level names are shared across files, so check for clashes when adding them.
- The app talks to storage only through a "runtime" with the calls `db`, `user`, `assets`, `downloads` (shaped like the claude.ai artifact platform). `connect()` in `app-data.js` picks one:
  - inside claude.ai: `window.claude`;
  - served with a `config.json` naming an API: `awsRuntime(cfg)` (Cognito sign-in, the Lambda API, S3 uploads);
  - otherwise (opened from disk): `localRuntime` (IndexedDB).
- Data paths the app uses: `data/users/<id>/<homeId>` (drafts), `homes/<owner>/rooms/<homeId>` (published), `homes/<owner>` (published list), `shops/<id>`, `settings/affiliates` (Nido's affiliate programmes, one per shop website: everyone reads it, admins write it from Settings). `runtime-aws.js` maps these onto API routes.
- On the web only, the AWS runtime also has `sharing` (`S.cloud.sharing`): homes shared with you, invites and who has access, versions, and saves of anyone's home you can edit. Every draft save carries the revision it started from; one made from an older copy fails with `code: 'conflict'` and the newer home, and `saveDraft` (app-data.js) then sends nothing more for that home until the studio's dialog settles it. Roles, invites, versions and the table layout: `infra/README.md` and `infra/lambda/api.mjs`, whose `ROUTES` the stack and the dev server both use.
- Pictures and models are stored as `/_blob/<32-hex id>`. On AWS, CloudFront serves them from S3; offline, `blobSrc()` maps them to object URLs.
- Model: a home has `rooms[]` and `recent` (the refs of the catalogue's materials picked for it lately, newest first, for the pickers' "In this home"; left out of the published copy). Each room has `x`, `z` (its centre in the home's plan), `w`, `l`, `h`, `lockMeasures` (when true, its size, place and openings can't be dragged or changed), `openings[]` (window, door, radiator on a wall, `off` measured from the left facing the wall), `walls{back,front,left,right}` (layout whole or split, `lo`/`hi` zones with their finish, the rail: `trim` its colour and `trimPaint` the library's paint it comes from), `frames[]` (mouldings: a wall, `u` from its left end, `v` from the floor; and, shared with the copies that have the same `link`, the kind, size, shop's moulding, colour (`mould`, with `paint` when it's a paint from the library) and inside finish), and `items[]` (`x`, `z` in room coordinates, `rot` in quarter turns, `locked` when it's locked in place, `p` a copy of the product; on a piece Nido takes apart, `p.make` holds what was chosen in How it's made: its drawers' runners, a key of `RUNNERS` in `app-data.js`, and its boards' refs).
- Engine: `buildRoom()` rebuilds the whole home. Doors in a shared wall cut through both rooms (`passOps`). The wall helpers work on the room set by `ctx(room)`.

## Rules

- Everything read from storage is untrusted (other people's homes and shops): pass it through the cleaners (`cleanHome`, `cleanShop`, `cleanProduct`, `cleanImg`, `cleanPaint`) and put names into the page with `textContent` (see the `fills` / `data-fill` pattern), never as HTML.
- AWS: pay per use only. No VPC, NAT, provisioned capacity, OpenSearch, WAF or custom domain without asking. Keep the API throttle and the budget alert.
- The repository is public: no personal names, keys or third-party photos in it.
- UI copy: plain, active voice, written from the user's side; British/Spanish units (cm, m², €).
