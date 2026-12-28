# CloudHarbor: Mini PaaS

A multi-tenant deployment platform. Users add a project, choose a Docker image, port and limits, and CloudHarbor runs it on Kubernetes. They never touch kubectl to deploy.

## Features

**Deployments**
- 4-step deploy wizard with CPU, memory and environment variables
- Creates a namespace, Deployment, Service, ResourceQuota and NetworkPolicy per user
- Live status, restart count and logs
- Redeploy, revision history and one-click rollback
- Kubernetes manifest preview

**Developer tools**
- GitHub import with branch suggestions
- Deploy readiness check
- Dockerfile, Compose and CI file generator
- Uptime monitor with response time graph
- Help Center and Ctrl+K search

**Account**
- httpOnly cookie sessions, login rate limit, CSRF header check
- Password change and sign out of all devices
- Profile with photo, activity calendar and insights graphs
- Light, dark and system theme

## Tech stack
React (Vite), Express, MongoDB, Docker, Kubernetes (k3s), Terraform, AWS EC2

## Architecture

    Browser -> Nginx (client) -> Express API -> MongoDB
                                     |
                                     v
                               Kubernetes API -> tenant-<userId> namespaces

## Run on Kubernetes (k3d)
Needs Docker Desktop, kubectl and k3d.

```powershell
k3d cluster create cloudharbor -p "8090:8080@loadbalancer"

docker build -t cloudharbor-server:v3 ./server
docker build -t cloudharbor-client:v3 ./client
k3d image import cloudharbor-server:v3 cloudharbor-client:v3 -c cloudharbor

kubectl apply -f k8s/namespace.yaml
$b = New-Object byte[] 32
[Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b)
kubectl create secret generic server-secret -n cloudharbor --from-literal=JWT_SECRET=$([Convert]::ToBase64String($b))
kubectl apply -f k8s/rbac.yaml -f k8s/mongo.yaml -f k8s/server.yaml -f k8s/client.yaml -f k8s/netpol.yaml
```

Open http://localhost:8090. Each deployment page shows the `port-forward` command to open that app.

## Run with Docker Compose
Deployments are only saved in this mode. Nothing runs them.

Create a `.env` file with `JWT_SECRET=a-long-random-string`, then:

    docker compose up -d --build

Open http://localhost:8080

## Deploy to AWS
Terraform creates an EC2 server that runs the Docker Compose version.

    cd terraform
    # create terraform.tfvars with: my_ip = "your-public-ip"
    terraform init
    terraform apply
    terraform destroy   # when finished, to stop charges

## Security
- Backend uses a ServiceAccount with no access to Kubernetes secrets
- User pods get no service account token and follow the baseline Pod Security level
- Network isolation tested on k3s: user apps cannot be reached from other namespaces, and cannot reach the database or API

## Current limits
- For local use only. Users can run any public image, so do not open sign-up to the internet
- MongoDB has no password
- Network policies are not enforced on Docker Desktop's built-in Kubernetes
- Apps are reached with port-forward; no Ingress yet
- Repos are not built into images; users provide a Docker image
- No HTTPS, email verification or automated tests

## Roadmap
Prometheus and Grafana, GitHub Actions CI/CD, Ingress, k3s on AWS