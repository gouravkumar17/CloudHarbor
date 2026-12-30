import { Link } from 'react-router-dom';
import '../styles/start.css';

const actions = [
  ['/projects', 'Import a repo', 'Add a project from GitHub'],
  ['/deploy', 'New deployment', 'Set image, port and limits'],
  ['/insights', 'Insights', 'See your activity graphs'],
  ['/help', 'Help Center', 'Commands and error fixes'],
];

export function GettingStarted({ me, projects, deployments }) {
  const first = projects[0];
  const steps = [
    ['Complete your profile', 'Add a photo and a headline.', Boolean(me.avatar && me.headline), '/profile'],
    ['Add your first project', 'Import it from GitHub.', projects.length > 0, '/projects'],
    ['Create a deployment', 'Follow the four-step wizard.', deployments.length > 0, first ? '/deploy?project=' + first._id : '/projects'],
    ['Check readiness', 'Open a project, then the Readiness tab.', localStorage.getItem('checked-' + me._id) === '1', first ? '/projects/' + first._id : '/projects'],
  ];
  const pending = steps.filter(s => !s[2]);
  const done = steps.length - pending.length;

  return <>
    {pending.length > 0 &&
      <section className="start" aria-labelledby="start-title">
        <div className="start-head">
          <div>
            <h3 id="start-title">Getting started</h3>
            <small>{pending.length} {pending.length === 1 ? 'step' : 'steps'} left</small><br />
            <progress max={steps.length} value={done} aria-label="Setup progress" />
          </div>
        </div>
        <ol>
          {pending.map(([title, text, , to]) =>
            <li key={title}>
              <i aria-hidden="true" />
              <div><b>{title}</b><small>{text}</small></div>
              <Link to={to}>Start</Link>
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