import { Router } from 'express';
import { Project, Deployment } from '../models.js';
import { h, fail, pick, log } from '../lib/helpers.js';
import * as cluster from '../lib/k8s.js';

// Mounted at /api/projects
const router = Router();
const fields = ['name', 'repo'];

router.get('/', h(async (req, res) => {
  res.json(await Project.find({ owner: req.uid }).sort('-createdAt'));
}));

router.post('/', h(async (req, res) => {
  const project = await Project.create({ ...pick(req.body, fields), owner: req.uid });
  await log(req.uid, 'Created project', project.name);
  res.json(project);
}));

router.put('/:id', h(async (req, res) => {
  const project = await Project.findOneAndUpdate(
    { _id: req.params.id, owner: req.uid },
    pick(req.body, fields),
    { new: true, runValidators: true }
  );
  if (!project) fail(404, 'Project not found');
  await log(req.uid, 'Updated project', project.name);
  res.json(project);
}));

router.delete('/:id', h(async (req, res) => {
  const project = await Project.findOne({ _id: req.params.id, owner: req.uid });
  if (!project) fail(404, 'Project not found');

  // Stop the running apps first, so nothing is left behind in the cluster
  if (cluster.enabled) {
    const list = await Deployment.find({ project: project._id });
    for (const d of list) await cluster.remove(d);
  }

  await Deployment.deleteMany({ project: project._id });
  await project.deleteOne();
  await log(req.uid, 'Deleted project', project.name);
  res.json({ ok: true });
}));

export default router;