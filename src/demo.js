// Demo mode: the same actions as the server, but kept in this browser only.
import { computeScore } from './engine/scoring.js';
import { fetchSampleReport, nextSampleReport } from './engine/sandbox.js';

const KEY = 'scoreup-demo-v2';
export const EMPTY_PLAN = { deselected: [], selectedExtra: [], done: [] };

const snapshot = (id, profile, reason) => ({ id, score: computeScore(profile).score, profile, reason, createdAt: new Date().toISOString() });

export function startDemo(sample) {
  const profile = fetchSampleReport(sample);
  return { mode: 'demo', sample, user: null, consent: null, profile, plan: EMPTY_PLAN, history: [snapshot(1, profile, 'Sample report imported')] };
}

export function demoSave(data, profile, reason = 'You updated your profile') {
  return { ...data, profile, history: [snapshot(data.history[0].id + 1, profile, reason), ...data.history].slice(0, 24) };
}

export function demoRefresh(data) {
  const next = nextSampleReport(data.profile, data.history.length);
  return demoSave(data, next.profile, next.reason);
}

export function demoSaveRealScore(data, entry) {
  const others = (data.realScores ?? []).filter((s) => !(s.bureau === entry.bureau && s.asOn === entry.asOn));
  return { ...data, realScores: [...others, { ...entry, id: Date.now(), estimate: computeScore(data.profile).score }] };
}

export function loadDemo() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    return data?.history?.length ? data : null;
  } catch {
    return null;
  }
}

export function storeDemo(data) {
  try {
    if (data) localStorage.setItem(KEY, JSON.stringify(data));
    else localStorage.removeItem(KEY);
  } catch {
    // Private browsing can block storage. The demo still works until the tab closes.
  }
}
