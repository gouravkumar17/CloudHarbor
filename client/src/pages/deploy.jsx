import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { ask, toast } from '../lib/ui.js';
import { manifest } from '../lib/manifest.js';
import { Crumbs } from '../components/crumbs.jsx';
import { Skeleton } from '../components/feedback.jsx';
import { CopyBlock } from '../components/copy.jsx';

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

const Fields = ({ v, set, branches = [] }) => <>
  <label>Docker image<input value={v.image} onChange={set('image')} required placeholder="nginx:latest" /></label>
  <label>Branch
    <input value={v.branch} onChange={set('branch')} required list="branches" />
    <datalist id="branches">{branches.map(b => <option key={b} value={b} />)}</datalist>
  </label>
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

// Runs load() now and every 5 seconds while the page is open
function usePoll(load, key, active = true) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!active) return;
    let current = true;
    let timer;
    const tick = async () => {
      try {
        const result = await load();
        if (current) { setData(result); setError(''); }
      } catch (e) {
        if (current) setError(e.message);
      }
      if (current) timer = setTimeout(tick, 5000);
    };
    tick();
    return () => { current = false; clearTimeout(timer); };
  }, [key, active]);

  return [data, error];
}

export function Wizard() {
  const [params] = useSearchParams();
  const go = useNavigate();
  const [step, setStep] = useState(0);
  const [projects, setProjects] = useState(null);
  const [branches, setBranches] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [v, setV] = useState({ ...blank, project: params.get('project') || '' });
  const set = k => e => { setError(''); setV({ ...v, [k]: e.target.value }); };

  useEffect(() => { api('/projects').then(setProjects).catch(e => setError(e.message)); }, []);

  // Load branch names from GitHub for the chosen project
  const repo = projects?.find(p => p._id === v.project)?.repo;
  useEffect(() => {
    let current = true;
    setBranches([]);
    if (!repo?.startsWith('https://github.com/')) return;
    api('/github?repo=' + encodeURIComponent(repo))
      .then(info => {
        if (!current) return;
        setBranches(info.branches);
        setV(old => old.branch === 'main' && !info.branches.includes('main')
          ? { ...old, branch: info.defaultBranch } : old);
      })
      .catch(() => {}); // suggestions are optional
    return () => { current = false; };
  }, [repo]);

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
    <Crumbs items={[['Deployments', '/deployments'], ['New deployment']]} />
    <ol className="steps">
      {steps.map((s, i) => <li key={s} className={i === step ? 'now' : ''}>{s}</li>)}
    </ol>

    {!projects ? !error && <><br /><Skeleton rows={2} /></>
      : projects.length === 0 ? <p className="empty"><Link to="/projects">Add a project</Link> first.</p>
      : <form className="grid" onSubmit={next}>
        {step === 0 && <label className="wide">Project
          <select value={v.project} onChange={set('project')} required>
            <option value="">Choose a project</option>
            {projects.map(p => <option key={p._id} value={p._id}>{p.name}</option>)}
          </select>
        </label>}
        {step === 1 && <Fields v={v} set={set} branches={branches} />}
        {step === 2 && <Env v={v} set={set} />}
        {step === 3 && <ul className="wide">
          <li>Project: <b>{projects.find(p => p._id === v.project)?.name}</b></li>
          <li>Docker image: <b>{v.image}</b></li>
          <li>Branch: <b>{v.branch}</b></li>
          <li>Port: <b>{v.port}</b></li>
          <li>Limits: <b>{v.cpu} CPU, {v.memory} memory</b></li>
          <li>{vars.length} {vars.length === 1 ? 'variable' : 'variables'}: <b>{vars.map(x => x.key).join(', ') || 'none'}</b></li>
        </ul>}
        {step > 0 && <button type="button" onClick={() => { setError(''); setStep(step - 1); }}>Back</button>}
        <button disabled={busy}>{step < 3 ? 'Continue' : 'Save deployment'}</button>
      </form>}

    {error && <p className="error" role="alert">{error}</p>}
  </>;
}

const tabs = ['Settings', 'History', 'Manifest', 'Logs'];

