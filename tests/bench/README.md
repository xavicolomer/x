# The bench

Words or a picture go to the AI model, its design becomes an exploded view, and we judge it and keep correcting (the owner, 25 December 2026). It changes nothing in the app: it runs the app's own code (the prompt, the checks, the builder) on this computer.

The model only says what the piece is: its size, its rows from the top, what it stands on. Kobo's code works out the boards, the joints and every hole, so a wrong exploded view is either a wrong reading by the model or a fault in Kobo's builder, and the bench tells the two apart.

## The two loops

**One piece.** The model answers, Kobo builds it and checks it, and the page shows it apart, together and cut open. The owner says Good or Not right, with what should change:

- Good: that design becomes the piece's right answer, and every later run is held to it.
- Not right: the model changes its own answer, with the picture it had, and the page shows the new take.

**The whole system.** The model doesn't learn. What gets better is the prompt, the examples, the checks and Kobo's code:

1. `run` asks every question until it has three answers, and scores each against its right one.
2. Its summary says what goes wrong most: the base, the drawers, the heights.
3. Make one correction: to what the model is asked in `tries.mjs`, or to the checks (`src/design.js`) or the builder (`src/kits.js`).
4. `run` again, with `--try` naming the correction and `--note` saying what changed. It answers Keep it, Put it back or Not yet.

A correction in `tries.mjs` reaches only the bench. The live app keeps its prompt (`infra/lambda/design.mjs`) until a kept correction is copied there and deployed, on the owner's word. Then it comes out of `tries.mjs`. Before that, ask it what the bench doesn't: `lines` did well here, and would have broken two questions the app had right ("Found so far").

## Commands

From the repo's root:

```bash
node tests/bench/bench.mjs page                                  # builds the page into private/site/
node tests/bench/bench.mjs run --note "what the live app asks"    # 77 questions, until each has three answers
node tests/bench/bench.mjs run --try name --note "what it changes" # a correction in tries.mjs: only the questions it changes
node tests/bench/bench.mjs run --again --note "the same again"    # three more answers to each, when it's too close to call
node tests/bench/bench.mjs run --grid --note "dots to measure by"
node tests/bench/bench.mjs run --only sketch,chest               # a quick look, not recorded
node tests/bench/bench.mjs run --set pieces --times 4 --show     # the second set: metal frames, desks, wall pieces, and sketches
node tests/bench/bench.mjs add --id desk --said "A desk, 120 cm wide, two drawers" --picture desk.jpg
node tests/bench/bench.mjs verdicts rows.json                    # what was saved on the page: [{ id, data }]
```

`run`, `add` and a Not right need a model: `DEEPSEEK_API_KEY` in your shell, or `LLM_BASE_URL` and `LLM_MODEL` (infra/README.md, "Develop without AWS"). `--fake 0.3` uses a stand-in that gets that share wrong, to try the bench itself; it writes only to `private/fake/`.

The page is a private artifact on claude.ai, with a small database for the verdicts. After `page`, publish `private/site/` to it again.

## What it's tested on

- Six pieces with a right answer (`answers.json`): the five real answers of 19 December 2026, and a chest on wheels.
- Four more whose picture shows something else (`shows` in `answers.json`): the gap a bookcase goes in, the window a chest goes under, a wardrobe to go with, and a chest whose handles they like. The words say what to make.
- IKEA's 50 pieces whose structure Kobo has. Kobo draws the picture from the right answer, so no shop's photo is needed. 18 of them have columns, which the prompt doesn't offer yet, so none of those can be right: the page leaves them out of the score.
- Five of IKEA's pieces again, with words that change what the picture shows ("but on wheels"). The words should win.
- Eleven pictures with a size missing: a chest drawn from the front with no depth, a gap and a wardrobe with no sizes, and eight of IKEA's pieces with words that give none ("Make this") or only the width. It has to ask, once, and gets the piece's real size for an answer (`asks` in `answers.json`; `may` where asking or not is as good). A twelfth has its sizes written on the picture, so asking is needless, as it is everywhere else.

14 of IKEA's pieces, and four of those with no size, are held out: scored and counted, but never named, left off the page and out of the summary of what went wrong, so the prompt isn't fitted to the pictures it's tested on.

There are no photos in it, and only one sketch of a piece: IKEA's pieces are Kobo's own drawings, clean and on a plain ground. People will send photos and sketches, so the score says how well the model reads a clear picture, not theirs. `add` puts one in.

