import * as k8s from '@kubernetes/client-node';

// On only inside a cluster, or when KUBE_ENABLED=true is set for local testing
export const enabled = Boolean(process.env.KUBERNETES_SERVICE_HOST) || process.env.KUBE_ENABLED === 'true';

let api;
function clients() {
  if (!api) {
    const config = new k8s.KubeConfig();
    config.loadFromDefault();
    api = {
      objects: k8s.KubernetesObjectApi.makeApiClient(config),
      apps: config.makeApiClient(k8s.AppsV1Api),
      core: config.makeApiClient(k8s.CoreV1Api),
    };
  }
  return api;
}

export const namespaceOf = d => `tenant-${d.owner}`;
export const appName = d => `app-${d._id}`;

// Creates the object, or updates it if it already exists
const save = spec => clients().objects.patch(
  spec, undefined, undefined, 'cloudharbor', true, k8s.PatchStrategy.ServerSideApply
);

const ignoreMissing = e => { if (e.code !== 404) throw e; };

export async function deploy(d) {
  const namespace = namespaceOf(d);
  const name = appName(d);
  const labels = { app: name, 'managed-by': 'cloudharbor' };
  // The last value wins if a variable name is repeated
  const env = [...new Map(d.env.map(e => [e.key, e.value]))].map(([key, value]) => ({ name: key, value }));

  await save({
    apiVersion: 'v1', kind: 'Namespace',
    metadata: {
      name: namespace,
      labels: { 'managed-by': 'cloudharbor', 'pod-security.kubernetes.io/enforce': 'baseline' },
    },
  });
  await save({
    apiVersion: 'v1', kind: 'ResourceQuota',
    metadata: { name: 'tenant-quota', namespace },
    spec: { hard: { pods: '20', 'limits.cpu': '10', 'limits.memory': '5Gi' } },
  });
  await save({
    apiVersion: 'networking.k8s.io/v1', kind: 'NetworkPolicy',
    metadata: { name: 'same-namespace-only', namespace },
    // The library spells "from" as "_from"; plain "from" is silently dropped
    spec: { podSelector: {}, policyTypes: ['Ingress'], ingress: [{ _from: [{ podSelector: {} }] }] },
  });
  await save({
    apiVersion: 'apps/v1', kind: 'Deployment',
    metadata: { name, namespace, labels },
    spec: {
      replicas: 1,
      selector: { matchLabels: { app: name } },
      template: {
        metadata: { labels },
        spec: {
          automountServiceAccountToken: false, // user apps get no cluster access
          containers: [{
            name: 'app',
            image: d.image,
            ports: [{ containerPort: d.port }],
            env,
            resources: {
              requests: { cpu: '50m', memory: '64Mi' },
              limits: { cpu: d.cpu, memory: d.memory },
            },
          }],
        },
      },
    },
  });
  await save({
    apiVersion: 'v1', kind: 'Service',
    metadata: { name, namespace, labels },
    spec: { selector: { app: name }, ports: [{ port: 80, targetPort: d.port }] },
  });
}

export async function remove(d) {
  const metadata = { name: appName(d), namespace: namespaceOf(d) };
  await clients().objects.delete({ apiVersion: 'apps/v1', kind: 'Deployment', metadata }).catch(ignoreMissing);
  await clients().objects.delete({ apiVersion: 'v1', kind: 'Service', metadata }).catch(ignoreMissing);
}

// Newest pod first
async function podsOf(d) {
  const list = await clients().core.listNamespacedPod({
    namespace: namespaceOf(d), labelSelector: `app=${appName(d)}`,
  });
  return list.items.sort((a, b) => b.metadata.creationTimestamp - a.metadata.creationTimestamp);
}

export async function status(d) {
  const pods = await podsOf(d);
  if (!pods.length) return { state: 'pending', restarts: 0, reason: 'No pod yet' };

  const pod = pods[0];
  const container = pod.status?.containerStatuses?.[0];
  const reason = container?.state?.waiting?.reason
    || container?.state?.terminated?.reason
    || pod.status?.conditions?.find(c => c.status === 'False')?.message
    || '';
  const failed = /BackOff|Err|Error|Invalid|OOMKilled/.test(reason);

  return {
    state: container?.ready ? 'running' : failed ? 'failed' : 'starting',
    restarts: container?.restartCount || 0,
    reason: container?.ready ? '' : reason,
  };
}

export async function logs(d) {
  const [pod] = await podsOf(d);
  if (!pod) return '';
  return clients().core.readNamespacedPodLog({
    namespace: namespaceOf(d), name: pod.metadata.name, tailLines: 100,
  });
}