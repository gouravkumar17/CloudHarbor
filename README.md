# CloudHarbor: Mini PaaS

A multi-tenant deployment dashboard built with React, Express, MongoDB and Docker.

## Features
- Register and log in (JWT, hashed passwords)
- Dashboard, projects and a 4-step deploy wizard
- CPU and memory limits, environment variables
- Server-side validation and a 10-deployment limit
- Profile page and a /metrics endpoint

## Run with Docker
Create a `.env` file in this folder with `JWT_SECRET=a-long-random-string`, then:

    docker compose up -d --build

Open http://localhost:8080

## Not built yet
- Deployments are saved as "pending"; nothing runs them yet
- Logs and usage on the detail page are sample data

## Roadmap
AWS with Terraform, Kubernetes, monitoring, CI/CD