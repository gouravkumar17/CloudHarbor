import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { Skeleton } from '../components/feedback.jsx';
import '../styles/insights.css';

const pad = n => String(n).padStart(2, '0');
const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const short = d => d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
const total = list => list.reduce((sum, n) => sum + n, 0);

function lastDays(count) {
  const now = new Date();
  return Array.from({ length: count }, (_, i) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - count + 1 + i));
}

// One bar for each day
function Bars({ title, days, rows, match, blue, full }) {
  const byDay = {};
  for (const r of rows) if (match(r.action)) byDay[r.day] = (byDay[r.day] || 0) + r.count;
  const values = days.map(d => byDay[keyOf(d)] || 0);
  const max = Math.max(1, ...values);
  const sum = total(values);

  return (
    <section className={full ? 'panel full' : 'panel'}>
      <h2>{title}</h2>
      <p>{sum} in the last {days.length} days. Busiest day: {sum ? Math.max(...values) : 0}.</p>
      <div className={blue ? 'bars blue' : 'bars'} role="img" aria-label={`${title}: ${sum} in the last ${days.length} days`}>
        {days.map((d, i) => <i key={keyOf(d)} title={`${values[i]} on ${short(d)}`}
          style={{ height: values[i] ? `${Math.max(4, values[i] / max * 100)}%` : 0 }} />)}
      </div>
      <div className="axis"><span>{short(days[0])}</span><span>Today</span></div>
    </section>
  );
}

// Labelled horizontal bars
function Meters({ title, items, max, empty }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {items.length === 0 ? <p>{empty}</p> : items.map(item =>
        <div className="meter" key={item.id}>
          <span>{item.name}</span>
          <div aria-hidden="true"><i style={{ width: `${item.value / max * 100}%` }} /></div>
          <b>{item.text || item.value}</b>
        </div>)}
    </section>
  );
}

export function Insights() {
  const [range, setRange] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true; // ignore a slow answer for an old range
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    setError('');
    Promise.all([api(`/insights?days=${range}&tz=${encodeURIComponent(zone)}`), api('/deployments')])
      .then(([rows, deployments]) => current && setData({ rows, deployments, range }))
      .catch(e => current && setError(e.message));
    return () => { current = false; };
  }, [range]);

  if (error) return <p className="error" role="alert">{error}</p>;
  if (!data) return <Skeleton />;

  const days = lastDays(data.range);
  const inRange = new Set(days.map(keyOf));
  const rows = data.rows.filter(r => inRange.has(r.day));

  const byAction = {};
  for (const r of rows) byAction[r.action] = (byAction[r.action] || 0) + r.count;
  const actions = Object.entries(byAction)
    .sort((a, b) => b[1] - a[1])
    .map(([name, value]) => ({ id: name, name, value }));

  const limits = (key, unit) => data.deployments.map(d => ({
    id: d._id,
    name: `${d.project?.name}: ${d.image}`,
    value: parseInt(d[key]) || 0,
    text: `${parseInt(d[key]) || 0}${unit}`,
  }));

  return <>
    <div className="ins-head">
      <h1>Insights</h1>
      <div className="ranges" role="group" aria-label="Time range">
        {[7, 30, 90].map(n => <button key={n} type="button" className={n === range ? 'on' : ''}
          aria-pressed={n === range} onClick={() => setRange(n)}>{n} days</button>)}
      </div>
    </div>

    <div className="ins-grid">
      <Bars full title="All actions" days={days} rows={rows} match={() => true} />
      <Bars blue title="Deployment changes" days={days} rows={rows} match={a => /deployment/i.test(a)} />
      <Bars blue title="Sign-ins" days={days} rows={rows} match={a => a === 'Signed in'} />
      <Meters title="Actions by type" items={actions} max={actions[0]?.value || 1} empty="No actions in this period." />
      <Meters title="CPU limits" items={limits('cpu', 'm')} max={1000} empty="No deployments yet." />
      <Meters title="Memory limits" items={limits('memory', ' MiB')} max={512} empty="No deployments yet." />
    </div>
  </>;
}