# The bench

Words or a picture go to the AI model, its design becomes an exploded view, and we judge it and keep correcting (the owner, 25 December 2026). It changes nothing in the app: it runs the app's own code (the prompt, the checks, the builder) on this computer.

The model only says what the piece is: its size, its rows from the top, what it stands on. Kobo's code works out the boards, the joints and every hole, so a wrong exploded view is either a wrong reading by the model or a fault in Kobo's builder, and the bench tells the two apart.

## The two loops

**One piece.** The model answers, Kobo builds it and checks it, and the page shows it apart, together and cut open. The owner says Good or Not right, with what should change:

- Good: that design becomes the piece's right answer, and every later run is held to it.
- Not right: the model changes its own answer, with the picture it had, and the page shows the new take.

**The whole system.** The model doesn't learn. What gets better is the prompt, the examples, the checks and Kobo's code:

1. `run` asks every piece three times and scores each answer against its right one.
2. Its summary says what goes wrong most: the base, the drawers, the heights.
3. Make one correction: to what the model is asked in `tries.mjs`, or to the checks (`src/design.js`) or the builder (`src/kits.js`).
4. `run` again, with `--try` naming the correction and `--note` saying what changed. It answers Keep it, Put it back or Not yet.

A correction in `tries.mjs` reaches only the bench. The live app keeps its prompt (`infra/lambda/design.mjs`) until a kept correction is copied there and deployed, on the owner's word. Then it comes out of `tries.mjs`. Before that, ask it what the bench doesn't: `lines` did well here, and would have broken two questions the app had right ("Found so far").

## Commands

From the repo's root:

```bash
node tests/bench/bench.mjs page                                  # builds the page into private/site/
node tests/bench/bench.mjs run --note "what the live app asks"    # 65 questions, three times each
node tests/bench/bench.mjs run --try name --note "what it changes" # a correction in tries.mjs
node tests/bench/bench.mjs run --grid --note "dots to measure by"
node tests/bench/bench.mjs run --only sketch,chest               # a quick look, not recorded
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

14 of IKEA's pieces are held out: scored and counted, but never named, left off the page and out of the summary of what went wrong, so the prompt isn't fitted to the pictures it's tested on.

There are no photos in it, and only one sketch of a piece: IKEA's pieces are Kobo's own drawings, clean and on a plain ground. People will send photos and sketches, so the score says how well the model reads a clear picture, not theirs. `add` puts one in.

## When it's right, and when a change is kept

`score.mjs` compares what you see from the front: each drawer, door, open space and the base, by how much they overlap, and the size and the pulls. What the words never said isn't counted. `rightEnough` decides when that's right, and is the owner's rule to write; until then, every fact right and 80% of the front.

The same words get different answers, so one run proves little. `judge` keeps a change only when the difference is bigger than chance, nothing that was always right is now always wrong, and the held-out pieces didn't get worse.

Two runs of the same prompt and code count as one, with both runs' answers together: the second is marked Asked again. A question whose words, picture or right answer has changed starts again, and isn't compared with its old answers. A run the bench itself spoiled can be marked `"verdict": "void"` in `ledger.jsonl` by hand, saying why: it stays on the page as Not counted.

When a kept correction moves into the live prompt, the next run asks nearly what the last one kept did, so it usually comes out Not yet. Mark it `"verdict": "keep"` by hand, saying why, and what comes after is set against what people get.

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

In Kobo's own drilling, as How it's made gives it today. Not fixed. `npm test` lists it as a to-do (infra/test/bench.test.mjs).

- **A drawer's knob or handle.** Its hole goes only through the front, and the box's own front lies flat behind it. The steps fix the front first and then say to fit the knobs, when nobody can get to the hole. Kobo's Chest of drawers and Bedside table have it, and so does any piece with drawers and a knob or a handle.
- **A low drawer.** When its row is under 14 cm high (its box under about 96 mm), the front's screws run into the box's, in all four corners (`e` in `cabinetKit`, src/kits.js).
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

On 19 December it also asked first only about half the time, and gave four doors for "two doors". Asked by hand on the 25th, with the prompt of then and with the new one:

- With a picture and no sizes, it never asked for them. It kept the size Kobo starts with, and said so.
- A picture of a table came back as a box on legs, without a word that Kobo can't make tables.

The bench asks none of these yet.

In the bench itself: until the first run it drew every handle with no size (10 of IKEA's 50 pieces), so the model was marked down for handles nobody could see. That run is Not counted, and a test now holds each picture to its right answer.

## Not covered

Tables, chairs, beds, sofas and sliding doors: the design language has no words for them. IKEA's catalogue has 229 products; the language fits 89 of them, and 98 more are tables, beds, sofas and chairs.

## What's private, and what a run costs

`private/` is never in the repo: the runs, the owner's pictures and verdicts, the page. `ledger.jsonl`, one line a run, can be: it has counts and notes, no pictures.

A full run is 195 questions, about 6 US cents off peak and twice that at peak (01:00 to 04:00 and 06:00 to 10:00 UTC, Monday to Friday), and takes about a minute. `run` prints what it cost by DeepSeek's own count of tokens, at [its prices](https://api-docs.deepseek.com/quick_start/pricing) of 25 December 2026.
