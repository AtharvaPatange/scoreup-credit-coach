import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, api } from './api.js';
import { EMPTY_PLAN, demoRefresh, demoSave, demoSaveRealScore, loadDemo, startDemo, storeDemo } from './demo.js';
import { computeScore } from './engine/scoring.js';
import { buildActions, summarizePlan } from './engine/planner.js';
import { projectTimeline } from './engine/projection.js';
import { compareRealScores } from './engine/realScore.js';
import { PERSONAS } from './data/personas.js';
import Account from './components/Account.jsx';
import ActionPlan from './components/ActionPlan.jsx';
import Changes from './components/Changes.jsx';
import Dashboard from './components/Dashboard.jsx';
import Learn from './components/Learn.jsx';
import Onboarding from './components/Onboarding.jsx';
import ProfileEditor from './components/ProfileEditor.jsx';
import RealScore from './components/RealScore.jsx';
import Simulator from './components/Simulator.jsx';
import Toolkit from './components/Toolkit.jsx';
import Welcome from './components/Welcome.jsx';

const TABS = [
  { key: 'dashboard', label: 'Dashboard', icon: '◎' },
  { key: 'changes', label: 'What changed', icon: '↕' },
  { key: 'real', label: 'My real score', icon: '≈' },
  { key: 'plan', label: 'Action plan', icon: '✓' },
  { key: 'simulator', label: 'What-if simulator', icon: '⇅' },
  { key: 'profile', label: 'My credit profile', icon: '☰' },
  { key: 'toolkit', label: 'Toolkit', icon: '⚒' },
  { key: 'learn', label: 'Learn the basics', icon: '?' },
  { key: 'account', label: 'Account and data', icon: '⚙', userOnly: true },
];
const tabFromUrl = () => TABS.find((t) => t.key === window.location.hash.slice(1))?.key || 'dashboard';
const BLANK_PROFILE = { monthlyIncome: 50000, inquiries6m: 0, habits: {}, accounts: [] };

