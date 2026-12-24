import { Routes, Route, NavLink, Navigate } from 'react-router-dom';
import { Profile } from './profile.jsx';
import { Appearance } from './theme.jsx';
import { Security } from './security.jsx';
import { ActivityLog } from './activity.jsx';

export function Settings() {
  return <>
    <h1>Settings</h1>
    <div className="settings">
      <nav className="side-menu" aria-label="Settings">
        <NavLink to="/settings/profile">Public profile</NavLink>
        <NavLink to="/settings/appearance">Appearance</NavLink>
        <NavLink to="/settings/security">Password and sessions</NavLink>
        <NavLink to="/settings/activity">Activity log</NavLink>
      </nav>
      <div>
        <Routes>
          <Route path="profile" element={<Profile />} />
          <Route path="appearance" element={<Appearance />} />
          <Route path="security" element={<Security />} />
          <Route path="activity" element={<ActivityLog />} />
          <Route path="*" element={<Navigate to="/settings/profile" replace />} />
        </Routes>
      </div>
    </div>
  </>;
}