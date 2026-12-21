// Payment optimizer: "I have ₹X this month — which card should I pay?"
//
// Greedy marginal-gain allocation. The budget is split into small chunks and
// each chunk goes to the card where it raises the utilization factor the most.
// When two cards give the same score gain, the chunk goes to the card with the
// higher interest rate, so the user also saves the most interest.

import { computeScore, isActiveCard, utilizationFactor } from './scoring.js';

export function optimizePayments(profile, budget) {
  const p = structuredClone(profile);
  const cards = p.accounts.filter((a) => isActiveCard(a) && a.balance > 0);
  let remaining = Math.max(0, Math.floor(budget || 0));
  const step = Math.max(500, Math.round(remaining / 400));
  const paid = Object.fromEntries(cards.map((c) => [c.id, 0]));

  while (remaining > 0) {
    let best = null;
    for (const c of cards) {
      if (c.balance <= 0) continue;
      const pay = Math.min(step, c.balance, remaining);
      c.balance -= pay;
      const value = utilizationFactor(p).value;
      c.balance += pay;
      if (
        !best ||
        value > best.value + 1e-9 ||
        (Math.abs(value - best.value) <= 1e-9 && (c.apr || 0) > (best.card.apr || 0))
      ) {
        best = { card: c, pay, value };
      }
    }
    if (!best) break; // every card is paid off
    best.card.balance -= best.pay;
    paid[best.card.id] += best.pay;
    remaining -= best.pay;
  }

  const original = Object.fromEntries(profile.accounts.map((a) => [a.id, a]));
  const allocations = cards.map((c) => {
    const o = original[c.id];
    return {
      id: c.id,
      lender: c.lender,
      apr: c.apr || 0,
      limit: c.limit,
      pay: paid[c.id],
      before: o.balance,
      after: c.balance,
      utilBefore: o.balance / c.limit,
      utilAfter: c.balance / c.limit,
    };
  });

  return {
    allocations,
    unused: remaining,
    scoreBefore: computeScore(profile).score,
    scoreAfter: computeScore(p).score,
    interestSavedMonthly: allocations.reduce((s, a) => s + (a.pay * a.apr) / 1200, 0),
    profileAfter: p,
  };
}

export function applyPayments(profile, allocations) {
  const byId = Object.fromEntries(allocations.map((a) => [a.id, a.pay]));
  return {
    ...profile,
    accounts: profile.accounts.map((a) => (byId[a.id] ? { ...a, balance: Math.max(0, a.balance - byId[a.id]) } : a)),
  };
}
