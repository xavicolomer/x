/* A piece's pictures: the photos its maker adds to a published piece (How it's made's Photos, and its About tab). Nothing is shown
   before an automatic check: the browser posts each picture to the uploads bucket's _pending/ prefix (CloudFront doesn't serve it),
   the API asks Rekognition what's in it (DetectModerationLabels and DetectFaces, in the stack's region), and only a picture that
   passes is copied to _blob/<id>, where everyone can see it. A refused one is deleted. The log keeps what the check saw (the labels'
   names and confidences, how many faces), never the picture. */

export const MAX_PIECE_PICTURES = 6;          // on one piece
export const PICTURE_DAY = 20;                // checks a person may ask for a day, passed or refused (admins: no limit)
export const PICTURE_BYTES = 5 * 1024 * 1024; // the browser sends a JPEG of at most 1600 px, far smaller than this

/* Rekognition's two answers as plain data. labels: every moderation label it found, each with the top-level category it falls
   under (Rekognition's taxonomy, version 7: Explicit, Non-Explicit Nudity of Intimate parts and Kissing, Swimwear or Underwear,
   Violence, Visually Disturbing, Drugs & Tobacco, Alcohol, Rude Gestures, Gambling, Hate Symbols) and its confidence, 0 to 100.
   faces: each face's confidence and the share of the picture its box covers, 0 to 1. */
export function readCheck(moderation, faces) {
  const raw = (moderation && Array.isArray(moderation.ModerationLabels) ? moderation.ModerationLabels : []).filter(l => l && l.Name);
  const parent = new Map(raw.map(l => [l.Name, l.ParentName || '']));
  const top = (name) => {                     // up the taxonomy as far as the answer goes (three levels at most)
    let n = name;
    for (let i = 0; i < 3 && parent.get(n); i++) n = parent.get(n);
    return n;
  };
  return {
    labels: raw.map(l => ({ name: String(l.Name), top: top(l.Name), confidence: Number(l.Confidence) || 0 })),
    faces: (faces && Array.isArray(faces.FaceDetails) ? faces.FaceDetails : []).map(f => {
      const b = f.BoundingBox || {};
      return { confidence: Number(f.Confidence) || 0, area: Math.max(0, Math.min(1, (Number(b.Width) || 0) * (Number(b.Height) || 0))) };
    }),
  };
}

/* Whether Kobo shows a picture, from what the check saw ({ labels, faces } as readCheck gives them): { ok, why }. why is 'face',
   or 'label:' and the label's top category: the log keeps it, and refusalFor picks from it what the maker reads.

   TODO(owner): this is the policy, and it's yours to set. It's strict for now: any moderation label at 50% or more refuses the
   picture, and so does any face Rekognition is 90% sure of that covers more than 1% of it. Things to decide:
   - which top-level categories refuse a picture, and from what confidence (Alcohol: a bottle of wine on the sideboard you built?
     Swimwear or Underwear: a chest of drawers with a swimsuit on it?);
   - how big a face must be to count: a framed portrait on the wall behind the piece, or a face on a book's cover, shouldn't sink
     the photo, but a person standing next to it should. */
export function pictureVerdict({ labels = [], faces = [] }) {
  const label = labels.find(l => l.confidence >= 50);
  if (label) return { ok: false, why: `label:${label.top}` };
  if (faces.some(f => f.confidence >= 90 && f.area > 0.01)) return { ok: false, why: 'face' };
  return { ok: true, why: '' };
}

/* What the maker reads when a picture is refused: what the check saw, in plain words, and what to do about it. Most refusals of a
   photo of furniture will be the check's mistake, or something harmless in shot (a bottle on the sideboard, clothes on the bed, a
   painting on the wall), so each says what usually sets it off and how to take the picture again. It says what kind of thing was
   seen, never how sure the check was. reason: a word the page can key on. */
const REFUSALS = [
  ['face', /^face$/, 'There’s a person in this picture.', 'Kobo shows pieces on their own. Take one without anyone in it, or crop them out.'],
  ['nudity', /explicit|nudity|sexual|kissing/i, 'The check saw nudity in this picture.', 'A painting, a poster or a photo on the wall can set it off. Take it from another angle, or with the art out of shot.'],
  ['underwear', /swimwear|underwear/i, 'The check saw swimwear or underwear in this picture.', 'Clothes left on a bed or a chair count. Clear them away and take it again.'],
  ['alcohol', /alcohol|drink/i, 'The check saw drink in this picture, like a bottle or a glass.', 'Move it out of shot and take the picture again.'],
  ['tobacco', /tobacco|smok|drug|pill/i, 'The check saw smoking or drugs in this picture.', 'Move them out of shot and take the picture again.'],
  ['violence', /violence|weapon|blood|gore|explosi|harm/i, 'The check saw violence or a weapon in this picture.', 'If it’s a tool or something harmless, take the picture again without it in shot.'],
  ['gambling', /gambl|card|casino|slot/i, 'The check saw gambling in this picture, like playing cards.', 'Move them out of shot and take the picture again.'],
  ['gesture', /gesture|finger/i, 'The check saw a rude gesture in this picture.', 'Take another picture of the piece.'],
  ['hate', /hate|extremis|nazi|supremac/i, 'The check saw a hate symbol in this picture.', 'Kobo can’t show it. Take another picture of the piece.'],
  ['disturbing', /disturbing|corpse|emaciat|crash/i, 'The check flagged something disturbing in this picture.', 'Take another picture of the piece.'],
];
export function refusalFor(why) {
  const what = String(why || '').replace(/^label:/, '');
  const hit = REFUSALS.find(([, re]) => re.test(what));
  const [reason, headline, tip] = hit ? [hit[0], hit[2], hit[3]] : ['other', 'The check flagged something in this picture that Kobo can’t show.', 'Take another picture of the piece.'];
  return { reason, headline, tip };
}
