// Reads a repo's files and decides how to build and run it. No user input needed.
// files: list of paths in the repo. read(path): returns the text of a file.

const skip = /(^|\/)(node_modules|dist|build|examples?|tests?)\//;
const join = (dir, name) => (dir ? `${dir}/${name}` : name);
const serverLibs = ['express', 'fastify', 'koa', '@nestjs/core', '@hapi/hapi'];

// If the lock file does not match package.json, fall back to a normal install
const install = (files, dir) => files.includes(join(dir, 'package-lock.json'))
  ? 'npm ci || npm install --legacy-peer-deps'
  : 'npm install';

const nodeImage = ({ install, build, command, port }) => `FROM node:24-alpine
WORKDIR /app
COPY package*.json ./
RUN ${install}
COPY . .
${build ? 'RUN npm run build\n' : ''}ENV NODE_ENV=production
ENV PORT=${port}
RUN chown -R node:node /app
USER node
EXPOSE ${port}
CMD ${JSON.stringify(command)}
`;

const spa = "printf 'server { listen 80; root /usr/share/nginx/html; location / { try_files $uri $uri/ /index.html; } }\\n' > /etc/nginx/conf.d/default.conf";

const staticImage = ({ install, output }) => `FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN ${install}
COPY . .
RUN npm run build

FROM nginx:stable-alpine
RUN ${spa}
COPY --from=build /app/${output} /usr/share/nginx/html
EXPOSE 80
`;

const htmlImage = `FROM nginx:stable-alpine
COPY . /usr/share/nginx/html
EXPOSE 80
`;

const hidden = ['PORT', 'NODE_ENV', 'DEV', 'PROD', 'MODE', 'PUBLIC_URL'];

// Variable names the app expects, so the user only has to fill in values
function envNames(example, ...code) {
  const names = new Set();
  for (const m of example.matchAll(/^\s*([A-Z][A-Z0-9_]+)\s*=/gm)) names.add(m[1]);
  for (const text of code) {
    for (const m of text.matchAll(/(?:process\.env|import\.meta\.env)\.([A-Z][A-Z0-9_]+)/g)) names.add(m[1]);
  }
  return [...names].filter(n => !hidden.includes(n));
}

// React apps usually read their settings in files like api.js or config.js
const settingsFiles = (files, dir) => files
  .filter(f => f.startsWith(join(dir, 'src/')) && /(api|axios|config|client|socket)[^/]*\.[jt]sx?$/i.test(f))
  .slice(0, 6);

async function service(files, read, dir) {
  const has = name => files.includes(join(dir, name));
  const text = async name => (has(name) ? read(join(dir, name)) : '');
  const name = dir ? dir.split('/').pop().toLowerCase().replace(/[^a-z0-9]+/g, '-') : 'app';
  const example = await text('.env.example');

  let pkg;
  try { pkg = JSON.parse(await text('package.json')); }
  catch { return { name, dir, problem: 'package.json is not valid JSON' }; }

  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const scripts = pkg.scripts || {};
  const base = { name, dir, env: envNames(example) };

  // The repo's own Dockerfile wins
  if (has('Dockerfile')) {
    const port = Number((await text('Dockerfile')).match(/^\s*EXPOSE\s+(\d+)/im)?.[1]) || 3000;
    return { ...base, type: 'docker', port, dockerfile: null };
  }

  if (deps.next) {
    return { ...base, type: 'next', port: 3000, dockerfile: nodeImage({
      install: install(files, dir), build: true, command: ['npm', 'start'], port: 3000,
    }) };
  }

  const isServer = serverLibs.some(lib => deps[lib]);
  if (!isServer && (deps.vite || deps['react-scripts'])) {
    if (!scripts.build) return { name, dir, problem: 'No build script in package.json' };
    const output = deps['react-scripts'] ? 'build' : 'dist';
    const code = await Promise.all(settingsFiles(files, dir).map(read));
    return { ...base, env: envNames(example, ...code), type: 'static', port: 80,
      dockerfile: staticImage({ install: install(files, dir), output }) };
  }

  const entry = [pkg.main, 'server.js', 'index.js', 'app.js', 'src/server.js', 'src/index.js']
    .find(f => f && has(f));
  if (!scripts.start && !entry) return { name, dir, problem: 'No start script or server file found' };

  const code = entry ? await read(join(dir, entry)) : '';
  // Use the port written in the code, if there is one
  const port = Number(code.match(/PORT\s*(?:\|\||\?\?)\s*['"]?(\d{2,5})/)?.[1]
    || code.match(/\.listen\(\s*(\d{2,5})/)?.[1]) || 3000;

  return { ...base, env: envNames(example, code), type: 'node', port, dockerfile: nodeImage({
    install: install(files, dir),
    build: Boolean(scripts.build),
    command: scripts.start ? ['npm', 'start'] : ['node', entry],
    port,
  }) };
}

export async function analyze(files, read) {
  const list = files.filter(f => !skip.test(f));
  let dirs = list
    .filter(f => /(^|\/)package\.json$/.test(f) && f.split('/').length <= 3)
    .map(f => f.split('/').slice(0, -1).join('/'));

  // A root package.json that only drives subfolders is not an app of its own
  if (dirs.includes('') && dirs.length > 1) dirs = dirs.filter(Boolean);

  if (!dirs.length) {
    if (list.includes('index.html')) {
      return { services: [{ name: 'app', dir: '', type: 'html', port: 80, env: [], dockerfile: htmlImage }], problems: [] };
    }
    return { services: [], problems: ['Only Node.js, React, Next.js and plain HTML repos are supported for now'] };
  }

  const found = await Promise.all(dirs.slice(0, 3).map(dir => service(list, read, dir)));
  return {
    services: found.filter(s => !s.problem),
    problems: found.filter(s => s.problem).map(s => `${s.dir || 'root'}: ${s.problem}`),
  };
}