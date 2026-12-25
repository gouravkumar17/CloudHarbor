import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models.js';
import { h, fail, log } from '../lib/helpers.js';
import { startSession, endSession, limiter } from '../middleware/security.js';

const router = Router();

router.post('/register', h(async (req, res) => {
  const { name, email, password } = req.body;
  if (typeof password !== 'string' || password.length < 8) fail(400, 'Use a password of at least 8 characters');

  const user = await User.create({ name, email, password: await bcrypt.hash(password, 10) });
  await log(user.id, 'Created account');
  startSession(res, user, false);
  res.json({ ok: true });
}));

router.post('/login', h(async (req, res) => {
  const email = String(req.body.email).trim().toLowerCase();
  const limit = limiter(req.ip + ' ' + email);
  const user = await User.findOne({ email });

  if (!user || !await bcrypt.compare(String(req.body.password), user.password)) {
    limit.miss();
    fail(401, 'Email or password is wrong');
  }

  limit.clear();
  await log(user.id, 'Signed in');
  startSession(res, user, Boolean(req.body.remember));
  res.json({ ok: true });
}));

router.post('/logout', (req, res) => {
  endSession(res);
  res.json({ ok: true });
});

export default router;