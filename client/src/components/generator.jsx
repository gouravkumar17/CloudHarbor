import { useState } from 'react';
import { generate, stacks } from '../lib/generators.js';
import { toast } from '../lib/ui.js';

const row = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 16, marginBottom: 16 };

export function Generator() {
  const [stack, setStack] = useState('node');
  const [node, setNode] = useState('24');
  const [port, setPort] = useState(stacks.node.port);
  const [command, setCommand] = useState(stacks.node.command);
  const [file, setFile] = useState('Dockerfile');
  const [error, setError] = useState('');

  function choose(e) {
    const next = e.target.value;
    setStack(next);
    setPort(stacks[next].port);
    setCommand(stacks[next].command);
  }

  const validPort = Number.isInteger(Number(port)) && port >= 1 && port <= 65535;
  const validCommand = stack === 'react' || command.trim();
  const files = validPort && validCommand ? generate(stack, { node, port: Number(port), command }) : null;

  async function copy() {
    setError('');
    try {
      await navigator.clipboard.writeText(files[file]);
      toast(`${file} copied`);
    } catch {
      setError('Copy is blocked in this browser. Use Download.');
    }
  }

  function download() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([files[file]], { type: 'text/plain' }));
    link.download = file;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  return <>
    <div style={row}>
      <label>App type
        <select value={stack} onChange={choose}>
          {Object.entries(stacks).map(([key, s]) => <option key={key} value={key}>{s.name}</option>)}
        </select>
      </label>
      {stack !== 'python' && <label>Node version
        <select value={node} onChange={e => setNode(e.target.value)}>
          <option value="24">24 LTS</option>
          <option value="22">22 LTS</option>
        </select>
      </label>}
      {stack !== 'react' && <>
        <label>Port
          <input type="number" min="1" max="65535" value={port} onChange={e => setPort(e.target.value)} />
        </label>
        <label>Start command
          <input value={command} onChange={e => setCommand(e.target.value)} />
        </label>
      </>}
    </div>

    {!files ? <p className="error" role="alert">Enter a port from 1 to 65535 and a start command.</p> : <>
      <div className="subtabs">
        {Object.keys(files).map(name => <button key={name} type="button" className={name === file ? 'on' : ''}
          onClick={() => setFile(name)}>{name}</button>)}
      </div>

      <div className="row">
        <p>Review the file before you use it.</p>
        <span>
          <button type="button" onClick={copy}>Copy</button>
          <button type="button" onClick={download}>Download</button>
        </span>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <pre>{files[file]}</pre>
    </>}
  </>;
}