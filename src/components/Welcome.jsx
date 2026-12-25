import React, { useState } from 'react';
import { api } from '../api.js';
import Learn from './Learn.jsx';

export default function Welcome({ openDemo, onSignedIn }) {
  const [mode, setMode] = useState('signup');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const isSignup = mode === 'signup';
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      onSignedIn(isSignup ? await api.signup(form) : await api.login({ email: form.email, password: form.password }));
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <main className="welcome">
      <section className="welcome-hero">
        <div>
          <div className="brand">
            <div className="logo" aria-hidden="true">S↑</div>
            <div className="brand-name dark">ScoreUp</div>
          </div>
          <h1>Know why your credit score moved, and what to do next.</h1>
          <p>See the five things behind your score, how many points each one costs you, and a plan ranked by the points it can win back.</p>
          <button className="btn primary big" onClick={() => openDemo('riya')}>Try the demo, no sign-up</button>
          <p className="muted small">The demo uses made-up people and stays in this browser.</p>
        </div>
        <form className="card auth" onSubmit={submit}>
          <h2>{isSignup ? 'Create your account' : 'Log in'}</h2>
          {isSignup && (
            <label className="field">
              <span className="field-label">Name</span>
              <input required maxLength="80" autoComplete="name" value={form.name} onChange={set('name')} />
            </label>
          )}
          <label className="field">
            <span className="field-label">Email</span>
            <input required type="email" autoComplete="email" value={form.email} onChange={set('email')} />
          </label>
          <label className="field">
            <span className="field-label">Password</span>
            <input required type="password" minLength={isSignup ? 10 : 1} maxLength="200" autoComplete={isSignup ? 'new-password' : 'current-password'} value={form.password} onChange={set('password')} />
            {isSignup && <span className="muted tiny">At least 10 characters</span>}
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="btn primary" disabled={busy}>{busy ? 'Please wait…' : isSignup ? 'Create account' : 'Log in'}</button>
          <button type="button" className="link" onClick={() => { setMode(isSignup ? 'login' : 'signup'); setError(''); }}>
            {isSignup ? 'I already have an account' : 'I need an account'}
          </button>
        </form>
      </section>
      <Learn embedded />
    </main>
  );
}
