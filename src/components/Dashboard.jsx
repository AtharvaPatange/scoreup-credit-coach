import React from 'react';
import { bandFor, fmtAge } from '../engine/scoring.js';
import { Bar, ScoreGauge, TrendChart, ratingColor } from './Charts.jsx';
import { explainChange } from '../engine/explain.js';
import { BUREAUS } from '../engine/realScore.js';
import { gapText, shortDate } from './RealScore.jsx';
import { pct, rangeText, signed, spanText } from '../utils/format.js';

export default function Dashboard({ result, actions, summary, timeline, persona, name, history, profile, go, planActions, real }) {
  const { score, factors, metrics } = result;
  const band = bandFor(score);
  const target = summary.in6;
  const top = actions.filter((a) => a.impact > 0 || a.firstScore).slice(0, 3);
  const change = history.length > 1 ? explainChange(history[1].profile, history[0].profile) : null;
  const weakest = [...factors].sort((a, b) => b.maxPoints - b.points - (a.maxPoints - a.points))[0];

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Hi {name}</h1>
          <p className="muted">{persona?.about || (profile.accounts.length ? 'Here is where your credit stands.' : 'Add your accounts in “My credit profile” to see your estimate.')}</p>
        </div>
      </header>

      {change?.total != null && change.total !== 0 && (
        <button className={`card change-banner ${change.total < 0 ? 'neg' : 'pos'}`} onClick={() => go('changes')}>
          <b>{signed(change.total)}</b>
          <span>{change.headline}</span>
          <span className="link">See why</span>
        </button>
      )}

      <section className="grid hero-grid">
        <div className="card hero">
          <ScoreGauge score={score} />
          <p className="band-note">{band.note}</p>
          {real.latest ? (
            <div className="real-line">
              <span>Real {BUREAUS[real.latest.bureau]} score <b>{real.latest.score}</b> on {shortDate(real.latest.asOn)}.{real.latest.gap != null && ` ${gapText(real.latest.gap)}`}</span>
              <button className="link" onClick={() => go('real')}>See the comparison</button>
            </div>
          ) : score != null && (
            <button className="link" onClick={() => go('real')}>Know your real CIBIL score? Compare it</button>
          )}
          {score == null && (
            <p className="muted small center">
              {metrics.hasAccounts
                ? `Your score should appear in about ${metrics.monthsToScore} month(s) of history.`
                : 'Bureaus need ~6 months of history before they can score you.'}
            </p>
          )}
        </div>

        <div className="card hero-plan">
          <div className="eyebrow">Your 6-month goal</div>
          {target != null ? (
            <>
              <div className="goal-row">
                <div className="goal-num">{score ?? 'NH'}</div>
                <div className="goal-arrow">→</div>
                <div className="goal-num accent">{summary.in6Range ? spanText(summary.in6Range) : `~${target}`}</div>
              </div>
              <p className="muted">
                By following {planActions.length} step{planActions.length === 1 ? '' : 's'} in your plan. If nothing
                changes you would be at about <b>{summary.base6 ?? 'NH'}</b>. The line below shows the middle estimate.
              </p>
            </>
          ) : (
            <p className="muted">Add accounts to build a plan.</p>
          )}
          <TrendChart data={timeline} height={200} width={440} />
          <button className="btn primary" onClick={() => go('plan')}>
            Open my action plan →
          </button>
        </div>
      </section>

      {factors.length > 0 && (
        <section className="card">
          <div className="section-head">
            <h2>What is shaping your score</h2>
            {weakest && (
              <span className="muted small">
                Biggest drag: <b>{weakest.label}</b>
              </span>
            )}
          </div>
          <div className="factors">
            {factors.map((f) => (
              <div key={f.key} className="factor">
                <div className="factor-top">
                  <div>
                    <div className="factor-name">{f.label}</div>
                    <div className="muted small">{f.blurb}</div>
                  </div>
                  <div className="factor-right">
                    <span className="chip">{Math.round(f.weight * 100)}% weight</span>
                    <span className="rating" style={{ color: ratingColor(f.rating) }}>
                      {f.rating}
                    </span>
                  </div>
                </div>
                <Bar value={f.value} color={ratingColor(f.rating)} />
                <div className="factor-bottom">
                  <span className="small">{f.detail}</span>
                  <span className="small muted">
                    {Math.round(f.points)} / {Math.round(f.maxPoints)} pts
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="grid two">
        <div className="card">
          <div className="section-head">
            <h2>Your top moves</h2>
            <button className="link" onClick={() => go('plan')}>
              See all {actions.length}
            </button>
          </div>
          {top.length === 0 && <p className="muted">You are in great shape — keep paying on time.</p>}
          <ol className="top-moves">
            {top.map((a) => (
              <li key={a.id}>
                <div>
                  <div className="move-title">{a.title}</div>
                  <div className="muted small">
                    {a.category} · {a.effortLabel}
                  </div>
                </div>
                <div className="pill green">{a.impact > 0 ? rangeText(a.impactRange) : a.firstScore ? `First score ~${a.firstScore}` : 'Protect'}</div>
              </li>
            ))}
          </ol>
        </div>

        <div className="card">
          <h2>Snapshot</h2>
          <div className="stats">
            <Stat label="Card utilization" value={pct(metrics.utilization)} hint="Aim for under 30%" />
            <Stat label="Accounts" value={profile.accounts.length} hint={`${profile.accounts.filter((a) => a.status === 'active').length} active`} />
            <Stat label="Oldest account" value={metrics.oldest != null ? fmtAge(metrics.oldest) : '—'} hint="Older is better" />
            <Stat label="Enquiries (6 mo)" value={profile.inquiries6m || 0} hint="Fewer is better" />
            <Stat label="Late payments (12 mo)" value={metrics.late12 ?? 0} hint="Target: zero" />
            <Stat label="Autopay" value={profile.habits?.autopay ? 'On' : 'Off'} hint="Protects payment history" />
          </div>
        </div>
      </section>
    </div>
  );
}

function Stat({ label, value, hint }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-hint">{hint}</div>
    </div>
  );
}
