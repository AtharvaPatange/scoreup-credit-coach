import React, { useState } from 'react';
import { PERSONAS } from '../data/personas.js';

export default function Onboarding({ name, importReport, startBlank, busy }) {
  const [sample, setSample] = useState('riya');
  const [agreed, setAgreed] = useState(false);
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Welcome, {name}</h1>
          <p className="muted">ScoreUp needs a credit report to work with. Choose how to add one.</p>
        </div>
      </header>
      <section className="grid two">
        <div className="card form-col">
          <h2>Import a sample report</h2>
          <p className="muted small">This version is connected to a sandbox, so the reports belong to made-up people. A live version would fetch your own report from a credit bureau at this step.</p>
          <label className="field">
            <span className="field-label">Sample person</span>
            <select value={sample} onChange={(e) => setSample(e.target.value)}>
              {PERSONAS.map((p) => <option key={p.key} value={p.key}>{p.name}: {p.tagline}</option>)}
            </select>
          </label>
          <div className="consent">
            <b>What you are agreeing to</b>
            <ul className="bullets small">
              <li>We read: accounts, balances, limits, payment record and enquiries.</li>
              <li>We use it only to show your report, explain your score and build your plan.</li>
              <li>It lasts 180 days. You can withdraw it any time, which erases the report.</li>
              <li>Checking your own report never lowers your score.</li>
            </ul>
            <label className="check">
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              I agree to this use of my report
            </label>
          </div>
          <button className="btn primary" disabled={!agreed || busy} onClick={() => importReport(sample)}>{busy ? 'Importing…' : 'Import report'}</button>
        </div>
        <div className="card form-col">
          <h2>Enter it yourself</h2>
          <p className="muted small">Have your free yearly report from CIBIL, Experian, Equifax or CRIF High Mark? Type in each card and loan. We never ask for your PAN or account numbers.</p>
          <button className="btn" disabled={busy} onClick={startBlank}>Start with a blank profile</button>
        </div>
      </section>
    </div>
  );
}
