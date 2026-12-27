import { Router } from 'express';
import { h, fail, log } from '../lib/helpers.js';
import { parseTarget } from '../lib/probe.js';
import { Monitor, runCheck } from '../lib/monitor.js';

// Mounted at /api/monitors
const router = Router();
const LIMIT = 5;
const WAIT = 30 * 1000;

const findOwn = async req => {
  const monitor = await Monitor.findOne({ _id: req.params.id, owner: req.uid });
  if (!monitor) fail(404, 'Monitor not found');
  return monitor;
};

router.get('/', h(async (req, res) => {
  res.json(await Monitor.find({ owner: req.uid }).sort('-createdAt'));
}));

router.post('/', h(async (req, res) => {
  const url = parseTarget(req.body.url);
  if (!url) fail(400, 'Use a public website address, like https://example.com');
  if (await Monitor.countDocuments({ owner: req.uid }) >= LIMIT) fail(403, `You can have ${LIMIT} monitors at most`);

  const monitor = await Monitor.create({ owner: req.uid, name: req.body.name, url: url.href });
  await log(req.uid, 'Added uptime monitor', monitor.name);
  res.json(await runCheck(monitor)); // show a first result right away
}));

router.post('/:id/check', h(async (req, res) => {
  const monitor = await findOwn(req);
  const last = monitor.checks.at(-1);
  if (last && Date.now() - last.at < WAIT) fail(429, 'Checked just now. Wait 30 seconds.');
  res.json(await runCheck(monitor));
}));

router.delete('/:id', h(async (req, res) => {
  const monitor = await findOwn(req);
  await monitor.deleteOne();
  await log(req.uid, 'Removed uptime monitor', monitor.name);
  res.json({ ok: true });
}));

export default router;