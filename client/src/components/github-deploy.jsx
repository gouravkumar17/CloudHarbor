import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api.js';
import { Skeleton } from './feedback.jsx';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function Service({ service, project, existing, busy, onBusy }) {
  const go = useNavigate();
  const saved = Object.fromEntries((existing?.env || []).map(e => [e.key, e.value]));
  const names = [...new Set([...service.env, ...Object.keys(saved)])];
  const [values, setValues] = useState(saved);
  const [step, setStep] = useState('');
  const [logs, setLogs] = useState('');
  const [error, setError] = useState('');
  const box = useRef(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [logs]);

  async function run(e) {
    e.preventDefault();
    setError('');
    setLogs('');
    onBusy(true);
    try {
      setStep('Building the image…');
      const build = await api('/builds', 'POST', { project: project._id, service: service.name, values });

      let result = { status: 'running' };
      while (result.status === 'running') {
        await wait(3000);
        if (!alive.current) return;
        result = await api('/builds/' + build.id);
        setLogs(result.logs);
      }
      if (result.status !== 'success') throw new Error('The build failed. Read the last lines of the log.');

      setStep('Starting the app…');
      const env = names.filter(key => values[key]).map(key => ({ key, value: values[key] }));
      const settings = { image: build.image, port: build.port, env };
      // A second deploy updates the same app, so rollback keeps working
      const d = existing
        ? await api('/deployments/' + existing._id, 'PUT', settings)
        : await api('/deployments', 'POST', { ...settings, project: project._id });
      go('/deployments/' + d._id);
    } catch (err) {
      setError(err.message);
      setStep('');
    }
    onBusy(false);
  }

  return (
    <article>
      <h3>{service.name}</h3>
      <small>
        {service.dir || 'Top folder'}, {service.type} app, port {service.port} (detected automatically)
      </small>
      <form className="stack" onSubmit={run} style={{ marginTop: 12 }}>
        {names.map(name =>
          <label key={name}>{name}
            <input value={values[name] || ''} autoComplete="off"
              type={/SECRET|KEY|TOKEN|PASSWORD|URI/.test(name) ? 'password' : 'text'}
              onChange={e => setValues({ ...values, [name]: e.target.value })} />
          </label>)}
        <button disabled={busy}>{step || (existing ? 'Build and redeploy' : 'Build and deploy')}</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {logs && <pre ref={box} style={{ maxHeight: 240, marginTop: 12 }}>{logs}</pre>}
    </article>
  );
}

export function GithubDeploy({ project }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api('/github/analyze?repo=' + encodeURIComponent(project.repo)), api('/deployments')])
      .then(([analysis, deployments]) => setData({ analysis, deployments }))
      .catch(e => setError(e.message));
  }, [project.repo]);

  if (error) return <p className="error" role="alert">{error}</p>;
  if (!data) return <><p>Reading your repository…</p><Skeleton rows={2} /></>;

  const { analysis, deployments } = data;

  return <>
    <p>CloudHarbor found these apps in your repo. Fill in only the values your app needs.</p>
    {analysis.problems.map(p => <p key={p} className="error">{p}</p>)}
    {analysis.services.map(service =>
      <Service key={service.name} service={service} project={project} busy={busy} onBusy={setBusy}
        existing={deployments.find(d => d.project?._id === project._id && d.image.includes(`-${service.name}:`))} />)}
    <p><br /><small>Keep this tab open while it builds. Use a database that is reachable from the internet, such as MongoDB Atlas.</small></p>
  </>;
}