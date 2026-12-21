import React from 'react';
import { ACCOUNT_TYPES, STATUSES, isRevolving } from '../engine/scoring.js';
import { PERSONAS, blankAccount } from '../data/personas.js';

export default function ProfileEditor({ profile, setProfile, personaKey, choosePersona }) {
  const update = (patch) => setProfile({ ...profile, ...patch });
  const updateAcct = (id, patch) =>
    update({ accounts: profile.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
  const remove = (id) => update({ accounts: profile.accounts.filter((a) => a.id !== id) });
  const add = () => update({ accounts: [...profile.accounts, blankAccount(profile.accounts.length)] });

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>My credit profile</h1>
          <p className="muted">
            Pick a demo user or enter your own accounts from your credit report. Everything stays in your browser.
          </p>
        </div>
      </header>

      <section className="personas">
        {PERSONAS.map((p) => (
          <button key={p.key} className={`card persona ${personaKey === p.key ? 'active' : ''}`} onClick={() => choosePersona(p.key)}>
            <div className="persona-name">{p.name}</div>
            <div className="persona-tag">{p.tagline}</div>
            <div className="muted small">{p.about}</div>
          </button>
        ))}
        <button className={`card persona ${personaKey === 'custom' ? 'active' : ''}`} onClick={() => choosePersona('custom')}>
          <div className="persona-name">Start blank</div>
          <div className="persona-tag">Enter my own report</div>
          <div className="muted small">Add each card and loan from your CIBIL / Experian report.</div>
        </button>
      </section>

      <section className="card">
        <h2>About you</h2>
        <div className="form-grid">
          <Field label="Monthly income (₹)" hint="Not part of the score — used to size suggestions">
            <input type="number" min="0" value={profile.monthlyIncome || 0} onChange={(e) => update({ monthlyIncome: +e.target.value })} />
          </Field>
          <Field label="Hard enquiries in last 6 months" hint="Each loan / card application you made">
            <input type="number" min="0" max="20" value={profile.inquiries6m || 0} onChange={(e) => update({ inquiries6m: +e.target.value })} />
          </Field>
          <Field label="Autopay on all EMIs & cards?">
            <select value={profile.habits?.autopay ? 'yes' : 'no'} onChange={(e) => update({ habits: { ...(profile.habits || {}), autopay: e.target.value === 'yes' } })}>
              <option value="no">No</option>
              <option value="yes">Yes</option>
            </select>
          </Field>
        </div>
      </section>

      <section>
        <div className="section-head">
          <h2>Accounts ({profile.accounts.length})</h2>
          <button className="btn primary" onClick={add}>+ Add account</button>
        </div>
        {profile.accounts.length === 0 && (
          <div className="card muted">No accounts yet — that is a “no history” (NH) profile. Add one, or see the plan for building credit from scratch.</div>
        )}
        <div className="accounts">
          {profile.accounts.map((a) => {
            const revolving = isRevolving(a);
            return (
              <div key={a.id} className="card account">
                <div className="account-head">
                  <input className="account-name" value={a.lender} onChange={(e) => updateAcct(a.id, { lender: e.target.value })} />
                  <button className="icon-btn" onClick={() => remove(a.id)} title="Remove account">✕</button>
                </div>
                <div className="form-grid compact">
                  <Field label="Type">
                    <select value={a.type} onChange={(e) => updateAcct(a.id, { type: e.target.value })}>
                      {Object.entries(ACCOUNT_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </select>
                  </Field>
                  <Field label="Status">
                    <select value={a.status} onChange={(e) => updateAcct(a.id, { status: e.target.value })}>
                      {Object.entries(STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </Field>
                  <Num label={revolving ? 'Credit limit (₹)' : 'Loan amount (₹)'} v={a.limit} on={(v) => updateAcct(a.id, { limit: v })} />
                  <Num label="Outstanding (₹)" v={a.balance} on={(v) => updateAcct(a.id, { balance: v })} />
                  <Num label="Interest rate (% p.a.)" v={a.apr} on={(v) => updateAcct(a.id, { apr: v })} />
                  <Num label="Account age (months)" v={a.ageMonths} on={(v) => updateAcct(a.id, { ageMonths: v })} />
                  <Num label="Late payments (last 12 mo)" v={a.late12m} on={(v) => updateAcct(a.id, { late12m: v })} />
                  <Num label="Late payments (older)" v={a.lateOlder} on={(v) => updateAcct(a.id, { lateOlder: v })} />
                  <Num label="Overdue now (₹)" v={a.overdue} on={(v) => updateAcct(a.id, { overdue: v })} />
                  <Num label="Due day of month" v={a.dueDay} min={1} max={31} on={(v) => updateAcct(a.id, { dueDay: v })} />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

function Field({ label, hint, children }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="muted tiny">{hint}</span>}
    </label>
  );
}

function Num({ label, v, on, min = 0, max }) {
  return (
    <Field label={label}>
      <input type="number" min={min} max={max} value={v ?? 0} onChange={(e) => on(Math.max(min, +e.target.value || 0))} />
    </Field>
  );
}
