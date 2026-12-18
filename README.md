# 🐾 DogOps Live Demo (`https://dogops.co`) — `$0.00/mo` Serverless Edge Sandbox

[![CI/CD — Security, Tests, Terraform & Deploy](https://github.com/shaititelbaum/dogops-live-demo/actions/workflows/deploy.yml/badge.svg)](https://github.com/shaititelbaum/dogops-live-demo/actions/workflows/deploy.yml)

Standalone, always-online **`$0.00/month`** interactive live demo of the **DogOps** dog-training platform at **[`https://dogops.co`](https://dogops.co)** — built completely separately from the 96-graded production AWS EKS + Terragrunt + ArgoCD stack so visitors can explore every feature interactively without burning idle EKS/RDS/NAT costs.

## Architecture (Hybrid Static Edge + Real AWS Serverless Persistence)
- **Frontend (`GitHub Pages + Cloudflare Edge WAF`):** Serves the full 8-tab DogOps UI (`<200ms`, TLS 1.3, Custom WAF blocking `/.env`, `/.git`, `/wp-admin`, `/phpmyadmin`).
- **Real Cloud Persistence (`AWS il-central-1`):** Python 3.12 **AWS Lambda** + **API Gateway** (`5 req/s` throttling) + **Amazon DynamoDB** (`PAY_PER_REQUEST` with **automatic 7-day TTL expiration**). Each visitor receives an isolated `SESSION#<id>` partition (preventing shared-demo vandalism) with a shareable cross-device session URL!
- **Real Production EKS / GitOps Source Repositories:**
  - Infrastructure (Terragrunt, EKS, Karpenter, KEDA, ESO, Tempo, Fluent Bit): [`shaititelbaum/dogops-infra`](https://github.com/shaititelbaum/dogops-infra)
  - GitOps (ArgoCD ApplicationSet, Umbrella Helm Charts): [`shaititelbaum/dogops-gitops`](https://github.com/shaititelbaum/dogops-gitops)
  - Full-Stack Application (Flask, PostgreSQL, S3, Gemini, OpenTelemetry): [`shaititelbaum/devops-dogops-app`](https://github.com/shaititelbaum/devops-dogops-app)
  - Main DevOps Portfolio: **[`https://shai.services`](https://shai.services)**
