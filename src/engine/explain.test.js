import test from 'node:test';
import assert from 'node:assert/strict';
import { PERSONAS } from '../data/personas.js';
import { explainChange, roundToTotal } from './explain.js';
import { SAMPLES, fetchSampleReport, nextSampleReport } from './sandbox.js';

const sum = (e) => e.factors.reduce((s, f) => s + f.points, 0);

test('factor points always add up to the score change', () => {
  for (const key of SAMPLES) {
    let profile = fetchSampleReport(key);
    for (let i = 1; i <= 6; i++) {
      const next = nextSampleReport(profile, i).profile;
      const e = explainChange(profile, next);
      if (e.total != null) assert.equal(sum(e), e.total, `${key} month ${i}`);
      profile = next;
    }
  }
});

test('a fall despite on-time payments is explained, not blamed on payments', () => {
  const riya = PERSONAS[0].profile;
  const e = explainChange(riya, nextSampleReport(riya, 1).profile);
  assert.ok(e.total < 0);
  assert.ok(e.factors.find((f) => f.key === 'payment').points >= 0);
  assert.match(e.headline, /Your payments did not cause this/);
  assert.ok(['utilization', 'inquiries'].includes(e.factors[0].key));
});

test('a new late payment is named as the reason', () => {
  const before = PERSONAS[3].profile;
  const after = structuredClone(before);
  after.accounts[1].late12m = 1;
  const e = explainChange(before, after);
  assert.equal(e.factors[0].key, 'payment');
  assert.match(e.factors[0].reason, /1 new late payment/);
});

test('no change gives zero, and a first score is not shown as a gain', () => {
  const e = explainChange(PERSONAS[0].profile, PERSONAS[0].profile);
  assert.equal(e.total, 0);
  assert.ok(e.factors.every((f) => f.points === 0));
  const arjun = PERSONAS[1].profile;
  assert.equal(explainChange(arjun, nextSampleReport(arjun, 1).profile).total, null);
});

test('rounding keeps the total', () => {
  assert.deepEqual(roundToTotal([-10.4, 2.6, 0, 0, -3.3], -11), [-10, 3, 0, 0, -3].map((v, i) => (i === 0 ? -11 : v)));
  assert.equal(roundToTotal([0.4, 0.4, 0.4, 0, 0], 1).reduce((a, b) => a + b), 1);
});
