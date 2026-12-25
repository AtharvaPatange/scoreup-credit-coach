import React, { useState } from 'react';
import { BUREAUS } from '../engine/realScore.js';
import { signed, spanText } from '../utils/format.js';

const pad = (n) => String(n).padStart(2, '0');
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
export const shortDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

export const gapText = (gap) =>
  gap === 0 ? 'Our estimate was exactly the same.' : `Our estimate was ${Math.abs(gap)} point${Math.abs(gap) === 1 ? '' : 's'} too ${gap > 0 ? 'low' : 'high'}.`;

export default function RealScore({ real, score, isSample, saveRealScore, removeRealScore, busy, go }) {
  const [form, setForm] = useState({ bureau: 'cibil', score: '', asOn: today() });
  const { latest, rows } = real;
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    if (await saveRealScore({ ...form, score: Number(form.score) })) setForm({ ...form, score: '' });
  };

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>My real score</h1>
          <p className="muted">Enter the score a bureau gave you. We compare it with our estimate and show you how close we were.</p>
        </div>
      </header>

      {isSample && (
        <p className="note">
          This profile belongs to a made-up person, so use this page to try the feature. To track yourself, use a profile with your own cards and loans.
        </p>
      )}

      <section className="card">
        <h2>Add a real score</h2>
        <p className="muted">Update <button className="link inline" onClick={() => go('profile')}>your credit profile</button> from the same report first, so both numbers describe the same moment. Each bureau gives you one free report a year.</p>
        <form className="real-form" onSubmit={submit}>
          <label className="field">
            <span className="field-label">Bureau</span>
            <select value={form.bureau} onChange={set('bureau')}>
              {Object.entries(BUREAUS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">Score (300 to 900)</span>
            <input type="number" inputMode="numeric" required min="300" max="900" step="1" value={form.score} onChange={set('score')} />
          </label>
          <label className="field">
            <span className="field-label">Date on the report</span>
            <input type="date" required min="2000-01-01" max={today()} value={form.asOn} onChange={set('asOn')} />
          </label>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save score'}</button>
        </form>
      </section>

      {latest && (
        <section className="grid two">
          <div className="card">
            <h2>How close was our estimate?</h2>
            <div className="pair">
              <div><span className="muted small">{BUREAUS[latest.bureau]}, {shortDate(latest.asOn)}</span><b>{latest.score}</b></div>
              <div><span className="muted small">Our estimate at the time</span><b>{latest.estimate ?? '—'}</b></div>
            </div>
            {latest.gap == null
              ? <p>We had no estimate for this score. Update your profile, then save the score again.</p>
              : <p><b>{gapText(latest.gap)}</b> The bureau’s formula is private, so a gap is normal.</p>}
            {real.averageGap != null && rows.length > 1 && <p className="muted small">Average gap across your scores: {real.averageGap} points.</p>}
          </div>

          <div className="card">
            <h2>Where your real score may go</h2>
            {real.likelyNow == null ? <p className="muted">Save a score with an estimate to see this.</p> : (
              <>
                <div className="pair">
                  <div><span className="muted small">Likely now</span><b>{real.likelyNow}</b></div>
                  <div><span className="muted small">With your plan, in 6 months</span><b className="accent">{real.likelyWithPlan ? spanText(real.likelyWithPlan) : '—'}</b></div>
                </div>
                <p className="muted small">
                  We start at your real {latest.score} and move it the way our estimate moves ({latest.estimate} when you saved it, {score} now). The closer you are to 900, the smaller the gain. This is a guide, not a promise.
                </p>
              </>
            )}
          </div>
        </section>
      )}

      {latest && (
        <section className="card">
          <h2>Did we get the direction right?</h2>
          <p>
            {real.checked === 0
              ? 'Add another score from the same bureau later. We will check whether it moved the way our estimate did.'
              : <><b>Matched {real.matched} of {real.checked}.</b> A match means your real score and our estimate moved the same way. Moves of 5 points or less count as no change.</>}
          </p>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Date</th><th>Bureau</th><th>Real</th><th>Estimate</th><th>Gap</th><th>Real moved</th><th>Estimate moved</th><th>Same way?</th><th><span className="sr-only">Remove</span></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{shortDate(r.asOn)}</td>
                    <td>{BUREAUS[r.bureau]}</td>
                    <td><b>{r.score}</b></td>
                    <td>{r.estimate ?? '—'}</td>
                    <td>{r.gap == null ? '—' : signed(r.gap)}</td>
                    <td>{r.realMove == null ? '—' : signed(r.realMove)}</td>
                    <td>{r.estimateMove == null ? '—' : signed(r.estimateMove)}</td>
                    <td>{r.sameDirection == null ? '—' : r.sameDirection ? <span className="up">Yes</span> : <span className="down">No</span>}</td>
                    <td><button className="icon-btn" disabled={busy} aria-label={`Remove the ${BUREAUS[r.bureau]} score from ${shortDate(r.asOn)}`} onClick={() => removeRealScore(r.id)}>✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
