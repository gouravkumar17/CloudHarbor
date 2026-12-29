import { Router } from 'express';
import { Project, Deployment } from '../models.js';
import { h, fail, pick, log } from '../lib/helpers.js';
import { deploymentResults } from '../lib/metrics.js';
import * as cluster from '../lib/k8s.js';

// Mounted at /api/deployments
const router = Router();
const LIMIT = 10; // deployments per tenant
const settings = ['image', 'branch', 'port', 'env', 'cpu', 'memory'];

const snapshot = d => ({
  number: d.revision, image: d.image, branch: d.branch, port: d.port, cpu: d.cpu, memory: d.memory,
  env: d.env.map(e => ({ key: e.key, value: e.value })), savedAt: d.updatedAt,
});
const state = d => JSON.stringify([d.image, d.branch, d.port, d.cpu, d.memory, d.env.map(e => [e.key, e.value])]);
const label = d => `${d.project?.name}: ${d.image}`;

const setStatus = async (d, status) => {
  if (d.status === status) return;
  d.status = status;
  await Deployment.updateOne({ _id: d._id }, { status }, { timestamps: false });
};

// Sends the settings to Kubernetes. The saved record stays even if this fails.
const publish = async d => {
  if (!cluster.enabled) return;
  try {
    await cluster.deploy(d);
    deploymentResults.inc({ result: 'success' });
    await setStatus(d, 'starting');
  } catch (e) {
    deploymentResults.inc({ result: 'failure' });
    console.error('Deploy failed:', e.body || e.message);
    await setStatus(d, 'failed');
  }
};

// Finds a deployment that belongs to the signed-in user
const findOwn = async req => {
  const d = await Deployment.findOne({ _id: req.params.id, owner: req.uid }).populate('project', 'name');
  if (!d) fail(404, 'Deployment not found');
  return d;
};

// Applies new settings and keeps the old ones in history
const apply = async (d, changes, action) => {
  const old = snapshot(d);
  const before = state(d);
  d.set(changes);
  await d.validate();
  if (state(d) !== before) {
    d.history.unshift(old);
    d.history.splice(10);
    d.revision += 1;
    await d.save();
    await log(d.owner, action, label(d));
    await publish(d);
  }
  return d;
};

router.get('/', h(async (req, res) => {
  res.json(await Deployment.find({ owner: req.uid }).select('-history').populate('project', 'name').sort('-createdAt'));
}));

router.post('/', h(async (req, res) => {
  const project = await Project.findOne({ _id: req.body.project, owner: req.uid });
  if (!project) fail(404, 'Project not found');
  if (await Deployment.countDocuments({ owner: req.uid }) >= LIMIT) fail(403, `You can have ${LIMIT} deployments at most`);

  const d = await Deployment.create({ ...pick(req.body, ['project', ...settings]), owner: req.uid });
  await log(req.uid, 'Created deployment', `${project.name}: ${d.image}`);
  await publish(d);
  res.json(d);
}));

router.get('/:id', h(async (req, res) => {
  res.json(await findOwn(req));
}));

// Live state from the cluster
router.get('/:id/status', h(async (req, res) => {
  const d = await findOwn(req);
  if (!cluster.enabled) return res.json({ enabled: false, state: d.status });

  const live = await cluster.status(d);
  await setStatus(d, live.state);
  res.json({ enabled: true, namespace: cluster.namespaceOf(d), app: cluster.appName(d), ...live });
}));

router.get('/:id/logs', h(async (req, res) => {
  const d = await findOwn(req);
  if (!cluster.enabled) return res.json({ enabled: false, text: '' });

  // A container that has not started yet has no logs
  const text = await cluster.logs(d).catch(e => {
    if (e.code === 400) return '';
    throw e;
  });
  res.json({ enabled: true, text: text || '' });
}));

router.post('/:id/deploy', h(async (req, res) => {
  const d = await findOwn(req);
  if (!cluster.enabled) fail(400, 'Kubernetes is not connected');
  await publish(d);
  await log(req.uid, 'Redeployed deployment', label(d));
  res.json(d);
}));

router.put('/:id', h(async (req, res) => {
  res.json(await apply(await findOwn(req), pick(req.body, settings), 'Updated deployment'));
}));

router.post('/:id/rollback/:number', h(async (req, res) => {
  const d = await findOwn(req);
  const old = d.history.find(r => r.number === Number(req.params.number));
  if (!old) fail(404, 'Revision not found');
  res.json(await apply(d, pick(old.toObject(), settings), 'Rolled back deployment'));
}));

router.delete('/:id', h(async (req, res) => {
  const d = await findOwn(req);
  if (cluster.enabled) await cluster.remove(d); // stop the app first
  await d.deleteOne();
  await log(req.uid, 'Removed deployment', label(d));
  res.json({ ok: true });
}));

export default router;