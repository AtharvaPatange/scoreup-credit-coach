import React, { useState } from 'react';
import { TrendChart } from './Charts.jsx';
import { MONTHLY_SHARE, monthlyBudget } from '../engine/projection.js';
import { inr, rangeText, spanText } from '../utils/format.js';

const CAT_CLASS = {
  'Quick win': 'cat-quick',
  Fix: 'cat-fix',
  Habit: 'cat-habit',
  Protect: 'cat-protect',
  'Long-term': 'cat-long',
  'Big step': 'cat-long',
  'Start here': 'cat-start',
};

const shareText = (share) => (share < 0.01 ? 'under 1%' : `${Math.round(share * 100)}%`);

const timing = (a) =>
  a.lag === 0 ? 'Starts today, builds over months' : a.monthsToPay > 1 ? `Builds over about ${a.monthsToPay} months` : a.lag === 1 ? 'Shows after next statement (~30 days)' : `Shows in ~${a.lag} months`;

export default function ActionPlan({ actions, inPlan, togglePlan, done, toggleDone, timeline, summary, planActions, profile }) {
  const [open, setOpen] = useState(actions[0]?.id);
  const doneCount = planActions.filter((a) => done.includes(a.id)).length;
  const progress = planActions.length ? doneCount / planActions.length : 0;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Your action plan</h1>
          <p className="muted">
            Steps are ranked by points gained for the effort. Points are a range, because bureaus keep their real weights private.
            Switch steps on or off to see how your projection changes.
          </p>
        </div>
      </header>

      <section className="card">
        <div className="milestones">
          <Milestone label="Today" value={summary.now} now={summary.now} />
          <Milestone label="In 3 months" value={summary.in3} range={summary.in3Range} now={summary.now} />
          <Milestone label="In 6 months" value={summary.in6} range={summary.in6Range} now={summary.now} highlight />
          <Milestone label="In 12 months" value={summary.in12} range={summary.in12Range} now={summary.now} />
        </div>
        <TrendChart data={timeline} />
        {planActions.some((a) => a.incomeShare != null) && (
          <p className="muted small">
            This assumes you put {inr(monthlyBudget(profile))} a month ({MONTHLY_SHARE * 100}% of your income) towards the payments in this plan. You can change your income in “My credit profile”.
          </p>
        )}
        <div className="progress-row">
          <div className="progress">
            <div className="progress-fill" style={{ width: `${progress * 100}%` }} />
          </div>
          <span className="small muted">
            {doneCount} of {planActions.length} steps done
          </span>
        </div>
      </section>

      <section className="actions">
        {actions.map((a) => {
          const included = inPlan(a);
          const isDone = done.includes(a.id);
          return (
            <article key={a.id} className={`card action ${included ? '' : 'excluded'} ${isDone ? 'done' : ''}`}>
              <div className="action-head" onClick={() => setOpen(open === a.id ? null : a.id)}>
                <label className="switch" onClick={(e) => e.stopPropagation()} title="Include in my plan">
                  <input type="checkbox" aria-label={`Include in my plan: ${a.title}`} checked={included} onChange={() => togglePlan(a)} />
                  <span />
                </label>
                <div className="action-main">
                  <div className="action-tags">
                    <span className={`cat ${CAT_CLASS[a.category] || ''}`}>{a.category}</span>
                    {a.stretch && <span className="cat cat-stretch">Stretch goal</span>}
                    <span className="muted small">{a.effortLabel}{a.incomeShare != null && ` (${shareText(a.incomeShare)} of a month’s income)`}</span>
                    <span className="muted small">· {timing(a)}</span>
                  </div>
                  <h3><button className="plain" aria-expanded={open === a.id} onClick={(e) => { e.stopPropagation(); setOpen(open === a.id ? null : a.id); }}>{a.title}</button></h3>
                </div>
                <div className="action-impact">
                  {a.impact > 0 && <div className="impact">{rangeText(a.impactRange)}</div>}
                  {a.impact > 0 && <div className="muted tiny">pts in 6 mo</div>}
                  {a.firstScore != null && <div className="impact">~{a.firstScore}</div>}
                  {a.firstScore != null && <div className="muted tiny">first score</div>}
                  {!a.impact && a.protects > 0 && <div className="impact protect">~{a.protects}</div>}
                  {!a.impact && a.protects > 0 && <div className="muted tiny">pts protected</div>}
                </div>
              </div>
              {open === a.id && (
                <div className="action-body">
                  <p>{a.why}</p>
                  {a.protects > 0 && a.impact > 0 && (
                    <p className="muted small">It also protects about {a.protects} points against future slip-ups.</p>
                  )}
                  <ol>
                    {a.steps.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ol>
                  <button className={`btn ${isDone ? 'ghost' : 'primary'}`} onClick={() => toggleDone(a.id)}>
                    {isDone ? '✓ Done — undo' : 'Mark as done'}
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}

function Milestone({ label, value, range, now, highlight }) {
  return (
    <div className={`milestone ${highlight ? 'hl' : ''}`}>
      <div className="muted small">{label}</div>
      <div className="milestone-value">{range ? spanText(range) : value == null ? 'NH' : now == null ? `~${value}` : value}</div>
    </div>
  );
}
