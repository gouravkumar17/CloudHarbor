import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from './api.js';
import { toast } from './ui.js';

const blank = { project: '', image: '', branch: 'main', port: 3000, cpu: '250m', memory: '256Mi', env: '' };
const lines = text => text.split('\n').filter(l => l.trim());

const parse = text => lines(text).map(l => {
  const i = l.indexOf('=');
  return { key: l.slice(0, i).trim(), value: l.slice(i + 1) };
});

// Returns an error message for the first bad line, or '' if all are fine
const checkEnv = text => {
  const bad = lines(text).find(l => !/^\s*[A-Za-z_][A-Za-z0-9_]*\s*=/.test(l));
  return bad ? `Fix "${bad.split('=')[0].trim()}": use KEY=value. A name can have letters, numbers and _, and cannot start with a number.` : '';
};

const Fields = ({ v, set }) => <>
  <label>Docker image<input value={v.image} onChange={set('image')} required placeholder="nginx:latest" /></label>
  <label>Branch<input value={v.branch} onChange={set('branch')} required /></label>
  <label>Container port<input type="number" min="1" max="65535" value={v.port} onChange={set('port')} required /></label>
  <label>CPU limit
    <select value={v.cpu} onChange={set('cpu')}>
      <option value="250m">0.25 core</option>
      <option value="500m">0.5 core</option>
      <option value="1000m">1 core</option>
    </select>
  </label>
  <label>Memory limit
    <select value={v.memory} onChange={set('memory')}>
      <option value="128Mi">128 MiB</option>
      <option value="256Mi">256 MiB</option>
      <option value="512Mi">512 MiB</option>
    </select>
  </label>
</>;

const Env = ({ v, set }) => <label className="wide">Environment variables, one KEY=value per line
  <textarea rows="5" value={v.env} onChange={set('env')} />
</label>;

export function Wizard() {
  const [params] = useSearchParams();
  const go = useNavigate();
  const [step, setStep] = useState(0);
  const [projects, setProjects] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [v, setV] = useState({ ...blank, project: params.get('project') || '' });
  const set = k => e => { setError(''); setV({ ...v, [k]: e.target.value }); };

  useEffect(() => { api('/projects').then(setProjects).catch(e => setError(e.message)); }, []);

  const steps = ['Project', 'Container', 'Variables', 'Review'];
  const vars = parse(v.env);

  async function next(e) {
    e.preventDefault();
    if (step === 2 && checkEnv(v.env)) return setError(checkEnv(v.env));
    setError('');
    if (step < 3) return setStep(step + 1);
    setBusy(true);
    try {
      const d = await api('/deployments', 'POST', { ...v, env: vars });
      toast('Deployment saved');
      go('/deployments/' + d._id);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return <>
    <h1>New deployment</h1>
    <ol className="steps">
      {steps.map((s, i) => <li key={s} className={i === step ? 'now' : ''}>{s}</li>)}
    </ol>

    {projects?.length === 0 ? <p className="empty"><Link to="/projects">Add a project</Link> first.</p> :
      <form className="grid" onSubmit={next}>
        {step === 0 && <label className="wide">Project
          <select value={v.project} onChange={set('project')} required>
            <option value="">Choose a project</option>
            {projects?.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
          </select>
        </label>}
        {step === 1 && <Fields v={v} set={set} />}
        {step === 2 && <Env v={v} set={set} />}
        {step === 3 && <ul className="wide">
          <li>Project: <b>{projects?.find(p => p._id === v.project)?.name}</b></li>
          <li>Docker image: <b>{v.image}</b></li>
          <li>Branch: <b>{v.branch}</b></li>
          <li>Port: <b>{v.port}</b></li>
          <li>Limits: <b>{v.cpu} CPU, {v.memory} memory</b></li>
          <li>{vars.length} {vars.length === 1 ? 'variable' : 'variables'}: <b>{vars.map(x => x.key).join(', ') || 'none'}</b></li>
        </ul>}
        {step > 0 && <button type="button" onClick={() => { setError(''); setStep(step - 1); }}>Back</button>}
        <button disabled={busy || !projects}>{step < 3 ? 'Continue' : 'Save deployment'}</button>
      </form>}

    {error && <p className="error" role="alert">{error}</p>}
  </>;
}

export function Detail() {
  const { id } = useParams();
  const [d, setD] = useState(null);
  const [v, setV] = useState(null);
  const [error, setError] = useState('');

  const show = x => {
    setD(x);
    setV({
      image: x.image, branch: x.branch, port: x.port, cpu: x.cpu, memory: x.memory,
      env: x.env.map(e => `${e.key}=${e.value}`).join('\n'),
    });
  };

  useEffect(() => { api('/deployments/' + id).then(show).catch(e => setError(e.message)); }, [id]);

  const set = k => e => { setError(''); setV({ ...v, [k]: e.target.value }); };

  async function save(e) {
    e.preventDefault();
    if (checkEnv(v.env)) return setError(checkEnv(v.env));
    setError('');
    try {
      show(await api('/deployments/' + id, 'PUT', { ...v, env: parse(v.env) }));
      toast('Changes saved');
    } catch (err) {
      setError(err.message);
    }
  }

  if (!d) return <p className={error ? 'error' : ''}>{error || 'Loading…'}</p>;

  return <>
    <Link to="/deployments">Back to deployments</Link>
    <h1>{d.project?.name} <span className="badge">{d.status}</span></h1>
    <p>Created {new Date(d.createdAt).toLocaleString()}</p>

    <form className="grid" onSubmit={save}>
      <Fields v={v} set={set} />
      <Env v={v} set={set} />
      <button>Save changes</button>
    </form>
    {error && <p className="error" role="alert">{error}</p>}

    <h3>Logs (sample data, not from your app)</h3>
    <pre>{`[sample] Pulling image ${d.image}\n[sample] Container started\n[sample] Listening on port ${d.port}`}</pre>

    <h3>Usage (sample data)</h3>
    <label>CPU, 30%<progress max="100" value="30" /></label>
    <label>Memory, 45%<progress max="100" value="45" /></label>
  </>;
}