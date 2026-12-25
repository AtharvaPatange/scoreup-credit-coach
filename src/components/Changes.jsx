import React, { useState } from 'react';
import { explainChange } from '../engine/explain.js';
import { signed } from '../utils/format.js';

const when = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export default function Changes({ history, canRefresh, refreshReport, busy }) {
  const [selected, setSelected] = useState(null);
  const index = Math.max(0, history.findIndex((h) => h.id === selected));
  const now = history[index];
  const before = history[index + 1];
  const change = before && explainChange(before.profile, now.profile);
  const biggest = change ? Math.max(1, ...change.factors.map((f) => Math.abs(f.points))) : 1;

  return (
    <div className="page">
      <header className="page-head split">
        <div>
          <h1>What changed</h1>
          <p className="muted">Every time your report or profile changes, we compare it with the one before and show where each point went.</p>
        </div>
        {canRefresh && (
          <button className="btn primary" disabled={busy} onClick={async () => { if (await refreshReport()) setSelected(null); }}>
            {busy ? 'Fetching…' : 'Fetch next sample report'}
          </button>
        )}
      </header>

      {!change ? (
        <section className="card">
          <h2>Nothing to compare yet</h2>
          <p className="muted">{canRefresh ? 'Fetch the next sample report to see how the score moves and why.' : 'Update your credit profile and save it. The difference will be explained here.'}</p>
        </section>
      ) : (
        <section className="card">
          <div className="goal-row">
            <div className="goal-num">{change.from ?? 'NH'}</div>
            <div className="goal-arrow" aria-label="to">→</div>
            <div className="goal-num">{change.to ?? 'NH'}</div>
            {change.total != null && <div className={`pill ${change.total > 0 ? 'green' : change.total < 0 ? 'red' : ''}`}>{signed(change.total)} pts</div>}
          </div>
          <p className="change-headline">{change.headline}</p>
          {change.factors.length > 0 && (
            <div className="change-list">
              {change.factors.map((f) => (
                <div key={f.key} className="change-row">
                  <div>
                    <b>{f.label}</b>
                    <div className="muted small">{f.reason}</div>
                  </div>
                  <div className="change-bar" aria-hidden="true">
                    <span className={f.points < 0 ? 'neg' : 'pos'} style={{ width: `${(Math.abs(f.points) / biggest) * 50}%` }} />
                  </div>
                  <div className={`change-points ${f.points > 0 ? 'up' : f.points < 0 ? 'down' : 'muted'}`}>{f.points === 0 ? '0' : signed(f.points)}</div>
                </div>
              ))}
              <div className="change-row total">
                <b>Total</b>
                <span />
                <div className="change-points">{signed(change.total)}</div>
              </div>
            </div>
          )}
        </section>
      )}

      <section className="card">
        <h2>History</h2>
        <ul className="history">
          {history.map((h, i) => {
            const prev = history[i + 1];
            const diff = prev?.score != null && h.score != null ? h.score - prev.score : null;
            return (
              <li key={h.id}>
                <button className={i === index ? 'active' : ''} aria-pressed={i === index} onClick={() => setSelected(h.id)}>
                  <span className="history-score">{h.score ?? 'NH'}</span>
                  <span className="history-main">{h.reason}<span className="muted small">{when(h.createdAt)}</span></span>
                  {diff != null && diff !== 0 && <span className={diff > 0 ? 'up' : 'down'}>{signed(diff)}</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
