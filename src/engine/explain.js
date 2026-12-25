// Explains why a score moved between two saved profiles.
//
// The score is a sum of points from 5 factors, so the change in the score is
// the sum of the changes in those factors. That means every point can be traced.
import { FACTORS, computeScore, fmtAge } from './scoring.js';

export function explainChange(before, after) {
  const a = computeScore(before);
  const b = computeScore(after);
  if (a.score == null || b.score == null) {
    return { from: a.score, to: b.score, total: null, factors: [], headline: b.score == null ? 'There is not enough history for a score yet.' : `Your first score appeared: ${b.score}.` };
  }

  const total = b.score - a.score;
  const exact = FACTORS.map((_, i) => b.factors[i].points - a.factors[i].points);
  const points = roundToTotal(exact, total);
  const factors = FACTORS.map((f, i) => ({ key: f.key, label: f.label, points: points[i], reason: REASONS[f.key](a.metrics, b.metrics) }))
    .sort((x, y) => Math.abs(y.points) - Math.abs(x.points));

  return { from: a.score, to: b.score, total, factors, headline: headline(total, factors, b.metrics) };
}

/** Round each number to a whole point while keeping their sum equal to `total` (largest remainder method). */
export function roundToTotal(values, total) {
  const clean = values.map((v) => Math.round(v * 1e6) / 1e6);
  const out = clean.map(Math.floor);
  const left = total - out.reduce((s, v) => s + v, 0);
  const order = clean.map((v, i) => [v - Math.floor(v), i]).sort((x, y) => y[0] - x[0]);
  for (let k = 0; k < left; k++) out[order[k % order.length][1]] += 1;
  return out;
}

const pct = (x) => `${Math.round(x * 100)}%`;
const n = (x) => (Number.isInteger(x) ? x : x.toFixed(1));

const REASONS = {
  payment(a, b) {
    const parts = [];
    if (b.late12 > a.late12) parts.push(`${n(b.late12 - a.late12)} new late payment${b.late12 - a.late12 === 1 ? '' : 's'}`);
    if (b.late12 < a.late12) parts.push(`fewer late payments in the last 12 months (${n(a.late12)} → ${n(b.late12)})`);
    if (b.overdue > a.overdue) parts.push('an account became overdue');
    if (b.overdue < a.overdue) parts.push('an overdue amount was cleared');
    if (b.settled + b.writtenOff > a.settled + a.writtenOff) parts.push('an account was marked settled or written off');
    if (b.settled + b.writtenOff < a.settled + a.writtenOff) parts.push('a settled or written-off account was fixed');
    if (parts.length) return sentence(parts.join(', '));
    return b.historyMonths > a.historyMonths ? 'No new late payments, and your track record got longer' : 'No change in payment behaviour';
  },
  utilization(a, b) {
    if (a.utilization == null && b.utilization == null) return 'No active credit card';
    if (a.utilization == null) return `You now have an active card, ${pct(b.utilization)} used`;
    if (b.utilization == null) return 'You no longer have an active card';
    const from = pct(a.utilization);
    const to = pct(b.utilization);
    if (from !== to) return `Card usage went from ${from} to ${to} of your limits`;
    if (pct(a.maxCardUtil) !== pct(b.maxCardUtil)) return `Your most-used card went from ${pct(a.maxCardUtil)} to ${pct(b.maxCardUtil)}`;
    return `Card usage stayed at ${to}`;
  },
  age(a, b) {
    if (Math.round(b.avgAge) < Math.round(a.avgAge)) return `Average account age fell from ${fmtAge(a.avgAge)} to ${fmtAge(b.avgAge)}, usually because of a new account`;
    if (Math.round(b.avgAge) > Math.round(a.avgAge)) return `Your accounts are older now (average ${fmtAge(b.avgAge)})`;
    return 'Account ages are about the same';
  },
  mix(a, b) {
    if (a.hasCard !== b.hasCard) return b.hasCard ? 'You added a card' : 'You no longer have a card in good standing';
    if (a.hasSecuredLoan !== b.hasSecuredLoan) return b.hasSecuredLoan ? 'You added a secured loan' : 'You no longer have a secured loan in good standing';
    if (a.activeUnsecuredLoans !== b.activeUnsecuredLoans) return `Unsecured loans running: ${a.activeUnsecuredLoans} → ${b.activeUnsecuredLoans}`;
    return 'Same types of credit';
  },
  inquiries(a, b) {
    if (a.inquiries6m === b.inquiries6m) return 'Same number of recent applications';
    return `Hard enquiries went from ${n(a.inquiries6m)} to ${n(b.inquiries6m)}`;
  },
};

function headline(total, factors, metrics) {
  if (total === 0) return factors.some((f) => f.points !== 0) ? 'Gains and losses cancelled out, so your score stayed the same.' : 'Nothing that affects your score changed.';
  const main = factors.find((f) => Math.sign(f.points) === Math.sign(total));
  const size = Math.abs(total);
  const text = `Your score ${total > 0 ? 'rose' : 'fell'} ${size} point${size === 1 ? '' : 's'}, mostly because of ${main.label.toLowerCase()}.`;
  const payment = factors.find((f) => f.key === 'payment');
  // The confusing case: "I paid everything on time, so why did it fall?"
  return total < 0 && payment.points >= 0 && metrics.overdue === 0 ? `${text} Your payments did not cause this.` : text;
}

const sentence = (s) => s.charAt(0).toUpperCase() + s.slice(1);
