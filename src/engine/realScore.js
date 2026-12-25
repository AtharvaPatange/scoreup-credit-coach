// Compares real bureau scores with our estimates. The estimate is never changed to
// look right: we show the gap, and check whether both moved the same way.
import { moveReal, moveRealRange } from './range.js';

export const BUREAUS = {
  cibil: 'TransUnion CIBIL',
  experian: 'Experian',
  equifax: 'Equifax',
  crif: 'CRIF High Mark',
};

// Moves this small count as "no real change".
export const SMALL_MOVE = 5;
const direction = (n) => (Math.abs(n) <= SMALL_MOVE ? 0 : Math.sign(n));

/**
 * scores: [{ id, bureau, score, asOn: 'YYYY-MM-DD', estimate }]
 * estimateNow: today's estimate. planRange: { low, high } estimate after following the plan.
 */
export function compareRealScores(scores, estimateNow = null, planRange = null) {
  const newestFirst = [...scores].sort((a, b) => b.asOn.localeCompare(a.asOn) || b.id - a.id);

  const rows = newestFirst.map((s, i) => {
    // Bureaus use different formulas, so a score is only compared with the same bureau's last one.
    const before = newestFirst.slice(i + 1).find((x) => x.bureau === s.bureau);
    const realMove = before ? s.score - before.score : null;
    const estimateMove = before && s.estimate != null && before.estimate != null ? s.estimate - before.estimate : null;
    return {
      ...s,
      gap: s.estimate != null ? s.score - s.estimate : null,
      realMove,
      estimateMove,
      sameDirection: estimateMove == null ? null : direction(realMove) === direction(estimateMove),
    };
  });

  const withGap = rows.filter((r) => r.gap != null);
  const checked = rows.filter((r) => r.sameDirection != null);
  const latest = rows[0] ?? null;

  // Start from the real score, and move it by the same share of the distance left (see moveReal).
  const canPredict = latest?.estimate != null;

  return {
    rows,
    latest,
    averageGap: withGap.length ? Math.round(withGap.reduce((t, r) => t + Math.abs(r.gap), 0) / withGap.length) : null,
    checked: checked.length,
    matched: checked.filter((r) => r.sameDirection).length,
    likelyNow: canPredict && estimateNow != null ? Math.round(moveReal(latest.score, latest.estimate, estimateNow)) : null,
    likelyWithPlan: canPredict ? moveRealRange(latest.score, latest.estimate, planRange) : null,
  };
}
