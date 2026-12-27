/* =====================================================================
   How the hardware works: what the hardware page says (#hardware, #hardware=<id>; ui/pages/hardware.jsx draws it). An entry per
   mechanism, not per product: what it does, how it moves, what gets drilled and what to look at when buying one, then the parts
   of that kind Kobo knows with their makers' numbers (HARDWARE.parts, which Kobo builds with, and HARDWARE.more, which it only
   shows). Every number comes from the part (docs/CATALOG.md, "The hardware page"); what a maker doesn't publish is said, never
   filled in. Plain data and text: nothing here draws.
   ===================================================================== */
const HW_MORE = typeof HARDWARE !== 'undefined' && HARDWARE && Array.isArray(HARDWARE.more) ? HARDWARE.more : [];
const HW_GROUPS = [
  ['doors', 'Doors and lids'], ['drawers', 'Drawers and trays'], ['wheels', 'Wheels and legs'], ['shelves', 'Shelves, rails and hooks'],
  ['frames', 'Metal frames'], ['joints', 'Joints and fixings'], ['pulls', 'Handles and lights'],
];
/* id, group, name, say (one line for the card), how (what it does, in order), drill (what's drilled for it), look (what to check
   before buying), slide (the two ends of the drawing's slider, null for one that doesn't move), is (which parts are of it). */
