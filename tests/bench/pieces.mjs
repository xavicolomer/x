/* Pieces with a right answer that aren't IKEA's: metal frames, desks, what hangs on the wall and a wardrobe with its rail (the owner, 27
   December 2026: "should we run more benchmarks? … maybe we can use napkins design as well"). Each is asked three ways, which is what
   the bench compares: in words (said), as Kobo's own drawing with only its sizes in words, and as a sketch on a napkin with its sizes
   written on it (napkin.mjs). Made up for the bench: nobody's words and nobody's product.
   says: what a frame's words settle that they'd else leave open (its type).
   want: the right design (Kobo's, src/design.js). note: what's written on the sketch besides the sizes. */
const F = (w, d, h, frame) => ({ size: { w, d, h }, base: { type: 'none', h: 0 }, rows: [{ h: '1fr', fill: 'open' }], pull: 'none', frame });
const C = (w, d, h, base, rows, pull = 'knob') => ({ size: { w, d, h }, base, rows, pull });
const floor = { type: 'none', h: 0 };
export const PIECES = [
  { id: 'steel-shelves', said: 'Shelves on a black metal frame, four boards, 80 × 35 × 160 cm', want: F(0.8, 0.35, 1.6, { type: 'posts', boards: 4 }) },
  { id: 'steel-rack', said: 'A black metal clothes rack with a shelf at the bottom for shoes, 110 × 45 × 165 cm', want: F(1.1, 0.45, 1.65, { type: 'posts', top: 'open', rail: true, boards: 1 }) },
  { id: 'steel-bedside', said: 'A bedside table with a metal frame, a top and one shelf under it, 45 × 40 × 55 cm', want: F(0.45, 0.4, 0.55, { type: 'posts', boards: 2 }) },
  { id: 'steel-pipe', said: 'Industrial shelves on round pipe, three boards, 90 × 35 × 110 cm', want: F(0.9, 0.35, 1.1, { type: 'posts', tube: 'round', boards: 3 }) },
  { id: 'steel-braced', said: 'Shelves on a welded steel frame with diagonals across the back, three boards, 100 × 40 × 120 cm', want: F(1, 0.4, 1.2, { type: 'posts', boards: 3, brace: 'cross' }) },
  { id: 'steel-ladder', said: 'Ladder shelves in black metal, the front legs lean back, four boards, 60 × 42 × 170 cm', want: F(0.6, 0.42, 1.7, { type: 'posts', boards: 4, legs: 'lean' }) },
  { id: 'steel-desk', says: ['type'], said: 'A desk with a wooden top on a black metal frame at each end, 140 × 70 × 74 cm', want: F(1.4, 0.7, 0.74, { type: 'ends', boards: 1 }) },
  { id: 'steel-bench', said: 'A hall bench on metal legs with a shelf for shoes under the seat, 100 × 35 × 45 cm', want: F(1, 0.35, 0.45, { type: 'ends', boards: 2 }) },
  { id: 'steel-x', said: 'A dining table on crossed steel legs, 160 × 80 × 75 cm', want: F(1.6, 0.8, 0.75, { type: 'ends', boards: 1, legs: 'x' }) },
  { id: 'steel-x-low', said: 'A coffee table with X legs in black metal, 100 × 60 × 42 cm', want: F(1, 0.6, 0.42, { type: 'ends', boards: 1, legs: 'x' }) },
  { id: 'steel-splay', said: 'A desk on black steel legs that lean in at 15 degrees, 120 × 60 × 74 cm', note: { deg: 15 }, want: F(1.2, 0.6, 0.74, { type: 'ends', boards: 1, legs: 'splay', angle: 15 }) },
  { id: 'steel-splay-low', said: 'A low bench on slanted steel legs, 110 × 40 × 45 cm', want: F(1.1, 0.4, 0.45, { type: 'ends', boards: 1, legs: 'splay' }) },
  { id: 'steel-rect', said: 'A table on a frame of 60 × 40 mm rectangular steel tube, 180 × 80 × 75 cm', want: F(1.8, 0.8, 0.75, { type: 'ends', boards: 1, tube: 'rect', size: 60 }) },
  { id: 'desk-drawers', said: 'A desk with three drawers on the left and room for my knees on the right, 120 × 60 × 75 cm, with knobs',
    want: C(1.2, 0.6, 0.75, floor, [{ h: '1fr', fill: 'cells', cells: [{ w: '1fr', fill: 'drawer', drawers: 3 }, { w: '2fr', fill: 'open', knee: true }] }]) },
  { id: 'desk-both', said: 'A desk with three drawers on the left, a cupboard with one door on the right and my knees between them, 150 × 60 × 75 cm, with knobs',
    want: C(1.5, 0.6, 0.75, floor, [{ h: '1fr', fill: 'cells', cells: [{ w: '1fr', fill: 'drawer', drawers: 3 }, { w: '2fr', fill: 'open', knee: true }, { w: '1fr', fill: 'door', doors: 1 }] }]) },
  { id: 'wall-shelf', said: 'A floating shelf for the wall, 100 × 22 × 8 cm', want: C(1, 0.22, 0.08, { type: 'wall', h: 1.4 }, [{ h: '1fr', fill: 'closed' }], 'none') },
  { id: 'wall-cupboard', said: 'A wall cupboard with two doors with knobs and an open shelf under them, 80 × 30 × 60 cm', want: C(0.8, 0.3, 0.6, { type: 'wall', h: 1.4 }, [{ h: '2.2fr', fill: 'door', doors: 2 }, { h: '1fr', fill: 'open' }]) },
  { id: 'open-wardrobe', said: 'An open wardrobe with a rail for coats and two drawers with knobs under it, 100 × 55 × 190 cm', want: C(1, 0.55, 1.9, floor, [{ h: '1fr', fill: 'open', rail: true }, { h: 0.2, fill: 'drawer' }, { h: 0.2, fill: 'drawer' }]) },
];
/* IKEA's pieces drawn again as sketches: how many of the ones we look at, and of the ones held out. */
export const SKETCHED = { open: 12, held: 6 };
