// Planner: turns a credit profile into a ranked, personalised action plan.
// Every action carries an `apply` function, so its impact is simulated with
// the same scoring model rather than guessed.

import { computeScore, isActiveCard, ACCOUNT_TYPES } from './scoring.js';
import { actionImpact, clone, monthlyBudget, profileAt, scoreAt, takeFrom } from './projection.js';
import { pointRange, scoreRange } from './range.js';
import { optimizePayments, applyPayments } from './optimizer.js';
import { closeCard } from './simulate.js';

const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
const EFFORT = { 1: 'Low effort', 2: 'Medium effort', 3: 'High effort' };

/**
 * How hard a payment is depends on the person: compare it with one month's income.
 * Up to 10% is low, up to 50% is medium, more is high. The limits are our own choice.
 * Without an income we use the usual effort for that step.
 */
export function paymentEffort(amount, monthlyIncome, usual) {
  if (!(monthlyIncome > 0)) return { effort: usual };
  const share = amount / monthlyIncome;
  // Paid at the monthly budget. A small remainder does not count as another month.
  const monthsToPay = Math.max(1, Math.ceil(amount / monthlyBudget({ monthlyIncome }) - 0.1));
  return { effort: share <= 0.1 ? 1 : share <= 0.5 ? 2 : 3, incomeShare: share, monthsToPay };
}

