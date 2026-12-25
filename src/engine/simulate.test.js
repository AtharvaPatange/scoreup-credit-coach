import test from 'node:test';
import assert from 'node:assert/strict';
import { PERSONAS } from '../data/personas.js';
import { buildActions } from './planner.js';
import { computeScore } from './scoring.js';
import { oldestCard, simulate } from './simulate.js';

const persona = (k) => structuredClone(PERSONAS.find((p) => p.key === k).profile);

test('no decisions means no change, and the saved profile is never touched', () => {
  const p = persona('riya');
  const copy = structuredClone(p);
  assert.deepEqual(simulate(p).range, { low: 0, high: 0 });
  simulate(p, { pay: 50000, missed: 2, apps: 3, closeOldest: true, newLoan: true, months: 6 });
  assert.deepEqual(p, copy);
});

test('closing the oldest card never looks like a gain', () => {
  for (const key of ['riya', 'meera', 'kabir']) {
    const p = persona(key);
    const r = simulate(p, { closeOldest: true });
    assert.equal(r.paidToClose, oldestCard(p).balance, key);
    assert.ok(r.range.high <= 0 && r.range.low < 0, `${key} ${JSON.stringify(r.range)}`);
    assert.ok(r.score < r.before.score, key);
  }
});

test('a card with nothing owed is compared with today', () => {
  const p = persona('riya');
  oldestCard(p).balance = 0;
  const r = simulate(p, { closeOldest: true });
  assert.equal(r.paidToClose, 0);
  assert.equal(r.before.score, computeScore(p).score);
  assert.ok(r.range.high <= 0);
});

test('the plan tells people with card debt to keep their oldest card', () => {
  const p = persona('riya');
  const keep = buildActions(p).find((a) => a.id === 'keep-oldest');
  const r = simulate(p, { closeOldest: true });
  assert.equal(keep.protects, r.before.score - r.score);
});

test('missing a payment and applying for credit lower the score', () => {
  const p = persona('riya');
  assert.equal(simulate(p, { missed: 1 }).score, 610);
  assert.equal(simulate(p, { apps: 1 }).score, 634);
  assert.equal(simulate(p, { pay: 50000 }).score, 678);
});
