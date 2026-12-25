import React from 'react';
import { ACCOUNT_TYPES, STATUSES, computeScore, isRevolving } from '../engine/scoring.js';
import { blankAccount } from '../data/personas.js';

// Edits go into a draft. Nothing changes in the rest of the app until the user saves.
export default function ProfileEditor({ saved, draft, setDraft, save, busy, isDemo }) {
  const profile = draft || saved;
  const update = (patch) => setDraft({ ...profile, ...patch });
  const updateAcct = (id, patch) =>
    update({ accounts: profile.accounts.map((a) => (a.id === id ? { ...a, ...patch } : a)) });
  const remove = (id) => update({ accounts: profile.accounts.filter((a) => a.id !== id) });
  const add = () => update({ accounts: [...profile.accounts, blankAccount(profile.accounts.length)] });
  const now = computeScore(saved).score ?? 'NH';
  const next = computeScore(profile).score ?? 'NH';

  return (
    <form className="page" onSubmit={(e) => { e.preventDefault(); save(profile); }}>
      <header className="page-head">
        <div>
          <h1>My credit profile</h1>
          <p className="muted">
            {isDemo ? 'Change anything to see what happens. Demo data stays in this browser.' : 'Copy these from your credit report. Never enter your PAN, card or account numbers.'}
          </p>
        </div>
      </header>

      <section className="card">
        <h2>About you</h2>
        <div className="form-grid">
          <Field label="Monthly income (₹)" hint="Not part of the score. Used to judge effort and spread payments">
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
          <button className="btn primary" type="button" onClick={add}>+ Add account</button>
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
                  <input className="account-name" aria-label="Account name" required maxLength="80" value={a.lender} onChange={(e) => updateAcct(a.id, { lender: e.target.value })} />
                  <button type="button" className="icon-btn" onClick={() => remove(a.id)} aria-label={`Remove ${a.lender}`}>✕</button>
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
      {draft && (
        <div className="save-bar">
          <span>{now === next ? <>Score stays at <b>{now}</b></> : <>Score: <b>{now}</b> → <b>{next}</b></>}</span>
          <button type="button" className="btn" disabled={busy} onClick={() => setDraft(null)}>Discard</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button>
        </div>
      )}
    </form>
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
