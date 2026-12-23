import { useState } from 'react';
import { api, values } from './api.js';

export default function Auth() {
  const [join, setJoin] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { token } = await api(join ? '/register' : '/login', 'POST', values(e.target));
      localStorage.setItem('token', token);
      location.href = '/';
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <section>
        <b className="logo">CloudHarbor</b>
        <h1>Give your app a place to dock.</h1>
        <p>Connect a repo, choose an image and port, and keep every deployment in one view.</p>
      </section>
      <form onSubmit={submit}>
        <h2>{join ? 'Create account' : 'Log in'}</h2>
        {join && <label>Name<input name="name" required /></label>}
        <label>Email<input name="email" type="email" required /></label>
        <label>Password<input name="password" type="password" minLength="8" required /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button disabled={busy}>{busy ? 'Please wait…' : join ? 'Create account' : 'Log in'}</button>
        <button type="button" className="link" onClick={() => { setJoin(!join); setError(''); }}>
          {join ? 'I already have an account' : 'Create a new account'}
        </button>
      </form>
    </div>
  );
}