import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeScore, SCORE_MIN, SCORE_MAX } from './scoring.js';
import { optimizePayments } from './optimizer.js';
import { buildActions, paymentEffort, summarizePlan } from './planner.js';
import { profileAt, projectTimeline, scoreAt } from './projection.js';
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

test('effort of a payment depends on income', () => {
  assert.equal(paymentEffort(10000, 100000, 2).effort, 1);
  assert.equal(paymentEffort(50000, 100000, 2).effort, 2);
  assert.equal(paymentEffort(50001, 100000, 2).effort, 3);
  assert.deepEqual(paymentEffort(50000, 0, 2), { effort: 2 }); // no income given: keep the usual effort

  const effort = (key, id, income) => {
    const p = persona(key);
    if (income != null) p.monthlyIncome = income;
    return buildActions(p).find((a) => a.id === id).effort;
  };
  assert.equal(effort('riya', 'paydown-30'), 3); // about a full month's income
  assert.equal(effort('riya', 'paydown-30', 2000000), 1); // same debt, much higher income
  assert.equal(effort('kabir', 'paydown-30'), 2);
  assert.equal(effort('meera', 'overdue-m2'), 1);
});

test('income never changes the score today, and more income never means fewer points', () => {
  const at = (income) => ({ ...persona('riya'), monthlyIncome: income });
  assert.equal(computeScore(at(20000)).score, computeScore(at(2000000)).score);
  let last = -1;
  for (const income of [10000, 40000, 120000, 2000000]) {
    const { impact } = buildActions(at(income)).find((a) => a.id === 'paydown-30');
    assert.ok(impact >= last, `${income}: ${impact} < ${last}`);
    last = impact;
  }
});

test('payments are spread over the months a person can afford', () => {
  const p = persona('riya'); // 20% of 1,20,000 is 24,000 a month
  const step = buildActions(p).filter((a) => a.id === 'paydown-30');
  const owed = (month) => profileAt(p, step, month).accounts.filter((a) => a.type === 'credit_card').reduce((s, a) => s + a.balance, 0);
  assert.deepEqual([0, 1, 3, 5, 6, 12].map(owed), [205000, 181000, 133000, 85000, 84000, 84000]);
  assert.equal(step[0].monthsToPay, 5);
  const noIncome = { ...p, monthlyIncome: 0 }; // unknown income: assume it is paid at once
  assert.equal(scoreAt(noIncome, buildActions(noIncome).filter((a) => a.id === 'paydown-30'), 1) > scoreAt(p, step, 1), true);
});

test('steps share one budget, and overdue amounts are paid first', () => {
  const p = persona('meera'); // 12,000 a month, 3,200 overdue, 31,000 on the card
  const steps = buildActions(p).filter((a) => ['paydown-30', 'paydown-10', 'overdue-m2'].includes(a.id));
  const card = profileAt(p, steps, 1).accounts.find((a) => a.id === 'm2');
  assert.equal(card.overdue, 0);
  assert.equal(card.balance, 31000 - (12000 - 3200));
});

test('a stretch goal never ranks above the step it builds on', () => {
  for (const { key } of PERSONAS) {
    for (const income of [0, 20000, 120000, 1000000, 100000000]) {
      const ids = buildActions({ ...persona(key), monthlyIncome: income }).map((a) => a.id);
      if (ids.includes('paydown-30')) assert.ok(ids.indexOf('paydown-30') < ids.indexOf('paydown-10'), `${key} ${income}: ${ids}`);
    }
  }
});
