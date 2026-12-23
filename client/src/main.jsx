import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route, NavLink, Navigate } from 'react-router-dom';
import Auth from './Auth.jsx';
import { Projects, Deployments, Profile } from './pages.jsx';
import { Wizard, Detail } from './deploy.jsx';
import { Dashboard } from './dashboard.jsx';
import './style.css';

const logout = () => { localStorage.removeItem('token'); location.href = '/'; };

function App() {
  if (!localStorage.getItem('token')) return <Auth />;
  return (
    <div className="shell">
      <nav>
        <b className="logo">CloudHarbor</b>
        <NavLink to="/" end>Dashboard</NavLink>
        <NavLink to="/projects">Projects</NavLink>
        <NavLink to="/deployments">Deployments</NavLink>
        <NavLink to="/profile">Profile</NavLink>
        <button className="link" onClick={logout}>Log out</button>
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