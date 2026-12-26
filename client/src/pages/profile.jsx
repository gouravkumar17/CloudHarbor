import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaGithub, FaLinkedin } from 'react-icons/fa';
import { api, values } from '../lib/api.js';
import { toast } from '../lib/ui.js';
import { Skeleton } from '../components/feedback.jsx';
import { Calendar } from '../components/calendar.jsx';
import '../styles/avatar.css';

const social = { display: 'flex', alignItems: 'center', gap: 8, color: 'var(--ink)' };

// Shows the username from a profile link, like "gouravkumar17"
const handle = (url, fallback) => url.replace(/\/+$/, '').split('?')[0].split('/').pop() || fallback;

// Crops the middle square and shrinks it to 256 x 256
async function shrink(file) {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 256, 256);
  ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 256, 256);
  for (let quality = 0.85; quality > 0.3; quality -= 0.15) {
    const url = canvas.toDataURL('image/jpeg', quality);
    if (url.length <= 45000) return url;
  }
  throw new Error('Could not make this photo small enough. Try another one.');
}

// Photo with a small Edit button
function Photo({ me, busy, onFile, onRemove }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const input = useRef(null);

  useEffect(() => {
    if (!open) return;
    const click = e => { if (!wrap.current.contains(e.target)) setOpen(false); };
    const key = e => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', click);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', click);
      document.removeEventListener('keydown', key);
    };
  }, [open]);

  function choose(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) onFile(file);
  }

  return (
    <div className="photo-wrap" ref={wrap}>
      {me.avatar
        ? <img className="avatar" src={me.avatar} alt="Your profile photo" />
        : <div className="avatar">{me.name[0].toUpperCase()}</div>}

      <button type="button" className="edit" aria-expanded={open} disabled={busy} onClick={() => setOpen(!open)}>
        {busy ? 'Saving…' : 'Edit'}
      </button>

      {open && <div className="photo-menu">
        <button type="button" onClick={() => { setOpen(false); input.current.click(); }}>Upload a photo</button>
        {me.avatar && <button type="button" onClick={() => { setOpen(false); onRemove(); }}>Remove photo</button>}
      </div>}

      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} hidden />
    </div>
  );
}

export function Profile() {
  const [me, setMe] = useState(null);
  const [stats, setStats] = useState(null);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/me').then(setMe).catch(e => setError(e.message));
    Promise.all([api('/projects'), api('/deployments'), api('/activity')])
      .then(([projects, deployments, activity]) => setStats({ projects, deployments, activity }))
      .catch(e => setError(e.message));
  }, []);

  if (!me) return error ? <p className="error" role="alert">{error}</p> : <Skeleton />;

  // Runs a profile save and shows any error
  async function update(getBody, message) {
    setError('');
    setBusy(true);
    try {
      setMe(await api('/me', 'PUT', await getBody()));
      window.dispatchEvent(new Event('profile-changed'));
      toast(message);
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  function upload(file) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return setError('Choose a JPG, PNG or WebP image');
    if (file.size > 5 * 1024 * 1024) return setError('Choose an image smaller than 5 MB');
    update(async () => ({ avatar: await shrink(file) }), 'Photo updated');
  }

  async function save(e) {
    e.preventDefault();
    const body = values(e.target);
    if (await update(() => body, 'Profile saved')) setEditing(false);
  }

  return (
    <div className="profile-page">
      <aside className="profile-side">
        <Photo me={me} busy={busy} onFile={upload} onRemove={() => update(() => ({ avatar: '' }), 'Photo removed')} />
        {error && <p className="error" role="alert">{error}</p>}

        {editing
          ? <form className="profile-form" onSubmit={save}>
            <label>Name<input name="name" defaultValue={me.name} required /></label>
            <label>Headline<input name="headline" defaultValue={me.headline} /></label>
            <label>About you<textarea name="bio" rows="4" maxLength="300" defaultValue={me.bio} /></label>
            <label>GitHub URL<input name="github" type="url" defaultValue={me.github} /></label>
            <label>LinkedIn URL<input name="linkedin" type="url" defaultValue={me.linkedin} /></label>
            <div className="actions">
              <button disabled={busy}>Save</button>
              <button type="button" onClick={() => { setEditing(false); setError(''); }}>Cancel</button>
            </div>
          </form>
          : <>
            <div>
              <h1>{me.name}</h1>
              <p className="headline">{me.headline}</p>
            </div>
            {me.bio && <p>{me.bio}</p>}
            <button type="button" onClick={() => setEditing(true)}>Edit profile</button>
            {me.github && <a style={social} href={me.github} target="_blank" rel="noreferrer">
              <FaGithub size={18} aria-label="GitHub" />{handle(me.github, 'GitHub')}
            </a>}
            {me.linkedin && <a style={social} href={me.linkedin} target="_blank" rel="noreferrer">
              <FaLinkedin size={18} color="#0a66c2" aria-label="LinkedIn" />{handle(me.linkedin, 'LinkedIn')}
            </a>}
            <small>Joined {new Date(me.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</small>
          </>}
      </aside>

      <section className="profile-main">
        {!stats ? !error && <Skeleton /> : <>
          <div className="counts">
            <Link to="/projects"><b>{stats.projects.length}</b>Projects</Link>
            <Link to="/deployments"><b>{stats.deployments.length}</b>Deployments</Link>
            <Link to="/settings/activity"><b>{stats.activity.length}</b>Recent actions</Link>
          </div>

          <Calendar />

          <h2>Recent activity</h2>
          {stats.activity.length === 0
            ? <p className="empty">No activity yet.</p>
            : stats.activity.slice(0, 6).map(a =>
              <article key={a._id} className="row">
                <div>
                  <b>{a.action}</b>
                  {a.target && <><br /><small>{a.target}</small></>}
                </div>
                <small>{new Date(a.createdAt).toLocaleDateString()}</small>
              </article>)}
        </>}
      </section>
    </div>
  );
}