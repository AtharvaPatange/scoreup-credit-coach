import React, { useState } from 'react';
import { TrendChart } from './Charts.jsx';
import { signed } from '../utils/format.js';

const CAT_CLASS = {
  'Quick win': 'cat-quick',
  Fix: 'cat-fix',
  Habit: 'cat-habit',
  Protect: 'cat-protect',
  'Long-term': 'cat-long',
  'Start here': 'cat-start',
};

const timing = (a) =>
  a.lag === 0 ? 'Starts today, builds over months' : a.lag === 1 ? 'Shows after next statement (~30 days)' : `Shows in ~${a.lag} months`;

export default function ActionPlan({ actions, inPlan, togglePlan, done, toggleDone, timeline, summary, planActions }) {
  const [open, setOpen] = useState(actions[0]?.id);
  const doneCount = planActions.filter((a) => done.includes(a.id)).length;
  const progress = planActions.length ? doneCount / planActions.length : 0;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Your action plan</h1>
          <p className="muted">
            Every step is simulated with the scoring model and ranked by points gained per unit of effort. Toggle steps
            to see how your projection changes.
          </p>
        </div>
      </header>

      <section className="card">
        <div className="milestones">
          <Milestone label="Today" value={summary.now} />
          <Milestone label="In 3 months" value={summary.in3} base={summary.now} />
          <Milestone label="In 6 months" value={summary.in6} base={summary.now} highlight />
          <Milestone label="In 12 months" value={summary.in12} base={summary.now} />
        </div>
        <TrendChart data={timeline} />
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
                  <input type="checkbox" checked={included} onChange={() => togglePlan(a)} />
                  <span />
                </label>
                <div className="action-main">
                  <div className="action-tags">
                    <span className={`cat ${CAT_CLASS[a.category] || ''}`}>{a.category}</span>
                    {a.stretch && <span className="cat cat-stretch">Stretch goal</span>}
                    <span className="muted small">{a.effortLabel}</span>
                    <span className="muted small">· {timing(a)}</span>
                  </div>
                  <h3>{a.title}</h3>
                </div>
                <div className="action-impact">
                  {a.impact > 0 && <div className="impact">+{a.impact}</div>}
                  {a.impact > 0 && <div className="muted tiny">pts in 6 mo</div>}
                  {a.firstScore != null && <div className="impact">~{a.firstScore}</div>}
                  {a.firstScore != null && <div className="muted tiny">first score</div>}
                  {!a.impact && a.protects > 0 && <div className="impact protect">{a.protects}</div>}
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

function Milestone({ label, value, base, highlight }) {
  const delta = value != null && base != null ? value - base : null;
  return (
    <div className={`milestone ${highlight ? 'hl' : ''}`}>
      <div className="muted small">{label}</div>
      <div className="milestone-value">{value ?? 'NH'}</div>
      {delta != null && delta !== 0 && <div className={`small ${delta > 0 ? 'up' : 'down'}`}>{signed(delta)}</div>}
    </div>
  );
}
