import { useEffect, useState } from 'react';
import { api } from '../../lib/api.js';
import { Skeleton } from '../../components/feedback.jsx';

export function ActivityLog() {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { api('/activity').then(setItems).catch(e => setError(e.message)); }, []);

  if (error) return <p className="error" role="alert">{error}</p>;
  if (!items) return <Skeleton rows={4} />;

  // Group entries by date
  const days = {};
  for (const item of items) {
    const day = new Date(item.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
    (days[day] ||= []).push(item);
  }

  return <>
    <h2>Activity log</h2>
    <p>Your last 50 actions. Entries are kept for 90 days.</p>

    {items.length === 0 && <p className="empty">No activity yet.</p>}

    {Object.entries(days).map(([day, list]) =>
      <section key={day}>
        <p><br /><small>{day}</small></p>
        {list.map(item =>
          <article key={item._id} className="row">
            <div>
              <b>{item.action}</b>
              {item.target && <><br /><small>{item.target}</small></>}
            </div>
            <small>{new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>
          </article>)}
      </section>)}
  </>;
}