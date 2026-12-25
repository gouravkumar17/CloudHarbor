import express from 'express';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import client from 'prom-client';
import { User, Project, Deployment, Activity } from './models.js';

const { MONGO_URI, JWT_SECRET, PORT = 5000, COOKIE_SECURE } = process.env;
const LIMIT = 10; // deployments per tenant
const app = express();
app.set('trust proxy', 1); // real visitor IP behind Nginx
app.use(express.json({ limit: '100kb' })); // room for a small profile photo

client.collectDefaultMetrics();
const hits = new client.Counter({ name: 'http_requests_total', help: 'Requests', labelNames: ['method', 'status'] });
app.use((req, res, next) => {
  res.on('finish', () => hits.inc({ method: req.method, status: res.statusCode }));
  next();
});
app.get('/metrics', async (_, res) => res.type(client.register.contentType).send(await client.register.metrics()));

const h = fn => (req, res, next) => fn(req, res).catch(next);
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const pick = (o = {}, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k]]));
const log = (owner, action, target = '') => Activity.create({ owner, action, target }).catch(console.error);

// CSRF protection: other websites cannot add this header
app.use('/api', (req, res, next) => {
  if (req.method === 'GET' || req.get('x-requested-with') === 'cloudharbor') return next();
  res.status(403).json({ error: 'Request blocked. Refresh the page.' });
});

// Session cookie that page scripts cannot read
const cookie = { httpOnly: true, sameSite: 'strict', secure: COOKIE_SECURE === 'true', path: '/' };
const startSession = (res, user, remember) => {
  const token = jwt.sign({ id: user.id, v: user.sessionVersion, r: remember }, JWT_SECRET, { expiresIn: remember ? '30d' : '1d' });
  res.cookie('session', token, remember ? { ...cookie, maxAge: 30 * 24 * 3600 * 1000 } : cookie);
};
const readCookie = (req, name) =>
  req.headers.cookie?.split('; ').find(c => c.startsWith(name + '='))?.slice(name.length + 1);

// Rate limit for wrong passwords (kept in memory)
const attempts = new Map();
const WINDOW = 15 * 60 * 1000;
const limiter = key => {
  let t = attempts.get(key);
  if (!t || Date.now() >= t.until) t = { count: 0, until: Date.now() + WINDOW };
  if (t.count >= 5) fail(429, 'Too many wrong attempts. Try again in 15 minutes.');
  return {
    miss: () => attempts.set(key, { ...t, count: t.count + 1 }),
    clear: () => attempts.delete(key),
  };
};

// Public routes
app.post('/api/register', h(async (req, res) => {
  const { name, email, password } = req.body;
  if (typeof password !== 'string' || password.length < 8) fail(400, 'Use a password of at least 8 characters');
  const u = await User.create({ name, email, password: await bcrypt.hash(password, 10) });
  await log(u.id, 'Created account');
  startSession(res, u, false);
  res.json({ ok: true });
}));

app.post('/api/login', h(async (req, res) => {
  const email = String(req.body.email).trim().toLowerCase();
  const limit = limiter(req.ip + ' ' + email);
  const u = await User.findOne({ email });
  if (!u || !await bcrypt.compare(String(req.body.password), u.password)) {
    limit.miss();
    fail(401, 'Email or password is wrong');
  }
  limit.clear();
  await log(u.id, 'Signed in');
  startSession(res, u, Boolean(req.body.remember));
  res.json({ ok: true });
}));

app.post('/api/logout', (req, res) => {
  res.clearCookie('session', cookie);
  res.json({ ok: true });
});

// Everything below needs a login
app.use('/api', h(async (req, res) => {
  let session;
  try { session = jwt.verify(readCookie(req, 'session'), JWT_SECRET); }
  catch { fail(401, 'Please log in again'); }
  const u = await User.findById(session.id);
  if (!u || u.sessionVersion !== (session.v || 0)) fail(401, 'Please log in again');
  req.uid = u.id;
  req.user = u;
  req.remember = Boolean(session.r);
  req.next();
}));