export function buildActions(profile) {
  const { metrics } = computeScore(profile);
  const in6Without = profileAt(profile, [], 6);
  const actions = [];
  const cards = profile.accounts.filter(isActiveCard);
  const util = metrics.utilization;

  // 1. Bring utilization under 30%, then under 10%.
  if (util != null && util > 0.3) {
    const amount = Math.ceil(metrics.totalBalance - 0.3 * metrics.totalLimit);
    actions.push(payDownAction(profile, 'paydown-30', 0.3, amount, 'Bring card usage under 30%', 2));
  }
  if (util != null && util > 0.1) {
    const amount = Math.ceil(metrics.totalBalance - 0.1 * metrics.totalLimit);
    const title = util > 0.3 ? 'Go further: card usage under 10%' : 'Bring card usage under 10%';
    actions.push({ ...payDownAction(profile, 'paydown-10', 0.1, amount, title, util > 0.3 ? 3 : 2), stretch: util > 0.3 });
  }

  // 2. Overdue amounts.
  for (const a of profile.accounts.filter((x) => (x.overdue || 0) > 0)) {
    actions.push({
      id: `overdue-${a.id}`,
      category: 'Fix',
      title: `Clear the ${inr(a.overdue)} overdue on ${a.lender}`,
      why: 'An overdue amount is reported every month until it is paid, and lenders read it as active stress.',
      steps: [
        `Pay ${inr(a.overdue)} to ${a.lender} first — before any other extra payment.`,
        'Ask the lender to confirm the account is "current" and that they will report it to the bureaus.',
        'Keep the payment receipt; check your next bureau report shows 0 overdue.',
      ],
      ...paymentEffort(a.overdue, profile.monthlyIncome, 2),
      lag: 1,
      payFirst: true,
      apply: (p, purse) => updateAccount(p, a.id, { overdue: a.overdue - takeFrom(purse, a.overdue) }),
    });
  }

  // 3. Settled / written-off accounts.
  for (const a of profile.accounts.filter((x) => x.status === 'settled' || x.status === 'written_off')) {
    const word = a.status === 'settled' ? 'settled' : 'written-off';
    actions.push({
      id: `fix-${a.id}`,
      category: 'Fix',
      title: `Turn the ${word} ${a.lender} account into "Closed"`,
      why: `A "${word}" status tells lenders you did not repay in full. It stays on your report for up to 7 years unless corrected.`,
      steps: [
        `Call ${a.lender} and ask for the remaining amount to convert the status to "Closed".`,
        'Pay it, and collect a No Objection Certificate (NOC) in writing.',
        'Ask them to update the bureaus. If it is not updated in 30–45 days, raise a dispute (Toolkit tab).',
      ],
      effort: 3,
      lag: 2,
      apply: (p) => updateAccount(p, a.id, { status: 'closed', overdue: 0 }),
    });
  }

  // 4. Autopay — stops new late payments.
  const late12 = profile.accounts.reduce((s, a) => s + (a.late12m || 0), 0);
  const hasActive = profile.accounts.some((a) => a.status === 'active');
  if (hasActive && !profile.habits?.autopay) {
    actions.push({
      id: 'autopay',
      category: late12 > 0 ? 'Habit' : 'Protect',
      title: 'Turn on autopay for every EMI and card bill',
      why:
        late12 > 0
          ? 'Payment history is the biggest factor. Your recent late payments only fade once new ones stop.'
          : 'You have a clean record — autopay keeps it that way. A single missed payment is the fastest way to lose points.',
      steps: [
        'Set up UPI Autopay or e-NACH (NACH mandate) for each EMI.',
        'For cards, set autopay to at least the "minimum due" — ideally "total due".',
        'Add due-date reminders 3 days before each date (Toolkit tab can export them to your calendar).',
      ],
      effort: 1,
      lag: 0,
      apply: (p) => ({ ...p, habits: { ...(p.habits || {}), autopay: true } }),
      protects: late12 === 0 ? missedPaymentCost(profile) : undefined,
    });
  }

  // 5. Pause new applications.
  if ((profile.inquiries6m || 0) >= 2) {
    actions.push({
      id: 'pause-apps',
      category: 'Habit',
      title: 'Pause new loan & card applications for 6 months',
      why: `You have ${profile.inquiries6m} hard enquiries in 6 months. Many applications in a short time look like credit hunger.`,
      steps: [
        'Do not apply for new cards, loans or BNPL until enquiries fall out of the 6-month window.',
        'Use "pre-approved" or eligibility checks that use a soft pull instead.',
        'Checking your own score never hurts it — that is a soft enquiry.',
      ],
      effort: 1,
      lag: 0,
      apply: (p) => ({ ...p, habits: { ...(p.habits || {}), pauseApplications: true } }),
    });
  }

  // 6. Credit limit increase on the best card.
  const goodCard = cards
    .filter((c) => (c.late12m || 0) === 0 && (c.ageMonths || 0) >= 12)
    .sort((a, b) => b.ageMonths - a.ageMonths)[0];
  if (goodCard && util != null && util > 0.1) {
    const newLimit = Math.round((goodCard.limit * 1.5) / 1000) * 1000;
    actions.push({
      id: 'limit-up',
      category: 'Quick win',
      title: `Ask ${goodCard.lender} for a higher limit (${inr(goodCard.limit)} → ${inr(newLimit)})`,
      why: 'A higher limit with the same spending lowers your utilization instantly — without paying anything.',
      steps: [
        `Request a limit increase in the ${goodCard.lender} app — banks often offer one after 12 months of clean usage.`,
        'Ask whether it needs a hard enquiry. If it does, skip it while you are pausing applications.',
        'Do not treat the new limit as extra spending money.',
      ],
      effort: 1,
      lag: 1,
      apply: (p) => updateAccount(p, goodCard.id, { limit: newLimit }),
    });
  }

  // 7. No credit card → start with a secured card.
  if (!cards.length) {
    actions.push({
      id: 'secured-card',
      category: profile.accounts.length ? 'Long-term' : 'Start here',
      title: 'Open an FD-backed secured credit card',
      why: profile.accounts.length
        ? 'You have no active card, so lenders cannot see how you handle revolving credit.'
        : 'With no credit history, banks cannot score you. A card backed by a fixed deposit is approved almost always and builds history from month one.',
      steps: [
        'Open a fixed deposit (₹10,000–₹25,000) with a bank that offers a card against it.',
        'Use it for one small recurring bill (phone, OTT) — keep usage under 10% of the limit.',
        'Pay the full bill every month on autopay. Your first score usually appears in about 6 months.',
      ],
      effort: 2,
      lag: 1,
      apply: (p) => ({
        ...p,
        inquiries6m: (p.inquiries6m || 0) + 1,
        habits: { ...(p.habits || {}), autopay: true },
        accounts: [
          ...p.accounts,
          {
            id: 'new-secured',
            type: 'secured_card',
            lender: 'FD-backed card',
            limit: 25000,
            balance: 1500,
            apr: 36,
            ageMonths: 0,
            late12m: 0,
            lateOlder: 0,
            status: 'active',
            overdue: 0,
            dueDay: 5,
          },
        ],
      }),
    });
  }

  // 8. Protect the oldest card.
  const oldestCard = [...cards].sort((a, b) => b.ageMonths - a.ageMonths)[0];
  if (oldestCard && cards.length >= 1) {
    const { keptOpen, closed } = closeCard(profile, oldestCard.id);
    const cost = (computeScore(keptOpen).score || 0) - (computeScore(closed).score || 0);
    if (cost > 0) {
      actions.push({
        id: 'keep-oldest',
        category: 'Protect',
        title: `Keep your oldest card (${oldestCard.lender}) open`,
        why: 'Closing it removes its limit, so the same spending pushes your utilization up.',
        steps: [
          'Even if you stop using it, keep it open — use it for one small bill every few months so it stays active.',
          'If it has an annual fee, ask the bank to convert it to a lifetime-free variant instead of closing it.',
        ],
        effort: 1,
        lag: 0,
        apply: (p) => p,
        protects: cost,
      });
    }
  }

  // Score every action with the simulator and rank it.
  const scored = actions
    .map((a) => {
      // With no score today, "+N points" is meaningless — report the first score instead.
      const firstScore = scoreAt(profile, [], 6) == null ? scoreAt(profile, [a], 6) : null;
      const impact = firstScore != null ? 0 : actionImpact(profile, a, 6);
      // `impact` ranks the steps. People see `impactRange`, because the real weights are private.
      const impactRange = pointRange(in6Without, profileAt(profile, [a], 6));
      return { ...a, impact: impact == null ? 0 : Math.max(0, Math.round(impact)), impactRange, firstScore, effortLabel: EFFORT[a.effort] };
    });

  // A stretch goal includes the step before it, so it is ranked by the extra points it adds.
  const firstStep = scored.find((a) => a.id === 'paydown-30')?.impact ?? 0;
  const rank = (a) => priority(a, a.stretch ? a.impact - firstStep : a.impact);
  return scored.sort((a, b) => rank(b) - rank(a));
}

