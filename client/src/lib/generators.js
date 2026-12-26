// Builds starter deployment files from a few choices

export const stacks = {
  node: { name: 'Node.js API', port: 3000, command: 'node index.js' },
  react: { name: 'React (Vite)', port: 80, command: '' },
  python: { name: 'Python', port: 8000, command: 'python app.py' },
};

const cmd = command => JSON.stringify(command.trim().split(/\s+/));

const dockerfiles = {
  node: ({ node, port, command }) => `FROM node:${node}-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
ENV NODE_ENV=production
ENV PORT=${port}
USER node
EXPOSE ${port}
CMD ${cmd(command)}
`,

  react: ({ node }) => `# Stage 1: build the app
FROM node:${node}-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# Stage 2: serve it with Nginx
FROM nginx:alpine
RUN printf 'server { listen 80; root /usr/share/nginx/html; location / { try_files $uri /index.html; } }\\n' > /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
`,

  python: ({ port, command }) => `FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
ENV PORT=${port}
RUN useradd --create-home appuser
USER appuser
EXPOSE ${port}
CMD ${cmd(command)}
`,
};

const ignore = {
  node: ['node_modules', 'npm-debug.log'],
  react: ['node_modules', 'dist', 'npm-debug.log'],
  python: ['__pycache__', '*.pyc', '.venv'],
};

export function generate(stack, options) {
  return {
    'Dockerfile': dockerfiles[stack](options),

    '.dockerignore': [...ignore[stack], '.git', '.env', '.env.*', '!.env.example'].join('\n') + '\n',

    'docker-compose.yml': `services:
  app:
    build: .
    ports:
      - "${stack === 'react' ? 8080 : options.port}:${options.port}"
    restart: unless-stopped
`,

    'ci.yml': `# Save as .github/workflows/ci.yml
name: CI
on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
      - name: Build Docker image
        run: docker build -t app .
`,
  };
}