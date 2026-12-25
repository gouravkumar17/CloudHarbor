import { useEffect, useState } from 'react';
import { api, values } from '../lib/api.js';
import '../styles/auth.css';

const Svg = ({ path, size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor"
    strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={path} />
  </svg>
);

const logo = 'M8 1.5a2 2 0 100 4 2 2 0 000-4zM8 5.5v9M5 8h6M2 9.5c.5 3 3 5 6 5s5.500-2 6-5';
const eye = 'M1 8s2.5-4.5 7-4.5S15 8 15 8s-2.500 4.500-7 4.500S1 8 1 8zM8 6a2 2 0 100 4 2 2 0 000-4z';
const eyeOff = eye + 'M2 2l12 12';

// One point each: length, upper and lower case, number, symbol
const score = p => [p.length >= 8, /[a-z]/.test(p) && /[A-Z]/.test(p), /\d/.test(p), /[^A-Za-z0-9]/.test(p)].filter(Boolean).length;
const labels = ['Too weak', 'Weak', 'Fair', 'Good', 'Strong'];

function check({ name, email, password }, join) {
  const errors = {};
  if (join && !name.trim()) errors.name = 'Enter your name';
  if (!/^\S+@\S+\.\S+$/.test(email)) errors.email = 'Enter a valid email';
  if (!password) errors.password = 'Enter your password';
  else if (join && password.length < 8) errors.password = 'Use at least 8 characters';
  return errors;
}

export default function Auth() {
  const [join, setJoin] = useState(false);
  const [show, setShow] = useState(false);
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // The login page always follows the system theme
  useEffect(() => {
    document.documentElement.dataset.theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }, []);

  useEffect(() => {
    document.title = `${join ? 'Create account' : 'Sign in'} · CloudHarbor`;
  }, [join]);

  async function submit(e) {
    e.preventDefault();
    const form = e.target;
    const data = values(form);
    const found = check(data, join);
    setErrors(found);
    setError('');
    const first = Object.keys(found)[0];
    if (first) return form.elements[first].focus();

    setBusy(true);
    try {
      await api(join ? '/register' : '/login', 'POST', data);
      localStorage.setItem('loggedIn', '1');
      location.href = '/';
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  function swap() {
    setJoin(!join);
    setErrors({});
    setError('');
  }

  const field = name => ({
    id: name,
    name,
    'aria-invalid': !!errors[name],
    'aria-describedby': errors[name] ? name + '-error' : undefined,
  });
  const Msg = name => errors[name] &&
    <span className="field-error" id={name + '-error'} role="alert">{errors[name]}</span>;

  return (
    <main className="login">
      <header className="login-head">
        <Svg path={logo} size={48} />
        <h1>{join ? 'Create your CloudHarbor account' : 'Sign in to CloudHarbor'}</h1>
      </header>

      <form className="login-card" onSubmit={submit} noValidate>
        {error && <p className="error" role="alert">{error}</p>}

        {join && <div>
          <label htmlFor="name">Name</label>
          <input {...field('name')} autoComplete="name" />
          {Msg('name')}
        </div>}

        <div>
          <label htmlFor="email">Email</label>
          <input {...field('email')} type="email" autoComplete="email" />
          {Msg('email')}
        </div>

        <div>
          <label htmlFor="password">Password</label>
          <div className="pw">
            <input {...field('password')} type={show ? 'text' : 'password'} value={password}
              onChange={e => setPassword(e.target.value)} autoComplete={join ? 'new-password' : 'current-password'} />
            <button type="button" className="eye" onClick={() => setShow(!show)}
              aria-label={show ? 'Hide password' : 'Show password'}>
              <Svg path={show ? eyeOff : eye} />
            </button>
          </div>
          {Msg('password')}
        </div>

        {join && password && <div>
          <div className="strength">{[1, 2, 3, 4].map(n => <i key={n} className={score(password) >= n ? 'on' : ''} />)}</div>
          <span className="hint">{labels[score(password)]}. Mix capital letters, numbers and symbols.</span>
        </div>}

        {!join && <label className="check"><input type="checkbox" name="remember" />Remember me for 30 days</label>}
        <button disabled={busy}>{busy ? 'Please wait…' : join ? 'Create account' : 'Sign in'}</button>
      </form>

      <p className="login-alt">
        {join ? 'Already have an account? ' : 'New to CloudHarbor? '}
        <button type="button" className="switch" onClick={swap}>{join ? 'Sign in' : 'Create an account'}</button>
      </p>
    </main>
  );
}