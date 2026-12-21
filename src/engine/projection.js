// Time model: how a credit profile evolves month by month.
//
// Baseline assumption = "current habits continue":
//   - late payments keep happening at the same rate (the 12-month window stays full)
//   - the user keeps applying for credit at the same rate
//   - balances stay where they are
// Actions change habits (autopay, pause applications) or the profile itself
// (pay down balances, clear overdue amounts, fix settled accounts).

import { computeScore } from './scoring.js';

export const clone = (x) => structuredClone(x);

export function ageProfile(profile, months) {
  if (months <= 0) return profile;
  const p = clone(profile);
  const habits = p.habits || {};
  for (const a of p.accounts) {
    a.ageMonths = (a.ageMonths || 0) + months;
    const late = a.late12m || 0;
    const keepsMissing = a.status === 'active' && !habits.autopay;
    if (keepsMissing) {
      // Rolling 12-month window stays full; the history behind it keeps growing.
      a.lateOlder = (a.lateOlder || 0) + (late * months) / 12;
    } else {
      // No new misses: recent late payments slide out of the 12-month window.
      const remaining = late * Math.max(0, (12 - months) / 12);
      a.lateOlder = (a.lateOlder || 0) + (late - remaining);
      a.late12m = remaining;
    }
  }
  if (habits.pauseApplications) {
    p.inquiries6m = (p.inquiries6m || 0) * Math.max(0, (6 - months) / 6);
  }
  return p;
}

/** Apply a list of actions (in order) whose lag has passed by `month`. */
export function applyActions(profile, actions, month = Infinity) {
  return actions.filter((a) => (a.lag ?? 1) <= month).reduce((p, a) => a.apply(clone(p)), clone(profile));
}

export function scoreAt(profile, actions, month) {
  return computeScore(ageProfile(applyActions(profile, actions, month), month)).score;
}

/** Month-by-month projection: baseline (do nothing) vs with the plan. */
export function projectTimeline(profile, actions, months = 12) {
  const points = [];
  for (let m = 0; m <= months; m++) {
    points.push({ month: m, baseline: scoreAt(profile, [], m), plan: scoreAt(profile, actions, m) });
  }
  return points;
}

/** Points an action is worth at the given horizon versus doing nothing. */
export function actionImpact(profile, action, horizon = 6) {
  const base = scoreAt(profile, [], horizon);
  const withIt = scoreAt(profile, [action], horizon);
  if (withIt == null) return null;
  if (base == null) return withIt - 300; // building a score from nothing
  return withIt - base;
}
