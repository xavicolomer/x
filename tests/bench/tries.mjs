/* Corrections being tried (bench.mjs run --try name): each changes what DeepSeek is sent, on this PC only. The live app's prompt
   (infra/lambda/design.mjs) stays as it is until a run keeps the correction and the owner says to use it; then it moves there and comes
   out of here. Each takes the messages the app would send, and what they were made from, and gives the ones to send instead.
   Those of 25 December 2026 were `look` (how much of the height each row takes, in percent: put back) and `lines` (where each line is in
   the picture: kept, and LOOK_FIRST in design.mjs since that day) and `sizes` (ask for the sizes nobody gave: kept, and LOOK_SIZES there
   since 26 December). */

/* What's said with a picture, changed; words alone are asked as before. */
const worded = (messages, body, change) => ((body.images || []).length
  ? messages.map(m => (Array.isArray(m.content) ? { ...m, content: m.content.map(p => (p.type === 'text' ? { ...p, text: change(p.text) } : p)) } : m)) : messages);
/* More said after the words. */
export const saying = (more) => (messages, body) => worded(messages, body, (text) => `${text}\n\n${more}`);
/* Some of it said another way: each [was, now], only when(body). It stops when `was` isn't there, so a try never quietly does nothing. */
export const instead = (swaps, when) => (messages, body) => (when(body) ? worded(messages, body, (text) => swaps.reduce((t, [was, now]) => {
  if (t.split(was).length !== 2) throw new Error(`The prompt doesn't say this once: ${was}`);
  return t.replace(was, () => now);
}, text)) : messages);

export const TRIES = {};
