import { useEffect, useState } from 'react';
import { api, values } from './api.js';
import { toast } from './ui.js';

const fields = [
  ['name', 'Name'],
  ['headline', 'Headline'],
  ['github', 'GitHub URL', 'url'],
  ['linkedin', 'LinkedIn URL', 'url'],
];

export function Profile() {
  const [me, setMe] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { api('/me').then(setMe).catch(e => setError(e.message)); }, []);

  if (!me) return <p className={error ? 'error' : ''}>{error || 'Loading…'}</p>;

  const all = [...fields.map(f => f[0]), 'bio'];
  const done = Math.round(all.filter(k => me[k]).length / all.length * 100);

  async function save(e) {
    e.preventDefault();
    setError('');
    try {
      setMe(await api('/me', 'PUT', values(e.target)));
      toast('Profile saved');
    } catch (err) {
      setError(err.message);
    }
  }

  return <>
    <header className="cover">
      <div className="avatar">{me.name[0].toUpperCase()}</div>
      <h1>{me.name}</h1>
      <p>{me.headline || 'Add a headline to introduce yourself'}</p>
      {me.bio && <p>{me.bio}</p>}
      <p className="socials">
        {me.github && <a href={me.github} target="_blank" rel="noreferrer">GitHub</a>}
        {me.linkedin && <a href={me.linkedin} target="_blank" rel="noreferrer">LinkedIn</a>}
      </p>
    </header>

    <label>Profile {done}% complete<progress max="100" value={done} /></label>

    <form className="grid card" onSubmit={save}>
      {fields.map(([name, label, type]) =>
        <label key={name}>{label}
          <input name={name} type={type || 'text'} defaultValue={me[name]} required={name === 'name'} />
        </label>)}
      <label className="wide">About you
        <textarea name="bio" rows="4" maxLength="300" defaultValue={me.bio} />
      </label>
      <button>Save profile</button>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
  </>;
}