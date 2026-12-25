/* What a model's answers cost, read off them as they pass: chatLlm (infra/lambda/design.mjs) keeps only an answer's text, and DeepSeek
   counts its tokens beside it: the ones it had seen before (hit), the new ones (miss) and the ones it wrote (out). Used by the bench
   (tests/bench) and by Ask Kobo's evals (tests/ask-evals.mjs). */
import { AsyncLocalStorage } from 'node:async_hooks';

/* DeepSeek's prices of 25 December 2026, in dollars a million tokens; twice as much at peak, 01:00 to 04:00 and 06:00 to 10:00 UTC from
   Monday to Friday. */
export const PRICES = { hit: 0.003, miss: 0.15, out: 0.6 };
export const peak = (now = new Date()) => { const h = now.getUTCHours(); return now.getUTCDay() % 6 !== 0 && ((h >= 1 && h < 4) || (h >= 6 && h < 10)); };
export const priceOf = (t, now) => (peak(now) ? 2 : 1) * (t.hit * PRICES.hit + t.miss * PRICES.miss + t.out * PRICES.out) / 1e6;

export const purse = () => ({ calls: 0, hit: 0, miss: 0, out: 0, dollars: 0 });
const whose = new AsyncLocalStorage();
/* Runs f with everything it asks a model counted in its own purse too: chats asked side by side each know what they cost. */
export const paidBy = (p, f) => whose.run(p, f);
/* From now on, every answer that says what it took is counted in all, and in the purse of whoever asked (paidBy). */
export function meter(all) {
  const real = globalThis.fetch;
  globalThis.fetch = async (...a) => {
    const r = await real(...a);
    if (r.ok) await r.clone().json().then(({ usage: u }) => {
      if (!u) return;
      const hit = u.prompt_cache_hit_tokens || 0, t = { hit, miss: u.prompt_tokens - hit, out: u.completion_tokens }, dollars = priceOf(t);
      for (const p of [all, whose.getStore()]) if (p) { p.calls++; p.hit += t.hit; p.miss += t.miss; p.out += t.out; p.dollars += dollars; }
    }, () => {});
    return r;
  };
  return () => { globalThis.fetch = real; };
}
