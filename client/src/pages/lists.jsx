import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, values } from '../lib/api.js';
import { ask, toast } from '../lib/ui.js';
import { Skeleton } from '../components/feedback.jsx';
import '../styles/github.css';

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
  const [repo, setRepo] = useState(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const form = useRef(null);
  const found = data?.filter(p => p.name.toLowerCase().includes(q.toLowerCase()));

  // Removes the preview when the URL changes
  const reset = () => { setRepo(null); setProblem(''); };

  async function importRepo() {
    const { repo: url, name } = form.current.elements;
    reset();
    if (!url.value.trim()) { setProblem('Paste a GitHub repo URL first'); return url.focus(); }
    setBusy(true);
    try {
      const info = await api('/github?repo=' + encodeURIComponent(url.value));
      // Ignore the answer if the URL was changed while loading
      if (form.current?.elements.repo.value === url.value) {
        setRepo(info);
        if (!name.value.trim()) name.value = info.name.slice(0, 50);
      }
    } catch (e) {
      setProblem(e.message);
    }
    setBusy(false);
  }

  async function add(e) {
    e.preventDefault();
    const f = e.target;
    if (await run(() => api('/projects', 'POST', values(f)), 'Project added')) {
      f.reset();
      reset();
    }
  }

  return <>
    <h1>Projects</h1>
    <form className="bar" onSubmit={add} ref={form}>
      <Field label="Project name" name="name" required />
      <Field label="Git repo URL" name="repo" type="url" required placeholder="https://github.com/you/app" onChange={reset} />
      <button>Add project</button>
    </form>

    <div className="import">
      <button type="button" onClick={importRepo} disabled={busy}>{busy ? 'Importing…' : 'Import from GitHub'}</button>
      <span>Public repos only. Fills the name and shows repo details.</span>
    </div>
    <Error_ text={problem} />

    {repo && <div className="repo-card" role="status">
      <b>{repo.name}</b>
      <p>{repo.description || 'No description'}</p>
      <div>
        <span className="dot">{repo.language}</span>
        <span>★ {repo.stars}</span>
        <span>Default branch: {repo.defaultBranch}</span>
        <span>Branches: {repo.branches.length}{repo.branches.length === 100 ? '+' : ''}</span>
      </div>
    </div>}

    <Error_ text={error} />
    <input aria-label="Search projects" placeholder="Search projects" value={q} onChange={e => setQ(e.target.value)} />

    {!data ? !error && <><br /><br /><Skeleton /></>
      : !data.length ? <p className="empty">No projects yet. Add your first one above.</p>
      : !found.length ? <p className="empty">No project matches “{q}”.</p>
      : found.map(p =>
        <article key={p._id} className="row">
          <div>
            <h3><Link to={'/projects/' + p._id}>{p.name}</Link></h3>
            <small>{p.repo}</small>
          </div>
          <span>
            <Link to={'/deploy?project=' + p._id}>Deploy</Link>
          </span>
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
    {!data && !error && <Skeleton />}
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
        <button type="button" onClick={() => remove(d)}>Remove</button>
      </span>
    </article>)}
  </>;
}