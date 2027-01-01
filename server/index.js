import express from 'express';
import mongoose from 'mongoose';
import { csrf, requireLogin } from './middleware/security.js';
import { errorHandler } from './middleware/errors.js';
import { startMonitoring } from './lib/monitor.js';
import { measure, metricsPage } from './lib/metrics.js';
import auth from './routes/auth.js';
import account from './routes/account.js';
import projects from './routes/projects.js';
import deployments from './routes/deployments.js';
import github from './routes/github.js';
import monitors from './routes/monitors.js';
import builds from './routes/builds.js';

const { MONGO_URI, JWT_SECRET, PORT = 5000 } = process.env;
if (!JWT_SECRET) throw new Error('Set JWT_SECRET in server/.env');

const app = express();
app.set('trust proxy', 1); // real visitor IP behind Nginx
app.use(express.json({ limit: '100kb' })); // room for a small profile photo

// Prometheus metrics
app.use(measure);
app.get('/metrics', metricsPage);

// Public routes
app.use('/api', csrf);
app.use('/api', auth);

// Everything below needs a login
app.use('/api', requireLogin);
app.use('/api', account);
app.use('/api/projects', projects);
app.use('/api/deployments', deployments);
app.use('/api/github', github);
app.use('/api/monitors', monitors);
app.use('/api/builds', builds);

app.use(errorHandler);

await mongoose.connect(MONGO_URI);
app.listen(PORT, () => console.log(`API on http://localhost:${PORT}`));
startMonitoring();