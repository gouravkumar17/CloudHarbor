import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import Auth from './Auth.jsx';
import { Projects, Deployments } from './pages.jsx';
import { Project } from './project.jsx';
import { Wizard, Detail } from './deploy.jsx';
import { Dashboard } from './dashboard.jsx';
import { Profile } from './profile.jsx';
import { Settings } from './settings.jsx';
import { Header } from './header.jsx';
import { ErrorBoundary, NotFound } from './feedback.jsx';
import { api } from './api.js';
import './style.css';

localStorage.removeItem('token'); // left over from the old login

async function logout() {
  try { await api('/logout', 'POST'); } catch { return alert('Could not sign out. Try again.'); }
  localStorage.removeItem('loggedIn');
  location.href = '/';
}

function Pages() {
  const { pathname } = useLocation();
  return (
    <main>
      {/* The key resets the error screen when you move to another page */}
      <ErrorBoundary key={pathname}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/projects/:id" element={<Project />} />
          <Route path="/deployments" element={<Deployments />} />
          <Route path="/deploy" element={<Wizard />} />
          <Route path="/deployments/:id" element={<Detail />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="/settings/*" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </ErrorBoundary>
    </main>
  );
}

function App() {
  if (!localStorage.getItem('loggedIn')) return <Auth />;
  return <>
    <Header onLogout={logout} />
    <Pages />
  </>;
}

createRoot(document.getElementById('root')).render(<BrowserRouter><App /></BrowserRouter>);