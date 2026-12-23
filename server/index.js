import express from 'express';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import client from 'prom-client';
import { User, Project, Deployment } from './models.js';

const { MONGO_URI, JWT_SECRET, PORT = 5000 } = process.env;
const LIMIT = 10; // deployments per tenant
const app = express();
app.use(express.json({ limit: '50kb' }));

client.collectDefaultMetrics();
const hits = new client.Counter({ name: 'http_requests_total', help: 'Requests', labelNames: ['method', 'status'] });
app.use((req, res, next) => {
  res.on('finish', () => hits.inc({ method: req.method, status: res.statusCode }));
  next();
});
app.get('/metrics', async (_, res) => res.type(client.register.contentType).send(await client.register.metrics()));

const h = fn => (req, res, next) => fn(req, res).catch(next);
const fail = (status, message) => { throw Object.assign(new Error(message), { status }); };
const token = u => jwt.sign({ id: u.id }, JWT_SECRET, { expiresIn: '7d' });
const pick = (o = {}, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k]]));

// Auth (public)
app.post('/api/register', h(async (req, res) => {
  const { name, email, password } = req.body;
  if (typeof password !== 'string' || password.length < 8) fail(400, 'Use a password of at least 8 characters');
  const u = await User.create({ name, email, password: await bcrypt.hash(password, 10) });
  res.json({ token: token(u) });
}));

app.post('/api/login', h(async (req, res) => {
  const u = await User.findOne({ email: String(req.body.email).toLowerCase() });
  if (!u || !await bcrypt.compare(String(req.body.password), u.password)) fail(401, 'Email or password is wrong');
  res.json({ token: token(u) });
}));

// Everything below needs a login
app.use('/api', (req, res, next) => {
  try {
    req.uid = jwt.verify(req.headers.authorization?.split(' ')[1], JWT_SECRET).id;
    next();
  } catch {
    res.status(401).json({ error: 'Please log in again' });
  }
});

// Profile
const fields = ['name', 'headline', 'bio', 'github', 'linkedin'];
app.get('/api/me', h(async (req, res) => res.json(await User.findById(req.uid).select('-password'))));
app.put('/api/me', h(async (req, res) => res.json(
  await User.findByIdAndUpdate(req.uid, pick(req.body, fields), { new: true, runValidators: true }).select('-password')
)));

// Projects
app.get('/api/projects', h(async (req, res) => res.json(await Project.find({ owner: req.uid }).sort('-createdAt'))));

app.post('/api/projects', h(async (req, res) => res.json(
  await Project.create({ ...pick(req.body, ['name', 'repo']), owner: req.uid })
)));

app.put('/api/projects/:id', h(async (req, res) => {
  const p = await Project.findOneAndUpdate(
    { _id: req.params.id, owner: req.uid },
    pick(req.body, ['name', 'repo']),
    { new: true, runValidators: true }
  );
  if (!p) fail(404, 'Project not found');
  res.json(p);
}));

app.delete('/api/projects/:id', h(async (req, res) => {
  const p = await Project.findOneAndDelete({ _id: req.params.id, owner: req.uid });
  if (!p) fail(404, 'Project not found');
  await Deployment.deleteMany({ project: p._id });
  res.json({ ok: true });
}));

// Deployments
const settings = ['image', 'branch', 'port', 'env', 'cpu', 'memory'];

app.get('/api/deployments', h(async (req, res) => res.json(
  await Deployment.find({ owner: req.uid }).populate('project', 'name').sort('-createdAt')
)));

app.post('/api/deployments', h(async (req, res) => {
  if (!await Project.exists({ _id: req.body.project, owner: req.uid })) fail(404, 'Project not found');
  if (await Deployment.countDocuments({ owner: req.uid }) >= LIMIT) fail(403, `You can have ${LIMIT} deployments at most`);
  res.json(await Deployment.create({ ...pick(req.body, ['project', ...settings]), owner: req.uid }));
}));

app.get('/api/deployments/:id', h(async (req, res) => {
  const d = await Deployment.findOne({ _id: req.params.id, owner: req.uid }).populate('project', 'name');
  if (!d) fail(404, 'Deployment not found');
  res.json(d);
}));

app.put('/api/deployments/:id', h(async (req, res) => {
  const d = await Deployment.findOneAndUpdate(
    { _id: req.params.id, owner: req.uid },
    pick(req.body, settings),
    { new: true, runValidators: true }
  ).populate('project', 'name');
  if (!d) fail(404, 'Deployment not found');
  res.json(d);
}));

app.delete('/api/deployments/:id', h(async (req, res) => {
  await Deployment.deleteOne({ _id: req.params.id, owner: req.uid });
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