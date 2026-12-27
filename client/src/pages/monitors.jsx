import { useEffect, useState } from 'react';
import { api, values } from '../lib/api.js';
import { ask, toast } from '../lib/ui.js';
import { Skeleton } from '../components/feedback.jsx';
import '../styles/monitor.css';

const time = d => new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function Card({ monitor, busy, onCheck, onRemove }) {
  const { checks } = monitor;
  const last = checks.at(-1);
  const up = checks.filter(c => c.ok);
  const uptime = checks.length ? (up.length / checks.length * 100).toFixed(1) : null;
  const average = up.length ? Math.round(up.reduce((sum, c) => sum + c.ms, 0) / up.length) : null;
  const recent = checks.slice(-60);
  const max = Math.max(1, ...recent.map(c => c.ms));
  const state = !last ? 'Waiting' : last.ok ? 'Up' : 'Down';
  const detail = c => c.ok ? `${c.ms} ms (status ${c.status})` : c.error || `status ${c.status}`;

  return (
    <article>
      <div className="mon-head">
        <div>
          <h3><i className={`status ${state.toLowerCase()}`} aria-hidden="true" />{monitor.name}: {state}</h3>
          <a href={monitor.url} target="_blank" rel="noreferrer">{monitor.url}</a>
        </div>
        <span>
          <button type="button" onClick={onCheck} disabled={busy}>{busy ? 'Checking…' : 'Check now'}</button>
          <button type="button" onClick={onRemove}>Remove</button>
        </span>
      </div>

      <div className="mon-stats">
        <span>Uptime: <b>{uptime === null ? 'No data' : uptime + '%'}</b></span>
        <span>Average: <b>{average === null ? 'No data' : average + ' ms'}</b></span>
        <span>Last check: <b>{last ? `${time(last.at)}, ${detail(last)}` : 'Not yet'}</b></span>
      </div>

      <div className="pings" role="img" aria-label={`Response times of the last ${recent.length} checks`}>
        {recent.map(c => <i key={c.at} className={c.ok ? '' : 'down'}
          title={`${time(c.at)}: ${detail(c)}`}
          style={{ height: c.ok ? `${Math.max(8, c.ms / max * 100)}%` : '100%' }} />)}
      </div>
      {recent.length > 0 && <div className="pings-axis">
        <span>{time(recent[0].at)}</span><span>Latest</span>
      </div>}
    </article>
  );
}

export function Monitors() {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  const load = () => api('/monitors').then(setList).catch(e => setError(e.message));

  useEffect(() => {
    load();
    const timer = setInterval(load, 60000);
    return () => clearInterval(timer);
  }, []);

  // Runs an action and reloads the list
  async function run(key, action, message) {
    setError('');
    setBusy(key);
    let ok = true;
    try {
      await action();
      await load();
      if (message) toast(message);
    } catch (e) {
      setError(e.message);
      ok = false;
    }
    setBusy('');
    return ok;
  }

  async function add(e) {
    e.preventDefault();
    const form = e.target;
    const body = values(form);
    if (await run('add', () => api('/monitors', 'POST', body), 'Monitor added')) form.reset();
  }

  async function remove(m) {
    if (await ask(`Stop monitoring ${m.name}?`, 'Remove')) {
      run(m._id, () => api('/monitors/' + m._id, 'DELETE'), 'Monitor removed');
    }
  }

  return <>
    <h1>Uptime monitor</h1>
    <p>Checks each website every 5 minutes while the server is running. Keeps the last 24 hours.</p>

    <form className="bar" onSubmit={add}>
      <label>Name<input name="name" maxLength="40" required placeholder="My portfolio" /></label>
      <label>Website URL<input name="url" type="url" maxLength="300" required placeholder="https://example.com" /></label>
      <button disabled={busy === 'add'}>{busy === 'add' ? 'Checking…' : 'Add monitor'}</button>
    </form>

    {error && <p className="error" role="alert">{error}</p>}
    {!list ? !error && <Skeleton />
      : !list.length ? <p className="empty">No monitors yet. Add a public website above. Only monitor sites you are allowed to check.</p>
      : list.map(m => <Card key={m._id} monitor={m} busy={busy === m._id}
        onCheck={() => run(m._id, () => api(`/monitors/${m._id}/check`, 'POST'))}
        onRemove={() => remove(m)} />)}
  </>;
}