import { useState } from 'react';
import { help } from '../lib/help.js';
import { toast } from '../lib/ui.js';
import '../styles/project.css';

const topics = ['All', ...new Set(help.map(h => h.topic))];

export function Help() {
  const [q, setQ] = useState('');
  const [topic, setTopic] = useState('All');
  const [error, setError] = useState('');

  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const found = help.filter(h => {
    const all = `${h.topic} ${h.title} ${h.text} ${h.code}`.toLowerCase();
    return (topic === 'All' || h.topic === topic) && words.every(w => all.includes(w));
  });

  async function copy(code) {
    setError('');
    try {
      await navigator.clipboard.writeText(code);
      toast('Copied');
    } catch {
      setError('Copy is blocked in this browser. Select the text and copy it.');
    }
  }

  return <>
    <h1>Help Center</h1>
    <p>Search a command or paste part of an error message.</p>
    <input aria-label="Search help" placeholder="Try: ECONNREFUSED, logs, rollback" value={q}
      onChange={e => setQ(e.target.value)} />

    <div className="subtabs">
      {topics.map(t => <button key={t} type="button" className={t === topic ? 'on' : ''}
        aria-pressed={t === topic} onClick={() => setTopic(t)}>{t}</button>)}
    </div>

    <p role="status"><small>{found.length} {found.length === 1 ? 'result' : 'results'}</small></p>
    {error && <p className="error" role="alert">{error}</p>}
    {found.length === 0 && <p className="empty">Nothing found. Try fewer words or choose All.</p>}

    {found.map(h =>
      <article key={h.title}>
        <div className="row">
          <div>
            <h3>{h.title}</h3>
            <small>{h.topic}</small>
          </div>
          {h.code && <button type="button" aria-label={`Copy: ${h.title}`} onClick={() => copy(h.code)}>Copy</button>}
        </div>
        <p>{h.text}</p>
        {h.code && <pre>{h.code}</pre>}
      </article>)}
  </>;
}