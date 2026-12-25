/* Corrections being tried (bench.mjs run --try name): each changes what DeepSeek is sent, on this PC only. The live app's prompt
   (infra/lambda/design.mjs) stays as it is until a run keeps the correction and the owner says to use it; then it moves there and comes
   out of here. Each takes the messages the app would send, and what they were made from, and gives the ones to send instead.
   None is being tried now. Those of 25 December 2026 were `look` (how much of the height each row takes, in percent: put back) and
   `lines` (where each line is in the picture: kept, and LOOK_FIRST in design.mjs since that day). */

/* More said after the words that come with a picture; words alone are asked as before. */
export const saying = (more) => (messages, body) => ((body.images || []).length
  ? messages.map(m => (Array.isArray(m.content) ? { ...m, content: m.content.map(p => (p.type === 'text' ? { ...p, text: `${p.text}\n\n${more}` } : p)) } : m)) : messages);

export const TRIES = {};
