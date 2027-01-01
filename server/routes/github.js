import { Router } from 'express';
import { h, fail } from '../lib/helpers.js';
import { analyze } from '../lib/analyze.js';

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
  if (res.status === 409) fail(400, 'This repository is empty.');
  if (res.status === 403 || res.status === 429) fail(429, 'GitHub limit reached. Try again later.');
  if (!res.ok) fail(502, 'GitHub returned an error. Try again.');
  return res.json();
};

// Saves answers for 10 minutes to stay within GitHub's limit
const cached = async (key, load) => {
  const saved = cache.get(key);
  if (saved && Date.now() < saved.until) return saved.data;
  const data = await load();
  if (cache.size > 200) cache.clear();
  cache.set(key, { data, until: Date.now() + TEN_MINUTES });
  return data;
};

// File list of the default branch, and a way to read one file
const openRepo = async (owner, name) => {
  const base = `/repos/${owner}/${name}`;
  const { default_branch: branch } = await github(base);
  const tree = await github(`${base}/git/trees/${encodeURIComponent(branch)}?recursive=1`);

  const files = tree.tree
    .filter(f => f.type === 'blob' && !f.path.split('/').includes('node_modules'))
    .map(f => f.path);

  const read = async path => {
    const url = `${base}/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${encodeURIComponent(branch)}`;
    const file = await github(url);
    return Buffer.from(file.content || '', 'base64').toString('utf8');
  };

  return { branch, files, read, truncated: Boolean(tree.truncated) };
};

// Used by the /analyze API and by builds
export const analyzeRepo = async url => {
  const { owner, name } = parse(url);
  const analysis = await cached(`analyze ${owner}/${name}`.toLowerCase(), async () => {
    const { branch, files, read } = await openRepo(owner, name);
    return { branch, ...await analyze(files, read) };
  });
  return { owner, name, analysis };
};

router.get('/', h(async (req, res) => {
  const { owner, name } = parse(req.query.repo);

  res.json(await cached(`info ${owner}/${name}`.toLowerCase(), async () => {
    const repo = await github(`/repos/${owner}/${name}`);
    const branches = await github(`/repos/${owner}/${name}/branches?per_page=100`);
    return {
      name: repo.name,
      description: repo.description || '',
      language: repo.language || 'Unknown',
      stars: repo.stargazers_count,
      defaultBranch: repo.default_branch,
      branches: branches.map(b => b.name),
    };
  }));
}));

// What the repo contains and how to build it
router.get('/analyze', h(async (req, res) => {
  res.json((await analyzeRepo(req.query.repo)).analysis);
}));

router.get('/check', h(async (req, res) => {
  const { owner, name } = parse(req.query.repo);

  res.json(await cached(`check ${owner}/${name}`.toLowerCase(), async () => {
    const { branch, files, read, truncated } = await openRepo(owner, name);
    const named = pattern => files.filter(path => pattern.test(path.split('/').pop()));
    const readSome = paths => Promise.all(paths.slice(0, 3).map(read));

    const dockerfiles = named(/^Dockerfile$/);
    const envFiles = named(/^\.env(\..+)?$/).filter(p => !/(example|sample|template)$/i.test(p));
    const [dockerText, ignoreText] = await Promise.all([readSome(dockerfiles), readSome(named(/^\.gitignore$/))]);

    const ports = [...new Set(dockerText.flatMap(text =>
      [...text.matchAll(/^\s*EXPOSE\s+(\d+)/gim)].map(m => m[1])))];
    const ignoresEnv = ignoreText.some(text => /^\s*(\*\*\/)?\/?(\.env\*?|\*\.env)\s*$/m.test(text));

    const check = (title, ok, points, good, fix) => ({ title, ok, points, detail: ok ? good : fix });
    const checks = [
      check('Dockerfile', dockerfiles.length > 0, 30,
        `Found: ${dockerfiles.join(', ')}`, 'Add a Dockerfile so your app can be built into an image.'),
      check('No secret files', envFiles.length === 0, 25,
        'No .env file found on the default branch.',
        `Remove ${envFiles.join(', ')} from Git and change every password or key inside. Old commits still contain them.`),
      check('.env is ignored', ignoresEnv, 10,
        '.gitignore lists .env.', 'Add .env to your .gitignore file.'),
      check('Port declared', ports.length > 0, 10,
        `Exposed port: ${ports.join(', ')}`, 'Add an EXPOSE line to your Dockerfile.'),
      check('.dockerignore', named(/^\.dockerignore$/).length > 0, 10,
        'Found.', 'Add a .dockerignore to keep node_modules and secrets out of the image.'),
      check('README', named(/^readme(\.md)?$/i).length > 0, 10,
        'Found.', 'Add a README that explains how to run the project.'),
      check('CI workflow', files.some(p => /^\.github\/workflows\/.+\.ya?ml$/.test(p)), 5,
        'GitHub Actions workflow found.', 'Add a workflow to build and test on every push.'),
    ];

    return {
      branch,
      truncated,
      score: checks.reduce((sum, c) => sum + (c.ok ? c.points : 0), 0),
      checks,
    };
  }));
}));

export default router;