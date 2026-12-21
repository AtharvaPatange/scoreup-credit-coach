// ScoreUp scoring model v1
// A transparent, explainable approximation of how Indian credit bureaus
// (CIBIL, Experian, Equifax, CRIF High Mark) weigh credit behaviour.
// Real bureau formulas are proprietary, so this model is for coaching and
// simulation, not a replacement for an actual bureau report.

export const SCORE_MIN = 300;
export const SCORE_MAX = 900;

export const ACCOUNT_TYPES = {
  credit_card: { label: 'Credit card', revolving: true, secured: false },
  secured_card: { label: 'Secured card (FD-backed)', revolving: true, secured: true },
  personal_loan: { label: 'Personal loan', revolving: false, secured: false },
  consumer_loan: { label: 'Consumer durable / BNPL', revolving: false, secured: false },
  education_loan: { label: 'Education loan', revolving: false, secured: false },
  home_loan: { label: 'Home loan', revolving: false, secured: true },
  auto_loan: { label: 'Car / two-wheeler loan', revolving: false, secured: true },
  gold_loan: { label: 'Gold loan', revolving: false, secured: true },
};

export const STATUSES = {
  active: 'Active',
  closed: 'Closed (paid in full)',
  settled: 'Settled',
  written_off: 'Written off',
};

export const FACTORS = [
  { key: 'payment', label: 'Payment history', weight: 0.35, blurb: 'Do you pay every EMI and card bill on time?' },
  { key: 'utilization', label: 'Credit utilization', weight: 0.3, blurb: 'How much of your card limits you are using.' },
  { key: 'age', label: 'Credit age', weight: 0.15, blurb: 'How long you have had credit.' },
  { key: 'mix', label: 'Credit mix', weight: 0.1, blurb: 'A healthy blend of cards and secured loans.' },
  { key: 'inquiries', label: 'New credit enquiries', weight: 0.1, blurb: 'How often you have applied for credit recently.' },
];

export const BANDS = [
  { min: 750, label: 'Excellent', color: '#12a150', note: 'Best rates and fastest approvals.' },
  { min: 700, label: 'Very good', color: '#57b846', note: 'Approved by most lenders.' },
  { min: 650, label: 'Good', color: '#e0b400', note: 'Approvals likely, rates may be higher.' },
  { min: 550, label: 'Fair', color: '#f08a24', note: 'Limited options, high interest.' },
  { min: 300, label: 'Poor', color: '#e5484d', note: 'Most applications get rejected.' },
];

export const clamp = (v, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, v));
const sum = (arr, fn) => arr.reduce((s, x) => s + fn(x), 0);

// Linear interpolation over [x, y] points.
function interpolate(points, x) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x0, y0] = points[i - 1];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return points[points.length - 1][1];
}

export function bandFor(score) {
  if (score == null) return { label: 'No score yet', color: '#8b8fa3', note: 'No credit history (NH) — let us build one.' };
  return BANDS.find((b) => score >= b.min);
}

export function ratingFor(value) {
  if (value >= 85) return 'Excellent';
  if (value >= 70) return 'Good';
  if (value >= 50) return 'Fair';
  return 'Needs work';
}

export const isRevolving = (a) => ACCOUNT_TYPES[a.type]?.revolving;
export const isActiveCard = (a) => isRevolving(a) && a.status === 'active' && (a.limit || 0) > 0;

// ---------- Factor calculators (each returns a 0–100 value) ----------

export function paymentFactor(profile) {
  const accts = profile.accounts;
  const late12 = sum(accts, (a) => a.late12m || 0);
  const lateOld = sum(accts, (a) => a.lateOlder || 0);
  const settled = accts.filter((a) => a.status === 'settled').length;
  const writtenOff = accts.filter((a) => a.status === 'written_off').length;
  const overdue = accts.filter((a) => (a.overdue || 0) > 0).length;
  const historyMonths = sum(accts, (a) => Math.min(a.ageMonths || 0, 84));

  // Each negative event adds "penalty"; the curve flattens so that a fix
  // still counts even on a badly damaged report.
  const penalty = late12 * 18 + lateOld * 5 + settled * 22 + writtenOff * 35 + overdue * 12;
  let value = 100 * Math.exp(-penalty / 80);
  // A short track record is less convincing, even if it is clean.
  value *= 0.75 + 0.25 * Math.min(1, historyMonths / 36);

  const issues = [];
  if (late12 > 0) issues.push(`${fmtCount(late12)} late payment${late12 >= 1.5 ? 's' : ''} in the last 12 months`);
  if (lateOld > 0) issues.push(`${fmtCount(lateOld)} older late payment${lateOld >= 1.5 ? 's' : ''}`);
  if (overdue) issues.push(`${overdue} account${overdue > 1 ? 's' : ''} currently overdue`);
  if (settled) issues.push(`${settled} settled account${settled > 1 ? 's' : ''}`);
  if (writtenOff) issues.push(`${writtenOff} written-off account${writtenOff > 1 ? 's' : ''}`);

  return {
    value,
    detail: issues.length ? issues.join(', ') : 'Clean record — every payment on time.',
    metrics: { late12, lateOld, settled, writtenOff, overdue, historyMonths },
  };
}

const UTIL_CURVE = [
  [0, 92], // 0% is good but shows no recent usage
  [0.01, 100],
  [0.1, 100],
  [0.3, 85],
  [0.5, 60],
  [0.75, 35],
  [1, 15],
  [1.2, 5],
];

