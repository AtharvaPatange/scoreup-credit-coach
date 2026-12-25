import React from 'react';

/** If a page crashes, show a way out instead of a blank screen. */
export default class ErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="loading" role="alert">
        <h1>This page could not be shown</h1>
        <p className="muted">Your saved data is safe. Reload to try again.</p>
        <button className="btn primary" onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}
