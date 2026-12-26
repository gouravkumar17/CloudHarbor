import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { Skeleton } from '../components/feedback.jsx';
import { GettingStarted } from '../components/start.jsx';

export function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api('/me'), api('/projects'), api('/deployments')])
      .then(([me, projects, deployments]) => setData({ me, projects, deployments }))
      .catch(e => setError(e.message));
  }, []);

  if (error) return <p className="error" role="alert">{error}</p>;
  if (!data) return <Skeleton />;

  const { me, projects, deployments } = data;
  const sum = (key, fallback) => deployments.reduce((t, d) => t + (parseInt(d[key]) || fallback), 0);
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  return <>
    <header className="hero">
      <div>
        <h1>{greet}, {me.name.split(' ')[0]}</h1>
        <p>Here is your harbor at a glance.</p>
      </div>
      <Link className="cta" to="/deploy">New deployment</Link>
    </header>

    <GettingStarted me={me} projects={projects} deployments={deployments} />

    <div className="stats">
      <Link to="/projects"><b>{projects.length}</b>Projects</Link>
      <Link to="/deployments"><b>{deployments.length}<small>/10</small></b>Deployments</Link>
      <Link to="/deployments"><b>{sum('cpu', 250) / 1000}</b>CPU cores in limits</Link>
      <Link to="/deployments"><b>{sum('memory', 256)}<small> MiB</small></b>Memory in limits</Link>
    </div>

    <h3>Recent deployments</h3>
    {deployments.length === 0
      ? <p className="empty">Nothing deployed yet. <Link to="/projects">Add a project</Link>, then deploy it.</p>
      : deployments.slice(0, 5).map(d =>
        <article key={d._id} className="row">
          <div>
            <h3><Link to={'/deployments/' + d._id}>{d.project?.name}</Link></h3>
            <small>{d.image}, {new Date(d.createdAt).toLocaleDateString()}</small>
          </div>
          <span className="badge">{d.status}</span>
        </article>)}
  </>;
}