## The second set: sketches, and the kinds the first one lacks

`--set pieces` asks 72 more questions (the owner, 27 December 2026: "should we run more benchmarks? to see how close we are from the design? maybe we can use napkins design as well"). It has a record of its own, `ledger-pieces.jsonl`.

- **18 pieces** (`pieces.mjs`): thirteen metal frames (posts, closed ends, crossed, leaning and splayed legs, diagonals, pipe, rectangular tube), two desks, a floating shelf, a wall cupboard and an open wardrobe. Each is asked three ways: in words; as Kobo's drawing with only its size in words; and as a sketch with "Make this" and nothing else.
- **18 of IKEA's pieces** as sketches.
- **The sketches** (`napkin.mjs`) are drawn from the right answer: a wobbly pen on paper, the sizes written by hand, handles as rings. The same piece always gives the same sketch. What a sketch can't show isn't counted, or the words say it (a plinth or the floor; fronts with no handles).
- **How close** (`close.mjs`), beside right or wrong: the share of the piece's lines that are where they should be, how far off they are in cm, each side's error, and a leg's lean in degrees. `--show` lays each answer in red over its picture, in `private/show/`.
- 21 of the 72 are held out, by piece, and no picture of theirs is kept.

No person drew any of them. A real sketch has things these don't: lines rubbed out, odd angles, notes, a bad photo.

## When it's right, and when a change is kept

`score.mjs` compares what you see from the front: each drawer, door, open space and the base, by how much they overlap, and the size and the pulls. What the words never said isn't counted. An answer is wrong too when it never asked for a size nobody gave, asked with nothing missing, or asked twice. `rightEnough` decides when that's right, and is the owner's rule to write; until then, every fact right and 80% of the front.

The same words get different answers, so one run proves little. `judge` keeps a change only when the difference is bigger than chance, nothing that was always right is now always wrong, and the held-out pieces didn't get worse.

An answer counts for every prompt that asks its question in the same words, as long as the same model gave it and Kobo reads it the same way. So:

- A correction is asked only the questions it changes, which costs less, and one it doesn't touch can't be lost to chance.
- New questions are asked alone, and join the answers the last kept already has ("More answers").
- When a kept correction moves into the live prompt word for word, `run` finds every question asked already, and costs nothing.

A question whose words, picture or right answer has changed starts again. A run the bench itself spoiled can be marked `"verdict": "void"` in `ledger.jsonl` by hand, saying why: it stays on the page as Not counted.

## How a piece is held together

`fixings.mjs` works out a flat-pack version of any piece (cam locks, their bolts, wooden pins) and checks any version, Kobo's own included. It follows every screw, pin, bolt and cam a millimetre at a time: inside a board it must be in a hole of the right width and depth, with its middle on the hole's to 0.2 mm where a thread grips. It must reach a second board, its head must be in reach, no two holes may meet, and every joint must have something across it.

Where the numbers come from:

