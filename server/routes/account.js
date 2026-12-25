import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User, Activity } from '../models.js';
import { h, fail, pick, log } from '../lib/helpers.js';
import { startSession, endSession, limiter } from '../middleware/security.js';

const router = Router();
const fields = ['name', 'headline', 'bio', 'github', 'linkedin', 'avatar'];
const hidden = '-password -sessionVersion';
const DAY = 24 * 3600 * 1000;

// Falls back to UTC if the browser sends an unknown timezone
const safeZone = zone => {
  try {
    return new Intl.DateTimeFormat('en', { timeZone: String(zone) }).resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
};

const dayOf = timezone => ({ $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone } });

// Profile
router.get('/me', h(async (req, res) => {
  res.json(await User.findById(req.uid).select(hidden));
}));

router.put('/me', h(async (req, res) => {
  const user = await User.findByIdAndUpdate(req.uid, pick(req.body, fields), { new: true, runValidators: true })
    .select(hidden);
  await log(req.uid, 'Updated profile');
  res.json(user);
}));

// Password
router.put('/password', h(async (req, res) => {
  const { current, password } = req.body;
  const limit = limiter('password ' + req.uid);

  if (!await bcrypt.compare(String(current), req.user.password)) {
    limit.miss();
    fail(400, 'Current password is wrong');
  }
  if (typeof password !== 'string' || password.length < 8) fail(400, 'Use a new password of at least 8 characters');

  limit.clear();
  req.user.password = await bcrypt.hash(password, 10);
  req.user.sessionVersion += 1;
  await req.user.save();
  await log(req.uid, 'Changed password');
  startSession(res, req.user, req.remember); // keep this device signed in
  res.json({ ok: true });
}));

// Sessions
router.post('/logout-all', h(async (req, res) => {
  req.user.sessionVersion += 1;
  await req.user.save();
  await log(req.uid, 'Signed out of all devices');
  endSession(res);
  res.json({ ok: true });
}));

// Activity log
router.get('/activity', h(async (req, res) => {
  res.json(await Activity.find({ owner: req.uid }).sort('-createdAt').limit(50));
}));

// Number of actions on each day of the past year
router.get('/calendar', h(async (req, res) => {
  const timezone = safeZone(req.query.tz || 'UTC');
  const rows = await Activity.aggregate([
    { $match: { owner: req.user._id, createdAt: { $gte: new Date(Date.now() - 371 * DAY) } } },
    { $group: { _id: dayOf(timezone), count: { $sum: 1 } } },
  ]);
  res.json(Object.fromEntries(rows.map(r => [r._id, r.count])));
}));

// Actions per day and per type, for the graphs
router.get('/insights', h(async (req, res) => {
  const timezone = safeZone(req.query.tz || 'UTC');
  const days = [7, 30, 90].includes(Number(req.query.days)) ? Number(req.query.days) : 30;
  const rows = await Activity.aggregate([
    { $match: { owner: req.user._id, createdAt: { $gte: new Date(Date.now() - (days + 1) * DAY) } } },
    { $group: { _id: { day: dayOf(timezone), action: '$action' }, count: { $sum: 1 } } },
  ]);
  res.json(rows.map(r => ({ day: r._id.day, action: r._id.action, count: r.count })));
}));

export default router;