export function Detail() {
  const { id } = useParams();
  const [d, setD] = useState(null);
  const [v, setV] = useState(null);
  const [tab, setTab] = useState('Settings');
  const [error, setError] = useState('');

  const [live, liveError] = usePoll(() => api(`/deployments/${id}/status`), id);
  const [output, outputError] = usePoll(() => api(`/deployments/${id}/logs`), id, tab === 'Logs');

  const show = x => {
    setD(x);
    setV({
      image: x.image, branch: x.branch, port: x.port, cpu: x.cpu, memory: x.memory,
      env: x.env.map(e => `${e.key}=${e.value}`).join('\n'),
    });
  };

  useEffect(() => { api('/deployments/' + id).then(show).catch(e => setError(e.message)); }, [id]);

  const set = k => e => { setError(''); setV({ ...v, [k]: e.target.value }); };

  async function send(path, method, body, done) {
    setError('');
    try {
      show(await api(path, method, body));
      toast(done);
    } catch (err) {
      setError(err.message);
    }
  }

  function save(e) {
    e.preventDefault();
    if (checkEnv(v.env)) return setError(checkEnv(v.env));
    send('/deployments/' + id, 'PUT', { ...v, env: parse(v.env) }, 'Changes saved');
  }

  async function rollback(number) {
    if (await ask(`Roll back to revision ${number}?`, 'Roll back')) {
      await send(`/deployments/${id}/rollback/${number}`, 'POST', undefined, 'Rolled back');
    }
  }

  if (!d) return error ? <p className="error" role="alert">{error}</p> : <Skeleton />;

  const yaml = manifest(d);
  const connected = live?.enabled;

  async function copy() {
    try {
      await navigator.clipboard.writeText(yaml);
      toast('YAML copied');
    } catch {
      setError('Copy is blocked in this browser. Use Download.');
    }
  }

  function download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([yaml], { type: 'text/yaml' }));
    a.download = 'deployment.yaml';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return <>
    <Crumbs items={[
      ['Projects', '/projects'],
      [d.project?.name, '/projects/' + d.project?._id],
      [d.image],
    ]} />

    <div className="row">
      <p role="status">
        <span className="badge">{live?.state || d.status}</span>{' '}
        <small>Revision {d.revision}
          {connected && `, restarts: ${live.restarts}${live.reason ? `, ${live.reason}` : ''}`}
        </small>
      </p>
      {connected && <span>
        {live.url && live.state === 'running' &&
          <a className="cta" href={live.url} target="_blank" rel="noreferrer">Open app</a>}
        <button type="button"
          onClick={() => send(`/deployments/${id}/deploy`, 'POST', undefined, 'Sent to the cluster')}>Redeploy</button>
      </span>}
    </div>

    {connected && <>
      <p><small>{live.url ? 'App URL' : 'To open this app, run the command below, then visit http://localhost:8081'}</small></p>
      <CopyBlock text={live.url || `kubectl port-forward -n ${live.namespace} svc/${live.app} 8081:80`} />
      <br />
    </>}
    {live && !connected && <p><small>Kubernetes is not connected, so this deployment is only saved.</small></p>}
    {liveError && <p className="error" role="alert">{liveError}</p>}

    <div className="subtabs">
      {tabs.map(t => <button key={t} type="button" className={t === tab ? 'on' : ''}
        onClick={() => { setError(''); setTab(t); }}>{t}</button>)}
    </div>
    {error && <p className="error" role="alert">{error}</p>}

    {tab === 'Settings' && <form className="grid" onSubmit={save}>
      <Fields v={v} set={set} />
      <Env v={v} set={set} />
      <button>Save changes</button>
    </form>}

    {tab === 'History' && (!d.history?.length
      ? <p className="empty">No older versions yet. Change a setting and save it.</p>
      : d.history.map(r => <article key={r.number} className="row">
        <div>
          <h3>Revision {r.number}</h3>
          <small>{r.image}, port {r.port}, {r.cpu} CPU, {r.memory}, {new Date(r.savedAt).toLocaleString()}</small>
        </div>
        <button type="button" onClick={() => rollback(r.number)}>Roll back</button>
      </article>))}

    {tab === 'Manifest' && <>
      <div className="row">
        <p>A readable YAML preview of your settings. Names in the cluster differ slightly.</p>
        <span>
          <button type="button" onClick={copy}>Copy</button>
          <button type="button" onClick={download}>Download</button>
        </span>
      </div>
      <pre>{yaml}</pre>
    </>}

    {tab === 'Logs' && <>
      <h3>Logs (last 100 lines)</h3>
      {outputError && <p className="error" role="alert">{outputError}</p>}
      {!output ? !outputError && <Skeleton rows={2} />
        : !output.enabled ? <p className="empty">Logs need a connected Kubernetes cluster.</p>
        : <pre>{output.text || 'No logs yet.'}</pre>}
    </>}
  </>;
}