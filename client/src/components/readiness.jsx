import { useState } from 'react';
import { api } from '../lib/api.js';
import '../styles/github.css';

// Remembers for this account that a check was run (used by Getting started)
const markChecked = () => api('/me')
  .then(me => localStorage.setItem('checked-' + me._id, '1'))
  .catch(() => {}); // the check result still shows if this fails

export function Readiness({ repo }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run() {
    setError('');
    setBusy(true);
    try {
      setResult(await api('/github/check?repo=' + encodeURIComponent(repo)));
      await markChecked();
    } catch (e) {
      setResult(null);
      setError(e.message);
    }
    setBusy(false);
  }

  if (!repo.startsWith('https://github.com/')) {
    return <p className="empty">The check works only with GitHub repos.</p>;
  }

  const passed = result?.checks.filter(c => c.ok).length;
  const verdict = result && (result.score >= 80 ? 'Ready to deploy' : result.score >= 50 ? 'Almost ready' : 'Needs work');

  return <>
    <div className="score">
      {result && <b>{result.score}<small>/100</small></b>}
      <div>
        <h3>{result ? verdict : 'Is this repo ready to deploy?'}</h3>
        <p>{result
          ? `${passed} of ${result.checks.length} checks passed on branch ${result.branch}`
          : 'Checks the Dockerfile, secret files, port, README and CI on the default branch.'}</p>
        {result && <progress max="100" value={result.score} aria-label="Readiness score" />}
      </div>
      <button type="button" onClick={run} disabled={busy}>
        {busy ? 'Checking…' : result ? 'Check again' : 'Run check'}
      </button>
    </div>

    {error && <p className="error" role="alert">{error}</p>}
    {result?.truncated && <p><small>This repo is very large, so some files may have been missed.</small></p>}

    {result && <ul className="checks">
      {result.checks.map(c =>
        <li key={c.title} className={c.ok ? 'pass' : 'fail'}>
          <i aria-hidden="true">{c.ok ? '✓' : '✕'}</i>
          <div>
            <b>{c.title}</b>
            <span className="sr-only">{c.ok ? ' passed' : ' failed'}</span>
            <small>{c.detail}</small>
          </div>
          <span>{c.ok ? c.points : 0}/{c.points}</span>
        </li>)}
    </ul>}

    {result && <p><br /><small>This looks at file names, Dockerfiles and .gitignore. It does not find passwords written inside your code. Results are saved for 10 minutes.</small></p>}
  </>;
}