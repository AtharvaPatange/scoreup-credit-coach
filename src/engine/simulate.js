// The What-if simulator: copy the profile, apply the decisions, score the copy.
import { applyPayments, optimizePayments } from './optimizer.js';
import { ageProfile, clone } from './projection.js';
import { pointRange } from './range.js';
import { computeScore, isActiveCard } from './scoring.js';

export const oldestCard = (profile) => profile.accounts.filter(isActiveCard).sort((a, b) => b.ageMonths - a.ageMonths)[0];

/**
 * A bank closes a card only after its balance is paid. So the fair comparison is between
 * paying and closing, and paying the same money but keeping the card open.
 */
export function closeCard(profile, id) {
  const change = (patch) => ({ ...profile, accounts: profile.accounts.map((a) => (a.id === id ? { ...a, balance: 0, ...patch } : a)) });
  return { keptOpen: change({}), closed: change({ status: 'closed' }) };
}

export function simulate(profile, { pay = 0, missed = 0, apps = 0, closeOldest = false, newLoan = false, months = 0, autopay = false } = {}) {
  let p = clone(profile);
  p.habits = { ...(p.habits || {}), autopay };
  if (pay > 0) p = applyPayments(p, optimizePayments(p, pay).allocations);
  if (missed > 0) {
    const target = p.accounts.find((a) => a.status === 'active');
    if (target) target.late12m = (target.late12m || 0) + missed;
  }
  p.inquiries6m = (p.inquiries6m || 0) + apps + (newLoan ? 1 : 0);
  if (newLoan) {
    p.accounts.push({
      id: 'sim-loan', type: 'personal_loan', lender: 'New personal loan', limit: 200000, balance: 200000,
      apr: 16, ageMonths: 0, late12m: 0, lateOlder: 0, status: 'active', overdue: 0, dueDay: 5,
    });
  }

  let compareWith = profile;
  let paidToClose = 0;
  const card = closeOldest && oldestCard(profile);
  if (card) {
    p = closeCard(p, card.id).closed;
    paidToClose = Math.max(0, card.balance || 0);
    if (paidToClose) compareWith = closeCard(profile, card.id).keptOpen;
  }

  p = ageProfile(p, months);
  return { ...computeScore(p), range: pointRange(compareWith, p), before: computeScore(compareWith), paidToClose };
}
