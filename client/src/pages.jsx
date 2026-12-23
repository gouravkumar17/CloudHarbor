import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, values } from './api.js';
import { ask, toast } from './ui.js';

function useData(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = () => api(path).then(setData).catch(e => setError(e.message));

  useEffect(() => { load(); }, []);

  // Runs an action, reloads the list, and shows a success message
  const run = async (fn, done) => {
    setError('');
    try {
      await fn();
      await load();
      if (done) toast(done);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  };

  return { data, error, run };
}

const Field = ({ label, ...p }) => <label>{label}<input {...p} /></label>;
const Error_ = ({ text }) => text && <p className="error" role="alert">{text}</p>;

export function Projects() {
  const { data, error, run } = useData('/projects');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState(null);

  async function add(e) {
    e.preventDefault();
    const f = e.target;
    if (await run(() => api('/projects', 'POST', values(f)), 'Project added')) f.reset();
  }

  async function update(e, id) {
    e.preventDefault();
    const body = values(e.target);
    if (await run(() => api('/projects/' + id, 'PUT', body), 'Project saved')) setEditing(null);
  }

  async function remove(p) {
    if (await ask(`Delete ${p.name} and its deployments?`)) {
      await run(() => api('/projects/' + p._id, 'DELETE'), 'Project deleted');
    }
  }

  return <>
    <h1>Projects</h1>
    <form className="bar" onSubmit={add}>
      <Field label="Project name" name="name" required />
      <Field label="Git repo URL" name="repo" type="url" required placeholder="https://github.com/you/app" />
      <button>Add project</button>
    </form>
    <Error_ text={error} />
    <input aria-label="Search projects" placeholder="Search projects" value={q} onChange={e => setQ(e.target.value)} />

    {!data ? <p>Loading…</p> : !data.length ? <p className="empty">No projects yet. Add your first one above.</p> :
      data.filter(p => p.name.toLowerCase().includes(q.toLowerCase())).map(p =>
        <article key={p._id}>
          <div className="row">
            <div><h3>{p.name}</h3><small>{p.repo}</small></div>
            <span>
              <Link to={'/deploy?project=' + p._id}>Deploy</Link>
              <button className="link" onClick={() => setEditing(editing === p._id ? null : p._id)}>
                {editing === p._id ? 'Cancel' : 'Edit'}
              </button>
              <button className="link" onClick={() => remove(p)}>Delete</button>
            </span>
          </div>

          {editing === p._id && <form className="grid" onSubmit={e => update(e, p._id)}>
            <Field label="Project name" name="name" defaultValue={p.name} required />
            <Field label="Git repo URL" name="repo" type="url" defaultValue={p.repo} required />
            <button>Save project</button>
          </form>}
        </article>)}
  </>;
}

export function Deployments() {
  const { data, error, run } = useData('/deployments');

  async function remove(d) {
    if (await ask('Remove this deployment?', 'Remove')) {
      await run(() => api('/deployments/' + d._id, 'DELETE'), 'Deployment removed');
    }
  }

  return <>
    <h1>Deployments</h1>
    <Error_ text={error} />
    {data && <p>{data.length} of 10 slots used</p>}
    {data && <progress max="10" value={data.length} />}
    {data?.length === 0 && <p className="empty">Nothing deployed yet. Go to <Link to="/projects">Projects</Link> and choose Deploy.</p>}

    {data?.map(d => <article key={d._id} className="row">
      <div>
        <h3><Link to={'/deployments/' + d._id}>{d.project?.name}</Link></h3>
        <small>{d.image} on port {d.port}, branch {d.branch}, {d.env.length} {d.env.length === 1 ? 'variable' : 'variables'}</small>
      </div>
      <span>
        <span className="badge">{d.status}</span>
        <button className="link" onClick={() => remove(d)}>Remove</button>
      </span>
    </article>)}
  </>;
}

export function Profile() {
  const { data, error, run } = useData('/me');

  if (!data) return <><p>Loading…</p><Error_ text={error} /></>;

  async function save(e) {
    e.preventDefault();
    const v = values(e.target);
    await run(() => api('/me', 'PUT', v), 'Profile saved');
  }

  return <>
    <header className="who">
      <div className="avatar">{data.name[0]}</div>
      <div><h1>{data.name}</h1><p>{data.headline || 'Add a headline below'}</p></div>
    </header>

    <form className="grid" onSubmit={save}>
      <Field label="Name" name="name" defaultValue={data.name} required />
      <Field label="Headline" name="headline" defaultValue={data.headline} placeholder="Full stack developer" />
      <Field label="GitHub URL" name="github" type="url" defaultValue={data.github} />
      <Field label="LinkedIn URL" name="linkedin" type="url" defaultValue={data.linkedin} />
      <label className="wide">About you<textarea name="bio" rows="4" maxLength="300" defaultValue={data.bio} /></label>
      <button>Save profile</button>
    </form>
    <Error_ text={error} />
  </>;
}