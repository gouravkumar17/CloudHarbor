import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { Skeleton } from './feedback.jsx';
import '../styles/calendar.css';

const pad = n => String(n).padStart(2, '0');
const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const level = n => (n === 0 ? 0 : n < 3 ? 1 : n < 6 ? 2 : n < 10 ? 3 : 4);
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Every day from a Sunday about one year ago until today
function lastYear() {
  const now = new Date();
  const back = 364 + now.getDay();
  return Array.from({ length: back + 1 }, (_, i) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - back + i));
}

function streaks(counts) {
  let longest = 0;
  let run = 0;
  for (const n of counts) {
    run = n ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  // A streak is still alive if today has no action yet
  let current = 0;
  let i = counts.length - 1;
  if (!counts[i]) i--;
  while (i >= 0 && counts[i]) { current++; i--; }
  return { current, longest };
}

export function Calendar() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    api('/calendar?tz=' + encodeURIComponent(zone)).then(setData).catch(e => setError(e.message));
  }, []);

  if (error) return <p className="error" role="alert">{error}</p>;
  if (!data) return <Skeleton rows={1} />;

  const days = lastYear();
  const counts = days.map(d => data[keyOf(d)] || 0);
  const total = counts.reduce((a, b) => a + b, 0);
  const { current, longest } = streaks(counts);

  // Month name above the first week of each month
  const weeks = days.filter((_, i) => i % 7 === 0);
  const month = d => d.toLocaleDateString(undefined, { month: 'short' });
  const months = weeks.map((d, i) => {
    const isNew = i === 0 || d.getMonth() !== weeks[i - 1].getMonth();
    const crowded = i === 0 && weeks[2] && weeks[2].getMonth() !== d.getMonth();
    return isNew && !crowded ? month(d) : '';
  });

  return (
    <section className="calendar">
      <h2>{plural(total, 'action')} in the last year</h2>
      <div className="cal-stats">
        <span>Current streak: <b>{plural(current, 'day')}</b></span>
        <span>Longest streak: <b>{plural(longest, 'day')}</b></span>
        <span>Active days: <b>{counts.filter(Boolean).length}</b></span>
      </div>

      <div className="cal-box">
        <div className="cal-scroll">
          <div className="cal-months" aria-hidden="true">
            {months.map((name, i) => <span key={i}>{name}</span>)}
          </div>
          <div className="cal-grid" role="img" aria-label={`${plural(total, 'action')} in the last year`}>
            {days.map((d, i) => <i key={keyOf(d)} className={'l' + level(counts[i])}
              title={`${plural(counts[i], 'action')} on ${d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}`} />)}
          </div>
        </div>
        <div className="cal-foot">
          <span>Based on your activity in CloudHarbor</span>
          <span className="cal-legend">
            Less {[0, 1, 2, 3, 4].map(n => <i key={n} className={'l' + n} />)} More
          </span>
        </div>
      </div>
    </section>
  );
}