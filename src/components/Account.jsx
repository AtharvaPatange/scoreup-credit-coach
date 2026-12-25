import React, { useState } from 'react';

const date = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

export default function Account({ data, removeReport, deleteAccount, busy }) {
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [password, setPassword] = useState('');
  const { consent, user } = data;
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Account and data</h1>
          <p className="muted">Signed in as {user.email}</p>
        </div>
      </header>
      <section className="card form-col">
        <h2>Report consent</h2>
        {consent ? (
          <>
            <dl className="facts">
              <dt>Source</dt><dd>{consent.source}</dd>
              <dt>Used for</dt><dd>{consent.purpose}</dd>
              <dt>Agreed on</dt><dd>{date(consent.grantedAt)}</dd>
              <dt>Ends on</dt><dd>{date(consent.expiresAt)}</dd>
            </dl>
            {confirmRemove ? (
              <div className="confirm">
                <p>This erases the report, your score history and your plan. Real scores you typed in stay, without our old estimates. It cannot be undone.</p>
                <button className="btn danger" disabled={busy} onClick={removeReport}>Withdraw and erase</button>
                <button className="btn" onClick={() => setConfirmRemove(false)}>Keep it</button>
              </div>
            ) : (
              <button className="btn fit" onClick={() => setConfirmRemove(true)}>Withdraw consent</button>
            )}
          </>
        ) : (
          <p className="muted">No report is connected.</p>
        )}
      </section>
      <section className="card form-col">
        <h2>Download my data</h2>
        <p className="muted small">Everything we store about you, in one JSON file.</p>
        <a className="btn fit" href="/api/account/export" download>Download</a>
      </section>
      <section className="card form-col">
        <h2>Delete my account</h2>
        <p className="muted small">Removes your login, profile, history, real scores and consent records for good.</p>
        <form className="delete-form" onSubmit={(e) => { e.preventDefault(); deleteAccount(password); }}>
          <label className="field">
            <span className="field-label">Confirm your password</span>
            <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <button className="btn danger" disabled={busy || !password}>Delete account</button>
        </form>
      </section>
    </div>
  );
}
