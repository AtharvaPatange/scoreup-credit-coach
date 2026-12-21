import React, { useEffect, useMemo, useState } from 'react';
import { computeScore } from './engine/scoring.js';
import { buildActions, summarizePlan } from './engine/planner.js';
import { projectTimeline } from './engine/projection.js';
import { PERSONAS } from './data/personas.js';
import Dashboard from './components/Dashboard.jsx';
import ActionPlan from './components/ActionPlan.jsx';
import Simulator from './components/Simulator.jsx';
import ProfileEditor from './components/ProfileEditor.jsx';
import Toolkit from './components/Toolkit.jsx';
import Pitch from './components/Pitch.jsx';

const TABS = [
  { key: 'dashboard', label: 'Dashboard', icon: '◎' },
  { key: 'plan', label: 'Action plan', icon: '✓' },
  { key: 'simulator', label: 'What-if simulator', icon: '⇅' },
  { key: 'profile', label: 'My credit profile', icon: '☰' },
  { key: 'toolkit', label: 'Toolkit', icon: '⚒' },
  { key: 'pitch', label: 'How it works', icon: '★' },
];

const STORAGE_KEY = 'scoreup-state-v1';

function loadState() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || null;
  } catch {
    return null;
  }
}

export default function App() {
  const saved = useMemo(loadState, []);
  const [tab, setTab] = useState(saved?.tab || 'dashboard');
  const [personaKey, setPersonaKey] = useState(saved?.personaKey || 'riya');
  const [profile, setProfile] = useState(saved?.profile || structuredClone(PERSONAS[0].profile));
  const [deselected, setDeselected] = useState(saved?.deselected || []);
  const [selectedExtra, setSelectedExtra] = useState(saved?.selectedExtra || []);
  const [done, setDone] = useState(saved?.done || []);

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ tab, personaKey, profile, deselected, selectedExtra, done }),
    );
  }, [tab, personaKey, profile, deselected, selectedExtra, done]);

  const result = useMemo(() => computeScore(profile), [profile]);
  const actions = useMemo(() => buildActions(profile), [profile]);

  // Default plan = every action except "stretch" goals; the user can toggle any.
  const inPlan = (a) => (a.stretch ? selectedExtra.includes(a.id) : !deselected.includes(a.id));
  const planActions = actions.filter(inPlan);
  const timeline = useMemo(() => projectTimeline(profile, planActions, 12), [profile, planActions.map((a) => a.id).join()]);
  const summary = useMemo(() => summarizePlan(profile, planActions), [profile, planActions.map((a) => a.id).join()]);

  const togglePlan = (a) => {
    if (a.stretch) setSelectedExtra((s) => (s.includes(a.id) ? s.filter((x) => x !== a.id) : [...s, a.id]));
    else setDeselected((s) => (s.includes(a.id) ? s.filter((x) => x !== a.id) : [...s, a.id]));
  };
  const toggleDone = (id) => setDone((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const choosePersona = (key) => {
    const p = PERSONAS.find((x) => x.key === key);
    setPersonaKey(key);
    setProfile(structuredClone(p ? p.profile : { monthlyIncome: 50000, inquiries6m: 0, habits: {}, accounts: [] }));
    setDeselected([]);
    setSelectedExtra([]);
    setDone([]);
  };

  const persona = PERSONAS.find((p) => p.key === personaKey);
  const ctx = {
    profile,
    setProfile,
    result,
    actions,
    planActions,
    inPlan,
    togglePlan,
    done,
    toggleDone,
    timeline,
    summary,
    persona,
    personaKey,
    choosePersona,
    go: setTab,
  };

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="logo">S↑</div>
          <div>
            <div className="brand-name">ScoreUp</div>
            <div className="brand-sub">Credit score coach</div>
          </div>
        </div>
        <nav>
          {TABS.map((t) => (
            <button key={t.key} className={`nav-btn ${tab === t.key ? 'active' : ''}`} onClick={() => setTab(t.key)}>
              <span className="nav-icon">{t.icon}</span>
              {t.label}
            </button>
          ))}
        </nav>
        <div className="persona-switch">
          <label htmlFor="persona">Demo user</label>
          <select id="persona" value={personaKey} onChange={(e) => choosePersona(e.target.value)}>
            {PERSONAS.map((p) => (
              <option key={p.key} value={p.key}>
                {p.name} — {p.tagline}
              </option>
            ))}
            <option value="custom">My own profile (blank)</option>
          </select>
        </div>
        <p className="disclaimer">
          Estimates from a transparent model of how bureaus weigh credit behaviour. Not an official CIBIL / bureau score.
        </p>
      </aside>

      <main className="main">
        {tab === 'dashboard' && <Dashboard {...ctx} />}
        {tab === 'plan' && <ActionPlan {...ctx} />}
        {tab === 'simulator' && <Simulator key={personaKey} {...ctx} />}
        {tab === 'profile' && <ProfileEditor {...ctx} />}
        {tab === 'toolkit' && <Toolkit key={personaKey} {...ctx} />}
        {tab === 'pitch' && <Pitch {...ctx} />}
      </main>
    </div>
  );
}