const HW_ENTRIES = [
  { id: 'cup-hinge', group: 'doors', name: 'Cup hinge', slide: ['Shut', 'Open'], is: (p) => p.kind === 'hinge' && p.type !== 'fold',
    say: 'The hinge you don’t see from outside. Its cup sits in the door, its plate on the cabinet’s side.',
    how: ['The round cup is pressed into the back of the door and screwed there. The arm clips onto a plate screwed inside the cabinet.', 'Folding links join the two, so the door moves out and away from the cabinet as it turns.', 'A spring pulls it shut over the last stretch. A soft-close one brakes that stretch; one with no spring works with a push latch.'],
    drill: ['A blind hole for the cup in the back of the door, and two small ones for its screws.', 'Two pilots for the plate’s screws, in a line behind the cabinet’s front edge.'],
    look: ['How the door sits. Inset: between the sides. Full overlay: over the whole edge of the side. Half overlay: two doors share one side.', 'The door’s thickness, and how far it opens.'] },
  { id: 'centre-hinge', group: 'doors', name: 'Centre hinge', slide: ['Flat', 'Folded'], is: (p) => p.kind === 'hinge' && p.type === 'fold',
    say: 'Joins the two leaves of a folding door, back to back when it’s open.',
    how: ['It has two cups, one in each leaf.', 'The first leaf hangs from the cabinet on ordinary hinges; this one lets the second fold against its back.'],
    drill: ['One cup hole in the back of each leaf, at the same height and the same distance from the joint.'],
    look: ['The leaves’ thickness: the cup must not come through the front.'] },
  { id: 'piano-hinge', group: 'doors', name: 'Piano hinge', slide: ['Shut', 'Open'], is: (p) => p.kind === 'piano',
    say: 'One long strip that holds a lid along its whole width.',
    how: ['Two thin leaves turn on one pin that runs their full length.', 'The load is spread over many small screws, so a wide lid stays flat. It’s sold long and cut to the width.'],
    drill: ['A small pilot for each screw. The leaves are ready drilled at an even spacing.'],
    look: ['Its width against the edge it goes on, and whether screws come with it.', 'It doesn’t hold the lid up: that’s a stay’s job.'] },
  { id: 'push-latch', group: 'doors', name: 'Push latch', slide: ['Shut', 'Open'], is: (p) => p.kind === 'latch',
    say: 'Press the door and it springs open, so it needs no handle.',
    how: ['A sprung pin inside the cabinet touches the back of the door.', 'Pressing the door in a little lets the pin go, and it pushes the door out far enough to get your fingers behind it.', 'Pushing the door shut sets it again.'],
    drill: ['Pilots for the latch’s own screws, on the inside of the cabinet.'],
    look: ['Use it with hinges that have no spring: a sprung hinge pulls against it.', 'The door needs a small gap behind it, so it can be pressed in.'] },
  { id: 'flap-stay', group: 'doors', name: 'Flap stay', slide: ['Shut', 'Open'], is: (p) => p.kind === 'stay' && p.type === 'soft',
    say: 'Lets a drop-down door fall slowly and holds it level.',
    how: ['An arm joins the cabinet’s side to the flap.', 'A brake in it slows the fall. Fully open, the arm carries the flap and what’s on it.'],
    drill: ['Pilots on the inside of the side and on the back of the flap, where the maker’s drawing says.'],
    look: ['The flap’s weight and height together, against what one stay or a pair takes.', 'The least height of flap it works with.'] },
  { id: 'lid-stay', group: 'doors', name: 'Lid stay', slide: ['Shut', 'Open'], is: (p) => p.kind === 'stay' && p.type === 'lid',
    say: 'A stiff elbow that holds a lid up so it can’t drop on your hands.',
    how: ['Two short arms meet at a round joint. They fold as the lid shuts and straighten as it lifts.', 'The joint is stiff on purpose. A screw in its middle makes it stiffer: turn it until the lid stays where you leave it.'],
    drill: ['Two pilots in the lid and two in the side, at set distances from the hinge line.'],
    look: ['The lid’s weight and depth: a deep lid pulls harder than a short one of the same weight.', 'Room inside for the folded arms.'] },
  { id: 'sliding-hung', group: 'doors', name: 'Hanging sliding doors', slide: ['Shut', 'Open'], is: (p) => p.kind === 'slider' && p.type === 'hung',
    say: 'Two light doors that hang from rails and pass one behind the other.',
    how: ['Two rails are screwed side by side under the board above. Each door has a glider at both ends of its top edge that runs in its own rail.', 'A small guide on the board below keeps the doors upright. Nothing carries weight down there.', 'A stop on the back of the front door meets the other door, so neither goes so far that you can’t reach its pull.'],
    drill: ['Pilots under the board above, for the rails’ screws.', 'A pilot down into each door’s top edge for each glider. It has to be straight, or the screw splits the board.'],
    look: ['The weight of one door: thicker or taller boards soon pass the limit.', 'The rail’s length, and how much of the depth the two doors take from the shelves behind them.', 'Only half of the opening is ever open.'] },
  { id: 'sliding-rolling', group: 'doors', name: 'Rolling sliding doors', slide: ['Shut', 'Open'], is: (p) => p.kind === 'slider' && p.type === 'rolling',
    say: 'Heavy doors on wheels, for wardrobes. The weight goes to the bottom.',
    how: ['Two wheels at the foot of each door run on a rail on the board below and carry it.', 'Two guides at its head run along a rail under the board above and keep it upright.', 'Turning each wheel’s plate raises or lowers that corner, so the door hangs level even when the cabinet isn’t.', 'A clip at the rail’s end holds the wheel, so the door stays shut.'],
    drill: ['The rails: a hole through every 25 cm or so, widened for the screw’s head.', 'Pilots in the backs of the doors for the plates, never right through.'],
    look: ['The weight of one door, and whether the kit is for two doors or three.', 'The depth it takes, wheels included.', 'The height of the opening along its whole length: the sheet says how much it may vary.'] },
  { id: 'side-runners', group: 'drawers', name: 'Ball-bearing runners', slide: ['Shut', 'Open'], is: (p) => p.kind === 'runner' && ['ball', 'soft', 'push'].includes(p.type),
    say: 'Steel rails on both sides of the drawer. It comes all the way out.',
    how: ['Each runner is three rails, one inside the other, on rows of steel balls.', 'The outer rail is screwed to the cabinet and the inner one to the drawer. The middle one lets the drawer come out as far as the runner is long.', 'Soft-close ones catch the drawer near the end and draw it in. Push-to-open ones spring it out.'],
    drill: ['Pilots along the cabinet’s side and along the drawer’s side, at the distances the maker gives for each length.'],
    look: ['The gap they need on each side: the drawer must be that much narrower.', 'Their length against the cabinet’s inside depth.', 'The load: it’s for the drawer and what’s in it.'] },
  { id: 'hidden-runners', group: 'drawers', name: 'Hidden runners', slide: ['Shut', 'Open'], is: (p) => p.kind === 'runner' && ['hidden', 'hiddenPush'].includes(p.type),
    say: 'Rails under the drawer, out of sight when it’s open.',
    how: ['The drawer sits on the rails instead of hanging between them.', 'Two clips under the drawer’s front lock it on, and a pin at the back holds it down. Squeezing the clips takes the drawer out.'],
    drill: ['Pilots low on the cabinet’s sides, and a hole in the drawer’s back for each rear pin.'],
    look: ['The thickness of the drawer’s sides: they only take some.', 'The inside depth each length needs.'] },
  { id: 'roller-runners', group: 'drawers', name: 'Roller runners', slide: ['Shut', 'Open'], is: (p) => p.kind === 'runner' && p.type === 'rollers',
    say: 'Two rails and two small wheels a side. The drawer doesn’t come all the way out.',
    how: ['One wheel is at the front of the cabinet’s rail, the other at the back of the drawer’s rail. Each rolls along the other rail.', 'The two wheels have to overlap to hold the drawer, so its back stays inside. Lift the front at the end to take it out.'],
    drill: ['Pilots along the cabinet’s side. The drawer’s rail goes along its bottom edge.'],
    look: ['The gap on each side, as with ball-bearing runners.', 'Whether you can live without reaching the back.'] },
  { id: 'tray-slides', group: 'drawers', name: 'Keyboard tray slides', slide: ['In', 'Out'], is: (p) => p.kind === 'tray',
    say: 'Hang a tray under a desk and slide it out.',
    how: ['L-shaped brackets screw up into the desk, and the slides hang from them.', 'The tray is screwed between the slides. Rows of holes in the brackets set how low it hangs.'],
    drill: ['Pilots up into the desk for the brackets, and into the tray’s sides for the slides.'],
    look: ['How low the tray hangs, against the room your knees need.', 'The gap for the slide on each side of the tray.'] },
  { id: 'castor', group: 'wheels', name: 'Swivel castor', slide: ['Rolling one way', 'Turned round'], is: (p) => p.kind === 'castor',
    say: 'A wheel that turns to follow the way you push.',
    how: ['The wheel’s axle is set back from the centre it turns on. Push, and the wheel swings round to trail behind.', 'That’s why it needs room to swing: a circle wider than the plate.', 'A brake stops the wheel. Some stop the turning too.'],
    drill: ['A pilot under each hole of the plate, into the bottom of the piece.'],
    look: ['The load is for one wheel. Floors aren’t flat, so count on three of the four.', 'The whole height, not just the wheel’s: it’s what lifts the piece.', 'Brakes on two of them, at the front.'] },
  { id: 'leg', group: 'wheels', name: 'Legs', slide: null, is: (p) => p.kind === 'leg',
    say: 'Screwed under a piece or a tabletop through a steel plate.',
    how: ['Each leg ends in a flat plate with holes for the screws. The wider the plate, the less the leg rocks.', 'Plinth legs are adjustable feet that hide behind a board. Turning them levels the piece.'],
    drill: ['A pilot for each screw, shallower than the board is thick.'],
    look: ['What one leg carries, times how many there are.', 'Long pieces need a leg in the middle.'] },
  { id: 'shelf-pin', group: 'shelves', name: 'Shelf pins', slide: ['Lifted', 'In place'], is: (p) => p.kind === 'pin',
    say: 'Four small pins hold a loose shelf. Move them to move the shelf.',
    how: ['Each pin pushes into a hole in the cabinet’s side, two on the left and two on the right.', 'The shelf just rests on them, so it can be lifted out.'],
    drill: ['A blind hole for each pin. The four must be level, or the shelf rocks.'],
    look: ['The hole’s size: the pin has to fit it exactly.', 'The load is given for each square metre of shelf.'] },
  { id: 'shelf-rod', group: 'shelves', name: 'Hidden shelf rod', slide: ['Pulled off', 'On the wall'], is: (p) => p.kind === 'rod',
    say: 'A steel rod in the wall that the shelf slides over. Nothing shows.',
    how: ['The rod is fixed into the wall and sticks out. A hole in the shelf’s back edge slides over it.', 'The wall holds it all: the deeper the shelf, the harder it pulls on the fixing.', 'A small adjustment sets the height and the tilt once the shelf is on.'],
    drill: ['A deep, square hole in the shelf’s back edge for each rod, and one in the wall.'],
    look: ['The shelf’s thickness: there has to be wood above and below the hole.', 'The load falls quickly as the shelf gets deeper.', 'What the wall is made of.'] },
  { id: 'bracket', group: 'shelves', name: 'Shelf bracket', slide: null, is: (p) => p.kind === 'bracket',
    say: 'A steel L: one leg on the wall, the other under the shelf.',
    how: ['The shelf pushes down on one leg, and the other pulls away from the wall at the top and presses in at the bottom.', 'So the top screw does most of the work. The rib along the middle stops the L from opening.'],
    drill: ['Holes in the wall for plugs, and short pilots under the shelf.'],
    look: ['The long leg usually goes on the wall.', 'The load is what the bracket takes. The plug and the wall may take less.'] },
  { id: 'upright', group: 'shelves', name: 'Slotted uprights', slide: ['Low', 'High'], is: (p) => p.kind === 'upright',
    say: 'Metal bars on the wall with slots. Brackets hook in at any height.',
    how: ['Two bars are screwed to the wall, side by side and plumb.', 'Each bracket has hooks that drop into the slots. The weight on the shelf pulls them in tighter.', 'To move a shelf, lift its brackets out and hook them in higher or lower.'],
    drill: ['Holes in the wall for the bars. Nothing in the shelf but its brackets’ screws.'],
    look: ['Buy the brackets from the same maker: slots differ.', 'Hang the second bar level with the first, or every shelf will slope.'] },
  { id: 'hanging-rail', group: 'shelves', name: 'Hanging rail', slide: ['Lifted', 'In place'], is: (p) => p.kind === 'rail' || p.kind === 'railEnd',
    say: 'A steel tube for hangers, resting in a support at each end.',
    how: ['A support is screwed to each side of the wardrobe.', 'The tube is cut a little shorter than the space between the sides and dropped in.', 'An oval tube stands on its narrow side, which bends less than a flat one.'],
    drill: ['Pilots for each support’s screws, at the same height on both sides.'],
    look: ['How much shorter to cut the tube: it depends on the support.', 'A wide wardrobe may need a support in the middle.'] },
  { id: 'coat-hook', group: 'shelves', name: 'Coat hook', slide: ['Open', 'Fitted'], is: (p) => p.kind === 'hook',
    say: 'Screwed to a wall or a board, by its plate or through its middle.',
    how: ['A double hook has a plate with a screw each side: the long prong takes the coat, the short one a bag.', 'A round one is held by one screw through its middle, and a cover goes over it.'],
    drill: ['A hole for each screw: with a plug in a wall, or a pilot in wood.'],
    look: ['How far it sticks out, and what it carries.'] },
  { id: 'towel-rail', group: 'shelves', name: 'Towel rail', slide: ['Off', 'Fitted'], is: (p) => p.kind === 'towel',
    say: 'A bar on one foot or two, screwed to a wall or a cabinet’s side.',
    how: ['Each foot is screwed on, and a round cover hides the screws.', 'One held at both ends takes more than one held at one end.'],
    drill: ['Hold it up level and mark its own holes: their distance is seldom published.'],
    look: ['Its length against the side it goes on.', 'How long its screws are: in a cabinet’s side they mustn’t come out inside.'] },
  { id: 'push-tube', group: 'frames', name: 'Square tube, pushed together', slide: ['Apart', 'Joined'], is: (p) => (p.kind === 'profile' && p.type === 'square') || (p.kind === 'connector' && p.type === 'push'),
    say: 'A cube at every corner, with a plug for each tube. No screws and no welding.',
    how: ['Each corner has a cube the size of the tube, with a plug for every tube that meets there.', 'The tube is knocked onto its plug with a soft mallet. The plug is a tight fit, and that’s what holds it.', 'Every tube stops at a cube, posts too, so a tube is shorter than the frame by the cubes it meets.'],
    drill: ['Nothing for the joints. Only the screws that hold the boards need holes in the tube.'],
    look: ['The tube’s wall as well as its size: the plug fits one of each.', 'It isn’t made to come apart again.', 'Long rails bend, and the corners give a little, so a low bar at the back keeps a tall frame from swaying.'] },
  { id: 'clamp-tube', group: 'frames', name: 'Round tube, clamped', slide: ['Loose', 'Clamped'], is: (p) => p.kind === 'connector' && p.type === 'clamp',
    say: 'Iron fittings that slide on steel tube and grip it with a small screw, as in handrails.',
    how: ['The fitting slides along the post to where the rail goes. The post runs through it in one piece.', 'The rail goes into its socket and stops before the post.', 'A grub screw in each socket is tightened with a hex key and bites into the tube. Loosen it and the frame comes apart.'],
    drill: ['Nothing for the joints. A top is screwed down through round flanges, which have holes of their own.'],
    look: ['Fittings go by the tube’s outside size, and each maker numbers its own.', 'It’s the heaviest of the three, and the strongest.', 'A fitting holds only if its screws are tight: the maker’s 900 kg is with each one at 39 Nm.'] },
  { id: 'slot-tube', group: 'frames', name: 'Slotted profile, bolted', slide: ['Apart', 'Bolted'], is: (p) => (p.kind === 'profile' && p.type === 'slotted') || (p.kind === 'connector' && (p.type === 'bracket' || p.type === 'nut')),
    say: 'Aluminium bars with a slot along each face. Brackets bolt into the slot at any height.',
    how: ['A small nut rolls into the slot and turns so it can’t come out.', 'A bracket sits in the corner under the rail, and a screw through each leg pulls a nut tight against the inside of the slot.', 'Loosen the screws and the rail slides up or down. A bar that’s taller than it’s wide goes with its tall side up, as it bends less that way.'],
    drill: ['Nothing in the metal: the slot takes the place of the holes.'],
    look: ['The slot’s size: nuts and brackets are made for one.', 'The bracket’s load isn’t always published. Ask before you put anything heavy on it.'] },
  { id: 'weld-tube', group: 'frames', name: 'Steel tube, cut and welded', slide: ['Cut', 'Welded'], is: (p) => p.kind === 'profile' && p.type === 'weld',
    say: 'Tube cut to length and melted together where it meets. Its bars can meet at any angle.',
    how: ['Each end is cut to lie flat against the bar it meets. A corner of two tubes is cut at 45° on both, so no open end shows.', 'A round tube that meets another is hollowed at its end, to sit round it.', 'The joints are first held with a spot of weld on each side and checked for square. Then the weld goes all the way round.'],
    drill: ['The screw holes for the boards, before the tube is welded.'],
    look: ['The angle: past 30° from square, the weld on the narrow side can’t be counted on.', 'Black steel, not galvanised: hot zinc gives off fumes that make you ill.', 'It takes training, a helmet, gloves and clean air. A welder can do it from the cut list and the drawings.', 'It doesn’t come apart again.'] },
  { id: 'dowel', group: 'joints', name: 'Wooden dowel', slide: ['Apart', 'Joined'], is: (p) => p.kind === 'dowel',
    say: 'A ribbed wooden pin glued into both boards.',
    how: ['Half of it goes in each board. It stops them sliding and lines them up.', 'The glue holds the joint. The ribs let the air and the extra glue out.'],
    drill: ['A hole the dowel’s size in both boards, exactly opposite. A little deeper than half the dowel, so the joint can close.'],
    look: ['The hole in a board’s face mustn’t come out on the other side.', 'It can’t be taken apart again.'] },
  { id: 'cam', group: 'joints', name: 'Cam and bolt', slide: ['Loose', 'Tight'], is: (p) => p.kind === 'cam' || p.kind === 'bolt',
    say: 'The round metal lock of flat-pack furniture. Turn it and the boards pull together.',
    how: ['A bolt is screwed into the face of one board, its head sticking out.', 'The head goes through the end of the other board, into a round cam.', 'Turning the cam with a screwdriver hooks the head and pulls it in, because its inside track runs closer and closer to the centre. Turn it back and it comes apart.'],
    drill: ['Three holes that have to meet: the bolt’s in one board, and in the other the cam’s in its face and the bolt’s in its end.'],
    look: ['The cam is made for one thickness of board.', 'It needs accurate drilling, so it suits a machine or a jig. Kobo’s cabinets use glue and screws.'] },
  { id: 'screw', group: 'joints', name: 'Wood screw', slide: ['Out', 'Driven'], is: (p) => p.kind === 'screw',
    say: 'Pulls two boards together, if it’s free in the first one.',
    how: ['The hole through the first board is wider than the thread, so the screw turns freely in it. This is the clearance hole.', 'The thread bites only in the second board, and the head pulls the first one against it.', 'A thinner hole in the second board, the pilot, stops it splitting.'],
    drill: ['A clearance hole through the first board, widened at the top for the head.', 'A pilot in the second, about as thick as the screw’s core.'],
    look: ['Its length: well into the second board, but not through it.', 'Its thickness against the board’s edge.'] },
  { id: 'plug', group: 'joints', name: 'Wall plug', slide: ['Loose', 'Tight'], is: (p) => p.kind === 'plug',
    say: 'Grips the inside of a hole in the wall when the screw goes in.',
    how: ['A screw can’t hold in brick or plaster. The plug goes in the hole first.', 'The screw forces it open against the hole. In a hollow wall it bunches up behind instead.'],
    drill: ['A hole the plug’s size, deeper than the plug, with the dust cleaned out.'],
    look: ['What your wall is made of: the same plug holds several times more in concrete than in plasterboard.', 'The screw’s thickness and length for that plug.'] },
  { id: 'recessed-pull', group: 'pulls', name: 'Recessed pull', slide: ['Apart', 'Fitted'], is: (p) => p.kind === 'recess',
    say: 'A shallow metal cup sunk into the door, so another door can pass in front of it.',
    how: ['It sits in a blind round hole in the door’s face.', 'Your fingers catch its inside edge to push the door along. Only its thin rim stands proud.'],
    drill: ['One blind hole in the front of the door, as wide as the cup and as deep, not right through.'],
    look: ['How far its rim stands out, against the gap between the two doors.', 'The door’s thickness: the hole must leave some board behind it.'] },
  { id: 'handle', group: 'pulls', name: 'Handle or knob', slide: ['Apart', 'Fitted'], is: (p) => p.kind === 'handle' || p.kind === 'knob',
    say: 'Held by machine screws from behind the front.',
    how: ['The screws go through the front from the inside and into threads in the handle.', 'A handle has two, a set distance apart. A knob has one.'],
    drill: ['A hole right through the front for each screw. Drill from the good face, so any splinters are inside.'],
    look: ['The distance between the screws’ centres: a new handle with the same one fits the old holes.', 'The screws’ length against the front’s thickness.'] },
  { id: 'light', group: 'pulls', name: 'LED light', slide: ['Off', 'On'], is: (p) => p.kind === 'led' || p.kind === 'stick',
    say: 'A strip of small lights in a metal channel, fed by a plug-in driver.',
    how: ['The strip sticks inside a metal channel, which spreads its heat. A milky cover blends the dots into a line.', 'The driver turns mains power into 24 volts. A switch or a door sensor goes between the two.', 'A rechargeable light needs neither: it holds on to a metal plate by magnets, and comes off to charge.'],
    drill: ['A hole at the back for the cable, as wide as its plug.'],
    look: ['The strip’s watts for each metre times its length, against what the driver gives.', 'Where it may be cut: only on its marks.', 'The same volts on every part.'] },
];
const hwEntry = (id) => HW_ENTRIES.find(e => e.id === id) || null;
/* An entry's parts: the ones Kobo builds with first. */
const hwEntryParts = (e) => [...HW_PARTS.filter(e.is).map(p => ({ p, used: true })), ...HW_MORE.filter(e.is).map(p => ({ p, used: false }))];
/* The entries whose words, or whose parts' names, makers or references, have every word typed. */
function hwFind(q) {
  const words = searchText(q || '').split(/\s+/).filter(Boolean);
  if (!words.length) return HW_ENTRIES;
  return HW_ENTRIES.filter(e => {
    const hay = searchText([e.name, e.say, ...e.how, ...hwEntryParts(e).flatMap(({ p }) => [p.name, p.maker, p.ref])].filter(Boolean).join(' '));
    return words.every(w => hay.includes(w));
  });
}
const HW_SITS = { full: 'Full overlay', half: 'Half overlay' };
const hwList = (v) => (v.length > 1 ? `${v.slice(0, -1).join(', ')} and ${v[v.length - 1]}` : v.join(''));
const hwRange = (a, f) => (a[0] !== null && a[1] !== null ? (a[0] === a[1] ? f(a[0]) : `${f(a[0])} to ${f(a[1])}`) : a[0] !== null ? `${f(a[0])} or more` : `up to ${f(a[1])}`);
const HW_WALLS = { concrete: 'concrete', brick: 'solid brick', hollow: 'hollow brick', plasterboard: 'plasterboard', aerated: 'aerated concrete' };
/* A part's few millimetres, to the tenth where its maker gives one (a 12.7 mm gap isn't 13): uMm rounds to the whole one. */
const hwMm = (m) => (imperial() ? uMm(m) : `${Math.round(m * 10000) / 10} mm`);
/* What a part's maker publishes, as [what, value] pairs in the person's units; a value of null is one that matters and that the
   maker doesn't publish. */
