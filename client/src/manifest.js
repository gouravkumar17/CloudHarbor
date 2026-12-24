// Builds Kubernetes YAML from a saved deployment
const q = value => JSON.stringify(String(value)); // safe YAML string

const slug = text => {
  const s = text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  return /^[a-z]/.test(s) ? s : 'app-' + s;
};

export function manifest(d) {
  const ns = 'tenant-' + d.owner;
  const name = slug(d.project?.name || 'app').replace(/-+$/, '') + '-' + d._id.slice(-4);
  const env = d.env.length
    ? '\n          env:\n' + d.env.map(e => `            - name: ${e.key}\n              value: ${q(e.value)}`).join('\n')
    : '';

  return `apiVersion: v1
kind: Namespace
metadata:
  name: ${ns}
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: ${name}
  namespace: ${ns}
spec:
  replicas: 1
  selector:
    matchLabels:
      app: ${name}
  template:
    metadata:
      labels:
        app: ${name}
    spec:
      containers:
        - name: app
          image: ${q(d.image)}
          ports:
            - containerPort: ${d.port}
          resources:
            limits:
              cpu: ${d.cpu}
              memory: ${d.memory}${env}
---
apiVersion: v1
kind: Service
metadata:
  name: ${name}
  namespace: ${ns}
spec:
  selector:
    app: ${name}
  ports:
    - port: 80
      targetPort: ${d.port}
---
apiVersion: v1
kind: ResourceQuota
metadata:
  name: tenant-quota
  namespace: ${ns}
spec:
  hard:
    pods: "20"
    limits.cpu: "10"
    limits.memory: 5Gi
---
apiVersion: networking.k8s.io/v1
kind: NetworkPolicy
metadata:
  name: same-namespace-only
  namespace: ${ns}
spec:
  podSelector: {}
  policyTypes: [Ingress]
  ingress:
    - from:
        - podSelector: {}
`;
}