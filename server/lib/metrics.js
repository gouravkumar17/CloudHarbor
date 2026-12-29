import client from 'prom-client';

client.collectDefaultMetrics(); // CPU, memory and event loop of this process

const requests = new client.Counter({
  name: 'http_requests_total',
  help: 'Requests handled',
  labelNames: ['method', 'status'],
});

const duration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Time taken to answer a request',
  labelNames: ['method'],
  buckets: [0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
});

export const deploymentResults = new client.Counter({
  name: 'cloudharbor_deployments_total',
  help: 'Deployments sent to Kubernetes',
  labelNames: ['result'],
});
// Start both at zero, so graphs show a line before the first deployment
deploymentResults.inc({ result: 'success' }, 0);
deploymentResults.inc({ result: 'failure' }, 0);

// Measures every request except Prometheus and health checks
export function measure(req, res, next) {
  if (req.path === '/metrics') return next();
  const stop = duration.startTimer({ method: req.method });
  res.on('finish', () => {
    stop();
    requests.inc({ method: req.method, status: res.statusCode });
  });
  next();
}

export async function metricsPage(req, res) {
  res.type(client.register.contentType).send(await client.register.metrics());
}