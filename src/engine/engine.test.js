import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeScore, SCORE_MIN, SCORE_MAX } from './scoring.js';
import { optimizePayments } from './optimizer.js';
import { buildActions, summarizePlan } from './planner.js';
import { projectTimeline } from './projection.js';
import { PERSONAS } from '../data/personas.js';

const persona = (k) => structuredClone(PERSONAS.find((p) => p.key === k).profile);

test('scores stay within 300–900 for every persona', () => {
  for (const p of PERSONAS) {
    const { score } = computeScore(p.profile);
    if (score == null) continue;
    assert.ok(score >= SCORE_MIN && score <= SCORE_MAX, `${p.key}: ${score}`);
  }
});

test('no accounts means no score (NH)', () => {
  assert.equal(computeScore(persona('arjun')).score, null);
});

test('a late payment lowers the score', () => {
  const p = persona('kabir');
  const before = computeScore(p).score;
  p.accounts[1].late12m = 1;
  assert.ok(computeScore(p).score < before);
});

test('paying down cards raises the score', () => {
  const p = persona('riya');
  const res = optimizePayments(p, 100000);
  assert.ok(res.scoreAfter > res.scoreBefore);
  const total = res.allocations.reduce((s, a) => s + a.pay, 0);
  assert.equal(total + res.unused, 100000);
});

test('optimizer never pays more than a card balance', () => {
  const p = persona('riya');
  const res = optimizePayments(p, 10_000_000);
  for (const a of res.allocations) assert.ok(a.after >= 0);
  assert.ok(res.unused > 0);
});

test('every persona gets a plan that beats doing nothing at 6 months', () => {
  for (const key of ['riya', 'meera', 'kabir']) {
    const p = persona(key);
    const actions = buildActions(p);
    assert.ok(actions.length > 0, key);
    const s = summarizePlan(p, actions);
    assert.ok(s.in6 >= s.base6, `${key}: plan ${s.in6} vs base ${s.base6}`);
  }
});

test('new-to-credit user gets a score from the secured card plan', () => {
  const p = persona('arjun');
  const actions = buildActions(p);
  assert.equal(actions[0].id, 'secured-card');
  assert.ok(actions[0].firstScore > 600);
  const t = projectTimeline(p, actions, 12);
  assert.equal(t[0].plan, null);
  assert.ok(t[12].plan > 600);
});
