import { Component } from 'react';
import { Link } from 'react-router-dom';
import '../styles/feedback.css';

// Grey blocks shown while data is loading
export function Skeleton({ rows = 3 }) {
  return (
    <div className="skeleton" role="status">
      <span className="sr-only">Loading</span>
      <i />
      {Array.from({ length: rows }, (_, n) => <i key={n} />)}
    </div>
  );
}

export function NotFound() {
  return (
    <div className="message">
      <p className="code">404</p>
      <h1>Page not found</h1>
      <p>This page does not exist or was moved.</p>
      <Link className="cta" to="/">Go to dashboard</Link>
    </div>
  );
}

// Shows a message instead of a blank screen when a page crashes
export class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error(error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="message" role="alert">
        <h1>Something went wrong</h1>
        <p>Your saved data is safe. Reload the page to try again.</p>
        <button type="button" onClick={() => location.reload()}>Reload page</button>
      </div>
    );
  }
}