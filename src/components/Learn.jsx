import React from 'react';
import { BANDS, FACTORS } from '../engine/scoring.js';

const FAQ = [
  ['What is a credit score?', 'A number from 300 to 900 that tells a lender how likely you are to repay on time. It is worked out from your credit report, which lists your cards, loans, payments and applications. Higher means safer.'],
  ['What is a CIBIL score?', 'A credit score made by one company, TransUnion CIBIL. Every CIBIL score is a credit score, but not every credit score is a CIBIL score.'],
  ['Who gives the score?', 'Four credit bureaus licensed by the RBI: TransUnion CIBIL, Experian, Equifax and CRIF High Mark. Banks and lenders send them your repayment data. The RBI sets the rules but does not calculate scores.'],
  ['Why do two apps show different scores?', 'They may use different bureaus, or reports from different dates. Each bureau has its own private formula.'],
  ['Will ScoreUp match my real CIBIL score?', 'Not exactly. CIBIL keeps its formula private, so ours is an estimate. Save your real score under “My real score” and we will show the gap, and whether both moved the same way.'],
  ['Why do you show +70 to +90 and not one number?', 'Bureaus keep their real weights private. We work out each step with every mix of the commonly quoted weights and show the lowest and highest result. Real scores can still move more or less than this.'],
  ['What if my score is already 850?', 'There is little left to gain, because most points are already earned. The goal changes to protecting it: pay on time, keep card use low and avoid applications you do not need.'],
  ['How often does it update?', 'Since 1 July 2026, lenders report to bureaus as on the 9th, 16th, 23rd and last day of each month. It used to be twice a month.'],
  ['What does NH mean?', 'No history. The person has no loans or cards for a bureau to judge. It is not a bad score.'],
  ['Does checking my score lower it?', 'No. Your own check is a soft enquiry. A hard enquiry happens when you apply and a lender checks you, and many of those close together can lower it.'],
  ['What if my report is wrong?', 'Raise a dispute with the bureau or lender. If it is not resolved in 30 days, RBI rules entitle you to ₹100 for each extra day. This does not cover complaints about how the score itself is calculated.'],
];

export default function Learn({ embedded = false }) {
  const Title = embedded ? 'h2' : 'h1';
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <Title>Credit scores in plain English</Title>
          <p className="muted">Short answers to the questions people ask first.</p>
        </div>
      </header>
      <section className="faq">
        {FAQ.map(([q, a]) => (
          <div key={q} className="card">
            <h3>{q}</h3>
            <p>{a}</p>
          </div>
        ))}
      </section>
      {!embedded && (
        <>
          <section className="card">
            <h2>How ScoreUp estimates your score</h2>
            <p className="muted">Bureau formulas are private, so we use a simple one that can be checked. Each factor gets 0 to 100, and its weight decides how much of the 600-point range it controls. The weights are commonly quoted ones, not official bureau figures.</p>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Factor</th><th>Weight</th><th>Most points</th><th>What it asks</th></tr></thead>
                <tbody>
                  {FACTORS.map((f) => (
                    <tr key={f.key}><td><b>{f.label}</b></td><td>{Math.round(f.weight * 100)}%</td><td>{Math.round(f.weight * 600)}</td><td>{f.blurb}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="card">
            <h2>What the numbers mean here</h2>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Score</th><th>Band</th><th>Usually means</th></tr></thead>
                <tbody>
                  {BANDS.map((b, i) => (
                    <tr key={b.label}><td>{b.min} to {i ? BANDS[i - 1].min - 1 : 900}</td><td><b>{b.label}</b></td><td>{b.note}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted small">Bands are our own guide. Each lender decides its own cut-offs, and the RBI has not set a minimum score for loans.</p>
          </section>
        </>
      )}
    </div>
  );
}
