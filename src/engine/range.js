// Predictions are shown as a range, because bureaus keep their real weights private.
// We rerun each prediction with every mix of the commonly quoted weights and keep the
// lowest and highest result. This covers the weights only, not every unknown.
import { FACTORS, SCORE_MAX, SCORE_MIN, clamp, computeScore } from './scoring.js';

export const QUOTED_WEIGHTS = {
  payment: [30, 35],
  utilization: [25, 30],
  age: [15, 20],
  mix: [10],
  inquiries: [10],
};

// Every combination, scaled so that each one adds up to 100%.
const MIXES = FACTORS.reduce(
  (mixes, f) => mixes.flatMap((mix) => QUOTED_WEIGHTS[f.key].map((w) => ({ ...mix, [f.key]: w }))),
  [{}],
).map((mix) => {
  const total = Object.values(mix).reduce((a, b) => a + b, 0);
  return Object.fromEntries(Object.entries(mix).map(([k, w]) => [k, w / total]));
});

const STEP = 5; // finer than this would look more certain than we are
const tidy = (n) => Math.round(n * 1e6) / 1e6; // stops a tiny rounding error from becoming 5 points
const down = (n) => Math.floor(tidy(n) / STEP) * STEP || 0;
const up = (n) => Math.ceil(tidy(n) / STEP) * STEP || 0;

/** Points gained or lost going from one profile to another: { low, high }, or null if either has no score. */
export function pointRange(before, after) {
  const a = computeScore(before);
  const b = computeScore(after);
  if (a.score == null || b.score == null) return null;
  const totals = MIXES.map((mix) =>
    b.factors.reduce((sum, f, i) => sum + (f.value - a.factors[i].value) * mix[f.key] * ((SCORE_MAX - SCORE_MIN) / 100), 0),
  );
  return { low: down(Math.min(...totals)), high: up(Math.max(...totals)) };
}

/** The same range as a score, rounded outwards and kept between 300 and 900. */
export const scoreRange = (score, range) =>
  score == null || !range ? null : { low: clamp(down(score + range.low), SCORE_MIN, SCORE_MAX), high: clamp(up(score + range.high), SCORE_MIN, SCORE_MAX) };

/**
 * Move a real score the way our estimate moved, by the same SHARE of the distance left.
 * Going from 644 to 772 covers half the way to 900, so a real 850 covers half of its last 50 points.
 */
export function moveReal(real, estimateFrom, estimateTo) {
  const limit = estimateTo >= estimateFrom ? SCORE_MAX : SCORE_MIN;
  if (estimateFrom === limit) return real;
  return real + ((limit - real) * (estimateTo - estimateFrom)) / (limit - estimateFrom);
}

export function moveRealRange(real, estimateFrom, range) {
  return range && { low: down(moveReal(real, estimateFrom, range.low)), high: up(moveReal(real, estimateFrom, range.high)) };
}
