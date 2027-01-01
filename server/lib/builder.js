import * as k8s from '@kubernetes/client-node';

const NAMESPACE = 'builds';
const PUSH_TO = 'registry.builds:5000';  // address used by the build pod
const PULL_FROM = 'localhost:30500';     // address used by the node

let api;
function clients() {
  if (!api) {
    const config = new k8s.KubeConfig();
    config.loadFromDefault();
    api = {
      objects: k8s.KubernetesObjectApi.makeApiClient(config),
      batch: config.makeApiClient(k8s.BatchV1Api),
      core: config.makeApiClient(k8s.CoreV1Api),
    };
  }
  return api;
}

const save = spec => clients().objects.patch(
  spec, undefined, undefined, 'cloudharbor', true, k8s.PatchStrategy.ServerSideApply
);

const clean = text => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'app';

// Starts a build Job. repo must already be checked as a github.com URL.
export async function startBuild({ owner, repo, branch, service }) {
  const { dir, name, dockerfile } = service;
  if (dir.split('/').includes('..') || branch.startsWith('-')) throw new Error('Invalid folder or branch');

  const id = `build-${String(owner).slice(-6)}-${name.slice(0, 20)}-${Date.now().toString(36)}`;
  const path = `${owner}/${clean(repo.split('/').pop().replace(/\.git$/, ''))}-${clean(name)}:${Date.now().toString(36)}`;
  const source = dir ? `/src/${dir}` : '/src';

  // A generated Dockerfile is passed in; otherwise the repo's own one is used
  if (dockerfile) {
    await save({
      apiVersion: 'v1', kind: 'ConfigMap',
      metadata: { name: id, namespace: NAMESPACE },
      data: { Dockerfile: dockerfile },
    });
  }

  await save({
    apiVersion: 'batch/v1', kind: 'Job',
    metadata: { name: id, namespace: NAMESPACE, labels: { owner: String(owner) } },
    spec: {
      backoffLimit: 0,
      activeDeadlineSeconds: 900,
      ttlSecondsAfterFinished: 3600,
      template: {
        spec: {
          restartPolicy: 'Never',
          automountServiceAccountToken: false,
          securityContext: { fsGroup: 1000 },
          initContainers: [{
            name: 'clone',
            image: 'alpine/git',
            securityContext: { runAsUser: 1000 },
            args: ['clone', '--depth', '1', '--branch', branch, '--', repo, '/src'],
            volumeMounts: [{ name: 'src', mountPath: '/src' }],
          }],
          containers: [{
            name: 'build',
            image: 'moby/buildkit:rootless',
            command: ['buildctl-daemonless.sh'],
            args: [
              'build', '--frontend=dockerfile.v0',
              `--local=context=${source}`,
              `--local=dockerfile=${dockerfile ? '/dockerfile' : source}`,
              `--output=type=image,name=${PUSH_TO}/${path},push=true,registry.insecure=true`,
            ],
            env: [{ name: 'BUILDKITD_FLAGS', value: '--oci-worker-no-process-sandbox' }],
            securityContext: {
              runAsUser: 1000, runAsGroup: 1000,
              seccompProfile: { type: 'Unconfined' },
              appArmorProfile: { type: 'Unconfined' },
            },
            resources: { requests: { cpu: '200m', memory: '512Mi' }, limits: { memory: '2Gi' } },
            volumeMounts: [
              { name: 'src', mountPath: '/src' },
              ...(dockerfile ? [{ name: 'dockerfile', mountPath: '/dockerfile' }] : []),
            ],
          }],
          volumes: [
            { name: 'src', emptyDir: {} },
            ...(dockerfile ? [{ name: 'dockerfile', configMap: { name: id } }] : []),
          ],
        },
      },
    },
  });

  return { id, image: `${PULL_FROM}/${path}` };
}

// 'running', 'success' or 'failed', only for the owner's own builds
export async function buildStatus(id, owner) {
  const job = await clients().batch.readNamespacedJob({ name: id, namespace: NAMESPACE });
  if (job.metadata.labels?.owner !== String(owner)) throw Object.assign(new Error('Not found'), { code: 404 });
  if (job.status?.succeeded) return 'success';
  return job.status?.failed ? 'failed' : 'running';
}

// Clone output followed by build output
export async function buildLogs(id) {
  const { items } = await clients().core.listNamespacedPod({ namespace: NAMESPACE, labelSelector: `job-name=${id}` });
  if (!items.length) return '';
  const read = container => clients().core
    .readNamespacedPodLog({ name: items[0].metadata.name, namespace: NAMESPACE, container, tailLines: 100 })
    .catch(() => ''); // the container may not have started yet
  const [clone, build] = await Promise.all([read('clone'), read('build')]);
  return [clone, build].filter(Boolean).join('\n');
}