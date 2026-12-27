import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { api } from '../lib/api.js';
import { Search } from './search.jsx';
import '../styles/shell.css';
import '../styles/avatar.css';

const tabs = [
  ['/', 'Dashboard'], ['/projects', 'Projects'], ['/deployments', 'Deployments'],
  ['/insights', 'Insights'], ['/monitors', 'Monitors'], ['/help', 'Help'],
];

const Anchor = () => (
  <svg width="24" height="24" viewBox="0 0 16 16" fill="none" stroke="currentColor"
    strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M8 1.5a2 2 0 100 4 2 2 0 000-4zM8 5.5v9M5 8h6M2 9.5c.5 3 3 5 6 5s5.5-2 6-5" />
  </svg>
);

export function Header({ onLogout }) {
  const [me, setMe] = useState(null);
  const [open, setOpen] = useState(false);
  const menu = useRef(null);
  const { pathname } = useLocation();

  const loadMe = () => api('/me').then(setMe).catch(() => {});

  // Reload after moving between pages
  useEffect(() => { setOpen(false); loadMe(); }, [pathname]);

  // Reload right after the profile or photo is saved
  useEffect(() => {
    window.addEventListener('profile-changed', loadMe);
    return () => window.removeEventListener('profile-changed', loadMe);
  }, []);

  // Close the menu on outside click or Escape
  useEffect(() => {
    if (!open) return;
    const click = e => { if (!menu.current.contains(e.target)) setOpen(false); };
    const key = e => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', click);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', click);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  return (
    <header className="top">
      <div className="top-row">
        <Link className="brand" to="/" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Anchor />CloudHarbor
        </Link>
        <Search />
        <div className="menu" ref={menu}>
          <button type="button" className="me" aria-label="Account menu" aria-expanded={open}
            onClick={() => setOpen(!open)}>
            {me?.avatar ? <img src={me.avatar} alt="" /> : me?.name[0].toUpperCase() || '?'}
          </button>
          {open && <div className="drop">
            <p>{me?.name}<br /><small>{me?.email}</small></p>
            <Link to="/profile" onClick={() => setOpen(false)}>Your profile</Link>
            <Link to="/settings" onClick={() => setOpen(false)}>Settings</Link>
            <button type="button" onClick={onLogout}>Sign out</button>
          </div>}
        </div>
      </div>
      <nav className="tabs">
        {tabs.map(([to, name]) => <NavLink key={to} to={to} end={to === '/'}>{name}</NavLink>)}
      </nav>
    </header>
  );
}