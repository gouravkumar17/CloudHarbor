# CloudHarbor: Mini PaaS

A deployment dashboard built with React, Express, MongoDB, Docker and Terraform.

## Features
- Secure sign in: httpOnly cookie, login rate limit, CSRF header check
- Password change and sign out of all devices
- Projects with their own pages, tabs and breadcrumbs
- 4-step deploy wizard with CPU, memory and environment variables
- Revision history with one-click rollback
- Kubernetes manifest preview, copy and download
- Activity log (kept for 90 days)
- Ctrl+K search
- Light, dark and system theme
- /metrics endpoint for Prometheus

## Architecture
React (Vite) -> Nginx -> Express API -> MongoDB

## Run with Docker
Create a `.env` file in this folder with `JWT_SECRET=a-long-random-string`, then:

    docker compose up -d --build

Open http://localhost:8080

## Run for development
Start MongoDB. Copy `server/.env.example` to `server/.env`, then run
`npm install` and `npm run dev` in both `server` and `client`.
Open http://localhost:5173

## Deploy to AWS
    cd terraform
    # create terraform.tfvars with: my_ip = "your-public-ip"
    terraform init
    terraform apply
    terraform destroy   # when finished, to stop charges

## Current limits
- Deployments are saved as "pending"; no cluster runs them yet
- Logs and usage are sample data
- AWS setup serves plain HTTP, so use test passwords only
- No email verification, password reset or automated tests

## Roadmap
Kubernetes, Prometheus and Grafana, GitHub Actions CI/CD