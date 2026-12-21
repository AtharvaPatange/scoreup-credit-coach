import React, { useMemo, useState } from 'react';
import { computeScore, isActiveCard } from '../engine/scoring.js';
import { ageProfile } from '../engine/projection.js';
import { optimizePayments, applyPayments } from '../engine/optimizer.js';
import { ScoreGauge } from './Charts.jsx';
import { inr, pct, signed } from '../utils/format.js';

export default function Simulator({ profile, result }) {
  const cards = profile.accounts.filter(isActiveCard);
  const totalBalance = cards.reduce((s, c) => s + c.balance, 0);
  const oldestCard = [...cards].sort((a, b) => b.ageMonths - a.ageMonths)[0];

  const [pay, setPay] = useState(0);
  const [missed, setMissed] = useState(0);
  const [apps, setApps] = useState(0);
  const [closeOldest, setCloseOldest] = useState(false);
  const [newLoan, setNewLoan] = useState(false);
  const [months, setMonths] = useState(0);
  const [autopay, setAutopay] = useState(!!profile.habits?.autopay);

  const sim = useMemo(() => {
    let p = structuredClone(profile);
    p.habits = { ...(p.habits || {}), autopay };
    if (pay > 0) p = applyPayments(p, optimizePayments(p, pay).allocations);
    if (missed > 0) {
      const target = p.accounts.find((a) => a.status === 'active');
      if (target) target.late12m = (target.late12m || 0) + missed;
    }
    p.inquiries6m = (p.inquiries6m || 0) + apps + (newLoan ? 1 : 0);
    if (closeOldest && oldestCard) {
      p.accounts = p.accounts.map((a) => (a.id === oldestCard.id ? { ...a, status: 'closed', balance: 0 } : a));
    }
    if (newLoan) {
      p.accounts.push({
        id: 'sim-loan', type: 'personal_loan', lender: 'New personal loan', limit: 200000, balance: 200000,
        apr: 16, ageMonths: 0, late12m: 0, lateOlder: 0, status: 'active', overdue: 0, dueDay: 5,
      });
    }
    p = ageProfile(p, months);
    return computeScore(p);
  }, [profile, pay, missed, apps, closeOldest, newLoan, months, autopay, oldestCard]);

  const delta = sim.score != null && result.score != null ? sim.score - result.score : null;
  const reset = () => {
    setPay(0); setMissed(0); setApps(0); setCloseOldest(false); setNewLoan(false); setMonths(0);
    setAutopay(!!profile.habits?.autopay);
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>What-if simulator</h1>
          <p className="muted">Try a decision before you make it. Every change runs through the same scoring model.</p>
        </div>
      </header>

      <section className="grid sim-grid">
        <div className="card">
          <div className="section-head">
            <h2>Decisions</h2>
            <button className="link" onClick={reset}>Reset</button>
          </div>

          <Control label="Pay down card balances" value={inr(pay)} hint={`Total card balance ${inr(totalBalance)}`}>
            <input type="range" min="0" max={Math.max(0, totalBalance)} step="1000" value={pay}
              disabled={!totalBalance} onChange={(e) => setPay(+e.target.value)} />
          </Control>
          <Control label="Miss a payment" value={`${missed} missed`}>
            <input type="range" min="0" max="3" step="1" value={missed} onChange={(e) => setMissed(+e.target.value)} />
          </Control>
          <Control label="Apply for new cards / loans" value={`${apps} application${apps === 1 ? '' : 's'}`}>
            <input type="range" min="0" max="5" step="1" value={apps} onChange={(e) => setApps(+e.target.value)} />
          </Control>
          <Control label="Fast-forward time" value={months === 0 ? 'Today' : `${months} months later`}
            hint="Accounts get older; late payments and enquiries fade if habits improve">
            <input type="range" min="0" max="24" step="1" value={months} onChange={(e) => setMonths(+e.target.value)} />
          </Control>

          <div className="toggles">
            <Toggle checked={autopay} onChange={setAutopay} label="Autopay on (no new missed payments)" />
            <Toggle checked={newLoan} onChange={setNewLoan} label="Take a ₹2,00,000 personal loan" />
            <Toggle checked={closeOldest} onChange={setCloseOldest} disabled={!oldestCard}
              label={oldestCard ? `Close my oldest card (${oldestCard.lender})` : 'Close my oldest card (no card)'} />
          </div>
        </div>

        <div className="card sim-result">
          <ScoreGauge score={sim.score} label="Simulated score" />
          <div className="sim-delta">
            {delta == null ? (
              <span className="muted">No score yet in this scenario</span>
            ) : (
              <span className={delta > 0 ? 'up' : delta < 0 ? 'down' : 'muted'}>
                {delta === 0 ? 'No change' : `${signed(delta)} points`} vs today ({result.score})
              </span>
            )}
          </div>
          <div className="factor-deltas">
            {sim.factors.map((f) => {
              const before = result.factors.find((x) => x.key === f.key);
              const d = before ? Math.round(f.points - before.points) : 0;
              return (
                <div key={f.key} className="fd-row">
                  <span>{f.label}</span>
                  <span className={d > 0 ? 'up' : d < 0 ? 'down' : 'muted'}>{d === 0 ? '—' : signed(d)}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <Optimizer profile={profile} />
    </div>
  );
}

function Optimizer({ profile }) {
  const cards = profile.accounts.filter(isActiveCard);
  const totalBalance = cards.reduce((s, c) => s + c.balance, 0);
  const suggested = Math.max(5000, Math.round((profile.monthlyIncome || 50000) * 0.2 / 1000) * 1000);
  const [budget, setBudget] = useState(Math.min(suggested, totalBalance || suggested));
  const res = useMemo(() => optimizePayments(profile, budget), [profile, budget]);

  if (!cards.length) return null;
  return (
    <section className="card">
      <div className="section-head">
        <div>
          <h2>Smart payment splitter</h2>
          <p className="muted small">
            “I have some money this month — which card should I pay?” The optimizer puts every ₹ where it raises your
            score the most, and breaks ties by interest rate.
          </p>
        </div>
      </div>
      <div className="budget-row">
        <label htmlFor="budget">Extra money available this month</label>
        <div className="input-prefix">
          <span>₹</span>
          <input id="budget" type="number" min="0" step="1000" value={budget} onChange={(e) => setBudget(Math.max(0, +e.target.value))} />
        </div>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Card</th><th>Interest</th><th>Balance</th><th>Pay</th><th>Usage before</th><th>Usage after</th>
            </tr>
          </thead>
          <tbody>
            {res.allocations.map((a) => (
              <tr key={a.id} className={a.pay > 0 ? 'hl-row' : ''}>
                <td>{a.lender}</td>
                <td>{a.apr}%</td>
                <td>{inr(a.before)}</td>
                <td><b>{inr(a.pay)}</b></td>
                <td>{pct(a.utilBefore)}</td>
                <td className={a.utilAfter <= 0.3 ? 'up' : ''}>{pct(a.utilAfter)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="opt-summary">
        <div><span className="muted small">Score after next statement</span><b>{res.scoreBefore} → {res.scoreAfter} <span className="up">({signed(res.scoreAfter - res.scoreBefore)})</span></b></div>
        <div><span className="muted small">Interest saved</span><b>{inr(res.interestSavedMonthly)}/month</b></div>
        {res.unused > 0 && <div><span className="muted small">Left over</span><b>{inr(res.unused)} (all cards cleared)</b></div>}
      </div>
    </section>
  );
}

function Control({ label, value, hint, children }) {
  return (
    <div className="control">
      <div className="control-top">
        <span>{label}</span>
        <b>{value}</b>
      </div>
      {children}
      {hint && <div className="muted tiny">{hint}</div>}
    </div>
  );
}

function Toggle({ checked, onChange, label, disabled }) {
  return (
    <label className={`toggle ${disabled ? 'disabled' : ''}`}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-ui" />
      {label}
    </label>
  );
}
