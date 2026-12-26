import { useState } from 'react';
import { Link } from 'react-router-dom';
import '../styles/start.css';

const actions = [
  ['/projects', 'Import a repo', 'Add a project from GitHub'],
  ['/deploy', 'New deployment', 'Set image, port and limits'],
  ['/insights', 'Insights', 'See your activity graphs'],
  ['/help', 'Help Center', 'Commands and error fixes'],
];

export function GettingStarted({ me, projects, deployments }) {
  const key = 'hide-start-' + me._id; // remembered for each account
  const [hidden, setHidden] = useState(() => localStorage.getItem(key) === '1');

  const first = projects[0];
  const steps = [
    ['Complete your profile', 'Add a photo and a headline.', Boolean(me.avatar && me.headline), '/profile'],
    ['Add your first project', 'Import it from GitHub.', projects.length > 0, '/projects'],
    ['Create a deployment', 'Follow the four-step wizard.', deployments.length > 0, first ? '/deploy?project=' + first._id : '/projects'],
    ['Check readiness', 'Open a project, then the Readiness tab.', localStorage.getItem('checked-' + me._id) === '1', first ? '/projects/' + first._id : '/projects'],
  ];
  const done = steps.filter(s => s[2]).length;

  function hide(value) {
    if (value) localStorage.setItem(key, '1');
    else localStorage.removeItem(key);
    setHidden(value);
  }

  return <>
    {hidden
      ? <p><br /><button type="button" onClick={() => hide(false)}>Show getting started ({done}/{steps.length})</button></p>
      : <section className="start" aria-labelledby="start-title">
        <div className="start-head">
          <div>
            <h3 id="start-title">{done === steps.length ? 'You are all set' : 'Getting started'}</h3>
            <small>{done} of {steps.length} steps done</small><br />
            <progress max={steps.length} value={done} aria-label="Setup progress" />
          </div>
          <button type="button" onClick={() => hide(true)}>Hide</button>
        </div>
        <ol>
          {steps.map(([title, text, ok, to]) =>
            <li key={title} className={ok ? 'done' : ''}>
              <i aria-hidden="true">{ok ? '✓' : ''}</i>
              <div>
                <b>{title}</b>
                <span className="sr-only">{ok ? ' done' : ' not done'}</span>
                <small>{text}</small>
              </div>
              {!ok && <Link to={to}>Start</Link>}
            </li>)}
        </ol>
      </section>}

    <h3>Quick actions</h3>
    <div className="quick">
      {actions.map(([to, title, text]) =>
        <Link key={to} to={to}><b>{title}</b>{text}</Link>)}
    </div>
  </>;
}