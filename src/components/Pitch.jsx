import React from 'react';
import { FACTORS } from '../engine/scoring.js';

export default function Pitch() {
  return (
    <div className="page pitch">
      <header className="page-head">
        <div>
          <h1>How ScoreUp works</h1>
          <p className="muted">The product thinking and the engine behind the app.</p>
        </div>
      </header>

      <section className="card">
        <div className="eyebrow">The problem</div>
        <h2>People know their score is low. They don't know why, or what to do first.</h2>
        <div className="grid three">
          <Point title="Scores feel like a black box" text="Apps show a number and a generic tip list. Users can't see which behaviour costs them the most points." />
          <Point title="Advice is not personal" text={'"Pay on time, keep usage low" is true for everyone and useful to no one. The right first step depends on the profile.'} />
          <Point title="No feedback loop" text="Bureau scores update monthly. Without a projection, users give up before they see results." />
        </div>
      </section>

      <section className="card">
        <div className="eyebrow">The insight</div>
        <h2>A score is a function of five behaviours — and two of them can be fixed in 30–90 days.</h2>
        <p className="muted">
          Payment history and utilization together carry about two-thirds of the weight. Both are under the user's
          control and are reported every month. So the product focuses on finding the cheapest points first.
        </p>
        <div className="weights">
          {FACTORS.map((f) => (
            <div key={f.key} className="weight" style={{ flex: f.weight }}>
              <b>{Math.round(f.weight * 100)}%</b>
              <span>{f.label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="eyebrow">The solution — one loop</div>
        <div className="loop">
          <Step n="1" title="Understand" text="Estimate the score and break it into 5 factors with points earned vs possible, in plain language." />
          <Step n="2" title="Simulate" text="What-if sliders: pay ₹X, miss a payment, close a card, take a loan — see the score move before deciding." />
          <Step n="3" title="Act" text="A ranked plan: each step is simulated, scored in points, and sorted by points per unit of effort." />
          <Step n="4" title="Protect" text="Autopay, due-date reminders, dispute letters — habits that stop the score from falling again." />
        </div>
      </section>

      <section className="card">
        <div className="eyebrow">Under the hood</div>
        <h2>Architecture</h2>
        <div className="arch">
          <Box title="Credit profile" text="Accounts, limits, balances, late payments, status, enquiries" />
          <span className="arrow">→</span>
          <Box title="Scoring engine" text="5 explainable factor functions → weighted 300–900 score" />
          <span className="arrow">→</span>
          <Box title="Planner" text="Generates candidate actions; each has an apply() that changes the profile" />
          <span className="arrow">→</span>
          <Box title="Time model" text="Projects month by month: baseline habits vs plan; ranks by impact ÷ effort" />
        </div>
        <ul className="bullets">
          <li><b>No guessed numbers.</b> “+84 points” comes from re-running the scoring model on the changed profile — the same code path as the main score.</li>
          <li><b>Honest baseline.</b> “If nothing changes” assumes current habits continue (late payments keep happening, applications continue), so the plan is compared to a realistic future.</li>
          <li><b>Payment optimizer.</b> Greedy marginal-gain allocation: split the budget into small chunks, give each to the card where it raises the score most, break ties by interest rate. Simple, explainable, close to optimal for this curve.</li>
          <li><b>Thin-file aware.</b> New-to-credit users get “NH” (no history) and a build-from-zero plan instead of a fake number.</li>
          <li><b>Tested.</b> Pure-JS engine with unit tests (<code>npm test</code>): score range, monotonic behaviour, optimizer safety, plan beats baseline.</li>
        </ul>
      </section>

      <section className="grid two">
        <div className="card">
          <div className="eyebrow">How we'd measure it</div>
          <ul className="bullets">
            <li><b>North star:</b> % of active users whose bureau score rises 30+ points within 90 days.</li>
            <li><b>Activation:</b> users who add a profile and accept a plan in their first session.</li>
            <li><b>Engagement:</b> plan steps completed per user; autopay set-up rate.</li>
            <li><b>Guardrails:</b> late-payment rate of users (must fall), complaint rate, opt-outs from nudges.</li>
            <li><b>Model accuracy:</b> gap between projected and actual score once bureau data is connected.</li>
          </ul>
        </div>
        <div className="card">
          <div className="eyebrow">What's next (v2)</div>
          <ul className="bullets">
            <li>Pull the real report with user consent through a bureau partner API, instead of manual entry.</li>
            <li>Read due dates and balances from bank data via the RBI Account Aggregator framework.</li>
            <li>One-tap UPI Autopay / e-NACH set-up from inside the plan.</li>
            <li>WhatsApp / push nudges before statement dates (when paying down helps most).</li>
            <li>Calibrate factor weights on real before/after bureau outcomes; A/B test nudges.</li>
          </ul>
        </div>
      </section>

      <section className="card">
        <div className="eyebrow">Principles & risks</div>
        <ul className="bullets">
          <li><b>Never promise a score.</b> Every number is labelled as an estimate; bureau formulas are proprietary.</li>
          <li><b>No “credit repair” tricks.</b> Only legitimate levers: pay on time, lower usage, fix real errors.</li>
          <li><b>Don't push debt to fix “mix”.</b> The planner never suggests a loan just for points; a secured card is suggested only for users with no card.</li>
          <li><b>Privacy first.</b> This demo keeps all data in the browser. A real product would follow India's DPDP Act: explicit consent, purpose limitation, deletion on request.</li>
        </ul>
      </section>
    </div>
  );
}

const Point = ({ title, text }) => (
  <div className="point">
    <b>{title}</b>
    <p className="muted small">{text}</p>
  </div>
);
const Step = ({ n, title, text }) => (
  <div className="loop-step">
    <div className="loop-n">{n}</div>
    <b>{title}</b>
    <p className="muted small">{text}</p>
  </div>
);
const Box = ({ title, text }) => (
  <div className="arch-box">
    <b>{title}</b>
    <span className="muted small">{text}</span>
  </div>
);
