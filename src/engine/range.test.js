import test from 'node:test';
import assert from 'node:assert/strict';
import { PERSONAS } from '../data/personas.js';
import { buildActions, summarizePlan } from './planner.js';
import { QUOTED_WEIGHTS, moveReal, moveRealRange, pointRange } from './range.js';
import { FACTORS, computeScore } from './scoring.js';

const persona = (k) => structuredClone(PERSONAS.find((p) => p.key === k).profile);
const scored = PERSONAS.map((p) => p.profile).filter((p) => computeScore(p).score != null);

test('our own weights sit inside the commonly quoted ranges', () => {
  for (const f of FACTORS) {
    const q = QUOTED_WEIGHTS[f.key];
    const w = Math.round(f.weight * 100);
    assert.ok(w >= Math.min(...q) && w <= Math.max(...q), f.key);
  }
});

test("Riya's first step is +84 in our formula, shown as +70 to +90", () => {
  const step = buildActions(persona('riya')).find((a) => a.id === 'paydown-30');
  assert.equal(step.impact, 84);
  assert.deepEqual(step.impactRange, { low: 70, high: 90 });
});

test('every range contains the number our own formula gives', () => {
  for (const p of scored) {
    for (const a of buildActions(p)) {
      assert.ok(a.impactRange.low <= a.impact + 1 && a.impactRange.high >= a.impact - 1, `${a.id} ${a.impact} ${JSON.stringify(a.impactRange)}`);
    }
    const s = summarizePlan(p, buildActions(p));
    assert.ok(s.in6Range.low <= s.in6 + 1 && s.in6Range.high >= s.in6 - 1);
  }
});

test('no change is exactly zero, and a loss is negative', () => {
  const p = persona('riya');
  assert.deepEqual(pointRange(p, structuredClone(p)), { low: 0, high: 0 });
  const worse = structuredClone(p);
  worse.accounts[0].late12m = 1;
  assert.ok(pointRange(p, worse).high < 0);
  assert.equal(pointRange({ accounts: [] }, p), null);
});

test('the same step helps less when the score is already high', () => {
  const gain = (real) => moveReal(real, 644, 728) - real;
  assert.ok(gain(690) > gain(780) && gain(780) > gain(850) && gain(850) > 0);
  assert.ok(moveReal(850, 764, 850) < 900); // used to jump straight to 900
  assert.equal(moveReal(690, 644, 644), 690);
  assert.equal(moveReal(644, 644, 728), 728); // no gap: same as our estimate
  assert.equal(moveReal(900, 900, 900), 900);
  assert.ok(moveReal(310, 400, 350) >= 300);
  assert.deepEqual(moveRealRange(850, 644, { low: 714, high: 734 }), { low: 860, high: 870 });
});
