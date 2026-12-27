import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import '../styles/search.css';

const pages = [
  ['Dashboard', '/'], ['Projects', '/projects'], ['Deployments', '/deployments'], ['New deployment', '/deploy'],
  ['Insights', '/insights'], ['Uptime monitor', '/monitors'], ['Help Center', '/help'],
  ['Your profile', '/profile'], ['Appearance', '/settings/appearance'],
  ['Password and sessions', '/settings/security'], ['Activity log', '/settings/activity'],
].map(([name, to]) => ({ name, to, type: 'Page' }));

export function Search() {
  const box = useRef(null);
  const go = useNavigate();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const [items, setItems] = useState(pages);

  async function open() {
    if (box.current.open) return;
    setQ('');
    setActive(0);
    box.current.showModal();
    try {
      const [projects, deployments] = await Promise.all([api('/projects'), api('/deployments')]);
      setItems([
        ...pages,
        ...projects.map(p => ({ name: p.name, to: '/projects/' + p._id, type: 'Project' })),
        ...deployments.map(d => ({ name: `${d.project?.name}: ${d.image}`, to: '/deployments/' + d._id, type: 'Deployment' })),
      ]);
    } catch {
      setItems(pages);
    }
  }

  useEffect(() => {
    const key = e => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        open();
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);

  const results = items.filter(i => i.name.toLowerCase().includes(q.trim().toLowerCase()));

  // Keep the highlighted row visible
  useEffect(() => { box.current.querySelector('li.on')?.scrollIntoView({ block: 'nearest' }); }, [active, q]);

  function pick(item) {
    box.current.close();
    go(item.to);
  }

  function keys(e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(Math.max(0, Math.min(active + 1, results.length - 1))); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setActive(Math.max(active - 1, 0)); }
    if (e.key === 'Enter' && results[active]) { e.preventDefault(); pick(results[active]); }
  }

  return <>
    <button type="button" className="find" onClick={open} aria-label="Search (Ctrl K)">
      <span>Search…</span><kbd>Ctrl K</kbd>
    </button>

    <dialog ref={box} className="palette" aria-label="Search"
      onClick={e => { if (e.target === box.current) box.current.close(); }}>
      <input autoFocus placeholder="Search pages, projects and deployments" value={q} onKeyDown={keys}
        onChange={e => { setQ(e.target.value); setActive(0); }}
        role="combobox" aria-label="Search" aria-expanded={results.length > 0} aria-controls="search-results"
        aria-activedescendant={results[active] ? 'result-' + active : undefined} />
      <ul id="search-results" role="listbox" hidden={!results.length}>
        {results.map((item, i) =>
          <li key={item.to} id={'result-' + i} role="option" aria-selected={i === active}
            className={i === active ? 'on' : ''} onClick={() => pick(item)} onMouseMove={() => setActive(i)}>
            <span>{item.name}</span><small>{item.type}</small>
          </li>)}
      </ul>
      {!results.length && <p role="status">No results for “{q}”</p>}
    </dialog>
  </>;
}