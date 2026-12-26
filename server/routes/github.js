import { Router } from 'express';
import { h, fail } from '../lib/helpers.js';

// Mounted at /api/github
const router = Router();
const cache = new Map();
const TEN_MINUTES = 10 * 60 * 1000;

// Only github.com links are accepted, so the server never calls any other address
const parse = url => {
  const match = String(url).trim()
    .match(/^https:\/\/github\.com\/([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/);
  if (!match || /^\.+$/.test(match[2])) fail(400, 'Use a link like https://github.com/you/app');
  return { owner: match[1], name: match[2] };
};

const github = async path => {
  const res = await fetch('https://api.github.com' + path, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'CloudHarbor' },
    signal: AbortSignal.timeout(8000),
  }).catch(() => fail(502, 'Could not reach GitHub. Try again.'));

  if (res.status === 404) fail(404, 'Repository not found. Private repos are not supported.');
  if (res.status === 403 || res.status === 429) fail(429, 'GitHub limit reached. Try again later.');
  if (!res.ok) fail(502, 'GitHub returned an error. Try again.');
  return res.json();
};

router.get('/', h(async (req, res) => {
  const { owner, name } = parse(req.query.repo);
  const key = `${owner}/${name}`.toLowerCase();

  const saved = cache.get(key);
  if (saved && Date.now() < saved.until) return res.json(saved.data);

  const repo = await github(`/repos/${owner}/${name}`);
  const branches = await github(`/repos/${owner}/${name}/branches?per_page=100`);

  const data = {
    name: repo.name,
    description: repo.description || '',
    language: repo.language || 'Unknown',
    stars: repo.stargazers_count,
    defaultBranch: repo.default_branch,
    branches: branches.map(b => b.name),
  };

  if (cache.size > 200) cache.clear(); // keep memory small
  cache.set(key, { data, until: Date.now() + TEN_MINUTES });
  res.json(data);
}));

export default router;