function hwFacts(p) {
  const mm_ = hwMm, len = (v) => uLen(v, 'in'), kg = (v) => `${v} kg`, no = (v, f) => (hwNum(v) === null ? null : f(v));
  const out = [], add = (k, v) => { if (v !== undefined) out.push([k, v]); };
  const plate = () => (typeof p.plate === 'string' ? p.plate.split(/\s*x\s*/).map(n => hwMm(+n / 1000)).join(' × ') : undefined);
  const screws = () => (p.screwsIncluded === true ? add('Its screws', 'included') : p.screwsIncluded === false ? add('Its screws', 'not included') : undefined);
  switch (p.kind) {
    case 'hinge':
      if (p.type !== 'fold') add('The door sits', HW_SITS[p.type] || 'Inset');
      add('Opens', `${p.angle}°`); add('Cup', `${mm_(p.cup)} across`); add('Cup’s depth', no(p.cupDepth, mm_)); add('Door’s thickness', hwRange(p.door, mm_));
      if (p.boring) add('Cup from the door’s edge', hwRange(p.boring, mm_));
      if (p.plateHoles) add('Plate’s screws', `${mm_(p.plateHoles[0])} apart, ${mm_(p.plateHoles[1])} from the front edge`);
      break;
    case 'piano': add('Length', `${len(p.len)}, cut to size`); add('Width open', mm_(p.width)); add('Screws every', mm_(p.pitch)); screws(); break;
    case 'slider':
      add('Rails', hwList(p.lengths.map(len))); add('Carries', `${kg(p.load)} a door`); add('Doors', p.doorsFor.some(n => n.includes(3)) ? '2, or 3 on the longer rails' : '2'); add('Door’s thickness', hwRange(p.door, mm_));
      add('Doors cover each other by', mm_(p.overlap)); add('A door is lower than its opening by', mm_(p.less)); if (p.level) add('The opening’s height may vary by', `up to ${mm_(p.level)}`);
      if (p.type === 'rolling') add('Tallest door', null);
      add('Its screws', p.screws ? `included, ${p.screws.map(s => `${Math.round(s.d * 10000) / 10} × ${Math.round(s.len * 1000)} mm`).join(' and ')}` : 'included, sizes not given'); add('Pilots for them', null);
      break;
    case 'recess': add('Across', mm_(p.dia)); add('Hole', `${mm_(p.hole)}, ${mm_(p.deep)} deep`); add('Its rim sticks out', mm_(p.out)); break;
    case 'latch': add('Length', mm_(p.len)); add('Gap behind the door', mm_(p.gap)); add('Holds with', p.magnet ? 'a magnet' : 'a catch'); screws(); break;
    case 'stay':
      add('Door’s or lid’s thickness', hwRange(p.door, mm_));
      if (p.minHeight) add('Flap’s height', `${len(p.minHeight)} or more`);
      if (p.type === 'soft') { add('One takes (flap’s height in cm × its kg ÷ 2)', `${p.load.one[0]} to ${p.load.one[1]}`); add('Two take', `${p.load.two[0]} to ${p.load.two[1]}`); }
      if (p.type === 'lid') { add('Holds the lid at', `${p.angle}°`); add('Each arm', mm_(p.arm)); }
      break;
    case 'runner':
      add('Lengths', `${len(p.lengths[0])} to ${len(p.lengths[p.lengths.length - 1])}`); add('Carries', kg(p.load)); add('Comes out', p.extension === 'full' ? 'all the way' : 'part of the way');
      if (p.type !== 'hidden' && p.type !== 'hiddenPush') add('Gap on each side', no(p.gap, mm_));
      if (p.sides) add('Drawer’s sides', hwRange(p.sides, mm_));
      break;
    case 'tray': add('Lengths', `up to ${len(p.maxLen)}`); add('Carries', `up to ${kg(p.load)} a pair`); add('Comes out', `${Math.round(p.out * 100)}% of its length`); add('Hangs below the desk', hwRange(p.drop, mm_)); add('Gap on each side', mm_(p.gap)); break;
    case 'castor': add('Wheel', mm_(p.wheel)); add('Whole height', mm_(p.h)); add('Each carries', kg(p.load)); add('Brake', p.brakes ? `on ${p.brakes} of the ${p.pack}` : p.brake ? 'yes' : 'no'); add('Plate', plate()); add('Holes in the plate', mm_(p.holeDia)); break;
    case 'leg':
      add('Height', p.adjust ? hwRange(p.adjust, mm_) : len(p.h)); add('Each carries', kg(p.load));
      if (Array.isArray(p.plate)) add('Plate', p.plate.map(mm_).join(' × '));
      if (p.holeDia) add('Holes', `${p.holes}, ${mm_(p.holeDia)}`);
      if (p.screw) add('Its screws', `${p.screw.map(v => Math.round(v * 1000)).join(' × ')} mm, included`);
      break;
    case 'pin': add('Hole', mm_(p.dia)); if (p.deep) add('Hole’s depth', `${mm_(p.deep)} or more`); add('A shelf carries', `${p.perM2} kg on each m²`); break;
    case 'rod': add('Rod', mm_(p.dia)); add('Shelf’s thickness', `${mm_(p.minShelf)} or more`); add('Height adjusts', `${mm_(p.adjust)} up or down`);
      for (const [d, k] of p.perM2) add(`Two under a shelf ${len(d)} deep`, `${k} kg on each m²`); break;
    case 'bracket': add('Legs', p.legs.map(mm_).join(' × ')); add('Each carries', kg(p.load)); break;
    case 'upright': add('Length', hwList(p.lengths.map(len))); add('Slots’ spacing', no(p.slotStep, mm_)); add('Carries', no(p.load, kg)); break;
    case 'rail': if (p.lengths) { add('Lengths', hwList(p.lengths.map(len))); add('Section', p.section.map(mm_).join(' × ')); add('Its support', `${mm_(p.end.h)} × ${mm_(p.end.w)}, ${mm_(p.end.plate)} thick`); add('Screw holes', `2, ${mm_(p.end.holeStep)} apart, ${mm_(p.end.holeDia)} across`); add('Cut the rail', `${mm_(2 * p.end.plate)} shorter than the space`); add('Carries', `${kg(p.loadPerM)} a metre, spread out`); break; }
      add('Length', `${len(p.len)}, cut to size`); add('Section', p.section.map(mm_).join(' × ')); add('Wall', mm_(p.wall)); add('Carries', no(p.load, kg)); break;
    case 'railEnd': add('Screw holes', `${p.holes}, ${mm_(p.holeStep)} apart`); add('Cut the rail', p.shorter === null ? null : `${mm_(p.shorter)} shorter than the space`); add('Carries', no(p.load, kg)); break;
    case 'hook': add('Size', p.size.map(mm_).join(' × ')); add('Carries', `up to ${kg(p.load)}`); if (p.holeStep) add('Screw holes', `2, ${mm_(p.holeStep)} apart`); else add('Hole in the wall', mm_(p.wallDrill)); screws(); break;
    case 'towel': add('Length', len(p.len)); add('Sticks out', mm_(p.proj)); add('Each foot', `${mm_(p.flange)} across`); add('Feet', `${p.mounts}`); add('Between its screws', null); add('Carries', no(p.load, kg)); screws(); break;
    case 'stick': add('Lengths', hwList(p.lengths.map(len))); add('Section', `${mm_(p.w)} × ${mm_(p.h)}`); add('Gives', hwList(p.lm.map(String)) + ' lumens'); add('Turns off after', `${p.offAfter} seconds`); add('On one charge', `${p.times} times`); break;
    case 'profile': add('Section', p.size.map(mm_).join(' × ')); if (p.wall) add('Wall', mm_(p.wall)); if (p.slot) add('Slot', mm_(p.slot)); if (p.len) add('Length', `${len(p.len)}, cut to size`); if (p.grade) add('Steel', `${p.grade}: it starts to give at ${p.yield} MPa`); if (p.kgPerM) add('Weighs', `${p.kgPerM} kg a metre`); break;
    case 'connector':
      if (p.tube) add('For tube', `${mm_(p.tube[0])}, with a ${mm_(p.tube[1])} wall`);
      if (p.type === 'push') { add('Its cube', mm_(p.body)); add('Each plug goes in', mm_(p.arm)); add('A plug breaks at', `${Math.round(p.breaks / 9.81)} kg`); }
      if (p.type === 'clamp') { add('The rail stops', `${mm_(p.cut)} from the post’s middle`); add('Its flange', `${mm_(p.flange[0])} wide, with ${p.flangeHoles} holes of ${mm_(p.flangeHole)}`); }
      if (p.type === 'bracket') { add('Legs', p.legs.map(mm_).join(' × ')); add('Hole', mm_(p.hole)); add('Screw', p.bolt); add('Carries', no(p.load, kg)); }
      if (p.type === 'nut') { add('Thread', p.thread); add('Slot', mm_(p.slot)); }
      break;
    case 'dowel': add('Size', `${mm_(p.dia)} across, ${mm_(p.len)} long`); break;
    case 'cam': add('Cam', `${mm_(p.cam)} across`); add('For boards', mm_(p.minBoard)); add('Pulls the boards in by', `up to ${mm_(p.pull)}`); break;
    case 'bolt': add('Hole', mm_(p.hole)); break;
    case 'screw': add('Size', `${Math.round(p.d * 10000) / 10} × ${Math.round(p.len * 1000)} mm`); add('Core', no(p.core, mm_)); add('Pilot', no(p.pilot, mm_)); break;
    case 'plug': add('Size', `${mm_(p.dia)} across, ${mm_(p.len)} long`); add('Hole', `${mm_(p.holeDia)}, ${mm_(p.holeDeep)} deep`); for (const [k, v] of Object.entries(p.loads)) add(`Each holds in ${HW_WALLS[k] || k}`, kg(v)); break;
    case 'handle': add('Between the screws', mm_(p.centres)); add('Length', mm_(p.len)); add('Sticks out', mm_(p.proj)); add('Screw', p.screw || null); break;
    case 'knob': add('Across', mm_(p.dia)); add('Sticks out', mm_(p.proj)); add('Screw', p.screw || null); break;
    case 'led':
      if (p.type === 'strip') { add('Uses', `${p.wPerM} W a metre`); add('Gives', `${p.lmPerM} lumens a metre`); add('Can be cut every', mm_(p.cutEvery)); add('Volts', `${p.volts}`); }
      if (p.type === 'profile') { add('Section', `${mm_(p.w)} × ${mm_(p.h)}`); add('Length', `${len(p.len)}, cut to size`); }
      if (p.type === 'driver') { add('Gives', hwList(Object.keys(p.byWatts)) + ' W'); add('Volts', `${p.volts}`); add('Sockets', `${p.outputs}`); }
      if (p.type === 'switch') { add('Switches', `up to ${p.maxW} W`); add('Works within', mm_(p.range)); }
      if (p.type === 'cable') add('Its plug', p.male.map(mm_).join(' × '));
      break;
  }
  return out;
}
/* Where a part's maker shows it: its own page, else none. */
const hwPage = (p) => (typeof p.url === 'string' && /^https:\/\//.test(p.url) ? p.url : null);
