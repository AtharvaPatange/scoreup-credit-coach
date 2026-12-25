import test from 'node:test';
import assert from 'node:assert/strict';
import { compareRealScores } from './realScore.js';

const s = (id, asOn, score, estimate, bureau = 'cibil') => ({ id, asOn, score, estimate, bureau });

test('shows the gap and starts predictions from the real score', () => {
  const r = compareRealScores([s(1, '2026-12-01', 690, 644)], 654, { low: 760, high: 790 });
  assert.equal(r.latest.gap, 46);
  assert.equal(r.likelyNow, 698); // 10 of the 256 points left to 900, so 8 of the real 210
  assert.deepEqual(r.likelyWithPlan, { low: 785, high: 810 });
  assert.equal(r.checked, 0); // one score cannot show a direction
});

test('checks whether the real score and the estimate moved the same way', () => {
  const r = compareRealScores([s(1, '2026-10-01', 700, 650), s(3, '2026-12-01', 705, 690), s(2, '2026-11-01', 680, 630)]);
  assert.deepEqual(r.rows.map((x) => [x.realMove, x.estimateMove, x.sameDirection]), [
    [25, 60, true],
    [-20, -20, true],
    [null, null, null],
  ]);
  assert.deepEqual([r.matched, r.checked, r.averageGap], [2, 2, 38]); // gaps 15, 50, 50
});

test('a wrong prediction is counted as wrong', () => {
  const r = compareRealScores([s(1, '2026-10-01', 700, 650), s(2, '2026-11-01', 670, 690)]);
  assert.deepEqual([r.matched, r.checked], [0, 1]);
});

test('different bureaus are not compared, and missing estimates are handled', () => {
  const r = compareRealScores([s(1, '2026-10-01', 700, 650), s(2, '2026-11-01', 740, null, 'experian')], 660, { low: 690, high: 710 });
  assert.equal(r.checked, 0);
  assert.equal(r.latest.gap, null);
  assert.equal(r.likelyNow, null);
  assert.equal(compareRealScores([]).latest, null);
});

test('predictions stay between 300 and 900', () => {
  assert.equal(compareRealScores([s(1, '2026-12-01', 880, 700)], 700, { low: 780, high: 900 }).likelyWithPlan.high, 900);
});
