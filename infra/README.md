# Kobo on AWS

A proof-of-concept setup where everything is paid per use. Nothing runs, or bills, by the hour.

| Piece | Service | Why it stays cheap |
| --- | --- | --- |
| The app | S3 + CloudFront (cheapest price class: Europe and North America) | One 2 MB page, cached at the edge for a day; a deploy clears it. Browsers check it on every load and download it again only after a deploy, so a reload always brings the new version. What it fetches only when used (`assets/`, e.g. the 0.5 MB PDF maker) goes up first by its own deployment (`DeployAssets`), named by content, cached a year, old ones kept. CloudFront has a permanent free allowance. |
| Data | DynamoDB, one table, on-demand | Pay per read and write, no capacity reserved. With `keepData` (set for the live app) point-in-time recovery is on: any second of the last 35 days can be restored, billed per GB stored (about $0.20 a GB a month, cents for Kobo). Invites and old versions carry a time to live (`expiresAt`), so DynamoDB deletes them itself, at no charge. |
| API | HTTP API (the cheaper API Gateway type) + one Lambda on ARM, 256 MB | Pay per request. Throttled to 10 requests a second (bursts of 20) so a bug or a bot can't run up a bill. |
| Pictures and 3D models | S3, uploaded straight from the browser, served through CloudFront at `/_blob/` | At most 10 MB per file. With `keepData` the bucket keeps a replaced or deleted file for 30 days, then drops it. |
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

The dev server runs the real API code against an in-memory table (saved in `dev/.data.json`), stores uploads in memory, and replaces Cognito with a name prompt. Sign in as `dev-admin` to act as an admin.

## Data layout

One table, keys `PK` and `SK`, and one index `GSI1`:

| PK | SK | What | GSI1 |
| --- | --- | --- | --- |
| `USER#<sub>` | `DRAFT#<id>` | A person's home: theirs, and whoever they share it with. `rev` counts its saves | |
| `USER#<sub>` | `HOME#<id>` | A published home and its summary | `PUBLISHED` / time, newest first |
| `USER#<member>` | `SHARED#<owner>#<id>` | A home shared with someone (their side): what they can do, whose it is | |
| `USER#<owner>` | `MEMBER#<id>#<member>` | The same share (the owner's side) | |
| `USER#<owner>` | `PENDING#<id>#<hash>` | An invite not used yet (the owner's side) | |
| `INVITE#<hash>` | `INVITE` | The invite itself, found by the SHA-256 of its link's token | |
| `USER#<owner>` | `VERS#<id>#<time>` | A version of a home: when, and who saved it | |
| `VERDOC#<owner>#<id>#<time>` | `DOC` | That version's home | |
| `SHOP#<sub>` | `SHOP` | A shop and its products | `SHOPS` / id |
| `SETTING#<id>` | `SETTING` | One of Kobo's settings (`SETTINGS` in `lambda/api.mjs`: `affiliates`, the affiliate programmes; `explore`, Explore's seasons and ads). Everyone reads it, admins write it | |
| `USER#<sub>` | `RATED#<kind>#<owner>#<id>` | Someone's stars (1 to 5) for a published home or piece (`kind` home or piece) | |
| `USER#<sub>` | `LIST#<id>` | A list of projects someone saved (`doc`), with `token` while it's shared with a link. At most 100 each | |
| `LISTLINK#<token>` | `LINK` | A list's share link: whoever has the token reads the list (`GET /api/lists/{token}`). Deleted when sharing is turned off or the list is deleted | |
| `RATING#<kind>#<owner>#<id>` | `TOTAL` | That project's ratings added up (`sum`, `count`, `ver`), changed in one transaction with the rating; kept after unpublishing | `RATINGS#<kind>` / `<owner>#<id>` |
| `USER#<sub>` | `SAVED#<kind>#<owner>#<id>` | That someone has a published home or piece in one of their lists: one mark however many lists hold it, never for their own. Kept in step with their lists on every list change (`syncSaves`); `USER#<sub>` / `SAVESYNC` says their older lists were counted once | |
| `SAVES#<kind>#<owner>#<id>` | `TOTAL` | How many people saved it (`count`, `ver`), changed with a mark in one transaction; the lists of homes and pieces carry it as `saves` | `SAVES#<kind>` / `<owner>#<id>` |
| `FEEDBACK` | `FB#<id>` | What someone sent from Feedback in the app: `kind` (idea, problem, praise, privacy, other), `text` (at most 2,000 characters), `where` (the page's kind), `at`, and `owner` and `ownerName` when signed in; `done` when an admin marks it. Sent with `POST /api/feedback` (signed out) or `POST /api/me/feedback`; only admins read it (`GET /api/feedback`) and mark it (`PUT /api/feedback/{id}`) | |
| `MAKER#<sub>` | `MAKER` | A maker, one per account: their own version (`doc`) and the copy an admin checked (`pub`, what the Makers page shows), each service's last decision (`svc`), their code, their account's email (only to write to them), `queued`, `hidden` (`reports` or `admin`), the last check's ticks and note, and `rev`, so a maker's change and an admin's check can't overwrite each other | `MAKERS` / `<sub>`, only while listed |
| `MAKER#<sub>` | `REPORT#<reporter>` | Someone's report of a listed maker (one each): kind, text, their name. Two of them hide the profile; a check deletes them | |
| `MAKERQ` | `MAKER#<sub>` | A maker in Admin's list: `why` is `new`, `changed`, `reports` or `hidden`. Makers checked more than a year ago join the list as `recheck` without an item | |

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
