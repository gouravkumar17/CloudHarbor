import { useState } from 'react';
import { api, values } from '../../lib/api.js';
import { ask, toast } from '../../lib/ui.js';
import '../../styles/project.css';

export function Security() {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function change(e) {
    e.preventDefault();
    const form = e.target;
    const { current, password, confirm } = values(form);
    if (password.length < 8) return setError('Use a new password of at least 8 characters');
    if (password !== confirm) return setError('New passwords do not match');
    setError('');
    setBusy(true);
    try {
      await api('/password', 'PUT', { current, password });
      form.reset();
      toast('Password changed. Other devices are signed out.');
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  async function signOutAll() {
    if (!await ask('Sign out on every device, including this one?', 'Sign out')) return;
    try {
      await api('/logout-all', 'POST');
      localStorage.removeItem('loggedIn');
      location.href = '/';
    } catch (err) {
      setError(err.message);
    }
  }

  return <>
    <h2>Password and sessions</h2>
    <p>Changing your password signs out your other devices.</p>

    <form className="stack" onSubmit={change}>
      <label>Current password<input name="current" type="password" autoComplete="current-password" required /></label>
      <label>New password<input name="password" type="password" autoComplete="new-password" required /></label>
      <label>Confirm new password<input name="confirm" type="password" autoComplete="new-password" required /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button disabled={busy}>{busy ? 'Please wait…' : 'Update password'}</button>
    </form>

    <div className="danger">
      <h3>Sign out everywhere</h3>
      <p>Use this if you signed in on a shared or lost device.</p>
      <button type="button" onClick={signOutAll}>Sign out of all devices</button>
    </div>
  </>;
}