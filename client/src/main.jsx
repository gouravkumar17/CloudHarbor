import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, NavLink, Navigate } from 'react-router-dom';
import Auth from './Auth.jsx';
import { Projects, Deployments } from './pages.jsx';
import { Wizard, Detail } from './deploy.jsx';
import { Dashboard } from './dashboard.jsx';
import { Profile } from './profile.jsx';
import { ThemeToggle } from './theme.jsx';
import { api } from './api.js';
import './style.css';

localStorage.removeItem('token'); // left over from the old login

async function logout() {
  try { await api('/logout', 'POST'); } catch { return alert('Could not log out. Try again.'); }
  localStorage.removeItem('loggedIn');
  location.href = '/';
}

const Icon = ({ path }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor"
    strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
);

const links = [
  ['/', 'Dashboard', 'M2 7l6-5 6 5v7H2z'],
  ['/projects', 'Projects', 'M2 3h4l1.5 2H14v8H2z'],
  ['/deployments', 'Deployments', 'M8 1.5L14 5v6l-6 3.5L2 11V5zM2 5l6 3 6-3M8 8v6.5'],
  ['/profile', 'Profile', 'M8 8a3 3 0 100-6 3 3 0 000 6zM2.5 14a5.5 4 0 0111 0'],
];

function App() {
  if (!localStorage.getItem('loggedIn')) return <Auth />;
  return (
    <div className="shell">
      <nav>
        <b className="logo">CloudHarbor</b>
        {links.map(([to, name, path]) =>
          <NavLink key={to} to={to} end={to === '/'}>
            <Icon path={path} />{name}
          </NavLink>)}
        <div className="navend">
          <ThemeToggle />
          <button type="button" className="link" onClick={logout}>Log out</button>
        </div>
      </nav>
      <main>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/deployments" element={<Deployments />} />
          <Route path="/deploy" element={<Wizard />} />
          <Route path="/deployments/:id" element={<Detail />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>);