export function utilizationFactor(profile) {
  const cards = profile.accounts.filter(isActiveCard);
  if (!cards.length) {
    return {
      value: 55,
      detail: 'No active credit card, so lenders cannot see how you handle revolving credit.',
      metrics: { utilization: null, maxCardUtil: null, totalLimit: 0, totalBalance: 0 },
    };
  }
  const totalLimit = sum(cards, (c) => c.limit);
  const totalBalance = sum(cards, (c) => Math.max(0, c.balance || 0));
  const utilization = totalBalance / totalLimit;
  const maxCardUtil = Math.max(...cards.map((c) => Math.max(0, c.balance || 0) / c.limit));
  const value = 0.75 * interpolate(UTIL_CURVE, utilization) + 0.25 * interpolate(UTIL_CURVE, maxCardUtil);
  return {
    value,
    detail: `Using ${pct(utilization)} of ₹${inr(totalLimit)} total limit` + (maxCardUtil > 0.5 ? ` (one card at ${pct(maxCardUtil)})` : ''),
    metrics: { utilization, maxCardUtil, totalLimit, totalBalance },
  };
}

export function ageFactor(profile) {
  const accts = profile.accounts;
  const avgAge = sum(accts, (a) => a.ageMonths || 0) / accts.length;
  const oldest = Math.max(...accts.map((a) => a.ageMonths || 0));
  const value = clamp(15 + 55 * Math.min(1, avgAge / 84) + 30 * Math.min(1, oldest / 120));
  return {
    value,
    detail: `Oldest account ${fmtAge(oldest)}, average ${fmtAge(avgAge)}`,
    metrics: { avgAge, oldest },
  };
}

export function mixFactor(profile) {
  const open = profile.accounts.filter((a) => a.status === 'active' || a.status === 'closed');
  const hasCard = open.some(isRevolving);
  const hasSecuredLoan = open.some((a) => !isRevolving(a) && ACCOUNT_TYPES[a.type]?.secured);
  const hasInstallment = open.some((a) => !isRevolving(a));
  const activeUnsecuredLoans = profile.accounts.filter(
    (a) => a.status === 'active' && !isRevolving(a) && !ACCOUNT_TYPES[a.type]?.secured,
  ).length;

  let value = 30 + (hasCard ? 30 : 0) + (hasSecuredLoan ? 25 : 0) + (hasInstallment ? 15 : 0);
  if (activeUnsecuredLoans >= 3) value -= 15;
  value = clamp(value);

  const parts = [];
  parts.push(hasCard ? 'has a card' : 'no card');
  parts.push(hasSecuredLoan ? 'has a secured loan' : 'no secured loan');
  if (activeUnsecuredLoans >= 3) parts.push(`${activeUnsecuredLoans} unsecured loans running`);
  return { value, detail: cap(parts.join(', ')), metrics: { hasCard, hasSecuredLoan, activeUnsecuredLoans } };
}

const INQUIRY_CURVE = [
  [0, 100],
  [1, 90],
  [2, 75],
  [3, 58],
  [4, 42],
  [5, 30],
  [8, 15],
];

export function inquiryFactor(profile) {
  const n = Math.max(0, profile.inquiries6m || 0);
  return {
    value: interpolate(INQUIRY_CURVE, n),
    detail: n < 0.5 ? 'No recent applications.' : `${fmtCount(n)} hard enquir${n >= 1.5 ? 'ies' : 'y'} in the last 6 months`,
    metrics: { inquiries6m: n },
  };
}

const CALCULATORS = {
  payment: paymentFactor,
  utilization: utilizationFactor,
  age: ageFactor,
  mix: mixFactor,
  inquiries: inquiryFactor,
};

/**
 * Compute an estimated score with a full, explainable breakdown.
 * Returns score = null when there is no credit history at all.
 */
export const MIN_HISTORY_MONTHS = 6;

export function computeScore(profile) {
  const oldest = Math.max(0, ...(profile?.accounts || []).map((a) => a.ageMonths || 0));
  if (!profile?.accounts?.length || oldest < MIN_HISTORY_MONTHS) {
    // Bureaus return "NH" / "-1" until there is roughly 6 months of history.
    return {
      score: null,
      factors: [],
      metrics: { thinFile: true, monthsToScore: Math.max(0, MIN_HISTORY_MONTHS - oldest), hasAccounts: !!profile?.accounts?.length },
    };
  }
  let metrics = { thinFile: false };
  const factors = FACTORS.map((f) => {
    const r = CALCULATORS[f.key](profile);
    metrics = { ...metrics, ...r.metrics };
    return {
      ...f,
      value: r.value,
      rating: ratingFor(r.value),
      detail: r.detail,
      points: r.value * f.weight * ((SCORE_MAX - SCORE_MIN) / 100), // points earned
      maxPoints: 100 * f.weight * ((SCORE_MAX - SCORE_MIN) / 100),
    };
  });
  const weighted = sum(factors, (f) => f.value * f.weight);
  const score = Math.round(SCORE_MIN + (SCORE_MAX - SCORE_MIN) * (weighted / 100));
  return { score, factors, metrics };
}

// ---------- small formatting helpers used in details ----------
function pct(x) {
  return `${Math.round(x * 100)}%`;
}
function inr(n) {
  return Math.round(n).toLocaleString('en-IN');
}
function fmtCount(n) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
function cap(s) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
export function fmtAge(months) {
  const m = Math.round(months);
  if (m < 12) return `${m} mo`;
  const y = Math.floor(m / 12);
  const r = m % 12;
  return r ? `${y} yr ${r} mo` : `${y} yr`;
}