| What | Numbers | Source |
|---|---|---|
| Cam lock, 15 mm | hole 14 mm deep in an 18 mm board, 12.5 in a 16, 10.5 in a 12 | [Titus System 5](https://static.richelieu.com/documents/documentsCommandeSpeciale/124/273/9/1242739/pdf_1000322_An.pdf), page 1.35 |
| Its bolt | 34 mm from the joint to the cam's middle, hole 5 × 12 mm in the face, 8 mm in the end | the same, page 1.31 |
| Bolt with two ends | 80 mm between its heads, 8 mm hole | the same, page 1.32 |
| Wooden pin, 8 × 30 mm | 8 mm holes, 2 mm deeper in all than the pin; at most 15 mm in the face of an 18 mm board; 100 to 150 mm apart | [Furnica](https://furnica.com/blogs/guides/wooden-dowel-joint-drilling-guide), and [its guide to the 8 mm pin](https://furnica.com/blogs/guides/drilling-gluing-8mm-wooden-dowels-jig-depth-stop) |
| Along the joint | 37 mm from the front, the next 32 mm on | Häfele's jigs: [one](https://files.hafele.co.uk/CatalogFiles/www/23C3-44.pdf), [two](https://files.hafele.co.uk/CatalogFiles/www/23C3-42.pdf) |
| Wood screws, runners, hinges, wheels | their makers' own | `src/data/hardware.json`, docs/CATALOG.md |

Kobo's own choices: 12 mm of a pin's hole in the face and 20 in the end; the back edge the same as the front.

Worked out, not published: the wheels' screws (4 × 16 mm, from the 4.5 mm holes in the plate), and shorter runner screws where two runners share a board.

Left out: the legs' screws (no leg is picked, so its plate isn't known), the push latches' screws, the bracket to the wall, and how long a knob's screw is (no maker says).

## The guides

`section.mjs` cuts a piece open at any height, from the side, above or the front, on a measured grid: a line every 10 cm, or every centimetre close up. Over it: centre lines, each hole's width and depth, how far it is from the edges, the right angle at the joint, a cam's radius, how far a drawer slides, and a door's radius and angle. The page draws the same guides over the 3D.

`draw.mjs` can put a grid over the picture the model gets (`--grid`): dots, numbered outside the picture, so it can read a height off instead of guessing. The idea is from [Scaffolding Coordinates](https://arxiv.org/abs/2402.12058), which tested it on GPT-4V. Here it didn't help: 86 right against 92 without it, with the bases read as 10 cm, the grid's first line. On the sketch alone it did: all four rows read as what they are, three times of three.

## Found so far

In Kobo's own drilling, as How it's made gives it. `npm test` holds the first two (infra/test/bench.test.mjs).

- **A drawer's knob or handle.** Fixed 28 December 2026. Its hole went only through the front, with the box's own front flat behind it, so nobody could get to the screw. The box's front now has a hole its head goes through.
- **A low drawer.** Fixed 28 December 2026. When its row was under 14 cm high, the front's screws ran into the box's, in all four corners. They now go in further from the sides.
- **Hidden runners' locking devices.** Their 20 mm screws go 4 mm past their pilots, inside the bottom, as `fitPilot` stops short of the far face. Left as it is.
- **Columns.** Pieces with columns come apart into each other by the app's own moves ("All" in How it's made, for a shop's piece): 27 pairs of boards in 8 pieces. The bench's own copy is mended (`spreadColumns`, kobo.mjs). Kobo doesn't cut these yet, and their screws need work before it does.

In the model's answers (25 December 2026, `deepseek-flash`; the 38 pieces without columns, three times each):

| What it's asked | Right, of 114 | Held out, of 27 | |
|---|---|---|---|
| The app's prompt until that day | 55 | 13 | The start |
| Look first: how much of the height each row takes (`look`) | 92 | 21 | Put back: one piece that always worked never does now |
| The same, with the grid | 86 | 20 | Put back: three of those |
| Look first: where each line is in the picture (`lines`) | 94, then 89 | 20, then 21 | Kept |
| The app's prompt now: the same, once it has said what the picture shows | 91 | 20 | Kept |

- **Why the first one missed.** It wrote the change before it had measured the picture. In 75 of its 87 answers every row was left as high as the next, and when a picture showed no legs or knobs it said nothing about them, so Kobo's own came back.
- **What it does now** (`LOOK_FIRST` in infra/lambda/design.mjs). The model starts its answer with what the picture shows: the piece, the place it goes in, or an example to match. For the piece it goes on to what it stands on, its rows, how far down the picture each line is, and its pulls, and then it sets all of those, always. Words without a picture, and changes to a piece, are asked as they always were, and the readers of the answer pass over the extra part.
- **What the bench had missed.** Every picture in it was of the piece. Asked by hand for a bookcase for the gap in a sketch, `lines` drew the gap, one open space, three times of three. Asked for five drawers with handles like a picture's, it drew the picture's four. The prompt it was to replace had both right. That's why the model now says first what the picture shows, and why four such questions are in the bench: 12 right of 12, against 9 with `lines`.
- **What it costs.** About 0.03 US cents a question, from 0.02, and at most a few tenths of a second. One of the 38 pieces, right three times of three before, is right two times of three now.
- **Still wrong.** Heights, in 13 of the 16 wrong answers left to look at, by 3 to 10 cm: low plinths read too high, long legs too short. The sketch, every time: its empty top shelf comes back as a closed front (saying what "open" means didn't help, nor did saying that written words win).

When a size is missing (the same day; 11 such pictures and everything else, three times each):

| What it's asked | Size missing: it asked, of 33 | Right, of 33 | Everything else right, of 144 | |
|---|---|---|---|---|
| The app's prompt now | 6 | 6 | 121 | |
| `sizes`: writes down the sizes somebody gave, and asks for the ones nobody did | 33 | 28 | 112 | Put back: one piece that always worked never does now |
| The same, only when the words don't give all three sizes | 33 | 28 | 121 | Kept, in the app's code since 26 December |

- **Why it didn't ask.** Two rules said opposite things: ask first for a new piece's sizes, and never take a size from a photo, keep the design's. So it kept the 96 × 50 × 90 cm Kobo starts with.
- **What `sizes` does.** After what it sees and before its change, it writes each size as the words or the picture give it, or null. One null and it asks, in one question. For a gap or a wall it asks for that place's size, usually with nothing to pick from, as only they can measure it.
- **Why not always.** Pieces whose words had all three sizes came out worse with it, their heights further off, and they've nothing to gain. Kobo reads the words for that itself (`sized` in design.mjs).
- **Asked by hand.** "You choose the size": it takes a usual one and says so. "Twice as wide": it asks, since nobody said how wide it was. "As high as my desk, 75 cm": it asks for the other two. Two pictures, the piece and its gap: the gap's sizes. An answer with only the width: the rest stays Kobo's starting size, and it says so.

What the picture shows, named first (27 December 2026; `nameShown` in infra/lambda/design.mjs, live since that evening):

| The second set | Before | After, four times each |
|---|---|---|
| Metal, desks and wall pieces, from a picture | 0 of 72 | 90 of 144 |
| Their lines in the right place | 61% | 90% |
| The same pieces from words | 34 of 36 | 68 of 72 |
| IKEA's pieces as sketches | 17 of 36 | 33 of 72 |
| Held out, all kinds | 18 of 42 | 47 of 84 |
| The first set (77 questions) | 99 of 154 | 201 of 308 |

- **Why it missed them all.** The rules for metal, walls, desks and rails go only when the words speak of them, and "Make this" speaks of nothing. Sent every time, they had made it read plain cabinets worse.
- **What it does.** One short question first, about the picture alone: what kind of piece is it, in a closed set of words. The rules for that kind go with the real question; a metal frame is measured by its boards, not by rows (`LOOK_FRAME`). A plain cabinet is named as nothing and asked word for word as before.
- **Two faults on the way.** It took the empty gap in a sketch for the bookcase the words asked for (so: answer from the picture alone), and a bookcase with drawers for a metal rack (a frame has no drawers, so the code drops that name). After both, 0 of 126 plain ones were taken for something else.
- **Traded.** The first wording read round pipe right in Kobo's own drawing, and the final one reads it as square, the usual tube; in exchange the crossed legs are no longer called pipe. The last line of `ledger-pieces.jsonl` was set to Keep by hand for that: against the app as it was nothing got worse, against that first try two pieces did.
- **What didn't help.** A longer description of a frame's sides and legs; no numbers to copy in `LOOK_FIRST`'s example.
- **What it costs.** About 1.5 seconds more on a new piece with a picture (20 calls: 2.4 at most), and well under a tenth of a cent. After 3 seconds it's given up and the piece is drawn as before.
- **Still wrong.** Sketches of plain cabinets: heights, handles, and three doors read as two. On frames: a low table's splayed legs, a bench on closed ends read as four posts, a clothes rack's rail in a sketch.
- **A fault of the bench's own.** Kobo adds a knob by itself since that day, and the bench marked it wrong where the right answer had none: 22 of the first set's 77 questions could not be got right. The runs before 19:57 UTC that day understate it.

Not in the bench yet: "two doors" sometimes gives four, and a picture of a table comes back as a box on legs, without a word that Kobo can't make tables.

In the bench itself: until the first run it drew every handle with no size (10 of IKEA's 50 pieces), so the model was marked down for handles nobody could see. That run is Not counted, and a test now holds each picture to its right answer.

## Not covered

Chairs, beds, sofas, and tables that aren't on metal: the design language has no words for them. (Sliding doors have words since 27 December 2026, and no pieces here yet.) IKEA's catalogue has 229 products; the language fits 89 of them, and 98 more are tables, beds, sofas and chairs.

## What's private, and what a run costs

`private/` is never in the repo: the runs, the owner's pictures and verdicts, the page. `ledger.jsonl`, one line a run, can be: it has counts and notes, no pictures.

All 77 questions, three times each, cost about 8 US cents off peak and twice that at peak (01:00 to 04:00 and 06:00 to 10:00 UTC, Monday to Friday), and take about a minute and a half; a correction costs its share of them. `run` prints what it cost by DeepSeek's own count of tokens, at [its prices](https://api-docs.deepseek.com/quick_start/pricing) of 25 December 2026.
