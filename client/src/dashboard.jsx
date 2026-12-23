import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from './api.js';

export function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api('/me'), api('/projects'), api('/deployments')])
      .then(([me, projects, deployments]) => setData({ me, projects, deployments }))
      .catch(e => setError(e.message));
  }, []);

  if (!data) return <p className={error ? 'error' : ''}>{error || 'Loading…'}</p>;

  const { me, projects, deployments } = data;

  return <>
    <h1>Welcome, {me.name}</h1>

    <div className="stats">
      <Link to="/projects"><b>{projects.length}</b>Projects</Link>
      <Link to="/deployments"><b>{deployments.length}</b>Deployments</Link>
      <Link to="/deployments"><b>{10 - deployments.length}</b>Slots left</Link>
    </div>

    <h3>Recent deployments</h3>
    {deployments.length === 0
      ? <p className="empty">Nothing deployed yet. <Link to="/deploy">Create your first deployment</Link></p>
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