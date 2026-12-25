import { Router } from 'express';
import { Project, Deployment } from '../models.js';
import { h, fail, pick, log } from '../lib/helpers.js';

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
  res.json(d);
}));

router.get('/:id', h(async (req, res) => {
  res.json(await findOwn(req));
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
  await d.deleteOne();
  await log(req.uid, 'Removed deployment', label(d));
  res.json({ ok: true });
}));

export default router;