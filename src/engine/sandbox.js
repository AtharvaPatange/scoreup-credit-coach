// Sandbox bureau: stands in for a real credit bureau, using made-up people.
// It has the two calls a real partner gives you: fetch a report, and fetch it again later.
import { PERSONAS } from '../data/personas.js';
import { isActiveCard } from './scoring.js';

export const SAMPLES = PERSONAS.map((p) => p.key);

export const fetchSampleReport = (key) => structuredClone(PERSONAS.find((p) => p.key === key).profile);

/** The next report for a profile. Odd months go badly, even months go well, so both cases can be shown. */
export function nextSampleReport(profile, reportNumber) {
  const p = structuredClone(profile);
  if (!p.accounts.length) {
    p.habits = { ...p.habits, autopay: true };
    p.accounts.push({ id: 'first-card', type: 'secured_card', lender: 'FD-backed card', limit: 25000, balance: 2000, apr: 36, ageMonths: 6, late12m: 0, lateOlder: 0, status: 'active', overdue: 0, dueDay: 5 });
    return { profile: p, reason: 'Sample report, 6 months later' };
  }

  for (const a of p.accounts) a.ageMonths += 1;
  const cards = p.accounts.filter(isActiveCard);
  if (reportNumber % 2 === 1) {
    // Paid everything on time, but spent more on the biggest card and applied for a new loan.
    const biggest = [...cards].sort((a, b) => b.limit - a.limit)[0];
    if (biggest) biggest.balance = Math.max(biggest.balance, Math.round(Math.min(biggest.limit * 0.98, biggest.balance + biggest.limit * 0.22)));
    p.inquiries6m = Math.min(8, p.inquiries6m + 1);
  } else {
    for (const c of cards) c.balance = Math.round(c.balance * 0.6);
    p.inquiries6m = Math.max(0, p.inquiries6m - 2);
  }
  return { profile: p, reason: 'Sample report, next month' };
}
