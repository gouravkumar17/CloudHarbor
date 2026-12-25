import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User, Activity } from '../models.js';
import { h, fail, pick, log } from '../lib/helpers.js';
import { startSession, endSession, limiter } from '../middleware/security.js';

const router = Router();
const fields = ['name', 'headline', 'bio', 'github', 'linkedin', 'avatar'];
const hidden = '-password -sessionVersion';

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

export default router;