// Account security
app.put('/api/password', h(async (req, res) => {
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

app.post('/api/logout-all', h(async (req, res) => {
  req.user.sessionVersion += 1;
  await req.user.save();
  await log(req.uid, 'Signed out of all devices');
  res.clearCookie('session', cookie);
  res.json({ ok: true });
}));

app.get('/api/activity', h(async (req, res) => res.json(
  await Activity.find({ owner: req.uid }).sort('-createdAt').limit(50)
)));

// Profile
const fields = ['name', 'headline', 'bio', 'github', 'linkedin', 'avatar'];
const hidden = '-password -sessionVersion';
app.get('/api/me', h(async (req, res) => res.json(await User.findById(req.uid).select(hidden))));
app.put('/api/me', h(async (req, res) => {
  const u = await User.findByIdAndUpdate(req.uid, pick(req.body, fields), { new: true, runValidators: true }).select(hidden);
  await log(req.uid, 'Updated profile');
  res.json(u);
}));

// Projects
app.get('/api/projects', h(async (req, res) => res.json(await Project.find({ owner: req.uid }).sort('-createdAt'))));

app.post('/api/projects', h(async (req, res) => {
  const p = await Project.create({ ...pick(req.body, ['name', 'repo']), owner: req.uid });
  await log(req.uid, 'Created project', p.name);
  res.json(p);
}));

app.put('/api/projects/:id', h(async (req, res) => {
  const p = await Project.findOneAndUpdate(
    { _id: req.params.id, owner: req.uid },
    pick(req.body, ['name', 'repo']),
    { new: true, runValidators: true }
  );
  if (!p) fail(404, 'Project not found');
  await log(req.uid, 'Updated project', p.name);
  res.json(p);
}));

app.delete('/api/projects/:id', h(async (req, res) => {
  const p = await Project.findOneAndDelete({ _id: req.params.id, owner: req.uid });
  if (!p) fail(404, 'Project not found');
  await Deployment.deleteMany({ project: p._id });
  await log(req.uid, 'Deleted project', p.name);
  res.json({ ok: true });
}));

// Deployments
const settings = ['image', 'branch', 'port', 'env', 'cpu', 'memory'];

const snapshot = d => ({
  number: d.revision, image: d.image, branch: d.branch, port: d.port, cpu: d.cpu, memory: d.memory,
  env: d.env.map(e => ({ key: e.key, value: e.value })), savedAt: d.updatedAt,
});
const state = d => JSON.stringify([d.image, d.branch, d.port, d.cpu, d.memory, d.env.map(e => [e.key, e.value])]);
const label = d => `${d.project?.name}: ${d.image}`;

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

app.get('/api/deployments', h(async (req, res) => res.json(
  await Deployment.find({ owner: req.uid }).select('-history').populate('project', 'name').sort('-createdAt')
)));

app.post('/api/deployments', h(async (req, res) => {
  const p = await Project.findOne({ _id: req.body.project, owner: req.uid });
  if (!p) fail(404, 'Project not found');
  if (await Deployment.countDocuments({ owner: req.uid }) >= LIMIT) fail(403, `You can have ${LIMIT} deployments at most`);
  const d = await Deployment.create({ ...pick(req.body, ['project', ...settings]), owner: req.uid });
  await log(req.uid, 'Created deployment', `${p.name}: ${d.image}`);
  res.json(d);
}));

app.get('/api/deployments/:id', h(async (req, res) => res.json(await findOwn(req))));

app.put('/api/deployments/:id', h(async (req, res) => {
  res.json(await apply(await findOwn(req), pick(req.body, settings), 'Updated deployment'));
}));

app.post('/api/deployments/:id/rollback/:number', h(async (req, res) => {
  const d = await findOwn(req);
  const old = d.history.find(r => r.number === Number(req.params.number));
  if (!old) fail(404, 'Revision not found');
  res.json(await apply(d, pick(old.toObject(), settings), 'Rolled back deployment'));
}));

app.delete('/api/deployments/:id', h(async (req, res) => {
  const d = await findOwn(req);
  await d.deleteOne();
  await log(req.uid, 'Removed deployment', label(d));
  res.json({ ok: true });
}));

// Errors
const clean = err => {
  if (err.name === 'CastError') return `Invalid value for ${err.path}`;
  const messages = Object.values(err.errors).map(e =>
    e.name === 'CastError' ? `Invalid value for ${e.path}` : e.message.replace(/^Validation failed: [\w.]+: /, '')
  );
  return [...new Set(messages)].join('. ');
};

app.use((err, req, res, next) => {
  if (err.code === 11000) return res.status(409).json({ error: 'That email already has an account' });
  if (['ValidationError', 'CastError'].includes(err.name)) return res.status(400).json({ error: clean(err) });
  const status = err.status || 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? 'Server error. Try again.' : err.message });
});

if (!JWT_SECRET) throw new Error('Set JWT_SECRET in server/.env');
await mongoose.connect(MONGO_URI);
app.listen(PORT, () => console.log(`API on http://localhost:${PORT}`));