// Points per unit of effort, with protective actions kept visible.
function priority(a, points) {
  return points / a.effort + (a.protects ? 5 : 0) + (a.category === 'Start here' ? 1000 : 0);
}

function payDownAction(profile, id, target, amount, title, effort) {
  const plan = optimizePayments(profile, amount);
  const allocations = plan.allocations.filter((x) => x.pay > 0);
  const size = paymentEffort(amount, profile.monthlyIncome, effort);
  return {
    id,
    category: size.effort === 3 ? 'Big step' : 'Quick win',
    title,
    amount,
    why: 'Utilization is reported every month, so paying it down is the fastest score boost — usually visible after your next statement.',
    steps: [
      `Pay ${inr(amount)} across your cards. Best split (by score gain, then interest rate): ` +
        allocations.map((x) => `${x.lender} ${inr(x.pay)}`).join(', ') +
        '.',
      'Pay before the statement date, not just the due date — the statement balance is what gets reported.',
      ...(size.monthsToPay > 1
        ? [`At ${inr(monthlyBudget(profile))} a month (20% of your income) this takes about ${size.monthsToPay} months.` + (size.monthsToPay > 6 ? ' The points shown count only what you can pay in 6 months.' : '')]
        : []),
      `Bonus: this saves about ${inr(plan.interestSavedMonthly)} a month in interest.`,
    ],
    ...size,
    lag: 1,
    // Recomputed on the profile it is applied to, so it combines safely with
    // other actions (e.g. a limit increase or the other pay-down target).
    apply: (p, purse) => {
      const m = computeScore(p).metrics;
      const need = Math.ceil((m.totalBalance || 0) - target * (m.totalLimit || 0));
      const pay = need > 0 ? takeFrom(purse, need) : 0;
      return pay > 0 ? applyPayments(p, optimizePayments(p, pay).allocations) : p;
    },
  };
}

function updateAccount(profile, id, patch) {
  return { ...profile, accounts: profile.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)) };
}

// How many points one fresh missed payment would cost today.
function missedPaymentCost(profile) {
  const target = profile.accounts.find((a) => a.status === 'active');
  if (!target) return 0;
  const missed = updateAccount(profile, target.id, { late12m: (target.late12m || 0) + 1 });
  return (computeScore(profile).score || 0) - (computeScore(missed).score || 0);
}

export function summarizePlan(profile, actions) {
  const now = computeScore(profile).score;
  const in3 = scoreAt(profile, actions, 3);
  const in6 = scoreAt(profile, actions, 6);
  const in12 = scoreAt(profile, actions, 12);
  const base6 = scoreAt(profile, [], 6);
  const range = (month) => scoreRange(now, pointRange(profile, profileAt(profile, actions, month)));
  return { now, in3, in6, in12, base6, in3Range: range(3), in6Range: range(6), in12Range: range(12) };
}

export { ACCOUNT_TYPES, clone };