export default function App() {
  const [data, setData] = useState(loadDemo); // everything about the current person, or null when signed out
  const [checking, setChecking] = useState(!data);
  const [tab, setTab] = useState(tabFromUrl);
  const [draft, setDraft] = useState(null); // unsaved profile edits
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);

  // On first load, ask the server whether this browser is already logged in.
  useEffect(() => {
    if (data) return;
    api.me().then((d) => d.user && setData({ mode: 'user', ...d })).catch(() => {}).finally(() => setChecking(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (data?.mode === 'demo') storeDemo(data);
  }, [data]);

  useEffect(() => {
    const onHash = () => setTab(tabFromUrl());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(null), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  const go = useCallback((key) => {
    window.location.hash = key;
    window.scrollTo(0, 0);
  }, []);

  const signOutLocally = () => {
    storeDemo(null);
    setDraft(null);
    setData(null);
    window.history.replaceState(null, '', window.location.pathname);
    setTab('dashboard');
  };

  /** Runs a server action with a busy state, and shows the error if it fails. Returns true on success. */
  const run = async (fn) => {
    if (busy) return false;
    setBusy(true);
    try {
      await fn();
      return true;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) signOutLocally();
      setNotice({ kind: 'error', text: err instanceof ApiError ? err.message : 'Something went wrong. Please try again.' });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const openDemo = (sample) => {
    setDraft(null);
    setData(startDemo(sample));
  };
  const onSignedIn = (d) => {
    storeDemo(null);
    setNotice(null);
    setData({ mode: 'user', ...d });
  };

  if (checking) return <div className="loading" role="status">Loading…</div>;
  const toast = notice && <div className={`toast ${notice.kind}`} role="status">{notice.text}</div>;
  if (!data) return <>{toast}<Welcome openDemo={openDemo} onSignedIn={onSignedIn} /></>;

  const isDemo = data.mode === 'demo';
  const addSnapshot = (snapshot) => setData((d) => ({ ...d, profile: snapshot.profile, history: [snapshot, ...d.history].slice(0, 24) }));

  const saveProfile = (profile) =>
    run(async () => {
      if (isDemo) setData((d) => demoSave(d, profile));
      else addSnapshot((await api.saveProfile(profile)).snapshot);
      setDraft(null);
      setNotice({ kind: 'ok', text: 'Saved. Your score and plan are updated.' });
    });
  const refreshReport = () =>
    run(async () => {
      if (isDemo) setData(demoRefresh);
      else addSnapshot((await api.refreshReport()).snapshot);
      setDraft(null);
    });
  const saveRealScore = (entry) =>
    run(async () => {
      if (isDemo) setData((d) => demoSaveRealScore(d, entry));
      else {
        const { realScores } = await api.saveRealScore(entry);
        setData((d) => ({ ...d, realScores }));
      }
      setNotice({ kind: 'ok', text: 'Real score saved.' });
    });
  const removeRealScore = (id) =>
    run(async () => {
      if (isDemo) setData((d) => ({ ...d, realScores: d.realScores.filter((s) => s.id !== id) }));
      else {
        const { realScores } = await api.removeRealScore(id);
        setData((d) => ({ ...d, realScores }));
      }
    });
  const importReport = (sample) =>
    run(async () => {
      const d = await api.importReport(sample);
      setDraft(null);
      setData({ mode: 'user', ...d });
    });
  const removeReport = () =>
    run(async () => {
      const d = await api.removeReport();
      setDraft(null);
      setData({ mode: 'user', ...d });
      go('dashboard');
    });
  const savePlan = async (plan) => {
    const old = data.plan;
    setData((d) => ({ ...d, plan })); // show it at once, undo if the server refuses
    if (isDemo) return;
    try {
      await api.savePlan(plan);
    } catch (err) {
      setData((d) => (d ? { ...d, plan: old } : d));
      setNotice({ kind: 'error', text: err.message });
    }
  };
  const logout = async () => {
    if (isDemo || (await run(() => api.logout()))) signOutLocally();
  };
  const deleteAccount = async (password) => {
    if (await run(() => api.deleteAccount(password))) {
      signOutLocally();
      setNotice({ kind: 'ok', text: 'Your account and all its data were deleted.' });
    }
  };

  const persona = isDemo ? PERSONAS.find((p) => p.key === data.sample) : null;
  const name = persona?.name || data.user?.name;

  return (
    <div className="app">
      {toast}
      <aside className="sidebar">
        <div className="brand">
          <div className="logo" aria-hidden="true">S↑</div>
          <div>
            <div className="brand-name">ScoreUp</div>
            <div className="brand-sub">Credit score coach</div>
          </div>
        </div>
        <nav aria-label="Main">
          {TABS.filter((t) => !(t.userOnly && isDemo)).map((t) => (
            <button key={t.key} className={`nav-btn ${tab === t.key ? 'active' : ''}`} aria-current={tab === t.key ? 'page' : undefined} onClick={() => go(t.key)}>
              <span className="nav-icon" aria-hidden="true">{t.icon}</span>
              {t.label}
              {t.key === 'profile' && draft && <span className="dot" title="Unsaved changes" />}
            </button>
          ))}
        </nav>
        <div className="persona-switch">
          {isDemo ? (
            <>
              <label htmlFor="persona">Demo user</label>
              <select id="persona" value={data.sample} onChange={(e) => openDemo(e.target.value)}>
                {PERSONAS.map((p) => <option key={p.key} value={p.key}>{p.name}: {p.tagline}</option>)}
              </select>
              <button className="side-btn" onClick={logout}>Exit demo and sign up</button>
            </>
          ) : (
            <>
              <span className="small">Signed in as {data.user.name}</span>
              <button className="side-btn" onClick={logout} disabled={busy}>Log out</button>
            </>
          )}
        </div>
        <p className="disclaimer">An estimate to help you plan. Not an official CIBIL or other bureau score.</p>
      </aside>

      <main className="main">
        {tab === 'learn' ? <Learn />
          : tab === 'account' && !isDemo ? <Account data={data} busy={busy} removeReport={removeReport} deleteAccount={deleteAccount} />
          : !data.profile ? <Onboarding name={name} busy={busy} importReport={importReport} startBlank={() => { setData((d) => ({ ...d, profile: BLANK_PROFILE })); setDraft(BLANK_PROFILE); go('profile'); }} />
          : <CreditPages key={data.sample || data.user?.email} {...{ tab, data, draft, setDraft, saveProfile, refreshReport, savePlan, saveRealScore, removeRealScore, busy, persona, name, go, isDemo }} />}
      </main>
    </div>
  );
}

/** Works out the score, plan and projection from the saved profile, then shows the chosen page. */
function CreditPages({ tab, data, draft, setDraft, saveProfile, refreshReport, savePlan, saveRealScore, removeRealScore, busy, persona, name, go, isDemo }) {
  const { profile, history } = data;
  const plan = data.plan || EMPTY_PLAN;
  const result = useMemo(() => computeScore(profile), [profile]);
  const actions = useMemo(() => buildActions(profile), [profile]);

  // The default plan is every step except "stretch" goals. The user can switch any step on or off.
  const inPlan = (a) => (a.stretch ? plan.selectedExtra.includes(a.id) : !plan.deselected.includes(a.id));
  const { planActions, timeline, summary } = useMemo(() => {
    const chosen = actions.filter((a) => (a.stretch ? plan.selectedExtra.includes(a.id) : !plan.deselected.includes(a.id)));
    return { planActions: chosen, timeline: projectTimeline(profile, chosen, 12), summary: summarizePlan(profile, chosen) };
  }, [profile, actions, plan.deselected, plan.selectedExtra]);

  const flip = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const togglePlan = (a) => {
    const key = a.stretch ? 'selectedExtra' : 'deselected';
    savePlan({ ...plan, [key]: flip(plan[key], a.id) });
  };
  const toggleDone = (id) => savePlan({ ...plan, done: flip(plan.done, id) });
  const canRefresh = isDemo || Boolean(data.consent);
  const real = useMemo(() => compareRealScores(data.realScores ?? [], result.score, summary.in6Range), [data.realScores, result.score, summary]);

  const shared = { profile, result, actions, planActions, inPlan, togglePlan, done: plan.done, toggleDone, timeline, summary, persona, name, history, go, real };
  switch (tab) {
    case 'changes': return <Changes {...shared} canRefresh={canRefresh} refreshReport={refreshReport} busy={busy} />;
    case 'real': return <RealScore {...shared} score={result.score} isSample={canRefresh} saveRealScore={saveRealScore} removeRealScore={removeRealScore} busy={busy} />;
    case 'plan': return <ActionPlan {...shared} />;
    case 'simulator': return <Simulator key={history[0]?.id} {...shared} />;
    case 'profile': return <ProfileEditor saved={profile} draft={draft} setDraft={setDraft} save={saveProfile} busy={busy} isDemo={isDemo} />;
    case 'toolkit': return <Toolkit key={history[0]?.id} {...shared} />;
    default: return <Dashboard {...shared} />;
  }
}
