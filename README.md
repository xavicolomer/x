# Kobo

Draw a room or a whole flat in 3D from its measurements, furnish it with real products, try paint and wallpaper on the walls, and see what it all costs, including how many tins of paint and rolls of wallpaper to buy.

It runs **offline**: everything is in one HTML file, with nothing loaded from the internet.

## Use it

Open `dist/kobo.html` in Chrome, Edge, Firefox or Safari. Double-clicking the file is enough; no server or internet needed.

- **My homes**: start from one room or the example two-bedroom flat. Add rooms next to others, with a door between them. In Plan view, drag rooms to arrange them; they snap together with a 10 cm wall between.
- **Pick a room** from the menu beside the home's name (or tap it) to work on it on its own: size, windows, doors, radiators, wall finishes, mouldings and furniture.
- **Catalogue**: generic pieces plus 229 IKEA España products with their real sizes and prices (copied from ikea.com/es on 20 November, 3 and 8 December 2026; check the links for today's prices).
- **For shops**: add your own products, wallpapers (with repeat and roll size) and paints (with tin size and coverage).
- **Shopping**: furniture, wallpaper rolls and paint tins for the whole home, with links to buy.
- **Download** saves a home as a `.kobo.json` file, pictures included. **Open a file** (in My homes) opens one, on this computer or any other. That's how to back up or share a home.

Your homes, products and pictures are kept in this browser's storage on this computer. Clearing the browser's site data deletes them, so download the homes you want to keep. A private window keeps nothing after it closes.

## Build

```bash
npm install
npm run build
```

This writes:

- `dist/kobo.html`: the offline app, one file (three.js, fonts and the IKEA catalogue inside).
- `dist/web/index.html`: the same file, for the AWS website (see below).
- `dist/kobo-claude.html`: the same app as a claude.ai artifact, where homes and shops are shared with everyone the artifact is shared with.

## Online, on AWS

`infra/` deploys Kobo as a website with sign-in, so homes are kept in people's accounts, Explore is shared and shops can list products. It's set up for proofs of concept: everything is pay per use (DynamoDB on-demand, Lambda, HTTP API, S3, CloudFront, Cognito Lite). See [infra/README.md](infra/README.md) to deploy it, or `cd infra && npm install && npm run dev` to try it locally without AWS.

The same `kobo.html` works in all three places. Opened from disk it keeps everything in the browser; served with a `config.json` that names an API, it signs people in and uses that API.

`npm run serve` serves `dist/` at http://localhost:8080 if you prefer a local server.

## Project layout

| Path | What it is |
| --- | --- |
| `src/index.html` | Page shell: the 3D stage, fonts and the few styles that aren't components |
| `src/engine.js` | 3D engine: rooms, walls, doors through shared walls, furniture models, cameras |
| `src/finish.js` | Wall finishes: paint, patterns, panelling, wallpaper, rails, mouldings |
| `src/app-data.js` | Data model (homes → rooms → walls, openings, items), templates, catalogue, storage calls |
| `src/plans.js`, `src/kits.js`, `src/fits.js`, `src/social.js` | What a home needs bought, How it's made's kits, what fits a space, Explore, ratings, lists and sharing |
| `src/ui/` | Screens, in React + MUI: the theme, the pages, the studio, the dialogs and the guides (CLAUDE.md, "How it fits together") |
| `src/runtime-local.js` | Offline storage (IndexedDB), used when the file is opened from disk |
| `src/runtime-aws.js` | AWS storage and Cognito sign-in, used when the site has a `config.json` |
| `infra/` | AWS CDK stack, the API Lambda, a local dev server and API tests |
| `src/data/ikea-es.json` | The bundled IKEA España catalogue |
| `src/fonts/` | Bricolage Grotesque, Manrope and JetBrains Mono (Latin subsets) |
| `tools/fetch_ikea.py` | The IKEA catalogue from ikea.com/es: `python3 tools/fetch_ikea.py src/data/ikea-es.json` rechecks every product's price on its own page and keeps them all; `--popular <kind>` lists IKEA's most popular in that kind's categories, `--search "term"` lists more (best first by `rank()`: the stars, pulled towards IKEA's average until enough people rated it), `--add <kind> <ids>` adds them. Then `npm run build` |
| `tools/fetch_fonts.py` | Downloads the fonts again |

The source files share one scope: the build joins the logic and then the screens (`LOGIC` and `UI` in build.mjs) and bundles three.js, React and MUI with esbuild.

## Limits

- Rooms are rectangles placed side by side; L-shaped rooms and angled walls aren't supported yet.
- Furniture can't be moved from one room to another; remove it and add it again.
- Colours on screen are approximations: check paint and wallpaper samples in real light.
