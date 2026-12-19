# Kobo on AWS

A proof-of-concept setup where everything is paid per use. Nothing runs, or bills, by the hour.

| Piece | Service | Why it stays cheap |
| --- | --- | --- |
| The app | S3 + CloudFront (cheapest price class: Europe and North America) | One 2 MB page, cached at the edge for a day; a deploy clears it. Browsers check it on every load and download it again only after a deploy, so a reload always brings the new version. What it fetches only when used (`assets/`, e.g. the 0.5 MB PDF maker) goes up first by its own deployment (`DeployAssets`), named by content, cached a year, old ones kept. CloudFront has a permanent free allowance. |
| Data | DynamoDB, one table, on-demand | Pay per read and write, no capacity reserved. With `keepData` (set for the live app) point-in-time recovery is on: any second of the last 35 days can be restored, billed per GB stored (about $0.20 a GB a month, cents for Kobo). Invites and old versions carry a time to live (`expiresAt`), so DynamoDB deletes them itself, at no charge. |
| API | HTTP API (the cheaper API Gateway type) + one Lambda on ARM, 256 MB | Pay per request. Throttled to 10 requests a second (bursts of 20) so a bug or a bot can't run up a bill. |
| Pictures and 3D models | S3, uploaded straight from the browser, served through CloudFront at `/_blob/` | At most 10 MB per file. With `keepData` the bucket keeps a replaced or deleted file for 30 days, then drops it. |
| A piece's pictures | Rekognition (`DetectModerationLabels` and `DetectFaces`), in the stack's region | Pay per picture: two calls, about $0.002 together (check your region's prices). Nothing when nobody adds one. At most 20 checks a person a day. See [A piece's pictures](#a-pieces-pictures). |
| Sign-in | Cognito, Lite plan, its hosted sign-in page | Free allowance of monthly users. |
| Logs | CloudWatch | Kept for one week. |
| IKEA catalogue | Bundled in the Lambda | Stores nothing, needs no seeding. |
| Own address (optional) | Route 53 records, and an ACM certificate in us-east-1 | The certificate is free and renews itself. Lookups of an address that points at CloudFront are free; the domain's zone costs $0.50 a month. |
| Email (optional) | SES: sending from Kobo's address, and receiving at it (S3 for 30 days, a small Python Lambda that forwards) | About $0.10 per 1,000 emails sent or received; nothing monthly. |

There's no VPC, NAT gateway or WAF; each of those costs money every month whether it's used or not. An own address costs a little every month too (its zone, plus the domain's yearly fee), so it's optional: see [Own address](#own-address). With a handful of testers, the rest typically costs well under a dollar a month, mostly within AWS's free allowances. Check current prices for your region before relying on that.

## Deploy

You need Node.js 20 or newer and an AWS account with the AWS CLI set up (`aws configure`). Choose a region in your profile: Ireland (`eu-west-1`) has every service used here.

```bash
# from the project root: build the app
npm install
npm run build

# then the infrastructure
cd infra
npm install
npx cdk bootstrap                                     # once per account and region (with an own address, us-east-1 too)
npx cdk deploy --all -c budgetEmail=you@example.com   # optional: an email at 50% and 100% of $5 a month
```

The deploy prints `SiteUrl`: open it and sign up. To moderate Explore (take anyone's home out of it), add yourself to the `admins` group:

```bash
aws cognito-idp admin-add-user-to-group --user-pool-id <UserPoolId from the output> --username you@example.com --group-name admins
```

After changing the app, `npm run deploy` (in `infra/`) rebuilds and uploads it.

Options, passed as `-c name=value`:

| Name | Default | What it does |
| --- | --- | --- |
| `budgetEmail` | none | Sends a budget alert to this address |
| `budgetUsd` | `5` | Monthly amount for the budget alert |
| `keepData` | `false`; `cdk.json` sets `true` | `true` keeps the table, user pool and uploads when the stack is destroyed or a resource is replaced, turns on deletion protection for the table and the user pool, point-in-time recovery for the table, and 30 days of old versions for uploads. Leave it `false` only for a throwaway copy |
| `rateLimit`, `burstLimit` | `10`, `20` | API requests per second |
| `authDomainPrefix` | `kobo-<account id>`; `cdk.json` sets `kobo-design` | Prefix of the Cognito sign-in page address (must be unique worldwide) |
| `devOrigins` | none | Extra addresses allowed to sign in, e.g. `http://localhost:8080` |
| `gaId` | none; `cdk.json` sets this deployment's, `G-3GDL2QQJV3` | Google Analytics 4's measurement id, passed to the app in `config.json`; the app asks for consent before loading it, and without one never does |
| `domain` | none; `cdk.json` sets this deployment's, `app.kobo.design` | The site's own address: see [Own address](#own-address) |
| `zone` | the `domain` itself; `cdk.json` sets `kobo.design` | The Route 53 zone the address goes in |
| `googleSignIn` | `false`; `cdk.json` sets `true` | Offers Google on the sign-in page: see [Google sign-in](#google-sign-in) |
| `email` | none; `cdk.json` sets `hello@kobo.design` | Kobo's own address, at the zone: the API sends from it through SES, and the app shows it. See [Email](#email) |
| `emailForward` | none | Where mail to `email` is forwarded. Pass it at deploy, like `budgetEmail`, so it stays out of the repository. Without it, Kobo sends but doesn't receive |
| `design` | `false` | Turns on Describe it: the API asks DeepSeek's own API to draft and change Kobo's cabinets. Needs the key in Parameter Store first: see [Describe it](#describe-it) |
| `deepseekModel` | `deepseek-flash` | The DeepSeek model Describe it asks |

## Own address

With `domain` set (this deployment: `app.kobo.design`, in the zone `kobo.design`, whose own name is kept for a landing page), the deploy also:

- makes a certificate for the address in a second stack, `KoboCert`, in us-east-1, because CloudFront takes certificates only from there. ACM proves the address with a record in its Route 53 zone and renews the certificate by itself. The main stack reads the certificate from `KoboCert`'s outputs (`Fn::GetStackOutput`: `cdk.json` makes CDK's cross-stack references `weak`), so no export ties the two stacks together; `cdk deploy --all` deploys them in order.
- has CloudFront answer at the address, and points the address at it in the zone (A and AAAA alias records).
- lets sign-in send people back to the address. CloudFront's own address (`CdnUrl` in the output) keeps working, sign-in included; browsers keep sign-ins and saved data per address, so the two don't share them.

Before the first deploy with it:

- The zone (`zone`, or the address itself when that's left out) must be a public zone in Route 53, in the same account; registering the domain through Route 53 makes it. Until it exists, `cdk` stops at the lookup ("Found zones: []").
- Bootstrap us-east-1 as well: `npx cdk bootstrap` does every region the app uses.

CDK saves what it looked up (the zone) in `cdk.context.json`, which git ignores because it names the AWS account. To drop the address, remove `domain` from `cdk.json`, deploy, then delete `KoboCert` (`aws cloudformation delete-stack --stack-name KoboCert --region us-east-1`).

## Google sign-in

With `googleSignIn` set, Cognito's sign-in page offers Google next to the email form. The Google provider itself is added by hand, once, so its secret stays out of this repository and the stack's templates:

1. In Google Cloud, create an OAuth client of the type Web application. Its authorized JavaScript origin is the sign-in address (`SignInUrl` in the deploy's output), and its authorized redirect URI is that address followed by `/oauth2/idpresponse`. Add `amazoncognito.com` to the consent screen's authorized domains. Until the app is published, only its test users can sign in with Google; publishing needs a home page and a privacy policy link on the consent screen, and with only the basic scopes (openid, email, profile) no review by Google.
2. In the Cognito console, in the user pool's social and external providers, add Google with that client's ID and secret, the scopes `openid email profile`, and these attributes: `email` from `email`, `email_verified` from `email_verified`, `name` from `name`.
3. Deploy. Until the provider exists, the deploy stops with "The provider Google does not exist".

Someone who signed up with an email address and then signs in with Google gets a second, empty account. To join them, link the Google identity to the first account with `aws cognito-idp admin-link-provider-for-user`. It needs the Google account's id: sign in with Google once, note the new user's name (`Google_<id>`), delete that user, then link.

## Email

With `email` set (this deployment: `hello@kobo.design`), the deploy:

- proves the domain to SES with DKIM (three CNAME records) and gives it its own MAIL FROM, `mail.<zone>` (an MX record and an SPF record), all written into the zone. It also adds a DMARC record that only asks for reports (`p=none`), which suits a new sender. The zone's own TXT record (Google's verification) isn't touched.
- lets the API send from `Kobo <email>`. Makers hear that their application arrived, what the check decided and when their profile is hidden; admins hear, at `email` itself, that a maker is waiting. A refused email is logged and undoes nothing.

With `emailForward` as well (`-c emailForward=you@example.com`):

- the zone's MX record points at SES in the stack's region, and a receipt rule keeps each message for `email` in a private bucket for 30 days, then calls `lambda/mail-forward/index.py`. That forwards it from Kobo's address, named after the sender ("Ana via Kobo"), with Reply-To set to the sender, so answering reaches them. Messages with a virus are dropped; ones SES thinks are spam arrive with "[Spam?]" before the subject.
- a region has one active receipt rule set, so a small custom resource makes Kobo's (`kobo-inbound`) the active one, and turns it off when the stack is removed. Any other rule set active in the same region would stop being active.
- AWS emails `emailForward` a link to verify it: click it once.

**SES starts in its sandbox.** In the sandbox it sends at most 200 emails a day, and only to verified addresses: Kobo's own domain (so admins' emails work) and the verified forward address. Makers' emails are refused until the account has production access. Ask for it once, in the SES console (Account dashboard, "Request production access"), saying what Kobo sends: emails about each maker's own application, to the address they signed in with, a handful a day. Until then the API logs each refused email and goes on.

## Describe it

People describe a piece of furniture in words ("a nightstand 80 × 30 × 40 cm with three drawers", or "bottom drawer twice as tall, push to open, a cable hole in the top"), and Kobo drafts or changes one of its own cabinets. The app sends what they wrote, the piece's design (`src/design.js`: size, base, boards, rows, runners, how deep the drawers go, knobs or handles, holes) and the boards it can be made from to `POST /api/me/design`. The API builds the prompt (`lambda/design.mjs`), asks DeepSeek with thinking off, a 25-second limit and JSON only, and passes back a patch to the design, what DeepSeek assumed, asked and couldn't do. The model never works out a part, a cut or a hole: the app applies the patch, builds the piece and checks it, and sends the checks that fail back for one or two more rounds.

- What the model is told besides the words: HARDWARE, the parts Kobo builds with (`src/data/hardware.json`, docs/CATALOG.md "Hardware": runner lengths and clearances, castors, handles, the knob); TYPICAL SIZES, what IKEA España sells by kind of piece, from `src/data/ikea-es.json`, for its defaults and the options it offers; and KOBO'S NUMBERS for the piece as it is (`fit` in the request: the app's `designFit` works out its weight, how far the drawers reach and what they leave behind, the legs' and castors' height and the handles' spacing; the API keeps only numbers in range, `readFit`). The model sets `drawerLen` to keep a cable hole clear of the drawers; Kobo picks every part.
- Signed in only, on the web only, 30 requests a person a day (`DESIGN_DAY` in `lambda/api.mjs`; admins have no limit). Over it, the API answers 429.
- Each Send costs one AI credit from the person's wallet (`FREE_MONTH` in `lambda/api.mjs`: 50 free a calendar month, UTC, refilled on their first Send of a month and not carried over). The first answer gives an ask id; the app's fix rounds send it back with the same words and cost nothing, up to three answers in all within 30 minutes. No credit left: 402, with the date more come. A failed or unreadable answer gives the credit back. Bought credits (a `bought` count, spent after the free ones and never refilled) are in the data but nobody can buy any yet: payments come later. `GET /api/me/wallet` gives what's left and the last 30 moves; the app shows them in the dialog and under "AI credits…" in the account menu. Admins have no wallet.
- Asking first (`ASK_FIRST` in `lambda/design.mjs`): when a wrong guess would waste the person's time (a new piece with no sizes, a change that can only be made by changing something they didn't ask to change, words that can be read several ways), the model answers `ask_first` with up to three questions, each with two to four options and its own pick, and no patch. The app shows them as chips; "Draw it" sends `answers` (up to 3, each up to 120 characters) with the same words and the ask id, so it costs nothing, and with answers the model never asks again (`ASK_ROUNDS`: the Send, the answers and two fixes).
- Pictures: up to three (`DESIGN_PICTURES`), redrawn in the browser as JPEGs at most 1,024 pixels across and under 700 KB as data URLs (`designPicture`, `MAX_PICTURE`), sent with the first round only. The model says how many it could see (`seen`); when there were pictures and it saw none, the API answers 422, gives the credit back and draws nothing, rather than letting the model guess at a picture it can't see. On 3 December 2026 no model on the PC gateway could see pictures (each said so, or made one up). DeepSeek's own API can: on 19 December 2026 the live `deepseek-flash` read a pencil sketch's sizes and layout right, logged as `pictures: 1, seen: 1`.
- What people write goes to DeepSeek, whose servers are in China. People are never told the model's name: the dialog says an AI service reads it, and the privacy page that it may be handled outside the EU. The API never logs the text, only the model's id, the time it took and how many operations it dropped.
- The Lambda's timeout is 29 seconds for this route's sake: the HTTP API and CloudFront both stop waiting at 30.
- DeepSeek's prepaid balance is the only spending cap. The AWS budget alert doesn't see it.

To turn it on:

1. Create an API key for Kobo at platform.deepseek.com (not another project's), and top up its balance.
2. Keep it in Parameter Store, in the stack's region (eu-west-1 for the live app), typed in your own shell so it never lands in a file:

   ```bash
   aws ssm put-parameter --name /kobo/deepseek-key --type SecureString --value <the key> --region eu-west-1
   ```

   A standard parameter with AWS's own key costs nothing. To change the key later, add `--overwrite`; a running Lambda keeps the old one until it next starts cold.
3. Set `design` to `true` in `cdk.json` (or pass `-c design=true`) and deploy. The Lambda may read that one parameter, and decrypt it only through Parameter Store; `config.json` tells the app to show Describe it.

## Ask Kobo

A chat in the studio, the panel's Ask Kobo tab, that answers questions about the home open, finds what fits, drafts a piece for a
space, decorates and furnishes (CLAUDE.md, "Ask Kobo"). It uses Describe it's model, key and switch: `design` on in `cdk.json` turns
both on, and without the key neither works.

- `POST /api/me/ask` (`lambda/api.mjs`; the prompt and the reader in `lambda/ask.mjs`) takes the words (1 to 600 characters), the
  home as Kobo describes it (at most 24 KB, `MAX_FACTS`), the chat's last 4 exchanges, the results of what Kobo ran for this
  message so far (at most 12 KB, `MAX_RESULTS`) and up to 3 answers to its questions. The model answers with one JSON object on one
  line: an action, questions, or a reply. Kobo's code runs the action in the browser and sends the results back for the reply.
- Each message costs one AI credit from the same wallet as Describe it. The first answer gives an ask id; the rounds after it carry
  it with the same words and cost nothing, up to 4 in all. The day's limit (30, `DESIGN_DAY`, shared with Describe it) counts only
  a request that takes a credit. A failed answer gives its credit back. The ledger names it `ask`.
- An answer may run to 2,400 tokens (`ASK_TOKENS`): a whole flat furnished in three ideas is the longest, and an answer cut short
  can't be read (the 502 "Couldn’t read the answer"). Describe it's cap stays 1,200.
- What goes to the AI service: the home's measurements, its rooms' names, the names of its products, paints and papers, and the
  chat's last exchanges. Never the person's name, email or account, the home's name, or a picture. The API logs only the model's id,
  the time, the action, how many fields it dropped and which round it was; never the words, the home or the reply.
- The Lambda's 29 seconds are per round, not per message: each round is its own request.

Evals: `tests/ask-evals.mjs` with `tests/ask-cases.json`, by hand through a gateway (`LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`)
before changing the prompt or the model. It costs money.

## Search

Finding products by what their words mean, with no call to the AI model (CLAUDE.md, "Search"). It's on since 15 December 2026
(`search` in `cdk.json`, or `-c search=true`); without it the search boxes use their keywords alone, as offline.

- `GET /api/search?q=` (SearchFn, `lambda/search.mjs`; public, as `GET /api/pieces` is) takes the words, 2 to 100 characters once
  normalised (`searchNorm`: lower case, spaces collapsed, accents kept), and answers `{v, hits: [[ref, score]]}`: the 100 products
  nearest them, each at least `SEARCH_FLOOR` (0.25), with `Cache-Control: public, max-age=300, s-maxage=600`. It answers 400 for
  words too short or too long, 503 until the first index exists and 502 when the model fails, those three `no-store`. Its route
  has its own throttle (10 a second, bursts of 20), so typing can't use up the rate that saves need.
- The model is Amazon Titan Text Embeddings V2 (`amazon.titan-embed-text-v2:0`) on Bedrock in the stack's region, at 1,024
  numbers, normalised: AWS's own, with no Marketplace subscription. `searchModel` and `searchDims` in `cdk.json` change it; a
  deploy after either builds a new index, as both are in the fingerprint below.
- The index is `search/<version>.bin` (the vectors as Float32: 7 MB for the 1,714 built-in products) and `search/<version>.json`
  (the model, the size, the refs and each text's hash) in the uploads bucket, private (no CloudFront behaviour reaches
  `search/`), with `search/current.json` naming the one in use; the last 3 are kept. IndexFn (reserved concurrency 1, so runs
  queue) lists the shops as `GET /api/shops` does, embeds only the texts whose hash (SHA-256 of the model, the size and the text)
  the current index hasn't got, and writes nothing when nothing changed. It runs on a deploy that changes the built-in catalogues
  or the code that turns them into text (`SearchIndexOnDeploy`, keyed on their fingerprint), after a shop is saved (ApiFn invokes
  it without waiting, and gives up after 3 seconds), and once a day (`SearchDaily`).
- The caches: SearchFn holds the index in memory while it's warm and reads `current.json` again in the background at most once a
  minute, so a search never waits for it once an index is held. A query's numbers come from memory (the last 1,000), else the
  table (`QVEC#`, 30 days), else the model. CloudFront keeps each answer 10 minutes, keyed on `q` alone; the browser keeps it for
  the session (the last 100) and 5 minutes in its HTTP cache.
- A new or changed product is found by its keywords as soon as the browser reads the shops again (at once after a save, else
  within 5 minutes), and by meaning within about 11 minutes (the index run, the minute's check and CloudFront's ten).
- Logs: a search's time, where its numbers came from and how many hits it found, and an index run's counts; never the words.
  There are no CloudFront or API access logs.
- Cost: Titan costs $0.000026004 per 1,000 input tokens in eu-west-1 (AWS Price List, 14 December 2026). The built-in catalogue
  is about 26,000 tokens, so a whole index costs under a tenth of a cent, and a search the model hasn't seen a few tokens. The
  rest is Lambda, S3, DynamoDB and CloudFront requests, paid per use.
- Live, 15 December 2026: the first index run (on the deploy) took 49 seconds for the 1,714 products, embedding 1,698 texts
  (products with the same text share one) in 154 MB of its 512. A search the model hadn't seen took 1.2 s in SearchFn on a cold
  start (2.1 s at the PC) and 0.13 to 0.15 s warm (0.5 s at the PC); one CloudFront already held came back in 0.1 s
  (`x-cache: Hit`).
- Switching it off (`search` false, then a deploy) removes the functions, the route, the schedule and the behaviour. The `search/`
  objects stay in the uploads bucket until deleted by hand, and the `QVEC#` items expire on their own within 30 days.

Evals: `tests/search-evals.mjs` with `tests/search-cases.json` (98 queries with an answer, 17 without), by hand with the PC's AWS
credentials, before changing the model, its size, `SEARCH_FLOOR`, `searchDoc` or the blend: under a tenth of a cent and about a
minute a model. Cohere's multilingual model is in it, but runs only when named: its first call subscribes the account through
AWS Marketplace.

The dev server (`npm run dev`) has search on with a stand-in that hashes words, so no AWS is needed; `KOBO_EMBED=bedrock` uses
the real model with the PC's credentials, and `KOBO_EMBED=off` turns it off.

## A piece's pictures

A published piece's maker adds up to six photos of it (`lambda/pictures.mjs`; tests in `test/pictures.test.mjs`). How it's made shows them under Photos and in the piece's About tab. Nothing is shown before an automatic check:

1. The app redraws the photo as a JPEG at most 1,600 pixels across, which also drops its location, and asks `POST /api/uploads` with `purpose: "picture"` where to post it. It may only post a JPEG of at most 5 MB, to `_pending/<id>`, which CloudFront doesn't serve.
2. `POST /api/pieces/{owner}/{id}/pictures` with `{ blob }` asks for the check. Only the piece's maker may (any admin, on Kobo's own pieces), 20 a day each (`PICTURE_DAY`; admins have no limit), and a piece with six already checks nothing (409).
3. The API asks Rekognition what's in the picture, where it waits (`moderate` in `lambda/api.mjs`): its moderation labels from 30% confidence and its faces. `pictureVerdict` decides. A picture that passes is copied to `_blob/<id>` and added to the piece's `PICS#` row; one that doesn't is deleted and the app hears 422 with `refused: true`, a `reason` (`face`, `nudity`, `underwear`, `alcohol`, `tobacco`, `violence`, `gambling`, `gesture`, `hate`, `disturbing` or `other`), a `headline` saying what the check saw and a `tip` saying how to take the picture again (`refusalFor` in `lambda/pictures.mjs`; never how sure the check was). The app shows them beside the refused picture. Either way `_pending/` keeps nothing, and the log keeps only the labels' names and confidences and how many faces there were, never the picture or whose it is.

- The policy is `pictureVerdict` in `lambda/pictures.mjs`. The owner chose to ship it strict (4 December 2026) and tune it from the log's findings once real pictures come in: any moderation label at 50% or more refuses the picture, and so does a face Rekognition is 90% sure of that covers more than 1% of it.
- The pictures have a row of their own (`PICS#`), so publishing the piece again keeps them. `DELETE /api/pieces/{owner}/{id}/pictures/{blob}` (its maker or an admin) removes one; taking the piece out of Explore deletes them all. CloudFront keeps its copy of a removed picture for up to a day: the API doesn't clear it, as the Lambda naming its own distribution would make the stack depend on itself.
- `_pending/` empties itself: a lifecycle rule deletes anything there after a day (an upload never checked), and with `keepData` its old versions too, a refused picture's included.
- Without `moderate` and `store` (`makeHandler`), adding a picture answers 503. The dev server passes every picture, or refuses every one with `KOBO_MODERATE`: `face` as if a person were in it, a Rekognition category (`Alcohol`, `Swimwear or Underwear`, `Explicit`…) as if it saw that, `refuse` as something unnamed. No picture leaves the PC.

## The landing page

`../landing` is the page at the main address (`zone` in `cdk.json`, kobo.design), with www sent on to it. It has a CDK app of its own, `bin/landing.mjs`, and one stack, `KoboLanding`, in us-east-1 (`lib/kobo-landing-stack.mjs`): a private bucket, CloudFront, a certificate and the DNS records. Deploying it never touches the app, and `cdk deploy --all` never touches it.

```bash
npm run deploy:landing          # cdk deploy -a "node bin/landing.mjs" KoboLanding
```

The Spanish page is written from the English one: after editing `landing/index.html`, run `python tools/landing_es.py` from the project root, then deploy. Pages are checked again by browsers after five minutes and pictures after a day; a deploy clears CloudFront's copy. To remove it: `npx cdk destroy -a "node bin/landing.mjs" KoboLanding`.

Two DNS records in the zone are not the stack's and must stay: the `google-site-verification` TXT record (Google Search Console) and the `verify.bing.com` CNAME (Bing Webmaster Tools). Without them the search engines stop reporting on the site.

## Remove it

```bash
npx cdk destroy --all
```

With `keepData` false this deletes everything, homes and uploads included. With `keepData` true (the live app, set in `cdk.json`) the table, the user pool and the uploads bucket stay behind and the rest goes; the table and the pool also refuse to be deleted until their deletion protection is turned off by hand.

## Develop without AWS

```bash
npm run dev        # http://localhost:8080, or the next free port if 8080 is taken (it prints the address)
npm test           # API tests
```

The dev server runs the real API code against an in-memory table (saved in `dev/.data.json`), stores uploads in memory, and replaces Cognito with a name prompt. Sign in as `dev-admin` to act as an admin. A piece's pictures pass their check here, unless `KOBO_MODERATE` makes every one fail (`face`, a category such as `Alcohol`, or `refuse`; see [A piece's pictures](#a-pieces-pictures)). Its `config.json` names no measurement id, so the consent bar never shows; `KOBO_GA` names one to try it (a made-up id such as `G-KOBOTEST00`, never the live property's, or local tests count as visits). Signing in as `dev-admin` marks the browser as Kobo's own, which turns analytics off in it for good (`kobo-internal` in localStorage; delete it to be asked again).

Describe it is off in the dev server unless your shell names a model (`devLlm` in `dev/server.mjs`): `DEEPSEEK_API_KEY` asks DeepSeek's API as the live app does (`DEEPSEEK_MODEL` to pick another model), or `LLM_BASE_URL`, `LLM_MODEL` and `LLM_API_KEY` ask any OpenAI-style endpoint, such as a gateway on your PC, with no time limit (`LLM_THINKING=on` leaves the model's thinking on). Never put a key in a file in this repository.

## Data layout

One table, keys `PK` and `SK`, and one index `GSI1`:

| PK | SK | What | GSI1 |
| --- | --- | --- | --- |
| `USER#<sub>` | `DRAFT#<id>` | A person's home: theirs, and whoever they share it with. `rev` counts its saves | |
| `USER#<sub>` | `HOME#<id>` | A published home and its summary | `PUBLISHED` / time, newest first |
| `USER#<sub>` | `PIECE#<id>` | A piece of furniture published as a project, its summary, and `house` when an admin published it as Kobo | `PIECES` / time, newest first |
| `USER#<owner>` | `PICS#<id>` | That piece's pictures (`pictures`: each one's blob id and when it was added, at most six) and `rev`, which every change expects as it read it. Deleted with the piece | |
| `USER#<sub>` | `PICDAY#<yyyy-mm-dd>` | How many pictures someone had checked that day (`n`, at most 20); gone two days later (`expiresAt`) | |
| `USER#<member>` | `SHARED#<owner>#<id>` | A home shared with someone (their side): what they can do, whose it is | |
| `USER#<owner>` | `MEMBER#<id>#<member>` | The same share (the owner's side) | |
| `USER#<owner>` | `PENDING#<id>#<hash>` | An invite not used yet (the owner's side) | |
| `INVITE#<hash>` | `INVITE` | The invite itself, found by the SHA-256 of its link's token | |
| `USER#<owner>` | `VERS#<id>#<time>` | A version of a home: when, and who saved it | |
| `VERDOC#<owner>#<id>#<time>` | `DOC` | That version's home | |
| `SHOP#<sub>` | `SHOP` | A shop and its products | `SHOPS` / id |
| `SETTING#<id>` | `SETTING` | One of Kobo's settings (`SETTINGS` in `lambda/api.mjs`: `affiliates`, the affiliate programmes; `explore`, Explore's seasons and ads; `services`, the Makers' services; `structures`, how IKEA's products open, by ref). Everyone reads it, admins write it | |
| `USER#<sub>` | `RATED#<kind>#<owner>#<id>` | Someone's stars (1 to 5) for a published home or piece (`kind` home or piece) | |
| `USER#<sub>` | `DESIGN#<yyyy-mm-dd>` | How many times someone asked DeepSeek for a design that day (`n`, at most 30); gone two days later (`expiresAt`) | |
| `USER#<sub>` | `WALLET` | Their AI credits: the month the free ones belong to, `free`, `bought`, and `rev`, which every change expects as it read it | |
| `USER#<sub>` | `LEDGER#<time>#<n><rand>` | One move of credits (`kind`: allowance, spend or refund; `n`; `from` free or bought; the Send's `ask`); gone after 400 days (`expiresAt`) | |
| `USER#<sub>` | `ASK#<id>` | A Send that took a credit: its words' SHA-256 (`h`) and how many answers it has had (`rounds`), so its fix rounds are free; gone after 30 minutes | |
| `USER#<sub>` | `LIST#<id>` | A list of projects someone saved (`doc`), with `token` while it's shared with a link. At most 100 each | |
| `LISTLINK#<token>` | `LINK` | A list's share link: whoever has the token reads the list (`GET /api/lists/{token}`). Deleted when sharing is turned off or the list is deleted | |
| `RATING#<kind>#<owner>#<id>` | `TOTAL` | That project's ratings added up (`sum`, `count`, `ver`), changed in one transaction with the rating; kept after unpublishing | `RATINGS#<kind>` / `<owner>#<id>` |
| `USER#<sub>` | `SAVED#<kind>#<owner>#<id>` | That someone has a published home or piece in one of their lists: one mark however many lists hold it, never for their own. Kept in step with their lists on every list change (`syncSaves`); `USER#<sub>` / `SAVESYNC` says their older lists were counted once | |
| `SAVES#<kind>#<owner>#<id>` | `TOTAL` | How many people saved it (`count`, `ver`), changed with a mark in one transaction; the lists of homes and pieces carry it as `saves` | `SAVES#<kind>` / `<owner>#<id>` |
| `FEEDBACK` | `FB#<id>` | What someone sent from Feedback in the app: `kind` (idea, problem, praise, privacy, other), `text` (at most 2,000 characters), `where` (the page's kind), `at`, and `owner` and `ownerName` when signed in; `done` when an admin marks it. Sent with `POST /api/feedback` (signed out) or `POST /api/me/feedback`; only admins read it (`GET /api/feedback`) and mark it (`PUT /api/feedback/{id}`) | |
| `MAKER#<sub>` | `MAKER` | A maker, one per account: their own version (`doc`) and the copy an admin checked (`pub`, what the Makers page shows), each service's last decision (`svc`), their code, their account's email (only to write to them), `queued`, `hidden` (`reports` or `admin`), the last check's ticks and note, and `rev`, so a maker's change and an admin's check can't overwrite each other | `MAKERS` / `<sub>`, only while listed |
| `MAKER#<sub>` | `REPORT#<reporter>` | Someone's report of a listed maker (one each): kind, text, their name. Two of them hide the profile; a check deletes them | |
| `MAKERQ` | `MAKER#<sub>` | A maker in Admin's list: `why` is `new`, `changed`, `reports` or `hidden`. Makers checked more than a year ago join the list as `recheck` without an item | |
| `QVEC#<hash>` | `QVEC` | The numbers for a search's words (`v`, Float32 in base64), found by the SHA-256 of the model, its size and the words; nothing about who searched. Gone after 30 days (`expiresAt`) | |

Homes, shops and settings are stored as JSON text. The app checks and cleans everything it reads, and the API limits each document to 350 KB.

**Saving, sharing, versions** (`lambda/api.mjs`; tests in `test/sharing.test.mjs`):

- Every save sends the revision it started from. One made from an older copy (another tab or device, or someone you share the home with) gets a 409 with the newer home instead of overwriting it; the app asks whether to open the newer one or keep yours, and keeping yours makes the newer one a version first. Pages opened before revisions existed still save as they did.
- A version is the home as it was before a sitting of changes: at most one every 15 minutes, plus one before a restore and before a save that replaces someone else's. Kept 30 days (`expiresAt`); the API also hides expired ones itself, as DynamoDB deletes them some hours or days late.
- Only a home's owner shares it. An invite is a link with a random 192-bit token that works once, for 7 days, to view or to edit; the table keeps only the token's hash. Accepting deletes the invite and records the share on both sides in one transaction, so two people can't both use it. At most 20 invites wait at once and 50 people share a home.
- Viewers open a home; editors also save it and see and restore its versions; the owner also manages who has access, publishes and deletes. Deleting a home ends its shares and invites; its versions expire on their own.
- `ROUTES` in `lambda/api.mjs` lists every route; the stack and the dev server both read it.

**Makers** (`lambda/api.mjs`; tests in `test/makers.test.mjs`):

- The services makers pick from are a setting, `services` (`DEFAULT_SERVICES` until an admin saves the list). A service can be renamed or retired, never removed: the API refuses a list that drops one. A maker keeps a retired service they have; nobody new can pick it.
- `GET /api/me/maker` gives each person a code (`kobo-` and six letters and numbers) before they apply, to put on one of their links. `PUT /api/me/maker` saves their profile; with `submit` it goes to Admin, once complete. While they're listed, changes wait for a check and the Makers page keeps the checked copy, except that a service they stop offering leaves it at once.
- `PUT /api/admin/makers/{id}` is a check: a decision for every service, the four checks (`MAKER_CHECKS`) ticked before any is approved, a reason from `MAKER_REASONS` for each one turned down. It needs the revision the admin saw. `action: 'hide'` takes a maker off the Makers page.
- `POST /api/makers/{id}/report`: one report each, never your own; two hide the profile until a check.
