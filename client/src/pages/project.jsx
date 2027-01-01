import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, values } from '../lib/api.js';
import { ask, toast } from '../lib/ui.js';
import { Crumbs } from '../components/crumbs.jsx';
import { Skeleton } from '../components/feedback.jsx';
import { Readiness } from '../components/readiness.jsx';
import { Generator } from '../components/generator.jsx';
import { GithubDeploy } from '../components/github-deploy.jsx';

const tabs = ['Overview', 'Deploy', 'Deployments', 'Readiness', 'Files', 'Settings'];

export function Project() {
  const { id } = useParams();
  const go = useNavigate();
  const [project, setProject] = useState(null);
  const [deployments, setDeployments] = useState([]);
  const [tab, setTab] = useState('Overview');
  const [error, setError] = useState('');

  useEffect(() => {
    setProject(null);
    setTab('Overview');
    setError('');
    Promise.all([api('/projects'), api('/deployments')])
      .then(([projects, all]) => {
        const found = projects.find(p => p._id === id);
        if (!found) return setError('Project not found');
        setProject(found);
        setDeployments(all.filter(d => d.project?._id === id));
      })
      .catch(e => setError(e.message));
  }, [id]);

  if (!project) return error ? <p className="error" role="alert">{error}</p> : <Skeleton />;

  async function save(e) {
    e.preventDefault();
    setError('');
    try {
      setProject(await api('/projects/' + id, 'PUT', values(e.target)));
      toast('Project saved');
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove() {
    if (!await ask(`Delete ${project.name} and its deployments?`)) return;
    try {
      await api('/projects/' + id, 'DELETE');
      toast('Project deleted');
      go('/projects');
    } catch (err) {
      setError(err.message);
    }
  }

  const last = deployments[0];

  return <>
    <Crumbs items={[['Projects', '/projects'], [project.name]]} />

    <div className="subtabs">
      {tabs.map(t => <button key={t} type="button" className={t === tab ? 'on' : ''}
        onClick={() => { setError(''); setTab(t); }}>
        {t}{t === 'Deployments' && ` (${deployments.length})`}
      </button>)}
    </div>
    {error && <p className="error" role="alert">{error}</p>}

    {tab === 'Overview' && <>
      <div className="about">
        <div><small>Repository</small><a href={project.repo} target="_blank" rel="noreferrer">{project.repo}</a></div>
        <div><small>Created</small>{new Date(project.createdAt).toLocaleDateString()}</div>
        <div><small>Latest deployment</small>
          {last ? <Link to={'/deployments/' + last._id}>{last.image.split('/').pop()} ({last.status})</Link> : 'None yet'}
        </div>
      </div>
      <p><br /><button type="button" onClick={() => setTab('Deploy')}>Deploy from GitHub</button></p>
    </>}

    {tab === 'Deploy' && (project.repo.startsWith('https://github.com/')
      ? <GithubDeploy key={project.repo} project={project} />
      : <p className="empty">Automatic deploy works only with GitHub repos.</p>)}

    {tab === 'Deployments' && <>
      <p><Link to={'/deploy?project=' + id}>Deploy an existing Docker image instead</Link></p>
      {deployments.length === 0
        ? <p className="empty">No deployments yet.</p>
        : deployments.map(d => <article key={d._id} className="row">
          <div>
            <h3><Link to={'/deployments/' + d._id}>{d.image.split('/').pop()}</Link></h3>
            <small>Port {d.port}, branch {d.branch}, {new Date(d.createdAt).toLocaleDateString()}</small>
          </div>
          <span className="badge">{d.status}</span>
        </article>)}
    </>}

    {tab === 'Readiness' && <Readiness key={project.repo} repo={project.repo} />}

    {tab === 'Files' && <Generator />}

    {tab === 'Settings' && <>
      <form className="stack" onSubmit={save}>
        <label>Project name<input name="name" defaultValue={project.name} required /></label>
        <label>Git repo URL<input name="repo" type="url" defaultValue={project.repo} required /></label>
        <button>Save changes</button>
      </form>
      <div className="danger">
        <h3>Delete this project</h3>
        <p>This also deletes all its deployments. It cannot be undone.</p>
        <button type="button" onClick={remove}>Delete project</button>
      </div>
    </>}
  </>;
}