import { Router } from 'express';
import { Project } from '../models.js';
import { h, fail, log } from '../lib/helpers.js';
import { enabled } from '../lib/k8s.js';
import { startBuild, buildStatus, buildLogs } from '../lib/builder.js';
import { analyzeRepo } from './github.js';

// Mounted at /api/builds
const router = Router();
const latest = new Map(); // newest build of each user

const statusOf = (id, owner) => buildStatus(id, owner).catch(e => {
  if (e.code === 404) fail(404, 'Build not found');
  throw e;
});

// Front-end frameworks copy these values into the files while building.
// They end up visible in the browser, so only public settings belong here.
const addBuildValues = (dockerfile, service, values = {}) => {
  if (!dockerfile || service.type !== 'static') return dockerfile;

  const lines = Object.entries(values)
    .filter(([key]) => service.env.includes(key) && /^(REACT_APP_|VITE_)[A-Z0-9_]+$/.test(key))
    .map(([key, value]) => {
      // Only plain characters, so a value can never add its own Dockerfile lines
      if (!/^[\w.:/?&=@%+-]{0,300}$/.test(String(value))) fail(400, `${key} has characters that are not allowed`);
      return `ENV ${key}="${value}"\n`;
    })
    .join('');

  return dockerfile.replace('RUN npm run build', () => `${lines}RUN npm run build`);
};

router.post('/', h(async (req, res) => {
  if (!enabled) fail(400, 'Kubernetes is not connected');

  const project = await Project.findOne({ _id: req.body.project, owner: req.uid });
  if (!project) fail(404, 'Project not found');

  // One build at a time for each user
  const last = latest.get(req.uid);
  if (last && await buildStatus(last, req.uid).catch(() => '') === 'running') {
    fail(429, 'A build is already running. Wait for it to finish.');
  }

  const { owner, name, analysis } = await analyzeRepo(project.repo);
  const service = analysis.services.find(s => s.name === req.body.service);
  if (!service) fail(400, 'This part of the repo cannot be built');

  const build = await startBuild({
    owner: req.uid,
    repo: `https://github.com/${owner}/${name}.git`,
    branch: analysis.branch,
    service: { ...service, dockerfile: addBuildValues(service.dockerfile, service, req.body.values) },
  });
  latest.set(req.uid, build.id);
  await log(req.uid, 'Started a build', `${project.name}: ${service.name}`);

  res.json({ ...build, port: service.port, env: service.env });
}));

router.get('/:id', h(async (req, res) => {
  const { id } = req.params;
  if (!/^build-[a-z0-9-]+$/.test(id)) fail(404, 'Build not found');

  const status = await statusOf(id, req.uid); // also checks the owner
  res.json({ status, logs: await buildLogs(id) });
}));

export default router;